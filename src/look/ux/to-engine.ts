// src/look/ux/to-engine.ts —— 画风的函数答出来的几格，翻成渲染引擎现在收的样子。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀：这一刀渲染引擎的契约不动）。
//
// UX 往渲染引擎交东西只有这一条路：translateUx = UX 交的项（./words.ts 的 UxItem；自带坐标的，和指着一份摆放的）→ 引擎的辅助几何项。
// 以前另有一段 engineMarks（涂的选中的面、外面变淡经引擎的标记槽），第 6 刀（2026-12-16）拿掉：引擎没有标记槽了。
// 这里只有「答案的一格 → 引擎的一个量」的对应，不写任何颜色值、像素数（那些在 ./answer.ts）。
import { hexToLinear, type OverlayCtx, type OverlayItem, type OverlayLines, type OverlayMarker, type OverlayPlacementEdges, type OverlayPlacementFaces, type OverlayPlacementPoints, type OverlayPoints, type OverlayTris } from "../render-engine.ts";
import type { UxAnswer, UxLook, UxPrimitive } from "./answer.ts";
import type { UxFacePart, UxItem, UxLinePart, UxScreenPath, UxSolidPart, UxTone, UxWord } from "./words.ts";

const srgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const depth = (a: UxAnswer): "visible" | "through" => (a.occluded === "same" ? "through" : "visible");   // faint：被挡住的那一段另说（occludedAlpha）
/** 答案里引擎的每种辅助几何都认的几格：涂多浓、叠放次序、画在哪一步（量化之后 = stage 1，屏幕之后 = 原分辨率；缺省的不写）。 */
const common = (a: UxAnswer): { alpha?: number; layer?: number; stage?: 1; resolution?: "native"; rim?: true } => ({ ...(a.rim ? { rim: true as const } : {}), ...(a.alpha !== undefined ? { alpha: a.alpha } : {}), ...(a.layer !== undefined ? { layer: a.layer } : {}), ...(a.pass === "after_quantize" ? { stage: 1 as const } : {}), ...(a.pass === "after_screen" ? { resolution: "native" as const } : {}) });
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
export function translateUx(items: readonly UxItem[], ctx: OverlayCtx, ux: UxLook, phase: "rest" | "flip" = "rest"): OverlayItem[] {
  const key = `${ctx.lookKey}|${ux.key}`, out: OverlayItem[] = [];
  const ask = (word: UxWord, primitive: UxPrimitive, part: UxLinePart | UxSolidPart | UxFacePart | undefined, tone: UxTone | undefined): UxAnswer =>
    ux.answer({ word, primitive, feel_per_render_pixel: ctx.feelPerRenderPixel, phase, ...(part !== undefined ? { part } : {}), ...(tone?.which !== undefined ? { which: tone.which } : {}), ...(tone?.state !== undefined ? { state: tone.state } : {}) });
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
        if (a.shape === "pixel_square" || a.shape === "hollow_square") { out.push({ kind: "points", id: it.id, key: `${it.key}|${key}`, positions: it.positions, colors: null, color: a.color, sizePx: a.size_cells! * ctx.feelPerRenderPixel, shape: a.shape === "hollow_square" ? "hollow" : "square", pull: a.nudge ?? null, depth: depth(a), ...common(a) } as OverlayPoints); break; }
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
        if (a.shape === "none") break;
        if (a.shape === "dots" || a.shape === "invert") {   // 自带坐标的面没有「照底下的深浅挑颜色」的画法：只画它那一圈边
          const P = it.positions, edges = new Map<string, number[]>();
          for (let t = 0; t + 8 < P.length; t += 9) for (const [i, j] of [[0, 3], [3, 6], [6, 0]] as const) { const A = P.slice(t + i, t + i + 3), B = P.slice(t + j, t + j + 3), k = [A.join(), B.join()].sort().join("|"); if (edges.has(k)) edges.set(k, []); else edges.set(k, [...A, ...B]); }
          out.push({ kind: "lines", id: it.id, key: `${it.key}|ring|${key}`, positions: [...edges.values()].flat(), colors: null, color: a.color, widthPx: a.size_px!, depth: depth(a), ...common(a), rim: true } as OverlayLines);
          break;
        }
        out.push({ kind: "tris", id: it.id, key: `${it.key}|${key}`, positions: it.positions, color: a.color, doubleSide: true, depth: depth(a), ...common(a) } as OverlayTris);
        break;
      }
      case "solid": {
        const a = ask(it.word, "solid", it.part, it.tone);
        if (a.shape === "pixel_square") {   // 数着画面的像素画的方块 = 一个方的点，正对屏幕
          out.push({ kind: "points", id: it.id, key: `${it.at.x},${it.at.y},${it.at.z}|${key}`, positions: [it.at.x, it.at.y, it.at.z], colors: null, color: a.color, sizePx: a.size_cells! * ctx.feelPerRenderPixel, shape: "square", pull: null, depth: depth(a), ...common(a) } as OverlayPoints);
          break;
        }
        if (a.shape !== "cone" && a.shape !== "box" && a.shape !== "half_sphere" && a.shape !== "plane") throw new Error(`实心的零件「${it.part}」答的形状 ${a.shape} 渲染引擎不会画`);
        out.push({ kind: "marker", id: it.id, at: it.at, scale: it.size, color: a.color, ...(it.orient ? { orient: it.orient } : {}), geom: GEOM[a.shape], depth: depth(a), ...(a.shape === "plane" ? { doubleSide: true } : {}), ...common(a) } as OverlayMarker);
        break;
      }
      case "screen_path": out.push(...screenPath(it, ctx, ask(it.word, "screen_line", undefined, it.tone), key)); break;
      case "placement": {   // 指着一份摆放的：不带坐标，引擎照那份摆放现在的几何画
        if (it.element === "points") {
          const a = ask(it.word, "point", undefined, it.tone);
          if (a.shape === "pixel_square" || a.shape === "hollow_square") { out.push({ kind: "placement_points", id: it.id, placement: it.placement, ...(it.rows ? { rows: it.rows } : {}), color: a.color, sizePx: a.size_cells! * ctx.feelPerRenderPixel, shape: a.shape === "hollow_square" ? "hollow" : "square", pull: a.nudge ?? null, depth: depth(a), ...common(a), ...(a.occluded === "faint" ? { occludedAlpha: a.occluded_alpha! } : {}) } as OverlayPlacementPoints); break; }
          if (a.shape !== "disc") throw new Error(`一份摆放上的点「${it.word}」答的形状 ${a.shape} 渲染引擎不会画`);
          out.push({ kind: "placement_points", id: it.id, placement: it.placement, ...(it.rows ? { rows: it.rows } : {}), color: a.color, sizePx: a.size_px!, shape: "round", pull: a.nudge ?? null, depth: depth(a), ...common(a), ...(a.occluded === "faint" ? { occludedAlpha: a.occluded_alpha! } : {}) } as OverlayPlacementPoints);
          break;
        }
        if (it.element === "look_lines") {   // 画风的线原样盖一遍
          out.push({ kind: "placement_edges", id: it.id, placement: it.placement, edges: "content", color: ask(it.word, "line", undefined, it.tone).color, widthPx: "edge", depth: "visible", ...common(ask(it.word, "line", undefined, it.tone)) } as OverlayPlacementEdges);
          break;
        }
        const face = it.element === "faces", a = ask(it.word, face ? "face" : "line", undefined, it.tone);
        if (face && a.shape === "none") break;
        if (face && (a.shape === "dots" || a.shape === "invert")) {
          out.push({ kind: "placement_faces", id: it.id, placement: it.placement, ...(it.rows ? { rows: it.rows } : {}), color: a.color, depth: "visible", holes: a.covers_holes ? "cover" : "skip", against: a.shape === "dots" ? "dots" : "every", ...common(a) } as OverlayPlacementFaces);
          break;
        }
        if (face && a.shape === "fill") {
          if (a.occluded !== "hide") throw new Error(`一份摆放上的面「${it.word}」：被挡住照画，渲染引擎还不会画`);
          out.push({ kind: "placement_faces", id: it.id, placement: it.placement, ...(it.rows ? { rows: it.rows } : {}), color: a.color, depth: "visible", holes: a.covers_holes ? "cover" : "skip", ...common(a) } as OverlayPlacementFaces);
          break;
        }
        if (face && !it.rows) throw new Error(`一份摆放上的面「${it.word}」要点名哪几行`);
        if (a.shape !== (face ? "outline" : "solid") || a.occluded === "same") throw new Error(`一份摆放上的边「${it.word}」：虚线、被挡住照画，渲染引擎还不会画（接口工单第 8 刀）`);
        out.push({ kind: "placement_edges", id: it.id, placement: it.placement, edges: it.element === "smooth_edges" ? "smooth" : "all", ...(it.rows ? (face ? { aroundFaces: it.rows } : { rows: it.rows }) : {}), color: a.color, widthPx: a.size_px ?? "edge", depth: "visible", ...common(a), ...(a.occluded === "faint" ? { occludedAlpha: a.occluded_alpha! } : {}), ...(a.replaces_look_lines ? { insteadOfContentLines: true } : {}) } as OverlayPlacementEdges);
        break;
      }
    }
  }
  return out;
}
