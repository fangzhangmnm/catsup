// test/workpiece-knife2.test.ts —— 第二刀（上报和听、部件、依赖图）：施工单 ai-docs/20261120-knife2-workorder.md 第八节，每条写成去攻的测试。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）。只用施工单签名里的面。例子文件照抄第七节（椅子那个 JSON 的怪写法原样，第二、三行开头是 TAB）。
import { describe, it, eq as eq0, assert } from "./runner.mjs";
import { writeSafetensors, readSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { encode, follow, freeze, inspect, open, type Changes, type Listener, type Step, type Workpiece } from "../lib/workpiece/index.ts";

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
    ["face.material_slot.has", { dtype: "U8", shape: [1], data: Uint8Array.from([1]) }],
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
const openEx = (files = example(), drop: string[] = []): Workpiece => open(files, drop, { sources: sources(), devChecks: true });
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
  };
  return self;
}
const sameBox = (a: Box, b: Box): boolean => JSON.stringify(a) === JSON.stringify(b);

describe("第二刀 上报和听、部件、依赖图", () => {
  it("3a 几何案例·改单个点：清单里椅子的 point 只有这一行、只有 position；别的 asset 不在；三次之后 check 都过", () => {
    const wp = openEx();
    const f = follow(wp, boxListener(wp, G.椅子), sameBox);
    f.check();
    const got: Changes[] = [];
    wp.onChanges((c) => got.push(c));
    edit(wp, "move one", (s) => s.setCells(G.椅子, "point", "position", [1], [5, 0, 0]));
    const c = got.at(-1)!;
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
    eq(inspect(b13).droppable.map((p) => p.at), [W + "materials/WOOD2/"]);
    eq(inspect(b14).droppable.map((p) => p.at), [sub(W + "materials/<木头>/")]);
    eq(inspect(b15).droppable.map((p) => p.at), [sub(W + "definitions/<椅子>/")]);
    for (const m of [b13, b14, b15]) { const r = inspect(m); eq(r.ambiguous, []); const w = openEx(m, r.droppable.map((p) => p.at)); assert(w.asset(G.房子), "opens with the drop"); }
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
});
