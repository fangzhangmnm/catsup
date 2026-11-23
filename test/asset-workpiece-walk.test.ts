// test/asset-workpiece-walk.test.ts —— 三维的工件随机走对笨办法（大刀第四刀第 6 节）：二十个种子 × 三百步。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 lib/undo/index.ts、lib/asset-workpiece/index.ts 和 kit。
// 每一步之后比三样：
//   ① 样子（不算戳）= 另起一份，把游标之前的每一条照 calls 重放（直接写的照走的人记下的每一下再写一遍），再把开着的手势跑一遍；
//   ② 依赖图 = 从头数的；
//   ③ 戳 = 笨影子照定义算的：每落定一条，拿这一步开头和落定之后每样东西的「内容」比（JSON 不算戳、表按对象身份 + 活着的行 + 内容的列、
//      blob 按对象身份；清单里的列和路不算），变了的、还在的 = 这一步铸的那一对，别的不动；撤销重做 = 回到那个位置记下的那一份。
//   第八刀第 6 节第 12 条：门随机关上、打开（只在没有手势开着时；一步当中关门见 asset-unstamped 的定点和施工记录）；
//      关着时样子（不算清单里的）不变、新出来的那条 note = false；
//      每隔几步 rebuildRefs()，交回 undefined、依赖图照样对上。
//      加东西一律用没用过的 GUID：同一步里删了又加回同一个 GUID 不在这里走（那时 JSON 的戳变成了 null，定点 2 单独钉）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetReader, AssetWriter, Rule } from "../lib/asset-workpiece/index.ts";
import { STORES } from "../lib/asset-workpiece/index.ts";
import { Tagged, UNSTAMPED, gid, recount, refsLook, seeded, unstampedCol } from "./asset-workpiece-kit.ts";

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const NEG: Rule = {
  name: "tint≥0",
  check: (v, ch) => {
    const keys = ch === null ? [...v.guids()] : ((ch.reports.get(STORES.assets) as U.JsonChanges | undefined)?.changed.map((c) => c.key) ?? []);
    return keys.flatMap((g) => { const d = v.doc(g); return d && typeof d.tint === "number" && d.tint < 0 ? [{ rule: "tint≥0", guid: g, detail: "negative" }] : []; });
  },
};
/** 多放一样：7 = geo 带一个按 id 的清单 parts（每项 look 在清单里、at 不在）。 */
const make = () => { const k = seeded({ rules: [NEG] }); k.aw.load.asset(gid(7), { _type: "geo", _etag: "e0", _timestamp: "t0", parts: [{ id: 1, look: 0, at: 0 }, { id: 2, look: 0, at: 0 }] }); return k; };
/** 照夹具的清单（UNSTAMPED）把一样东西的 JSON 里清单的路拿掉：look、parts[by id].look 这两种形状。 */
function stripListed(type: string, doc: Record<string, unknown>): void {
  for (const path of UNSTAMPED[type]?.paths ?? []) {
    if (path.length === 1 && typeof path[0] === "string") delete doc[path[0]];
    else if (path.length === 3 && typeof path[0] === "string" && typeof path[1] === "object" && typeof path[2] === "string") {
      const L = doc[path[0]], by = path[1].by, k = path[2];
      if (Array.isArray(L)) doc[path[0]] = L.map((it) => { if (!it || typeof it !== "object" || Array.isArray(it) || !(by in it)) return it; const c = { ...it }; delete (c as Record<string, unknown>)[k]; return c; });
    } else throw new Error(`stripListed: a path shape this walk does not know: ${JSON.stringify(path)}`);
  }
}

/** 直接写的一下（走的人记下，另一份照着再写一遍）。at = 写的时候 marks 是几。 */
type DWrite = { readonly op: "setProp" | "touch" | "setLook" | "setBlob"; readonly a: Record<string, U.Json>; readonly at: number };
function applyDirect(w: AssetWriter, pass: U.WritePass, d: DWrite): void {
  const a = d.a as Record<string, never>;
  switch (d.op) {
    case "setProp": w.put(pass, a.guid, [], [a.name], [a.value]); break;
    case "touch": { const v = w.table(a.guid, "pt")!.touch(pass, (a.column as string | undefined) ?? "p", a.rows); for (const r of v.rows) for (let j = 0; j < v.width; j++) v.data[r * v.width + j] += a.add as number; break; }
    case "setLook": if (a.part !== undefined) w.put(pass, a.guid, ["parts"], [a.part], [a.value], { by: "id", sub: [a.sub] }); else w.put(pass, a.guid, [], ["look"], [a.value]); break;
    case "setBlob": w.setBlob(pass, a.guid, new Tagged(a.tag)); break;
  }
}

/** 笨影子用的「内容」：一样东西一个串。 */
function contentOf(r: AssetReader, ids: WeakMap<object, number>, next: { n: number }): Map<string, string> {
  const id = (o: object | undefined) => { if (!o) return 0; let x = ids.get(o); if (x === undefined) ids.set(o, (x = ++next.n)); return x; };
  const out = new Map<string, string>();
  for (const g of r.guids()) {
    const d = r.doc(g)!, doc: Record<string, unknown> = {};
    for (const k of Object.keys(d)) if (k !== "_etag" && k !== "_timestamp") doc[k] = d[k];
    stripListed(String(d._type), doc);
    const tables = r.kinds(g).map((k) => {
      const t = r.table(g, k)!, live: number[] = [];
      for (let i = 0; i < t.end; i++) if (t.alive(i)) live.push(i);
      return [k, id(t as object), live, t.columns().filter((c) => !unstampedCol(String(d._type), k, c.name)).map((c) => {
        const w = c.width ?? 1, col = t.column(c.name), has = t.has(c.name);
        return [c.name, live.map((i) => Array.from({ length: w }, (_, j) => col[i * w + j])), has ? live.map((i) => has[i]) : null];
      })];
    });
    out.set(g, JSON.stringify([doc, tables, id(r.blob(g) as object | undefined)]));
  }
  return out;
}
const stampsOf = (r: AssetReader): Map<string, string> => { const m = new Map<string, string>(); for (const g of r.guids()) { const d = r.doc(g)!; m.set(g, `${d._etag}/${d._timestamp}`); } return m; };
const show = (m: Map<string, string>) => JSON.stringify([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)));

function walk(seed: number, steps: number): { checks: number; kinds: Record<string, number>; mints: number } {
  const r = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const A = make(), R = A.aw.reader, g = A.aw.gestures, h = A.aw.history;
  const ids = new WeakMap<object, number>(), next = { n: 0 };
  // 影子：每个历史条目落定之后的内容和该有的戳；游标在 0 = 打开时的那一份
  const snap0 = { content: contentOf(R, ids, next), stamps: stampsOf(R) };
  const snapOf = new Map<number, typeof snap0>();
  const directOf = new Map<number, readonly DWrite[]>();
  let cur: { x: U.Gesture; writes: DWrite[] } | null = null;
  let fresh = 100;
  const live = () => [...R.guids()];
  const someGuid = () => (r() < 0.85 && live().length ? pick(live()) : gid(90 + Math.floor(r() * 5)));   // 偶尔是没有的
  const tint = () => Math.floor(r() * 7) - 1;   // −1 会被规矩拒
  const val = (): U.Json => { const q = r(); return q < 0.3 ? { ref: someGuid() } : q < 0.5 ? [tint(), { ref: someGuid() }] : q < 0.7 ? { deep: { ref: someGuid() }, n: tint() } : tint(); };
  const lookArgs = (): Record<string, U.Json> => r() < 0.4 ? { guid: pick([gid(7), gid(7), someGuid()]), part: pick([1, 2, 2, 3]), sub: pick(["look", "look", "at"]), value: tint() }
    : { guid: someGuid(), ...(r() < 0.2 ? { del: true } : { value: val() }) };
  const randCall = (): U.Call => {
    const k = pick(["add", "add", "remove", "setProp", "setProp", "setIn", "addGeo", "removeGeo", "addRows", "touch", "churnRows", "setBlob", "setLook", "setLook", "copy", "repoint", "halfThrow"]);
    switch (k) {
      case "add": return { name: k, args: { guid: gid(++fresh), type: pick(["geo", "pic", "plain"]), props: { tint: tint(), r: val() } } };
      case "remove": return { name: k, args: { guid: someGuid() } };
      case "setProp": return r() < 0.15 ? { name: k, args: { guid: someGuid(), name: pick(["tint", "r", "name"]), del: true } } : { name: k, args: { guid: someGuid(), name: pick(["tint", "r", "name"]), value: pick(["tint", "x"]) === "tint" ? tint() : val() } };
      case "setIn": {
        // 第七刀第 11 条：会碰引用的写法——往引用里加一个键、删到只剩 ref、只改 ref 的值、整个换掉
        const [at, name] = pick<[string[], string]>([[["mat"], "ref"], [["r"], "deep"], [["list"], "x"], [["r", "deep"], "ref"], [["r"], "ref"], [["r"], "extra"], [["mat"], "extra"], [["r", "deep"], "extra"]]);
        const value = name === "ref" && r() < 0.6 ? someGuid() : name === "extra" ? tint() : val();
        return { name: k, args: { guid: someGuid(), at, name, ...(r() < (name === "extra" ? 0.45 : 0.15) ? { del: true } : { value }) } };
      }
      case "addGeo": { const kind = pick(["pt", "ed"]); return { name: k, args: { guid: someGuid(), kind, rows: 1 + Math.floor(r() * 3), cols: kind === "pt" ? [{ name: "p", type: "f64", width: 2 }, { name: "sel", type: "f64" }] : [{ name: "i", type: "i32" }] } }; }
      case "removeGeo": return { name: k, args: { guid: someGuid(), kind: pick(["pt", "ed"]) } };
      case "addRows": { const kind = pick(["pt", "ed"]); return { name: k, args: { guid: someGuid(), kind, n: 1 + Math.floor(r() * 2), column: kind === "pt" ? "p" : "i", value: tint() } }; }
      case "touch": return { name: k, args: { guid: someGuid(), kind: "pt", column: pick(["p", "p", "sel"]), rows: [Math.floor(r() * 3)], add: tint() } };
      case "churnRows": return { name: k, args: { guid: someGuid(), kind: pick(["pt", "ed"]), add: 1 + Math.floor(r() * 2), ...(r() < 0.5 ? { remove: [Math.floor(r() * 3)] } : {}) } };
      case "setBlob": return { name: k, args: { guid: someGuid(), ...(r() < 0.8 ? { tag: Math.floor(r() * 9) } : {}) } };
      case "setLook": return { name: k, args: lookArgs() };
      case "copy": return { name: k, args: { from: someGuid(), to: gid(++fresh) } };
      case "repoint": return { name: k, args: { map: [[someGuid(), someGuid()]], ...(r() < 0.3 ? { within: [someGuid()] } : {}) } };
      default: return { name: "halfThrow", args: { guid: someGuid(), name: "tint", value: tint() } };
    }
  };
  const randDirect = (at: number): DWrite => {
    const k = pick(["setProp", "setProp", "touch", "touch", "setLook", "setLook", "setBlob"] as const);
    switch (k) {
      case "setProp": return { op: k, a: { guid: someGuid(), name: pick(["tint", "r"]), value: r() < 0.5 ? tint() : val() }, at };
      case "touch": return { op: k, a: { guid: someGuid(), column: pick(["p", "p", "sel", "hl"]), rows: [Math.floor(r() * 3)], add: tint() }, at };
      case "setLook": { const l = lookArgs(); return { op: k, a: l.part !== undefined ? l : { guid: l.guid, value: l.value ?? null }, at }; }
      default: return { op: k, a: { guid: someGuid(), tag: Math.floor(r() * 9) }, at };
    }
  };
  const kinds: Record<string, number> = {};
  let checks = 0, mints = 0, closed = false;
  A.aw.gate = () => (closed ? "锁着" : null);
  for (let i = 0; i < steps; i++) {
    const o = g.open;
    if (cur && cur.x !== o) cur = null;
    const act = r() < 0.1 ? "gate" : !o ? pick(["do", "do", "do", "begin", "begin", "beginDirect", "reopen", "undo", "undo", "redo"])
      : o.direct ? pick(["write", "write", "write", "mark", "backTo", "commit", "commit", "cancel"])
      : pick(["run", "run", "run", "preview", "mark", "backTo", "commit", "commit", "cancel"]);
    kinds[act] = (kinds[act] ?? 0) + 1;
    if (closed) kinds["关着门"] = (kinds["关着门"] ?? 0) + 1;
    if (o && act === "gate") kinds["手势开着时开关门"] = (kinds["手势开着时开关门"] ?? 0) + 1;
    const ids0 = new Set(h.entries().map((e) => e.id)), minted0 = A.minted(), was = cur;
    const before = closed && act !== "cancel" && act !== "backTo" ? show(contentOf(R, ids, next)) : null;   // 关着门：样子不许变（取消、回到记号是倒回去，不算写）
    let refused = false;
    try {
      switch (act) {
        case "gate": closed = !closed; break;
        case "do": g.do(randCall()); break;
        case "begin": cur = { x: g.begin({ label: "随机" }), writes: [] }; break;
        case "beginDirect": cur = { x: g.begin({ label: "直接", direct: true }), writes: [] }; break;
        case "reopen": { const y = g.reopen(); if (y) cur = { x: y, writes: [] }; break; }
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "run": o!.run(randCall()); break;
        case "preview": o!.preview(randCall()); break;
        case "write": { const d = randDirect(o!.marks); applyDirect(A.aw.writer, o!.pass, d); cur!.writes.push(d); break; }
        case "mark": o!.mark(); break;
        case "backTo": { const k = Math.floor(r() * (o!.marks + 1)); o!.backTo(k); if (cur) cur.writes = cur.writes.filter((w) => w.at < k); break; }
        case "commit": o!.commit(); break;
        case "cancel": o!.cancel(); break;
      }
    } catch (e) {
      // 重新打开的手势重跑被口拒、收尾时重做回来又被门拒 = CommandMisuseError，cause 是那个 RefusedError（第八刀之后的小修第二处）
      const viaGate = e instanceof U.CommandMisuseError && closed && e.cause instanceof U.RefusedError;
      if (viaGate) kinds["重跑被拒收尾又拒"] = (kinds["重跑被拒收尾又拒"] ?? 0) + 1;
      if (e instanceof U.CommandMisuseError && !viaGate) throw new Error(`seed ${seed} step ${i} ${act}: ${e.message}`);
      if (e instanceof Error && e.name === "RuleRefusedError") { refused = true; kinds["规矩拒了"] = (kinds["规矩拒了"] ?? 0) + 1; }
      if (e instanceof U.RefusedError) { if (!closed) throw new Error(`seed ${seed} step ${i} ${act}: refused with the gate open: ${e.message}`); refused = true; kinds["门拒了"] = (kinds["门拒了"] ?? 0) + 1; }
    }
    // 手势开着时关了门：这几样是倒回去、不是写，不查「样子不许变」（重放和戳那两道照查）——
    //   重跑被口拒 = 手势关掉、这一步取消；预演先把上一次预演倒回去；重新打开的落定成「恢复」= 取消、重做回来又被门拒
    const ended = o !== null && g.open !== o;
    const reran = ended && (act === "run" || act === "preview");
    if (reran) kinds["重跑被拒"] = (kinds["重跑被拒"] ?? 0) + 1;
    const reverts = reran || act === "preview" || (ended && act === "commit");
    if (before !== null && !reverts && show(contentOf(R, ids, next)) !== before) throw new Error(`seed ${seed} step ${i} (${act}): the gate is closed but something that counts changed`);
    // 新出来的那一条（至多一条）：直接写的记下它写了哪几下；影子算它该有的戳
    const fresh1 = h.entries().filter((e) => !ids0.has(e.id));
    if (fresh1.length > 1) throw new Error(`seed ${seed} step ${i} ${act}: ${fresh1.length} entries in one step`);
    if (fresh1.length) {
      const e = fresh1[0], m = U.gestureMeta(e);
      if (closed) { eq(e.note, false, `seed ${seed} step ${i}：关着门落定的那一条 note = false`); kinds["关着门落定"] = (kinds["关着门落定"] ?? 0) + 1; }
      if (m?.direct) { if (!was || !was.x.direct) throw new Error(`seed ${seed} step ${i}: a direct entry from nowhere`); directOf.set(e.id, was.writes.slice()); }
      const at = h.position, es = h.entries();
      if (es[at - 1]?.id !== e.id) throw new Error(`seed ${seed} step ${i}: the new entry is not right below the cursor`);
      const base = at >= 2 ? snapOf.get(es[at - 2].id)! : snap0;
      const content = contentOf(R, ids, next), stamps = new Map<string, string>();
      const changed = [...content].filter(([k, v]) => base.content.get(k) !== v).map(([k]) => k);
      if (changed.length) { mints++; eq(A.minted(), minted0 + 1, `seed ${seed} step ${i}：这一步铸了一对`); }
      else eq(A.minted(), minted0, `seed ${seed} step ${i}：没有内容变了，不铸`);
      const pair = `e${A.minted()}/t${A.minted()}`;
      for (const k of content.keys()) stamps.set(k, changed.includes(k) ? pair : (base.stamps.get(k) ?? "null/null"));
      snapOf.set(e.id, { content, stamps });
    } else eq(A.minted(), minted0, `seed ${seed} step ${i} (${act}${refused ? "，规矩拒了" : ""})：没有新的一条，不铸`);
    // ① 样子（不算戳）对重放
    const B = make();
    for (const e of h.entries().slice(0, h.position)) {
      const m = U.gestureMeta(e);
      if (!m) throw new Error(`seed ${seed} step ${i}: entry ${e.id} is not a gesture's`);
      if (m.direct) {
        const ws = directOf.get(e.id); if (!ws) throw new Error(`seed ${seed} step ${i}: direct entry ${e.id} not recorded`);
        const y = B.aw.gestures.begin({ label: m.label, direct: true }); for (const d of ws) applyDirect(B.aw.writer, y.pass, d); y.commit();
      } else B.aw.gestures.replay([m.calls]);
    }
    const open: U.Gesture | null = g.open;
    if (open) {
      if (cur?.x !== open) throw new Error(`seed ${seed} step ${i}: lost track of the open gesture`);
      const y = B.aw.gestures.begin({ label: "开着的", direct: open.direct });
      if (open.direct) for (const d of cur!.writes) applyDirect(B.aw.writer, y.pass, d); else for (const c of open.calls) y.run(c);
    }
    const [a, b] = [A.look(false), B.look(false)];
    if (a !== b) throw new Error(`seed ${seed} step ${i} (${act}): replaying differs\n  walked:   ${a}\n  replayed: ${b}`);
    // ② 依赖图对从头数的（每隔几步先叫一次 rebuildRefs：没坏 = undefined，数出来照样对上）
    if (i % 7 === 3) eq(A.aw.rebuildRefs(), undefined, `seed ${seed} step ${i}：rebuildRefs 没坏 = undefined`);
    const all = Array.from({ length: fresh + 1 }, (_, n) => gid(n));
    const rc = recount(R), rl = refsLook(R, all);
    if (rc.from !== rl.from || rc.to !== rl.to) throw new Error(`seed ${seed} step ${i} (${act}): refs differ\n  graph: ${JSON.stringify(rl)}\n  count: ${JSON.stringify(rc)}`);
    // ③ 戳对影子：没有手势开着时整份对上；开着时还在影子里的照影子、新出来的是 null
    const below = h.position ? snapOf.get(h.entries()[h.position - 1].id) : snap0;
    if (!below) throw new Error(`seed ${seed} step ${i}: no shadow for the entry below the cursor`);
    const now = stampsOf(R);
    if (!open) { if (show(now) !== show(below.stamps)) throw new Error(`seed ${seed} step ${i} (${act}): stamps differ\n  got:    ${show(now)}\n  shadow: ${show(below.stamps)}`); }
    else for (const [k, v] of now) { const want = below.stamps.get(k) ?? "null/null"; if (v !== want) throw new Error(`seed ${seed} step ${i} (${act}, open): stamp of ${k} is ${v}, shadow ${want}`); }
    checks++;
  }
  return { checks, kinds, mints };
}

describe("第四刀第 6 节：三维的工件随机走对笨办法（二十个种子 × 三百步）", () => {
  const SEEDS = [7, 2026, 1122, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584];
  const all: Record<string, number> = {};
  let mints = 0;
  for (const seed of SEEDS) it(`种子 ${seed}`, () => {
    const w = walk(seed, 300);
    eq(w.checks, 300, "每一步都比了");
    mints += w.mints;
    for (const [k, v] of Object.entries(w.kinds)) all[k] = (all[k] ?? 0) + v;
  });
  it(`${SEEDS.length} 个种子合起来每种动作都走到过、铸过戳`, () => {
    for (const k of ["do", "begin", "beginDirect", "reopen", "undo", "redo", "run", "preview", "write", "mark", "backTo", "commit", "cancel", "规矩拒了", "gate", "关着门", "门拒了", "关着门落定", "手势开着时开关门", "重跑被拒"]) assert((all[k] ?? 0) > 0, `${k} 一次都没走到`);
    assert(mints > 100, `一共铸了 ${mints} 对`);
  });
});
