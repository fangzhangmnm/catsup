// test/asset-scene-source.test.ts —— 大刀第十一刀：显示接到新的线上（施工单 ai-docs/20261121-big-knife-workorder.md「第十一刀」）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十一刀第 2 段）：测试第 2、3、5、6、7、8 条；第 4 条（随机走三个假引擎）第 3 段加在后面。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 3 段）：显示改成收部件图、听 onSettled；接线照 ref-walk-kit.ts 的先后
//   （工件〔规矩拿部件图〕→ 装 → attach 两张图 → 显示）。第十七刀只改标题和注释（edited 2026-11-24）。
// 只经公开面：asset 那一层的出口、走法的出口、显示文件夹的两个文件（上游那一头、显示几何）、对账用的假引擎、引擎的接口。样本全是这里手写的新的。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { type AssetDoc, AssetWorkpiece, type AssetReader, type AssetWriter, type Guid } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { partRules, registerPartCommands, walk } from "../lib/expansion/index.ts";
import { CommandRegistry } from "../lib/command-registry/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { SourceMirror } from "../src/workpiece-view/mirror.ts";
import { displayGeometry } from "../src/workpiece-view/display-geometry.ts";
import { meshTablesOf as tablesOf } from "../lib/mesh/index.ts";   // 大刀第二十七刀甲：拼读表的那一样搬进 lib/mesh
import type { PoolGeometry, SceneDelta } from "../src/minccino/contract/scene-source.ts";
import { commands as kitCommands, gid } from "./asset-workpiece-kit.ts";
import { graphs } from "./ref-walk-kit.ts";
import { doCall, previewFrame } from "./gesture-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
/** 部件的 guid（和 asset 的 gid 分开一段）。 */
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
/** gid(n) / P(n) → n（报错和比对用）。 */
const no = (g: Guid): number => parseInt(g.slice(-12), 16);
type Doc = { [k: string]: Json };
const item = (p: number, asset: number, override?: Doc): Doc => ({ guid: P(p), asset: { ref: gid(asset) }, ...(override ? { override } : {}) });
const at = (x: number, y = 0, z = 0): Doc => ({ position: [x, y, z] });

// ───── 夹具

/** 方块的四张表：点是整数微米（um = 边长），面朝外，边 = 面上的十二条。 */
const CUBE_FACES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
function cubeTables(um = 1_000_000): [string, number, U.ColumnInit[]][] {
  const pos: number[] = [];
  for (let i = 0; i < 8; i++) pos.push((i & 1) * um, ((i >> 1) & 1) * um, ((i >> 2) & 1) * um);
  const corners = CUBE_FACES.flat();
  // 大刀第二十七刀甲：面和角之间只用行号——角属于哪张面、下一个角是谁、面的第一个角（face.corner_end 退役）
  const cFace: number[] = [], cNext: number[] = [], fFirst: number[] = [];
  { let n = 0; CUBE_FACES.forEach((ring, f) => { fFirst.push(n); for (let i = 0; i < ring.length; i++) { cFace.push(f); cNext.push(n + ((i + 1) % ring.length)); } n += ring.length; }); }
  const seen = new Set<string>(), edges: number[] = [];
  for (const f of CUBE_FACES) for (let i = 0; i < 4; i++) { const a = f[i], b = f[(i + 1) % 4], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); edges.push(a, b); } }
  return [
    ["point", 8, [{ spec: { name: "position", type: "f64", width: 3 }, data: pos }]],
    ["corner", corners.length, [{ spec: { name: "point", type: "index", of: "point", optional: true }, data: corners }, { spec: { name: "face", type: "index", of: "face", optional: true }, data: cFace }, { spec: { name: "next", type: "index", of: "corner", optional: true }, data: cNext }]],
    ["face", 6, [{ spec: { name: "corner", type: "index", of: "corner", optional: true }, data: fFirst }]],
    ["edge", 12, [{ spec: { name: "point", type: "index", of: "point", width: 2, optional: true }, data: edges }]],
  ];
}
const UNIT: Readonly<Record<string, string>> = Object.freeze({ "unit.point.position": "1e-6 m" });

/** 命令表：夹具那十几条 + 七条部件命令 + 这里的五条（造一个方块网格体、改表的说明、加 / 拿掉一列、给一列的几行每格加一个数）。 */
function table(): U.CommandTable<AssetWriter> {
  const reg = new CommandRegistry<AssetWriter>(), t = kitCommands(reg.table); registerPartCommands(reg);   // 第十八刀：部件命令经登记册
  const a = (x: unknown) => (x ?? {}) as Record<string, Json>;
  t.define("mesh", { run(w, p, x) {
    const o = a(x), g = o.guid as string;
    w.add(p, g, "definitions", { definition_type: "mesh", ...((o.props ?? {}) as Doc) });
    for (const [k, n, c] of cubeTables(typeof o.um === "number" ? o.um : undefined)) w.addTable(p, g, k, n, c);
    for (const k of Object.keys(UNIT)) w.setTableNote(p, g, k, UNIT[k]);
  } });
  t.define("note", { run(w, p, x) { const o = a(x); w.setTableNote(p, o.guid as string, o.key as string, typeof o.value === "string" ? o.value : undefined); } });
  /** 一种表整张拿掉 / 照方块那份放回来（第 3 段加：随机走里「加了一种表」要看得见）。 */
  t.define("dropTable", { run(w, p, x) { const o = a(x); w.removeTable(p, o.guid as string, o.kind as string); } });
  t.define("putTable", { run(w, p, x) { const o = a(x); const [k, n, c] = cubeTables().find(([k]) => k === o.kind)!; w.addTable(p, o.guid as string, k, n, c); } });
  t.define("addCol", { run(w, p, x) { const o = a(x); const t = w.table(o.guid as string, o.kind as string)!; t.addColumn(p, { name: o.name as string, type: "u8" }, new Array<number>(t.end).fill(0)); } });   // 第二十六刀：表里有行，加列带数据
  t.define("delCol", { run(w, p, x) { const o = a(x); w.table(o.guid as string, o.kind as string)!.removeColumn(p, o.name as string); } });
  /** 夹具的 touch 只收 f64 的列；这里经 set，什么类型都行。 */
  t.define("nudge", { run(w, p, x) {
    const o = a(x), tab = w.table(o.guid as string, o.kind as string)!, name = o.column as string, rows = o.rows as number[];
    const wd = tab.columns().find((c) => c.name === name)?.width ?? 1, col = tab.column(name), v: number[] = [];
    for (const r of rows) for (let j = 0; j < wd; j++) v.push(col[r * wd + j] + (o.add as number));
    tab.set(p, name, rows, v);
  } });
  return t;
}

/** 一份空的：三种类型（definitions、layers、materials）；rules = 装上部件的两条规矩（规矩和显示问同一张部件图）。
 *  装完 ready() = 两张图接上；显示在 ready() 之后建。 */
function world(opts: { rules?: boolean; devChecks?: boolean } = {}) {
  let n = 0;
  const gs = graphs();
  const aw = new AssetWorkpiece({
    sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` },
    types: ["definitions", "layers", "materials"], commands: table(),
    ...(opts.devChecks !== false ? { devChecks: true } : {}), ...(opts.rules ? { rules: partRules(() => gs.parts) } : {}),
  });
  const L = (g: number, d: Doc = {}) => aw.load.asset(gid(g), { _type: "definitions", _etag: null, _timestamp: null, ...d } as never);
  /** 一个方块网格体（unit 给了 = 表的说明里写这个单位）。 */
  const M = (g: number, d: Doc = {}, unit = UNIT["unit.point.position"]) => {
    L(g, { definition_type: "mesh", ...d });
    for (const [k, r, c] of cubeTables()) aw.load.table(gid(g), k, r, c);
    aw.load.tableNotes(gid(g), { "unit.point.position": unit });
  };
  const ready = () => gs.attach(aw);
  const run = (name: string, args: Json): unknown => doCall(aw.gestures, { name, args });
  return { aw, r: aw.reader, L, M, ready, run, get parts() { return gs.parts; }, get places() { return gs.places; }, graphs: gs };
}

/** 1 = 根（组），摆 2、2、3（3 的层是 20）、5；2 = 椅子（网格体）摆 4；3 = 桌子、4 = 腿、6 = 没人摆的（都是网格体）；5 = 组，摆 3。 */
function scene(opts: Parameters<typeof world>[0] & { eye?: (layer: Guid | null) => boolean } = {}) {
  const w = world(opts);
  w.L(1, { parts: [item(1, 2, { transform: at(1) }), item(2, 2, { transform: at(2) }), item(3, 3, { display: { layer: { ref: gid(20) } } }), item(5, 5, { transform: at(0, 5) })] });
  w.M(2, { parts: [item(4, 4, { transform: at(0, 0, 1) })] });
  w.M(3); w.M(4); w.M(6);
  w.L(5, { parts: [item(6, 3, { transform: at(3) })] });
  w.ready();
  const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1), opts.eye);
  return { ...w, src };
}

/** 答的两组，照号排好：{"g":[…],"p":[…]}；null = "null"。 */
const show = (d: SceneDelta | null): string => (d === null ? "null" : J({ g: d.geometry.map(no).sort((a, b) => a - b), p: d.placements.map(no).sort((a, b) => a - b) }));

const bytesOf = (a: ArrayBufferView): string => Array.from(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)).join(".");
function geoKey(g: PoolGeometry | null): string {
  if (!g) return "null";
  const part = (x: PoolGeometry["tris"]) => `${x.count}|` + Object.keys(x.attributes).sort().map((k) => `${k}:${x.attributes[k].size}:${bytesOf(x.attributes[k].array)}`).join("|");
  return `${part(g.tris)}#${g.groups.map((x) => `${x.slot},${x.start},${x.count}`).join(";")}#${part(g.lines)}`;
}
/** 假引擎手上的样子：每个池的几何和位置表（逐字节）。 */
function dump(m: SourceMirror): string {
  const keys = [...new Set([...m.geometry.keys(), ...m.placements.keys()])].sort();
  return keys.map((k) => `${no(k)} ${m.geometry.has(k) ? geoKey(m.geometry.get(k)!) : "-"} ${m.placements.has(k) ? bytesOf(m.placements.get(k)!) : "-"}`).join("\n");
}

// ───── 第 2 条：表的每一行

describe("第十一刀测试第 2 条：一次发布答什么（第 2 节那张表的每一行）", () => {
  /** 新的一份场景上做 f，问发布之前那个号以来变了什么；none = 号不该动。 */
  const row = (what: string, f: (s: ReturnType<typeof scene>) => void, want: { g: number[]; p: number[] } | "none") => it(what, () => {
    const s = scene(), r0 = s.src.revision;
    f(s);
    if (want === "none") { eq(s.src.revision, r0, `${what}：号不该动`); return; }
    eq(s.src.revision, r0 + 1, `${what}：加一号`);
    eq(show(s.src.changedSince(r0)), J(want), what);
  });
  row("整个 JSON（加一样东西）：几何 X、位置表 X 和它下面", (s) => s.run("mesh", { guid: gid(8), props: { parts: [item(9, 4)] } }), { g: [8], p: [4, 8] });
  row("整个 JSON（拿掉一样还摆着东西的）：几何 X、位置表 X 和它原来下面的（经变了的边）", (s) => s.run("remove", { guid: gid(2) }), { g: [2], p: [2, 4] });
  row("整个 JSON（拿掉一个不是网格体的组）：位置表里照样有它（引擎手上要是有就得丢）", (s) => s.run("remove", { guid: gid(5) }), { g: [5], p: [3, 5] });
  row("smooth_default：只有几何", (s) => s.run("setProp", { guid: gid(3), name: "smooth_default", value: "all" }), { g: [3], p: [] });
  row("definition_type：几何 X、位置表 X（不往下）", (s) => s.run("setProp", { guid: gid(2), name: "definition_type", value: "group" }), { g: [2], p: [2] });
  row("transform：位置表 X 和它下面", (s) => s.run("setProp", { guid: gid(2), name: "transform", value: at(7) }), { g: [], p: [2, 4] });
  row("display（X 不是网格体）：只有它下面的网格体", (s) => s.run("setProp", { guid: gid(5), name: "display", value: { hidden: true } }), { g: [], p: [3] });
  row("edit：位置表 X 和它下面", (s) => s.run("setProp", { guid: gid(4), name: "edit", value: { locked: true } }), { g: [], p: [4] });
  row("parts 本身（加一项）：X 下面的 + 变了的边", (s) => s.run("part.add", { owner: gid(1), part: { guid: P(7), asset: gid(6) } }), { g: [], p: [2, 3, 4, 6] });
  it("parts 里一项本身（换先后）：只要 X 下面的，不要 X（X 是网格体）", () => {
    const s = scene();
    s.run("part.add", { owner: gid(2), part: { guid: P(9), asset: gid(6) } });
    const r0 = s.src.revision;
    s.run("part.reorder", { owner: gid(2), part: P(4) });
    eq(show(s.src.changedSince(r0)), J({ g: [], p: [4, 6] }));
  });
  row("parts 里删一项：X 下面的（删掉之后）+ 变了的边", (s) => s.run("part.delete", { owner: gid(2), parts: [P(4)] }), { g: [], p: [4] });
  row("点名一：挪一个部件的 override.transform → 几何空、位置表只要它的 asset 和下面，不带兄弟", (s) => s.run("part.setProperty", { owner: gid(1), parts: [P(1)], name: "transform", values: [at(9)] }), { g: [], p: [2, 4] });
  row("一项的 override 整个（原来没有）：它的 asset 和下面", (s) => s.run("part.setProperty", { owner: gid(5), parts: [P(6)], name: "edit", values: [{ locked: true }] }), { g: [], p: [3] });
  row("override.display（asset 是组）：asset 下面的网格体", (s) => s.run("part.setProperty", { owner: gid(1), parts: [P(5)], name: "display", values: [{ hidden: true }] }), { g: [], p: [3] });
  row("override 里别的 property：什么都不答", (s) => s.run("part.setProperty", { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(30) }] }), "none");
  row("一项的 asset：现在的 asset 和下面 + 变了的边（原来的 asset）", (s) => s.run("part.setAsset", { owner: gid(1), parts: [P(3)], asset: gid(6) }), { g: [], p: [3, 6] });
  row("点名二：改一个点 → 位置表空", (s) => s.run("nudge", { guid: gid(3), kind: "point", column: "position", rows: [0], add: 5 }), { g: [3], p: [] });
  row("点的表加行", (s) => s.run("addRows", { guid: gid(3), kind: "point", n: 1, column: "position", value: 0 }), { g: [3], p: [] });
  row("边的表删行", (s) => s.run("churnRows", { guid: gid(3), kind: "edge", add: 1, remove: [11] }), { g: [3], p: [] });
  row("拿掉一张图元的表", (s) => s.run("removeGeo", { guid: gid(3), kind: "edge" }), { g: [3], p: [] });
  row("加一张图元的表（X 不是网格体也照答几何）", (s) => s.run("addGeo", { guid: gid(5), kind: "point", rows: 1, cols: [{ name: "position", type: "i32", width: 3 }] }), { g: [5], p: [] });
  row("加一张不是图元的表：不答", (s) => s.run("addGeo", { guid: gid(3), kind: "uv", rows: 2, cols: [{ name: "u", type: "f64" }] }), "none");
  row("显示读的列加了（face.material_slot）", (s) => s.run("addCol", { guid: gid(3), kind: "face", name: "material_slot" }), { g: [3], p: [] });
  row("显示读的列拿掉了（point.position）", (s) => s.run("delCol", { guid: gid(3), kind: "point", name: "position" }), { g: [3], p: [] });
  row("点名三：显示不读的列加了、又改了 → 号不动", (s) => { s.run("addCol", { guid: gid(3), kind: "point", name: "sel" }); s.run("nudge", { guid: gid(3), kind: "point", column: "sel", rows: [1], add: 1 }); }, "none");
  row("表的说明变了", (s) => s.run("note", { guid: gid(3), key: "unit.point.position", value: "1e-3 m" }), { g: [3], p: [] });
  row("表的说明加了一个别的键：照样答几何", (s) => s.run("note", { guid: gid(3), key: "who", value: "me" }), { g: [3], p: [] });
  row("别的：name 变了 → 号不动", (s) => s.run("setProp", { guid: gid(3), name: "name", value: "桌子" }), "none");

  it("一批部件摆同一样东西：收成不重复的一组、下面只走一趟（答的和一项一样）", () => {
    const s = scene(), r0 = s.src.revision;
    s.run("part.setProperty", { owner: gid(1), parts: [P(1), P(2)], name: "transform", values: [at(4), at(5)] });
    eq(show(s.src.changedSince(r0)), J({ g: [], p: [2, 4] }));
  });
  it("一次发布里好几行一起来：两组各自收齐", () => {
    const s = scene(), r0 = s.src.revision, o = s.aw.gestures.begin({ label: "几样" });
    o.run({ name: "nudge", args: { guid: gid(4), kind: "point", column: "position", rows: [0], add: 1 } });
    o.run({ name: "part.setProperty", args: { owner: gid(5), parts: [P(6)], name: "transform", values: [at(8)] } });
    o.run({ name: "setProp", args: { guid: gid(6), name: "name", value: "没人摆的" } });
    o.commit();
    eq(show(s.src.changedSince(r0)), J({ g: [4], p: [3] }));
  });
});

// ───── 第 3 条：四种少答了就错的

describe("第十一刀测试第 3 条：少答一样就对不上的四种（跟上的假引擎 = 丢了重拿的）", () => {
  const same = (s: ReturnType<typeof scene>, A: SourceMirror, what: string) => {
    A.sync(s.src);
    const B = new SourceMirror(); B.sync(s.src);
    eq(dump(A), dump(B), what);
  };
  it("删一个部件：它摆的那样东西从引擎手上没了", () => {
    const s = scene(), A = new SourceMirror(); A.sync(s.src);
    assert(A.placements.has(gid(4)), "开头有 4");
    s.run("part.delete", { owner: gid(2), parts: [P(4)] });
    same(s, A, "删部件");
    eq(A.placements.has(gid(4)), false, "4 没了");
  });
  it("部件改摆别的：原来摆的那样东西少了", () => {
    const s = scene(), A = new SourceMirror(); A.sync(s.src);
    s.run("part.setAsset", { owner: gid(1), parts: [P(1), P(2)], asset: gid(3) });
    same(s, A, "改摆");
    eq(A.placements.has(gid(2)), false, "2 没人摆了"); eq(A.placements.has(gid(4)), false, "4 跟着没了");
    eq(A.placements.get(gid(3))!.length, 12 * 4, "3 摆了四次");
  });
  it("拿掉一样还摆着东西的：它下面的从引擎手上没了", () => {
    const s = scene(), A = new SourceMirror(); A.sync(s.src);
    s.run("remove", { guid: gid(2) });
    same(s, A, "拿掉 2");
    eq(A.placements.has(gid(4)), false, "4 没了");
  });
  it("先摆一个还不在的 GUID，再把它加上：加上那一下引擎拿到它", () => {
    const s = scene(), A = new SourceMirror(); A.sync(s.src);
    s.run("part.add", { owner: gid(1), part: { guid: P(8), asset: gid(9) } });
    same(s, A, "摆一个不在的");
    eq(A.placements.has(gid(9)), false, "还不在");
    s.run("mesh", { guid: gid(9) });
    same(s, A, "加上");
    eq(A.placements.get(gid(9))?.length, 12, "摆了一次");
    assert(A.geometry.get(gid(9)) != null, "几何也拿到了");
  });
});

// ───── 第 5 条：号

describe("第十一刀测试第 5 条：号", () => {
  it("从 1 起；两组都空 = 不加号；changedSince(现在) = 两个空；0 和比现在大的 = 说不清", () => {
    const s = scene();
    eq(s.src.revision, 1);
    s.run("setProp", { guid: gid(3), name: "name", value: "x" });
    eq(s.src.revision, 1, "两组都空");
    eq(J(s.src.changedSince(1)), J({ geometry: [], placements: [] }));
    eq(s.src.changedSince(0), null); eq(s.src.changedSince(2), null);
    s.run("nudge", { guid: gid(3), kind: "point", column: "position", rows: [0], add: 1 });
    eq(s.src.revision, 2);
    eq(J(s.src.changedSince(2)), J({ geometry: [], placements: [] }));
  });
  it("留不下的号（字节预算外）= 说不清；最近的照样答得出", () => {
    const w = scene();
    const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1), undefined, { logBytes: 64 * 3 });
    const r0 = src.revision;
    for (let i = 0; i < 5; i++) w.run("nudge", { guid: gid(3), kind: "point", column: "position", rows: [0], add: 1 });
    eq(src.revision, r0 + 5);
    eq(src.changedSince(r0), null, "老的丢了");
    eq(show(src.changedSince(src.revision - 1)), J({ g: [3], p: [] }), "最近的一号留着");
    src.dispose();
    w.run("nudge", { guid: gid(3), kind: "point", column: "position", rows: [0], add: 1 });
    eq(src.revision, r0 + 5, "退订之后不再听");
  });
  it("两张图 rebuild() 之前的号 = 说不清；之后的照常", () => {
    const s = scene(), r0 = s.src.revision;
    s.run("nudge", { guid: gid(3), kind: "point", column: "position", rows: [0], add: 1 });
    const r1 = s.src.revision;
    s.graphs.rebuild();
    eq(s.src.revision, r1 + 1);
    eq(s.src.changedSince(r0), null); eq(s.src.changedSince(r1), null);
    s.run("setProp", { guid: gid(2), name: "transform", value: at(3) });
    eq(show(s.src.changedSince(r1 + 1)), J({ g: [], p: [2, 4] }));
  });
  it("一步开着、还没发布：号不动；帧末发布了才加号；取消也是一次发布", () => {
    const s = scene(), r0 = s.src.revision, o = s.aw.gestures.begin({ label: "拖" });
    const before = bytesOf(s.src.placements(gid(2)).matrices);
    o.run({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "transform", values: [at(50)] } });
    eq(s.src.revision, r0, "没发布");
    o.flush();
    eq(s.src.revision, r0 + 1, "帧末发布");
    eq(show(s.src.changedSince(r0)), J({ g: [], p: [2, 4] }));
    assert(bytesOf(s.src.placements(gid(2)).matrices) !== before, "开着时拿到的是那一刻");
    o.cancel();
    eq(s.src.revision, r0 + 2, "取消也发布");
    eq(show(s.src.changedSince(r0 + 1)), J({ g: [], p: [2, 4] }));
    eq(bytesOf(s.src.placements(gid(2)).matrices), before, "回到原样");
  });
  it("层的眼睛变了：加一号，答的里是根下面全部网格体的位置表", () => {
    const off = new Set<Guid>(), s = scene({ eye: (l) => l === null || !off.has(l) });
    const A = new SourceMirror(); A.sync(s.src);
    eq(A.placements.get(gid(3))!.length, 24, "3 摆了两次");
    off.add(gid(20)); s.src.eyesChanged();
    eq(show(s.src.changedSince(s.src.revision - 1)), J({ g: [], p: [2, 3, 4] }));
    A.sync(s.src);
    eq(A.placements.get(gid(3))!.length, 12, "层 20 关了，只剩 5 下面那一次");
  });
});

// ───── 第 6 条：留的东西不跟着物体数涨

describe("第十一刀测试第 6 条：留的东西不跟着物体数涨", () => {
  it("一把椅子摆 100 次和 10000 次，各走 10 步，答的一样大", () => {
    const sizes = (count: number): string => {
      const w = world({ devChecks: false }), parts: Doc[] = [];
      for (let i = 0; i < count; i++) parts.push(item(100 + i, 2, { transform: at(i) }));
      w.L(1, { parts }); w.M(2); w.ready();
      const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1));
      eq(src.placements(gid(2)).count, count);
      const r0 = src.revision;
      for (let k = 0; k < 10; k++) w.run("part.setProperty", { owner: gid(1), parts: [P(100 + k)], name: "transform", values: [at(k, 1)] });
      const per = Array.from({ length: 10 }, (_, k) => show(src.changedSince(r0 + k)));
      return `${src.revision - r0} ${per.join(",")}`;
    };
    eq(sizes(100), sizes(10000));
  });
});

// ───── 第 7 条：pathOf 和位置表对得上；只走通到它的那几枝

describe("第十一刀测试第 7 条：pathOf 和位置表对得上", () => {
  /** 直白写法：整棵走一遍（藏着的、层关着的不往下），每个网格体按碰到的先后记路和矩阵。 */
  function brute(r: AssetReader, root: Guid, eye: (l: Guid | null) => boolean): Map<Guid, { paths: string[]; m: number[] }> {
    const out = new Map<Guid, { paths: string[]; m: number[] }>();
    walk(r, root, (o) => {
      if (o.hidden || !eye(o.layer) || o.missing) return "skip";
      if ((r.find(o.asset, []) as AssetDoc | undefined)?.definition_type === "mesh") { let e = out.get(o.asset); if (!e) out.set(o.asset, (e = { paths: [], m: [] })); e.paths.push(J(o.path())); e.m.push(...o.matrix); }
      return o.looped ? "skip" : "descend";
    });
    return out;
  }
  it("每个池：个数、矩阵、第 i 个的路都和整棵走一遍的一样；超出的 = 空", () => {
    const off = new Set<Guid>([gid(20)]), eye = (l: Guid | null) => l === null || !off.has(l);
    const s = scene({ eye });
    s.run("part.add", { owner: gid(5), part: { guid: P(10), asset: gid(2), override: { transform: at(0, 0, 9) } } });
    s.run("part.add", { owner: gid(2), part: { guid: P(11), asset: gid(5) } });   // 绕回来：2 → 5 → 2
    s.run("part.add", { owner: gid(1), part: { guid: P(12), asset: gid(4), override: { display: { hidden: true } } } });
    const want = brute(s.r, gid(1), eye);
    const pools = [...s.src.pools()].sort();
    eq(J(pools.map(no)), J([...want.keys()].sort().map(no)), "池");
    let n = 0;
    for (const pool of pools) {
      const pl = s.src.placements(pool), w = want.get(pool)!;
      eq(pl.count, w.paths.length, `${no(pool)} 个数`);
      eq(J(Array.from(pl.matrices)), J(w.m), `${no(pool)} 矩阵`);
      for (let i = 0; i < pl.count; i++) { eq(J(s.src.pathOf(pool, i)), w.paths[i], `${no(pool)} 第 ${i} 个`); n++; }
      eq(J(s.src.pathOf(pool, pl.count)), "[]", `${no(pool)} 超出`);
    }
    assert(n >= 8, `只比了 ${n} 个`);
    eq(J(s.src.pathOf(gid(5), 0)), "[]", "不是网格体");
  });
  it("挪一千个里的一个：只答它；拿它的位置表只读通到它的那几枝", () => {
    const w = world(), parts: Doc[] = [];
    for (let i = 0; i < 1000; i++) { parts.push(item(0x100 + i, 0x2000 + i, { transform: at(i) })); w.L(0x2000 + i, { definition_type: "mesh" }); }
    w.L(1, { parts }); w.ready();
    const reads = new Map<Guid, number>();
    const r = w.r, counted = new Proxy(r, { get(t, k) {
      if (k === "find") return (g: Guid, path: Parameters<AssetReader["find"]>[1]) => { if (path.length === 0) reads.set(g, (reads.get(g) ?? 0) + 1); return t.find(g, path); };
      const v = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v;
    } }) as AssetReader;
    const src = new AssetSceneSource({ reader: counted }, w.parts, w.places, gid(1));
    const r0 = src.revision;
    w.run("part.setProperty", { owner: gid(1), parts: [P(0x100 + 7)], name: "transform", values: [at(0, 7)] });
    eq(show(src.changedSince(r0)), J({ g: [], p: [0x2000 + 7] }));
    reads.clear();
    eq(src.placements(gid(0x2000 + 7)).count, 1);
    const touched = [...reads.keys()].map(no).sort((a, b) => a - b);
    eq(J(touched), J([1, 0x2000 + 7]), "只读根和它");
  });
  it("没画的各几个（全部走一遍时数）：找不到、不是网格体、读不懂", () => {
    const w = world();
    w.L(1, { parts: [item(1, 2), item(2, 0x77), item(3, 5), item(4, 7)] });
    w.M(2); w.L(5, { parts: [item(5, 2)] }); w.M(7, {}, "1e-3 m");
    w.ready();
    const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1));
    eq(J([...src.pools()].map(no).sort()), J([2, 7]));
    eq(J(src.skipped), J({ missing: 1, notMesh: 2, unreadable: 1 }));
    eq(src.geometry(gid(7)), null, "单位不对 = 读不懂");
    eq(src.geometry(gid(5)), null, "不是网格体");
  });
});

// ───── 第 8 条：显示几何从 asset 那一层读

describe("第十一刀测试第 8 条：显示几何从 asset 那一层读", () => {
  it("一个方块：12 个三角、12 条线；经上游那一头拿到的一样", () => {
    const w = world(); w.M(3); w.L(1, { parts: [item(1, 3)] }); w.ready();
    const res = displayGeometry(tablesOf(w.r, gid(3)), (w.r.find(gid(3), []) as AssetDoc | undefined)?.smooth_default);
    if (res.kind !== "drawn") throw new Error(`读不懂：${res.detail}`);
    eq(res.geometry.tris.count / 3, 12, "三角");
    eq(res.geometry.lines.count, 12, "线");
    const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1));
    eq(geoKey(src.geometry(gid(3))), geoKey(res.geometry), "上游那一头给的一样");
  });
  it("单位写错 = 读不懂；没写 = 读不懂", () => {
    const w = world(); w.M(3, {}, "1e-3 m"); w.L(4, { definition_type: "mesh" });
    for (const [k, r, c] of cubeTables()) w.aw.load.table(gid(4), k, r, c);
    for (const g of [3, 4]) eq(displayGeometry(tablesOf(w.r, gid(g)), undefined).kind, "unreadable", `${g}`);
  });
  it("第二十四刀：corner.point / edge.point 是普通整数列、或行号列指着别的 = 读不懂，说是哪一列", () => {
    const why = (tabs: [string, number, U.ColumnInit[]][]): string => {
      const w = world(); w.L(4, { definition_type: "mesh" });
      for (const [k, r, c] of tabs) w.aw.load.table(gid(4), k, r, c);
      w.aw.load.tableNotes(gid(4), UNIT);
      const res = displayGeometry(tablesOf(w.r, gid(4)), undefined);
      return res.kind === "unreadable" ? res.detail : "drawn";
    };
    const swap = (kind: string, spec: U.ColumnSpec) => cubeTables().map(([k, r, c]) => [k, r, k === kind ? c.map((x) => (x.spec.name === "point" ? { ...x, spec } : x)) : c] as [string, number, U.ColumnInit[]]);
    eq(why(cubeTables()), "drawn", "照样的方块画得出来");
    eq(why(swap("corner", { name: "point", type: "i32" })), "corner.point is not a row-number column of point");
    eq(why(swap("edge", { name: "point", type: "i32", width: 2 })), "edge.point is not a row-number column of point");
    eq(why(swap("edge", { name: "point", type: "index", of: "corner", width: 2, optional: true })), "edge.point is not a row-number column of point");
  });
});

// ───── 第 4 条：随机走，三个假引擎（第 3 段加；2026-11-23 Claude Opus 5.5）

/** 写死种子的随机数（mulberry32）。 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const isDoc = (v: unknown): v is Doc => !!v && typeof v === "object" && !Array.isArray(v);

/** 一趟随机走：每一步都停在发布过的样子上（一步开着时只在帧末发布之后比）。甲每步 sync；乙每步 lose 再 sync；丙每七步 sync 一次。
 *  每次比：甲 = 乙（有哪些形状、每份的几何逐位、每份的位置表逐位）；丙来的那一步丙 = 乙。交回每种动作做成了几次。 */
function walkEngines(seed: number, steps: number): Record<string, number> {
  const R0 = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R0() * xs.length)];
  const L1 = gid(0x31), L2 = gid(0x32), off = new Set<Guid>();
  const w = world({ rules: true });
  w.L(1, { parts: [item(1, 2), item(2, 3, { transform: at(2) }), item(3, 6, { transform: at(0, 3) })] });
  w.M(2, { parts: [item(4, 5, { transform: at(0, 0, 1) })] }); w.M(3); w.M(4); w.M(5);
  w.L(6, { parts: [item(5, 4), item(6, 5, { display: { layer: { ref: L1 } } })] });
  w.L(7, { parts: [item(7, 2, { transform: at(5) })] });
  w.L(0x31, { _type: "layers" }); w.L(0x32, { _type: "layers" });
  w.ready();
  const r = w.r, g = w.aw.gestures, h = w.aw.history;
  const src = new AssetSceneSource(w.aw, w.parts, w.places, gid(1), (l) => l === null || !off.has(l));
  const kinds: Record<string, number> = {}, count = (n: string) => { kinds[n] = (kinds[n] ?? 0) + 1; };
  w.aw.onChanges((c) => count(`发布:${c.why}`));
  const A = new SourceMirror(), B = new SourceMirror(), C = new SourceMirror();
  let pn = 0x100, an = 0x100, compared = 0;
  const trail: string[] = [], note = (x: string) => { trail.push(x); if (trail.length > 10) trail.shift(); };
  const check = (what: string) => {
    A.sync(src); B.lose(); B.sync(src);
    const b = dump(B);
    if (dump(A) !== b) throw new Error(`seed ${seed} ${what}: 甲（每步跟）和乙（丢了重拿）不一样\n甲:\n${dump(A)}\n乙:\n${b}\n最近几下：\n${trail.join("\n")}`);
    compared++;
    return b;
  };

  const assets = () => [...r.guids()].filter((x) => (r.find(x, []) as AssetDoc | undefined)?._type === "definitions");
  const someAsset = () => (R0() < 0.9 ? pick(assets()) : gid(0xf0));
  const meshes = () => assets().filter((x) => r.table(x, "point") !== undefined);
  const partIds = (o: Guid): Guid[] => { const L = (r.find(o, []) as AssetDoc | undefined)?.parts; return Array.isArray(L) ? L.flatMap((x) => (isDoc(x) && typeof x.guid === "string" ? [x.guid] : [])) : []; };
  const owners = () => assets().filter((x) => partIds(x).length > 0);
  const assetOf = (o: Guid, p: Guid): Guid | null => { const L = (r.find(o, []) as AssetDoc | undefined)?.parts; if (!Array.isArray(L)) return null; for (const x of L) if (isDoc(x) && x.guid === p && isDoc(x.asset) && typeof x.asset.ref === "string") return x.asset.ref; return null; };
  const aliveRows = (m: Guid): number[] => { const t = r.table(m, "point"), out: number[] = []; if (t) for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push(i); return out; };
  const rnd = () => Math.floor(R0() * 7) - 3;
  const val = (name: string): Json => name === "transform" ? (R0() < 0.3 ? { position: [rnd(), rnd(), rnd()], rotation: { axis: [0, 0, 1], angle: 15 * rnd() } } : at(rnd(), rnd(), rnd()))
    : name === "display" ? pick<Json>([{ hidden: true }, { hidden: false }, { layer: { ref: L1 } }, { layer: { ref: L2 } }, {}]) : pick<Json>([{ locked: true }, { locked: false }]);

  /** 一条随机的写：七条部件命令、改自己的 property、改点、加删点、默认平滑、种类、显示不读的列、加删一样东西。 */
  const call = (): U.Call => {
    const n = pick(["part.add", "part.add", "part.delete", "part.setOwner", "part.reorder", "part.setAsset", "part.setProperty", "part.revertProperty", "part.setProperty", "part.revertProperty", "asset.shallowCopy", "part.makeUnique",
      "own", "own", "point", "point", "addPoint", "delPoint", "smooth", "kind", "unread", "unread", "note", "edgeTable", "addAsset", "removeAsset"]);
    const os = owners(), O = os.length ? pick(os) : gid(1), ps = partIds(O), X = ps.length ? pick(ps) : P(0xfff);
    const some = (): Guid[] => (ps.length ? [...new Set([pick(ps), pick(ps)])] : [P(0xfff)]);
    const M = meshes().length ? pick(meshes()) : gid(2);
    switch (n) {
      case "part.add": return { name: n, args: { owner: someAsset(), part: { guid: P(++pn), asset: someAsset(), ...(R0() < 0.4 ? { override: { transform: val("transform") } } : {}) } } };
      case "part.delete": return { name: n, args: { owner: O, parts: some() } };
      case "part.setOwner": return { name: n, args: { owner: O, part: X, to: R0() < 0.15 ? O : someAsset() } };
      case "part.reorder": return { name: n, args: { owner: O, part: X, ...(ps.length && R0() < 0.5 ? { before: pick(ps) } : {}) } };
      case "part.setAsset": return { name: n, args: { owner: O, parts: some(), asset: someAsset() } };
      case "part.setProperty": { const S = some(), nm = pick(["transform", "transform", "display", "edit", "material"]); return { name: n, args: { owner: O, parts: S, name: nm, values: S.map((): Json => (val(nm))) } }; }
      case "part.revertProperty": return { name: n, args: { owner: O, parts: some(), name: pick(["transform", "transform", "display", "edit", "material"]) } };
      case "asset.shallowCopy": return { name: n, args: { pairs: [[someAsset(), gid(++an)]] } };
      case "part.makeUnique": { const asset = assetOf(O, X); return { name: n, args: { owner: O, parts: asset ? ps.filter((p) => assetOf(O, p) === asset).slice(0, 2) : [X], guid: gid(++an) } }; }
      case "own": { const nm = pick(["transform", "display", "edit"]); return { name: "setProp", args: { guid: someAsset(), name: nm, ...(R0() < 0.15 ? { del: true } : { value: val(nm) }) } }; }
      case "point": { const rows = aliveRows(M); return { name: "nudge", args: { guid: M, kind: "point", column: "position", rows: rows.length ? [pick(rows)] : [0], add: 100_000 * rnd() } }; }
      case "addPoint": return { name: "addRows", args: { guid: M, kind: "point", n: 1, column: "position", value: 200_000 } };
      case "delPoint": { const rows = aliveRows(M), extra = rows.filter((x) => x >= 8); return { name: "churnRows", args: { guid: M, kind: "point", add: 1, remove: extra.length && R0() < 0.8 ? [pick(extra)] : rows.length ? [pick(rows)] : [] } }; }
      case "note": return { name: "note", args: { guid: M, key: "unit.point.position", value: pick(["1e-6 m", "1e-6 m", "2 m"]) } };   // 单位那一条说明（不对 = 读不懂，那份不出）
      case "edgeTable": {   // 边那张表拿掉 = 没有线；放回来 = 线回来（先挑缺着的那份放回去）
        const lacking = meshes().filter((m) => !r.table(m, "edge")), E = lacking.length && R0() < 0.7 ? pick(lacking) : M;
        return r.table(E, "edge") ? { name: "dropTable", args: { guid: E, kind: "edge" } } : { name: "putTable", args: { guid: E, kind: "edge" } };
      }
      case "smooth": return { name: "setProp", args: { guid: M, name: "smooth_default", value: pick<Json>(["all", "none", "angle", 30, "认不出"]) } };
      case "kind": return { name: "setProp", args: { guid: someAsset(), name: "definition_type", value: pick<Json>(["mesh", "mesh", "group", "empty"]) } };
      case "unread": {   // 显示不读的列：先挑已经有这一列的那份（没有就挑一份加上）；有了的一半改、一半拿掉
        const hasSel = (m: Guid) => !!r.table(m, "point")?.columns().some((c) => c.name === "sel"), withSel = meshes().filter(hasSel);
        const U = withSel.length && R0() < 0.7 ? pick(withSel) : M;
        if (!hasSel(U)) return { name: "addCol", args: { guid: U, kind: "point", name: "sel" } };
        return R0() < 0.5 ? { name: "nudge", args: { guid: U, kind: "point", column: "sel", rows: [0], add: 1 } } : { name: "delCol", args: { guid: U, kind: "point", name: "sel" } };
      }
      case "addAsset": { const G = gid(++an); return R0() < 0.7 ? { name: "mesh", args: { guid: G, ...(R0() < 0.3 ? { props: { parts: [item(++pn, 5)] } } : {}) } } : { name: "add", args: { guid: G, type: "definitions", props: { parts: [item(++pn, no(pick(meshes().length ? meshes() : [gid(2)])))] } } }; }
      default: { const cand = assets().filter((x) => x !== gid(1)); return { name: "remove", args: { guid: cand.length ? pick(cand) : gid(0xf0) } }; }
    }
  };
  const tag = (c: U.Call): string => {
    if (c.name !== "setProp") return c.name;
    const a = c.args as Doc; return a.name === "smooth_default" ? "smooth" : a.name === "definition_type" ? "kind" : `own:${String(a.name)}`;
  };
  const failed = (e: unknown, what: string) => {
    if (e instanceof U.ListenerError) throw new Error(`seed ${seed} ${what}: a listener threw: ${String(e)}\n${trail.join("\n")}`);
    if (e instanceof Error && e.name === "RuleRefusedError") count("规矩拒了"); else count("抛了");
    if (g.open) { g.open.cancel(); count("拒后取消"); }
  };

  for (let i = 0; i < steps; i++) {
    const act = pick(["do", "do", "do", "do", "do", "frames", "revert", "refuse", "undo", "redo", "eye"]);
    count(act);
    try {
      switch (act) {
        case "do": { const c = call(); note(`do ${J(c)}`); doCall(g, c); count(`成:${tag(c)}`); break; }
        case "frames": {   // 预演几帧（每帧 preview + flush），之后落定或者取消；每帧发布之后比一次
          const o = g.begin({ label: "拖" }), n = 1 + Math.floor(R0() * 3), k0 = o.mark();
          for (let k = 0; k < n; k++) {
            const c = call(); note(`preview ${J(c)}`);
            try { previewFrame(o, k0, c); count(`成:${tag(c)}`); } catch (e) { if (e instanceof U.ListenerError) throw e; count("预演抛了"); }
            o.flush(); count("帧"); check(`step ${i} frame ${k}`);
          }
          if (R0() < 0.5) { o.commit(); count("帧后落定"); } else { o.cancel(); count("帧后取消"); }
          break;
        }
        case "revert": {   // 一步里改了又改回原值
          const G = pick(assets()), was = (r.find(G, []) as AssetDoc | undefined)?.transform, o = g.begin({ label: "改了又改回" });
          o.run({ name: "setProp", args: { guid: G, name: "transform", value: at(9, 9, 9) } });
          o.run({ name: "setProp", args: { guid: G, name: "transform", ...(was === undefined ? { del: true } : { value: was }) } });
          o.commit(); count("改回原值");
          break;
        }
        case "refuse": {   // 被规矩拒的一步：让一个部件摆它自己的 owner（成了圈）
          const os = owners(); if (!os.length) break;
          const O = pick(os); note(`refuse ${no(O)}`);
          doCall(g, { name: "part.setAsset", args: { owner: O, parts: [pick(partIds(O))], asset: O } });
          count("没拒住");
          break;
        }
        case "undo": note("undo"); h.undo(); break;
        case "redo": note("redo"); h.redo(); break;
        default: { const l = pick([L1, L2]); if (off.has(l)) off.delete(l); else off.add(l); note(`eye ${no(l)}`); src.eyesChanged(); count("眼睛"); }
      }
    } catch (e) { failed(e, `step ${i} ${act}`); }
    const b = check(`step ${i} after ${act}`);
    if (i % 7 === 6) {
      C.sync(src);
      if (dump(C) !== b) throw new Error(`seed ${seed} step ${i}: 丙（每七步跟）和乙不一样\n${trail.join("\n")}`);
      count("丙比了");
    }
  }
  if (g.open) g.open.cancel();
  check("end");
  kinds["比了"] = compared;
  return kinds;
}

describe("第十一刀测试第 4 条：随机走，三个假引擎（甲每步跟、乙每步丢了重拿、丙每七步跟）", () => {
  const need = ["成:part.add", "成:part.delete", "成:part.setOwner", "成:part.reorder", "成:part.setAsset", "成:part.setProperty", "成:part.revertProperty", "成:asset.shallowCopy", "成:part.makeUnique",
    "成:own:transform", "成:own:display", "成:own:edit", "成:nudge", "成:addRows", "成:churnRows", "成:smooth", "成:kind", "成:note", "成:dropTable", "成:putTable", "成:addCol", "成:delCol", "成:mesh", "成:remove",
    "undo", "redo", "帧", "帧后落定", "帧后取消", "改回原值", "规矩拒了", "眼睛", "丙比了", "发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame"];
  for (const seed of [7, 2026, 1123]) it(`种子 ${seed}：四百步`, () => {   // 第三十一刀丁：三百 → 四百（预演换做法之后种子 7 的随机路偏了、没走到 putTable；统筹定多走一百步）
    const k = walkEngines(seed, 400);
    const miss = need.filter((n) => !k[n]);
    eq(miss.join("、"), "", `没走到：${J(k)}`);
    assert(k["比了"] >= 300, `只比了 ${k["比了"]} 次`);
    eq(k["没拒住"] ?? 0, 0, "成圈的那一步该被拒");
  });
});
