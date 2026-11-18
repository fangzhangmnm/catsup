// test/file-format-embed.test.ts —— 第 3 集刀 1c：包里的口岸那一层（imports/、embed_block、replaceEmbed、自检、孤儿 / 用到谁）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1 第 3 集刀 1c
// 施工单 ai-docs/20261118-episode3-definition-graph-workorder.md 第二十二节（验收那张表一行一条 E1–E10）+ 统筹定的五问、读不懂的口岸（E11）、
// 拿掉还在用的（E12）、lib/undo-tables 在一步里加一块带行的表（D 开头）。
import { describe, it, eq, assert } from "./runner.mjs";
import { COMMON_BLOCK, ContractError, IMPORTS_DIR, ProjectFile, blockId, type BlockId, type EmbedContent, type EmbedOutcome, type ProjectFileOptions } from "../lib/file-format/index.ts";
import { CommitRefusedError, Doc, LoadRejectedError, type Block, type LoadColumn, type LoadTable, type Step, type TableDecl } from "../lib/undo-tables/index.ts";
import { REMOTE, addEntity, addPart, canon, chairContent, geoBlock, makeGeometryBlock, openBytes, opts, partsBlock, rawEntries, rezip, rowOf, sameBytes, sample, saveBytes, saved, type ChairOpts, type Sample } from "./file-format/kit.ts";

function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
/** 这一步里 fn 应该抛（re 对上），抛了以后取消；文件的记号不变 = 什么都没动。 */
function refuses(c: ProjectFile, fn: (s: Step) => void, re: RegExp, msg: string): unknown {
  const before = c.doc.token;
  const s = c.doc.begin({ name: msg });
  let err: unknown = null;
  try { fn(s); } catch (e) { err = e; }
  s.cancel();
  assert(err !== null, `${msg}: did not throw`);
  const text = err instanceof ContractError ? `${err.message} ${err.issues.map((i) => i.code).join(" ")}` : err instanceof Error ? err.message : String(err);
  assert(re.test(text), `${msg}: ${text}`);
  eq(c.doc.token, before, `${msg}: nothing changed`);
  return err;
}
/** 带着毛病的文件的字节（另存为 + 照样写 = 第二十节第 4 条的逃生口）。 */
const brokenBytes = async (c: ProjectFile): Promise<Uint8Array> => (await saveBytes(c, { asCopy: true, writeAnyway: true })).bytes;
/** 这一步落定时应该被拒（re 对上），拒了以后取消。 */
function commitRefused(c: ProjectFile, fn: (s: Step) => void, re: RegExp, msg: string): void {
  const s = c.doc.begin({ name: msg });
  fn(s);
  let err: unknown = null;
  try { s.commit(); } catch (e) { err = e; }
  if (err) s.cancel();
  assert(err instanceof CommitRefusedError && re.test(err.message), `${msg}: the commit should be refused (${re}); got ${String(err)}`);
}
const codes = (xs: readonly { code: string; entity?: string }[]): string => xs.map((i) => `${i.code}${i.entity ? `@${i.entity}` : ""}`).sort().join(" ");

interface WithChair extends Sample { readonly ext: string; readonly chair: string; readonly wood: string; readonly port: BlockId }
/** 样本 + 一份外面的文件 + 从它嵌入的椅子和木头（一步）。 */
function withChair(o: ProjectFileOptions = opts(), co: ChairOpts = {}): WithChair {
  const S = sample(o);
  const ext = S.mint(), chair = S.mint(), wood = S.mint();
  step(S.c, "external file", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "lib/椅子.catsup" } }));
  step(S.c, "embed", (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, co)));
  return { ...S, ext, chair, wood, port: blockId("embed", ext) };
}

describe("第 3 集刀 1c：口岸那一层", () => {
  it("E1 嵌入一把椅子，带它的几何和一种木头 → 读回来一样；我的部件能摆它；种类对得上", async () => {
    const W = withChair(), c = W.c;
    eq(c.resolve(W.chair), "alien:definition", "the chair is an embedded definition");
    eq(c.resolve(W.wood), "alien:material", "the wood is an embedded material");
    const fam = c.blocks().filter((b) => b.port === W.ext).map((b) => `${b.id}=${b.path}`).sort().join(" ");
    eq(fam, [`${geoBlock(W.chair)}=${IMPORTS_DIR}geometry/${W.chair}.safetensors`, `${W.port}=${IMPORTS_DIR}${W.ext}.safetensors`, `${partsBlock(W.chair)}=${IMPORTS_DIR}parts/${W.chair}.safetensors`].sort().join(" "), "the port and the blocks it brings, under imports/");
    step(c, "place the chair", (s) => { addPart(c, s, W.scene, W.chair, { position: { xyz: [0, 0, 0] } }); });
    eq(codes(c.check()), "", "self-check is clean");
    const before = await canon(c);
    const bytes = await saved(c);
    const entries = [...(await rawEntries(bytes)).keys()].filter((p) => p.startsWith(IMPORTS_DIR)).sort().join(" ");
    eq(entries, [`${IMPORTS_DIR}${W.ext}.safetensors`, `${IMPORTS_DIR}geometry/${W.chair}.safetensors`, `${IMPORTS_DIR}parts/${W.chair}.safetensors`].sort().join(" "), "three entries under imports/");
    const c2 = await openBytes(bytes);
    eq(codes(c2.issues()), "", "no problem on reading");
    eq(c2.resolve(W.chair), "alien:definition", "read back: still an embedded definition");
    eq(c2.homeOf(W.chair), W.chair, "its parts live in its own block in the port");
    eq(await canon(c2), before, "read back the same");
    eq(codes(c2.check()), "", "self-check after reading is clean");
    // 种类对不上：说椅子是材质 → 拒、什么都不动
    const S = sample(), ext = S.mint();
    step(S.c, "ext", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "b.catsup" } }));
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair: S.mint(), wood: S.mint() }, { chairAs: "material" })), /listed as material, the block holds a definition/, "as does not match the content");
  });

  it("E2 来历写着嵌入、口岸里没有内容 → 毛病，点名（自检和读的时候都点）", async () => {
    const W = withChair(opts({ devChecks: false })), c = W.c, ghost = W.mint();
    step(c, "ghost", (s) => { addEntity(c, s, "common", ghost, { imports: { file: rowOf(c, "common", W.ext), remote_guid: REMOTE(9), how: "embed", as: "material", stamp: "z:1:1", seal: "s" } }); });
    eq(codes(c.check()), `embed-without-content@${ghost}`, "self-check names it");
    const c2 = await openBytes(await brokenBytes(c));
    eq(codes(c2.issues()), `embed-without-content@${ghost}`, "reading names it");
  });

  it("E3 口岸块里有一样东西，公共块里它不是嵌入、或者来源不是这一块的主人 → 毛病，点名", async () => {
    const W = withChair(opts({ devChecks: false })), c = W.c, other = W.mint();
    const imp = (g: string): number => { const t = c.table("common", "imports"), e = rowOf(c, "common", g); for (let r = 0; r < t.end; r++) if (t.alive(r) && t.col("entity")[r] === e) return r; return -1; };
    step(c, "not embed", (s) => {
      addEntity(c, s, "common", other, { external_file: { path: "c.catsup" } });
      c.table("common", "imports").set(s, "how", imp(W.chair), "link");
      c.table("common", "imports").set(s, "stamp", imp(W.chair), null);
      c.table("common", "imports").set(s, "seal", imp(W.chair), null);
      c.table("common", "imports").set(s, "file", imp(W.wood), rowOf(c, "common", other));
    });
    const got = codes(c.check());
    assert(got.includes(`embed-identity@${W.chair}`), `the chair is taken by link, not embed: ${got}`);
    assert(got.includes(`embed-identity@${W.wood}`), `the wood names another file: ${got}`);
    const c2 = await openBytes(await brokenBytes(c));
    const read = codes(c2.issues());
    assert(read.includes(`embed-identity@${W.chair}`) && read.includes(`embed-identity@${W.wood}`), `reading names both: ${read}`);
  });

  it("E4 口岸块里出现不是占位行的实体行 → 毛病（换的时候拒，读的时候点名）", async () => {
    const S = sample(), ext = S.mint(), chair = S.mint(), wood = S.mint();
    step(S.c, "ext", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "b.catsup" } }));
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, { living: true })), /embed-living-row/, "a living row in the port");
    const W = withChair();
    const bad = chairContent({ chair: W.chair, wood: W.wood }, { living: true }).block;
    const bytes = await rezip(await saved(W.c), (m) => { m.set(`${IMPORTS_DIR}${W.ext}.safetensors`, bad); });
    const c2 = await openBytes(bytes);
    assert(codes(c2.issues()).includes(`embed-living-row@${W.chair}`), `reading names it: ${codes(c2.issues())}`);
  });

  it("E5 一步里直接改口岸块里一格 → 落定时拒（口岸块、它带的部件块、它带的几何都一样）；往嵌入的定义里加部件、删嵌入的东西 = 当场拒", async () => {
    const W = withChair(), c = W.c;
    const nameRow = (): number => { const t = c.table(W.port, "name"); for (let r = 0; r < t.end; r++) if (t.alive(r)) return r; return -1; };
    commitRefused(c, (s) => c.table(W.port, "name").set(s, "text", nameRow(), "凳子"), /embed-replaced-only/, "a cell in the port");
    commitRefused(c, (s) => { c.table(partsBlock(W.chair), "entity").addRow(s, { guid: W.mint(), absent: 1 }); }, /embed-replaced-only/, "a row in the parts block it brings");
    commitRefused(c, (s) => c.replaceGeometry(s, W.chair, makeGeometryBlock(5, ["x"])), /embed-replaced-only/, "the geometry it brings");
    refuses(c, (s) => { c.addPart(s, W.chair, W.geo); }, /embedded from .*only replaced whole/, "adding a part inside the embedded chair");
    refuses(c, (s) => c.removeResource(s, W.wood), /take it out with replaceEmbed/, "removing an embedded thing");
    refuses(c, (s) => c.removeResource(s, W.ext), /take them out first/, "removing the external file that has a port");
    // 读回来的文件上也一样（装进来的口岸块不是这一回放进来的）
    const c2 = await openBytes(await saved(c));
    await c2.load(COMMON_BLOCK); await c2.load(W.port);
    commitRefused(c2, (s) => c2.table(W.port, "material").set(s, "color", 0, [1, 0, 0]), /embed-replaced-only/, "a cell in a loaded port");
  });

  it("E6 整块换：换内容、拿掉一样、拿掉最后一样 → 各一步；撤销回得去；存盘后读回来对", async () => {
    const W = withChair(), c = W.c, stone = W.mint();
    const wood = (cc: ProjectFile): string => { const t = cc.table(W.port, "material"), e = cc.table(W.port, "entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && e.guid(t.col("entity")[r]) === W.wood) { const col = t.col("color"); return [col[r * 3], col[r * 3 + 1], col[r * 3 + 2]].join(","); } return "-"; };
    const c0 = await canon(c);
    // 换内容：木头换颜色、多一种石头
    step(c, "replace", (s) => c.replaceEmbed(s, W.ext, chairContent({ chair: W.chair, wood: W.wood, stone }, { woodColor: [0.1, 0.2, 0.3] })));
    eq(c.resolve(stone), "alien:material", "the stone came in");
    eq(wood(c), "0.1,0.2,0.3", "the wood changed");
    const c1 = await canon(c);
    assert(!!c.doc.timeline.undo(), "undo");
    eq(await canon(c), c0, "one undo = back before the replace");
    assert(!!c.doc.timeline.redo(), "redo");
    eq(await canon(c), c1, "redo = the replace again");
    // 拿掉一样（石头没人用）
    step(c, "take out stone", (s) => c.replaceEmbed(s, W.ext, chairContent({ chair: W.chair, wood: W.wood }, { woodColor: [0.1, 0.2, 0.3] })));
    eq(c.resolve(stone), null, "the stone is gone from common too");
    assert(!!c.doc.timeline.undo(), "undo");
    eq(await canon(c), c1, "one undo = the stone back");
    assert(!!c.doc.timeline.redo(), "redo");
    const c2 = await canon(c);
    // 拿掉最后一样：口岸块、它带的块、embed_block 那一行一起没有
    step(c, "take out all", (s) => c.replaceEmbed(s, W.ext, null));
    eq(c.blocks().filter((b) => b.port !== undefined).length, 0, "no port family left");
    eq(c.table("common", "embed_block").count, 0, "no embed_block row");
    eq(`${c.resolve(W.chair)} ${c.resolve(W.wood)}`, "null null", "the identities are gone");
    const c3 = await canon(c);
    const r3 = await openBytes(await saved(c));
    eq(await canon(r3), c3, "saved without the port reads back the same");
    eq([...(await rawEntries(await saved(c))).keys()].filter((p) => p.startsWith(IMPORTS_DIR)).length, 0, "nothing under imports/");
    assert(!!c.doc.timeline.undo(), "undo");
    eq(await canon(c), c2, "one undo = everything back");
    const r2 = await openBytes(await saved(c));
    eq(await canon(r2), c2, "saved after undo reads back the same");
    eq(codes(r2.issues()), "", "and clean");
  });

  it("E7 没动的口岸块存盘 → 逐字节原样抄（装着没改的也是）", async () => {
    const W = withChair();
    const first = await saved(W.c);
    const c2 = await openBytes(first);
    await c2.load(COMMON_BLOCK); await c2.load(W.port); await c2.load(partsBlock(W.chair));
    step(c2, "rename the scene", (s) => { const t = c2.table("common", "name"), e = rowOf(c2, "common", W.scene); for (let r = 0; r < t.end; r++) if (t.alive(r) && t.col("entity")[r] === e) t.set(s, "text", r, "改了"); });
    const second = await saved(c2);
    const a = await rawEntries(first), b = await rawEntries(second);
    let n = 0;
    for (const [p, x] of a) if (p.startsWith(IMPORTS_DIR)) { n++; assert(!!b.get(p) && sameBytes(x, b.get(p)!), `${p} copied byte for byte`); }
    eq(n, 3, "three entries compared");
    assert(!sameBytes(a.get("workpiece/common.safetensors")!, b.get("workpiece/common.safetensors")!), "common did change");
  });

  it("E8 嵌入的定义面上的代号 → 在口岸块里找到槽 = 过；找不到 = 毛病（换的时候拒，读的时候装不进来）", async () => {
    const S = sample(), ext = S.mint();
    step(S.c, "ext", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "b.catsup" } }));
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair: S.mint(), wood: S.mint() }, { slotCodes: 2 })), /slot-code-missing/, "a face code with no slot in the port");
    const W = withChair();
    const c1 = await openBytes(await saved(W.c));
    await c1.load(geoBlock(W.chair));   // 代号 0 在口岸块里有槽：装得进来（common 没装，查表照来源）
    const bytes = await rezip(await saved(W.c), (m) => { m.set(`${IMPORTS_DIR}geometry/${W.chair}.safetensors`, makeGeometryBlock(4, ["x", "y"])); });
    const c2 = await openBytes(bytes);
    let err: unknown = null;
    try { await c2.load(geoBlock(W.chair)); } catch (e) { err = e; }
    assert(err instanceof ContractError && err.issues.some((i) => i.code === "slot-code-missing"), `loading names slot-code-missing: ${String(err)}`);
  });

  it("E9 嵌入的东西没人用、也没上架 → 孤儿，种类报 alien；摆上 / 上架就不是", async () => {
    const W = withChair(), c = W.c;
    const orphans = (cc: ProjectFile): string => { const o = cc.orphans(); assert(o.complete, "complete"); return o.orphans.filter((x) => x.guid === W.chair || x.guid === W.wood).map((x) => `${x.guid === W.chair ? "chair" : "wood"}:${x.kind}`).sort().join(" "); };
    eq(orphans(c), "chair:alien wood:alien", "nobody uses the chair; the wood is only used by the chair");
    const r = await openBytes(await saved(c));
    await r.scanUses();
    eq(orphans(r), "chair:alien wood:alien", "the same from the reading side");
    step(c, "shelve the wood", (s) => { addEntity(c, s, "common", W.mint(), { shelf_item: { kind: "material", target: rowOf(c, "common", W.wood), order: 0 } }); });
    eq(orphans(c), "chair:alien", "the wood is on the shelf");
    step(c, "place the chair", (s) => { addPart(c, s, W.scene, W.chair); });
    eq(orphans(c), "", "the chair is placed (and the wood is reached through its slot)");
    eq(c.usersOf(W.chair).users.join(" "), partsBlock(W.scene), "usersOf: my scene's block places it");
    assert(c.usersOf(W.wood).users.includes(W.port), "usersOf: the port uses the wood (the chair's slot)");
  });

  it("E10 锁着只读打开带口岸块的文件 → 读得到，毛病照样点名", async () => {
    const W = withChair(opts({ devChecks: false })), c = W.c, ghost = W.mint();
    step(c, "ghost", (s) => { addEntity(c, s, "common", ghost, { imports: { file: rowOf(c, "common", W.ext), remote_guid: REMOTE(9), how: "embed", as: "material", stamp: "z:1:1", seal: "s" } }); });
    const r = await openBytes(await brokenBytes(c), { unlocked: false });
    assert(r.locked, "locked");
    eq(codes(r.issues()), `embed-without-content@${ghost}`, "the problem is named");
    eq(r.resolve(W.chair), "alien:definition", "resolve works");
    assert((await r.directory(W.port)).arrays.some((a) => a.name === "definition.entity"), "the port's arrays are listed");
    assert(!!r.linksOf(W.port), "links of the port are known (it is read at open)");
    const got = await r.take(W.port, ["material.color"]);
    eq(got.get("material.color")!.shape.join("x"), "1x3", "take reads the port");
  });

  it("E11 读不懂的口岸块 → 毛病点名、文件照样打开；它和它带的块存盘时原样抄；不能整块换", async () => {
    const W = withChair();
    const good = await saved(W.c);
    const bytes = await rezip(good, (m) => { m.set(`${IMPORTS_DIR}${W.ext}.safetensors`, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])); });
    const c = await openBytes(bytes);
    assert(codes(c.issues()).includes("block-format"), `named: ${codes(c.issues())}`);
    assert(!codes(c.issues()).includes("embed-without-content"), "what it embeds is not reported again as having no content");
    eq(c.blocks().filter((b) => b.port === W.ext).map((b) => b.id).join(" "), W.port, "only the port itself is listed; what it brings is not known");
    eq(c.orphans().complete, false, "orphans cannot be answered");
    await c.load(COMMON_BLOCK);
    refuses(c, (s) => c.replaceEmbed(s, W.ext, chairContent({ chair: W.chair, wood: W.wood })), /cannot be read/, "replacing an unreadable port");
    step(c, "rename the scene", (s) => { const t = c.table("common", "name"), e = rowOf(c, "common", W.scene); for (let r = 0; r < t.end; r++) if (t.alive(r) && t.col("entity")[r] === e) t.set(s, "text", r, "改了"); });
    const a = await rawEntries(bytes), b = await rawEntries(await saved(c));
    for (const [p, x] of a) if (p.startsWith(IMPORTS_DIR)) assert(!!b.get(p) && sameBytes(x, b.get(p)!), `${p} copied as it was`);
  });

  it("E12 拿掉还在用的：我的部件在摆、在架上 → 默认拒；release 点名放行，用着的地方成断的引用，还被指着的身份留成占位行", async () => {
    const W = withChair(), c = W.c;
    let partRow = -1;
    step(c, "place + shelve", (s) => {
      partRow = addPart(c, s, W.scene, W.chair).row;
      addEntity(c, s, "common", W.mint(), { shelf_item: { kind: "material", target: rowOf(c, "common", W.wood), order: 0 } });
    });
    refuses(c, (s) => c.replaceEmbed(s, W.ext, null), /would take out .*name .* in release/, "both used");
    refuses(c, (s) => c.replaceEmbed(s, W.ext, null, { release: [W.chair] }), new RegExp(`take out ${W.wood} \\(used in workpiece/common`), "the wood is still on the shelf");
    step(c, "release both", (s) => c.replaceEmbed(s, W.ext, null, { release: [W.chair, W.wood] }));
    eq(c.resolve(W.chair), null, "the chair is a broken reference now");
    const ent = c.table("common", "entity"), w = rowOf(c, "common", W.wood);
    assert(w >= 0 && ent.col("absent")[w] === 1, "the wood's row stays as a placeholder (the shelf still points at it)");
    assert(c.table(partsBlock(W.scene), "entity").alive(partRow), "my part is still there (placing a broken reference)");
    eq(codes(c.check()), "", "a broken reference is not a problem of the file (it is shown as broken; the person reconnects it)");
    eq(rowOf(c, "common", W.chair), -1, "nothing in common pointed at the chair: its row is gone");
    // 撤销放行那一步、存盘读回来：部件块没读过名单 = 说不清，拒
    assert(!!c.doc.timeline.undo(), "undo the release");
    eq(c.resolve(W.chair), "alien:definition", "undo brings the chair back");
    const r = await openBytes(await saved(c));
    await r.load(COMMON_BLOCK);
    refuses(r, (s) => r.replaceEmbed(s, W.ext, null, { release: [W.wood] }), /cannot tell whether .* still used/, "unscanned blocks");
    await r.scanUses();
    refuses(r, (s) => r.replaceEmbed(s, W.ext, null, { release: [W.wood] }), /used in a block of parts/, "after scanning: the scene places the chair");
  });

  it("E13 换进来的内容和它带的块对不上 / 路径撞了 → 拒，什么都不动", () => {
    const S = sample(), ext = S.mint(), chair = S.mint(), wood = S.mint();
    step(S.c, "ext", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "b.catsup" } }));
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, { dropFile: true })), /content\.files does not have/, "a block it names is not given");
    const extra = chairContent({ chair, wood });
    const more: EmbedContent = { ...extra, files: new Map([...extra.files, ["imports/stray.bin", new Uint8Array([1])]]) };
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, more), /does not name/, "a file nobody names");
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, { ...extra, items: extra.items.slice(0, 1) }), /not listed/, "content without an item");
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair: S.geo, wood })), /already something else in this file/, "an identity that is mine");
    refuses(S.c, (s) => S.c.replaceEmbed(s, S.mat, chairContent({ chair, wood })), /not an external file/, "not an external file");
  });
  // 补三（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：落定前查槽原来的第 ⑤ 处（加进来的口岸块里的定义点名）拿掉了：
  // 口岸块只有 replaceEmbed 放得进来（别的写法 embed-replaced-only 拒）；它换之前就拿新的槽把带来的每一块几何查一遍（_planEmbed），
  // 那一家的几何又在同一步整份加进来、由第 ④ 处点名。这一条守着换之前那一查。
  it("E14 换进来的新内容里椅子少了一个槽、几何的字节一个没变 → replaceEmbed 当场拒（slot-code-missing）、什么都不动；槽和面一起换 = 过", () => {
    const S = sample(opts());
    const ext = S.mint(), chair = S.mint(), wood = S.mint();
    step(S.c, "external file", (s) => addEntity(S.c, s, "common", ext, { external_file: { path: "lib/椅子.catsup" } }));
    step(S.c, "embed with two slots", (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, { slots: 2, slotCodes: 2 })));
    const before = chairContent({ chair, wood }, { slots: 2, slotCodes: 2 }).files, after = chairContent({ chair, wood }, { slots: 1, slotCodes: 2 }).files;
    for (const [k, b] of before) assert(sameBytes(b, after.get(k)!), `${k}: the geometry bytes are the same`);
    refuses(S.c, (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, { slots: 1, slotCodes: 2 })), /does not fit this file; nothing was changed[\s\S]*slot-code-missing\] block geometry:\S+ entity \S+: face\.material_slot uses code 1, which is not in this definition's material_slot/, "one slot fewer, same faces");
    step(S.c, "one slot fewer, faces too", (s) => S.c.replaceEmbed(s, ext, chairContent({ chair, wood }, { slots: 1, slotCodes: 1 })));
    eq(S.c.check().length, 0, JSON.stringify(S.c.check()));
  });

  it("E15 别的口岸读不懂 → 换这一个照做，「是不是已经从它嵌过」没查的交回来（not-checked，点名那个口岸；施工单第三十一节第 2 条）；都读得懂 = 什么都不交", async () => {
    const W = withChair();
    const ext2 = W.mint(), lamp = W.mint(), brass = W.mint();
    step(W.c, "second external file", (s) => addEntity(W.c, s, "common", ext2, { external_file: { path: "lib/灯.catsup" } }));
    let out: EmbedOutcome | null = null;
    step(W.c, "embed a lamp", (s) => { out = W.c.replaceEmbed(s, ext2, chairContent({ chair: lamp, wood: brass })); });
    eq(out!.notChecked.length, 0, "both ports readable: nothing left unchecked");
    const bytes = await rezip(await saved(W.c), (m) => { m.set(`${IMPORTS_DIR}${ext2}.safetensors`, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])); });
    const c = await openBytes(bytes);
    await c.load(COMMON_BLOCK);
    step(c, "replace the chair", (s) => { out = c.replaceEmbed(s, W.ext, chairContent({ chair: W.chair, wood: W.wood }, { woodColor: [0.1, 0.2, 0.3] })); });
    const nc = out!.notChecked;
    eq(nc.map((i) => `${i.code} ${i.block} ${i.entity}`).join("; "), `not-checked ${blockId("embed", ext2)} ${ext2}`, "the unreadable port is named");
    assert(/already embedded from .* because its embed block cannot be read/.test(nc[0].detail), nc[0].detail);
  });

  it("E16 口岸带的存部件的块扫过名单、整块换进来新的 → 名单放掉（装着的表才是真相；施工单第三十一节第 3 条）；撤销回到没装 = 「谁在用」说答不全", async () => {
    const W = withChair();
    const c = await openBytes(await saved(W.c));
    await c.scanUses();
    const P = partsBlock(W.chair);
    const src = (c as unknown as { _src: { _scannedLinks(id: BlockId): unknown } })._src;
    assert(src._scannedLinks(P) !== null, "the embedded parts block was scanned");
    await c.load(COMMON_BLOCK);
    step(c, "replace the chair", (s) => c.replaceEmbed(s, W.ext, chairContent({ chair: W.chair, wood: W.wood }, { woodColor: [0.1, 0.2, 0.3] })));
    eq(c.isLoaded(P), true, "the new parts block is loaded");
    eq(src._scannedLinks(P), null, "its old scanned names are dropped");
    assert(!!c.doc.timeline.undo(), "undo");
    eq(c.isLoaded(P), false, "undo: back to the block in the file");
    eq(c.usersOf(W.wood).complete, false, "not scanned any more: the answer says it is incomplete");
  });
});

// ───────────── lib/undo-tables：在一步里加一块带行的表 ─────────────

const NODE: TableDecl = { name: "node", guid: true, columns: [{ name: "next", type: "i32", ref: "node", optional: true }] };
function nodeData(next: readonly (number | null)[], tok = "tok"): ReadonlyMap<string, LoadTable> {
  const n = next.length;
  const cols = new Map<string, LoadColumn>([
    ["guid", { vals: next.map((_, i) => `0000abcd-0000-4000-8000-${(i + 1).toString(16).padStart(12, "0")}`), token: `${tok}-guid` }],
    ["next", { num: Int32Array.from(next, (x) => x ?? 0), has: Uint8Array.from(next, (x) => (x === null ? 0 : 1)), token: `${tok}-next` }],
  ]);
  return new Map([["node", { rows: n, columns: cols, rowsToken: `${tok}-rows` }]]);
}

describe("lib/undo-tables：addLoadedBlock（刀 1c）", () => {
  it("D1 一步加进来、记号照给的；撤销拿掉、重做放回；取消不留痕迹", () => {
    const seen: string[] = [];
    const d = new Doc({ devChecks: true, commitCheck: (bs: readonly Block[]) => { for (const b of bs) seen.push(b.id); return []; } });
    let s = d.begin({ name: "add" });
    const p = d.addLoadedBlock(s, "b", "k", [NODE], nodeData([1, null]), "block-tok");
    s.commit();
    eq(seen.join(), "b", "the pre-commit check of the host saw the new block");
    eq(`${p.token} ${p.tables.get("node")!.token("next")} ${p.tables.get("node")!.count}`, "block-tok tok-next 2", "tokens as given, two rows");
    eq(d.selfCheck().length, 0, "self-check clean");
    assert(!!d.timeline.undo(), "undo");
    eq(d.block("b"), undefined, "undo takes it out");
    assert(!!d.timeline.redo(), "redo");
    eq(d.block("b")?.tables.get("node")!.count, 2, "redo puts it back with its rows");
    s = d.begin({ name: "add then cancel" });
    d.addLoadedBlock(s, "c", "k", [NODE], nodeData([null]), "t2");
    s.cancel();
    eq(d.block("c"), undefined, "cancel leaves no trace");
    s = d.begin({ name: "write" });
    d.block("b")!.tables.get("node")!.set(s, "next", 1, 0);
    s.commit();
    assert(d.block("b")!.tables.get("node")!.token("next") !== "tok-next", "a later write changes the column token");
    // 同一步里加进来再写一格：撤销整块拿掉、重做放回来的是写过之后的样子（不另记这一格）
    s = d.begin({ name: "add and write" });
    d.addLoadedBlock(s, "e", "k", [NODE], nodeData([1, null, null]), "t3");
    d.block("e")!.tables.get("node")!.set(s, "next", 2, 0);
    s.commit();
    const nexts = (): string => { const t = d.block("e")!.tables.get("node")!; return [0, 1, 2].map((r) => (t.has("next")[r] ? t.col("next")[r] : "-")).join(","); };
    eq(nexts(), "1,-,0", "written");
    assert(!!d.timeline.undo(), "undo");
    eq(d.block("e"), undefined, "undo takes the block out");
    assert(!!d.timeline.redo(), "redo");
    eq(nexts(), "1,-,0", "redo: the block as it was at the end of the step");
    eq(d.selfCheck().length, 0, "self-check clean");
    assert(!!d.timeline.undo(), "undo again");
    s = d.begin({ name: "after" }); s.cancel();   // 开发模式：开一步就对影子
  });
  it("D2 自检不过 = LoadRejectedError、什么都没加；落定前查：这一步里删了还被指着的行 = 拒", () => {
    const d = new Doc({ devChecks: true });
    let s = d.begin({ name: "bad" });
    let err: unknown = null;
    try { d.addLoadedBlock(s, "b", "k", [NODE], nodeData([5, null]), "t"); } catch (e) { err = e; }
    assert(err instanceof LoadRejectedError, `rejected: ${String(err)}`);
    eq(d.block("b"), undefined, "nothing added");
    s.cancel();
    s = d.begin({ name: "dangling" });
    d.addLoadedBlock(s, "b", "k", [NODE], nodeData([1, null]), "t");
    d.block("b")!.tables.get("node")!.deleteRow(s, 1);
    err = null;
    try { s.commit(); } catch (e) { err = e; }
    assert(err instanceof CommitRefusedError && /still-referenced/.test(err.message), `refused: ${String(err)}`);
    s.cancel();
    // 开发模式拦裸数组写：仓里的守卫不许把 col() 强转成可写数组（undo-tables-guard），这里不绕它；新块发布时和别的块一样进影子（_devCompare 比所有活着的表）
  });
});
