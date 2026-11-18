// tools/convert-legacy/selftest-mutations.ts —— 对抗自测：核对（verify.ts）和新库的读法抓不抓得到故意改坏的地方；拆矩阵（placement.ts）拿随机矩阵对。
// 用法：node tools/convert-legacy/selftest-mutations.ts <老文件夹> [--skip=文件名,…]
// 一、改内容：挑一份用得上的老文件 → 转换 → 经新库打开、解锁、在一步里故意改坏一处 → 存成字节 → verify 必须报出不一样（或者新库自己拒收这一改 / 这一存）。
// 二、改 zip：直接改文件的字节（翻一个字节、多塞一个不认识的条目、缩略图改成压过的、丢清单、多一个没人指的块），打开 / 装进来 / 核对必须报错。
// 三、拆矩阵：随机的位置 / 旋转（含 180 度、极小角、绕斜轴）/ 缩放（含镜像）拼成矩阵 → 拆 → 照第三稿的约定乘回去，差 ≤ 1e-9、约定都守；有切变、缩成零的必须抛。
// 四、内置材质转成空（第三十七节）：挑一份网格体有面上了材质的，把它用的一个槽改成老的内置背面材质 → 转换 → 核对全对上，
//    而且新文件里用那一槽的面 .has 是假（直接数几何块里的 .has，不经 verify 的推法）。22 份真文件里没有指着内置材质的面，这一条替它们走一遍。
// 五、没有默认层（第四十一节）：挑一份有两个以上摆放的老文件，加一个人建的层，一个摆放明写在默认层上、一个写在人建的层上 → 转换 → 核对全对上，
//    而且直接数新文件：层表里只有人建的那一行、没有老的默认层 GUID；in_layer 只有一行、指着人建的层。默认层藏着的老文件 = 转换拒收。22 份真文件都只有默认层，这一条替它们走一遍。
// 六、展开比内容自己也抓得到（施工单第四十六节第 3 条）：拿第一条里几种会改变「路径、世界位置、几何」的改坏，只过 expand.ts 的比对（不经 verify），必须报。
// 一条都没抓到 = 退出码 1。某一条在给的文件里找不到能改的东西 = 跳过、照实报。只读老文件，不写任何东西。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写——改坏走新库（表 / 几何 / 贴图 / 工作台各自的写口），zip 那几条用 lib/binary-layout 的 ZipReader / ZipWriter。
// 刀 5 丁（2026-11-18，Claude Opus 5.5，Catsup小弟）：第四稿——树、最上面的物体、摆树那几条换成部件的；几何的属性在定义那一行；加第五条（默认层）。
import fs from "node:fs";
import path from "node:path";
import { readLegacy, type LegacyDoc } from "./read-legacy.ts";
import { convert } from "./convert.ts";
import { verify } from "./verify.ts";
import { compareExpansions } from "./expand.ts";
import { decompose } from "./placement.ts";
import { DESK_PATH } from "./conventions.ts";
import { ProjectFile, blockId, encodeGeometryBlock, THUMBNAIL_PATH, type BlockId } from "../../lib/file-format/index.ts";
import { memorySink, memorySource, readSafetensors, ZipReader, ZipWriter, type Tensor } from "../../lib/binary-layout/index.ts";
import type { Step, Table } from "../../lib/undo-tables/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { BUILTIN_BACK_GUID } from "../../src/identity/guid.ts";
import { OLD_DEFAULT_LAYER } from "./builtins.ts";

const args: string[] = process.argv.slice(2);
const inDir = args.find((a) => !a.startsWith("--"));
if (!inDir) { console.error("usage: node tools/convert-legacy/selftest-mutations.ts <in-dir> [--skip=a,b]"); process.exit(2); }
const skip = new Set((args.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean));
const files = (fs.readdirSync(inDir) as string[]).filter((f) => /\.(glb|catsup)$/i.test(f) && !skip.has(f)).sort();

// ───────────── 找东西的小工具 ─────────────
const live = (t: Table): number[] => { const out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push(r); return out; };
const partBlocks = (f: ProjectFile): BlockId[] => f.blocks().filter((b) => b.kind === "parts").map((b) => b.id);
/** 存部件的块里某张表的第一行（还要满足 pred）。 */
function firstIn(f: ProjectFile, comp: string, pred: (t: Table, r: number, block: BlockId) => boolean = () => true): { block: BlockId; t: Table; r: number } | null {
  for (const b of partBlocks(f)) { const t = f.table(b, comp); for (const r of live(t)) if (pred(t, r, b)) return { block: b, t, r }; }
  return null;
}
/** 实体 e 在这一块里有没有某张表的行。 */
const hasComp = (f: ProjectFile, block: BlockId, comp: string, e: number): boolean => live(f.table(block, comp)).some((r) => f.table(block, comp).col("entity")[r] === e);
/** common 里某种几何的定义的 GUID（几何的块的 GUID = 定义的）。 */
const geometries = (f: ProjectFile, kind: string): string[] => { const g = f.table("common", "definition"), e = f.table("common", "entity"); return live(g).filter((r) => g.text("kind", r) === kind).map((r) => e.guid(g.col("entity")[r])); };
const definitions = (f: ProjectFile): string[] => { const g = f.table("common", "definition"), e = f.table("common", "entity"); return live(g).map((r) => e.guid(g.col("entity")[r])); };
const row = (f: ProjectFile, comp: string, pred: (t: Table, r: number) => boolean = () => true): number | null => { const t = f.table("common", comp); for (const r of live(t)) if (pred(t, r)) return r; return null; };
/** 一个部件 part.in / part.of 指着的定义的 GUID。 */
const inOf = (f: ProjectFile, block: BlockId, pr: number, col: "in" | "of"): string => f.table(block, "entity").guid(f.table(block, "part").col(col)[pr]);
/** 带 scene 记号的实体那几行。 */
const sceneEnts = (f: ProjectFile): Set<number> => { const t = f.table("common", "scene"); return new Set(live(t).map((r) => t.col("entity")[r])); };
/** 带 scene 记号的那个定义（转出来的文件里只有根）。 */
const scene = (f: ProjectFile): string => f.table("common", "entity").guid(f.table("common", "scene").col("entity")[live(f.table("common", "scene"))[0]]);

/** 改一份几何的数组：拷一份（不碰库里的字节）、改、重新编码、replaceGeometry（它会先查规矩，不合 = 库拒收）。 */
type Arr = Map<string, Tensor>;
function editGeometry(kind: string, fn: (a: Arr, meta: Record<string, string>) => boolean): Mutate {
  return (f, s) => {
    for (const g of geometries(f, kind)) {
      const { header, tensors } = readSafetensors(f.bytesOf(blockId("geometry", g)));
      const a: Arr = new Map();
      for (const [n, t] of tensors) if (n !== "padding") a.set(n, { ...t, shape: [...t.shape], data: t.data.slice() } as Tensor);
      const meta = { ...header.meta };
      if (!fn(a, meta)) continue;
      f.replaceGeometry(s, g, encodeGeometryBlock(a, meta));
      return true;
    }
    return false;
  };
}
/** 几何块里的数组（这里只用 F64 / I32 / U8 / BOOL，碰到 I64 = 契约外，直接抛）。 */
const arr = (a: Arr, n: string): Float64Array | Int32Array | Uint8Array | undefined => {
  const d = a.get(n)?.data;
  if (d instanceof BigInt64Array) throw new Error(`${n} is I64, outside the contract`);
  return d;
};
/** 表里一格定长的数：第 r 行的 width 个。 */
const cell = (t: Table, name: string, r: number, width: number): number[] => { const c = t.col(name); return Array.from({ length: width }, (_, k) => c[width * r + k]); };
const setArr = (a: Arr, n: string, dtype: Tensor["dtype"], data: Tensor["data"], width = 1): void => { a.set(n, { dtype, shape: width === 1 ? [data.length] : [data.length / width, width], data } as Tensor); };

// ───────────── 一、改内容 ─────────────
type Mutate = (f: ProjectFile, s: Step, wb: Map<string, Uint8Array | null>) => boolean;
const CASES: [string, Mutate][] = [
  ["部件的位置挪 2 µm", (f, s) => { const x = firstIn(f, "position"); if (!x) return false; const v = cell(x.t, "xyz", x.r, 3); v[0] += 2; x.t.set(s, "xyz", x.r, v); return true; }],
  ["旋转角改 1e-6 度", (f, s) => { const x = firstIn(f, "rotation", (t, r) => t.col("angle")[r] < 180); const y = x ?? firstIn(f, "rotation"); if (!y) return false; y.t.set(s, "angle", y.r, y.t.col("angle")[y.r] - 1e-6); return true; }],
  ["旋转轴歪一点（1e-8）", (f, s) => { const x = firstIn(f, "rotation"); if (!x) return false; const v = cell(x.t, "axis", x.r, 3); v[0] += 1e-8; x.t.set(s, "axis", x.r, v); return true; }],
  ["给一个部件加缩放 1 + 1e-8", (f, s) => { const x = firstIn(f, "part", (t, r, b) => !hasComp(f, b, "scale", t.col("entity")[r])); if (!x) return false; f.table(x.block, "scale").addRow(s, { entity: x.t.col("entity")[x.r], xyz: [1 + 1e-8, 1, 1] }); return true; }],
  ["部件改名", (f, s) => { const x = firstIn(f, "name"); if (!x) return false; x.t.set(s, "text", x.r, x.t.text("text", x.r) + "x"); return true; }],
  ["没名字的部件加名字", (f, s) => { const x = firstIn(f, "part", (t, r, b) => !hasComp(f, b, "name", t.col("entity")[r])); if (!x) return false; f.table(x.block, "name").addRow(s, { entity: x.t.col("entity")[x.r], text: "x" }); return true; }],
  ["定义改名", (f, s) => { const r = row(f, "definition", (t, r) => !sceneEnts(f).has(t.col("entity")[r])); if (r === null) return false; const e = f.table("common", "definition").col("entity")[r]; const n = f.table("common", "name"); const k = live(n).find((k) => n.col("entity")[k] === e); if (k === undefined) n.addRow(s, { entity: e, text: "x" }); else n.set(s, "text", k, n.text("text", k) + "x"); return true; }],
  ["部件加锁", (f, s) => { const x = firstIn(f, "part", (t, r, b) => !hasComp(f, b, "locked", t.col("entity")[r])); if (!x) return false; f.table(x.block, "locked").addRow(s, { entity: x.t.col("entity")[x.r] }); return true; }],
  ["部件放进一个人建的层", (f, s) => { const x = firstIn(f, "part", (t, r, b) => !hasComp(f, b, "in_layer", t.col("entity")[r])); if (!x) return false; const g = "6c1d7a52-3e0f-4b8a-9d21-5a7e4c0b9f13"; const e = f.table("common", "entity").addRow(s, { guid: g, absent: 0 }); f.table("common", "layer").addRow(s, { entity: e, visible: 1 }); f.table(x.block, "in_layer").addRow(s, { entity: x.t.col("entity")[x.r], layer: f.refRow(s, x.block, g) }); return true; }],
  ["部件换所在的定义（挪到根里）", (f, s) => { const sc = scene(f); const x = firstIn(f, "part", (t, r, b) => inOf(f, b, r, "in") !== sc); if (!x) return false; x.t.set(s, "in", x.r, f.refRow(s, x.block, sc)); return true; }],
  ["部件换摆的定义", (f, s) => { const ds = definitions(f), sc = scene(f); for (const x of partBlocks(f)) { const t = f.table(x, "part"); for (const r of live(t)) { const other = ds.find((g) => g !== sc && g !== inOf(f, x, r, "of") && g !== inOf(f, x, r, "in")); if (other) { t.set(s, "of", r, f.refRow(s, x, other)); return true; } } } return false; }],
  ["删掉一个部件", (f, s) => { const x = firstIn(f, "part"); if (!x) return false; const e = x.t.col("entity")[x.r]; for (const c of ["position", "rotation", "scale", "name", "in_layer", "locked", "hidden"]) { const t = f.table(x.block, c); for (const r of live(t)) if (t.col("entity")[r] === e) t.deleteRow(s, r); } x.t.deleteRow(s, x.r); f.table(x.block, "entity").deleteRow(s, e); return true; }],
  ["网格体定义的种类改成硬表面", (f, s) => { const r = row(f, "definition", (t, r) => t.text("kind", r) === "mesh"); if (r === null) return false; f.table("common", "definition").set(s, "kind", r, "brep"); return true; }],
  ["一次都没摆的定义加 scene 的记号", (f, s) => { const sc = sceneEnts(f); const r = row(f, "definition", (t, r) => !sc.has(t.col("entity")[r])); if (r === null) return false; f.table("common", "scene").addRow(s, { entity: f.table("common", "definition").col("entity")[r] }); return true; }],
  ["场景改名", (f, s) => { const sc = row(f, "scene"); if (sc === null) return false; const e = f.table("common", "scene").col("entity")[sc]; const n = f.table("common", "name"); const r = live(n).find((r) => n.col("entity")[r] === e); if (r === undefined) n.addRow(s, { entity: e, text: "x" }); else n.set(s, "text", r, n.text("text", r) + "x"); return true; }],
  ["绘图轴挪 1e-12", (f, s) => { const g = row(f, "definition", (t, r) => !!t.has("draw_frame")[r]); if (g === null) return false; const t = f.table("common", "definition"); const v = cell(t, "draw_frame", g, 12); v[0] += 1e-12; t.set(s, "draw_frame", g, v); return true; }],
  ["共面容差改", (f, s) => { const g = row(f, "definition", (t, r) => !!t.has("coplanar_tolerance")[r]); if (g === null) return false; const t = f.table("common", "definition"); t.set(s, "coplanar_tolerance", g, t.col("coplanar_tolerance")[g] * 2); return true; }],
  ["对称轴换", (f, s) => { const r = row(f, "mirror"); if (r === null) return false; const t = f.table("common", "mirror"); t.set(s, "axis", r, t.text("axis", r) === "x" ? "y" : "x"); return true; }],
  ["默认平滑的角改", (f, s) => { const r = row(f, "smooth_default"); if (r === null) return false; const t = f.table("common", "smooth_default"); t.set(s, "angle", r, t.col("angle")[r] + 1); return true; }],
  ["材质颜色改 1e-12", (f, s) => { const r = row(f, "material"); if (r === null) return false; const t = f.table("common", "material"); const c = cell(t, "color", r, 3); c[2] += 1e-12; t.set(s, "color", r, c); return true; }],
  ["材质不用图了", (f, s) => { const r = row(f, "material", (t, r) => !!t.has("color_texture")[r]); if (r === null) return false; f.table("common", "material").set(s, "color_texture", r, null); return true; }],
  ["层的可见翻", (f, s) => { const r = row(f, "layer"); if (r === null) return false; const t = f.table("common", "layer"); t.set(s, "visible", r, t.col("visible")[r] ? 0 : 1); return true; }],
  ["排法宽度改", (f, s) => { const r = row(f, "uv_layout"); if (r === null) return false; const t = f.table("common", "uv_layout"); t.set(s, "width", r, t.col("width")[r] + 1); return true; }],
  ["贴图的尺寸改", (f, s) => { const r = row(f, "texture", (t, r) => !!t.has("size")[r]); if (r === null) return false; const t = f.table("common", "texture"); t.set(s, "size", r, [t.col("size")[2 * r] * 2, t.col("size")[2 * r + 1]]); return true; }],
  ["贴图字节改一个", (f, s) => { const r = row(f, "texture"); if (r === null) return false; const g = f.table("common", "entity").guid(f.table("common", "texture").col("entity")[r]); const b = f.bytesOf(blockId("texture", g)).slice(); b[b.length - 1] ^= 1; f.replaceTexture(s, g, b); return true; }],
  ["硬表面点挪 1 µm", editGeometry("brep", (a) => { const d = arr(a, "point.position"); if (!d?.length) return false; d[0] += 1; return true; })],
  ["硬表面边标记翻一个", editGeometry("brep", (a) => { const n = (arr(a, "edge.point")?.length ?? 0) / 2; if (!n) return false; const k = ["soft", "smooth", "fold", "hide_edge"].find((m) => a.has(`edge.${m}`)) ?? "soft"; const d = arr(a, `edge.${k}`) ?? new Uint8Array(n); d[0] ^= 1; setArr(a, `edge.${k}`, "BOOL", d); return true; })],
  ["曲线半径改最后一位", editGeometry("brep", (a) => { const h = arr(a, "curve.radius.has"), d = arr(a, "curve.radius"); if (!h || !d) return false; const i = Array.from(h).indexOf(1); if (i < 0) return false; d[i] = d[i] * (1 + 2 ** -52); return true; })],
  ["硬表面面一侧的材质换", editGeometry("brep", (a) => { const h = arr(a, "face.material_index.has"), d = arr(a, "face.material_index"); if (!h || !d) return false; const i = Array.from(h).indexOf(1); if (i < 0) return false; h[i ^ 1] = h[i ^ 1] ? 0 : 1; d[i ^ 1] = 0; return true; })],
  ["硬表面藏面翻", editGeometry("brep", (a) => { const n = arr(a, "face.plane")?.length ?? 0; if (!n) return false; const d = arr(a, "face.hide_poly") ?? new Uint8Array(n); d[0] ^= 1; setArr(a, "face.hide_poly", "BOOL", d); return true; })],
  ["硬表面面换平面", editGeometry("brep", (a) => { const fp = arr(a, "face.plane"), n = arr(a, "plane.offset")?.length ?? 0; if (!fp?.length || n < 2) return false; fp[0] = (fp[0] + 1) % n; return true; })],
  ["硬表面第一圈换起点", editGeometry("brep", (a) => { const c = arr(a, "corner.point"), le = arr(a, "loop.corner_end"); if (!c || !le?.length || le[0] < 2) return false; const e = le[0], t = c[0]; for (let i = 0; i < e - 1; i++) c[i] = c[i + 1]; c[e - 1] = t; return true; })],
  // 包（施工单第十九节，edited by Claude Opus 5.5 2026-11-18）：只有带组的那份老文件有
  ["硬表面一张面挪出包", editGeometry("brep", (a) => { const h = arr(a, "face.group.has"), d = arr(a, "face.group"); if (!h || !d) return false; const i = Array.from(h).indexOf(1); if (i < 0) return false; h[i] = 0; d[i] = 0; return true; })],
  ["硬表面一条边挪进包", editGeometry("brep", (a) => { const h = arr(a, "edge.group.has"); if (!h) return false; const i = Array.from(h).indexOf(0); if (i < 0) return false; h[i] = 1; return true; })],
  ["包整个散掉（面和边都不在包里）", editGeometry("brep", (a) => { const fh = arr(a, "face.group.has"), eh = arr(a, "edge.group.has"), fd = arr(a, "face.group"), ed = arr(a, "edge.group"); if (!fh || !eh || !fd || !ed || !Array.from(fh).some((x) => x)) return false; fh.fill(0); eh.fill(0); fd.fill(0); ed.fill(0); return true; })],
  ["包起了名字", editGeometry("brep", (a) => { const h = arr(a, "group.name.has"); if (!h?.length) return false; h[0] = 1; setArr(a, "group.name.bytes", "U8", new TextEncoder().encode("x")); setArr(a, "group.name.end", "I32", new Int32Array(h.length).fill(1)); return true; })],
  ["网格体点挪 2 µm", editGeometry("mesh", (a) => { const d = arr(a, "point.position"); if (!d?.length) return false; d[0] += 2; return true; })],
  ["网格体边标记翻（最后一条边）", editGeometry("mesh", (a) => { const n = (arr(a, "edge.point")?.length ?? 0) / 2; if (!n) return false; const d = arr(a, "edge.soft") ?? new Uint8Array(n); d[n - 1] ^= 1; setArr(a, "edge.soft", "BOOL", d); return true; })],
  ["网格体边少一条", editGeometry("mesh", (a) => { const ep = arr(a, "edge.point"); if (!ep?.length) return false; const n = ep.length / 2; setArr(a, "edge.point", "I32", ep.slice(0, 2 * (n - 1)), 2); for (const [k, t] of [...a]) if (k.startsWith("edge.") && k !== "edge.point") setArr(a, k, t.dtype, t.data.slice(0, n - 1)); return true; })],
  ["网格体面的材质：有的改成没有", editGeometry("mesh", (a) => { const h = arr(a, "face.material_index.has"), d = arr(a, "face.material_index"); if (!h || !d) return false; const i = Array.from(h).indexOf(1); if (i < 0) return false; h[i] = 0; d[i] = 0; return true; })],
  // 槽和参考线在 common 的明细里（施工单第十八节，edited by Claude Opus 5.5 2026-11-18）
  ["网格体材质槽两个换位", (f, s) => { const t = f.table("common", "material_slot"), mesh = new Set(geometries(f, "mesh")), ent = f.table("common", "entity"); const rs = live(t).filter((r) => mesh.has(ent.guid(t.col("entity")[r]))); for (const a of rs) for (const b of rs) if (a < b && t.col("entity")[a] === t.col("entity")[b] && t.col("material")[a] !== t.col("material")[b]) { const m = t.col("material")[a]; t.set(s, "material", a, t.col("material")[b]); t.set(s, "material", b, m); return true; } return false; }],
  ["网格体贴图坐标改一格", editGeometry("mesh", (a) => { const d = arr(a, "corner.uv_at"); if (!d?.length) return false; d[0] += 1; return true; })],
  ["参考线换方向", (f, s) => { const r = row(f, "guide_line"); if (r === null) return false; const t = f.table("common", "guide_line"); const v = cell(t, "direction", r, 3); v[0] = -v[0] || 1; t.set(s, "direction", r, v); return true; }],
  ["参考点挪一格（1 µm）", (f, s) => { const r = row(f, "guide_point") ?? row(f, "guide_line"); if (r === null) return false; const c = row(f, "guide_point") === null ? "guide_line" : "guide_point"; const t = f.table("common", c); const v = cell(t, "point", r, 3); v[0] += 1; t.set(s, "point", r, v); return true; }],
  ["几何多一个没人认的数组", editGeometry("brep", (a) => { const n = arr(a, "point.position")?.length ?? 0; if (!n) return false; setArr(a, "point.weight", "F64", new Float64Array(n / 3)); return true; })],
  ["设置改", (f, s, wb) => { void f; void s; const j = JSON.parse(new TextDecoder().decode(wb.get(DESK_PATH)!)); j.settings.absoluteGrid = !j.settings.absoluteGrid; wb.set(DESK_PATH, new TextEncoder().encode(JSON.stringify(j))); return true; }],
  ["尺度参考少一个", (f, s, wb) => { void f; void s; const j = JSON.parse(new TextDecoder().decode(wb.get(DESK_PATH)!)); if (!j.scale_references.length) return false; j.scale_references.pop(); wb.set(DESK_PATH, new TextEncoder().encode(JSON.stringify(j))); return true; }],
  ["开着的场景换成别的定义", (f, s, wb) => { void s; const t = definitions(f); if (t.length < 2) return false; const j = JSON.parse(new TextDecoder().decode(wb.get(DESK_PATH)!)); j.open_scene = t.find((x) => x !== j.open_scene); wb.set(DESK_PATH, new TextEncoder().encode(JSON.stringify(j))); return true; }],
  ["桌面态改", (f, s, wb) => { void f; void s; const j = JSON.parse(new TextDecoder().decode(wb.get(DESK_PATH)!)); j.desk.menuTabs = { x: "y" }; wb.set(DESK_PATH, new TextEncoder().encode(JSON.stringify(j))); return true; }],
  ["缩略图丢了", (f, s, wb) => { void f; void s; if (!wb.get(THUMBNAIL_PATH)) return false; wb.set(THUMBNAIL_PATH, null); return true; }],
  ["参考窗的文件改一个字节", (f, s, wb) => { void f; void s; const k = [...wb.keys()].find((k) => k.startsWith("workbench/references/")); if (!k) return false; const b = wb.get(k)!.slice(); b[b.length - 1] ^= 1; wb.set(k, b); return true; }],
];

// ───────────── 二、改 zip ─────────────
async function rezip(bytes: Uint8Array, fn: (path: string) => { skip?: boolean; store?: boolean } | void, extra: [string, Uint8Array][] = []): Promise<Uint8Array> {
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec), sink = memorySink(), w = new ZipWriter(sink, nodeZipCodec);
  for (const e of z.entries()) { const o = fn(e.path) ?? {}; if (o.skip) continue; if (o.store === undefined) await w.copy(z, e.path); else await w.add(e.path, await z.read(e.path), o.store); }
  for (const [p, d] of extra) await w.add(p, d, false);
  await w.finish();
  return sink.bytes();
}
/** 写的一边的约定（第一稿第一节：图片在 zip 里存着不压）：读的一边压没压字节都一样，新库读的时候不查。照实列出来，不算漏、也不算抓到（报统筹定读的一边要不要查）。 */
const WRITER_ONLY: [string, (b: Uint8Array) => Promise<Uint8Array>][] = [
  ["缩略图改成压过的", (b) => rezip(b, (p) => (p === THUMBNAIL_PATH ? { store: false } : undefined))],
];
const ZIP_CASES: [string, (b: Uint8Array) => Promise<Uint8Array>][] = [
  ["翻一个字节（校验码要对不上）", async (b) => { const q = b.slice(); q[Math.floor(q.length / 3)] ^= 0x40; return q; }],
  ["多塞一个不认识的条目", (b) => rezip(b, () => {}, [["extra/unknown.bin", new Uint8Array([1, 2, 3])]])],
  ["多一个没人指的几何块", (b) => rezip(b, () => {}, [["workpiece/geometry/00000000-0000-4000-8000-0000000000aa.safetensors", new Uint8Array(16)]])],
  ["清单丢了", (b) => rezip(b, (p) => (p === "manifest.json" ? { skip: true } : undefined))],
  ["公共表丢了", (b) => rezip(b, (p) => (p === "workpiece/common.safetensors" ? { skip: true } : undefined))],
  ["存部件的块丢了", async (b) => { let done = false; return rezip(b, (p) => { if (!done && p.startsWith("workpiece/parts/")) { done = true; return { skip: true }; } }); }],
];

// ───────────── 三、拆矩阵 ─────────────
function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function rotMat(axis: number[], deg: number): number[][] {
  const n = Math.hypot(axis[0], axis[1], axis[2]), u = axis.map((v) => v / n), th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return [[c + u[0] * u[0] * C, u[0] * u[1] * C - u[2] * s, u[0] * u[2] * C + u[1] * s], [u[1] * u[0] * C + u[2] * s, c + u[1] * u[1] * C, u[1] * u[2] * C - u[0] * s], [u[2] * u[0] * C - u[1] * s, u[2] * u[1] * C + u[0] * s, c + u[2] * u[2] * C]];
}
function placementSelftest(): { ok: number; bad: string[] } {
  const r = rng(20261117), bad: string[] = [];
  let ok = 0;
  const axes = [[0, 0, 1], [1, 0, 0], [0, -1, 0], [1, 1, 0], [1, 1, 1], [-1, 2, 3]];
  for (let i = 0; i < 4000; i++) {
    const axis = i < 600 ? axes[i % axes.length] : [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
    const deg = i % 7 === 0 ? 180 : i % 11 === 0 ? 1e-4 * r() + 1e-6 : i % 13 === 0 ? 90 * (1 + (i % 3)) : r() * 360 - 180;
    const S = i % 3 === 0 ? [1, 1, 1] : [(r() < 0.3 ? -1 : 1) * (0.01 + r() * 5), 0.01 + r() * 5, 0.01 + r() * 5];
    const T = [(r() - 0.5) * 2000, (r() - 0.5) * 2000, (r() - 0.5) * 2000];
    const R = rotMat(axis, deg);
    const m = [0, 1, 2].flatMap((a) => [R[a][0] * S[0], R[a][1] * S[1], R[a][2] * S[2], T[a]]);
    let p;
    try { p = decompose(m); } catch (e) { bad.push(`#${i} 抛了：${(e as Error).message}`); continue; }
    const R2 = p.rotation ? rotMat([...p.rotation.axis], p.rotation.angle) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], S2 = p.scale ?? [1, 1, 1], T2 = (p.position ?? [0, 0, 0]).map((q) => q * 1e-6);
    let em = 0, et = 0;
    for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) em = Math.max(em, Math.abs(R2[a][b] * S2[b] - m[4 * a + b])); et = Math.max(et, Math.abs(T2[a] - m[4 * a + 3])); }
    const rules: string[] = [];
    if (em > 1e-9) rules.push(`矩阵差 ${em.toExponential(2)}`);
    if (et > 5e-7 + 1e-12) rules.push(`位置差 ${et.toExponential(2)}`);
    if (p.rotation) { const ax = p.rotation.axis; if (Math.max(...ax.map(Math.abs)) !== 1) rules.push(`轴最大分量 ${ax.join(",")}`); if (!(p.rotation.angle > 0 && p.rotation.angle <= 180)) rules.push(`角 ${p.rotation.angle}`); if (p.rotation.angle === 180 && ax.find((v) => v !== 0)! < 0) rules.push("180 度时轴第一个分量是负的"); }
    if (p.scale && !(p.scale.every((v) => v !== 0) && p.scale[1] > 0 && p.scale[2] > 0)) rules.push(`缩放 ${p.scale.join(",")}`);
    if (rules.length) bad.push(`#${i} 轴 ${axis.map((v) => v.toFixed(3)).join(",")} 角 ${deg} 缩放 ${S.map((v) => v.toFixed(3)).join(",")}：${rules.join("；")}`); else ok++;
  }
  // 必须抛的
  const mustThrow: [string, number[]][] = [
    ["有切变", [1, 0.1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]],
    ["有切变（转过之后）", (() => { const R = rotMat([1, 2, 3], 40); const M = [[1, 0.001, 0], [0, 1, 0], [0, 0, 1]]; return [0, 1, 2].flatMap((a) => [0, 1, 2].map((b) => R[a][0] * M[0][b] + R[a][1] * M[1][b] + R[a][2] * M[2][b]).concat([0])); })()],
    ["一根轴缩成零", [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]],
    ["有 NaN", [1, 0, 0, NaN, 0, 1, 0, 0, 0, 0, 1, 0]],
    ["位置超出 32 位的微米格", [1, 0, 0, 3000, 0, 1, 0, 0, 0, 0, 1, 0]],
  ];
  for (const [what, m] of mustThrow) { try { decompose(m); bad.push(`${what}：没抛`); } catch { ok++; } }
  return { ok, bad };
}

// ───────────── 跑 ─────────────
interface Prepared { file: string; d: LegacyDoc; known: Record<string, number>; bytes: Uint8Array }
const prepared: Prepared[] = [];
for (const file of files) {
  try {
    const { doc: d } = readLegacy(new Uint8Array(fs.readFileSync(path.join(inDir, file))));
    const { bytes, notes } = await convert(d, "selftest");
    prepared.push({ file, d, known: notes.known, bytes });
  } catch (e) { console.log(`- ${file}：转不了（${(e as Error).message}），不拿它做自测`); }
}

let missed = 0, skipped = 0, caught = 0;
for (const [what, mutate] of CASES) {
  let done = false;
  for (const p of prepared) {
    const f = await ProjectFile.open(memorySource(p.bytes), { codec: nodeZipCodec, savedBy: "selftest", devChecks: true });
    f.unlock(); await f.loadAll();
    const wb = new Map<string, Uint8Array | null>();
    for (const k of f.workbenchEntries()) wb.set(k, await f.readEntry(k));
    const s = f.doc.begin({ name: what });
    let applied: boolean;
    try { applied = mutate(f, s, wb); } catch (e) { s.cancel(); caught++; done = true; console.log(`✓ ${p.file} ${what} → 库拒收这一改：${(e as Error).message.slice(0, 160)}`); break; }
    if (!applied) { s.cancel(); continue; }
    done = true;
    try { s.commit(); } catch (e) { caught++; console.log(`✓ ${p.file} ${what} → 库拒收这一步：${(e as Error).message.slice(0, 160)}`); break; }
    let out: Uint8Array;
    try { const sink = memorySink(); await f.save({ sink, workbench: wb }); out = sink.bytes(); } catch (e) { caught++; console.log(`✓ ${p.file} ${what} → 库拒存：${(e as Error).message.slice(0, 160)}`); break; }
    try {
      const v = await verify(p.d, out, p.known);
      if (v.diffs.length) { caught++; console.log(`✓ ${p.file} ${what} → ${v.diffs[0].slice(0, 200)}`); } else { missed++; console.log(`✗ ${p.file} ${what} → 没抓到`); }
    } catch (e) { caught++; console.log(`✓ ${p.file} ${what} → 核对时读不了：${(e as Error).message.slice(0, 160)}`); }
    break;
  }
  if (!done) { skipped++; console.log(`- ${what}：给的文件里都没有这样东西，跳过`); }
}
const base = prepared.find((p) => p.d.thumbnail && p.d.definitions.some((x) => x.instances.length)) ?? prepared[0];
for (const [what, mutate] of ZIP_CASES) {
  if (!base) break;
  try {
    const bad = await mutate(base.bytes);
    const v = await verify(base.d, bad, base.known);
    if (v.diffs.length) { caught++; console.log(`✓ ${base.file} ${what} → ${v.diffs[0].slice(0, 200)}`); } else { missed++; console.log(`✗ ${base.file} ${what} → 打开、装进来、核对都没报`); }
  } catch (e) { caught++; console.log(`✓ ${base.file} ${what} → ${(e as Error).message.slice(0, 200)}`); }
}
for (const [what, mutate] of WRITER_ONLY) {
  if (!base) break;
  try { const v = await verify(base.d, await mutate(base.bytes), base.known); console.log(`· ${base.file} ${what} → ${v.diffs.length ? v.diffs[0].slice(0, 200) : "读的一边不查（写法约定，不算漏）"}`); }
  catch (e) { console.log(`· ${base.file} ${what} → ${(e as Error).message.slice(0, 200)}`); }
}
// ───────────── 四、内置材质转成空 ─────────────
/** 一份新文件里所有几何块的 face.material_index.has 里真的个数。 */
async function hasCount(bytes: Uint8Array): Promise<number> {
  const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: "selftest", devChecks: true });
  f.unlock(); await f.loadAll();
  let n = 0;
  for (const b of f.blocks()) if (b.kind === "geometry") { const h = readSafetensors(f.bytesOf(b.id)).tensors.get("face.material_index.has"); if (h) { const v = h.data as ArrayLike<number>; for (let i = 0; i < v.length; i++) n += v[i] ? 1 : 0; } }
  return n;
}
let builtinOk = false, builtinWhy = "给的文件里没有网格体的面上了材质，跳过";
for (const p of prepared) {
  const k = p.d.definitions.findIndex((x) => x.kind === "mesh" && x.mesh && Array.from(x.mesh.faceMat).some((v) => v >= 0));
  if (k < 0) continue;
  const { doc: d2 } = readLegacy(new Uint8Array(fs.readFileSync(path.join(inDir, p.file))));
  const fm = Array.from(d2.definitions[k].mesh!.faceMat), slot = fm.find((v) => v >= 0)!, uses = fm.filter((v) => v === slot).length;
  d2.definitions[k].materialSlots[slot] = BUILTIN_BACK_GUID;
  try {
    const { bytes, notes } = await convert(d2, "selftest");
    const v = await verify(d2, bytes, notes.known);
    const drop = (await hasCount(p.bytes)) - (await hasCount(bytes));
    builtinOk = v.diffs.length === 0 && drop === uses;
    builtinWhy = `${p.file}「${d2.definitions[k].name}」槽 ${slot} 改成内置背面：用它的面 ${uses} 张，新文件里 .has 少了 ${drop} 个；核对${v.diffs.length ? `对不上 ${v.diffs.length} 处：${v.diffs[0].slice(0, 160)}` : "全对上"}`;
  } catch (e) { builtinWhy = `${p.file} 转不了：${(e as Error).message.slice(0, 160)}`; }
  break;
}
console.log(`${builtinOk ? "✓" : "✗"} 内置材质转成空：${builtinWhy}`);
if (!builtinOk && !builtinWhy.endsWith("跳过")) missed++;

// ───────────── 五、没有默认层（第四十一节） ─────────────
let layerOk = false, layerWhy = "给的文件里没有两个以上摆放的，跳过";
for (const p of prepared) {
  if (p.d.definitions.reduce((n, x) => n + x.instances.length, 0) < 2) continue;
  const src = new Uint8Array(fs.readFileSync(path.join(inDir, p.file)));
  const { doc: d2 } = readLegacy(src);
  const USER = { id: 7, guid: "2f8e6b1a-4c3d-4e5f-9a0b-1c2d3e4f5a6b", name: "人建的层", visible: true };
  (d2.layers as unknown as (typeof USER)[]).push(USER);
  const all = d2.definitions.flatMap((x) => x.instances) as unknown as { layer?: number }[];
  all[0].layer = 0; all[1].layer = USER.id;
  try {
    const { bytes, notes } = await convert(d2, "selftest");
    const v = await verify(d2, bytes, notes.known);
    const f = await ProjectFile.open(memorySource(bytes), { codec: nodeZipCodec, savedBy: "selftest", devChecks: true });
    f.unlock(); await f.loadAll();
    const C = f.table("common", "entity"), lt = f.table("common", "layer");
    const layerGuids = live(lt).map((r) => C.guid(lt.col("entity")[r]));
    const oldDefault = live(C).some((r) => C.guid(r) === OLD_DEFAULT_LAYER);
    const inLayer: string[] = [];
    for (const b of partBlocks(f)) { const t = f.table(b, "in_layer"), e = f.table(b, "entity"); for (const r of live(t)) inLayer.push(e.guid(t.col("layer")[r])); }
    const { doc: d3 } = readLegacy(src);
    d3.layers.find((l) => l.id === 0)!.visible = false;
    let hiddenRefused = false;
    try { await convert(d3, "selftest"); } catch (e) { hiddenRefused = /default layer.*hidden/.test((e as Error).message); }
    // 真文件转过来都没有层（只有默认层，不转），「层的可见翻」在第一条里跳过；在这里拿人建的层补上：翻它的可见，核对必须报
    const s2 = f.doc.begin({ name: "flip layer" }); lt.set(s2, "visible", live(lt)[0], 0); s2.commit();
    const sink = memorySink(); await f.save({ sink, workbench: new Map(await Promise.all(f.workbenchEntries().map(async (k) => [k, await f.readEntry(k)] as [string, Uint8Array]))) });
    const flipCaught = (await verify(d2, sink.bytes(), notes.known)).diffs.some((x) => x.startsWith("层不一样"));
    layerOk = v.diffs.length === 0 && layerGuids.join() === USER.guid && !oldDefault && inLayer.join() === USER.guid && notes.known.onDefaultLayer === 1 && hiddenRefused && flipCaught;
    layerWhy = `${p.file}：加一个人建的层，一个摆放写在默认层上、一个写在人建的层上 → 层表 ${layerGuids.length} 行（${layerGuids.join() === USER.guid ? "只有人建的" : "不对"}）、老默认层的 GUID ${oldDefault ? "**还在**" : "不在"}、in_layer ${inLayer.length} 行（${inLayer.join() === USER.guid ? "指着人建的" : "不对"}）、记下的默认层上的部件 ${notes.known.onDefaultLayer ?? 0} 个；核对${v.diffs.length ? `对不上 ${v.diffs.length} 处：${v.diffs[0].slice(0, 160)}` : "全对上"}；默认层藏着的老文件${hiddenRefused ? "转换拒收" : "**没被拒**"}；人建的层翻可见${flipCaught ? "核对报了" : "**核对没报**"}`;
  } catch (e) { layerWhy = `${p.file} 转不了：${(e as Error).message.slice(0, 160)}`; }
  break;
}
console.log(`${layerOk ? "✓" : "✗"} 没有默认层：${layerWhy}`);
if (!layerOk && !layerWhy.endsWith("跳过")) missed++;

// ───────────── 六、展开比内容自己也抓得到 ─────────────
const EXPAND_CASES = ["包整个散掉（面和边都不在包里）", "部件的位置挪 2 µm", "旋转角改 1e-6 度", "部件换所在的定义（挪到根里）", "部件换摆的定义", "删掉一个部件", "网格体点挪 2 µm", "硬表面点挪 1 µm"];
for (const name of EXPAND_CASES) {
  const mutate = CASES.find(([w]) => w === name)![1];
  let said = "给的文件里都没有这样东西，跳过";
  for (const p of prepared) {
    const f = await ProjectFile.open(memorySource(p.bytes), { codec: nodeZipCodec, savedBy: "selftest", devChecks: true });
    f.unlock(); await f.loadAll();
    const wb = new Map<string, Uint8Array | null>();
    for (const k of f.workbenchEntries()) wb.set(k, await f.readEntry(k));
    const s = f.doc.begin({ name });
    if (!mutate(f, s, wb)) { s.cancel(); continue; }
    s.commit();
    const sink = memorySink(); await f.save({ sink, workbench: wb });
    const ex = await compareExpansions(p.d, sink.bytes(), (b) => ProjectFile.open(memorySource(b), { codec: nodeZipCodec, savedBy: "selftest", devChecks: true }));
    if (ex.diffs.length) { caught++; said = `✓ ${p.file} ${name} → 展开报：${ex.diffs[0].slice(0, 160)}`; } else { missed++; said = `✗ ${p.file} ${name} → 展开没抓到`; }
    break;
  }
  if (said.endsWith("跳过")) { skipped++; said = `- 展开 ${name}：${said}`; }
  console.log(said);
}

const pl = placementSelftest();
for (const b of pl.bad.slice(0, 20)) console.log(`✗ 拆矩阵 ${b}`);
console.log(`拆矩阵：${pl.ok} 个对，${pl.bad.length} 个不对`);
console.log(`\n改坏：抓到 ${caught}，漏了 ${missed}，跳过 ${skipped}`);
if (missed || pl.bad.length) process.exit(1);
