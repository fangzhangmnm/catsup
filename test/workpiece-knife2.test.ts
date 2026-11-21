// test/workpiece-knife2.test.ts —— 第二刀（上报和听、部件、依赖图）：施工单 ai-docs/20261120-knife2-workorder.md 第八节，每条写成去攻的测试。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）。只用施工单签名里的面。例子文件照抄第七节（椅子那个 JSON 的怪写法原样，第二、三行开头是 TAB）。
import { describe, it, eq as eq0, assert } from "./runner.mjs";
import { writeSafetensors, readSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { duplicate, encode, follow, freeze, inspect, makeUnique, open, repoint, type Changes, type Json, type Listener, type Rule, type Step, type Workpiece } from "../lib/workpiece/index.ts";

const eq = (a: unknown, b: unknown, m?: string): void => eq0(JSON.stringify(a), JSON.stringify(b), m);
const enc = new TextEncoder(), dec = new TextDecoder();
const W = "workpiece/";

// ───────────── 例子（第七节） ─────────────
const G = {
  房子: "00000000-0000-4000-8000-000000000001", 椅子: "00000000-0000-4000-8000-000000000002", 木头: "00000000-0000-4000-8000-000000000003",
  木纹: "00000000-0000-4000-8000-000000000004", 画甲: "00000000-0000-4000-8000-000000000005", 画乙: "00000000-0000-4000-8000-000000000006",
  红漆: "00000000-0000-4000-8000-000000000007", 柜子: "00000000-0000-4000-8000-000000000008", 不存在: "00000000-0000-4000-8000-0000000000ff",
  左: "00000000-0000-4000-9000-000000000001", 右: "00000000-0000-4000-9000-000000000002", 丢: "00000000-0000-4000-9000-000000000003", 怪: "00000000-0000-4000-9000-000000000004",
} as const;
const sub = (s: string): string => s.replace(/<([^<>]+)>/g, (_, n: string) => (G as Record<string, string>)[n] ?? `<${n}>`);
const RAW: [string, string][] = [
  ["manifest.json", `{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`],
  ["workpiece/definitions/<房子>/properties.json", `{
  "_etag": "h1",
  "_timestamp": "2026-11-19T21:30:05Z",
  "name": "房子",
  "scene": {},
  "parts": [
    { "guid": "<左>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [1.2, 0, 0] }, "name": "主人的椅子" } },
    { "guid": "<右>", "of": { "ref": "<椅子>" },
      "override": { "material_slots": [ { "code": 0, "material": { "ref": "<红漆>" } } ],
                    "transform": { "rotation": { "axis": [0, 0, 1], "angle": 90 }, "position": [-1.2, 0, 0] } } },
    { "guid": "<丢>", "of": { "ref": "<不存在>" } },
    { "note": "这一项里有不认识的键", "guid": "<怪>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [0, 2, 0], "pivot": [0, 0, 1] } } }
  ]
}`],
  ["workpiece/definitions/<椅子>/properties.json", `{"_etag":"c1","_timestamp":"2026-11-12T08:00:00Z",\n\t"价格":{"元":1.990e2},   "name":"椅子",\n\t"material_slots":[{"code":0,"material":{"ref":"<木头>"}}]}`],
  ["workpiece/definitions/<柜子>/properties.json", `{ "_etag": "k1", "_timestamp": "2026-11-12T08:00:00Z", "name": "柜子", "parts": [ { "guid": "<左>", "of": "<椅子>" } ] }`],
  ["workpiece/materials/<木头>/material.json", `{ "_etag": "w1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木头", "color": [0.6, 0.4, 0.2], "color_texture": { "ref": "<木纹>" },
  "自定义": { "配套": [ { "深": { "ref": "<红漆>" } } ], "不是引用": { "ref": "<红漆>", "多一个键": 1 }, "也不是": "<红漆>" } }`],
  ["workpiece/materials/<红漆>/material.json", `{ "_etag": "r1", "_timestamp": "2026-11-12T08:00:00Z", "name": "红漆", "color": [0.8, 0.1, 0.1], "搭配": { "ref": "<木头>" } }`],
  ["workpiece/textures/<木纹>/texture.json", `{ "_etag": "g1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木纹", "uv": "corner.uv", "来源": { "ref": "not-a-guid" } }`],
  ["workpiece/textures/<画甲>/texture.json", `{ "_etag": "pa1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅面的画" }`],
  ["workpiece/textures/<画乙>/texture.json", `{ "_etag": "pb1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅背的画" }`],
];
const f64 = (shape: number[], xs: number[]): Tensor => ({ dtype: "F64", shape, data: Float64Array.from(xs) });
const i32 = (shape: number[], xs: number[]): Tensor => ({ dtype: "I32", shape, data: Int32Array.from(xs) });
function chairGeometry(meta: Record<string, string> = {}): Uint8Array {
  return writeSafetensors(new Map<string, Tensor>([
    ["point.position", f64([4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])],
    ["corner.point", i32([4], [0, 1, 2, 3])],
    ["corner.uv", f64([4, 2], [0, 0, 1, 0, 1, 1, 0, 1])],
    ["face.corner_end", i32([1], [4])],
    ["face.material_slot", i32([1], [0])],
    ["face.material_slot.has", { dtype: "BOOL", shape: [1], data: Uint8Array.from([1]) }],
  ]), { kind: "freeform", "corner.point": JSON.stringify({ index_of: "point" }), ...meta });
}
// 两张空画：这一刀不摊开画，字节只是一段带着走的东西（嵌着的那一样不给 kind = 当 blob 存）
const EMPTY_ORA = enc.encode(`{"width":8,"height":8,"nodes":[]}`);
function example(): Map<string, Uint8Array> {
  const m = new Map<string, Uint8Array>();
  for (const [k, v] of RAW) m.set(sub(k), enc.encode(sub(v)));
  m.set(sub(W + "definitions/<椅子>/geometry.safetensors"), chairGeometry());
  m.set(sub(W + "textures/<木纹>/image.png"), Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04, 0x05]));
  m.set(sub(W + "textures/<画甲>/image.ora"), EMPTY_ORA.slice());
  m.set(sub(W + "textures/<画乙>/image.ora"), EMPTY_ORA.slice());
  return m;
}
function sources() { let n = 0, t = 0; return { mintEtag: () => `e${++n}`, now: () => `2026-11-20T00:00:${String(++t).padStart(2, "0")}Z` }; }
/** 第三刀第三节第 8 条：「带 scene 的定义没有几何」这一层不认得，测试自己写一条（edit、many），经 rules 递进来。 */
const SCENE: Rule = {
  name: "scene-no-geometry", level: "edit",
  check(view, scope) {
    const gs = new Set<string>(scope.fresh);
    if (scope.edited) { for (const g of scope.edited.added) gs.add(g); for (const g of scope.edited.changed.keys()) gs.add(g); }
    const out = [];
    for (const g of gs) { const a = view.asset(g); if (a && a.property("scene") !== undefined && a.geometry) out.push({ rule: "scene-no-geometry", guid: g, detail: `${g} has a scene and geometry`, reach: "many" as const }); }
    return out;
  },
};
const OPTS = (rules: Rule[] = [SCENE]) => ({ sources: sources(), devChecks: true, rules });
const openEx = (files = example(), drop: string[] = [], rules: Rule[] = [SCENE]): Workpiece => open(files, drop, OPTS(rules));
async function save(wp: Workpiece): Promise<Map<string, Uint8Array>> { return new Map(await encode(freeze(wp))); }
const same = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
function sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null {
  const ka = [...a.keys()].join("|"), kb = [...b.keys()].join("|");
  if (ka !== kb) return `files differ: ${ka} vs ${kb}`;
  for (const [k, v] of a) if (!same(v, b.get(k))) return `bytes differ at ${k}`;
  return null;
}
function edit(wp: Workpiece, name: string, fn: (s: Step) => void): Changes { const s = wp.begin({ name }); try { fn(s); return s.commit(); } catch (e) { try { s.cancel(); } catch { /* 已经结束 */ } throw e; } }
const throws = (fn: () => unknown, re?: RegExp, msg = ""): void => {
  let err: unknown = null;
  try { fn(); } catch (e) { err = e; }
  assert(err, `expected a throw ${msg}`);
  if (re) assert(re.test(String((err as Error).message)), `${msg}: ${(err as Error).message}`);
};
const arr = (xs: ArrayLike<number> | undefined): number[] => (xs ? Array.from(xs) : []);

// ───────────── 测试里的听的东西（2.4）：一个定义的点的包围盒 + 点的位置的单精度副本（同样的行号） ─────────────
interface Box { readonly min: number[]; readonly max: number[]; readonly copy: { readonly row: number; readonly xyz: number[] }[] }
function boxListener(wp: Workpiece, guid: string): Listener<Box> & { stale: Set<number> | "all" } {
  const copy: (Float32Array | null)[] = [];   // copy[row] = 那一行的三个数（死行 = null）
  const fromScratch = (): Box => {
    const g = wp.asset(guid)?.geometry;
    const out: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], copy: [] };
    if (!g || !g.kinds().includes("point")) return out;
    const pos = g.column("point", "position");
    for (let r = 0; r < g.rows("point"); r++) if (g.alive("point", r)) {
      const xyz = [Math.fround(pos[r * 3]), Math.fround(pos[r * 3 + 1]), Math.fround(pos[r * 3 + 2])];
      out.copy.push({ row: r, xyz });
      for (let k = 0; k < 3; k++) { out.min[k] = Math.min(out.min[k], xyz[k]); out.max[k] = Math.max(out.max[k], xyz[k]); }
    }
    return out;
  };
  const self = {
    stale: "all" as Set<number> | "all",
    mark(c: Changes): void {
      if (self.stale === "all") return;
      if (c.added.includes(guid) || c.removed.includes(guid)) { self.stale = "all"; return; }
      const p = c.changed.get(guid)?.geometry?.get("point");
      if (!p) return;
      if (p.columnsAdded.length || p.columnsRemoved.length) { self.stale = "all"; return; }
      for (const xs of [p.rows, p.added, p.removed]) for (let i = 0; i < xs.length; i++) self.stale.add(xs[i]);
    },
    sync(): void {
      const g = wp.asset(guid)?.geometry;
      const has = !!g && g.kinds().includes("point");
      const rows = self.stale === "all" ? (has ? Array.from({ length: Math.max(g!.rows("point"), copy.length) }, (_, i) => i) : copy.map((_, i) => i)) : [...self.stale];
      const pos = has ? g!.column("point", "position") : null;   // 每次要用都重新读
      for (const r of rows) copy[r] = has && r < g!.rows("point") && g!.alive("point", r) ? Float32Array.of(pos![r * 3], pos![r * 3 + 1], pos![r * 3 + 2]) : null;
      self.stale = new Set();
    },
    state(): Box {
      const out: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], copy: [] };
      copy.forEach((v, r) => { if (!v) return; const xyz = [v[0], v[1], v[2]]; out.copy.push({ row: r, xyz }); for (let k = 0; k < 3; k++) { out.min[k] = Math.min(out.min[k], xyz[k]); out.max[k] = Math.max(out.max[k], xyz[k]); } });
      return out;
    },
    rebuilt: fromScratch,
    /** 弥补刀第一段第 6 条：Listener 加了 reset——整份标旧，下一次 sync 从头拷。 */
    reset(): void { self.stale = "all"; self.sync(); },
  };
  return self;
}
const sameBox = (a: Box, b: Box): boolean => JSON.stringify(a) === JSON.stringify(b);

describe("第二刀 上报和听、部件、依赖图", () => {
  it("3a 几何案例·改单个点：清单里椅子的 point 只有这一行、只有 position；别的 asset 不在；三次之后 check 都过", () => {
    const wp = openEx();
    const f = follow(wp, boxListener(wp, G.椅子), sameBox);
    f.check();
    const before = wp.changeSeq;   // 第五刀：工件上没有 onChanges 了，改拉 changesSince
    edit(wp, "move one", (s) => s.setCells(G.椅子, "point", "position", [1], [5, 0, 0]));
    const c = wp.changesSince(before)!.at(-1)!;
    eq([...c.changed.keys()], [G.椅子], "only the chair");
    eq(c.added, []); eq(c.removed, []);
    const ch = c.changed.get(G.椅子)!;
    eq([...ch.geometry!.keys()], ["point"], "only point");
    const p = ch.geometry!.get("point")!;
    eq(arr(p.rows), [1]); eq(p.columns, ["position"]); eq(arr(p.added), []); eq(arr(p.removed), []);
    eq(ch.properties, []); eq(ch.blob, false); eq(ch.parts, false);
    f.check();
    eq(f.read().max[0], 5);
    const u = wp.undo()!;
    eq(u.why, "undo"); eq([...u.changed.keys()], [G.椅子]); eq(arr(u.changed.get(G.椅子)!.geometry!.get("point")!.rows), [1]);
    f.check();
    eq(f.read().max[0], 1);
    wp.redo(); f.check();
    eq(f.read().max[0], 5);
    // 写了又写回原值：不算变了，也不换戳
    const etag = wp.asset(G.椅子)!.etag;
    const back = edit(wp, "write back", (s) => { s.setCells(G.椅子, "point", "position", [1], [9, 9, 9]); s.setCells(G.椅子, "point", "position", [1], [5, 0, 0]); });
    eq(back.changed.size, 0, "written back = not changed"); eq(wp.asset(G.椅子)!.etag, etag, "no new stamp");
  });

  it("3b 几何案例·大批量改点：open 清单是到那时为止碰过的行；取消之后和开步之前一样；落定、撤销之后 check 过", async () => {
    const wp = openEx();
    const f = follow(wp, boxListener(wp, G.椅子), sameBox);
    const added = edit(wp, "add 100", (s) => { const rs = s.addRows(G.椅子, "point", 100); s.setCells(G.椅子, "point", "position", rs, rs.flatMap((r) => [r, -r, r / 2])); });
    eq(arr(added.changed.get(G.椅子)!.geometry!.get("point")!.added).length, 100);
    f.check();
    for (const end of ["cancel", "commit"] as const) {
      const before = await save(wp);
      const s = wp.begin({ name: `batch ${end}` });
      const touched: number[] = [];
      for (let k = 0; k < 5; k++) {
        const rows = Array.from({ length: 20 }, (_, i) => 4 + k * 20 + i);
        s.setCells(G.椅子, "point", "position", rows, rows.flatMap((r) => [r + 1000, 0, -r]));
        touched.push(...rows);
        const box = f.read();
        const o = wp.openChanges()!;
        eq(o.why, "open");
        eq(arr(o.changed.get(G.椅子)!.geometry!.get("point")!.rows), touched, `open after ${k + 1} batches`);
        eq(box.max[0], 4 + k * 20 + 19 + 1000, "the listener reads the open step");
        f.check();
      }
      if (end === "cancel") { const c = s.cancel(); eq(arr(c.changed.get(G.椅子)!.geometry!.get("point")!.rows), touched, "cancel lists the same rows"); f.check(); eq(sameFiles(await save(wp), before), null, "cancel = as before the step"); }
      else { s.commit(); f.check(); wp.undo(); f.check(); eq(sameFiles(await save(wp), before), null, "undo = as before"); wp.redo(); f.check(); }
    }
  });

  it("3c 几何案例·改拓扑：加了、没了对得上；每次 check 过；存出来再读进来，原来的第 5 个点是第 4 行，指着 5 的角指着 4", async () => {
    const wp = openEx();
    const f = follow(wp, boxListener(wp, G.椅子), sameBox);
    const c1 = edit(wp, "add", (s) => {
      const ps = s.addRows(G.椅子, "point", 2);
      eq(ps, [4, 5], "new points land on rows 4 and 5");
      s.setCells(G.椅子, "point", "position", ps, [2, 2, 2, 3, 3, 3]);
      const cs = s.addRows(G.椅子, "corner", 3);
      s.setCells(G.椅子, "corner", "point", cs, [1, 2, 5]);
      s.setCells(G.椅子, "corner", "uv", cs, [0, 0, 0, 0, 0, 0]);
    });
    const g1 = c1.changed.get(G.椅子)!.geometry!;
    eq(arr(g1.get("point")!.added), [4, 5]); eq(arr(g1.get("corner")!.added), [4, 5, 6]);
    f.check();
    const c2 = edit(wp, "drop point 4", (s) => s.removeRows(G.椅子, "point", [4]));
    eq(arr(c2.changed.get(G.椅子)!.geometry!.get("point")!.removed), [4]);
    f.check();
    const u1 = wp.undo()!; eq(arr(u1.changed.get(G.椅子)!.geometry!.get("point")!.added), [4]); f.check();
    const u2 = wp.undo()!; eq(arr(u2.changed.get(G.椅子)!.geometry!.get("point")!.removed), [4, 5]); eq(arr(u2.changed.get(G.椅子)!.geometry!.get("corner")!.removed), [4, 5, 6]); f.check();
    wp.redo(); f.check(); wp.redo(); f.check();
    const back = openEx(await save(wp));
    const g = back.asset(G.椅子)!.geometry!;
    eq(g.rows("point"), 5);
    eq([g.column("point", "position")[12], g.column("point", "position")[13], g.column("point", "position")[14]], [3, 3, 3], "the old point 5 is row 4 now");
    eq([g.column("corner", "point")[4], g.column("corner", "point")[5], g.column("corner", "point")[6]], [1, 2, 4], "the corner that pointed at 5 points at 4");
  });

  it("11 名字和值：四种动作拒、什么都没动；坏十三、十四、十五进能丢的单子", async () => {
    const wp = openEx();
    const before = await save(wp);
    const tries: [string, (s: Step) => void][] = [
      ["upper-case GUID", (s) => s.addAsset("materials", "0000000A-0000-4000-8000-0000000000AA")],
      ["not 8-4-4-4-12", (s) => s.addAsset("materials", "WOOD2")],
      ["underscore name", (s) => s.setProperty(G.木头, "_secret", 1)],
      ["underscore at add", (s) => s.addAsset("materials", "00000000-0000-4000-8000-0000000000aa", { _x: 1 })],
      ["NaN", (s) => s.setProperty(G.木头, "x", NaN)],
      ["Infinity deep", (s) => s.setProperty(G.木头, "x", { a: [1, Infinity] } as never)],
      ["undefined inside", (s) => s.setProperty(G.木头, "x", { a: undefined } as never)],
      ["a Date", (s) => s.setProperty(G.木头, "x", new Date(0) as never)],
      ["a Map", (s) => s.setProperty(G.木头, "x", [new Map()] as never)],
      ["geometry note = a column name", (s) => s.setNote(G.椅子, "geometry", { "point.position": "x" })],
      ["new kind whose column is in the note", (s) => { s.setNote(G.椅子, "geometry", { "edge.from": "x" }); s.addGeometryKind(G.椅子, "edge", 1, [{ info: { name: "from", type: "i32" }, data: Int32Array.of(0) }]); }],
    ];
    for (const [n, fn] of tries) {
      const s = wp.begin({ name: n });
      throws(() => fn(s), undefined, n);
      s.cancel();
    }
    eq(sameFiles(await save(wp), before), null, "refused actions changed nothing");
    const bad = (fn: (m: Map<string, Uint8Array>) => void) => { const m = example(); fn(m); return m; };
    const wood = sub(W + "materials/<木头>/material.json");
    const b13 = bad((m) => m.set(W + "materials/WOOD2/material.json", enc.encode("{}")));
    const b14 = bad((m) => m.set(wood, enc.encode(dec.decode(m.get(wood)!).replace(`"name": "木头",`, `"name": "木头", "_secret": 1,`))));
    const b15 = bad((m) => m.set(sub(W + "definitions/<椅子>/geometry.safetensors"), chairGeometry({ "point.position": "x" })));
    eq(inspect(b13, OPTS()).droppable.map((p) => p.at), [W + "materials/WOOD2/"]);
    eq(inspect(b14, OPTS()).droppable.map((p) => p.at), [sub(W + "materials/<木头>/")]);
    eq(inspect(b15, OPTS()).droppable.map((p) => p.at), [sub(W + "definitions/<椅子>/")]);
    for (const m of [b13, b14, b15]) { const r = inspect(m, OPTS()); eq(r.ambiguous, []); const w = openEx(m, r.droppable.map((p) => p.at)); assert(w.asset(G.房子), "opens with the drop"); }
  });

  it("2.5 第 3 条 几何整块放进来：撤销 = 整块拿掉；清单报这一种的行全加了", async () => {
    const wp = openEx();
    const before = await save(wp);
    const data = Int32Array.of(0, 1, 1, 2);
    const c = edit(wp, "edges", (s) => s.addGeometryKind(G.椅子, "edge", 2, [{ info: { name: "ends", type: "i32", width: 2, note: { index_of: "point" } }, data }]));
    const e = c.changed.get(G.椅子)!.geometry!.get("edge")!;
    eq(arr(e.added), [0, 1]); eq(e.columnsAdded, ["ends"]);
    eq(arr(wp.asset(G.椅子)!.geometry!.column("edge", "ends")).slice(0, 4), [0, 1, 1, 2]);
    wp.undo();
    eq(wp.asset(G.椅子)!.geometry!.kinds().includes("edge"), false);
    eq(sameFiles(await save(wp), before), null, "undo = whole block gone");
    wp.redo();
    eq(wp.asset(G.椅子)!.geometry!.kinds().includes("edge"), true);
  });

  // ───────────── 第二段：部件 ─────────────
  const partGuids = (wp: Workpiece, owner: string): string[] => { const a = wp.asset(owner)!.parts; return a === "unreadable" ? ["unreadable"] : Array.from({ length: a.length }, (_, i) => wp.parts.guid(a[i])); };
  const sortKeys = (v: unknown): unknown => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])) : v;

  it("1 证件（部件那一半）：一步结束后六个动作都报错、什么都没动；setProperty(房子, parts) 拒；锁着时都拒", async () => {
    const wp = openEx();
    const before = await save(wp);
    const s = wp.begin({ name: "x" }); s.commit();
    const acts: [string, () => unknown][] = [
      ["addPart", () => s.addPart(G.房子, { guid: "00000000-0000-4000-9000-0000000000aa", of: G.椅子 })],
      ["removePart", () => s.removePart(G.房子, G.左)],
      ["movePart", () => s.movePart(G.房子, G.左, G.椅子)],
      ["setPartOf", () => s.setPartOf(G.房子, G.左, G.木头)],
      ["setPartCells", () => s.setPartCells("position", [0], [1, 2, 3])],
      ["setPartOverride", () => s.setPartOverride(G.房子, G.左, "name", "x")],
    ];
    for (const [n, fn] of acts) throws(fn, /step is over/, n);
    for (const v of [[], undefined, { a: 1 }]) { const t = wp.begin({ name: "p" }); throws(() => t.setProperty(G.房子, "parts", v as never), /parts/, "setProperty parts"); t.cancel(); }
    { const t = wp.begin({ name: "p" }); throws(() => t.addAsset("definitions", "00000000-0000-4000-8000-0000000000aa", { parts: [] }), /parts/, "addAsset with parts"); t.cancel(); }
    wp.setLocked(true);
    const t = wp.begin({ name: "locked" });
    for (const [n, fn] of [
      ["addPart", () => t.addPart(G.房子, { guid: "00000000-0000-4000-9000-0000000000aa", of: G.椅子 })],
      ["removePart", () => t.removePart(G.房子, G.左)], ["movePart", () => t.movePart(G.房子, G.左, G.椅子)],
      ["setPartOf", () => t.setPartOf(G.房子, G.左, G.木头)], ["setPartCells", () => t.setPartCells("position", [0], [1, 2, 3])],
      ["setPartOverride", () => t.setPartOverride(G.房子, G.左, "name", "x")],
    ] as [string, () => unknown][]) throws(fn, undefined, `locked ${n}`);
    t.cancel(); wp.setLocked(false);
    eq(sameFiles(await save(wp), before), null, "nothing changed");
  });

  it("2 来回：值和先后同手写；柜子的 parts 认不出原样带着；怪的 transform、note；右转 90；椅子 199；第二次存一个字节不差", async () => {
    const files = example();
    const wp = openEx(files);
    eq(partGuids(wp, G.房子), [G.左, G.右, G.丢, G.怪]);
    eq(wp.asset(G.柜子)!.parts, "unreadable"); eq(wp.asset(G.柜子)!.property("parts"), [{ guid: G.左, of: G.椅子 }]);
    eq(wp.asset(G.房子)!.property("parts"), undefined, "a readable parts is not a property");
    const r右 = wp.parts.rowOf(G.房子, G.右)!, r怪 = wp.parts.rowOf(G.房子, G.怪)!, r丢 = wp.parts.rowOf(G.房子, G.丢)!;
    eq(wp.parts.column("rotation_angle")[r右], 90); eq(wp.parts.has("rotation")[r右], 1); eq(wp.parts.has("scale")[r右], 0);
    eq(wp.parts.has("position")[r怪], 0, "an unreadable transform writes nothing into the columns");
    eq(wp.parts.override(r怪, "transform"), { position: [0, 2, 0], pivot: [0, 0, 1] }); eq(wp.parts.extraNames(r怪), ["note"]);
    eq(wp.parts.of(r丢), G.不存在); eq(wp.parts.overrideNames(r丢), []);
    eq(arr(wp.parts.placedBy(G.椅子)), [wp.parts.rowOf(G.房子, G.左)!, r右, r怪]);
    const once = await save(wp);
    for (const [k, v] of files) {
      if (!k.endsWith(".json")) continue;
      const a = JSON.parse(dec.decode(v)), b = JSON.parse(dec.decode(once.get(k)!));
      eq(sortKeys(b), sortKeys(a), `values of ${k}`);
    }
    const house = JSON.parse(dec.decode(once.get(sub(W + "definitions/<房子>/properties.json"))!));
    eq(Object.keys(house), ["_etag", "_timestamp", "name", "scene", "parts"]);
    eq(house.parts.map((p: { guid: string }) => p.guid), [G.左, G.右, G.丢, G.怪]);
    eq(Object.keys(house.parts[0].override), ["transform", "name"]);
    eq(Object.keys(house.parts[1].override), ["transform", "material_slots"]); eq(Object.keys(house.parts[1].override.transform), ["position", "rotation"]);
    eq(house.parts[1].override.transform.rotation.angle, 90);
    eq(Object.keys(house.parts[2]), ["guid", "of"], "no override written when there is none");
    eq(Object.keys(house.parts[3]), ["guid", "of", "override", "note"]); eq(house.parts[3].override.transform, { position: [0, 2, 0], pivot: [0, 0, 1] });
    eq(JSON.parse(dec.decode(once.get(sub(W + "definitions/<柜子>/properties.json"))!)).parts, [{ guid: G.左, of: G.椅子 }]);
    eq(JSON.parse(dec.decode(once.get(sub(W + "definitions/<椅子>/properties.json"))!)).价格.元, 199);
    eq(sameFiles(await save(openEx(once)), once), null, "second save is byte-identical");
  });

  it("3.2 认不出的 parts：没有孩子；部件动作拒、说原因；setProperty(…, parts, undefined) 整个拿掉之后就能加", () => {
    const wp = openEx();
    for (const [n, fn] of [
      ["addPart", (s: Step) => s.addPart(G.柜子, { guid: "00000000-0000-4000-9000-0000000000aa", of: G.椅子 })],
      ["removePart", (s: Step) => s.removePart(G.柜子, G.左)],
      ["move into it", (s: Step) => s.movePart(G.房子, G.左, G.柜子)],
    ] as [string, (s: Step) => void][]) { const s = wp.begin({ name: n }); throws(() => fn(s), /cannot read/, n); s.cancel(); }
    const c = edit(wp, "drop it", (s) => { s.setProperty(G.柜子, "parts", undefined); s.addPart(G.柜子, { guid: G.左, of: G.椅子, transform: { position: [1, 2, 3] } }); });
    eq(c.changed.get(G.柜子)!.properties, ["parts"]); eq(c.changed.get(G.柜子)!.parts, true);
    eq(partGuids(wp, G.柜子), [G.左], "the same part GUID can live in two lists");
    eq(c.refs.filter((r) => r.from === G.柜子).map((r) => `${r.kind}${r.delta}`), ["place1"]);
  });

  it("12 部件的戳和先后：改一个部件换它所在的定义；挪到别的列表两个都换；删中间的再撤销先后照旧", () => {
    const wp = openEx();
    const etags = () => Object.fromEntries([...wp.assets()].map((a) => [a.guid, a.etag]));
    const e0 = etags();
    const c1 = edit(wp, "move left", (s) => s.setPartCells("position", [wp.parts.rowOf(G.房子, G.左)!], [5, 0, 0]));
    const e1 = etags();
    eq(Object.keys(e1).filter((g) => e1[g] !== e0[g]), [G.房子]);
    eq([...c1.changed.keys()], [G.房子]); eq(c1.changed.get(G.房子)!.parts, true); eq(c1.changed.get(G.房子)!.properties, []);
    eq(c1.parts!.columns, ["position"]); eq(c1.refs, [], "moving it does not change who points at whom");
    // 挪进椅子自己 = 椅子摆椅子，第四段的规矩拒；挪进一个新加的空定义
    const DESK = "00000000-0000-4000-8000-0000000000d1";
    edit(wp, "desk", (s) => s.addAsset("definitions", DESK, { name: "桌子" }));
    const e1b = etags();
    const c2 = edit(wp, "over", (s) => s.movePart(G.房子, G.右, DESK));
    const e2 = etags();
    eq(Object.keys(e2).filter((g) => e2[g] !== e1b[g]).sort(), [G.房子, DESK].sort());
    eq(partGuids(wp, DESK), [G.右]); eq(partGuids(wp, G.房子), [G.左, G.丢, G.怪]);
    eq(c2.refs.map((r) => `${r.from === G.房子 ? "房" : "桌"}>${r.to === G.椅子 ? "椅" : "漆"}:${r.kind}${r.delta}`).sort(), ["房>椅:place-1", "房>漆:mention-1", "桌>椅:place1", "桌>漆:mention1"]);
    wp.undo();
    edit(wp, "drop middle", (s) => s.removePart(G.房子, G.右));
    eq(partGuids(wp, G.房子), [G.左, G.丢, G.怪]);
    const u = wp.undo()!;
    eq(partGuids(wp, G.房子), [G.左, G.右, G.丢, G.怪], "order comes back");
    eq(u.changed.get(G.房子)!.parts, true); eq(arr(u.parts!.added).length, 1);
    edit(wp, "reorder", (s) => s.movePart(G.房子, G.怪, G.房子, G.左));
    eq(partGuids(wp, G.房子), [G.怪, G.左, G.右, G.丢]);
    edit(wp, "add", (s) => s.addPart(G.房子, { guid: "00000000-0000-4000-9000-0000000000aa", of: G.柜子, override: { name: "柜" }, extra: { 说明: [1] } }, G.右));
    eq(partGuids(wp, G.房子), [G.怪, G.左, "00000000-0000-4000-9000-0000000000aa", G.右, G.丢]);
    for (const [n, fn] of [
      ["same GUID twice in one list", (s: Step) => s.addPart(G.房子, { guid: G.左, of: G.椅子 })],
      ["move onto a list that has it", (s: Step) => { s.setProperty(G.柜子, "parts", undefined); s.addPart(G.柜子, { guid: G.左, of: G.椅子 }); s.movePart(G.房子, G.左, G.柜子); }],
      ["transform through override", (s: Step) => s.setPartOverride(G.房子, G.左, "transform", {})],
      ["bad transform", (s: Step) => s.addPart(G.房子, { guid: "00000000-0000-4000-9000-0000000000bb", of: G.椅子, transform: { position: [1, 2] } as never })],
      ["cells of an unreadable transform", (s: Step) => s.setPartCells("position", [wp.parts.rowOf(G.房子, G.怪)!], [0, 0, 0])],
      ["before a part not in the list", (s: Step) => s.addPart(G.房子, { guid: "00000000-0000-4000-9000-0000000000bb", of: G.椅子 }, G.不存在)],
    ] as [string, (s: Step) => void][]) { const s = wp.begin({ name: n }); throws(() => fn(s), undefined, n); s.cancel(); }
  });

  it("removeAsset：拿掉它自己那张孩子列表；别人摆着它的部件不动、变成找不到；撤销都回来", async () => {
    const wp = openEx();
    const before = await save(wp);
    const c = edit(wp, "rm", (s) => { s.removeAsset(G.房子); s.removeAsset(G.椅子); });
    eq(c.removed.slice().sort(), [G.房子, G.椅子].sort());
    eq(wp.parts.rowsOf(G.房子).length, 0); eq(wp.asset(G.柜子)!.property("parts"), [{ guid: G.左, of: G.椅子 }]);
    wp.undo();
    eq(sameFiles(await save(wp), before), null);
  });

  // ───────────── 第三段：依赖图和拼出来的动作 ─────────────
  // 更笨的办法：只用读的那一面，从每个 asset 的 property 和部件现数（JSON 引用 = 恰好一个键 ref、值是文字）
  const isRef = (v: unknown): v is { ref: string } => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === 1 && typeof (v as { ref?: unknown }).ref === "string";
  const walk = (v: unknown, out: (to: string) => void): void => { if (!v || typeof v !== "object") return; if (isRef(v)) { out(v.ref); return; } for (const x of Object.values(v)) walk(x, out); };
  function dumb(wp: Workpiece): Map<string, number> {
    const m = new Map<string, number>(), add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    for (const a of wp.assets()) {
      for (const n of a.propertyNames()) walk(a.property(n), (to) => add(`${a.guid}>${to}:mention`));
      if (a.parts === "unreadable") continue;
      for (let i = 0; i < a.parts.length; i++) {
        const r = a.parts[i];
        add(`${a.guid}>${wp.parts.of(r)}:place`);
        for (const n of wp.parts.overrideNames(r)) walk(wp.parts.override(r, n), (to) => add(`${a.guid}>${to}:mention`));
        for (const n of wp.parts.extraNames(r)) walk(wp.parts.extra(r, n), (to) => add(`${a.guid}>${to}:mention`));
      }
    }
    return m;
  }
  function graphOf(wp: Workpiece, guids: Iterable<string>): Map<string, number> {
    const m = new Map<string, number>();
    for (const g of guids) for (const e of wp.refs.from(g)) m.set(`${e.from}>${e.to}:${e.kind}`, e.count);
    return m;
  }
  const sorted = (m: Map<string, number>) => [...m].sort();
  function checkGraph(wp: Workpiece, msg: string): void {
    const d = dumb(wp), gs = new Set([...wp.assets()].map((a) => a.guid));
    eq(sorted(graphOf(wp, gs)), sorted(d), `from: ${msg}`);
    const to = new Map<string, number>();
    for (const g of new Set([...d.keys()].map((k) => k.split(">")[1].split(":")[0]))) for (const e of wp.refs.to(g)) if (gs.has(e.from)) to.set(`${e.from}>${e.to}:${e.kind}`, e.count);
    eq(sorted(to), sorted(d), `to: ${msg}`);
  }
  function saveCount(files: ReadonlyMap<string, Uint8Array>): Map<string, number> {
    const m = new Map<string, number>(), add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    for (const [k, v] of files) {
      const g = /^workpiece\/[^/]+\/([^/]+)\/[^/]+\.json$/.exec(k)?.[1];
      if (!g) continue;
      const o = JSON.parse(dec.decode(v)) as Record<string, unknown>;
      const parts = o.parts, readable = Array.isArray(parts) && parts.every((p) => p && typeof p === "object" && isRef((p as { of?: unknown }).of) && typeof (p as { guid?: unknown }).guid === "string" && /^[0-9a-f-]{36}$/.test((p as { guid: string }).guid) && /^[0-9a-f-]{36}$/.test(((p as { of: { ref: string } }).of).ref));
      for (const [n, x] of Object.entries(o)) {
        if (n.startsWith("_")) continue;
        if (n === "parts" && readable) for (const p of parts as { of: { ref: string }; [k: string]: unknown }[]) { add(`${g}>${p.of.ref}:place`); for (const [pk, pv] of Object.entries(p)) if (pk !== "guid" && pk !== "of") walk(pv, (to) => add(`${g}>${to}:mention`)); }
        else walk(x, (to) => add(`${g}>${to}:mention`));
      }
    }
    return m;
  }

  it("13 uses：房子是第七节那六个；木头里有红漆、没有木头自己，不死循环", () => {
    const wp = openEx();
    eq([...wp.refs.uses(G.房子)].sort(), [G.椅子, G.红漆, G.不存在, G.木头, G.木纹, "not-a-guid"].sort());
    eq([...wp.refs.uses(G.木头)].sort(), [G.木纹, G.红漆, "not-a-guid"].sort());
    eq(wp.refs.from(G.房子).filter((e) => e.to === G.椅子 && e.kind === "place")[0].count, 3);
    eq(wp.refs.to(G.木头).map((e) => `${e.from === G.椅子 ? "椅" : "漆"}:${e.kind}`).sort(), ["椅:mention", "漆:mention"]);
    checkGraph(wp, "open");
  });

  it("10 整批改指：深处的、部件摆的、部件盖的都改；多一个键的、裸字符串的不改；within 之外不改；柜子认不出的不变", async () => {
    const N1 = "00000000-0000-4000-8000-0000000000a1", N2 = "00000000-0000-4000-8000-0000000000a2";
    const wp = openEx();
    const before = await save(wp);
    edit(wp, "within", (s) => repoint(wp, s, new Map([[G.红漆, N1]]), [G.房子]));
    eq(JSON.stringify(wp.asset(G.木头)!.property("自定义")).includes(N1), false, "outside within untouched");
    wp.undo();
    edit(wp, "all", (s) => repoint(wp, s, new Map([[G.红漆, N1], [G.椅子, N2]])));
    const wood = wp.asset(G.木头)!.property("自定义") as { 配套: { 深: { ref: string } }[]; 不是引用: { ref: string }; 也不是: string };
    eq(wood.配套[0].深.ref, N1); eq(wood.不是引用.ref, G.红漆); eq(wood.也不是, G.红漆);
    const r右 = wp.parts.rowOf(G.房子, G.右)!;
    eq(wp.parts.of(r右), N2); eq((wp.parts.override(r右, "material_slots") as { material: { ref: string } }[])[0].material.ref, N1);
    eq(wp.asset(G.柜子)!.property("parts"), [{ guid: G.左, of: G.椅子 }]);
    eq(wp.parts.of(wp.parts.rowOf(G.房子, G.丢)!), G.不存在);
    checkGraph(wp, "after repoint");
    wp.undo();
    eq(sameFiles(await save(wp), before), null, "one undo");
  });

  it("9 做成唯一：左、右改指新的；怪还指旧的；一次撤销全回去", async () => {
    const N = "00000000-0000-4000-8000-0000000000a3";
    const wp = openEx();
    const before = await save(wp);
    edit(wp, "unique", (s) => makeUnique(wp, s, G.房子, [G.左, G.右], N));
    eq([G.左, G.右, G.怪].map((p) => wp.parts.of(wp.parts.rowOf(G.房子, p)!)), [N, N, G.椅子]);
    eq(wp.asset(N)!.property("name"), "椅子");
    checkGraph(wp, "unique");
    { const s = wp.begin({ name: "mixed" }); throws(() => makeUnique(wp, s, G.房子, [G.左, G.丢], "00000000-0000-4000-8000-0000000000a4"), /different/); s.cancel(); }
    wp.undo();
    eq(sameFiles(await save(wp), before), null);
  });

  it("8 抄一份：每一样内容一样（部件连同 GUID）；用到的还指原来的；戳新铸；改新的不动旧的", async () => {
    const H = "00000000-0000-4000-8000-0000000000b1", C = "00000000-0000-4000-8000-0000000000b2", T = "00000000-0000-4000-8000-0000000000b3";
    const wp = openEx();
    const c = edit(wp, "copy", (s) => { s.copyAsset(G.房子, H); s.copyAsset(G.椅子, C); s.copyAsset(G.木纹, T); });
    eq(c.added, [H, C, T]);
    const once = await save(wp);
    const strip = (k: string) => { const o = JSON.parse(dec.decode(once.get(k)!)); delete o._etag; delete o._timestamp; return o; };
    eq(strip(W + `definitions/${H}/properties.json`), strip(sub(W + "definitions/<房子>/properties.json")));
    eq(strip(W + `definitions/${C}/properties.json`), strip(sub(W + "definitions/<椅子>/properties.json")));
    eq(same(once.get(W + `definitions/${C}/geometry.safetensors`), once.get(sub(W + "definitions/<椅子>/geometry.safetensors"))), true, "geometry");
    eq(same(once.get(W + `textures/${T}/image.png`), once.get(sub(W + "textures/<木纹>/image.png"))), true, "blob");
    eq(partGuids(wp, H), [G.左, G.右, G.丢, G.怪], "part GUIDs copied");
    eq(wp.asset(H)!.etag, wp.asset(C)!.etag); assert(wp.asset(H)!.etag !== wp.asset(G.房子)!.etag, "new stamp");
    eq(wp.refs.to(G.椅子).filter((e) => e.from === H)[0].count, 3, "still points at the old chair");
    const old = await save(wp);
    edit(wp, "change copies", (s) => {
      s.setCells(C, "point", "position", [0], [9, 9, 9]);
      s.movePart(H, G.左, H, G.怪);
      s.setProperty(H, "name", "新房子");
      s.setPartCells("position", [wp.parts.rowOf(H, G.右)!], [7, 7, 7]);
    });
    const now = await save(wp);
    for (const k of old.keys()) if (!k.includes(H) && !k.includes(C)) eq(same(now.get(k), old.get(k)), true, `old untouched: ${k}`);
    eq(partGuids(wp, G.房子), [G.左, G.右, G.丢, G.怪]);
    checkGraph(wp, "copies");
    // 抄完的再存再读：值一样
    eq(sameFiles(await save(openEx(now)), now), null);
  });

  it("6 断引用：指着不存在的过每一个动作，那一处一个字不变；之后加进来，to 立刻有它", () => {
    const wp = openEx();
    const r = () => wp.parts.rowOf(G.房子, G.丢)!;
    edit(wp, "go", (s) => {
      s.copyAsset(G.房子, "00000000-0000-4000-8000-0000000000c1");
      makeUnique(wp, s, G.房子, [G.左], "00000000-0000-4000-8000-0000000000c2");
      repoint(wp, s, new Map([[G.木头, "00000000-0000-4000-8000-0000000000c3"]]));
      s.movePart(G.房子, G.丢, G.房子, G.左);
      s.setProperty(G.房子, "name", "x");
    });
    eq(wp.parts.of(r()), G.不存在); eq(wp.parts.of(wp.parts.rowOf("00000000-0000-4000-8000-0000000000c1", G.丢)!), G.不存在);
    eq(JSON.stringify(wp.asset(G.木纹)!.property("来源")), `{"ref":"not-a-guid"}`);
    eq(wp.refs.to(G.不存在).map((e) => e.from).sort(), [G.房子, "00000000-0000-4000-8000-0000000000c1"].sort());
    edit(wp, "add it", (s) => s.addAsset("definitions", G.不存在, { name: "来了" }));
    eq(wp.refs.to(G.不存在).length, 2); eq([...wp.refs.uses(G.房子)].includes(G.不存在), true);
    checkGraph(wp, "after adding");
  });

  it("5 + 4 随机三百步：每步依赖图和笨办法一样；清单的加一减一加起来 = 前后之差；加了谁没了谁对得上；最后和存出来的从头数一样", async () => {
    let seed = 20261120;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32; };
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
    const wp = openEx();
    let n = 0;
    const fresh = () => `00000000-0000-4000-a000-${(++n).toString(16).padStart(12, "0")}`;
    const nested = (to: string): Json => pick<Json>([{ ref: to }, { a: [{ b: { ref: to } }] }, [1, { ref: to }, "x"], { ref: to, more: 1 }, to]);
    const net = (c: Changes) => { const m = new Map<string, number>(); for (const r of c.refs) { const k = `${r.from}>${r.to}:${r.kind}`; m.set(k, (m.get(k) ?? 0) + r.delta); } for (const [k, v] of m) if (!v) m.delete(k); return m; };
    const diff = (a: Map<string, number>, b: Map<string, number>) => { const m = new Map<string, number>(); for (const k of new Set([...a.keys(), ...b.keys()])) { const d = (b.get(k) ?? 0) - (a.get(k) ?? 0); if (d) m.set(k, d); } return m; };
    let undone = 0;
    for (let i = 0; i < 300; i++) {
      const before = dumb(wp), had = new Set([...wp.assets()].map((a) => a.guid));
      const defs = [...wp.assets()].filter((a) => a.type === "definitions" && a.parts !== "unreadable").map((a) => a.guid);
      const all = [...wp.assets()].map((a) => a.guid);
      const targets = [...all, G.不存在, "00000000-0000-4000-8000-0000000000fe"];
      let c: Changes | null = null;
      if (i % 10 === 9) c = rnd() < 0.6 ? wp.undo() : wp.redo();
      else {
        const s = wp.begin({ name: `r${i}` });
        try {
          const k = Math.floor(rnd() * 11);
          const withParts = defs.filter((d) => wp.parts.rowsOf(d).length);
          if (k === 0 && defs.length) s.addPart(pick(defs), { guid: fresh(), of: pick(targets), ...(rnd() < 0.5 ? { override: { m: nested(pick(targets)) } } : {}) });
          else if (k === 1 && withParts.length) { const o = pick(withParts); s.removePart(o, wp.parts.guid(pick(Array.from(wp.parts.rowsOf(o))))); }
          else if (k === 2 && withParts.length) { const o = pick(withParts); s.movePart(o, wp.parts.guid(pick(Array.from(wp.parts.rowsOf(o)))), pick(defs)); }
          else if (k === 3 && withParts.length) { const o = pick(withParts); s.setPartOf(o, wp.parts.guid(pick(Array.from(wp.parts.rowsOf(o)))), pick(targets)); }
          else if (k === 4) s.setProperty(pick(all), "x", nested(pick(targets)));
          else if (k === 5 && withParts.length) { const o = pick(withParts); s.setPartOverride(o, wp.parts.guid(pick(Array.from(wp.parts.rowsOf(o)))), "m", rnd() < 0.3 ? undefined : nested(pick(targets))); }
          else if (k === 6) s.copyAsset(pick(all), fresh());
          else if (k === 7 && withParts.length) { const o = pick(withParts); const of = wp.parts.of(wp.parts.rowsOf(o)[0]); if (wp.asset(of)) makeUnique(wp, s, o, [wp.parts.guid(wp.parts.rowsOf(o)[0])], fresh()); }
          else if (k === 8) repoint(wp, s, new Map([[pick(targets), pick(targets)]]), rnd() < 0.5 ? undefined : [pick(all)]);
          else if (k === 9 && all.length > 4) s.removeAsset(pick(all));
          else if (k === 10) { s.setProperty(pick(all), "y", nested(pick(targets))); checkGraph(wp, `open ${i}`); s.rewind(); checkGraph(wp, `rewound ${i}`); s.setProperty(pick(all), "z", nested(pick(targets))); }
          checkGraph(wp, `open step ${i}`);
          c = s.commit();
        } catch (e) { try { s.cancel(); } catch { /* */ } if (!/no part|already|not a part|place different|unreadable|cannot read|places itself/.test(String((e as Error).message))) throw e; }
      }
      if (c) undone++;
      checkGraph(wp, `after ${i}`);
      if (c) {
        eq(sorted(net(c)), sorted(diff(before, dumb(wp))), `refs net ${i} (${c.why})`);
        const now = new Set([...wp.assets()].map((a) => a.guid));
        eq([...c.added].sort(), [...now].filter((g) => !had.has(g)).sort(), `added ${i}`);
        eq([...c.removed].sort(), [...had].filter((g) => !now.has(g)).sort(), `removed ${i}`);
      }
    }
    assert(undone > 200, `${undone} steps actually happened`);
    eq(sorted(saveCount(await save(wp))), sorted(dumb(wp)), "count from the saved files");
  });

  // ───────────── 第四段：规矩，和拼出口岸 ─────────────
  const D = (n: number) => `00000000-0000-4000-8000-0000000001${n.toString(16).padStart(2, "0")}`;
  const P = (n: number) => `00000000-0000-4000-9000-0000000001${n.toString(16).padStart(2, "0")}`;
  /** 落定被拒；这一步还开着（openChanges 还在、还能接着写）；交回去让调的人改。 */
  function refused(wp: Workpiece, s: Step, re: RegExp, msg: string): void {
    throws(() => s.commit(), re, msg);
    assert(wp.openChanges() !== null, `${msg}: the step is still open`);
  }

  it("7 圈：直接、隔一层、隔三层都被拒，什么都没写、这一步还开着，改掉之后能落定；经过不存在的、两个材质互相指着不算；scene 的定义不许有几何", async () => {
    const wp = openEx();
    edit(wp, "chain", (s) => { for (const n of [1, 2, 3]) s.addAsset("definitions", D(n), { name: `链${n}` }); s.addPart(D(1), { guid: P(1), of: D(2) }); s.addPart(D(2), { guid: P(2), of: D(3) }); });
    const before = await save(wp);
    const cases: [string, (s: Step) => void, (s: Step) => void][] = [
      ["direct", (s) => s.addPart(G.椅子, { guid: P(9), of: G.椅子 }), (s) => s.setPartOf(G.椅子, P(9), G.不存在)],
      ["one layer", (s) => s.addPart(G.椅子, { guid: P(9), of: G.房子 }), (s) => s.removePart(G.椅子, P(9))],
      ["three layers", (s) => s.addPart(D(3), { guid: P(9), of: D(1) }), (s) => s.setPartOf(D(3), P(9), G.椅子)],
      ["moved in", (s) => { s.addPart(D(3), { guid: P(9), of: G.椅子 }); s.movePart(G.房子, G.左, G.椅子); }, (s) => s.removePart(G.椅子, G.左)],
      ["repointed", (s) => repoint(wp, s, new Map([[G.椅子, G.房子]]), [G.房子]), (s) => repoint(wp, s, new Map([[G.房子, G.不存在]]), [G.房子])],
    ];
    for (const [n, bad, fix] of cases) {
      const s = wp.begin({ name: n });
      bad(s);
      refused(wp, s, /place-loop/, n);
      s.cancel();
      eq(sameFiles(await save(wp), before), null, `${n}: nothing written`);
      const t = wp.begin({ name: `${n} fixed` });
      bad(t); refused(wp, t, /place-loop/, `${n} again`);
      fix(t);
      t.commit();
      wp.undo();
      eq(sameFiles(await save(wp), before), null, `${n}: undone`);
    }
    // 经过不存在的不算圈；木头和红漆互相 mention 不算
    edit(wp, "through missing", (s) => { s.addPart(G.椅子, { guid: P(10), of: G.不存在 }); s.setProperty(G.木头, "x", 1); s.setProperty(G.红漆, "x", 1); });
    // 后来把不存在的那个加进来、让它摆椅子：现在才是圈
    { const s = wp.begin({ name: "now a loop" }); s.addAsset("definitions", G.不存在, {}); s.addPart(G.不存在, { guid: P(11), of: G.椅子 }); refused(wp, s, /place-loop/, "via the newly added one"); s.cancel(); }
    // 带 scene 的定义没有几何
    const pos = [{ info: { name: "position", type: "f64" as const, width: 3 }, data: Float64Array.of(0, 0, 0) }];
    { const s = wp.begin({ name: "scene geo" }); s.addGeometryKind(G.房子, "point", 1, pos); refused(wp, s, /scene-no-geometry/, "add geometry to 房子"); s.cancel(); }
    { const s = wp.begin({ name: "scene on chair" }); s.setProperty(G.椅子, "scene", {}); refused(wp, s, /scene-no-geometry/, "scene on 椅子"); s.setProperty(G.椅子, "scene", undefined); s.commit(); }
  });

  it("15 坏文件：坏十到坏十五的结局照表", () => {
    const at = (ps: { at: string }[]) => ps.map((p) => p.at);
    const bad = (fn: (m: Map<string, Uint8Array>) => void) => { const m = example(); fn(m); return m; };
    const text = (m: Map<string, Uint8Array>, k: string, a: string, b: string) => { const t = dec.decode(m.get(sub(k))!); assert(t.includes(sub(a)), `${k} has ${a}`); m.set(sub(k), enc.encode(t.replace(sub(a), sub(b)))); };
    const chair = W + "definitions/<椅子>/properties.json", house = W + "definitions/<房子>/properties.json", wood = W + "materials/<木头>/material.json";
    const b10 = bad((m) => text(m, chair, `"name":"椅子",`, `"name":"椅子", "parts": [ { "guid": "<左>", "of": { "ref": "<房子>" } } ],`));
    const b11 = bad((m) => text(m, house, `"guid": "<右>"`, `"guid": "<左>"`));
    const b12 = bad((m) => m.set(sub(W + "definitions/<房子>/geometry.safetensors"), chairGeometry()));
    const b13 = bad((m) => m.set(W + "materials/WOOD2/material.json", enc.encode("{}")));
    const b14 = bad((m) => text(m, wood, `"name": "木头",`, `"name": "木头", "_secret": 1,`));
    const b15 = bad((m) => m.set(sub(W + "definitions/<椅子>/geometry.safetensors"), chairGeometry({ "point.position": "x" })));
    for (const [n, m] of [["坏十", b10], ["坏十一", b11], ["坏十二", b12]] as const) {
      const r = inspect(m, OPTS());
      assert(r.ambiguous.length >= 1 && r.ambiguous.every((p) => p.reason.length > 0), `${n} ambiguous: ${JSON.stringify(r)}`);
      throws(() => openEx(m, at(r.droppable)), /cannot open/, n);
    }
    for (const [n, m, want] of [["坏十三", b13, W + "materials/WOOD2/"], ["坏十四", b14, sub(W + "materials/<木头>/")], ["坏十五", b15, sub(W + "definitions/<椅子>/")]] as const) {
      const r = inspect(m, OPTS());
      eq(r.ambiguous, [], `${n} not ambiguous`);
      eq(at(r.droppable), [want], n);
      throws(() => openEx(m), /dropped first/, `${n} without the drop`);
      assert(openEx(m, [want]).asset(G.房子), `${n} opens with the drop`);
    }
  });

  it("1 证件（第二刀那一半）：copyAsset、addGeometryKind 不拿一步、锁着都被拒，什么都没动", async () => {
    const wp = openEx();
    const before = await save(wp);
    const pos = [{ info: { name: "position", type: "f64" as const, width: 3 }, data: Float64Array.of(0, 0, 0) }];
    const s = wp.begin({ name: "x" }); s.commit();
    throws(() => s.copyAsset(G.椅子, D(1)), /step is over/, "copyAsset"); throws(() => s.addGeometryKind(G.椅子, "edge", 1, pos), /step is over/, "addGeometryKind");
    throws(() => repoint(wp, s, new Map([[G.木头, D(1)]])), /step is over/, "repoint");
    wp.setLocked(true);
    const t = wp.begin({ name: "locked" });
    throws(() => t.copyAsset(G.椅子, D(1)), undefined, "locked copyAsset"); throws(() => t.addGeometryKind(G.椅子, "edge", 1, pos), undefined, "locked addGeometryKind");
    t.cancel(); wp.setLocked(false);
    eq(sameFiles(await save(wp), before), null);
  });

  // 拼出口岸：只用一步上的动词，在测试里拼
  const typed = (t: string, xs: ArrayLike<number>, n: number) => { const a = Array.from({ length: n }, (_, i) => xs[i]); return t === "f64" ? Float64Array.from(a) : t === "i32" ? Int32Array.from(a) : Uint8Array.from(a); };
  function bringIn(from: Workpiece, s: Step, g: string): void {
    const a = from.asset(g)!;
    const props: Record<string, Json> = {};
    for (const n of a.propertyNames()) props[n] = a.property(n)!;
    s.addAsset(a.type, g, props);
    if (a.geometry) for (const k of a.geometry.kinds()) {
      const geo = a.geometry, rows = geo.rows(k);
      s.addGeometryKind(g, k, rows, geo.columns(k).map((c) => ({ info: { name: c.name, type: c.type, ...(c.width !== 1 ? { width: c.width } : {}), ...(c.optional ? { optional: true } : {}), ...(c.note !== null && c.note !== undefined ? { note: c.note } : {}) }, data: typed(c.type, geo.column(k, c.name), rows * c.width), ...(c.optional ? { has: typed("u8", geo.has(k, c.name)!, rows) } : {}) })));
    }
    if (a.geometry && a.geometry.note && typeof a.geometry.note === "object" && Object.keys(a.geometry.note).length) s.setNote(g, "geometry", a.geometry.note);
    if (a.blob) s.setBlob(g, { format: a.blob.format, bytes: a.blob.bytes.slice() });
    if (a.parts !== "unreadable") for (let i = 0; i < a.parts.length; i++) {
      const r = a.parts[i], pv = from.parts;
      const v3 = (c: "position" | "scale", h: "position" | "scale") => pv.has(h)[r] ? [0, 1, 2].map((j) => pv.column(c)[r * 3 + j]) as [number, number, number] : undefined;
      const transform = { ...(v3("position", "position") ? { position: v3("position", "position") } : {}), ...(pv.has("rotation")[r] ? { rotation: { axis: [0, 1, 2].map((j) => pv.column("rotation_axis")[r * 3 + j]) as [number, number, number], angle: pv.column("rotation_angle")[r] } } : {}), ...(v3("scale", "scale") ? { scale: v3("scale", "scale") } : {}) };
      const override: Record<string, Json> = {}, extra: Record<string, Json> = {};
      for (const n of pv.overrideNames(r)) override[n] = pv.override(r, n)!;
      for (const n of pv.extraNames(r)) extra[n] = pv.extra(r, n)!;
      const part = { guid: pv.guid(r), of: pv.of(r), ...(Object.keys(transform).length ? { transform } : {}), override, extra };
      // 第三刀第四节：读不懂的 transform 是 override 里普通的键，addPart 收（这一行三样都没写）
      s.addPart(g, part);
    }
  }
  const strip = (files: ReadonlyMap<string, Uint8Array>, k: string) => { const o = JSON.parse(dec.decode(files.get(k)!)); delete o._etag; delete o._timestamp; return o; };
  function emptyWp(): Workpiece { return open(new Map([["manifest.json", enc.encode(RAW[0][1])]]), [], { sources: sources(), devChecks: true }); }

  it("14 拼出口岸：带进来、更新、变成自己的，各自做完、撤销、重做都对得上；更新之后指着它的照样接着", async () => {
    const theirs = openEx(), theirFiles = await save(theirs);
    // 带进来：房子和它用到的全部（找得到的）
    const mine = emptyWp(), empty = await save(mine);
    const take = [G.房子, ...[...theirs.refs.uses(G.房子)].filter((g) => theirs.asset(g))];
    eq(take.length, 5, "房子 + 椅子 木头 红漆 木纹");
    edit(mine, "bring in", (s) => { for (const g of take) bringIn(theirs, s, g); });
    const brought = await save(mine);
    for (const k of theirFiles.keys()) {
      if (k === "manifest.json" || !take.some((g) => k.includes(g))) continue;
      if (k.endsWith(".json")) {
        const a = strip(brought, k), b = strip(theirFiles, k);
        // 第三刀第七节第 4 条：「怪」的 transform 连 pivot 都在、在原来的位置，note 在——整份一样（键的先后也比：JSON 文字比）
        eq(JSON.stringify(a), JSON.stringify(b), k);
      } else eq(same(brought.get(k), theirFiles.get(k)), true, k);
    }
    eq(sorted(graphOf(mine, take)), sorted(graphOf(theirs, take)), "same edges");
    mine.undo(); eq(sameFiles(await save(mine), empty), null, "undo bring in");
    mine.redo(); eq(sameFiles(await save(mine), brought), null, "redo bring in");

    // 更新：同一步里把木头拿掉、用同一个 GUID 加一个不一样的
    const wp = openEx(), before = await save(wp);
    edit(wp, "update", (s) => { s.removeAsset(G.木头); s.addAsset("materials", G.木头, { name: "新木头", color: [0.5, 0.5, 0.5] }); });
    eq(wp.asset(G.木头)!.property("name"), "新木头");
    eq(wp.refs.to(G.木头).map((e) => e.from).sort(), [G.椅子, G.红漆].sort(), "who pointed at it still does");
    eq(wp.refs.from(G.木头), [], "the new one points at nothing");
    checkGraph(wp, "after update");
    const updated = await save(wp);
    wp.undo(); eq(sameFiles(await save(wp), before), null, "undo update"); checkGraph(wp, "undo update");
    wp.redo(); eq(sameFiles(await save(wp), updated), null, "redo update");

    // 变成自己的：duplicate 到新 GUID、repoint、拿掉旧的
    const N = "00000000-0000-4000-8000-0000000001ee";
    const wp2 = openEx(), before2 = await save(wp2);
    edit(wp2, "own", (s) => { duplicate(wp2, s, new Map([[G.木头, N]])); repoint(wp2, s, new Map([[G.木头, N]])); s.removeAsset(G.木头); });
    eq(wp2.asset(G.木头), undefined);
    eq(wp2.refs.to(G.木头), []);
    eq(wp2.refs.to(N).map((e) => e.from).sort(), [G.椅子, G.红漆].sort());
    eq(wp2.asset(N)!.property("自定义"), theirs.asset(G.木头)!.property("自定义"), "content copied as is (it points at 红漆, not at itself)");
    checkGraph(wp2, "own");
    const owned = await save(wp2);
    wp2.undo(); eq(sameFiles(await save(wp2), before2), null, "undo own");
    wp2.redo(); eq(sameFiles(await save(wp2), owned), null, "redo own");
  });

  // ───────────── 第三刀（ai-docs/20261120-knife3-fixup-workorder.md 第七节；edited 2026-11-20 by Claude Opus 5.5） ─────────────
  const K3 = (i: number): string => `00000000-0000-4000-a000-${String(i).padStart(12, "0")}`;
  const orderOf = (wp: Workpiece, g: string = G.房子): string[] => Array.from(wp.parts.rowsOf(g), (r) => wp.parts.guid(r));
  async function savedOrder(wp: Workpiece, g: string = G.房子): Promise<string[]> { return orderOf(open(await save(wp), [], { sources: sources() }), g); }

  it("第三刀 1 先后：加三个、挪到中间、删一个；每一下之后退回、取消、撤销、重做，先后都和存出来再读进来一样", async () => {
    const wp = openEx();
    const ops: [string, (s: Step) => void][] = [
      ["add1", (s) => s.addPart(G.房子, { guid: K3(1), of: G.椅子 })],
      ["add2", (s) => s.addPart(G.房子, { guid: K3(2), of: G.椅子 }, G.左)],
      ["add3", (s) => s.addPart(G.房子, { guid: K3(3), of: G.木头 })],
      ["mid", (s) => s.movePart(G.房子, K3(3), G.房子, G.右)],
      ["del", (s) => s.removePart(G.房子, K3(1))],
    ];
    for (const [n, op] of ops) {
      const before = orderOf(wp);
      eq(before, await savedOrder(wp), `${n} before`);
      const s = wp.begin({ name: n });
      op(s); s.rewind(); eq(orderOf(wp), before, `${n} rewind`);
      op(s); s.cancel(); eq(orderOf(wp), before, `${n} cancel`);
      edit(wp, n, op);
      const after = orderOf(wp);
      eq(after, await savedOrder(wp), `${n} commit`);
      wp.undo(); eq(orderOf(wp), before, `${n} undo`); eq(before, await savedOrder(wp), `${n} undo saved`);
      wp.redo(); eq(orderOf(wp), after, `${n} redo`); eq(after, await savedOrder(wp), `${n} redo saved`);
    }
    eq(orderOf(wp), [K3(2), G.左, K3(3), G.右, G.丢, G.怪]);
  });

  it("第三刀 2 引用的账：改摆的是谁、改普通数据里的引用、挪到另一个 asset、删一个 asset、抄一个 asset；落定、取消、退回、撤销、重做、一步开着时各比一次", () => {
    const wp = openEx();
    const N = K3(9), DESK = K3(10);
    edit(wp, "desk", (s) => s.addAsset("definitions", DESK, { name: "桌子" }));   // 柜子的 parts 认不出，挪不进去，另起一个
    const ops: [string, (s: Step) => void][] = [
      ["of", (s) => s.setPartOf(G.房子, G.左, G.木头)],
      ["override", (s) => s.setPartOverride(G.房子, G.右, "提到", [{ ref: G.红漆 }, { ref: G.红漆 }])],
      ["move", (s) => s.movePart(G.房子, G.右, DESK)],
      ["remove asset", (s) => s.removeAsset(G.椅子)],
      ["copy", (s) => s.copyAsset(G.房子, N)],
    ];
    checkGraph(wp, "open");
    for (const [n, op] of ops) {
      const s = wp.begin({ name: n });
      op(s); checkGraph(wp, `${n} open step`);
      s.rewind(); checkGraph(wp, `${n} rewind`);
      op(s); checkGraph(wp, `${n} open again`);
      s.cancel(); checkGraph(wp, `${n} cancel`);
      edit(wp, n, op); checkGraph(wp, `${n} commit`);
      wp.undo(); checkGraph(wp, `${n} undo`);
      wp.redo(); checkGraph(wp, `${n} redo`);
    }
  });

  it("第三刀 12 句柄：加一个摆着不存在的部件再删掉，句柄没有了；撤销，又有", () => {
    // 例子里「丢」已经摆着「不存在」，这里换一个文件里没有的 GUID（见施工记录）
    const NONE = K3(77);
    const wp = openEx();
    eq(wp.parts.handle(NONE), undefined, "not there at open");
    edit(wp, "add", (s) => s.addPart(G.房子, { guid: K3(1), of: NONE }));
    assert(wp.parts.handle(NONE) !== undefined, "there after add");
    edit(wp, "remove", (s) => s.removePart(G.房子, K3(1)));
    eq(wp.parts.handle(NONE), undefined, "gone after remove");
    eq(wp.parts.handle(K3(1)), undefined, "the part guid gone too");
    wp.undo();
    assert(wp.parts.handle(NONE) !== undefined, "back after undo");
    wp.redo();
    eq(wp.parts.handle(NONE), undefined, "gone after redo");
    edit(wp, "of", (s) => s.setPartOf(G.房子, G.丢, G.椅子));
    eq(wp.parts.handle(G.不存在), undefined, "setPartOf drops the old one");
    wp.undo();
    assert(wp.parts.handle(G.不存在) !== undefined, "and undo brings it back");
  });

  it("第三刀 11 检查的入口：场景那条递了才查；border 的规矩只在边境被叫、拿到的 fresh 对；圈见第 7 条", () => {
    const house = sub(W + "definitions/<房子>/properties.json");
    const b12 = example(); b12.set(sub(W + "definitions/<房子>/geometry.safetensors"), chairGeometry());
    assert(inspect(b12, OPTS([SCENE])).ambiguous.some((p) => p.at.includes(G.房子)), "坏十二 with the scene rule: ambiguous");
    throws(() => openEx(b12, [], [SCENE]), /cannot open/, "坏十二 with the rule");
    eq(inspect(b12, OPTS([])), { ambiguous: [], droppable: [] }, "坏十二 without the rule");
    assert(openEx(b12, [], []).asset(G.房子)!.geometry, "坏十二 opens without the rule");
    assert(example().has(house));
    const pos = [{ info: { name: "position", type: "f64" as const, width: 3 }, data: Float64Array.of(0, 0, 0) }];
    { const wp = openEx(); const s = wp.begin({ name: "g" }); s.addGeometryKind(G.房子, "point", 1, pos); throws(() => s.commit(), /scene-no-geometry/, "commit with the rule"); s.cancel(); }
    { const wp = openEx(example(), [], []); edit(wp, "g", (s) => s.addGeometryKind(G.房子, "point", 1, pos)); assert(wp.asset(G.房子)!.geometry, "commit without the rule"); }
    // 一条标着 border 的假规矩：数自己被叫了几次、拿到了谁
    const calls: { fresh: string[]; edited: boolean }[] = [];
    const spy: Rule = { name: "spy", level: "border", check(_v, sc) { calls.push({ fresh: [...sc.fresh].sort(), edited: sc.edited !== null }); return []; } };
    const all = [...openEx().assets()].map((a) => a.guid).sort();
    const wp = open(example(), [], { sources: sources(), rules: [spy] });
    eq(calls, [{ fresh: all, edited: false }], "open: called once with everything");
    calls.length = 0;
    edit(wp, "edit", (s) => s.setProperty(G.木头, "x", 1));
    eq(calls, [], "editing what is there: not called");
    const N = K3(20);
    edit(wp, "new", (s) => { s.addAsset("definitions", N, { name: "新" }); s.setProperty(G.木头, "x", 2); });
    eq(calls, [{ fresh: [N], edited: false }], "a new asset: called with only the new one");
    calls.length = 0;
    wp.undo(); wp.redo();
    eq(calls, [], "undo / redo: not called");
    { const s = wp.begin({ name: "open step" }); s.setProperty(G.木头, "x", 3); wp.refs.from(G.木头); s.cancel(); }
    eq(calls, [], "in the middle of a step: not called");
    const wd = open(example(), [], { sources: sources(), devChecks: true, rules: [spy] });
    calls.length = 0;
    edit(wd, "edit", (s) => s.setProperty(G.木头, "x", 1));
    eq(calls, [{ fresh: [G.木头], edited: false }], "devChecks: editing what is there is checked like a border");
  });

  it("第三刀 5 parts 只归一边：认不出的值是普通 property；有部件、认得出的值（含 []）被拒；拿掉之后能加部件", () => {
    const wp = openEx();
    const cab = wp.asset(G.柜子)!.property("parts")!;
    const D1 = K3(31), D2 = K3(32);
    edit(wp, "defs", (s) => { s.addAsset("definitions", D1, { name: "甲" }); s.addAsset("definitions", D2, { name: "乙" }); });
    edit(wp, "set", (s) => s.setProperty(D1, "parts", cab));
    eq(wp.asset(D1)!.parts, "unreadable");
    { const s = wp.begin({ name: "x" }); throws(() => s.addPart(D1, { guid: K3(1), of: G.椅子 }), /cannot read/, "addPart refused"); s.cancel(); }
    edit(wp, "drop", (s) => s.setProperty(D1, "parts", undefined));
    edit(wp, "add", (s) => s.addPart(D1, { guid: K3(1), of: G.椅子 }));
    { const s = wp.begin({ name: "x" }); throws(() => s.setProperty(D1, "parts", cab), /has parts/, "has parts: refused"); throws(() => s.setProperty(G.房子, "parts", "x"), /has parts/, "房子 too"); s.cancel(); }
    { const s = wp.begin({ name: "x" }); throws(() => s.setProperty(D2, "parts", []), /readable/, "[] refused"); throws(() => s.setProperty(D2, "parts", [{ guid: K3(2), of: { ref: G.椅子 } }]), /readable/, "readable refused"); s.cancel(); }
    { const s = wp.begin({ name: "x" }); throws(() => s.addAsset("definitions", K3(33), { parts: [] }), /parts/, "addAsset [] refused"); s.addAsset("definitions", K3(34), { parts: cab }); s.commit(); }
    eq(wp.asset(K3(34))!.parts, "unreadable");
  });

  it("第三刀 6 transform 只归一边：认不出的经 setPartOverride 收；那一行 setPartCells 拒；拿掉之后收；写着的时候再设认不出的拒；认得出的拒", () => {
    const wp = openEx();
    edit(wp, "add", (s) => s.addPart(G.房子, { guid: K3(1), of: G.椅子 }));
    const r = wp.parts.rowOf(G.房子, K3(1))!;
    edit(wp, "odd", (s) => s.setPartOverride(G.房子, K3(1), "transform", { pivot: [1, 0, 0] }));
    eq(wp.parts.override(r, "transform"), { pivot: [1, 0, 0] });
    { const s = wp.begin({ name: "x" }); throws(() => s.setPartCells("position", [r], [1, 2, 3]), /cannot read/, "cells refused"); s.cancel(); }
    edit(wp, "drop", (s) => s.setPartOverride(G.房子, K3(1), "transform", undefined));
    edit(wp, "cells", (s) => s.setPartCells("position", [r], [1, 2, 3]));
    { const s = wp.begin({ name: "x" }); throws(() => s.setPartOverride(G.房子, K3(1), "transform", { pivot: [0, 0, 1] }), /cells written/, "written: refused"); s.cancel(); }
    { const s = wp.begin({ name: "x" }); throws(() => s.setPartOverride(G.房子, K3(1), "transform", { position: [0, 0, 1] }), /readable/, "readable refused"); s.cancel(); }
  });

  it("第三刀 7 setPartExtra：设、改、拿掉；先后不乱；撤销回去；写出文件在那一项里", async () => {
    const wp = openEx();
    const r = wp.parts.rowOf(G.房子, G.怪)!;
    const before = await save(wp);
    eq(wp.parts.extraNames(r), ["note"]);
    edit(wp, "a", (s) => s.setPartExtra(G.房子, G.怪, "tag", 1));
    edit(wp, "b", (s) => s.setPartExtra(G.房子, G.怪, "note", "改了"));
    eq(wp.parts.extraNames(r), ["note", "tag"]); eq(wp.parts.extra(r, "note"), "改了");
    const house = JSON.parse(dec.decode((await save(wp)).get(sub(W + "definitions/<房子>/properties.json"))!));
    eq(Object.keys(house.parts[3]).slice(-2), ["note", "tag"]); eq(house.parts[3].tag, 1);
    edit(wp, "c", (s) => s.setPartExtra(G.房子, G.怪, "tag", undefined));
    eq(wp.parts.extraNames(r), ["note"]);
    { const s = wp.begin({ name: "x" }); for (const n of ["guid", "of", "override"]) throws(() => s.setPartExtra(G.房子, G.怪, n, 1), /not an extra key/, n); s.cancel(); }
    wp.undo(); wp.undo(); wp.undo();
    eq(sameFiles(await save(wp), before), null, "undone");
  });

  it("第三刀 9 没有部件不写：删光存盘没有 parts 键；手写的 [] 读进来再存也没有；撤销之后又有", async () => {
    const wp = openEx();
    const hk = sub(W + "definitions/<房子>/properties.json");
    edit(wp, "clear", (s) => { for (const p of [G.左, G.右, G.丢, G.怪]) s.removePart(G.房子, p); });
    eq("parts" in JSON.parse(dec.decode((await save(wp)).get(hk)!)), false, "no parts key");
    wp.undo();
    eq(JSON.parse(dec.decode((await save(wp)).get(hk)!)).parts.length, 4, "undo: back");
    const m = example(); const t = dec.decode(m.get(hk)!);
    const o = JSON.parse(t); o.parts = []; m.set(hk, enc.encode(JSON.stringify(o)));
    const w2 = openEx(m);
    eq(w2.asset(G.房子)!.parts.length, 0);
    eq("parts" in JSON.parse(dec.decode((await save(w2)).get(hk)!)), false, "[] read, saved without");
  });

  it("第三刀 10 最后一列：删掉椅子 corner 的每一列，corner 就没有了；存出来再读进来一样；撤销回来", async () => {
    const wp = openEx();
    const cols = wp.asset(G.椅子)!.geometry!.columns("corner").map((c) => c.name);
    edit(wp, "rm", (s) => { for (const c of cols) s.removeColumn(G.椅子, "corner", c); });
    eq(wp.asset(G.椅子)!.geometry!.kinds().includes("corner"), false, "gone");
    const saved = await save(wp);
    const w2 = open(saved, [], { sources: sources() });
    eq(w2.asset(G.椅子)!.geometry!.kinds(), wp.asset(G.椅子)!.geometry!.kinds(), "reloaded");
    eq(sameFiles(await save(w2), saved), null, "same files");
    wp.undo();
    eq(wp.asset(G.椅子)!.geometry!.kinds().includes("corner"), true, "undo: back");
  });

  // ───────────── 第三刀之二（ai-docs/20261120-knife3b-fixup-workorder.md 第七节）；created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第三刀之二） ─────────────
  const refsOf = (c: Changes | null, from: string, to: string, kind: string) => (c?.refs ?? []).filter((r) => r.from === from && r.to === to && r.kind === kind);
  /** 落定被拒，交出 problems；这一步还开着。 */
  function problemsOf(wp: Workpiece, s: Step): { rule: string; guid: string }[] {
    try { s.commit(); } catch (e) { assert(wp.openChanges() !== null, "still open"); return [...((e as { problems?: { rule: string; guid: string }[] }).problems ?? [])]; }
    throw new Error("expected the commit to be refused");
  }

  it("第三刀之二 1 引用的变动合并：加三个一条净 3；加两个删一个净 1；加一个删一个没有；一个 property 提到同一个 GUID 两次一条净 2", () => {
    const wp = openEx();
    const three = edit(wp, "three", (s) => { for (const i of [1, 2, 3]) s.addPart(G.房子, { guid: K3(100 + i), of: G.椅子 }); });
    eq(refsOf(three, G.房子, G.椅子, "place").map((r) => r.delta), [3], "three: one entry, net 3");
    for (const r of three.refs) assert(Number.isInteger(r.delta) && r.delta !== 0, "deltas are non-zero integers");
    eq(new Set(three.refs.map((r) => `${r.from} ${r.to} ${r.kind}`)).size, three.refs.length, "at most one entry per (from, to, kind)");
    {
      const s = wp.begin({ name: "two minus one" });
      s.addPart(G.房子, { guid: K3(104), of: G.椅子 }); s.addPart(G.房子, { guid: K3(105), of: G.椅子 }); s.removePart(G.房子, K3(104));
      eq(refsOf(wp.openChanges(), G.房子, G.椅子, "place").map((r) => r.delta), [1], "open: net 1");
      eq(refsOf(s.commit(), G.房子, G.椅子, "place").map((r) => r.delta), [1], "commit: net 1");
    }
    const zero = edit(wp, "plus one minus one", (s) => { s.addPart(G.房子, { guid: K3(106), of: G.椅子 }); s.removePart(G.房子, K3(106)); });
    eq(refsOf(zero, G.房子, G.椅子, "place").length, 0, "net 0: no entry");
    const twice = edit(wp, "twice", (s) => s.setProperty(G.椅子, "配色", [{ ref: G.红漆 }, { 再一次: { ref: G.红漆 } }]));
    eq(refsOf(twice, G.椅子, G.红漆, "mention").map((r) => r.delta), [2], "mention twice: net 2");
    eq(refsOf(wp.undo(), G.椅子, G.红漆, "mention").map((r) => r.delta), [-2], "undo: net -2");
  });

  it("第三刀之二 3 查圈：原来就摆着的再多摆不拒；造了圈再拆不拒；两个出发点各报一条；一个出发点两条绕回来的新边只报一条", () => {
    const wp = openEx();
    edit(wp, "one more chair", (s) => s.addPart(G.房子, { guid: K3(110), of: G.椅子 }));
    edit(wp, "loop then undone", (s) => { s.addPart(G.椅子, { guid: K3(111), of: G.房子 }); s.removePart(G.椅子, K3(111)); });
    const [A, B, C, E, X, Y, Z] = [201, 202, 203, 204, 205, 206, 207].map(K3);
    edit(wp, "chains", (s) => {
      for (const g of [A, B, C, E, X, Y, Z]) s.addAsset("definitions", g, {});
      s.addPart(A, { guid: K3(301), of: B }); s.addPart(C, { guid: K3(302), of: E });
      s.addPart(Y, { guid: K3(303), of: X }); s.addPart(Z, { guid: K3(304), of: X });
    });
    {
      const s = wp.begin({ name: "two origins" });
      s.addPart(B, { guid: K3(305), of: A }); s.addPart(E, { guid: K3(306), of: C });
      const ps = problemsOf(wp, s).filter((p) => p.rule === "place-loop");
      eq(ps.map((p) => p.guid).sort(), [B, E].sort(), "one problem per origin");
      s.cancel();
    }
    {
      const s = wp.begin({ name: "one origin two edges" });
      s.addPart(X, { guid: K3(307), of: Y }); s.addPart(X, { guid: K3(308), of: Z });
      const ps = problemsOf(wp, s).filter((p) => p.rule === "place-loop");
      eq(ps.map((p) => p.guid), [X], "reported once");
      s.removePart(X, K3(307)); s.removePart(X, K3(308));
      s.commit();
    }
    {
      // 原来就有的边多摆一次（次数 ≠ delta）不看；新的那条照样看
      const s = wp.begin({ name: "old edge plus new loop" });
      s.addPart(A, { guid: K3(309), of: B });
      s.addPart(E, { guid: K3(310), of: C });
      eq(problemsOf(wp, s).filter((p) => p.rule === "place-loop").map((p) => p.guid), [E], "only the new edge");
      s.removePart(E, K3(310)); s.commit();
    }
  });

  it("第三刀之二 4 规矩看同一个时刻：check 里取两次 view.refs 是同一个对象；读到的 from 已经含这一步的变动", () => {
    const seen: { same: boolean; chairs: number }[] = [];
    const PROBE: Rule = {
      name: "probe", level: "edit",
      check(view) {
        const a = view.refs, b = view.refs;
        seen.push({ same: a === b, chairs: a.from(G.房子).find((e) => e.to === G.椅子 && e.kind === "place")?.count ?? 0 });
        return [];
      },
    };
    const wp = openEx(example(), [], [SCENE, PROBE]);
    seen.length = 0;
    edit(wp, "one more", (s) => s.addPart(G.房子, { guid: K3(120), of: G.椅子 }));
    eq(seen, [{ same: true, chairs: 4 }], "same object; sees this step");
    edit(wp, "two fewer", (s) => { s.removePart(G.房子, K3(120)); s.removePart(G.房子, G.左); });
    eq(seen[1], { same: true, chairs: 2 }, "sees the removals");
  });

  it("第三刀之二 6 句柄：一个定义被摆两次；删一个句柄还在、再删一个没有了；撤销两次都回来", () => {
    const wp = openEx(), Q = K3(130);
    edit(wp, "q", (s) => { s.addAsset("definitions", Q, {}); s.addPart(G.房子, { guid: K3(131), of: Q }); s.addPart(G.房子, { guid: K3(132), of: Q }); });
    const h = wp.parts.handle(Q);
    assert(h !== undefined, "placed twice: has a handle");
    edit(wp, "one", (s) => s.removePart(G.房子, K3(131)));
    eq(wp.parts.handle(Q), h, "one left: same handle");
    edit(wp, "two", (s) => s.removePart(G.房子, K3(132)));
    eq(wp.parts.handle(Q), undefined, "none left: gone");
    wp.undo(); assert(wp.parts.handle(Q) !== undefined, "undo: back");
    eq(wp.parts.placedBy(Q).length, 1, "undo: placed once");
    wp.undo(); eq(wp.parts.placedBy(Q).length, 2, "undo twice: placed twice");
  });

  it("第三刀之二 7 rowOf 两条路：owner 部件多、GUID 只此一份；GUID 在很多抄出来的 asset 里、owner 只有一两个；都找到自己那一行，没有的答 undefined", () => {
    const wp = openEx(), S = K3(140), many = Array.from({ length: 40 }, (_, i) => K3(400 + i));
    edit(wp, "long list", (s) => { for (let i = 0; i < 50; i++) s.addPart(G.房子, { guid: K3(150 + i), of: G.椅子 }); s.addAsset("definitions", S, {}); s.addPart(S, { guid: G.左, of: G.木头 }); s.addPart(S, { guid: K3(149), of: G.椅子 }); });
    edit(wp, "copies", (s) => { for (const g of many) s.copyAsset(S, g); });
    const truth = (owner: string, part: string): number | undefined => Array.from(wp.parts.rowsOf(owner)).find((r) => wp.parts.guid(r) === part);
    for (const part of [K3(150), K3(175), K3(199), G.左, G.怪]) { const r = wp.parts.rowOf(G.房子, part); assert(r !== undefined, `房子 ${part}`); eq(r, truth(G.房子, part), `房子 ${part}`); }
    for (const owner of [S, ...many]) for (const part of [G.左, K3(149)]) { const r = wp.parts.rowOf(owner, part); assert(r !== undefined, `${owner} ${part}`); eq(r, truth(owner, part), `${owner} ${part}`); eq(wp.parts.owner(r!), owner, "its own row"); }
    eq(wp.parts.rowOf(G.房子, K3(999)), undefined, "no such part");
    eq(wp.parts.rowOf(many[3], K3(150)), undefined, "a part of another owner");
    eq(wp.parts.rowOf(K3(998), G.左), undefined, "no such owner");
    eq(wp.parts.rowOf(G.房子, G.椅子), undefined, "a definition, not a part");
  });
  // 第三刀之二第七节第 9 条（Claude Opus 5.5，2026-11-20）：property 的值进门抄一次、冻住，之后共用；比的时候先看是不是同一个。
  it("第三刀之二 9 property 共用：改一个不动别的项；进来的值抄过、冻住；写回一样的内容不算变", () => {
    const wp = openEx();
    const P = wp.asset(G.椅子)!.property("价格"), S = wp.asset(G.椅子)!.property("material_slots");
    assert(P !== undefined && S !== undefined && Object.isFrozen(P) && Object.isFrozen(S), "frozen on open");
    const c1 = edit(wp, "rename", (s) => s.setProperty(G.椅子, "name", "新椅子"));
    assert(wp.asset(G.椅子)!.property("价格") === P && wp.asset(G.椅子)!.property("material_slots") === S, "other entries are the same objects");
    eq(c1.changed.get(G.椅子)!.properties, ["name"]); eq(c1.refs, [], "no ref entries for a name change");
    const x = { a: [1] };
    edit(wp, "x", (s) => s.setProperty(G.椅子, "x", x));
    x.a.push(2);
    const got = wp.asset(G.椅子)!.property("x") as { a: number[] };
    eq(got, { a: [1] }, "copied on the way in"); assert(Object.isFrozen(got) && Object.isFrozen(got.a), "frozen on the way in");
    edit(wp, "x again", (s) => s.setProperty(G.椅子, "x", { a: [1] }));
    assert(wp.asset(G.椅子)!.property("价格") === P, "still shared after another write");
    edit(wp, "copy", (s) => s.copyAsset(G.椅子, "00000000-0000-4000-8000-0000000002c1"));
    assert(wp.asset("00000000-0000-4000-8000-0000000002c1")!.property("价格") === P, "the copy shares it too");
    const c3 = edit(wp, "same content", (s) => s.setProperty(G.椅子, "价格", { "元": 199 }));
    assert(!c3.changed.has(G.椅子), "same content written back = not changed");
    wp.undo(); wp.undo(); wp.undo();
    assert(wp.asset(G.椅子)!.property("价格") === P, "undo brings the same object back");
  });
  // 第四刀第七节第 1 条（Claude Opus 5.5，2026-11-20）：查圈分两种时候之后加的三条。
  it("第四刀 1 查圈：一百个新定义各摆着东西不拒；带进来的一批里有圈拒；已有的甲新摆新来的乙、乙摆着甲拒", () => {
    const wp = openEx();
    const N = (i: number) => `00000000-0000-4000-8000-0000000${(0x10000 + i).toString(16).padStart(5, "0")}`;
    edit(wp, "hundred", (s) => {
      for (let i = 0; i < 100; i++) s.addAsset("definitions", N(i), {});
      for (let i = 0; i < 100; i++) { s.addPart(N(i), { guid: N(1000 + i), of: G.椅子 }); if (i) s.addPart(N(i), { guid: N(2000 + i), of: N(i - 1) }); }
    });
    {
      const s = wp.begin({ name: "batch with a loop" });
      for (let i = 0; i < 5; i++) s.addAsset("definitions", N(300 + i), {});
      for (let i = 0; i < 5; i++) s.addPart(N(300 + i), { guid: N(3100 + i), of: N(300 + ((i + 1) % 5)) });
      const ps = problemsOf(wp, s).filter((p) => p.rule === "place-loop");
      eq(ps.length, 1, "one loop, reported once");
      assert([0, 1, 2, 3, 4].map((i) => N(300 + i)).includes(ps[0].guid), "the reported one is on the loop");
      s.cancel();
    }
    {
      const s = wp.begin({ name: "old places new, new places old" });
      s.addAsset("definitions", N(400), {});
      s.addPart(N(400), { guid: N(4100), of: G.房子 });
      s.addPart(G.房子, { guid: N(4101), of: N(400) });
      const ps = problemsOf(wp, s).filter((p) => p.rule === "place-loop");
      eq(ps.length, 1, "refused once");
      assert([N(400), G.房子].includes(ps[0].guid), "on the loop");
      s.cancel();
    }
  });
});
