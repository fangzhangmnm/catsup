// OpenRaster (.ora) encode / decode。
//
// 标准：https://www.openraster.org/baseline/file-layout-spec.html
//
// .ora 是一个 zip，内部布局：
//   mimetype                 ASCII "image/openraster"（STORE，首个 entry）
//   stack.xml                XML 描述 <image><stack><layer .../></stack></image>
//   data/<guid>.png          每层的 PNG bitmap（任意尺寸，由 stack.xml 的 x/y 决定位置；照这一层的 GUID 起名，ORA 4 工单第 3 刀）
//   mergedimage.png          整图合成预览（OneDrive 缩略图 / 其他 reader 兜底用）
//   .weebpaint/timelapse/timelapse.mp4 可选：timelapse 录像（直接可播；spec=ai-docs/20260819-timelapse-spec.md）
//   .weebpaint/timelapse/timelapse.json 可选：录制状态（开关 sticky/取景框 pin/n/motionSamples）
//   .weebpaint/references/    参考窗（format 3 起独立目录：manifest.json + r<i>.<ext>；契约归 @internal/reference-window）
//   .weebpaint/workbench/editor-state.json  desk
//   （`.weebpaint/` 一家一个文件夹 = format 4，ORA 4 工单第 5 刀；路径的常量在 format/layout.ts）
//   Thumbnails/thumbnail.png 小缩略图（最长边 ≤ 256，规范要求）——**必须最后 entry**（云端 byte-range 尾窗契约）
// 读端只认这一种布局：历史布局由 format/layout.ts 归一化（那张表是过去散在这里的全部兼容分支）。
//
// 我们的层 bbox 直接对应 spec 的 x / y / 自带尺寸 PNG —— 零转换。
//
// composite-op 映射：
//   "source-over"     → svg:src-over
//   "multiply"        → svg:multiply
//   ...（先只支持 source-over，phase 1 没图层 mode）
//
// **注意**：blob 全是 Uint8Array 传给 zip.js。Canvas.toBlob 拿到 Blob，需要
// arrayBuffer() 转 Uint8Array。

// C7：backend 不 import error-badge（DOM funnel 是壳知识）——良性告警走注入槽，
// 壳 boot 接 error-badge funnel（app.ts；同 tiles/ setTilePoolLeakReporter 模式）。headless 默认静默。
let _oraLog: (msg: string) => void = () => {};
export function setOraLogReporter(fn: (msg: string) => void): void { _oraLog = fn; }
const reportError = (err: unknown, _level?: string) => _oraLog(String(err instanceof Error ? err.message : err));
import { zipPack, zipUnpack } from "./zip.ts";
import { normalizeLayout, REFERENCES_DIR, DESK_PATH, TIMELAPSE_MP4_PATH, TIMELAPSE_JSON_PATH } from "./format/layout.ts";
import type { Stamp } from "./format/migrate.ts";
import { areaResampleBytes } from "./algorithms/resample-bytes.ts";
import { defringeAlphaZero } from "./algorithms/defringe.ts";
import { newGuid } from "../common/guid.ts";
import { encodePngFromBytes, decodePngToBytes } from "./png-codec.ts";
// 纯树↔stack.xml 序列化（嵌套组 + id + active）抽到独立深模块（无 canvas 依赖，可纯 node 测）。
import { buildStackXml, layerWritePlan, parseStackXml } from "./ora-stack-xml.ts";
import type { ParsedNode, CarriedXml, StackXmlCarried, UnreadableStackNode } from "./ora-stack-xml.ts";
import type { PaintingData, PaintingDataNode, PaintingDataLeaf } from "./workpiece/painting-workpiece.ts";
import { SharedPixels, type LayerPngs } from "./workpiece/frozen-painting.ts";
import type { PaintingBackground } from "../common/painting-background.ts";

// encode 消费面（T3b-2 起纯结构 duck-type）：叶必须带 getImageData（v0.6.44 真机教训——unsafe cast
// 曾把缺方法漏过 tsc）。activeId/referenceLayerId 必填（v0.7.8 FrozenDoc 漏抄 referenceLayerId 教训）。
// 三种来源同形直入：PaintingView 活 view 节点（导出路径）/ exportData 冻结快照经
// paintingDataToEncodeDoc（保存路径）/ 测试手搭。
/** 节点上带着的（stack.xml 里这一版不读的属性和子元素、不认识的 composite-op 的原文）：编码器原样写回。 */
interface EncodeCarried { carried?: CarriedXml; unknownCompositeOp?: string }
/** id = 内存里的句柄（只用来对上 activeId / referenceLayerId，不进文件）；guid = 文件里的身份（写成 weebpaint:guid，像素文件照它起名）。
 *  guid 没有 / 写法不对 / 和前面的重复 = 那个节点不写 weebpaint:guid、像素文件叫 data/layer-<第几个>.png，经 warn 报一句（编码器不自己发 GUID）。 */
export interface EncodeLeaf extends EncodeCarried {
  isGroup: false; id: number; guid?: string; name: string; visible: boolean; opacity: number; mode: string;
  clippingMask: boolean; lockAlpha: boolean;
  bboxX: number; bboxY: number; bboxW: number; bboxH: number;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
  /** 这个图层编好的 PNG 留在哪：get 交回的 = 同样的像素上次编的，原样用、不再编；编了新的交给 put。没有 = 每次都编。 */
  encoded?: { get(): Uint8Array | null; put(png: Uint8Array): void };
}
export interface EncodeGroup extends EncodeCarried {
  isGroup: true; id: number; guid?: string; name: string; visible: boolean; opacity: number; mode: string;
  clippingMask: boolean; children: EncodeNode[];
}
/** 读不了的节点（第 2 刀）：整个元素原样写回它在图层栈里的位置，它指着的文件原样写进 zip。 */
export interface EncodeUnreadable { id?: number; guid?: string; unreadable: UnreadableStackNode }
export type EncodeNode = EncodeLeaf | EncodeGroup | EncodeUnreadable;
const isEncodeUnreadable = (n: EncodeNode): n is EncodeUnreadable => "unreadable" in n;
type EncodeDoc = {
  width: number; height: number; layers: readonly EncodeNode[];
  activeId: number | null; referenceLayerId: number | null;
  xres?: string; yres?: string; stackXmlCarried?: StackXmlCarried;
  /** 这幅画的背景（一个颜色、一个眼睛）：写在 stack.xml 的 <image> 上。没有这个键 = 不写那两个属性。合成图带不带背景色是调用方渲 mergedBytes 时的事，编码器不垫。 */
  background?: PaintingBackground;
};
const encodeCarriedOf = (n: EncodeCarried & { guid?: string }): EncodeCarried & { guid?: string } => ({
  ...(n.guid !== undefined ? { guid: n.guid } : {}),
  ...(n.carried ? { carried: n.carried } : {}),
  ...(n.unknownCompositeOp !== undefined ? { unknownCompositeOp: n.unknownCompositeOp } : {}),
});

function flattenEncodeLeaves(nodes: readonly EncodeNode[]): EncodeLeaf[] {
  const out: EncodeLeaf[] = [];
  const walk = (ns: readonly EncodeNode[]) => { for (const n of ns) { if (isEncodeUnreadable(n)) continue; if (n.isGroup) walk(n.children); else out.push(n); } };
  walk(nodes);
  return out;
}
/** 读不了的节点指着的文件（按图层栈的先后；同一个路径只留第一份）。 */
function unreadableFiles(nodes: readonly EncodeNode[]): { path: string; bytes: Uint8Array }[] {
  const out: { path: string; bytes: Uint8Array }[] = [], seen = new Set<string>();
  const walk = (ns: readonly EncodeNode[]) => {
    for (const n of ns) {
      if (isEncodeUnreadable(n)) { for (const f of n.unreadable.files) if (!seen.has(f.path)) { seen.add(f.path); out.push({ path: f.path, bytes: f.bytes }); } }
      else if (n.isGroup) walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

/** exportData 冻结快照 → encode 消费面（保存路径的 freezeDocForEncode 后继；bytes 已当场拷出，
 *  getImageData = 纯切片，无 canvas、无追写风险）。要的正好是整块 = 直接交那一块，不再拷（只读）。
 *  pngs = 每个图层上次编好的 PNG（只对拿着图块的图层有用：认得出像素变没变）。 */
export function paintingDataToEncodeDoc(data: PaintingData, pngs?: LayerPngs): EncodeDoc {
  const leafView = (n: PaintingDataLeaf): EncodeLeaf => {
    const px = n.pixels;
    return {
      isGroup: false, id: n.id!, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode,
      clippingMask: n.clippingMask, lockAlpha: n.lockAlpha, ...encodeCarriedOf(n),
      bboxX: px?.rect.x ?? 0, bboxY: px?.rect.y ?? 0, bboxW: px?.rect.w ?? 0, bboxH: px?.rect.h ?? 0,
      ...(pngs && px instanceof SharedPixels ? { encoded: { get: () => pngs.get(n.id!, px), put: (png: Uint8Array) => pngs.put(n.id!, px, png) } } : {}),
      getImageData(x: number, y: number, w: number, h: number): ImageData {
        const whole = px !== null && x === px.rect.x && y === px.rect.y && w === px.rect.w && h === px.rect.h;
        const out = (whole ? px.bytes : new Uint8ClampedArray(w * h * 4)) as Uint8ClampedArray<ArrayBuffer>;
        if (px && !whole) {
          const { rect, bytes } = px;
          for (let row = 0; row < h; row++) {
            const sy = y + row - rect.y;
            if (sy < 0 || sy >= rect.h) continue;
            const cx0 = Math.max(x, rect.x), cx1 = Math.min(x + w, rect.x + rect.w);
            if (cx1 <= cx0) continue;
            const srcOff = (sy * rect.w + (cx0 - rect.x)) * 4;
            out.set(bytes.subarray(srcOff, srcOff + (cx1 - cx0) * 4), (row * w + (cx0 - x)) * 4);
          }
        }
        return new ImageData(out, w, h);
      },
    };
  };
  const walk = (ns: readonly PaintingDataNode[]): EncodeNode[] => ns.map((n): EncodeNode =>
    "unreadable" in n ? { ...(n.id !== undefined ? { id: n.id } : {}), ...(n.guid !== undefined ? { guid: n.guid } : {}), unreadable: n.unreadable }
    : "children" in n
      ? { isGroup: true, id: n.id!, name: n.name, visible: n.visible, opacity: n.opacity, mode: n.mode, clippingMask: n.clippingMask, ...encodeCarriedOf(n), children: walk(n.children) }
      : leafView(n));
  return {
    width: data.width, height: data.height, layers: walk(data.nodes),
    activeId: data.activeId ?? null, referenceLayerId: data.referenceLayerId ?? null,
    ...(data.xres !== undefined ? { xres: data.xres } : {}),
    ...(data.yres !== undefined ? { yres: data.yres } : {}),
    ...(data.stackXmlCarried ? { stackXmlCarried: data.stackXmlCarried } : {}),
    ...(data.background ? { background: data.background } : {}),
  };
}
// ---- 参考窗（format 3）：本 codec 对参考目录**零知识**——整个 `.weebpaint/references/` 原样进出，
//   命名 / 清单 / 版本 / 迁移全在 @internal/reference-window 库里（壳层 side-windows 调它）。
/** 参考目录的文件表：路径 → 字节（路径全在 REFERENCES_DIR 下）。 */
export type ReferenceFiles = Map<string, Uint8Array>;

// ---- 没人认领的 entry 带着（ORA 4 工单第 2 刀，2026-12-15；之前只带 `.weebpaint/` 下面的 = 家族格式版本纪律 §3，F-69）：
//   zip 里这一版不认识、也没有被哪个读了的图层指着的文件，不管在哪个目录，读进来原样收着、保存时原路径原样写回（排在缩略图之前）。
//   「这一版认识的」= 下面这张表里写端自己写的（mimetype、stack.xml、两张预览图、`.weebpaint/` 下认识的三个、参考目录）
//     + 读了的图层的像素文件 + 读不了的图层指着的文件（那些跟着节点走：UnreadableStackNode.files）。
//   旧轨 webpaint/state.json 这一版只读不写，也在没人认领的里面：原样留着。
export const WEEBPAINT_DIR = ".weebpaint/";
export const KNOWN_WEEBPAINT_ENTRIES: readonly string[] = [TIMELAPSE_MP4_PATH, TIMELAPSE_JSON_PATH, DESK_PATH];
/** 写端自己写的、名字固定的 entry。 */
const WRITER_FIXED_ENTRIES: readonly string[] = ["mimetype", "stack.xml", "mergedimage.png", "Thumbnails/thumbnail.png"];
export type ExtraEntries = Map<string, Uint8Array>;
/** 这个路径能不能当「没人认领的 entry」带着：不是目录、不是写端自己写的名字、不在参考目录里。 */
const isCarriableEntryPath = (p: string): boolean =>
  !p.endsWith("/") && !WRITER_FIXED_ENTRIES.includes(p) && !KNOWN_WEEBPAINT_ENTRIES.includes(p) && !p.startsWith(REFERENCES_DIR + "/");

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** 开头是不是 PNG 的签名（8 个字节）。签名对、后面解不开 = 坏了的 PNG，照样报错，不算读不了的图层。 */
const hasPngSignature = (b: Uint8Array): boolean => b.length >= 8 && PNG_SIGNATURE.every((v, i) => b[i] === v);

// encode opts：wroteWith 必填（C7：版本戳是壳知识，backend 不 import version.ts）+ 可选 WeebPaint 私有扩展。
interface EncodeOpts {
  wroteWith: string;   // stack.xml weebpaint:wrote-with 版本戳（壳传 WEEBPAINT_VERSION；backend 装配传注入的 appVersion）
  /** 报一句的口（有节点没有能写的 GUID：不写 weebpaint:guid、读回来发新的）。不给 = 不报。 */
  warn?: (msg: string) => void;
  /** 合成图（调用方渲好的 straight RGBA 字节）：`mergedimage.png` 和缩略图从它出（编码器写之前自己 defringe，交没填过的；交来的字节不会被改）。没交（缺 / null）= 抛，除非明写了 `whenNoMergedImage`。
   *  可以写成函数：叫编码器的那一下（第一次 await 之前）当场叫一次，编完两张预览图就放掉，不和图层的像素一起占着内存。 */
  mergedBytes?: MergedImage | null | (() => MergedImage | null);
  /** 明写「这一次可能交不出合成图，交不出时写一张全透明的占位图」（2026-12-15，三维绘制第 38 刀）。
   *  不写这一项又没交 `mergedBytes` = 抛 —— 编码器不替调用方静默写空的预览图。交了 `mergedBytes` 时这一项不起作用。 */
  whenNoMergedImage?: "write-transparent-placeholder";
  /** 参考目录（format 3）：路径 → 字节，原样写入；路径必须在 .weebpaint/references/ 下（不透明，codec 不解释）。 */
  referenceFiles?: Map<string, Uint8Array | Blob>;
  /** desk.Serialize() → .weebpaint/editor-state.json（desk per-doc；不向后兼容旧轨 webpaint/state.json）。
   *  字节 = 原样带回（desk 的 major 比本版新：读不了也不许改，session-state 把文件里的原字节递回来）。 */
  desk?: object | Uint8Array;
  /** zip 里没人认领的 entry（decode 的 _extraEntries），原路径原样写回。路径不许是写端自己写的那些（写了 = 抛）。 */
  extraEntries?: ExtraEntries;
  // timelapse 录像（spec=ai-docs/20260819-timelapse-spec.md，ora entry consent 2026-08-19）：
  //   mp4 = 直接可播的完整录像（TimelapseDocState.serializeForSave 产物；空 Uint8Array=还没帧，只落 json）
  timelapse?: { json: string; mp4: Uint8Array } | null;
}
// decode 产物（T3b-2）：plain data（wp2.load 灌入）+ WeebPaint 私有 sidecar 随行。
// 字段名沿旧 DecodedDoc 下划线惯例——session-state 消费面零改名。
export interface DecodedPainting {
  data: PaintingData;
  /** 参考目录原样（布局归一化之后的路径）；没有参考 → 空表。壳层交给 @internal/reference-window 解。 */
  _referenceFiles: ReferenceFiles;
  /** 读端做了哪些布局搬动（人话；空 = 文件本来就是当前布局）。壳层记日志用。 */
  _layoutMigrated: string[];
  _weebpaintState?: unknown;
  _editorState?: unknown;   // .weebpaint/editor-state.json → desk.Unserialize()
  _editorStateBytes?: Uint8Array;   // 同一 entry 的原字节（desk major 比本版新时原样带回用）
  /** zip 里没人认领的 entry（不管在哪个目录；见 isCarriableEntryPath 上面的说明），保存时原样写回。没有 → 空表。 */
  _extraEntries: ExtraEntries;
  /** 这份画里读不了的节点（按图层栈从下到上）：壳拿它在打开时说一句。没有 → 空。 */
  _unreadableNodes: { why: UnreadableStackNode["why"]; tag: string; name: string }[];
  _timelapseJson?: string;      // .weebpaint/timelapse.json 原文（TimelapseDocState.restore 消费，含自愈）
  _timelapseMp4?: Uint8Array;   // timelapse.mp4 原字节（新家 .weebpaint/ 优先，根目录兜底）
  _wroteWith: string | null;
  _formatVersion: number;   // stack.xml weebpaint:format = ora 的 major（无戳存量 = 0）
  _formatStamp: Stamp;      // ora 的完整拍子（format / format-minor / format-patch；backend/format/migrate.ts 判）
  /** 这一次读发了几个新的 GUID（ORA 4 工单第 3 刀）：missing = 文件里没有或者写法不对（老画、别的程序存的画，每个节点一个）；
   *  duplicate = 文件里和前面的节点重复、换掉了的。壳在 duplicate 不是 0 时说一句。 */
  _guidsIssued: { missing: number; duplicate: number };
  /** 这份画里这一版不认识的 composite-op（原文，不重复，按读到的先后）：那些图层合成时当正常、原文带着。壳拿它在打开时说一句。没有 → 空。 */
  _unknownCompositeOps: string[];
  /** 背景的两个属性里这一版读不了的值的原文（ORA 4 工单第 4 刀）：原样带着，合成时当没有颜色 / 不显示。都读得了 → 空对象。 */
  _unreadBackground: { color?: string; visibility?: string };
}
// 加密对本 codec **不可见**（v235 起）：encode 永远出明文 ora、decode 永远收明文 ora。
// 包壳/解壳全在 store 深模块（flow.save/load/push/pull 自动处理；密码经 crypt seam）。
// 拿到加密容器字节请先走 store.unseal / flow.load，别直接喂这里（会报「缺 stack.xml」）。

// ---- 工具 ----

// （canvasToPngBytes 已收进 src/png-codec.ts 止血 facade——PNG 编解码唯一接缝，库外禁越狱 canvas。）

function bytesToString(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}

// ---- encode：PaintDoc → .ora Blob ----

/** 缩略图自适应：先按 256 编码，超 70KB 降 192，再超降 128，最后档不论大小都收。
 *  cloud-thumbs.js suffix budget = 80KB；留 ~10KB 给 zip 尾巴（CD + EOCD + 扫描余量）→ thumb ≤ 70KB
 *  返 png: Uint8Array。
 *  C3：全字节管线——缩小走 areaResampleBytes（面积平均 = 抗锯齿正解，α 加权；旧 canvas
 *  step-halving 是它的近似，细线稿狗牙教训同样成立）。
 */
type MergedImage = { data: Uint8ClampedArray; w: number; h: number };

/** 合成图里 alpha 为 0 的 texel 的 RGB 用 defringe 填满之后的一份（alpha 一个字节不动）。
 *  调用方交来的字节不改：要填 = 先抄一份再填；没有 alpha 为 0 的 texel、或者整张都是 alpha 为 0（没有颜色可抄）= 原样交回、不抄。
 *  预览图（mergedimage.png、缩略图）是给别的程序看的，写出去之前都过这里；图层的像素不过（图层里是人画的）。
 *  家族根 CLAUDE.md「导出给别的程序的图要 defringe」；ORA 这两张图只在这个文件里填，调用方不填（三维绘制第 39 刀，2026-12-15）。 */
function withAlphaZeroFilled(img: MergedImage): MergedImage {
  const d = img.data, n = img.w * img.h;
  let zero = false, some = false;
  for (let p = 0; p < n && !(zero && some); p++) { if (d[p * 4 + 3] === 0) zero = true; else some = true; }
  if (!zero || !some) return img;
  const copy = new Uint8ClampedArray(d);
  defringeAlphaZero(copy, img.w, img.h);
  return { data: copy, w: img.w, h: img.h };
}

/** 缩略图：从没填过的合成图缩（面积平均按 alpha 加权，填进去的颜色不参与），缩完再 defringe；不用缩 = 直接用填过的那一份。 */
async function renderThumbnailAdaptive(merged: MergedImage, filled: MergedImage, maxBytes = 71680) {
  const sizes = [256, 192, 128];
  let lastPng: Uint8Array | null = null;
  for (let i = 0; i < sizes.length; i++) {
    const scale = Math.min(1, sizes[i] / Math.max(merged.w, merged.h));
    const tw = Math.max(1, Math.round(merged.w * scale));
    const th = Math.max(1, Math.round(merged.h * scale));
    let px = filled.data;
    if (scale < 1) { px = areaResampleBytes(merged.data, merged.w, merged.h, tw, th); defringeAlphaZero(px, tw, th); }
    const png = await encodePngFromBytes(px, tw, th);
    lastPng = png;
    if (png.byteLength <= maxBytes) return png;
  }
  // 都超：用最小尺寸的结果
  return lastPng!;
}

/** 合成图和缩略图的 PNG。单独一个函数：出去之后合成图那几份整张的字节就没有人拿着了。 */
async function encodePreviews(doc: EncodeDoc, opts: EncodeOpts): Promise<{ mergedPng: Uint8Array; thumbPng: Uint8Array }> {
  const given = typeof opts.mergedBytes === "function" ? opts.mergedBytes() : opts.mergedBytes;
  if (!given && opts.whenNoMergedImage !== "write-transparent-placeholder") {
    throw new Error("encodeDocToOra: no merged image given (opts.mergedBytes). Pass the composited bytes, or state whenNoMergedImage: \"write-transparent-placeholder\" explicitly to write a fully transparent mergedimage.png and thumbnail.");
  }
  const merged = given
    ?? { data: new Uint8ClampedArray(doc.width * doc.height * 4), w: doc.width, h: doc.height };
  // 预览图写出去之前 defringe（alpha 为 0 的 texel 的 RGB 填成最近的不透明颜色）：ORA 的两张预览图只在这里填，调用方交没填过的合成图。
  const filled = withAlphaZeroFilled(merged);
  const mergedPng = await encodePngFromBytes(filled.data, filled.w, filled.h);
  // thumb：自适应尺寸 256→192→128，目标 ≤ 80KB（让云端 48KB suffix 大概率命中）
  const thumbPng = await renderThumbnailAdaptive(merged, filled);
  return { mergedPng, thumbPng };
}

/** doc → Blob (.ora)
 *
 * ══ zip 布局契约（format 4，2026-12-15 ORA 4 工单；format 3 = 2026-09-29 持久化立宪；format 2 = 2026-08-30 user 拍板；动布局必须上报+附目录表 = CLAUDE.md 纪律）══
 * 终态目录表（写端唯一形状）：
 *   mimetype                              ← ORA spec 强制第一
 *   stack.xml                             ← 结构 + wrote-with / weebpaint:format；<image> 上有背景（weebpaint:background-color / -visibility，ORA 4 工单第 4 刀）
 *   mergedimage.png                       ← spec；背景显示时带背景色、不透明；不显示时保留 alpha，alpha 为 0 的 texel 的 RGB 是 defringe 填的（2026-12-15）
 *   data/<guid>.png × N                   ← spec；人画的像素原样，不填；照图层的 GUID 起名（ORA 4 工单第 3 刀；之前是 data/layer<id>.png）
 *   <读不了的图层指着的文件>              ← 原路径原样（第 2 刀）
 *   .weebpaint/timelapse/timelapse.mp4 / .json ← 录像（format 4 起住自己的文件夹；format 2、3 时直接在 .weebpaint/ 下）
 *   .weebpaint/references/manifest.json   ← 参考窗清单（format 3；契约归 @internal/reference-window）
 *   .weebpaint/references/r<i>.<ext>      ← 参考窗的每张卡（同上，本 codec 不解释）
 *   .weebpaint/workbench/editor-state.json ← desk（format 4 起住 workbench/；format 3 起不再含 refPanels）
 *   <没人认领的 entry>                    ← 原路径原样，不管在哪个目录（第 2 刀）
 *   Thumbnails/thumbnail.png              ← spec 强制，恒最后（byte-range 尾窗契约）；同样 defringe 过
 * 心智模型：根目录 = ORA spec 领土；`.weebpaint/` = 不是画的东西，一家一个文件夹（workbench / timelapse / references）；画自己的私有数据写在 stack.xml 里、带 weebpaint: 前缀。
 * **非点 `weebpaint/` 已停写**（format 2）；读端兜底链见 decode 尾部路由表——只读不写、保存即自愈。
 * （旧轨 webpaint/state.json v0.8.21 停写——ADR-0008 §9；decode 读兼容保留存量。）
 */
export async function encodeDocToOra(doc: EncodeDoc, opts: EncodeOpts) {
  // S9：merged 由调用方渲入（opts.mergedBytes，GL 合成字节、与 display 同源；v134 约定保 alpha 不涂底）。
  //   没交 = 抛；调用方明写 whenNoMergedImage 才写全透明的占位图（层数据完整，mergedimage 只是预览件）。
  const { mergedPng, thumbPng } = await encodePreviews(doc, opts);

  // entry 顺序很重要：
  //   1. spec 强制 mimetype 第一
  //   2. Thumbnails/thumbnail.png 故意放最后 → 云端 byte-range thumbnail（v137）
  //      只拉 last 128KB 就能一次性拿到 EOCD + CD + thumbnail data，省 2 次请求
  //   3. mergedimage / layer 是大块，放中间
  // 没人认领的 entry 占着的路径：图层的像素文件不许写到上面（layerWritePlan 会绕开；读不了的节点指着的文件它自己从 doc 里收）。
  const reservedPaths: ReadonlySet<string> = new Set(opts.extraEntries?.keys() ?? []);
  const entries: { path: string; data: string | Uint8Array }[] = [
    { path: "mimetype", data: "image/openraster" },
    { path: "stack.xml", data: buildStackXml(doc, opts.wroteWith, opts.warn, reservedPaths) },
    { path: "mergedimage.png", data: mergedPng },
  ];

  // 只有叶有像素；组无 PNG，结构全在 stack.xml。
  const paths = layerWritePlan(doc, reservedPaths).paths;
  for (const L of flattenEncodeLeaves(doc.layers)) {
    let png = L.encoded?.get() ?? null;
    if (png) { /* 像素没变过：上次编好的原样用 */ }
    else if (L.bboxW > 0 && L.bboxH > 0) {
      // v0.6.42：tiles 字节直读进 codec facade（不再经 L.canvas 物化）
      png = await encodePngFromBytes(L.getImageData(L.bboxX, L.bboxY, L.bboxW, L.bboxH).data, L.bboxW, L.bboxH);
      L.encoded?.put(png);
    } else {
      // 空层 → 1×1 透明 png（C3：直接字节编码；旧 makeBitmap+getContext 的 Chromium 空 canvas 坑随之蒸发）。
      png = await encodePngFromBytes(new Uint8ClampedArray(4), 1, 1);
    }
    // 和 stack.xml 的 src 同一个（layerWritePlan）。取不到 = 两边的走法对不上了：写下去就是一个没名字的像素条目、这一层读不回 → 抛（不拦写出来的东西读不回）
    const path = paths.get(L);
    if (path === undefined) throw new Error(`encodeDocToOra: layer "${L.name}" (GUID ${String(L.guid)}) has no pixel path in the layer plan; refusing to write a layer whose pixels could not be read back`);
    entries.push({ path, data: png });
  }
  // 读不了的节点指着的文件：原路径原样。已经写过的路径不写第二遍（指着 stack.xml 这种写端自己的名字的，文件里有那个名字就够了）；
  //   这一次下面还要写的路径（录像、参考目录、desk）也不写：同一个路径写两份 = zip 打包抛、这幅画存不上。那个路径上留这一版写的那一份。
  const writtenBelow = new Set<string>([
    ...(opts.timelapse ? [TIMELAPSE_JSON_PATH, ...(opts.timelapse.mp4.length > 0 ? [TIMELAPSE_MP4_PATH] : [])] : []),
    ...(opts.referenceFiles?.keys() ?? []),
    ...(opts.desk instanceof Uint8Array || (opts.desk && typeof opts.desk === "object") ? [DESK_PATH] : []),
  ]);
  for (const f of unreadableFiles(doc.layers)) {
    if (!writtenBelow.has(f.path) && !entries.some((e) => e.path === f.path)) entries.push({ path: f.path, data: f.bytes });
  }

  // timelapse 录像：mp4 是大块 → 中部（layer 之后）；和 json 同住 .weebpaint/timelapse/。
  // 两者都必须排在 Thumbnails/thumbnail.png 之前（byte-range 尾窗契约，见下）。zip STORE 不再压（mp4 已是压缩流）。
  if (opts.timelapse) {
    if (opts.timelapse.mp4.length > 0) entries.push({ path: TIMELAPSE_MP4_PATH, data: opts.timelapse.mp4 });
    entries.push({ path: TIMELAPSE_JSON_PATH, data: opts.timelapse.json });
  }

  // 参考目录（format 3）：库编好的一组文件原样写入，顺序照库给的（manifest.json 在前）。
  // Thumbnails/thumbnail.png 放**最后一个 entry**：缩略图 byte-range 提取先拉尾片 80KB，thumbnail 在尾
  //   → 一发命中、零额外请求。故 references / editor-state.json 都排在它之前。
  //   历史：v398 前 reference.png 曾排在 thumbnail 之后，那时库靠「尾部硬扫最后一个 PNG」找缩略图 →
  //   缩略图错显成参考图。v399 起库**按文件名**解 CD 取 entry，位置不再决定对错，但 thumbnail 垫尾仍是
  //   最省 byte-range 的约定。
  if (opts.referenceFiles) {
    for (const [path, data] of opts.referenceFiles) {
      if (!path.startsWith(REFERENCES_DIR + "/")) throw new Error(`[ora] reference file outside ${REFERENCES_DIR}/: ${path}`);
      entries.push({ path, data: data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data });
    }
  }
  // desk struct（desk per-doc）→ .weebpaint/workbench/editor-state.json（旧轨 webpaint/state.json v0.8.21 停写）。
  if (opts.desk instanceof Uint8Array) {
    entries.push({ path: DESK_PATH, data: opts.desk });   // 原字节带回（major 比本版新）
  } else if (opts.desk && typeof opts.desk === "object") {
    entries.push({ path: DESK_PATH, data: JSON.stringify(opts.desk) });
  }
  // 没人认领的 entry：原路径原样写回（缩略图之前）。路径是写端自己写的名字、或者前面已经写过 = 调用方交错了东西 → 抛（写下去就是同一个路径两份）。
  if (opts.extraEntries) {
    for (const [path, data] of opts.extraEntries) {
      if (!isCarriableEntryPath(path) || entries.some((e) => e.path === path)) throw new Error(`[ora] extra entry collides with an entry this version writes itself: ${path}`);
      entries.push({ path, data });
    }
  }

  // thumbnail 末尾（云端 byte-range 优化）——必须是最后一个 entry，见上方 reference.png 注释。
  entries.push({ path: "Thumbnails/thumbnail.png", data: thumbPng as Uint8Array });

  // C7 决定论 encode：entry 时间戳钉死 zip epoch（1980-01-01）——同内容 → 同字节
  // （backend round-trip 锚；云 diff 友好）。zip entry 日期无消费者（同步/peek 全按文件级元数据）。
  return await zipPack(entries, { lastModDate: new Date(Date.UTC(1980, 0, 1, 0, 0, 0)) });
}

// ---- decode：.ora Blob → PaintingData（T3b-2：plain data，wp2.load 灌入）----

/** Blob (.ora 明文) → DecodedPainting（json 形 + 内联 tile 字节 + sidecar）。 */
/** opts.newGuid：发新 GUID 的来源（不给 = common/guid.ts 的 newGuid）；文件里没有 GUID 的节点、和前面重复的节点从它拿。 */
export async function decodeOraToPainting(blob: Blob, opts: { newGuid?: () => string } = {}): Promise<DecodedPainting> {
  // 布局归一化：任何历史布局 → 当前布局（format/layout.ts 那张表）。之后本函数只认一种形状。
  const { files, migrated } = normalizeLayout(await zipUnpack(blob));
  if (!files["stack.xml"]) throw new Error(".ora missing stack.xml");
  // mimetype 检验（友好，不强制）
  if (files["mimetype"]) {
    const m = bytesToString(files["mimetype"]).trim();
    if (m !== "image/openraster") {
      reportError(`[ora] mimetype is not image/openraster: ${m}`, "log");
    }
  }
  const xml = bytesToString(files["stack.xml"]);
  // 读不了的图层（第 2 刀）：<layer> 的 src 指的文件开头不是 PNG 的签名 → 这一层成为读不了的节点（整个元素和那个文件原样带着），别的图层照常读。
  //   文件不在 zip 里不算读不了：照旧在下面报错。
  const meta = parseStackXml(xml, { layerSourceReadable: (src) => { const f = files[src]; return !f || hasPngSignature(f); }, ...(opts.newGuid ? { newGuid: opts.newGuid } : {}) });

  // 内存里的 id：照读的先后（从下到上、组先于它的子节点）从 1 发。文件里的身份是 GUID（parseStackXml 已经定好）；老画里的 weebpaint:id 不读。
  //   「当前图层」「参考图层」两个标记写在节点自己身上，跟着节点。
  let lastId = 0;
  const nextAuto = (): number => ++lastId;
  const idOf = (_spec: ParsedNode): number => nextAuto();

  let activeId: number | null = null;
  let referenceLayerId: number | null = null;

  // 节点上带着的（袋子、不认识的 composite-op 的原文）原样进 plain data。
  const unknownOps: string[] = [];
  const carriedOf = (spec: Exclude<ParsedNode, { unreadable: true }>): { carried?: CarriedXml; unknownCompositeOp?: string } => {
    if (spec.unknownCompositeOp !== undefined && !unknownOps.includes(spec.unknownCompositeOp)) unknownOps.push(spec.unknownCompositeOp);
    return { ...(spec.carried ? { carried: spec.carried } : {}), ...(spec.unknownCompositeOp !== undefined ? { unknownCompositeOp: spec.unknownCompositeOp } : {}) };
  };

  // spec 树 → plain data（递归）。叶按 src 载 PNG 字节；组递归建 children。
  // claimedPaths = 被这一版认领了的 zip 路径（读了的图层的像素文件、读不了的图层指着的文件）；剩下不认识的就是没人认领的 entry。
  const claimedPaths = new Set<string>();
  const unreadableNodes: DecodedPainting["_unreadableNodes"] = [];
  const buildNode = async (spec: ParsedNode): Promise<PaintingDataNode> => {
    const id = idOf(spec);
    if ("unreadable" in spec) {
      const filesOf: { path: string; bytes: Uint8Array }[] = [];
      if (spec.src !== null && files[spec.src]) { filesOf.push({ path: spec.src, bytes: files[spec.src] }); claimedPaths.add(spec.src); }
      unreadableNodes.push({ why: spec.why, tag: spec.tag, name: spec.name });
      return { id, guid: spec.guid, unreadable: { xml: spec.xml, why: spec.why, tag: spec.tag, name: spec.name, files: filesOf } };
    }
    if (spec.isGroup) {
      const children: PaintingDataNode[] = [];
      for (const c of spec.children) children.push(await buildNode(c));
      if (spec.isActive) activeId = id;
      return {
        id, guid: spec.guid, name: spec.name, visible: spec.visible, opacity: spec.opacity, mode: spec.mode,
        clippingMask: !!spec.clippingMask, ...carriedOf(spec), children,
      };
    }
    const png = files[spec.src];
    if (!png) throw new Error(`.ora missing layer PNG: ${spec.src}`);
    claimedPaths.add(spec.src);
    const px = await decodePngToBytes(png);   // v0.6.42：走 codec facade（换 UPNG/自研只改 png-codec.ts）
    if (spec.isActive) activeId = id;
    if (spec.isReference) referenceLayerId = id;
    // 1×1 全透明占位（空层的编码形）→ pixels:null（空叶）；其余整块内联。
    const isBlank = px.w * px.h === 1 && px.data[3] === 0;
    return {
      id, guid: spec.guid, name: spec.name, visible: spec.visible, opacity: spec.opacity, mode: spec.mode,
      clippingMask: !!spec.clippingMask, lockAlpha: !!spec.lockAlpha, ...carriedOf(spec),
      pixels: isBlank ? null : { rect: { x: spec.x, y: spec.y, w: px.w, h: px.h }, bytes: px.data },
    };
  };

  const nodes: PaintingDataNode[] = [];
  for (const spec of meta.nodes) nodes.push(await buildNode(spec));
  if (!nodes.some((n) => !("unreadable" in n))) {
    // 防御：完全空 .ora（或者根上只有读不了的节点）→ 给个默认层（放在最上面）
    nodes.push({ id: nextAuto(), guid: (opts.newGuid ?? newGuid)(), name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null });
  }
  // active 还原：优先 weebpaint:active 标记节点；无标记（旧 .ora）→ 末叶（栈顶）= load 的 firstLeaf
  //   兜底不同——这里显式取末叶，语义沿旧 decodeOraToDoc。
  if (activeId == null) {
    const leaves: number[] = [];
    const walkLeaves = (ns: PaintingDataNode[]) => { for (const n of ns) { if ("unreadable" in n) continue; if ("children" in n) walkLeaves(n.children); else leaves.push(n.id!); } };
    walkLeaves(nodes);
    activeId = leaves.length ? leaves[leaves.length - 1] : null;
  }

  const referenceFiles: ReferenceFiles = new Map();
  const extraEntries: ExtraEntries = new Map();
  for (const p of Object.keys(files)) {
    if (p.startsWith(REFERENCES_DIR + "/")) referenceFiles.set(p, files[p]);
    else if (isCarriableEntryPath(p) && !claimedPaths.has(p)) extraEntries.set(p, files[p]);
  }
  const out: DecodedPainting = {
    data: {
      width: meta.w, height: meta.h, activeId, referenceLayerId, nodes,
      ...(meta.xres !== null ? { xres: meta.xres } : {}),
      ...(meta.yres !== null ? { yres: meta.yres } : {}),
      stackXmlCarried: meta.stackXmlCarried,
      background: meta.background,   // 文件里没有 = 不显示、没有颜色（不猜、不补白）
    },
    _unreadBackground: {
      ...(meta.background.unreadColor !== undefined ? { color: meta.background.unreadColor } : {}),
      ...(meta.background.unreadVisibility !== undefined ? { visibility: meta.background.unreadVisibility } : {}),
    },
    _guidsIssued: meta.guidsIssued,
    _unknownCompositeOps: unknownOps,
    _unreadableNodes: unreadableNodes,
    _referenceFiles: referenceFiles,
    _extraEntries: extraEntries,
    _layoutMigrated: migrated,
    _wroteWith: meta.wroteWith || null,
    _formatVersion: meta.formatVersion,
    _formatStamp: meta.formatStamp,
  };
  // WeebPaint 私货（可有可无）。历史布局已在上面归一化，这里只认当前路径。
  // 旧轨 state.json（v0.8.21 停写，只读；它在没人认领的 entry 里，保存时原样写回）。
  if (files["webpaint/state.json"]) {
    try {
      out._weebpaintState = JSON.parse(bytesToString(files["webpaint/state.json"]));
    } catch (e) {
      reportError(new Error("[ora] webpaint/state.json parse failed: " + String(e)), "log");
    }
  }
  // timelapse：原文/原字节随行（解析与自愈在 TimelapseDocState.restore，codec 不掺语义）。
  const tlJson = files[TIMELAPSE_JSON_PATH];
  if (tlJson) out._timelapseJson = bytesToString(tlJson);
  const tlMp4 = files[TIMELAPSE_MP4_PATH];
  if (tlMp4) out._timelapseMp4 = tlMp4;
  // desk struct（desk per-doc）；缺失（老画作/不向后兼容）→ 留 undefined，adopt 时 reset 到默认。
  const deskJson = files[DESK_PATH];
  if (deskJson) {
    out._editorStateBytes = deskJson;
    try {
      out._editorState = JSON.parse(bytesToString(deskJson));
    } catch (e) {
      reportError(new Error(`[ora] ${DESK_PATH} parse failed: ` + String(e)), "log");
    }
  }
  return out;
}
