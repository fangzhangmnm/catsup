// test/place-index.test.ts —— 大刀第十刀测试第 4 条：谁摆着谁（PlaceIndex）只靠每次发布的清单补齐，和从头算的、和笨办法对。施工单 ai-docs/20261121-big-knife-workorder.md「第十刀」。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 2 段：前一半，直接写的手势）。
// 只经 lib/expansion/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts（夹具 asset-workpiece-kit.ts）。样本全是这里手写 / 随机造的新的。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetReader, AssetWriter, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { PlaceIndex } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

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
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.of) || J(Object.keys(it.of)) !== '["ref"]' || typeof it.of.ref !== "string") return [];
    if (Object.prototype.hasOwnProperty.call(it, "override") && !isObj(it.override)) return [];
  }
  return L as Doc[];
}
const brutePlaces = (r: AssetReader, g: Guid): Guid[] => [...new Set(bruteParts(r.doc(g) as Doc | undefined).map((it) => (it.of as Doc).ref as Guid))].sort();
function bruteReaches(r: AssetReader, from: Guid, to: Guid): boolean {
  const seen = new Set<Guid>(), st = brutePlaces(r, from);
  while (st.length) { const g = st.pop()!; if (g === to) return true; if (seen.has(g)) continue; seen.add(g); st.push(...brutePlaces(r, g)); }
  return false;
}
/** 三样读的口：现补的、从头算的、笨办法，在这几个 guid 上逐个对。 */
function compare(r: AssetReader, ix: PlaceIndex, extra: readonly Guid[], what: string): void {
  const fresh2 = new PlaceIndex(); fresh2.rebuild(r);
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

const BAD: Rule = { name: "no-bad", check: (r, c) => { const out = []; for (const g of c ? c.assets.keys() : r.guids()) if (r.doc(g)?.bad === true) out.push({ rule: "no-bad", guid: g, detail: "bad" }); return out; } };

/** 随机走：直接写的手势（插、删、换 of、换 override、整张换、拿掉东西、加东西、拷、换引用）+ 发一帧、落定、取消、撤销、重做、规矩拒。每次发布之后补，再三方对。 */
function walkDirect(seed: number, steps: number): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  const k = fresh({ rules: [BAD] }), A = k.aw, r = A.reader, W: AssetWriter = A.writer, g = A.gestures, h = A.history;
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  let pn = 0, an = 20;
  const item = (of: Guid): Doc => ({ guid: P(++pn), of: { ref: of }, ...(R0() < 0.4 ? { override: { transform: { position: [1, 0, 0] } } } : {}) });
  for (let i = 1; i <= 6; i++) A.load.asset(gid(i), { _type: "plain", _etag: null, _timestamp: null, parts: [item(gid(1 + Math.floor(R0() * 7))), item(gid(1 + Math.floor(R0() * 7)))] } as never);
  const ix = new PlaceIndex(); ix.rebuild(r);
  let pubs = 0, last = "";
  A.onChanges((c) => { pubs++; count(`发布:${c.why}`); ix.apply(r, c); if (R0() < 0.1) ix.apply(r, c); });
  const someGuid = () => (R0() < 0.85 ? pick([...r.guids(), gid(1)]) : gid(0xf0 + Math.floor(R0() * 2)));
  const partGuids = (G: Guid): Guid[] => { const L = r.doc(G)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isObj(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const write = (p: U.WritePass): string => {
    const n = pick(["insert", "insert", "delPart", "setOf", "setOf", "setRef", "setOverride", "overrideInner", "itemKey", "itemNote", "whole", "delParts", "add", "remove", "copy", "repoint", "bad", "other"]);
    const G = someGuid(), ps = partGuids(G), X = ps.length ? pick(ps) : P(999);
    switch (n) {
      case "insert": {
        if (!Array.isArray(r.doc(G)?.parts)) W.put(p, G, [], ["parts"], [[]]);
        W.insert(p, G, ["parts"], [item(someGuid())], { by: "guid", ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) }); break;
      }
      case "delPart": W.delete(p, G, ["parts"], [X], { by: "guid" }); break;
      case "setOf": W.put(p, G, ["parts"], [X], [R0() < 0.85 ? { ref: someGuid() } : R0() < 0.5 ? { ref: 5 } : { ref: someGuid(), x: 1 }], { by: "guid", sub: ["of"] }); break;
      case "setRef": W.put(p, G, ["parts"], [X], [someGuid()], { by: "guid", sub: ["of", "ref"] }); break;
      case "setOverride": if (R0() < 0.3) W.delete(p, G, ["parts"], [X], { by: "guid", sub: ["override"] }); else W.put(p, G, ["parts"], [X], [R0() < 0.6 ? { transform: { position: [2, 0, 0] } } : [1]], { by: "guid", sub: ["override"] }); break;
      case "overrideInner": W.put(p, G, ["parts"], [X], [{ hidden: true }], { by: "guid", sub: ["override", "display"] }); break;
      case "itemKey": W.put(p, G, ["parts", { by: "guid", is: X }], ["of"], [{ ref: someGuid() }]); break;
      case "itemNote": W.put(p, G, ["parts", { by: "guid", is: X }], ["note"], [1]); break;
      case "whole": {
        const q = R0(), L: Json[] = [item(someGuid()), item(someGuid())];
        if (q < 0.15 && L.length) L.push({ ...(L[0] as Doc), of: { ref: someGuid() } });          // guid 重了
        else if (q < 0.25) L.push({ guid: P(++pn), of: someGuid() });                             // 一项认不出
        W.put(p, G, [], ["parts"], [q > 0.92 ? { not: "a list" } : L]); break;
      }
      case "delParts": W.delete(p, G, [], ["parts"]); break;
      case "add": W.add(p, gid(++an), "plain", { parts: [item(someGuid()), item(someGuid())] }); break;
      case "remove": W.remove(p, G); break;
      case "copy": W.copy(p, G, gid(++an)); break;
      case "repoint": W.repoint(p, new Map([[someGuid(), someGuid()]])); break;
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

describe("第十刀测试第 4 条（前一半）：谁摆着谁只靠清单补齐，和从头算、笨办法对", () => {
  it("手写的：places 去重排序、placedBy、reaches（自己不算、圈、经过不在的到此为止、认不出的 parts = 空的）", () => {
    const k = fresh(), L = (n: number, d: Doc) => k.aw.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
    const it = (p: number, of: number): Doc => ({ guid: P(p), of: { ref: gid(of) } });
    L(1, { parts: [it(1, 3), it(2, 2), it(3, 3), it(4, 0xff)] });
    L(2, { parts: [it(5, 4)] });
    L(3, { parts: [it(6, 1)] });                       // 1 → 3 → 1 圈
    L(4, { parts: "坏的", ref: { ref: gid(1) } });     // 认不出 + 只是引用（不算摆）
    L(5, { parts: [it(7, 0xff)] });
    L(6, { parts: [it(8, 6)] });                       // 摆自己
    const ix = new PlaceIndex(); ix.rebuild(k.aw.reader);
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
  it("随机走 16 个种子 × 300 步：每次发布之后补（有时同一份补两次），和从头算、笨办法三方对", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 16; seed++) for (const [n, c] of Object.entries(walkDirect(seed, 300))) sum[n] = (sum[n] ?? 0) + c;
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "规矩拒了", "写:whole", "写:remove", "写:setOverride", "写:itemKey", "写:repoint", "写:copy"]) assert((sum[n] ?? 0) > 3, `走到了 ${n}：${sum[n] ?? 0}`);
  });
});
