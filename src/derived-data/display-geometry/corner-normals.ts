// src/derived-data/display-geometry/corner-normals.ts —— 每个角的法向（平滑）：显示和模型导出读同一份。
// created 2026-12-29 by Claude Code（模型进出工单第 2 刀）：从 ./boundary.ts 原样搬出来，算法没改；之前每一刀改了什么在那个文件头和 git 历史里。
// 平滑只问一件事：递进来的那份表（最后那一份）里这条边标没标 sharp。标了、不是挨着正好两张不同的面 = 明暗在这里断开。
// 每条边被哪几个圈上位置走过，是这一趟里数出来的局部变量，算完就丢（同 boundary.ts 文件头）。
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";
import { markerOf } from "../../../lib/mesh/index.ts";
import { forEachFaceRing, type DerivedTriMesh } from "../tri-mesh/index.ts";

const FAN_STEPS = 256;

export interface CornerNormals {
  /** 每个环上位置在哪张面、起头的是哪条边。 */
  readonly posFace: Int32Array;
  readonly ringEdge: Int32Array;
  /** 边 e 被走过的环上位置 = EC[ES[e]..ES[e + 1])。 */
  readonly ES: Int32Array;
  readonly EC: Int32Array;
  endA(e: number): number;
  endB(e: number): number;
  fCount(e: number): number;
  isSmooth(e: number): boolean;
  /** 同一圈里的下一个环上位置。 */
  next(k: number): number;
  /** 环上位置 k 走边 e 的方向：和边存着的先后一样 = 1，反过来 = −1。 */
  dirAlong(k: number, e: number): number;
  /** 环上位置 k 的法向写进 out 的头三格。 */
  fan(k: number, out: Float64Array): void;
}

export function cornerNormalsOf(geo: AttributeTables, tm: DerivedTriMesh): CornerNormals {
  const nF = tm.faceRows, nE = geo.rows("edge"), P = tm.position, st = { start: tm.ringStart }, rc = tm.ringCorner, cpr = tm.ringPoint, nR = rc.length, N = tm.normal;
  // 每个环上位置在哪张面、起头的那条边（真相的一列 corner.edge，直接读）：这一趟的草稿
  const posFace = new Int32Array(nR), ringEdge = new Int32Array(nR);
  for (let f = 0; f < nF; f++) for (let k = st.start[f]; k < st.start[f + 1]; k++) posFace[k] = f;
  const ce = geo.column("corner", "edge");
  for (let k = 0; k < nR; k++) ringEdge[k] = ce[rc[k]];
  const startOf = (f: number): number => st.start[f], endOf = (f: number): number => st.start[f + 1];
  const ep = geo.column("edge", "point");
  const endA = (e: number): number => ep[2 * e], endB = (e: number): number => ep[2 * e + 1];
  // 每条边挨着的面 = 「边 → 走这条边的环上位置」（同一张面走两次算两次），照环上位置升序 = 照面的行号升序；这一趟数两趟（CSR）
  const ES = new Int32Array(nE + 1);
  for (let k = 0; k < nR; k++) ES[ringEdge[k] + 1]++;
  for (let e = 0; e < nE; e++) ES[e + 1] += ES[e];
  const EC = new Int32Array(ES[nE]), fill = ES.slice(0, nE);
  for (let k = 0; k < nR; k++) EC[fill[ringEdge[k]]++] = k;
  const fCount = (e: number): number => ES[e + 1] - ES[e], fAt = (e: number, i: number): number => posFace[EC[ES[e] + i]];

  const sharp = markerOf(geo, "edge", "sharp_edge", nE);
  /** 平滑 = 没标 sharp、挨着正好两张不同的面（文件头）。明暗跨过它连着、它不是结构线：两件事是同一个事实。 */
  const isSmooth = (e: number): boolean => !sharp(e) && fCount(e) === 2 && fAt(e, 0) !== fAt(e, 1);
  // ---- 扇的规矩
  // 同一点可以在一张面上经过多次，平滑以角的位置为单位。
  const ringFirst = tm.firstHole ? new Int32Array(nR) : null, ringEnd = tm.firstHole ? new Int32Array(nR) : null;
  if (ringFirst && ringEnd) for (let f = 0; f < nF; f++) forEachFaceRing(tm, f, (a, b) => {
    ringFirst.fill(a, a, b);
    ringEnd.fill(b, a, b);
  });
  const next = (k: number): number => k + 1 < (ringEnd?.[k] ?? endOf(posFace[k])) ? k + 1 : (ringFirst?.[k] ?? startOf(posFace[k]));
  const prev = (k: number): number => k > (ringFirst?.[k] ?? startOf(posFace[k])) ? k - 1 : (ringEnd?.[k] ?? endOf(posFace[k])) - 1;
  const dirAlong = (k: number, e: number): number => cpr[k] === endA(e) ? 1 : -1;
  const cornerAngle = (k: number): number => {
    const p = 3 * cpr[k], u = 3 * cpr[prev(k)], w = 3 * cpr[next(k)];
    const ux = P[u] - P[p], uy = P[u + 1] - P[p + 1], uz = P[u + 2] - P[p + 2];
    const wx = P[w] - P[p], wy = P[w + 1] - P[p + 1], wz = P[w + 2] - P[p + 2];
    const lu = hypot(ux, uy, uz), lw = hypot(wx, wy, wz);
    return lu > 0 && lw > 0 ? acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (lu * lw)))) : 0;
  };
  const seen: number[] = [];
  const fan = (k: number, out: Float64Array): void => {
    const n0 = 3 * posFace[k], v = cpr[k];
    let ax = 0, ay = 0, az = 0, crossed = false;
    seen.length = 0; seen.push(k);
    for (const start of [k, prev(k)]) {
      let along = start, sign = 1;
      for (let step = 0; step < FAN_STEPS; step++) {
        const e = ringEdge[along];
        if (!isSmooth(e)) break;
        const a = EC[ES[e]], b = EC[ES[e] + 1], other = along === a ? b : a;
        const at = cpr[other] === v ? other : next(other);
        if (seen.includes(at)) break;
        sign *= dirAlong(along, e) * dirAlong(other, e) < 0 ? 1 : -1;
        if (!crossed) { const w0 = cornerAngle(k); ax = N[n0] * w0; ay = N[n0 + 1] * w0; az = N[n0 + 2] * w0; }
        seen.push(at); crossed = true;
        const w = cornerAngle(at) * sign, o = 3 * posFace[at];
        ax += N[o] * w; ay += N[o + 1] * w; az += N[o + 2] * w;
        along = at === other ? prev(at) : at;
      }
    }
    const l = hypot(ax, ay, az);
    if (!crossed || l < 1e-12) { out[0] = N[n0]; out[1] = N[n0 + 1]; out[2] = N[n0 + 2]; return; }
    const sg = ax * N[n0] + ay * N[n0 + 1] + az * N[n0 + 2] < 0 ? -1 / l : 1 / l;
    out[0] = ax * sg; out[1] = ay * sg; out[2] = az * sg;
  };
  return { posFace, ringEdge, ES, EC, endA, endB, fCount, isSmooth, next, dirAlong, fan };
}

/** 哪些面藏着（面的行号 → 是不是）。 */
export const hiddenFacesOf = (geo: AttributeTables, tm: DerivedTriMesh): ((face: number) => boolean) => markerOf(geo, "face", "hidden", tm.faceRows);
