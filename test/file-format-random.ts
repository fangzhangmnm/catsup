// test/file-format-random.ts —— 数据层 lib/file-format 的随机那一段（第 2 集刀 3 第一段）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的 ProjectFile（来源 = 内存、去处 = 内存）；打开时锁着，这里一律先解锁；
// 每个案子多看三样：打开、读完之后 issues() 是空的；回执能 markSaved、之后没改过；整份锁着时另存一份 = 原文件。
// 施工单 ai-docs/20261117-episode2-base-workorder.md 第十六节、第十九节：单独的一段，不算标准测试；种子每次新抽一个并打印（不从本机的钟来）。
// 红了：拿打印出来的种子重放，把种子和那一步报统筹（小弟不自己加进清单、不先修）。
//
//   node test/file-format-random.ts                      新抽种子，跑约 3 秒
//   node test/file-format-random.ts --seconds=10
//   node test/file-format-random.ts --seed=123456789 --case=17   重放那一个案子
//
// 每一个案子：
//   ① 随机造一份内容（层、画、材质、一套套的 UV、素材架、几何的块〔直接生成数组，第十九节第 1 条〕、
//      刀 5 乙起照契约第四稿：场景、有几何的定义、空的定义〔自成一块或住进别的定义那一块〕、部件带随机的组件和层、
//      外面的文件和外来的资源〔刀 5 丙起材质槽、材质用的贴图也挑外来的；第 3 集刀 1a 起是来历表的链接行，地址可以以 .. 开头，素材架也摆〕、追加的来历行、断的引用；定义打乱排个先后，部件只摆排在前面的〔不绕圈〕），一步落定（开发模式：落定之后跑契约的自检）。
//   ② 存 → 读 → 全部装进来，按 GUID 逐格比；契约的自检、数据层的自检都干净。
//   ③ 不装、全装各存一次 → 和原文件逐字节一样（第 63 条）。
//   ④ 把名单读一遍得到的「谁用了谁」「谁里面摆着谁」「部件用着哪些层」= 全部装进来之后数出来的（第 72 条）。
//   ⑤ 随机一串改动，同时打在「只装用到的块」和「全部装进来」两份上：
//      重新编码的块 = 被改过的块（两份都是）；两份存出来逐字节一样；读回来逐格一样（第 59 条）；读回再存逐字节一样。
//      第 3 集刀 2 第 ③ 段（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：改动里加「嵌进一个外面的文件」（replaceEmbed：
//      一步里加进口岸块 + 存部件的块 + 几何 = addLoadedBlock 那条路）；每次改完两份都跑管表的库的自检（带索引的笨办法对照）。

import { ContractError, ProjectFile, blockId, blockOwner, type BlockId } from "../lib/file-format/index.ts";
import { memorySource } from "../lib/binary-layout/index.ts";
import type { CellValue, Step } from "../lib/undo-tables/index.ts";
import { addEntity, addPart, addSlots, canon, chairContent, geoBlock, guidSeq, makeGeometryBlock as meshPackage, opts, partsBlock, rowOf, sameBytes, saveBytes, texBlock } from "./file-format/kit.ts";

type Cartridge = ProjectFile;
/** 打开、解锁（mint 给了就用它铸 GUID）。 */
async function openF(bytes: Uint8Array, mint?: () => string): Promise<ProjectFile> {
  const f = await ProjectFile.open(memorySource(bytes), opts(mint ? { mintGuid: mint } : {}));
  f.unlock();
  return f;
}
const bytesOf = async (c: ProjectFile): Promise<Uint8Array> => (await saveBytes(c)).bytes;

// ───────────── 种子和随机数（同 undo-tables-random.ts）─────────────

function freshSeed(): number { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
function mix32(x: number): number { x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return (x ^ (x >>> 16)) >>> 0; }
function caseSeed(master: number, k: number): number { return mix32((master ^ Math.imul(k + 1, 0x9e3779b9)) >>> 0); }
class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(xs: readonly T[]): T { return xs[this.int(xs.length)]; }
}

/** 一块里某个实体的某种组件那一行；没有 = -1。 */
function compRow(c: Cartridge, block: BlockId, comp: string, guid: string): number {
  const e = rowOf(c, block, guid), t = c.table(block, comp), en = t.col("entity");
  for (let q = 0; q < t.end; q++) if (t.alive(q) && en[q] === e) return q;
  return -1;
}

class Red extends Error { readonly tag: string; constructor(tag: string, msg: string) { super(msg); this.tag = tag; } }
const must = (cond: boolean, tag: string, msg: string): void => { if (!cond) throw new Red(tag, msg); };

// ───────────── 随机的值 ─────────────

const TEXTS = ["", "中文", "🐱‍👤", "a b", "\u0000x", "名字 1", "é", "tab\tnew\nline"];
const text = (r: Rng): string => (r.chance(0.7) ? r.pick(TEXTS) : `n${r.int(1e6)}`);
const pos = (r: Rng): number[] => [0, 1, 2].map(() => (r.chance(0.2) ? 0 : r.int(2_000_001) - 1_000_000));
function rot(r: Rng): Record<string, CellValue> {
  const k = r.int(3), axis = [0, 1, 2].map((i) => (i === k ? (r.chance(0.5) ? 1 : -1) : r.chance(0.3) ? 0 : (r.next() * 2 - 1) * 0.999));
  const angle = r.chance(0.15) ? 180 : Math.max(1e-6, r.next() * 180);
  if (angle === 180) { const f = axis.find((x) => x !== 0)!; if (f < 0) for (let i = 0; i < 3; i++) axis[i] = axis[i] === 0 ? 0 : -axis[i]; }
  return { axis, angle };
}
const scale = (r: Rng): number[] => [(r.chance(0.3) ? -1 : 1) * (0.1 + r.next() * 3), 0.1 + r.next() * 3, 0.1 + r.next() * 3];
const color = (r: Rng): number[] => [0, 1, 2].map(() => (r.chance(0.05) ? -0 : r.next()));

// ───────────── 造一份内容 ─────────────

/**
 * 刀 5 乙：没有树了。定义（场景、网格体 / 实体的定义、空的定义）打乱排一个先后 order：部件只摆排在自己前面的定义（不绕圈），
 * 外来的定义谁都能摆、自己不摆别人；加出来的场景不在 order 里（不摆别人、也没人摆）。
 */
interface World {
  readonly c: Cartridge; readonly scenes: string[]; readonly geos: string[]; readonly texs: string[]; readonly mats: string[]; readonly layers: string[];
  readonly order: Map<string, number>; readonly alienDefs: string[];
  /** 刀 5 丙：as 是材质、贴图的外来的资源，材质槽、材质用的贴图可以挑它们（第七节第 8 条）。 */
  readonly alienMats: string[]; readonly alienTexs: string[];
}

const broken = (r: Rng, head: string): string => `${head}-0000-4000-8000-${r.int(1e9).toString(16).padStart(12, "0")}`;

function build(r: Rng, tag: number): World {
  const mint = guidSeq(tag);
  const c = ProjectFile.create(opts({ mintGuid: mint }));
  const w: World = { c, scenes: [], geos: [], texs: [], mats: [], layers: [], order: new Map(), alienDefs: [], alienMats: [], alienTexs: [] };
  const s = c.doc.begin({ name: "build" });
  for (let i = r.int(4); i > 0; i--) { const g = mint(); addEntity(c, s, "common", g, { layer: { visible: r.int(2) }, ...(r.chance(0.6) ? { name: { text: text(r) } } : {}) }); w.layers.push(g); }
  for (let i = r.int(3); i > 0; i--) w.texs.push(c.addTexture(s, { value: "color", content: r.pick(["paint", "photo"]), media_type: "image/png", ext: "png", bytes: Uint8Array.from({ length: 4 + r.int(40) }, () => r.int(256)), ...(r.chance(0.5) ? { name: text(r) } : {}) }));
  if (r.chance(0.4)) {
    const uv = mint();
    addEntity(c, s, "common", uv, { uv_set: { width: 1 + r.int(4096), height: 1 + r.int(4096), cells_per_meter: r.next() * 1000, fit: r.pick(["x", "y", "both"]), freed: Array.from({ length: r.int(5) }, () => r.int(1 << 20)) } });
    if (w.texs.length && r.chance(0.7)) c.table("common", "texture").set(s, "uv_set", compRow(c, "common", "texture", w.texs[0]), rowOf(c, "common", uv));
  }
  // 外面的文件、外来的资源（定义能被摆；材质槽里能放外来的材质、材质能用外来的贴图）
  if (r.chance(0.4)) {
    const xr = addEntity(c, s, "common", mint(), { external_file: { path: r.pick(["lib/a.catsup", "零件/螺丝 1.catsup", "x", "../共用/a.catsup", "../../库.catsup"]) } });
    for (let i = 1 + r.int(3); i > 0; i--) {
      const f = mint(), as = r.pick(["definition", "definition", "material", "texture"]);
      addEntity(c, s, "common", f, { imports: { file: xr, remote_guid: broken(r, "ffffffff"), how: "link", as }, ...(r.chance(0.5) ? { name: { text: text(r) } } : {}) });
      (as === "definition" ? w.alienDefs : as === "material" ? w.alienMats : w.alienTexs).push(f);
    }
  }
  for (let i = r.int(4); i > 0; i--) {
    const g = mint();
    const texPool = [...w.texs, ...w.alienTexs];
    const tx = texPool.length && r.chance(0.5) ? rowOf(c, "common", r.pick(texPool)) : null;
    addEntity(c, s, "common", g, { material: { color: color(r), color_texture: tx }, ...(r.chance(0.5) ? { name: { text: text(r) } } : {}) });
    w.mats.push(g);
  }
  // 自成一块的定义：场景先有，别的定义可以住进去
  for (let i = 1 + r.int(3); i > 0; i--) w.scenes.push(c.addScene(s, r.chance(0.5) ? { name: text(r) } : undefined));
  const homes = [...w.scenes];
  const defs: string[] = [...w.scenes];
  for (let i = r.int(5); i > 0; i--) {
    const slots = [...w.mats, ...w.alienMats].filter(() => r.chance(0.5));
    if (r.chance(0.15)) slots.push(broken(r, "eeeeeeee"));
    const own = r.chance(0.25);
    const g = c.addDefinition(s, { kind: r.chance(0.8) ? "mesh" : "brep", geometry: meshPackage(1 + r.int(30), slots, r.int(1000)), ...(r.chance(0.5) ? { name: text(r) } : {}), ...(own ? {} : { livesIn: r.pick(homes) }) });
    const e = rowOf(c, "common", g);
    addSlots(c, s, g, slots);   // 槽是 common 的明细，面上写代号（施工单第十八节，edited by Claude Opus 5.5 2026-11-18）
    if (r.chance(0.3)) c.table("common", "mirror").addRow(s, { entity: e, mode: r.pick(["edit", "symmetric"]), axis: r.pick(["x", "y", "z"]) });
    if (r.chance(0.3)) c.table("common", "smooth_default").addRow(s, { entity: e, mode: r.pick(["angle", "all", "none"]), angle: r.next() * 180 });
    if (r.chance(0.3)) c.table("common", "definition").set(s, "coplanar_tolerance", compRow(c, "common", "definition", g), r.next() * 1e-3);
    if (own) homes.push(g);
    w.geos.push(g); defs.push(g);
  }
  for (let i = r.int(3); i > 0; i--) {
    const own = r.chance(0.3);
    const g = c.addDefinition(s, { kind: "empty", ...(r.chance(0.5) ? { name: text(r) } : {}), ...(own ? {} : { livesIn: r.pick(homes) }) });
    if (own) homes.push(g);
    defs.push(g);
  }
  // 参考线、点、圆、球：明细，挂在随便哪个定义上（空的也行），一个定义可以很多行
  const cell = (): number[] => [r.int(2_000_001) - 1_000_000, r.int(2_000_001) - 1_000_000, r.int(2_000_001) - 1_000_000];
  const dir = (): number[] => [r.next() * 2 - 1, r.next() * 2 - 1, r.next() * 2 - 1];
  for (let i = r.int(6); i > 0; i--) {
    const e = rowOf(c, "common", r.pick(defs));
    switch (r.int(4)) {
      case 0: c.table("common", "guide_line").addRow(s, { entity: e, point: cell(), direction: dir() }); break;
      case 1: c.table("common", "guide_point").addRow(s, { entity: e, point: cell() }); break;
      case 2: c.table("common", "guide_circle").addRow(s, { entity: e, center: cell(), normal: dir(), radius: r.next() * 10 }); break;
      default: c.table("common", "guide_sphere").addRow(s, { entity: e, center: cell(), radius: r.next() * 10 });
    }
  }
  // 追加来的（第 3 集刀 1a 起是来历表 how = append 的一行，以前是 copied_from）：同一份文件里抄的没有 file，从别处追加的有；remote_guid 只是一栏 GUID
  const resources = [...defs, ...w.mats, ...w.texs, ...w.layers];
  for (let i = r.int(3); i > 0 && resources.length; i--) {
    const e = rowOf(c, "common", r.pick(resources));
    const t = c.table("common", "imports"), en = t.col("entity");
    let has = false; for (let q = 0; q < t.end; q++) if (t.alive(q) && en[q] === e) has = true;
    const xf = c.table("common", "external_file"), xe = xf.col("entity");
    let file: number | null = null; if (r.chance(0.3)) for (let q = 0; q < xf.end; q++) if (xf.alive(q)) { file = xe[q]; break; }
    if (!has) t.addRow(s, { entity: e, remote_guid: r.chance(0.5) ? r.pick(resources) : broken(r, "cccccccc"), how: "append", ...(file === null ? {} : { file }) });
  }
  if (r.chance(0.4)) {
    const f = mint();
    addEntity(c, s, "common", f, { shelf_folder: { parent_folder: null }, name: { text: text(r) } });
    const targets = [...defs, ...w.mats, ...w.alienDefs, ...w.alienMats];
    for (let i = r.int(4); i > 0 && targets.length; i--) addEntity(c, s, "common", mint(), { shelf_item: { kind: r.pick(["definition", "material", "scene"]), target: rowOf(c, "common", r.pick(targets)), folder: r.chance(0.5) ? rowOf(c, "common", f) : null, order: r.int(2 ** 31) - 2 ** 30 } });
  }
  // 先后：打乱
  for (let i = defs.length - 1; i > 0; i--) { const j = r.int(i + 1); [defs[i], defs[j]] = [defs[j], defs[i]]; }
  defs.forEach((g, i) => w.order.set(g, i));
  for (const g of defs) {
    for (let i = r.int(w.scenes.includes(g) ? 12 : 4); i > 0; i--) {
      const of = pickOf(r, w, g);
      if (of !== null) addPart(c, s, g, of, ...partFields(r, w));
    }
  }
  s.commit();
  return w;
}

/** 在 inDef 里能摆谁：排在它前面的定义、外来的定义，偶尔一个断的。都没有 = null。 */
function pickOf(r: Rng, w: World, inDef: string): string | null {
  const at = w.order.get(inDef) ?? Infinity;
  const can = [...[...w.order].filter(([, i]) => i < at).map(([g]) => g).sort(), ...w.alienDefs];
  if (r.chance(0.08)) return broken(r, "dddddddd");   // 断的引用
  return can.length ? r.pick(can) : null;
}

/** 一个部件随机的组件和引用（只看 r 和 w，不看块里现在有什么）。 */
function partFields(r: Rng, w: World): [Record<string, Record<string, CellValue>>, Record<string, string>] {
  const comps: Record<string, Record<string, CellValue>> = {};
  if (r.chance(0.7)) comps.position = { xyz: pos(r) };
  if (r.chance(0.4)) comps.rotation = rot(r);
  if (r.chance(0.3)) comps.scale = { xyz: scale(r) };
  if (r.chance(0.4)) comps.name = { text: text(r) };
  if (r.chance(0.1)) comps.hidden = {};
  if (r.chance(0.1)) comps.locked = {};
  const refs: Record<string, string> = {};
  if (w.layers.length && r.chance(0.3)) refs["in_layer.layer"] = r.pick(w.layers);
  return [comps, refs];
}

// ───────────── 改动（具体的值先定好，再打在两份上）─────────────

type Edit =
  | { op: "pos"; block: BlockId; part: string; xyz: number[] }
  | { op: "rename"; guid: string; text: string }
  | { op: "vis"; layer: string; v: number }
  | { op: "geo"; geo: string; bytes: Uint8Array; slots: readonly string[] }
  | { op: "tex"; tex: string; bytes: Uint8Array }
  | { op: "addPart"; block: BlockId; inDef: string; ofDef: string; seed: number }
  | { op: "delPart"; block: BlockId; part: string }
  | { op: "addScene" }
  | { op: "embed"; ext: string; seed: number };

/** 照全部装进来的那一份（ref）挑具体的改动。 */
function pickEdit(r: Rng, ref: Cartridge, w: World): Edit | null {
  const live = (block: BlockId): string[] => { const t = ref.table(block, "entity"), out: string[] = []; for (let q = 0; q < t.end; q++) if (t.alive(q) && t.col("absent")[q] === 0) out.push(t.guid(q)); return out.sort(); };
  const blocks = ref.blocks().filter((b) => b.kind === "parts").map((b) => b.id).sort();
  switch (r.int(9)) {
    case 0: { const b = r.pick(blocks), o = live(b); return o.length ? { op: "pos", block: b, part: r.pick(o), xyz: pos(r) } : null; }
    case 1: { const t = ref.table("common", "name"), e = t.col("entity"), gs: string[] = []; for (let q = 0; q < t.end; q++) if (t.alive(q)) gs.push(ref.table("common", "entity").guid(e[q])); return gs.length ? { op: "rename", guid: r.pick(gs.sort()), text: text(r) } : null; }
    case 2: return w.layers.length ? { op: "vis", layer: r.pick(w.layers), v: r.int(2) } : null;
    case 3: { if (!w.geos.length) return null; const slots = [...w.mats, ...w.alienMats].filter(() => r.chance(0.5)); return { op: "geo", geo: r.pick(w.geos), bytes: meshPackage(1 + r.int(20), slots, r.int(1000)), slots }; }
    case 4: return w.texs.length ? { op: "tex", tex: r.pick(w.texs), bytes: Uint8Array.from({ length: 4 + r.int(40) }, () => r.int(256)) } : null;
    case 5: {
      const b = r.pick(blocks), owner = blockOwner(b)!;
      const dt = ref.table("common", "definition"), de = dt.col("entity"), ins: string[] = [];
      for (let q = 0; q < dt.end; q++) if (dt.alive(q)) { const g = ref.table("common", "entity").guid(de[q]); if (ref.homeOf(g) === owner) ins.push(g); }
      if (!ins.length) return null;
      const inDef = r.pick(ins.sort()), ofDef = pickOf(r, w, inDef);
      return ofDef === null ? null : { op: "addPart", block: b, inDef, ofDef, seed: r.int(2 ** 31) };
    }
    case 6: { const b = r.pick(blocks), o = live(b); return o.length ? { op: "delPart", block: b, part: r.pick(o) } : null; }
    case 7: {
      // 还没嵌过东西的外面的文件（嵌过的再换一次要先看旧的有没有人用，这里只走「一步里加进新块」那条路）
      const t = ref.table("common", "external_file"), e = t.col("entity"), ent = ref.table("common", "entity"), xs: string[] = [];
      const has = new Set(ref.blocks().map((b) => b.id));
      for (let q = 0; q < t.end; q++) if (t.alive(q) && ent.col("absent")[e[q]] === 0) { const g = ent.guid(e[q]); if (!has.has(blockId("embed", g))) xs.push(g); }
      return xs.length ? { op: "embed", ext: r.pick(xs.sort()), seed: r.int(2 ** 31) } : null;
    }
    default: return { op: "addScene" };
  }
}

/** 打一个改动。lazy = 先把要用的块装进来。返回被改的块。 */
async function applyEdit(c: Cartridge, w: World, d: Edit, lazy: boolean): Promise<string[]> {
  // 先把要用的块装进来（装载是异步的，不能在一步里面等）
  if (lazy) {
    const want: BlockId = d.op === "pos" || d.op === "addPart" || d.op === "delPart" ? d.block : d.op === "geo" ? geoBlock(d.geo) : d.op === "tex" ? texBlock(d.tex) : "common";
    await c.load(want);
    if (d.op === "geo") await c.load("common");   // 换几何连带换它的槽（common 的明细）
  }
  const s = c.doc.begin({ name: d.op });
  let touched: string[];
  switch (d.op) {
    case "pos": {
      const t = c.table(d.block, "position"), e = t.col("entity"), row = rowOf(c, d.block, d.part);
      let q = -1; for (let i = 0; i < t.end; i++) if (t.alive(i) && e[i] === row) q = i;
      if (q >= 0) t.set(s, "xyz", q, d.xyz); else t.addRow(s, { entity: row, xyz: d.xyz });
      touched = [d.block]; break;
    }
    case "rename": {
      const t = c.table("common", "name"), e = t.col("entity"), row = rowOf(c, "common", d.guid);
      for (let i = 0; i < t.end; i++) if (t.alive(i) && e[i] === row) t.set(s, "text", i, d.text);
      touched = ["common"]; break;
    }
    case "vis": {
      const t = c.table("common", "layer"), e = t.col("entity"), row = rowOf(c, "common", d.layer);
      for (let i = 0; i < t.end; i++) if (t.alive(i) && e[i] === row) t.set(s, "visible", i, d.v);
      touched = ["common"]; break;
    }
    case "geo": {
      // 换几何 = 换面上的代号，槽跟着一起换（同一步）：先删这个定义的槽，再照新的写
      c.replaceGeometry(s, d.geo, d.bytes);
      const t = c.table("common", "material_slot"), ec = t.col("entity"), e = rowOf(c, "common", d.geo);
      const old: number[] = []; for (let i = 0; i < t.end; i++) if (t.alive(i) && ec[i] === e) old.push(i);
      for (const i of old) t.deleteRow(s, i);
      addSlots(c, s, d.geo, d.slots);
      touched = old.length || d.slots.length ? [geoBlock(d.geo), "common"] : [geoBlock(d.geo)]; break;
    }
    case "tex": c.replaceTexture(s, d.tex, d.bytes); touched = [texBlock(d.tex)]; break;
    case "addPart": {
      const p = addPart(c, s, d.inDef, d.ofDef, ...partFields(new Rng(d.seed), w));
      must(p.block === d.block, "addPart-home", `${d.inDef} went to ${p.block}, picked ${d.block}`);
      touched = [d.block]; break;
    }
    case "delPart": c.deleteEntity(s, d.block, rowOf(c, d.block, d.part)); touched = [d.block]; break;
    case "addScene": { const g = c.addScene(s); touched = ["common", partsBlock(g)]; break; }
    case "embed": {
      const before = new Set(c.blocks().map((b) => b.id)), g = guidSeq(d.seed);
      c.replaceEmbed(s, d.ext, chairContent({ chair: g(), wood: g() }));
      touched = ["common", ...c.blocks().map((b) => b.id).filter((id) => !before.has(id))].sort();
      must(touched.length === 4, "embed-blocks", `embedding a chair added ${touched.slice(1)}`);   // 口岸块、存部件的块、几何
      break;
    }
  }
  s.commit();
  // 管表的库的自检：计数、身份表、索引各自从头数一遍对照（一步里加进来的块也要建好）
  must(c.doc.selfCheck().length === 0, "edit-selfCheck", `${d.op}: ${JSON.stringify(c.doc.selfCheck().slice(0, 3))}`);
  return touched;
}

// ───────────── 一个案子 ─────────────

async function runCase(seed: number): Promise<{ ok: true } | { ok: false; at: string; tag: string; msg: string }> {
  const r = new Rng(seed);
  let at = "build";
  try {
    const w = build(r, seed);
    at = "save/open";
    const s0 = await saveBytes(w.c);
    const b0 = s0.bytes;
    w.c.markSaved(s0.receipt);
    must(!w.c.doc.isDirty(), "markSaved", "dirty after markSaved(receipt)");
    const c1 = await openF(b0);
    must((await canon(c1)) === (await canon(w.c)), "roundtrip", "the reopened file is not cell-equal by GUID");
    must(c1.check().length === 0, "check", JSON.stringify(c1.check().slice(0, 3)));
    must(c1.issues().length === 0, "issues", JSON.stringify(c1.issues().slice(0, 3)));
    must(c1.doc.selfCheck().length === 0, "selfCheck", JSON.stringify(c1.doc.selfCheck().slice(0, 3)));
    at = "resave";
    must(sameBytes(await bytesOf(await openF(b0)), b0), "resave-cold", "open → save (nothing loaded) changed bytes");
    must(sameBytes(await bytesOf(c1), b0), "resave-warm", "open → loadAll → save changed bytes");
    const locked = await ProjectFile.open(memorySource(b0), opts());
    must(sameBytes((await saveBytes(locked, { asCopy: true })).bytes, b0), "copy-locked", "a copy saved while locked differs");
    at = "links";
    const sc = await openF(b0); await sc.scanUses();
    for (const b of sc.blocks()) {
      const a = sc.linksOf(b.id), z = c1.linksOf(b.id);
      const flat = (m: ReadonlyMap<string, ReadonlySet<string>>) => JSON.stringify([...m].map(([k, x]) => [k, [...x].sort()]).sort());
      must(!!a && !!z && JSON.stringify([...a.outgoing].sort()) === JSON.stringify([...z.outgoing].sort()) && flat(a.places) === flat(z.places) && flat(a.layers) === flat(z.layers), "links", `block ${b.id}`);
    }
    // ⑤ 两份：只装用到的 / 全部装进来
    const mintP = guidSeq(seed ^ 0x5a5a), mintF = guidSeq(seed ^ 0x5a5a);
    const part = await openF(b0, mintP), full = await openF(b0, mintF);
    await full.loadAll();
    const touched = new Set<string>();
    const n = 1 + r.int(8);
    for (let i = 0; i < n; i++) {
      const d = pickEdit(r, full, w);
      if (!d) continue;
      at = `edit ${i} ${d.op}`;
      const tp = await applyEdit(part, w, d, true), tf = await applyEdit(full, w, d, false);
      must(tp.join() === tf.join(), "edit-touch", `${tp} vs ${tf}`);
      for (const x of tp) touched.add(x);
    }
    at = "save edits";
    // 重新编码的 = 记号和刚打开时不一样的块（第二段乙：写回同一个值的那一步内容没变，记号放回去，照抄原来的字节）。
    // 两份要一样；动过但内容没变的块不许重新编码，没动过的块记号不许变。
    const ref = await openF(b0); await ref.loadAll();
    const tokOf = (c: Cartridge, id: string): string | undefined => c.doc.block(id)?.token;
    for (const b of full.blocks()) if (!touched.has(b.id)) must(tokOf(full, b.id) === tokOf(ref, b.id), "token-untouched", `block ${b.id} was not edited but its token moved`);
    const want = [...touched].filter((id) => tokOf(full, id) !== tokOf(ref, id)).sort().join(",");
    const wantP = [...touched].filter((id) => tokOf(part, id) !== tokOf(ref, id)).sort().join(",");
    must(want === wantP, "changed-part-vs-full", `changed ${wantP} (part) vs ${want} (full)`);
    const sp = await saveBytes(part), sf = await saveBytes(full);
    must([...sp.stats.encoded].sort().join(",") === want, "encoded-part", `encoded ${[...sp.stats.encoded].sort()} changed ${want} (touched ${[...touched].sort()})`);
    must([...sf.stats.encoded].sort().join(",") === want, "encoded-full", `encoded ${[...sf.stats.encoded].sort()} changed ${want} (touched ${[...touched].sort()})`);
    must(sameBytes(sp.bytes, sf.bytes), "part-vs-full", "partial and full saves differ");
    const c2 = await openF(sp.bytes);
    must((await canon(c2)) === (await canon(full)), "edit-roundtrip", "reopened edits are not cell-equal");
    must(c2.issues().length === 0, "edit-issues", JSON.stringify(c2.issues().slice(0, 3)));
    must(sameBytes(await bytesOf(c2), sp.bytes), "edit-resave", "re-save after edits changed bytes");
    return { ok: true };
  } catch (e) {
    if (e instanceof Red) return { ok: false, at, tag: e.tag, msg: e.message };
    if (e instanceof ContractError) return { ok: false, at, tag: "contract", msg: e.message };
    return { ok: false, at, tag: e instanceof Error ? e.name : "throw", msg: e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(1, 5).join("\n")}` : String(e) };
  }
}

// ───────────── 跑 ─────────────

const argv = (globalThis as unknown as { process: { argv: string[]; exitCode?: number } }).process;
const opt = (n: string): string | undefined => argv.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const master = opt("seed") !== undefined ? Number(opt("seed")) >>> 0 : freshSeed();
const only = opt("case") !== undefined ? Number(opt("case")) : null;
const seconds = Number(opt("seconds") ?? 3);
console.log(`file-format-random: seed ${master}${only !== null ? ` case ${only}` : ""}（重放：node test/file-format-random.ts --seed=${master} --case=<案子号>）`);
const t0 = performance.now();
let k = only ?? 0, ran = 0, red: { k: number; r: Exclude<Awaited<ReturnType<typeof runCase>>, { ok: true }> } | null = null;
for (;;) {
  const res = await runCase(caseSeed(master, k));
  ran++;
  if (!res.ok) { red = { k, r: res }; break; }
  // 刀 5 丙（edited by Claude Opus 5.5 2026-11-17）：每个案子之后回一次事件循环。画画内核的工件用 WeakRef 弱持有写入记号
  // （src/paint/kernel/src/backend/workpiece/workpiece.ts），WeakRef 碰过的对象要活到这一轮任务结束；这里全是内存里的 Promise，
  // 不回事件循环就一直是同一轮，每个案子的整份文件都放不掉（实测每个案子留 1.6 MB，约 100 秒撑爆 4 GB）。回一次之后堆平在 10 MB 左右。
  await new Promise<void>((done) => setTimeout(done, 0));
  if (only !== null || performance.now() - t0 > seconds * 1000) break;
  k++;
}
if (red) {
  console.log(`file-format-random: 红 · seed ${master} case ${red.k} · ${red.r.at} · [${red.r.tag}] ${red.r.msg}`);
  argv.exitCode = 1;
} else {
  console.log(`file-format-random: 绿 · ${ran} 个案子 · ${((performance.now() - t0) / 1000).toFixed(1)} 秒`);
}
