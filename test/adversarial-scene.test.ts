// test/adversarial-scene.test.ts —— 第五十六刀：对抗性的场景（施工单 ai-docs/20261121-big-knife-workorder.md「第五十六刀」）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。不随机：一份写死的场景 + 一份攻击清单，照剧本走公共底座（test/document-walk-kit.ts 的 script）。
// 每一下之后跑底座现成的通用检查（名单上每一行留着的 = 从头算的；抛了 = 落定的东西和撤销历史没变；撤到头 = 开头、重做到底 = 刚才；规矩从头查是空的），
// 每一笔另外「退回开头、照原参数再跑一遍 = 连行号一样」（读的人看不见的状态抓得住）；再跑这一条自己的查法。收尾：名单上每一行这一趟里变过。
import { describe, it, eq, todo } from "./runner.mjs";
import type { Call } from "../lib/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document, type Registration } from "../lib/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { walkDocument, deepLook, gid, pid, SCENE, type ScriptStep } from "./document-walk-kit.ts";
import { openSnapCache } from "../src/snap/cache.ts";
import { inspectDocument } from "../lib/document/index.ts";
import { memoryFiles } from "../lib/catsup-file/index.ts";
import { DerivedList } from "../lib/derived/index.ts";
import { InstanceTables } from "../lib/expansion/index.ts";
import { look } from "./document-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true }, { conventions: {}, writtenBy: "adversarial-scene.test" });
}
const def = (k: number, properties: Record<string, unknown>): Call => ({ name: "asset.add", args: { guid: gid(k), type: "definitions", properties } as never });
const part = (p: number, asset: number, more: Record<string, unknown> = {}) => ({ guid: pid(p), asset: { ref: gid(asset) }, ...more });
const prop = (owner: number, p: number, name: string, value: unknown): Call => ({ name: "part.setProperty", args: { owner: gid(owner), parts: [pid(p)], name, value } as never });

/** 场景（十来样东西，小而全）：
 *  1（根）摆 2；2 摆 3、摆 4（藏着的一枝，pid 4）、摆一样不在的东西 8（pid 7）；3 摆有几何的形状 5 两处（pid 3 在原点、pid 5 盖了摆放在 x = 3），
 *  还摆着锁着的 4（pid 8）、带层的 6（pid 9，层 = 4）；4 = 空的定义；5 = 自由建模的方块；6 = 不是自由建模几何的一样（带一张表、带字节）；
 *  7 = 第二个根（谁都不摆它），也摆 5。编辑器场景站在 1 → 2 → 3（pid 3）= 5 的第一处摆放里，选着两张面（当前这一层不在根上）。 */
const OPENING: readonly (readonly Call[])[] = [
  [
    def(1, { parts: [part(1, 2)] }),
    def(4, { name: "empty4" }),
    def(5, { name: "shape5", definition_type: "mesh" }),
    def(6, { name: "table6" }),
    def(3, { parts: [part(3, 5), part(5, 5, { transform: { position: [3, 0, 0] } }), part(8, 4), part(9, 6)] }),
    def(2, { parts: [part(2, 3), part(4, 4), part(7, 8)] }),
    def(7, { parts: [part(6, 5, { transform: { position: [0, 5, 0] } })] }),
  ],
  [{ name: "mesh.addPrimitive", args: { guid: gid(5), kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }],
  [
    prop(2, 4, "display", { hidden: true }),
    prop(3, 8, "edit", { locked: true }),
    prop(3, 9, "display", { layer: { ref: gid(4) } }),
    { name: "asset.addAttribute", args: { guid: gid(6), domain: "sample", spec: { name: "k", type: "i32" } } },
    { name: "asset.addElements", args: { guid: gid(6), domain: "sample", count: 3, values: { k: [7, 8, 9] } } },
    { name: "asset.setBlob", args: { guid: gid(6), format: "bin", bytes: [1, 2, 3, 4] } },
  ],
  [
    { name: "asset.add", args: { guid: SCENE, type: "editor_scenes", properties: { root: { ref: gid(1) }, view_layer: { active_path: [pid(1), pid(2), pid(3)], selected: [], active: null } } } },
    { name: "asset.addAttribute", args: { guid: gid(5), domain: "face", spec: { name: "select", type: "u8", optional: true } } },
    { name: "asset.setAttributeValues", args: { guid: gid(5), domain: "face", name: "select", rows: [0, 2], values: [1, 1] } },
  ],
];

/** 从根 1 摆出来的 5：每处摆放的路（部件 guid 串）→ 矩阵。 */
function placementsOf5(d: Document): Map<string, readonly number[]> {
  const src = new AssetSceneSource(d, gid(1)), pl = src.placements(gid(5)), t = d.instances(gid(1)), out = new Map<string, readonly number[]>();
  for (let k = 0; k < pl.count; k++) out.set(t.path(pl.ids[k] as never).join("/"), Array.from(pl.matrices.slice(12 * k, 12 * k + 12)));
  return out;
}
const where = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `at ${i}: was …${a.slice(Math.max(0, i - 120), i + 80)}… now …${b.slice(Math.max(0, i - 120), i + 80)}…`; };
const P = (...ps: number[]) => ps.map(pid).join("/");
const selectionPhoto = (d: Document, name: string) => { const p = d.derived.photos().find((x) => x.name === name); return p ? J(p.snapshot) : "none"; };

let was5 = new Map<string, readonly number[]>(), rootWas = -1, ids5: number[] = [], selWas = "";
let base7 = "", base9 = "";
let last: Document | null = null;   // 第 12 条：走完的那一份（存了再开、名单从头来过）
const L2 = [pid(2), pid(3)];   // 以 2 为根的第二层（第 6 条之后编辑器站在这里）
const world11 = (d: Document): number => { const c = openSnapCache(d as never, "Snap11"); try { return c.world(gid(2), L2).find(L2); } finally { c.close(); } };
let base8 = "", after8 = "", top8: unknown = null, got8: unknown = null, threw8 = "";
const setK = (v: number): Call => ({ name: "asset.setAttributeValues", args: { guid: gid(6), domain: "sample", name: "k", rows: [0], values: [v] } });
const adjust = (cs: readonly Call[]) => (d: Document) => { base8 = deepLook(d); top8 = d.topHistoryStep(); threw8 = ""; try { got8 = d.adjustLastGesture(d.topHistoryStep()!, cs); } catch (e) { got8 = "threw"; threw8 = String((e as Error).message); } };
const ATTACKS: readonly ScriptStep[] = [
  // 1. 同一份形状摆两处，只动第二处的摆放——位置表里两份各对各的
  { name: "1 move only the second placement", before: (d) => { was5 = placementsOf5(d); if (was5.size !== 2) throw new Error(`the shape should be placed twice from root 1, got ${J([...was5.keys()])}`); }, calls: [prop(3, 5, "transform", { position: [5, 0, 0] })],
    check: (d) => {
      const now = placementsOf5(d), a = P(1, 2, 3), b = P(1, 2, 5);
      if (J(now.get(a)) !== J(was5.get(a))) return `the first placement moved: ${J(was5.get(a))} → ${J(now.get(a))}`;
      if (J(now.get(b)) === J(was5.get(b))) return `the second placement did not move: ${J(now.get(b))}`;
      return null;
    } },
  // 2. 藏起父亲那一枝再显——下面的行都在、都不画、再都画
  { name: "2 hide the father branch", before: (d) => { const src = new AssetSceneSource(d, gid(1)), pl = src.placements(gid(5)); ids5 = Array.from(pl.ids.slice(0, pl.count)); }, calls: [prop(1, 1, "display", { hidden: true })],
    check: (d) => {
      const t = d.instances(gid(1)), dead = ids5.filter((id) => !t.alive(id as never));
      if (dead.length) return `rows under the hidden branch died: ${J(dead)}`;
      return placementsOf5(d).size === 0 ? null : `the hidden branch is still drawn: ${J([...placementsOf5(d).keys()])}`;
    } },
  { name: "2 show it again", before: (d) => { const src = new AssetSceneSource(d, gid(1)), pl = src.placements(gid(5)); ids5 = Array.from(pl.ids.slice(0, pl.count)); }, calls: [prop(1, 1, "display", { hidden: false })],
    check: (d) => {
      const t = d.instances(gid(1)), dead = ids5.filter((id) => !t.alive(id as never));
      if (dead.length) return `rows died after showing again: ${J(dead)}`;
      return placementsOf5(d).size === 2 ? null : `after showing again the shape is drawn ${placementsOf5(d).size} times`;
    } },
  // 3. 部件改指（甲换成乙）再撤销——旧行整枝死、新行生、撤销回来
  { name: "3 point part 3 at the empty 4", before: (d) => { const src = new AssetSceneSource(d, gid(1)), pl = src.placements(gid(5)); ids5 = Array.from(pl.ids.slice(0, pl.count)); }, calls: [{ name: "part.setAsset", args: { owner: gid(3), parts: [pid(3)], asset: gid(4) } }],
    check: (d) => {
      const now = placementsOf5(d);
      if (now.has(P(1, 2, 3)) || now.size !== 1) return `after pointing part 3 elsewhere the shape is still placed at ${J([...now.keys()])}`;
      const t = d.instances(gid(1)), alive = ids5.filter((id) => t.alive(id as never));
      return alive.length === 1 ? null : `of the two old rows ${alive.length} are alive (only the second placement's should be)`;
    } },
  { name: "3 undo", run: (d) => { d.undo(); },
    check: (d) => (placementsOf5(d).has(P(1, 2, 3)) && placementsOf5(d).size === 2 ? null : `undo did not bring the first placement back: ${J([...placementsOf5(d).keys()])}`) },
  // 4. 删掉一样摆着的东西再撤销——那一行标着找不到、回来之后根那一行的 id 没变
  { name: "4 delete the shape", before: (d) => { ((d) => { const src = new AssetSceneSource(d, gid(1)), pl = src.placements(gid(5)); ids5 = Array.from(pl.ids.slice(0, pl.count)); })(d); rootWas = d.instances(gid(1)).root as unknown as number; }, calls: [{ name: "asset.delete", args: { guids: [gid(5)] } }],
    check: (d) => {
      const t = d.instances(gid(1)), alive = ids5.filter((id) => t.alive(id as never));
      if (alive.some((id) => !t.missing(id as never))) return `rows placing the deleted shape are not marked as not found: ${J(alive.map((id) => [id, t.missing(id as never)]))}`;
      return alive.length ? null : "the rows placing the deleted shape are gone instead of marked as not found";
    } },
  { name: "4 undo", before: (d) => { rootWas = d.instances(gid(1)).root as unknown as number; }, run: (d) => { d.undo(); },
    check: (d) => {
      const root = d.instances(gid(1)).root as unknown as number;
      if (root !== rootWas) return `the root row's id changed: ${rootWas} → ${root}`;
      return placementsOf5(d).size === 2 ? null : `after undo the shape is placed ${placementsOf5(d).size} times`;
    } },
  // 5. 试着摆出圈——被规矩拒，什么都没变
  { name: "5 a cycle 4 → 1", expect: "refused", calls: [{ name: "part.add", args: { owner: gid(4), part: { guid: pid(10), asset: gid(1) } } }] },
  // 6. 选中第一处摆放的几个面——选中的标记只落在那一处；换到第二处所在的层再问
  { name: "6 select one more face", calls: [{ name: "asset.setAttributeValues", args: { guid: gid(5), domain: "face", name: "select", rows: [4], values: [1] } }],
    check: (d) => { selWas = selectionPhoto(d, "SelectionMarks1"); return selWas.includes(String(ids5[0] ?? "")) || selWas !== "none" ? null : "no selection marks"; } },
  { name: "6 stand in the second placement", calls: [{ name: "asset.setPropertyValues", args: { guid: SCENE, at: ["view_layer"], ids: ["active_path"], values: [[pid(1), pid(2), pid(5)]] } }],
    check: (d) => { const now = selectionPhoto(d, "SelectionMarks1"); return now !== selWas ? null : `the selection marks did not move to the second placement: ${now}`; } },
  { name: "6 look from the other root (2), standing in the first placement", calls: [
    { name: "asset.setPropertyValues", args: { guid: SCENE, at: [], ids: ["root"], values: [{ ref: gid(2) }] } },
    { name: "asset.setPropertyValues", args: { guid: SCENE, at: ["view_layer"], ids: ["active_path"], values: [[pid(2), pid(3)]] } },
  ],
    check: (d) => {
      const two = selectionPhoto(d, "SelectionMarks2"), one = selectionPhoto(d, "SelectionMarks1");
      if (two === "none" || two === "[]") return `looking from root 2, root 2 has no selection marks: ${two}`;
      return one === "[]" ? null : `root 1 still has selection marks while the editor looks from root 2: ${one}`;
    } },
  // 8. 「55 补」查清的那条红：一笔里加一行再删掉 → 退回开头 → 照原参数再跑 = 行号一模一样（跑法对每一笔都做；这里专门造一笔加了又删的）
  { name: "8 add a row and delete it in one stroke", calls: [
    { name: "asset.addElements", args: { guid: gid(6), domain: "sample", count: 1, values: { k: [1] } } },
    { name: "asset.deleteElements", args: { guid: gid(6), domain: "sample", rows: [3] } },
    { name: "asset.addElements", args: { guid: gid(6), domain: "sample", count: 1, values: { k: [2] } } },
  ] },
  // 8（续）换参数重做上一步，四种出口：成了 / 一字不差 / 跑出来什么都没变 / 被拒。每一种之后样子和撤销、重做都对
  { name: "8 set k[0] = 11", before: (d) => { base8 = deepLook(d, false); }, calls: [setK(11)], check: (d) => { after8 = deepLook(d, false); return null; } },
  { name: "8 redo the last step with 12: done", run: (d) => { const before = deepLook(d, false); adjust([setK(12)])(d); base8 = before; },
    check: (d) => {
      if (got8 === null || got8 === "threw" || got8 === top8) return `redoing with new numbers should give a new step, gave ${J(got8)} ${threw8}`;
      const now = deepLook(d, false);
      if (now === after8) return "redoing with 12 left the 11";
      d.undo(); const back = deepLook(d, false); d.redo();
      if (back === base8) return "after redoing with 12, one undo went past the step (the history gained a step)";
      return deepLook(d, false) === now ? null : "undo then redo does not give the redone step back";
    } },
  { name: "8 redo it with the very same commands: nothing done", run: adjust([setK(12)]),
    check: (d) => (got8 !== top8 ? `the very same commands should give the same step back, gave ${J(got8)} (top was ${J(top8)}) ${threw8}` : deepLook(d) === base8 ? null : `the very same commands changed something: ${deepLook(d).length}`) },
  { name: "8 redo it with commands that change nothing: the step stays", run: adjust([setK(7)]),
    check: (d) => (got8 !== null ? `commands that change nothing should give null, gave ${J(got8)} ${threw8}` : deepLook(d) === base8 ? null : `commands that change nothing changed the document or its history: ${where(base8, deepLook(d))}`) },
  { name: "8 redo it with a command that throws: back as it was", run: adjust([{ name: "asset.setAttributeValues", args: { guid: gid(6), domain: "sample", name: "k", rows: [99], values: [1] } }]),
    check: (d) => (got8 !== "threw" ? `a command that throws should throw out of the redo, gave ${J(got8)}` : deepLook(d) === base8 ? null : `after the redo threw, the document or its history is not as it was: ${where(base8, deepLook(d))}`) },
  // 7. 一笔里追加、立记号、追加、倒回记号、再追加、发布一帧、取消——回到原样（连撤销历史）
  { name: "7 one stroke: add, mark, add, back to the mark, add, show a frame, cancel",
    run: (d) => {
      base7 = deepLook(d);
      d.beginGesture("attack 7");
      d.appendCommand(setK(31).name, setK(31).args);
      const m = d.insertMark();
      d.appendCommand(setK(32).name, setK(32).args);
      d.rollbackToMark(m);
      d.appendCommand(setK(33).name, setK(33).args);
      d.publishFrame();
      d.cancelGesture();
    },
    check: (d) => (deepLook(d) === base7 ? null : `after the cancel the document or its history is not as it was: ${where(base7, deepLook(d))}`) },
  // 9. 自由建模删一个点（留洞）、落定、再加一个点（填洞）、撤销两步——行和内容回到原样
  { name: "9 freeform: delete a point, leaving a hole", before: (d) => { base9 = deepLook(d, false); },
    calls: [{ name: "mesh.deleteElements", args: { guid: gid(5), points: [0] } }] },
  { name: "9 add a point (into the hole)", calls: [{ name: "asset.addElements", args: { guid: gid(5), domain: "point", count: 1, values: { position: [9, 9, 9] } } }] },
  { name: "9 undo twice: rows and content as before the delete", run: (d) => { d.undo(); d.undo(); },
    check: (d) => (deepLook(d, false) === base9 ? null : `two undos do not give back the rows and content from before the delete: ${where(base9, deepLook(d, false))}`) },
  // 9½（第六十刀，edited 2026-11-27 by Claude Opus 5.5）：删一个点 → 接在后面填洞（号变了、戳不变）→ 撤销 → 重做 → 再撤一次回到删之前。
  //   每一步之后公共底座照常拿留着的（切好的网格、能吸的样子……）和从头算的比，填洞这一族就盖到了
  { name: "9½ delete a point, then pack joined to it", run: (d) => { d.runGesture([{ name: "mesh.deleteElements", args: { guid: gid(5), points: [0] } }]); const r = d.runGesture([{ name: "asset.packRows", args: { guid: gid(5) } }], { label: "填洞", joinTopHistoryStep: true }); if (!Array.isArray(r)) throw new Error(`pack refused: ${r.refused}`); },
    check: (d) => { for (const dm of d.reader.domains(gid(5))) if (d.reader.table(gid(5), dm)!.dead) return `the pack left dead rows in ${dm}`; return null; } },
  { name: "9½ undo the delete and the pack together", run: (d) => { d.undo(); } },
  { name: "9½ redo them", run: (d) => { d.redo(); } },
  { name: "9½ undo again: as before the delete", run: (d) => { d.undo(); },
    check: (d) => (deepLook(d, false) === base9 ? null : `undoing the delete + pack does not give back the rows and content: ${where(base9, deepLook(d, false))}`) },
  // 11. 进到第二层，问吸附的世界；把这一层删掉再问——交「没有」
  { name: "11 ask the snap world in the second layer", run: () => {}, check: (d) => (world11(d) >= 0 ? null : "the snap world does not find the second layer it stands in") },
  { name: "11 delete that layer, ask again: none", calls: [{ name: "part.delete", args: { owner: gid(3), parts: [pid(3)] } }],
    check: (d) => { const k = world11(d); return k === -1 ? null : `after the layer was deleted the snap world still finds it (at ${k})`; } },
  { name: "12 keep the document for saving and rebuilding", run: (d) => { last = d; } },
  // 10. 掺坏参数的命令（坏的数、不活的行、不在的东西）——被拒，没变
  { name: "10 a number out of range", expect: "refused", calls: [{ name: "asset.setAttributeValues", args: { guid: gid(6), domain: "sample", name: "k", rows: [0], values: [2147483648] } }] },
  { name: "10 a row that is not alive", expect: "refused", calls: [{ name: "asset.setAttributeValues", args: { guid: gid(6), domain: "sample", name: "k", rows: [99], values: [1] } }] },
  // 命令自己做不成的（不在的东西、不在的部件、参数的样子不对）照合同不抛、说一句带代号的话、什么都没变（第四十九到五十一刀）
  { name: "10 a thing that is not there", expect: { said: "assetNotFound" }, calls: [prop(9, 1, "display", { hidden: true })] },
  { name: "10 a part that is not there", expect: { said: "partNotInOwner" }, calls: [prop(1, 9, "display", { hidden: true })] },
  { name: "10 an argument of the wrong shape", expect: { said: "badArgs" }, calls: [{ name: "part.add", args: { owner: gid(4), part: { guid: pid(10), asset: { ref: gid(1) } } } }] },
];

describe("第五十六刀：对抗性的场景（写死的场景 + 攻击清单，不随机）", () => {
  it("每一条照剧本走；通用检查、退回再跑一样、每条自己的查法都过；名单上每一行这一趟里变过", () => {
    const seen = new Map<string, Set<string>>();
    const track: ScriptStep = { name: "photos", run: () => {} };
    let doc: Document | null = null;
    const script = [...ATTACKS].flatMap((s): ScriptStep[] => [{ ...s, check: (d) => { doc = d; for (const p of d.derived.photos()) { let v = seen.get(p.name); if (!v) seen.set(p.name, (v = new Set())); v.add(J(p.snapshot)); } return s.check?.(d) ?? null; } }]);
    void track;
    walkDocument({ make: maker, seeds: [56], steps: 0, opening: OPENING, script, roundTripEvery: 4 });
    eq(doc !== null, true, "ran");
    const still = [...seen].filter(([, v]) => v.size < 2).map(([k, v]) => `${k} ${[...v][0]?.slice(0, 80)}`);
    eq(still.join("\n"), "", "rows on the list that never changed during the run");
  });
  // 第 12 条挪成待办（2026-11-27 报统筹）：存盘时就拒了 gid 6「type definitions does not carry content but it has a blob」（lib/catsup-file/file.ts:117，什么都没写）——
  //   开场第 3 笔对 definitions 类型的 gid 6 跑了 asset.setBlob，活的 document 收下了，存盘那一头不收 = 活的文档里做得出来、存不出去。统筹记进欠账页、归第五十八刀；定了把下面这条换回 it。
  // 第 62 刀：统筹定「存了再开、重开从头建一样」放进这一条；换成 it 试过，照旧红在上面那一处（gid 6 带着 blob，存盘拒收），所以还是待办，查法先写进去
  todo("第 12 条：存了再开一样；重开的那一份名单上每一行（含derivedEditTime 列那一行）存着的 = 从头建；名单上每一行从头来过一样、旧的 instance id 全死（等：setBlob 收下、存盘拒收对不上那一处）");
  const attack12 = async () => {
    const d = last!;
    eq(d !== null, true, "the walk kept its document");
    const files = new Map(await d.file.freeze({ full: true }).files());
    const door = await inspectDocument(memoryFiles(files), { sources: { mintEtag: () => "r", now: () => "r" }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true });
    eq(door.blocking.length + door.droppable.length, 0, "opening the saved file raises nothing");
    const e = door.open();
    eq(look(e), look(d), "saved then opened = the same");
    // 第 62 刀：重开时derivedEditTime 列（三圈）是从头建的；重开的那一份名单上每一行存着的 = 从头建，derivedEditTime 列那一行和存之前那一份逐字一样
    for (const p of e.derived.photos()) eq(p.error === null && J(p.snapshot) === J(p.scratch), true, `reopened, row ${p.name}: what it keeps = from scratch`);
    const det = (x: Document) => J(x.derived.photos().find((p) => p.name === "derivedEditTime:definitions")?.snapshot ?? "none");
    eq(det(e), det(d), "the derivedEditTime columns rebuilt at reopening = the ones kept before saving");
    // 名单从头来过：测试自己另开一份名单（document 不交 rebuild），两个根的表各记下活着的 id，全部重来
    const list = new DerivedList(), tables = new InstanceTables({ reader: e.reader, cursor: (w) => e.cursor(w), derived: list });
    const ts = [gid(1), gid(2)].map((g) => tables.of(g));
    const alive = (t: (typeof ts)[number]) => { const c = t.columns(), out: number[] = []; for (let s = 0; s < c.size; s++) if (c.alive[s]) out.push(c.id(s) as unknown as number); return out; };
    const was = ts.map(alive), photosBefore = J(list.photos().map((p) => [p.name, p.snapshot]));
    const errs = list.rebuildAll().filter((r) => r.error !== null);
    eq(errs.length, 0, "every row rebuilds without throwing");
    eq(J(list.photos().map((p) => [p.name, p.snapshot])), photosBefore, "every row rebuilt from scratch = the same");
    for (const p of list.photos()) eq(p.error === null && J(p.snapshot) === J(p.scratch), true, `row ${p.name}: what it keeps = from scratch`);
    ts.forEach((t, k) => { const kept = was[k].filter((id) => t.alive(id as never)); eq(kept.length, 0, `old ids that lived through the rebuild (root ${k + 1})`); });
  };
  void attack12;
});
