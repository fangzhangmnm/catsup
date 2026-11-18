// lib/file-format 的测试工具（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的 ProjectFile；整份字节只在测试里拼（来源 = memorySource、去处 = memorySink）。
// · 确定的 GUID、node 的压缩递进件、直接生成几何的块（第十九节第 1 条：几何的数组直接算出来；排法走 encodeGeometryBlock，名单的数组在最前面）。
// · canon：把整份工程文件全部装进来，按 GUID 展开成一段文字（行号不算内容：引用换成 GUID、每张表按内容排）。逐格相等 = 这段文字相等。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：样本换成契约第四稿的定义 + 部件（sample 的说明在 Sample 上）。
// · rezip / editSafetensors：在条目这一层动手脚（改名、加不认识的条目和数组、改清单）。editSafetensors 写回去照官方库的排法（名单不在最前也读得开）。
import { BLOCK_TABLES, ProjectFile, blockId, defaultBlockPath, encodeGeometryBlock, encodeTablesBlock, type BlockId, type EmbedContent, type ProjectFileOptions, type SaveOptions, type SaveResult } from "../../lib/file-format/index.ts";
import { ZipReader, ZipWriter, memorySink, memorySource, parseHeader, readSafetensors, tensorAt, writeSafetensors, type ByteSource, type Tensor } from "../../lib/binary-layout/index.ts";
import { Doc, type CellValue, type Step, type Table, type TableDecl } from "../../lib/undo-tables/index.ts";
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
  // 打开的文件另起一串 GUID（刀 5 乙）：和样本那一串（00c0ffee…）不撞；两次打开造出来的一样，逐字节比较照旧
  const f = await ProjectFile.open(o.source ?? memorySource(bytes), opts({ devChecks: o.dev ?? true, mintGuid: guidSeq(0x0be0be00) }));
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

/**
 * quads 张四边形的网格体；slots = 材质槽指着的 GUID，面轮流用代号 0、1……（每三张空一张不上材质）。几何的块里只写代号（施工单第十八节）：
 * 槽的行在 common，用 addSlots / addMesh 写（edited by Claude Opus 5.5 2026-11-18）。
 */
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
    const idx = new Int32Array(quads), has = new Uint8Array(quads);
    for (let q = 0; q < quads; q++) { if (q % 3 !== 2) { idx[q] = q % slots.length; has[q] = 1; } }
    t.set("face.material_slot", { dtype: "I32", shape: [quads], data: idx });
    t.set("face.material_slot.has", { dtype: "BOOL", shape: [quads], data: has });
  }
  return encodeGeometryBlock(t, meta);
}
/** 定义 def 的槽（common 的明细，entity = def）：代号 i → targets[i]（材质槽收材质，UV 槽收一套 UV）。返回写的行。 */
export function addSlots(c: ProjectFile, s: Step, def: string, targets: readonly string[], table: "material_slot" | "uv_slot" = "material_slot"): number[] {
  const e = rowOf(c, "common", def), col = table === "material_slot" ? "material" : "uv_set";
  return targets.map((g, code) => c.table("common", table).addRow(s, { entity: e, code, [col]: c.refRow(s, "common", g) }));
}
/** 一个网格体的定义：makeGeometryBlock(quads, materials, seed) + 它的材质槽。 */
export function addMesh(c: ProjectFile, s: Step, quads: number, materials: readonly string[], d: { readonly seed?: number; readonly name?: string; readonly livesIn?: string } = {}): string {
  const g = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(quads, materials, d.seed ?? 1), name: d.name, livesIn: d.livesIn });
  addSlots(c, s, g, materials);
  return g;
}

// ───────────── 块的身份（刀 5 甲：种类 + 谁的；paths.ts blockId）─────────────

/** 定义 g 自成一块时，它那一块部件。 */
export const partsBlock = (g: string): BlockId => blockId("parts", g);
/** 定义 g 的几何那一块。 */
export const geoBlock = (g: string): BlockId => blockId("geometry", g);
/** 画 g 那一块。 */
export const texBlock = (g: string): BlockId => blockId("texture", g);

// ───────────── 建东西 ─────────────

/** 在一块里加一个住在这里的实体，带几种表（每种一行，entity 自动填）。返回实体的行。 */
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
/** refs 的样子：表里要换成行号的引用 { "in_layer.layer": GUID }（换成那一块里的行，占位的照要加）。 */
function withRefs(c: ProjectFile, s: Step, block: BlockId, comps: Readonly<Record<string, Readonly<Record<string, CellValue>>>>, refs: Readonly<Record<string, string>>): Record<string, Record<string, CellValue>> {
  const all: Record<string, Record<string, CellValue>> = {};
  for (const [k, v] of Object.entries(comps)) all[k] = { ...v };
  for (const [k, g] of Object.entries(refs)) { const [comp, col] = k.split("."); all[comp] = { ...(all[comp] ?? {}), [col]: c.refRow(s, block, g) }; }
  return all;
}
/**
 * 在定义 inDef 里放一个摆着 ofDef 的部件（走 ProjectFile.addPart：行放进 inDef 的老家那一块），再加几种表（comps、refs）。
 * at = 测试要故意放错地方 / 指定 GUID 时：直接在那一块写行（不走 addPart）。
 */
export function addPart(c: ProjectFile, s: Step, inDef: string, ofDef: string, comps: Readonly<Record<string, Readonly<Record<string, CellValue>>>> = {}, refs: Readonly<Record<string, string>> = {}, at?: { readonly block?: BlockId; readonly guid: string }): { readonly block: BlockId; readonly row: number; readonly guid: string } {
  let p: { readonly block: BlockId; readonly row: number; readonly guid: string };
  if (!at) p = c.addPart(s, inDef, ofDef);
  else {
    const block = at.block ?? partsBlock(c.homeOf(inDef) ?? inDef), guid = at.guid;
    const row = c.table(block, "entity").addRow(s, { guid, absent: 0 });
    c.table(block, "part").addRow(s, { entity: row, in: c.refRow(s, block, inDef), of: c.refRow(s, block, ofDef) });
    p = { block, row, guid };
  }
  for (const [comp, vals] of Object.entries(withRefs(c, s, p.block, comps, refs))) c.table(p.block, comp).addRow(s, { entity: p.row, ...vals });
  return p;
}

/**
 * 样本里的东西。scene、scene2 = 自成一块、带入口记号的空定义；geo、geo2 = 网格体的定义，住在 scene 那一块；empty = 空的定义，也住在 scene 那一块。
 * parts = 四个部件的 GUID：[0] 在 scene 里摆 geo（位置、旋转、名字、在 layer 那一层）；[1] 在 geo 里摆 geo2（行在 scene 那一块；位置、缩放）；
 * [2] 在 scene 里摆 empty（藏着）；[3] 在 scene2 里摆 scene（位置、锁着）。
 */
export interface Sample { readonly c: ProjectFile; readonly scene: string; readonly scene2: string; readonly geo: string; readonly geo2: string; readonly empty: string; readonly tex: string; readonly mat: string; readonly layer: string; readonly parts: readonly string[]; readonly mint: () => string }

/** 一份小的工程文件（Sample 说的那些）。新建的不锁。 */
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
  const scene = c.addScene(s, { name: "main" });
  const scene2 = c.addScene(s, { name: "showroom" });
  const geo = addMesh(c, s, 6, [mat], { name: "box", livesIn: scene });
  const geo2 = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(3, [], 2), livesIn: scene });
  const empty = c.addDefinition(s, { kind: "empty", livesIn: scene });
  const parts = [
    addPart(c, s, scene, geo, { position: { xyz: [1000, -2000, 3] }, rotation: { axis: [0, 0, 1], angle: 90 }, name: { text: "坦克" } }, { "in_layer.layer": layer }).guid,
    addPart(c, s, geo, geo2, { position: { xyz: [0, 0, 500] }, scale: { xyz: [-1, 2, 2] } }).guid,
    addPart(c, s, scene, empty, { hidden: {} }).guid,
    addPart(c, s, scene2, scene, { position: { xyz: [5, 5, 5] }, locked: {} }).guid,
  ];
  s.commit();
  return { c, scene, scene2, geo, geo2, empty, tex, mat, layer, parts, mint };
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

// ───────────── 口岸块的字节（第 3 集刀 1c；edited by Claude Opus 5.5 2026-11-18）─────────────

/** 一块表（种类 kind）的字节：fill 往里写行；ref(g) = 那个 GUID 的占位行（没有就加）。 */
export function tablesBlock(kind: string, id: string, fill: (t: (n: string) => Table, s: Step, ref: (g: string) => number) => void): Uint8Array {
  const d = new Doc({ devChecks: false });
  const s = d.begin({ name: "build" });
  const p = d.addBlock(s, id, kind, BLOCK_TABLES as readonly TableDecl[]);
  const t = (n: string): Table => p.tables.get(n)!;
  const rows = new Map<string, number>();
  const ref = (g: string): number => { let r = rows.get(g); if (r === undefined) { r = t("entity").addRow(s, { guid: g, absent: 1 }); rows.set(g, r); } return r; };
  fill(t, s, ref);
  s.commit();
  return encodeTablesBlock(p, { what: id });
}
export interface ChairIds { readonly chair: string; readonly wood: string; readonly stone?: string }
export interface ChairOpts { readonly woodColor?: readonly [number, number, number]; readonly slotCodes?: number; /** 椅子的材质槽几个（代号 0、1……都指着木头；默认 1）。 */ readonly slots?: number; readonly living?: boolean; readonly chairAs?: string; readonly dropFile?: boolean }
export const REMOTE = (n: number): string => `0000abcd-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
/** 一把椅子（网格体，带几何和一块空的部件）+ 一种木头（椅子的材质槽 0）+ 可选的一种石头（没人用）。 */
export function chairContent(g: ChairIds, o: ChairOpts = {}): EmbedContent {
  const geoPath = defaultBlockPath("geometry", g.chair, "safetensors", "imports");
  const partsPath = defaultBlockPath("parts", g.chair, "safetensors", "imports");
  const block = tablesBlock("embed", "embed:new", (t, s, ref) => {
    const c = ref(g.chair), w = ref(g.wood);
    if (o.living) t("entity").set(s, "absent", c, 0);
    t("definition").addRow(s, { entity: c, kind: "mesh", coplanar_tolerance: null, draw_frame: null, file: geoPath });
    t("part_block").addRow(s, { entity: c, file: partsPath });
    t("name").addRow(s, { entity: c, text: "椅子" });
    t("material").addRow(s, { entity: w, color: o.woodColor ?? [0.6, 0.4, 0.2], color_texture: null });
    t("name").addRow(s, { entity: w, text: "木头" });
    for (let k = 0; k < (o.slots ?? 1); k++) t("material_slot").addRow(s, { entity: c, code: k, material: w });
    if (g.stone) t("material").addRow(s, { entity: ref(g.stone), color: [0.5, 0.5, 0.5], color_texture: null });
  });
  const files = new Map<string, Uint8Array>([[geoPath, makeGeometryBlock(4, Array<string>(o.slotCodes ?? 1).fill("x"))]]);
  if (!o.dropFile) files.set(partsPath, tablesBlock("parts", "parts:new", () => {}));
  const items = [
    { guid: g.chair, remoteGuid: REMOTE(1), as: o.chairAs ?? "definition", stamp: "z:11:22", seal: "seal-chair" },
    { guid: g.wood, remoteGuid: REMOTE(2), as: "material", stamp: "z:11:22", seal: "seal-wood" },
    ...(g.stone ? [{ guid: g.stone, remoteGuid: REMOTE(3), as: "material", stamp: "z:11:22", seal: "seal-stone" }] : []),
  ];
  return { items, block, files };
}
