// lib/file-format 的测试工具（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的 ProjectFile；整份字节只在测试里拼（来源 = memorySource、去处 = memorySink）。
// · 确定的 GUID、node 的压缩递进件、直接生成几何的块（第十九节第 1 条：几何的数组直接算出来；排法走 encodeGeometryBlock，名单的数组在最前面）。
// · canon：把整份工程文件全部装进来，按 GUID 展开成一段文字（行号不算内容：引用换成 GUID、每张组件表按内容排）。逐格相等 = 这段文字相等。
// · rezip / editSafetensors：在条目这一层动手脚（改名、加不认识的条目和数组、改清单）。editSafetensors 写回去照官方库的排法（名单不在最前也读得开）。
import { BLOCK_TABLES, ProjectFile, blockId, encodeGeometryBlock, type BlockId, type ProjectFileOptions, type SaveOptions, type SaveResult } from "../../lib/file-format/index.ts";
import { ZipReader, ZipWriter, memorySink, memorySource, parseHeader, readSafetensors, tensorAt, writeSafetensors, type ByteSource, type Tensor } from "../../lib/binary-layout/index.ts";
import type { CellValue, Step, Table } from "../../lib/undo-tables/index.ts";
import { nodeZipCodec } from "../../tools/convert-legacy/node-zip-codec.ts";

export { nodeZipCodec };

/** 确定的 GUID：前缀 + 计数（测试用；真的是随机的）。 */
export function guidSeq(tag = 0): () => string {
  let i = 0;
  return () => `${(tag >>> 0).toString(16).padStart(8, "0")}-0000-4000-8000-${(++i).toString(16).padStart(12, "0")}`;
}

export function opts(extra?: Partial<ProjectFileOptions>): ProjectFileOptions {
  return { codec: nodeZipCodec, savedBy: "test 0.0.0", devChecks: true, mintGuid: guidSeq(0xc0ffee), ...extra };
}

/** 打开一份字节（来源 = 内存）。unlocked = 打开后顺手解锁（老的测试都是在能改的文件上做的）。 */
export async function openBytes(bytes: Uint8Array, o: { readonly dev?: boolean; readonly unlocked?: boolean; readonly source?: ByteSource } = {}): Promise<ProjectFile> {
  const f = await ProjectFile.open(o.source ?? memorySource(bytes), opts({ devChecks: o.dev ?? true }));
  if (o.unlocked ?? true) f.unlock();
  return f;
}

/** 来源里的桌面条目原样交回（「上层什么都没改」）。 */
export async function handBack(c: ProjectFile): Promise<Map<string, Uint8Array | null>> {
  const m = new Map<string, Uint8Array | null>();
  for (const p of c.workbenchEntries()) m.set(p, await c.readEntry(p));
  return m;
}

/** 存进内存：结果 + 写出来的整份字节。workbench 不给 = 原样交回。 */
export async function saveBytes(c: ProjectFile, o: Partial<Omit<SaveOptions, "sink">> = {}): Promise<SaveResult & { readonly bytes: Uint8Array; readonly writes: readonly number[] }> {
  const sink = memorySink();
  const r = await c.save({ ...o, sink, workbench: o.workbench ?? await handBack(c) });
  return { ...r, bytes: sink.bytes(), writes: sink.writes };
}
/** 只要字节。 */
export async function saved(c: ProjectFile, workbench?: ReadonlyMap<string, Uint8Array | null>): Promise<Uint8Array> { return (await saveBytes(c, { workbench })).bytes; }

// ───────────── 几何的块（直接生成数组）─────────────

/** quads 张四边形的网格体；slots = 材质槽指着的 GUID（面轮流用）。 */
export function makeGeometryBlock(quads: number, slots: readonly string[] = [], seed = 1): Uint8Array {
  const n = quads * 4;
  const pos = new Int32Array(n * 3), edge = new Int32Array(n * 2), ends = new Int32Array(quads), corner = new Int32Array(n);
  for (let q = 0; q < quads; q++) {
    const x = (q * 7919 + seed * 104729) % 100000;
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let k = 0; k < 4; k++) {
      const p = q * 4 + k;
      pos.set([x + sq[k][0] * 1000, sq[k][1] * 1000, q * 10], p * 3);
      edge.set([p, q * 4 + ((k + 1) % 4)], p * 2);
      corner[p] = p;
    }
    ends[q] = (q + 1) * 4;
  }
  const t = new Map<string, Tensor>([
    ["point.position", { dtype: "I32", shape: [n, 3], data: pos }],
    ["edge.point", { dtype: "I32", shape: [n, 2], data: edge }],
    ["face.corner_end", { dtype: "I32", shape: [quads], data: ends }],
    ["corner.point", { dtype: "I32", shape: [n], data: corner }],
  ]);
  const meta: Record<string, string> = { "unit.point.position": "1e-6 m", "ref.edge.point": "point", "range.face.corner_end": "corner", "ref.corner.point": "point" };
  if (slots.length) {
    const g = new Uint8Array(slots.length * 16);
    slots.forEach((s, i) => g.set(hexGuid(s), i * 16));
    const idx = new Int32Array(quads), has = new Uint8Array(quads);
    for (let q = 0; q < quads; q++) { if (q % 3 !== 2) { idx[q] = q % slots.length; has[q] = 1; } }
    t.set("material_slot.guid", { dtype: "U8", shape: [slots.length, 16], data: g });
    t.set("face.material_index", { dtype: "I32", shape: [quads], data: idx });
    t.set("face.material_index.has", { dtype: "BOOL", shape: [quads], data: has });
    meta["ref.face.material_index"] = "material_slot";
  }
  return encodeGeometryBlock(t, meta);
}
function hexGuid(s: string): Uint8Array {
  const h = s.replace(/-/g, ""), b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) b[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return b;
}

// ───────────── 块的身份（刀 5 甲：种类 + 谁的；paths.ts blockId）─────────────

/** 场景 g 的树那一块。 */
export const treeBlock = (g: string): BlockId => blockId("tree", g);
/** 几何资源 g 那一块。 */
export const geoBlock = (g: string): BlockId => blockId("geometry", g);
/** 画 g 那一块。 */
export const texBlock = (g: string): BlockId => blockId("texture", g);

// ───────────── 建东西 ─────────────

/** 在一块里加一个住在这里的实体，带几种组件（每种一行，entity 自动填）。返回实体的行。 */
export function addEntity(c: ProjectFile, s: Step, block: BlockId, guid: string, comps: Readonly<Record<string, Readonly<Record<string, CellValue>>>> = {}): number {
  const e = c.table(block, "entity").addRow(s, { guid, absent: 0 });
  for (const [comp, vals] of Object.entries(comps)) c.table(block, comp).addRow(s, { entity: e, ...vals });
  return e;
}
/** 一块里某个 GUID 的行（住在这里或占位）；没有 = -1。 */
export function rowOf(c: ProjectFile, block: BlockId, guid: string): number {
  const t = c.table(block, "entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && t.guid(r) === guid) return r;
  return -1;
}
/** 场景 scene 的树里加一个物体：父亲是场景（parent === 场景的 GUID）或本树里的物体。refs = 组件里要换成行号的引用：{ "use_geometry.geometry": GUID }。 */
export function addObject(c: ProjectFile, s: Step, scene: string, guid: string, parent: string, comps: Readonly<Record<string, Readonly<Record<string, CellValue>>>> = {}, refs: Readonly<Record<string, string>> = {}): number {
  const tree = treeBlock(scene);
  const pr = parent === scene ? c.refRow(s, tree, scene) : rowOf(c, tree, parent);
  if (pr < 0) throw new Error(`no parent ${parent} in tree ${tree}`);
  const all: Record<string, Record<string, CellValue>> = { parent: { parent: pr } };
  for (const [k, v] of Object.entries(comps)) all[k] = { ...v };
  for (const [k, g] of Object.entries(refs)) { const [comp, col] = k.split("."); all[comp] = { ...(all[comp] ?? {}), [col]: c.refRow(s, tree, g) }; }
  return addEntity(c, s, tree, guid, all);
}

export interface Sample { readonly c: ProjectFile; readonly scene: string; readonly scene2: string; readonly geo: string; readonly geo2: string; readonly tex: string; readonly mat: string; readonly layer: string; readonly objs: readonly string[]; readonly mint: () => string }

/** 一份小的工程文件：两个场景（第二个摆第一个）、两份几何、一张画、一个材质、一层、几个物体。新建的不锁。 */
export function sample(o: ProjectFileOptions = opts()): Sample {
  const mint = o.mintGuid!;
  const c = ProjectFile.create({ ...o, mintGuid: mint });
  const s = c.doc.begin({ name: "build" });
  const layer = mint();
  addEntity(c, s, "common", layer, { layer: { visible: 1 }, name: { text: "层 1" } });
  const tex = c.addTexture(s, { value: "color", content: "paint", media_type: "image/png", ext: "png", bytes: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]) });
  const mat = mint();
  const texRow = rowOf(c, "common", tex);
  addEntity(c, s, "common", mat, { material: { color: [0.5, 0.25, 1], color_texture: texRow }, name: { text: "红" } });
  const geo = c.addGeometry(s, "mesh", makeGeometryBlock(6, [mat]), { name: "box" });
  const geo2 = c.addGeometry(s, "mesh", makeGeometryBlock(3, [], 2));
  const scene = c.addScene(s, { name: "main" });
  const scene2 = c.addScene(s, { name: "showroom" });
  const objs = [mint(), mint(), mint(), mint()];
  addObject(c, s, scene, objs[0], scene, { position: { xyz: [1000, -2000, 3] }, rotation: { axis: [0, 0, 1], angle: 90 }, name: { text: "坦克" } }, { "use_geometry.geometry": geo, "in_layer.layer": layer });
  addObject(c, s, scene, objs[1], objs[0], { position: { xyz: [0, 0, 500] }, scale: { xyz: [-1, 2, 2] } }, { "use_geometry.geometry": geo2 });
  addObject(c, s, scene, objs[2], scene, { hidden: {} });
  addObject(c, s, scene2, objs[3], scene2, { position: { xyz: [5, 5, 5] }, locked: {} }, { "place_tree.tree": scene });
  s.commit();
  return { c, scene, scene2, geo, geo2, tex, mat, layer, objs, mint };
}

// ───────────── 逐格展开 ─────────────

const num = (x: number): string | number => (Object.is(x, -0) ? "-0" : Number.isNaN(x) ? "NaN" : x);
function cell(t: Table, colName: string, type: string, width: number, ref: string | undefined, optional: boolean, r: number, guidOf: (table: string, row: number) => string): unknown {
  if (optional && t.has(colName)[r] === 0) return null;
  if (type === "guid") return t.guidAt(colName, r);
  if (type === "text") return t.text(colName, r);
  if (type === "ints") return t.ints(colName, r).map(num);
  if (type === "bytes") return fnv(t.bytesAt(colName, r));
  const d = t.col(colName);
  if (ref !== undefined) return guidOf(ref, d[r]);
  if (width === 1) return num(d[r]);
  return Array.from({ length: width }, (_, j) => num(d[r * width + j]));
}
function fnv(b: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return `${b.length}:${h.toString(16)}`;
}

/**
 * 全部装进来（要解锁着），按 GUID 展开。占位的行只算有人指着的。
 * 人的东西（第三段）：人的列、人的表照格子展开（指着人的表的引用写成「表#行」）；原样带着的写名单里的名字。program = 只比程序的表和列。
 */
export async function canon(c: ProjectFile, opts?: { readonly program?: boolean }): Promise<string> {
  await c.loadAll();
  const program = !!opts?.program;
  const out: Record<string, unknown> = {};
  for (const b of c.blocks().sort((a, z) => (a.id < z.id ? -1 : 1))) {
    const p = c.doc.block(b.id)!;
    if (p.bytes) { out[`${b.kind} ${b.id} @${b.path}`] = fnv(p.bytes); continue; }
    const ent = p.tables.get("entity")!;
    const guidOf = (table: string, row: number): string => {
      if (table !== "entity") { if (PROGRAM_TABLES.has(table)) throw new Error(`ref into ${table}`); return `${table}#${row}`; }
      return (ent.col("absent")[row] === 1 ? "absent:" : "") + ent.guid(row);
    };
    const tables: Record<string, unknown> = {};
    const ents: string[] = [];
    for (let r = 0; r < ent.end; r++) if (ent.alive(r) && (ent.col("absent")[r] === 0 || ent.refCount(r) > 0)) ents.push(guidOf("entity", r));
    tables.entity = ents.sort();
    for (const t of p.tables.values()) {
      if (t.name === "entity" || !t.columns.length || (program && !PROGRAM_TABLES.has(t.name))) continue;
      const cols = t.columns.filter((cd) => !program || !cd.meta?.custom);
      const rows: string[] = [];
      for (let r = 0; r < t.end; r++) {
        if (!t.alive(r)) continue;
        const o: Record<string, unknown> = {};
        for (const cd of cols) o[cd.name] = cell(t, cd.name, cd.type, cd.width ?? 1, cd.ref, !!cd.optional, r, guidOf);
        rows.push(JSON.stringify(o));
      }
      if (rows.length) tables[t.name] = rows.sort();
    }
    out[`${b.kind} ${b.id} @${b.path}`] = tables;
  }
  if (!program) out.custom = c.custom().items.filter((i) => i.kind !== "table-column" && i.kind !== "person-table").map((i) => `${i.block} ${i.kind} ${i.name}`).sort();
  return JSON.stringify(out, null, 1);
}
const PROGRAM_TABLES = new Set(BLOCK_TABLES.map((t) => t.name));

// ───────────── 在 zip 这一层动手脚 ─────────────

/** 把工程文件解开成 路径 → 字节（按原来的先后）。 */
export async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec);
  const m = new Map<string, Uint8Array>();
  for (const e of z.entries()) m.set(e.path, await z.read(e.path));
  return m;
}
/** 写一个 zip（自己带压缩的存着，别的压）。 */
export async function zipOf(m: ReadonlyMap<string, Uint8Array>): Promise<Uint8Array> {
  const sink = memorySink();
  const w = new ZipWriter(sink, nodeZipCodec);
  for (const [path, data] of m) await w.add(path, data, /\.(png|jpe?g|ora)$/.test(path));
  await w.finish();
  return sink.bytes();
}
/** 解开、改、再写回一个 zip。 */
export async function rezip(bytes: Uint8Array, edit: (m: Map<string, Uint8Array>) => void): Promise<Uint8Array> {
  const m = await unzip(bytes);
  edit(m);
  return zipOf(m);
}
/** 改工程文件里一份 .safetensors 的数组和说明。 */
export function editSafetensors(bytes: Uint8Array, edit: (t: Map<string, Tensor>, meta: Record<string, string>) => void): Uint8Array {
  const f = readSafetensors(bytes);
  const t = new Map(f.tensors), meta = { ...f.header.meta };
  edit(t, meta);
  return writeSafetensors(t, meta);
}
/** 工程文件里每个条目压好的那一段（比「没有重新编码」用）。 */
export async function rawEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec);
  const m = new Map<string, Uint8Array>();
  for (const e of z.entries()) m.set(e.path, await z._compressed(e.path, 0, e.compressedSize));
  return m;
}
/** 一个条目在整份文件里占的字节范围 [本地头, 数据结尾)。 */
export async function entrySpans(bytes: Uint8Array): Promise<Map<string, readonly [number, number]>> {
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec);
  const m = new Map<string, readonly [number, number]>();
  for (const e of z.entries()) m.set(e.path, [e.headerAt, e.headerAt + 30 + new TextEncoder().encode(e.path).length + e.compressedSize]);
  return m;
}
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** 第 87 条：每份 .safetensors 的数据段从 8 的倍数开始、每个数组的起点是它每个数的字节数的整数倍、padding 全零。返回不对的地方。 */
const ELEM: Readonly<Record<string, number>> = { F64: 8, I64: 8, I32: 4, U8: 1, BOOL: 1 };
export async function alignmentProblems(bytes: Uint8Array): Promise<string[]> {
  const out: string[] = [];
  for (const [p, b] of await unzip(bytes)) {
    if (!p.endsWith(".safetensors")) continue;
    const h = parseHeader(b, b.length);
    if (h.headerBytes % 8) out.push(`${p}: data starts at ${h.headerBytes}`);
    for (const a of h.arrays.values()) if (a.begin % (ELEM[a.dtype] ?? 1)) out.push(`${p}: ${a.name} (${a.dtype}) starts at ${a.begin}`);
    if (h.arrays.has("padding")) {
      const t = tensorAt(b, h, "padding");
      if (t.dtype !== "U8" || [...(t.data as Uint8Array)].some((x) => x !== 0)) out.push(`${p}: padding is not all-zero U8`);
    }
  }
  return out;
}
