// 数据层 lib/file-format：BlockView 的三问在两条路上答得一样（第 3 集刀 2 第 ② 段；施工单第二十六节 QI-1；提案 ai-docs/20261118-definition-graph-proposal.md 8.6）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 2 第 ② 段 / 2026-11-18
// 同一份字节：装进能改的那边（ProjectFile → blockView → lib/undo-tables 的索引）和只读解开（decodeTablesBlock → decodedView → 冻结索引），
// 每一块（common、存部件的块、口岸块）entity 的每一行：referrers / under / 每一栏的 referrersIn、每个 GUID 的 rowOf 逐行一样。
// 样本 = kit 的 sample + 一份嵌进来的椅子（口岸块）+ 场景那一块里塞人的引用列（带一格没有值）和一张人的表（挂在身份上、自己也带一列引用）。
import { describe, it, eq, assert } from "./runner.mjs";
import { COMMON_BLOCK, COMMON_PATH, DuplicateGuidError, NAMES_FIRST, PADDING, blockView, decodeTablesBlock, decodedView, frozenIndexOf, stampOfBytes, type BlockId, type BlockView } from "../lib/file-format/index.ts";
import { parseHeader, rawAt, writeSafetensors, type RawTensor } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { addEntity, chairContent, openBytes, partsBlock, rezip, rowOf, sample, saved, unzip } from "./file-format/kit.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";

function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
const i32 = (...v: number[]): Uint8Array => new Uint8Array(new Int32Array(v).buffer);
const raw = (dtype: RawTensor["dtype"], shape: readonly number[], bytes: Uint8Array): RawTensor => ({ dtype, shape, raw: bytes });
/** 一份 .safetensors 末尾加几个数组和说明（原来的数组原样拿字节）。 */
function addArrays(block: Uint8Array, add: readonly (readonly [string, RawTensor])[], meta: Readonly<Record<string, string>>): Uint8Array {
  const h = parseHeader(block, block.length);
  const t = new Map<string, RawTensor>();
  for (const [n, a] of h.arrays) if (n !== PADDING) t.set(n, raw(a.dtype, a.shape, rawAt(block, h, n)));
  for (const [n, x] of add) t.set(n, x);
  return writeSafetensors(t, { ...h.meta, ...meta }, { first: NAMES_FIRST, padAfterFirst: PADDING, tail: add.map(([n]) => n) });
}

/** 一块的全部答案（每一行一段，比字符串）。 */
function answers(v: BlockView, refCols: readonly (readonly [string, string])[]): string[] {
  const n = v.size("entity"), out: string[] = [];
  for (let r = -1; r < n + 2; r++) {
    const parts = [`#${r} referrers ${JSON.stringify(v.referrers(r))}`, `under ${JSON.stringify(v.under(r))}`];
    for (const [t, c] of refCols) parts.push(`${t}.${c} ${JSON.stringify(v.referrersIn(r, t, c))}`);
    out.push(parts.join(" | "));
  }
  for (const r of v.rows("entity")) out.push(`rowOf ${v.guid(r)} = ${v.rowOf(v.guid(r))}`);
  out.push(`rowOf (in no row) = ${v.rowOf("ffffffff-ffff-4fff-bfff-fffffffffff0")}`);
  return out;
}

async function richFile(): Promise<{ bytes: Uint8Array; scene: string }> {
  const S = sample();
  const ext = S.mint(), chair = S.mint(), wood = S.mint();
  step(S.c, "external file", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "lib/椅子.catsup" } }));
  step(S.c, "embed", (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood })));
  const base = await saved(S.c);
  // 场景那一块：程序的表上一列人的引用（一格没有值）+ 一张人的表（挂在身份上、带一列引用）
  const b0 = await openBytes(base);
  await b0.load(partsBlock(S.scene));
  const E = (g: string) => rowOf(b0, partsBlock(S.scene), g);
  const [o0, o1, o2] = [E(S.parts[0]), E(S.parts[1]), E(S.parts[2])];
  const P = b0.table(partsBlock(S.scene), "position").count;
  assert(P === 2, `two positions in the scene block, got ${P}`);
  const tp = b0.block(partsBlock(S.scene)).path;
  const bytes = await rezip(base, (m) => m.set(tp, addArrays(m.get(tp)!, [
    ["position.buddy", raw("I32", [P], i32(o2, 0))], ["position.buddy.has", raw("BOOL", [P], new Uint8Array([1, 0]))],   // 没有值的那一格照契约写 0
    ["health.entity", raw("I32", [3], i32(o0, o1, o0))], ["health.friend", raw("I32", [3], i32(o1, o1, o2))],
  ], { "ref.position.buddy": "entity", "ref.health.entity": "entity", "ref.health.friend": "entity", "custom.health": "hit points" })));
  return { bytes, scene: S.scene };
}

describe("数据层 lib/file-format · 三问两条路答得一样（第二十六节第 ② 段）", () => {
  it("同一份字节：能改的那边和只读的这边，每一块 entity 的每一行三问逐行一样", async () => {
    const { bytes, scene } = await richFile();
    const f = await openBytes(bytes);
    await f.loadAll();
    const zip = await unzip(bytes);
    const ids: BlockId[] = [COMMON_BLOCK, ...f.blocks().filter((b) => b.kind === "parts" || b.kind === "embed").map((b) => b.id)];
    assert(ids.includes(partsBlock(scene)), "the scene block is listed");
    assert(ids.some((id) => id.startsWith("embed:")), "an embed block is listed");
    let rows = 0, groups = 0, hooks = 0;
    for (const id of ids) {
      const path = id === COMMON_BLOCK ? COMMON_PATH : f.block(id).path;
      const b = zip.get(path)!;
      const dec = decodeTablesBlock(b, path, stampOfBytes(b), id);
      const ro = decodedView(dec), ed = blockView(f.doc.block(id)!);
      const refCols = dec.decls.flatMap((d) => d.columns.filter((c) => c.ref === "entity").map((c) => [d.name, c.name] as const));
      const a = answers(ed, refCols), want = answers(ro, refCols);
      for (let i = 0; i < Math.max(a.length, want.length); i++) eq(a[i], want[i], `${id} line ${i}`);
      rows += ed.size("entity");
      for (let r = 0; r < ed.size("entity"); r++) { groups += ed.referrers(r).length; hooks += ed.under(r).length; }
      eq(frozenIndexOf(dec).stats.guids, ro.rows("entity").length, `${id}: every row filed once`);
    }
    // 样本真的走到了：人的那两列、人的表都在答案里
    const sv = blockView(f.doc.block(partsBlock(scene))!);
    const o0 = sv.rowOf(sv.guid(sv.rows("entity").find((r) => sv.referrersIn(r, "health", "entity").length === 2)!));
    eq(JSON.stringify(sv.referrersIn(o0, "health", "entity")), "[0,2]", "the person's table hangs twice on the first part");
    assert(sv.under(o0).some((g) => g.table === "health"), "under() lists the person's table");
    const buddies = sv.rows("entity").flatMap((r) => sv.referrersIn(r, "position", "buddy"));
    eq(JSON.stringify(buddies), "[0]", "the person's ref column on a program table: row 0 points, row 1 has no value");
    assert(rows > 20 && groups > 20 && hooks > 10, `the sample is not trivial (rows ${rows}, groups ${groups}, hooks ${hooks})`);
  });

  it("只读的这边：问不存在的栏 / 不指着 entity 的栏 = 抛；同一个 GUID 写在两行 = rowOf 抛，别的 GUID 照常答", async () => {
    const { bytes } = await richFile();
    const zip = await unzip(bytes), b = zip.get(COMMON_PATH)!;
    const dec = decodeTablesBlock(b, COMMON_PATH, stampOfBytes(b), COMMON_BLOCK);
    const v = decodedView(dec);
    const bad = (fn: () => unknown, re: RegExp, what: string) => { try { fn(); } catch (e) { assert(re.test((e as Error).message), `${what}: ${(e as Error).message}`); return; } throw new Error(`${what}: did not throw`); };
    bad(() => v.referrersIn(0, "nope", "entity"), /has no table nope/, "no table");
    bad(() => v.referrersIn(0, "name", "nope"), /has no column nope/, "no column");
    bad(() => v.referrersIn(0, "name", "text"), /does not point at entity/, "not a ref");
    // 改一份头：common 的第 1 行写成第 0 行的 GUID（文件本身的毛病）
    const g = dec.tables.get("entity")!.columns.get("guid")!;
    const vals = [...g.vals!]; vals[1] = vals[0];
    const ent = dec.tables.get("entity")!;
    const tables = new Map(dec.tables); tables.set("entity", { ...ent, columns: new Map(ent.columns).set("guid", { ...g, vals }) });
    const dv = decodedView({ tables, decls: dec.decls });
    let err: unknown = null;
    try { dv.rowOf(vals[0] as string); } catch (e) { err = e; }
    assert(err instanceof DuplicateGuidError, `a DuplicateGuidError, got ${String(err)}`);
    eq(JSON.stringify((err as DuplicateGuidError).rows), "[0,1]");
    eq(dv.rowOf(vals[2] as string), 2, "another GUID answers");
  });

  it("能改的那边一步里重了的身份：blockView 的 rowOf 抛的是 BlockView 那一层的 DuplicateGuidError", async () => {
    const S = sample();
    const s = S.c.doc.begin({ name: "dup" });
    const g = S.c.table("common", "entity").guid(0);
    S.c.table("common", "entity").addRow(s, { guid: g, absent: 1 });
    let err: unknown = null;
    try { blockView(S.c.doc.block(COMMON_BLOCK)!).rowOf(g); } catch (e) { err = e; }
    s.cancel();
    assert(err instanceof DuplicateGuidError, `a file-format DuplicateGuidError, got ${String(err)}`);
    eq(blockView(S.c.doc.block(COMMON_BLOCK)!).rowOf(g), 0, "after cancel");
  });
});
