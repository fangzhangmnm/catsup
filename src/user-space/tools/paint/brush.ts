// src/user-space/tools/paint/brush.ts —— 绘制模式的画笔、橡皮、吸管（绘制工单第 25 刀 = 第一期毕业）。
// created 2026-12-13 by Claude Opus 5.5。摆法 user 12-13 定 = ai-docs/talks/20261213-paint-knife25-layout.md；工具的种类和前提 = 工单第四节「第 25 刀」。
//
// 画笔、橡皮 = ②c 无需选区的直接指令式模式工具（每一下都归这把工具；不看、不改选区）。一笔 = 手势里开着的一样东西（ToolGesture.leavesOpen；绘制返工工单第 3 刀，2026-12-16 Claude Opus 5.5）：
//   屏幕上的点进一笔的手感（绘制系统 openStrokeFeel：平滑、间距、压感、渐细），每一帧一条 paint.stroke，写明「后面还有」：新定型的笔尖 = tips，还会变的 = tail（下一条来的时候整个换掉）。不回到记号。
//   抬笔 = 收尾（finish）：平滑收尾、收笔渐细，剩下的全部笔尖一条交完，这一条不写「后面还有」= 落进图层。Esc = 整笔取消。
// 屏幕上的线怎么落到表面上（placer）：平滑之后的每个点先对到它所在的渲染像素的正中（seenRayOf），再打一条射线（这一层的定义自己的坐标），问最后那一份表面上的落点（ctx.surfaceHit）；没打中（空处、屏外没有格）= 这一点和前一点之间断开。
// 起点没有特权（2026-12-17，屏外的输入；user：「同意」）：线上每一点各自问打没打中，从空处起笔划进模型照样画上；整笔一颗都没打中 = 什么都没画、历史不多一步。
//   路的单位（一个 texel 在空间里多长；笔尖沿线至少隔半个单位）= 1 / 这个 UV map 的 uv_policy 里记着的密度。
//   像素笔（texel 的映射第 6 刀，2026-12-16）：开了细分的面上 texel 比密度说的短，照密度隔会漏格。所以笔尖沿线隔半支笔，笔宽 = 几格 × 这一笔到现在碰到过的最短的 texel：
//     预设里照笔的大小算的那个间距（大小一笔之内不变）不用，单位 = 笔宽；
//     比一个屏幕像素还短的不再往短里算（密度本来就比屏幕像素细的照密度）。
// 笔的大小：普通的笔 = 屏幕像素，在这一笔第一次打中的那一点换成空间里的直径（那里一个屏幕像素在空间里多大；一笔之内不变；那一点之前没有笔尖可交）；一格一格的笔（像素笔、像素橡皮）= 几格宽，随命令带着（brush.pixel_size），空间里多大由绘制系统照每颗笔尖的落点算。
// 不透明度 = 每颗笔尖的浓度乘它（笔的模型里不透明度管一笔最多多浓；max 叠法下一模一样，over 叠法下近似）。
// 前提（ToolClass.premise，第 21 刀）：paint target 那一项没有自己的画布 = 光标打叉、按下出工具护栏，consent =「创建画布…」开弹窗（第 20 刀）：铺的方法、密度，确定 = paint.add_image。
// 吸管：按在模型上 = 取那一点 paint target 那张图合成好的颜色，写进画笔的颜色。直接指令式快捷工具（④）；两个入口进的是同一个变体（UX 表第 131 件，2026-12-15，Claude Fable 5.2）：
//   左栏那一格（放置表 RAIL_SHORTCUT）、Shift+X / I 都 = 进快捷工具，手上的模式工具不动；取完退出。没取到（点在空处、没画过的地方）= 留着等下一下；Esc、右键、再点一次左栏那一格 = 退出。
//   模式工具的变体留着是因为 ④ 的悬停、按下用它（tool.ts 的 ShortcutToolKind）；现在没有入口把它拿在手上。
import { englishUI, uiText } from "../../../controller/ui-language.ts";
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../../document-model/geometry-type/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { ApiCommandMap } from "../../../systems/api/registry.ts";
import { UV_POLICY, readUvPolicyEntry, texelDensityScaleOf } from "../../../systems/auto-uv/index.ts";
import { cos, hypot, sin } from "../../../utilities/exact-math/index.ts";
import type { AssetDoc } from "../../../document-model/asset-workpiece/index.ts";
import { openStrokeFeel, paintLayerPath, paintLayers, paintLayerState, paintTargetState, RESAMPLE_MOST_TEXELS, sampleImageColor, uvMapCanvas, type KernelBrushPreset, type StrokeFeel, type StrokeFeelPath, type StrokeFeelPlacer, type StrokeFeelSample } from "../../../systems/paint/index.ts";
import { TIP_STRIDE } from "../../../utilities/tip-coverage/index.ts";
import { type Xform, applyDir, applyPt, invertXform } from "../../../utilities/exact-math/vec3.ts";
import { ERASER_PRESETS, PEN_PRESETS, kernelPresetOf, presetOf, type BrushPresetRow } from "../../../controller/brush-presets.ts";
import type { OptionDef, OptionValue } from "../../../controller/tool-options.ts";
import type { LastStepEdit, PointerSample, ToolClass, ToolCtx, ToolGesture, ToolPremise } from "../tool.ts";

export const PAINT_PEN = "paint_pen", PAINT_ERASER = "paint_eraser", EYEDROPPER = "eyedropper";
/** 快捷按键面板上的动作（和键表进同一个门）：画笔 / 橡皮切换（E）。吸管第 60 刀起在左栏。 */
export const PAINT_TOGGLE_ERASER = "paint.toggle_eraser";
/** 没记密度的 UV map 上，一个 texel 在空间里多长（只给一笔的手感当间距的单位；paint.stroke 自己照 UV map 读密度）。 */
const FALLBACK_DENSITY = 64;

const IDENTITY: Xform = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
type Ray3 = { readonly origin: readonly [number, number, number]; readonly dir: readonly [number, number, number] };
/** 屏幕上一点 → 这一层的定义自己坐标里的一条射线。 */
export function layerRayOf(ctx: ToolCtx, at: PointerSample, x = at.x, y = at.y): Ray3 | null {
  const W = ctx.activeMatrix(), inv = invertXform(W ?? IDENTITY);
  if (!inv) return null;
  const r = at.pf.ray(x, y, at.vp), o = applyPt(inv, r.origin), d = applyDir(inv, r.dir);
  return { origin: [o.x, o.y, o.z], dir: [d.x, d.y, d.z] };
}
/** 看见的那一点的射线：光标所在的渲染像素的正中。那一格画面显示的就是正中那一点，所以画到、取到的是看见的那一格（texel 的映射第 4 刀，2026-12-16）。
 *  画笔、橡皮、吸管、油漆桶找落点都用它；屏外没有格 = null（没打中）；量长度（pixelLengthAt）照光标自己，不用它。 */
const seenPoint = (at: PointerSample, x: number, y: number): { x: number; y: number } | null => (at.vp.cells ? at.vp.cells.cellAt(x, y)?.renderPixelCenter ?? null : { x, y });
export function seenRayOf(ctx: ToolCtx, at: PointerSample, x = at.x, y = at.y): Ray3 | null {
  const c = seenPoint(at, x, y);
  return c && layerRayOf(ctx, at, c.x, c.y);
}
/** 落点那里一个屏幕像素在空间里多长（定义自己的坐标）：hitAt 投到这一点的视线上，和往右挪一个像素的那条视线上同一深度的点差多远。 */
function pixelLengthAt(ctx: ToolCtx, at: PointerSample, hitAt: readonly number[]): number | null {
  const a = layerRayOf(ctx, at), b = layerRayOf(ctx, at, at.x + 1, at.y);
  if (!a || !b) return null;
  const dd = a.dir[0] * a.dir[0] + a.dir[1] * a.dir[1] + a.dir[2] * a.dir[2], t = ((hitAt[0] - a.origin[0]) * a.dir[0] + (hitAt[1] - a.origin[1]) * a.dir[1] + (hitAt[2] - a.origin[2]) * a.dir[2]) / (dd || 1);
  const bb = b.dir[0] * b.dir[0] + b.dir[1] * b.dir[1] + b.dir[2] * b.dir[2], s = t * Math.sqrt(dd / (bb || 1));
  // 两条视线上同一深度的两点比：hitAt 不一定在视线上（没打中时给的是这一层的原点），先投到视线 a 上（2026-12-13 修：以前直接拿 hitAt 比，原点不在视线上时算出好几米，密度被夹成 1）
  const p = [a.origin[0] + a.dir[0] * t, a.origin[1] + a.dir[1] * t, a.origin[2] + a.dir[2] * t];
  const q = [b.origin[0] + b.dir[0] * s, b.origin[1] + b.dir[1] * s, b.origin[2] + b.dir[2] * s];
  const len = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  return len > 0 && Number.isFinite(len) ? len : null;
}
export const hexToRgb = (h: OptionValue): [number, number, number] => {
  const m = /^#([0-9a-f]{6})$/i.exec(String(h)), n = m ? parseInt(m[1], 16) : 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const rgbToHex = (r: number, g: number, b: number): string => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
const sampleOf = (at: PointerSample): StrokeFeelSample => ({ x: at.x, y: at.y, pressure: at.device === "pen" ? at.pressure : 1, time: Number.isFinite(at.t) ? at.t : null });
/** 一个数取整到最近的 2 的幂（user 12-13「还是2的次方吧」）。 */
const pow2 = (v: number): number => { const x = Math.max(1, Math.min(8192, v)); let p = 1; while (p * 2 <= x) p *= 2; return x - p < p * 2 - x ? p : p * 2; };

/** 这个 UV map 的 uv_policy 条目里记着的密度（texel 每米）；没有 = null（读法 = UV 系统的 readUvPolicyEntry）。 */
function densityOf(ctx: ToolCtx, layer: Guid, uv: string): number | null {
  const e = readUvPolicyEntry((ctx.reader.find(layer, []) as AssetDoc | undefined)?.[UV_POLICY], uv);
  return e !== "unreadable" && e.entry?.density !== undefined && e.entry.density > 0 ? e.entry.density : null;
}

// ───── 创建画布的弹窗

/** 固定的几档密度（texel 每米；user 12-13：2 的幂）。 */
const DENSITY_PRESETS = [32, 64, 128, 256, 512] as const;
/** 照现在视口推荐的几档：一个 texel 约等于屏幕上 1 / 2 / 4 个像素（user 12-13「按当前视口推荐 也应该有好几档」）。 */
const VIEW_STEPS = [1, 2, 4] as const;
const CUSTOM = "custom";
/** 照现在的视口推荐的密度：最近一次指针那一下打在模型上的那一点（没打中、在屏外 = 这一层的原点那个深度）一个屏幕像素在空间里多长。没有指针 = 空。 */
function viewDensities(ctx: ToolCtx): readonly { readonly px: number; readonly density: number }[] {
  const at = ctx.lastPointer(), layer = ctx.layer;
  if (!at) return [];
  const ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray) : null;
  const len = pixelLengthAt(ctx, at, hit ? hit.at : [0, 0, 0]);
  if (!len) return [];
  return VIEW_STEPS.map((px) => ({ px, density: pow2(1 / (px * len)) }));
}
function createCanvasDialog(ctx: ToolCtx, layer: Guid, target: string): LastStepEdit {
  const view = viewDensities(ctx), image = crypto.randomUUID();
  const choices = [
    ...view.map((v) => ({ id: `view${v.px}`, label: `${v.density}`, hint: `照现在的视口：一个 texel 约 ${v.px} 个屏幕像素（取整到 2 的幂）`, group: uiText("照现在的视口", "Match viewport") })),
    ...DENSITY_PRESETS.map((d) => ({ id: `d${d}`, label: `${d}`, group: uiText("固定的几档", "Presets") })),
    { id: CUSTOM, label: uiText("自己输", "Custom"), hint: uiText("用下面那一格的数", "Use the value below") },
  ];
  const densityOf = (v: Readonly<Record<string, OptionValue>>): number | null => {
    const id = String(v.preset);
    if (id === CUSTOM) { const n = Number(v.custom); return n > 0 && Number.isFinite(n) ? n : null; }
    const w = view.find((x) => `view${x.px}` === id);
    if (w) return w.density;
    const d = Number(id.slice(1));
    return d > 0 ? d : null;
  };
  const def = view.length ? `view${VIEW_STEPS[1]}` : `d${DENSITY_PRESETS[1]}`;
  const fields: LastStepEdit["fields"] = [
    { key: "method", def: { kind: "enum", label: uiText("铺的方法", "UV mapping"), values: [{ id: "per_face", label: uiText("每张面一块（自动）", "Automatic per face"), hint: uiText("笔碰到没有位置的面当场铺", "Map each face as you paint") }, { id: "manual", label: uiText("手动", "Manual"), hint: uiText("不自动铺：要人自己展 UV", "Unwrap UVs manually") }], def: "per_face", scope: "session", pinned: "bar" } as OptionDef },
    { key: "preset", def: { kind: "enum", label: uiText("贴图密度（texel 每米）", "Texel density (texels per meter)"), values: choices, def, scope: "session", pinned: "bar" } as OptionDef },
    { key: "custom", def: { kind: "number", label: uiText("自己输的贴图密度", "Custom density"), def: view[1]?.density ?? 64, min: 1, max: 8192, step: 1, unit: uiText("texel/米", "texels/m"), scope: "session" } as OptionDef },
  ];
  return {
    title: (englishUI ? `Create canvas for “${target}”` : `创建画布（「${target}」）`),
    fields,
    values: { method: "per_face", preset: def, custom: view[1]?.density ?? 64 },
    changed(v) {
      const density = densityOf(v);
      if (density === null) return null;
      return [{ name: "paint.add_image", args: { asset: layer, new_image: image, semantic: target, method: String(v.method), texel_density: density } }];
    },
  };
}

/** 画笔、橡皮、油漆桶（./bucket.ts）共用的前提（第 21 刀）：这一层不是网格体 / 没有画布 / 画布在解开 = 不能画。 */
export function brushPremise(ctx: ToolCtx): ToolPremise | null {
  const layer = ctx.layer, target = ctx.paintTarget;
  if (geometryTypeName(ctx.reader, layer) !== "mesh") return { why: uiText("这一层不是网格体：只能在网格体上画", "Enter a mesh to paint") };
  const st = paintTargetState(ctx.reader, layer, target);
  if (st.kind === "noRow") return { why: (englishUI ? `No canvas on “${target}”` : `这一层还没有画布（「${target}」）`), consent: { label: uiText("创建画布…", "Create canvas…"), icon: "image", dialog: () => createCanvasDialog(ctx, layer, target) } };
  if (st.kind === "noImage") return { why: `「${target}」这一项没有自己的画布（图由材质带来）：这一期画笔不画这种` };
  if (st.kind === "folded") return { why: uiText("画布还在解开，稍等", "Loading canvas…") };
  const path = ctx.paintLayer === null ? null : paintLayerPath(ctx.reader, layer, target, ctx.paintLayer), pointed = path?.at(-1);
  if (pointed?.children) return { why: `点着的「${pointed.name}」是图层组：画在图层上，在大纲窗的图层页点组里的一个图层` };
  const outside = path?.slice(0, -1).find((g) => !g.visible);
  if (pointed && outside) return { why: `点着的图层「${pointed.name}」外面的图层组「${outside.name}」藏着：画了看不见（在大纲窗的图层页把组的眼睛打开，或者点别的图层）` };
  if (pointed && !pointed.visible) return { why: `点着的图层「${pointed.name}」藏着：画了看不见（在大纲窗的图层页把它的眼睛打开，或者点别的图层）` };
  return null;
}

/** 画笔、油漆桶的前提：橡皮的那几样，加上「锁着不透明度的空白图层」——锁着只改已有像素的颜色，空白的一个都没有。橡皮不问这一条：锁不管它。 */
export function paintPremise(ctx: ToolCtx): ToolPremise | null {
  const no = brushPremise(ctx);
  if (no || ctx.paintLayer === null) return no;
  const l = paintLayers(ctx.reader, ctx.layer, ctx.paintTarget)?.find((x) => x.id === ctx.paintLayer);
  if (!l?.lockAlpha || !paintLayerState(ctx.reader, ctx.layer, ctx.paintTarget, l.id)?.blank) return null;
  return { why: `点着的图层「${l.name}」锁着不透明度，又是空白的：锁着只改已有像素的颜色，画不上（在大纲窗的图层页展开它，把「锁定不透明度」关掉）` };
}
/** 锁着的图层上跳过了没铺过的面时说的一句；没有 = undefined。 */
export const lockedSaid = (comments: readonly { readonly code: string }[]): string | undefined => (comments.some((c) => c.code === "paintLayerLocked") ? "图层锁着不透明度：没画过的面上没有像素可以改色，跳过了" : undefined);

// ───── 一笔

function openBrushGesture(ctx: ToolCtx, at: PointerSample, rows: readonly BrushPresetRow[], erase: boolean): ToolGesture | null {
  const layer = ctx.layer, target = ctx.paintTarget;
  const st = paintTargetState(ctx.reader, layer, target);
  if (st.kind !== "ready") return null;
  const o = ctx.config.options, row = presetOf(rows, o.brush), unit = 1 / (densityOf(ctx, layer, st.uv) ?? FALLBACK_DENSITY);
  const hardness = row.pixel ? 1 : Number(o.hardness ?? row.hardness), opacity = Math.max(0, Math.min(1, Number(o.opacity ?? 1)));
  const pixelSize = row.pixel ? Math.max(1, Number(o.pixelSize ?? 1)) : null;   // 几格宽
  const brush: ApiCommandMap["paint.stroke"]["brush"] = { color: erase ? [0, 0, 0] : hexToRgb(o.color ?? "#202020"), hardness, accumulate: row.composite === "buildup" ? "over" : "max", ...(erase ? { erase: true } : {}), ...(pixelSize !== null ? { pixel: true, pixel_size: pixelSize } : {}) };
  // 屏幕上的中心线 → 表面上的路。定了型的点（frozenCount 之前）不再变，算过的留着
  let view: PointerSample = at;   // 最新一下的视角：一笔当中转了视角，新的落点照新的（每一下带着自己那一刻的相机，不会自己变）
  const paintLayer = ctx.paintLayer;   // 这一笔落在起笔那一刻点着的图层（一笔当中换了点着的也不换）
  const cache: { x: number; y: number; hit: readonly number[] | null }[] = [];
  // 像素笔：碰到过的最短的 texel（文件头）。只会变短；已经定型的笔尖不受影响
  let shortest = unit, floor = unit;
  /** 这一笔在空间里的直径：第一次打中的那一点定，之后不变；null = 还没打中过（也就还没有笔尖可交）。 */
  let size: number | null = null;
  const sizeFrom = (x: number, y: number, hitAt: readonly number[], texel: number): void => {
    const px = pixelLengthAt(ctx, { ...view, x, y }, hitAt), s = pixelSize !== null ? pixelSize * texel : px ? Math.max(1, Number(o.size ?? row.size)) * px : 0;
    if (!(s > 0)) return;
    size = s; floor = Math.min(texel, px ?? texel);
  };
  /** 还没铺过的面：照这张面铺出来会是多长（整体密度 × 它自己的密度倍数；绘制工单第 66 刀）。读不出倍数 = 照整体的。 */
  const unitOf = (storedFace: number): number => unit / (texelDensityScaleOf(ctx.reader, layer, st.uv, storedFace) ?? 1);
  const seen = (texel: number | null | undefined): void => { if (pixelSize !== null && texel != null && texel < shortest) shortest = Math.max(texel, floor); };
  const placer: StrokeFeelPlacer = {
    dim: 3, get unit() { return shortest * (pixelSize ?? 1); },
    place(cx, cy, cp, count): StrokeFeelPath {
      const pts: (readonly number[] | null)[] = [];
      for (let i = 0; i < count; i++) {
        const c = cache[i];
        if (c && c.x === cx[i] && c.y === cy[i]) { pts.push(c.hit); continue; }
        const r = seenRayOf(ctx, view, cx[i], cy[i]), h = r ? ctx.surfaceHit(layer, r, pixelSize !== null ? st.uv : undefined) : null;
        if (h && size === null) sizeFrom(cx[i], cy[i], h.at, unitOf(h.storedFace));
        if (h) seen(h.texelLength ?? unitOf(h.storedFace));
        cache[i] = { x: cx[i], y: cy[i], hit: h ? h.at : null };
        pts.push(cache[i].hit);
      }
      // 没打中的点去掉；去掉的点两边断开
      const keep: number[] = [], brk: boolean[] = [];
      let gap = false;
      for (let i = 0; i < count; i++) { if (!pts[i]) { gap = true; continue; } brk.push(gap && keep.length > 0); keep.push(i); gap = false; }
      return { dim: 3, count: keep.length, coord: (i, k) => pts[keep[i]]![k], pressure: (i) => cp[keep[i]], breakBefore: (i) => brk[i] === true } as StrokeFeelPath;
    },
  };
  const preset = { ...kernelPresetOf(row, hardness), ...(pixelSize !== null ? { spacing: 0 } : {}) };
  // 笔的大小要到第一次打中才知道，手感开的时候就要：打中之前先拿一个不作数的大小开着（它交的不用），打中了照真的大小、从头把输入点再喂一遍
  const openFeel = (d: number, inputs: readonly StrokeFeelSample[]): StrokeFeel => { const f = openStrokeFeel({ preset: preset as unknown as KernelBrushPreset, size: d, placer, first: inputs[0]! }); for (const s of inputs.slice(1)) f.add(s); return f; };
  let before: StrokeFeelSample[] | null = [sampleOf(at)];   // 打中之前进来的输入点；打中之后 = null
  let feel = openFeel(unit, before);
  /** 新定型的、还会变的两截；还没打中过 = null。 */
  const take = (end: boolean): ReturnType<StrokeFeel["take"]> | null => {
    if (end) feel.finish();
    const t = feel.take();   // 里面叫 placer：打没打中在这里知道
    if (!before) return t;
    if (size === null) return null;
    feel = openFeel(size, before); before = null;
    if (end) feel.finish();
    return feel.take();
  };
  let lastAdded: PointerSample = at;
  const faded = (tips: Float64Array): Float64Array => { if (opacity < 1) for (let i = 4; i < tips.length; i += TIP_STRIDE) tips[i] *= opacity; return tips; };
  /** tail 给了 = 这一笔后面还有；null = 收笔。 */
  const strokeOf = (tips: Float64Array, tail: Float64Array | null): ApiCall =>
    ({ name: "paint.stroke", args: { asset: layer, semantic: target, tips: faded(tips), brush, ...(paintLayer !== null ? { layer: paintLayer } : {}), ...(tail ? { unfinished: true, tail: faded(tail) } : {}) } });
  const feed = (s: PointerSample): void => { view = s; if (s === lastAdded || (s.x === lastAdded.x && s.y === lastAdded.y)) return; const q = sampleOf(s); feel.add(q); before?.push(q); lastAdded = s; };
  const tooBig = canvasGrewTooBig(ctx, layer, target);
  let sent = false;   // 交过「后面还有」的没有：交过 = 一定要收尾；没交过、也没有笔尖 = 这一笔什么都没画
  return {
    label: erase ? uiText("擦", "Erase") : uiText("画", "Draw"),
    frame: () => null,
    leavesOpen: {
      frame(_c, s) { feed(s); const t = take(false); if (!t || !(sent || t.keep.length || t.tail.length)) return null; sent = true; return [strokeOf(t.keep, t.tail)]; },
      finish(_c, s) { feed(s); const t = take(true); return t && (sent || t.keep.length) ? [strokeOf(t.keep, null)] : []; },
    },
    settled: tooBig,
    said(_c, comments) {
      if (comments.some((x) => x.code === "strokeOpen")) return "这个图层上另有一笔还没画完，这一笔没画上";
      const locked = lockedSaid(comments);
      if (locked) return locked;
      const c = comments.find((x) => x.code === "uvPolicyManual" || x.code === "uvPolicyNotAssigned" || x.code === "paintFacesNotStored");
      if (!c) return;
      return c.code === "paintFacesNotStored" ? "有几张面算出来的、不在存着的网格里，没画上" : "这个 UV map 是手动的：笔碰到没有位置的面画不上，先展 UV";
    },
  };
}

/** 这一下画完，画布刚长过改分辨率的上限（4096 × 4096 个 texel）= 提示一句，不拦（user 2026-12-17：「建议不拦笔，只提示一句……同意」；绘制工单第 89 刀）。
 *  起手时叫，交回的函数落定之后问。只在长过去的那一下说：之后每一笔都说会盖掉别的提示。 */
export function canvasGrewTooBig(ctx: ToolCtx, layer: Guid, target: string): () => string | undefined {
  const size = (): { readonly width: number; readonly height: number } | null => {
    const st = paintTargetState(ctx.reader, layer, target), c = st.kind === "ready" ? uvMapCanvas(ctx.reader, layer, st.uv) : "none";
    return typeof c === "string" ? null : c;
  };
  const big = (c: ReturnType<typeof size>): boolean => !!c && c.width * c.height > RESAMPLE_MOST_TEXELS, was = big(size());
  return () => { const now = size(); return !was && big(now) ? `画布很大了（${now!.width} × ${now!.height}），可以改分辨率：物件设置 › 绘制 › 改分辨率…` : undefined; };
}

/** 停着的时候：光标处画一圈笔的大小（屏幕上的圆 = 空间里那个球的轮廓；贴着表面画是另一刀，工单第五节第 13 条）。 */
function brushHover(ctx: ToolCtx, at: PointerSample, rows: readonly BrushPresetRow[]): void {
  const layer = ctx.layer, o = ctx.config.options, row = presetOf(rows, o.brush);
  ctx.hint((englishUI ? `${row.label}: Drag to ${row.tool === "eraser" ? "erase" : "paint"}` : `${row.label}：拖 = ${row.tool === "eraser" ? "擦" : "画"}`));
  let r = Math.max(1, Number(o.size ?? row.size)) / 2;
  if (row.pixel) {
    const st = paintTargetState(ctx.reader, layer, ctx.paintTarget), ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray, st.kind === "ready" ? st.uv : undefined) : null, px = hit ? pixelLengthAt(ctx, at, hit.at) : null;
    r = st.kind === "ready" && px ? Math.max(1, Number(o.pixelSize ?? 1)) * (hit!.texelLength ?? 1 / ((densityOf(ctx, layer, st.uv) ?? FALLBACK_DENSITY) * (texelDensityScaleOf(ctx.reader, layer, st.uv, hit!.storedFace) ?? 1))) / px / 2 : 0;
  }
  if (r < 1.5) { ctx.area(null); return; }
  const mid = seenPoint(at, at.x, at.y);
  if (!mid) { ctx.area(null); return; }   // 圈的中心 = 笔真的落的地方
  const pts = Array.from({ length: 33 }, (_, i) => ({ x: mid.x + r * cos((i / 32) * 2 * Math.PI), y: mid.y + r * sin((i / 32) * 2 * Math.PI) }));
  ctx.area(pts);
}

const quickActions = (erase: boolean) => [
  { id: PAINT_TOGGLE_ERASER, label: erase ? uiText("画笔", "Brush") : uiText("橡皮", "Erase"), icon: erase ? "pencil" : "eraser", hint: erase ? uiText("换回画笔（E）", "Brush (E)") : uiText("换成橡皮（E）", "Eraser (E)") },
];

export const PAINT_PEN_TOOL: ToolClass = {
  id: PAINT_PEN,
  premise: paintPremise,
  mode: { kind: "no-selection-command", quickActions: quickActions(false), begin: (ctx, at) => openBrushGesture(ctx, at, PEN_PRESETS, false), hover: (ctx, at) => brushHover(ctx, at, PEN_PRESETS),
    keys: { any: [{ keys: uiText("拖", "Drag"), does: uiText("画", "Draw") }, { keys: "[ ]", does: uiText("笔小一点 / 大一点", "Brush size") }, { keys: "E", does: uiText("换成橡皮", "Eraser") }, { keys: "Shift+X", does: uiText("吸管", "Eyedropper") }] } },
};
export const PAINT_ERASER_TOOL: ToolClass = {
  id: PAINT_ERASER,
  premise: brushPremise,
  mode: { kind: "no-selection-command", quickActions: quickActions(true), begin: (ctx, at) => openBrushGesture(ctx, at, ERASER_PRESETS, true), hover: (ctx, at) => brushHover(ctx, at, ERASER_PRESETS),
    keys: { any: [{ keys: uiText("拖", "Drag"), does: uiText("擦", "Erase") }, { keys: "[ ]", does: uiText("橡皮小一点 / 大一点", "Eraser size") }, { keys: "E", does: uiText("换回画笔", "Brush") }] } },
};

// ───── 吸管

/** 这一下指着什么颜色；取不到 = why（提示行说）。指着的可以是浮窗里的一点（参考窗），也可以是模型上的一点——只有这里分两种来源。 */
function pointedColor(ctx: ToolCtx, at: PointerSample): { readonly hex: string } | { readonly why: string } {
  if (at.windowColor !== undefined) return at.windowColor === null ? { why: uiText("这里没有颜色", "No color here") } : { hex: at.windowColor };
  const layer = ctx.layer, st = paintTargetState(ctx.reader, layer, ctx.paintTarget);
  if (st.kind !== "ready") return { why: uiText("这一层没有能取颜色的画布", "No canvas to sample") };
  const ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray, st.uv) : null;
  if (!hit || !hit.texel) return { why: uiText("点在模型上取颜色", "Click the model to sample a color") };
  const c = sampleImageColor(ctx.reader, st.image, hit.texel[0], hit.texel[1]);
  if (!c || c[3] < 128) return { why: uiText("这里还没画东西", "Nothing painted here") };   // alpha 不到一半 = 画面上是洞（face-base.ts 的 faceHole），看不到的颜色不取（第 86 刀）
  return { hex: rgbToHex(c[0], c[1], c[2]) };
}
/** 吸管的一下，不分来源（2026-12-17，user：「做成就是和我们画面的吸色统一」「如果我到时候想改画面的行为的时候，这里会一起改」）：
 *  按下的地方取不到 = 不起手、接着等；按住拖 = 跟着取，拖到取不到的地方留着上一个；松手 = 写进画笔的颜色、说一句、退出（④，底座）。
 *  **改吸完之后怎么样只改这里和底座的落定。** */
function eyedropperBegin(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const first = pointedColor(ctx, at);
  if ("why" in first) { ctx.hint(first.why); return null; }
  let hex = first.hex;
  return {
    label: uiText("吸颜色", "Pick color"),
    frame: (c, s) => { const p = pointedColor(c, s); if ("hex" in p) hex = p.hex; c.hint((englishUI ? `Release to pick ${hex}` : `颜色 ${hex}：松手取它`)); return null; },
    options: () => [{ tool: PAINT_PEN, key: "color", value: hex }],
    settled: () => (englishUI ? `Picked ${hex}` : `取了颜色 ${hex}`),
  };
}
export const EYEDROPPER_TOOL: ToolClass = {
  id: EYEDROPPER,
  mode: { kind: "no-selection-command", begin: eyedropperBegin, hover: (ctx) => ctx.hint(uiText("在模型上或者参考窗里点一下取颜色", "Click the model or reference to sample color")), keys: { any: [{ keys: uiText("点", "Click"), does: uiText("取这里的颜色", "Sample color") }] } },
  shortcut: { kind: "direct-command" },
};

export const PAINT_TOOLS: readonly ToolClass[] = [PAINT_PEN_TOOL, PAINT_ERASER_TOOL, EYEDROPPER_TOOL];
/** 进一个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
export const PAINT_DEFAULT_TOOL = PAINT_PEN;
