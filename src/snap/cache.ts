// src/snap/cache.ts —— 吸附和拾取留着的一份「能吸的样子」+ 屏幕索引（大刀第三十七刀；user 1.701「留一份算好的加屏幕索引，按blender的路走」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十七刀」。
// Blender 的路（总账 2.636）：查找用的数据挂在运行时、用之前看有没有、有效没有，没有才建；几何变了作废。这里：
//   · 样子按「哪样东西」留一份（同一样东西摆一万处也只有一份）；世界坐标、屏幕坐标不留在样子上（留在索引里，跟相机走）。
//   · 作废只靠账，取账的时候才翻；写的时候什么都不做。开账照显示那一层（src/workpiece-view/scene-source.ts）：工件的账一本（表 + JSON）、摆放的账一本。
//     一样东西的表、表的说明写过，或者它 JSON 整份换了、definition_type 写过 = 丢它那一份样子（snapShapeOf 只读这几样；根上只写 name、parts 不丢）；整个重算，不补行。
//     账上有任何东西（含摆放的账交来的边）= 世界重摆（walk 一趟，样子拿留着的）；摆出来和上一次一样的那几份摆放原样交回（同一个对象：索引靠它认没变的）。
//     摆放的账交 null（从头重算过）= 样子全丢、世界重摆。
// 「任何时候问到的 = 从头算的」，包括手势开着、写了还没发布：底层的账是写的那一刻就记的（lib/undo 的 openCursor：每一下写、取消倒回去、
//   回到记号、对调、打开文件放进来的都记），不等发布；所以每次 world() 先取账，开着的一步里写过的东西这一次就丢掉重切，读的是此刻的数据。
//   从头算的那一份（snapWorldOf 不给 shapeOf）读的也是此刻的数据：两边一样。常驻检查（test/snap-check.ts）每一下之后、手势开着时都比。
// 是肉身自己的缓存：不进文件、不进撤销，不登记成 document 上的表，不碰元婴的口。谁开谁关（close = 关两本账、放掉留着的）。
import type { AssetChanges, AssetCursor, AssetReader, AssetTouched, Guid } from "../../lib/asset-workpiece/index.ts";
import type { PlaceCursor } from "../../lib/expansion/index.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import { snapShapeOf, type SnapShape } from "./shape.ts";
import { snapWorldOf, type SnapPart, type SnapWorld } from "./world.ts";
import { buildScreenIndex, cameraStamp, indexBytes, type ScreenIndex } from "./screen-index.ts";

export interface SnapCache {
  /** 现在的世界。先取账（同步点）：几何变了的东西，丢掉它那一份样子；摆放、藏没藏、现在在哪一层变了就重摆；没变的原样交回（同一个对象）。 */
  world(root: Guid, activePath: readonly string[]): SnapWorld;
  /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
  index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  /** 留着的东西占多少字节（样子的数组 + 索引；粗算）。量用。 */
  bytes(): { shapes: number; index: number };
  close(): void;   // 关账
}

type Src = { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor; onChanges?(fn: (c: AssetChanges) => void): () => void };

/** 这一处写会不会改「能吸的样子」（snapShapeOf 读的：表、表的说明、JSON 的 definition_type）。
 *  JSON：整份换了（at 空、children 空）、根上写的孩子里有 definition_type、或者写在 definition_type 底下 = 会；根上只写别的孩子（name、parts……）= 不会。 */
function touchesShape(a: AssetTouched): boolean {
  if (a.tables.size || a.notes || a.blob) return true;
  return a.json.some((t) => t.at.length === 0 ? t.children === null || t.children.ids.includes(DEF_TYPE) : t.at[0] === DEF_TYPE);
}
const DEF_TYPE = "definition_type";
const samePath = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const sameMatrix = (a: Float64Array, b: Float64Array): boolean => { for (let i = 0; i < 12; i++) if (!Object.is(a[i], b[i])) return false; return true; };

export function openSnapCache(src: Src, places: { cursor(): PlaceCursor }): SnapCache {
  if (!src || typeof src.cursor !== "function") throw new Error("openSnapCache: src is the reader + cursor of the workpiece (the document)");
  if (!places || typeof places.cursor !== "function") throw new Error("openSnapCache: places is something with cursor() (PlaceChanges) on the same workpiece");
  const assets = src.cursor({ json: true, tables: true }), place = places.cursor();
  assets.take(); place.take();   // 开账：从现在起记；留着的东西从空开始
  const shapes = new Map<Guid, SnapShape | null>();
  let open = true, dirty = true;
  let last: { root: Guid; path: readonly string[]; world: SnapWorld } | null = null;
  let lastIndex: ScreenIndex | null = null;

  const sync = (): void => {
    const edges = place.take(), touched = assets.take();
    if (edges === null) { shapes.clear(); dirty = true; }
    else if (edges.length) dirty = true;
    if (touched) { dirty = true; for (const [g, a] of touched) if (touchesShape(a)) shapes.delete(g); }
  };
  const shapeOf = (g: Guid): SnapShape | null => {
    let s = shapes.get(g);
    if (s === undefined && !shapes.has(g)) shapes.set(g, (s = snapShapeOf(src.reader, g)));
    return s ?? null;
  };

  return {
    world(root, activePath) {
      if (!open) throw new Error("SnapCache: closed");
      sync();
      if (!dirty && last && last.root === root && samePath(last.path, activePath)) return last.world;
      const fresh = snapWorldOf(src.reader, root, activePath, shapeOf);
      // 没变的摆放原样交回（同一个 SnapPart）：路径、样子、矩阵、层级档、锁都一样
      const prev = new Map<string, SnapPart>();
      if (last) for (const p of last.world.parts) prev.set(p.path.join("/"), p);
      const parts = fresh.parts.map((p) => {
        const o = prev.get(p.path.join("/"));
        return o && o.shape === p.shape && o.tier === p.tier && o.locked === p.locked && samePath(o.path, p.path) && sameMatrix(o.matrix, p.matrix) ? o : p;
      });
      const world: SnapWorld = { parts, frame: fresh.frame };
      // 留着的样子只留这个世界用到的（别的东西的样子放掉：不随看过的东西涨）
      const used = new Set(parts.map((p) => p.shape.asset));
      for (const g of [...shapes.keys()]) if (!used.has(g)) shapes.delete(g);
      last = { root, path: [...activePath], world };
      dirty = false;
      return world;
    },
    index(world, pf, vp) {
      if (!open) throw new Error("SnapCache: closed");
      if (!pf.project) return null;
      if (lastIndex && lastIndex.world === world && lastIndex.stamp === cameraStamp(pf, vp)) return lastIndex;
      return (lastIndex = buildScreenIndex(world, pf, vp, lastIndex));
    },
    bytes() {
      let s = 0;
      for (const sh of shapes.values()) if (sh) s += sh.points.position.byteLength + sh.points.row.byteLength + sh.segments.ends.byteLength + sh.segments.row.byteLength
        + sh.faces.loopStart.byteLength + sh.faces.loop.byteLength + sh.faces.plane.byteLength + sh.faces.planar.byteLength + sh.faces.row.byteLength
        + sh.tris.corners.byteLength + sh.tris.face.byteLength;
      return { shapes: s, index: lastIndex ? indexBytes(lastIndex) : 0 };
    },
    close() { open = false; assets.close(); place.close(); shapes.clear(); last = null; lastIndex = null; },
  };
}
