// src/freeform/tools/inset.ts —— 新页面的「插入」（左柱「插入/倒角」那一格，id = inset；I 键盘起手）。交出去的命令 = mesh.inset_faces（照 Blender，src/freeform/ops/inset.ts），一步撤销。
// created 2026-11-28 by Claude Opus 5.5（user 11-28「为新页面做，都接上」）。手感照老页面的 src/editor/tools/mesh-inset.ts，只重写碰数据的那一半：
//   · 和选区的关系 = ②b 立即选择指令式，只对面做（actsOn；UX 表第 38 件，2026-12-02）：哪一下归默认选择行为由底座判，这里没有选的代码；这里不认的（交回 null）底座接着交给默认选择行为。
//   · 按下作用在什么上（同移动的三分法）：按在选区外的一张面上 = 插它，落定那一步里选区换成它；有选中的面 = 插选中的面；都没有 = 起不了，提示行说为什么。
//   · 量法：离这些面的中心（屏幕）近了多少 × 中心那里每像素多少米；往中心拖 = 插得深，往外拖不会变负。对真的中心量，没有虚中心（2026-11-30 Claude Opus 5.5 对标 Blender editmesh_inset.cc：原来起点离中心不到 40 px 时另立虚中心，Blender 没有；代价同 Blender：起点贴着中心就插不深）。
//   · 按住 Ctrl = 这一段拖的是抬高（往外拖 = 往法向那边抬，往里 = 往下压）；松开 Ctrl 接着调插多宽，两样都从当时的值接着走（Blender 插入里 Ctrl 也是调深度）。
//   · 打数 = 插多宽（长度）。「量 /N」= 一共这么宽、平分成 N 圈；「量 *N」= 每圈这么宽、插 N 圈；只打「/N」「*N」= 宽照鼠标（UX 表第 44 件，user 12-02 照提案定）。
//     插完原来的面还在里面、行号不变，所以 N 圈 = 同一组面连交 N 次 mesh.inset_faces（抬高也平分 / 每圈一样）。选项（工具条）：各自 / 等宽 / 按边长 / 破口也插 / 沿边滑，同 Blender 的开关；落定后的小窗能改宽度、抬高和这几个开关。
//   · 键盘起手（I）：只插选中的面。倒角（Ctrl+B / Ctrl+Shift+B、左栏的倒角）2026-12-03 分家成自己的工具类型 = tools/bevel.ts 的 BEVEL_TOOL。
//   · 拖：选区里没有面、有边 = 倒边，只有点 = 倒点（老页面的「选面 = 插入、选边 / 点再拖 = 倒角」）。
// 和老的不一样：没有选区时在空处拖不框选（新页面的移动 / 旋转 / 缩放也没有）。
// 2026-11-29（Claude Opus 5.5，照 Blender 的 editmesh_inset.cc 补）：拖着时按 I = 各自 / 区域、B = 破口也插、O = 往外插，只管这一下（Blender 改的是这一次操作的值，不是工具设置）；
//   按住 Shift = 微调（按下那一刻的值起，之后的变化乘 0.1；松开跳回不微调的值，Blender 也这样）。工具条和小窗多「往外插」「选外圈」。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { type M34, applyM, layerGeom } from "./layer-points.ts";
import { freeformGizmo } from "./handle-gizmo.ts";
import { type Pt3, add3, cross3, len3, normalize3, scale3 } from "../../utilities/exact-math/vec3.ts";
import { worldPerPx } from "../../view/camera.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolGesture, ToolKeys } from "../../user-space/tools/tool.ts";
import { perStep, repeatSay, splitTypedRepeat, type TypedRepeat } from "../../user-space/tools/typed-repeat.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

type Flags = { individual: boolean; even: boolean; relative: boolean; boundary: boolean; edgeRail: boolean; outset: boolean; selectOuter: boolean; clampOverlap: boolean };
/** 工具里的这组开关（键 = 工具选项那一行、马后炮那几格的键）→ mesh.inset_faces 的参数（2026-12-11：改名施工把两头的键弄岔过，马后炮和「再做一次」丢过 edge_rail、select_outer）。 */
const flagArgs = (f: Flags) => ({ individual: f.individual, even: f.even, relative: f.relative, boundary: f.boundary, edge_rail: f.edgeRail, outset: f.outset, select_outer: f.selectOuter, clamp_overlap: f.clampOverlap });
const flagsOf = (o: Readonly<Record<string, string | number | boolean>>): Flags => ({
  individual: o.individual === true, even: o.even !== false, relative: o.relative === true, boundary: o.boundary !== false, edgeRail: o.edgeRail === true,
  outset: o.outset === true, selectOuter: o.selectOuter === true,
  clampOverlap: o.clampOverlap !== false,   // 插到最小就停住（2026-12-11 user「insert…都很难缩到最小」）：这把工具默认开；马后炮里能关（关 = 照 Blender，插过头里圈翻过来）
});
/** 起手离中心不到这么多像素 = 「往中心的方向」定不下来，照 Blender 的量法。 */
const ALONG_MIN_PX = 8;
/** 拖着时按键换的开关（只管这一下）。 */
const TOGGLES: Readonly<Record<string, "individual" | "boundary" | "outset">> = { i: "individual", b: "boundary", o: "outset" };

/** 提示表（UX 表第 6 件；规矩照 start：按在面上 = 插它；没选面时选了边 = 倒边、只有点 = 倒点）。归默认选择行为的那几格由底座拼。 */
const INSET_KEYS: ToolKeys = {
  face: [{ keys: uiText("拖", "Drag"), does: "插入它（选着的 = 插入选区）" }],
};
export const INSET_TOOL: ToolClass = {
  id: "inset",
  pickPriority: "face",   // 优先面（user 2026-12-11「extrude, insert优先面（现在小面点不到）」；比例见 feel.ts PICK_SHARES）
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是行号和量（修改器工单第 4 刀）
    actsOn: ["face"],
    wants: "选面后拖环，或直接拖面",
    keys: INSET_KEYS,
    /** 环躺在选区的平面里、屏幕上固定大小（user 2026-12-03）。
     *  有选区 = 选区的中心挂一圈环（把手的 ring 那一家；user 2026-12-02「插入应该是一个环，你可以往两个方向拖」）：抓住环往中心拖 = 往里插，往外拖 = 往外插，松手落定
     *  （只对面；倒角 2026-12-03 分家成自己的一把工具 bevel.ts）。 */
    handles: { family: "ring", gizmo(ctx, _orient, pivot) { return ctx.selection.face.length ? freeformGizmo(ctx, "normal", pivot) : null; } },   // 只有选着面才出（选区里没有面 = 插入做不了，和没有选区一样；老页面「选了边 / 点就当倒角」2026-12-03 拿掉，user「insert的旧bevel拿掉」）   // 环躺在选区的平面里（Z = 法向），屏幕上固定大小（不给半径；user 2026-12-03「试一下固定大小贴法向的圈」；跟着选区大小的那一版试过 1、0.85、0.78 三档，都不舒服）
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },   // 预选（2026-11-30）：面 = 按下去插它；别的 = 归默认选择行为，都亮
    begin(ctx, at) { return start(ctx, at, false); },
  },
  shortcut: {
    kind: "selection-based",
    movedRows: true,   // 同模式工具的变体：键盘起手跟着点中的那一半（2026-12-09）
    start(ctx, at) { return start(ctx, at, true); },
  },
};

function start(ctx: ToolCtx, at: PointerSample, keyboard: boolean): ToolGesture | null {
  const G = layerGeom(ctx), view = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !view) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, sel = ctx.selection;
  const hit = keyboard || ctx.grip ? null : ctx.pick(at);   // 按在圆圈加号上 = 对选区做，不看加号后面是什么
  const own = hit !== null && hit.asset === layer && hit.domain === "face" && !hit.locked && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  let faces: number[], adopt: readonly ApiCall[] = [];
  if (own && !sel.face.includes(hit.row)) { faces = [hit.row]; adopt = clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace"); }   // 按在选区外的面上 = 插它，落定时选区换成它
  else if (sel.face.length) faces = [...sel.face];
  else { ctx.hint(keyboard ? "插入：先选要插的面" : "插入：在一张面上按下拖，或者先选面"); return null; }

  // 中心（世界）和「本地一米是世界多少米」（沿第一张面里的一个方向量；老的一样）
  const P = ctx.reader.table(layer, "point")!.column("position");
  const MICRO = pointPositionPerMeterOf(ctx.reader, layer);
  const local = (p: number): Pt3 => ({ x: P[3 * p] / MICRO, y: P[3 * p + 1] / MICRO, z: P[3 * p + 2] / MICRO });
  let c0: Pt3 = { x: 0, y: 0, z: 0 }, n = 0;
  for (const p of new Set(faces.flatMap((f) => view.ringPoints(f)))) { c0 = add3(c0, applyM(M, local(p))); n++; }   // 中心 = 这些面的点各算一次的平均（Blender 选中点的中位点；两张面共用的点不算两次）
  const center = scale3(c0, 1 / Math.max(1, n));
  const ring = view.ringPoints(faces[0]).map(local);
  let nrm: Pt3 = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < ring.length; i++) nrm = add3(nrm, cross3(ring[i], ring[(i + 1) % ring.length]));
  const t = len3(nrm) > 0 ? normalize3(cross3(normalize3(nrm), Math.abs(nrm.x) < 0.9 * len3(nrm) ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 })) : { x: 1, y: 0, z: 0 };
  const lin: M34 = [M[0], M[1], M[2], 0, M[4], M[5], M[6], 0, M[8], M[9], M[10], 0];
  const scale = len3(applyM(lin, t)) || 1;   // 世界长度 / 本地长度

  const fromHandle = ctx.grip !== null;
  let dragOut = false;
  /** 从 anchor 拖到 s：离中心近了多少米（世界；往中心 = 正）。 */
  const inward = (anchor: PointerSample, s: PointerSample): number => {
    const cs = s.pf.project?.(center, s.vp), wpp = worldPerPx(s.pf, s.vp, center);
    if (!cs || !wpp) return 0;
    // 三条路（抓着环、笔直接在面上拖、键盘 I）一样量：沿「起手那一点 → 中心」这个方向拖了多少就是多少，过了中心接着变宽；宽到最小由命令停住（clamp_overlap）。
    // 2026-12-03 先只给抓着环的那一路（user「insert的小圈有一个bug，就是缩不到零」）；2026-12-11 三条路都改（user「不管是键鼠快捷，还是gizmos，还是笔直接拖，都很难缩到最小」）：
    // 照 Blender 的量法（离中心近了多少）最多只能插到「起手离中心多远」那么宽，拖到中心就到头、再往前反而变窄；面斜着看时屏幕上的距离还被压短，常常到不了最小。
    const dx = cs.x - anchor.x, dy = cs.y - anchor.y, L = hypot(dx, dy);
    if (L >= ALONG_MIN_PX) return (((s.x - anchor.x) * dx + (s.y - anchor.y) * dy) / L) * wpp;
    return (hypot(anchor.x - cs.x, anchor.y - cs.y) - hypot(s.x - cs.x, s.y - cs.y)) * wpp;   // 起手贴着中心（方向定不下来）：照 Blender editmesh_inset.cc，(起手离中心 − 离中心) × 每像素多少
  };
  let thick = 0, depth = 0, tBase = 0, dBase = 0, anchorT = at, anchorD = at, ctrlMode = false, typed: number | null = null, last = at;
  const flip: Partial<Record<"individual" | "boundary" | "outset", true>> = {};   // 拖着时按键翻过来的开关
  let shiftOn = false, shiftAt = 0;   // 微调：按下 Shift 那一刻的值
  let done: { thick: number; depth: number; flags: Flags; rep: TypedRepeat | null } | null = null, rep: TypedRepeat | null = null;
  /** th / dp = 打的 / 拖的那个量；份数照 r 拆成每圈多少、几圈（/N = 一共，*N = 每圈）。 */
  const callsFor = (th: number, dp: number, fl: Flags, r: TypedRepeat | null = rep, on: { readonly faces: readonly number[]; readonly adopt: readonly ApiCall[] } = { faces, adopt }): readonly ApiCall[] => {
    const { each, steps } = perStep(1, r), one: ApiCall = { name: "mesh.inset_faces", args: { asset: layer, faces: on.faces, distance: th * each / scale, ...(dp !== 0 ? { depth: dp * each / scale } : {}), ...flagArgs(fl) } };
    return [...on.adopt, ...Array.from({ length: steps }, () => one)];
  };
  const say = (c: ToolCtx, fl: Flags): void => c.hint(`${fl.outset && !fl.individual ? uiText("往外插", "Outset") : uiText("插入", "Inset")} ${faces.length} 张面（${fl.individual ? uiText("各自", "Individual") : "区域"}${!fl.individual && !fl.boundary ? "，破口不插" : ""}）${fmtLen(thick)}${depth !== 0 ? `，抬高 ${fmtLen(depth)}` : ""}${repeatSay(rep, "圈")}`);
  const flagsNow = (c: ToolCtx): Flags => { const fl = flagsOf(c.config.options); for (const k of Object.keys(flip) as (keyof typeof flip)[]) fl[k] = !fl[k]; return fl; };
  const solve = (c: ToolCtx, s: PointerSample): readonly ApiCall[] | null => {
    last = s;
    if (s.mods.ctrl && !ctrlMode) { ctrlMode = true; tBase = thick; dBase = depth; anchorD = s; if (shiftOn) shiftAt = depth; }
    else if (!s.mods.ctrl && ctrlMode) { ctrlMode = false; tBase = thick; anchorT = s; if (shiftOn) shiftAt = thick; }
    if (s.mods.shift && !shiftOn) { shiftOn = true; shiftAt = ctrlMode ? depth : thick; }
    else if (!s.mods.shift && shiftOn) shiftOn = false;
    const fine = (v: number): number => (shiftOn ? (v - shiftAt) * 0.1 + shiftAt : v);   // Blender「Fake shift-transform」
    if (ctrlMode) depth = fine(dBase - inward(anchorD, s));   // 往外拖 = 往法向那边抬
    else if (fromHandle && typed === null) { const v = fine(tBase + inward(anchorT, s)); dragOut = v < 0; thick = Math.abs(v); }   // 抓着环：往里 = 插入，往外 = 往外插（两个方向都能拖）
    else thick = typed ?? Math.max(0, fine(tBase + inward(anchorT, s)));
    // 取整（UX 表第 86 件）：吸附开着、勾了取整 = 宽度取吸附长度的整数倍（插入没有「吸到几何」）。
    if (typed === null && !ctrlMode && c.snaps(s) && c.config.options.snapToGrid === true) { const L = Number(c.config.options.snapLength) > 0 ? Number(c.config.options.snapLength) : 0.2; thick = Math.round(thick / L) * L || 0; }
    const fl0 = flagsNow(c), fl = dragOut ? { ...fl0, outset: true } : fl0;
    say(c, fl);
    done = { thick, depth, flags: fl, rep };
    return thick > 0 || depth !== 0 ? callsFor(thick, depth, fl) : null;
  };
  return {
    label: uiText("插入", "Inset"),
    keys: [{ keys: "往中心拖", does: "插得宽" }, { keys: uiText("按住 Ctrl", "Hold Ctrl"), does: "抬高" }, { keys: uiText("按住 Shift", "Hold Shift"), does: uiText("微调", "Fine control") }, { keys: "I", does: uiText("各自", "Individual") }, { keys: "B", does: uiText("破口也插", "Boundary") }, { keys: "O", does: uiText("往外插", "Outset") }],
    frame: (c, s) => { rep = null; return solve(c, s); },
    typedRepeats: true,   // 认「量 /N」「量 *N」（提示行照这一项说）
    typed(c, text, s) {
      const sp = splitTypedRepeat(text);
      if ("error" in sp) { rep = null; const r = solve(c, s); c.hint(sp.error); return r; }
      rep = sp.repeat;
      if (sp.amount === null) { typed = null; return solve(c, s); }   // 只打了份数：宽照鼠标
      const v = parseQuantity(sp.amount, { q: "length" });
      if (typeof v !== "number") { rep = null; const r = solve(c, last); c.hint(`打的数读不懂：${v.error}`); return r; }
      typed = Math.max(0, v); tBase = typed; anchorT = last;
      return solve(c, last);
    },
    key(_c, k) {
      const t = TOGGLES[k];
      if (!t) return false;
      if (flip[t]) delete flip[t]; else flip[t] = true;
      return true;
    },
    settled(_c, comments) {
      const k = comments.find((x) => (x as unknown as Record<string, unknown>).code === "inset.clamped") as unknown as { width?: number } | undefined;
      return `插入了 ${faces.length} 张面${repeatSay(done?.rep ?? null, "圈")}${k ? `——插到最小停住了，宽 ${fmtLen(Number(k.width) * scale)}` : ""}`;
    },
    lastStepEdit() {
      if (!done) return null;
      const d = done, len = (label: string, def: number, min: number): OptionDef => ({ kind: "number", label, def, min, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session" });
      const bool = (label: string, def: boolean): OptionDef => ({ kind: "bool", label, def, scope: "session" });
      return {
        title: uiText("插入", "Inset"),
        fields: [
          { key: "thickness", def: len(uiText("宽", "Width"), d.thick, 0) }, { key: "depth", def: len("抬高", d.depth, -10000) },
          // 圈数（UX 表第 44 件）：宽、抬高照打的时候的意思（/ = 一共，* = 每圈；没打份数 = 每圈）
          { key: "steps", def: { kind: "number", label: d.rep?.op === "/" ? "圈数（平分）" : "圈数", def: d.rep?.n ?? 1, min: 1, max: 1000, step: 1, scope: "session" } as OptionDef },
          { key: "individual", def: bool(uiText("各自", "Individual"), d.flags.individual) }, { key: "even", def: bool(uiText("等宽", "Even"), d.flags.even) }, { key: "relative", def: bool(uiText("按边长", "Relative"), d.flags.relative) },
          { key: "boundary", def: bool(uiText("破口也插", "Boundary"), d.flags.boundary) }, { key: "edgeRail", def: bool(uiText("沿边滑", "Edge slide"), d.flags.edgeRail) },
          { key: "outset", def: bool(uiText("往外插", "Outset"), d.flags.outset) }, { key: "selectOuter", def: bool(uiText("选外圈", "Select outer"), d.flags.selectOuter) }, { key: "clampOverlap", def: bool("插到最小停住", d.flags.clampOverlap) },
        ],
        values: { thickness: d.thick, depth: d.depth, steps: d.rep?.n ?? 1, ...d.flags } as Record<string, OptionValue>,
        changed(v) {
          const th = Number(v.thickness), dp = Number(v.depth), n = Math.round(Number(v.steps));
          if (!Number.isFinite(th) || th < 0 || !Number.isFinite(dp) || !(n >= 1 && n <= 1000)) return null;
          return callsFor(th, dp, flagsOf(v as Readonly<Record<string, string | number | boolean>>), { op: d.rep?.op ?? "*", n });
        },
        /** 再做一次上一步（UX 表第 68 件）：对现在选着的面照这些参数再插一次。 */
        repeat(v, now) {
          const th = Number(v.thickness), dp = Number(v.depth), n = Math.round(Number(v.steps)), fs = now === layer ? selectedElements(ctx.reader, layer, "face") : [];
          if (!fs.length || !Number.isFinite(th) || th < 0 || !Number.isFinite(dp) || !(n >= 1 && n <= 1000)) return null;
          return callsFor(th, dp, flagsOf(v as Readonly<Record<string, string | number | boolean>>), { op: d.rep?.op ?? "*", n }, { faces: fs, adopt: [] });
        },
      };
    },
  };
}
