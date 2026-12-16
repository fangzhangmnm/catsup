// src/look/ux/to-engine.ts —— 画风的函数答出来的几格，翻成渲染引擎现在收的样子。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀：这一刀渲染引擎的契约不动）。
//
// UX 往渲染引擎交东西只有这一条路。两段：
//   · translateUx：UX 交的项（./words.ts 的 UxItem；自带坐标的，和指着一份摆放的）→ 引擎的辅助几何项。
//   · engineMarks：现在还经渲染引擎的标记槽画的词（涂的选中的面）和外面变淡——从同一个函数取颜色，写在标记上。第 6 刀引擎学会照某几行的面画之后拿掉。
//     编辑线、全部点、软边淡线、选中的点（第 4 刀起）、选中的边（第 5 刀起）走 translateUx（引擎的「照一份摆放画」）；以前的 setAccent、engineAccent、engineLook 没了。
// 这里只有「答案的一格 → 引擎的一个量」的对应，不写任何颜色值、像素数（那些在 ./answer.ts）。
import { hexToLinear, type Mark, type OverlayCtx, type OverlayItem, type OverlayLines, type OverlayMarker, type OverlayPlacementEdges, type OverlayPlacementPoints, type OverlayPoints, type OverlayTris } from "../render-engine.ts";
import type { UxAnswer, UxLook, UxPrimitive } from "./answer.ts";
import type { UxFacePart, UxItem, UxLinePart, UxScreenPath, UxSolidPart, UxTone, UxWord } from "./words.ts";

const srgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const depth = (a: UxAnswer): "visible" | "through" => (a.occluded === "same" ? "through" : "visible");   // faint：被挡住的那一段另说（occludedAlpha）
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
      case "placement": {   // 指着一份摆放的：不带坐标，引擎照那份摆放现在的几何画
        if (it.element === "points") {
          const a = ask(it.word, "point", undefined, it.tone);
          if (a.shape !== "disc") throw new Error(`一份摆放上的点「${it.word}」答的形状 ${a.shape} 渲染引擎不会画`);
          out.push({ kind: "placement_points", id: it.id, placement: it.placement, ...(it.rows ? { rows: it.rows } : {}), color: a.color, sizePx: a.size_px!, shape: "round", pull: a.nudge ?? null, depth: depth(a), ...common(a) } as OverlayPlacementPoints);
          break;
        }
        const face = it.element === "faces", a = ask(it.word, face ? "face" : "line", undefined, it.tone);
        if (face && a.shape === "fill") break;   // 涂的面还经引擎的标记槽（engineMarks；第 6 刀改成从这里走）
        if (face && !it.rows) throw new Error(`一份摆放上的面「${it.word}」要点名哪几行`);
        if (a.shape !== (face ? "outline" : "solid") || a.occluded === "same") throw new Error(`一份摆放上的边「${it.word}」：虚线、被挡住照画，渲染引擎还不会画（接口工单第 8 刀）`);
        out.push({ kind: "placement_edges", id: it.id, placement: it.placement, edges: it.element === "smooth_edges" ? "smooth" : "all", ...(it.rows ? (face ? { aroundFaces: it.rows } : { rows: it.rows }) : {}), color: a.color, widthPx: a.size_px ?? "edge", depth: "visible", ...common(a), ...(a.occluded === "faint" ? { occludedAlpha: a.occluded_alpha! } : {}), ...(a.replaces_look_lines ? { insteadOfContentLines: true } : {}) } as OverlayPlacementEdges);
        break;
      }
    }
  }
  return out;
}

// ---------------- 还经引擎的标记槽画的词 ----------------
/** 派生数据「选中的标记」→ 渲染引擎的标记：外面变淡原样；选中的面 = 画风答涂的才交，颜色从函数取（答一圈边的、选中的边和点走 translateUx）。
 *  同一份标记、同一个函数只翻一次。 */
const FACE_WORDS: Readonly<Record<string, UxWord>> = { faceSelected: "selected", faceActive: "active", faceHover: "hover" };
let marksOf: { readonly from: readonly unknown[]; readonly ux: UxLook; readonly out: readonly Mark[] } | null = null;
export function engineMarks(marks: readonly { readonly pool: string; readonly id: number; readonly domain: string; readonly rows?: readonly number[]; readonly material: string }[], ux: UxLook): readonly Mark[] {
  if (marksOf?.from === marks && marksOf.ux === ux) return marksOf.out;
  const out: Mark[] = [];
  for (const { pool, id, domain, rows, material } of marks) {
    if ((domain === "face" || domain === "edge") && (material === "faceDim" || material === "edgeDim")) { out.push({ pool, id, domain, material }); continue; }
    const word = domain === "face" ? FACE_WORDS[material] : undefined;
    if (!word) continue;
    const a = ux.answer({ word, primitive: "face" });
    if (a.shape === "fill") out.push({ pool, id, domain: "face", ...(rows ? { rows } : {}), material: material as "faceSelected" | "faceActive" | "faceHover", color: a.color });
  }
  marksOf = { from: marks, ux, out };
  return out;
}
