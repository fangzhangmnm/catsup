// src/freeform/tools/transform.ts —— 自由建模图元的移动、旋转、缩放（大刀第三十八刀；第四十七刀从 src/tools/ 搬进模块，手柄的原点和轴照「甲」由这里交）。交出去的命令 = mesh.transformPoints（一步撤销）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩照老的 src/editor/tools/mesh-transform.ts、selecting.ts 搬，一条不改；只重写碰数据的那一半：
//   · 不推断：过变换中心（抓住的点）、垂直于按下那条视线的平面上相对拖（controller/lock-drag.ts dragDelta，原样）；
//   · 锁：底座给的 AxisConstraint，移动 / 旋转 / 缩放各自的读法（controller/axis-apply.ts moveLock / rotateLock / scaleLock，原样）；
//   · Shift（XOR 吸附的底）：移动 = 抓住的点落到光标下的点 > 线 > 面（src/snap/freeform，被挪的不算）；旋转 = 15° 一档；缩放 = 0.1 一档；
//   · 打数：移动 = 长度（沿锁着的轴；没锁 = 沿拖出来的方向）、旋转 = 角度、缩放 = 倍数（controller/units.ts parseQuantity，原样）；
//   · 按下的三分法：按在选区上或空处 = 动选区；按在选区外的东西上 = 动它，落定的那一步里选区换成它（clickCalls replace）；
//   · 键盘起手（第四十一刀，beginAtCursor = 老的 startModal）：不拾取，只动选区（没选区 = 起不了），抓的点 = 选区中心，起点 = 光标最后的位置；
//   · 缩放：起点离中心太近时在起点后面 40 px 立一个虚中心，同老的（旋转不用，绕变换中心量角）。软选择、沿边滑、拖框不在这一刀。
//   · 操纵手柄（大刀第四十二刀；底座管，handles.ts）：按在把手上 = ctx.grip——不拾取、动选区，抓的点 = 选区中心；
//     锁的先后照老的：X / Y / Z 键的锁 > 这一下按着的把手（那根轴 / 那个面）> 不锁；中心把手 = 这把工具的默认做法（移动 = 随手拖、旋转 = 绕视线、缩放 = 等比）。
//     三把都接上（第 4 步移动、第 5 步旋转 / 缩放）；量法和不按把手时一样，只是锁换成了把手给的那根轴 / 那个面。
import type { Call } from "../../../lib/undo/index.ts";
import { MICRO, type M34, applyM as apply, invM as inv, layerGeom, pointsOf } from "./layer-points.ts";
import { freeformGizmo } from "./handle-gizmo.ts";
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../../lib/exact-math/vec3.ts";
import { clickCalls } from "../../select/index.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import { moveLock, rotateLock, scaleLock } from "../../controller/axis-apply.ts";
import { parseQuantity } from "../../controller/units.ts";
import { axisNameOf, type PointerSample, type Tool, type ToolCtx, type ToolGesture } from "../../tools/tool.ts";

const SCALE_REF_PX = 40, ROT_STEP = Math.PI / 12, SCALE_STEP = 0.1;
type Kind = "move" | "rotate" | "scale";

const mul = (a: M34, b: M34): M34 => {   // a ∘ b
  const o = new Array<number>(12);
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[4 * r + c] = a[4 * r] * b[c] + a[4 * r + 1] * b[4 + c] + a[4 * r + 2] * b[8 + c]; o[4 * r + 3] = a[4 * r] * b[3] + a[4 * r + 1] * b[7] + a[4 * r + 2] * b[11] + a[4 * r + 3]; }
  return o;
};
const translate = (d: Pt3): M34 => [1, 0, 0, d.x, 0, 1, 0, d.y, 0, 0, 1, d.z];
const around = (c: Pt3, lin: number[]): M34 => {   // p ↦ c + L (p − c)
  const t = apply([lin[0], lin[1], lin[2], 0, lin[3], lin[4], lin[5], 0, lin[6], lin[7], lin[8], 0], c);
  return [lin[0], lin[1], lin[2], c.x - t.x, lin[3], lin[4], lin[5], c.y - t.y, lin[6], lin[7], lin[8], c.z - t.z];
};
const rot = (k: Pt3, th: number): number[] => {   // Rodrigues
  const c = Math.cos(th), s = Math.sin(th), t = 1 - c, { x, y, z } = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
const scl = (f: number, ax: Pt3 | null, pn: Pt3 | null): number[] => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const outer = (u: Pt3, k: number) => { const v = [u.x, u.y, u.z]; return I.map((x, j) => x + k * v[Math.floor(j / 3)] * v[j % 3]); };
  if (ax) return outer(ax, f - 1);                              // 只沿这根轴
  if (pn) return outer(pn, 1 / f - 1).map((x) => x * f);        // 只在面内：f (I − n nᵀ) + n nᵀ
  return I.map((x) => x * f);
};

function makeTool(kind: Kind): Tool {
  return {
    id: kind,
    handles: { family: kind, gizmo: freeformGizmo },   // 第四十七刀「甲」：原点和三根轴由工具交（读网格那一半在 handle-gizmo.ts）
    begin(ctx, at) { return start(ctx, at, false); },
    beginAtCursor(ctx, at) { return start(ctx, at, true); },   // 键盘起手（第四十一刀）：只动选区（老的 startModal：没选区 = 起不了），起点 = 光标
  };
  function start(ctx: ToolCtx, at: PointerSample, keyboard: boolean): ToolGesture | null {
      const G = layerGeom(ctx);
      if (!G) { ctx.hint("这一层不是自由建模的几何"); return null; }
      const { layer, M } = G, sel = ctx.selection, hit = keyboard || ctx.grip ? null : ctx.pick(at);   // 按在把手上 = 动选区（手柄下面压着别的东西也不换目标）
      const own = hit !== null && hit.asset === layer && ctx.scene !== null && hit.path.length === ctx.scene.activePath.length && hit.path.every((x, i) => x === ctx.scene!.activePath[i]);
      const inSel = own && (hit.domain === "point" ? sel.point : hit.domain === "edge" ? sel.edge : sel.face).includes(hit.row);
      const hasSel = sel.point.length + sel.edge.length + sel.face.length > 0;
      let rows: number[], adopt: readonly Call[] = [];
      if (own && !inSel) {   // 按在选区外的东西上 = 动它，落定的那一步里选区换成它
        rows = pointsOf(ctx, layer, { point: hit.domain === "point" ? [hit.row] : [], edge: hit.domain === "edge" ? [hit.row] : [], face: hit.domain === "face" ? [hit.row] : [] });
        adopt = clickCalls(ctx.reader, ctx.sceneGuid, hit, "replace");
      } else if (hasSel) rows = pointsOf(ctx, layer, sel);   // 按在选区上或空处 = 动选区
      else { ctx.hint("先选要动的点、边、面"); return null; }
      if (!rows.length) return null;
      const P = ctx.reader.table(layer, "point")!.column("position");
      const baseW = rows.map((r) => apply(M, { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO }));
      let c0 = { x: 0, y: 0, z: 0 }; for (const p of baseW) c0 = add3(c0, p);
      const pivot = scale3(c0, 1 / baseW.length), r0 = at.pf.ray(at.x, at.y, at.vp);
      const grab = own && hit ? hit.at : pivot;
      let handle = baseW[0], bd = Infinity;   // 吸附时落到目标上的那一点 = 离按下处最近的被挪的点
      for (const p of baseW) { const q = at.pf.project?.(p, at.vp); const d = q ? Math.hypot(q.x - at.x, q.y - at.y) : Infinity; if (d < bd) { bd = d; handle = p; } }
      const moving = new Set(rows);
      const Minv = inv(M);
      let last = at;
      const verb = kind === "move" ? "移动" : kind === "rotate" ? "旋转" : "缩放";
      const callsFor = (A: M34): readonly Call[] => [...adopt, { name: "mesh.transformPoints", args: { guid: layer, points: rows, xform: mul(Minv, mul(A, M)) } }];
      const guideFor = (dir: Pt3 | null, through: Pt3) => { if (dir) ctx.guides([{ a: add3(through, scale3(dir, -1000)), b: add3(through, scale3(dir, 1000)), axis: axisNameOf(dir, ctx.world().frame) }]); };
      const solve = (c: ToolCtx, s: PointerSample, typed: number | null): M34 => {
        const snapOn = c.config.snapBase !== s.mods.shift;
        if (kind === "move") {
          const kk = moveLock(c.lock), k = kk.axis || kk.plane || !c.grip ? kk : { axis: c.grip.axis, plane: c.grip.plane }; let d: Pt3;
          const t = snapOn && typed === null ? c.snapFreeform(s, { has: (e) => e.asset === layer && e.domain === "point" && moving.has(e.row) }) : null;
          if (t) { d = sub3(t.p, handle); if (k.axis) d = scale3(k.axis, dot3(d, k.axis)); else if (k.plane) d = sub3(d, scale3(k.plane, dot3(d, k.plane))); c.mark({ at: t.p, kind: t.kind }); }
          else { const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp); d = dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), grab, k, dragMaxLen(r0, top, bot, grab)).d; }
          if (typed !== null) { const dir = k.axis ?? (len3(d) > 1e-9 ? normalize3(d) : null); d = dir ? scale3(dir, typed) : { x: 0, y: 0, z: 0 }; }
          guideFor(kk.axis, grab);
          c.hint(`${verb} ${len3(d).toFixed(4)} m${c.grip ? `（手柄：${c.grip.say}）` : ""}`);
          return translate(d);
        }
        const ps = s.pf.project?.(pivot, s.vp);
        if (!ps) return translate({ x: 0, y: 0, z: 0 });
        let d0 = { x: at.x - ps.x, y: at.y - ps.y };
        const L0 = Math.hypot(d0.x, d0.y);
        if (L0 < SCALE_REF_PX) d0 = L0 > 1e-6 ? { x: d0.x / L0 * SCALE_REF_PX, y: d0.y / L0 * SCALE_REF_PX } : { x: SCALE_REF_PX, y: 0 };
        if (kind === "rotate") {
          const k = rotateLock(c.lock), ax = k.axis ?? c.grip?.axis ?? null, toCam = scale3(s.pf.ray(ps.x, ps.y, s.vp).dir, -1), axis = normalize3(ax ?? toCam);
          const a0 = Math.atan2(at.y - ps.y, at.x - ps.x), a1 = Math.atan2(s.y - ps.y, s.x - ps.x);   // 绕变换中心量角（老规矩：虚中心只给缩放）
          let th = a0 - a1; if (dot3(axis, toCam) < 0) th = -th; th = Math.atan2(Math.sin(th), Math.cos(th));
          if (snapOn) th = Math.round(th / ROT_STEP) * ROT_STEP;
          if (typed !== null) th = typed;
          guideFor(k.axis, pivot);
          c.hint(`${verb} ${(th * 180 / Math.PI).toFixed(1)}°${c.grip ? `（手柄：${c.grip.say}）` : ""}`);
          return around(pivot, rot(axis, th));
        }
        const k = scaleLock(c.lock), keyed = !!(k.axis || k.plane), ax = keyed ? k.axis : c.grip?.axis ?? null, pn = keyed ? k.plane : c.grip?.plane ?? null, o = { x: at.x - d0.x, y: at.y - d0.y };
        let f = Math.hypot(s.x - o.x, s.y - o.y) / Math.hypot(d0.x, d0.y);
        if (snapOn) f = Math.round(f / SCALE_STEP) * SCALE_STEP;
        if (typed !== null) f = typed;
        guideFor(k.axis, pivot);
        c.hint(`${verb} ×${f.toFixed(3)}${c.grip ? `（手柄：${c.grip.say}）` : ""}`);
        return around(pivot, scl(f, ax, pn));
      };
      const g: ToolGesture = {
        label: verb,
        frame(c, s) { last = s; return callsFor(solve(c, s, null)); },
        typed(c, text) {
          const v = parseQuantity(text, { q: kind === "move" ? "length" : kind === "rotate" ? "angle" : "factor" });
          if (typeof v !== "number") { c.hint(`打的数读不懂：${v.error}`); return callsFor(solve(c, last, null)); }
          return callsFor(solve(c, last, v));
        },
      };
      return g;
  }
}
export const MOVE_TOOL = makeTool("move"), ROTATE_TOOL = makeTool("rotate"), SCALE_TOOL = makeTool("scale");
