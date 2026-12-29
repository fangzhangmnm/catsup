// src/freeform/tools/bevel.ts —— 新页面的「倒角」（左柱「插入/倒角」那一格里：选了边 / 点再拖；Ctrl+B 倒边、Ctrl+Shift+B 倒点 键盘起手）。交出去的命令 = mesh.bevel_edges / mesh.bevel_points，一步撤销。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件）。手感照老页面的 src/editor/tools/mesh-inset.ts 倒角那一半：
//   · 倒什么：Ctrl+B = 选中的边 + 选中的面的边；Ctrl+Shift+B = 选中的点；拖的时候（插入那一格里，选区里没有面）= 选中的边，没有边 = 选中的点。
//   · 量法：离这些点的中心（屏幕）远了多少 × 中心那里每像素多少米；往外拖 = 倒得宽，往里拖不会变负。画一条中心到光标的线。
//     2026-11-30（Claude Opus 5.5；user 11-30「ctrl B……对齐中心不对，很多时候鼠标移动了没反应」）：原来起点离中心不到 40 px 时在起点后面另立一个虚中心量，
//     往虚中心那边挪 = 一直是 0、什么都不动；拿掉虚中心，一律对真的中心量（Blender editmesh_bevel.cc 也是对中心量）。起点压在中心上 = 往哪边挪都是变宽。
//     同日对标 Blender editmesh_bevel.cc：先减 5 px 的边再量；百分比量法 = 鼠标走一英寸 100%（原来是按量宽那条边的长度换算）；Shift = 微调（变化 × 0.1）。
//   · 打数 = 宽度（长度）。段数在落定后的小窗里改（同老的）。
//     「量 /N」「量 *N」= 宽这么多、N 段（两种写法一样；UX 表第 44 件，user 12-02「倒角 *N 也认」）；只打「/N」「*N」= 宽照鼠标、N 段。
//   · 拖的时候滚轮 = 段数（2026-12-02，Claude Opus 5.5；照 Blender：「While the tool is active, this setting can be changed with Wheel」）：往上 = 多一段，1 到 1000（同小窗）；
//     起头是工具条上设的段数，改了只管这一下（落定后的小窗从改过的数起头）。按着 Ctrl / Alt 的滚轮不认（照旧缩放）。
// 2026-11-28（上岸表第 51 件，算法换成全量照 Blender）：落定后的小窗照 Blender 倒角那个操作的调整面板，全套参数都在（倒点也有段数了）；
//   百分比量法用另一格「百分比」（小窗没有「跟着另一格露不露」，宽和百分比两格都在，量法选百分比时用后者）。
//   同日（user「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」）：倒角的设置在工具条上（配置表 offset 那一行的 bevel* 几格，
//   选区没面有边 / 只有点时露），拖的时候照它倒，小窗从它起头；百分比量法时拖的距离按量宽那条边的长度换成百分之几，打数 = 百分数。
//   · 落定后的提示：命令说的话照实说（跳过了几条 / 宽度被夹到多少 / 一样都没倒成）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import type { ApiCall, ApiCommandMap } from "../../systems/api/index.ts";
/** mesh.bevel_edges 的参数去掉点名的那一格（mesh.bevel_points 的参数是它的一部分）。 */
type BevelSharedArgs = Omit<ApiCommandMap["mesh.bevel_edges"], "edges">;
/** 工具条、调整面板交给命令的那几个参数各是哪一种（和 src/freeform/commands.ts 的 BEVEL_PARAMS 一致；对不上编译器报）。percent 是工具自己的（百分比量法下的宽）。 */
const BEVEL_EXTRA_KIND = {
  offset_type: "string", segments: "number", profile: "number", clamp_overlap: "boolean", loop_slide: "boolean", mark_seam: "boolean", mark_sharp: "boolean",
  miter_outer: "string", miter_inner: "string", spread: "number", vmesh_method: "string", percent: "number",
} as const satisfies { [K in BevelExtraKey]: BevelSharedArgs[K] extends string | undefined ? "string" : BevelSharedArgs[K] extends number | undefined ? "number" : "boolean" } & { percent: "number" };
type BevelExtraKey = "offset_type" | "segments" | "profile" | "clamp_overlap" | "loop_slide" | "mark_seam" | "mark_sharp" | "miter_outer" | "miter_inner" | "spread" | "vmesh_method";
/** 工具选项的值进倒角的唯一一道门：每个键照 BEVEL_EXTRA_KIND 收窄；值不是那一种（工具选项的声明和命令的参数对不上，写程序的人的错）= 抛，工具的底座接成「没做成：……」。 */
function admitExtra(from: string, raw: Readonly<Record<string, unknown>>): Partial<Pick<BevelSharedArgs, BevelExtraKey>> & { percent?: number } {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    const want = (BEVEL_EXTRA_KIND as Readonly<Record<string, string>>)[k];
    if (want === undefined) throw new Error(`倒角：${from}给了不认识的选项 ${k}`);
    if (typeof v !== want) throw new Error(`倒角：${from}的选项 ${k} 要 ${want}，给的是 ${JSON.stringify(v)}（${typeof v}）`);
    out[k] = v as string | number | boolean;
  }
  return out as Partial<Pick<BevelSharedArgs, BevelExtraKey>> & { percent?: number };
}
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { type M34, applyM, layerGeom, pointsOf } from "./layer-points.ts";
import type { HandleGizmo } from "../../user-space/tools/handles.ts";
import { activeSelectionOf } from "../../document-model/geometry-type/mesh.ts";
import { type Pt3, add3, len3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
const toPt3 = (v: readonly number[]): Pt3 => ({ x: v[0], y: v[1], z: v[2] });
import { worldPerPx } from "../../view/camera.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import type { OptionDef } from "../../controller/tool-options.ts";
import { centerLine, type LastStepEdit, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { freeformGizmo } from "./handle-gizmo.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { splitTypedRepeat } from "../../user-space/tools/typed-repeat.ts";

/** 起手后要先往外挪这么多才开始倒（Blender MVAL_PIXEL_MARGIN = 5 px）。单位 = 手感像素（正常的屏高的 1/800，src/minccino/screen-layout.ts）。 */
const MARGIN = 5;
/** 百分比量法：鼠标走一「英寸」加多少（Blender value_scale_per_inch 的百分比那一格 = 100）；这里的一英寸 = 96 个度量单位（CSS 的 96 px/in 搬过来；Blender 用 U.dpi，界面缩放 1 时是 72）。 */
const PCT_PER_INCH = 100, UNITS_PER_INCH = 96;
/** 段数的上限（拖的时候滚轮、落定后的小窗同一个数）。 */
const BEVEL_SEGMENTS_MAX = 1000;

export type BevelKind = "edges" | "points";

/** 倒角的手势。keyboard = 键盘起手（不拾取）。倒不了（没选中该选的）= null，提示行说为什么。 */
export function startBevel(ctx: ToolCtx, at: PointerSample, kind: BevelKind, withFaceEdges: boolean, /** 按在选区外的一条边 / 一个点上 = 只倒它：那一行，和落定那一步里先把选区换成它的调用。 */ own?: { readonly row: number; readonly adopt: readonly ApiCall[] }): ToolGesture | null {
  const G = layerGeom(ctx), view = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !view) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, sel = ctx.selection;
  let rows: number[];
  if (kind === "edges") {
    const es = new Set(sel.edge);
    if (withFaceEdges) for (const f of sel.face) if (view.faceAlive(f)) for (const c of view.ringCorners(f)) es.add(view.cornerEdge(c));
    rows = [...es].sort((a, b) => a - b);
    if (!rows.length && !own) { ctx.hint("倒角：先选要倒的边（或面）"); return null; }
  } else {
    rows = [...sel.point];
    if (!rows.length && !own) { ctx.hint("倒点：先选要倒的点"); return null; }
  }
  if (own) rows = [own.row];
  const rows0 = rows, adopt = own?.adopt ?? [];
  const pts = kind === "edges" ? pointsOf(ctx, layer, { point: [], edge: rows, face: [] }) : rows;
  const P = ctx.reader.table(layer, "point")!.column("position");
  const MICRO = pointPositionPerMeterOf(ctx.reader, layer);
  const local = (p: number): Pt3 => ({ x: P[3 * p] / MICRO, y: P[3 * p + 1] / MICRO, z: P[3 * p + 2] / MICRO });
  let c0: Pt3 = { x: 0, y: 0, z: 0 };
  for (const p of pts) c0 = add3(c0, applyM(M, local(p)));
  const center = scale3(c0, 1 / Math.max(1, pts.length));
  // 「本地一米是世界多少米」：沿第一条边 / 连着第一个点的第一条边量（老的一样）
  const [ea, eb] = kind === "edges" ? view.edgePoints(rows[0]) : (() => { const e = view.edgesOfPoint(rows[0])[0]; return e === undefined ? [rows[0], rows[0]] : view.edgePoints(e); })();
  const d = sub3(local(eb), local(ea)), lin: M34 = [M[0], M[1], M[2], 0, M[4], M[5], M[6], 0, M[8], M[9], M[10], 0];
  const scale = len3(d) > 1e-12 ? len3(applyM(lin, d)) / len3(d) : 1;

  /** 从 at 拖到 s：离中心（屏幕）远了多少 CSS px，先减边（MARGIN 个度量单位折成 px；照 Blender edbm_bevel_mouse_set_value：(离中心 − 5 px − 起手离中心) × 每像素多少）；连同中心那里每像素多少米、本帧 1 单位多少 px。 */
  const outward = (s: PointerSample): { px: number; wpp: number } => {
    const cs = s.pf.project?.(center, s.vp), wpp = worldPerPx(s.pf, s.vp, center);
    if (!cs || !wpp) return { px: 0, wpp: 0 };
    const ax = ctx.grip?.axis;
    if (ax) {   // 抓着往外分的箭头（2026-12-03）：沿那一根箭头在屏幕上的方向拖了多少 = 宽，不量离中心多远
      const q = s.pf.project?.(add3(center, scale3(ax, wpp * 40)), s.vp), dx = q ? q.x - cs.x : 0, dy = q ? q.y - cs.y : 0, L = hypot(dx, dy);
      if (L >= 1) return { px: ((s.x - at.x) * dx + (s.y - at.y) * dy) / L, wpp };
    }
    return { px: hypot(s.x - cs.x, s.y - cs.y) - MARGIN - hypot(at.x - cs.x, at.y - cs.y), wpp };
  };
  /** Shift 微调（照 Blender 的 Fake shift-transform）：按下 Shift 那一刻的值，之后离它的变化 × 0.1；松开 = null。 */
  let shiftAt: number | null = null, cur = 0;
  const what = kind === "edges" ? (englishUI ? `${rows.length} edges` : `${rows.length} 条边`) : (englishUI ? `${rows.length} vertices` : `${rows.length} 个点`), verb = kind === "edges" ? uiText("倒角", "Bevel") : "倒点";
  let width = 0, typed: number | null = null, last = at, done: number | null = null;
  let segKeep: number | null = null;   // 打了 /N、*N 之前的段数（份数删掉时回到它）
  /** 宽度以外的那些（Blender 调整面板的全套）：起头 = 工具条上设好的（配置表 offset 那一行的 bevel* 几格；user 11-28「选了边或点就露倒角的选项」），落定后的小窗里再改。 */
  type Extra = Readonly<Partial<Pick<BevelSharedArgs, BevelExtraKey>> & { percent?: number }>;
  const tb = ctx.config.options;
  const TB: readonly (readonly [string, string])[] = [["bevelOffsetType", "offset_type"], ["bevelSegments", "segments"], ["bevelProfile", "profile"], ["bevelClamp", "clamp_overlap"],
    ["bevelVmesh", "vmesh_method"], ["bevelMarkSeam", "mark_seam"], ["bevelMarkSharp", "mark_sharp"],
    ...(kind === "edges" ? [["bevelLoopSlide", "loop_slide"], ["bevelMiterOuter", "miter_outer"], ["bevelMiterInner", "miter_inner"], ["bevelSpread", "spread"]] as const : [])];
  let extra: Extra = admitExtra("工具条", Object.fromEntries(TB.filter(([k]) => tb[k] !== undefined).map(([k, a]) => [a, tb[k]])));
  const pctMode = extra.offset_type === "percent";
  /** 百分比量法：鼠标走一英寸 = 100%（照 Blender value_scale_per_inch；英寸 = 96 个度量单位）。宽（小窗起头用）= 百分数 × 量宽那条边的长度。 */
  const refLen = len3(applyM(lin, d));
  const callsFor = (wd: number, ex: Extra, rows: readonly number[] = rows0): readonly ApiCall[] => {
    const pct = ex.offset_type === "percent";
    // ex 进门时（admitExtra）已经照命令的参数收窄过：直接展开
    const { percent, spread, ...rest } = ex;
    const args: BevelSharedArgs = { ...rest, asset: layer, width: pct ? Number(percent) : wd / scale, ...(spread !== undefined ? { spread: spread / scale } : {}) };
    return [...(rows === rows0 ? adopt : []), kind === "edges" ? { name: "mesh.bevel_edges", args: { ...args, edges: rows } } : { name: "mesh.bevel_points", args: { ...args, points: rows } }];
  };
  const run = (c: ToolCtx, s: PointerSample): readonly ApiCall[] | null => {
    last = s;
    let v: number;
    if (typed !== null) v = typed;
    else {
      const o = outward(s), raw = pctMode ? (o.px * PCT_PER_INCH) / UNITS_PER_INCH : o.px * o.wpp;
      if (s.mods.shift) { if (shiftAt === null) shiftAt = cur; } else shiftAt = null;
      v = shiftAt !== null ? (raw - shiftAt) * 0.1 + shiftAt : raw;
    }
    v = Math.max(0, pctMode ? Math.min(100, v) : v);
    cur = v;
    width = pctMode ? (v / 100) * refLen : v;
    if (pctMode) extra = { ...extra, percent: Math.round(v * 100) / 100 };
    c.guides([centerLine(s, center)]);
    c.hint(`${verb} ${what} ${pctMode ? `${extra.percent}%` : fmtLen(width)}，${Math.round(Number(extra.segments ?? 1)) || 1} 段（滚轮改段数；别的设置在工具条上、落定后的小窗里改）`);
    done = width;
    return width > 0 && (!pctMode || Number(extra.percent) > 0) ? callsFor(width, extra) : null;
  };
  return {
    label: verb,
    keys: [{ keys: "往外拖", does: "倒得宽" }, { keys: uiText("按住 Shift", "Hold Shift"), does: uiText("微调", "Fine control") }, { keys: "滚轮", does: uiText("段数", "Segments") }],
    frame: (c, s) => run(c, s),
    wheel(_c, n, mods) {
      if (mods.ctrl || mods.alt) return false;
      const seg = Math.round(Number(extra.segments ?? 1)) || 1;
      extra = { ...extra, segments: Math.min(BEVEL_SEGMENTS_MAX, Math.max(1, seg + n)) };
      return true;
    },
    typedRepeats: true,   // 认「量 /N」「量 *N」（提示行照这一项说）
    typed(c, text, s) {
      const sp = splitTypedRepeat(text);
      if ("error" in sp) { const r = run(c, s); c.hint(sp.error); return r; }
      if (sp.repeat) { segKeep ??= extra.segments ?? 1; extra = { ...extra, segments: Math.min(BEVEL_SEGMENTS_MAX, sp.repeat.n) }; }   // /N、*N = N 段
      else if (segKeep !== null) { extra = { ...extra, segments: segKeep }; segKeep = null; }   // 份数删掉了：段数回到打之前
      if (sp.amount === null) { typed = null; return run(c, s); }   // 只打了份数：宽照鼠标
      const t = sp.amount;
      const v = pctMode ? (Number.isFinite(Number(t)) && t.trim() !== "" ? Math.min(100, Number(t)) : { error: `${t} 不是百分数` }) : parseQuantity(t, { q: "length" });
      if (typeof v !== "number") { const r = run(c, last); c.hint(`打的数读不懂：${v.error}`); return r; }
      typed = Math.max(0, v);
      return run(c, last);
    },
    settled(_c, comments: readonly CommandComment[]) {
      const say: string[] = [];
      for (const k of comments) {
        const x = k as unknown as Record<string, unknown>;
        if (x.code === "bevel.nothing") return `${verb}：选中的${kind === "edges" ? uiText("边", "Edge") : uiText("点", "Vertex")}一样都没倒成（要两边都是面、四周围满一圈面；网格边上的不行）`;
        if (x.code === "bevel.skipped") say.push(`${x.count} ${kind === "edges" ? "条边" : "个点"}没倒（网格边上 / 四周没围满面）`);
        if (x.code === "bevel.clamped") say.push(`宽度被限到 ${fmtLen(Number(x.width) * scale)}（再宽会穿过别的边）`);
        if (x.code === "bevel.badFaces") say.push(`${x.count} 张面建不成、跳过了（宽度太大，新点撞在一起）`);
      }
      return `${verb}了 ${what}${say.length ? `——${say.join("；")}` : ""}`;
    },
    lastStepEdit(): LastStepEdit | null {
      if (done === null || !(done > 0)) return null;
      const S = "session" as const, E = kind === "edges";
      const en = (label: string, values: readonly (readonly [string, string])[], def: string): OptionDef => ({ kind: "enum", label, values: values.map(([id, l]) => ({ id, label: l })), def, scope: S });
      const bo = (label: string, def: boolean): OptionDef => ({ kind: "bool", label, def, scope: S });
      const fields: { key: string; def: OptionDef }[] = [
        { key: "width", def: { kind: "number", label: uiText("宽", "Width"), def: done, min: 0.0001, max: 10000, step: 0.001, quantity: { q: "length" }, scope: S } },
        { key: "offset_type", def: en(uiText("量法", "Measure"), [["offset", uiText("偏移", "Offset")], ["width", uiText("宽", "Width")], ["depth", uiText("深", "Depth")], ["percent", uiText("百分比", "Percent")], ["absolute", uiText("沿边", "Along edge")]], "offset") },
        { key: "percent", def: { kind: "number", label: uiText("百分比", "Percent"), def: 10, min: 0, max: 100, step: 1, unit: "%", scope: S } },
        { key: "segments", def: { kind: "number", label: uiText("段数", "Segments"), def: 1, min: 1, max: BEVEL_SEGMENTS_MAX, step: 1, scope: S } },
        { key: "profile", def: { kind: "number", label: uiText("形状", "Shape"), def: 0.5, min: 0, max: 1, step: 0.05, scope: S } },
        { key: "clamp_overlap", def: bo(uiText("夹住重叠", "Clamp overlap"), false) },
        ...(E ? [
          { key: "loop_slide", def: bo(uiText("沿边滑", "Edge slide"), true) },
          { key: "miter_outer", def: en(uiText("外斜接", "Outer miter"), [["sharp", uiText("尖", "Sharp")], ["patch", uiText("补块", "Patch")], ["arc", uiText("圆弧", "Arc")]], "sharp") },
          { key: "miter_inner", def: en(uiText("内斜接", "Inner miter"), [["sharp", uiText("尖", "Sharp")], ["arc", uiText("圆弧", "Arc")]], "sharp") },
          { key: "spread", def: { kind: "number", label: "内弧摊开", def: 0.1, min: 0, max: 10000, step: 0.01, quantity: { q: "length" }, scope: S } as OptionDef },
        ] : []),
        { key: "vmesh_method", def: en("角上", [["adj", uiText("网格填充", "Grid fill")], ["cutoff", uiText("截断", "Cutoff")]], "adj") },
        { key: "mark_seam", def: bo(uiText("标接缝", "Mark seam"), false) },
        { key: "mark_sharp", def: bo(uiText("标硬边", "Mark sharp"), false) },
      ];
      const values: Record<string, string | number | boolean> = Object.fromEntries(fields.map((f) => [f.key, (extra as Readonly<Record<string, string | number | boolean | undefined>>)[f.key] ?? f.def.def]));
      values.width = done;
      return {
        title: verb, fields, values,
        changed(v) {
          const wd = Number(v.width), seg = Math.round(Number(v.segments)), pf = Number(v.profile);
          if (!(wd > 0) || !(seg >= 1 && seg <= BEVEL_SEGMENTS_MAX) || !(pf >= 0 && pf <= 1)) return null;
          if (v.offset_type === "percent" && !(Number(v.percent) > 0 && Number(v.percent) <= 100)) return null;
          const raw: Record<string, unknown> = {};
          for (const f of fields) if (f.key !== "width" && f.key !== "percent" && v[f.key] !== undefined) raw[f.key] = v[f.key];
          raw.segments = seg;
          if (v.offset_type === "percent") raw.percent = Number(v.percent);
          if (!E) for (const k of ["loop_slide", "miter_outer", "miter_inner", "spread"]) delete raw[k];
          const ex = admitExtra("调整面板", raw);
          extra = ex;
          return callsFor(wd, ex);
        },
        /** 再做一次上一步（UX 表第 68 件）：对现在选着的边（起手时带上了面的一圈边 = 这次也带）/ 点，照现在的参数再倒一次。 */
        repeat(v, now) {
          if (now !== layer) return null;
          const live = meshViewOf(ctx.reader, layer);
          if (!live) return null;
          let again: number[];
          if (kind === "edges") {
            const es = new Set(selectedElements(ctx.reader, layer, "edge"));
            if (withFaceEdges) for (const f of selectedElements(ctx.reader, layer, "face")) for (const c of live.ringCorners(f)) es.add(live.cornerEdge(c));
            again = [...es].filter((e) => e >= 0).sort((a, b) => a - b);
          } else again = selectedElements(ctx.reader, layer, "point");
          const wd = Number(v.width);
          return again.length && wd > 0 ? callsFor(wd, extra, again) : null;
        },
      };
    },
  };
}

/** 倒角（左栏那一格；2026-12-03 和插入分家，Claude Opus 5.5；user 11-30「插入和倒角分家」、12-03「把左栏的倒角……按照模式工具的标准，参考插入之类的工具，做好」）：
 *  ②b 立即选择指令式（手势基座图：对谁做 = 边 / 点，拖一下）。
 *  · 按住拖：按在选区上 / 选区外的一条边、一个点上 = 倒它（选区外的 = 只倒那一个，落定的那一步里选区换成它，同挤出、插入）；选着面 = 倒这些面的边（Blender 倒角工具对面也是倒它的边）。
 *  · 点一下、空白 = 默认选择行为。
 *  · 有选区（边、点、面里有一样）= 两根往外分的箭头（把手的 split 那一家，见 splitGizmo）：抓任意一根往外拖 = 宽（量法 = 沿那一根拖了多少）。
 *  · 选区里有边或面 = 倒边；只有点 = 倒点。Ctrl+B = 倒边（含选中的面的边），Ctrl+Shift+B = 倒点：快捷工具的变体，起法照键表 modal:bevel[:points]。
 *  · 配置 = 配置表 bevel 那一行（量法、段数、形状……，仪表盘上；从插入那一行搬过来）。 */
/** 倒角的把手：挂在最后点的那条边（Active Selection 是边就用它，不然选着的最后一条；选着面 = 它的第一条边）的正中，每边一块比较宽的实心三角（楔子），
 *  底边和边平行、贴近边，尖朝外（user 2026-12-03 画的草图：「这样，用比较宽的实心三角」）；朝向 = 贴着那一边的面和预测的斜面之间的角平分线（同日「按照斜面的简单预测和贴面的角平分线画」）；
 *  只选着点 = 挂在最后那个点上，沿连着的每条边各一根。方向都在世界里、单位长。 */
function splitGizmo(ctx: ToolCtx): HandleGizmo | null {
  const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null, sel = ctx.selection;
  if (!G || !V) return null;
  const W = (p: number): Pt3 => applyM(G.M, toPt3(V.pointAt(p))), unit = (v: Pt3): Pt3 | null => { const l = len3(v); return l > 1e-12 ? scale3(v, 1 / l) : null; };
  const F = ctx.world().frame, axes = { x: F.x, y: F.y, z: F.z };
  const act = activeSelectionOf(ctx.reader, G.layer);
  let edge = act && act.domain === "edge" && sel.edge.includes(act.row) ? act.row : sel.edge.length ? sel.edge[sel.edge.length - 1] : -1;
  if (edge < 0 && sel.face.length) { const f = sel.face[sel.face.length - 1]; if (V.faceAlive(f)) edge = V.cornerEdge(V.ringCorners(f)[0]); }
  if (edge >= 0) {
    const [ea, eb] = V.edgePoints(edge), A = W(ea), B = W(eb), mid = scale3(add3(A, B), 0.5), t = unit(sub3(B, A));
    if (!t) return null;
    const dirs: Pt3[] = [];
    for (const f of new Set(V.facesOnPair(ea, eb))) {
      if (!V.faceAlive(f)) continue;
      const ring = [...V.ringPoints(f)];
      let ctr: Pt3 = { x: 0, y: 0, z: 0 }; for (const p of ring) ctr = add3(ctr, W(p)); ctr = scale3(ctr, 1 / ring.length);
      const v = sub3(ctr, mid), d = unit(sub3(v, scale3(t, v.x * t.x + v.y * t.y + v.z * t.z)));   // 面的中心去掉沿边的那一份 = 贴着这张面、垂直于边往外
      if (d) dirs.push(d);
    }
    if (!dirs.length) return null;
    // 每边一块实心楔子，底边沿边、尖朝外（user 12-03 的草图）。朝向 = 贴着这张面的方向和预测的斜面方向的角平分线（user 12-03「如果不贴着面呢，按照斜面的简单预测和贴面的角平分线画怎么样」）：
    //   预测的斜面 = 两边各倒同样宽，斜面在截面里的方向 = 两张面的方向相减；这一边那一头 = 朝这一边。只挨一张面 = 贴着它
    const tilted = dirs.length >= 2 ? dirs.slice(0, 2).map((d, i) => { const s = unit(sub3(d, dirs[1 - i])); return s ? unit(add3(d, s)) ?? d : d; }) : dirs;
    return { origin: mid, axes, dirs: tilted, wedgeAlong: t };
  }
  const pt = act && act.domain === "point" && sel.point.includes(act.row) ? act.row : sel.point.length ? sel.point[sel.point.length - 1] : -1;
  if (pt < 0) return null;
  const O = W(pt), dirs: Pt3[] = [];
  for (const e of V.edgesOfPoint(pt)) { const [a, b] = V.edgePoints(e), d = unit(sub3(W(a === pt ? b : a), O)); if (d) dirs.push(d); }
  return dirs.length ? { origin: O, axes, dirs } : null;
}
const BEVEL_KEYS: ToolKeys = (() => { const h = [{ keys: uiText("拖", "Drag"), does: "倒角它（选着的 = 倒选区）" }]; return { point: h, edge: h }; })();
const kindOf = (sel: ToolCtx["selection"]): BevelKind => (sel.edge.length || sel.face.length ? "edges" : "points");
export const BEVEL_TOOL: ToolClass = {
  id: "bevel",
  pickPriority: "edge",   // 优先边（user 2026-12-11「bevel优先边」；比例见 feel.ts PICK_SHARES）：点只留边两头各十分之一
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是行号和量（修改器工单第 4 刀）
    actsOn: ["edge", "point"],
    keys: BEVEL_KEYS,
    handles: { family: "split", gizmo(ctx) { return splitGizmo(ctx); } },   // 两根往外分的箭头（user 2026-12-03「两根往外分的箭头……这条边要裂成两条。拖任意一根 = 宽度」；之前是一圈环，user「倒角用小环太难看了」）
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin(ctx, at) {
      if (ctx.grip) return startBevel(ctx, at, kindOf(ctx.selection), true);   // 抓着环 = 对选区
      const G = layerGeom(ctx), hit = ctx.pick(at), sel = ctx.selection;
      const own = G && hit && !hit.locked && hit.asset === G.layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]) && (hit.domain === "edge" || hit.domain === "point") ? hit : null;
      if (!own) return null;   // 不认：底座交给默认选择行为
      const inSel = (own.domain === "edge" ? sel.edge : sel.point).includes(own.row);
      if (inSel) return startBevel(ctx, at, kindOf(sel), true);
      return startBevel(ctx, at, own.domain === "edge" ? "edges" : "points", false, { row: own.row, adopt: clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, own, "replace") });
    },
  },
  shortcut: {
    kind: "selection-based",
    movedRows: true,   // 同模式工具的变体：键盘起手跟着点中的那一半（2026-12-09）
    start(ctx, at, how) { return how === "points" ? startBevel(ctx, at, "points", false) : startBevel(ctx, at, "edges", true); },
  },
};
