// lib/mesh/index.ts —— 大刀第二十七刀甲：认得出的网格，一处说（施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」甲第 1、2 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十七刀）。
// 「每张面的角照先后是哪几个」只在这里说；三角形的缓存问它。
// 只引 src/document-model/asset-workpiece 的类型；src/document-model/asset-workpiece、src/document-model/undo、src/catsup-file 不许引这里（守卫在 test/workpiece-view-imports-guard.test.ts）。肉身，不是元婴：这里错了，文档还是对的。
// 一份自由建模的几何里，行和行之间的关系全部是行号列：corner.point → point、corner.next → corner、corner.edge → edge、face.corner → corner（这张面的第一个角）、
// edge.point → point（宽 2）。角属于哪张面不是一列：从 face.corner 起顺着 next 走圈（BMesh 的 BMLoop.f）。
// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5；user 11-29：「都拿掉」）：这里不再查。真相六列在不在、样子对不对、点的单位、圈、角的边、边，
//   都由元婴里的几何类型（src/document-model/geometry-type）在每条命令之后和打开文件时查过；这里信它，只把圈读出来。
//   真相六列的单子（原来的 MESH_COLUMNS）也不在这里：要这几列的名字问几何类型的登记（MESH_GEOMETRY_TYPE.truthColumns）。
//   上岸表第 112 件（2026-11-30，Claude Fable 5.2）：规矩挂在每条指令之后，发布出去的每一帧都查过；原来留着的「走一圈的步数不超过角的行数」那一条防死循环拿掉了。
//   一条命令跑到一半的样子没查过：命令自己不许拿没写完的几何来问这里。
import type { AssetReader, Guid } from "../../src/document-model/asset-workpiece/index.ts";
import { attributeTablesOf, type AttributeNumbers, type AttributeTables } from "../../src/utilities/attribute-tables/index.ts";
import { unitEntry } from "../../src/utilities/units/index.ts";   // 单位的登记册（上岸表第 62、97 件）

/** 一份只读的图元表、读出来的一列：形状住小库 src/utilities/attribute-tables（修改器工单第 1 刀，2026-12-07 Claude Fable 5.2：这个形状不是多边形网格独有的）。
 *  MeshTables / MeshNumbers 是老名字，新写的代码直接用那边的 AttributeTables。 */
export type MeshTables = AttributeTables;
export type MeshNumbers = AttributeNumbers;
/** 每张面的角，照环的先后。 */
export interface FaceRings {
  /** 第 f 张面的角是 corners 里 start[f] 到 start[f + 1] 这一段（死的面 = 空）。长度 = 面的行数 + 1。 */
  readonly start: Int32Array;
  /** 角的行号。一张面的第一个 = face.corner 指着的那个，后面照 corner.next 走。 */
  readonly corners: Int32Array;
  /** 有洞才给；同一张面的洞按洞行号排列，洞首是 corners 中的绝对下标。 */
  readonly firstHole?: Int32Array;
  readonly holeAt?: Int32Array;
}
/** 点的位置那一列：一米是多少格（列里的数 ÷ 它 = 米）。照这一列自己写的单位查度量衡小库的登记册（上岸表第 97 件）。
 *  这一列在、单位是登记过的长度，由几何类型和 attribute-unit 保证；查不到 = 抛（只会是程序的毛病）。读点的位置要换成米的地方都问它，不自己写常数。 */
export function pointPositionPerMeter(t: MeshTables): number {
  const unit = t.columns("point").find((x) => x.name === "position")?.unit;
  const u = unitEntry(unit);
  if (!u) throw new Error(`point.position unit ${JSON.stringify(unit)} is not registered`);
  return u.perSI;
}
/** 同上，直接从 asset 那一层问。 */
export function pointPositionPerMeterOf(r: AssetReader, g: Guid): number { return pointPositionPerMeter(meshTablesOf(r, g)); }

/** 每张面的角，照圈的先后。几何必须是几何类型 mesh 的规矩查过的样子（见文件头）。第一个角是 −1 的面 = 没有角的面（空的一段）。 */
export function readMesh(t: MeshTables): FaceRings {
  return readFaceRings(t, false);
}

/** 只在认得洞表的几何上读 hole。每张面的角先排外圈，再排洞。 */
export function readPlanarBrepRings(t: AttributeTables): FaceRings {
  return readFaceRings(t, true);
}

function readFaceRings(t: AttributeTables, withHoles: boolean): FaceRings {
  const nF = t.rows("face");
  const cn = t.column("corner", "next"), fc = t.column("face", "corner");
  const start = new Int32Array(nF + 1), ring: number[] = [];
  const holes = withHoles ? holesByFace(t) : null;
  const firstHole = holes ? new Int32Array(nF + 1) : undefined;
  const holeAt: number[] = [];
  for (let f = 0; f < nF; f++) {
    start[f] = ring.length;
    if (firstHole) firstHole[f] = holeAt.length;
    if (!t.alive("face", f) || fc[f] === -1) continue;
    appendRing(fc[f]);
    const faceHoles = holes?.get(f);
    if (!faceHoles) continue;
    for (const c of faceHoles) {
      holeAt.push(ring.length);
      appendRing(c);
    }
  }
  start[nF] = ring.length;
  const corners = Int32Array.from(ring);
  if (!firstHole) return { start, corners };
  firstHole[nF] = holeAt.length;
  return { start, corners, firstHole, holeAt: Int32Array.from(holeAt) };

  function appendRing(c0: number): void {
    let c = c0;
    do { ring.push(c); c = cn[c]; } while (c !== c0);
  }
}

function holesByFace(t: AttributeTables): Map<number, number[]> | null {
  const nH = t.rows("hole");
  if (!nH) return null;
  const face = t.column("hole", "face"), corner = t.column("hole", "corner");
  const holes = new Map<number, number[]>();
  for (let h = 0; h < nH; h++) {
    if (!t.alive("hole", h)) continue;
    const list = holes.get(face[h]);
    if (list) list.push(corner[h]);
    else holes.set(face[h], [corner[h]]);
  }
  return holes.size ? holes : null;
}

/** 从 asset 那一层读的面和一个 GUID 拼出一份只读的图元表：老名字，实现在小库 src/utilities/attribute-tables 的 attributeTablesOf（只有一份）。 */
export const meshTablesOf: (r: AssetReader, g: Guid) => MeshTables = attributeTablesOf;

/** 标记列（bool 这类）标没标（显示、吸附对象都用：藏着的面 / 边、锐边……；上岸表第 64 件从显示搬来，edited 2026-11-28 by Claude Fable 5.2）：
 *  不是零就算标着；表里没有这一列 = 都没标；行号 ≥ rows 什么都没标。 */
export function markerOf(geo: MeshTables, domain: string, name: string, rows: number): (r: number) => boolean {
  if (!geo.domains().includes(domain) || !geo.columns(domain).some((c) => c.name === name)) return () => false;
  const v = geo.column(domain, name);
  return (r) => r < rows && v[r] !== 0;
}
