// src/freeform/mesh-read.ts —— 自由建模一样东西读的那一份索引，照戳留一份（名单上叫 MeshRead；第六十一刀丙，设计 ai-docs/20261127-freeform-read-side-design.md 第四节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。取代「切好的那一份」（这一刀删了）：留着的只有要扫整张表才答得出的——
//   · 读不读得懂（readMesh 的结论；不懂 = 原因），每张面的一圈角（readMesh 交的，照先后）；
//   · 反过来查（点上的角、点上的边；reverse-lookup.ts 的 ReverseIndex，普通数据）；
//   · 每个环上位置起头的那条边（ringEdge）、一条边上走过的环上位置（照数：一张面走两次就两个；edgeStart / edgeCorner）——显示成批地读；
//   · 边上的结构毛病（problem：活着的边两头空着、指着不在的点 / 死了的点）：显示照它说读不懂（和改之前一样），读的口（MeshView）不管它。
// 边的号：小于 nE = 边表的行号；从 nE 起 = 面上有、边表里没有的边（「补出来的」），不是行号，两头在 extraEnds，只在这份成批的数据里出现。
// 位置、标记、藏没藏都不留：读的人当场读表（流）。留着的是普通数据（没有函数），拿到的人只读、不改。不承重。
// 一样东西不在了 / 号变过：照 document 的 addPerAsset 的规矩放掉；这一步里写过 = 现算不留（拖点时每帧重建：障碍③，等 user 定）。
// 名单拍照 = 摘要：每个数组的长度 + 散列（FNV-1a，按字节）。形状照 document 的 derived.addPerAsset 交回的那一个写（新的线里别处不许 import lib/document）。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import { meshTablesOf, readMesh, type MeshTables } from "../../lib/mesh/index.ts";
import { buildReverseIndex, type ReverseIndex } from "./kernel/reverse-lookup.ts";

export interface MeshReadOk {
  readonly kind: "ok";
  /** 算的时候四张表的末尾。 */
  readonly nP: number; readonly nC: number; readonly nF: number; readonly nE: number;
  /** 第 f 张面的一圈角 = corners[start[f] .. start[f + 1])（环上的位置；corners 里是角的行号）。死的面 = 空。 */
  readonly start: Int32Array; readonly corners: Int32Array;
  readonly rev: ReverseIndex;
  /** 环上位置起头的那条边的号（见文件头「边的号」）；不进邻接的面（不到三个角）= −1。 */
  readonly ringEdge: Int32Array;
  /** 补出来的第 k 条边（号 = nE + k）两头的点。 */
  readonly extraEnds: Int32Array;
  /** 号为 e 的边上走过的环上位置 = edgeCorner[edgeStart[e] .. edgeStart[e + 1])，照位置升序（= 照面的行号）。 */
  readonly edgeStart: Int32Array; readonly edgeCorner: Int32Array;
  /** 边上的结构毛病（显示读不懂的原因）；没有 = null。 */
  readonly problem: string | null;
}
export type MeshRead = MeshReadOk | { readonly kind: "unreadable"; readonly detail: string };

/** 一样东西的那一份（照戳留着的就是它算的）。tables = 这样东西的四张表（窄的读法也行）。 */
export function meshReadOf(geo: MeshTables): MeshRead {
  const rm = readMesh(geo);
  if (rm.kind === "unreadable") return rm;
  const { start, corners } = rm.rings;
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  const cp = geo.column("corner", "point"), ep = nE ? geo.column("edge", "point") : new Int32Array(0), eph = nE ? geo.has("edge", "point") : null;
  const pAlive = (p: number): boolean => geo.alive("point", p);
  // 边上的结构毛病（和改之前显示查的一样，先后也一样：两头空着 → 指着不在的点 / 死了的点）
  let problem: string | null = null;
  if (eph) for (let e = 0; e < nE && !problem; e++) if (eph[e] === 0 && geo.alive("edge", e)) problem = `edge ${e} has no endpoints`;
  for (let e = 0; e < nE && !problem; e++) if (geo.alive("edge", e)) for (let k = 0; k < 2 && !problem; k++) {
    const p = ep[2 * e + k];
    if (!(Number.isInteger(p) && p >= 0 && p < nP)) problem = `edge ${e} has endpoint ${p}, which does not exist`;
    else if (!pAlive(p)) problem = `edge ${e} uses dead point ${p}`;
  }
  const rev = buildReverseIndex(nP, nC, (c) => (geo.alive("corner", c) ? cp[c] : -1),
    nE, (e) => (geo.alive("edge", e) && (!eph || eph[e] !== 0) ? [ep[2 * e], ep[2 * e + 1]] : null));   // 和写的一侧开底座时建的同一个规矩
  // 环上位置 → 边：这对点在边表里活着的第一行（反查里点上的边照行号升序）；表里没有 = 补一条，号从 nE 往后
  const nR = corners.length, ringEdge = new Int32Array(nR).fill(-1), extra: number[] = [], extraOf = new Map<number, number>();
  const pt = (k: number): number => cp[corners[k]];
  for (let f = 0; f < nF; f++) {
    const s = start[f], m = start[f + 1] - s;
    if (m < 3 || !geo.alive("face", f)) continue;
    for (let i = 0; i < m; i++) {
      const a = pt(s + i), b = pt(s + ((i + 1) % m));
      let e = -1;
      for (let j = rev.eStart[a]; j < rev.eStart[a + 1]; j++) { const x = rev.eList[j], u = ep[2 * x], v = ep[2 * x + 1]; if ((u === a && v === b) || (u === b && v === a)) { e = x; break; } }
      if (e < 0) {
        const key = a < b ? a * nP + b : b * nP + a;
        const got = extraOf.get(key);
        if (got !== undefined) e = got; else { e = nE + extra.length / 2; extra.push(a, b); extraOf.set(key, e); }
      }
      ringEdge[s + i] = e;
    }
  }
  const nAll = nE + extra.length / 2, edgeStart = new Int32Array(nAll + 1);
  for (let k = 0; k < nR; k++) if (ringEdge[k] >= 0) edgeStart[ringEdge[k] + 1]++;
  for (let e = 0; e < nAll; e++) edgeStart[e + 1] += edgeStart[e];
  const fill = edgeStart.slice(0, nAll), edgeCorner = new Int32Array(edgeStart[nAll]);
  for (let k = 0; k < nR; k++) { const e = ringEdge[k]; if (e >= 0) edgeCorner[fill[e]++] = k; }
  return { kind: "ok", nP, nC, nF, nE, start, corners, rev, ringEdge, extraEnds: Int32Array.from(extra), edgeStart, edgeCorner, problem };
}

type AddPerAsset = <V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; close(): void };
/** 一份 document 上照戳留着的那一份。get = 这样东西现在的那一份（不是网格体 = null）。 */
export interface MeshReads { get(guid: Guid): MeshRead | null; close(): void }

/** 开这份 document 的 MeshRead：在自由建模的注册单的 derived 钩子里开，一份 document 一次（名字重了 = 抛）。 */
export function openMeshReads(src: { readonly addPerAsset: AddPerAsset }): MeshReads {
  return src.addPerAsset<MeshRead | null>("MeshRead", {
    compute: (r, g) => (r.find(g, ["definition_type"]) === "mesh" ? meshReadOf(meshTablesOf(r, g)) : null),   // 照路读（窄的读法不给整份 JSON）
    photo: readPhoto, loadBearing: false,
  });
}

function hash(a: Int32Array): string {
  let h = 0x811c9dc5;
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}
/** 摘要：每个数组的长度 + 散列。读不懂 = 原样那一句；不是网格体 = null。 */
function readPhoto(m: MeshRead | null): Json {
  if (!m) return null;
  if (m.kind === "unreadable") return { kind: m.kind, detail: m.detail };
  const arr = (a: Int32Array): Json => [a.length, hash(a)];
  return { nP: m.nP, nC: m.nC, nF: m.nF, nE: m.nE, start: arr(m.start), corners: arr(m.corners), cStart: arr(m.rev.cStart), cList: arr(m.rev.cList), eStart: arr(m.rev.eStart), eList: arr(m.rev.eList),
    ringEdge: arr(m.ringEdge), extraEnds: arr(m.extraEnds), edgeStart: arr(m.edgeStart), edgeCorner: arr(m.edgeCorner), problem: m.problem };
}
