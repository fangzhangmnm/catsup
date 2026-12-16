// src/derived-data/selection-marks/index.ts —— 选中的标记 SelectionMarks：把选区翻成渲染引擎要画的东西（上岸表第 103 件）。
// created 2026-11-29 by Claude Opus 5.5。替掉 src/workpiece-view/selection-marks.ts（2026-11-26 大刀第三十五刀起 Claude Opus 5.5 写的 selectionMarks / HeldSelectionMarks）。
// user 11-29：「改成不涂选中色而是画外框吧」「然后你说的那些过渡的账可以拿掉，反正能精简的都精简」。
// 产出两半：
//   · boxes：选中的每个部件一个外框，八个角（世界坐标，24 个数，角的先后见 ../geometry-bounds 的 boxCorners）。
//     框 = 在摆放表那棵树上从这份摆放往下走，画着的每一份几何自己的框（../geometry-bounds）换到这份摆放自己的坐标里取并集，再乘回世界（user 11-29 选的做法丙）。
//     走的是 occurrence 的表的孩子：绕回来的行下面没有孩子，所以一步还开着、数据里暂时有圈的时候也走得完，这里不另防。不画的行连同下面都不走（藏着、层的眼睛关着、找不到）。
//     框住的是看得见的那部分。这份摆放自己不画、路径断了、下面什么都没画出来 = 不框。条数 = 选中的部件数；算一次的代价随选中的部件下面画着的行数。
//     这份摆放的矩阵不可逆（某个缩放是 0）= 框在世界的坐标里取。
//   · marks：「现在在哪一层」那份摆放上选着的面、边（行号）。画成什么样归画风的函数（src/look/ux/），经 src/look/edit-overlay.ts 交。
//     点：选着的点打一条「那几行的点」。
//     Active Selection（UX 表第 39 件，2026-12-02）：选着的行里 Active Selection 那一个单独一条，槽是 faceActive / edgeActive / pointActive（颜色归画风，preset/colors.ts）。全部的点不再是标记（上岸表第 110 件，edited 2026-11-29 by Claude Opus 5.5；user「只有selected才用编辑标记」）。
//   · editingLayer：「现在在哪一层」那份摆放（画着的；只这一份，不含它的孩子）= 正在编辑的那一层，交给渲染引擎（FrameInput.editing），
//     那一层的点和软边淡线由画风画（user 11-29「画风能识别在编辑的那一层（不包括它的孩子）」）。
//   · 打开的组件（2026-12-07，Claude Opus 5.5；user：「打开的组件画一个灰色虚线框；组件外面的东西变淡。这个也做，尤其是第二条」，照 SketchUp）：
//     不在最外面一层时，「现在在哪一层」那份摆放和它下面的不动，别的画着的摆放列在 outside 里（变淡；2026-12-16 之前是每份两条标记 faceDim、edgeDim）；
//     layerBox = 那份摆放的外框（和选中的部件同一个算法），画风画成灰色的八个角。在最外面一层 = 不淡、没有框。修改锁新程序里还没接（上岸表第 134 件），接上之后锁着的不算正在编辑。
//   · X 光不在这里（2026-12-15，Claude Fable 5.2 验收画风工单第 3 刀之后改的）：被挡住的边画不画是一帧一个布尔值，总接线照视图那一格直接交给渲染引擎（FrameInput.hiddenEdges）。
// 一个根一份，整份只有一份。听谁：① 选区（壳更新的参数 selection：壳拿选的系统读出来的选区 set 进来，这一层不认识选区住在哪）；② 这个根的摆放表；③ 几何的外框。
//   哪一样动了都整份重算。
import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { OccurrenceId, Occurrences } from "../../document-model/expansion/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import { DRAWN, placementsOf, type Placements } from "../placements/index.ts";
import { boxCorners, type GeometryBounds } from "../geometry-bounds/index.ts";
import { geometryBoundsOf } from "../of-document.ts";

/** 选区（选的系统 selectionView 交的那个样子里用到的几样）。 */
export interface SelectionInput {
  readonly parts: readonly (readonly string[])[];
  readonly layerPath: readonly string[];
  readonly face: readonly number[];
  readonly edge: readonly number[];
  readonly point: readonly number[];
  /** Active Selection（那份几何内置的表 active 指着的那一个；没有 = null）。UX 表第 39 件。 */
  readonly active: { readonly domain: "point" | "edge" | "face"; readonly row: number } | null;
}
/** 选着的几行（pool = 那份几何的 GUID，id = 摆放表那一行）。 */
export interface SelectionMark { readonly pool: string; readonly id: number; readonly domain: "face" | "edge" | "point"; readonly rows: readonly number[]; readonly material: "faceSelected" | "edgeSelected" | "pointSelected" | "faceActive" | "edgeActive" | "pointActive" }
/** 正在编辑的那一层：哪一份几何（pool = GUID）的哪一个摆放（id = 摆放表那一行）。 */
export interface EditingLayer { readonly pool: string; readonly id: number }
export interface SelectionMarksValue { readonly boxes: readonly (readonly number[])[]; readonly marks: readonly SelectionMark[]; readonly editingLayer: EditingLayer | null; readonly layerBox: readonly number[] | null; /** 打开着一个组件时，它外面画着的每一份摆放（不含它自己和它下面的）；在最外面一层 = 空。 */ readonly outside: readonly EditingLayer[] }

const ONE = "all";
const EMPTY: SelectionMarksValue = Object.freeze({ boxes: Object.freeze([]), marks: Object.freeze([]), editingLayer: null, layerBox: null, outside: Object.freeze([]) });
const I34 = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);
/** A × B（都是 4×3 行优先，最后一列平移）。 */
function mul34(A: ArrayLike<number>, B: ArrayLike<number>): Float64Array {
  const o = new Float64Array(12);
  for (let i = 0; i < 12; i += 4) for (let j = 0; j < 4; j++) o[i + j] = A[i] * B[j] + A[i + 1] * B[4 + j] + A[i + 2] * B[8 + j] + (j === 3 ? A[i + 3] : 0);
  return o;
}
/** 4×3 的逆；不可逆 = null。 */
function inv34(M: ArrayLike<number>): Float64Array | null {
  const [a, b, c, tx, d, e, f, ty, g, h, k, tz] = Array.from(M);
  const A = e * k - f * h, B = f * g - d * k, C = d * h - e * g, det = a * A + b * B + c * C;
  if (det === 0 || !Number.isFinite(det)) return null;
  const r = [A, c * h - b * k, b * f - c * e, B, a * k - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / det);
  return Float64Array.of(r[0], r[1], r[2], -(r[0] * tx + r[1] * ty + r[2] * tz), r[3], r[4], r[5], -(r[3] * tx + r[4] * ty + r[5] * tz), r[6], r[7], r[8], -(r[6] * tx + r[7] * ty + r[8] * tz));
}
const sameList = (a: readonly (string | number)[], b: readonly (string | number)[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
/** 两份选区一样不一样（壳每次 set，一样的不算动）。 */
function sameSelection(a: SelectionInput | null, b: SelectionInput | null): boolean {
  if (a === null || b === null) return a === b;
  return a.active?.domain === b.active?.domain && a.active?.row === b.active?.row && sameList(a.layerPath, b.layerPath) && sameList(a.face, b.face) && sameList(a.edge, b.edge) && sameList(a.point, b.point) && a.parts.length === b.parts.length && a.parts.every((p, i) => sameList(p, b.parts[i]));
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList & { get(name: string): unknown }; occurrences(root: Guid): Occurrences };

export class SelectionMarks extends DerivedData<typeof ONE, SelectionMarksValue> {
  /** 选区（壳 set；不 set = 没有选区）。 */
  readonly selection = new DerivedDataInputParameter<SelectionInput | null>(null, sameSelection);
  readonly #pl: Placements;
  readonly #bounds: GeometryBounds;
  constructor(src: Src, root: Guid) {
    super(`SelectionMarks:${root}`, src.derived);
    this.#pl = placementsOf(src, root);
    this.#bounds = geometryBoundsOf(src);
    this.listen(this.selection, (_c, mark) => mark(ONE, "rebuild"));
    this.listen(this.#pl, (_c, mark) => mark(ONE, "rebuild"));
    this.listen(this.#bounds, (_c, mark) => mark(ONE, "rebuild"));
  }
  /** 现在要画的。拿到就用，不留着。 */
  current(): SelectionMarksValue { return this.get(ONE); }

  protected compute(_key: typeof ONE, read: DerivedDataRead): SelectionMarksValue {
    const sel = this.selection.value;
    if (!sel) return EMPTY;
    const pl = this.#pl, t = pl.table;
    const drawn = (path: readonly string[]): OccurrenceId | undefined => { const id = t.occurrence(path); return id !== undefined && pl.mask(id) & DRAWN ? id : undefined; };
    const boxes: number[][] = [], marks: SelectionMark[] = [];
    const boxOf = (top: OccurrenceId): number[] | null => {
      const M = t.matrix(top), back = inv34(M), frame = back ? M : I34, toFrame = back ?? I34;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], stack: OccurrenceId[] = [top];
      while (stack.length) {
        const r = stack.pop()!;
        if (!(pl.mask(r) & DRAWN)) continue;
        const b = read(this.#bounds, t.asset(r));
        if (b) { const c = boxCorners(b, mul34(toFrame, t.matrix(r))); for (let i = 0; i < 24; i += 3) for (let k = 0; k < 3; k++) { const v = c[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
        for (const k of t.children(r)) stack.push(k);
      }
      return lo[0] <= hi[0] ? Array.from(boxCorners({ min: [lo[0], lo[1], lo[2]], max: [hi[0], hi[1], hi[2]] }, frame)) : null;
    };
    for (const path of sel.parts) {
      const top = drawn(path), b = top === undefined ? null : boxOf(top);
      if (b) boxes.push(b);
    }
    const id = drawn(sel.layerPath);
    // 打开的组件：外面画着的摆放都变淡（整个摆放一条，outside），这份摆放和它下面的不动
    const open = sel.layerPath.length ? t.occurrence(sel.layerPath) : undefined;
    let layerBox: number[] | null = null;
    const outside: EditingLayer[] = [];
    if (open !== undefined) {
      if (id !== undefined) layerBox = boxOf(id);
      const stack: OccurrenceId[] = [t.root];
      while (stack.length) {
        const r = stack.pop()!;
        if (r === open) continue;
        if (pl.mask(r) & DRAWN) outside.push({ pool: t.asset(r), id: r });
        for (const k of t.children(r)) stack.push(k);
      }
    }
    let editingLayer: EditingLayer | null = null;
    if (id !== undefined) {
      const pool = t.asset(id);
      editingLayer = { pool, id };
      // Active Selection 那一个从选中的行里拿出来，单独打一条（UX 表第 39 件）：一行只在一条标记里，渲染引擎不用管谁盖谁。
      const act = sel.active;
      for (const d of ["face", "edge", "point"] as const) {
        const all = sel[d], a = act && act.domain === d && all.includes(act.row) ? act.row : null;
        const rows = a === null ? all : all.filter((r) => r !== a);
        if (rows.length) marks.push({ pool, id, domain: d, rows, material: `${d}Selected` });
        if (a !== null) marks.push({ pool, id, domain: d, rows: [a], material: `${d}Active` });
      }
    }
    return { boxes, marks, editingLayer, layerBox, outside };
  }
  protected photo(v: SelectionMarksValue): Json { return { boxes: v.boxes.map((b) => [...b]), marks: v.marks.map((m) => [m.pool, m.id, m.domain, m.material, [...m.rows]]), editingLayer: v.editingLayer ? [v.editingLayer.pool, v.editingLayer.id] : null, layerBox: v.layerBox ? [...v.layerBox] : null, outside: v.outside.map((o) => [o.pool, o.id]) }; }
}

const OPEN = new WeakMap<object, Map<Guid, SelectionMarks>>();
/** 这份文档里这个根的选中的标记：第一次问才开，同一个根只有一份，跟文档同寿命（照摆放表 placementsOf 的样子）。名单上叫 SelectionMarks:<根>。 */
export function selectionMarksOf(src: Src, root: Guid): SelectionMarks {
  if (!src || !src.derived) throw new Error("selectionMarksOf: src is the document (reader, subscribeChanges, derived, instances)");
  let m = OPEN.get(src.derived);
  if (!m) OPEN.set(src.derived, (m = new Map()));
  let s = m.get(root);
  if (!s) m.set(root, (s = new SelectionMarks(src, root)));
  return s;
}
