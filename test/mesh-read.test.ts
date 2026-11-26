// test/mesh-read.test.ts —— 大刀第二十七刀甲：认得出的网格（施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」甲第 5 节第 1、3、4、5 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十七刀）。只经公开的面：lib/mesh、lib/catsup-file、lib/document（+ 测试工具箱）。
// 第 2 条（显示对老内核）在 workpiece-display.test.ts；第 6 条（守卫）在 workpiece-view-imports-guard.test.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import { readMesh, meshTablesOf, MESH_COLUMNS, type MeshTables, type MeshRead } from "../lib/mesh/index.ts";
import { create, memoryFiles, inspect } from "../lib/catsup-file/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document, type Registration } from "../lib/document/index.ts";
import type { Call, ColumnInit } from "../lib/undo/index.ts";
import { walkDocument } from "./document-walk-kit.ts";
import { gid, opts } from "./catsup-file-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const UNIT = { "unit.point.position": "1e-6 m" };

// ---- 假的读表：几张表写成数组，好弄坏
interface Col { name: string; width: number; type: string; of?: string; data: number[]; has?: number[] }
interface Tab { rows: number; dead: number[]; cols: Col[] }
interface Spec { note: unknown; tables: Record<string, Tab> }
const ix = (name: string, of: string, data: number[], width = 1): Col => ({ name, width, type: "index", of, data, has: new Array(data.length / width).fill(1) });
/** nP 个点、几张面（每张面一圈点号）、几条边；角照面的先后一段一段排，next 指着下一个。 */
function mesh(nP: number, rings: number[][], edges: [number, number][] = []): Spec {
  const cp: number[] = [], cf: number[] = [], cn: number[] = [], fc: number[] = [];
  rings.forEach((r, f) => { const s = cp.length; fc.push(s); r.forEach((p, i) => { cp.push(p); cf.push(f); cn.push(s + ((i + 1) % r.length)); }); });
  return {
    note: { ...UNIT },
    tables: {
      point: { rows: nP, dead: [], cols: [{ name: "position", width: 3, type: "f64", data: Array.from({ length: 3 * nP }, (_, i) => i) }] },
      corner: { rows: cp.length, dead: [], cols: [ix("point", "point", cp), ix("face", "face", cf), ix("next", "corner", cn)] },
      face: { rows: rings.length, dead: [], cols: [ix("corner", "corner", fc)] },
      edge: { rows: edges.length, dead: [], cols: [ix("point", "point", edges.flat(), 2)] },
    },
  };
}
const col = (s: Spec, k: string, n: string): Col => s.tables[k].cols.find((c) => c.name === n)!;
const view = (s: Spec): MeshTables => ({
  note: s.note,
  domains: () => Object.keys(s.tables),
  rows: (k) => s.tables[k]?.rows ?? 0,
  alive: (k, r) => !!s.tables[k] && Number.isInteger(r) && r >= 0 && r < s.tables[k].rows && !s.tables[k].dead.includes(r),
  columns: (k) => (s.tables[k]?.cols ?? []).map(({ name, width, type, of }) => ({ name, width, type, ...(of !== undefined ? { of } : {}) })),
  column: (k, n) => col(s, k, n).data,
  has: (k, n) => col(s, k, n)?.has ?? null,
});
/** 每张面那一圈点（照环的先后），死的面写 "-"；认不出写原因。 */
function ringsOf(m: MeshRead, cornerPoint: (c: number) => number | string): string {
  if (m.kind === "unreadable") return `unreadable: ${m.detail}`;
  const { start, corners } = m.rings, out: string[] = [];
  for (let f = 0; f + 1 < start.length; f++) out.push(Array.from(corners.subarray(start[f], start[f + 1]), cornerPoint).join(","));
  return out.join(" | ");
}
const read = (s: Spec): string => ringsOf(readMesh(view(s)), (c) => col(s, "corner", "point").data[c]);
const why = (s: Spec): string => { const m = readMesh(view(s)); return m.kind === "unreadable" ? m.detail : "mesh"; };
const tweak = (f: (s: Spec) => void, base: () => Spec = () => mesh(5, [[0, 1, 2], [1, 3, 4, 2]])): Spec => { const s = base(); f(s); return s; };

describe("第二十七刀甲：readMesh", () => {
  it("第 1 条 正常的：三角、四边、多边、几张面共点；角的行号不按先后排、第一个角不是最小的也照环走", () => {
    eq(read(mesh(3, [[0, 1, 2]])), "0,1,2");
    eq(read(mesh(4, [[0, 1, 2, 3]])), "0,1,2,3");
    eq(read(mesh(7, [[0, 1, 2, 3, 4, 5, 6]])), "0,1,2,3,4,5,6");
    eq(read(mesh(5, [[0, 1, 2], [1, 3, 4, 2], [2, 4, 0]])), "0,1,2 | 1,3,4,2 | 2,4,0", "共点");
    // 一张四边面：角的行号 0..3 存的是点 9,8,7,6 的乱序，next 照 0→2→3→1；第一个角 = 3
    const s = mesh(10, [[0, 0, 0, 0]]);
    col(s, "corner", "point").data = [6, 8, 7, 9]; col(s, "corner", "next").data = [2, 0, 3, 1]; col(s, "face", "corner").data = [3];
    eq(read(s), "9,8,6,7", "从 face.corner 起照 next 走");
    eq(J(MESH_COLUMNS), J(["point.position", "corner.point", "corner.face", "corner.next", "face.corner", "edge.point"]), "六列");
  });
  it("第 1 条 认不出的每一种各一条（说是哪一样）", () => {
    const cases: [string, Spec, string][] = [];
    for (const name of MESH_COLUMNS) {
      const [k, c] = name.split(".");
      cases.push([`缺 ${name}`, tweak((s) => { s.tables[k].cols = s.tables[k].cols.filter((x) => x.name !== c); }), `no ${name}`]);
    }
    cases.push(
      ["没有 edge 这张表", tweak((s) => { delete s.tables.edge; }), "no edge.point"],
      ["位置宽 2", tweak((s) => { col(s, "point", "position").width = 2; }), "point.position is 2 wide, not 3"],
      ["next 指着面", tweak((s) => { col(s, "corner", "next").of = "face"; }), "corner.next is not a row-number column of corner"],
      ["corner.face 是普通整数", tweak((s) => { const c = col(s, "corner", "face"); c.type = "i32"; delete c.of; }), "corner.face is not a row-number column of face"],
      ["位置是 i32", tweak((s) => { col(s, "point", "position").type = "i32"; }), "point.position is i32, not f64"],
      ["单位写错", tweak((s) => { s.note = { "unit.point.position": "1e-3 m" }; }), "point.position unit is not 1e-6 m"],
      ["单位没写", tweak((s) => { s.note = {}; }), "point.position unit is not 1e-6 m"],
      ["角没有点", tweak((s) => { col(s, "corner", "point").has![4] = 0; }), "corner 4 has no point"],
      ["角没有面", tweak((s) => { col(s, "corner", "face").has![4] = 0; }), "corner 4 has no face"],
      ["角没有 next", tweak((s) => { col(s, "corner", "next").has![4] = 0; }), "corner 4 has no next"],
      ["角在死的面上", tweak((s) => { s.tables.face.dead = [1]; }), "corner 3 is on face 1, which is not a live face"],
      ["角指着不在的面", tweak((s) => { col(s, "corner", "face").data[0] = 7; }), "corner 0 is on face 7, which is not a live face"],
      ["角指着不在的点", tweak((s) => { col(s, "corner", "point").data[1] = 9; }), "corner 1 points at point 9, which does not exist"],
      ["角指着死的点", tweak((s) => { s.tables.point.dead = [3]; }), "face 1 uses dead point 3"],
      ["next 指着不在的角", tweak((s) => { col(s, "corner", "next").data[2] = 40; }), "corner 2: its next 40 does not exist"],
      ["next 指着死的角", tweak((s) => { s.tables.corner.dead = [5]; }), "face 1 uses dead corner 5"],
      ["next 在别的面上", tweak((s) => { col(s, "corner", "next").data[2] = 3; }), "corner 2: its next 3 is on another face"],
      ["面没有角、却写着第一个角", tweak((s) => { s.tables.face.rows = 3; col(s, "face", "corner").data.push(0); col(s, "face", "corner").has!.push(1); }), "face 2 has no corners, but its first corner is 0"],
      ["面有角、没写第一个角", tweak((s) => { col(s, "face", "corner").has![1] = 0; }), "face 1 has corners but no first corner"],
      ["面的第一个角是死的", tweak((s) => { col(s, "face", "corner").data[0] = 9; s.tables.corner.rows = 10; for (const c of s.tables.corner.cols) { while (c.data.length < 10) c.data.push(0); while (c.has!.length < 10) c.has!.push(1); } s.tables.corner.dead = [7, 8, 9]; }), "face 0 uses dead corner 9"],
      ["面的第一个角在别的面上", tweak((s) => { col(s, "face", "corner").data[0] = 3; }), "face 0: its first corner 3 is not on it"],
      ["一张面的角是两个圈", tweak((s) => { col(s, "corner", "next").data = [1, 2, 0, 4, 3, 6, 5]; }, () => mesh(5, [[0, 1, 2], [1, 3, 4, 2]])), "face 1: its corners do not make one ring"],
      ["next 走进一个不过起点的圈（ρ 形，不转不完）", tweak((s) => { col(s, "corner", "next").data = [1, 2, 0, 4, 5, 6, 5]; }), "face 1: its corners do not make one ring"],
      ["读表的时候抛了", tweak((s) => { Object.defineProperty(col(s, "corner", "next"), "data", { get() { throw new Error("boom"); } }); }), "internal: boom"],
    );
    for (const [what, s, want] of cases) eq(why(s), want, what);
    const big = view(mesh(3, [[0, 1, 2]])), huge = readMesh({ ...big, rows: (k) => (k === "face" ? 1e16 : big.rows(k)) });   // 开不出那么长的数组 = 当场 RangeError
    eq(huge.kind === "unreadable" ? huge.detail : "mesh", "internal: too large", "太大");
  });
  it("第 1 条 不算认不出的：不到三个角、面积是零、两个角同一个点、没人用的点、死的面和死的角里写什么都行", () => {
    eq(read(mesh(5, [[0, 1], [2], [0, 1, 2]])), "0,1 | 2 | 0,1,2", "两个角、一个角");
    eq(read(mesh(3, [[0, 0, 0]])), "0,0,0", "同一个点三次（面积是零）");
    eq(read(mesh(9, [[0, 1, 2]])), "0,1,2", "没人用的点");
    const s = mesh(5, [[0, 1, 2], [1, 3, 4, 2]]);
    s.tables.face.dead = [1]; s.tables.corner.dead = [3, 4, 5, 6];
    col(s, "corner", "next").data[3] = 99; col(s, "corner", "point").has![4] = 0; col(s, "face", "corner").data[1] = 77;
    eq(read(s), "0,1,2 | ", "死的面空着；死的角写乱了不管");
    const t = mesh(3, [[0, 1, 2]]); col(t, "corner", "point").has = undefined; col(t, "face", "corner").has = undefined;
    eq(read(t), "0,1,2", "不是可以空着的列（has = null）当全都有");
  });
  it("第 3 条 改一张面不动别的面：给面加一个角（加一行、改两格）、删一个角，别的面和角的行号不变", () => {
    const s = mesh(6, [[0, 1, 2], [1, 3, 4, 2]]);
    const before = readMesh(view(s));
    // 面 0 在角 2 和角 0 之间加一个点 5 的角（新行 7）
    for (const c of s.tables.corner.cols) c.has!.push(1);
    col(s, "corner", "point").data.push(5); col(s, "corner", "face").data.push(0); col(s, "corner", "next").data.push(0); s.tables.corner.rows = 8;
    col(s, "corner", "next").data[2] = 7;
    const added = readMesh(view(s));
    eq(read(s), "0,1,2,5 | 1,3,4,2");
    assert(before.kind === "mesh" && added.kind === "mesh", "都认得出");
    if (before.kind === "mesh" && added.kind === "mesh") eq(J(Array.from(added.rings.corners.subarray(added.rings.start[1]))), J(Array.from(before.rings.corners.subarray(before.rings.start[1]))), "面 1 的角行号一个没变");
    // 再删面 1 的角 5（点 4）：前一个角 4 的 next 改成 6
    s.tables.corner.dead = [5]; col(s, "corner", "next").data[4] = 6;
    eq(read(s), "0,1,2,5 | 1,3,2");
  });
});

// ---- 第 4 条：存了再开（经文件库的公开面）
/** 照标签比：点多一列 label，存再开之后每张面那一圈的标签。 */
function labelRings(r: Parameters<typeof meshTablesOf>[0], g: string): string {
  const t = meshTablesOf(r, g), label = t.column("point", "label"), cp = t.column("corner", "point"), m = readMesh(t);
  if (m.kind === "unreadable") return `unreadable: ${m.detail}`;
  const out: string[] = [];   // 只列活着的面（存盘会把死行收紧，行号会变，照标签比）
  for (let f = 0; f < t.rows("face"); f++) if (t.alive("face", f)) out.push(Array.from(m.rings.corners.subarray(m.rings.start[f], m.rings.start[f + 1]), (c) => label[cp[c]]).join(","));
  return out.join(" | ");
}
describe("第二十七刀甲：存了再开", () => {
  it("第 4 条 中间删过面和角，存、再开，每张面那一圈点（照标签比）和存之前一样", async () => {
    const f = create(opts(), { conventions: { unit: "m" }, writtenBy: "mesh-read.test" }), G = gid(1), aw = f.workpiece;
    const ixc = (name: string, of: string, data: number[], width = 1): ColumnInit => ({ spec: { name, type: "index", of, width, optional: true }, data, has: new Array(data.length / width).fill(1) });
    const rings = [[0, 1, 2], [1, 3, 4, 2], [4, 5, 2], [5, 6, 7, 2]];
    const cp: number[] = [], cf: number[] = [], cn: number[] = [], fc: number[] = [];
    rings.forEach((r, k) => { const s = cp.length; fc.push(s); r.forEach((p, i) => { cp.push(p); cf.push(k); cn.push(s + ((i + 1) % r.length)); }); });
    let x = aw.gestures.begin({ label: "造", direct: true });
    aw.writer.add(x.pass, G, "definitions", { name: "m" });
    aw.writer.addTable(x.pass, G, "point", 8, [{ spec: { name: "position", type: "f64", width: 3 }, data: Array.from({ length: 24 }, (_, i) => i * 1000) }, { spec: { name: "label", type: "i32" }, data: [100, 101, 102, 103, 104, 105, 106, 107] }]);
    aw.writer.addTable(x.pass, G, "corner", cp.length, [ixc("point", "point", cp), ixc("face", "face", cf), ixc("next", "corner", cn)]);
    aw.writer.addTable(x.pass, G, "face", rings.length, [ixc("corner", "corner", fc)]);
    aw.writer.addTable(x.pass, G, "edge", 0, [ixc("point", "point", [], 2)]);
    aw.writer.setTableNote(x.pass, G, "unit.point.position", "1e-6 m");
    x.commit();
    // 删面 1（角 3..6），面 3 删掉它的第一个角（角 10 = 点 5）：第一个角改成角 11
    x = aw.gestures.begin({ label: "删", direct: true });
    aw.writer.table(G, "face")!.removeRows(x.pass, [1]);
    aw.writer.table(G, "corner")!.removeRows(x.pass, [3, 4, 5, 6, 10]);
    aw.writer.table(G, "corner")!.set(x.pass, "next", [13], [11]);
    aw.writer.table(G, "face")!.set(x.pass, "corner", [3], [11]);
    x.commit();
    const before = labelRings(aw.reader, G);
    eq(before, "100,101,102 | 104,105,102 | 106,107,102", "删之后（活着的三张）");
    const s = f.freeze({ full: true }), files = await s.files(); f.confirm(s);
    const d = await inspect(memoryFiles(files), opts());
    eq(J([...d.blocking, ...d.droppable]), "[]", "再开没有问题");
    const g = await d.open();
    eq(labelRings(g.workpiece.reader, G), before, "再开之后每张面那一圈一样");
  });
});

// ---- 第 5 条：公共的随机走里加三条测试命令，每一下 readMesh 不抛
const MESH_REG: Registration = {
  name: "test-mesh",
  commands: (reg) => {
    const ixc = (name: string, of: string): ColumnInit => ({ spec: { name, type: "index", of, optional: true }, data: [] });
    reg.define({ name: "testMesh.setUp", tier: "low", doc: "Test only: gives an asset empty mesh tables.", params: { guid: { shape: { kind: "guid" }, doc: "Asset." } },
      run(w, p, a) {
        const g = a.guid as string;
        w.addTable(p, g, "point", 6, [{ spec: { name: "position", type: "f64", width: 3 }, data: Array.from({ length: 18 }, (_, i) => i) }]);
        w.addTable(p, g, "corner", 0, [ixc("point", "point"), ixc("face", "face"), ixc("next", "corner")]);
        w.addTable(p, g, "face", 0, [ixc("corner", "corner")]);
        w.addTable(p, g, "edge", 0, [{ spec: { name: "point", type: "index", of: "point", width: 2, optional: true }, data: [] }]);
        w.setTableNote(p, g, "unit.point.position", "1e-6 m");
      } });
    reg.define({ name: "testMesh.makeFace", tier: "low", doc: "Test only: adds a face over the given points.", params: { guid: { shape: { kind: "guid" }, doc: "Asset." }, points: { shape: { kind: "json" }, doc: "Point rows." } },
      run(w, p, a) {
        const g = a.guid as string, pts = a.points as number[], ft = w.table(g, "face"), ct = w.table(g, "corner");
        if (!ft || !ct || !Array.isArray(pts) || pts.length === 0) throw new Error("testMesh.makeFace: bad args");
        const [f] = ft.addRows(p, 1), cs = ct.addRows(p, pts.length);
        ct.set(p, "point", cs, pts); ct.set(p, "face", cs, cs.map(() => f)); ct.set(p, "next", cs, cs.map((_, i) => cs[(i + 1) % cs.length]));
        ft.set(p, "corner", [f], [cs[0]]);
      } });
    reg.define({ name: "testMesh.addCorner", tier: "low", doc: "Test only: adds a corner after a corner (add a row, set two cells).", params: { guid: { shape: { kind: "guid" }, doc: "Asset." }, after: { shape: { kind: "json" }, doc: "Corner row." }, point: { shape: { kind: "json" }, doc: "Point row." } },
      run(w, p, a) {
        const g = a.guid as string, ct = w.table(g, "corner"), c = Number(a.after);
        if (!ct || !ct.alive(c)) throw new Error("testMesh.addCorner: no such corner");
        const [n] = ct.addRows(p, 1);
        ct.set(p, "point", [n], [Number(a.point)]); ct.set(p, "face", [n], [ct.column("face")[c]]); ct.set(p, "next", [n], [ct.column("next")[c]]); ct.set(p, "next", [c], [n]);
      } });
    reg.define({ name: "testMesh.deleteFace", tier: "low", doc: "Test only: deletes a face and its corners.", params: { guid: { shape: { kind: "guid" }, doc: "Asset." }, face: { shape: { kind: "json" }, doc: "Face row." } },
      run(w, p, a) {
        const g = a.guid as string, ft = w.table(g, "face"), ct = w.table(g, "corner"), f = Number(a.face);
        if (!ft || !ct || !ft.alive(f)) throw new Error("testMesh.deleteFace: no such face");
        const dead: number[] = []; for (let c = 0; c < ct.end; c++) if (ct.alive(c) && ct.column("face")[c] === f) dead.push(c);
        if (dead.length) ct.removeRows(p, dead);
        ft.removeRows(p, [f]);
      } });
  },
};
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, MESH_REG] }, { conventions: {}, writtenBy: "mesh-read.test" });
}
describe("第二十七刀甲：公共的随机走", () => {
  it("第 5 条 加「造一张面 / 给面加角 / 删面」：每一下 readMesh 不抛；认得出的和认不出的都见过", () => {
    const seen = { mesh: 0, unreadable: 0, threw: 0 };
    const G = gid(1);
    const calls = (d: Document, r: () => number): Call => {
      if (!d.reader.domains(G).includes("face")) return { name: "testMesh.setUp", args: { guid: G } };
      const pick = (n: number) => Math.floor(r() * n), ft = d.reader.table(G, "face")!, ct = d.reader.table(G, "corner")!;
      switch (pick(4)) {
        case 0: case 1: return { name: "testMesh.makeFace", args: { guid: G, points: Array.from({ length: 1 + pick(5) }, () => pick(r() < 0.9 ? 6 : 9)) } };   // 偶尔指着不在的点
        case 2: return { name: "testMesh.addCorner", args: { guid: G, after: pick(ct.end + 1), point: pick(6) } };
        default: return { name: "testMesh.deleteFace", args: { guid: G, face: pick(ft.end + 1) } };
      }
    };
    const check = { name: "testMeshRead", run: (d: Document) => {
      try { const m = readMesh(meshTablesOf(d.reader, G)); seen[m.kind]++; } catch { seen.threw++; }
    } };
    const r = walkDocument({ make: maker, seeds: [1, 2, 3, 4, 5, 6], steps: 150, calls, actions: [check, check, check] });
    eq(r.steps, 900);
    eq(seen.threw, 0, "readMesh 一次都没抛");
    assert(seen.mesh > 20 && seen.unreadable > 5, `两种都见过：${J(seen)}`);
  });
});
