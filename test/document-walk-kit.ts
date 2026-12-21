// test/document-walk-kit.ts —— 公共的对拍底座（大刀第二十二刀第 3 节；施工单 ai-docs/20261121-big-knife-workorder.md「第二十二刀」和「补」第 5 件）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 3 段）。以后每一刀都用它。只经 document 的口。
// edited 2026-11-26 by Claude Opus 5.5（大刀第三十六刀）：拾取那一道旁边多一道吸附（test/snap-check.ts snapCheck：两套吸附各问「正对一个看得见的点」「正对一个三角形的中心」）。
// edited 2026-11-27 by Claude Opus 5.5（第五十六刀）：opening / script = 照剧本走（对抗性的场景）；每一笔跑、退回开头、照原参数再跑要连行号一样。
// edited 2026-11-26 by Claude Opus 5.5（大刀第三十五刀）：多两种动作「选」（点 / 边 / 面表的 select 列）和「现在在哪一层」（编辑器场景的 view_layer）；document.part.set_property 九成挑真有的部件，盖 transform / display.hidden / display.layer / edit.locked / color，挑到几次记在 SET_PROPERTY_SEEN。
// 收一个造文档的函数（底座递进去它自己的一张登记单，造的人照自己要的登记单再加上它）、几组种子、每组几下；可以再收几种额外的动作。
// 随机做：手势的八个口和 runGesture、重新打开最上面那一条（第二十四刀）（命令从清单里有的命令随机挑，参数有对的也有乱写的）、撤销、重做、存一次再确认（或者不要）。
// 乱写的有：指着不在的东西；摆出圈；同一张清单里重号；非数；参数的 schema不对；一条写了一半就抛的命令（底座自己那张登记单登记的 walkKit.halfWrite）。
// 每一下之后查三样：① 名单上每张表两张照片逐字一样、拍的时候没抛；② 没有手势开着时 checkRules() 是空的（手势里的样子可以暂时摆出圈，
//   规矩是落定前才查；施工单「补」第 6 件）；③ 没有手势开着时（隔几下查一次）撤到头 = 开头的样子，
//   再重做回来（撤了几步就重做几步）= 刚才的样子。
// 比照片在发布之后（补第 5 件）：有手势开着就先 publishFrame()，听发布的表才跟得上。
// 新表一上名单就自动被这套查到。哪一下不对 = 抛，错里写着种子、第几下、做的是什么、哪张表。
// 显示那一道的账（大刀第三十三刀，Claude Opus 5.5，Catsup小弟；大刀第四十五刀改）：gid(1)、gid(2) 两个根各一个一直跟着账走的假引擎（test/source-mirror.ts），
//   它手里的那一份登记进名单（Engine1Held / Engine2Held，listEngineHeld），在 ① 照片里和从头问显示那一层的比；这里只剩手势关着时查 placementOf(pathOf(第 i 个)) 回到第 i 个。
// 拾取那一道（大刀第三十四刀，Claude Opus 5.5，Catsup小弟）：每一下之后，从显示那一层交的几何里随机挑一个摆放的一个三角形（= 那张面上的一处），
//   从它的中心沿法线退出去 1 米、朝中心看，pickAt 只拾面时必须交回一张面，点中的地方离眼睛不比那个中心远。见 pickCheck。
// 四样解释的对照（小刀「四样解释各挂一处对照」，Claude Opus 5.5，Catsup小弟）：每一下之后，eachRefIn / partsOf / effectiveProperty / walk 各和
//   test/naive-explanations.ts 里照契约页的话写的笨办法比一次。见 explainCheck。
// 掺坏数（写紧一刀之后补的红线，统筹 2026-11-26；Claude Opus 5.5，Catsup小弟）：偶尔往一条正式命令的参数里掺一个坏数——见 badNumbers。
import { handOf } from "./step-hand.ts";
import { finalTriMeshOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import { finalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { defineChecked, type CheckedSpec } from "./checked-command-kit.ts";
import { fileOf } from "./document-file-kit.ts";
import type { Call, CommandComment, Json } from "../src/document-model/undo/index.ts";
import type { ApiCall, ApiCommandMap } from "../src/systems/api/registry.ts";
import type { PlacementArg, RouteArg, TransformArg } from "../src/systems/api/transform-schema.ts";
import type { AssetDoc } from "../src/document-model/asset-workpiece/index.ts";
import type { Document, OpenTables, Registration } from "../src/document-model/document/index.ts";
import { APIRegistry, DOCUMENT_MODEL_API, type ApiDocument, type ApiModule } from "../src/systems/api/index.ts";   // 部件引擎工单第 3 刀：系统层的命令经 APIRegistry 走
import { FREEFORM as FREEFORM_FOR_API } from "../src/freeform/index.ts";
import { PARTS_API } from "../src/systems/parts/index.ts";
import { MODIFIERS_API, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { UV_API } from "../src/systems/uv/index.ts";
import { AUTO_UV_API } from "../src/systems/auto-uv/index.ts";
import { ASSET_API, cleanableOrphans } from "../src/systems/assets/index.ts";
import { SELECTION_API } from "../src/systems/selection-broadcasting/index.ts";   // 部件引擎工单第 5 刀：对 Selection 的四条指令
import { AssetSceneSource, listEngineHeld } from "../src/workpiece-view/scene-source.ts";
import { selectionMarksOf } from "../src/derived-data/selection-marks/index.ts";
import { derivedAttributesOf, geometryBoundsOf } from "../src/derived-data/of-document.ts";
import { openResourceManagement } from "../src/systems/resource-management/index.ts";
import { replacePartsCalls, selectionAt, selectionView, wholeLayerCalls } from "../src/systems/select/index.ts";
import type { PoolGeometry } from "../src/minccino/contract/scene-source.ts";
import { SourceMirror } from "./source-mirror.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { pickAt } from "../src/systems/pick/index.ts";
import { snapCheck } from "./snap-check.ts";
import { openSnapCache, type SnapCache } from "../src/systems/snap/cache.ts";
import { explainCheck } from "./naive-explanations.ts";
import { OccurrenceTables, partsOf, type OccurrenceCursor, type OccurrenceId, type Occurrences } from "../src/document-model/expansion/index.ts";
import { DerivedDataSubscribers } from "../src/derived-data/subscribers.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { NEW_MESH_REGISTRATION, emptyMeshCalls } from "./mesh-def-kit.ts";   // 上岸表第 99 件：定义出生时就写好几何类型；mesh 的定义建的那一步带着真相六列

export interface WalkAction { readonly name: string; run(d: Document, rnd: () => number): void }
export interface WalkOptions {
  /** 造一份文档。extra = 底座自己的登记单（写了一半就抛的那条命令），造的人要把它加进 registrations。 */
  readonly make: (extra: readonly Registration[]) => Document;
  readonly seeds: readonly number[];
  readonly steps: number;
  /** 额外的动作，和底座自己的混在一起随机挑。 */
  readonly actions?: readonly WalkAction[];
  /** 额外的命令（第二十三刀第 3 节）：底座自己的 appendCommand / modifyPreviousCommand / runGesture 每要一条命令，一半从这里取（照文档现在的样子挑）。 */
  readonly calls?: (d: Document, rnd: () => number) => Call;
  /** 撤到头再重做到底：隔几下查一次（默认 10）。 */
  readonly roundTripEvery?: number;
  /** 第五十六刀：开头那几笔（每个是一次 runGesture）；不给 = 底座自己那一组（1 摆 2、2 摆 3、3 / 4 空的）。 */
  readonly opening?: readonly (readonly Call[])[];
  /** 第五十六刀：照剧本走（不随机挑动作、不掺坏数）；给了 steps 不看，一条一下。每一下之后照样跑底座的通用检查，再跑这一条自己的 check。 */
  readonly script?: readonly ScriptStep[];
}
/** 剧本里的一下（第五十六刀，攻击清单的一条或一条里的一步）。calls = 一笔：开手势、逐条追加、退回开头、照原参数再追加一遍
 *  （交回的值和样子连行号要逐字一样 = 读的人看不见的状态抓得住）、落定。拒了（追加抛、落定被规矩拒）= 落定的东西和撤销历史一格不变。
 *  run = 不是一笔的（撤销、重做、开着手势做几下）。 */
export interface ScriptStep {
  readonly name: string;
  readonly calls?: readonly Call[] | ((d: Document) => readonly Call[]);
  readonly run?: (d: Document) => void;
  /** 动手之前现记点东西（id 之类：底座隔几下撤到头再重做，重做回来的行是新生的，所以要在这一下之前现记）。 */
  readonly before?: (d: Document) => void;
  /** 默认 "ok"。said = 命令做不成照合同不抛、说一句带这个代号的话（第四十九到五十一刀），落定之后什么都没变（连撤销历史）。 */
  readonly expect?: "ok" | "refused" | { readonly said: string };
  /** 这一条专门要查的；不对 = 说明。 */
  readonly check?: (d: Document) => string | null;
}
export interface WalkReport { readonly steps: number; readonly threw: number; readonly done: Readonly<Record<string, number>> }

export const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
export const pid = (n: number): string => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
const J = (v: unknown) => JSON.stringify(v);
const rng = (seed: number): (() => number) => seededRandom(seed >>> 0 || 1);   // 随机数只有一个来源（src/utilities/exact-math/random.ts）；种子 0 当 1（同改之前）

/** 底座自己的那一组开头（一笔）：1 摆 2、2 摆 3、3 / 4 是空的 mesh、7 是一张贴图（上岸表第 117 件：字节的命令有地方落）。要在它后面接着加东西的测试拿它拼自己的 opening。 */
export const defaultOpening = (): Call[] => [...[1, 2].map((k): Call => ({ name: "document.asset.add", args: { asset: gid(k), type: "definitions", properties: { geometry_type: { value: "empty" }, parts: { items: [{ guid: pid(k), asset: { ref: gid(k + 1) } }] } } } })), ...emptyMeshCalls(gid(3), { name: { value: "leaf3" } }), ...emptyMeshCalls(gid(4), { name: { value: "leaf4" } }),
  { name: "document.asset.add", args: { asset: gid(7), type: "images", properties: { name: { value: "walk texture" } } } }];
/** 底座自己的登记单：一条写了一半就抛的命令（先加一样东西，再抛）。 */
const KIT_REG: Registration = {
  name: "walk-kit",
  commands: (reg) => defineChecked(reg, {
    name: "walk_kit.half_write", tier: "low", doc: "Test only: adds an asset, then throws halfway.",
    params: { guid: { schema: { kind: "guid" }, doc: "The new asset's guid." } },
    run(w, p, a) { w.add(p, a.guid as string, "definitions", { name: { value: "half" } }); throw new Error("walkKit.halfWrite: thrown halfway on purpose"); },
  }),
};
export const WALK_KIT_REGISTRATION: Registration = Object.freeze(KIT_REG);

/** 大刀第三十五刀：document.part.set_property 盖在哪几样属性上、各挑到几次（报「碰到没有」用；落没落得下来看 NAIVE_SEEN 的 walk: a transform / hidden / locked / layer）。 */
export const SET_PROPERTY_SEEN: Record<string, number> = {};
/** 第五十刀：换参数重做上一步走了哪几种（same = 一字不差交回原来的号；nothing = 跑出来没变；threw = 中间抛了；replaced = 顶替）。 */
/** 命令说了一句、一格没写 = 拒（CommandCanceled 被登记那一层接住时说的代号）：登记那一层查样子的 badArgs + 命令自己查出来的情况（代号统筹 11-26 定，暂定）。 */
export const CANCEL_CODES: ReadonlySet<string> = new Set(["badArgs", "assetNotFound", "rowNotAlive", "tooFewElements", "axesNotIndependent", "partAlreadyInOwner", "partNotInOwner", "targetIsCurrentOwner", "guidAlreadyUsed", "partsPlaceDifferentAssets", "partsUnreadable", "transformUnreadable", "cannotKeepPlace", "wouldLoop", "destNotThisGeometry", "columnMismatch", "needChildGuids"]);
export const ADJUST_SEEN = { nothing: 0, threw: 0, replaced: 0, redoEndBusy: 0 };   // redoEndBusy = 做的时候重做那一头还有别的步
let adjustExtra = 0;
/** document.part.set_property：九成挑文档里真有的部件（owner + 它的一项），盖 color / transform / hidden / layer / locked / select_locked 之一；值多半是对的样子，少数乱写。
 *  property 的值是字典（2026-12-04 夜）：对的样子 = { value: … }（transform 本来就是字典）；乱写的两种 = 不是字典（命令拒：badArgs）、是字典可是里面认不出（落得下来，读的人当没写）。 */
function setPropertyCall(rnd: () => number, d: Document | undefined, G: () => string, Pd: () => string, v: () => Json): Call {
  const real: [string, string][] = [];
  if (d) for (const g of d.reader.guids()) { const ps = partsOf(d.reader, g); if (ps !== "unreadable") for (const p of ps) real.push([g, p.guid]); }
  const [owner, part] = real.length && rnd() < 0.9 ? real[Math.floor(rnd() * real.length)] : [G(), Pd()];
  const bad = rnd() < 0.15, num = () => Math.round((rnd() * 4 - 2) * 4) / 4;
  const kinds: [string, string, () => Json][] = [
    ["color", "color", () => (rnd() < 0.85 ? { value: v() } : v())],
    ["transform", "transform", () => bad ? pick3<Json>(rnd, [{ position: [1, 2] }, { rotation: { axis: [0, 0, 1] } }, "x"]) : ({ position: [num(), num(), num()], ...(rnd() < 0.5 ? { rotation: { axis: [0, 0, 1], angle: Math.round(rnd() * 8) * 45 } } : {}), ...(rnd() < 0.3 ? { scale: [2, 1, 1] } : {}) } as Json)],
    ["hidden", "hidden", () => bad ? pick3<Json>(rnd, ["yes", { value: "yes" }]) : { value: rnd() < 0.7 }],
    ["layer", "layer", () => bad ? pick3<Json>(rnd, [G(), { value: G() }, { ref: G() }]) : { value: { ref: G() } }],
    ["locked", "locked", () => bad ? pick3<Json>(rnd, [1, { value: 1 }]) : { value: rnd() < 0.7 }],
    ["select_locked", "select_locked", () => bad ? pick3<Json>(rnd, [1, { value: 1 }]) : { value: rnd() < 0.7 }],
  ];
  const [label, name, value] = kinds[Math.floor(rnd() * kinds.length)];
  SET_PROPERTY_SEEN[label] = (SET_PROPERTY_SEEN[label] ?? 0) + 1;
  return { name: "document.part.set_property", args: { owner, parts: [part], property: name, value: value() } };
}
const pick3 = <T>(rnd: () => number, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
/** 第五十二刀：一张实例化物体的表和它的一本账。 */
interface Ledger { readonly t: Occurrences; readonly cur: OccurrenceCursor; alive: Map<OccurrenceId, Who>; root: OccurrenceId; rootWasGone?: boolean; order?: Map<string, readonly OccurrenceId[]> }
/** 一行一辈子不变的三样（统筹 11-26 的不变量）：摆的是谁、父亲、哪个部件。 */
interface Who { readonly asset: string; readonly parent: OccurrenceId | null; readonly part: string | null }
function aliveIds(t: Occurrences): Map<OccurrenceId, Who> {
  const c = t.columns(), out = new Map<OccurrenceId, Who>();
  for (let s = 0; s < c.size; s++) if (c.alive[s]) { const id = c.id(s); out.set(id, { asset: t.asset(id), parent: t.parent(id), part: t.part(id) }); }
  return out;
}
/** 对一次账（取掉）：上次活着的 + 生 − 死 = 现在活着的；生 / 列变了的都活；死的都不活；根那一行的 id 不变；
 *  两次都活着的 id 摆的是谁 / 父亲 / 部件没变；diedAsset 和上一次记下的那一行摆的是谁对得上（统筹 11-26）。null = 重新数。对得上 = null。 */
function checkLedger(l: Ledger): string | null {
  const ch = l.cur.take(), now = aliveIds(l.t), name = `instances of ${l.t.asset(l.t.root)}`;
  if (l.t.root !== l.root) return `${name}: the root row changed its id (${l.root} → ${l.t.root}) without a rebuild`;
  if (ch === null) { l.alive = now; l.order = undefined; return readsCheck(l, now, []); }
  for (const id of [...ch.born, ...ch.changed]) if (!l.t.alive(id)) return `${name}: ${id} is in born/changed but not alive`;
  for (const id of ch.died) if (l.t.alive(id)) return `${name}: ${id} is in died but still alive`;
  if (ch.diedAsset.length !== ch.died.length) return `${name}: diedAsset has ${ch.diedAsset.length} entries for ${ch.died.length} died`;
  for (let k = 0; k < ch.died.length; k++) { const w = l.alive.get(ch.died[k]); if (w && w.asset !== ch.diedAsset[k]) return `${name}: ${ch.died[k]} died placing ${ch.diedAsset[k]} but it was placing ${w.asset}`; }
  for (const [id, w] of now) { const v = l.alive.get(id); if (v && (v.asset !== w.asset || v.parent !== w.parent || v.part !== w.part)) return `${name}: ${id} stayed alive but its asset / parent / part changed (${JSON.stringify(v)} → ${JSON.stringify(w)})`; }
  const want = new Set(l.alive.keys());
  for (const id of ch.born) { if (want.has(id)) return `${name}: ${id} was born but was already alive`; want.add(id); }
  for (const id of ch.died) { if (!want.has(id)) return `${name}: ${id} died but was not alive`; want.delete(id); }
  const a = [...want].sort((x, y) => x - y).join(","), b = [...now.keys()].sort((x, y) => x - y).join(",");
  if (a !== b) return `${name}: alive before + born − died = [${a}] but alive now = [${b}]`;
  l.alive = now;
  return readsCheck(l, now, ch.died);
}
/** 第五十四刀：instancesOf / matricesInto 和笨办法比。笨办法 = 整张表扫一遍（aliveIds），挑出摆这样东西的活行；矩阵 = 一个一个 matrix(id)。
 *  先后：两次都活着的两行，先后不变（l.order 记上一次交的）。dead = 刚死的 id：放进 matricesInto 要抛、out 一格不动。 */
function readsCheck(l: Ledger, now: Map<OccurrenceId, Who>, dead: readonly OccurrenceId[]): string | null {
  const name = `instances of ${l.t.asset(l.t.root)}`, by = new Map<string, OccurrenceId[]>(), prev = l.order ?? new Map<string, readonly OccurrenceId[]>(), next = new Map<string, readonly OccurrenceId[]>();
  for (const [id, w] of now) { let xs = by.get(w.asset); if (!xs) by.set(w.asset, (xs = [])); xs.push(id); }
  for (const g of [...prev.keys()]) if (!by.has(g)) by.set(g, []);
  for (const [g, naive] of by) {
    const got = l.t.occurrencesOf(g);
    if ([...got].sort((x, y) => x - y).join(",") !== [...naive].sort((x, y) => x - y).join(",")) return `${name}: instancesOf(${g}) = [${got.join(",")}] but scanning the table gives [${naive.join(",")}]`;
    const was = prev.get(g);
    if (was) { const at = new Map(was.map((id, k) => [id, k])); let last = -1; for (const id of got) { const k = at.get(id); if (k === undefined) continue; if (k < last) return `${name}: instancesOf(${g}) reordered two rows that stayed alive ([${was.join(",")}] → [${got.join(",")}])`; last = k; } }
    if (got.length) next.set(g, got);
    const out = new Float64Array(12 * got.length);
    l.t.matricesInto(got, out);
    for (let k = 0; k < got.length; k++) { const m = l.t.matrix(got[k]); for (let j = 0; j < 12; j++) if (!Object.is(out[12 * k + j], m[j])) return `${name}: matricesInto row ${k} (${got[k]}) differs from matrix() at ${j}`; }
    if (dead.length && got.length) {
      const o2 = new Float64Array(12 * (got.length + 1)).fill(7);
      let threw = false;
      try { l.t.matricesInto([...got, dead[0]], o2); } catch { threw = true; }
      if (!threw) return `${name}: matricesInto with a dead id (${dead[0]}) did not throw`;
      if (o2.some((v) => v !== 7)) return `${name}: matricesInto threw on a dead id but wrote into out`;
    }
  }
  l.order = next;
  return null;
}
/** 第五十二刀：写在定义自己身上的摆放 / 藏 / 锁 / 层（八成挑一个正被摆着的定义）。 */
function ownPropertyCall(rnd: () => number, d: Document): Call {
  const placed: string[] = [];
  for (const g of d.reader.guids()) { const ps = partsOf(d.reader, g); if (ps !== "unreadable") for (const p of ps) placed.push(p.asset.ref); }
  const guid = placed.length && rnd() < 0.8 ? placed[Math.floor(rnd() * placed.length)] : gid(1 + Math.floor(rnd() * 6));
  const num = () => Math.round((rnd() * 4 - 2) * 4) / 4;
  const kinds: [string, () => Json][] = [
    ["transform", () => ({ position: [num(), num(), num()], ...(rnd() < 0.5 ? { rotation: { axis: [0, 0, 1], angle: Math.round(rnd() * 8) * 45 } } : {}) })],
    ["hidden", () => ({ value: rnd() < 0.7 })],
    ["layer", () => ({ value: { ref: gid(1 + Math.floor(rnd() * 6)) } }) as Json],
    ["locked", () => ({ value: rnd() < 0.7 })],
    ["select_locked", () => ({ value: rnd() < 0.7 })],
  ];
  const [name, value] = kinds[Math.floor(rnd() * kinds.length)];
  return { name: "document.asset.set_property_values", args: { asset: guid, at: [], ids: [name], values: [value()] } };
}
export const SCENE = gid(0x5c);
const SEL_DOMAINS = ["point", "edge", "face"] as const;
/** 大刀第三十五刀「选」：挑一张有行的点 / 边 / 面表，没有 select 列先加（可以空着、都空着 = 都没选），再选几行（写 1）、取消几行（空着）；
 *  少数写到死行 / 越界（该抛）。「没选」只有空着这一种写法（统筹 11-26 审第四十刀地基 A）。 */
function selectCalls(d: Document, r: () => number): Call[] {
  const cands: [string, string, number][] = [];
  for (const g of d.reader.guids()) for (const dom of SEL_DOMAINS) { const t = d.reader.table(g, dom); if (t && t.end > 0) cands.push([g, dom, t.end]); }
  if (!cands.length) return [];
  const [g, dom, end] = cands[Math.floor(r() * cands.length)], t = d.reader.table(g, dom)!, out: Call[] = [];
  if (!t.columns().some((c) => c.name === "selected")) out.push({ name: "document.asset.add_attribute", args: { asset: g, domain: dom, spec: { name: "selected", type: "bool", inheritance: { merge: "any", grown: "default_value", differ: "quiet" } } } });
  const alive: number[] = []; for (let i = 0; i < end; i++) if (t.alive(i)) alive.push(i);
  const rows = r() < 0.1 ? [end + 3] : alive.filter(() => r() < 0.4), on = rows.filter(() => r() < 0.7), off = rows.filter((x) => !on.includes(x));
  if (on.length) out.push({ name: "document.asset.set_attribute_values", args: { asset: g, domain: dom, attribute: "selected", indices: on, values: on.map(() => 1) } });
  if (off.length) out.push({ name: "document.asset.set_attribute_values", args: { asset: g, domain: dom, attribute: "selected", indices: off, values: off.map(() => 0) } });
  if (r() < 0.05) out.push({ name: "document.asset.delete_attribute", args: { asset: g, domain: dom, attribute: "selected" } });   // 拿掉 = 都没选
  return out;
}
/** 大刀第三十五刀：没有编辑器场景先加一个（根 = 1），再写 view_layer 的一格：路径多半是真部件拼的，少数乱写。
 *  「现在在哪一层」不在 view_layer 里了（上岸表第 125 件：住工作台的视图）；乱走里问选中的标记时每一步另抽一条路递进去（下面 ① 之前的 ap）。 */
function viewLayerCalls(d: Document, r: () => number): Call[] {
  const path = (): Json => { const n = Math.floor(r() * 3), out: string[] = []; for (let k = 0; k < n; k++) out.push(pid(1 + Math.floor(r() * 5))); return out; };
  if (!d.reader.has(SCENE) || r() < 0.03) return [{ name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: gid(1 + Math.floor(r() * 2)) } }, view_layer: { selected: [], active: null } } } }];
  const k = Math.floor(r() * 4);
  const [id, value]: [string, Json] = k === 0 ? ["selected", [path()]] : k === 1 ? ["selected", [path(), path()].slice(0, Math.floor(r() * 3))] : k === 2 ? ["active", r() < 0.5 ? null : path()] : ["selected", "nonsense"];
  return [{ name: "document.asset.set_property_values", args: { asset: SCENE, at: ["view_layer"], ids: [id], values: [value] } }];
}
const runCalls = (x: Document, cs: readonly Call[]): void => { if (!cs.length) return; if (x.gestureOpen) for (const c of cs) appendAny(x, c); else runAny(x, cs); };

/** 一条随机的命令：对的、乱写的都有。 */
function baseCommand(rnd: () => number, d?: Document): Call {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const G = () => gid(1 + Math.floor(rnd() * 6)), NOBODY = gid(0x99), Pd = () => pid(1 + Math.floor(rnd() * 5));
  const item = (): Json => ({ guid: Pd(), asset: { ref: rnd() < 0.85 ? G() : NOBODY } });
  const list = (): Json[] => { const n = Math.floor(rnd() * 3); const out: Json[] = []; for (let i = 0; i < n; i++) out.push(item()); return out; };
  const v = (): Json => pick<Json>([1, 2, "a", null, [1, 2], { k: 1 }]);
  switch (Math.floor(rnd() * 28)) {
    case 0: case 1: case 24: case 25: {
      // 上岸表第 99 件：新的定义出生时带几何类型——三成是 mesh（测试命令一步建好六列）；别的多半 empty，少数不写、乱写（= unknown_type，它的表写不了）
      const kind = rnd();
      if (kind < 0.3) return { name: "testkit.new_mesh", args: { guid: G() } };
      const gt: Record<string, Json> = kind < 0.85 ? { geometry_type: { value: "empty" } } : kind < 0.93 ? {} : { geometry_type: { value: "nonsense" } };
      return { name: "document.asset.add", args: { asset: G(), type: rnd() < 0.8 ? "definitions" : pick(["materials", "nonsense-type"]), properties: rnd() < 0.6 ? { ...gt, parts: { items: list() }, name: { value: "n" } } : { ...gt, name: rnd() < 0.9 ? { value: "m" } : "not a dictionary" } } };   // 少数：值不是字典 = 写的面拒
    }
    case 26: case 27: return { name: "document.part.add", args: { owner: G(), entry: { guid: Pd(), asset: G() } } };
    case 2: return { name: "document.asset.copy", args: { from: G(), new_asset: G() } };
    case 3: { const g = G(); return { name: "document.asset.delete", args: { assets: rnd() < 0.15 ? [g, g] : [g] } }; }                       // 重号
    case 4: return { name: "document.asset.set_property_values", args: { asset: G(), at: [], ids: ["name"], values: [rnd() < 0.8 ? { value: v() } : v()] } };   // 少数：值不是字典 = 写的面拒
    case 5: { const L: Json[] = rnd() < 0.3 ? [item(), { guid: pid(1), asset: { ref: G() } }, { guid: pid(1), asset: { ref: G() } }] : list();   // 同一张清单里重号
      return { name: "document.asset.set_property_values", args: { asset: G(), at: [], ids: ["parts"], values: [rnd() < 0.9 ? { items: L } : L] } }; }   // 少数：清单直接当 parts 的值（不是字典）= 写的面拒
    case 6: return { name: "document.asset.set_property_values", args: { asset: G(), at: ["parts", "items"], by: "guid", ids: [Pd()], sub: ["asset", "ref"], value: G() } };   // 摆出圈也从这里来
    case 7: return { name: "document.asset.delete_property_values", args: rnd() < 0.5 ? { asset: G(), at: [], ids: ["name"] } : { asset: G(), at: ["parts", "items"], by: "guid", ids: [Pd()] } };
    case 8: return { name: "document.asset.insert_property_items", args: { asset: G(), at: ["parts", "items"], by: "guid", items: [item()], ...(rnd() < 0.3 ? { before: Pd() } : {}) } };
    case 9: return { name: "document.asset.remap_users", args: { map: { [G()]: G() } } };
    case 10: return { name: "document.asset.shallow_copy", args: { pairs: [[G(), G()]] } };
    case 11: case 12: return { name: "document.part.add", args: { owner: G(), entry: { guid: Pd(), asset: rnd() < 0.9 ? G() : NOBODY }, ...(rnd() < 0.3 ? { before: Pd() } : {}) } };
    case 13: return { name: "document.part.delete", args: { owner: G(), parts: [Pd()] } };
    case 14: return { name: "document.part.add", args: { owner: G(), entry: { guid: Pd(), asset: G() } } };   // 原来是 part.makeUnique：2026-12-05 搬进部件引擎，经 APIRegistry 走（partEngine 那个动作）
    case 15: return { name: "document.part.reorder", args: { owner: G(), part: Pd(), ...(rnd() < 0.5 ? { before: Pd() } : {}) } };
    case 16: return { name: "document.part.revert_property_override", args: { owner: G(), parts: [Pd()], property: "color" } };
    case 17: return { name: "document.part.set_asset", args: { owner: G(), parts: [Pd()], asset: G() } };            // 摆出圈
    case 18: return { name: "document.part.set_owner", args: { owner: G(), part: Pd(), new_owner: G() } };
    case 19: return setPropertyCall(rnd, d, G, Pd, v);
    case 20: return { name: "document.asset.set_property_values", args: { asset: G(), at: [], ids: ["name"], values: [{ value: NaN as unknown as Json }] } };   // 非数
    case 21: return pick<Call>([                                                                                                    // 参数的 schema不对
      { name: "document.asset.add", args: 42 as unknown as Json },
      { name: "document.part.add", args: { owner: G(), entry: "not a part" } },
      { name: "document.asset.delete", args: { assets: "x" } },
      { name: "document.asset.set_property_values", args: { asset: G(), at: [], ids: ["name"] } },
      { name: "no.suchCommand", args: {} },
    ]);
    case 22: return { name: "walk_kit.half_write", args: { guid: G() } };                                     // 写了一半就抛
    default: return { name: "document.asset.set_property_values", args: { asset: G(), at: [], ids: ["parts"], values: [{ items: [{ guid: pid(7), asset: { ref: G() } }] }] } };
  }
}

/** 文档的样子：经读的面倒出全部东西（含戳和表的种类）。 */
export function look(d: Pick<Document, "reader">): string {
  const r = d.reader;
  return J([...r.guids()].sort().map((g) => [g, (r.find(g, []) as AssetDoc | undefined), r.domains(g)]));
}

/** 比 look 更细的样子：再加上每张表的每一格（含哪几行活着、哪几格有）、每样东西的字节、手势（开着没、跑了几条命令）、能不能撤销 / 重做。 */
/** withHistory = false（第四十九刀）：只看数据，不看手势的命令清单、能不能撤 / 重做。 */
export function deepLook(d: Document, withHistory = true): string {
  const r = d.reader, out: unknown[] = withHistory ? [look(d), d.gestureOpen, d.gestureOpen ? handOf(d).insertMark() : null, d.canUndo(), d.canRedo()] : [look(d), d.gestureOpen];
  for (const g of [...r.guids()].sort()) {
    for (const k of r.domains(g)) {
      const t = r.table(g, k)!, alive: number[] = [];
      for (let i = 0; i < t.end; i++) if (t.alive(i)) alive.push(i);
      out.push([g, k, t.end, alive, t.columns().map((c) => [c, Array.from(t.column(c.name), String)])]);
    }
    const b = r.blob(g) as unknown as { format: string; bytes?: Uint8Array; length?: number; read?: (o: number, n: number) => Uint8Array; memoryBytes(): number } | undefined;
    if (b) out.push([g, b.format, b.bytes ? Array.from(b.bytes) : b.read && typeof b.length === "number" ? Array.from(b.read(0, b.length)) : b.memoryBytes()]);
  }
  return J(out);
}

const SAMPLE = "walkSample";
/** 枚举列 u 的名字表：256 个（数 0..255 都有名字；256、-1 没有 = 被拒）。 */
const U_NAMES: string[] = Array.from({ length: 256 }, (_, i) => `v${i}`);
/** 掺坏数（写紧一刀之后补的红线，统筹 2026-11-26）：往一条正式命令的参数里掺一个坏数（NaN、±Infinity、越界的、该是整数却不是的），
 *  数的数组（Float64Array / Int32Array）和普通的数的清单两种都掺；命令 = 表的写值 / 加行 / 加列、字节的整份写 / 按范围写，行号也掺。
 *  必须被拒；拒了之后东西、表的每一格、字节、戳、手势、能不能撤销重做逐样和之前一样。不对 = 交给 report（底座当这一下的错抛）。
 *  手势关着、还没有可掺的表时，这一下先合法地造一张（f64 宽 2 / i32 / u8 三列 + 三行）和一份按范围写的字节，也算这一下。 */
function badNumbers(report: (why: string) => void): WalkAction {
  return Object.freeze({ name: "badNumbers", run(d: Document, rnd: () => number): void {
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
    const r = d.reader, guids = [...r.guids()].sort();
    const textures = guids.filter((g) => r.find(g, ["_type"]) === "images");   // 能带内容的（上岸表第 117 件）
    const targets = guids.filter((g) => { const t = r.table(g, SAMPLE); return !!t && ["f", "k", "u"].every((n) => t.columns().some((c) => c.name === n)); });
    if (!d.gestureOpen && (!targets.length || rnd() < 0.08)) {
      const free = guids.filter((g) => !r.table(g, SAMPLE));
      if (!free.length) return;
      const g = pick(free);
      d.runGesture([
        { name: "document.asset.add_attribute", args: { asset: g, domain: SAMPLE, spec: { name: "f", type: "generic_float", tuple_size: 2 } } },
        { name: "document.asset.add_attribute", args: { asset: g, domain: SAMPLE, spec: { name: "k", type: "generic_int" } } },
        { name: "document.asset.add_attribute", args: { asset: g, domain: SAMPLE, spec: { name: "u", type: "enum", names: U_NAMES } } },
        { name: "document.asset.add_elements", args: { asset: g, domain: SAMPLE, count: 3, values: { f: [0.5, 1, 2, 3, 4, 5], k: [-7, 0, 9], u: [0, 128, 255] } } },
        // 上岸表第 117 件：定义不能带内容，字节放到一张贴图上（场景里没有贴图 = 这一份不放）
        ...(textures.length ? [{ name: "document.asset.set_blob", args: { asset: textures[0], format: "walk-bytes", bytes: [1, 2, 3, 4] } } as Call] : []),
      ]);
      return;
    }
    if (!targets.length) return;
    const g = pick(targets), t = r.table(g, SAMPLE)!, rows: number[] = [];
    for (let i = 0; i < t.end; i++) if (t.alive(i)) rows.push(i);
    // 一份对的数，再把其中一格换成坏的；按 enc 交成数组或普通清单（Int32Array 装不下的坏数就交 Float64Array）
    const BAD = { f64: [NaN, Infinity, -Infinity], i32: [1.5, 2 ** 31, -(2 ** 31) - 1, NaN, Infinity, -0.5], u8: [256, -1, 1.5, NaN, 1000, Infinity], row: [-1, t.end + 3, 1.5, NaN, 2 ** 31, -Infinity] } as const;
    const enc = (xs: number[], ints: boolean): Json => {
      const e = pick(["plain", "f64", "i32"] as const), whole = xs.every((x) => Number.isInteger(x) && x >= -(2 ** 31) && x < 2 ** 31);
      if (e === "plain") return xs as unknown as Json;
      if (e === "i32" && ints && whole) return Int32Array.from(xs) as unknown as Json;
      return Float64Array.from(xs) as unknown as Json;
    };
    const spoil = (xs: number[], bad: readonly number[]): number[] => { const ys = [...xs]; ys[Math.floor(rnd() * ys.length)] = pick(bad); return ys; };
    const some = (): number[] => { const k = 1 + Math.floor(rnd() * Math.max(1, rows.length)); return rows.slice(0, k); };
    const okOf = (col: "f" | "k" | "u", n: number): number[] => Array.from({ length: n * (col === "f" ? 2 : 1) }, (_, i) => (col === "f" ? i * 0.25 - 1 : col === "k" ? i - 2 : (i * 37) % 256));
    const bg = textures.length ? textures[0] : g;   // 掺坏字节的目标：一张贴图（没有贴图 = 照旧对着 g，那是「类型不能带内容」的拒）
    const blob = r.blob(bg) as unknown as { length?: number } | undefined;
    let call: Call;
    switch (rows.length ? Math.floor(rnd() * 8) : 4 + Math.floor(rnd() * 2) * 3) {
      case 0: { const rs = some(); call = { name: "document.asset.set_attribute_values", args: { asset: g, domain: SAMPLE, attribute: "f", indices: enc(rs, true), values: enc(spoil(okOf("f", rs.length), BAD.f64), false) } }; break; }
      case 1: { const rs = some(); call = { name: "document.asset.set_attribute_values", args: { asset: g, domain: SAMPLE, attribute: "k", indices: enc(rs, true), values: enc(spoil(okOf("k", rs.length), BAD.i32), true) } }; break; }
      case 2: { const rs = some(); call = { name: "document.asset.set_attribute_values", args: { asset: g, domain: SAMPLE, attribute: "u", indices: enc(rs, true), values: enc(spoil(okOf("u", rs.length), BAD.u8), true) } }; break; }
      case 3: { const rs = some(), col = pick(["f", "k", "u"] as const); call = { name: "document.asset.set_attribute_values", args: { asset: g, domain: SAMPLE, attribute: col, indices: enc(spoil(rs, BAD.row), true), values: enc(okOf(col, rs.length), col !== "f") } }; break; }
      case 4: {
        const n = 1 + Math.floor(rnd() * 3), col = pick(["f", "k", "u"] as const), bad = { f: BAD.f64, k: BAD.i32, u: BAD.u8 }[col];
        const vals = { f: okOf("f", n), k: okOf("k", n), u: okOf("u", n) };
        vals[col] = spoil(vals[col], bad);
        call = { name: "document.asset.add_elements", args: { asset: g, domain: SAMPLE, count: n, values: { f: enc(vals.f, false), k: enc(vals.k, true), u: enc(vals.u, true) } } };
        break;
      }
      case 5: case 6: {
        const type = pick(["f64", "i32", "u8"] as const), n = t.end, spec: Record<string, Json> = { f64: { type: "generic_float" }, i32: { type: "generic_int" }, u8: { type: "enum", names: U_NAMES } }[type], xs = Array.from({ length: Math.max(1, n) }, (_, i) => i % 200);
        if (!n) { call = { name: "document.asset.set_blob", args: { asset: bg, format: "walk-bytes", bytes: enc(spoil([1, 2, 3], BAD.u8), true) } }; break; }
        call = { name: "document.asset.add_attribute", args: { asset: g, domain: SAMPLE, spec: { name: `x${Math.floor(rnd() * 1e6)}`, ...spec }, values: enc(spoil(xs, BAD[type]), type !== "f64") } };
        break;
      }
      default: {
        const len = blob?.length ?? 0;
        call = len > 0 && rnd() < 0.6
          ? { name: "document.asset.set_blob_range", args: { asset: bg, offset: 0, bytes: enc(spoil(Array.from({ length: Math.min(len, 3) }, (_, i) => i + 10), BAD.u8), true) } }
          : { name: "document.asset.set_blob", args: { asset: bg, format: "walk-bytes", bytes: enc(spoil([5, 6, 7, 8], BAD.u8), true) } };
      }
    }
    const before = deepLook(d), dataBefore = deepLook(d, false), cmdsBefore = d.gestureOpen ? handOf(d).insertMark() : 0;
    let refused = false, said = false, way = "run" as "run" | "runPre" | "append";
    try {
      if (!d.gestureOpen) {
        const pre: Call[] = rows.length && rnd() < 0.3 ? [{ name: "document.asset.set_attribute_values", args: { asset: g, domain: SAMPLE, attribute: "u", indices: [rows[0]], values: [7] } }] : [];
        way = pre.length ? "runPre" : "run";
        d.runGesture([...pre, call]);
      } else { way = "append"; handOf(d).appendCommand(call.name, call.args); }
    } catch { refused = true; }
    // 大刀第四十九刀 ②：查参数不过不再抛，改成说一句 badArgs（不叫 run、一格不写）——说了这一句也算拒。
    //   抛 = 整个回到这一下之前（照旧逐样比）；说了一句 = 坏的那一条一格没写，各条路这样查：
    //   run：一步里只有它 = 落定之后什么都不多（撤销历史也不多一步）；runPre：前面那条照常落定，撤一步 = 回到之前的数据；
    //   append：数据不变，手势里跑过的命令多它一条。
    if (!refused && d.lastComments().some((c) => CANCEL_CODES.has(c.code))) { refused = true; said = true; }   // 说了一句、样子不变就算拒（各种代号）
    if (!refused) { report(`a bad number was let in: ${call.name} ${JSON.stringify(call.args)}`); return; }
    if (!said || way === "run") { const after = deepLook(d); if (after !== before) report(`refusing ${call.name} (${said ? "said badArgs" : "threw"}, ${way}) changed something: ${firstChange(before, after)}`); return; }
    if (way === "runPre" && deepLook(d, false) !== dataBefore) d.undo();   // 前面那条什么都没写 = 这一步不进历史，不撤
    const dataAfter = deepLook(d, false);
    if (dataAfter !== dataBefore) report(`refusing ${call.name} (said badArgs, ${way}) changed the data: ${firstChange(dataBefore, dataAfter)}`);
    const cmdsAfter = d.gestureOpen ? handOf(d).insertMark() : 0, want = way === "append" ? cmdsBefore + 1 : 0;   // runPre：落定了、手势关着
    if (cmdsAfter !== want) report(`refusing ${call.name} (said badArgs, ${way}): the gesture has ${cmdsAfter} commands, expected ${want}`);
  } });
}
/** deepLook(d, false) 去掉「手势开着没」那一格：比一步开着时和关着时的数据。 */
const sansOpen = (s: string): string => { const o = JSON.parse(s) as unknown[]; o.splice(1, 1); return JSON.stringify(o); };
function firstChange(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return `at char ${i}: before …${a.slice(Math.max(0, i - 80), i + 80)}… after …${b.slice(Math.max(0, i - 80), i + 80)}…`;
}

/** 跑一遍。哪一下不对 = 抛（错里有种子、第几下、动作、哪张表）。交回做了多少下、抛了几次、每种动作几次。 */
/** 显示那一层两种不是 DerivedData 的对照（引擎手里的那一份、选中的标记）：上岸表第 93 件起不上名单，乱走自己拿着、每一下自己比。
 *  别的测试要看它们的照片，照文档拿（heldChecksOf）。 */
export interface HeldCheckLike { readonly name: string; snapshot(): unknown; scratch(): unknown }
const HELD_CHECKS = new WeakMap<Document, HeldCheckLike[]>();
export function heldChecksOf(d: Document): readonly HeldCheckLike[] { return HELD_CHECKS.get(d) ?? []; }

/** 部件引擎工单第 3 刀（2026-12-05，Claude Opus 5.5）：给一份文档建一个 APIRegistry，叫系统层的命令（部件引擎的 part.*；元婴返工工单第 6 刀起还有自由建模的 mesh.*）。
 *  文档里另外登记的测试命令（walkKit.halfWrite、testkit.newMesh 这类）不在任何模块里：给 APIRegistry 看的命令名单里去掉它们；
 *  文件模型 API 的模块只留文档里真有的命令。别的口原样转给文档。每份文档一个（元婴返工工单第 6 刀起留着：mesh.* 每一下都经它，每次现建太贵）。
 *  测试另有自己的系统层模块的 = 建文档之后、第一次叫之前 withWalkModules 递进来。 */
const WALK_APIS = new WeakMap<Document, APIRegistry>();
const WALK_EXTRA = new WeakMap<Document, readonly ApiModule[]>();
const WALK_CLIP = new WeakSet<Document>();
export function withWalkModules<D extends Document>(d: D, modules: readonly ApiModule[]): D { WALK_EXTRA.set(d, modules); WALK_APIS.delete(d); return d; }
/** 自由建模挪点时照修改器的坐标面夹住（产品里总接线递的那一份 modifierClipPlanes）；不递 = 哪里都不夹（以前文档里登记 FREEFORM.registration 的那一种）。 */
export function withWalkClip<D extends Document>(d: D): D { WALK_CLIP.add(d); WALK_APIS.delete(d); return d; }
export function walkApiOf(d: Document): APIRegistry {
  const had = WALK_APIS.get(d);
  if (had) return had;
  const names = new Set(d.commandNames());
  const mods: ApiModule[] = [...DOCUMENT_MODEL_API, WALK_CLIP.has(d) ? FREEFORM_FOR_API.apiWith(modifierClipPlanes) : FREEFORM_FOR_API.api, PARTS_API, SELECTION_API, MODIFIERS_API, UV_API, AUTO_UV_API, ASSET_API, ...(WALK_EXTRA.get(d) ?? [])].map((m) => (m.layer === "system" ? m : { ...m, commands: m.commands.filter((c) => names.has(c.name)) }));
  const known = new Set(mods.flatMap((m) => m.commands.map((c) => c.name)));
  const view = new Proxy(d, { get(t, k) {
    // 一步已经由这只手开着（runApiCall）：登记处从这里「开」到的就是那张票，不另开一步
    if (k === "beginGesture" && t.gestureOpen) return () => handOf(t).ticket;
    if (k === "commandNames") return () => t.commandNames().filter((n) => known.has(n));
    const v = Reflect.get(t, k, t) as unknown;
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  } });
  const api = new APIRegistry(view as unknown as ApiDocument, mods);
  WALK_APIS.set(d, api);
  API_NAMES.set(api, known);
  return api;
}
const API_NAMES = new WeakMap<APIRegistry, ReadonlySet<string>>();
// —— 元婴返工工单第 6 刀（2026-12-18，Claude Opus 5.5）：mesh.* 不在文档里了（系统层的命令，只在 APIRegistry）。乱走里的一条命令照名字分路：
//    文档里有的照旧经文档的口（和以前逐字一样），别的经这份文档的 APIRegistry（walkApiOf）；「刚才说了什么」问刚才答话的那一个。
const DOC_NAMES = new WeakMap<Document, ReadonlySet<string>>();
/** 这份文档自己登记着这条命令。 */
export function isDocumentCommand(d: Document, name: string): boolean { let n = DOC_NAMES.get(d); if (!n) DOC_NAMES.set(d, (n = new Set(d.commandNames()))); return n.has(name); }
const LAST_SAID = new WeakMap<Document, APIRegistry | null>();
/** 乱走交的命令是随机出的（名字照登记，参数多半对、少数故意乱写），类型上照不了表：登记处照这个松的样子看一眼（照 test/open-command-document.test.ts 的 TestRegistry）；运行时照旧查名字和参数。 */
interface LooseRegistry {
  runGesture(commands: readonly Call[], opts?: { readonly label?: string }): unknown[];
  adjustLastGesture(step: number, commands: readonly Call[]): number | null;
  beginGesture(label: string): { appendCall(call: Call): unknown };
}
const loose = (api: APIRegistry): LooseRegistry => api as unknown as LooseRegistry;
/** 往开着的一步里加一条：文档有的 = 手上的票，别的 = APIRegistry（拿到的还是这只手开的那一步）。 */
export function appendAny(x: Document, c: Call): unknown {
  // 没有开着的一步、名字哪里都没登记 = 照旧交给手上的票（抛的和以前一样：没开过 / 关了 / 没登记的名字）
  const api = x.gestureOpen && !isDocumentCommand(x, c.name) ? walkApiOf(x) : null;
  if (!api || !API_NAMES.get(api)!.has(c.name)) { LAST_SAID.set(x, null); return handOf(x).appendCommand(c.name, c.args); }
  LAST_SAID.set(x, api);
  return loose(api).beginGesture("walk").appendCall(c);
}
/** 一口气跑一串：都是文档有的 = 文档的 runGesture；不然都交 APIRegistry（文件模型 API 的命令它也认）；里面有文档自己的测试命令又有别的 = 这只手开一步、一条一条加、落定。 */
export function runAny(x: Document, cs: readonly Call[], opts?: { readonly label?: string }): unknown[] {
  if (cs.every((c) => isDocumentCommand(x, c.name))) { LAST_SAID.set(x, null); return x.runGesture(cs, opts) as unknown[]; }
  const api = walkApiOf(x), known = API_NAMES.get(api)!;
  if (cs.some((c) => !isDocumentCommand(x, c.name) && !known.has(c.name))) { LAST_SAID.set(x, null); return x.runGesture(cs, opts) as unknown[]; }   // 有一条哪里都没登记 = 照旧交文档（它抛）
  if (cs.every((c) => known.has(c.name))) { LAST_SAID.set(x, api); return loose(api).runGesture(cs, opts); }
  handOf(x).beginGesture(opts?.label ?? "walk");
  try { const outs = cs.map((c) => appendAny(x, c)); handOf(x).commitGesture(); return outs; }
  catch (e) { if (x.gestureOpen) handOf(x).cancelGesture(); throw e; }
}
/** 刚才那一下说了什么（appendAny / runAny 之后）：答话的是 APIRegistry 就问它，不然问文档。 */
export function lastSaidOf(x: Document): readonly CommandComment[] { const a = LAST_SAID.get(x); return a ? a.lastComments() : x.lastComments(); }
/** 换参数重做上一步：都是文档有的 = 文档的口，别的 = APIRegistry 的。 */
export function adjustAny(x: Document, step: number, cs: readonly Call[]): number | null {
  if (cs.every((c) => isDocumentCommand(x, c.name))) return x.adjustLastGesture(step, cs);
  return loose(walkApiOf(x)).adjustLastGesture(step, cs);
}
/** 走一条系统层的命令：一步开着 = 追加进去；没开 = 一条一步。 */
function runApiCall(x: Document, api: APIRegistry, c: ApiCall): void { if (x.gestureOpen) api.beginGesture("walk").appendCall(c); else api.runGesture([c]); }
let partEngineFresh = 0;
/** 一条随机的部件引擎命令：九成挑文档里真有的主人和它的部件，参数多半对，少数乱写（转轴是 0、缩放是 0、新的 GUID 撞了、份数对不上）。 */
type Vec3 = [number, number, number];
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
function partEngineCall(rnd: () => number, d: Document): ApiCall {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const owners = [...d.reader.guids()].filter((g) => { const L = (d.reader.find(g, ["parts", "items"]) as Json | undefined); return Array.isArray(L) && L.length > 0; });
  const owner = owners.length && rnd() < 0.9 ? pick(owners) : gid(1 + Math.floor(rnd() * 6));
  const L = d.reader.find(owner, ["parts", "items"]) as Json | undefined;
  const ids = Array.isArray(L) ? L.flatMap((x) => (x && typeof x === "object" && !Array.isArray(x) && typeof x.guid === "string" ? [x.guid] : [])) : [];
  const parts = ids.length && rnd() < 0.9 ? [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(ids)))] : [pid(1 + Math.floor(rnd() * 5))];
  const num = () => Math.round((rnd() * 4 - 2) * 4) / 4;
  const v3 = (): Vec3 => [num(), num(), num()];
  const transform = (): TransformArg => {
    const t: Mutable<TransformArg> = {};
    if (rnd() < 0.6) t.translation = v3();
    if (rnd() < 0.5) t.rotation = { axis: rnd() < 0.05 ? [0, 0, 0] : pick<Vec3>([[0, 0, 1], [1, 0, 0], [1, 1, 0], v3()]), angle: pick([90, 45, -30, 180, 17]) };
    if (rnd() < 0.4) t.scale = rnd() < 0.05 ? [1, 0, 1] : pick<Vec3>([[2, 2, 2], [1, 3, 1], [-1, 1, 1], [0.5, 2, 1]]);
    return t;
  };
  const placement = (): PlacementArg => { const { translation, ...rest } = transform(); return translation === undefined ? rest : { position: translation, ...rest }; };   // 一份摆放（PlacementArg）：骰子和 transform() 掷得一样，挪的那一样叫 position
  const freshPart = () => (rnd() < 0.1 && ids.length ? pick(ids) : `00000000-0000-4000-9100-${(++partEngineFresh).toString(16).padStart(12, "0")}`);
  switch (Math.floor(rnd() * 10)) {
    case 8: case 9: {   // 原点复位、应用缩放（2026-12-06）：多半挑主人里一个部件，少数乱写的
      const part = ids.length && rnd() < 0.9 ? pick(ids) : pid(1 + Math.floor(rnd() * 5));
      return rnd() < 0.5 ? { name: "part.reset_origin", args: { owner, part } } : { name: "part.apply_scale", args: { owner, part } };
    }
    case 7: {   // 合并进这一个（2026-12-06）：into 多半是不在 parts 里的另一个，偶尔就是其中一个（该拒）；GUID 个数照炸开
      const into = ids.length && rnd() < 0.9 ? pick(ids) : pid(1 + Math.floor(rnd() * 5)), others = ids.filter((g) => g !== into);
      const rest = rnd() < 0.9 && others.length ? [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(others)))] : parts;
      const items = Array.isArray(L) ? L : [];
      let out = 0;
      for (const g of rest) {
        const it = items.find((x) => x && typeof x === "object" && !Array.isArray(x) && x.guid === g) as { asset?: { ref?: string } } | undefined;
        const inner = it?.asset?.ref ? d.reader.find(it.asset.ref, ["parts", "items"]) as Json | undefined : undefined;
        out += Array.isArray(inner) ? inner.length : 0;
      }
      const child = rnd() < 0.8, ps = rest.length ? rest : parts;
      return { name: "part.join", args: { owner, into, parts: ps, new_parts: Array.from({ length: rnd() < 0.1 ? out + 1 : out }, freshPart), ...(child ? { new_child_assets: ps.map(() => gid(0x700000 + ++partEngineFresh)), new_child_parts: ps.map(freshPart) } : {}), ...(out % 2 === 1 ? { weld: 0.0001 } : {}) } };   // 出来的部件是单数的那几次带上焊接（2026-12-07；不多掷骰子）
    }
    case 6: {   // 第 10 刀（2026-12-06）：炸开。出来的部件的 GUID 个数多半对；装几何的新子物体的 GUID 多半给
      const items = Array.isArray(L) ? L : [];
      let out = 0;
      for (const g of parts) {
        const it = items.find((x) => x && typeof x === "object" && !Array.isArray(x) && x.guid === g) as { asset?: { ref?: string } } | undefined;
        const inner = it?.asset?.ref ? d.reader.find(it.asset.ref, ["parts", "items"]) as Json | undefined : undefined;
        out += Array.isArray(inner) ? inner.length : 0;
      }
      const child = rnd() < 0.8;
      return { name: "part.explode", args: { owner, parts, new_parts: Array.from({ length: rnd() < 0.1 ? out + 1 : out }, freshPart), ...(child ? { new_child_assets: parts.map(() => gid(0x700000 + ++partEngineFresh)), new_child_parts: parts.map(freshPart) } : {}), ...(out % 2 === 1 ? { weld: 0.0001 } : {}) } };   // 同上（2026-12-07）
    }
    case 5: {   // 第 8 刀（2026-12-06）：改原点。多半挑一个被部件摆着的定义，少数挑主人自己（可能是根：没人摆着）、乱写的
      const placedAssets = Array.isArray(L) ? L.flatMap((x) => (x && typeof x === "object" && !Array.isArray(x) && x.asset && typeof x.asset === "object" && !Array.isArray(x.asset) && typeof x.asset.ref === "string" ? [x.asset.ref] : [])) : [];
      return { name: "part.set_origin", args: { asset: placedAssets.length && rnd() < 0.8 ? pick(placedAssets) : rnd() < 0.5 ? owner : gid(1 + Math.floor(rnd() * 6)), origin: rnd() < 0.1 ? [0, 0, 0] : v3() } };
    }
    case 4: return { name: "part.add_child", args: { owner, geometry_type: pick(["empty", "mesh", "planar_brep"]), new_asset: rnd() < 0.1 ? gid(1 + Math.floor(rnd() * 6)) : gid(0x700000 + ++partEngineFresh), new_part: freshPart(), ...(rnd() < 0.5 ? { name: "child" } : {}), ...(rnd() < 0.6 ? { placement: placement() } : {}) } };   // 第 7 刀（2026-12-06）
    case 0: return { name: "part.transform", args: { owner, parts, transform: transform(), ...(rnd() < 0.5 ? { pivot: v3() } : {}) } };
    case 1: {   // 第 9 刀（2026-12-06）：一半的时候带 dest（摆进另一个主人），其中多半带一条路线（往上、往下各 0 到 2 段；transform() 偶尔给转轴是 0、缩放有 0、镜像的）
      const args = { owner, parts, new_parts: rnd() < 0.05 ? [freshPart()] : parts.map(freshPart) };
      if (rnd() < 0.3) return { name: "part.duplicate", args };
      const dest = owners.length && rnd() < 0.8 ? pick(owners) : gid(1 + Math.floor(rnd() * 6));
      const some = (): PlacementArg[] => Array.from({ length: Math.floor(rnd() * 3) }, (): PlacementArg => { const { translation, ...rest } = transform(); return translation === undefined ? rest : { position: translation, ...rest }; });   // 路线的一段是一份摆放（position），不是一块变换（translation）
      return { name: "part.duplicate", args: { ...args, dest, ...(rnd() < 0.7 ? { route: { ...(rnd() < 0.7 ? { up: some() } : {}), ...(rnd() < 0.7 ? { down: some() } : {}) } } : {}) } };
    }
    case 2: return { name: "part.create_parent", args: { owner, parts, new_asset: rnd() < 0.1 ? gid(1 + Math.floor(rnd() * 6)) : gid(0x700000 + ++partEngineFresh), new_part: freshPart(), ...(rnd() < 0.5 ? { name: "parent" } : {}), ...(rnd() < 0.6 ? { placement: placement() } : {}), ...(rnd() < 0.3 ? { geometry_type: pick(["empty", "mesh"]) } : {}) } };
    default: return { name: "part.make_unique", args: { owner, parts, new_asset: rnd() < 0.1 ? gid(1 + Math.floor(rnd() * 6)) : gid(0x700000 + ++partEngineFresh) } };
  }
}

/** 换主人、世界里不动（part.set_parent；2026-12-06，层级窗口里拖一行）：单独一个动作，不放进 partEngineCall 那十样里（放进去别的命令的份额变小、原来的乱走抽不全）。
 *  新主人多半是文件里的一样东西（常常会摆出圈、常常就是原来的主人 = 该拒），路线随机，before 偶尔乱写。 */
function setParentCall(rnd: () => number, d: Document): ApiCall {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const idsOf = (g: string): string[] => { const L = d.reader.has(g) ? d.reader.find(g, ["parts", "items"]) as Json | undefined : undefined; return Array.isArray(L) ? L.flatMap((x) => (x && typeof x === "object" && !Array.isArray(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const all = [...d.reader.guids()], owners = all.filter((g) => idsOf(g).length > 0);
  const owner = owners.length && rnd() < 0.9 ? pick(owners) : gid(1 + Math.floor(rnd() * 6)), ids = idsOf(owner);
  const parts = ids.length && rnd() < 0.9 ? [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(ids)))] : [pid(1 + Math.floor(rnd() * 5))];
  const to = all.length && rnd() < 0.9 ? pick(all) : gid(1 + Math.floor(rnd() * 6)), tids = idsOf(to);
  const num = () => Math.round((rnd() * 4 - 2) * 4) / 4, v3 = (): Vec3 => [num(), num(), num()];
  const transform = (): PlacementArg => {
    const t: Mutable<PlacementArg> = {};
    if (rnd() < 0.6) t.position = v3();
    if (rnd() < 0.5) t.rotation = { axis: rnd() < 0.05 ? [0, 0, 0] : pick<Vec3>([[0, 0, 1], [1, 0, 0], [1, 1, 0], v3()]), angle: pick([90, 45, -30, 180, 17]) };
    if (rnd() < 0.3) t.scale = rnd() < 0.05 ? [1, 0, 1] : pick<Vec3>([[2, 2, 2], [1, 3, 1], [-1, 1, 1], [0.5, 2, 1]]);
    return t;
  };
  const route: Mutable<RouteArg> = {};
  if (rnd() < 0.5) route.up = Array.from({ length: 1 + Math.floor(rnd() * 2) }, transform);
  if (rnd() < 0.5) route.down = Array.from({ length: 1 + Math.floor(rnd() * 2) }, transform);
  return { name: "part.set_parent", args: { owner, parts, new_owner: to, ...(Object.keys(route).length ? { route } : {}), ...(rnd() < 0.3 ? { before: tids.length && rnd() < 0.8 ? pick(tids) : pid(3) } : {}) } };
}
/** 把摆放写成给的数（part.set_transform；2026-12-07，物件设置窗口里的摆放那几格）：单独一个动作，不放进 partEngineCall 那十样里（同 part.set_parent：放进去会改掉原来的乱走的随机序列）。
 *  多半挑一个有部件的主人里的一两个部件，少数乱写的；给的值里轴偶尔是零（该拒）、缩放偶尔有 0（照写）。 */
function setPlacementCall(rnd: () => number, d: Document): ApiCall {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const idsOf = (g: string): string[] => { const L = d.reader.has(g) ? d.reader.find(g, ["parts", "items"]) as Json | undefined : undefined; return Array.isArray(L) ? L.flatMap((x) => (x && typeof x === "object" && !Array.isArray(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const owners = [...d.reader.guids()].filter((g) => idsOf(g).length > 0);
  const owner = owners.length && rnd() < 0.9 ? pick(owners) : gid(1 + Math.floor(rnd() * 6)), ids = idsOf(owner);
  const parts = ids.length && rnd() < 0.9 ? [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(ids)))] : [pid(1 + Math.floor(rnd() * 5))];
  const num = () => Math.round((rnd() * 4 - 2) * 4) / 4, v3 = (): Vec3 => [num(), num(), num()];
  const placement: Mutable<PlacementArg> = {};
  if (rnd() < 0.6) placement.position = v3();
  if (rnd() < 0.5) placement.rotation = { axis: rnd() < 0.1 ? [0, 0, 0] : pick<Vec3>([[0, 0, 1], [1, 0, 0], [1, 1, 0], v3()]), angle: pick([90, 45, -30, 180, 17]) };
  if (rnd() < 0.4) placement.scale = rnd() < 0.1 ? [1, 0, 1] : pick<Vec3>([[2, 2, 2], [1, 3, 1], [-1, 1, 1], [0.5, 2, 1]]);
  return { name: "part.set_transform", args: { owner, parts, placement } };
}
/** part.set_transform 跑了几次、说了什么（键 = "done" 或者说的那一句的代号）。 */
export const SET_PLACEMENT_SEEN: Record<string, number> = {};
export const SET_PLACEMENT_ACTION: WalkAction = Object.freeze({ name: "setPlacement", run: (x: Document, r: () => number) => {
  const api = walkApiOf(x), c = setPlacementCall(r, x);
  runApiCall(x, api, c);
  const key = api.lastComments().length ? api.lastComments()[0].code : "done";
  SET_PLACEMENT_SEEN[key] = (SET_PLACEMENT_SEEN[key] ?? 0) + 1;
} });

/** 顶替父物体（顶替父物体工单第 1 刀，2026-12-17 Claude Opus 5.5）：selection.replace_parent 跑了几次、说了什么；键带上这一层是不是根。wrong = 做成了、位置却不对的（测试要它是空的）。 */
export const REPLACE_PARENT_SEEN: Record<string, number> = {};
export const REPLACE_PARENT_WRONG: string[] = [];
let replaceParentFresh = 0;
/** 单独一个动作（放进 SELECTION_ACTION 会改掉原来的乱走的随机序列）。从根随机走 0 到 2 段，先只选上一个直接部件再叫；少数不选、不给新 GUID。
 *  做成了就比：父物体和孩子的相对位置不变；不是根 = 孩子在世界里也不变。 */
export const REPLACE_PARENT_ACTION: WalkAction = Object.freeze({ name: "replaceParent", run: (x: Document, r: () => number) => {
  if (!x.reader.has(SCENE)) { runCalls(x, viewLayerCalls(x, r)); return; }
  const api = walkApiOf(x), rootNow = (): string | undefined => x.reader.find(SCENE, ["root", "value", "ref"]) as string | undefined;
  const layer: string[] = [], root = rootNow() ?? gid(1);
  const kids = (g: string) => { const L: ReturnType<typeof partsOf> = x.reader.has(g) ? partsOf(x.reader, g) : "unreadable"; return L === "unreadable" ? [] : L; };
  let at = root;
  for (let k = Math.floor(r() * 3); k > 0; k--) { const L = kids(at).filter((p) => kids(p.asset.ref).length); if (!L.length) break; const p = L[Math.floor(r() * L.length)]; layer.push(p.guid); at = p.asset.ref; }
  const L = kids(at), part = L.length ? L[Math.floor(r() * L.length)].guid : null;
  if (part !== null && r() < 0.95) { try { for (const c of replacePartsCalls(x.reader, SCENE, layer, [part], part)) runApiCall(x, api, c); } catch { /* 场景读不出：下面那一条自己会说 */ } }
  const fresh = `00000000-0000-4000-9300-${(++replaceParentFresh).toString(16).padStart(12, "0")}`;
  const M = (rt: string, path: readonly string[]): number[] | null => { const t = x.occurrences(rt), id = t.occurrence(path); return id === undefined ? null : Array.from(t.matrix(id)); };
  const P0 = M(root, layer), C0 = part === null ? null : M(root, [...layer, part]);
  runApiCall(x, api, { name: "selection.replace_parent", args: { scene: SCENE, active_path: layer, ...(layer.length || r() < 0.05 ? {} : { new_part: fresh }) } });
  const said = api.lastComments().map((c) => c.code), done = said.every((c) => c === "sharedDefinitionsChanged"), key = `${layer.length ? "inner" : "root"}${said.length ? `:${said[0]}` : ""}`;
  REPLACE_PARENT_SEEN[key] = (REPLACE_PARENT_SEEN[key] ?? 0) + 1;
  if (!done || part === null || !P0 || !C0) return;
  const rt = rootNow()!, up = layer.slice(0, -1), C1 = M(rt, layer.length ? [...up, part] : []), P1 = M(rt, layer.length ? [...up, part, layer[layer.length - 1]] : [fresh]);
  // 相对位置：孩子的三根轴和原点在父物体的坐标里 = 换之前换之后一样。不求逆：比 C0 和 P0·P1⁻¹·C1 等价于比两边各自作用的点，这里照「孩子 = 父物体的逆乘它」算
  const rel = (p: number[], c: number[]): number[] | null => {
    const [a, b, e, , d, f, g, , h, i, j] = p, det = a * (f * j - g * i) - b * (d * j - g * h) + e * (d * i - f * h);
    if (Math.abs(det) < 1e-12) return null;
    const inv = [(f * j - g * i) / det, (e * i - b * j) / det, (b * g - e * f) / det, (g * h - d * j) / det, (a * j - e * h) / det, (e * d - a * g) / det, (d * i - f * h) / det, (b * h - a * i) / det, (a * f - b * d) / det];
    const out: number[] = [];
    for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) { let v = 0; for (let k = 0; k < 3; k++) v += inv[3 * row + k] * (c[4 * k + col] - (col === 3 ? p[4 * k + 3] : 0)); out.push(v); }
    return out;
  };
  const near = (u: number[] | null, v: number[] | null): boolean => !!u && !!v && u.every((n, k) => Math.abs(n - v[k]) <= 1e-6 * (1 + Math.abs(n)));
  const before = rel(P0, C0);
  if (!C1 || !P1) REPLACE_PARENT_WRONG.push(`${key}: the new paths can't be walked`);
  else if (before && !near(before, rel(P1, C1))) REPLACE_PARENT_WRONG.push(`${key}: the relative place changed`);
  else if (layer.length && !near(C0, C1)) REPLACE_PARENT_WRONG.push(`${key}: the child moved in the world`);
  else if (!layer.length && !near(C1, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])) REPLACE_PARENT_WRONG.push(`${key}: the new root has a placement`);
} });

/** 给根包一层（顶替父物体工单第 2 刀，2026-12-17 Claude Opus 5.5）：跑了几次、说了什么；WRONG = 做成了、却不对的。
 *  根这一层先清空选区（少数不清：那是做成组件的那一支），再叫 selection.create_parent。做成了就比：旧的根在世界里不动、别的层选着的路前面多一段；
 *  接着有一半顶替回去：根又是原来的那一个，每条选着的路和包之前一样。 */
export const WRAP_ROOT_SEEN: Record<string, number> = {};
export const WRAP_ROOT_WRONG: string[] = [];
let wrapRootFresh = 0;
export const WRAP_ROOT_ACTION: WalkAction = Object.freeze({ name: "wrapRoot", run: (x: Document, r: () => number) => {
  if (!x.reader.has(SCENE)) { runCalls(x, viewLayerCalls(x, r)); return; }
  const api = walkApiOf(x), rootNow = (): string | undefined => x.reader.find(SCENE, ["root", "value", "ref"]) as string | undefined;
  const picked = (): string[][] => ((x.reader.find(SCENE, ["view_layer", "selected"]) as readonly (readonly string[])[] | undefined) ?? []).map((p) => [...p]);
  const bare = (): boolean => { const s = selectionAt(x.reader, SCENE, []); return !!s && !s.parts.length && !(s.point.length + s.edge.length + s.face.length); };
  if (r() < 0.9) { try { for (const c of wholeLayerCalls(x.reader, SCENE, [], "none", () => true)) runApiCall(x, api, c); } catch { /* 场景读不出：下面那一条自己会说 */ } }
  const root = rootNow(), before = picked(), wraps = bare(), n = ++wrapRootFresh, asset = r() < 0.05 && root ? root : gid(0x720000 + n), part = `00000000-0000-4000-9400-${n.toString(16).padStart(12, "0")}`;
  const M = (rt: string, path: readonly string[]): string | null => { const t = x.occurrences(rt), id = t.occurrence(path); return id === undefined ? null : JSON.stringify(Array.from(t.matrix(id))); };
  const at = root && wraps ? M(root, []) : null;
  const step = (c: ApiCall): string[] => { runApiCall(x, api, c); return api.lastComments().map((q) => String(q.code)); };
  const said = step({ name: "selection.create_parent", args: { scene: SCENE, active_path: [], new_asset: asset, new_part: part, ...(r() < 0.2 ? { placement: { position: [1, 0, 0] } } : {}) } });
  const key = `${wraps ? "wrap" : "other"}${said.length ? `:${said[0]}` : ""}`;
  WRAP_ROOT_SEEN[key] = (WRAP_ROOT_SEEN[key] ?? 0) + 1;
  if (!wraps || said.length || !root) return;
  if (rootNow() !== asset) WRAP_ROOT_WRONG.push("the scene does not point at the new root");
  if (M(asset, [part]) !== at) WRAP_ROOT_WRONG.push("the old root moved in the world");
  if (JSON.stringify(picked()) !== JSON.stringify(before.map((p) => [part, ...p]))) WRAP_ROOT_WRONG.push("the selected paths did not follow");
  if (r() < 0.5) return;
  const wrapped = picked();
  for (const c of replacePartsCalls(x.reader, SCENE, [], [part], part)) runApiCall(x, api, c);
  const back = step({ name: "selection.replace_parent", args: { scene: SCENE, active_path: [], new_part: part.replace("-9400-", "-9500-") } });
  const k2 = `back${back.length ? `:${back[0]}` : ""}`;
  WRAP_ROOT_SEEN[k2] = (WRAP_ROOT_SEEN[k2] ?? 0) + 1;
  if (!back.every((c) => c === "sharedDefinitionsChanged")) return;
  if (rootNow() !== root) WRAP_ROOT_WRONG.push("going back did not give the old root");
  if (JSON.stringify(picked()) !== JSON.stringify(wrapped.map((p) => p.slice(1)).filter((p) => p.length))) WRAP_ROOT_WRONG.push("going back did not give the old paths");   // 乱造的选区里有空的路（指着根自己）：根不是部件，回去之后拿掉
} });

/** part.set_parent 跑了几次、说了什么（键 = "done" 或者说的那一句的代号）。 */
export const SET_PARENT_SEEN: Record<string, number> = {};
export const SET_PARENT_ACTION: WalkAction = Object.freeze({ name: "setParent", run: (x: Document, r: () => number) => {
  const api = walkApiOf(x), c = setParentCall(r, x);
  runApiCall(x, api, c);
  const key = api.lastComments().length ? api.lastComments()[0].code : "done";
  SET_PARENT_SEEN[key] = (SET_PARENT_SEEN[key] ?? 0) + 1;
} });

/** 清理没人用的（asset.delete_orphans，2026-12-17 Claude Opus 5.5）：跑了几次、说了什么；WRONG = 不对的。
 *  多半照 cleanableOrphans 的整份或者一部分，少数混进一样在用的。对照 = 笨办法：从场景顺着引用走得到的，清之前清之后每一样的 JSON 都一样。 */
export const ORPHANS_SEEN: Record<string, number> = {};
export const ORPHANS_WRONG: string[] = [];
export const ORPHANS_ACTION: WalkAction = Object.freeze({ name: "orphans", run: (x: Document, r: () => number) => {
  if (!x.reader.has(SCENE)) { runCalls(x, viewLayerCalls(x, r)); return; }   // 没有场景 = 什么都没人用，会把文档清空
  const api = walkApiOf(x), found = cleanableOrphans(x.reader).assets, k = r();
  const live = (): Map<string, string> => {
    const seen = new Map<string, string>(), go = (g: string): void => {
      if (seen.has(g) || !x.reader.has(g)) return;
      const s = JSON.stringify(x.reader.find(g, [])); seen.set(g, s);
      for (const m of s.matchAll(/\{"(?:ref|own)":"([^"]*)"\}/g)) go(m[1]);
    };
    go(SCENE); return seen;
  };
  const before = live(), used = [...before.keys()], some = found.filter(() => r() < 0.5), bad = k < 0.2;
  const assets = bad ? [...found, used[Math.floor(r() * used.length)]] : k < 0.6 || !some.length ? [...found] : some;
  if (!assets.length) { ORPHANS_SEEN.none = (ORPHANS_SEEN.none ?? 0) + 1; return; }
  const count = [...x.reader.guids()].length;
  runApiCall(x, api, { name: "asset.delete_orphans", args: { assets } });
  const said = api.lastComments()[0]?.code ?? "done";
  ORPHANS_SEEN[said] = (ORPHANS_SEEN[said] ?? 0) + 1;
  if (said !== (bad ? "notOrphan" : "done")) ORPHANS_WRONG.push(`said ${said}`);
  if ([...x.reader.guids()].length !== count - (bad ? 0 : assets.length)) ORPHANS_WRONG.push("the number of assets is wrong");
  if (JSON.stringify([...live()]) !== JSON.stringify([...before])) ORPHANS_WRONG.push("something in use changed");
} });

/** 部件引擎的命令各跑了几次、说了什么（报「碰到没有」用）：键 = 命令名，说了话的再加「:代号」。 */
export const PART_ENGINE_SEEN: Record<string, number> = {};
/** 部件引擎的命令经 APIRegistry 走的动作（一步开着 = 追加进去；没开 = 一条一步）。不在底座自带的那一组里（加进去会改掉别的乱走的随机序列），要走的人放进 opts.actions。 */
export const PART_ENGINE_ACTION: WalkAction = Object.freeze({ name: "partEngine", run: (x: Document, r: () => number) => {
  const api = walkApiOf(x), c = partEngineCall(r, x);
  runApiCall(x, api, c);
  const key = `${c.name}${(c.args as { dest?: unknown }).dest !== undefined ? "+dest" : ""}${api.lastComments().length ? `:${api.lastComments()[0].code}` : ""}`;
  PART_ENGINE_SEEN[key] = (PART_ENGINE_SEEN[key] ?? 0) + 1;
} });

/** 开着的命令（元婴返工工单第 3 刀）：做成了几次、被拒了几次（键 = done / refused:<错的名字>）；绑定的反查和读的面对不上的（应该一直是空的）。 */
export const OPEN_COMMAND_SEEN: Record<string, number> = {};
export const OPEN_COMMAND_WRONG: string[] = [];
/** 元婴返工工单第 3 刀（2026-12-18，Claude Opus 5.5）：经文档的票跑一段开着的命令（一步开着 = 追加进去；没开 = 开一步、多半落定、少数取消）。
 *  挑一个带点的定义：点的位置、点边面的 select 逐格写（同一行常常写好几遍）；少数加几个点、少数往 corner.point 里写一个随便的行号（规矩会拒）、
 *  少数写一个坏数（当场抛）；每一段里随机问几行「谁指着它」，绑定的反查和读的面对不上 = 记进 OPEN_COMMAND_WRONG。不在底座自带的那一组里，要走的人放进 opts.actions。 */
export const OPEN_COMMAND_ACTION: WalkAction = Object.freeze({ name: "openCommand", run: (x: Document, r: () => number) => {
  const defs = [...x.reader.guids()].filter((g) => x.reader.table(g, "point") !== undefined);
  if (!defs.length) return;
  const g = defs[Math.floor(r() * defs.length)];
  const program = (tables: OpenTables): null => {
    const pt = tables.table(g, "point")!;
    if (!pt.end || r() < 0.15) pt.addRows(1 + Math.floor(r() * 3), {});
    const pos = pt.column("position");
    // 第 4 刀：三成的开着的命令里位置那一列走整列那一条（writable，原生地写，关的时候比）；一列在一段里只走一条
    const whole = r() < 0.35;
    const put = (row: number, v: readonly number[], part?: number): void => {
      if (!whole) { if (part === undefined) pos.setRow(row, v); else pos.set(row, v[0], part); return; }
      const d = pos.writable();
      if (part === undefined) for (let j = 0; j < 3; j++) d[row * 3 + j] = v[j]; else d[row * 3 + part] = v[0];
    };
    const n = 1 + Math.floor(r() * 20);
    for (let k = 0; k < n; k++) {
      const domain = ["point", "edge", "face"][Math.floor(r() * 3)], t = tables.table(g, domain)!;
      if (!t.end) continue;
      const row = Math.floor(r() * t.end);
      if (!t.alive(row)) continue;
      const u = r();
      if (u < 0.5 && t === pt) put(row, [Math.round(r() * 8e6) - 4e6, Math.round(r() * 8e6) - 4e6, r() < 0.02 ? Infinity : Math.round(r() * 8e6) - 4e6]);
      else if (x.reader.table(g, domain)!.columns().some((c) => c.name === "select")) t.column("select").set(row, r() < 0.02 ? 2 : Math.floor(r() * 2));
      else if (t === pt) put(row, [Math.round(r() * 8e6) - 4e6], Math.floor(r() * 3));
    }
    const cr = tables.table(g, "corner");
    if (cr && cr.end && r() < 0.05) { const row = Math.floor(r() * cr.end); if (cr.alive(row)) cr.column("point").set(row, Math.floor(r() * (pt.end + 3)) - 1); }
    // 绑定的反查 = 读的面的反查
    if (cr) {
      const ref = cr.column("point").referrers!;
      for (let k = 0; k < 3 && pt.end; k++) {
        const target = Math.floor(r() * pt.end), mine: number[] = [], theirs: number[] = [];
        for (let c = ref.first(target); c !== 0; c = ref.next(c)) mine.push(ref.row(c));
        x.reader.referrers(g, "point", target, (domain, column, row) => { if (domain === "corner" && column === "point") theirs.push(row); });
        if (mine.sort((a, b) => a - b).join() !== theirs.sort((a, b) => a - b).join()) OPEN_COMMAND_WRONG.push(`${g} point ${target}: bound [${mine.join()}] vs reader [${theirs.join()}]`);
      }
    }
    return null;
  };
  const h = handOf(x), mine = !x.gestureOpen;
  if (mine) h.beginGesture("walk open command");
  try { h.runOpen([g], program); OPEN_COMMAND_SEEN.done = (OPEN_COMMAND_SEEN.done ?? 0) + 1; }
  catch (e) { const k = `refused:${(e as Error)?.name ?? "?"}`; OPEN_COMMAND_SEEN[k] = (OPEN_COMMAND_SEEN[k] ?? 0) + 1; }
  if (!mine) return;
  if (r() < 0.85) { try { h.commitGesture(); } catch { if (h.ticket.open) h.cancelGesture(); } }
  else h.cancelGesture();
} });

/** 修改器的命令各跑了几次、说了什么（键 = 命令名，说了话的再加「:代号」）。 */
export const MODIFIER_SEEN: Record<string, number> = {};
let modifierFresh = 0;
/** 修改器工单第 2 刀（2026-12-07，Claude Fable 5.2）：modifier.* 经 APIRegistry 走的动作。九成挑文档里真有的 mesh 定义和它清单里真有的条目，参数多半对，
 *  少数乱写（不认识的 type、轴不对、GUID 撞了、指着不在的条目）。不在底座自带的那一组里，要走的人放进 opts.actions。 */
export const MODIFIER_ACTION: WalkAction = Object.freeze({ name: "modifier", run: (x: Document, r: () => number) => {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const meshes = [...x.reader.guids()].filter((g) => { const t = x.reader.find(g, ["geometry_type", "value"]) as Json | undefined; return t === "mesh"; });
  const asset = meshes.length && r() < 0.9 ? pick(meshes) : gid(1 + Math.floor(r() * 6));
  const itemsOf = (g: string): string[] => { const l = x.reader.find(g, ["modifiers", "items"]) as Json | undefined; return Array.isArray(l) ? l.flatMap((it) => (it && typeof it === "object" && !Array.isArray(it) && typeof it.guid === "string" ? [it.guid] : [])) : []; };
  const L = x.reader.find(asset, ["modifiers", "items"]) as Json | undefined;
  const ids = itemsOf(asset);
  const item = ids.length && r() < 0.9 ? pick(ids) : gid(0x720000 + 1 + Math.floor(r() * 3));
  const axis = r() < 0.1 ? "w" : pick(["x", "y", "z"]);
  const k = Math.floor(r() * 12);
  // 细分（工单第 6 刀，2026-12-08）：每一级面数四倍，乱走里只在面还少、清单里还没有细分的时候加，免得越走越大
  const faces = x.reader.has(asset) ? x.reader.table(asset, "face")?.end ?? 0 : 0;
  const hasSub = Array.isArray(L) && L.some((it) => it && typeof it === "object" && !Array.isArray(it) && it.type === "subdivision");
  const sub = !hasSub && faces < 40 && r() < 0.35, levels = r() < 0.1 ? 0 : 1;
  // 按角度平滑（平滑工单第 2 刀，2026-12-15）：永远排在最后；角度偶尔乱写。不另抽随机数（不挪别的动作的那一串），照新铸的号挑
  const smooth = !sub && (modifierFresh + 1) % 4 === 0, angle = [0, 30, 60, 180, 200][(modifierFresh + 1) % 5];
  const addParams: Json | undefined = sub ? (r() < 0.7 ? { levels } : undefined) : smooth ? (r() < 0.7 ? { angle } : undefined) : r() < 0.7 ? { axis } : undefined;
  // 换先后（元婴返工工单第 10 刀，2026-12-18）：清单里有两个以上条目的 mesh 有的话在那里面挑，before 挑另一条；做得成不再靠碰上。
  //   挑中的那一份不是原来的 asset 才多抽随机数（别的动作那一串不挪）；条目一成乱写照旧。
  function moveCall(): ApiCall {
    const many = meshes.filter((g) => itemsOf(g).length >= 2);
    const a = many.length && !many.includes(asset) ? pick(many) : asset;
    const own = a === asset ? ids : itemsOf(a);
    const m = a === asset ? item : pick(own);
    const others = own.filter((g) => g !== m);
    return { name: "modifier.move", args: { asset: a, modifier: m, ...(others.length && r() < 0.6 ? { before: pick(others) } : {}) } };
  }
  const c: ApiCall = k < 5 || !ids.length
    ? { name: "modifier.add", args: { asset, type: r() < 0.1 ? "no-such-modifier" : sub ? "subdivision" : smooth ? "smooth_by_angle" : "mirror", new_modifier: ids.length && r() < 0.1 ? pick(ids) : gid(0x720000 + 16 + ++modifierFresh), ...(addParams !== undefined ? { params: addParams } : {}), ...(r() < 0.2 ? { enabled: false } : {}) } }
    : k < 8 ? { name: "modifier.set", args: { asset, modifier: item, ...(r() < 0.7 ? { params: smooth ? { angle } : { axis } } : {}), ...(r() < 0.5 ? { enabled: r() < 0.8 } : {}) } }
    : k < 9 ? { name: "modifier.apply", args: { asset, modifier: item } }   // 修改器工单第 5 刀（2026-12-08）
    : k < 10 ? moveCall()   // 修改器工单第 6 刀（2026-12-08）
    : { name: "modifier.remove", args: { asset, modifier: item } };
  const api = walkApiOf(x);
  runApiCall(x, api, c);
  const key = `${c.name}${api.lastComments().length ? `:${api.lastComments()[0].code}` : ""}`;
  MODIFIER_SEEN[key] = (MODIFIER_SEEN[key] ?? 0) + 1;
} });

/** UV 系统的命令各跑了几次、说了什么（键 = 命令名，说了话的再加「:代号」）。 */
export const UV_SEEN: Record<string, number> = {};
/** 绘制工单第 5 刀（2026-12-09，Claude Fable 5.2）：uv.* 经 APIRegistry 走的动作。挑一个文档里真有的 mesh 定义：角上还没有 UVMap 这一列 = 先加上（声明照数据契约：凭空 = NaN、夹在几个之间 = linear）；
 *  有了 = 叫 auto_uv.unwrap_pack（方法有时给有时不给（记在 uv_policy 里）、密度有时给有时不给、面有时点名、少数乱写）、auto_uv.pack（面有时点名）、auto_uv.receive（第 29 刀，面点名）、UV 系统的原子 uv.unwrap / uv.pack / uv.unwrap_pack（参数明写）或者 uv.snap（第 15 刀拆了 uv.layout；第 26 刀读政策的搬到 auto uv）。不在底座自带的那一组里，要走的人放进 opts.actions。 */
export const UV_ACTION: WalkAction = Object.freeze({ name: "uv", run: (x: Document, r: () => number) => {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const meshes = [...x.reader.guids()].filter((g) => (x.reader.find(g, ["geometry_type", "value"]) as Json | undefined) === "mesh");
  const guid = meshes.length && r() < 0.95 ? pick(meshes) : gid(1 + Math.floor(r() * 6));
  const corner = x.reader.has(guid) ? x.reader.table(guid, "corner") : undefined, faces = x.reader.has(guid) ? x.reader.table(guid, "face")?.end ?? 0 : 0;
  const has = !!corner?.columns().some((c) => c.name === "UVMap");
  const face = x.reader.has(guid) ? x.reader.table(guid, "face") : undefined, live = Array.from({ length: faces }, (_, i) => i).filter((f) => face!.alive(f));
  // 点名的面：多半是活着的面，少数乱写（不在的行号）
  const some = (): Int32Array => Int32Array.from(new Set(Array.from({ length: 1 + Math.floor(r() * 4) }, () => (live.length && r() < 0.93 ? pick(live) : faces + Math.floor(r() * 3)))));
  const k = Math.floor(r() * 10);
  const c: ApiCall = corner && !has
    ? { name: "document.asset.add_attribute", args: { asset: guid, domain: "corner", spec: { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } }
    : k < 2 ? ((): ApiCall => {   // UV 系统的原子：参数明写（绘制工单第 26 刀）；少数乱写
        const UVMap = r() < 0.08 ? "NoSuchColumn" : "UVMap", method = r() < 0.06 ? "sideways" : "per_face", texel_density = r() < 0.05 ? -1 : 4 + Math.floor(r() * 28), margin = r() < 0.05 ? -1 : Math.floor(r() * 3), more = r() < 0.5 ? { faces: some() } : {};
        const m = r();
        return m < 0.3 ? { name: "uv.unwrap", args: { asset: guid, uv_map: UVMap, method, texel_density, ...more } }
          : m < 0.6 ? { name: "uv.pack", args: { asset: guid, uv_map: UVMap, method, margin, ...more } }
          : { name: "uv.unwrap_pack", args: { asset: guid, uv_map: UVMap, method, texel_density, margin, ...more } };
      })()
    : k < 5 ? { name: "auto_uv.unwrap_pack", args: { asset: guid, uv_map: r() < 0.05 ? "NoSuchColumn" : "UVMap", ...(r() < 0.6 ? { method: (() => { const m = r(); return m < 0.04 ? "sideways" : m < 0.22 ? "manual" : "per_face"; })() } : {}), ...(r() < 0.6 ? { texel_density: r() < 0.05 ? -1 : 4 + Math.floor(r() * 28) } : {}), ...(r() < 0.5 ? { faces: some() } : {}) } }
    : k < 7 ? { name: "auto_uv.pack", args: { asset: guid, uv_map: "UVMap", ...(r() < 0.5 ? { faces: some() } : {}) } }
    : k < 8 ? { name: "auto_uv.receive", args: { asset: guid, uv_map: "UVMap", faces: some() } }   // 绘制工单第 29 刀
    : r() < 0.25 ? { name: r() < 0.5 ? "uv.delete_uvs" : "auto_uv.delete_uvs", args: { asset: guid, uv_map: "UVMap", faces: some() } }   // 绘制返工工单第 10 刀
    : { name: "uv.snap", args: { asset: guid, uv_map: "UVMap", ...(r() < 0.5 ? { faces: some() } : {}) } };
  const api = walkApiOf(x);
  runApiCall(x, api, c);
  const key = `${c.name}${api.lastComments().length ? `:${api.lastComments()[0].code}` : ""}`;
  UV_SEEN[key] = (UV_SEEN[key] ?? 0) + 1;
  // 绘制工单第 6 刀（2026-12-09）：问一句「每一格归谁」才留着一份，每一下之后名单上「留着的 = 从头算的」才比得到它（挪点 = 补，改 UV、长面 = 从头算）；
  //   顺手打一条射线（derived query 不留东西，这里只看它不抛、交的面在最后那一份里）。
  if (!x.gestureOpen && x.reader.has(guid)) {
    texelOwnersOf(x).of(guid, "UVMap");
    const hit = finalSurfaceHit(x, guid, { origin: [4 * r() - 2, 4 * r() - 2, 6], dir: [r() - 0.5, r() - 0.5, -3] }), tri = finalTriMeshOf(x, guid);
    if (hit && (tri === null || typeof tri === "string" || hit.face >= tri.faceRows)) throw new Error(`finalSurfaceHit gave face ${hit.face} that the final triangles do not have`);
  }
} });

/** 对 Selection 的指令各跑了几次、说了什么（键 = 命令名，说了话的再加「:代号」）。 */
export const SELECTION_SEEN: Record<string, number> = {};
let selectionFresh = 0;
/** 部件引擎工单第 5 刀（2026-12-05，Claude Fable 5.2）：selection.* 经 APIRegistry 走的动作。
 *  先从编辑器场景的根顺着部件随机走 0 到 2 段当「现在在哪一层」，一半的时候先用「选」的全选把这一层选上（图元和直接部件），
 *  再叫一条随机的 selection.*：多来一份的 GUID 个数多半对、少数不对；路径少数乱写。不在底座自带的那一组里，要走的人放进 opts.actions。 */
export const SELECTION_ACTION: WalkAction = Object.freeze({ name: "selection", run: (x: Document, r: () => number) => {
  if (!x.reader.has(SCENE)) { runCalls(x, viewLayerCalls(x, r)); return; }
  const api = walkApiOf(x), pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const root = (x.reader.find(SCENE, ["root", "value", "ref"]) as string | undefined) ?? gid(1);
  const layer: string[] = [];
  let at: string | null = root;
  for (let k = Math.floor(r() * 3); k > 0 && at !== null; k--) {
    const L: ReturnType<typeof partsOf> = x.reader.has(at) ? partsOf(x.reader, at) : "unreadable";
    if (L === "unreadable" || !L.length) break;
    const p: { readonly guid: string; readonly asset: { readonly ref: string } } = L[Math.floor(r() * L.length)];
    layer.push(p.guid); at = p.asset.ref;
  }
  if (r() < 0.05) layer.push(pid(9));   // 走不通的路
  const run = (c: ApiCall): void => { runApiCall(x, api, c); };
  if (r() < 0.5) { try { for (const c of wholeLayerCalls(x.reader, SCENE, layer, "all", () => true)) run(c); } catch { /* 场景读不出、路走不通：下面那一条自己会说 */ } }
  const sel = selectionAt(x.reader, SCENE, layer), n = sel ? sel.parts.length : 0;
  const num = () => Math.round((r() * 4 - 2) * 4) / 4, v3 = (): Vec3 => [num(), num(), num()];
  const fresh = () => `00000000-0000-4000-9200-${(++selectionFresh).toString(16).padStart(12, "0")}`;
  const base = { scene: SCENE, active_path: layer };
  let c: ApiCall;
  switch (Math.floor(r() * 6)) {
    case 4: {   // 第 10 刀（2026-12-06）：做成组件 / 创建父物体。新的那一份的摆放一半给（挪、转、缩；偶尔缩放有 0）
      const t: Mutable<PlacementArg> = {};
      if (r() < 0.7) t.position = v3();
      if (r() < 0.4) t.rotation = { axis: pick<Vec3>([[0, 0, 1], [1, 1, 1], v3()]), angle: pick([90, 45, -30, 120]) };
      if (r() < 0.3) t.scale = r() < 0.1 ? [1, 0, 1] : pick<Vec3>([[2, 2, 2], [1, 3, 1], [0.5, 2, 1]]);
      c = { name: "selection.create_parent", args: { ...base, new_asset: r() < 0.05 ? root : gid(0x710000 + ++selectionFresh), new_part: fresh(), ...(r() < 0.5 ? { placement: t } : {}), ...(r() < 0.3 ? { name: "component", ...(layer.length ? { dest_path: layer.slice(0, -1) } : {}) } : {}) } }; break;   // 起了名字的那几次、不在根：给 dest（分离成同级，2026-12-07；不多掷骰子，别的步照旧）
    }
    case 5: {   // 第 10 刀：炸开这一层选着的部件
      let out = 0;
      const L: ReturnType<typeof partsOf> | null = sel ? partsOf(x.reader, sel.owner) : null;
      if (sel && L && L !== "unreadable") for (const g of sel.parts) {
        const it = L.find((q) => q.guid === g), inner: ReturnType<typeof partsOf> = it && x.reader.has(it.asset.ref) ? partsOf(x.reader, it.asset.ref) : "unreadable";
        out += inner === "unreadable" ? 0 : inner.length;
      }
      const child = r() < 0.8 && n > 0;
      c = { name: "selection.explode", args: { ...base, new_parts: Array.from({ length: r() < 0.1 ? out + 1 : out }, fresh), ...(child ? { new_child_assets: Array.from({ length: n }, () => gid(0x710000 + ++selectionFresh)), new_child_parts: Array.from({ length: n }, fresh) } : {}), ...(out % 2 === 1 ? { weld: 0.0001 } : {}) } }; break;   // 出来的部件是单数的那几次带上焊接（2026-12-07；不多掷骰子）
    }
    case 0: {
      const t: Mutable<TransformArg> = {};
      if (r() < 0.7) t.translation = v3();
      if (r() < 0.4) t.rotation = { axis: r() < 0.05 ? [0, 0, 0] : pick<Vec3>([[0, 0, 1], [1, 1, 1], v3()]), angle: pick([90, 45, -30, 120]) };
      if (r() < 0.3) t.scale = pick<Vec3>([[2, 2, 2], [1, 3, 1], [0.5, 2, 1]]);
      c = { name: "selection.transform", args: { ...base, transform: t, ...(r() < 0.5 ? { pivot: v3() } : {}) } }; break;
    }
    case 1: {   // 第 9 刀（2026-12-06）：一半的时候带 dest（从根顺着部件随机走 0 到 2 段的另一层），多半带上新建子物体用的两个 GUID
      const args: Mutable<ApiCommandMap["selection.duplicate"]> = { ...base, new_parts: Array.from({ length: r() < 0.1 ? n + 1 : n }, fresh) };
      if (r() < 0.7) {
        const dest: string[] = [];
        let to: string | null = root;
        // 一半的时候抄到上一层（往上走不会摆出圈）；别的时候从根另走一条路（常常走进选着的部件里面 = 被拒）
        if (layer.length && r() < 0.5) dest.push(...layer.slice(0, -1));
        else for (let k = Math.floor(r() * 3); k > 0 && to !== null; k--) {
          const L: ReturnType<typeof partsOf> = x.reader.has(to) ? partsOf(x.reader, to) : "unreadable";
          if (L === "unreadable" || !L.length) break;
          const p: { readonly guid: string; readonly asset: { readonly ref: string } } = L[Math.floor(r() * L.length)];
          dest.push(p.guid); to = p.asset.ref;
        }
        args.dest_path = dest;
        if (r() < 0.8) { args.new_child_asset = gid(0x710000 + ++selectionFresh); args.new_child_part = fresh(); }
      }
      c = { name: "selection.duplicate", args }; break;
    }
    case 2: c = { name: "selection.delete", args: base }; break;
    default: c = { name: "selection.hide", args: base };
  }
  run(c);
  const key = `${c.name}${(c.args as { dest_path?: unknown }).dest_path !== undefined ? "+dest" : ""}${api.lastComments().length ? `:${api.lastComments()[0].code}` : ""}`;
  SELECTION_SEEN[key] = (SELECTION_SEEN[key] ?? 0) + 1;
} });

export function walkDocument(opts: WalkOptions): WalkReport {
  const every = opts.roundTripEvery ?? 10;
  const done: Record<string, number> = {};
  let steps = 0, threw = 0;
  for (const seed of opts.seeds) {
    const rnd = rng(seed), d = opts.make([WALK_KIT_REGISTRATION, NEW_MESH_REGISTRATION as Registration]);
    let marks: number[] = [];
    let spoiled: string | null = null;   // 掺坏数那一下查出来的毛病（动作自己的抛会被下面的 try 当成「抛了」吞掉，所以另记）
    const command = (r: () => number): Call => (opts.calls && r() < 0.5 ? opts.calls(d, r) : baseCommand(r, d));
    // 显示那一道（第三十三刀）：两个根各一份上游、一个一直跟着账走的假引擎。文档没有部件图那几张登记单 = 不查。
    // 大刀第三十七刀：每个根再开一个吸附的 cache（src/systems/snap/cache.ts）——每一下之后（发布之前、手势开着时也一样）它给的世界 = 从头算的，逐栏比；拾取、吸附两道读它
    let scenes: { root: string; src: AssetSceneSource; follow: SourceMirror; cache: SnapCache; order: Map<string, readonly number[]> }[] = [];
    let ledgers: Ledger[] = [], ownLedgers: Ledger[] = [], ownList: DerivedDataSubscribers | null = null;
    // 大刀第四十三刀：样子每份 document 一份、两个缓存共用；开不了就红（以前包在 try 里、抛了就静默不比吸附，统筹 11-26 拿掉）。没有部件图那张登记单 = 明着不开（照旧不查）。
    if (d.derived.list().some((x) => x.name === "PartGraph")) {
      scenes = [1, 2].map((k) => ({ root: gid(k), src: new AssetSceneSource(d, gid(k)), follow: new SourceMirror(), cache: openSnapCache(d, `Snap${k}`), order: new Map<string, readonly number[]>() }));
      // 大刀第四十五刀：每个根的假引擎手里的那一份进名单（取账 = 跟上上游；全部重拿 = 合上账、下一次整个重拿）
      const helds: HeldCheckLike[] = []; HELD_CHECKS.set(d, helds);
      scenes.forEach((sc, k) => helds.push(listEngineHeld(d, `Engine${k + 1}Held`, sc.src, { takeSource: () => { sc.follow.sync(sc.src); }, refetchSource: () => sc.follow.lose(), held: () => sc.follow.held() })));
      // 每个根一份选中的标记（上岸表第 103 件起是派生数据，名单上 SelectionMarks:<根>，在 ① 照片里比；选区每一下之后照编辑器场景 set 一次）
      for (const sc of scenes) selectionMarksOf(d, sc.root);
      // 第五十二刀：每个根一张实例化物体的表（名单上一行 Instances:<根>，下面 ① 照片里和从头走一遍按路比）；
      //   每张开一本账，每一下之后对账：上次活着的 + 生 − 死 = 现在活着的；生 / 列变了的都活、死的都不活；null = 重新数。根那一行的 id 一直不变（根没了再回来也一样）。
      ledgers = [1, 2].map((k) => { const t = d.occurrences(gid(k)), cur = t.cursor(); cur.take(); return { t, cur, alive: aliveIds(t), root: t.root }; });
      // 测试自己的名单上另开两张同样的表（同一份 document 的读的面和开账的口）：随机「全部重来」走这份名单的 rebuildAll（document 不交 rebuild），
      //   之后旧 id 一个都不许活；这份名单的照片每一下也比
      ownList = new DerivedDataSubscribers();
      const ownTables = new OccurrenceTables({ reader: d.reader, subscribeChanges: (w) => d.subscribeChanges(w), derived: ownList });
      ownLedgers = [1, 2].map((k) => { const t = ownTables.of(gid(k)), cur = t.cursor(); cur.take(); return { t, cur, alive: aliveIds(t), root: t.root }; });
    }
    const startLook = look(d);
    if (opts.opening) { for (const cs of opts.opening) runAny(d, cs); } else
    // 开头先落定一组合法的：1 摆 2、2 摆 3、3 空的、4 空的（部件图上一开始就有东西可查）
    //   上岸表第 99 件：1、2 是 empty（可以挂自己的表）；3、4 是 mesh（真相六列在、一行都没有）。之后不再有中途改类型的动作（几何类型不能直接改写）。
    d.runGesture(defaultOpening());
    const fail = (i: number, what: string, why: string): never => { throw new Error(`walk seed ${seed} step ${i} (${what}): ${why}`); };
    const own: WalkAction[] = [
      { name: "beginGesture", run: (x) => { handOf(x).beginGesture("walk"); marks = []; } },
      { name: "appendCommand", run: (x, r) => { appendAny(x, command(r)); } },
      // 这一格原来是 modifyPreviousCommand（手势工单 2026-12-15 退役）：留一格同样取随机数的「再加一条」，别的测试里「某条命令真做成过几回」的计数靠的随机序列才不至于整个换掉
      { name: "appendCommand", run: (x, r) => { appendAny(x, command(r)); } },
      { name: "insertMark", run: (x) => { marks.push(handOf(x).insertMark()); } },
      { name: "rollbackToMark", run: (x, r) => { const m = marks.length && r() < 0.8 ? marks[Math.floor(r() * marks.length)] : Math.floor(r() * 6) - 1; handOf(x).rollbackToMark(m); } },
      { name: "publishFrame", run: (x) => { handOf(x).publishFrame(); } },
      { name: "commitGesture", run: (x) => { handOf(x).commitGesture(); } },
      { name: "cancelGesture", run: (x) => { handOf(x).cancelGesture(); } },
      { name: "runGesture", run: (x, r) => { const n = 1 + Math.floor(r() * 3), cs: Call[] = []; for (let k = 0; k < n; k++) cs.push(command(r)); runAny(x, cs); } },
      { name: "undo", run: (x) => { x.undo(); } },
      { name: "redo", run: (x) => { x.redo(); } },
      // 第二十四刀第 0 节：重新打开最上面那一条；打开了 = 一个空的手势，样子 = 那一步做之前（手势工单，2026-12-15），只有记号 0
      { name: "reopenGesture", run: (x) => {
        const t0 = x.topHistoryStep(), full0 = t0 === null || x.gestureOpen ? null : deepLook(x, false);
        let under: string | null = null;
        if (full0 !== null) { x.undo(); under = deepLook(x, false); x.redo(); }
        if (!handOf(x).reopenGesture()) return;
        marks = [0];
        if (under !== null && sansOpen(deepLook(x, false)) !== sansOpen(under)) spoiled = "reopenGesture: the gesture did not open on what was there before the step";
      } },
      // 第五十刀：换参数重做上一步。跑出来没变 / 中间抛了 = 文档连历史一格不变；顶替 = 新号在最上面、撤销一次落在撤销原来那一步的地方、重做回来
      { name: "adjustLastGesture", run: (x, r) => {
        const t0 = x.topHistoryStep();
        if (t0 === null || x.gestureOpen || !handOf(x).reopenGesture()) return;
        handOf(x).cancelGesture();
        if (x.topHistoryStep() !== t0) { spoiled = `adjustLastGesture: reopen + cancel moved the top step ${t0} → ${x.topHistoryStep()}`; return; }
        const full0 = deepLook(x);
        x.undo(); const under = deepLook(x, false); x.redo();
        if (deepLook(x) !== full0) { spoiled = "adjustLastGesture: undo + redo of the top step did not come back"; return; }
        const tmp = gid(0xad0000);   // 加了又删 = 跑出来什么都没变。（2026-12-05：以前写的不是 GUID 的样子，靠登记那一层查参数说一句 badArgs 才「什么都没变」；现在元婴不查参数的 schema，给它真的 GUID，这一路才是真的加了又删）
        const k = (r() * 9973) % 1, cs: Call[] =   // 挑中这个动作的那一下和紧跟的这一下相关（种子生成器），取小数部分拆开
          k < 0.2 ? [{ name: "walk.noSuchCommand" }]
          : k < 0.55 ? [{ name: "document.asset.add", args: { asset: tmp, type: "definitions", properties: { name: { value: "tmp" } } } }, { name: "document.asset.delete", args: { assets: [tmp] } }]
          : k < 0.75 ? [{ name: "document.asset.add", args: { asset: gid(0xae0000 + ++adjustExtra), type: "definitions", properties: { name: { value: "extra" } } } }]   // 加一个新的 = 一定顶替
          : Array.from({ length: 1 + Math.floor(r() * 2) }, () => command(r));
        if (x.canRedo()) ADJUST_SEEN.redoEndBusy++;   // 没变 / 抛了两条路下面比 deepLook（含 canRedo）：重做了人家的步 = 样子变了 = 红
        let out: number | null = null, threw = false;
        try { out = adjustAny(x, t0, cs); } catch { threw = true; }
        if (threw || out === null) {
          ADJUST_SEEN[threw ? "threw" : "nothing"]++;
          if (deepLook(x) !== full0) spoiled = `adjustLastGesture (${threw ? "threw" : "nothing changed"}): the document or its history changed`;
          return;
        }
        if (out === t0) { spoiled = `adjustLastGesture replaced step ${t0} and gave the same id back`; return; }
        ADJUST_SEEN.replaced++;
        if (x.topHistoryStep() !== out) { spoiled = `adjustLastGesture: it gave step ${out} but the top is ${x.topHistoryStep()}`; return; }
        const nowData = deepLook(x, false);
        x.undo();
        if (deepLook(x, false) !== under) { spoiled = "adjustLastGesture: one undo after it did not land where undoing the old step did"; return; }
        x.redo();
        if (deepLook(x, false) !== nowData) spoiled = "adjustLastGesture: redo after that undo did not come back";
      } },
      { name: "select", run: (x, r) => runCalls(x, selectCalls(x, r)) },          // 大刀第三十五刀：选区（点 / 边 / 面表上的 select 列）
      { name: "viewLayer", run: (x, r) => runCalls(x, viewLayerCalls(x, r)) },    // 大刀第三十五刀：编辑器场景的 view_layer
      { name: "partProperty", run: (x, r) => runCalls(x, [setPropertyCall(r, x, () => gid(1 + Math.floor(r() * 6)), () => pid(1 + Math.floor(r() * 5)), () => [1, "a", null][Math.floor(r() * 3)] as Json)]) },   // 大刀第三十五刀：多给 document.part.set_property 几次（盖在真部件上）
      { name: "saveAndConfirm", run: (x, r) => { r(); const s = fileOf(x).freeze(); if (r() < 0.85) fileOf(x).confirm(s); else fileOf(x).discard(s); } },
    ];
    const spoil = badNumbers((why) => { spoiled = why; });
    const all = [...own, ...(opts.actions ?? [])];
    const script = opts.script;
    // 第五十六刀：剧本的一下变成一个动作（一笔 = 跑、退回开头、照原参数再跑、比、落定；拒了 = 什么都没变）
    const scripted = (s: ScriptStep): WalkAction => ({ name: s.name, run: (x) => {
      s.before?.(x);
      if (s.run) { s.run(x); return; }
      const cs = typeof s.calls === "function" ? s.calls(x) : s.calls ?? [];
      const before = deepLook(x), msg = (e: unknown) => String((e as Error)?.message ?? e);
      let refused: unknown = null;
      handOf(x).beginGesture(`script ${s.name}`);
      const outs1: unknown[] = [];
      try { for (const c of cs) { outs1.push(appendAny(x, c)); outs1.push(lastSaidOf(x)); } } catch (e) { refused = e; }
      if (refused === null) {
        const look1 = deepLook(x, false);
        handOf(x).rollbackToMark(0);
        const outs2: unknown[] = [];
        try { for (const c of cs) { outs2.push(appendAny(x, c)); outs2.push(lastSaidOf(x)); } } catch (e) { spoiled = `${s.name}: running the same commands again after going back to the start threw ${msg(e)}`; }
        if (spoiled === null && J(outs2) !== J(outs1)) spoiled = `${s.name}: going back to the start and running the same commands again gave ${J(outs2)}, the first time ${J(outs1)}`;
        else if (spoiled === null && deepLook(x, false) !== look1) spoiled = `${s.name}: going back to the start and running the same commands again left a different document (rows included): ${firstDiff(look1, deepLook(x, false))}`;
        if (spoiled === null) try { handOf(x).commitGesture(); } catch (e) { refused = e; }
      }
      if (x.gestureOpen) handOf(x).cancelGesture();
      if (spoiled !== null) return;
      if (refused !== null) {
        if (deepLook(x) !== before) spoiled = `${s.name}: refused (${msg(refused)}) but the document or its history changed: ${firstDiff(before, deepLook(x))}`;
        else if (s.expect !== "refused") spoiled = `${s.name}: refused: ${msg(refused)}`;
      } else if (s.expect === "refused") spoiled = `${s.name}: should have been refused`;
      else if (typeof s.expect === "object") {
        const code = s.expect.said, said = outs1.filter((o) => Array.isArray(o)).flat() as { code?: string }[];
        if (!said.some((c) => c?.code === code)) spoiled = `${s.name}: should have said ${code}, said ${J(said)}`;
        else if (deepLook(x) !== before) spoiled = `${s.name}: said ${code} but the document or its history changed: ${firstDiff(before, deepLook(x))}`;
      }
    } });
    const nSteps = script ? script.length : opts.steps;
    for (let i = 0; i < nSteps; i++) {
      // 手势开着时多半做手势里的口，关着时多半开一个或者 runGesture
      let a: WalkAction;
      if (script) a = scripted(script[i]);
      else if (rnd() < 0.08) a = spoil;   // 掺坏数：每一下先有 8% 的机会（手势开着、关着都一样）
      else if (d.gestureOpen) a = rnd() < 0.85 ? own[1 + Math.floor(rnd() * 7)] : all[Math.floor(rnd() * all.length)];
      else a = rnd() < 0.6 ? pickOf(own, ["beginGesture", "runGesture", "runGesture", "undo", "redo", "saveAndConfirm"], rnd) : all[Math.floor(rnd() * all.length)];
      done[a.name] = (done[a.name] ?? 0) + 1;
      steps++;
      // 上岸表第 95 件（2026-11-29 Claude Fable 5.2；照壳的做法）：行号反查什么时候放由上面说。没有手势开着时偶尔把建着的某一样放掉
      //   （放了只是下次问到重建；之后照常对账 = 「扔了不会错」）。用自己的一串随机数（不动乱走那一串）。
      if (!d.gestureOpen && (i * 2654435761 >>> 0) % 5 === 0) {
        const built = d.thingsWithRowReferrers();
        if (built.length) d.releaseRowReferrers(built[(i * 40503 >>> 0) % built.length]);
      }
      try { a.run(d, rnd); } catch { threw++; }
      if (spoiled !== null) fail(i, a.name, spoiled);
      // 第五十二刀：自己的一串随机数（不动乱走那一串，乱走的覆盖面不变）——
      //   ⑴ 定义自己的摆放 / 藏 / 锁 / 层（没有手势开着时落定一步；occurrence 的表要跟着它重算）；
      //   ⑵ occurrence 的表从头来过 = 所有 id 都换（留着旧 id 的 = 红）；之后 ① 的照片照样和从头走的一样
      // 剧本（第五十六、五十七刀）写死、不随机：这两样随机顺带的不跑——它们夹在剧本这一下和它自己的查法之间，查法看到的就不只是这一下了（第 15 下必中，曾被当成 adjustLastGesture 盖错戳）
      if (scenes.length && !script) {
        const side = rng(seed * 15485863 + i);
        if (!d.gestureOpen && side() < 0.15) { try { d.runGesture([ownPropertyCall(side, d)]); } catch { threw++; } done.ownProperty = (done.ownProperty ?? 0) + 1; }
        if (ownList && side() < 0.05) {
          const was = ownLedgers.map((l) => [...aliveIds(l.t).keys()]);   // 每张表自己的 id（两张表的 id 互不相干，同一个数在另一张表里可以是别的行）
          ownList.rebuildAll();
          ownLedgers.forEach((l, k) => { const kept = was[k].filter((id) => l.t.alive(id)); if (kept.length) fail(i, "rebuildInstances", `${kept.length} of ${was[k].length} ids lived through a rebuild of instances of ${l.t.asset(l.t.root)}`); });
          for (const l of ownLedgers) l.root = l.t.root;   // 从头来过 = 根那一行也换了 id
          done.rebuildInstances = (done.rebuildInstances ?? 0) + 1;
        }
        // 上岸表第 94 件（user 11-29：乱走里中途随机把派生数据全扔掉「可以」、文档加这个口「加」）：document 自己的名单全部扔掉——真在用的那几样（部件图、依赖图、
        //   occurrence 的表、摆放表、三角形的缓存、吸附对象、吸附的世界、屏幕索引）和行号反查。之后什么都照常对账：扔了只会慢、不会错（派生数据的前提二）。
        //   有手势开着时也扔。occurrence 的表的 id 全换：旧 id 一个都不许活；账本从头数（表的账交 null）。
        if (side() < 0.05) {
          const was = ledgers.map((l) => [...aliveIds(l.t).keys()]);
          for (const r of d.derived.rebuildAll()) if (r.error !== null) fail(i, "discardAllDerived", `${r.name}: rebuild() threw ${String((r.error as Error)?.message ?? r.error)}`);
          ledgers.forEach((l, k) => { const kept = was[k].filter((id) => l.t.alive(id)); if (kept.length) fail(i, "discardAllDerived", `${kept.length} of ${was[k].length} ids lived through discarding all derived data (instances of ${l.t.asset(l.t.root)})`); });
          for (const l of ledgers) l.root = l.t.root;
          for (const sc of scenes) sc.order.clear();   // 先后稳定是按 id 比的，id 全换了
          done.discardAllDerived = (done.discardAllDerived ?? 0) + 1;
        }
        // 上岸表第 111 件（2026-11-30 Claude Fable 5.2）：随机叫财政部一次「一步落定了」，根随机挑 gid(1) / gid(2)——不在那一棵部件树里的几何，留着的派生数据放掉
        //   （另一个根的假引擎还读着的也放）。有手势开着时也叫。之后什么都照常对账：扔了只会慢、不会错。
        if (side() < 0.1) {
          try { openResourceManagement(d, gid(1 + Math.floor(side() * 2))).stepSettled(); }
          catch (e) { fail(i, "resourceManagement", `stepSettled() threw ${String((e as Error)?.message ?? e)}`); }
          done.resourceManagement = (done.resourceManagement ?? 0) + 1;
        }
        if (ownList) for (const p of ownList.photos()) if (p.error !== null || JSON.stringify(p.snapshot) !== JSON.stringify(p.scratch)) fail(i, "ownInstances", `table ${p.name} on the test's own list: ${p.error !== null ? `threw ${String(p.error)}` : "its snapshot differs from a recount from scratch"}`);
        for (const l of [...ledgers, ...ownLedgers]) {
          const why = checkLedger(l); if (why !== null) fail(i, "instanceLedger", why);
          // 根那样东西没了 = 根那一行标着找不到；回来了 = 同一个 id（checkLedger 比着）。数一下走到过没有
          const gone = l.t.missing(l.t.root);
          if (gone) done.instanceRootGone = (done.instanceRootGone ?? 0) + 1;
          else if (l.rootWasGone) done.instanceRootBack = (done.instanceRootBack ?? 0) + 1;
          l.rootWasGone = gone;
        }
        done.instanceLedger = (done.instanceLedger ?? 0) + 1;
      }
      // ⓪ 吸附：没变再问 = 同一个对象。「留着的世界 = 从头摆的」归名单那两行（Snap1World / Snap1ScreenIndex …），在下面 ① 照片里比（大刀第四十三刀删掉这里手写的那一段）。
      // 第五十五刀（edited 2026-11-27 by Claude Opus 5.5）：在哪一层问也随机——根、真部件拼的路径、表上没有的路径（层级档按表算，要和从头按路径算的一样）；
      //   名单上 <name>World 那一行照最后问的这一层拍照比（以前这里总问根，嵌套的层从没比过）。自己的一串随机数，不动乱走那一串。
      const ar = rng(seed * 104729 + i), an = Math.floor(ar() * 3), ap: string[] = [];
      for (let k = 0; k < an; k++) ap.push(pid(1 + Math.floor(ar() * 5)));
      for (const sc of scenes) {
        let w1;
        try { w1 = sc.cache.world(sc.root, ap); } catch { continue; }   // 摆不出来（根不在等）= 不比（同删掉的那一段）
        if (sc.cache.world(sc.root, ap) !== w1) fail(i, a.name, `snap cache from ${sc.root} at [${ap.join(",")}]: asking again with nothing written gave a different object`);
      }
      // ① 照片：比之前，有手势开着就先发布一帧（听发布的表才跟得上）
      if (d.gestureOpen) handOf(d).publishFrame();
      for (const sc of scenes) selectionMarksOf(d, sc.root).selection.set(selectionView(d.reader, SCENE, ap));
      for (const sc of scenes) { selectionMarksOf(d, sc.root).current(); for (const pool of sc.src.pools()) geometryBoundsOf(d).get(pool); }   // 问一句才留、照片里才比得到（几何的外框只有选中了部件才会被问到）
      for (const p of d.derived.photos()) {
        if (p.error !== null) fail(i, a.name, `table ${p.name}: taking its photos threw ${String((p.error as Error)?.message ?? p.error)}`);
        if (J(p.snapshot) !== J(p.scratch)) fail(i, a.name, `table ${p.name}: its snapshot differs from a recount from scratch\n  snapshot ${J(p.snapshot)}\n  scratch  ${J(p.scratch)}`);
      }
      for (const h of heldChecksOf(d)) {   // 显示那一层的两种对照：不上名单（上岸表第 93 件），这里自己比
        let snap: unknown, scr: unknown;
        try { snap = h.snapshot(); scr = h.scratch(); } catch (e) { fail(i, a.name, `held ${h.name}: taking its photos threw ${String((e as Error)?.message ?? e)}`); continue; }
        if (J(snap) !== J(scr)) fail(i, a.name, `held ${h.name}: its snapshot differs from a recount from scratch\n  snapshot ${J(snap)}\n  scratch  ${J(scr)}`);
      }
      // ①½ 显示那一道：「跟着账走的 = 从头问的」归那两种对照（Engine1Held / Engine2Held），在上面 ① 照片里比（大刀第四十五刀删掉这里手写的那一段）；这里只剩反查
      for (const sc of scenes) {
        if (!d.gestureOpen) { const t = d.occurrences(sc.root), next = new Map<string, readonly number[]>(); for (const pool of sc.src.pools()) { const pl = sc.src.placements(pool);
          // 第五十四刀：先后稳定 = 上一次也在的两行，先后不变（不再是 id 从小到大）
          { const was = sc.order.get(pool), now = [...pl.ids]; next.set(pool, now);
            if (was) { const at = new Map(was.map((id, k) => [id, k])); let last = -1; for (const id of now) { const k = at.get(id); if (k === undefined) continue; if (k < last) fail(i, a.name, `scene from ${sc.root}: placements of ${pool} reordered two rows that were there last time ([${was.join(",")}] → [${now.join(",")}])`); last = k; } } }
          for (let k = 0; k < pl.count; k++) {
          const id = pl.ids[k] as OccurrenceId, at = sc.src.placementOf(t.path(id));
          if (!at || at.pool !== pool || at.id !== id) fail(i, a.name, `scene from ${sc.root}: placementOf(path of placement ${k} of ${pool}, row ${id}) = ${J(at)}`);
          if (t.asset(id) !== pool) fail(i, a.name, `scene from ${sc.root}: placement ${k} of ${pool} is row ${id}, which places ${t.asset(id)}`);
          { const m = t.matrix(id); for (let j = 0; j < 12; j++) if (!Object.is(pl.matrices[12 * k + j], m[j])) { fail(i, a.name, `scene from ${sc.root}: placement ${k} of ${pool} (row ${id}): its matrix differs from the row's at ${j}`); break; } }   // 第五十四刀：矩阵成批读，对上那一行
        } } sc.order = next; }
        const why = pickCheck(d, sc.root, sc.src, sc.cache, rng(seed * 7919 + i));   // 自己的一串随机数：不动乱走那一串
        if (why) fail(i, a.name, `pick from ${sc.root}: ${why}`);
        const why2 = snapCheck(d, sc.root, sc.src, sc.cache, rng(seed * 6007 + i));   // 吸附那一道（大刀第三十六刀）：自己的一串随机数
        if (why2) fail(i, a.name, `snap from ${sc.root}: ${why2}`);
      }
      // ①¾ 四样解释和笨办法比（自己的一串随机数）
      { const why = explainCheck(d.reader, [gid(1), gid(2)], rng(seed * 104729 + i)); if (why) fail(i, a.name, `explanations: ${why}`); }
      // ② 规矩从头查是空的：只在没有手势开着时查（手势里的样子可以暂时不合规矩，规矩是落定前才查）
      if (!d.gestureOpen) { const ps = d.checkRules(); if (ps.length) fail(i, a.name, `checkRules() is not empty: ${J(ps)}`); }
      // 第五十六刀：剧本这一条自己要查的（别的通用检查都过了之后、撤到头之前：撤到开头场景整个没了，重做回来的行是新生的，id 换了）
      if (script?.[i].check) { const why = script[i].check!(d); if (why) fail(i, a.name, why); }
      // ③ 撤到头 = 开头的样子，撤了几步重做几步 = 刚才的样子
      if (!d.gestureOpen && (i + 1) % every === 0) {
        const now = look(d);
        let n = 0;
        while (d.canUndo()) { d.undo(); n++; }
        const h = look(d);
        if (h !== startLook) fail(i, a.name, `undoing to the start does not give the start: ${firstDiff(startLook, h)}`);
        for (let k = 0; k < n; k++) d.redo();   // 撤了几步就重做几步（走之前可能还有可以重做的，不越过去）
        const back = look(d);
        if (back !== now) fail(i, a.name, `redoing as many steps as were undone does not give what was there before undoing: ${firstDiff(now, back)}`);
      }
    }
  }
  return Object.freeze({ steps, threw, done: Object.freeze({ ...done }) });
}
/** 拾取：给了索引和不给（全扫）交回的逐字一样；不一样 = 说明。 */
function pickSame(world: ReturnType<SnapCache["world"]>, ix: ReturnType<SnapCache["index"]>, cam: OrbitCamera, vp: { w: number; h: number }, x: number, y: number, opts: Parameters<typeof pickAt>[6]): string | null {
  const a = J(pickAt(world, ix, cam, vp, x, y, opts)), b = J(pickAt(world, null, cam, vp, x, y, opts));
  return a === b ? null : `at (${x}, ${y}) ${J(opts)} the screen index gave ${a}, a full scan gave ${b}`;
}
/** 拾取那一道：挑一处画出来的面，从它前面 1 米朝它看，pickAt（只拾面）必须交回一张面、点中的地方不比它远。没有画出来的面 = 不查。不对 = 交回说明。 */
function pickCheck(d: Document, root: string, src: AssetSceneSource, cache: SnapCache, r: () => number): string | null {
  const cands: { pool: string; g: PoolGeometry; m: Float64Array; n: number }[] = [];
  for (const pool of src.pools()) {
    const g = src.geometry(pool), pl = src.placements(pool);
    if (g && g.tris.face.length && pl.count) cands.push({ pool, g, m: pl.matrices, n: pl.count });
  }
  if (!cands.length) return null;
  // 修改器工单第 6 刀（2026-12-08，Claude Fable 5.2）：开了细分的定义画的是光滑的那一份、点得中的是粗的那一份（两份表不一样），
  //   「正对着画出来的面一定点得中、不比它远」对它不成立（粗的那一份里切不开的面，分细之后画得出来）。画面里有这样的定义 = 这一下不查。
  for (const x of cands) { try { const a = derivedAttributesOf(d).get(x.pool); if (a.final !== a.traceable) return null; } catch { /* 读不出：照原来的查 */ } }
  const c = cands[Math.floor(r() * cands.length)], k = Math.floor(r() * c.n), m = c.m.subarray(12 * k, 12 * k + 12);
  const pos = c.g.tris.attributes.position.array, nt = c.g.tris.face.length;
  const w = (j: number) => [0, 1, 2].map((a) => m[4 * a] * pos[3 * j] + m[4 * a + 1] * pos[3 * j + 1] + m[4 * a + 2] * pos[3 * j + 2] + m[4 * a + 3]);
  for (let tries = 0; tries < 8; tries++) {
    const t = Math.floor(r() * nt), [A, B, C] = [w(3 * t), w(3 * t + 1), w(3 * t + 2)];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], nl = Math.hypot(nx, ny, nz);
    if (!(nl > 1e-12)) continue;   // 退化的三角形：换一个
    const ctr = { x: (A[0] + B[0] + C[0]) / 3, y: (A[1] + B[1] + C[1]) / 3, z: (A[2] + B[2] + C[2]) / 3 };
    const cam = new OrbitCamera();
    cam.projection = "persp"; cam.target = ctr; cam.halfH = Math.tan(cam.fovY / 2) * 1;   // 眼睛离中心 1 米
    cam.yaw = Math.atan2(ny, nx); cam.pitch = Math.max(-1.5, Math.min(1.5, Math.asin(nz / nl)));   // 正朝上 / 下时相机的「右」算不出：斜一点，眼睛照样在面的正面
    const vp = { w: 800, h: 600 }, eye = cam.eye();
    const world = cache.world(root, []), ix = cache.index(world, cam, vp);   // 大刀第三十七刀：读留着的世界 + 屏幕索引
    const only = { tolerance: 0, kinds: { points: false, edges: false } };
    const hit = pickAt(world, ix, cam, vp, vp.w / 2, vp.h / 2, only);
    // 有索引和没索引交回的一样：正中（只拾面）+ 两处随机的地方（点、边、面都拾，容差 8）
    for (const [x, y, o] of [[vp.w / 2, vp.h / 2, only], [r() * vp.w, r() * vp.h, { tolerance: 8 }], [vp.w / 2 + (r() - 0.5) * 40, vp.h / 2 + (r() - 0.5) * 40, { tolerance: 8 }]] as const) {
      const why = pickSame(world, ix, cam, vp, x, y, o); if (why) return why;
    }
    const far = Math.hypot(ctr.x - eye.x, ctr.y - eye.y, ctr.z - eye.z);
    if (!hit) return `looking from 1 m in front of a drawn face (pool ${c.pool}, placement ${k}, triangle ${t} of face ${c.g.tris.face[t]}) at its centre, pickAt found nothing`;
    if (hit.domain !== "face") return `pickAt with only faces on gave a ${hit.domain}`;
    const got = Math.hypot(hit.at.x - eye.x, hit.at.y - eye.y, hit.at.z - eye.z);
    if (got > far * (1 + 1e-9) + 1e-9) return `pickAt hit ${J(hit)} at ${got} m from the eye, farther than the face centre (${far} m; pool ${c.pool}, face ${c.g.tris.face[t]})`;
    return null;
  }
  return null;
}
/** 两个样子第一处不一样的地方（给错用）。 */
function firstDiff(a: string, b: string): string {
  const A = JSON.parse(a) as [string, unknown, unknown][], B = JSON.parse(b) as [string, unknown, unknown][];
  const m = new Map(B.map((x) => [x[0], x] as const));
  for (const x of A) { const y = m.get(x[0]); if (!y) return `${x[0]} is gone`; if (J(x) !== J(y)) return `${x[0]} was ${J(x)}, now ${J(y)}`; }
  for (const y of B) if (!A.some((x) => x[0] === y[0])) return `${y[0]} appeared: ${J(y)}`;
  return "same assets, different order";
}
function pickOf(xs: readonly WalkAction[], names: readonly string[], rnd: () => number): WalkAction {
  const n = names[Math.floor(rnd() * names.length)];
  return xs.find((x) => x.name === n)!;
}
