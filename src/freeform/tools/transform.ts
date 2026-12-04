// src/freeform/tools/transform.ts —— 自由建模图元的移动、旋转、缩放（大刀第三十八刀；第四十七刀从 src/user-space/tools/ 搬进模块，手柄的原点和轴照「甲」由这里交）。交出去的命令 = mesh.transformPoints（一步撤销）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩照老的 src/editor/tools/mesh-transform.ts、selecting.ts 搬，一条不改；只重写碰数据的那一半：
//   · 不推断：过变换中心（抓住的点）、垂直于按下那条视线的平面上相对拖（controller/lock-drag.ts dragDelta，原样）；
//   · 锁：底座给的 AxisConstraint，移动 / 旋转 / 缩放各自的读法（controller/axis-apply.ts moveLock / rotateLock / scaleLock，原样）；
//   · 吸附（右上角锁钮开着；2026-11-30 前是 Shift XOR 吸附的底）：移动 = 抓住的点落到光标下的点 > 线 > 面（src/systems/snap/freeform，被挪的不算）；旋转 = 15° 一档；缩放 = 0.1 一档；
//   · 打数：移动 = 长度（沿锁着的轴；没锁 = 沿拖出来的方向）、旋转 = 角度、缩放 = 倍数（controller/units.ts parseQuantity，原样）；
//   · 和选区的关系（UX 表第 38 件，2026-12-02）：移动 / 旋转 / 缩放 = ②b 立即选择指令式，变换 = ①a 选择和 Gizmos。哪一下归默认选择行为由底座判（base.ts pressGoesTo），这里没有选的代码：
//     键鼠按在空白 / 别的部件上、按着 Shift / Ctrl 按下，不会问到这里；问到这里又不认的（没选区、按在空处）交回 null，底座接着交给默认选择行为。
//   · 按下的三分法（问到这里的：笔、手指，和键鼠按在这一层的图元上）：按在选区上或空处 = 动选区；按在选区外的东西上 = 动它，落定的那一步里选区换成它（clickCalls replace）；
//   · 键盘起手（第四十一刀；2026-12-02 起 = 快捷工具的变体的 start，基于选区的快捷工具；老的 startModal）：不拾取，只动选区（没选区 = 起不了），抓的点 = 选区中心，起点 = 光标最后的位置；
//   · 缩放：倍数 = 光标离变换中心（屏幕）多远 ÷ 起点离它多远，照 Blender（transform_input.cc InputSpring / calcSpringFactor：起点压在中心上按 1 px 算）。
//     旋转：角度一帧一帧累加光标绕中心转过的角（照 Blender InputAngle），能转过 180°、转几圈。旋转、缩放都画一条中心到光标的线。沿边滑、拖框不在这一刀。
//     和 Blender 不一样的（2026-11-30 对标时记下）：Blender 缩放光标越过中心 = 倍数变负（INPUT_SPRING_FLIP，镜像）；这里不翻——mesh.transformPoints 只写点的位置、不翻面的朝向，
//     负倍数会把面翻成里朝外。Shift = 微调，照 Blender（移动、缩放 × 0.1，旋转 × 1/30；2026-11-30 user「shift变成微调」）；吸不吸只看右上角锁钮（立场表 snapsNow）。
//     2026-11-30（Claude Opus 5.5；user 11-30「S 鼠标的手势很奇怪，对齐中心不对，很多时候鼠标移动了没反应」）：原来起点离中心不到 40 px 时在起点后面另立一个虚中心量，
//     光标绕着真的中心走时倍数跟着虚中心变；拿掉虚中心，一律对真的中心量。
//   · 软选择（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；照 Blender 的比例编辑）：配置表那一组共用的（开关 / 半径 / 衰减 / 只沿连着的 / 按视线投影）。
//     按下那一刻算一次每个没选中的点离选区多远（src/freeform/ops/proportional.ts，世界里量），按距离排好；每一帧只取半径以内那一段（二分），
//     照 Blender 的系数算每个点：移动乘位移、旋转乘角度（transform_mode_rotate.cc angle * factor）、缩放乘位移（transform_mode.cc vec * factor），
//     交 mesh.movePoints（每个点的新位置）。半径圈画在变换中心、垂直于视线（Blender 也是这样画）。半径在手势中途改（[ ]）下一帧起作用。
//   · 操纵手柄（大刀第四十二刀；底座管，handles.ts）：按在把手上 = ctx.grip——不拾取、动选区，抓的点 = 选区中心；
//     锁的先后照老的：X / Y / Z 键的锁 > 这一下按着的把手（那根轴 / 那个面）> 不锁；中心把手 = 这把工具的默认做法（移动 = 随手拖、旋转 = 绕视线、缩放 = 等比）。
//     三把都接上（第 4 步移动、第 5 步旋转 / 缩放）；量法和不按把手时一样，只是锁换成了把手给的那根轴 / 那个面。
//   · 变换（2026-11-30，Claude Opus 5.5；user 11-30「把移动旋转缩放三个按钮sunset，换成一个transform，然后这个不应该是双击才弹gizmos, 而是有选择的时候就弹」；
//     手势基座讨论 11-30 拍的「选变换是框，变换本来就没法挪，tweak是挪」）：工具栏上只有变换这一格，三家把手合租（handles.ts「变换」那一家），有选区就挂着；
//     按在把手上 = 照把手的 op 做移动 / 旋转 / 缩放（同一份 startXform）；别的按法底座交给默认选择行为，问不到这里。移动 / 旋转 / 缩放三个工具类型只有快捷工具的变体（G / R / S）；没有模式工具的变体（2026-12-02 user 定，删了）。
//   · 打数里的阵列（user 11-30「*3 /3 sketchup阵列 xyz走blender」；UX 表第 44 件，user 12-02「照提案，打了就复制」「s也支持复制」）：
//     「量 *N」= 复制 N 份、每份再走这么多；「量 /N」= 这一段平分成 N 份、复制 N 份；只打「*N」「/N」= 量照鼠标。原来的留在原处，最后一份在选区里（照 SketchUp）。
//     移动 = 位移、旋转 = 角度、缩放 = 倍数按乘方（*N：f、f²…；/N：f^(1/N)…f）；复制（Shift+D）同移动。沿边滑不认份数。不带软选择。
//     交出去的：N 次「把原来的点摆到第 i 份的位置（mesh.movePoints，绝对坐标）→ mesh.duplicate」，最后把原来的点摆回原来的坐标——抄出来的行号交命令时不知道，
//     所以挪的是原来的、留下的是抄出来的；摆回去用读到的原坐标，不累积误差。
//   · 复制（2026-12-02，Claude Fable 5.2；Blender Shift+D = MESH_OT_duplicate_move：MESH_OT_duplicate 接 TRANSFORM_OT_translate，软选择和镜像关着）：工具类型 copy，两个变体——
//     快捷工具的变体（Shift+D，基于选区的快捷工具）和模式工具的变体（左栏「复制」，②b 立即选择指令式；user 12-02「和extrude一样，点，拖，松」「拖动就是复制」）。
//     模式工具的变体：按在选区上 = 复制选区；按在选区外的图元上 = 复制它（没有选区时点、边、面都认，user 12-02「都认」）；空白处、这里不认的归默认选择行为（底座判）。
//     点一下不拖 = 这里不认，归默认选择行为（点选它）；拖了又拖回原处（位移是 0）= 不复制（不留一份叠在原处看不见的）；Shift+D 进来的照 Blender 留着。复制完选区 = 抄出来的那一份（命令做的，照 Blender；user 12-02「对」）。
//     笔：立场表 PEN_PRESS 里和挤出同一族（重按起手）。没有 gizmo（交互的定义图上复制那一行）。
//   · 再做一次上一步（2026-12-02，UX 表第 68 件；Blender 的 Repeat Last，Shift+R）：马后炮那一份多交一个 repeat——对现在的选区（读活的）照现在的参数再做一次：
//     移动 / 复制 = 同一个位移；旋转 / 缩放 = 同一根轴、同一个角度 / 倍数，中心 = 现在选区的中心。软选择、沿边滑、打了份数的那一步不交（Shift+R 说一句不能）。
//     手感就是移动那一份（同一个 startXform：锁轴、吸附、打数、Shift 微调、马后炮的 X Y Z），只有三处不一样：交出去的命令 = mesh.duplicateMove（选着的点、边、面 + 挪多少）；
//     不带软选择、不沿边滑（照 Blender 那个宏）；原来的留在原处，所以吸附时原来的点也算目标。右键 = 抄出来的叠在原处留下（Blender：取消的只是挪，复制已经做了）；Esc = 整个取消（这里手势的 Esc 一律是什么都不变）。
import type { Call } from "../../document-model/undo/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { type M34, applyM as apply, invM as inv, layerGeom, pointsOf } from "./layer-points.ts";
import { freeformAlignTo, freeformGizmo } from "./handle-gizmo.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import { moveLock, rotateLock, scaleLock } from "../../controller/axis-apply.ts";
import { parseQuantity } from "../../controller/units.ts";
import { repeatSay, splitTypedRepeat, type TypedRepeat } from "../../user-space/tools/typed-repeat.ts";
import { FINE_ANGLE_FACTOR, fineCursor } from "../../controller/fine-cursor.ts";
import { unitPx } from "../../controller/feel.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { connectedDistances, falloff, straightDistances, FALLOFFS, type Falloff } from "../ops/proportional.ts";
import type { Orient, Pivot } from "../../user-space/tools/handles.ts";
import { axisNameOf, centerLine, type Guide, type LastStepEdit, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";
import { TOOL_OPTIONS, type EnumOption, type OptionDef, type OptionValue } from "../../controller/tool-options.ts";
import type { AxisName } from "../../view/transform-gizmo.ts";
import { atan2, cos, hypot, pow, sin } from "../../utilities/exact-math/index.ts";
import { seededRandom } from "../../utilities/exact-math/random.ts";
import { snapWins } from "../../systems/snap/increments.ts";
/** 随机衰减的种子：写死一个数（每次变换都从它开始；要换花样以后可以做成工具选项）。 */
const RANDOM_FALLOFF_SEED = 0x5eed;

const ROT_STEP = Math.PI / 12, SCALE_STEP = 0.1;
type Kind = "move" | "rotate" | "scale";

const mul = (a: M34, b: M34): M34 => {   // a ∘ b
  const o = new Array<number>(12);
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[4 * r + c] = a[4 * r] * b[c] + a[4 * r + 1] * b[4 + c] + a[4 * r + 2] * b[8 + c]; o[4 * r + 3] = a[4 * r] * b[3] + a[4 * r + 1] * b[7] + a[4 * r + 2] * b[11] + a[4 * r + 3]; }
  return o;
};
const translate = (d: Pt3): M34 => [1, 0, 0, d.x, 0, 1, 0, d.y, 0, 0, 1, d.z];
const IDENT: M34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const around = (c: Pt3, lin: number[]): M34 => {   // p ↦ c + L (p − c)
  const t = apply([lin[0], lin[1], lin[2], 0, lin[3], lin[4], lin[5], 0, lin[6], lin[7], lin[8], 0], c);
  return [lin[0], lin[1], lin[2], c.x - t.x, lin[3], lin[4], lin[5], c.y - t.y, lin[6], lin[7], lin[8], c.z - t.z];
};
const rot = (k: Pt3, th: number): number[] => {   // Rodrigues
  const c = cos(th), s = sin(th), t = 1 - c, { x, y, z } = k;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
const scl = (f: number, ax: Pt3 | null, pn: Pt3 | null): number[] => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const outer = (u: Pt3, k: number) => { const v = [u.x, u.y, u.z]; return I.map((x, j) => x + k * v[Math.floor(j / 3)] * v[j % 3]); };
  if (ax) return outer(ax, f - 1);                              // 只沿这根轴
  if (pn) return outer(pn, 1 / f - 1).map((x) => x * f);        // 只在面内：f (I − n nᵀ) + n nᵀ
  return I.map((x) => x * f);
};


/** 移动 / 旋转 / 缩放：只有快捷工具的变体（G / R / S，基于选区的快捷工具）。没有模式工具的变体：左栏上是「变换」（user 2026-12-02）。
 *  笔、手指进的（gizmo 范式，UX 表第 41 件）出各自那一家把手（变换那三家合租的那三家），拖把手 = 同一份 startXform 从 ctx.grip 读锁。 */
function makeTool(kind: Kind): ToolClass {
  return { id: kind, shortcut: { kind: "selection-based", handles: { family: kind, gizmo: freeformGizmo, alignTo: freeformAlignTo }, start(ctx, at) { return startXform(kind, ctx, at, true); } } };
}

/** 变换（见文件头）：①a 选择和 Gizmos——只认按在把手上的（把手的 op）；别的每一下底座交给默认选择行为，提示行上那几格也由底座拼。 */
const TRANSFORM_KEYS: ToolKeys = (() => { const h = [{ keys: "拖手柄", does: "挪 / 转 / 缩" }]; return { point: h, edge: h, face: h, none: h }; })();
export const TRANSFORM_TOOL: ToolClass = {
  id: "transform",
  mode: {
    kind: "select-and-gizmos",
    keys: TRANSFORM_KEYS,
    handles: { family: "transform", gizmo: freeformGizmo, alignTo: freeformAlignTo },
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin(ctx, at) {
      const op = ctx.grip?.op;
      return op ? startXform(op, ctx, at, false) : null;
    },
  },
};

/** 挪（Tweak；名字 user 2026-11-13「挪是另外一个独立的工具类似blender的tweak」，和变换合租左栏一格 = 12-03「变换和tweak合租」）：②b 立即选择指令式，没有把手。
 *  按在已选的上面拖 = 挪整块选区；按在没选的上面拖 = 只挪它自己，选区不变（user 11-30 对这两句：「没问题」）；点一下、空白处 = 默认选择行为（点 = 选，拖 = 框选）。
 *  量法就是移动那一份（同一个 startXform：屏幕平面随手拖、吸附、打数、马后炮）。 */
const TWEAK_KEYS: ToolKeys = (() => { const h = [{ keys: "拖", does: "挪它（选着的 = 挪整块选区）；选区不变" }]; return { point: h, edge: h, face: h }; })();
export const TWEAK_TOOL: ToolClass = {
  id: "tweak",
  mode: {
    kind: "immediate-selection-command",
    keys: TWEAK_KEYS,
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin(ctx, at) { return startXform("move", ctx, at, false, false, true); },
  },
};

/** 复制（见文件头）：模式工具的变体 = 左栏「复制」（②b 立即选择指令式，有选区就挂着变换那一整家把手）；快捷工具的变体 = Shift+D（基于选区的快捷工具；笔、手指进的出变换那一整家把手）。两个变体同一份 startXform。 */
const COPY_KEYS: ToolKeys = (() => { const h = [{ keys: "拖", does: "复制它（选着的 = 复制选区）" }]; return { point: h, edge: h, face: h }; })();
export const COPY_TOOL: ToolClass = {
  id: "copy",
  mode: {
    kind: "immediate-selection-command",
    keys: COPY_KEYS,
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    handles: { family: "transform", gizmo: freeformGizmo, alignTo: freeformAlignTo, purpose: "copy" },   // 有选区就挂着变换那一整家（user 2026-12-02「复制的助残就是全量transform的gizmos」）：拖箭头 = 复制出一份挪开，拖环 = 复制出一份转，拖小方块 = 复制出一份缩
    begin(ctx, at) { return startXform(ctx.grip?.op ?? "move", ctx, at, false, true); },   // 拖图元 = 复制出一份挪开（点一下归默认选择行为，底座判）
  },
  shortcut: { kind: "selection-based", handles: { family: "transform", gizmo: freeformGizmo, alignTo: freeformAlignTo, purpose: "copy" }, start(ctx, at) { return startXform(ctx.grip?.op ?? "move", ctx, at, true, true); } },   // 笔、手指进的：助残 gizmo = 变换那一整家
};

function startXform(kind: Kind, ctx: ToolCtx, at: PointerSample, keyboard: boolean, duplicate = false, /** 按在选区外的东西上只动它、选区不换（挪）。 */ keepSelection = false): ToolGesture | null {
      const G = layerGeom(ctx);
      if (!G) { ctx.hint("这一层不是自由建模的几何"); return null; }
      const { layer, M } = G, sel = ctx.selection, hit = keyboard || ctx.grip ? null : ctx.pick(at);   // 按在把手上 = 动选区（手柄下面压着别的东西也不换目标）
      const own = hit !== null && hit.asset === layer && ctx.scene !== null && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
      const inSel = own && (hit.domain === "point" ? sel.point : hit.domain === "edge" ? sel.edge : sel.face).includes(hit.row);
      const hasSel = sel.point.length + sel.edge.length + sel.face.length > 0;
      let rows: number[], adopt: readonly Call[] = [];
      /** 动的是哪些图元（复制、阵列交给 mesh.duplicate 的就是这些）：按在选区外的东西上 = 它，不然 = 选区。 */
      const tgt = own && !inSel ? { point: hit.domain === "point" ? [hit.row] : [], edge: hit.domain === "edge" ? [hit.row] : [], face: hit.domain === "face" ? [hit.row] : [] } : { point: [...sel.point], edge: [...sel.edge], face: [...sel.face] };
      const tgtArgs = { ...(tgt.face.length ? { faces: tgt.face } : {}), ...(tgt.edge.length ? { edges: tgt.edge } : {}), ...(tgt.point.length ? { points: tgt.point } : {}) };
      if (own && !inSel) {   // 按在选区外的东西上 = 动它，落定的那一步里选区换成它
        rows = pointsOf(ctx, layer, { point: hit.domain === "point" ? [hit.row] : [], edge: hit.domain === "edge" ? [hit.row] : [], face: hit.domain === "face" ? [hit.row] : [] });
        adopt = keepSelection ? [] : clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace");
      } else if (hasSel) rows = pointsOf(ctx, layer, sel);   // 按在选区上或空处 = 动选区
      else { ctx.hint(duplicate ? "复制：先选要复制的点、边、面" : "先选要动的点、边、面"); return null; }   // 不认：指针起手的底座接着交给默认选择行为（没选区、按在空处 = 框选 / 套索）
      if (!rows.length) return null;
      if (duplicate && !keyboard && ctx.grip?.id === "mc" && at.motion === "tap") {   // 点一下复制把手中心的圆圈加号 = 原地复制一份（user 2026-12-03：圆圈加号点一下 = 照默认的量做一次）
        const n = tgt.face.length ? `${tgt.face.length} 张面` : tgt.edge.length ? `${tgt.edge.length} 条边` : `${tgt.point.length} 个点`;
        return { label: "复制", frame(c) { c.hint(`原地复制 ${n}`); return [{ name: "mesh.duplicate", args: { guid: layer, ...tgtArgs } }]; }, settled: () => `原地复制了 ${n}（叠在原来的位置上，新的一份在选区里）：拖把手挪开` };
      }
      const P = ctx.reader.table(layer, "point")!.column("position");
      const MICRO = pointPositionPerMeterOf(ctx.reader, layer);
      const baseW = rows.map((r) => apply(M, { x: P[3 * r] / MICRO, y: P[3 * r + 1] / MICRO, z: P[3 * r + 2] / MICRO }));
      // 绕哪一点转、缩 = 变换中心，和把手摆的是同一点（freeformGizmo 一个口；朝向、变换中心读这把工具自己那一行，UX 表第 85 件）。动的不是选区（按在选区外的东西上）= 照动的那一个算。
      const o = ctx.config.options, frame = freeformGizmo(Object.assign(Object.create(ctx) as ToolCtx, { selection: tgt }), String(o.orient ?? "object") as Orient, String(o.pivot ?? "center") as Pivot);
      let c0 = { x: 0, y: 0, z: 0 }; for (const p of baseW) c0 = add3(c0, p);
      const pivot = frame?.origin ?? scale3(c0, 1 / baseW.length), r0 = at.pf.ray(at.x, at.y, at.vp);
      // 马后炮里的朝向、变换中心（UX 表第 76 件，2026-12-03）：旋转、缩放落定后还能换。马后炮改值时文档已经是做完这一步的样子（法向跟着转了），
      //   所以起手时把每一档朝向的轴记下（读的是起手时的网格）；变换中心照记下的点（baseW）和换了的轴重算，不再读文档。移动交的位移是世界里的 X Y Z，和这两格无关，不出。
      const cf0 = ctx.customFrame ?? null, orient0 = cf0?.axes ? "custom" : String(o.orient ?? "object"), pivot0 = cf0?.origin ? "custom" : String(o.pivot ?? "center");
      const ORIENT_IDS = ["object", "world", "normal"] as const;
      const axesBy: Partial<Record<string, Readonly<Record<AxisName, Pt3>>>> = {};
      if (kind !== "move" && frame) {
        const plain = Object.assign(Object.create(ctx) as ToolCtx, { selection: tgt, customFrame: null });
        for (const id of ORIENT_IDS) { const a = freeformGizmo(plain, id, "center")?.axes; if (a) axesBy[id] = a; }
        if (cf0?.axes) axesBy.custom = cf0.axes;
      }
      /** 照换了的那一档：三根轴、变换中心（物体 = 这一层的原点；中间 / 底面中间 = 起手时那些点的包围盒，照这三根轴量；自定义 = 改过的那一点）。 */
      const frameFor = (or: string, pv: string): { axes: Readonly<Record<AxisName, Pt3>>; origin: Pt3 } | null => {
        const A = axesBy[or] ?? frame?.axes;
        if (!A) return null;
        if (pv === "custom") return cf0?.origin ? { axes: A, origin: cf0.origin } : null;
        if (pv === "object") return { axes: A, origin: apply(M, { x: 0, y: 0, z: 0 }) };
        const ax = [A.x, A.y, A.z], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const p of baseW) for (let k = 0; k < 3; k++) { const t = dot3(p, ax[k]); if (t < lo[k]) lo[k] = t; if (t > hi[k]) hi[k] = t; }
        const t = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, pv === "bottom" ? lo[2] : (lo[2] + hi[2]) / 2];
        return { axes: A, origin: add3(add3(scale3(ax[0], t[0]), scale3(ax[1], t[1])), scale3(ax[2], t[2])) };
      };
      /** 这一下用的轴是起手时三根轴里的哪一根（带正负）；不是其中任何一根（绕视线转、没锁）= null：换朝向不动它。 */
      const axisNameOfDir = (v: Pt3 | null): { k: AxisName; s: number } | null => {
        const A = frame?.axes;
        if (!v || !A) return null;
        for (const k of ["x", "y", "z"] as const) { const d = dot3(v, A[k]); if (Math.abs(d) > 1 - 1e-9) return { k, s: Math.sign(d) }; }
        return null;
      };
      /** 马后炮那两格的声明：照变换工具那一行的朝向、变换中心；「自定义」只在这一步用过改过的轴时能选。 */
      const frameField = (key: "orient" | "pivot"): OptionDef => {
        const d = TOOL_OPTIONS.transform[key] as EnumOption;
        const used = key === "orient" ? !!cf0?.axes : !!cf0?.origin;
        const values = d.values.filter((x) => x.id !== "axes").map((x) => (x.id === "custom" && used ? { id: x.id, label: x.label, ...(x.hint ? { hint: x.hint } : {}), ...(x.icon ? { icon: x.icon } : {}) } : x));
        return { ...d, values, def: key === "orient" ? orient0 : pivot0, onBar: true };
      };
      const grab = own && hit ? hit.at : pivot;
      let handle = baseW[0], bd = Infinity;   // 吸附时落到目标上的那一点 = 离按下处最近的被挪的点
      let prim = 0;   // 离按下处最近的被挪的点（下标）：沿边滑的主点
      baseW.forEach((p, i) => { const q = at.pf.project?.(p, at.vp); const d = q ? hypot(q.x - at.x, q.y - at.y) : Infinity; if (d < bd) { bd = d; handle = p; prim = i; } });
      /** 挪的时候落到吸附目标上的那一点（2026-12-04，user「拖把手和键盘起手时用变换中心，直接拖几何时用最近的点」）：按在把手上、键盘起手 = 变换中心（仪表盘选的那一档或改过的中心），
       *  和不吸附时跟着光标走的 grab 是同一点；直接按在几何上拖 = 离按下处最近的被挪的点。旋转、缩放照旧用 handle（变换中心就是轴心，拿它去吸没有意义）。 */
      const moveBase = keyboard || ctx.grip ? pivot : handle;
      const moving = new Set(rows);
      const Minv = inv(M);
      let last = at;
      const fine = fineCursor(at);   // Shift 微调的虚光标（controller/fine-cursor.ts；2026-11-30）
      /** 旋转累加的角（照 Blender InputAngle）：上一次光标绕中心的方位角、累加到现在的角。同一个光标位置再算一遍 = 加 0。 */
      const turn = { prev: null as number | null, acc: 0 };
      const verb = duplicate ? "复制" : kind === "move" ? "移动" : kind === "rotate" ? "旋转" : "缩放";
      const what = tgt.face.length ? `${tgt.face.length} 张面` : tgt.edge.length ? `${tgt.edge.length} 条边` : `${tgt.point.length} 个点`;
      /** 最后一帧量出来的那一下（马后炮从这里起头；UX 表第 43 件，user 12-02「S缩放为什么没有马后炮」）。 */
      type Done = { k: "move"; d: Pt3 } | { k: "rotate"; axis: Pt3; th: number } | { k: "scale"; ax: Pt3 | null; pn: Pt3 | null; f: number } | { k: "slide"; t: number };
      let done = null as Done | null;
      // ---- 软选择（见文件头）：按下这一刻算一次距离，按距离排好 ----
      const opt0 = ctx.config.options, soft = !duplicate && opt0.proportional === true ? prepareSoft() : null;
      function prepareSoft() {
        const view = meshViewOf(ctx.reader, layer);
        if (!view) return null;
        const picked = new Set(rows), vd = r0.dir;
        const dist = opt0.proportionalConnected === true ? connectedDistances(view, M, picked)
          : straightDistances(view, M, picked, opt0.proportionalProjected === true ? [vd.x, vd.y, vd.z] : null);
        const order = [...dist].filter(([p, d]) => !picked.has(p) && Number.isFinite(d)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
        const pts = order.map((x) => x[0]), ds = order.map((x) => x[1]), loc = new Float64Array(3 * pts.length);
        view.pointsAt(pts, loc);
        const wld = pts.map((_, i) => apply(M, { x: loc[3 * i], y: loc[3 * i + 1], z: loc[3 * i + 2] }));
        const rnd = seededRandom(RANDOM_FALLOFF_SEED);
        return { pts, ds, wld, rand: pts.map(() => rnd()) };   // 随机衰减：每个点一个数，这一下手势里不变；按离得近远的先后从同一个种子取，同样的选区、同样的点在哪台机器上都一样
      }
      let softN = 0, softNote = "";
      const softNow = new Set<number>();
      /** 这一帧半径以内的软点（d ≤ R：Blender d > R 才不动；常数衰减在 d = R 也是 1）。 */
      const softFrame = (c: ToolCtx) => {
        softNow.clear(); softN = 0; softNote = "";
        if (!soft) return;
        const R = Number(c.config.options.proportionalSize), ds = soft.ds;
        let lo = 0, hi = ds.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (ds[m] <= R) lo = m + 1; else hi = m; }
        softN = lo;
        for (let i = 0; i < softN; i++) softNow.add(soft.pts[i]);
        const fl = String(c.config.options.proportionalFalloff), lab = ({ smooth: "平滑", sphere: "球", root: "根", inverseSquare: "反平方", sharp: "尖", linear: "线性", constant: "常数", random: "随机" } as Record<string, string>)[fl] ?? fl;
        softNote = ` · 软选择 ${R} m（${lab}，带动 ${softN} 个点）`;
      };
      const local = (p: Pt3) => apply(Minv, p);
      const callsFor = (xf: (w: number) => M34, c: ToolCtx): readonly Call[] => {
        if (duplicate && kind !== "move") {   // 复制出一份再转 / 缩（拖变换那一家的环、小方块；user 2026-12-02「复制的助残就是全量transform的gizmos」）：
          // 同阵列的做法——原来的点摆到转 / 缩之后的位置 → mesh.duplicate（抄出来的那一份留在那里、选着）→ 原来的点摆回原来的坐标
          const X = xf(1), xyz: number[] = [];
          for (const p of baseW) { const q = local(apply(X, p)); xyz.push(q.x, q.y, q.z); }
          return [...adopt, { name: "mesh.movePoints", args: { guid: layer, points: [...rows], meters: xyz } }, { name: "mesh.duplicate", args: { guid: layer, ...tgtArgs } }, { name: "mesh.movePoints", args: { guid: layer, points: [...rows], meters: origLocal } }];
        }
        if (duplicate) {   // 复制出一份再挪：这份几何自己的空间里挪多少 = Minv ∘ 平移 ∘ M 的平移那一列
          const X = mul(Minv, mul(xf(1), M));
          return [...adopt, { name: "mesh.duplicateMove", args: { guid: layer, ...tgtArgs, value: [X[3], X[7], X[11]] } }];
        }
        if (!soft) return [...adopt, { name: "mesh.transformPoints", args: { guid: layer, points: rows, xform: mul(Minv, mul(xf(1), M)) } }];
        const A1 = xf(1), pts = [...rows], xyz: number[] = [];
        for (const p of baseW) { const q = local(apply(A1, p)); xyz.push(q.x, q.y, q.z); }
        const fl = String(c.config.options.proportionalFalloff) as Falloff, R = Number(c.config.options.proportionalSize);
        const kindOk = (FALLOFFS as readonly string[]).includes(fl);
        for (let i = 0; i < softN; i++) {
          const w = kindOk ? falloff(fl, soft.ds[i], R, soft.rand[i]) : 0;
          if (!(w > 0)) continue;
          const q = local(apply(xf(w), soft.wld[i]));
          pts.push(soft.pts[i]); xyz.push(q.x, q.y, q.z);
        }
        return [...adopt, { name: "mesh.movePoints", args: { guid: layer, points: pts, meters: xyz } }];
      };
      /** 这一帧的辅助线：锁着的轴（有的话）+ 软选择的半径圈（垂直于视线，过变换中心）。 */
      const guideFor = (c: ToolCtx, s: PointerSample, dir: Pt3 | null, through: Pt3, toCenter = false) => {
        const out: Guide[] = toCenter ? [centerLine(s, pivot)] : [];
        if (dir) out.push({ a: add3(through, scale3(dir, -1000)), b: add3(through, scale3(dir, 1000)), axis: axisNameOf(dir, c.world().frame) });
        if (soft) {
          const R = Number(c.config.options.proportionalSize), n = normalize3(s.pf.ray(s.x, s.y, s.vp).dir);
          const t = Math.abs(n.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }, u = normalize3(cross3(n, t)), v = cross3(n, u), K = 48;
          const at = (k: number) => add3(pivot, add3(scale3(u, R * cos(2 * Math.PI * k / K)), scale3(v, R * sin(2 * Math.PI * k / K))));
          for (let k = 0; k < K; k++) out.push({ a: at(k), b: at(k + 1), axis: null });
        }
        if (out.length) c.guides(out);
      };
      /** 移动的取整（没吸到具体的点、边时）。箭头、平面片（锁了轴 / 面）= 相对：位移在这把工具的三根轴上的分量各取吸附长度的整数倍。
       *  中间的黑点、G 不锁轴 = 绝对：变换中心落到坐标架的格点上——在过变换中心、坐标架的水平面里挪，只取整面里两个方向，高度不变
       *  （user 2026-12-03「中间的黑点是绝对……方便策划摆物体。其他的xyz xyyzzx是相对」）；视线几乎贴着那张面 = 退回相对。坐标架工具做出来之前，坐标架 = 这一层的摆放。 */
      const roundMove = (c: ToolCtx, s: PointerSample, d: Pt3, k: { readonly axis: Pt3 | null; readonly plane: Pt3 | null }): Pt3 => {
        const L = Number(c.config.options.snapLength) > 0 ? Number(c.config.options.snapLength) : 0.2, q = (v: number) => Math.round(v / L) * L || 0;
        const F = c.world().frame, lay = [normalize3(F.x), normalize3(F.y), normalize3(F.z)], A = frame ? [frame.axes.x, frame.axes.y, frame.axes.z] : lay;
        const relative = (): Pt3 => A.reduce((acc, a) => add3(acc, scale3(a, q(dot3(d, a)))), { x: 0, y: 0, z: 0 });
        if (k.axis) return scale3(k.axis, q(dot3(d, k.axis)));
        if (k.plane) return relative();
        const z = lay[2], O = apply(M, { x: 0, y: 0, z: 0 }), r1 = s.pf.ray(s.x, s.y, s.vp), hit = (r: { origin: Pt3; dir: Pt3 }): Pt3 | null => { const den = dot3(r.dir, z); return Math.abs(den) < 0.1 ? null : add3(r.origin, scale3(r.dir, dot3(sub3(pivot, r.origin), z) / den)); };
        const h0 = hit(r0), h1 = hit(r1);
        if (!h0 || !h1) return relative();
        const to = add3(pivot, sub3(h1, h0)), rel = sub3(to, O), snapped = add3(add3(O, scale3(lay[0], q(dot3(rel, lay[0])))), add3(scale3(lay[1], q(dot3(rel, lay[1]))), scale3(z, dot3(sub3(pivot, O), z))));
        return sub3(snapped, pivot);
      };
      /** 吸附时不吸自己：被挪的点和软选择跟着动的点（复制的不算，原来那一份留在原地）。 */
      const notSelf = (e: { readonly asset: string; readonly domain: string; readonly row: number }): boolean => !duplicate && e.asset === layer && e.domain === "point" && (moving.has(e.row) || softNow.has(e.row));
      /** 吸到的这一下算不算数：取整开着时只有具体的东西（点、边、轴线）盖过取整，落在面上不算（systems/snap/increments.ts snapWins；2026-12-04）。 */
      const snapAt = (c: ToolCtx, raw: PointerSample, inc: boolean, locked = false) => { const t = c.snapFreeform(raw, { has: notSelf }); return t && snapWins(t.kind, inc, locked) ? t : null; };
      /** 一条方向去掉沿 axis 的那一份（投到旋转的那张面里）；剩下的太短 = null。 */
      const flat = (v: Pt3, axis: Pt3): Pt3 | null => { const w = sub3(v, scale3(axis, dot3(v, axis))); return len3(w) > 1e-9 ? w : null; };
      const solve = (c: ToolCtx, raw: PointerSample, typed: number | null): ((w: number) => M34) => {
        // 吸附（UX 表第 86 件）：总开关（c.snaps：手势里 Ctrl 反过来的也算）开着时，照配置组 snap 勾着的那几种——吸到几何、取整；吸附长度 = 取整的一档。
        const snapOn = c.snaps(raw), so = c.config.options, geo = snapOn && so.snapToGeometry !== false, inc = snapOn && so.snapToGrid === true, L = Number(so.snapLength) > 0 ? Number(so.snapLength) : 0.2;
        const s = kind === "rotate" ? raw : { ...raw, ...fine.at(raw) };   // 移动 / 缩放量的是虚光标（Shift 微调）；旋转的角自己乘 1/30；吸到哪、画线照真的光标
        if (kind === "move") {
          const kk = moveLock(c.lock), k = kk.axis || kk.plane || !c.grip ? kk : { axis: c.grip.axis, plane: c.grip.plane }; let d: Pt3;
          const t = geo && typed === null ? snapAt(c, raw, inc, !!(k.axis || k.plane)) : null;
          if (t) { d = sub3(t.p, moveBase); if (k.axis) d = scale3(k.axis, dot3(d, k.axis)); else if (k.plane) d = sub3(d, scale3(k.plane, dot3(d, k.plane))); c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
          else { const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp); d = dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), grab, k, dragMaxLen(r0, top, bot, grab)).d; if (inc && typed === null) d = roundMove(c, s, d, k); }
          if (typed !== null) { const dir = k.axis ?? (len3(d) > 1e-9 ? normalize3(d) : null); d = dir ? scale3(dir, typed) : { x: 0, y: 0, z: 0 }; }
          guideFor(c, raw, kk.axis, grab);
          c.hint(`${verb} ${len3(d).toFixed(4)} m${c.grip ? `（手柄：${c.grip.say}）` : ""}${softNote}`);
          done = { k: "move", d };
          return (w) => translate(scale3(d, w));   // 软选择：位移乘系数（Blender transform_mode_translate.cc）
        }
        const ps = s.pf.project?.(pivot, s.vp);
        if (!ps) return () => translate({ x: 0, y: 0, z: 0 });
        if (kind === "rotate") {
          const k = rotateLock(c.lock), ax = k.axis ?? c.grip?.axis ?? null, toCam = scale3(s.pf.ray(ps.x, ps.y, s.vp).dir, -1), axis = normalize3(ax ?? toCam);
          if (turn.prev === null) turn.prev = atan2(at.y - ps.y, at.x - ps.x);   // 起点压在中心上 = atan2(0, 0) = 0，按屏幕向右起量（Blender 这时一直不转，这里照原来的）
          if (hypot(s.x - ps.x, s.y - ps.y) > 0) {   // 光标压在中心上 = 方向说不出，这一帧不加（Blender 同：normalize 不成就跳过）
            const a1 = atan2(s.y - ps.y, s.x - ps.x);
            if (turn.prev !== null) { const d = turn.prev - a1; turn.acc += atan2(sin(d), cos(d)) * (s.mods.shift ? FINE_ANGLE_FACTOR : 1); }   // Shift 微调：转过的角 × 1/30（Blender InputAngle）
            turn.prev = a1;
          }
          let th = turn.acc; if (dot3(axis, toCam) < 0) th = -th;
          // 吸到几何（2026-12-03，user「这个有办法旋转也snap吗」）：转到抓住的那一点正对着吸到的点、边、面为止——绕轴心、在旋转的那张面里量两条方向的夹角（Blender 旋转开着吸附、SketchUp 的量角器同一个意思）。
          //   吸到了 = 具体的东西优先，不再取整；抓住的那一点压在轴上（转不出方向）= 照常。
          const t = geo && typed === null ? snapAt(c, raw, inc) : null;
          const v0 = t ? flat(sub3(handle, pivot), axis) : null, v1 = t ? flat(sub3(t.p, pivot), axis) : null;
          if (t && v0 && v1) { th = atan2(dot3(axis, cross3(v0, v1)), dot3(v0, v1)); c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
          else if (inc) th = Math.round(th / ROT_STEP) * ROT_STEP;
          if (typed !== null) th = typed;
          guideFor(c, raw, k.axis, pivot, true);
          c.hint(`${verb} ${(th * 180 / Math.PI).toFixed(1)}°${c.grip ? `（手柄：${c.grip.say}）` : ""}${softNote}`);
          done = { k: "rotate", axis, th };
          return (w) => around(pivot, rot(axis, th * w));   // 软选择：角度乘系数（Blender transform_mode_rotate.cc）
        }
        const k = scaleLock(c.lock), keyed = !!(k.axis || k.plane), ax = keyed ? k.axis : c.grip?.axis ?? null, pn = keyed ? k.plane : c.grip?.plane ?? null;
        // 照 Blender calcSpringFactor：起点离中心的距离当分母，压在中心上（0）按 1 个度量单位（fovY 的 1/800，feel.ts unitPx）算。光标没动（点一下不拖）= ×1：Blender 不动就不算，这里每帧都算，所以单写一条。
        const L0 = hypot(at.x - ps.x, at.y - ps.y), dist = hypot(s.x - ps.x, s.y - ps.y);
        let f = s.x === at.x && s.y === at.y ? 1 : dist / (L0 > 0 ? L0 : unitPx(s.vp));
        // 吸到几何（2026-12-03）：缩到抓住的那一点落在吸到的那一点上——倍数 = 两点到变换中心的距离之比（锁了轴 = 只量那根轴上的；锁了面 = 只量面里的）。吸到了就不再取整。
        const t = geo && typed === null ? snapAt(c, raw, inc) : null;
        const along = (v: Pt3): number => (ax ? dot3(v, ax) : len3(pn ? sub3(v, scale3(pn, dot3(v, pn))) : v));
        const g0 = along(sub3(handle, pivot));
        if (t && Math.abs(g0) > 1e-9) { f = along(sub3(t.p, pivot)) / g0; c.mark({ at: t.p, kind: t.kind, on: t.on ?? null }); }
        else if (inc) f = Math.round(f / SCALE_STEP) * SCALE_STEP;
        if (typed !== null) f = typed;
        guideFor(c, raw, k.axis, pivot, true);
        c.hint(`${verb} ×${f.toFixed(3)}${c.grip ? `（手柄：${c.grip.say}）` : ""}${softNote}`);
        done = { k: "scale", ax, pn, f };
        const A = around(pivot, scl(f, ax, pn));
        return (w) => A.map((x, i) => (1 - w) * IDENT[i] + w * x);   // 软选择：位移乘系数 = 和单位阵按系数插（Blender transform_mode.cc vec * factor）
      };
      // ---- 沿边滑（配置表 move.slide；2026-11-28 Claude Opus 5.5，上岸表第 15 件；照老的 tools/mesh-transform.ts solveSlide 的意思，Blender Edge / Vertex Slide 的轨道）----
      //   轨道 = 每个被挪的点连出去、另一头不在被挪的点里的边。拖出方向的第一帧挑轨：主点（离按下处最近的）挑屏幕上和拖的方向最像的那条，
      //   别的点挑世界里方向和主点那条最像的；之后不换轨。拖的量换成沿主点那条轨的比例 t ∈ [0, 1]，每个点沿自己那条走同样的 t；没有轨的点不动。
      //   打数 = t（0 到 1）。沿边滑不带软选择（Blender 的滑动也不带）。
      //   开没开每一帧读（UX 表第 3 件，2026-11-30）：手势里按 G（Blender G G）= 底座把 slide 空心地改成这一下开，补一帧就换过来，手势完了复原；轨道在按下时备好。
      const rails = kind === "move" && !ctx.grip && !duplicate ? (() => {
        const view = meshViewOf(ctx.reader, layer);
        if (!view) return null;
        const wp = (o: number) => { const q = view.pointAt(o); return apply(M, { x: q[0], y: q[1], z: q[2] }); };
        const rails = rows.map((p) => view.edgesOfPoint(p).map((e) => { const [a, b] = view.edgePoints(e); return a === p ? b : a; }).filter((o, i, xs) => !moving.has(o) && xs.indexOf(o) === i).map((o) => ({ o, w: wp(o) })));
        return { rails, pick: null as (Pt3 | null)[] | null };
      })() : null;
      const slideOn = (c: ToolCtx): boolean => rails !== null && c.config.options.slide === true;
      const slideCalls = (c: ToolCtx, s: PointerSample, typed: number | null): readonly Call[] | null => {
        const S = rails!, q0 = s.pf.project?.(baseW[prim], s.vp), ds = { x: s.x - at.x, y: s.y - at.y };
        if (!q0) return null;
        if (!S.pick) {
          if (hypot(ds.x, ds.y) < 2 && typed === null) { c.hint("沿边滑：往要滑的方向拖"); return null; }
          let best: Pt3 | null = null, ba = -Infinity;
          for (const r of S.rails[prim]) { const q = s.pf.project?.(r.w, s.vp); if (!q) continue; const u = { x: q.x - q0.x, y: q.y - q0.y }, a = (ds.x * u.x + ds.y * u.y) / (hypot(u.x, u.y) || 1); if (a > ba) { ba = a; best = r.w; } }
          if (!best) { c.hint("沿边滑：这个点没有能滑的边"); return null; }
          const dir = normalize3(sub3(best, baseW[prim]));
          S.pick = baseW.map((p, i) => { if (i === prim) return best; let bo: Pt3 | null = null, bdot = -Infinity; for (const r of S.rails[i]) { const dd = dot3(normalize3(sub3(r.w, p)), dir); if (dd > bdot) { bdot = dd; bo = r.w; } } return bo; });
        }
        const to = S.pick[prim]!, qt = s.pf.project?.(to, s.vp);
        if (!qt) return null;
        const u = { x: qt.x - q0.x, y: qt.y - q0.y }, uu = u.x * u.x + u.y * u.y;
        const t = typed !== null ? Math.max(0, Math.min(1, typed)) : uu > 1e-9 ? Math.max(0, Math.min(1, (ds.x * u.x + ds.y * u.y) / uu)) : 0;
        c.hint(`沿边滑 ${(t * 100).toFixed(0)}%`);
        done = { k: "slide", t };
        return slideAt(t);
      };
      /** 轨道挑好之后，每个点沿自己那条轨走 t。 */
      const slideAt = (t: number): readonly Call[] => {
        const xyz: number[] = [];
        baseW.forEach((p, i) => { const o = rails!.pick![i], w = o ? add3(p, scale3(sub3(o, p), t)) : p, q = local(w); xyz.push(q.x, q.y, q.z); });
        return [...adopt, { name: "mesh.movePoints", args: { guid: layer, points: [...rows], meters: xyz } }];
      };
      /** 马后炮（UX 表第 43 件）：落定之后改这一下的量。移动 = X Y Z（世界，米）；旋转 = 角度（轴和中心不变）；缩放 = 倍数（轴 / 面不变）；沿边滑 = 比例。
       *  软选择照落定那一帧带动的点、现在的半径和衰减重算。 */
      /** 再做一次上一步（UX 表第 68 件）：对现在的选区（读活的）再做一次；xfAt = 照现在选区的中心给这一下的变换。带着软选择的、换了一层、没有选区 = null。 */
      const repeatWith = (c: ToolCtx, now: Guid | null, xfAt: (center: Pt3) => M34 | null): readonly Call[] | null => {
        if (soft || now !== layer) return null;
        const live = { point: selectedElements(c.reader, layer, "point"), edge: selectedElements(c.reader, layer, "edge"), face: selectedElements(c.reader, layer, "face") };
        const pts = pointsOf(c, layer, live), pos = c.reader.table(layer, "point")?.column("position");
        if (!pts.length || !pos) return null;
        let sum: Pt3 = { x: 0, y: 0, z: 0 }; for (const r of pts) sum = add3(sum, apply(M, { x: pos[3 * r] / MICRO, y: pos[3 * r + 1] / MICRO, z: pos[3 * r + 2] / MICRO }));
        const A = xfAt(scale3(sum, 1 / pts.length));
        if (!A) return null;
        const X = mul(Minv, mul(A, M));
        if (duplicate && kind !== "move") {
          const sel = { ...(live.face.length ? { faces: live.face } : {}), ...(live.edge.length ? { edges: live.edge } : {}), ...(live.point.length ? { points: live.point } : {}) }, to: number[] = [], back: number[] = [];
          for (const r of pts) { const o = { x: pos[3 * r] / MICRO, y: pos[3 * r + 1] / MICRO, z: pos[3 * r + 2] / MICRO }, q = apply(X, o); back.push(o.x, o.y, o.z); to.push(q.x, q.y, q.z); }
          return [{ name: "mesh.movePoints", args: { guid: layer, points: [...pts], meters: to } }, { name: "mesh.duplicate", args: { guid: layer, ...sel } }, { name: "mesh.movePoints", args: { guid: layer, points: [...pts], meters: back } }];
        }
        if (duplicate) return [{ name: "mesh.duplicateMove", args: { guid: layer, ...(live.face.length ? { faces: live.face } : {}), ...(live.edge.length ? { edges: live.edge } : {}), ...(live.point.length ? { points: live.point } : {}), value: [X[3], X[7], X[11]] } }];
        return [{ name: "mesh.transformPoints", args: { guid: layer, points: pts, xform: X } }];
      };
      const lastStepEdit = (c: ToolCtx): LastStepEdit | null => {
        if (!done) return null;
        const S = "session" as const, d0 = done;
        const num = (label: string, def: number, min: number, max: number, step: number, q?: "length" | "angle" | "factor"): OptionDef => ({ kind: "number", label, def, min, max, step, ...(q ? { quantity: { q } } : {}), scope: S, onBar: true });
        const fin = (...xs: number[]): boolean => xs.every(Number.isFinite);
        if (d0.k === "move") return { title: verb, fields: [{ key: "x", def: num("X", d0.d.x, -10000, 10000, 0.001, "length") }, { key: "y", def: num("Y", d0.d.y, -10000, 10000, 0.001, "length") }, { key: "z", def: num("Z", d0.d.z, -10000, 10000, 0.001, "length") }],
          values: { x: d0.d.x, y: d0.d.y, z: d0.d.z },
          changed: (v) => { const d = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; return fin(d.x, d.y, d.z) ? callsFor((w) => translate(scale3(d, w)), c) : null; },
          repeat: (v, now) => { const d = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; return fin(d.x, d.y, d.z) ? repeatWith(c, now, () => translate(d)) : null; } };
        const frameFields = frame ? [{ key: "orient", def: frameField("orient") }, { key: "pivot", def: frameField("pivot") }] : [];
        const frameValues: Record<string, OptionValue> = frame ? { orient: orient0, pivot: pivot0 } : {};
        /** 马后炮里换了朝向、变换中心之后：绕哪一点、哪根轴（换朝向 = 起手时用的那根轴换成新那一套里同名的那一根）。读不出 = null。 */
        const reframe = (v: Readonly<Record<string, OptionValue>>, dir: Pt3 | null): { origin: Pt3; dir: Pt3 | null } | null => {
          if (!frame) return { origin: pivot, dir };
          const F = frameFor(String(v.orient ?? orient0), String(v.pivot ?? pivot0));
          if (!F) return null;
          const n = axisNameOfDir(dir);
          return { origin: F.origin, dir: n ? scale3(F.axes[n.k], n.s) : dir };
        };
        if (d0.k === "rotate") return { title: verb, fields: [{ key: "angle", def: num("角度", d0.th, -100 * Math.PI, 100 * Math.PI, Math.PI / 180, "angle") }, ...frameFields], values: { angle: d0.th, ...frameValues },
          changed: (v) => { const th = Number(v.angle), F = reframe(v, d0.axis); return fin(th) && F ? callsFor((w) => around(F.origin, rot(F.dir!, th * w)), c) : null; },
          repeat: (v, now) => { const th = Number(v.angle), F = reframe(v, d0.axis); const keep = String(v.pivot ?? pivot0) === "custom"; return fin(th) && F ? repeatWith(c, now, (ctr) => around(keep ? F.origin : ctr, rot(F.dir!, th))) : null; } };
        if (d0.k === "scale") return { title: verb, fields: [{ key: "factor", def: num("倍数", d0.f, 0.0001, 10000, 0.01, "factor") }, ...frameFields], values: { factor: d0.f, ...frameValues },
          changed: (v) => { const f = Number(v.factor), F = reframe(v, d0.ax), Fp = reframe(v, d0.pn); if (!(f > 0) || !F || !Fp) return null; const A = around(F.origin, scl(f, F.dir, Fp.dir)); return callsFor((w) => A.map((x, i) => (1 - w) * IDENT[i] + w * x), c); },
          repeat: (v, now) => { const f = Number(v.factor), F = reframe(v, d0.ax), Fp = reframe(v, d0.pn), keep = String(v.pivot ?? pivot0) === "custom"; return f > 0 && F && Fp ? repeatWith(c, now, (ctr) => around(keep ? F.origin : ctr, scl(f, F.dir, Fp.dir))) : null; } };
        return { title: "沿边滑", fields: [{ key: "t", def: num("比例", d0.t, 0, 1, 0.01) }], values: { t: d0.t },
          changed: (v) => { const t = Number(v.t); return fin(t) && rails?.pick ? slideAt(Math.max(0, Math.min(1, t))) : null; } };
      };
      const g: ToolGesture = {
        label: rails && ctx.config.options.slide === true ? "沿边滑" : verb,
        ...(duplicate ? { keys: [{ keys: "右键", does: "叠在原处留下（接着按 G 挪开）" }] } : kind === "rotate" ? { keys: [{ keys: "按住 Shift", does: "微调" }] } : kind === "move" ? { keys: [{ keys: "G", does: "这一下沿边滑" }] } : {}),
        ...(duplicate ? {
          secondary(c: ToolCtx) { done = { k: "move" as const, d: { x: 0, y: 0, z: 0 } }; return callsFor(() => IDENT, c); },   // 右键 = 叠在原处留下（Blender Shift+D 然后右键）
          settled() { return done && done.k === "move" && len3(done.d) <= 1e-9 ? `原地复制了 ${what}（叠在原来的位置上，抄出来的在选区里）：按 G 挪开` : `复制了 ${what}`; },
        } : {}),
        frame(c, s) {
          last = s; if (slideOn(c)) return slideCalls(c, { ...s, ...fine.at(s) }, null); softFrame(c);
          const calls = callsFor(solve(c, s, null), c);
          return duplicate && !keyboard && done?.k === "move" && len3(done.d) <= 1e-9 ? null : calls;   // 左栏的复制没拖出去 = 不复制（Shift+D 进来的照 Blender 留着）
        },
        lastStepEdit,
        typed(c, text) {
          const slide = slideOn(c), v = parseQuantity(text, { q: slide ? "factor" : kind === "move" ? "length" : kind === "rotate" ? "angle" : "factor" });
          if (slide) { if (typeof v !== "number") { c.hint(`打的数读不懂：${v.error}`); return slideCalls(c, last, null); } return slideCalls(c, last, v); }
          softFrame(c);
          if (typeof v !== "number") { c.hint(`打的数读不懂：${v.error}`); return callsFor(solve(c, last, null), c); }
          return callsFor(solve(c, last, v), c);
        },
      };
      // ---- 阵列（UX 表第 44 件；见文件头）----
      let arr: TypedRepeat | null = null;
      /** 第 t 份（t = 1 是打的 / 拖的那一整下）的变换。缩放按乘方，倍数 ≤ 0 = null。 */
      const partXf = (d: Done, t: number): M34 | null => {
        if (d.k === "move") return translate(scale3(d.d, t));
        if (d.k === "rotate") return around(pivot, rot(d.axis, d.th * t));
        if (d.k === "scale") return d.f > 0 ? around(pivot, scl(pow(d.f, t), d.ax, d.pn)) : null;
        return null;
      };
      const origLocal = rows.flatMap((r) => [P[3 * r] / MICRO, P[3 * r + 1] / MICRO, P[3 * r + 2] / MICRO]);
      const arrayCalls = (d: Done, r: TypedRepeat): readonly Call[] | null => {
        const k = r.op === "/" ? 1 / r.n : 1, out: Call[] = [...adopt];
        for (let i = 1; i <= r.n; i++) {
          const X = partXf(d, i * k);
          if (!X) return null;
          const xyz: number[] = [];
          for (const p of baseW) { const q = local(apply(X, p)); xyz.push(q.x, q.y, q.z); }
          out.push({ name: "mesh.movePoints", args: { guid: layer, points: [...rows], meters: xyz } }, { name: "mesh.duplicate", args: { guid: layer, ...tgtArgs } });
        }
        out.push({ name: "mesh.movePoints", args: { guid: layer, points: [...rows], meters: origLocal } });   // 原来的摆回原来的坐标
        return out;
      };
      /** 这一下按阵列交：先照量（打的或鼠标）跑一遍 solve 定下 done，再换成阵列的那一串。 */
      const arrayRun = (c: ToolCtx, calls: readonly Call[] | null): readonly Call[] | null => {
        if (!arr || !done || done.k === "slide") return calls;
        const out = arrayCalls(done, arr);
        if (!out) { c.hint(`${verb}：倍数要大于 0 才能复制成份`); return null; }
        c.hint(`${verb}${repeatSay(arr, "份")}（原来的留在原处，最后一份在选区里）`);
        return out;
      };
      return {
        ...(kind === "rotate" ? { ctrlSnap: { snapToGrid: true } } : {}),   // 按住 Ctrl 临时开吸附时取整也开：吸到元素、没吸到就 15° 一档（user 2026-12-03）
        ...g,
        frame(c, s) { arr = null; return g.frame(c, s); },
        typed(c, text, s) {
          const sp = splitTypedRepeat(text);
          if ("error" in sp) { arr = null; const r = g.frame(c, s); c.hint(sp.error); return r; }
          if (!sp.repeat) { arr = null; return g.typed!(c, text, s); }
          if (slideOn(c)) { arr = null; const r = sp.amount === null ? g.frame(c, s) : g.typed!(c, sp.amount, s); c.hint("沿边滑不认份数（*N、/N），照没打份数做"); return r; }
          arr = sp.repeat;
          return arrayRun(c, sp.amount === null ? g.frame(c, s) : g.typed!(c, sp.amount, s));
        },
        settled(c, cm) { return arr ? `${verb}了 ${what}${repeatSay(arr, "份")}` : g.settled?.(c, cm); },   // 没打份数 = 照原来的（移动 / 旋转 / 缩放本来不说）
        lastStepEdit(c) {
          const base = g.lastStepEdit!(c);
          if (!arr || !base || !done || done.k === "slide") return base;
          const r0 = arr, d0 = done, { repeat: _noRepeat, ...rest } = base;   // 打了份数的那一步不交「再做一次」
          void _noRepeat;
          return {
            ...rest,
            title: `${verb}（${r0.op === "/" ? "平分" : "重复"}复制）`,
            fields: [...base.fields, { key: "copies", def: { kind: "number", label: r0.op === "/" ? "份数（平分）" : "份数", def: r0.n, min: 1, max: 1000, step: 1, scope: "session", onBar: true } as OptionDef }],
            values: { ...base.values, copies: r0.n },
            changed(v) {
              const n = Math.round(Number(v.copies));
              if (!(n >= 1 && n <= 1000)) return null;
              const d: Done | null = d0.k === "move" ? { k: "move", d: { x: Number(v.x), y: Number(v.y), z: Number(v.z) } } : d0.k === "rotate" ? { ...d0, th: Number(v.angle) } : d0.k === "scale" ? { ...d0, f: Number(v.factor) } : null;
              if (!d || (d.k === "move" && ![d.d.x, d.d.y, d.d.z].every(Number.isFinite)) || (d.k === "rotate" && !Number.isFinite(d.th)) || (d.k === "scale" && !(d.f > 0))) return null;
              return arrayCalls(d, { op: r0.op, n });
            },
          };
        },
      };
}
export const MOVE_TOOL = makeTool("move"), ROTATE_TOOL = makeTool("rotate"), SCALE_TOOL = makeTool("scale");
