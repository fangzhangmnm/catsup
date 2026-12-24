// experiments/20261221-planar-brep-acceptance/acceptance.ts —— BRep 工单第 9、10 刀的验收测试，和施工的会话写的那一份（test/planar-brep-geometry-type.test.ts）互不相干。
// 开发用，不在常驻的那一套里（user 2026-12-21：测试有预算，这一类不进总的测试集）。单跑：node experiments/20261221-planar-brep-acceptance/run.mjs（约 2 秒）。
// created 2026-12-21 by Claude Fable 5.2（user：「测试也是得用你自己的，第九刀也是你独立写测试」）。
// 依据只有数据契约 ai-docs/20261220-planar-brep-data-contract.md 第二、四节和设计清单第 4 节；不走文件，样本全部经文档的命令搭出来。
// edited 2026-12-24 by Claude Code（BRep 第 27 刀）：契约第二节多了 face.front_clockwise、point.group、group.axes 三列，第四节多了【试行】的「同一张面的不同圈不共点」，列名单和 ORACLE 跟着加。
// 第 9 刀：算出来的对照。下面的 ORACLE 是照契约第四节从头写的整份检查（笨办法）；随机往表里改一处、几处，
//   元婴收不收 = ORACLE 说改完合不合法。元婴那一侧每条命令之后只查碰过的行，这里拿整份查去对它。
// 第 10 刀：经「选」的口点、换、取消、撤销、存了再开；建出来的 selected 列和 active 表的声明和登记册里的一样，和 mesh 的一样。
import { assert, describe, eq, it } from "../../test/runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../../src/document-model/document/index.ts";
import type { AssetWriter, Guid } from "../../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../../src/document-model/command-registry/index.ts";
import { activeSelectionOf, builtinColumnOf, builtinTableOf, MESH_GEOMETRY_TYPE, PLANAR_BREP_GEOMETRY_TYPE } from "../../src/document-model/geometry-type/index.ts";
import { clickCalls, selectionView, wholeLayerCalls } from "../../src/systems/select/index.ts";
import type { PickHit } from "../../src/systems/pick/index.ts";
import { memoryFiles } from "../../src/catsup-file/index.ts";
import { inspectDocument, savedFiles } from "../../test/document-file-kit.ts";

export const DEF = "00000000-0000-4000-8000-0000000000b1" as Guid, MESH = "00000000-0000-4000-8000-0000000000b2" as Guid, SCENE = "00000000-0000-4000-8000-0000000000b3" as Guid;
const L = 2 ** 52;

// ── 测试自己的一条命令：一条命令里往几张表上加行、写格、删行（契约里角要有主人、主人要有角，分几条命令搭不出来） ──
type Op =
  | { readonly domain: string; readonly add: number; readonly values: Readonly<Record<string, readonly number[]>> }
  | { readonly domain: string; readonly set: string; readonly rows: readonly number[]; readonly values: readonly number[] }
  | { readonly domain: string; readonly remove: readonly number[] };
const OPS_REGISTRATION = Object.freeze({
  name: "acceptance-table-ops",
  commands(reg: CommandRegistry<AssetWriter>): void {
    reg.define({ name: "acceptance.table_ops", run(w, p, a) {
      for (const op of (a as { ops: Op[] }).ops) {
        const t = w.table(DEF, op.domain)!;
        if ("add" in op) t.addRows(p, op.add, op.values);
        else if ("set" in op) t.set(p, op.set, op.rows, op.values);
        else t.removeRows(p, op.remove);
      }
      return null;
    } });
  },
});
export function newDocument(): Document {
  let n = 0;
  return createDocument({ types: STANDARD_TYPES, registrations: [...STANDARD_REGISTRATIONS, OPS_REGISTRATION], sources: { mintEtag: () => `e${++n}`, now: () => "now" } });
}
export const ops = (d: Document, list: readonly Op[]): void => { d.runGesture([{ name: "acceptance.table_ops", args: { ops: list } }]); };

// ── 样本：4 × 4 的墙（面 0）开 2 × 2 的窗（洞 0），窗上装玻璃（面 1）。坐标是格数 ──
//   点 0–3 = 墙的四角（逆时针），4–7 = 窗的四角（逆时针）。边 0–3 外框，4–7 窗框。
//   角 0–3 墙的外圈；8–11 玻璃（逆时针走窗框）；4–7 墙的洞（顺时针走窗框）。
const PLANE = [0, 0, 0, 1000, 0, 0, 0, 1000, 0];
export function wallWithWindow(d: Document): void {
  d.runGesture([{ name: "document.asset.add", args: { asset: DEF, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  ops(d, [
    { domain: "point", add: 8, values: { position: [0, 0, 0, 4000, 0, 0, 4000, 4000, 0, 0, 4000, 0, 1000, 1000, 0, 3000, 1000, 0, 3000, 3000, 0, 1000, 3000, 0] } },
    { domain: "edge", add: 8, values: { point: [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4] } },
    { domain: "corner", add: 12, values: {
      point: [0, 1, 2, 3, /* 洞：顺时针 */ 4, 7, 6, 5, /* 玻璃：逆时针 */ 4, 5, 6, 7],
      next: [1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8],
      edge: [0, 1, 2, 3, 7, 6, 5, 4, 4, 5, 6, 7],
    } },
    { domain: "face", add: 2, values: { corner: [0, 8], plane: [...PLANE, ...PLANE] } },
    { domain: "hole", add: 1, values: { face: [0], corner: [4] } },
  ]);
}

// ── ORACLE：照契约第四节从头写的整份检查。只读一份普通的数组，和元婴的代码不共用任何东西 ──
interface Model { alive: Record<string, boolean[]>; position: number[]; plane: number[]; edgePoint: number[]; cPoint: number[]; cNext: number[]; cEdge: number[]; fCorner: number[]; hFace: number[]; hCorner: number[] }
function modelOf(d: Document): Model {
  const r = d.reader, m: Model = { alive: {}, position: [], plane: [], edgePoint: [], cPoint: [], cNext: [], cEdge: [], fCorner: [], hFace: [], hCorner: [] };
  for (const domain of ["point", "edge", "corner", "face", "hole"]) {
    const t = r.table(DEF, domain)!;
    m.alive[domain] = Array.from({ length: t.end }, (_, i) => t.alive(i));
  }
  const col = (domain: string, name: string) => Array.from(r.table(DEF, domain)!.column(name));
  m.position = col("point", "position"); m.plane = col("face", "plane"); m.edgePoint = col("edge", "point");
  m.cPoint = col("corner", "point"); m.cNext = col("corner", "next"); m.cEdge = col("corner", "edge");
  m.fCorner = col("face", "corner"); m.hFace = col("hole", "face"); m.hCorner = col("hole", "corner");
  return m;
}
function legal(m: Model): boolean {
  const live = (domain: string, row: number) => Number.isInteger(row) && row >= 0 && m.alive[domain][row] === true;
  const rows = (domain: string) => m.alive[domain].map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  const grid = (x: number) => Number.isInteger(x) && Math.abs(x) <= L;
  for (const p of rows("point")) for (let k = 0; k < 3; k++) if (!grid(m.position[3 * p + k])) return false;
  for (const f of rows("face")) for (let k = 0; k < 9; k++) if (!grid(m.plane[9 * f + k])) return false;
  const pairs = new Set<string>();
  for (const e of rows("edge")) {
    const a = m.edgePoint[2 * e], b = m.edgePoint[2 * e + 1];
    if (!live("point", a) || !live("point", b) || a === b) return false;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (pairs.has(key)) return false;
    pairs.add(key);
  }
  const before = new Map<number, number>();
  for (const c of rows("corner")) {
    const p = m.cPoint[c], n = m.cNext[c], e = m.cEdge[c];
    if (!live("point", p) || !live("corner", n) || !live("edge", e)) return false;
    const q = m.cPoint[n], a = m.edgePoint[2 * e], b = m.edgePoint[2 * e + 1];
    if (!((a === p && b === q) || (a === q && b === p))) return false;
    before.set(n, (before.get(n) ?? 0) + 1);
  }
  for (const c of rows("corner")) if (before.get(c) !== 1) return false;   // 每个角正好在一圈上
  const owners = new Map<number, number>();
  for (const f of rows("face")) { if (!live("corner", m.fCorner[f])) return false; owners.set(m.fCorner[f], (owners.get(m.fCorner[f]) ?? 0) + 1); }
  for (const h of rows("hole")) {
    if (!live("face", m.hFace[h]) || !live("corner", m.hCorner[h])) return false;
    owners.set(m.hCorner[h], (owners.get(m.hCorner[h]) ?? 0) + 1);
  }
  const seen = new Set<number>();
  for (const start of rows("corner")) {
    if (seen.has(start)) continue;
    let size = 0, owned = 0;
    for (let c = start; !seen.has(c); c = m.cNext[c]) { seen.add(c); size++; owned += owners.get(c) ?? 0; }
    if (size < 3 || owned !== 1) return false;
  }
  // 【试行】同一张面的不同圈不共点；同一圈经过一个点两次照许
  const pointsOf = (start: number) => { const on = new Set([m.cPoint[start]]); for (let c = m.cNext[start]; c !== start; c = m.cNext[c]) on.add(m.cPoint[c]); return on; };
  for (const f of rows("face")) {
    const rings = [m.fCorner[f], ...rows("hole").filter((h) => m.hFace[h] === f).map((h) => m.hCorner[h])].map(pointsOf);
    if (rings.reduce((sum, on) => sum + on.size, 0) !== new Set(rings.flatMap((on) => [...on])).size) return false;
  }
  return true;
}
/** 把一串改动照同样的意思做在模型上（加的行排在末尾，删的行变成死的）。 */
function applied(m: Model, list: readonly Op[]): Model {
  const x: Model = JSON.parse(JSON.stringify(m));
  const store: Record<string, [number[], number]> = {
    "point.position": [x.position, 3], "face.plane": [x.plane, 9], "edge.point": [x.edgePoint, 2], "corner.point": [x.cPoint, 1], "corner.next": [x.cNext, 1],
    "corner.edge": [x.cEdge, 1], "face.corner": [x.fCorner, 1], "hole.face": [x.hFace, 1], "hole.corner": [x.hCorner, 1],
  };
  for (const op of list) {
    if ("add" in op) {
      for (let i = 0; i < op.add; i++) x.alive[op.domain].push(true);
      for (const [name, values] of Object.entries(op.values)) store[`${op.domain}.${name}`][0].push(...values);
    } else if ("set" in op) {
      const [data, width] = store[`${op.domain}.${op.set}`];
      op.rows.forEach((row, i) => { for (let k = 0; k < width; k++) data[row * width + k] = op.values[i * width + k]; });
    } else for (const row of op.remove) x.alive[op.domain][row] = false;
  }
  return x;
}
const sameModel = (a: Model, b: Model): boolean => {
  if (JSON.stringify(a.alive) !== JSON.stringify(b.alive)) return false;
  const eqLive = (domain: string, width: number, p: number[], q: number[]) => a.alive[domain].every((on, row) => !on || p.slice(row * width, row * width + width).every((v, k) => Object.is(v, q[row * width + k])));
  return eqLive("point", 3, a.position, b.position) && eqLive("face", 9, a.plane, b.plane) && eqLive("edge", 2, a.edgePoint, b.edgePoint) && eqLive("corner", 1, a.cPoint, b.cPoint)
    && eqLive("corner", 1, a.cNext, b.cNext) && eqLive("corner", 1, a.cEdge, b.cEdge) && eqLive("face", 1, a.fCorner, b.fCorner) && eqLive("hole", 1, a.hFace, b.hFace) && eqLive("hole", 1, a.hCorner, b.hCorner);
};

// ── 随机的改动 ──
function rng(seed: number): () => number { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function randomOps(m: Model, rnd: () => number): Op[] {
  const int = (n: number) => Math.floor(rnd() * n);
  const rows = (domain: string) => m.alive[domain].map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  const pick = (domain: string): number | null => { const r = rows(domain); return r.length ? r[int(r.length)] : null; };
  const any = (domain: string): number => (rnd() < 0.08 ? -1 : int(m.alive[domain].length + (rnd() < 0.05 ? 1 : 0)));   // 多半是有的行号，偶尔 −1、偶尔越界、可能是死的
  const coordinate = (): number => [int(9000) - 4500, 0.5, L, -L, L + 2, -L - 2, NaN, int(7)][int(8)];
  const one = (): Op | null => {
    switch (int(15)) {
      case 0: { const c = pick("corner"); return c === null ? null : { domain: "corner", set: "next", rows: [c], values: [any("corner")] }; }
      case 1: { const c = pick("corner"); return c === null ? null : { domain: "corner", set: "point", rows: [c], values: [any("point")] }; }
      case 2: { const c = pick("corner"); return c === null ? null : { domain: "corner", set: "edge", rows: [c], values: [any("edge")] }; }
      case 3: { const e = pick("edge"); return e === null ? null : { domain: "edge", set: "point", rows: [e], values: rnd() < 0.4 ? [m.edgePoint[2 * e + 1], m.edgePoint[2 * e]] : [any("point"), any("point")] }; }
      case 4: { const f = pick("face"); return f === null ? null : { domain: "face", set: "corner", rows: [f], values: [any("corner")] }; }
      case 5: { const h = pick("hole"); return h === null ? null : { domain: "hole", set: "corner", rows: [h], values: [any("corner")] }; }
      case 6: { const h = pick("hole"); return h === null ? null : { domain: "hole", set: "face", rows: [h], values: [any("face")] }; }
      case 7: { const p = pick("point"); return p === null ? null : { domain: "point", set: "position", rows: [p], values: [coordinate(), coordinate(), coordinate()] }; }
      case 8: { const f = pick("face"); return f === null ? null : { domain: "face", set: "plane", rows: [f], values: Array.from({ length: 9 }, () => (rnd() < 0.8 ? int(5000) : coordinate())) }; }
      case 9: { const domain = ["point", "edge", "corner", "face", "hole"][int(5)], row = pick(domain); return row === null ? null : { domain, remove: [row] }; }
      case 10: return { domain: "point", add: 1, values: { position: [int(100), int(100), rnd() < 0.2 ? 0.25 : int(100)] } };   // 孤点：元婴不管
      case 11: return { domain: "edge", add: 1, values: { point: [any("point"), any("point")] } };
      case 12: return { domain: "hole", add: 1, values: { face: [any("face")], corner: [any("corner")] } };
      case 13: return { domain: "face", add: 1, values: { corner: [any("corner")], plane: PLANE } };
      default: return { domain: "corner", add: 1, values: { point: [any("point")], next: [any("corner")], edge: [any("edge")] } };
    }
  };
  const list: Op[] = [];
  for (let k = rnd() < 0.7 ? 1 : 2 + int(2); k > 0; k--) { const op = one(); if (op) list.push(op); }
  return list;
}
/** 几样成套的、合法的改动（单格乱改很少碰得出合法的结构变化）。 */
function structuralOps(m: Model, rnd: () => number): Op[] | null {
  const int = (n: number) => Math.floor(rnd() * n), nP = m.alive.point.length, nE = m.alive.edge.length, nC = m.alive.corner.length;
  const livePoints = m.alive.point.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
  switch (int(5)) {
    case 4: {   // 两个角的圈（沿同一条边去了又回）带一张面：别的规矩都过，只违反「一圈至少三个角」
      const e = m.alive.edge.findIndex((x) => x);
      if (e < 0) return null;
      return [
        { domain: "corner", add: 2, values: { point: [m.edgePoint[2 * e], m.edgePoint[2 * e + 1]], next: [nC + 1, nC], edge: [e, e] } },
        { domain: "face", add: 1, values: { corner: [nC], plane: PLANE } },
      ];
    }
    case 0: {   // 一张新的三角面：三个新点、三条新边、三个新角
      const o = int(50) * 10;
      return [
        { domain: "point", add: 3, values: { position: [o, 9000, 0, o + 5, 9000, 0, o, 9005, 0] } },
        { domain: "edge", add: 3, values: { point: [nP, nP + 1, nP + 1, nP + 2, nP + 2, nP] } },
        { domain: "corner", add: 3, values: { point: [nP, nP + 1, nP + 2], next: [nC + 1, nC + 2, nC], edge: [nE, nE + 1, nE + 2] } },
        { domain: "face", add: 1, values: { corner: [nC + int(3)], plane: PLANE } },
      ];
    }
    case 1: {   // 把一个洞连它的一圈角拆掉（边留着，成了没有面的边）
      const h = m.alive.hole.findIndex((a) => a);
      if (h < 0) return null;
      const ring: number[] = [];
      for (let c = m.hCorner[h]; !ring.includes(c); c = m.cNext[c]) ring.push(c);
      return [{ domain: "hole", remove: [h] }, { domain: "corner", remove: ring }];
    }
    case 2: {   // 主人换成同一圈上的另一个角
      const f = m.alive.face.findIndex((a) => a);
      return f < 0 ? null : [{ domain: "face", set: "corner", rows: [f], values: [m.cNext[m.fCorner[f]]] }];
    }
    default: {  // 两个还没有边的点之间加一条边
      if (livePoints.length < 2) return null;
      const a = livePoints[int(livePoints.length)], b = livePoints[int(livePoints.length)];
      return a === b ? null : [{ domain: "edge", add: 1, values: { point: [a, b] } }];
    }
  }
}

describe("planar_brep 验收 · 第 9 刀（独立写的）", () => {
  it("document.asset.add 建出契约第二节的十二列真相，单位是 1 µm 的格；边上登记的软硬标记只有 smooth", () => {
    const d = newDocument();
    d.runGesture([{ name: "document.asset.add", args: { asset: DEF, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
    const want: Record<string, string[]> = { point: ["position", "group"], edge: ["point"], corner: ["point", "next", "edge"], face: ["corner", "plane", "front_clockwise"], hole: ["face", "corner"], group: ["axes"] };
    for (const [domain, names] of Object.entries(want)) {
      const columns = d.reader.table(DEF, domain)?.columns() ?? [];
      for (const name of names) assert(columns.some((c) => c.name === name), `${domain}.${name} 应该建好`);
    }
    const unit = (domain: string, name: string) => d.reader.table(DEF, domain)!.columns().find((c) => c.name === name)!.unit;
    eq(unit("point", "position"), unit("face", "plane"), "位置和平面同一句单位");
    assert(/^1e-6 m$/.test(String(unit("point", "position"))), `单位是 1 µm 的格，读到 ${unit("point", "position")}`);
    eq(PLANAR_BREP_GEOMETRY_TYPE.version.major, 2, "号 2.x");
    assert(builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, "edge", "smooth") !== null, "边上登记了 smooth");
    eq(builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, "edge", "sharp_edge"), null, "边上不登记 sharp_edge（user 12-21）");
    eq(builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, "hole", "selected"), null, "洞没有自己的选区");
    eq(d.checkRules().length, 0);
  });

  it("墙开窗、装玻璃的样本过规矩；我的整份检查也说合法", () => {
    const d = newDocument();
    wallWithWindow(d);
    eq(d.checkRules().length, 0);
    assert(legal(modelOf(d)), "ORACLE 应该说样本合法");
  });

  it("随机改动：元婴收不收 = 照契约从头查合不合法；被拒的一格都没变；收了的整份规矩照旧过", () => {
    let accepted = 0, refused = 0, wrongAccept = 0, wrongRefuse = 0;
    const firstWrong: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const d = newDocument(), rnd = rng(seed * 7919);
      wallWithWindow(d);
      for (let step = 0; step < 150; step++) {
        const before = modelOf(d);
        const list = (rnd() < 0.25 ? structuralOps(before, rnd) : null) ?? randomOps(before, rnd);
        if (!list.length) continue;
        const want = legal(applied(before, list));
        let took = true;
        try { ops(d, list); } catch { took = false; }
        const after = modelOf(d);
        if (took) {
          accepted++;
          if (!want) { wrongAccept++; if (firstWrong.length < 3) firstWrong.push(`收了不该收的 seed ${seed} step ${step}: ${JSON.stringify(list)}`); }
          // 删行时容器把后面的行挪上来、指着它们的行号跟着改（行号不是身份），所以带删行的改动不逐格比：比活着的行数，再拿 ORACLE 查实际的样子
          const predicted = applied(before, list), count = (x: Model) => JSON.stringify(Object.entries(x.alive).map(([k, v]) => [k, v.filter(Boolean).length]));
          if (list.some((op) => "remove" in op)) { eq(count(after), count(predicted), `seed ${seed} step ${step}: 活着的行数`); eq(legal(after), want, `seed ${seed} step ${step}: 实际的样子照契约查`); }
          else assert(sameModel(after, predicted), `seed ${seed} step ${step}: 收了之后表里的样子和改动对不上 ${JSON.stringify(list)}`);
          eq(d.checkRules().length, 0, `seed ${seed} step ${step}: 收了之后整份规矩要过`);
        } else {
          refused++;
          if (want) { wrongRefuse++; if (firstWrong.length < 3) firstWrong.push(`拒了不该拒的 seed ${seed} step ${step}: ${JSON.stringify(list)}`); }
          assert(sameModel(after, before), `seed ${seed} step ${step}: 被拒之后有格变了`);
        }
        if (took && !want) break;   // 状态已经不合法，这一粒种子不往下走
      }
    }
    assert(accepted > 300 && refused > 300, `两边都要走到：收 ${accepted}、拒 ${refused}`);
    eq(wrongAccept + wrongRefuse, 0, `对不上的 ${wrongAccept + wrongRefuse} 处（收错 ${wrongAccept}、拒错 ${wrongRefuse}）：\n${firstWrong.join("\n")}`);
  });

  it("撤销到头 = 开头的样子；重做到头 = 走完的样子", () => {
    const d = newDocument(), rnd = rng(20261221);
    wallWithWindow(d);
    const start = modelOf(d);
    let steps = 0;
    for (let i = 0; i < 80; i++) {
      const list = (rnd() < 0.5 ? structuralOps(modelOf(d), rnd) : null) ?? randomOps(modelOf(d), rnd);
      if (!list.length) continue;
      try { ops(d, list); steps++; } catch { /* 被拒 */ }
    }
    const end = modelOf(d);
    assert(steps > 10, `要真的走过几步，走了 ${steps}`);
    for (let i = 0; i < steps; i++) assert(d.undo(), "撤得动");
    assert(sameModel(modelOf(d), start), "撤到头 = 开头");
    eq(d.checkRules().length, 0);
    while (d.redo()) { /* 到头 */ }
    assert(sameModel(modelOf(d), end), "重做到头 = 走完");
    eq(d.checkRules().length, 0);
  });

  it("存了再开：九列真相逐格一样，规矩照过", async () => {
    const d = newDocument();
    wallWithWindow(d);
    const door = await inspectDocument(memoryFiles(await savedFiles(d)), { registrations: [...STANDARD_REGISTRATIONS, OPS_REGISTRATION], sources: { mintEtag: () => "again", now: () => "now" } });
    eq(door.blocking.length, 0, "没有挡着的问题");
    const again = door.open();
    assert(sameModel(modelOf(again), modelOf(d)), "开回来一样");
    eq(again.checkRules().length, 0);
  });
});

// ── 第 10 刀 ──
const hit = (asset: Guid, domain: PickHit["domain"], row: number): PickHit => ({ path: [], asset, domain, row, at: { x: 0, y: 0, z: 0 }, locked: false, selectLocked: false });
function sceneOn(d: Document, root: Guid): void {
  d.runGesture([{ name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: root } }, view_layer: { selected: [], active: null } } } }]);
}
const declaration = (d: Document, asset: Guid, domain: string, name: string) => {
  const c = d.reader.table(asset, domain)?.columns().find((x) => x.name === name);
  return c ? JSON.stringify(c, Object.keys(c).sort()) : null;
};
const dropColumns = (d: Document, asset: Guid): void => {
  for (const domain of ["point", "edge", "face"]) if (declaration(d, asset, domain, "selected")) d.runGesture([{ name: "document.asset.delete_attribute", args: { asset, domain, attribute: "selected" } }]);
};

describe("planar_brep 验收 · 第 10 刀（独立写的）", () => {
  it("点、边、面：点选、换选、加选、点掉、全不选，Active Selection 跟着；每一步规矩都过", () => {
    const d = newDocument();
    wallWithWindow(d); sceneOn(d, DEF); dropColumns(d, DEF);
    const click = (domain: PickHit["domain"], row: number, mode: "replace" | "toggle") => { const calls = clickCalls(d.reader, SCENE, [], hit(DEF, domain, row), mode); if (calls.length) d.runGesture(calls); eq(d.checkRules().length, 0); };
    const view = () => { const v = selectionView(d.reader, SCENE, [])!; return JSON.stringify({ point: v.point, edge: v.edge, face: v.face, active: v.active }); };
    click("point", 5, "replace");
    eq(view(), JSON.stringify({ point: [5], edge: [], face: [], active: { domain: "point", row: 5 } }), "点选一个点");
    click("edge", 6, "replace");
    eq(view(), JSON.stringify({ point: [], edge: [6], face: [], active: { domain: "edge", row: 6 } }), "换成一条窗框的边");
    click("face", 1, "toggle");
    eq(view(), JSON.stringify({ point: [], edge: [6], face: [1], active: { domain: "face", row: 1 } }), "加选玻璃");
    click("face", 0, "toggle");
    eq(view(), JSON.stringify({ point: [], edge: [6], face: [0, 1], active: { domain: "face", row: 0 } }), "加选带洞的墙");
    click("face", 0, "toggle");
    eq(view(), JSON.stringify({ point: [], edge: [6], face: [1], active: null }), "把活动的那一个点掉 = 清空活动项");
    d.runGesture(wholeLayerCalls(d.reader, SCENE, [], "all", () => true));
    eq(selectionView(d.reader, SCENE, [])!.face.length, 2, "全选：两张面");
    eq(selectionView(d.reader, SCENE, [])!.edge.length, 8, "全选：八条边");
    d.runGesture(wholeLayerCalls(d.reader, SCENE, [], "none", () => true));
    eq(view(), JSON.stringify({ point: [], edge: [], face: [], active: null }), "全不选");
    eq(d.checkRules().length, 0);
  });

  it("第一次选时建出来的 selected 列、active 表的声明 = 登记册里的那一份，和 mesh 上建出来的一样", () => {
    const d = newDocument();
    wallWithWindow(d); sceneOn(d, DEF); dropColumns(d, DEF);
    for (const domain of ["point", "edge", "face"] as const) d.runGesture(clickCalls(d.reader, SCENE, [], hit(DEF, domain, 0), "toggle"));
    const m = newDocument();
    m.runGesture([{ name: "document.asset.add", args: { asset: MESH, type: "definitions", properties: { geometry_type: { value: "mesh" } } } }]);
    for (const domain of ["point", "edge", "face"] as const) {
      const got = d.reader.table(DEF, domain)!.columns().find((c) => c.name === "selected")!;
      const registered = builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, domain, "selected")!;
      eq(got.type, registered.type, `${domain}.selected 的种类`);
      eq(JSON.stringify(got.inheritance), JSON.stringify(registered.inheritance), `${domain}.selected 的继承规则带齐了`);
      eq(JSON.stringify(registered), JSON.stringify(builtinColumnOf(MESH_GEOMETRY_TYPE, domain, "selected")), `${domain}.selected 的声明和 mesh 同一份`);
    }
    eq(JSON.stringify(builtinTableOf(PLANAR_BREP_GEOMETRY_TYPE, "active")), JSON.stringify(builtinTableOf(MESH_GEOMETRY_TYPE, "active")), "active 表的声明和 mesh 同一份");
    eq(JSON.stringify(PLANAR_BREP_GEOMETRY_TYPE.builtinTables), JSON.stringify(MESH_GEOMETRY_TYPE.builtinTables));
    eq(d.checkRules().length, 0);
  });

  it("撤销一步一步回去；存了再开选区和活动项还在", async () => {
    const d = newDocument();
    wallWithWindow(d); sceneOn(d, DEF); dropColumns(d, DEF);
    const view = (x: Document) => { const v = selectionView(x.reader, SCENE, [])!; return JSON.stringify({ point: v.point, edge: v.edge, face: v.face, active: v.active }); };
    const seen = [view(d)];
    for (const [domain, row] of [["point", 2], ["edge", 4], ["face", 1], ["point", 7]] as const) { d.runGesture(clickCalls(d.reader, SCENE, [], hit(DEF, domain, row), "toggle")); seen.push(view(d)); }
    eq(JSON.stringify(activeSelectionOf(d.reader, DEF)), JSON.stringify({ domain: "point", row: 7 }));
    const again = (await inspectDocument(memoryFiles(await savedFiles(d)), { registrations: [...STANDARD_REGISTRATIONS, OPS_REGISTRATION], sources: { mintEtag: () => "again", now: () => "now" } })).open();
    eq(view(again), seen[seen.length - 1], "开回来选区一样");
    eq(again.checkRules().length, 0);
    for (let i = seen.length - 2; i >= 0; i--) { assert(d.undo(), "撤得动"); eq(view(d), seen[i], `撤到第 ${i} 步`); eq(d.checkRules().length, 0); }
  });

  it("规矩：活动项指着没选中的行 = 拒", () => {
    const d = newDocument();
    wallWithWindow(d); sceneOn(d, DEF); dropColumns(d, DEF);
    d.runGesture(clickCalls(d.reader, SCENE, [], hit(DEF, "face", 1), "replace"));
    let refused = false;
    try { d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: DEF, domain: "face", attribute: "selected", indices: [1], values: [0] } }]); } catch { refused = true; }
    assert(refused, "活动的那张面不许直接取消选中");
    eq(JSON.stringify(selectionView(d.reader, SCENE, [])!.face), "[1]", "被拒之后没变");
  });
});
