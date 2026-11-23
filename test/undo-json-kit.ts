// test/undo-json-kit.ts —— JSON 组件给合同测试用的 subject（大刀第一刀；不叫 .test.ts 的工具文件）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。只经 lib/undo/index.ts。
// 影子 = 一张平的 Map<名字, JSON>（深拷贝，照普通对象改）；照片 = 按名字排好的 [名字, 值] 写成 JSON（对象的键照原来的先后）。
import * as U from "../lib/undo/index.ts";
import type { Subject } from "./undo-contract.ts";

type J = U.Json;
type M = Record<string, J>;
export interface JsonH { readonly s: U.JsonStore; shadow: Map<string, J>; readonly view: boolean }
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

/** 一路往里走到一个容器，交回 [路径, 那个容器]。 */
function walkIn(root: J, rnd: () => number): [(string | number)[], J] {
  const path: (string | number)[] = [];
  let node = root;
  while (rnd() < 0.5) {
    const kids: (string | number)[] = Array.isArray(node) ? node.map((_, i) => i) : node && typeof node === "object" ? Object.keys(node) : [];
    const deeper = kids.filter((k) => { const c = (node as M)[k as string]; return c !== null && typeof c === "object"; });
    if (!deeper.length) break;
    const k = pick(deeper, rnd);
    path.push(k); node = (node as M)[k as string];
  }
  return [path, node];
}

export function jsonSubject(name: string, opts: { setIn?: boolean; view?: boolean; ports?: boolean } = {}): Subject<JsonH> {
  const view = opts.view === true;
  return {
    name,
    make: (wp, rnd) => {
      const s = new U.JsonStore(wp, name, view ? { view } : {});
      const shadow = new Map<string, J>();
      for (const k of KEYS) if (rnd() < 0.5) { const v = opts.ports ? randDoc(rnd) : randJson(rnd); s.load(k, v); shadow.set(k, clone(v)); }
      return { s, shadow, view };
    },
    write: (h, pass, rnd) => {
      const key = pick(KEYS, rnd);
      const r = rnd();
      if (r < 0.06) {
        // 不是 JSON 的值：抛、什么都没动
        const bad = pick<unknown>([Number.NaN, Infinity, { f: () => 1 }, new Map(), [1, , 2], { d: new Date(0) }], rnd);
        try { h.s.set(pass, key, bad as J); } catch { return "threw"; }
        throw new Error(`json set ${String(bad)} did not throw`);
      }
      if (opts.ports && r < 0.8) return portsOne(h, pass, rnd);
      const cur = h.shadow.get(key);
      if (opts.setIn && r < 0.55 && cur !== undefined && cur !== null && typeof cur === "object") return setInOne(h, pass, key, rnd);
      const v = rnd() < 0.2 ? undefined : rnd() < 0.2 && cur !== undefined ? clone(cur) : randJson(rnd);
      h.s.set(pass, key, v);
      if (v === undefined) h.shadow.delete(key); else h.shadow.set(key, clone(v));
      return "ok";
    },
    snap: (h) => photo(h.s),
    shadow: (h) => photo(h.shadow),
    restore: (h, s) => { h.shadow = new Map(JSON.parse(s) as [string, J][]); },
    diff: (a, b) => {
      const A = new Map(JSON.parse(a) as [string, J][]), B = new Map(JSON.parse(b) as [string, J][]);
      const keys = [...new Set([...A.keys(), ...B.keys()])].sort();
      const list = keys.filter((k) => JSON.stringify(enc(A.get(k))) !== JSON.stringify(enc(B.get(k)))).map((k) => [k, enc(A.get(k)), enc(B.get(k))]);
      return list.length ? { content: !view, key: JSON.stringify(list) } : null;
    },
    norm: (r) => {
      const x = r as U.JsonChanges;
      return { content: x.content, key: JSON.stringify(x.changed.map((c) => [c.key, enc(c.before), enc(c.after)])) };
    },
  };
}

/** setIn 一下：合规矩的（换、加、拿掉、接在末尾）和不合规矩的（越界、数组里拿掉、走过一个不是容器的）都出。 */
function setInOne(h: JsonH, pass: U.WritePass, key: string, rnd: () => number): "ok" | "threw" {
  const root = h.shadow.get(key)!;
  const [path, node] = walkIn(root, rnd);
  const v = rnd() < 0.15 ? undefined : randJson(rnd, 1);
  let seg: string | number, legal: boolean;
  if (Array.isArray(node)) {
    const q = rnd();
    if (q < 0.5 && node.length) { seg = Math.floor(rnd() * node.length); legal = v !== undefined; }
    else if (q < 0.85) { seg = node.length; legal = v !== undefined; }
    else { seg = node.length + 1 + Math.floor(rnd() * 3); legal = false; }
    if (rnd() < 0.05) { seg = "x"; legal = false; }
  } else {
    const keys = Object.keys(node as M);
    seg = keys.length && rnd() < 0.5 ? pick(keys, rnd) : pick(["x", "y", "z", "w", "q"], rnd);
    legal = true;
    if (rnd() < 0.05) { seg = 0; legal = false; }
  }
  // 偶尔走一条走不通的路：中间那一格不在（数组越界 / 对象里没有这个键）
  const full = rnd() < 0.05 ? [...path, Array.isArray(node) ? node.length : "\u0000没有", seg] : [...path, seg];
  if (full.length > path.length + 1) legal = false;
  const before = photo(h.s);
  try { h.s.setIn(pass, key, full, v); } catch (e) {
    if (legal) throw new Error(`setIn ${JSON.stringify(full)} = ${JSON.stringify(v)} threw: ${String(e)}`);
    if (photo(h.s) !== before) throw new Error("setIn threw but changed something");
    return "threw";
  }
  if (!legal) throw new Error(`setIn ${JSON.stringify(full)} = ${JSON.stringify(v)} should have thrown`);
  // 影子照普通对象改
  const next = clone(root);
  let p: J = next;
  for (const k of path) p = (p as M)[k as string];
  if (Array.isArray(p)) (p as J[])[seg as number] = v as J;
  else if (v === undefined) delete (p as M)[seg as string];
  else (p as M)[seg as string] = v;
  h.shadow.set(key, next);
  return "ok";
}

// ---- 放 / 插 / 删（大刀第五刀之二第 1 节；edited 2026-11-22 by Claude Opus 5.5）----
// 模型 = 普通的 JS 对象照定义原地改（先整份深拷一份，不合法 = 抛）；和库各做一遍，抛不抛要一样，不抛的话样子要一样。
type Step = string | { by: string; is: string | number };
const IDS: (string | number)[] = ["a", "b", "c", 1, 2];
const isD = (v: unknown): v is M => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const put1 = (o: M, k: string, v: J) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

/** 一份带清单的值：名字、parts（对着 id 的带身份的清单，偶尔是坏的）、d（字典）。 */
export function randDoc(rnd: () => number): J {
  const ids = IDS.filter(() => rnd() < 0.6);
  const parts: J[] = ids.map((id) => ({ id, at: [Math.floor(rnd() * 5)], look: { c: Math.floor(rnd() * 3) } }));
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
  if (kind === "insert") {
    const items = some().map((id): J => (rnd() < 0.1 ? { x: id } : { id, at: [0] }));
    return { kind, at, ids: [], values: items, by: "id", before: rnd() < 0.5 ? first : undefined, sub: [] };
  }
  if (list) {
    const ids = some(), sub = pick<Step[]>([[], ["at"], ["look", "c"], ["look"], ["id"]], rnd);
    const values = ids.map((id): J => (sub.length ? (sub[0] === "id" ? (rnd() < 0.5 ? id : "zz") : Math.floor(rnd() * 9)) : rnd() < 0.85 ? { id, at: [9] } : { id: "zz" }));
    return { kind, at, ids, values, by: "id", sub };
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
    return "threw";
  }
  if (threw) throw new Error(`${JSON.stringify(op)} threw: ${String(threw)}`);
  h.shadow = next;
  return "ok";
}
