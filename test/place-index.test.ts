// test/place-index.test.ts —— 大刀第十刀测试第 4 条：谁摆着谁（PlaceIndex）只靠每次发布的清单补齐，和从头算的、和笨办法对。施工单 ai-docs/20261121-big-knife-workorder.md「第十刀」。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 2 段：前一半，直接写的手势；第 3 段：后一半，命令走的）。
// 大刀第十一刀测试第 1 条（2026-11-23，Claude Opus 5.5，Catsup小弟）：apply 交回的变了的边——测试自己在每次发布前后各抄一份「谁摆着谁、几次」比出差，差里的每一对都在交回的那一份里。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 3 段）：PlaceIndex 拿掉——补齐的那一份 = 部件图（问到才补账），
//   从头算的 = PartGraph.scan，交回的边 = onSettled 的 edges（照 owner、asset 排了再比：部件图可以多报，这里要正好）。原来的断言留着。
// 只经 lib/expansion/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts（夹具 asset-workpiece-kit.ts）。样本全是这里手写 / 随机造的新的。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetReader, AssetWriter, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { PartGraph, partRules, registerPartCommands, type PartReads, type PlaceEdge } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { graphs } from "./ref-walk-kit.ts";
import { repoint } from "../lib/dependency/refs.ts";

const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ---- 笨办法：照文件的样子现数 ----
const isObj = (v: unknown): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
function bruteParts(d: Doc | undefined): Doc[] {
  if (!d || !Object.prototype.hasOwnProperty.call(d, "parts")) return [];
  const L = d.parts;
  if (!Array.isArray(L)) return [];
  for (const it of L) {
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.asset) || J(Object.keys(it.asset)) !== '["ref"]' || typeof it.asset.ref !== "string") return [];
    if (Object.prototype.hasOwnProperty.call(it, "override") && !isObj(it.override)) return [];
  }
  return L as Doc[];
}
const brutePlaces = (r: AssetReader, g: Guid): Guid[] => [...new Set(bruteParts((r.find(g, []) as AssetDoc | undefined) as Doc | undefined).map((it) => (it.asset as Doc).ref as Guid))].sort();
function bruteReaches(r: AssetReader, from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), st = brutePlaces(r, from);
  while (st.length) { const g = st.pop()!; if (g === to) return true; if (seen.has(g)) continue; seen.add(g); st.push(...brutePlaces(r, g)); }
  return false;
}
/** 三样读的口：现补的、从头算的、笨办法，在这几个 guid 上逐个对。 */
function compare(r: AssetReader, ix: PartReads, extra: readonly Guid[], what: string): void {
  const fresh2 = PartGraph.scan(r);
  const gs = [...new Set([...r.guids(), ...extra])].sort();
  const refs = new Set<Guid>();
  for (const g of r.guids()) for (const x of brutePlaces(r, g)) refs.add(x);
  const all = [...new Set([...gs, ...refs])].sort();
  for (const g of all) {
    const want = brutePlaces(r, g);
    eq(J(ix.places(g)), J(want), `${what}: places(${g.slice(-3)})`);
    eq(J(fresh2.places(g)), J(want), `${what}: rebuild places(${g.slice(-3)})`);
    const by = all.filter((o) => brutePlaces(r, o).includes(g));
    eq(J(ix.placedBy(g)), J(by), `${what}: placedBy(${g.slice(-3)})`);
    eq(J(fresh2.placedBy(g)), J(by), `${what}: rebuild placedBy(${g.slice(-3)})`);
  }
  for (const a of all) for (const b of all) {
    const want = bruteReaches(r, a, b);
    if (ix.reaches(a, b) !== want || fresh2.reaches(a, b) !== want) throw new Error(`${what}: reaches(${a.slice(-3)}, ${b.slice(-3)}) want ${want}, got ${ix.reaches(a, b)} / rebuild ${fresh2.reaches(a, b)}`);
  }
}

/** 笨办法：「owner 的部件摆 asset 几次」整张抄一份。 */
function bruteCounts(r: AssetReader): Map<string, number> {
  const m = new Map<string, number>();
  for (const g of r.guids()) for (const it of bruteParts((r.find(g, []) as AssetDoc | undefined) as Doc | undefined)) { const k = `${g} ${(it.asset as Doc).ref as string}`; m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}
/** 第十一刀测试第 1 条：before → after 的差里的每一对都在 got 里；got 里一对只出现一次。交回差了几对（给计数用）。 */
function edgesCover(before: Map<string, number>, after: Map<string, number>, got: readonly PlaceEdge[] | null, what: string): number {
  if (got === null) throw new Error(`${what}: the part graph started over (it was recomputed) in the middle of a walk`);
  const have = new Set<string>();
  for (const e of got) { const k = `${e.owner} ${e.asset}`; if (have.has(k)) throw new Error(`${what}: edge ${k} reported twice`); have.add(k); }
  let n = 0;
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    if ((before.get(k) ?? 0) === (after.get(k) ?? 0)) continue;
    n++;
    if (!have.has(k)) throw new Error(`${what}: edge ${k} went ${before.get(k) ?? 0} → ${after.get(k) ?? 0} but apply did not report it (got ${J(got)})`);
  }
  return n;
}

const BAD: Rule = { name: "no-bad", check: (r, c) => { const out = []; for (const g of c ? c.assets.keys() : r.guids()) if ((r.find(g, []) as AssetDoc | undefined)?.bad === true) out.push({ rule: "no-bad", guid: g, detail: "bad" }); return out; } };

/** 随机走：直接写的手势（插、删、换 asset、换 override、整张换、拿掉东西、加东西、拷、换引用）+ 发一帧、落定、取消、撤销、重做、规矩拒。每次发布之后补，再三方对。 */
function walkDirect(seed: number, steps: number): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  const GS = graphs();
  const k = fresh({ rules: [BAD] }), A = k.aw, r = A.reader, W: AssetWriter = A.writer, g = A.gestures, h = A.history;
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  let pn = 0, an = 20;
  const item = (asset: Guid): Doc => ({ guid: P(++pn), asset: { ref: asset }, ...(R0() < 0.4 ? { override: { transform: { position: [1, 0, 0] } } } : {}) });
  for (let i = 1; i <= 6; i++) A.load.asset(gid(i), { _type: "plain", _etag: null, _timestamp: null, parts: [item(gid(1 + Math.floor(R0() * 7))), item(gid(1 + Math.floor(R0() * 7)))] } as never);
  GS.attach(A);
  const ix = GS.parts;
  let pubs = 0, last = "";
  let snap = bruteCounts(r);
  GS.places.onSettled((c, got) => {
    pubs++; count(`发布:${c?.why}`);
    const now = bruteCounts(r);
    if (edgesCover(snap, now, got, `seed ${seed} publish ${pubs} ${c?.why}`)) count("边变了");
    snap = now;
  });
  const someGuid = () => (R0() < 0.85 ? pick([...r.guids(), gid(1)]) : gid(0xf0 + Math.floor(R0() * 2)));
  const partGuids = (G: Guid): Guid[] => { const L = (r.find(G, []) as AssetDoc | undefined)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isObj(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const write = (p: U.WritePass): string => {
    const n = pick(["insert", "insert", "delPart", "setOf", "setOf", "setRef", "setOverride", "overrideInner", "itemKey", "itemNote", "whole", "delParts", "add", "remove", "copy", "repoint", "bad", "other"]);
    const G = someGuid(), ps = partGuids(G), X = ps.length ? pick(ps) : P(999);
    switch (n) {
      case "insert": {
        if (!Array.isArray((r.find(G, []) as AssetDoc | undefined)?.parts)) W.put(p, G, [], ["parts"], [[]]);
        W.insert(p, G, ["parts"], [item(someGuid())], { by: "guid", ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) }); break;
      }
      case "delPart": W.delete(p, G, ["parts"], [X], { by: "guid" }); break;
      case "setOf": W.put(p, G, ["parts"], [X], [R0() < 0.85 ? { ref: someGuid() } : R0() < 0.5 ? { ref: 5 } : { ref: someGuid(), x: 1 }], { by: "guid", sub: ["asset"] }); break;
      case "setRef": W.put(p, G, ["parts"], [X], [someGuid()], { by: "guid", sub: ["asset", "ref"] }); break;
      case "setOverride": if (R0() < 0.3) W.delete(p, G, ["parts"], [X], { by: "guid", sub: ["override"] }); else W.put(p, G, ["parts"], [X], [R0() < 0.6 ? { transform: { position: [2, 0, 0] } } : [1]], { by: "guid", sub: ["override"] }); break;
      case "overrideInner": W.put(p, G, ["parts"], [X], [{ hidden: true }], { by: "guid", sub: ["override", "display"] }); break;
      case "itemKey": W.put(p, G, ["parts", { by: "guid", is: X }], ["asset"], [{ ref: someGuid() }]); break;
      case "itemNote": W.put(p, G, ["parts", { by: "guid", is: X }], ["note"], [1]); break;
      case "whole": {
        const q = R0(), L: Json[] = [item(someGuid()), item(someGuid())];
        if (q < 0.15 && L.length) L.push({ ...(L[0] as Doc), asset: { ref: someGuid() } });          // guid 重了
        else if (q < 0.25) L.push({ guid: P(++pn), asset: someGuid() });                             // 一项认不出
        W.put(p, G, [], ["parts"], [q > 0.92 ? { not: "a list" } : L]); break;
      }
      case "delParts": W.delete(p, G, [], ["parts"]); break;
      case "add": W.add(p, gid(++an), "plain", { parts: [item(someGuid()), item(someGuid())] }); break;
      case "remove": W.remove(p, G); break;
      case "copy": W.copy(p, G, gid(++an)); break;
      case "repoint": repoint(W, p, new Map([[someGuid(), someGuid()]]), [...W.guids()]); break;
      case "bad": W.put(p, G, [], ["bad"], [true]); break;
      default: W.put(p, G, [], ["name"], [String(R0())]); break;
    }
    return n;
  };
  for (let i = 0; i < steps; i++) {
    const o = g.open;
    const act = !o ? pick(["begin", "begin", "begin", "undo", "redo"]) : pick(["write", "write", "write", "write", "flush", "commit", "commit", "cancel"]);
    count(act);
    try {
      switch (act) {
        case "begin": g.begin({ label: "直接", direct: true }); break;
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "write": count(`写:${write(o!.pass)}`); break;
        case "flush": o!.flush(); break;
        case "commit": o!.commit(); break;
        case "cancel": o!.cancel(); break;
      }
    } catch (e) {
      if (e instanceof U.ListenerError) throw new Error(`seed ${seed} step ${i} ${act}: a listener threw: ${String(e)}`);
      count(e instanceof Error && e.name === "RuleRefusedError" ? "规矩拒了" : "抛了");
      if (e instanceof Error && e.name === "RuleRefusedError" && g.open) g.open.cancel();
    }
    if (act !== "write" && act !== "begin") compare(r, ix, [gid(0xf0), gid(0xf1)], `seed ${seed} step ${i} after ${act} (${last})`);
    last = act;
  }
  if (g.open) g.open.cancel();
  compare(r, ix, [], `seed ${seed} end`);
  count(`发布次数:${pubs > 0 ? "有" : "无"}`);
  return kinds;
}

/** 两条规矩在落定的样子上守住了没有（笨办法）：认得出的 parts 里 guid 不重；谁都走不回自己。 */
function bruteLegal(r: AssetReader, what: string): void {
  for (const g of r.guids()) {
    const ps = bruteParts((r.find(g, []) as AssetDoc | undefined) as Doc | undefined).map((it) => it.guid);
    if (new Set(ps).size !== ps.length) throw new Error(`${what}: ${g.slice(-3)} has a repeated part guid`);
    if (bruteReaches(r, g, g)) throw new Error(`${what}: ${g.slice(-3)} places itself`);
  }
}

/** 随机走（后一半）：七条部件命令 + 整张 parts 换掉 + 加 / 删一样东西，走命令手势（跑、预演几帧、发一帧、落定、取消）和 do、撤销、重做；
 *  规矩装着（index 和规矩、发布共用一份）。每次发布之后和从头算、笨办法三方对；没手势开着时两条规矩在样子上守住。 */
function walkCommands(seed: number, steps: number): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  const GS = graphs();
  const k = fresh({ rules: partRules(() => GS.parts) }), A = k.aw, r = A.reader, g = A.gestures, h = A.history;
  registerPartCommands(k.reg);
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  let pn = 0, an = 20, pubs = 0;
  const stored = (asset: Guid): Doc => ({ guid: P(++pn), asset: { ref: asset }, ...(R0() < 0.3 ? { override: { transform: { position: [1, 0, 0] } } } : {}) });
  // 开头的样子没有圈、guid 不重：i 只摆比自己大的（大过 8 的 = 不在的）
  for (let i = 1; i <= 8; i++) {
    const ps: Doc[] = [];
    for (let j = 0; j < 3; j++) if (R0() < 0.6) { const t = i + 1 + Math.floor(R0() * 4); ps.push(stored(t <= 8 ? gid(t) : gid(0xf0))); }
    A.load.asset(gid(i), { _type: "plain", _etag: null, _timestamp: null, ...(ps.length || R0() < 0.5 ? { parts: ps } : {}), ...(R0() < 0.4 ? { link: { ref: gid(1 + Math.floor(R0() * 8)) } } : {}) } as never);
  }
  GS.attach(A);
  const ix = GS.parts;
  let snap = bruteCounts(r);
  GS.places.onSettled((c, got) => {
    pubs++; count(`发布:${c?.why}`);
    const now = bruteCounts(r);
    if (edgesCover(snap, now, got, `seed ${seed} publish ${pubs} ${c?.why}`)) count("边变了");
    snap = now;
  });
  const someGuid = () => (R0() < 0.85 ? pick([...r.guids(), gid(1)]) : gid(0xf0 + Math.floor(R0() * 2)));
  const newGuid = () => (R0() < 0.2 ? gid(0xf0 + Math.floor(R0() * 2)) : gid(++an));
  const partGuids = (G: Guid): Guid[] => { const L = (r.find(G, []) as AssetDoc | undefined)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isObj(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const call = (): U.Call => {
    const n = pick(["part.add", "part.add", "part.delete", "part.setOwner", "part.reorder", "part.setAsset", "part.setAsset", "part.setProperty", "part.revertProperty", "asset.shallowCopy", "part.makeUnique", "setParts", "remove", "add", "junk"]);
    const G = someGuid(), ps = partGuids(G), X = ps.length ? pick(ps) : P(999);
    const some = (): Guid[] => (ps.length ? [...new Set([pick(ps), pick(ps)])] : [P(999)]);
    switch (n) {
      case "part.add": return { name: n, args: { owner: G, part: { guid: P(++pn), asset: someGuid(), ...(R0() < 0.3 ? { override: { display: { hidden: true } } } : {}) }, ...(ps.length && R0() < 0.4 ? { before: pick(ps) } : {}) } };
      case "part.delete": return { name: n, args: { owner: G, parts: some() } };
      case "part.setOwner": return { name: n, args: { owner: G, part: X, to: R0() < 0.15 ? G : someGuid() } };
      case "part.reorder": return { name: n, args: { owner: G, part: X, ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) } };
      case "part.setAsset": return { name: n, args: { owner: G, parts: some(), asset: someGuid() } };
      case "part.setProperty": { const S = some(); return { name: n, args: { owner: G, parts: S, name: pick(["transform", "display", "tint"]), values: S.map((): Json => (pick<Json>([{ position: [1, 2, 3] }, { hidden: true }, 5]))) } }; }
      case "part.revertProperty": return { name: n, args: { owner: G, parts: some(), name: pick(["transform", "display", "tint"]) } };
      case "asset.shallowCopy": return { name: n, args: { pairs: R0() < 0.5 ? [[G, newGuid()]] : [[G, newGuid()], [someGuid(), newGuid()]] } };
      case "part.makeUnique": return { name: n, args: { owner: G, parts: some(), guid: newGuid() } };
      case "setParts": {   // 整张 parts 换掉（有时 guid 重了、一项认不出、不是清单）
        const q = R0(), L: Json[] = [stored(someGuid()), stored(someGuid())];
        if (q < 0.15) L.push({ ...(L[0] as Doc), asset: { ref: someGuid() } });
        else if (q < 0.25) L.push({ guid: P(++pn), asset: someGuid() });
        return { name: "setProp", args: { guid: G, name: "parts", value: q > 0.92 ? { not: "a list" } : L } };
      }
      case "remove": return { name: "remove", args: { guid: G } };
      case "add": return { name: "add", args: { guid: newGuid(), type: "plain", props: { parts: [stored(someGuid()), stored(someGuid())] } } };
      default: return { name: pick(["part.add", "part.delete", "part.setOwner", "part.reorder", "part.setAsset", "part.setProperty", "part.revertProperty", "asset.shallowCopy", "part.makeUnique"]), args: pick<Json>([null, {}, { owner: 5 }, { owner: G, parts: [] }, { owner: G, part: X, to: G, extra: 1 }, { pairs: [[G]] }]) };
    }
  };
  const tag = (c: U.Call) => (c.name === "setProp" ? "setParts" : c.name);
  const trail: string[] = [], note = (x: string) => { trail.push(x); if (trail.length > 8) trail.shift(); };
  A.onChanges((c) => note(`  发布 ${c.why}: ${[...c.assets.keys()].map((x) => x.slice(-2)).join(",")}`));
  for (let i = 0; i < steps; i++) {
    const o = g.open;
    const act = !o ? pick(["begin", "begin", "do", "do", "undo", "redo"]) : pick(["run", "run", "run", "preview", "preview", "flush", "commit", "commit", "cancel"]);
    count(act);
    let published = act !== "run" && act !== "preview" && act !== "begin";
    try {
      switch (act) {
        case "begin": g.begin({ label: "命令" }); break;
        case "do": { const c = call(); note(`do ${J(c)}`); g.do(c); count(`成:${tag(c)}`); break; }
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "run": { const c = call(); note(`run ${J(c)}`); o!.run(c); count(`成:${tag(c)}`); break; }
        case "preview": { const c = call(); note(`preview ${J(c)}`); o!.preview(c); count(`成:${tag(c)}`); count("预演"); break; }
        case "flush": o!.flush(); break;
        case "commit": o!.commit(); break;
        case "cancel": o!.cancel(); break;
      }
    } catch (e) {
      if (e instanceof U.ListenerError) throw new Error(`seed ${seed} step ${i} ${act}: a listener threw: ${String(e)}`);
      const refused = e instanceof Error && e.name === "RuleRefusedError";
      if (refused) { count("规矩拒了"); for (const p of (e as unknown as { problems: { rule: string }[] }).problems) count(`拒:${p.rule}`); }
      else { count("抛了"); if (act === "commit") published = false; }
      // 被拒：一半的时候取消，一半的时候开着接着走（开着 = 没发布，部件图交出去的边还没交，这时不比）
      if (refused && g.open && R0() < 0.5) { g.open.cancel(); count("拒后取消"); }
      if (refused && g.open) published = false;
    }
    if (!["run", "preview", "do"].includes(act)) note(act);
    try { if (published) compare(r, ix, [gid(0xf0), gid(0xf1)], `seed ${seed} step ${i} after ${act}`); }
    catch (e) { throw new Error(`${String((e as Error).message)}\n最近几下：\n${trail.join("\n")}`); }
    if (!g.open && published) bruteLegal(r, `seed ${seed} step ${i} after ${act}`);
  }
  if (g.open) g.open.cancel();
  compare(r, ix, [], `seed ${seed} end`); bruteLegal(r, `seed ${seed} end`);
  count(`发布次数:${pubs > 0 ? "有" : "无"}`);
  return kinds;
}

describe("第十刀测试第 4 条（前一半）：谁摆着谁只靠清单补齐，和从头算、笨办法对", () => {
  it("手写的：places 去重排序、placedBy、reaches（自己不算、圈、经过不在的到此为止、认不出的 parts = 空的）", () => {
    const GS = graphs(), k = fresh(), L = (n: number, d: Doc) => k.aw.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    const it = (p: number, asset: number): Doc => ({ guid: P(p), asset: { ref: gid(asset) } });
    L(1, { parts: [it(1, 3), it(2, 2), it(3, 3), it(4, 0xff)] });
    L(2, { parts: [it(5, 4)] });
    L(3, { parts: [it(6, 1)] });                       // 1 → 3 → 1 圈
    L(4, { parts: "坏的", ref: { ref: gid(1) } });     // 认不出 + 只是引用（不算摆）
    L(5, { parts: [it(7, 0xff)] });
    L(6, { parts: [it(8, 6)] });                       // 摆自己
    GS.attach(k.aw);
    const ix = GS.parts;
    eq(J(ix.places(gid(1))), J([gid(2), gid(3), gid(0xff)]), "去重、照 GUID 排、不在的也列");
    eq(J(ix.places(gid(4))), "[]", "认不出 = 空的");
    eq(J(ix.places(gid(0xff))), "[]", "不在 = 空的");
    eq(J(ix.placedBy(gid(3))), J([gid(1)]), "两个部件摆着 3，只列一次");
    eq(J(ix.placedBy(gid(0xff))), J([gid(1), gid(5)]), "不在的也知道谁摆着它");
    eq(J(ix.placedBy(gid(1))), J([gid(3)]), "4 只是引用 1，不算摆");
    eq(J([ix.reaches(gid(1), gid(1)), ix.reaches(gid(2), gid(2)), ix.reaches(gid(6), gid(6)), ix.reaches(gid(4), gid(4))]), "[true,false,true,false]", "自己不算；圈和摆自己算");
    eq(J([ix.reaches(gid(1), gid(4)), ix.reaches(gid(2), gid(1)), ix.reaches(gid(5), gid(0xff)), ix.reaches(gid(0xff), gid(5))]), "[true,false,true,false]", "一层一层；到不在的那一枝到此为止");
    compare(k.aw.reader, ix, [], "手写的");
  });
  it("随机走 16 个种子 × 300 步：每次发布之后部件图补，和从头算、笨办法三方对", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 16; seed++) for (const [n, c] of Object.entries(walkDirect(seed, 300))) sum[n] = (sum[n] ?? 0) + c;
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "规矩拒了", "写:whole", "写:remove", "写:setOverride", "写:itemKey", "写:repoint", "写:copy", "边变了"]) assert((sum[n] ?? 0) > 3, `走到了 ${n}：${sum[n] ?? 0}`);
  });
});

describe("第十刀测试第 4 条（后一半）：命令走的随机，规矩装着，部件图和规矩、发布共用一份", () => {
  it("随机走 12 个种子 × 300 步：七条命令 + 整张换 + 加删东西、预演几帧、取消、被拒、撤销重做；每次发布之后三方对，落定的样子两条规矩守住", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 12; seed++) for (const [n, c] of Object.entries(walkCommands(seed, 300))) sum[n] = (sum[n] ?? 0) + c;
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "预演", "规矩拒了", "拒:part-guid-unique", "拒:no-place-loop", "拒后取消", "抛了",
      "成:part.add", "成:part.delete", "成:part.setOwner", "成:part.reorder", "成:part.setAsset", "成:part.setProperty", "成:part.revertProperty", "成:asset.shallowCopy", "成:part.makeUnique", "成:setParts", "成:remove", "成:add", "边变了"]) assert((sum[n] ?? 0) > 3, `走到了 ${n}：${sum[n] ?? 0}`);
  });
});

describe("第十一刀测试第 1 条：onSettled 交回变了的边（第十三刀（改）：原来是 apply 交回的）", () => {
  it("手写的：加部件、删部件、换摆的是谁、整张 parts 换掉（guid 重了）、删一样东西、撤销、重做、认不出、只改盖的——每一步交回的正好是次数动过的那几对", () => {
    const GS = graphs();
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, h = A.history;   // 不装规矩：guid 重了那一步规矩会拒，这里测的是补齐
    registerPartCommands(k.reg);
    const it = (p: number, asset: number): Doc => ({ guid: P(p), asset: { ref: gid(asset) } });
    const L = (n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    L(1, { parts: [it(1, 2), it(2, 3), it(3, 3)] });
    L(2, { parts: [it(4, 3)] });
    L(3, {}); L(4, {});
    GS.attach(A);
    let last: readonly PlaceEdge[] | null = null, snap = bruteCounts(r);
    GS.places.onSettled((c, got) => { last = got; const now = bruteCounts(r); edgesCover(snap, now, got, `publish ${c?.why}`); snap = now; });
    const key = (e: PlaceEdge) => `${e.owner} ${e.asset}`;
    const sorted = (xs: readonly PlaceEdge[] | null) => (xs === null ? "null" : J([...xs].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)).map((e) => ({ owner: e.owner, asset: e.asset }))));
    const E = (...xs: [number, number][]) => sorted(xs.map(([o, f]) => ({ owner: gid(o), asset: gid(f) })));
    const step = (what: string, fn: () => void, want: string) => { last = null; fn(); eq(sorted(last), want, what); };
    step("加部件：1 多摆一次 4", () => g.do({ name: "part.add", args: { owner: gid(1), part: { guid: P(5), asset: gid(4) } } }), E([1, 4]));
    step("删部件：1 摆 3 从两次变一次", () => g.do({ name: "part.delete", args: { owner: gid(1), parts: [P(2)] } }), E([1, 3]));
    step("换摆的是谁：p1 从 2 换成 3", () => g.do({ name: "part.setAsset", args: { owner: gid(1), parts: [P(1)], asset: gid(3) } }), E([1, 2], [1, 3]));
    step("只改盖的：次数没动 = 空的", () => g.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "display", values: [{ hidden: true }] } }), "[]");
    step("整张 parts 换掉，guid 重了（重的那一项摆 4）", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [it(6, 1), { ...it(6, 4) }] } }), E([2, 1], [2, 3], [2, 4]));
    step("删一样东西：它原来摆着的每一样各一条", () => g.do({ name: "remove", args: { guid: gid(1) } }), E([1, 3], [1, 4]));
    step("撤销：都回来", () => h.undo(), E([1, 3], [1, 4]));
    step("重做：又都没了", () => h.redo(), E([1, 3], [1, 4]));
    step("parts 换成认不出的：原来摆着的全没了", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: { not: "a list" } } }), E([2, 1], [2, 4]));
    step("整份换回一样的 parts：次数没动 = 空的", () => g.do({ name: "setProp", args: { guid: gid(3), name: "parts", value: [] } }), "[]");
  });
});
