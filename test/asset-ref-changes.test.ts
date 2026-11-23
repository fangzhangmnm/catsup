// test/asset-ref-changes.test.ts —— 大刀第十四刀第 4 节第 4 条：工件交的「引用的差」对笨办法（发布时的 refs、一步开着时 unpublished() 的 refs）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十四刀第 1 段）。笨办法：每样东西的 JSON 深抄下来，前后各数一遍「谁被指了几次」相减；
//   exact 的那几条再去 JSON 里那条路上看：加的在现在这份里读得到 {ref: target}、减的在上一份里读得到。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetChanges, Guid, RefChange } from "../lib/asset-workpiece/index.ts";
import { refWalk } from "./ref-walk-kit.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

type V = unknown;
const RES = new Set(["_type", "_etag", "_timestamp"]);
const isD = (v: V): v is Record<string, V> => !!v && typeof v === "object" && !Array.isArray(v);
const copy = (v: V): V => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
function counts(doc: V): Map<string, number> {
  const m = new Map<string, number>();
  const walk = (v: V): void => {
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (!isD(v)) return;
    const ks = Object.keys(v);
    if (ks.length === 1 && ks[0] === "ref" && typeof v.ref === "string") { m.set(v.ref, (m.get(v.ref) ?? 0) + 1); return; }
    for (const k of ks) walk(v[k]);
  };
  if (isD(doc)) for (const k of Object.keys(doc)) if (!RES.has(k)) walk(doc[k]);
  return m;
}
function at(doc: V, path: RefChange["at"]): V {
  let p = doc;
  for (const s of path) {
    if (typeof s === "string") p = isD(p) && Object.prototype.hasOwnProperty.call(p, s) ? p[s] : undefined;
    else p = Array.isArray(p) ? p.find((x) => isD(x) && x[s.by] === s.is) : undefined;
    if (p === undefined) return undefined;
  }
  return p;
}
function check(what: string, guids: Iterable<Guid>, before: Map<Guid, V>, now: (g: Guid) => V, got: ReadonlyMap<Guid, readonly RefChange[]>): number {
  let n = 0;
  for (const g of new Set([...guids, ...before.keys()])) {
    const b = before.get(g), a = now(g), want = new Map<string, number>();
    for (const [t, c] of counts(a)) want.set(t, (want.get(t) ?? 0) + c);
    for (const [t, c] of counts(b)) want.set(t, (want.get(t) ?? 0) - c);
    const sum = new Map<string, number>();
    for (const r of got.get(g) ?? []) {
      n++;
      sum.set(r.target, (sum.get(r.target) ?? 0) + r.d);
      if (r.exact) {
        const there = at(r.d > 0 ? a : b, r.at);
        assert(isD(there) && Object.keys(there).length === 1 && there.ref === r.target, `${what} ${g}: exact ${r.d > 0 ? "+" : "-"}${r.target} at ${JSON.stringify(r.at)} but there is ${JSON.stringify(there)}`);
      }
    }
    const norm = (m: Map<string, number>) => JSON.stringify([...m].filter(([, c]) => c !== 0).sort());
    eq(norm(sum), norm(want), `${what} ${g}: refs add up to the brute difference`);
  }
  return n;
}

describe("第十四刀第 4 节第 4 条：引用的差对笨办法（随机走：直接写、命令、发帧、落定、取消、撤销、重做）", () => {
  it("发布时 assets 里每样东西的 refs、一步开着时 unpublished() 的 refs，加起来都等于前后各数一遍相减；exact 的那条路上读得到那个引用", () => {
    let checked = 0, published = 0, mid = 0;
    for (const seed of [1401, 1402, 1403]) {
      let snap = new Map<Guid, V>(), reader: { guids(): Iterable<Guid>; doc(g: Guid): V } | null = null;
      let aw: { unpublished(): AssetChanges | null; onChanges(f: (c: AssetChanges) => void): () => void } | null = null;
      const take = () => { snap = new Map([...reader!.guids()].map((g) => [g, copy(reader!.doc(g))])); };
      const refsOf = (c: AssetChanges) => new Map([...c.assets].map(([g, x]) => [g, x.refs]));
      refWalk(seed, 260, {
        setup(w) {
          aw = w.aw; reader = w.aw.reader as never; take();
          w.aw.onChanges((c) => { checked += check(`publish ${c.why}`, reader!.guids(), snap, (g) => reader!.doc(g), refsOf(c)); published++; take(); });
        },
        settled() {},
        midStep(what) {
          const u = aw!.unpublished();
          if (!u) return;
          checked += check(`unpublished after ${what}`, reader!.guids(), snap, (g) => reader!.doc(g), refsOf(u));
          mid++;
        },
      });
    }
    assert(published > 100 && mid > 100 && checked > 100, `walked enough: ${published} publishes, ${mid} mid-step checks, ${checked} ref changes`);
  });
});

describe("第十四刀第 1.3 节：写在引用里面一个键，它本身变成或者不再是引用", () => {
  it("换 ref 的值、往引用里加一个键（不再是引用）、再拿掉（又是了）、整个换掉：每一下的 refs 都在上一层那条路上", () => {
    const k = fresh(), A = k.aw, W = A.writer, G = gid(1), T = gid(2), U = gid(3);
    A.load.asset(G, { _type: "plain", _etag: null, _timestamp: null, link: { ref: T } });
    const got: string[] = [];
    A.onChanges((c) => { for (const r of c.assets.get(G)?.refs ?? []) got.push(`${r.d > 0 ? "+" : "-"}${r.target}@${JSON.stringify(r.at)}${r.exact ? "" : "~"}`); got.push("|"); });
    const one = (f: (p: never) => void) => { const x = A.gestures.begin({ label: "t", direct: true }); f(x.pass as never); x.commit(); };
    one((p) => W.put(p, G, ["link"], ["ref"], [U]));
    one((p) => W.put(p, G, ["link"], ["x"], [1]));
    one((p) => W.delete(p, G, ["link"], ["x"]));
    one((p) => W.put(p, G, [], ["link"], [[{ ref: T }]]));
    eq(got.join(" ").replaceAll(T, "T").replaceAll(U, "U"), [
      `-T@["link"] +U@["link"] |`, `-U@["link"] |`, `+U@["link"] |`, `-U@["link"] +T@["link"]~ |`,
    ].join(" "), "四下");
  });
});
