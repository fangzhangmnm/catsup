// test/asset-changes-walk.test.ts —— 大刀第九刀测试第 1 条：影子只靠 onChanges 交来的 AssetChanges 维护，每次发布之后和整份对。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第九刀第 3 段）。只经 lib/undo/index.ts、lib/asset-workpiece/index.ts 和 kit。
// 影子 = 开头整份抄一次；之后每次发布，只对清单里列了的东西、只到清单点名的地方去读现在的值抄过来
//   （JSON 照 json 的每一条：整份 / 某几个键 / 按身份的清单里某几项〔顺序照现在的〕；表照 tables / tablesAdded / tablesRemoved 的行和列；
//   说明照 notes；blob 照 blob；列了的东西顺手抄头三个保留的键——只有戳变了的东西也得列）。抄完和整份逐样对，对不上 = 清单漏报了。
// 动作：直接写的手势（各种 JSON 写、按身份插删、表、说明、blob 换和里面写）、走命令的手势（run / preview）、帧（flush）、
//   回到记号再发布、落定（规矩随机拒 = 取消）、取消、撤销、重做、重新打开、一下做完的 do。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetChange, AssetChanges, AssetReader, AssetWriter, JsonTouched, Rule } from "../lib/asset-workpiece/index.ts";
import { Tagged, gid, seeded } from "./asset-workpiece-kit.ts";

type J = U.Json;
type Key = U.JsonStep | number;
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
/** 字典的键排好序的串（数组照原样的顺序）。 */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface Col { spec: string; vals: Map<number, number[]>; has: Map<number, number> | null }
interface Tab { live: Set<number>; cols: Map<string, Col> }
interface Sh { doc: Record<string, J>; tables: Map<string, Tab>; notes: J | undefined; blob: string | null }
const RES = ["_type", "_etag", "_timestamp"];

const blobIds = new WeakMap<object, number>();
let blobNext = 0;
function blobOf(r: AssetReader, g: string): string | null {
  const b = r.blob(g);
  if (!b) return null;
  let x = blobIds.get(b);
  if (x === undefined) blobIds.set(b, (x = ++blobNext));
  return b instanceof U.RangedBytes ? `${x}:${Array.from(b.read(0, b.length)).join(".")}` : `${x}`;
}
const liveRows = (t: U.ArrayTable): number[] => { const a: number[] = []; for (let i = 0; i < t.end; i++) if (t.alive(i)) a.push(i); return a; };
const specOf = (t: U.ArrayTable, n: string) => t.columns().find((c) => c.name === n);
function readCol(t: U.ArrayTable, c: U.ColumnSpec, rows: Iterable<number>, into?: Col): Col {
  const out = into ?? { spec: `${c.type}/${c.width ?? 1}/${!!c.optional}`, vals: new Map(), has: c.optional ? new Map() : null };
  const w = c.width ?? 1, col = t.column(c.name), has = t.has(c.name);
  for (const r of rows) { if (!t.alive(r)) continue; out.vals.set(r, Array.from({ length: w }, (_, j) => col[r * w + j])); if (has && out.has) out.has.set(r, has[r]); }
  return out;
}
function tableOf(t: U.ArrayTable): Tab { const live = liveRows(t); return { live: new Set(live), cols: new Map(t.columns().map((c) => [c.name, readCol(t, c, live)])) }; }
/** 整份（比的那一头）。 */
function whole(r: AssetReader): Map<string, Sh> {
  const m = new Map<string, Sh>();
  for (const g of r.guids()) m.set(g, { doc: clone((r.find(g, []) as AssetDoc | undefined)!) as Record<string, J>, tables: new Map(r.domains(g).map((k) => [k, tableOf(r.table(g, k)!)])), notes: clone(r.tableNotes(g)) as J | undefined, blob: blobOf(r, g) });
  return m;
}
const byFirst = (a: [string, unknown], b: [string, unknown]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
function show(m: Map<string, Sh>): string {
  return canon([...m].sort(byFirst).map(([g, s]) => [g, s.doc, [...s.tables].sort(byFirst).map(([k, t]) => {
    const live = [...t.live].sort((a, b) => a - b);
    return [k, live, [...t.cols].sort(byFirst).map(([n, c]) => [n, c.spec, live.map((r) => c.vals.get(r) ?? null), c.has ? live.map((r) => c.has!.get(r) ?? null) : null])];
  }), s.notes ?? null, s.blob]));
}

/** 往里走一步：键，或者按身份在清单里找那一项（{ by, is }）。 */
function stepInto(x: unknown, k: Key): J | undefined {
  if (x === null || typeof x !== "object") return undefined;
  if (typeof k === "object") return Array.isArray(x) ? x.find((it) => isItem(it) && it[k.by] === k.is) : undefined;
  return (x as Record<string, J>)[k as string];
}
const isItem = (it: unknown): it is Record<string, J> => !!it && typeof it === "object" && !Array.isArray(it);
const getAt = (root: unknown, at: readonly Key[]): J | undefined => { let x = root as J | undefined; for (const k of at) x = stepInto(x, k); return x; };
/** 把 v 抄到 at（at 不空）；v 是 undefined = 拿掉。上面的路在影子里没有 = 不抄（漏了的让最后的比较红）。 */
function setAt(root: unknown, at: readonly Key[], v: J | undefined): void {
  let x: unknown = root;
  for (let i = 0; i < at.length - 1; i++) { x = stepInto(x, at[i]); if (x === null || typeof x !== "object") return; }
  const k = at[at.length - 1];
  if (typeof k === "object") {
    if (!Array.isArray(x)) return;
    const j = x.findIndex((it) => isItem(it) && it[k.by] === k.is);
    if (v === undefined) { if (j >= 0) x.splice(j, 1); } else if (j >= 0) x[j] = clone(v);
    return;
  }
  if (Array.isArray(x)) return;
  if (v === undefined) delete (x as Record<string, J>)[k as string]; else (x as Record<string, J>)[k as string] = clone(v);
}
/** JSON 的一条「写过的地方」：只到它点名的地方去读。 */
function applyTouched(s: Sh, src: Record<string, J>, t: JsonTouched): void {
  if (t.children === null) { if (t.at.length === 0) s.doc = clone(src); else setAt(s.doc, t.at, getAt(src, t.at)); return; }
  const { by, ids, sub } = t.children;
  if (by === null) { for (const id of ids) setAt(s.doc, [...t.at, id, ...sub], getAt(src, [...t.at, id, ...sub])); return; }
  const L = getAt(s.doc, t.at), S = getAt(src, t.at);
  if (!Array.isArray(L) || !Array.isArray(S)) return;
  const find = (A: J[], id: J | undefined) => A.findIndex((it) => isItem(it) && it[by] === id);
  for (const id of ids) {
    const si = find(S, id), li = find(L, id);
    if (si < 0) { if (li >= 0) L.splice(li, 1); continue; }
    if (sub.length === 0) { const v = clone(S[si]); if (li >= 0) L[li] = v; else L.push(v); }
    else if (li >= 0) setAt(L[li], sub, getAt(S[si], sub));
  }
  const pos = (it: J) => find(S, isItem(it) ? it[by] : undefined);
  L.sort((a, b) => pos(a) - pos(b));   // 顺序照现在的（漏插、漏删的项照样对不上）
}
/** 表：只到列了的行、列去读。 */
function applyTables(s: Sh, r: AssetReader, g: string, a: AssetChange): void {
  for (const k of a.tablesRemoved) s.tables.delete(k);
  for (const k of a.tablesAdded) { const t = r.table(g, k); if (t) s.tables.set(k, tableOf(t)); }
  for (const [k, tc] of a.tables) {
    const t = r.table(g, k), sh = s.tables.get(k);
    if (!t || !sh) continue;
    for (const row of Array.from(tc.removed)) { sh.live.delete(row); for (const c of sh.cols.values()) { c.vals.delete(row); c.has?.delete(row); } }
    for (const n of tc.columnsRemoved) sh.cols.delete(n);
    for (const n of tc.columnsAdded) { const c = specOf(t, n); if (c) sh.cols.set(n, readCol(t, c, liveRows(t))); }
    for (const row of Array.from(tc.added)) if (t.alive(row)) { sh.live.add(row); for (const [n, sc] of sh.cols) { const c = specOf(t, n); if (c) readCol(t, c, [row], sc); } }
    for (const n of tc.columns) { const sc = sh.cols.get(n), c = specOf(t, n); if (sc && c) readCol(t, c, Array.from(tc.rows), sc); }
  }
}

const NEG: Rule = { name: "tint≥0", check: (v, ch) => {
  const keys = ch === null ? [...v.guids()] : [...ch.assets.keys()];
  return keys.flatMap((g) => { const d = (v.find(g, []) as AssetDoc | undefined); return d && typeof d.tint === "number" && d.tint < 0 ? [{ rule: "tint≥0", guid: g, detail: "negative" }] : []; });
} };

function walk(seed: number, steps: number): { pubs: number; kinds: Record<string, number> } {
  const r = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const k = seeded({ rules: [NEG] });
  k.aw.load.asset(gid(7), { _type: "geo", _etag: "e0", _timestamp: "t0", parts: [{ id: 1, look: 0, at: 0 }, { id: 2, look: 0, at: 0 }] });
  k.aw.load.blob(gid(3), new U.RangedBytes(Uint8Array.of(1, 2, 3, 4, 5), "rb"));
  const A = k.aw, R = A.reader, W: AssetWriter = A.writer, g = A.gestures, h = A.history;
  let S = whole(R), bad: string | null = null, pubs = 0;
  const kinds: Record<string, number> = {};
  const count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  A.onChanges((c) => {
    pubs++; count(`发布:${c.why}`);
    try {
      if (!Object.isFrozen(c)) bad ??= "the publication is not frozen";
      const gs = [...c.assets.keys()];
      if (canon(gs) !== canon([...gs].sort())) bad ??= `assets not sorted: ${gs.join(",")}`;
      for (const [guid, a] of c.assets) {
        if (!Object.isFrozen(a)) bad ??= `${guid}: not frozen`;
        const ks = [...a.tables.keys()]; if (canon(ks) !== canon([...ks].sort())) bad ??= `${guid}: tables not sorted`;
        if (!R.has(guid)) { S.delete(guid); continue; }
        let s = S.get(guid);
        if (!s) S.set(guid, (s = { doc: {}, tables: new Map(), notes: undefined, blob: null }));
        const src = (R.find(guid, []) as AssetDoc | undefined)!;
        for (const key of RES) if (key in src) s.doc[key] = clone(src[key]); else delete s.doc[key];
        for (const t of a.json) {
          if (t.at.length && RES.includes(String(t.at[0]))) bad ??= `${guid}: a write on a reserved key is listed`;
          applyTouched(s, src as Record<string, J>, t);
        }
        applyTables(s, R, guid, a);
        if (a.notes) s.notes = clone(R.tableNotes(guid)) as J | undefined;
        if (a.blob) s.blob = blobOf(R, guid);
      }
      const want = show(whole(R)), got = show(S);
      if (want !== got) bad ??= `after a ${c.why} publication the shadow differs\n  shadow: ${got}\n  whole:  ${want}`;
    } catch (e) { bad ??= String((e as Error)?.stack ?? e); }
  });
  let fresh = 100, partNext = 10;
  const live = () => [...R.guids()];
  const someGuid = () => (r() < 0.9 && live().length ? pick(live()) : gid(90 + Math.floor(r() * 3)));
  const tint = () => Math.floor(r() * 7) - 1;   // −1 会被规矩拒
  const val = (): J => { const q = r(); return q < 0.3 ? { ref: someGuid() } : q < 0.5 ? [tint(), { ref: someGuid() }] : q < 0.7 ? { deep: { ref: someGuid() }, n: tint() } : tint(); };
  const partIds = (): number[] => { const L = (R.find(gid(7), []) as AssetDoc | undefined)?.parts; return Array.isArray(L) ? L.map((it) => (it as { id: number }).id) : []; };
  const randCall = (): U.Call => {
    const n = pick(["add", "remove", "setProp", "setProp", "setIn", "addGeo", "removeGeo", "addRows", "touch", "churnRows", "setBlob", "setLook", "copy", "repoint", "halfThrow"]);
    switch (n) {
      case "add": return { name: n, args: { guid: gid(++fresh), type: pick(["geo", "pic", "plain"]), props: { tint: tint(), r: val() } } };
      case "remove": return { name: n, args: { guid: someGuid() } };
      case "setProp": return r() < 0.2 ? { name: n, args: { guid: someGuid(), name: pick(["tint", "r", "name"]), del: true } } : { name: n, args: { guid: someGuid(), name: pick(["tint", "r", "name"]), value: r() < 0.5 ? tint() : val() } };
      case "setIn": { const [at, name] = pick<[string[], string]>([[["mat"], "ref"], [["r"], "deep"], [["r", "deep"], "ref"], [["mat"], "extra"]]); return { name: n, args: { guid: someGuid(), at, name, ...(r() < 0.3 ? { del: true } : { value: name === "extra" ? tint() : val() }) } }; }
      case "addGeo": { const kind = pick(["pt", "ed", "zz"]); return { name: n, args: { guid: someGuid(), kind, rows: 1 + Math.floor(r() * 3), cols: kind === "ed" ? [{ name: "i", type: "i32" }] : [{ name: "p", type: "f64", width: 2 }, { name: "sel", type: "f64" }] } }; }
      case "removeGeo": return { name: n, args: { guid: someGuid(), kind: pick(["pt", "ed", "zz"]) } };
      case "addRows": { const kind = pick(["pt", "ed"]); return { name: n, args: { guid: someGuid(), kind, n: 1 + Math.floor(r() * 2), column: kind === "pt" ? "p" : "i", value: tint() } }; }
      case "touch": return { name: n, args: { guid: someGuid(), kind: "pt", column: pick(["p", "sel"]), rows: [Math.floor(r() * 4)], add: tint() } };
      case "churnRows": return { name: n, args: { guid: someGuid(), kind: pick(["pt", "ed"]), add: 1 + Math.floor(r() * 2), ...(r() < 0.5 ? { remove: [Math.floor(r() * 4)] } : {}) } };
      case "setBlob": return { name: n, args: { guid: someGuid(), ...(r() < 0.8 ? { tag: Math.floor(r() * 9) } : {}) } };
      case "setLook": return { name: n, args: r() < 0.5 ? { guid: gid(7), part: pick([1, 2, 3]), sub: pick(["look", "at"]), value: tint() } : { guid: someGuid(), ...(r() < 0.2 ? { del: true } : { value: tint() }) } };
      case "copy": return { name: n, args: { from: someGuid(), to: gid(++fresh) } };
      case "repoint": return { name: n, args: { map: [[someGuid(), someGuid()]], ...(r() < 0.3 ? { within: [someGuid()] } : {}) } };
      default: return { name: "halfThrow", args: { guid: someGuid(), name: "tint", value: tint() } };
    }
  };
  /** 直接写的一下（写不进去的进门就抛、什么都没动）。 */
  const directWrite = (p: U.WritePass): string => {
    const n = pick(["put", "put", "del", "insert", "delPart", "partSub", "table", "table", "colAdd", "colDel", "tableAddDel", "note", "note", "blob", "ranged", "ranged"]);
    const G = someGuid();
    switch (n) {
      case "put": W.put(p, G, [], [pick(["tint", "r", "name", "look"])], [r() < 0.5 ? tint() : val()]); break;
      case "del": { const d = (R.find(G, []) as AssetDoc | undefined); const ks = d ? Object.keys(d).filter((x) => !RES.includes(x)) : []; W.delete(p, G, [], ks.length ? [pick(ks)] : []); break; }
      case "insert": { const ps = partIds(); W.insert(p, gid(7), ["parts"], [{ id: ++partNext, look: tint(), at: 0 }], { by: "id", ...(ps.length && r() < 0.7 ? { before: pick(ps) } : {}) }); break; }
      case "delPart": { const ps = partIds(); if (ps.length) W.delete(p, gid(7), ["parts"], [pick(ps)], { by: "id" }); break; }
      case "partSub": { const ps = partIds(); if (ps.length) W.put(p, gid(7), ["parts"], [pick(ps)], [tint()], { by: "id", sub: [pick(["look", "at"])] }); break; }
      case "table": {
        const t = W.table(G, "pt"); if (!t) break;
        const rows = liveRows(t); if (!rows.length) break;
        const q = r();
        if (q < 0.3) t.set(p, "p", [pick(rows)], [tint(), tint()]);
        else if (q < 0.5 && specOf(t, "o")) t.setHas(p, "o", [pick(rows)], r() < 0.5);
        else if (q < 0.7) { const v = t.touch(p, "p", [pick(rows)]); v.data[v.rows[0] * v.width] += 1; }
        else if (q < 0.85) t.addRows(p, 1 + Math.floor(r() * 2));
        else t.removeRows(p, [pick(rows)]);
        break;
      }
      case "colAdd": { const t = W.table(G, "pt"); if (t && !specOf(t, "z")) t.addColumn(p, { name: "z", type: "f64" }); break; }
      case "colDel": { const t = W.table(G, "pt"); if (t && specOf(t, "z")) t.removeColumn(p, "z"); else if (t && specOf(t, "o")) t.removeColumn(p, "o"); break; }
      case "tableAddDel": { const kind = pick(["pt", "zz"]); if (W.table(G, kind)) W.removeTable(p, G, kind); else W.addTable(p, G, kind, 2, [{ spec: { name: "p", type: "f64", width: 2 }, data: [1, 2, 3, 4] }]); break; }
      case "note": W.setTableNote(p, G, pick(["a", "b"]), r() < 0.35 ? undefined : String(tint())); break;
      case "blob": W.setBlob(p, G, r() < 0.8 ? new Tagged(Math.floor(r() * 9)) : undefined); break;
      case "ranged": { const b = R.blob(gid(3)); if (b instanceof U.RangedBytes && b.length > 0) b.write(p, [Math.floor(r() * b.length)], [Uint8Array.of(Math.floor(r() * 256))]); break; }
    }
    return n;
  };
  let lastAct = "";
  for (let i = 0; i < steps && bad === null; i++) {
    const o = g.open;
    const act = !o ? pick(["do", "do", "begin", "begin", "beginDirect", "beginDirect", "beginDirect", "reopen", "undo", "undo", "redo"])
      : o.direct ? pick(["write", "write", "write", "write", "flush", "mark", "backTo", "commit", "commit", "cancel"])
      : pick(["run", "run", "preview", "preview", "flush", "mark", "backTo", "commit", "commit", "cancel"]);
    count(act);
    if ((act === "flush" || act === "commit") && lastAct === "backTo") count("回到记号再发布");
    try {
      switch (act) {
        case "do": g.do(randCall()); break;
        case "begin": g.begin({ label: "随机" }); break;
        case "beginDirect": g.begin({ label: "直接", direct: true }); break;
        case "reopen": g.reopen(); break;
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "run": o!.run(randCall()); break;
        case "preview": o!.preview(randCall()); break;
        case "write": count(`写:${directWrite(o!.pass)}`); break;
        case "flush": o!.flush(); break;
        case "mark": o!.mark(); break;
        case "backTo": o!.backTo(Math.floor(r() * (o!.marks + 1))); break;
        case "commit": o!.commit(); break;
        case "cancel": o!.cancel(); break;
      }
    } catch (e) {
      if (e instanceof U.ListenerError) throw new Error(`seed ${seed} step ${i} ${act}: a listener threw: ${String(e)}`);
      count(e instanceof Error && e.name === "RuleRefusedError" ? "规矩拒了" : "抛了");
    }
    lastAct = act;
  }
  if (bad === null && g.open) { g.open.cancel(); count("收尾取消"); }
  if (bad !== null) throw new Error(`seed ${seed}: ${bad}`);
  eq(show(S), show(whole(R)), `seed ${seed}：走完之后影子和整份一样`);
  return { pubs, kinds };
}

describe("第九刀测试第 1 条：影子只靠 onChanges 交来的清单维护，每次发布之后和整份对", () => {
  const SEEDS = [9, 2026, 1123, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377];
  const all: Record<string, number> = {};
  let pubs = 0;
  for (const seed of SEEDS) it(`种子 ${seed}`, () => {
    const w = walk(seed, 400);
    pubs += w.pubs;
    for (const [n, v] of Object.entries(w.kinds)) all[n] = (all[n] ?? 0) + v;
  });
  it(`${SEEDS.length} 个种子合起来：五种发布、每种写、回到记号再发布、规矩拒了都走到过`, () => {
    const need = ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "回到记号再发布", "规矩拒了", "reopen", "preview",
      ...["put", "del", "insert", "delPart", "partSub", "table", "colAdd", "colDel", "tableAddDel", "note", "blob", "ranged"].map((n) => `写:${n}`)];
    for (const n of need) assert((all[n] ?? 0) > 0, `${n} 走到过：${JSON.stringify(all)}`);
    assert(pubs > 1000, `一共 ${pubs} 次发布`);
  });
});
