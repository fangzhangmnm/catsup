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

export function jsonSubject(name: string, opts: { setIn?: boolean; view?: boolean } = {}): Subject<JsonH> {
  const view = opts.view === true;
  return {
    name,
    make: (wp, rnd) => {
      const s = new U.JsonStore(wp, name, view ? { view } : {});
      const shadow = new Map<string, J>();
      for (const k of KEYS) if (rnd() < 0.5) { const v = randJson(rnd); s.load(k, v); shadow.set(k, clone(v)); }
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
