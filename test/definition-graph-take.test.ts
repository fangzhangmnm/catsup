// test/definition-graph-take.test.ts —— 拿进来（链接 / 嵌入）、嵌入的展得开、更新、重新指定、帮我找、谁在用它（施工单第四十一节第 3 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 每个动作一个过的、一个拒的；嵌入后随机撤销 / 重做和整份展开对拍。假家照 definition-graph-world.test.ts 抄（测试之间不 import）。
import { describe, it, eq, assert } from "./runner.mjs";
import { ProjectFile } from "../lib/file-format/index.ts";
import { memorySource } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { FileActions, Take, World, homePath, type FolderListing, type HomePath, type HomePort, type Outcome, type Placed, type WorldObject } from "../lib/definition-graph/index.ts";
import { addEntity, guidSeq, opts, saveBytes, saved } from "./file-format/kit.ts";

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
    // 场景带着 scene 那一行，口岸块按契约不装：整件拒，不悄悄丢那一行（真文件随机跑里撞出来的，第 3 刀）
    same(code(await t.prepare({ from: { file: H("shop/chair.catsup"), guid: T.ids.STAGE }, how: "embed" })), "wrong-kind");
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
    same(code(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.STAGE } })), "wrong-kind");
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
    // 已经有了（放成了以后那个文件夹重新列）= 拒；家只读 = 拒 not-placed，什么都没放
    same(code(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.CH } })), "guid-taken");
    T.home.readOnly = true;
    const leg = okv(await t.preparePort({ from: { file: H("shop/chair.catsup"), guid: T.ids.LEG } }), "prepare leg");
    same([code(await t.placePort(leg)), T.home.files.has(leg.path)], ["not-placed", false]);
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
