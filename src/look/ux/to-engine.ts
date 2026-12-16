// src/look/ux/to-engine.ts —— 画风的函数答出来的几格，翻成渲染引擎现在收的样子。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀：这一刀渲染引擎的契约不动）。
//
// UX 往渲染引擎交东西只有这一条路。两段：
//   · translateUx：UX 交的自带坐标的项（./words.ts 的 UxItem）→ 引擎的辅助几何项。
//   · engine* 那几个：现在还经渲染引擎的标记槽、一帧输入上的几格画的词（选中的面、边、点；编辑线、全部点、软边淡线）——
//     从同一个函数取答案，摆成引擎要的形状。第 4、5、6 刀引擎学会「照某几行 / 整份，用给的样子画」之后，这几个一个一个拿掉。
// 这里只有「答案的一格 → 引擎的一个量」的对应，不写任何颜色值、像素数（那些在 ./answer.ts）。
import { hexToLinear, type EditLineLook, type MarkAccent, type OverlayCtx, type OverlayItem, type OverlayLines, type OverlayMarker, type OverlayPoints, type OverlayTris, type PointLook, type PointSlot, type SoftEdgeLook } from "../render-engine.ts";
import type { UxAnswer, UxLook, UxPrimitive } from "./answer.ts";
import type { UxFacePart, UxItem, UxLinePart, UxScreenPath, UxSolidPart, UxTone, UxWord } from "./words.ts";

const srgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const depth = (a: UxAnswer): "visible" | "through" => (a.occluded === "hide" ? "visible" : "through");
/** 答案里引擎的每种辅助几何都认的几格：涂多浓、叠放次序、排在后处理之后、原分辨率（缺省的不写）。 */
const common = (a: UxAnswer): { alpha?: number; layer?: number; stage?: 1; resolution?: "native" } => ({ ...(a.alpha !== undefined ? { alpha: a.alpha } : {}), ...(a.layer !== undefined ? { layer: a.layer } : {}), ...(a.stage === "after_post" ? { stage: 1 as const } : {}), ...(a.resolution === "native" ? { resolution: "native" as const } : {}) });
const GEOM = { cone: "cone", box: "box", half_sphere: "sphereHalf", plane: "plane", ball: "sphere" } as const;

/** 屏幕坐标的折线 → 一组线段：虚线在屏幕像素里切好，每个端点用引擎的量尺换成世界里的点。这个视图没有屏幕 = 不画。 */
function screenPath(it: UxScreenPath, ctx: OverlayCtx, a: UxAnswer, key: string): OverlayItem[] {
  const pts = it.closed && it.points.length > 2 ? [...it.points, it.points[0]!] : it.points;
  if (pts.length < 2 || !ctx.atScreen(0, 0)) return [];
  const positions: number[] = [];
  const seg = (ax: number, ay: number, bx: number, by: number): void => { const p = ctx.atScreen(ax, ay)!, q = ctx.atScreen(bx, by)!; positions.push(p.x, p.y, p.z, q.x, q.y, q.z); };
  const dash = a.shape === "dashed" && a.dash_px ? a.dash_px : null, on = dash ? dash[0] : Infinity, period = dash ? dash[0] + dash[1] : Infinity;
  let s = 0;   // 沿着折线走过的长度（虚线的相位跨过拐角接着数）
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!, q = pts[i + 1]!, L = Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y));
    if (L === 0) continue;
    if (!dash) { seg(p.x, p.y, q.x, q.y); continue; }
    const at = (t: number): [number, number] => [p.x + ((q.x - p.x) * t) / L, p.y + ((q.y - p.y) * t) / L];
    for (let t = 0; t < L;) {
      const ph = (s + t) % period, step = ph < on ? on - ph : period - ph, e = Math.min(L, t + step);
      if (ph < on) { const [x0, y0] = at(t), [x1, y1] = at(e); seg(x0, y0, x1, y1); }
      t = e;
    }
    s += L;
  }
  return [{ kind: "lines", id: it.id, key: `${positions.join(",")}|${key}`, positions, colors: null, color: a.color, depth: "through", widthPx: a.size_px!, ...common(a) } as OverlayLines];
}

/** UX 交的项 → 引擎的辅助几何项。键带上画风的缓存键和函数的缓存键：换了画风、换了本机的选中色 = 颜色可能变了，引擎重建。 */
export function translateUx(items: readonly UxItem[], ctx: OverlayCtx, ux: UxLook): OverlayItem[] {
  const key = `${ctx.lookKey}|${ux.key}`, out: OverlayItem[] = [];
  const ask = (word: UxWord, primitive: UxPrimitive, part: UxLinePart | UxSolidPart | UxFacePart | undefined, tone: UxTone | undefined): UxAnswer =>
    ux.answer({ word, primitive, ...(part !== undefined ? { part } : {}), ...(tone?.which !== undefined ? { which: tone.which } : {}), ...(tone?.state !== undefined ? { state: tone.state } : {}) });
  for (const it of items) {
    switch (it.geometry) {
      case "lines": {
        const a = ask(it.word, "line", it.part, it.tone);
        let colors: number[] | null = null;
        if (it.tones) { colors = []; for (const t of it.tones) { const [r, g, b] = hexToLinear(ask(it.word, "line", it.part, t).color); colors.push(r, g, b, r, g, b); } }
        out.push({ kind: "lines", id: it.id, key: `${it.key}|${key}`, positions: it.positions, colors, ...(it.tones ? {} : { color: a.color }), widthPx: a.size_px!, depth: depth(a), ...common(a) } as OverlayLines);
        break;
      }
      case "points": {
        const a = ask(it.word, "point", undefined, it.tone);
        if (a.shape === "ball") {   // 画风答的是小球：每个点一个，大小照那一点处一个 CSS 像素多长换成世界长度
          for (let i = 0; 3 * i < it.positions.length; i++) {
            const at = { x: it.positions[3 * i]!, y: it.positions[3 * i + 1]!, z: it.positions[3 * i + 2]! };
            out.push({ kind: "marker", id: i === 0 ? it.id : `${it.id}/${i}`, at, scale: a.size_px! * ctx.worldPerPx(at), color: a.color, geom: GEOM.ball, depth: depth(a), ...common(a) } as OverlayMarker);
          }
          break;
        }
        out.push({ kind: "points", id: it.id, key: `${it.key}|${key}`, positions: it.positions, colors: null, color: a.color, sizePx: a.size_px!, shape: "round", pull: a.nudge ?? null, depth: depth(a), ...common(a) } as OverlayPoints);
        break;
      }
      case "faces": {
        const a = ask(it.word, "face", it.part, it.tone);
        out.push({ kind: "tris", id: it.id, key: `${it.key}|${key}`, positions: it.positions, color: a.color, doubleSide: true, depth: depth(a), ...common(a) } as OverlayTris);
        break;
      }
      case "solid": {
        const a = ask(it.word, "solid", it.part, it.tone);
        if (a.shape !== "cone" && a.shape !== "box" && a.shape !== "half_sphere" && a.shape !== "plane") throw new Error(`实心的零件「${it.part}」答的形状 ${a.shape} 渲染引擎不会画`);
        out.push({ kind: "marker", id: it.id, at: it.at, scale: it.size, color: a.color, ...(it.orient ? { orient: it.orient } : {}), geom: GEOM[a.shape], depth: depth(a), ...(a.shape === "plane" ? { doubleSide: true } : {}), ...common(a) } as OverlayMarker);
        break;
      }
      case "screen_path": out.push(...screenPath(it, ctx, ask(it.word, "screen_line", undefined, it.tone), key)); break;
    }
  }
  return out;
}

// ---------------- 还经引擎的标记槽和一帧输入上的几格画的词 ----------------
/** 一种点的画法（引擎的 PointLook）。 */
function pointLook(a: UxAnswer): PointLook {
  return { sizePx: a.size_px!, shape: "round", pull: a.nudge ?? null, depth: depth(a), ...common(a), color: a.color };
}
/** 这一帧每种点的画法（一帧输入的 pointLook）：正在编辑的那一层的全部点、选中的点、Active 的那一个点。 */
export function enginePointLooks(ux: UxLook): Readonly<Record<PointSlot, PointLook>> {
  return { point: pointLook(ux.answer({ word: "edit_point", primitive: "point" })), pointSelected: pointLook(ux.answer({ word: "selected", primitive: "point" })), pointActive: pointLook(ux.answer({ word: "active", primitive: "point" })) };
}
/** 软边淡线（一帧输入的 softEdgeLook）。 */
export function engineSoftEdgeLook(ux: UxLook): SoftEdgeLook { return { color: ux.answer({ word: "soft_edge", primitive: "line" }).color }; }
/** 编辑线（一帧输入的 editLineLook）。 */
export function engineEditLineLook(ux: UxLook): EditLineLook { return { color: ux.answer({ word: "edit_edge", primitive: "line" }).color }; }
/** 选中的那一套（引擎的 setAccent）：面、边、点的标记槽各用什么颜色。引擎自己不再合成：交给它的画风用 engineLook 包过（./facts.ts）。 */
export function engineAccent(ux: UxLook): MarkAccent {
  const c = (word: UxWord, primitive: UxPrimitive): number => ux.answer({ word, primitive }).color;
  return {
    marks: { faceSelected: c("selected", "face"), faceActive: c("active", "face"), faceHover: c("hover", "face"), edgeSelected: c("selected", "line"), edgeActive: c("active", "line"), pointSelected: c("selected", "point"), pointActive: c("active", "point") },
    scrub: c("scrub", "line"), warn: c("warn", "line"),
  };
}
