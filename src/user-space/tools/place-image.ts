// src/user-space/tools/place-image.ts —— 「放图片」：导入的一张图在视口里摆成图片平面（导入工单第一期第 4 刀，2026-12-18 Claude Opus 5.5）。
// 设计 = ai-docs/20261217-import-workorder.md 第二节第 5、10、11 条、第四节第 4 刀：「大小是手势，不是先填数」（user 12-17）；导入 = 比着真的场景看，带马后炮。
//
// 一次导入到了，交互内核把那一份「一次导入」（../interaction/image-import-step.ts）交给这里拿着（hold），再进这把快捷工具（④ 直接指令式：进来不起手，等下一下按下）。
//   · 停着：光标下画一个框 = 点一下会放出来的那一张平面（预演）。
//   · 按下的那一点 = 新平面的原点落在哪：点中了东西 = 点中的那一点；没有 = 这一层的地面（xy 面）。轴照这一层，不贴着点中的面（user 12-17：「贴着点中的面」不做）。
//   · 点一下 = 照视口里合适的大小（长边 = 视口短边的一半在那一点的长度）；按下拖 = 拖出大小（长宽比锁住）：横向居中时长边 = 拖的距离 × 2，否则 × 1。拖的时候能打数 = 宽。
//   · 立着朝哪边 = 按下那一刻，这一层的四根水平轴里最朝着镜头的那一根（导入工单第三节第 3 条，Fable 提的，user 没单独回）。
//   · 松手 = 落定，马后炮里改平放 / 立着、原点两格、宽、高、当参考用、最长边、取样。Esc / 换工具 = 没摆，像没导入过（交互内核放掉原图）。
// 拿着的那一份落定之后交给马后炮（lastStepEdit 交出去的就是它），这里不再拿着。
import type { ApiCall } from "../../systems/api/index.ts";
import { type Pt3, dot3, normalize3, rayPlane, sub3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { worldPerPx } from "../../view/camera.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import { asOriginHorizontal, asOriginVertical, originBy } from "./origin-rule.ts";
import { planeFrame, type ImageFacing, type ImageImportStep, type ImagePlace } from "../interaction/image-import-step.ts";
import type { Guide, PointerSample, ToolClass, ToolCtx, ToolGesture, ToolKeys } from "./tool.ts";

export const PLACE_IMAGE = "place_image";
/** 点一下的大小：长边 = 视口短边的这么多份（在落点那里的长度）。 */
const FIT_SHARE = 0.5;

/** 交互内核和这把工具之间：这一刻拿着的那一份「一次导入」。 */
export interface ImagePlacing {
  readonly tool: ToolClass;
  /** 拿着这一份（之前拿着的先交回去给叫的人放）。 */
  hold(step: ImageImportStep): void;
  /** 现在拿着的；没有 = null。 */
  holding(): ImageImportStep | null;
  /** 不再拿着（交回去：没落定 = 叫的人放掉原图）。 */
  take(): ImageImportStep | null;
}

type M = ArrayLike<number>;
const apply = (m: M, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] });
const applyDir = (m: M, d: Pt3): Pt3 => ({ x: m[0] * d.x + m[1] * d.y + m[2] * d.z, y: m[4] * d.x + m[5] * d.y + m[6] * d.z, z: m[8] * d.x + m[9] * d.y + m[10] * d.z });
function inverse(m: M): number[] | null {
  const [a, b, c, tx, d, e, f, ty, g, h, i, tz] = Array.from(m);
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!det) return null;
  const r = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((x) => x / det);
  return [r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz), r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz), r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz)];
}

/** 按下（或停着）的那一刻：原点落在哪（这一层的坐标、世界坐标）、立着朝哪边、点一下多宽、一像素多长（这一层的长度）。算不出 = null。 */
interface Anchor { readonly local: Pt3; readonly world: Pt3; readonly facing: ImageFacing; readonly fitWidth: number; readonly perPx: number }
function anchorAt(ctx: ToolCtx, at: PointerSample, aspect: number): Anchor | null {
  const LM = ctx.activeMatrix() ?? (ctx.layerPath.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null), inv = LM ? inverse(LM) : null;
  if (!LM || !inv) return null;
  const ray = at.pf.ray(at.x, at.y, at.vp), hit = ctx.pick(at);
  let world: Pt3 | null = hit ? { x: hit.at.x, y: hit.at.y, z: hit.at.z } : null;
  if (!world) {   // 这一层的地面：它自己的 xy 面
    const o = apply(LM, { x: 0, y: 0, z: 0 }), n = normalize3({ x: inv[8], y: inv[9], z: inv[10] });   // 法向 = 逆的转置乘 z（缩放不均匀也对）
    const g = rayPlane(ray.origin, ray.dir, n, dot3(n, o));
    if (g && dot3(sub3(g, ray.origin), ray.dir) > 0) world = g;
  }
  if (!world) return null;
  const local = apply(inv, world), d = applyDir(inv, ray.dir);
  const facing: ImageFacing = Math.abs(d.x) >= Math.abs(d.y) ? (d.x > 0 ? "-x" : "+x") : (d.y > 0 ? "-y" : "+y");   // 面朝镜头
  const wpp = worldPerPx(at.pf, at.vp, world);
  if (!wpp) return null;
  const scale = hypot(inv[0], inv[4], inv[8]) || 1, perPx = wpp * scale;
  const long = FIT_SHARE * Math.min(at.vp.w, at.vp.h) * perPx;
  return { local, world, facing, fitWidth: aspect >= 1 ? long : long * aspect, perPx };
}

/** 一张平面摆在 p、宽 W 时四个角在世界里的位置（预演的框）。规则和「一次导入」交给 mesh.add_primitive 的同一份（原点的规则、坐标架）。 */
function outline(ctx: ToolCtx, step: ImageImportStep, p: ImagePlace, W: number): Guide[] {
  const LM = ctx.activeMatrix() ?? (ctx.layerPath.length === 0 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] : null);
  if (!LM) return [];
  const v = step.values, H = W / step.aspect, f = planeFrame(step.orientation === "upright" ? p.facing : null);
  const corner = (a: number, b: number): number[] => [0, 1, 2].map((k) => a * f.x[k] + b * f.y[k]);
  const pts = [corner(0, 0), corner(W, 0), corner(W, -H), corner(0, -H)], o = originBy(pts, 2, asOriginHorizontal(v.origin_h), asOriginVertical(v.origin_v));
  const w = pts.map((q) => apply(LM, { x: p.at[0] + q[0] - o[0], y: p.at[1] + q[1] - o[1], z: p.at[2] + q[2] - o[2] }));
  return w.map((a, i) => ({ a, b: w[(i + 1) % 4], axis: null }));
}

const KEYS: ToolKeys = { any: [{ keys: "点", does: "照视口里合适的大小放" }, { keys: "拖", does: "拖出大小" }] };

/** 开一份：这把工具和它拿着的那一份。 */
export function openImagePlacing(): ImagePlacing {
  let held: ImageImportStep | null = null;
  const tool: ToolClass = {
    id: PLACE_IMAGE,
    phonology: { penLight: "hover" },   // 笔轻按 = 找位置，重按 = 定位置（同拉出）
    mode: {
      kind: "no-selection-command",
      keys: KEYS,
      hover(ctx, at) {
        const step = held;
        if (!step) { ctx.guides([]); ctx.hint("放图片：先导入一张图（☰ 文件 › 导入图片…、粘贴、拖进来）"); return; }
        const A = anchorAt(ctx, at, step.aspect);
        if (!A) { ctx.guides([]); ctx.hint("放图片：移到东西上或者地面上"); return; }
        ctx.guides(outline(ctx, step, { at: [A.local.x, A.local.y, A.local.z], facing: A.facing }, A.fitWidth));
        ctx.hint(`放图片：点 = 宽 ${fmtLen(A.fitWidth)} · 拖 = 拖出大小 · Esc = 不导入了`);
      },
      begin(ctx, at): ToolGesture | null {
        const step = held;
        if (!step) { ctx.hint("放图片：先导入一张图"); return null; }
        const A = anchorAt(ctx, at, step.aspect);
        if (!A) { ctx.hint("放图片：按在东西上或者地面上"); return null; }
        ctx.guides([]);
        const place: ImagePlace = { at: [A.local.x, A.local.y, A.local.z], facing: A.facing }, down = { x: at.x, y: at.y };
        const dragging = at.motion === "drag", centred = (): boolean => asOriginHorizontal(step.values.origin_h) === "center";
        let width = A.fitWidth;
        const callsAt = (W: number): readonly ApiCall[] => { width = W; ctx.hint(`放图片：宽 ${fmtLen(W)} × 高 ${fmtLen(W / step.aspect)}`); return step.place(place, W); };
        /** 拖出来的宽：长边 = 拖的距离（横向居中 × 2）。没拖 / 太短 = 点一下的那个宽。 */
        const dragged = (s: PointerSample): number => {
          if (!dragging) return A.fitWidth;
          const long = hypot(s.x - down.x, s.y - down.y) * A.perPx * (centred() ? 2 : 1);
          if (!(long > 1e-9)) return A.fitWidth;
          return step.aspect >= 1 ? long : long * step.aspect;
        };
        return {
          label: "导入图片",
          frame: (_c, s) => callsAt(dragged(s)),
          typed(c, text) {
            const v = parseQuantity(text, { q: "length" });
            if (typeof v !== "number") { c.hint(`放图片：${v.error}`); return null; }
            if (!(v > 0)) { c.hint("放图片：宽要大于 0"); return null; }
            return callsAt(v);
          },
          settled: () => `导入了图片（宽 ${fmtLen(width)}）：马后炮里改摆法、原点、大小`,
          lastStepEdit: () => { if (held === step) held = null; return step; },   // 落定了 = 交给马后炮，这里不再拿着
        };
      },
    },
    shortcut: { kind: "direct-command" },
  };
  return {
    tool,
    hold(step) { held = step; },
    holding: () => held,
    take() { const s = held; held = null; return s; },
  };
}
