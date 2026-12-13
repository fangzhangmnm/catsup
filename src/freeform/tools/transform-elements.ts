// src/freeform/tools/transform-elements.ts —— 自由建模交给变换这一族工具的那一半：选着的点、边、面带着哪些点动、法向、改轴、软选择、沿边滑、照矩阵做。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 6 刀）。接口 = src/user-space/tools/transform-elements.ts 的 TransformElements。
// 变换、移动、旋转、缩放、复制、挪这一族搬到了用户态（src/user-space/tools/transform.ts），对 Selection 下指令；那里不读网格。
// 软选择和沿边滑的规矩是从原来的 src/freeform/tools/transform.ts 原样搬来的（2026-11-28 Claude Opus 5.5 写的），只有交出去的东西变了：
//   · 软选择（照 Blender 的比例编辑）：按下那一刻算一次每个没选中的点离选区多远（../ops/proportional.ts，世界里量），按距离排好；每一帧只取半径以内那一段（二分），
//     照系数算每个点（移动乘位移、旋转乘角度、缩放乘位移 = 工具给的 xf(w)），交 mesh.move_points——只有跟着动的那些没选中的点；选中的点归 selection.transform。
//   · 沿边滑（照 Blender Edge / Vertex Slide 的轨道）：轨道 = 每个被挪的点连出去、另一头不在被挪的点里的边。拖出方向的第一帧挑轨：主点挑屏幕上和拖的方向最像的那条，
//     别的点挑世界里方向和主点那条最像的；之后不换轨。拖的量换成沿主点那条轨的比例 t ∈ [0, 1]，每个点沿自己那条走同样的 t；没有轨的点不动。交 mesh.move_points。
import type { ApiCall } from "../../systems/api/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";
import { type Pt3, add3, dot3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { seededRandom } from "../../utilities/exact-math/random.ts";
import type { ToolCtx } from "../../user-space/tools/tool.ts";
import type { EdgeSlide, SoftSelection, TransformElements } from "../../user-space/tools/transform-elements.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { connectedDistances, falloff, straightDistances, FALLOFFS, type Falloff } from "../ops/proportional.ts";
import { freeformAlignTo, freeformGizmo } from "./handle-gizmo.ts";
import { applyM, invM, pointsOf } from "./layer-points.ts";

/** 随机衰减的种子：写死一个数（每次变换都从它开始）。 */
const RANDOM_FALLOFF_SEED = 0x5eed;

export const FREEFORM_TRANSFORM_ELEMENTS: TransformElements = {
  points(ctx, layer, sel) {
    if (!ctx.reader.table(layer, "point") || !meshViewOf(ctx.reader, layer)) return null;
    const rows = pointsOf(ctx, layer, { point: sel.point, edge: sel.edge, face: sel.face });
    const P = ctx.reader.table(layer, "point")!.column("position"), PER = pointPositionPerMeterOf(ctx.reader, layer);
    return { rows, local: rows.map((r) => ({ x: P[3 * r] / PER, y: P[3 * r + 1] / PER, z: P[3 * r + 2] / PER })) };
  },
  normalAxes(ctx, _layer, _toWorld, sel) {
    const c = Object.assign(Object.create(ctx) as ToolCtx, { selection: { point: sel.point, edge: sel.edge, face: sel.face, parts: [] }, customFrame: null });
    return freeformGizmo(c, "normal", "center")?.axes ?? null;
  },
  alignTo: freeformAlignTo,
  matrixCall: (layer, rows, xform) => ({ name: "mesh.transform_points", args: { asset: layer, points: [...rows], matrix: [...xform] } }),
  correctFaceAttributes: (c) => (c.name === "mesh.transform_points" ? { name: c.name, args: { ...c.args, correct_face_attributes: true } } : c.name === "mesh.move_points" ? { name: c.name, args: { ...c.args, correct_face_attributes: true } } : c.name === "mesh.transform" ? { name: c.name, args: { ...c.args, correct_face_attributes: true } } : c),
  soft(ctx, layer, toWorld, rows, viewDir): SoftSelection | null {
    const view = meshViewOf(ctx.reader, layer);
    if (!view) return null;
    const M = [...toWorld], Minv = invM(M), o = ctx.config.options, picked = new Set(rows);
    const dist = o.proportionalConnected === true ? connectedDistances(view, M, picked)
      : straightDistances(view, M, picked, o.proportionalProjected === true ? [viewDir.x, viewDir.y, viewDir.z] : null);
    const order = [...dist].filter(([p, d]) => !picked.has(p) && Number.isFinite(d)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const pts = order.map((x) => x[0]), ds = order.map((x) => x[1]), loc = new Float64Array(3 * pts.length);
    view.pointsAt(pts, loc);
    const wld = pts.map((_, i) => applyM(M, { x: loc[3 * i], y: loc[3 * i + 1], z: loc[3 * i + 2] }));
    const rnd = seededRandom(RANDOM_FALLOFF_SEED), rand = pts.map(() => rnd());   // 随机衰减：每个点一个数，这一下手势里不变；同样的选区在哪台机器上都一样
    const now = new Set<number>();
    return {
      frame(R, fl, xf) {
        now.clear();
        let lo = 0, hi = ds.length;   // 半径以内的那一段（d ≤ R：Blender d > R 才不动；常数衰减在 d = R 也是 1）
        while (lo < hi) { const m = (lo + hi) >> 1; if (ds[m] <= R) lo = m + 1; else hi = m; }
        const kindOk = (FALLOFFS as readonly string[]).includes(fl), out: number[] = [], xyz: number[] = [];
        for (let i = 0; i < lo; i++) {
          now.add(pts[i]);
          const w = kindOk ? falloff(fl as Falloff, ds[i], R, rand[i]) : 0;
          if (!(w > 0)) continue;
          const q = applyM(Minv, applyM([...xf(w)], wld[i]));
          out.push(pts[i]); xyz.push(q.x, q.y, q.z);
        }
        return { call: out.length ? { name: "mesh.move_points", args: { asset: layer, points: out, new_positions: xyz } } : null, count: lo };
      },
      has: (row) => now.has(row),
    };
  },
  slide(ctx, layer, toWorld, rows, world, primary): EdgeSlide | null {
    const view = meshViewOf(ctx.reader, layer);
    if (!view) return null;
    const M = [...toWorld], Minv = invM(M), moving = new Set(rows);
    const wp = (o: number) => { const q = view.pointAt(o); return applyM(M, { x: q[0], y: q[1], z: q[2] }); };
    const rails = rows.map((p) => view.edgesOfPoint(p).map((e) => { const [a, b] = view.edgePoints(e); return a === p ? b : a; }).filter((o, i, xs) => !moving.has(o) && xs.indexOf(o) === i).map((o) => ({ o, w: wp(o) })));
    let pick: (Pt3 | null)[] | null = null;
    const at = (t: number): readonly ApiCall[] | null => {
      if (!pick) return null;
      const xyz: number[] = [];
      world.forEach((p, i) => { const o = pick![i], w = o ? add3(p, scale3(sub3(o, p), t)) : p, q = applyM(Minv, w); xyz.push(q.x, q.y, q.z); });
      return [{ name: "mesh.move_points", args: { asset: layer, points: [...rows], new_positions: xyz } }];
    };
    return {
      frame(s, start, typed) {
        const q0 = s.pf.project?.(world[primary], s.vp), ds = { x: s.x - start.x, y: s.y - start.y };
        if (!q0) return { say: "沿边滑：这个角度看不到被挪的点" };
        if (!pick) {
          if (hypot(ds.x, ds.y) < 2 && typed === null) return { say: "沿边滑：往要滑的方向拖" };
          let best: Pt3 | null = null, ba = -Infinity;
          for (const r of rails[primary]) { const q = s.pf.project?.(r.w, s.vp); if (!q) continue; const u = { x: q.x - q0.x, y: q.y - q0.y }, a = (ds.x * u.x + ds.y * u.y) / (hypot(u.x, u.y) || 1); if (a > ba) { ba = a; best = r.w; } }
          if (!best) return { say: "沿边滑：这个点没有能滑的边" };
          const dir = normalize3(sub3(best, world[primary]));
          pick = world.map((p, i) => { if (i === primary) return best; let bo: Pt3 | null = null, bdot = -Infinity; for (const r of rails[i]) { const dd = dot3(normalize3(sub3(r.w, p)), dir); if (dd > bdot) { bdot = dd; bo = r.w; } } return bo; });
        }
        const to = pick[primary]!, qt = s.pf.project?.(to, s.vp);
        if (!qt) return { say: "沿边滑：这个角度看不到轨道的另一头" };
        const u = { x: qt.x - q0.x, y: qt.y - q0.y }, uu = u.x * u.x + u.y * u.y;
        const t = typed !== null ? Math.max(0, Math.min(1, typed)) : uu > 1e-9 ? Math.max(0, Math.min(1, (ds.x * u.x + ds.y * u.y) / uu)) : 0;
        return { t, calls: at(t)! };
      },
      at,
    };
  },
};
