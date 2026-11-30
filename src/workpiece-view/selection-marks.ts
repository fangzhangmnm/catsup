// src/workpiece-view/selection-marks.ts —— 选区照数据算成标记（大刀第三十五刀第 4 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十三刀）：标记认摆放的 id（上游的实例 id），不认第几个。
// 每次发布之后现算，不留。读数据的那一半在 src/systems/select（selectionView：哪些部件整个标、这一层的路、这一层三张表里选着的行）；
//   这里只拿路径和行号对上摆放：出自己文件夹不 import 任何东西（显示那一头只许五个出口）。
//   这一层自己的图元只标在 layerPath 对着的那一份摆放上：面、边 = 第三十三刀的高亮槽，rows = 选着的行；点没有槽可画 = 交回「哪份摆放、哪几行」，调的人自己画。
//   parts 里每一条路下面的每一份摆放整个标（面整份 faceSelected）。路径断了 = 不标。
import type { AssetSceneSource } from "./scene-source.ts";

/** 读出来的选区（src/systems/select selectionView 交的就是这个样子）。 */
export interface SelectionInput {
  readonly parts: readonly (readonly string[])[];
  readonly layerPath: readonly string[];
  readonly face: readonly number[];
  readonly edge: readonly number[];
  readonly point: readonly number[];
}
/** 和引擎的 Mark 同形（pool = 那份几何的 GUID）：这里不引引擎的接口文件。 */
export interface SelectionMark { readonly pool: string; readonly id: number; readonly domain: "face" | "edge"; readonly rows?: readonly number[]; readonly material: "faceSelected" | "edgeSelected" }
export interface SelectionMarks {
  readonly marks: readonly SelectionMark[];
  readonly points: readonly { readonly pool: string; readonly id: number; readonly rows: readonly number[] }[];
}

export function selectionMarks(source: AssetSceneSource, sel: SelectionInput | null): SelectionMarks {
  const marks: SelectionMark[] = [], points: { pool: string; id: number; rows: readonly number[] }[] = [];
  if (!sel) return { marks, points };
  for (const pl of source.placementsUnder(sel.parts)) marks.push({ pool: pl.pool, id: pl.id, domain: "face", material: "faceSelected" });
  const pl = sel.face.length || sel.edge.length || sel.point.length ? source.placementOf(sel.layerPath) : null;
  if (pl) {
    if (sel.face.length) marks.push({ pool: pl.pool, id: pl.id, domain: "face", rows: sel.face, material: "faceSelected" });
    if (sel.edge.length) marks.push({ pool: pl.pool, id: pl.id, domain: "edge", rows: sel.edge, material: "edgeSelected" });
    if (sel.point.length) points.push({ pool: pl.pool, id: pl.id, rows: sel.point });
  }
  return { marks, points };
}

// ───── 交给引擎的那一份（大刀第五十四刀第 4 条，统筹 11-27：从 boot 搬来）
// edited 2026-11-27 by Claude Opus 5.5（Catsup小弟，大刀第五十四刀第 4 条）：HeldSelectionMarks——文档写过才现算（照旧先取账再算），名单上一行。

type J = null | boolean | number | string | readonly J[] | { readonly [k: string]: J };
/** 照 document 的形状写（新的线里别处不许 import src/document-model/document）：开一本账的口 + 名单。 */
interface MarksDoc {
  subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): { take(): unknown; close(): void };
  onBroken(fn: () => void): () => void;
}
function marksJson(ms: readonly SelectionMark[]): J { return ms.map((m) => [m.pool, m.id, m.domain, m.material, m.rows ? [...m.rows] : null]); }

/** 选中的标记：交给引擎的那一份留在这里。read = 现在的选区（boot 递进来：src/systems/select 的 selectionView；这一层不认识选区住在哪）。
 *  文档写过（自己那本账交了东西）才现算；没写过 = 照旧那一份。对照（name）：snapshot = 先补账、交留着的；scratch = 照现在的选区和表从头算。
 *  上岸表第 93 件（edited 2026-11-29 by Claude Fable 5.2；user：三种不是 DerivedData 的老行「用甲，保持旧行为就行」）：它不是 DerivedData，名单不收，所以不再上名单——
 *  历史作废时重新算，改成听 document 现成的 onBroken；两张照片由拿着这个对象的人自己比（乱走的测试在比；文档的开发检查暂时不比它）。上岸表第 103 件它接基类之后再回名单。 */
export class HeldSelectionMarks {
  readonly #source: AssetSceneSource;
  readonly #read: () => SelectionInput | null;
  readonly #cur: { take(): unknown; close(): void };
  /** 上游的账（摆放那一半）：交 null = 摆放的 id 全部换过（实例化物体的表从头来过），留着的标记里的 id 作废，要重算。
   *  上岸表第 94 件（2026-11-29 Claude Fable 5.2）：公共乱走里随机把派生数据全扔掉查出来的——以前只在文档写过、历史作废时重算，靠的是「实例化物体的表一直在」。
   *  过渡：上岸表第 103 件它接上派生数据的基类、听摆放表之后，这一本账连同 onBroken 那一句一起拿掉。 */
  readonly #scene: { take(): unknown; close(): void };
  readonly #unlist: () => void;
  /** 对照用的名字。 */
  readonly name: string;
  #marks: readonly SelectionMark[] = [];
  #written = false;
  constructor(doc: MarksDoc, source: AssetSceneSource, read: () => SelectionInput | null, name: string) {
    if (!doc || typeof doc.subscribeChanges !== "function" || typeof doc.onBroken !== "function") throw new Error("HeldSelectionMarks: doc has subscribeChanges() and onBroken()");
    if (typeof read !== "function") throw new Error("HeldSelectionMarks: read is a function giving the current selection");
    this.#source = source; this.#read = read;
    this.#cur = doc.subscribeChanges({ json: true, tables: true });
    this.#scene = source.cursor(); this.#scene.take();
    this.#recount();
    this.name = name;
    this.#unlist = doc.onBroken(() => this.#recount());
  }
  /** 交给引擎的那一份（不补账；先叫 sync）。 */
  get marks(): readonly SelectionMark[] { return this.#marks; }
  /** 补账：文档写过就现算。交回从上一次 sync 到现在文档有没有写过（名单对拍时先补过的也算进来）。 */
  sync(): boolean { this.#catchUp(); const w = this.#written; this.#written = false; return w; }
  /** 留着的那一份的照片（先补账）。 */
  snapshot(): J { this.#catchUp(); return marksJson(this.#marks); }
  /** 照现在的选区和表从头算的照片。 */
  scratch(): J { return marksJson(selectionMarks(this.#source, this.#read()).marks); }
  /** 账关掉、不再听历史作废。 */
  dispose(): void { this.#cur.close(); this.#scene.close(); this.#unlist(); }
  #catchUp(): void {
    const wrote = !!this.#cur.take(), renumbered = this.#scene.take() === null;   // 两本都取（不短路）
    if (wrote || renumbered) { this.#written = true; this.#recount(); }
  }
  #recount(): void { this.#marks = selectionMarks(this.#source, this.#read()).marks; }
}
