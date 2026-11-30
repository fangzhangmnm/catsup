// src/derived-data/geometry-bounds/index.ts —— 几何的外框 GeometryBounds：一份几何一份，在它自己的坐标里框住它交给显示的三角形和线（上岸表第 103 件）。
// created 2026-11-29 by Claude Opus 5.5。
// user 11-29：选中的部件「改成不涂选中色而是画外框吧」；做法选了「在摆放表那棵树上现走」（user：「丙，做」）。
// 这是什么：键 = 几何的 GUID；框 = 交给显示的三角形的位置和线段两头的位置取最小、最大。不是几何、什么都没画出来 = null。
//   只框它自己，不往部件下面走（谁摆着谁、摆在哪归摆放表和实例化物体的表；选中的标记在那棵树上走、拿这里的框乘矩阵）。
// 听谁：交给显示的三角形和线（哪几份动过）。那份几何不在文档里了 = 放掉它那一份。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 106 件）：多听一个输入——哪几份几何「有没有部件摆着」翻转了；刚刚没有部件摆了（孤儿几何）= 放掉（../orphans.ts，实验性做法）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DisplayGeometries } from "../display-geometry/index.ts";
import { releaseOrphans, type PlacementTurns } from "../orphans.ts";

/** 一个框（米，这份几何自己的坐标）。 */
export interface GeometryBox { readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] }

/** 框的八个角乘上 M（4×3 行优先，最后一列平移），第 i 个角的 x、y、z 各取 i 的一位（x 是最低位），交 24 个数。 */
export function boxCorners(b: GeometryBox, M: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? b.max[0] : b.min[0], y = i & 2 ? b.max[1] : b.min[1], z = i & 4 ? b.max[2] : b.min[2];
    out.push(M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]);
  }
  return out;
}

type Src = { readonly reader: AssetReader; readonly derived: DerivedDataList };

export class GeometryBounds extends DerivedData<Guid, GeometryBox | null> {
  readonly #display: DisplayGeometries;
  constructor(src: Src, display: DisplayGeometries, orphans: PlacementTurns) {
    super("GeometryBounds", src.derived);
    this.#display = display;
    this.listen(display, (keys, mark) => {
      if (keys === "all") { mark.all("rebuild"); return; }
      for (const g of keys) mark(g, src.reader.has(g) ? "rebuild" : "gone");
    });
    this.listen(orphans, releaseOrphans);   // 孤儿几何 = 放（上岸表第 106 件）
  }
  protected compute(g: Guid, read: DerivedDataRead): GeometryBox | null {
    const geo = read(this.#display, g);
    if (geo === null || typeof geo !== "object") return null;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const a of [geo.tris.attributes.position, geo.lines.attributes.a, geo.lines.attributes.b]) {
      const p = a?.array;
      if (p) for (let i = 0; i + 2 < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    }
    if (!(lo[0] <= hi[0])) return null;
    return Object.freeze({ min: Object.freeze([lo[0], lo[1], lo[2]] as [number, number, number]), max: Object.freeze([hi[0], hi[1], hi[2]] as [number, number, number]) });
  }
  protected photo(b: GeometryBox | null): Json { return b === null ? null : [...b.min, ...b.max]; }
}
