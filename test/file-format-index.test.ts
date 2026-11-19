// 数据层 lib/file-format：BlockView 的三问在两条路上答得一样（第 3 集刀 2 第 ② 段；施工单第二十六节 QI-1；提案 ai-docs/20261118-definition-graph-proposal.md 8.6）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 2 第 ② 段 / 2026-11-18
// 同一份字节：装进能改的那边（ProjectFile → blockView → lib/undo-tables 的索引）和只读解开（decodeTablesBlock → decodedView → 冻结索引），
// 每一块（common、存部件的块、口岸块）entity 的每一行：referrers / under / 每一栏的 referrersIn、每个 GUID 的 rowOf 逐行一样。
// 样本 = kit 的 sample + 一份嵌进来的椅子（口岸块）+ 场景那一块里塞人的引用列（带一格没有值）和一张人的表（挂在身份上、自己也带一列引用）。
// 第 ③ 段（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：坏文件——common 里两行写着同一个 GUID：只读打开、整份查不抛、报得出；
//   按 GUID 问 = 断的引用、原因看得见。跨文件的读法是刀 4 的事，这里在同一份文件里拿指着 common 的那几块模拟「链接着它里面的东西」。
import { describe, it, eq, assert } from "./runner.mjs";
import { COMMON_BLOCK, COMMON_PATH, ContractError, DuplicateGuidError, NAMES_FIRST, PADDING, ProjectReader, blockView, decodeTablesBlock, decodedView, frozenIndexOf, stampOfBytes, type BlockId, type BlockView } from "../lib/file-format/index.ts";
import { memorySource, parseHeader, rawAt, writeSafetensors, type RawTensor } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { addEntity, chairContent, editSafetensors, nodeZipCodec, openBytes, partsBlock, rezip, rowOf, sample, saved, unzip } from "./file-format/kit.ts";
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
    for (const [t, c] of refCols) {
      const all = v.referrersIn(r, t, c), one = v.referrerIn(r, t, c);
      if (one !== (all.length ? all[0] : -1)) throw new Error(`row ${r} ${t}.${c}: referrerIn = ${one}, referrersIn = ${JSON.stringify(all)}`);
      parts.push(`${t}.${c} ${JSON.stringify(all)} first ${one}`);
    }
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
    bad(() => v.referrerIn(0, "nope", "entity"), /has no table nope/, "no table (referrerIn)");
    bad(() => v.referrerIn(0, "name", "text"), /does not point at entity/, "not a ref (referrerIn)");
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

  it("坏文件：common 里两行写着同一个 GUID——只读打开、整份查不抛、报得出；指着它的 = 断的、原因看得见（第二十九节）", async () => {
    // 样本 + 一份嵌进来的椅子：common 里有要问口岸块的规矩（嵌进来的东西在口岸里有内容），口岸块要问 common（身份、来历）
    const S = sample();
    const ext = S.mint();
    step(S.c, "external file", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "lib/椅子.catsup" } }));
    step(S.c, "embed", (s) => S.c.replaceEmbed(s, ext, chairContent({ chair: S.mint(), wood: S.mint() })));
    const base = await saved(S.c);
    const cb = (await unzip(base)).get(COMMON_PATH)!;
    const gv = decodeTablesBlock(cb, COMMON_PATH, stampOfBytes(cb), COMMON_BLOCK).tables.get("entity")!.columns.get("guid")!.vals as string[];
    const rl = gv.indexOf(S.layer), rm = gv.indexOf(S.mat);
    assert(rl >= 0 && rm >= 0 && rl !== rm, "layer and material each have a row in common");
    // 材质那一行写成层的 GUID：同一个身份写在两行（文件本身的毛病）
    const bytes = await rezip(base, (m) => m.set(COMMON_PATH, editSafetensors(cb, (t) => {
      const g = t.get("entity.guid")!, d = (g.data as Uint8Array).slice();
      d.copyWithin(rm * 16, rl * 16, rl * 16 + 16);
      t.set("entity.guid", { ...g, data: d });
    })));
    const r = await ProjectReader.open(memorySource(bytes), { codec: nodeZipCodec });   // 打开不抛
    const scene = partsBlock(S.scene);
    // 整份查一遍：存部件的块整块读、查规矩；几何取一次数（第一次取数整块查，面上的代号对槽那一条在这里）
    await r.scanCustom();
    for (const b of r.blocks()) if (b.kind === "geometry") await r.take(b.id, [(await r.directory(b.id)).arrays[0].name]);
    const iss = r.issues();
    const dup = iss.filter((i) => i.code === "duplicate-guid" && i.block === COMMON_BLOCK);
    eq(dup.length, 1, "common: one duplicate-guid");
    eq(dup[0].entity, S.layer, "it names the GUID written twice");
    assert(new RegExp(`entity rows ${Math.min(rl, rm)}, ${Math.max(rl, rm)}`).test(dup[0].detail), `it names both rows: ${dup[0].detail}`);
    const nc = (block: BlockId) => iss.filter((i) => i.code === "not-checked" && i.block === block);
    eq(nc(COMMON_BLOCK).length, 1, "common: one not-checked line");
    assert(/embed-without-content\), because 1 GUID is written on more than one entity row/.test(nc(COMMON_BLOCK)[0].detail), `common says what and why: ${nc(COMMON_BLOCK)[0].detail}`);
    // 要按 GUID 问 common 的那几块（口岸块：嵌进来的身份；存部件的块：部件在哪个定义里、摆着谁；几何：槽）：那几样不查，原因 = common 身份重了
    // 椅子那一块存部件的块是空的：没有要问的，一条「没查」都不该有（不是凡块都报）
    const quiet = r.blocks().filter((b) => b.kind === "parts" && b.port !== undefined).map((b) => b.id);
    eq(quiet.length, 1, "the chair's (empty) block of parts");
    eq(nc(quiet[0]).length, 0, "an empty block asks nothing, so nothing is reported as not checked");
    const askers = r.blocks().filter((b) => b.kind !== "common" && b.kind !== "texture" && !quiet.includes(b.id)).map((b) => b.id);
    assert(askers.includes(scene) && askers.some((id) => id.startsWith("embed:")) && askers.filter((id) => id.startsWith("geometry:")).length === 3, `the sample has all three kinds: ${askers.join(", ")}`);
    for (const id of askers) {
      const n = nc(id);
      eq(n.length, 1, `${id}: one not-checked line`);
      assert(/common\.safetensors has 1 GUID written on more than one entity row/.test(n[0].detail), `${id} says why: ${n[0].detail}`);
    }
    assert(/embed-identity, embed-as/.test(nc(askers.find((id) => id.startsWith("embed:"))!)[0].detail), "the embed block names what it did not check");
    // 报得出不等于乱报：别的块没有因此冒出别的毛病（target-kind、part-home、slot-code-missing 都是「没查」，不是「错了」）
    const other = iss.filter((i) => i.code !== "duplicate-guid" && i.code !== "not-checked");
    eq(JSON.stringify(other.map((i) => `${i.block} ${i.code}`)), "[]", "no other issues");
    // 断的引用，原因看得见：层（写了两遍的那个）、别的身份（common 坏了，按 GUID 问都答不了）
    for (const g of [S.layer, S.geo]) {
      const w = r.resolveWhy(g);
      eq(w.kind, null, `${g} resolves to nothing`);
      assert(w.kind === null && /common\.safetensors has 1 GUID written on more than one entity row \(/.test(w.why), `the reason is shown: ${JSON.stringify(w)}`);
    }
    eq(r.resolve(S.layer), null, "resolve agrees");
    eq(r.homeOf(S.geo), null, "the home of a definition cannot be told either");
    assert(/more than one entity row/.test(r.block(COMMON_BLOCK).broken ?? ""), "the block list marks common broken");
    // 这份文件里谁在用层：common 说不清（坏了）= 不完整，broken 里写明哪一块、为什么
    const u = r.usersOf(S.layer);
    eq(u.complete, false, "who uses it: not complete");
    eq(JSON.stringify(u.broken.map((x) => x.block)), JSON.stringify([COMMON_BLOCK]), "common is listed as broken");
    assert(/more than one entity row/.test(u.broken[0].why), "with the reason");
    // 能改的那一边：common 装不进来改（只读照样能看，另存一份也行）
    const f = await openBytes(bytes);
    let err: unknown = null;
    try { await f.load(COMMON_BLOCK); } catch (e) { err = e; }
    assert(err instanceof ContractError && /duplicate-guid/.test(String((err as Error).message) + JSON.stringify((err as ContractError).issues ?? [])), `loading common for editing is refused: ${String(err)}`);
  });
});
