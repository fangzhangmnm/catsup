// test/definition-graph-world.test.ts —— 世界：地址、判项目、读别的文件、三种状态、跨文件展开、能改的那一份（施工单第四十一节第 2 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-19 · foundation-1 第四十一节第 2 刀
// 家 = 内存里的假家（路径 → 字节）；每样一条走得通的、一条断的 / 被拒的。
import { describe, it, eq, assert } from "./runner.mjs";
import { ProjectFile } from "../lib/file-format/index.ts";
import { memorySource } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { FileActions, World, homePath, resolveAddress, writeAddress, type AddressBase, type FolderListing, type HomePath, type HomePort, type Outcome, type WorldObject } from "../lib/definition-graph/index.ts";
import { addEntity, guidSeq, opts, saveBytes, saved } from "./file-format/kit.ts";

const H = (p: string): HomePath => { const h = homePath(p); if (h === null) throw new Error(`bad home path ${p}`); return h; };
const G = guidSeq(0x5eed);
let tag = 0x100;

/** 内存里的家：路径 → 字节（null = 读不了）。记下每个身份问了几次、每个文件夹列了几次。incomplete = 这几个文件夹列得不全。 */
class FakeHome implements HomePort {
  readonly files = new Map<string, Uint8Array | null>();
  readonly opened = new Map<string, number>();
  readonly listed = new Map<string, number>();
  readonly incomplete = new Set<string>();
  async list(folder: HomePath): Promise<FolderListing> {
    this.listed.set(folder, (this.listed.get(folder) ?? 0) + 1);
    const pre = folder === "" ? "" : `${folder}/`, files: HomePath[] = [], folders = new Set<string>();
    for (const p of this.files.keys()) {
      if (!p.startsWith(pre)) continue;
      const rest = p.slice(pre.length), i = rest.indexOf("/");
      if (i < 0) files.push(p as HomePath); else folders.add(pre + rest.slice(0, i));
    }
    return { folder, files, folders: [...folders] as HomePath[], complete: !this.incomplete.has(folder) };
  }
  async open(path: HomePath): Promise<ReturnType<HomePort["open"]> extends Promise<infer F> ? F : never> {
    this.opened.set(path, (this.opened.get(path) ?? 0) + 1);
    if (!this.files.has(path)) return { state: "absent" };
    const b = this.files.get(path);
    return b ? { state: "here", source: memorySource(b) } : { state: "unreadable", why: "encrypted" };
  }
}

/** 一份新的工程文件 + 它上面的动作。 */
function newFile(): { c: ProjectFile; a: FileActions } {
  const c = ProjectFile.create(opts({ mintGuid: guidSeq(tag++) }));
  return { c, a: new FileActions(c, H("draft.catsup")) };
}
function inStep(c: ProjectFile, fn: (s: Step) => void): void { const s = c.doc.begin({ name: "t" }); fn(s); s.commit(); }
const okv = <T>(r: Outcome<T>, msg: string): T => { if (!r.ok) throw new Error(`${msg}: refused ${r.refusal.code} ${r.refusal.message}`); return r.value; };
/** 一行链接：common 里一行外面的文件（地址）+ 一行从那边来的（来历 how = link）。 */
function link(c: ProjectFile, s: Step, guid: string, path: string, remote: string, as = "definition"): void {
  const xr = addEntity(c, s, "common", G(), { external_file: { path } });
  addEntity(c, s, "common", guid, { imports: { file: xr, remote_guid: remote, how: "link", as } });
}

/**
 * 一个项目（proj/ 里有项目文件）：
 * · proj/main.catsup：场景 S；部件 p1 在 (1,0,0) 摆链接 L1 → parts/house.catsup 的 HOUSE；部件 p2 在 (5,0,0) 摆同一个 L1；部件 p3 摆链接 L3 → parts/house.catsup 的 DL（那边也是链接 = 转手）。
 * · proj/parts/house.catsup：HOUSE；部件 q1 在 (0,2,0) 摆链接 DL → lib/door.catsup 的 DOOR（地址从项目根 proj 算）。
 * · proj/lib/door.catsup：DOOR（空的定义）。
 */
async function city() {
  const S = G(), HOUSE = G(), DOOR = G(), L1 = G(), L3 = G(), DL = G();
  const ids = { S, HOUSE, DOOR, L1, L3, DL, p1: G(), p2: G(), p3: G(), q1: G() };
  const home = new FakeHome();
  home.files.set("proj/city.catsupproject", new Uint8Array([1]));
  { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: DOOR, kind: "empty" }), "door"); }); home.files.set("proj/lib/door.catsup", await saved(c)); }
  { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: HOUSE, kind: "empty" }), "house"); link(c, s, DL, "lib/door.catsup", DOOR); okv(a.addPart(s, { guid: ids.q1, in: HOUSE, of: DL, placement: { position: [0, 2, 0] } }), "q1"); }); home.files.set("proj/parts/house.catsup", await saved(c)); }
  { const { c, a } = newFile(); inStep(c, (s) => {
      okv(a.newDefinition(s, { guid: S, kind: "empty", scene: true }), "scene");
      link(c, s, L1, "parts/house.catsup", HOUSE); link(c, s, L3, "parts/house.catsup", DL);
      okv(a.addPart(s, { guid: ids.p1, in: S, of: L1, placement: { position: [1, 0, 0] } }), "p1");
      okv(a.addPart(s, { guid: ids.p2, in: S, of: L1, placement: { position: [5, 0, 0], hidden: true } }), "p2");
      okv(a.addPart(s, { guid: ids.p3, in: S, of: L3 }), "p3");
    }); home.files.set("proj/main.catsup", await saved(c)); }
  return { home, ids, world: () => World.open({ home, codec: opts().codec, savedBy: "test 0.0.0", devChecks: true }, H("proj/main.catsup")) };
}
/** 深比（runner 的 eq 是 ===）：照 JSON 比。 */
const same = (a: unknown, b: unknown, msg?: string): void => eq(JSON.stringify(a), JSON.stringify(b), msg);
const tx = (o: WorldObject): number[] => [o.matrix[3], o.matrix[7], o.matrix[11]];

describe("定义图 · 世界（第四十一节第 2 刀）", () => {
  it("地址：家里的身份写法；照起点算、.. 往上、走出家断；写出来的再算回去是同一份", () => {
    same(homePath("a/b.catsup"), "a/b.catsup"); same(homePath("a//b"), null); same(homePath("../a"), null); same(homePath("/a"), null); same(homePath("a\\b"), null);
    const base = (b: string): AddressBase => ({ file: H(b ? `${b}/x.catsup` : "x.catsup"), base: H(b), kind: "project-root", roots: [H(b)], complete: true });
    same(resolveAddress(base("proj"), "lib/door.catsup"), { ok: true, target: "proj/lib/door.catsup" });
    same(resolveAddress(base("proj/sub"), "../lib/door.catsup"), { ok: true, target: "proj/lib/door.catsup" });
    same(resolveAddress(base("proj"), "../../x.catsup"), { ok: false, problem: "escapes-home" });
    same(resolveAddress(base("proj"), "a/../b.catsup"), { ok: false, problem: "bad-syntax" });
    same(resolveAddress(base("proj"), "/abs.catsup"), { ok: false, problem: "bad-syntax" });
    for (const [b, t] of [["proj", "proj/lib/door.catsup"], ["proj/a/b", "proj/c.catsup"], ["proj", "other/x.catsup"], ["", "x.catsup"], ["a", "a.catsup"]] as const) {
      const w = writeAddress(base(b), H(t)), r = resolveAddress(base(b), w);
      assert(r.ok && r.target === t, `${b} → ${t}: wrote ${w}, read back ${JSON.stringify(r)}`);
    }
    same(writeAddress(base("proj/a/b"), H("proj/c.catsup")), "../../c.catsup");
  });

  it("判项目、最近的项目根：有项目文件的最近一层是起点、从近到远都记；没有项目 = 自己的文件夹；列得不全 = 说不准", async () => {
    const T = await city();
    T.home.files.set("proj/sub/inner.catsupproject", new Uint8Array([1]));
    T.home.files.set("proj/sub/x.catsup", null);
    T.home.files.set("loose/y.catsup", null);
    T.home.files.set("proj/two/a.catsupproject", new Uint8Array([1])); T.home.files.set("proj/two/b.catsupproject", new Uint8Array([1])); T.home.files.set("proj/two/z.catsup", null);
    T.home.incomplete.add("far");
    T.home.files.set("far/w.catsup", null);
    const w = await T.world();
    await w.fetch([H("proj/sub/x.catsup"), H("loose/y.catsup"), H("proj/two/z.catsup"), H("far/w.catsup")]);
    const b = (p: string) => w.file(H(p))!.base!;
    same([b("proj/main.catsup").kind, b("proj/main.catsup").base, b("proj/main.catsup").roots], ["project-root", "proj", ["proj"]]);
    same([b("proj/sub/x.catsup").base, b("proj/sub/x.catsup").roots], ["proj/sub", ["proj/sub", "proj"]]);
    same([b("loose/y.catsup").kind, b("loose/y.catsup").base], ["own-folder", "loose"]);
    same(w.file(H("proj/two/z.catsup"))!.projectFilesHere, 2);
    same([b("far/w.catsup").complete, b("proj/main.catsup").complete], [false, true]);
    same(w.file(H("proj/sub/x.catsup"))!.state, "unreadable");
  });

  it("同一份文件只问家一次、同一个文件夹只列一次（两个部件指同一份、转手又指回来、再 fetch 一遍）", async () => {
    const T = await city(), w = await T.world();
    const x = await w.expandAll(T.ids.S, { maxObjects: 100 });
    assert(x.complete, "complete");
    await w.fetch([H("proj/parts/house.catsup"), H("proj/lib/door.catsup")]);
    same([...T.home.opened.values()].every((n) => n === 1), true, `opened ${JSON.stringify([...T.home.opened])}`);
    same([...T.home.listed.values()].every((n) => n === 1), true, `listed ${JSON.stringify([...T.home.listed])}`);
    same(T.home.opened.size, 3);
  });

  it("三种状态：还没到 = pending；到了 = here（转手一级一级跟、hops 记一路）；断 = 写明为什么", async () => {
    const T = await city(), w = await T.world(), M = H("proj/main.catsup");
    same(w.alien({ file: M, guid: T.ids.L1 }), { state: "pending", file: "proj/parts/house.catsup" });
    await w.fetch([H("proj/parts/house.catsup")]);
    same(w.alien({ file: M, guid: T.ids.L1 }), { state: "here", at: { file: "proj/parts/house.catsup", guid: T.ids.HOUSE }, hops: [{ file: M, guid: T.ids.L1 }], how: "link" });
    same(w.alien({ file: M, guid: T.ids.L3 }), { state: "pending", file: "proj/lib/door.catsup" });
    await w.fetch([H("proj/lib/door.catsup")]);
    const r = w.alien({ file: M, guid: T.ids.L3 });
    same(r, { state: "here", at: { file: "proj/lib/door.catsup", guid: T.ids.DOOR }, hops: [{ file: M, guid: T.ids.L3 }, { file: "proj/parts/house.catsup", guid: T.ids.DL }], how: "link" });
    same(w.alien({ file: M, guid: T.ids.S }), { state: "here", at: { file: M, guid: T.ids.S }, hops: [], how: "own" });
  });

  it("断的原因里合规的文件造得出来的：没有文件、走出家、读不了、没有这个 GUID、种类不对、绕回来", async () => {
    const home = new FakeHome(), ids = Array.from({ length: 12 }, () => G());
    const [A, B, noFile, esc, bad, unr, noGuid, kind, loopA, loopB, MAT] = ids;
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: B, kind: "empty" }), "B"); link(c, s, loopB, "a.catsup", loopA); addEntity(c, s, "common", MAT, { material: { color: [1, 0, 0] } }); }); home.files.set("b.catsup", await saved(c)); }
    const { c, a } = newFile();
    inStep(c, (s) => {
      okv(a.newDefinition(s, { guid: A, kind: "empty" }), "A");
      link(c, s, noFile, "nope.catsup", B); link(c, s, esc, "../out.catsup", B);
      link(c, s, unr, "locked.catsup", B); link(c, s, noGuid, "b.catsup", G()); link(c, s, kind, "b.catsup", MAT);
      link(c, s, loopA, "b.catsup", loopB);
      const xr = addEntity(c, s, "common", G(), { external_file: { path: "b.catsup" } });
      addEntity(c, s, "common", bad, { imports: { file: xr, remote_guid: B, how: "link", as: "definition" } });   // 对照：写法对的链接（链接没写文件、地址写法不对 = 文件规矩先拦住，存不出来）
    });
    home.files.set("a.catsup", await saved(c)); home.files.set("locked.catsup", null);
    const w = await World.open({ home, codec: opts().codec, savedBy: "t" }, H("a.catsup"));
    await w.fetch([H("b.catsup"), H("nope.catsup"), H("locked.catsup")]);
    const reason = (g: string): string => { const r = w.alien({ file: H("a.catsup"), guid: g }); return r.state === "broken" ? r.reason : r.state; };
    same([reason(noFile), reason(esc), reason(unr), reason(noGuid), reason(kind), reason(loopA)], ["no-file", "escapes-home", "unreadable", "no-such-guid", "kind-mismatch", "cycle"]);
    same(reason(bad), "here");
    same(reason(G()), "no-such-guid");
  });

  it("跨文件展开：照部件摆过去、矩阵一级一级乘、藏往下传；转手的定义落在最后那份文件；碰到没读的列进 wanted", async () => {
    const T = await city(), w = await T.world();
    const x0 = w.expand(T.ids.S, { maxObjects: 100 });
    same([x0.complete, x0.wanted], [false, ["proj/parts/house.catsup"]]);
    const x = await w.expandAll(T.ids.S, { maxObjects: 100 });
    const rows = x.objects.map((o) => `${o.path.length}|${o.definition ? `${o.definition.file}#${o.definition.guid === T.ids.DOOR ? "DOOR" : o.definition.guid === T.ids.HOUSE ? "HOUSE" : "S"}` : "-"}|${tx(o).join(",")}|${o.hidden ? "h" : ""}`);
    same(rows, [
      "0|proj/main.catsup#S|0,0,0|",
      "1|proj/parts/house.catsup#HOUSE|1,0,0|",
      "2|proj/lib/door.catsup#DOOR|1,2,0|",
      "1|proj/parts/house.catsup#HOUSE|5,0,0|h",
      "2|proj/lib/door.catsup#DOOR|5,2,0|h",
      "1|proj/lib/door.catsup#DOOR|0,0,0|",
    ]);
    same(x.objects[2].path, [T.ids.p1, T.ids.q1]);
    same(x.objects[2].part, { file: "proj/parts/house.catsup", guid: T.ids.q1 });
    const capped = w.expand(T.ids.S, { maxObjects: 2 });
    same([capped.objects.length, capped.objects[1].stopped], [2, "over-budget"]);
  });

  it("跨文件绕回来：a 的 A 摆 b 的 B、B 又摆 a 的 A——第二次见到的照样列出来、标 cycle、不往下展", async () => {
    const home = new FakeHome(), [A, B, LB, LA, pa, pb] = Array.from({ length: 6 }, () => G());
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: B, kind: "empty" }), "B"); link(c, s, LA, "a.catsup", A); okv(a.addPart(s, { guid: pb, in: B, of: LA }), "pb"); }); home.files.set("b.catsup", await saved(c)); }
    { const { c, a } = newFile(); inStep(c, (s) => { okv(a.newDefinition(s, { guid: A, kind: "empty" }), "A"); link(c, s, LB, "b.catsup", B); okv(a.addPart(s, { guid: pa, in: A, of: LB }), "pa"); }); home.files.set("a.catsup", await saved(c)); }
    const w = await World.open({ home, codec: opts().codec, savedBy: "t" }, H("a.catsup"));
    const x = await w.expandAll(A, { maxObjects: 50 });
    same(x.objects.map((o) => [o.path.length, o.definition?.guid === A ? "A" : "B", o.cycle]), [[0, "A", false], [1, "B", false], [2, "A", true]]);
  });

  it("根和能改的分开：进去改链接过去的那份、根上展开立刻看得到；有没存的改动换不走；没到的、读不了的拒", async () => {
    const T = await city(), w = await T.world(), HOUSE_F = H("proj/parts/house.catsup");
    same([w.root, w.editable, w.actions()], ["proj/main.catsup", null, null]);
    const r0 = await w.edit(H("proj/lib/door.catsup"));
    same(r0.ok ? "ok" : r0.refusal.code, "pending");
    await w.expandAll(T.ids.S, { maxObjects: 100 });
    okv(await w.edit(HOUSE_F), "edit house");
    same([w.root, w.editable, w.projectFile(H("proj/main.catsup"))!.locked, w.editableFile()!.locked], ["proj/main.catsup", HOUSE_F, true, false]);
    const f = w.editableFile()!, a = w.actions()!;
    inStep(f, (s) => { okv(a.setPart(s, { part: T.ids.q1, set: { position: [0, 3, 0] } }), "move q1"); });
    const x = w.expand(T.ids.S, { maxObjects: 100 });
    same(tx(x.objects[2]), [1, 3, 0]);
    const r1 = await w.edit(H("proj/main.catsup"));
    same(r1.ok ? "ok" : r1.refusal.code, "unsaved");
    const res = await saveBytes(f);
    f.markSaved(res.receipt);
    okv(await w.edit(H("proj/main.catsup")), "edit main after save");
    same([f.locked, w.editable], [true, "proj/main.catsup"]);
    const old = (() => { const s = f.doc.begin({ name: "late" }); try { return a.setPart(s, { part: T.ids.q1, set: { position: [0, 9, 0] } }); } finally { s.cancel(); } })();
    same(old.ok ? "ok" : old.refusal.code, "not-editable");
    T.home.files.set("proj/gone.catsup", null);
    await w.fetch([H("proj/gone.catsup")]);
    const r2 = await w.edit(H("proj/gone.catsup"));
    same(r2.ok ? "ok" : r2.refusal.code, "unreadable");
    okv(await w.edit(null), "all read-only");
    same(w.editable, null);
  });
});
