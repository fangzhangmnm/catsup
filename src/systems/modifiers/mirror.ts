// src/systems/modifiers/mirror.ts —— mirror：存着的一半照到镜像面另一侧。来历的档 = 每一行照着一个。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）。
// 定了的（工单第二节第 12 条，11-14 对称那一天）：镜像面是物体自己坐标架的坐标面；在中线上 = 那个坐标恰好为零，不要容差；中线焊上；
//   人自己画在中线上的是硬线，程序造出来的中线不算线；只有一半是真的（11-23）。
// 做法：
//   · 存着的全部照到另一侧。这个函数不切、不删：存着的几何有落在另一侧的，照样照（会叠在一起）。
//     切开和夹住不在这里（2026-12-08，考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md）：「加对称」那一下先叫 mesh.bisect 把存着的切开、清掉不留的那一半；
//     之后挪点由自由建模的引擎照 clipPlanes 交的面夹住。
//   · 点：那个坐标恰好是 0 的两半共用，不照第二份；别的照一份，那个坐标取反。
//   · 边：两头都共用的边两半共用；别的照一份。没有面的边、没有边的点一样照。
//   · 面、角：一圈点全在镜像面上的面两半共用（2026-12-08；躺在镜像面上的面照一份就是叠着的两张）；别的每一个照一份。面的绕向翻过来（一圈倒着走），所以角的 next、edge 是这里重算的。
//   · 中线：两半共用的边里，存着的一半只有一张面用它（照完两侧各一张）、人没有标成棱（sharp）的 = 写成「不画线」（soft）。人标了的照标的。
//   · 别的列一律照抄（修改器系统照来历带）：UV 照抄 = 两半共用同一块像素。
// 不按位置找一对，没有容差，不猜哪一半为准（ai-docs/20261123-mirror-data-needs.md 第八节那张表）。
// 这里知道多边形网格的真相六列和 sharp、soft 两个标记的名字；不知道元婴、谁读结果。
import { version } from "../../backward-compatibility/index.ts";
import type { AttributeNumbers, AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierDomainResult, type ModifierParams, type ModifierResult } from "./modifier.ts";

/** keep（2026-12-09，参数的号 1.1.0，修改器收尾，试行）：存着的那一半在镜像面的哪一侧（positive = 那个坐标是正的一侧）。这个函数照镜不看它；
 *  夹住、新造的几何落到另一侧、改轴和打开时重切看它。1.0.0 写的条目没有这一格：读成 positive（现在「加对称」不点哪一侧时的默认），物件设置窗口里照这个显示、能改。 */
export type MirrorParams = { readonly axis: "x" | "y" | "z"; readonly keep?: "positive" | "negative" };
const AXES: readonly string[] = ["x", "y", "z"];
/** 留哪一侧：没写 = positive（见上）。 */
export const mirrorKeep = (p: { readonly keep?: unknown }): "positive" | "negative" => (p.keep === "negative" ? "negative" : "positive");

export class MirrorModifier extends Modifier<MirrorParams> {
  readonly type = "mirror";
  readonly scope = "attributes" as const;
  readonly geometryTypes = Object.freeze(["mesh"]);
  readonly origin = "each-from-one" as const;
  readonly params: ModifierParams<MirrorParams> = Object.freeze({
    version: version(1, 1, 0),
    schema: Object.freeze({
      axis: Object.freeze({ schema: Object.freeze({ kind: "string" as const }), doc: "The mirror plane is the coordinate plane of the definition's own frame perpendicular to this axis: x | y | z." }),
      keep: Object.freeze({ schema: Object.freeze({ kind: "string" as const }), optional: true, doc: "Which side of the mirror plane the stored half is on: positive | negative (items written before 1.1.0 have none: positive). Clipping, new geometry that lands on the other side, and recutting read it; the mirror itself does not." }),
    }),
    defaults: Object.freeze({ axis: "x" as const, keep: "positive" as const }),
    problem: (p: MirrorParams): string | null => (!AXES.includes(p.axis) ? "axis is x | y | z" : p.keep !== undefined && p.keep !== "positive" && p.keep !== "negative" ? "keep is positive | negative" : null),
  });

  /** 镜像面：存着的点不穿过它，面上的点不离开它（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第三节，user 10-28 的 R1、R3）。 */
  clipPlanes(params: MirrorParams): readonly { readonly axis: 0 | 1 | 2; readonly keep: 1 | -1 }[] {
    const k = AXES.indexOf(params.axis);
    return k < 0 ? [] : [{ axis: k as 0 | 1 | 2, keep: mirrorKeep(params) === "negative" ? -1 : 1 }];
  }

  evaluate(input: AttributeTables, params: MirrorParams): ModifierResult {
    const domains = input.domains();
    if (!["point", "corner", "face", "edge"].every((d) => domains.includes(d))) return {};
    const k = AXES.indexOf(params.axis);
    const nP = input.rows("point"), nE = input.rows("edge"), nC = input.rows("corner"), nF = input.rows("face");
    const pos = input.column("point", "position"), ep = input.column("edge", "point");
    const cPoint = input.column("corner", "point"), cNext = input.column("corner", "next"), cEdge = input.column("corner", "edge"), fCorner = input.column("face", "corner");
    const inRange = (r: number, n: number): boolean => r >= 0 && r < n;

    // ---- 点：在镜像面上（恰好为零）= 共用；别的照一份
    const pointTo = new Int32Array(nP).fill(-1), pointFrom: number[] = [];
    for (let p = 0; p < nP; p++) {
      if (!input.alive("point", p)) continue;
      if (pos[3 * p + k] === 0) pointTo[p] = p; else { pointTo[p] = nP + pointFrom.length; pointFrom.push(p); }
    }
    const rowsP = nP + pointFrom.length, originP = new Int32Array(rowsP), position = new Float64Array(3 * rowsP);
    for (let p = 0; p < nP; p++) { originP[p] = p; position[3 * p] = pos[3 * p]; position[3 * p + 1] = pos[3 * p + 1]; position[3 * p + 2] = pos[3 * p + 2]; }
    for (let i = 0; i < pointFrom.length; i++) {
      const p = pointFrom[i], q = nP + i;
      originP[q] = p;
      position[3 * q] = pos[3 * p]; position[3 * q + 1] = pos[3 * p + 1]; position[3 * q + 2] = pos[3 * p + 2];
      position[3 * q + k] = -pos[3 * p + k];
    }
    const mirroredPoint = (p: number): number => (inRange(p, nP) ? pointTo[p] : -1);

    // ---- 边：两头都共用 = 共用；别的照一份
    const edgeTo = new Int32Array(nE).fill(-1), edgeFrom: number[] = [];
    for (let e = 0; e < nE; e++) {
      if (!input.alive("edge", e)) continue;
      const a = ep[2 * e], b = ep[2 * e + 1];
      if (mirroredPoint(a) === a && mirroredPoint(b) === b) edgeTo[e] = e; else { edgeTo[e] = nE + edgeFrom.length; edgeFrom.push(e); }
    }
    const rowsE = nE + edgeFrom.length, originE = new Int32Array(rowsE), edgePoint = new Int32Array(2 * rowsE);
    for (let e = 0; e < nE; e++) { originE[e] = e; edgePoint[2 * e] = ep[2 * e]; edgePoint[2 * e + 1] = ep[2 * e + 1]; }
    for (let i = 0; i < edgeFrom.length; i++) {
      const e = edgeFrom[i], q = nE + i;
      originE[q] = e; edgePoint[2 * q] = mirroredPoint(ep[2 * e]); edgePoint[2 * q + 1] = mirroredPoint(ep[2 * e + 1]);
    }
    const mirroredEdge = (e: number): number => (inRange(e, nE) ? edgeTo[e] : -1);

    // ---- 面：一圈点全在镜像面上的 = 两半共用（躺在镜像面上的面照过去还是它自己，照一份就是叠着的两张）；别的照一份
    const faceShared = new Uint8Array(nF), cornerShared = new Uint8Array(nC);
    for (let f = 0; f < nF; f++) {
      if (!input.alive("face", f) || !inRange(fCorner[f], nC)) continue;
      let all = true, n = 0;
      for (let c = fCorner[f]; n <= nC; n++) { if (!inRange(c, nC) || mirroredPoint(cPoint[c]) !== cPoint[c]) { all = false; break; } c = cNext[c]; if (c === fCorner[f]) break; }
      if (!all || n >= nC) continue;
      faceShared[f] = 1;
      for (let c = fCorner[f]; ; ) { cornerShared[c] = 1; c = cNext[c]; if (c === fCorner[f]) break; }
    }

    // ---- 角：每个活着的照一份（共用的面的角不照）；一圈倒着走
    const cornerTo = new Int32Array(nC).fill(-1), cornerFrom: number[] = [], prev = new Int32Array(nC).fill(-1), uses = new Int32Array(nE);
    for (let c = 0; c < nC; c++) {
      if (!input.alive("corner", c)) continue;
      if (inRange(cEdge[c], nE)) uses[cEdge[c]] += cornerShared[c] ? 2 : 1;   // 共用的面不算「存着的一半只有一张面用它」
      if (cornerShared[c]) continue;
      cornerTo[c] = nC + cornerFrom.length; cornerFrom.push(c);
      if (inRange(cNext[c], nC)) prev[cNext[c]] = c;
    }
    const rowsC = nC + cornerFrom.length, originC = new Int32Array(rowsC);
    const cornerPoint = new Int32Array(rowsC), cornerNext = new Int32Array(rowsC), cornerEdge = new Int32Array(rowsC);
    for (let c = 0; c < nC; c++) { originC[c] = c; cornerPoint[c] = cPoint[c]; cornerNext[c] = cNext[c]; cornerEdge[c] = cEdge[c]; }
    for (let i = 0; i < cornerFrom.length; i++) {
      const c = cornerFrom[i], q = nC + i, before = prev[c];
      originC[q] = c;
      cornerPoint[q] = mirroredPoint(cPoint[c]);
      // 原来：before → c → next，c 起头的边是 c → next。照过去倒着走：c′ → before′，c′ 起头的边 = before 起头的那条边照过去的。
      cornerNext[q] = before >= 0 ? cornerTo[before] : -1;
      cornerEdge[q] = before >= 0 ? mirroredEdge(cEdge[before]) : -1;
    }

    // ---- 面：每张活着的照一份
    const faceFrom: number[] = [];
    for (let f = 0; f < nF; f++) if (input.alive("face", f) && !faceShared[f]) faceFrom.push(f);
    const rowsF = nF + faceFrom.length, originF = new Int32Array(rowsF), faceCorner = new Int32Array(rowsF);
    for (let f = 0; f < nF; f++) { originF[f] = f; faceCorner[f] = fCorner[f]; }
    for (let i = 0; i < faceFrom.length; i++) { const f = faceFrom[i], q = nF + i, c = fCorner[f]; originF[q] = f; faceCorner[q] = inRange(c, nC) ? cornerTo[c] : -1; }

    // ---- 中线：共用的边、存着的一半只有一张面用它、没标成棱 = 不画线
    const edgeColumns: { [name: string]: { tuple_size: number; values: AttributeNumbers } } = { point: { tuple_size: 2, values: edgePoint } };
    const has = (name: string): boolean => input.columns("edge").some((c) => c.name === name);
    const sharp = has("sharp") ? input.column("edge", "sharp") : null, softIn = has("soft") ? input.column("edge", "soft") : null;
    let soft: Uint8Array | null = null;
    for (let e = 0; e < nE; e++) {
      if (edgeTo[e] !== e || uses[e] !== 1 || (sharp && sharp[e] !== 0)) continue;
      if (!soft) { soft = new Uint8Array(rowsE); if (softIn) for (let q = 0; q < rowsE; q++) soft[q] = softIn[originE[q]] !== 0 ? 1 : 0; }
      soft[e] = 1;
    }
    if (soft) edgeColumns.soft = { tuple_size: 1, values: soft };

    // 位移换算（修改器工单第 4 刀）：前 n 行是存着的原样（单位阵），后面镜出来的行是同一个反射（第 k 根轴反号，过原点）。
    const motionOf = (n: number, rows: number): Float64Array => {
      const m = new Float64Array(12 * rows);
      for (let i = 0; i < rows; i++) { const o = 12 * i; m[o] = m[o + 5] = m[o + 10] = 1; if (i >= n) m[o + 5 * k] = -1; }
      return m;
    };
    const out: { [domain: string]: ModifierDomainResult } = {
      point: { rows: rowsP, origin: originP, columns: { position: { tuple_size: 3, values: position } }, motion: motionOf(nP, rowsP) },
      edge: { rows: rowsE, origin: originE, columns: edgeColumns, motion: motionOf(nE, rowsE) },
      corner: { rows: rowsC, origin: originC, columns: { point: { tuple_size: 1, values: cornerPoint }, next: { tuple_size: 1, values: cornerNext }, edge: { tuple_size: 1, values: cornerEdge } }, motion: motionOf(nC, rowsC) },
      face: { rows: rowsF, origin: originF, columns: { corner: { tuple_size: 1, values: faceCorner } }, motion: motionOf(nF, rowsF) },
    };
    return out;
  }
}
