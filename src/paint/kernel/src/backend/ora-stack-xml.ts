// OpenRaster stack.xml 序列化 —— **纯** 图层树 ↔ XML（无 canvas / 无 zip / 无 PNG）。
// C7：版本戳（wrote-with）改参数传入——backend 不 import src/version.ts（壳知识；bump.sh sed 目标不动）。
//
// 从 ora.js 抽出（batch 2）：buildStackXml / parseStackXml 只处理结构（嵌套组 + id + 属性），
// 不碰像素。好处：① 可纯 node 测（无 OffscreenCanvas 依赖，不毒 OSC-stub 测试生态）；
// ② 把「树→XML」这件单一职责的事打包成深模块，与 PNG/zip 的 codec（ora.js）解耦。
//
// 节点形状（与 doc.js 的 Layer / LayerGroup 对齐，但本模块不 import doc.js —— 只读字段）：
//   叶 Layer：{ isGroup:false, id, name, visible, opacity, mode, clippingMask, lockAlpha, bboxX, bboxY }
//   组 LayerGroup：{ isGroup:true, id, name, visible, opacity, mode, clippingMask, children:[] }
// 写入端额外读 doc.activeId / doc.referenceLayerId 决定 active / reference 标记。
//
// 带着（ORA 4 工单第 1 刀，2026-12-15）：<image>、根 <stack>、<stack>、<layer> 上这一版不读的属性，<image> 下面和 <layer> 里面
//   这一版不读的子元素，读的时候原样收进那个节点的袋子（CarriedXml），写的时候写回原来的元素上 / 原来的父元素里。
//   认识的属性永远由程序自己写，袋子里不许有认识的名字（写的时候查，有 = 抛）。
// 读不了的节点（ORA 4 工单第 2 刀，2026-12-15）：<stack>（包括根 <stack>）里面既不是 <layer> 也不是 <stack> 的元素，和 src 指的文件这一版读不了的 <layer>，
//   占着图层栈里的一个位置：整个元素原样收着（UnreadableStackNode.xml），写的时候写回同一个位置。「src 读不读得了」由调用方答（parseStackXml 的 layerSourceReadable；
//   这个模块不碰 zip、不碰 PNG）。
//   需要的 DOM 接口：getAttribute、children、attributes（name / value）、childNodes（nodeType / nodeValue）、tagName。
// GUID（ORA 4 工单第 3 刀，2026-12-15）：文件里节点的身份 = <layer> / <stack> 上的 weebpaint:guid（写法见 common/guid.ts）。
//   weebpaint:id 退役：不再写；读到了不理、也不带着（它是这一版认识的名字，不进袋子）。内存里的整数 id 不进文件。
//   像素文件照 GUID 起名：data/<guid>.png。
//   读：没有 weebpaint:guid、写法不对、和前面的节点重复的，发新的（parseStackXml 的结果里报数）。「前面」= 从下到上、组先于它的子节点。
//   读不了的 <layer>（src 不是 PNG）：它是图层，发的 GUID 写进带着的那个元素的 weebpaint:guid 上（别的原样）。
//   不认识的元素：这一版不知道它的属性是什么意思，元素一个字不改——它自己有 weebpaint:guid 就用它的（不认识的元素的先占，别的节点和它重复就让开），
//     没有的话内存里发一个、不写进文件。
// 背景（ORA 4 工单第 4 刀，2026-12-15）：文件一级的，写在 <image> 上——weebpaint:background-color="#rrggbb"、weebpaint:background-visibility="visible" / "hidden"
//   （两个词照规范里图层的 visibility）。写：调用方给了背景就两个都明写，没有颜色就不写 color 那一个。
//   读：两个属性都没有（老画、别的程序存过的画）= 不显示、没有颜色，不猜、不补白；只有一个 = 另一个照「没有」读（没有 visibility = 不显示）。
//   值这一版读不了的（color 不是 "#rrggbb"、visibility 是别的词）：原文收着、原样写回，合成时当没有颜色 / 不显示（和不认识的 composite-op 同一个做法）。

import { FORMAT, readOraStamp, type Stamp } from "./format/migrate.ts";   // 格式版本纪律：ora 的拍子 SSoT
import type { CarriedXml, StackXmlCarried, UnreadableStackNode } from "./workpiece/layer-tree.ts";
import { isGuid, newGuid } from "../common/guid.ts";
import { NO_BACKGROUND, cleanBackground, isBackgroundColor, type PaintingBackground } from "../common/painting-background.ts";
export type { CarriedXml, StackXmlCarried, UnreadableStackNode };

// 写入端读到的节点 / doc 的最小结构（doc.js 本体仍未类型化）。
export interface OraNode {
  /** 内存里的句柄：只用来对上 doc.activeId / doc.referenceLayerId，不写进文件。 */
  id: number;
  /** 文件里的身份：写成 weebpaint:guid，像素文件照它起名。没有 / 写法不对 / 和前面的节点重复 = 不写这个属性（读的时候发新的），经 warn 报一句。 */
  guid?: string;
  name: string;
  visible: boolean;
  opacity?: number;
  mode?: string;
  clippingMask?: boolean;
  isGroup: boolean;
  children?: OraStackNode[];
  bboxX?: number;
  bboxY?: number;
  lockAlpha?: boolean;
  /** 这个节点上这一版不读的属性和子元素，原样写回。 */
  carried?: CarriedXml;
  /** 这一版不认识的 composite-op 的原文：有 = 写它（合成时这一层当正常）。 */
  unknownCompositeOp?: string;
}
/** 写入端的读不了的节点：整个元素原样写回这个位置。 */
export interface OraUnreadableNode { id?: number; guid?: string; unreadable: UnreadableStackNode }
export type OraStackNode = OraNode | OraUnreadableNode;
const isOraUnreadable = (n: OraStackNode): n is OraUnreadableNode => "unreadable" in n;
export interface OraDoc {
  layers: readonly OraStackNode[];
  width: number;
  height: number;
  activeId?: number | null;
  referenceLayerId?: number | null;
  /** <image> 的 xres / yres 原文；没有 = 不写。 */
  xres?: string;
  yres?: string;
  /** <image> 和根 <stack> 上带着的；没有 = <image> 上什么都不多写，根 <stack> 写 name="root"。 */
  stackXmlCarried?: StackXmlCarried;
  /** 这幅画的背景：给了 = <image> 上明写 weebpaint:background-visibility（有颜色再加 weebpaint:background-color）；没有这个键 = 两个都不写。 */
  background?: PaintingBackground;
}

// 读取端产出的 spec 节点。guid 是定下来的（文件里的，或者刚发的）；内存里的整数 id 由 decode 照先后发。
interface ParsedCommon {
  guid: string;
  name: string;
  opacity: number;
  visible: boolean;
  mode: string;
  clippingMask: boolean;
  isActive: boolean;
  /** 这一版不读的属性和子元素；都没有 = 不带这个键。 */
  carried?: CarriedXml;
  /** 这一版不认识的 composite-op 的原文（这时 mode 是 "source-over"）；认识 = 不带这个键。 */
  unknownCompositeOp?: string;
}
/** 读不了的节点（判别："unreadable" in n，先于 isGroup）。guid 的来历见文件头。src = <layer> 的 src 原文（不认识的元素 = null）。 */
export interface ParsedUnreadable { unreadable: true; guid: string; xml: string; why: UnreadableStackNode["why"]; tag: string; name: string; src: string | null }
export type ParsedNode =
  | (ParsedCommon & { isGroup: true; children: ParsedNode[] })
  | (ParsedCommon & { isGroup: false; src: string; x: number; y: number; lockAlpha: boolean; isReference: boolean })
  | ParsedUnreadable;

const XML_ENT: Record<string, string> = {
  "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;",
};
function escapeXml(s: string): string {
  return String(s).replace(/[<>&"']/g, (c) => XML_ENT[c]);
}
// 带着的属性值 / 文字：除了五个符号，Tab、换行、回车写成字符引用（照原字写的话，下一次读的时候 XML 的属性值规范化会把它们变成空格）。
const charRef = (c: string): string => `&#${c.charCodeAt(0)};`;
function escapeCarriedAttr(s: string): string {
  return escapeXml(s).replace(/[\t\n\r]/g, charRef);
}
function escapeCarriedText(s: string): string {
  return String(s).replace(/[<>&]/g, (c) => XML_ENT[c]).replace(/\r/g, charRef);
}

// ---- 带着：这一版认识的属性名（别的都进袋子）----
// 私有属性两个前缀都算认识：weebpaint:*（现在写的）和 webpaint:*（2026-08-20 改名前的，读的时候兜底、写的时候写成 weebpaint:*）。
const wpNames = (names: readonly string[]): string[] => names.flatMap((n) => [`weebpaint:${n}`, `webpaint:${n}`]);
// 背景的两个属性只有 weebpaint: 一个前缀（改名前没有这两个；旧前缀写的同名属性这一版不读，进袋子带着）。
const BG_COLOR_ATTR = "weebpaint:background-color", BG_VISIBILITY_ATTR = "weebpaint:background-visibility";
const KNOWN_IMAGE_ATTRS: ReadonlySet<string> = new Set(["version", "w", "h", "xres", "yres", "xmlns:weebpaint", ...wpNames(["format", "format-minor", "format-patch", "wrote-with"]), BG_COLOR_ATTR, BG_VISIBILITY_ATTR]);
const KNOWN_GROUP_ATTRS: ReadonlySet<string> = new Set(["name", "opacity", "visibility", "composite-op", "isolation", "x", "y", ...wpNames(["id", "guid", "clipping", "active"])]);
const KNOWN_LAYER_ATTRS: ReadonlySet<string> = new Set(["name", "src", "x", "y", "opacity", "visibility", "composite-op", ...wpNames(["id", "guid", "clipping", "active", "lock-alpha", "reference"])]);

type AttrPair = readonly [string, string];
function attrPairs(el: Element): AttrPair[] {
  const out: AttrPair[] = [];
  const as = el.attributes;
  for (let i = 0; i < as.length; i++) out.push([as[i].name, as[i].value]);
  return out;
}
const prefixOf = (qname: string): string | null => { const i = qname.indexOf(":"); return i > 0 ? qname.slice(0, i) : null; };
/** 一个元素（连同它里面的）→ XML 文字。scope = 走到这里已经声明过的前缀；用到了没声明的前缀就记进 used。
 *  top = 只对最外面这个元素：override 换掉同名属性的值（没有这个属性就加在最后），extra 加在最后。 */
function serializeElement(el: Element, declared: ReadonlySet<string>, used: Set<string>, top?: { override?: ReadonlyMap<string, string>; extra?: readonly AttrPair[] }): string {
  let attrs = attrPairs(el);
  if (top?.override?.size) {
    const ov = top.override;
    attrs = attrs.map(([k, v]): AttrPair => (ov.has(k) ? [k, ov.get(k)!] : [k, v]));
    for (const [k, v] of ov) if (!attrs.some(([n]) => n === k)) attrs.push([k, v]);
  }
  if (top?.extra?.length) attrs = [...attrs, ...top.extra];
  const here = new Set(declared);
  for (const [k] of attrs) if (k.startsWith("xmlns:")) here.add(k.slice(6));
  const note = (qname: string): void => { const p = prefixOf(qname); if (p !== null && p !== "xmlns" && p !== "xml" && !here.has(p)) used.add(p); };
  const tag = el.tagName;
  note(tag);
  let s = `<${tag}`;
  for (const [k, v] of attrs) { note(k); s += ` ${k}="${escapeCarriedAttr(v)}"`; }
  let inner = "";
  const kids = el.childNodes;
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i];
    if (k.nodeType === 1) inner += serializeElement(k as Element, here, used);
    else if (k.nodeType === 3) inner += escapeCarriedText(k.nodeValue ?? "");
    else if (k.nodeType === 4) inner += `<![CDATA[${k.nodeValue ?? ""}]]>`;
    else if (k.nodeType === 8) inner += `<!--${k.nodeValue ?? ""}-->`;
  }
  return inner === "" ? `${s}/>` : `${s}>${inner}</${tag}>`;
}
/**
 * 收一个元素的袋子：known 以外的属性 + childFilter 放行的子元素。
 * groupNs = 外面的图层组（不算根 <stack>、不算 <image>）上声明的前缀 → 网址：袋子里用到了、自己又没声明的，把声明补进袋子的属性里——
 *   节点挪出那个组之后袋子里的前缀还有声明（没有声明的前缀 = 整份 stack.xml 解析失败）。<image> 和根 <stack> 上的声明跟着它们自己的袋子，不动。
 */
function collectCarried(el: Element, known: ReadonlySet<string>, carryChild: ((c: Element) => boolean) | null, groupNs: ReadonlyMap<string, string>): CarriedXml | undefined {
  const attrs: AttrPair[] = attrPairs(el).filter(([k]) => !known.has(k));
  const own = new Set<string>();
  for (const [k] of attrs) if (k.startsWith("xmlns:")) own.add(k.slice(6));
  const used = new Set<string>();
  for (const [k] of attrs) { const p = prefixOf(k); if (p !== null && p !== "xmlns" && p !== "xml" && !own.has(p)) used.add(p); }
  const children: string[] = [];
  if (carryChild) for (const c of [...el.children]) if (carryChild(c)) children.push(serializeElement(c, own, used));
  for (const p of used) { const uri = groupNs.get(p); if (uri !== undefined) attrs.push([`xmlns:${p}`, uri]); }
  return attrs.length || children.length ? { attrs, children } : undefined;
}
/** 袋子里的属性 → ` k="v"` 一串；里面有这一版认识的名字 = 抛（写出去就是同一个属性两次，整份文件读不回）。 */
function carriedAttrsXml(c: CarriedXml | undefined, known: ReadonlySet<string>, where: string): string[] {
  if (!c) return [];
  return c.attrs.map(([k, v]) => {
    if (known.has(k)) throw new Error(`buildStackXml: carried attribute "${k}" on ${where} is one this version writes itself; refusing to write the same attribute twice`);
    return `${k}="${escapeCarriedAttr(v)}"`;
  });
}

// ---- canvas composite mode ↔ ORA composite-op ----

const MODE_TO_ORA: Record<string, string> = {
  "source-over": "svg:src-over",
  "multiply":    "svg:multiply",
  "screen":      "svg:screen",
  "overlay":     "svg:overlay",
  "darken":      "svg:darken",
  "lighten":     "svg:lighten",
  "color-dodge": "svg:color-dodge",
  "color-burn":  "svg:color-burn",
  "hard-light":  "svg:hard-light",
  "soft-light":  "svg:soft-light",
  "difference":  "svg:difference",
  "exclusion":   "svg:exclusion",
};
export function oraCompositeOp(canvasMode: string): string {
  return MODE_TO_ORA[canvasMode] || "svg:src-over";
}
const ORA_TO_MODE: Record<string, string> = Object.fromEntries(
  Object.entries(MODE_TO_ORA).map(([k, v]) => [v, k]),
);
export function canvasModeFromOra(op: string): string {
  return ORA_TO_MODE[op] || "source-over";
}
/** 这一版认不认识这个 composite-op。 */
export function knownOraCompositeOp(op: string): boolean { return Object.prototype.hasOwnProperty.call(ORA_TO_MODE, op); }

// 私有扩展 schema 版本（0.10.0 起写入 weebpaint:format；与 app 版本解耦，只在**格式**变更时 bump）：
//   1 = 首个显式版本（= 改名前隐式格式：id/clipping/active/lock-alpha/reference/wrote-with + sidecar 三件）。
//   2 = reference 整改批（2026-08-30 spec，user 拍板）：多参考 `.weebpaint/references/` + refPanels
//       manifest；timelapse.mp4 迁 `.weebpaint/`；非点 `weebpaint/` 停写。读端零迁移（兜底链见 ora.ts）。
//   3 = 持久化立宪（2026-09-29，user「weebpaint升级同意」）：参考清单从 editor-state.json 的 refPanels 独立成
//       `.weebpaint/references/manifest.json`（契约归 @internal/reference-window）；desk 带 version 戳；
//       读端布局归一化（backend/format/layout.ts）取代散落的兜底链。
//   旧文件无此属性 → 读端按 0 处理（完全可读）。
// 2026-10-21 起三级拍子（家族格式版本纪律，F-69）：weebpaint:format 照旧是 major（老读者只认它），另加 weebpaint:format-minor /
//   weebpaint:format-patch（缺 = 0）。SSoT = backend/format/migrate.ts FORMAT.ora；判决（major 新 → 整张只读、minor 新 → 提示一次）在 session-state。
//   2026-12-15（ORA 4 工单第 1 刀）：嵌在 stack.xml 里的未知属性 / 子元素带着了（见文件头；test/format-stack-xml-unknown.test.mjs）。
//   4 = ORA 4 工单（2026-12-15；user 12-14 批 major 3 → 4）：stack.xml 带着（不认识的属性、子元素、读不了的图层）、节点的 GUID、文件一级的背景、
//       `.weebpaint/` 一家一个文件夹。从 4 起往 stack.xml 加属性、加子元素 = minor；「较新 app 写的画 → 覆盖前确认」那一层退役。
export const ORA_FORMAT_VERSION = FORMAT.ora.major;

// ---- 写：doc 树 → stack.xml 字符串 ----

// 单节点 → XML（递归）。indent = 缩进层级（root stack 的直接子 = 2）。
//   Layer → 自闭合 <layer ... />；LayerGroup → <stack ...>children</stack>。
//   组与叶共享 name/opacity/visibility/composite-op/weebpaint:guid/clipping/active；
//   叶独有 src/x/y/lock-alpha/reference。
/** 能拿来对上「当前图层」「参考图层」的 id：安全范围里的非负整数。 */
export const usableLayerId = (id: unknown): id is number => typeof id === "number" && Number.isSafeInteger(id) && id >= 0;
/**
 * 写的时候的一张表（buildStackXml 和 encodeDocToOra 都问它：stack.xml 的 src 和 zip 里的条目必须是同一个）。走法 = doc.layers 深度优先、组先于它的子节点、子节点按先后。
 *   guids  = 哪些节点的 GUID 能写：是 GUID 的写法，而且这份文档里前面没出现过（读不了的节点的 GUID 先占）。不能写的：不写 weebpaint:guid、经 warn 报一句（why 里是原因），读的时候发新的。
 *   paths  = 每片叶的像素文件路径：GUID 能写 = data/<guid>.png；不能写、或者那个路径被占着 = data/layer-<第几个>.png。
 *            被占着的路径 = 这份画里读不了的节点指着的文件 + 调用方给的（zip 里没人认领的 entry）：它们原路径原样带着，图层的像素文件不许写到上面。
 *   usable = 哪些节点的 id 能拿来对上 doc.activeId / doc.referenceLayerId：安全范围的非负整数，而且前面没出现过（两个节点同一个 id 时只有前一个能当选中的）。id 不进文件。
 * 编码器不自己发 GUID：同一份内容两次编码字节一样。
 */
export function layerWritePlan(doc: { readonly layers: readonly OraStackNode[] }, reservedPaths?: ReadonlySet<string>): { readonly usable: ReadonlySet<OraNode>; readonly guids: ReadonlyMap<OraNode, string>; readonly paths: ReadonlyMap<OraNode, string>; readonly why: ReadonlyMap<OraNode, string> } {
  const usable = new Set<OraNode>(), guids = new Map<OraNode, string>(), paths = new Map<OraNode, string>(), why = new Map<OraNode, string>();
  const seenIds = new Set<number>(), seenGuids = new Set<string>();
  const reserved = new Set<string>(reservedPaths ?? []);
  const collectUnreadable = (ns: readonly OraStackNode[]): void => {
    for (const n of ns) {
      if (isOraUnreadable(n)) { for (const f of n.unreadable.files) reserved.add(f.path); if (isGuid(n.guid)) seenGuids.add(n.guid); }
      else if (n.isGroup) collectUnreadable(n.children || []);
    }
  };
  collectUnreadable(doc.layers);
  let k = 0;
  const walk = (ns: readonly OraStackNode[]): void => {
    for (const n of ns) {
      if (isOraUnreadable(n)) continue;   // 整个元素原样写回，不归这张表管
      if (usableLayerId(n.id) && !seenIds.has(n.id)) { usable.add(n); seenIds.add(n.id); }
      const g = n.guid;
      if (isGuid(g) && !seenGuids.has(g)) { guids.set(n, g); seenGuids.add(g); }
      else why.set(n, isGuid(g) ? `duplicate GUID ${g} (an earlier node already has it)` : `no usable GUID (${String(g)})`);
      if (n.isGroup) { walk(n.children || []); continue; }
      let p: string | null = guids.has(n) ? `data/${g}.png` : null;
      while (p === null || reserved.has(p)) p = `data/layer-${k++}.png`;
      reserved.add(p);
      paths.set(n, p);
    }
  };
  walk(doc.layers);
  return { usable, guids, paths, why };
}
/** 叶的像素文件路径；路径表里查不到（两边的走法对不上了）= 抛、说是哪一层（不然写出 src="undefined"、这一层读不回）。 */
function leafPathOrThrow(ctx: XmlCtx, node: OraNode): string {
  const p = ctx.plan.paths.get(node);
  if (p === undefined) throw new Error(`buildStackXml: layer "${node.name}" (GUID ${String(node.guid)}) has no pixel path in the layer plan; refusing to write a layer whose pixels could not be read back`);
  return p;
}
/** 写 stack.xml 时的上下文：layerWritePlan 的那张表 + 报一句的口。 */
interface XmlCtx { readonly plan: ReturnType<typeof layerWritePlan>; readonly warn?: (msg: string) => void }
function nodeToXml(node: OraStackNode, doc: OraDoc, indent: number, ctx: XmlCtx): string {
  const pad = "  ".repeat(indent);
  if (isOraUnreadable(node)) return `${pad}${node.unreadable.xml}`;   // 读不了的节点：整个元素原样写回这个位置
  // 没有能写的 GUID（调用的人没给 / 写法不对 / 和前面的重复）：不写 weebpaint:guid，读的时候发新的；经 warn 报一句是哪一个节点。
  //   不抛：这是存盘的路，抛 = 这次存不上；不写这个属性 = 一份合法的 ora（统筹 11-12 对 id 定的做法，GUID 照它）。
  //   「选中」「参考」两个标记写在节点自己身上，靠内存里的 id 对上 doc.activeId / doc.referenceLayerId；id 不进文件。
  const guid = ctx.plan.guids.get(node);
  const idOk = ctx.plan.usable.has(node);
  if (guid === undefined) ctx.warn?.(`ora: node "${node.name}" has ${ctx.plan.why.get(node) ?? "no usable GUID"}; written without weebpaint:guid (it gets a fresh one when read)`);
  // 名字是空的（文件里没有 name）= 不写这个属性；界面上显示的兜底名不进文件。
  const nameAttr = node.name ? [`name="${escapeXml(node.name)}"`] : [];
  const common = [
    `opacity="${(node.opacity ?? 1).toFixed(4)}"`,
    `visibility="${node.visible ? "visible" : "hidden"}"`,
    // 这一版不认识的混合模式：原文写回（合成时当正常；人在界面上换过混合模式之后这个键就没了，写新的）。
    `composite-op="${node.unknownCompositeOp ? escapeXml(node.unknownCompositeOp) : oraCompositeOp(node.mode || "source-over")}"`,
    ...(guid !== undefined ? [`weebpaint:guid="${guid}"`] : []),
    ...(node.clippingMask ? [`weebpaint:clipping="true"`] : []),
    ...(idOk && doc.activeId === node.id ? [`weebpaint:active="true"`] : []),
  ];
  if (node.isGroup) {
    // ORA baseline 组隔离模型（与我们 layer-composite.groupNeedsIsolation 一致，故用**标准** isolation 属性，
    //   不用私有扩展 → 全合规 + 和 Krita/GIMP/MyPaint 互通）：
    //   隔离 ⟺ isolation="isolate" ‖ opacity<1 ‖ composite-op≠svg:src-over；非隔离时 composite-op 被忽略。
    //   映射：穿透 → src-over + isolation="auto"；正常(隔离) → src-over + isolation="isolate"；其它混合模式 → svg:<mode>。
    const groupAttrs = [
      ...nameAttr,
      ...common,
      `isolation="${node.mode === "pass-through" ? "auto" : "isolate"}"`,
      ...carriedAttrsXml(node.carried, KNOWN_GROUP_ATTRS, `group "${node.name}"`),
    ];
    // children top-first（与 spec 一致）：同级倒序输出。
    const ch = node.children || [];
    const kids: string[] = [];
    for (let i = ch.length - 1; i >= 0; i--) {
      kids.push(nodeToXml(ch[i], doc, indent + 1, ctx));
    }
    const inner = kids.length ? `\n${kids.join("\n")}\n${pad}` : "";
    return `${pad}<stack ${groupAttrs.join(" ")}>${inner}</stack>`;
  }
  const attrs = [
    ...nameAttr,
    `src="${leafPathOrThrow(ctx, node)}"`,
    `x="${node.bboxX}"`,
    `y="${node.bboxY}"`,
    ...common,                                   // opacity/visibility/composite-op/guid/clipping/active
    ...(node.lockAlpha ? [`weebpaint:lock-alpha="true"`] : []),
    ...(idOk && doc.referenceLayerId === node.id ? [`weebpaint:reference="true"`] : []),
    ...carriedAttrsXml(node.carried, KNOWN_LAYER_ATTRS, `layer "${node.name}"`),
  ];
  // 带着的子元素写回这个 <layer> 里面，一个一行；没有 = 照旧自闭合。
  const kids = node.carried?.children ?? [];
  if (kids.length === 0) return `${pad}<layer ${attrs.join(" ")} />`;
  return `${pad}<layer ${attrs.join(" ")}>\n${kids.map((k) => `${pad}  ${k}`).join("\n")}\n${pad}</layer>`;
}

export function buildStackXml(doc: OraDoc, wroteWithVersion = "", warn?: (msg: string) => void, reservedPaths?: ReadonlySet<string>): string {
  const ctx: XmlCtx = { plan: layerWritePlan(doc, reservedPaths), ...(warn ? { warn } : {}) };
  // OpenRaster spec：layer 顺序 = top first（top of stack 在 XML 前）。
  // doc.layers[0] 是 bottom，所以同级倒序输出（递归在 nodeToXml 内）。
  const nodes: string[] = [];
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    nodes.push(nodeToXml(doc.layers[i], doc, 2, ctx));
  }
  // wrote-with：记录写入这份 .ora 时的 WeebPaint 版本号（调用方传入；encodeDocToOra 必填透传）。
  // 用途：读取端若发现比自己版本高 → 警告（避免旧版客户端静默吃掉新版图层属性）
  // 论证见 conversation v71→v72。
  const wroteWith = wroteWithVersion;
  // xres / yres：文件里是什么就写什么，没有就不写（新建的画由建它的地方给 72）。
  const res = `${doc.xres !== undefined ? ` xres="${escapeCarriedAttr(doc.xres)}"` : ""}${doc.yres !== undefined ? ` yres="${escapeCarriedAttr(doc.yres)}"` : ""}`;
  // 背景：给了就两个都明写（没有颜色不写 color）；读不了的原文先于读得了的值（人改过之后原文就没了）。
  const bg = doc.background;
  const bgColor = bg ? (bg.unreadColor ?? bg.color) : undefined;
  const bgAttrs = bg
    ? `${bgColor !== undefined ? ` ${BG_COLOR_ATTR}="${escapeCarriedAttr(bgColor)}"` : ""} ${BG_VISIBILITY_ATTR}="${escapeCarriedAttr(bg.unreadVisibility ?? (bg.visible ? "visible" : "hidden"))}"`
    : "";
  const sc = doc.stackXmlCarried;
  const imageCarried = carriedAttrsXml(sc?.image, KNOWN_IMAGE_ATTRS, "<image>").map((a) => ` ${a}`).join("");
  // 根 <stack> 的属性整个带着（这一版一个都不读）；没有带着的（新建的画）= name="root"。
  const rootAttrs = sc ? sc.rootStackAttrs.map(([k, v]) => ` ${k}="${escapeCarriedAttr(v)}"`).join("") : ` name="root"`;
  const before = (sc?.imageChildrenBeforeRootStack ?? []).map((k) => `  ${k}\n`).join("");
  const after = (sc?.image?.children ?? []).map((k) => `  ${k}\n`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="${doc.width}" h="${doc.height}"${res} xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns" weebpaint:format="${FORMAT.ora.major}" weebpaint:format-minor="${FORMAT.ora.minor}" weebpaint:format-patch="${FORMAT.ora.patch}" weebpaint:wrote-with="${escapeXml(wroteWith)}"${bgAttrs}${imageCarried}>
${before}  <stack${rootAttrs}>
${nodes.join("\n")}
  </stack>
${after}</image>
`;
  return xml;
}

// ---- 读：stack.xml 字符串 → spec 树（bottom-first）----

// 元素标签（去命名空间前缀、小写）。
function elemTag(el: Element): string {
  return (el.tagName || el.nodeName || "").toLowerCase().replace(/^.*:/, "");
}
// 私有属性双读（2026-08-20 WebPaint→WeebPaint 改名，user 拍板「新写旧读」）：
//   写端只写 weebpaint:*；读端 weebpaint:* 优先、旧 webpaint:* 兜底——存量 .ora 的
//   id/clipping/active/lock-alpha/reference/wrote-with 全部保读，打开保存即自动升级。
function wpAttr(el: Element, name: string): string | null {
  return el.getAttribute(`weebpaint:${name}`) ?? el.getAttribute(`webpaint:${name}`);
}
// 单 DOM 元素 → spec（递归）。<layer> → 叶 spec；<stack> → 组 spec（含 children）。
//   guid 来自 weebpaint:guid；没有 / 写法不对 / 和前面的重复 → 发新的（GuidCtx）。weebpaint:id 不读。
//   off = 外面的图层组的 x / y 加起来（组的 x / y 读的时候加到组里每个图层的位置上，组自己不存位移、写的时候不写）。
//   groupNs = 外面的图层组上声明的前缀（见 collectCarried）。
const intAttr = (el: Element, name: string): number => { const n = parseInt(el.getAttribute(name) || "0", 10); return Number.isFinite(n) ? n : 0; };
/** 读的时候定 GUID 的上下文：seen = 已经被占了的；issue = 发新的；reissued = 因为和前面重复而换掉了几个；missing = 文件里没有（或者写法不对）而发了几个。 */
interface GuidCtx { readonly seen: Set<string>; readonly issue: () => string; reissuedDuplicate: number; issuedMissing: number }
/** 这个元素自己的 weebpaint:guid；不是 GUID 的写法 = null。 */
const fileGuid = (el: Element): string | null => { const g = el.getAttribute("weebpaint:guid"); return isGuid(g) ? g : null; };
/** 图层、图层组、读不了的 <layer> 的 GUID：文件里的那个没被占 = 用它；被占了、或者没有 = 发新的并记数。 */
function claimGuid(el: Element, gc: GuidCtx): string {
  const g = fileGuid(el);
  if (g !== null && !gc.seen.has(g)) { gc.seen.add(g); return g; }
  if (g === null) gc.issuedMissing++; else gc.reissuedDuplicate++;
  let fresh = gc.issue();
  while (gc.seen.has(fresh)) fresh = gc.issue();
  gc.seen.add(fresh);
  return fresh;
}
/** 不认识的元素的 GUID 先占（它的元素一个字不改，所以别的节点让它）。走整个图层栈；返回 元素 → 它在内存里的 GUID（自己没有、或者和别的不认识的元素重复 = 以后再发）。 */
function claimUnknownElementGuids(stackEl: Element, gc: GuidCtx, out: Map<Element, string>): void {
  for (const k of [...stackEl.children]) {
    const tag = elemTag(k);
    if (tag === "stack") { claimUnknownElementGuids(k, gc, out); continue; }
    if (tag === "layer") continue;
    const g = fileGuid(k);
    if (g !== null && !gc.seen.has(g)) { gc.seen.add(g); out.set(k, g); }
  }
}
/**
 * 一个读不了的元素 → 整个元素的 XML 文字 + 给界面显示的两个词。
 *   外面的图层组上声明的前缀，元素里用到了、自己又没声明的：把声明补到这个元素上（和袋子同一个理由：组被解开、被烤成一张图层之后它不在那个组里了）。
 *   外面的图层组的 x / y（off）：是 <layer> 就加到它自己的 x / y 上（和读得了的图层同一个做法：组不存位移、写的时候组不写 x / y）；
 *   不认识的元素不动——这一版不知道它的 x / y 是什么意思（它在一个带位移的组里时，那个位移这一版带不到它身上）。
 */
function parseUnreadable(el: Element, why: UnreadableStackNode["why"], off: { x: number; y: number }, groupNs: ReadonlyMap<string, string>, pc: ParseCtx): ParsedUnreadable {
  const isLayer = why === "layer-source-not-png";
  const override = new Map<string, string>();
  // GUID：读不了的 <layer> 是图层，定下来的 GUID 写到这个元素的 weebpaint:guid 上（存了再开不变）；不认识的元素一个字不改，
  //   它自己的 GUID 在 claimUnknownElementGuids 里占过了，没占到的在内存里发一个（不进文件，不记数）。
  let guid: string;
  if (isLayer) { guid = claimGuid(el, pc.guid); override.set("weebpaint:guid", guid); }
  else {
    const own = pc.unknownGuids.get(el);
    if (own !== undefined) guid = own;
    else { guid = pc.guid.issue(); while (pc.guid.seen.has(guid)) guid = pc.guid.issue(); pc.guid.seen.add(guid); }
  }
  if (isLayer && (off.x !== 0 || off.y !== 0)) {
    override.set("x", String(intAttr(el, "x") + off.x));
    override.set("y", String(intAttr(el, "y") + off.y));
  }
  const used = new Set<string>();
  serializeElement(el, new Set(), used);
  const extra: AttrPair[] = [];
  for (const p of used) { const uri = groupNs.get(p); if (uri !== undefined) extra.push([`xmlns:${p}`, uri]); }
  return {
    unreadable: true,
    guid,
    xml: serializeElement(el, new Set(), new Set(), { override, extra }),
    why, tag: el.tagName, name: el.getAttribute("name") ?? "",
    src: isLayer ? (el.getAttribute("src") || "") : null,
  };
}
type LayerSourceReadable = (src: string) => boolean;
interface ParseCtx { readonly readable: LayerSourceReadable; readonly guid: GuidCtx; readonly unknownGuids: ReadonlyMap<Element, string> }
function parseNode(el: Element, off: { x: number; y: number }, groupNs: ReadonlyMap<string, string>, pc: ParseCtx): ParsedNode {
  const tag = elemTag(el);
  if (tag !== "stack" && tag !== "layer") return parseUnreadable(el, "unknown-element", off, groupNs, pc);
  if (tag === "layer" && !pc.readable(el.getAttribute("src") || "")) return parseUnreadable(el, "layer-source-not-png", off, groupNs, pc);
  const isStack = tag === "stack";
  const rawOp = el.getAttribute("composite-op") || "svg:src-over";
  // <layer> 里面的子元素这一版一个都不读，全带着；<stack> 里面不是图层、不是组的元素是读不了的节点（上面已经分出去了）。
  const carried = collectCarried(el, isStack ? KNOWN_GROUP_ATTRS : KNOWN_LAYER_ATTRS, isStack ? null : () => true, groupNs);
  const common: ParsedCommon = {
    guid: claimGuid(el, pc.guid),   // 组先于它的子节点占（下面才递归）
    name: el.getAttribute("name") ?? "",   // 没有 name = 空（界面上显示兜底名，不写进文件）
    opacity: parseFloat(el.getAttribute("opacity") || "1"),
    visible: (el.getAttribute("visibility") || "visible") === "visible",
    mode: canvasModeFromOra(rawOp),
    clippingMask: wpAttr(el, "clipping") === "true",
    isActive: wpAttr(el, "active") === "true",
    ...(carried ? { carried } : {}),
    ...(knownOraCompositeOp(rawOp) ? {} : { unknownCompositeOp: rawOp }),
  };
  if (isStack) {
    // 组 mode 按 ORA baseline 隔离规则反推（standard isolation 属性）：
    //   composite-op≠src-over → 该混合模式（本就隔离）；src-over 时 isolation=isolate→正常(隔离)、auto/缺→穿透。
    const compositeOp = el.getAttribute("composite-op") || "svg:src-over";
    const isolation = el.getAttribute("isolation") || "auto";
    const mode = compositeOp !== "svg:src-over"
      ? canvasModeFromOra(compositeOp)
      : (isolation === "isolate" ? "source-over" : "pass-through");
    const ns = new Map(groupNs);
    for (const [k, v] of attrPairs(el)) if (k.startsWith("xmlns:")) ns.set(k.slice(6), v);
    return { ...common, mode, isGroup: true, children: parseChildren(el, { x: off.x + intAttr(el, "x"), y: off.y + intAttr(el, "y") }, ns, pc) };
  }
  return {
    ...common,
    isGroup: false,
    src: el.getAttribute("src") || "",
    x: parseInt(el.getAttribute("x") || "0", 10) + off.x,
    y: parseInt(el.getAttribute("y") || "0", 10) + off.y,
    lockAlpha: wpAttr(el, "lock-alpha") === "true",
    isReference: wpAttr(el, "reference") === "true",
  };
}
// 一个 stack 的直接子节点 → bottom-first spec 数组。
//   XML 是 top-first（spec 顺序），doc 内部 [0]=bottom，所以 reverse。
//   每个子元素都占一个位置：<layer>、<stack>，和这一版不认识的元素（读不了的节点）。
function parseChildren(stackEl: Element, off: { x: number; y: number }, groupNs: ReadonlyMap<string, string>, pc: ParseCtx): ParsedNode[] {
  const kids = [...stackEl.children];
  kids.reverse();
  return kids.map((k) => parseNode(k, off, groupNs, pc));
}

/** <image> 上的背景（规矩见文件头）。 */
function parseBackground(image: Element): PaintingBackground {
  const c = image.getAttribute(BG_COLOR_ATTR), v = image.getAttribute(BG_VISIBILITY_ATTR);
  if (c === null && v === null) return NO_BACKGROUND;
  return cleanBackground({
    ...(c === null ? {} : isBackgroundColor(c) ? { color: c } : { unreadColor: c }),
    visible: v === "visible",
    ...(v === null || v === "visible" || v === "hidden" ? {} : { unreadVisibility: v }),
  });
}

/** opts.layerSourceReadable：<layer> 的 src 指的文件这一版读不读得了（调用方看 zip 里那个文件的开头）；答「读不了」的 <layer> 成为读不了的节点。不给 = 都当读得了。
 *  opts.newGuid：发新 GUID 的来源（不给 = common/guid.ts 的 newGuid）。 */
export function parseStackXml(xmlText: string, opts: { layerSourceReadable?: LayerSourceReadable; newGuid?: () => string } = {}): {
  w: number; h: number; nodes: ParsedNode[]; wroteWith: string | null; formatVersion: number; formatStamp: Stamp;
  /** 这一次读发了几个新的 GUID：missing = 文件里没有（老画、别的程序存的画）或者写法不对；duplicate = 和前面的节点重复、换掉了。 */
  guidsIssued: { missing: number; duplicate: number };
  /** <image> 的 xres / yres 原文；文件里没有 = null。 */
  xres: string | null; yres: string | null;
  /** <image> 和根 <stack> 上带着的（根 <stack> 的属性整个在里面，所以只要有根 <stack> 就不是空的）。 */
  stackXmlCarried: StackXmlCarried;
  /** 这幅画的背景。文件里两个属性都没有 = 不显示、没有颜色（NO_BACKGROUND）。 */
  background: PaintingBackground;
} {
  const dom = new DOMParser().parseFromString(xmlText, "application/xml");
  const err = dom.querySelector("parsererror");
  if (err) throw new Error("stack.xml parse failed: " + err.textContent);
  const image = dom.querySelector("image");
  if (!image) throw new Error("stack.xml missing <image>");
  const w = parseInt(image.getAttribute("w") || "0", 10);
  const h = parseInt(image.getAttribute("h") || "0", 10);
  if (!w || !h) throw new Error("stack.xml <image> w/h invalid");
  // root <stack>（image 的直接子 stack）。递归建树。
  // 根 <stack> 的 x / y 这一版不读、整个带着（和它别的属性一起），不加到图层上。
  const imageKids = [...image.children];
  const rootStack = imageKids.find((c) => elemTag(c) === "stack");
  const gc: GuidCtx = { seen: new Set(), issue: opts.newGuid ?? newGuid, reissuedDuplicate: 0, issuedMissing: 0 };
  const unknownGuids = new Map<Element, string>();
  if (rootStack) claimUnknownElementGuids(rootStack, gc, unknownGuids);
  const pc: ParseCtx = { readable: opts.layerSourceReadable ?? (() => true), guid: gc, unknownGuids };
  const nodes = rootStack ? parseChildren(rootStack, { x: 0, y: 0 }, new Map(), pc) : [];
  // <image> 下面除了根 <stack> 的子元素都带着，分成根 <stack> 之前的和之后的（没有根 <stack> = 都算之后的）。
  const rootAt = rootStack ? imageKids.indexOf(rootStack) : -1;
  const noNs: ReadonlyMap<string, string> = new Map();
  const beforeUsed = new Set<string>();
  const imageChildrenBeforeRootStack = imageKids.slice(0, Math.max(rootAt, 0)).map((c) => serializeElement(c, new Set(), beforeUsed));
  const imageBag = collectCarried(image, KNOWN_IMAGE_ATTRS, (c) => c !== rootStack && imageKids.indexOf(c) > rootAt, noNs);
  const stackXmlCarried: StackXmlCarried = {
    ...(imageBag ? { image: imageBag } : {}),
    imageChildrenBeforeRootStack,
    rootStackAttrs: rootStack ? attrPairs(rootStack) : [],
  };
  const wroteWith = wpAttr(image, "wrote-with") || null;
  const formatStamp = readOraStamp({ format: wpAttr(image, "format"), minor: wpAttr(image, "format-minor"), patch: wpAttr(image, "format-patch") });   // 无戳（改名前存量）= 0.0.0
  return { w, h, nodes, wroteWith, formatVersion: formatStamp.major, formatStamp, guidsIssued: { missing: gc.issuedMissing, duplicate: gc.reissuedDuplicate }, xres: image.getAttribute("xres"), yres: image.getAttribute("yres"), stackXmlCarried, background: parseBackground(image) };
}
