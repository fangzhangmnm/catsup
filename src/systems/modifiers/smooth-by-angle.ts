// src/systems/modifiers/smooth-by-angle.ts —— 按角度平滑（smooth_by_angle，Blender 的 Smooth by Angle）：照二面角往最后那份表的边写 sharp。来历的档 = 行原样不动。
// created 2026-12-15 by Claude Opus 5.5（平滑工单 ai-docs/20261214-smoothing-workorder.md 第 2 刀；user 12-14：「新建的物体在修改器清单里明写一条『按角度平滑 30°』」
//   「显示只问一件事：最后那份表里这条边是不是棱」）。
// 一条边吐出来的 sharp（吃进来的表里没有 sharp / smooth 列 = 都当没标）：
//   · 手标 sharp = 硬（两样都标着的照硬，同平滑工单第 1 刀的读法）；
//   · 手标 smooth（没标 sharp）= 不碰：照旧不是硬；
//   · 都没标：恰好挨着两张面、两张面的法向夹角大于 angle = 硬；挨着三张以上的面 = 硬（法向在这条边上接不起来，Blender 算法向时同样当硬）；
//     挨着一张面（开口）、没有面（线）、面的法向量不出来（面积是 0）= 不是硬。夹角不大于 angle = 不是硬：0° = 不平的边全硬，180° = 全不硬。
// 只交边的 sharp 一列，行原样不动（ModifierDomainColumns）：边上别的列（smooth、auxiliary、uv_seam……）原样交出去，不抄。
// 永远排在清单最后（Modifier.last）：它写的是最后那份表的 sharp，排在细分、mirror 后面才看得到它们造出来的边。
// 法向 = 一圈角的 Newell 法向（多边形不平也有一个确定的朝向）。没有容差之外的猜测：判法只看两张面自己的法向。
// 吃进来的表里没有 sharp_edge = 这一列是它新造的：声明拿几何类型登记着的内置列那一份，不另写（列的默认值工单第 4 刀，2026-12-17，Claude Opus 5.5）。
// 这里知道多边形网格的真相列和内置列的名字；不知道撤销、命令、文件、谁读结果。
import { version } from "../../backward-compatibility/index.ts";
import { MESH_BUILTIN_COLUMNS } from "../../document-model/geometry-type/index.ts";
import { cos as cosOf, hypot } from "../../utilities/exact-math/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { Modifier, type ModifierColumnDeclaration, type ModifierParams, type ModifierResult } from "./modifier.ts";

const { inheritance, default_value } = MESH_BUILTIN_COLUMNS.sharp_edge;
const SHARP_EDGE: ModifierColumnDeclaration = Object.freeze({ inheritance: inheritance!, default_value: default_value! });

export type SmoothByAngleParams = { readonly angle: number };

export class SmoothByAngleModifier extends Modifier<SmoothByAngleParams> {
  readonly type = "smooth_by_angle";
  readonly scope = "attributes" as const;
  readonly geometryTypes = Object.freeze(["mesh"]);
  readonly origin = "rows-unchanged" as const;
  readonly last = true;
  readonly params: ModifierParams<SmoothByAngleParams> = Object.freeze({
    version: version(1, 0, 0),
    schema: Object.freeze({ angle: Object.freeze({ schema: Object.freeze({ kind: "number" as const }), doc: "In degrees, 0 to 180. An edge marked neither sharp nor smooth, between two faces whose normals differ by more than this, comes out sharp. 0 = every edge that is not flat is sharp; 180 = none." }) }),
    defaults: Object.freeze({ angle: 30 }),
    problem: (p: SmoothByAngleParams): string | null => (Number.isFinite(p.angle) && p.angle >= 0 && p.angle <= 180 ? null : "angle is a number of degrees, 0 to 180"),
  });

  evaluate(input: AttributeTables, params: SmoothByAngleParams): ModifierResult {
    const domains = input.domains();
    if (!["point", "corner", "face", "edge"].every((d) => domains.includes(d))) return {};
    return { edge: { sameRows: true, columns: { sharp_edge: { tuple_size: 1, values: sharpByAngle(input, params.angle), ...(has(input, "edge", "sharp_edge") ? {} : { declaration: SHARP_EDGE }) } } } };
  }
}

const has = (t: AttributeTables, d: string, name: string): boolean => t.columns(d).some((c) => c.name === name);

/** 每条边吐出来的 sharp（一格 0 / 1）。死的边 = 0。 */
export function sharpByAngle(t: AttributeTables, angle: number): Uint8Array {
  const nE = t.rows("edge"), out = new Uint8Array(nE);
  const sharp = has(t, "edge", "sharp_edge") ? t.column("edge", "sharp_edge") : null, smooth = has(t, "edge", "smooth") ? t.column("edge", "smooth") : null;
  const pos = t.column("point", "position"), cp = t.column("corner", "point"), cn = t.column("corner", "next"), ce = t.column("corner", "edge"), fc = t.column("face", "corner");
  const nC = t.rows("corner");
  // 每条边挨着几张面、头两张的法向（一张面在一条边上出现两次也照两次数：那条边两侧都是它）
  const count = new Uint8Array(nE), n1 = new Float64Array(3 * nE), n2 = new Float64Array(3 * nE);
  for (let f = 0, nF = t.rows("face"); f < nF; f++) {
    if (!t.alive("face", f)) continue;
    const start = fc[f];
    let c = start, x = 0, y = 0, z = 0, guard = 0;
    do {   // Newell
      const p = cp[c], q = cp[cn[c]];
      const ax = pos[3 * p], ay = pos[3 * p + 1], az = pos[3 * p + 2], bx = pos[3 * q], by = pos[3 * q + 1], bz = pos[3 * q + 2];
      x += (ay - by) * (az + bz); y += (az - bz) * (ax + bx); z += (ax - bx) * (ay + by);
      c = cn[c];
    } while (c !== start && c >= 0 && ++guard <= nC);
    const len = hypot(x, y, z), ok = len > 0;
    if (ok) { x /= len; y /= len; z /= len; }
    c = start; guard = 0;
    do {
      const e = ce[c];
      if (e >= 0 && e < nE) {
        const k = count[e];
        if (k < 255) count[e] = k + 1;
        const into = k === 0 ? n1 : k === 1 ? n2 : null;
        if (into) { if (ok) { into[3 * e] = x; into[3 * e + 1] = y; into[3 * e + 2] = z; } else into[3 * e] = NaN; }
      }
      c = cn[c];
    } while (c !== start && c >= 0 && ++guard <= nC);
  }
  const cos = cosOf((angle * Math.PI) / 180);
  for (let e = 0; e < nE; e++) {
    if (!t.alive("edge", e)) continue;
    if (sharp && sharp[e]) { out[e] = 1; continue; }
    if (smooth && smooth[e]) continue;
    if (count[e] > 2) { out[e] = 1; continue; }
    if (count[e] < 2 || Number.isNaN(n1[3 * e]) || Number.isNaN(n2[3 * e])) continue;
    const dot = n1[3 * e] * n2[3 * e] + n1[3 * e + 1] * n2[3 * e + 1] + n1[3 * e + 2] * n2[3 * e + 2];
    if (dot < cos - 1e-12) out[e] = 1;
  }
  return out;
}
