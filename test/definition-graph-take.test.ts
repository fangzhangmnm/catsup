// test/definition-graph-take.test.ts —— 拿进来（链接 / 嵌入）、嵌入的展得开、更新、重新指定、帮我找、谁在用它（施工单第四十一节第 3 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 每个动作一个过的、一个拒的；嵌入后随机撤销 / 重做和整份展开对拍。假家照 definition-graph-world.test.ts 抄（测试之间不 import）。
import { describe, it, eq, assert } from "./runner.mjs";
import { ProjectFile, type BlockId } from "../lib/file-format/index.ts";
import { memorySource } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { FileActions, Take, World, homePath, type FolderListing, type HomePath, type HomePort, type Outcome, type Placed, type WorldObject } from "../lib/definition-graph/index.ts";
import { addEntity, guidSeq, opts, rowOf, saveBytes, saved } from "./file-format/kit.ts";
import { todo } from "./runner.mjs";

const H = (p: string): HomePath => { const h = homePath(p); if (h === null) throw new Error(`bad home path ${p}`); return h; };
const G = guidSeq(0x7a4e);
let tag = 0x300;

class FakeHome implements HomePort {
  readonly files = new Map<string, Uint8Array | null>();
  /** 假的家只读（put 回 read-only）。 */
  readOnly = false;
  async put(path: HomePath, bytes: Uint8Array): Promise<Placed> {
    if (this.readOnly) return { ok: false, why: "read-only" };
    if (this.files.has(path)) return { ok: false, why: "exists" };
    this.files.set(path, bytes);
    return { ok: true };
  }
  async list(folder: HomePath): Promise<FolderListing> {
    const pre = folder === "" ? "" : `${folder}/`, files: HomePath[] = [], folders = new Set<string>();
    for (const p of this.files.keys()) {
      if (!p.startsWith(pre)) continue;
      const rest = p.slice(pre.length), i = rest.indexOf("/");
      if (i < 0) files.push(p as HomePath); else folders.add(pre + rest.slice(0, i));
    }
    return { folder, files, folders: [...folders] as HomePath[], complete: true };
  }
  async open(path: HomePath): Promise<ReturnType<HomePort["open"]> extends Promise<infer F> ? F : never> {
    if (!this.files.has(path)) return { state: "absent" };
    const b = this.files.get(path);
    return b ? { state: "here", source: memorySource(b) } : { state: "unreadable", why: "encrypted" };
  }
}
function newFile(): { c: ProjectFile; a: FileActions } {
  const c = ProjectFile.create(opts({ mintGuid: guidSeq(tag++) }));
  return { c, a: new FileActions(c, H("draft.catsup")) };
}
function inStep(c: ProjectFile, fn: (s: Step) => void): void { const s = c.doc.begin({ name: "t" }); fn(s); s.commit(); }
const okv = <T>(r: Outcome<T>, msg: string): T => { if (!r.ok) throw new Error(`${msg}: refused ${r.refusal.code} ${r.refusal.message}`); return r.value; };
const code = <T>(r: Outcome<T>): string => (r.ok ? "ok" : r.refusal.code);
function link(c: ProjectFile, s: Step, guid: string, path: string, remote: string, as = "definition"): void {
  const xr = addEntity(c, s, "common", G(), { external_file: { path } });
  addEntity(c, s, "common", guid, { imports: { file: xr, remote_guid: remote, how: "link", as } });
}
const same = (a: unknown, b: unknown, msg?: string): void => eq(JSON.stringify(a), JSON.stringify(b), msg);
const tx = (o: WorldObject): number[] => [o.matrix[3], o.matrix[7], o.matrix[11]];

/**
 * proj/ 是项目：main 的场景 S 摆链接 L1 → parts/house 的 HOUSE；house 的 HOUSE 摆链接 DL → lib/door 的 DOOR。
 * 项目外面：shop/chair.catsup 有椅子 CH（空的定义），CH 在 (0,0,1) 摆腿 LEG（空的定义）。
 */
async function town(legZ = 1) {
  const S = G(), HOUSE = G(), DOOR = G(), L1 = G(), DL = G(), CH = G(), LEG = G();
  const ids = { S, HOUSE, DOOR, L1, DL, CH, LEG, p1: G(), q1: G(), c1: G(), STAGE: G() };
  const home = new FakeHome();
  home.files.set("proj/town.catsupproject", new Uint8Array([1]));
  { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: DOOR, kind: "empty" }), "door"); }); home.files.set("proj/lib/door.catsup", await saved(c)); }
  { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: HOUSE, kind: "empty" }), "house"); link(c, s, DL, "lib/door.catsup", DOOR); okv(a.addPart(s, { guid: ids.q1, in: HOUSE, of: DL, placement: { position: [0, 2, 0] } }), "q1"); }); home.files.set("proj/parts/house.catsup", await saved(c)); }
  { const { c, a } = newFile(); inStep(c, (s) => {
      okv(a.newDefinition(s, { guid: S, kind: "empty", scene: true }), "scene");
      link(c, s, L1, "parts/house.catsup", HOUSE);
      okv(a.addPart(s, { guid: ids.p1, in: S, of: L1, placement: { position: [1, 0, 0] } }), "p1");
    }); home.files.set("proj/main.catsup", await saved(c)); }
  const chair = async (z: number): Promise<Uint8Array> => {
    const { c, a } = newFile();
    inStep(c, (s) => { okv(a.newDefinition(s, { guid: CH, kind: "empty" }), "chair"); okv(a.newDefinition(s, { guid: LEG, kind: "empty" }), "leg"); okv(a.addPart(s, { guid: ids.c1, in: CH, of: LEG, placement: { position: [0, 0, z] } }), "c1"); okv(a.newDefinition(s, { guid: ids.STAGE, kind: "empty", scene: true }), "stage"); });
    return saved(c);
  };
  home.files.set("shop/chair.catsup", await chair(legZ));
  const world = async (): Promise<World> => {
    const w = await World.open({ home, codec: opts().codec, savedBy: "test 0.0.0", devChecks: true }, H("proj/main.catsup"));
    okv(await w.edit(H("proj/main.catsup")), "edit main");
    return w;
  };
  return { home, ids, chair, world, take: (w: World) => new Take(w, guidSeq(tag++)) };
}
/** 这份文件里来历是那边的 remote 的那几行的 GUID。 */
function takenAs(t: Take, f: { table(b: string, t: string): { count: number; guid(r: number): string } }, remote: string): string[] {
  const E = f.table("common", "entity"), out: string[] = [];
  for (let r = 0; r < E.count; r++) { const g = E.guid(r); if (t.origin(g)?.remote === remote) out.push(g); }
  return out;
}
const rowsOf = (w: World, S: string): string[] => w.expand(S, { maxObjects: 100 }).objects.map((o) => `${o.path.length}|${o.definition ? o.definition.file : "-"}|${tx(o).join(",")}|${o.stopped ?? ""}`);

describe("定义图 · 拿进来和写出去（第四十一节第 3 刀）", () => {
  it("默认拿法：项目里的 = 链接，项目外的 = 嵌入；来历一样的已经有了 = 用那一份", async () => {
    const T = await town(), w = await T.world(), t = T.take(w);
    await w.fetch([H("proj/parts/house.catsup"), H("proj/lib/door.catsup"), H("shop/chair.catsup")]);
    same([t.defaultHow(H("proj/lib/door.catsup")), t.defaultHow(H("shop/chair.catsup"))], ["link", "embed"]);
    const f = w.editableFile()!;
    const again = okv(await t.prepare({ from: { file: H("proj/parts/house.catsup"), guid: T.ids.HOUSE } }), "prepare house");
    let got = null as null | { guid: string; reused: boolean };
    inStep(f, (s) => { got = okv(t.take(s, again), "take house"); });
    same([got!.guid, got!.reused], [T.ids.L1, true]);
    const door = okv(await t.prepare({ from: { file: H("proj/lib/door.catsup"), guid: T.ids.DOOR } }), "prepare door");
    inStep(f, (s) => { got = okv(t.take(s, door), "take door"); });
    same([got!.reused, t.origin(got!.guid)!.written, t.origin(got!.guid)!.how], [false, "lib/door.catsup", "link"]);
    // 同一个再拿一次（链接）= 刚才那一份
    const door2 = okv(await t.prepare({ from: { file: H("proj/lib/door.catsup"), guid: T.ids.DOOR } }), "prepare door again");
    let g2 = null as null | { guid: string; reused: boolean };
    inStep(f, (s) => { g2 = okv(t.take(s, door2), "take door again"); });
    same([g2!.guid, g2!.reused], [got!.guid, true]);
  });

  it("拿进来拒：那边没有、不是能拿的种类、从自己拿、没读到、计划之后又改过", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    same(code(await t.prepare({ from: { file: H("proj/lib/door.catsup"), guid: T.ids.DOOR } })), "pending");
    await w.fetch([H("proj/lib/door.catsup"), H("proj/parts/house.catsup")]);
    same(code(await t.prepare({ from: { file: H("proj/lib/door.catsup"), guid: G() } })), "unknown-guid");
    same(code(await t.prepare({ from: { file: H("proj/parts/house.catsup"), guid: T.ids.q1 } })), "unknown-guid");   // 部件不在 common 里：文件说不上它是什么
    same(code(await t.prepare({ from: { file: H("proj/main.catsup"), guid: T.ids.S } })), "wrong-kind");
    const p = okv(await t.prepare({ from: { file: H("proj/lib/door.catsup"), guid: T.ids.DOOR } }), "prepare");
    inStep(f, (s) => { okv(w.actions()!.setPart(s, { part: T.ids.p1, set: { position: [2, 0, 0] } }), "move p1"); });
    inStep(f, (s) => { same(code(t.take(s, p)), "contract"); });
  });

  it("嵌入：项目外的椅子带着腿切进口岸、摆上去展得开；撤销回到没有、重做又有；存了再开照样展得开", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup")]);
    const plan = okv(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare chair");
    same(plan.how, "embed");
    let ch = "";
    inStep(f, (s) => {
      ch = okv(t.take(s, plan), "take chair").guid;
      okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place chair");
    });
    assert(ch !== T.ids.CH, "the embedded chair has a GUID of this side");
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const want = rowsOf(w, T.ids.S);
    assert(want.includes("1|proj/main.catsup|3,0,0|") && want.includes("2|proj/main.catsup|3,0,1|"), `chair and its leg expand from the port: ${JSON.stringify(want)}`);
    same(t.origin(ch)!.how, "embed");
    // 随机撤销 / 重做：每一步和那时候整份展开对拍
    const before = (() => { f.doc.timeline.undo(); const r = rowsOf(w, T.ids.S); f.doc.timeline.redo(); return r; })();
    assert(!before.some((r) => r.includes("3,0,1")), "undo takes the chair out");
    let seed = 7;
    for (let k = 0; k < 12; k++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      if (seed & 1) f.doc.timeline.undo(); else f.doc.timeline.redo();
      const at = rowsOf(w, T.ids.S);
      assert(JSON.stringify(at) === JSON.stringify(want) || JSON.stringify(at) === JSON.stringify(before), `step ${k}: ${JSON.stringify(at)}`);
    }
    while (f.doc.timeline.redo()) { /* 重做到头 */ }
    same(rowsOf(w, T.ids.S), want);
    // 存了再开（新的世界），嵌入的照样展得开
    const res = await saveBytes(f); f.markSaved(res.receipt);
    T.home.files.set("proj/main.catsup", res.bytes);
    const w2 = await T.world();
    await w2.expandAll(T.ids.S, { maxObjects: 100 });
    same(rowsOf(w2, T.ids.S), want);
  });

  it("嵌入拒：用到的东西里有拿来的；更新：那边改了照着重新切、这边的 GUID 不变、摆着它的部件不动；链接的不用更新；那边没有了拒", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup"), H("proj/parts/house.catsup")]);
    same(code(await t.prepare({ from: { file: H("proj/parts/house.catsup"), guid: T.ids.HOUSE }, how: "embed" })), "embedded");
    // 场景那一行是那份文件自己的安排、不随东西走（11-19 统筹给的定义第 3 条；以前整件拒）：拿得进来，口岸里没有 scene（规矩检查守着口岸只装契约的表）
    same(code(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.STAGE }, how: "embed" })), "ok");
    const plan = okv(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare chair");
    let ch = "";
    const part = G();
    inStep(f, (s) => { ch = okv(t.take(s, plan), "take").guid; okv(w.actions()!.addPart(s, { guid: part, in: T.ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place"); });
    same(okv(await t.prepareUpdate(T.ids.L1), "update a link"), null);
    same(code(await t.prepareUpdate(T.ids.S)), "unknown-guid");
    const res = await saveBytes(f); f.markSaved(res.receipt);
    T.home.files.set("proj/main.catsup", res.bytes);
    T.home.files.set("shop/chair.catsup", await T.chair(4));
    const w2 = await T.world(), t2 = T.take(w2), f2 = w2.editableFile()!;
    await w2.fetch([H("shop/chair.catsup")]);
    const up = okv(await t2.prepareUpdate(ch), "prepare update");
    inStep(f2, (s) => { same(okv(t2.take(s, up!), "update").guid, ch); });
    await w2.expandAll(T.ids.S, { maxObjects: 100 });
    const rows = rowsOf(w2, T.ids.S);
    assert(rows.includes("1|proj/main.catsup|3,0,0|") && rows.includes("2|proj/main.catsup|3,0,4|"), `the leg moved with the update: ${JSON.stringify(rows)}`);
    // 那边没有椅子了
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: G(), kind: "empty" }), "other"); }); T.home.files.set("shop/chair.catsup", await saved(c)); }
    const r3 = await saveBytes(f2); f2.markSaved(r3.receipt); T.home.files.set("proj/main.catsup", r3.bytes);
    const w3 = await T.world(), t3 = T.take(w3);
    await w3.fetch([H("shop/chair.catsup")]);
    same(code(await t3.prepareUpdate(ch)), "unknown-guid");
  });

  it("重新指定：链接改指那边别的 GUID、改指别的文件，展开跟着变；不是拿来的拒；嵌入的换文件拒", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    inStep(f, (s) => { same(code(t.retarget(s, { guid: T.ids.S, remote: G() })), "unknown-guid"); });
    inStep(f, (s) => { okv(t.retarget(s, { guid: T.ids.L1, file: H("proj/lib/door.catsup"), remote: T.ids.DOOR }), "retarget"); });
    same([t.origin(T.ids.L1)!.written, t.origin(T.ids.L1)!.remote], ["lib/door.catsup", T.ids.DOOR]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    same(rowsOf(w, T.ids.S), ["0|proj/main.catsup|0,0,0|", "1|proj/lib/door.catsup|1,0,0|"]);
    f.doc.timeline.undo();
    same(rowsOf(w, T.ids.S).length, 3);
    await w.fetch([H("shop/chair.catsup")]);
    const plan = okv(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare chair");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, plan), "take").guid; });
    inStep(f, (s) => { same(code(t.retarget(s, { guid: ch, file: H("proj/lib/door.catsup") })), "embedded"); });
  });

  it("换拿法（马后炮）：嵌入的椅子换成链接、展开改从那份文件来；再换回嵌入；GUID 和摆着它的部件不变；撤销回去；拒的", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup")]);
    const plan = okv(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare chair");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, plan), "take").guid; okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place"); });
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const embedded = rowsOf(w, T.ids.S);
    same(okv(await t.prepareSwitch(ch, "embed"), "already"), null);
    same(code(await t.prepareSwitch(T.ids.S, "link")), "unknown-guid");
    const toLink = okv(await t.prepareSwitch(ch, "link"), "prepare to link")!;
    inStep(f, (s) => { okv(t.switchHow(s, toLink), "to link"); });
    same([t.origin(ch)!.how, t.origin(ch)!.written, t.origin(ch)!.remote], ["link", "../shop/chair.catsup", T.ids.CH]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const linked = rowsOf(w, T.ids.S);
    assert(linked.includes("1|shop/chair.catsup|3,0,0|") && linked.includes("2|shop/chair.catsup|3,0,1|"), `linked chair expands from its file: ${JSON.stringify(linked)}`);
    const toEmbed = okv(await t.prepareSwitch(ch, "embed"), "prepare to embed")!;
    inStep(f, (s) => { okv(t.switchHow(s, toEmbed), "to embed"); });
    same([t.origin(ch)!.how, rowsOf(w, T.ids.S)], ["embed", embedded]);
    f.doc.timeline.undo();
    same([t.origin(ch)!.how, rowsOf(w, T.ids.S)], ["link", linked]);
    // 计划之后又改过 = 拒
    const again = okv(await t.prepareSwitch(ch, "embed"), "prepare again")!;
    inStep(f, (s) => { okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: ch }), "another part"); });
    inStep(f, (s) => { same(code(t.switchHow(s, again)), "contract"); });
  });

  it("粘贴：项目里的部件照链接、项目外的照嵌入把用到的定义拿进来，位置照抄、部件 GUID 新铸、展得开；撤销回去；拒的", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup"), H("proj/parts/house.catsup"), H("proj/lib/door.catsup")]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const before = rowsOf(w, T.ids.S);
    same(code(await t.preparePaste({ from: H("proj/main.catsup"), parts: [T.ids.p1], into: T.ids.S })), "wrong-kind");
    same(code(await t.preparePaste({ from: H("shop/chair.catsup"), parts: [G()], into: T.ids.S })), "unknown-guid");
    // 房子里摆门的那个部件（门在房子里是链接来的）：照链接，跟到门
    const p1 = okv(await t.preparePaste({ from: H("proj/parts/house.catsup"), parts: [T.ids.q1], into: T.ids.S }), "prepare paste door part");
    inStep(f, (s) => { okv(t.paste(s, p1), "paste door part"); });
    const pasted = p1.parts[0].guid;
    assert(pasted !== T.ids.q1, "a pasted part gets a new GUID");
    same([t.origin(p1.parts[0].of)!.how, t.origin(p1.parts[0].of)!.written, t.origin(p1.parts[0].of)!.remote], ["link", "parts/house.catsup", T.ids.DL]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    assert(rowsOf(w, T.ids.S).includes("1|proj/lib/door.catsup|0,2,0|"), `the pasted door part sits where it sat: ${JSON.stringify(rowsOf(w, T.ids.S))}`);
    // 椅子的腿那个部件：项目外，照嵌入
    const p2 = okv(await t.preparePaste({ from: H("shop/chair.catsup"), parts: [T.ids.c1], into: T.ids.S }), "prepare paste leg part");
    inStep(f, (s) => { okv(t.paste(s, p2), "paste leg part"); });
    same(t.origin(p2.parts[0].of)!.how, "embed");
    const after = rowsOf(w, T.ids.S);
    assert(after.includes("1|proj/main.catsup|0,0,1|"), `the pasted leg part sits where it sat: ${JSON.stringify(after)}`);
    f.doc.timeline.undo(); f.doc.timeline.undo();
    same(rowsOf(w, T.ids.S), before);
    f.doc.timeline.redo(); f.doc.timeline.redo();
    same(rowsOf(w, T.ids.S), after);
  });

  it("追加和提出去：链接的房子追加成自己的（GUID 不动、门照链接跟着）→ 再提出去成项目里一份新文件、这边链接它；嵌入的椅子追加后腿留在口岸；撤销重做；拒的", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup"), H("proj/parts/house.catsup"), H("proj/lib/door.catsup")]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const before = rowsOf(w, T.ids.S);
    same(code(await t.prepareAppend({ guid: T.ids.S })), "wrong-kind");
    // 链接的房子 → 自己的
    const ap = okv(await t.prepareAppend({ guid: T.ids.L1 }), "prepare append house");
    inStep(f, (s) => { okv(t.append(s, ap), "append house"); });
    same([t.origin(T.ids.L1), f.resolve(T.ids.L1)], [null, "definition"]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const owned = rowsOf(w, T.ids.S);
    same(owned, before.map((r) => r.replace("proj/parts/house.catsup", "proj/main.catsup")));
    // 提出去：项目里一份新文件，这边换成链接它，GUID 和摆着它的部件不动
    same(code(await t.prepareExtract({ guid: T.ids.S })), "wrong-kind");
    const ex = okv(await t.prepareExtract({ guid: T.ids.L1 }), "prepare extract");
    same([ex.path, T.home.files.has(ex.path)], [`proj/${T.ids.L1}.catsup`, false]);
    okv(await t.placeExtract(ex), "place extract");
    inStep(f, (s) => { okv(t.extract(s, ex), "extract"); });
    same([t.origin(T.ids.L1)!.how, t.origin(T.ids.L1)!.written], ["link", `${T.ids.L1}.catsup`]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const out = rowsOf(w, T.ids.S);
    same(out, before.map((r) => r.replace("proj/parts/house.catsup", `proj/${T.ids.L1}.catsup`)));
    same(code(await t.prepareExtract({ guid: T.ids.L1 })), "wrong-kind");
    f.doc.timeline.undo(); f.doc.timeline.undo();
    same(rowsOf(w, T.ids.S), before);
    f.doc.timeline.redo(); f.doc.timeline.redo();
    same(rowsOf(w, T.ids.S), out);
    // 嵌入的椅子 → 自己的，腿还在口岸里
    const cp = okv(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare chair");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, cp), "take chair").guid; okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place chair"); });
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const withChair = rowsOf(w, T.ids.S);
    const legs = takenAs(t, f, T.ids.LEG);
    const cap = okv(await t.prepareAppend({ guid: ch }), "prepare append chair");
    inStep(f, (s) => { okv(t.append(s, cap), "append chair"); });
    same([t.origin(ch), legs.map((g) => t.origin(g)?.how)], [null, ["embed"]]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    same(rowsOf(w, T.ids.S), withChair);
  });

  it("文件夹项目的口岸：项目外的椅子放成项目里 imports/ 下一份新文件（嵌着它），这边链接它、摆上去展得开；项目里的拒、已经有了拒、家不放拒", async () => {
    const T = await town(), w = await T.world(), t = T.take(w), f = w.editableFile()!;
    await w.fetch([H("shop/chair.catsup"), H("proj/lib/door.catsup")]);
    same(code(await t.preparePort({ from: { file: H("proj/lib/door.catsup"), guid: T.ids.DOOR } })), "wrong-kind");
    same(code(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.STAGE } })), "ok");   // 场景那一行不随东西走（定义第 3 条）
    const before = f.doc.writeCount;
    const plan = okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare port");
    same([plan.path, f.doc.writeCount, T.home.files.has(plan.path)], [`proj/imports/${T.ids.CH}.catsup`, before, false]);
    okv(await t.placePort(plan), "place");
    assert(T.home.files.has(plan.path), "the new file is in the home");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, plan.link), "link it").guid; okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place it"); });
    same([t.origin(ch)!.how, t.origin(ch)!.written], ["link", `imports/${T.ids.CH}.catsup`]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const rows = rowsOf(w, T.ids.S);
    assert(rows.includes(`1|proj/imports/${T.ids.CH}.catsup|3,0,0|`) && rows.includes(`2|proj/imports/${T.ids.CH}.catsup|3,0,1|`), `the port file carries the chair: ${JSON.stringify(rows)}`);
    // 已经有了：项目里有来历一样的那一份 = 链接它，不放第二份（定稿 3.6；11-19 以前是拒）；这份已经链接着它 = 用已有的那一个。家只读 = 拒 not-placed，什么都没放
    const again = okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "prepare port again");
    same([again.path, again.bytes, again.link.reuse], [plan.path, null, ch]);
    T.home.readOnly = true;
    // 腿已经跟着椅子嵌在项目里那一份里了 = 链接那一份（同上）；舞台还没有 = 要放新的，家只读放不进
    same((okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.LEG } }), "prepare leg")).path, plan.path);
    const stage = okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.STAGE } }), "prepare stage");
    same([code(await t.placePort(stage)), T.home.files.has(stage.path)], ["not-placed", false]);
  });

  it("帮我找、谁在用它：只扫项目里的模型文件，几份都有就都列，拿来的不算；读不了的列出来", async () => {
    const T = await town();
    T.home.files.set("proj/broken.catsup", null);
    T.home.files.set("shop/elsewhere.catsup", null);
    const w = await T.world(), t = T.take(w);
    const fh = await t.find(T.ids.HOUSE);
    same([fh.found, fh.unread, fh.complete], [["proj/parts/house.catsup"], ["proj/broken.catsup"], true]);
    same((await t.find(T.ids.DOOR)).found, ["proj/lib/door.catsup"]);
    same((await t.find(G())).found, []);
    same((await t.usersInProject({ file: H("proj/parts/house.catsup"), guid: T.ids.HOUSE })).files, ["proj/main.catsup"]);
    same((await t.usersInProject({ file: H("proj/lib/door.catsup"), guid: T.ids.DOOR })).files, ["proj/parts/house.catsup"]);
    same((await t.usersInProject({ file: H("proj/lib/door.catsup"), guid: G() })).files, []);
  });
});

// ───────────── 全流程（施工单：「一样东西怎么存在」的定义；user 11-19 同意的表 + 定稿 3.5–3.9）；created 2026-11-19 by Claude Opus 5.5 ─────────────
// 每个动作做完：规矩检查 0 条、状态等于表里那一格。用的东西都带材质（材质槽指着材质）。

/** 椅子 CH（材质 M）在 (0,0,1) 摆腿 LEG（材质 ML）。 */
async function paintedChair(ids: { CH: string; LEG: string; c1: string; M: string; ML: string }): Promise<Uint8Array> {
  const { c, a } = newFile();
  inStep(c, (s) => {
    okv(a.newDefinition(s, { guid: ids.CH, kind: "empty" }), "chair");
    okv(a.newDefinition(s, { guid: ids.LEG, kind: "empty" }), "leg");
    okv(a.addPart(s, { guid: ids.c1, in: ids.CH, of: ids.LEG, placement: { position: [0, 0, 1] } }), "c1");
    paint(c, s, ids.CH, ids.M, [0.8, 0.2, 0.1]);
    paint(c, s, ids.LEG, ids.ML, [0.1, 0.2, 0.8]);
  });
  return saved(c);
}
/** 给定义 def 一个新材质 m（自己的）+ 槽 0 指着它。 */
function paint(c: ProjectFile, s: Step, def: string, m: string, color: number[]): void {
  const mr = addEntity(c, s, "common", m, { material: { color } });
  c.table("common", "material_slot").addRow(s, { entity: rowOf(c, "common", def), code: 0, material: mr });
}
/** 这份文件里 def 的材质槽：[槽号, 材质的 GUID, 材质在这份文件里是什么]。 */
function slotsOf(f: ProjectFile, def: string): string[] {
  const B = f.doc.block("common")!, T = B.tables.get("material_slot")!, E = B.tables.get("entity")!;
  const out: string[] = [], ent = T.col("entity"), mat = T.col("material"), code = T.col("code");
  for (let r = 0; r < T.end; r++) if (T.alive(r) && E.guid(ent[r]) === def) { const g = E.guid(mat[r]); out.push(`${code[r]}|${g}|${f.resolve(g)}`); }
  return out;
}
/** 所有装着的块里材质那张表的行数和颜色（口岸里的也算）。 */
async function materialsIn(f: ProjectFile): Promise<string[]> {
  await f.loadAll();
  const out: string[] = [];
  for (const b of f.blocks()) {
    const B = f.doc.block(b.id), T = B?.tables.get("material");
    if (!B || !T) continue;
    const E = B.tables.get("entity")!, ent = T.col("entity"), col = T.col("color");
    for (let r = 0; r < T.end; r++) if (T.alive(r)) out.push(`${b.id.split(":")[0]}|${E.guid(ent[r])}|${[col[3 * r], col[3 * r + 1], col[3 * r + 2]].join(",")}`);
  }
  return out.sort();
}
const clean = (f: ProjectFile, msg: string): void => { const iss = f.check(); same(iss, [], `${msg}: rule check`); };

describe("定义图 · 一样东西怎么存在：全流程（带材质）", () => {
  it("散着的两份文件：拿进来（嵌入）→ 再拿一次只有一份 → 换成追加、能改 → 把源文件拿掉重开，一样不少", async () => {
    const ids = { S: G(), CH: G(), LEG: G(), c1: G(), M: G(), ML: G() };
    const home = new FakeHome();
    home.files.set("loose/chair.catsup", await paintedChair(ids));
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: ids.S, kind: "empty", scene: true }), "scene"); }); home.files.set("loose/room.catsup", await saved(c)); }
    const open = async (): Promise<World> => { const w = await World.open({ home, codec: opts().codec, savedBy: "test 0.0.0", devChecks: true }, H("loose/room.catsup")); okv(await w.edit(H("loose/room.catsup")), "edit room"); return w; };
    const w = await open(), t = new Take(w, guidSeq(tag++)), f = w.editableFile()!;
    await w.fetch([H("loose/chair.catsup")]);
    // ① 拿进来：散着的 = 嵌入；椅子、腿、两个材质都进口岸，各一份
    const plan = okv(await t.prepare({ from: { file: H("loose/chair.catsup"), guid: ids.CH } }), "prepare");
    same(plan.how, "embed");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, plan), "take").guid; okv(w.actions()!.addPart(s, { guid: G(), in: ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place"); });
    clean(f, "after embed");
    const [m] = takenAs(t, f, ids.M), [leg] = takenAs(t, f, ids.LEG);
    same([takenAs(t, f, ids.M).length, takenAs(t, f, ids.ML).length, takenAs(t, f, ids.LEG).length, t.origin(m)!.how], [1, 1, 1, "embed"]);
    // 嵌入 = 身份行 + 一行来历，内容（材质槽、材质的颜色）在口岸里，这份文件的 common 里没有
    same([slotsOf(f, ch), (await materialsIn(f)).map((x) => x.split("|")[0])], [[], ["embed", "embed"]]);
    await w.expandAll(ids.S, { maxObjects: 100 });
    const want = rowsOf(w, ids.S);
    assert(want.includes("1|loose/room.catsup|3,0,0|") && want.includes("2|loose/room.catsup|3,0,1|"), JSON.stringify(want));
    // ② 再拿一次：还是那一份
    const again = okv(await t.prepare({ from: { file: H("loose/chair.catsup"), guid: ids.CH } }), "prepare again");
    let got = null as null | { guid: string; reused: boolean };
    inStep(f, (s) => { got = okv(t.take(s, again), "take again"); });
    same([got!.guid, got!.reused, takenAs(t, f, ids.CH).length, takenAs(t, f, ids.M).length], [ch, true, 1, 1]);
    clean(f, "after take again");
    // ③ 换成追加：椅子成了自己的（GUID 不动），它的材质槽跟着、指着口岸里那个材质；腿和材质的拿法不动；部件的 GUID 是那边的那个；能改
    const ap = okv(await t.prepareAppend({ guid: ch }), "prepare append");
    inStep(f, (s) => { okv(t.append(s, ap), "append"); });
    clean(f, "after append");
    same([t.origin(ch), f.resolve(ch), t.origin(leg)!.how, t.origin(m)!.how], [null, "definition", "embed", "embed"]);
    same(slotsOf(f, ch), [`0|${m}|alien:material`]);
    await w.expandAll(ids.S, { maxObjects: 100 });
    same(rowsOf(w, ids.S), want);
    inStep(f, (s) => { okv(w.actions()!.setPart(s, { part: ids.c1, set: { position: [0, 0, 2] } }), "move the leg part (its GUID is the one from there)"); });
    clean(f, "after edit");
    await w.expandAll(ids.S, { maxObjects: 100 });
    const edited = rowsOf(w, ids.S);
    assert(edited.includes("2|loose/room.catsup|3,0,2|"), JSON.stringify(edited));
    const mats = await materialsIn(f);
    // ④ 存、把源文件拿掉、重开：一样不少
    const res = await saveBytes(f); f.markSaved(res.receipt);
    home.files.set("loose/room.catsup", res.bytes);
    home.files.delete("loose/chair.catsup");
    const w2 = await open(), t2 = new Take(w2, guidSeq(tag++)), f2 = w2.editableFile()!;
    await w2.expandAll(ids.S, { maxObjects: 100 });
    same(rowsOf(w2, ids.S), edited);
    clean(f2, "reopened without the source");
    same([t2.origin(ch), t2.origin(m)!.how, t2.origin(leg)!.how, slotsOf(f2, ch), await materialsIn(f2)], [null, "embed", "embed", [`0|${m}|alien:material`], mats]);
    assert(mats.length === 2 && mats.some((x) => x.endsWith("|0.8,0.2,0.1")) && mats.some((x) => x.endsWith("|0.1,0.2,0.8")), JSON.stringify(mats));
  });

  /** 项目 proj/：门 DOOR（材质 MD）；房子 HOUSE（材质 MH）在 (0,2,0) 摆链接来的门；main 的场景 S 在 (1,0,0) 摆链接来的房子。项目外：带材质的椅子。 */
  async function paintedTown() {
    const ids = { S: G(), HOUSE: G(), DOOR: G(), L1: G(), DL: G(), p1: G(), q1: G(), MD: G(), MH: G(), CH: G(), LEG: G(), c1: G(), M: G(), ML: G() };
    const home = new FakeHome();
    home.files.set("proj/town.catsupproject", new Uint8Array([1]));
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: ids.DOOR, kind: "empty" }), "door"); paint(c, s, ids.DOOR, ids.MD, [0.5, 0.3, 0.1]); }); home.files.set("proj/lib/door.catsup", await saved(c)); }
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: ids.HOUSE, kind: "empty" }), "house"); paint(c, s, ids.HOUSE, ids.MH, [0.9, 0.9, 0.8]); link(c, s, ids.DL, "lib/door.catsup", ids.DOOR); okv(a.addPart(s, { guid: ids.q1, in: ids.HOUSE, of: ids.DL, placement: { position: [0, 2, 0] } }), "q1"); }); home.files.set("proj/parts/house.catsup", await saved(c)); }
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: ids.S, kind: "empty", scene: true }), "scene"); link(c, s, ids.L1, "parts/house.catsup", ids.HOUSE); okv(a.addPart(s, { guid: ids.p1, in: ids.S, of: ids.L1, placement: { position: [1, 0, 0] } }), "p1"); }); home.files.set("proj/main.catsup", await saved(c)); }
    home.files.set("shop/chair.catsup", await paintedChair(ids));
    const open = async (edit: string): Promise<World> => { const w = await World.open({ home, codec: opts().codec, savedBy: "test 0.0.0", devChecks: true }, H(edit)); okv(await w.edit(H(edit)), `edit ${edit}`); return w; };
    return { ids, home, open };
  }
  const keep = async (home: FakeHome, f: ProjectFile, path: string): Promise<void> => { const r = await saveBytes(f); f.markSaved(r.receipt); home.files.set(path, r.bytes); };
  const all = ["proj/parts/house.catsup", "proj/lib/door.catsup", "shop/chair.catsup"].map(H);

  it("项目里：粘贴 → 源文件改名，占位一行不少 → 重新指定全回来", async () => {
    const T = await paintedTown(), w = await T.open("proj/main.catsup"), t = new Take(w, guidSeq(tag++)), f = w.editableFile()!;
    await w.fetch(all);
    // ① 粘贴房子里摆门的那个部件：项目里的照链接
    const pp = okv(await t.preparePaste({ from: H("proj/parts/house.catsup"), parts: [T.ids.q1], into: T.ids.S }), "prepare paste");
    inStep(f, (s) => { okv(t.paste(s, pp), "paste"); });
    clean(f, "after paste");
    const pasted = pp.parts[0];
    same(t.origin(pasted.of)!.how, "link");
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const want = rowsOf(w, T.ids.S);
    same(want.filter((r) => r.startsWith("1|")).length, 2);
    const linksBefore = [T.ids.L1, pasted.of].map((g) => [t.origin(g)!.how, t.origin(g)!.remote, t.origin(g)!.written]);
    await keep(T.home, f, "proj/main.catsup");
    // ② 源文件（房子）改名：这边一个字节没动；两个链接都断，占位一行不少（每个部件还在，标着断了），规矩检查 0 条
    T.home.files.set("proj/parts/home.catsup", T.home.files.get("proj/parts/house.catsup")!);
    T.home.files.delete("proj/parts/house.catsup");
    const w2 = await T.open("proj/main.catsup"), t2 = new Take(w2, guidSeq(tag++)), f2 = w2.editableFile()!;
    await w2.fetch([H("proj/parts/home.catsup"), H("proj/lib/door.catsup")]);
    clean(f2, "source renamed");
    same([T.ids.L1, pasted.of].map((g) => [t2.origin(g)!.how, t2.origin(g)!.remote, t2.origin(g)!.written]), linksBefore);
    await w2.expandAll(T.ids.S, { maxObjects: 100 });
    const broken = rowsOf(w2, T.ids.S);
    same(broken.filter((r) => r.startsWith("1|")).length, 2, `both parts still stand there: ${JSON.stringify(broken)}`);
    same(broken, ["0|proj/main.catsup|0,0,0|", "1|-|0,2,0|", "1|-|1,0,0|"], "both stand where they stood, with no definition (the link is broken)");
    // ③ 重新指定两个链接到新名字：全回来（同样的部件、同样的位置；门是房子那边链接的，跟着回来）
    inStep(f2, (s) => { for (const g of [T.ids.L1, pasted.of]) okv(t2.retarget(s, { guid: g, file: H("proj/parts/home.catsup") }), `retarget ${g}`); });
    clean(f2, "after retarget");
    await w2.expandAll(T.ids.S, { maxObjects: 100 });
    same(rowsOf(w2, T.ids.S).sort(), want.map((r) => r.replace("proj/parts/house.catsup", "proj/parts/home.catsup")).sort());
  });

  it("项目里两份文件要外面同一样东西，项目里只有一份 → 提出去一样带材质的", async () => {
    const T = await paintedTown();
    // ① main 要椅子：口岸放成 proj/imports/<CH>.catsup，main 链接它
    const w = await T.open("proj/main.catsup"), t = new Take(w, guidSeq(tag++)), f = w.editableFile()!;
    await w.fetch(all);
    const pp = okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "port");
    okv(await t.placePort(pp), "place port");
    let ch = "";
    inStep(f, (s) => { ch = okv(t.take(s, pp.link), "link port").guid; });
    clean(f, "main after port");
    await keep(T.home, f, "proj/main.catsup");
    // 口岸文件自己：椅子和腿、两个材质都在口岸块里，椅子摆在它自己的货架上，规矩检查 0 条
    await w.fetch([pp.path]);
    const pf = w.projectFile(pp.path)!;
    clean(pf, "port file");
    same((await materialsIn(pf)).map((x) => x.split("|")[0]), ["embed", "embed"]);
    // ② 房子也要同一把椅子：认出项目里已经有那一份（靠来历），链接它，不放第二份
    const wh = await T.open("proj/parts/house.catsup"), th = new Take(wh, guidSeq(tag++)), fh = wh.editableFile()!;
    await wh.fetch(["proj/lib/door.catsup", "shop/chair.catsup"].map(H));
    const again = okv(await th.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } }), "port again");
    same([again.path, again.bytes], [pp.path, null]);
    okv(await th.placePort(again), "place again (nothing to place)");
    inStep(fh, (s) => { const g = okv(th.take(s, again.link), "house links the port").guid; okv(wh.actions()!.addPart(s, { guid: G(), in: T.ids.HOUSE, of: g, placement: { position: [2, 0, 0] } }), "chair in the house"); });
    clean(fh, "house after port");
    await keep(T.home, fh, "proj/parts/house.catsup");
    same([...T.home.files.keys()].filter((k) => k.startsWith("proj/imports/")), [pp.path], "one copy in the project");
    // ③ main 里做一张自己的桌子（材质 MT），上面摆那把椅子；提出去：桌子和它的材质槽进新文件，这边桌子变成链接，椅子跟着链接到口岸那份
    const TABLE = G(), MT = G();
    inStep(f, (s) => {
      okv(w.actions()!.newDefinition(s, { guid: TABLE, kind: "empty" }), "table");
      paint(f, s, TABLE, MT, [0.2, 0.6, 0.2]);
      okv(w.actions()!.addPart(s, { guid: G(), in: TABLE, of: ch, placement: { position: [0, 0, 1] } }), "chair on the table");
      okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: TABLE, placement: { position: [5, 0, 0] } }), "table in the scene");
    });
    clean(f, "table made");
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const before = rowsOf(w, T.ids.S);
    const ex = okv(await t.prepareExtract({ guid: TABLE }), "prepare extract");
    okv(await t.placeExtract(ex), "place extract");
    inStep(f, (s) => { okv(t.extract(s, ex), "extract"); });
    clean(f, "main after extract");
    same([t.origin(TABLE)!.how, t.origin(TABLE)!.written], ["link", `${TABLE}.catsup`]);
    await w.fetch([ex.path]);
    const nf = w.projectFile(ex.path)!;
    clean(nf, "extracted file");
    same([nf.resolve(TABLE), slotsOf(nf, TABLE).length], ["definition", 1]);
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    same(rowsOf(w, T.ids.S), before.map((r) => (r.includes("|5,0,0|") ? r.replace("proj/main.catsup", `proj/${TABLE}.catsup`) : r)));
  });

  it("戳①：那边的部件在层上——拿进来不拒、层不跟着走；追加后撤销 / 重做，每一步规矩检查 0 条、状态在表里那一格", async () => {
    const ids = { S: G(), CH: G(), LEG: G(), c1: G(), M: G(), ML: G(), LY: G() };
    const home = new FakeHome();
    { const { c, a } = newFile();
      inStep(c, (s) => {
        okv(a.newDefinition(s, { guid: ids.CH, kind: "empty" }), "chair"); okv(a.newDefinition(s, { guid: ids.LEG, kind: "empty" }), "leg");
        okv(a.addPart(s, { guid: ids.c1, in: ids.CH, of: ids.LEG, placement: { position: [0, 0, 1] } }), "c1");
        paint(c, s, ids.CH, ids.M, [0.8, 0.2, 0.1]);
        addEntity(c, s, "common", ids.LY, { layer: { visible: 1 } });
        const pb = `parts:${c.homeOf(ids.CH)}` as BlockId;
        c.table(pb, "in_layer").addRow(s, { entity: rowOf(c, pb, ids.c1), layer: c.refRow(s, pb, ids.LY) });
      });
      same(c.check(), [], "the source is clean");
      home.files.set("loose/chair.catsup", await saved(c)); }
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: ids.S, kind: "empty", scene: true }), "scene"); }); home.files.set("loose/room.catsup", await saved(c)); }
    const w = await World.open({ home, codec: opts().codec, savedBy: "test 0.0.0", devChecks: true }, H("loose/room.catsup"));
    okv(await w.edit(H("loose/room.catsup")), "edit");
    const t = new Take(w, guidSeq(tag++)), f = w.editableFile()!;
    await w.fetch([H("loose/chair.catsup")]);
    let ch = "";
    const plan = okv(await t.prepare({ from: { file: H("loose/chair.catsup"), guid: ids.CH } }), "prepare (a part on a layer is not refused)");
    inStep(f, (s) => { ch = okv(t.take(s, plan), "take").guid; okv(w.actions()!.addPart(s, { guid: G(), in: ids.S, of: ch, placement: { position: [3, 0, 0] } }), "place"); });
    clean(f, "after embed");
    same(f.resolve(ids.LY), null, "the layer is that file's own arrangement: it does not come along");
    await w.expandAll(ids.S, { maxObjects: 100 });
    const want = rowsOf(w, ids.S);
    const ap = okv(await t.prepareAppend({ guid: ch }), "prepare append");
    inStep(f, (s) => { okv(t.append(s, ap), "append"); });
    const inLayer = (): number => { const T = f.doc.block(`parts:${f.homeOf(ch)}` as BlockId)?.tables.get("in_layer"); let n = 0; if (T) for (let r = 0; r < T.end; r++) if (T.alive(r)) n++; return n; };
    const state = async (): Promise<string> => { await w.expandAll(ids.S, { maxObjects: 100 }); return JSON.stringify([t.origin(ch)?.how ?? "own", f.resolve(ch), slotsOf(f, ch).length, inLayer(), f.resolve(ids.LY), rowsOf(w, ids.S)]); };
    clean(f, "after append");
    const own = await state();
    same(JSON.parse(own).slice(0, 5), ["own", "definition", 1, 0, null]);
    f.doc.timeline.undo();
    clean(f, "append undone");
    const embedded = await state();
    same(JSON.parse(embedded).slice(0, 4), ["embed", "alien:definition", 0, 0]);
    same(JSON.parse(embedded)[5], want);
    f.doc.timeline.redo();
    clean(f, "append redone");
    same(await state(), own);
    // 计划之后文件又改过 = 拒，什么都不写（不写到一半，不把抛错包成拒绝）
    f.doc.timeline.undo();
    const stale = okv(await t.prepareAppend({ guid: ch }), "prepare again");
    inStep(f, (s) => { okv(w.actions()!.addPart(s, { guid: G(), in: ids.S, of: ch, placement: { position: [6, 0, 0] } }), "touch the file"); });
    const touched = await state(), n = f.doc.writeCount;
    inStep(f, (s) => { same(code(t.append(s, stale)), "contract"); });
    clean(f, "refused append");
    same([await state(), f.doc.writeCount], [touched, n], "nothing written");
  });

  it("戳②：提出去撤销 / 重做，每一步规矩检查 0 条；带材质的桌子提出去后新文件自己也是 0 条", async () => {
    const T = await paintedTown(), w = await T.open("proj/main.catsup"), t = new Take(w, guidSeq(tag++)), f = w.editableFile()!;
    await w.fetch(all);
    const TABLE = G(), MT = G();
    inStep(f, (s) => {
      okv(w.actions()!.newDefinition(s, { guid: TABLE, kind: "empty" }), "table");
      paint(f, s, TABLE, MT, [0.2, 0.6, 0.2]);
      okv(w.actions()!.addPart(s, { guid: G(), in: TABLE, of: T.ids.L1, placement: { position: [0, 0, 1] } }), "house on the table");
      okv(w.actions()!.addPart(s, { guid: G(), in: T.ids.S, of: TABLE, placement: { position: [5, 0, 0] } }), "table in the scene");
    });
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    const before = rowsOf(w, T.ids.S);
    const ex = okv(await t.prepareExtract({ guid: TABLE }), "prepare extract");
    okv(await t.placeExtract(ex), "place");
    inStep(f, (s) => { okv(t.extract(s, ex), "extract"); });
    const state = async (): Promise<string> => { await w.expandAll(T.ids.S, { maxObjects: 100 }); return JSON.stringify([t.origin(TABLE)?.how ?? "own", slotsOf(f, TABLE).length, rowsOf(w, T.ids.S).sort()]); };
    clean(f, "extracted");
    const out = await state();
    same(JSON.parse(out).slice(0, 2), ["link", 0]);
    for (let k = 0; k < 3; k++) {
      f.doc.timeline.undo(); clean(f, `undo ${k}`);
      same(await state(), JSON.stringify(["own", 1, [...before].sort()]));
      f.doc.timeline.redo(); clean(f, `redo ${k}`);
      same(await state(), out);
    }
    await w.fetch([ex.path]);
    clean(w.projectFile(ex.path)!, "the new file");
  });

  // user 还没批的两格（施工单：先不动，测试里写 todo）+ 数据层现在做不出来的一格
  todo("提出去：用到的材质 / 贴图一起走、别处还在用的原地变成指着新文件的链接——要「材质和贴图从自己的换成链接」，user 没批；现在新文件链接回原文件里的材质");
  todo("强制删的时候没装的块（user 没批）");
  todo("挂在一样东西名下、程序不认识的表（人加的表）跟着走——数据层没有「在一步里声明一张新表」，现在整件拒 contract");
});
