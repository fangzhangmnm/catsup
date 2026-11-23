// test/dependency-graph.test.ts —— 大刀第十三刀：依赖图（部件图 + 提到）只跟着发布走，和笨办法逐样对。施工单 ai-docs/20261121-big-knife-workorder.md「第十三刀」第 3 节。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀第 1 段：测试第 1、4、5、6、7、8 条）。
// 只经 lib/expansion/index.ts、lib/dependency/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts（夹具 asset-workpiece-kit.ts）。样本全是这里手写 / 随机造的。
// 全程不调 rebuildRefs()：依赖图不读底层那份引用表。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetChanges, AssetReader, AssetWriter, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { DependencyGraph, registerPartCommands, type GraphReads, type PlaceEdge } from "../lib/expansion/index.ts";
import { registerDependencyCommands } from "../lib/dependency/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const isObj = (v: unknown): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---- 笨办法：把每样东西的 JSON 翻一遍，数部件的 of（摆）、数别的引用（提到） ----
const KEEP_OUT = new Set(["_type", "_etag", "_timestamp"]);
function refsOf(v: unknown, out: Guid[]): void {
  if (v === null || typeof v !== "object") return;
  if (Array.isArray(v)) { for (const e of v) refsOf(e, out); return; }
  const ks = Object.keys(v);
  if (ks.length === 1 && ks[0] === "ref" && typeof (v as Doc).ref === "string") { out.push((v as Doc).ref as Guid); return; }
  for (const k of ks) refsOf((v as Doc)[k], out);
}
/** parts 认得出吗：有这个键、是清单、每一项是字典 + guid 是字符串 + of 恰好是 {ref: 字符串} + override 没写或者是字典。 */
function readableParts(d: Doc): boolean {
  const L = d.parts;
  if (!Array.isArray(L)) return false;
  for (const it of L) {
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.of) || J(Object.keys(it.of)) !== '["ref"]' || typeof it.of.ref !== "string") return false;
    if (Object.prototype.hasOwnProperty.call(it, "override") && !isObj(it.override)) return false;
  }
  return true;
}
type Row = Map<Guid, { p: number; m: number }>;
function bruteRow(d: Doc | undefined): Row {
  const out: Row = new Map(), at = (g: Guid) => { let x = out.get(g); if (!x) out.set(g, (x = { p: 0, m: 0 })); return x; };
  if (!d) return out;
  for (const k of Object.keys(d)) {
    if (KEEP_OUT.has(k)) continue;
    if (k === "parts" && readableParts(d)) {
      for (const it of d.parts as Doc[]) {
        at((it.of as Doc).ref as Guid).p++;
        for (const k2 of Object.keys(it)) if (k2 !== "of") { const gs: Guid[] = []; refsOf(it[k2], gs); for (const g of gs) at(g).m++; }
      }
      continue;
    }
    const gs: Guid[] = []; refsOf(d[k], gs); for (const g of gs) at(g).m++;
  }
  return out;
}
interface Brute { rows: Map<Guid, Row>; all: Guid[] }
function brute(r: AssetReader, extra: readonly Guid[]): Brute {
  const rows = new Map<Guid, Row>(), names = new Set<Guid>(extra);
  for (const g of r.guids()) { const row = bruteRow(r.doc(g) as Doc); rows.set(g, row); names.add(g); for (const x of row.keys()) names.add(x); }
  return { rows, all: [...names].sort(byStr) };
}
const bUses = (b: Brute, g: Guid) => {
  const row = b.rows.get(g), out: { guid: Guid; kind: string; count: number }[] = [];
  if (row) for (const x of [...row.keys()].sort(byStr)) { const c = row.get(x)!; if (c.p) out.push({ guid: x, kind: "place", count: c.p }); if (c.m) out.push({ guid: x, kind: "mention", count: c.m }); }
  return out;
};
const bUsedBy = (b: Brute, g: Guid) => {
  const out: { guid: Guid; kind: string; count: number }[] = [];
  for (const a of [...b.rows.keys()].sort(byStr)) { const c = b.rows.get(a)!.get(g); if (!c) continue; if (c.p) out.push({ guid: a, kind: "place", count: c.p }); if (c.m) out.push({ guid: a, kind: "mention", count: c.m }); }
  return out;
};
const bPlaces = (b: Brute, g: Guid): Guid[] => { const row = b.rows.get(g); return row ? [...row.keys()].filter((x) => row.get(x)!.p > 0).sort(byStr) : []; };
const bPlacedBy = (b: Brute, g: Guid): Guid[] => [...b.rows.keys()].filter((a) => (b.rows.get(a)!.get(g)?.p ?? 0) > 0).sort(byStr);
function bReaches(b: Brute, from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), st = bPlaces(b, from);
  while (st.length) { const g = st.pop()!; if (g === to) return true; if (seen.has(g)) continue; seen.add(g); st.push(...bPlaces(b, g)); }
  return false;
}
function bClosure(b: Brute, g: Guid): Guid[] {
  const seen = new Set<Guid>([g]), st = [g], out: Guid[] = [];
  while (st.length) { const row = b.rows.get(st.pop()!); if (row) for (const x of row.keys()) if (!seen.has(x)) { seen.add(x); out.push(x); st.push(x); } }
  return out.sort(byStr);
}
const bUserCount = (b: Brute, g: Guid) => [...b.rows.keys()].filter((a) => a !== g && b.rows.get(a)!.has(g)).length;

/** 七个读法逐样对笨办法：在 b.all（在的、被指着的、额外给的）上。 */
function compare(gr: GraphReads, b: Brute, what: string): void {
  for (const g of b.all) {
    const s = g.slice(-3);
    eq(J(gr.uses(g)), J(bUses(b, g)), `${what}: uses(${s})`);
    eq(J(gr.usedBy(g)), J(bUsedBy(b, g)), `${what}: usedBy(${s})`);
    eq(J(gr.places(g)), J(bPlaces(b, g)), `${what}: places(${s})`);
    eq(J(gr.placedBy(g)), J(bPlacedBy(b, g)), `${what}: placedBy(${s})`);
    eq(J(gr.closure(g)), J(bClosure(b, g)), `${what}: closure(${s})`);
    eq(gr.userCount(g), bUserCount(b, g), `${what}: userCount(${s})`);
  }
  for (const x of b.all) for (const y of b.all) {
    const want = bReaches(b, x, y);
    if (gr.reaches(x, y) !== want) throw new Error(`${what}: reaches(${x.slice(-3)}, ${y.slice(-3)}) want ${want}`);
  }
}

/** 笨办法：「owner 的部件摆 of 几次」整张抄一份（第十一刀测试第 1 条搬过来）。 */
function placeCounts(r: AssetReader): Map<string, number> {
  const m = new Map<string, number>();
  for (const g of r.guids()) { const d = r.doc(g) as Doc; if (d && readableParts(d)) for (const it of d.parts as Doc[]) { const k = `${g} ${(it.of as Doc).ref as string}`; m.set(k, (m.get(k) ?? 0) + 1); } }
  return m;
}
/** before → after 的差里的每一对都在 got 里；got 里一对只出现一次。交回差了几对。 */
function edgesCover(before: Map<string, number>, after: Map<string, number>, got: readonly PlaceEdge[], what: string): number {
  const have = new Set<string>();
  for (const e of got) { const k = `${e.owner} ${e.of}`; if (have.has(k)) throw new Error(`${what}: edge ${k} reported twice`); have.add(k); }
  let n = 0;
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    if ((before.get(k) ?? 0) === (after.get(k) ?? 0)) continue;
    n++;
    if (!have.has(k)) throw new Error(`${what}: edge ${k} went ${before.get(k) ?? 0} → ${after.get(k) ?? 0} but was not reported (got ${J(got)})`);
  }
  return n;
}

/** 七个读法在这几样上的答案整个抄成一串（看图有没有被改过）。 */
const dump = (gr: GraphReads, names: readonly Guid[]) => J(names.map((g) => [gr.uses(g), gr.usedBy(g), gr.places(g), gr.placedBy(g), gr.closure(g), gr.userCount(g)]));

const BAD: Rule = { name: "no-bad", check: (r, c) => { const out = []; for (const g of c ? c.assets.keys() : r.guids()) if (r.doc(g)?.bad === true) out.push({ rule: "no-bad", guid: g, detail: "bad" }); return out; } };

/** 随机走：直接写的手势和命令手势混着走。直接写 = 插删项、换 of、换 override（含里面更深的一处）、整张换、加删东西、拷、换引用、
 *  第十二刀记下的那个顺序（一步里新建或复制 → 改它里面的一处引用 → 删掉它）；命令 = 七条部件命令 + 三条引用的命令 + add / remove / setProp，
 *  手势里跑成几条命令之后再跑一条失败的。另有发一帧、落定、取消、do、撤销、重做、规矩拒。
 *  两张图：一张照常接；一张接在「每次发布有时交两遍」的口上（同一份清单补两次和补一次一样）。每次发布之后两张图的七个读法都对笨办法。 */
function walk(seed: number, steps: number, nowCheck = false): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  // 测试第 2 条：规矩在落定前被叫，拿到的就是「这一步到现在变了什么」。在那一刻问 now(c)、对笨办法，问完核对图没被改；
  //   有时拒掉，这一步接着开着（拒后有时接着写、有时取消），一步里能问好几次。
  const NOW: Rule = { name: "now-check", check: (rr, c) => {
    if (!c || failure) return [];
    try {
      const b = brute(rr, [gid(0xf0), gid(0xf1)]), before = dump(G1, b.all);
      compare(G1.now(c), b, `seed ${seed} now(c) mid-step`);
      if (dump(G1, b.all) !== before) throw new Error(`seed ${seed}: now(c) changed the graph`);
      count("now:问过");
    } catch (x) { failure = x; }
    return R0() < 0.3 ? [{ rule: "now-check", guid: [...c.assets.keys()][0] ?? gid(1), detail: "keep the step open" }] : [];
  } };
  const k = fresh({ rules: nowCheck ? [BAD, NOW] : [BAD] }), A = k.aw, r = A.reader, W: AssetWriter = A.writer, g = A.gestures, h = A.history;
  registerPartCommands(g.table); registerDependencyCommands(g.table);
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  let pn = 0, an = 20;
  const ref = (x: Guid): Json => ({ ref: x });
  const item = (of: Guid): Doc => ({ guid: P(++pn), of: { ref: of }, ...(R0() < 0.4 ? { override: R0() < 0.5 ? { transform: { position: [1, 0, 0] } } : { material: ref(someGuid()) } } : {}), ...(R0() < 0.1 ? { note: [ref(someGuid())] } : {}) });
  const someGuid = (): Guid => (R0() < 0.85 ? pick([...r.guids(), gid(1)]) : gid(0xf0 + Math.floor(R0() * 2)));
  for (let i = 1; i <= 8; i++) {
    const ps: Doc[] = [];
    for (let j = 0; j < 3; j++) if (R0() < 0.6) { const t = i + 1 + Math.floor(R0() * 4); ps.push({ guid: P(++pn), of: { ref: t <= 8 ? gid(t) : gid(0xf0) } }); }
    A.load.asset(gid(i), { _type: "plain", _etag: null, _timestamp: null, ...(ps.length || R0() < 0.5 ? { parts: ps } : {}), ...(R0() < 0.5 ? { link: { ref: gid(1 + Math.floor(R0() * 8)) } } : {}), ...(R0() < 0.3 ? { deep: { a: [{ ref: gid(1 + Math.floor(R0() * 8)) }, 1] } } : {}) } as never);
  }
  const G1 = new DependencyGraph(), G2 = new DependencyGraph();
  G1.attach(A);
  let twice = 0, failure: unknown = null;
  G2.attach({ reader: r, onChanges: (fn) => A.onChanges((c) => { fn(c); if (R0() < 0.2) { twice++; fn(c); } }) });
  let snap = placeCounts(r), pubs = 0;
  G1.onApplied((c, e) => {
    if (failure || !c) return;
    pubs++; count(`发布:${c.why}`);
    try { const now = placeCounts(r); if (edgesCover(snap, now, e!, `seed ${seed} publish ${pubs} ${c.why}`)) count("边变了"); snap = now; }
    catch (x) { failure = x; }
  });
  let lastC: AssetChanges | null = null;
  G2.onApplied((c, e) => { if (failure || !c) return; if (c === lastC && e!.length) failure = new Error(`seed ${seed}: the same changes applied twice reported edges the second time: ${J(e)}`); lastC = c; });

  const partGuids = (X: Guid): Guid[] => { const L = r.doc(X)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isObj(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const write = (p: U.WritePass): string => {
    const n = pick(["insert", "insert", "delPart", "setOf", "setOf", "setOverride", "overrideDeep", "itemNote", "whole", "delParts", "add", "remove", "copy", "repoint", "own", "ownDeep", "ownInner", "ownInner", "bad", "seq", "seq"]);
    const X = someGuid(), ps = partGuids(X), I = ps.length ? pick(ps) : P(999);
    switch (n) {
      case "insert": {
        if (!Array.isArray(r.doc(X)?.parts)) W.put(p, X, [], ["parts"], [[]]);
        W.insert(p, X, ["parts"], [item(someGuid())], { by: "guid", ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) }); break;
      }
      case "delPart": W.delete(p, X, ["parts"], [I], { by: "guid" }); break;
      case "setOf": W.put(p, X, ["parts"], [I], [R0() < 0.85 ? ref(someGuid()) : R0() < 0.5 ? { ref: 5 } : { ref: someGuid(), x: 1 }], { by: "guid", sub: ["of"] }); break;
      case "setOverride": if (R0() < 0.3) W.delete(p, X, ["parts"], [I], { by: "guid", sub: ["override"] }); else W.put(p, X, ["parts"], [I], [R0() < 0.6 ? { material: ref(someGuid()) } : [1]], { by: "guid", sub: ["override"] }); break;
      case "overrideDeep": {   // override 里更深的一处（PlaceIndex 当成不相干的那一种）
        if (!isObj((r.find(X, ["parts", { by: "guid", is: I }]) as Doc | undefined)?.override)) W.put(p, X, ["parts"], [I], [{}], { by: "guid", sub: ["override"] });
        W.put(p, X, ["parts", { by: "guid", is: I }, "override"], ["look"], [{ layers: [{ tex: ref(someGuid()) }, { tex: ref(someGuid()) }] }]); break;
      }
      case "itemNote": W.put(p, X, ["parts", { by: "guid", is: I }], ["note"], [R0() < 0.7 ? ref(someGuid()) : 1]); break;
      case "whole": {
        const q = R0(), L: Json[] = [item(someGuid()), item(someGuid())];
        if (q < 0.15) L.push({ ...(L[0] as Doc), of: ref(someGuid()) });                        // guid 重了
        else if (q < 0.25) L.push({ guid: P(++pn), of: someGuid(), m: ref(someGuid()) });         // 一项认不出（里面的引用全算提到）
        W.put(p, X, [], ["parts"], [q > 0.92 ? { not: "a list", x: ref(someGuid()) } : L]); break;
      }
      case "delParts": W.delete(p, X, [], ["parts"]); break;
      case "add": W.add(p, gid(++an), "plain", { parts: [item(someGuid()), item(someGuid())], link: ref(someGuid()) }); break;
      case "remove": W.remove(p, X); break;
      case "copy": W.copy(p, X, gid(++an)); break;
      case "repoint": W.repoint(p, new Map([[someGuid(), someGuid()]])); break;
      case "own": W.put(p, X, [], ["link"], [ref(someGuid())]); break;
      case "ownDeep": W.put(p, X, [], ["deep"], [{ a: [ref(someGuid()), { b: ref(someGuid()) }] }]); break;
      case "ownInner": {   // parts 以外某个键的里面（地址的第一步不是 parts）
        if (!isObj(r.doc(X)?.deep)) W.put(p, X, [], ["deep"], [{}]);
        W.put(p, X, ["deep"], ["b"], [R0() < 0.8 ? ref(someGuid()) : 1]); break;
      }
      case "bad": W.put(p, X, [], ["bad"], [true]); break;
      default: {   // 第十二刀记下的顺序：新建或复制 → 改它里面的一处引用 → 删掉它
        const Y = gid(++an);
        if (R0() < 0.5) W.add(p, Y, "plain", { m: ref(someGuid()), parts: [item(someGuid())] });
        else W.copy(p, pick([...r.guids()]), Y);
        W.put(p, Y, [], ["m"], [ref(someGuid())]);
        if (R0() < 0.5 && partGuids(Y).length) W.put(p, Y, ["parts"], [partGuids(Y)[0]], [ref(someGuid())], { by: "guid", sub: ["of"] });
        if (R0() < 0.8) W.remove(p, Y);
      }
    }
    return n;
  };
  const call = (): U.Call => {
    const n = pick(["part.add", "part.remove", "part.move", "part.setOf", "part.setOverride", "asset.duplicate", "part.makeUnique", "asset.remove", "asset.repoint", "asset.removeOrphans", "setProp", "remove", "add", "junk"]);
    const X = someGuid(), ps = partGuids(X), I = ps.length ? pick(ps) : P(999);
    const some = (): Guid[] => (ps.length ? [...new Set([pick(ps), pick(ps)])] : [P(999)]);
    const there = [...r.guids()];
    switch (n) {
      case "part.add": return { name: n, args: { owner: X, part: { guid: P(++pn), of: someGuid(), ...(R0() < 0.5 ? { override: { material: ref(someGuid()) } } : {}) } } };
      case "part.remove": return { name: n, args: { owner: X, parts: some() } };
      case "part.move": return { name: n, args: { owner: X, part: I, to: R0() < 0.3 ? X : someGuid() } };
      case "part.setOf": return { name: n, args: { owner: X, parts: some(), of: someGuid() } };
      case "part.setOverride": { const S = some(); return { name: n, args: { owner: X, parts: S, name: pick(["transform", "material", "look"]), values: S.map((): Json => (R0() < 0.3 ? null : pick<Json>([{ position: [1, 2, 3] }, ref(someGuid()), { deep: [ref(someGuid())] }]))) } }; }
      case "asset.duplicate": return { name: n, args: { pairs: [[X, gid(++an)]] } };
      case "part.makeUnique": return { name: n, args: { owner: X, parts: some(), guid: gid(++an) } };
      case "asset.remove": case "asset.removeOrphans": return { name: n, args: { guids: there.length ? [pick(there)] : [gid(0xfe)] } };
      case "asset.repoint": return { name: n, args: { map: { [someGuid()]: pick(there.length ? there : [gid(1)]) }, ...(R0() < 0.3 && there.length ? { within: [pick(there)] } : {}) } };
      case "setProp": return { name: "setProp", args: { guid: X, name: pick(["parts", "link", "m"]), value: pick<Json>([[item(someGuid()), item(someGuid())], ref(someGuid()), { x: ref(someGuid()) }]) } };
      case "remove": return { name: "remove", args: { guid: X } };
      case "add": return { name: "add", args: { guid: gid(++an), type: "plain", props: { parts: [item(someGuid())], link: ref(someGuid()) } } };
      default: return { name: pick(["part.add", "asset.remove", "asset.repoint"]), args: pick<Json>([null, {}, { guids: [gid(0xfe)] }, { map: {} }]) };
    }
  };
  const check = (what: string) => {
    if (failure) throw failure;
    const b = brute(r, [gid(0xf0), gid(0xf1)]);
    compare(G1, b, `${what} (G1)`);
    compare(G2, b, `${what} (G2, sometimes fed twice)`);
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
          o!.run({ name: "asset.remove", args: { guids: [gid(0xfe)] } });
          break;
        }
        case "failRun": o!.run({ name: "asset.remove", args: { guids: [gid(0xfe)] } }); break;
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
    if (published) check(`seed ${seed} step ${i} after ${act}`);
  }
  if (g.open) g.open.cancel();
  check(`seed ${seed} end`);
  eq(G1.fault, null, "G1 的听的人没抛"); eq(G2.fault, null, "G2 的听的人没抛");
  if (twice) count("同一份交两遍");
  return kinds;
}

describe("第十三刀测试第 1、4 条：依赖图只靠发布补齐，七个读法每次发布之后对笨办法；变了的边一条不漏（全程不调 rebuildRefs）", () => {
  it("随机走 12 个种子 × 250 步：直接写 + 命令（含第十二刀那个顺序、命令失败退回去）、发帧、预演、取消、拒、撤销重做；两张图（一张有时同一份交两遍）", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 12; seed++) for (const [n, c] of Object.entries(walk(seed * 7919, 250))) sum[n] = (sum[n] ?? 0) + c;
    eq(sum["now:问过"] ?? 0, 0, "这一组不装问 now 的规矩");
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "规矩拒了", "拒后取消", "命令失败退回去", "跑成三条", "预演", "边变了", "同一份交两遍",
      "写:seq", "写:overrideDeep", "写:whole", "写:remove", "写:copy", "写:repoint", "写:ownDeep", "写:ownInner", "写:itemNote",
      "成:part.add", "成:part.setOverride", "成:part.move", "成:asset.remove", "成:asset.repoint", "成:asset.removeOrphans", "成:setProp", "成:add"]) assert((sum[n] ?? 0) > 2, `走到了 ${n}：${sum[n] ?? 0}`);
  });
  it("手写的变了的边：加部件、删部件、换摆的是谁、只改盖的（含提到的材质）、整张换掉（guid 重了）、删一样东西、撤销、重做、认不出", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, h = A.history;
    registerPartCommands(g.table);
    const it2 = (p: number, of: number): Doc => ({ guid: P(p), of: { ref: gid(of) } });
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [it2(1, 2), it2(2, 3), it2(3, 3)] }); L(2, { parts: [it2(4, 3)] }); L(3, {}); L(4, {});
    const G = new DependencyGraph(); G.attach(A);
    let last: readonly PlaceEdge[] | null = null, snap = placeCounts(r);
    G.onApplied((c, e) => { if (!c) return; last = e; const now = placeCounts(r); edgesCover(snap, now, e!, `publish ${c.why}`); snap = now; });
    const E = (...xs: [number, number][]) => J(xs.map(([o, f]) => ({ owner: gid(o), of: gid(f) })));
    const step = (what: string, fn: () => void, want: string) => { last = null; fn(); eq(J(last), want, what); eq(G.fault, null, `${what}: 没抛`); };
    step("加部件：1 多摆一次 4", () => g.do({ name: "part.add", args: { owner: gid(1), part: { guid: P(5), of: gid(4) } } }), E([1, 4]));
    step("删部件：1 摆 3 从两次变一次", () => g.do({ name: "part.remove", args: { owner: gid(1), parts: [P(2)] } }), E([1, 3]));
    step("换摆的是谁：p1 从 2 换成 3", () => g.do({ name: "part.setOf", args: { owner: gid(1), parts: [P(1)], of: gid(3) } }), E([1, 2], [1, 3]));
    step("只改盖的、里面提到一种材质：摆的次数没动 = 空的", () => g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(4) }] } }), "[]");
    step("整张 parts 换掉，guid 重了（重的那一项摆 4）", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [it2(6, 1), { ...it2(6, 4) }] } }), E([2, 1], [2, 3], [2, 4]));
    step("删一样东西：它原来摆着的每一样各一条", () => g.do({ name: "remove", args: { guid: gid(1) } }), E([1, 3], [1, 4]));
    step("撤销：都回来", () => h.undo(), E([1, 3], [1, 4]));
    step("重做：又都没了", () => h.redo(), E([1, 3], [1, 4]));
    step("parts 换成认不出的：原来摆着的全没了", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: { not: "a list" } } }), E([2, 1], [2, 4]));
    step("整份换回一样的 parts：次数没动 = 空的", () => g.do({ name: "setProp", args: { guid: gid(3), name: "parts", value: [] } }), "[]");
    compare(G, brute(r, []), "手写的边之后");
  });
});

describe("第十三刀测试第 2、3 条：一步开着时问这一刻（now）；取消", () => {
  it("随机走 8 个种子 × 200 步：每次落定前在门口问 now(c)，七个读法对笨办法（现读的样子），问完图一个字没变；有时拒掉、这一步接着写再问", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 8; seed++) for (const [n, c] of Object.entries(walk(seed * 104729, 200, true))) sum[n] = (sum[n] ?? 0) + c;
    for (const n of ["now:问过", "规矩拒了", "拒后取消", "写:seq", "写:overrideDeep", "写:remove", "写:whole", "成:part.setOverride", "跑成三条", "发布:frame"]) assert((sum[n] ?? 0) > 5, `走到了 ${n}：${sum[n] ?? 0}`);
    assert(sum["now:问过"] > 120, `问了 ${sum["now:问过"]} 次`);
  });
  it("手写：一步里新建一样摆着别人的、删掉一样被摆着的、改一项 override 里的提到——落定前问 now 答这一刻，图（发布出去的样子）照旧", () => {
    let G!: DependencyGraph, probe: ((v: GraphReads) => void) | null = null;
    const k = fresh({ rules: [{ name: "probe", check: (_r, c) => { if (c && probe) probe(G.now(c)); return []; } }] }), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [{ guid: P(1), of: { ref: gid(2) }, override: { material: { ref: gid(3) } } }] }); L(2, {}); L(3, {});
    G = new DependencyGraph(); G.attach(A);
    const names = [gid(1), gid(2), gid(3), gid(4)], before = dump(G, names);
    const U2 = (...xs: [number, string, number][]) => J(xs.map(([x, kind, count]) => ({ guid: gid(x), kind, count })));
    let asked = 0;
    probe = (v) => {
      asked++;
      eq(J(v.uses(gid(4))), U2([1, "place", 1], [2, "mention", 1]), "新建的 4：摆着 1、提到 2（2 这一刻已经删了，照样列着）");
      eq(J(v.placedBy(gid(1))), J([gid(4)]), "反着：4 摆着 1");
      eq(J(v.uses(gid(1))), U2([2, "place", 1], [4, "mention", 1]), "1 的 override 改成提到 4");
      eq(J(v.usedBy(gid(3))), "[]", "3 这一刻没人用了");
      eq(v.reaches(gid(4), gid(2)), true, "4 摆 1、1 摆 2");
      eq(v.reaches(gid(1), gid(1)), false, "不绕回来");
      eq(J(v.closure(gid(4))), J([gid(1), gid(2)]), "4 用到的全部");
      eq(v.userCount(gid(2)), 2, "1 摆着、4 提到");
      compare(v, brute(r, []), "这一刻对笨办法");
      eq(dump(G, names), before, "图还是这一步开始前的样子");
    };
    const o = g.begin({ label: "一步", direct: true });
    W.add(o.pass, gid(4), "plain", { parts: [{ guid: P(2), of: { ref: gid(1) } }], m: { ref: gid(2) } });
    W.remove(o.pass, gid(2));
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }, "override"], ["material"], [{ ref: gid(4) }]);
    o.commit();
    eq(asked, 1, "门口问过一次");
    probe = null;
    compare(G, brute(r, []), "落定之后图对笨办法");
  });
  it("没发过帧就取消 = 图和开始前一模一样；发过帧再取消 = 对笨办法、也回到开始前", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [{ guid: P(1), of: { ref: gid(2) } }] }); L(2, { m: { ref: gid(1) } }); L(3, {});
    const G = new DependencyGraph(); G.attach(A);
    let calls = 0; const whys: string[] = [];
    G.onApplied((c) => { calls++; if (c) whys.push(c.why); });
    const names = [gid(1), gid(2), gid(3), gid(9)], before = dump(G, names);
    const o1 = g.begin({ label: "不发帧", direct: true });
    W.insert(o1.pass, gid(1), ["parts"], [{ guid: P(2), of: { ref: gid(3) } }], { by: "guid" });
    W.put(o1.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o1.pass, gid(3));
    o1.cancel();
    eq(calls, 0, "没发帧：没有发布"); eq(dump(G, names), before, "图一个字没变");
    const o2 = g.begin({ label: "发帧", direct: true });
    W.insert(o2.pass, gid(1), ["parts"], [{ guid: P(2), of: { ref: gid(3) } }], { by: "guid" });
    o2.flush();
    eq(J(G.places(gid(1))), J([gid(2), gid(3)]), "发过一帧：图跟上了这一帧");
    W.put(o2.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o2.pass, gid(3));
    o2.flush();
    eq(J(G.usedBy(gid(9))), J([{ guid: gid(2), kind: "mention", count: 1 }]), "第二帧也跟上");
    o2.cancel();
    eq(J(whys), J(["frame", "frame", "cancel"]), "两帧 + 取消");
    compare(G, brute(r, [gid(9)]), "发过帧再取消");
    eq(dump(G, names), before, "回到开始前");
  });
});

describe("第十三刀测试第 5、6 条：override 里的提到；认不出的 parts", () => {
  it("部件盖的 property 里指着一种材质：uses 里有「提到」；换成另一种跟上；改 override 里更深的一处跟上；删掉这一项没了；整张 parts 换掉对", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    registerPartCommands(g.table);
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(2), of: { ref: gid(2) } }] }); L(2, {}); L(0x31, {}); L(0x32, {});
    const G = new DependencyGraph(); G.attach(A);
    const U2 = (o: number) => J(G.uses(gid(o)));
    const want = (...xs: [number, string, number][]) => J(xs.map(([x, kind, count]) => ({ guid: gid(x), kind, count })));
    eq(U2(1), want([2, "place", 2]), "开头：只摆着 2");
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x31) }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1]), "盖的材质 = 提到");
    eq(J(G.usedBy(gid(0x31))), want([1, "mention", 1]), "反着也有");
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x32) }] } });
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 1]), "换成另一种：跟上");
    eq(J(G.usedBy(gid(0x31))), "[]", "原来那种没人用了");
    // override 里更深的一处：PlaceIndex 当成不相干的那种写
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(2)], name: "look", values: [{ layers: [{ tex: { ref: gid(0x31) } }] }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1], [0x32, "mention", 1]), "另一项 look 里的贴图");
    const o = g.begin({ label: "深处", direct: true });
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(2) }, "override", "look"], ["layers"], [[{ tex: { ref: gid(0x32) } }]]);
    o.commit();
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 2]), "改 override 里更深的一处：跟上");
    g.do({ name: "part.remove", args: { owner: gid(1), parts: [P(1)] } });
    eq(U2(1), want([2, "place", 1], [0x32, "mention", 1]), "删掉一项：它盖的提到一起没了");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(9), of: { ref: gid(0x31) }, override: { material: { ref: gid(2) } } }] } });
    eq(U2(1), want([2, "mention", 1], [0x31, "place", 1]), "整张 parts 换掉：对");
    compare(G, brute(r, []), "override 那一串之后");
  });
  it("parts 换成不是清单的：没有部件，里面的引用全算提到；有一项认不出也一样；再换回来对", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [{ guid: P(1), of: { ref: gid(2) }, note: { ref: gid(3) } }] }); L(2, {}); L(3, {});
    const G = new DependencyGraph(); G.attach(A);
    const want = (...xs: [number, string, number][]) => J(xs.map(([x, kind, count]) => ({ guid: gid(x), kind, count })));
    eq(J(G.uses(gid(1))), want([2, "place", 1], [3, "mention", 1]), "开头");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: { not: "a list", x: { ref: gid(2) } } } });
    eq(J(G.places(gid(1))), "[]", "不是清单 = 没有部件");
    eq(J(G.uses(gid(1))), want([2, "mention", 1]), "里面的引用算提到");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(2), of: gid(3) }] } });
    eq(J(G.places(gid(1))), "[]", "有一项认不出 = 整张认不出");
    eq(J(G.uses(gid(1))), want([2, "mention", 1]), "认得出的那一项的 of 也只算提到（{ref} 才是引用，gid(3) 那个裸字符串不算）");
    eq(J(G.placedBy(gid(2))), "[]", "反着：没人摆 2");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), of: { ref: gid(2) }, note: { ref: gid(3) } }] } });
    eq(J(G.uses(gid(1))), want([2, "place", 1], [3, "mention", 1]), "换回来：对");
    compare(G, brute(r, []), "认不出那一串之后");
  });
});

describe("第十三刀测试第 7、8 条：只有一处喂；听的人抛了", () => {
  it("图上没有公开的补齐的口；attach 第二次 = 抛；没 attach 就读 = 抛；两张图接同一份工件、走同样的步，逐样一样", () => {
    const names = Object.getOwnPropertyNames(DependencyGraph.prototype).filter((n) => n !== "constructor").sort();
    eq(J(names), J(["attach", "closure", "clearFault", "dispose", "fault", "now", "onApplied", "placedBy", "places", "reaches", "rebuild", "usedBy", "userCount", "uses"].sort()), "公开的口就这些（没有 apply）");
    assert(!("apply" in new DependencyGraph()), "没有 apply");
    const fresh1 = new DependencyGraph();
    let threw = 0;
    for (const f of [() => fresh1.places(gid(1)), () => fresh1.uses(gid(1)), () => fresh1.rebuild(), () => fresh1.now({ why: "step", assets: new Map() })]) { try { f(); } catch { threw++; } }
    eq(threw, 4, "没 attach：读、rebuild、now 都抛");
    const k = fresh(), A = k.aw, g = A.gestures, h = A.history;
    registerPartCommands(g.table);
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null, parts: [{ guid: P(1), of: { ref: gid(2) } }] } as never);
    A.load.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null, m: { ref: gid(1) } } as never);
    const a = new DependencyGraph(), b = new DependencyGraph();
    a.attach(A); b.attach(A);
    let again = false;
    try { a.attach(A); } catch { again = true; }
    assert(again, "attach 第二次 = 抛");
    g.do({ name: "part.add", args: { owner: gid(2), part: { guid: P(2), of: gid(1), override: { m: { ref: gid(2) } } } } });
    g.do({ name: "part.setOf", args: { owner: gid(1), parts: [P(1)], of: gid(3) } });
    h.undo();
    const B = brute(A.reader, [gid(3)]);
    compare(a, B, "a"); compare(b, B, "b");
  });
  it("onApplied 的人抛了：记在 fault 上（留第一个），别的听的人照叫，图自己照常", () => {
    const k = fresh(), A = k.aw, g = A.gestures;
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null } as never);
    const G = new DependencyGraph(); G.attach(A);
    let n = 0, seen = 0;
    G.onApplied(() => { n++; throw new Error(`boom ${n}`); });
    G.onApplied((c) => { if (c) seen++; });
    g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(2) } } });
    g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(3) } } });
    eq(seen, 2, "后一个照叫"); eq(n, 2, "抛的那个也照叫");
    eq(String((G.fault!.error as Error).message), "boom 1", "fault 留第一个");
    eq(J(G.uses(gid(1))), J([{ guid: gid(3), kind: "mention", count: 1 }]), "图自己照常");
    G.clearFault(); eq(G.fault, null, "clearFault");
    G.rebuild();
    eq(n, 3, "rebuild 也叫一遍（两个参数都是 null）");
  });
});
