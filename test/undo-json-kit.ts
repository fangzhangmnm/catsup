// test/undo-json-kit.ts —— JSON 组件给合同测试用的 subject（大刀第一刀；不叫 .test.ts 的工具文件）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 lib/undo/index.ts。
// 影子 = 一张平的 Map<名字, JSON>（深拷贝，照普通对象改）；照片 = 按名字排好的 [名字, 值] 写成 JSON（对象的键照原来的先后）。
import * as U from "../lib/undo/index.ts";
import type { Subject } from "./undo-contract.ts";

type J = U.Json;
type M = Record<string, J>;
export interface JsonH {
  readonly s: U.JsonStore; shadow: Map<string, J>;
  /** 第七刀第 7 节第 8 条：只靠订阅维护的影子——每次发布只照 changed / touched 去 has / find 读回来更新；bad = 哪一次对不上。 */
  readonly mirror: Map<string, J>; bad: string | null; pubs: number;
  /** 大刀第十四刀第 4 节第 1 条（opts.diff）：上一次发布时、这一步开头时的深抄；diffs = 查过几处。 */
  pubBase: Map<string, J>; stepBase: Map<string, J> | null; lastPass: U.WritePass | null; diffs: number;
}

// ---- 第十四刀第 4 节第 1 条：底层的「从什么变成什么」对着深抄查 ----
/** 比的时候：字典的键排好、数组的项排好（diff 不报先后：项的地址只有身份）。 */
const canon = (v: J | undefined): string => {
  const c = (x: J): unknown => (Array.isArray(x) ? x.map((y) => JSON.stringify(c(y))).sort() : isD(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, c(x[k])])) : x);
  return v === undefined ? "<none>" : JSON.stringify(c(v));
};
const stepF = (node: J | undefined, s: Step): J | undefined => {
  if (typeof s === "string") return isD(node) && own(node, s) ? node[s] : undefined;
  return Array.isArray(node) ? node.find((x) => isD(x) && own(x, s.by) && x[s.by] === s.is) : undefined;
};
const cloneMap = (m: { keys(): IterableIterator<string>; get(k: string): J | undefined }) => new Map([...m.keys()].map((k) => [k, clone(m.get(k)!)]));
/** 照 changes 把 base 的深抄改成「现在」：每一处 before 要和深抄在这条路上的一样、before ≠ after、报的地方互不包含；改完要和现在一样。交回查过几处。 */
export function checkDiff(r: U.JsonChanges | null, base: Map<string, J>, now: Map<string, J>, what: string): number {
  const copy = new Map([...base].map(([k, v]) => [k, clone(v)]));
  let n = 0;
  for (const c of r?.changed ?? []) {
    const seen: (readonly U.JsonStep[])[] = [];
    c.diff((at, before, after) => {
      n++;
      const tag = `${what} ${c.key} ${JSON.stringify(at)}`;
      if (canon(before) === canon(after)) throw new Error(`${tag}: before and after are the same ${canon(before)}`);
      const enc = (p: readonly U.JsonStep[]) => p.map((x) => JSON.stringify(x));
      for (const o of seen) { const a = enc(o), b = enc(at), m = Math.min(a.length, b.length); if (a.slice(0, m).join() === b.slice(0, m).join()) throw new Error(`${tag}: contains / is inside ${JSON.stringify(o)}`); }
      seen.push(at);
      let node: J | undefined = copy.get(c.key);
      for (let i = 0; i < at.length; i++) node = stepF(node, at[i] as Step);
      if (canon(node) !== canon(before)) throw new Error(`${tag}: before ${canon(before)} but the copy has ${canon(node)}`);
      const b2 = before === undefined ? undefined : clone(before), a2 = after === undefined ? undefined : clone(after);
      if (!at.length) { if (a2 === undefined) copy.delete(c.key); else copy.set(c.key, a2); return; }
      let up: J | undefined = copy.get(c.key);
      for (let i = 0; i < at.length - 1; i++) up = stepF(up, at[i] as Step);
      const s = at[at.length - 1] as Step;
      if (typeof s === "string") { if (!isD(up)) throw new Error(`${tag}: the parent is not a dictionary`); if (a2 === undefined) delete (up as Record<string, J>)[s]; else put1(up as M, s, a2); }
      else {
        if (!Array.isArray(up)) throw new Error(`${tag}: the parent is not a list`);
        const p = up.findIndex((x) => isD(x) && own(x, s.by) && x[s.by] === s.is);
        if (a2 === undefined) { if (p < 0) throw new Error(`${tag}: no item to take out`); (up as J[]).splice(p, 1); }
        else if (p >= 0) (up as J[])[p] = a2; else (up as J[]).push(a2);
      }
      void b2;
    });
  }
  // 大刀第十五刀 4½：plain 的地方（数换数）diff 不报 = 覆盖：照「现在」的值抄过来（这一处现在不在了 = 被结构的写拿掉了，差里已经有）。
  for (const c of r?.changed ?? []) for (const t of c.touched) if (t.plain) for (const path of placesOf(t)) {
    let node: J | undefined = now.get(c.key);
    for (const s of path) node = stepF(node, s as Step);
    if (node === undefined) continue;
    let up: J | undefined = copy.get(c.key);
    if (!path.length) { copy.set(c.key, clone(node)); continue; }
    for (let i = 0; i < path.length - 1; i++) up = stepF(up, path[i] as Step);
    const s = path[path.length - 1] as Step;
    if (typeof s === "string" && isD(up)) put1(up as M, s, clone(node));
    else if (typeof s !== "string" && Array.isArray(up)) { const p = up.findIndex((x) => isD(x) && own(x, s.by) && x[s.by] === s.is); if (p >= 0) (up as J[])[p] = clone(node); }
    else throw new Error(`${what} ${c.key} ${JSON.stringify(path)}: a plain place the copy can't reach`);
  }
  for (const k of new Set([...copy.keys(), ...now.keys()])) if (canon(copy.get(k)) !== canon(now.get(k))) throw new Error(`${what}: after applying the diff ${k} is ${canon(copy.get(k))} but now it is ${canon(now.get(k))}`);
  return n;
}
/** 一条 touched 写过的那几处（从这个名字的根起的路）。 */
function placesOf(t: U.JsonTouched): U.JsonStep[][] {
  const ch = t.children;
  if (!ch) return [[...t.at]];
  return ch.ids.map((id) => [...t.at, ch.by === null ? String(id) : { by: ch.by, is: id }, ...ch.sub] as U.JsonStep[]);
}
const KEYS = ["a", "b", "c", "d", "e"];
const NONE = "<none>";
const enc = (v: J | undefined) => (v === undefined ? NONE : v);
const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

export function randJson(rnd: () => number, depth = 2): J {
  const r = rnd();
  if (depth <= 0 || r < 0.45) {
    const q = rnd();
    return q < 0.15 ? null : q < 0.3 ? rnd() < 0.5 : q < 0.6 ? Math.floor(rnd() * 5) : q < 0.75 ? Math.round(rnd() * 100) / 8 : pick(["", "x", "yy", "猫"], rnd);
  }
  if (r < 0.7) return Array.from({ length: Math.floor(rnd() * 4) }, () => randJson(rnd, depth - 1));
  const o: M = {};
  for (const k of ["x", "y", "z", "w"]) if (rnd() < 0.5) o[k] = randJson(rnd, depth - 1);
  return o;
}
const clone = (v: J): J => JSON.parse(JSON.stringify(v)) as J;
const photo = (m: { keys(): IterableIterator<string>; get(k: string): J | undefined }) => JSON.stringify([...m.keys()].sort().map((k) => [k, m.get(k)]));

/** 订阅的人照一次发布更新影子：只用 changed / touched 和 has / find（第七刀第 8 条）。
 *  每一处写过的地方：容器那一条（children 不是 null）= 照 at 把那个容器整个读回来；写在一处（children 是 null）= 把那一处的上一层读回来
 *  （键的先后也跟着）。路短的先做；真的里面已经没有的 = 影子里也拿掉。 */
function follow(h: JsonH, r: U.JsonChanges): void {
  for (const c of r.changed) {
    if (!h.s.has(c.key)) { h.mirror.delete(c.key); continue; }
    const paths = c.touched.map((t) => (t.children ? t.at : t.at.slice(0, -1))).sort((a, b) => a.length - b.length);
    for (const at of paths) {
      if (!at.length || !h.mirror.has(c.key)) { h.mirror.set(c.key, clone(h.s.get(c.key)!)); continue; }
      let node: J | undefined = h.mirror.get(c.key);
      for (let i = 0; i < at.length - 1 && node !== undefined; i++) node = stepM(node, at[i] as Step);
      if (node === undefined) continue;   // 上面那一层没了：更短的那一条盖住
      const real = h.s.find([c.key, ...at]), s = at[at.length - 1];
      if (typeof s === "string") {
        if (!isD(node)) continue;
        if (real === undefined) delete (node as Record<string, J>)[s];
        else if (own(node, s)) (node as Record<string, J>)[s] = clone(real);
        else put1(node, s, clone(real));
      } else {
        const p = idx(node, s.by)?.get(s.is);
        if (p === undefined) continue;
        if (real === undefined) (node as J[]).splice(p, 1); else (node as J[])[p] = clone(real);
      }
    }
  }
}

export function jsonSubject(name: string, opts: { setIn?: boolean; ports?: boolean; diff?: boolean } = {}): Subject<JsonH> {
  return {
    name,
    make: (wp, rnd) => {
      const s = new U.JsonStore(wp, name, { devChecks: true });   // 第七刀第 4 节：默认开着
      const shadow = new Map<string, J>();
      for (const k of KEYS) if (rnd() < 0.5) { const v = opts.ports ? randDoc(rnd) : randJson(rnd); s.load(k, v); shadow.set(k, clone(v)); }
      const h: JsonH = { s, shadow, mirror: new Map([...shadow].map(([k, v]) => [k, clone(v)])), bad: null, pubs: 0, pubBase: cloneMap(s), stepBase: null, lastPass: null, diffs: 0 };
      wp.onChanges((c) => {
        const r = c.reports.get(name) as U.JsonChanges | undefined;
        if (opts.diff) { h.diffs += checkDiff(r ?? null, h.pubBase, cloneMap(h.s), `publish (${c.why})`); h.pubBase = cloneMap(h.s); }
        if (r) { follow(h, r); h.pubs++; }
        if (h.bad === null && photo(h.mirror) !== photo(h.s)) h.bad = `after publish (${c.why}): mirror ${photo(h.mirror)} vs real ${photo(h.s)}${r ? ` changed ${JSON.stringify(r.changed)}` : " (no report)"}`;
      });
      return h;
    },
    write: (h, pass, rnd) => {
      if (!opts.diff) return writeOne(h, pass, rnd);
      if (pass !== h.lastPass) { h.lastPass = pass; h.stepBase = cloneMap(h.s); }
      const r = writeOne(h, pass, rnd), now = cloneMap(h.s);
      h.diffs += checkDiff(h.s.changes("unpublished"), h.pubBase, now, "unpublished");
      h.diffs += checkDiff(h.s.changes("step"), h.stepBase!, now, "step");
      return r;
    },
    snap: (h) => { if (h.bad) throw new Error(`json ${name} subscriber mirror: ${h.bad}`); return photo(h.s); },
    shadow: (h) => photo(h.shadow),
    restore: (h, s) => { h.shadow = new Map(JSON.parse(s) as [string, J][]); },
    diff: (a, b) => {
      const A = new Map(JSON.parse(a) as [string, J][]), B = new Map(JSON.parse(b) as [string, J][]);
      const keys = [...new Set([...A.keys(), ...B.keys()])].sort();
      const list = keys.filter((k) => JSON.stringify(enc(A.get(k))) !== JSON.stringify(enc(B.get(k))));
      return list.length ? { key: JSON.stringify(list) } : null;
    },
    norm: (r) => {
      const x = r as U.JsonChanges;
      return { key: JSON.stringify(x.changed.map((c) => c.key)) };
    },
  };
  function writeOne(h: JsonH, pass: U.WritePass, rnd: () => number): "ok" | "threw" {
      const key = pick(KEYS, rnd);
      const r = rnd();
      if (r < 0.06) {
        // 不是 JSON 的值：抛、什么都没动
        const bad = pick<unknown>([Number.NaN, Infinity, { f: () => 1 }, new Map(), [1, , 2], { d: new Date(0) }], rnd);
        try { h.s.put(pass, [], [key], [bad as J]); } catch { return "threw"; }
        throw new Error(`json put ${String(bad)} did not throw`);
      }
      if (opts.ports && r < 0.8) return portsOne(h, pass, rnd);
      const cur = h.shadow.get(key);
      if (opts.setIn && r < 0.55 && cur !== undefined && cur !== null && typeof cur === "object") return setInOne(h, pass, key, rnd);
      const v = rnd() < 0.2 ? undefined : rnd() < 0.2 && cur !== undefined ? clone(cur) : randJson(rnd);
      if (v === undefined) h.s.delete(pass, [], h.s.has(key) ? [key] : []); else h.s.put(pass, [], [key], [v]);
      if (v === undefined) h.shadow.delete(key); else h.shadow.set(key, clone(v));
      return "ok";
  }
}

/** 字典里放 / 删一格（大刀第七刀第 1 节把 setIn 换成这个）：合规矩的（换、加、拿掉）和不合规矩的（拿掉没有的键、
 *  走过一个不是字典的、中间那一格不在）都出。只走字典的键（清单里没有身份就没有地址）。 */
function setInOne(h: JsonH, pass: U.WritePass, key: string, rnd: () => number): "ok" | "threw" {
  const root = h.shadow.get(key)!;
  const path: string[] = [];
  let node: J = root;
  while (rnd() < 0.5) {
    const deeper: string[] = isD(node) ? Object.keys(node).filter((k) => isD((node as M)[k])) : [];
    if (!deeper.length) break;
    const k: string = pick(deeper, rnd);
    path.push(k); node = (node as M)[k];
  }
  const del = rnd() < 0.15, v = del ? undefined : randJson(rnd, 1);
  let seg: string, legal: boolean;
  if (isD(node)) { const keys = Object.keys(node); seg = keys.length && rnd() < 0.5 ? pick(keys, rnd) : pick(["x", "y", "z", "w", "q"], rnd); legal = !del || own(node, seg); }
  else { seg = "x"; legal = false; }   // 根是清单或者原始值：不是字典
  // 偶尔走一条走不通的路：中间那一格不在
  const at = rnd() < 0.05 ? [key, ...path, "\u0000没有"] : [key, ...path];
  if (at.length > path.length + 1) legal = false;
  const before = photo(h.s);
  try { if (del) h.s.delete(pass, at, [seg]); else h.s.put(pass, at, [seg], [v as J]); } catch (e) {
    if (legal) throw new Error(`${del ? "delete" : "put"} ${JSON.stringify(at)} ${seg} = ${JSON.stringify(v)} threw: ${String(e)}`);
    if (photo(h.s) !== before) throw new Error("put / delete threw but changed something");
    return "threw";
  }
  if (!legal) throw new Error(`${del ? "delete" : "put"} ${JSON.stringify(at)} ${seg} = ${JSON.stringify(v)} should have thrown`);
  // 影子照普通对象改
  const next = clone(root);
  let p: J = next;
  for (const k of path) p = (p as M)[k];
  if (del) delete (p as M)[seg]; else (p as M)[seg] = v as J;
  h.shadow.set(key, next);
  return "ok";
}

// ---- 放 / 插 / 删（大刀第五刀之二第 1 节；edited 2026-11-22 by Claude Opus 5.5）----
// 模型 = 普通的 JS 对象照定义原地改（先整份深拷一份，不合法 = 抛）；和库各做一遍，抛不抛要一样，不抛的话样子要一样。
type Step = string | { by: string; is: string | number };
const IDS: (string | number)[] = ["a", "b", "c", 1, 2];
/** 清单的每一项还有第二个身份字段 k（和 id 一一对应）：指令轮着对 id、对 k（第七刀：一张清单两个身份字段的对照要跟着作废）。 */
const kOf = (id: string | number): string | number => (typeof id === "number" ? id + 100 : `k${id}`);
const isD = (v: unknown): v is M => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const put1 = (o: M, k: string, v: J) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

/** 一份带清单的值：名字、parts（对着 id 的带身份的清单，偶尔是坏的）、d（字典）。 */
export function randDoc(rnd: () => number): J {
  const ids = IDS.filter(() => rnd() < 0.6);
  const parts: J[] = ids.map((id) => ({ id, k: kOf(id), at: [Math.floor(rnd() * 5)], look: { c: Math.floor(rnd() * 3) } }));
  if (rnd() < 0.08 && parts.length) parts.push(rnd() < 0.5 ? { x: 1 } : { id: (parts[0] as M).id });   // 坏的清单
  const d: M = {};
  for (const k of ["x", "y"]) if (rnd() < 0.6) d[k] = randJson(rnd, 1);
  return { name: pick(["盒", "门", ""], rnd), parts, d };
}
function idx(node: unknown, by: string): Map<string | number, number> | null {
  if (!Array.isArray(node)) return null;
  const m = new Map<string | number, number>();
  for (let i = 0; i < node.length; i++) {
    const it = node[i];
    if (!isD(it) || !own(it, by)) return null;
    const id = it[by];
    if (typeof id !== "string" && typeof id !== "number") return null;
    if (m.has(id)) return null;
    m.set(id, i);
  }
  return m;
}
function stepM(node: unknown, s: Step): J | undefined {
  if (typeof s === "string") return isD(node) && own(node, s) ? node[s] : undefined;
  const i = idx(node, s.by)?.get(s.is);
  return i === undefined ? undefined : (node as J[])[i];
}
type Guard = { by: string; id: string | number } | null;
function editM(node: J, guard: Guard, sub: Step[], i: number, op: "put" | "del", v: J | undefined): void {
  const s = sub[i];
  if (i === sub.length - 1) {
    if (typeof s === "string") {
      if (!isD(node)) throw new Error("model: not a dict");
      if (op === "del") { if (!own(node, s)) throw new Error("model: no key"); if (guard?.by === s) throw new Error("model: identity"); delete (node as Record<string, J>)[s]; return; }
      if (guard?.by === s && v !== guard.id) throw new Error("model: identity");
      put1(node, s, v as J); return;
    }
    const p = idx(node, s.by)?.get(s.is);
    if (p === undefined) throw new Error("model: no item");
    if (op === "del") { (node as J[]).splice(p, 1); return; }
    if (!isD(v) || !own(v, s.by) || v[s.by] !== s.is) throw new Error("model: item id");
    (node as J[])[p] = v; return;
  }
  const c = stepM(node, s);
  if (c === undefined) throw new Error("model: path");
  editM(c, typeof s === "string" ? null : { by: s.by, id: s.is }, sub, i + 1, op, v);
}
interface POp { kind: "put" | "insert" | "delete"; at: Step[]; ids: (string | number)[]; values: J[]; by?: string; sub: Step[]; before?: string | number }
function model(shadow: Map<string, J>, op: POp): Map<string, J> {
  const m = new Map([...shadow].map(([k, v]) => [k, clone(v)] as [string, J]));
  const vs = op.values.map(clone);
  if (op.kind === "delete" && new Set(op.ids).size !== op.ids.length) throw new Error("model: twice");
  if (!op.at.length) {
    if (op.by !== undefined || op.kind === "insert") throw new Error("model: big dict");
    op.ids.forEach((id, i) => {
      if (typeof id !== "string") throw new Error("model: name");
      if (op.kind === "put" && !op.sub.length) { m.set(id, vs[i]); return; }
      if (!m.has(id)) throw new Error("model: no name");
      if (!op.sub.length) { m.delete(id); return; }
      editM(m.get(id)!, null, op.sub, 0, op.kind === "put" ? "put" : "del", vs[i]);
    });
    return m;
  }
  let node: J | undefined = m.get(op.at[0] as string), guard: Guard = null;
  if (node === undefined) throw new Error("model: no name");
  for (let i = 1; i < op.at.length; i++) {
    const s = op.at[i]; node = stepM(node, s);
    if (node === undefined) throw new Error("model: path");
    guard = typeof s === "string" ? null : { by: s.by, id: s.is };
  }
  if (op.by === undefined) {
    if (!isD(node)) throw new Error("model: not a dict");
    const d = node;
    op.ids.forEach((id, i) => {
      if (typeof id !== "string") throw new Error("model: key");
      if (!op.sub.length) {
        if (op.kind === "put") { if (guard?.by === id && vs[i] !== guard.id) throw new Error("model: identity"); put1(d, id, vs[i]); return; }
        if (!own(d, id)) throw new Error("model: no key");
        if (guard?.by === id) throw new Error("model: identity");
        delete (d as Record<string, J>)[id]; return;
      }
      if (!own(d, id)) throw new Error("model: no key");
      editM(d[id], null, op.sub, 0, op.kind === "put" ? "put" : "del", vs[i]);
    });
    return m;
  }
  const list = node as J[], ix = idx(node, op.by);
  if (!ix) throw new Error("model: not a list");
  if (op.kind === "insert") {
    const pos = op.before === undefined ? list.length : ix.get(op.before);
    if (pos === undefined) throw new Error("model: before");
    const seen = new Set<unknown>();
    for (const v of vs) {
      const id = isD(v) && own(v, op.by) ? v[op.by] : undefined;
      if (typeof id !== "string" && typeof id !== "number") throw new Error("model: item id");
      if (seen.has(id) || ix.has(id)) throw new Error("model: taken");
      seen.add(id);
    }
    list.splice(pos, 0, ...vs);
    return m;
  }
  const pos = op.ids.map((id) => { const p = ix.get(id); if (p === undefined) throw new Error("model: no item"); return p; });
  if (op.kind === "delete" && !op.sub.length) { const keep = list.filter((_, i) => !pos.includes(i)); list.splice(0, list.length, ...keep); return m; }
  op.ids.forEach((id, i) => {
    if (op.kind === "put" && !op.sub.length) { const v = vs[i]; if (!isD(v) || v[op.by!] !== id || !own(v, op.by!)) throw new Error("model: item id"); list[pos[i]] = v; return; }
    editM(list[pos[i]], { by: op.by!, id }, op.sub, 0, op.kind === "put" ? "put" : "del", vs[i]);
  });
  return m;
}
function randOp(h: JsonH, rnd: () => number): POp {
  const k = pick(KEYS, rnd), some = () => Array.from({ length: Math.floor(rnd() * 3) + (rnd() < 0.1 ? 0 : 1) }, () => pick(IDS, rnd));
  const val = (): J => (rnd() < 0.5 ? randDoc(rnd) : randJson(rnd, 1));
  const r = rnd();
  if (r < 0.2) {
    const ids = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick(KEYS, rnd));
    const sub = pick<Step[]>([[], [], ["name"], ["d", "x"]], rnd);
    return { kind: rnd() < 0.7 ? "put" : "delete", at: [], ids, values: ids.map(val), sub };
  }
  const cur = h.shadow.get(k), first = isD(cur) && Array.isArray(cur.parts) && cur.parts.length ? (cur.parts[0] as M).id as string | number : pick(IDS, rnd);
  const at = pick<Step[]>([[k, "parts"], [k, "parts"], [k, "parts"], [k], [k, "d"], [k, "parts", { by: "id", is: first }, "look"]], rnd);
  const list = at.length === 2 && at[1] === "parts";
  const kind = list ? pick<POp["kind"]>(["put", "put", "insert", "delete"], rnd) : rnd() < 0.7 ? "put" : "delete";
  const by = pick(["id", "id", "k"], rnd), other = by === "id" ? "k" : "id", as = (id: string | number) => (by === "k" ? kOf(id) : id);
  if (kind === "insert") {
    const items = some().map((id): J => (rnd() < 0.1 ? { x: id } : { id, k: kOf(id), at: [0] }));
    return { kind, at, ids: [], values: items, by, before: rnd() < 0.5 ? as(first) : undefined, sub: [] };
  }
  if (list) {
    const orig = some(), ids = orig.map(as), sub = pick<Step[]>([[], ["at"], ["look", "c"], ["look"], [by], [other]], rnd);
    const values = orig.map((id, i): J => (sub.length ? (sub[0] === by ? (rnd() < 0.5 ? ids[i] : "zz") : sub[0] === other ? (rnd() < 0.5 ? (by === "k" ? id : kOf(id)) : "zz") : Math.floor(rnd() * 9)) : rnd() < 0.7 ? { id, k: kOf(id), at: [9] } : rnd() < 0.5 ? { [by]: ids[i], [other]: "zz", at: [9] } : rnd() < 0.5 ? { [by]: ids[i], at: [9] } : { [by]: "zz" }));
    return { kind, at, ids, values, by, sub };
  }
  const ids = Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => pick(["name", "d", "parts", "x", "y", "c", "q", "id"], rnd));
  return { kind, at, ids, values: ids.map(() => randJson(rnd, 1)), sub: rnd() < 0.2 ? ["c"] : [] };
}
function portsOne(h: JsonH, pass: U.WritePass, rnd: () => number): "ok" | "threw" {
  const op = randOp(h, rnd);
  let next: Map<string, J> | null = null, why = "";
  try { next = model(h.shadow, op); } catch (e) { why = String(e); }
  const before = photo(h.s);
  let threw: unknown = null;
  const o = { by: op.by, sub: op.sub };
  try {
    if (op.kind === "put") h.s.put(pass, op.at, op.ids, op.values, o);
    else if (op.kind === "delete") h.s.delete(pass, op.at, op.ids, o);
    else h.s.insert(pass, op.at, op.values, { by: op.by!, before: op.before });
  } catch (e) { threw = e; }
  if (next === null) {
    if (!threw) throw new Error(`${JSON.stringify(op)} should have thrown (${why})`);
    if (photo(h.s) !== before) throw new Error(`${JSON.stringify(op)} threw but changed something`);
    findCheck(h, op);
    return "threw";
  }
  if (threw) throw new Error(`${JSON.stringify(op)} threw: ${String(threw)}`);
  h.shadow = next;
  findCheck(h, op);
  return "ok";
}
/** 第七刀的补第二步第 1 处：每走一步，对着 id 或 k 按身份找一次，和模型比——对着一个字段找过、经另一条路（对着另一个字段、
 *  整项换、删键、倒回去）把某一项的那个字段改掉之后，再找要是新的。用自己的随机数，不动随机走那一条（原来的走法一步不变）。 */
let findSeed = 0x2545f491;
function findCheck(h: JsonH, op: POp): void {
  const r = () => { findSeed ^= findSeed << 13; findSeed ^= findSeed >>> 17; findSeed ^= findSeed << 5; return (findSeed >>> 0) / 4294967296; };
  const k = r() < 0.6 && typeof op.at[0] === "string" ? op.at[0] : pick(KEYS, r), by = r() < 0.5 ? "id" : "k", raw = pick(IDS, r), is = by === "k" ? kOf(raw) : raw;
  const want = stepM(stepM(h.shadow.get(k), "parts"), { by, is });
  const got = h.s.find([k, "parts", { by, is }]);
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`after ${JSON.stringify(op)}: find ${k}.parts[${by}=${String(is)}] = ${JSON.stringify(got)}, model ${JSON.stringify(want)}`);
}
