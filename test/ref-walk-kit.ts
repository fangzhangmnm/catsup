// test/ref-walk-kit.ts —— 大刀第十三刀（改）测试共用：随机走 + 笨办法（不叫 .test.ts，测试文件从这里拿，互相不 import）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 1 段；走法从第 1 段的 test/dependency-graph.test.ts 搬来，检查改成三个口）。
// 走法：直接写的手势和命令手势混着走。直接写 = 插删项、换 asset、换 override（含里面更深的一处）、整张换（含 guid 重了、一项认不出、不是清单）、
//   加删东西、拷、换引用、parts 以外的键和它里面、第十二刀记下的那个顺序（一步里新建或复制 → 改它里面的一处引用 → 删掉它）；
//   命令 = 七条部件命令 + 三条引用的命令 + add / remove / setProp，手势里跑成几条命令之后再跑一条失败的。另有发一帧、落定、取消、do、撤销、重做、规矩拒。
//   全程不调 rebuildRefs()。
// 三个口：setup = 装好起头的东西之后（接两张图）；published = 每次可能发布过之后；midStep = 一步开着、刚做完一下之后（写、跑、预演、失败、被拒、发帧）。
// 笨办法：把每样东西的 JSON 翻一遍，自己写，不从 lib 里拿。
// 第 2 段加：接线（graphs / wired，照施工单「接线的先后」）、两张表四个读法对笨办法（compareDep / compareParts）、dumpTables、placeCounts。
import { eq } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetReader, AssetWorkpiece, AssetWriter, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { PartGraph, PlaceChanges, registerPartCommands, type PartReads } from "../lib/expansion/index.ts";
import { DependencyGraph, registerDependencyCommands, repoint, type DepReads } from "../lib/dependency/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

export const J = (v: unknown) => JSON.stringify(v);
export const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
export type Doc = { [k: string]: Json };
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const isObj = (v: unknown): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
export const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const KEEP_OUT = new Set(["_type", "_etag", "_timestamp"]);

// ---- 笨办法：引用（依赖图用） ----
/** 一个值里的引用：恰好一个键 ref、值是字符串的对象，任何深度；depth 0 = 这个引用就是这个值本身。 */
export function refsWithDirect(v: unknown, f: (g: Guid, direct: boolean) => void, depth = 0): void {
  if (v === null || typeof v !== "object") return;
  if (Array.isArray(v)) { for (const e of v) refsWithDirect(e, f, depth + 1); return; }
  const ks = Object.keys(v);
  if (ks.length === 1 && ks[0] === "ref" && typeof (v as Doc).ref === "string") { f((v as Doc).ref as Guid, depth === 0); return; }
  for (const k of ks) refsWithDirect((v as Doc)[k], f, depth + 1);
}
/** 一处引用写成一行字（图上读到的和笨办法数的都写成这样再比）。 */
export const enc = (user: Guid, key: string, item: unknown, field: string | null, direct: boolean, target: Guid) =>
  [user, key, item === null ? "-" : `${typeof item}:${String(item)}`, field ?? "-", direct ? 1 : 0, target].join("|");
/** 每一处引用（照 B：登记过的键成清单 = 数组、每项是字典、有 by 字段、值是字符串或有限的数，可以重）。排好序。 */
export function bruteRefs(r: AssetReader, keyed: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  for (const g of r.guids()) {
    const d = (r.find(g, []) as AssetDoc | undefined) as Doc;
    for (const k of Object.keys(d)) {
      if (KEEP_OUT.has(k)) continue;
      const v = d[k], by = keyed[k];
      const list = by !== undefined && Array.isArray(v) && v.every((it) => isObj(it) && Object.prototype.hasOwnProperty.call(it, by) && (typeof it[by] === "string" || (typeof it[by] === "number" && Number.isFinite(it[by]))));
      if (list) { for (const it of v as Doc[]) for (const f of Object.keys(it)) refsWithDirect(it[f], (t, direct) => out.push(enc(g, k, it[by], f, direct, t))); }
      else refsWithDirect(v, (t, direct) => out.push(enc(g, k, null, null, direct, t)));
    }
  }
  return out.sort(byStr);
}
/** 两份排好的多重集合的差，写成 "+行" / "-行"，排好序。 */
export function msDiff(before: readonly string[], after: readonly string[]): string[] {
  const n = new Map<string, number>();
  for (const x of before) n.set(x, (n.get(x) ?? 0) - 1);
  for (const x of after) n.set(x, (n.get(x) ?? 0) + 1);
  const out: string[] = [];
  for (const [x, c] of n) for (let i = 0; i < Math.abs(c); i++) out.push(`${c > 0 ? "+" : "-"}${x}`);
  return out.sort(byStr);
}
/** 一样东西指着谁、各几次（依赖图的笨办法）。 */
export function bruteUses(r: AssetReader): Map<Guid, Map<Guid, number>> {
  const m = new Map<Guid, Map<Guid, number>>();
  for (const g of r.guids()) {
    const d = (r.find(g, []) as AssetDoc | undefined) as Doc, row = new Map<Guid, number>();
    for (const k of Object.keys(d)) if (!KEEP_OUT.has(k)) refsWithDirect(d[k], (t) => row.set(t, (row.get(t) ?? 0) + 1));
    if (row.size) m.set(g, row);
  }
  return m;
}

// ---- 笨办法：部件（部件图用；照走法的认法：不是数组、或者有一项认不出 = 没有部件；guid 重了照样都算） ----
export function readableParts(d: Doc): boolean {
  const L = d.parts;
  if (!Array.isArray(L)) return false;
  for (const it of L) {
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.asset) || J(Object.keys(it.asset)) !== '["ref"]' || typeof it.asset.ref !== "string") return false;
    if (Object.prototype.hasOwnProperty.call(it, "override") && !isObj(it.override)) return false;
  }
  return true;
}
/** owner → asset → 摆几次。 */
export function brutePlaces(r: AssetReader): Map<Guid, Map<Guid, number>> {
  const m = new Map<Guid, Map<Guid, number>>();
  for (const g of r.guids()) {
    const d = (r.find(g, []) as AssetDoc | undefined) as Doc;
    if (!d || !Object.prototype.hasOwnProperty.call(d, "parts") || !readableParts(d)) continue;
    const row = new Map<Guid, number>();
    for (const it of d.parts as Doc[]) { const asset = (it.asset as Doc).ref as Guid; row.set(asset, (row.get(asset) ?? 0) + 1); }
    if (row.size) m.set(g, row);
  }
  return m;
}

const BAD: Rule = { name: "no-bad", check: (r, c) => { const out = []; for (const g of c ? c.assets.keys() : r.guids()) if ((r.find(g, []) as AssetDoc | undefined)?.bad === true) out.push({ rule: "no-bad", guid: g, detail: "bad" }); return out; } };

export interface WalkCtx { readonly aw: AssetWorkpiece; readonly rand: () => number; count(n: string): void }
export interface WalkHooks {
  /** 额外的规矩（走法自己装一条「bad 不许」）。 */
  readonly rules?: (w: WalkCtx) => readonly Rule[];
  /** 装好起头的东西之后。 */
  setup(w: WalkCtx): void;
  /** 每次可能发布过之后。 */
  published(what: string): void;
  /** 一步开着、刚做完一下之后。 */
  midStep?(what: string): void;
}

/** 随机走。交回走到了哪些（名字 → 次数）。 */
export function refWalk(seed: number, steps: number, hooks: WalkHooks): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  let ctx: WalkCtx | null = null;
  const extra = hooks.rules ? hooks.rules({ get aw() { return ctx!.aw; }, rand: R0, count }) : [];
  const k = fresh({ rules: [BAD, ...extra] }), A = k.aw, r = A.reader, W: AssetWriter = A.writer, g = A.gestures, h = A.history;
  ctx = { aw: A, rand: R0, count };
  registerPartCommands(k.reg); registerDependencyCommands(k.reg); registerAssetCommands(k.reg);
  let pn = 0, an = 20;
  const ref = (x: Guid): Json => ({ ref: x });
  const someGuid = (): Guid => (R0() < 0.85 ? pick([...r.guids(), gid(1)]) : gid(0xf0 + Math.floor(R0() * 2)));
  const item = (asset: Guid): Doc => ({ guid: P(++pn), asset: { ref: asset }, ...(R0() < 0.4 ? { override: R0() < 0.5 ? { transform: { position: [1, 0, 0] } } : { material: ref(someGuid()) } } : {}), ...(R0() < 0.1 ? { note: [ref(someGuid())] } : {}) });
  for (let i = 1; i <= 8; i++) {
    const ps: Doc[] = [];
    for (let j = 0; j < 3; j++) if (R0() < 0.6) { const t = i + 1 + Math.floor(R0() * 4); ps.push({ guid: P(++pn), asset: { ref: t <= 8 ? gid(t) : gid(0xf0) } }); }
    if (ps.length && R0() < 0.15) ps.push({ ...ps[0], asset: { ref: gid(1 + Math.floor(R0() * 8)) } });   // load 进来就有 guid 重了的
    A.load.asset(gid(i), { _type: "plain", _etag: null, _timestamp: null, ...(ps.length || R0() < 0.5 ? { parts: ps } : {}), ...(R0() < 0.5 ? { link: { ref: gid(1 + Math.floor(R0() * 8)) } } : {}), ...(R0() < 0.3 ? { deep: { a: [{ ref: gid(1 + Math.floor(R0() * 8)) }, 1] } } : {}) } as never);
  }
  hooks.setup(ctx);

  const partGuids = (X: Guid): Guid[] => { const L = (r.find(X, []) as AssetDoc | undefined)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isObj(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const write = (p: U.WritePass): string => {
    const n = pick(["insert", "insert", "delPart", "setOf", "setOf", "setOverride", "overrideDeep", "itemNote", "whole", "delParts", "add", "remove", "copy", "repoint", "own", "ownDeep", "ownInner", "ownInner", "bad", "bad", "seq", "seq", "inPlace", "inPlace", "inPlace"]);   // bad 两份：加了 inPlace 之后「规矩拒了」别被摊薄
    const X = someGuid(), ps = partGuids(X), I = ps.length ? pick(ps) : P(999);
    switch (n) {
      case "insert": {
        if (!Array.isArray((r.find(X, []) as AssetDoc | undefined)?.parts)) W.put(p, X, [], ["parts"], [[]]);
        W.insert(p, X, ["parts"], [item(someGuid())], { by: "guid", ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) }); break;
      }
      case "delPart": W.delete(p, X, ["parts"], [I], { by: "guid" }); break;
      case "setOf": W.put(p, X, ["parts"], [I], [R0() < 0.85 ? ref(someGuid()) : R0() < 0.5 ? { ref: 5 } : { ref: someGuid(), x: 1 }], { by: "guid", sub: ["asset"] }); break;
      case "setOverride": if (R0() < 0.3) W.delete(p, X, ["parts"], [I], { by: "guid", sub: ["override"] }); else W.put(p, X, ["parts"], [I], [R0() < 0.6 ? { material: ref(someGuid()) } : [1]], { by: "guid", sub: ["override"] }); break;
      case "overrideDeep": {   // override 里更深的一处
        if (!isObj((r.find(X, ["parts", { by: "guid", is: I }]) as Doc | undefined)?.override)) W.put(p, X, ["parts"], [I], [{}], { by: "guid", sub: ["override"] });
        W.put(p, X, ["parts", { by: "guid", is: I }, "override"], ["look"], [{ layers: [{ tex: ref(someGuid()) }, { tex: ref(someGuid()) }] }]); break;
      }
      case "itemNote": W.put(p, X, ["parts", { by: "guid", is: I }], ["note"], [R0() < 0.7 ? ref(someGuid()) : 1]); break;
      case "whole": {
        const q = R0(), L: Json[] = [item(someGuid()), item(someGuid())];
        if (q < 0.15) L.push({ ...(L[0] as Doc), asset: ref(someGuid()) });                        // guid 重了
        else if (q < 0.25) L.push({ guid: P(++pn), asset: someGuid(), m: ref(someGuid()) });         // 一项认不出（里面的引用全算提到）
        else if (q < 0.3) L.push({ asset: ref(someGuid()) });                                       // 一项没有身份（不成清单）
        W.put(p, X, [], ["parts"], [q > 0.92 ? { not: "a list", x: ref(someGuid()) } : L]); break;
      }
      case "delParts": W.delete(p, X, [], ["parts"]); break;
      case "add": W.add(p, gid(++an), "plain", { parts: [item(someGuid()), item(someGuid())], link: ref(someGuid()) }); break;
      case "remove": W.remove(p, X); break;
      case "copy": W.copy(p, X, gid(++an)); break;
      case "repoint": repoint(W, p, new Map([[someGuid(), someGuid()]]), [...W.guids()]); break;
      case "own": W.put(p, X, [], ["link"], [ref(someGuid())]); break;
      case "ownDeep": W.put(p, X, [], ["deep"], [{ a: [ref(someGuid()), { b: ref(someGuid()) }] }]); break;
      case "ownInner": {   // parts 以外某个键的里面（地址的第一步不是 parts）
        if (!isObj((r.find(X, []) as AssetDoc | undefined)?.deep)) W.put(p, X, [], ["deep"], [{}]);
        W.put(p, X, ["deep"], ["b"], [R0() < 0.8 ? ref(someGuid()) : 1]); break;
      }
      case "bad": W.put(p, X, [], ["bad"], [true]); break;
      case "inPlace": {   // 大刀第十五刀 4½：引用被原地改（只换 ref 那一格、往引用里加一个键、再删掉；link 和部件的 asset 两处）
        const d = (r.find(X, []) as AssetDoc | undefined);
        if (!d) break;
        const onPart = ps.length > 0 && R0() < 0.5 && isObj((d.parts as Doc[] | undefined)?.find((x) => isObj(x) && x.guid === I)?.asset);
        const at: U.JsonPath = onPart ? ["parts", { by: "guid", is: I }, "asset"] : ["link"];
        if (!onPart && !isObj(d.link)) { W.put(p, X, [], ["link"], [ref(someGuid())]); break; }
        const node = (onPart ? (d.parts as Doc[]).find((x) => isObj(x) && x.guid === I)!.asset : d.link) as Doc;
        const q = R0();
        if (q < 0.4) W.put(p, X, at, ["ref"], [R0() < 0.85 ? someGuid() : 5]);                 // 只换 ref 那一格（偶尔换成数 = 不成引用了）
        else if (q < 0.65) W.put(p, X, at, ["x"], [1]);                                         // 往引用里加一个键（不成引用了）
        else if ("x" in node) W.delete(p, X, at, ["x"]);                                        // 再删掉（又成引用了）
        else if ("ref" in node && R0() < 0.3) W.delete(p, X, at, ["ref"]);                     // 删掉 ref 那一格
        else W.put(p, X, at, ["ref"], [someGuid()]);
        break;
      }
      default: {   // 第十二刀记下的顺序：新建或复制 → 改它里面的一处引用 → 删掉它
        const Y = gid(++an);
        if (R0() < 0.5) W.add(p, Y, "plain", { m: ref(someGuid()), parts: [item(someGuid())] });
        else W.copy(p, pick([...r.guids()]), Y);
        W.put(p, Y, [], ["m"], [ref(someGuid())]);
        if (R0() < 0.5 && partGuids(Y).length) W.put(p, Y, ["parts"], [partGuids(Y)[0]], [ref(someGuid())], { by: "guid", sub: ["asset"] });
        if (R0() < 0.8) W.remove(p, Y);
      }
    }
    return n;
  };
  const call = (): U.Call => {
    const n = pick(["part.add", "part.delete", "part.setOwner", "part.reorder", "part.setAsset", "part.setProperty", "part.revertProperty", "asset.shallowCopy", "part.makeUnique", "asset.delete", "asset.remapUsers", "setProp", "remove", "add", "junk"]);
    const X = someGuid(), ps = partGuids(X), I = ps.length ? pick(ps) : P(999);
    const some = (): Guid[] => (ps.length ? [...new Set([pick(ps), pick(ps)])] : [P(999)]);
    const there = [...r.guids()];
    switch (n) {
      case "part.add": return { name: n, args: { owner: X, part: { guid: P(++pn), asset: someGuid(), ...(R0() < 0.5 ? { override: { material: ref(someGuid()) } } : {}) } } };
      case "part.delete": return { name: n, args: { owner: X, parts: some() } };
      case "part.setOwner": return { name: n, args: { owner: X, part: I, to: R0() < 0.15 ? X : someGuid() } };
      case "part.reorder": return { name: n, args: { owner: X, part: I, ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) } };
      case "part.setAsset": return { name: n, args: { owner: X, parts: some(), asset: someGuid() } };
      case "part.setProperty": { const S = some(); return { name: n, args: { owner: X, parts: S, name: pick(["transform", "material", "look"]), values: S.map((): Json => (pick<Json>([{ position: [1, 2, 3] }, ref(someGuid()), { deep: [ref(someGuid())] }]))) } }; }
      case "part.revertProperty": return { name: n, args: { owner: X, parts: some(), name: pick(["transform", "material", "look"]) } };
      case "asset.shallowCopy": return { name: n, args: { pairs: [[X, gid(++an)]] } };
      case "part.makeUnique": return { name: n, args: { owner: X, parts: some(), guid: gid(++an) } };
      case "asset.delete": return { name: n, args: { guids: there.length ? [pick(there)] : [gid(0xfe)] } };
      case "asset.remapUsers": return { name: n, args: { map: { [someGuid()]: pick(there.length ? there : [gid(1)]) }, ...(R0() < 0.3 && there.length ? { within: [pick(there)] } : {}) } };
      case "setProp": return { name: "setProp", args: { guid: X, name: pick(["parts", "link", "m"]), value: pick<Json>([[item(someGuid()), item(someGuid())], ref(someGuid()), { x: ref(someGuid()) }]) } };
      case "remove": return { name: "remove", args: { guid: X } };
      case "add": return { name: "add", args: { guid: gid(++an), type: "plain", props: { parts: [item(someGuid())], link: ref(someGuid()) } } };
      default: return { name: pick(["part.add", "asset.delete", "asset.remapUsers"]), args: pick<Json>([null, {}, { guids: [gid(0xfe)] }, { map: {} }]) };
    }
  };
  let mode: "direct" | "command" | null = null;
  for (let i = 0; i < steps; i++) {
    const o = g.open;
    if (!o) mode = null;
    const act = !o ? pick(["begin", "begin", "beginCmd", "do", "undo", "redo"])
      : mode === "direct" ? pick(["write", "write", "write", "write", "flush", "commit", "commit", "cancel"])
      : pick(["run", "run", "preview", "flush", "commit", "commit", "cancel", "failRun", "seqCmd"]);
    count(act);
    let published = !["run", "preview", "begin", "beginCmd", "write", "seqCmd", "failRun"].includes(act);   // 命令跑失败退回去：前面跑成的还没发布
    try {
      switch (act) {
        case "begin": g.begin({ label: "直接", direct: true }); mode = "direct"; break;
        case "beginCmd": g.begin({ label: "命令" }); mode = "command"; break;
        case "do": { const c = call(); g.do(c); count(`成:${c.name}`); break; }
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "write": count(`写:${write(o!.pass)}`); break;
        case "run": { const c = call(); o!.run(c); count(`成:${c.name}`); break; }
        case "preview": { const c = call(); o!.preview(c); count("预演"); break; }
        case "seqCmd": {   // 手势里跑成几条命令（新建 → 改引用 → 删掉），再跑一条失败的
          const Y = gid(++an);
          o!.run({ name: "add", args: { guid: Y, type: "plain", props: { m: ref(someGuid()), parts: [item(someGuid())] } } });
          o!.run({ name: "setProp", args: { guid: Y, name: "m", value: ref(someGuid()) } });
          o!.run({ name: "remove", args: { guid: Y } });
          count("跑成三条");
          o!.run({ name: "asset.delete", args: { guids: [gid(0xfe)] } });
          break;
        }
        case "failRun": o!.run({ name: "asset.delete", args: { guids: [gid(0xfe)] } }); break;
        case "flush": o!.flush(); break;
        case "commit": o!.commit(); break;
        case "cancel": o!.cancel(); break;
      }
    } catch (e) {
      if (e instanceof U.ListenerError) throw new Error(`seed ${seed} step ${i} ${act}: a listener threw: ${String(e)}`);
      const refused = e instanceof Error && e.name === "RuleRefusedError";
      count(refused ? "规矩拒了" : act === "failRun" || act === "seqCmd" ? "命令失败退回去" : "抛了");
      if (refused && g.open && R0() < 0.5) { g.open.cancel(); count("拒后取消"); }
      if (g.open && (refused || act === "commit")) published = false;
    }
    if (published) hooks.published(`seed ${seed} step ${i} after ${act}`);
    if (g.open && hooks.midStep) { hooks.midStep(`seed ${seed} step ${i} mid-step after ${act}`); count("一步开着时问过"); }
  }
  if (g.open) g.open.cancel();
  hooks.published(`seed ${seed} end`);
  eq(g.open, null, "走完没有开着的");
  return kinds;
}

// ---- 接线（第十三刀（改）第 4 节「接线的先后」）：建工件（规矩拿一个交回两张图的函数）→ 装 → 两张图接上（建的时候从头数；第十七刀起装之前接也行） ----
export interface Graphs { readonly dep: DependencyGraph; readonly parts: PartGraph; readonly places: PlaceChanges }   // places：第二十二刀第 4 节，显示那一段（edited 2026-11-25 Opus）
/** 先拿着、工件建好之后再接（第十四刀：两张图直接听工件，建的时候从头数）。没接之前读 dep / parts = 抛。 */
export interface LateGraphs extends Graphs { attach(aw: AssetWorkpiece): void; rebuild(): void }
export function graphs(): LateGraphs {
  let gs: Graphs | null = null;
  const get = (): Graphs => { if (!gs) throw new Error("graphs: attach(aw) first"); return gs; };
  return {
    get dep() { return get().dep; }, get parts() { return get().parts; }, get places() { return get().places; },
    attach(aw) { if (gs) throw new Error("graphs: attached twice"); gs = { dep: new DependencyGraph(aw), parts: new PartGraph(aw), places: new PlaceChanges(aw) }; },
    rebuild() { get().dep.rebuild(); get().parts.rebuild(); get().places.rebuild(); },
  };
}
/** 照先后接好（第十四刀）：建工件（rules 拿到的是交回两张表的函数，规矩只在落定时叫）→ 装起头的东西（load）→ 两张表直接听工件（建的时候从头数）。 */
export function wired(opts: { readonly rules?: (gs: () => Graphs) => readonly Rule[]; readonly load?: (aw: AssetWorkpiece) => void } = {}): Graphs & { readonly k: ReturnType<typeof fresh> } {
  let gs: Graphs | null = null;
  const later = (): Graphs => { if (!gs) throw new Error("wired: the graphs are not built yet"); return gs; };
  const k = fresh({ rules: opts.rules ? [...opts.rules(later)] : [] });
  opts.load?.(k.aw);
  gs = { dep: new DependencyGraph(k.aw), parts: new PartGraph(k.aw), places: new PlaceChanges(k.aw) };
  return { ...gs, k };
}

// ---- 笨办法对两张表的读法 ----
const sortedKeys = (m: ReadonlyMap<Guid, number> | undefined) => [...(m?.keys() ?? [])].sort(byStr);
function revOf(m: Map<Guid, Map<Guid, number>>): Map<Guid, Map<Guid, number>> {
  const r = new Map<Guid, Map<Guid, number>>();
  for (const [a, row] of m) for (const [b, n] of row) { let x = r.get(b); if (!x) r.set(b, (x = new Map())); x.set(a, n); }
  return r;
}
/** 依赖图的四个读法逐样对笨办法：names = 现有的东西 + extra。 */
export function compareDep(v: DepReads, r: AssetReader, extra: readonly Guid[], what: string): void {
  const fwd = bruteUses(r), rev = revOf(fwd), names = [...new Set([...r.guids(), ...extra])];
  const rows = (m: ReadonlyMap<Guid, number> | undefined) => J(sortedKeys(m).map((g) => ({ guid: g, count: m!.get(g) })));
  for (const g of names) {
    eq(J(v.uses(g)), rows(fwd.get(g)), `${what}: dep uses(${g})`);
    eq(J(v.usedBy(g)), rows(rev.get(g)), `${what}: dep usedBy(${g})`);
    const seen = new Set<Guid>([g]), out: Guid[] = [], st = [g];
    while (st.length) for (const x of fwd.get(st.pop()!)?.keys() ?? []) if (!seen.has(x)) { seen.add(x); out.push(x); st.push(x); }
    eq(J(v.closure(g)), J(out.sort(byStr)), `${what}: dep closure(${g})`);
    const u = rev.get(g);
    eq(v.userCount(g), u ? u.size - (u.has(g) ? 1 : 0) : 0, `${what}: dep userCount(${g})`);
  }
}
/** 部件图的四个读法逐样对笨办法（照走法的认法数）。 */
export function compareParts(v: PartReads, r: AssetReader, extra: readonly Guid[], what: string): void {
  const fwd = brutePlaces(r), rev = revOf(fwd), names = [...new Set([...r.guids(), ...extra])];
  const reach = (from: Guid): Set<Guid> => { const seen = new Set<Guid>(), st = [...(fwd.get(from)?.keys() ?? [])]; while (st.length) { const x = st.pop()!; if (seen.has(x)) continue; seen.add(x); for (const y of fwd.get(x)?.keys() ?? []) st.push(y); } return seen; };
  const probe = names.slice(0, 10);
  for (const g of names) {
    eq(J(v.places(g)), J(sortedKeys(fwd.get(g))), `${what}: parts places(${g})`);
    eq(J(v.placedBy(g)), J(sortedKeys(rev.get(g))), `${what}: parts placedBy(${g})`);
    for (const b of probe) eq(v.placeCount(g, b), fwd.get(g)?.get(b) ?? 0, `${what}: parts placeCount(${g}, ${b})`);
    const R = reach(g);
    for (const b of probe) eq(v.reaches(g, b), R.has(b), `${what}: parts reaches(${g}, ${b})`);
  }
}
/** 两张表在一组名字上的全部答案（看问之前之后变没变）。 */
export function dumpTables(dep: DepReads, parts: PartReads, names: readonly Guid[]): string {
  return J(names.map((g) => [dep.uses(g), dep.usedBy(g), dep.closure(g), dep.userCount(g), parts.places(g), parts.placedBy(g), names.map((b) => [parts.placeCount(g, b), parts.reaches(g, b)])]));
}
/** 谁摆着谁、几次（看变了的边用）。 */
export function placeCounts(r: AssetReader): Map<string, number> {
  const m = new Map<string, number>();
  for (const [a, row] of brutePlaces(r)) for (const [b, n] of row) m.set(`${a}\u0001${b}`, n);
  return m;
}
