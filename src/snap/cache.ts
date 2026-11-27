// src/snap/cache.ts —— 吸附和拾取留着的一份「能吸的样子」+ 屏幕索引（大刀第三十七刀；user 1.701「留一份算好的加屏幕索引，按blender的路走」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十七刀」。
// Blender 的路（总账 2.636）：查找用的数据挂在运行时、用之前看有没有、有效没有，没有才建；几何变了作废。这里：
//   · 样子按「哪样东西」留一份（同一样东西摆一万处也只有一份）；世界坐标、屏幕坐标不留在样子上（留在索引里，跟相机走）。
//   · 样子照戳认（小刀「留着的数据照戳认」，edited 2026-11-26 by Claude Opus 5.5；lib/derived 的 KeepByStamp）：每样东西的样子记着切的时候它的戳（_etag）。
//     问的时候：这样东西在开着的这一步里算改过的地方写过（工件读的面上的 modifiedInStep）= 现切、不留，留着的那份不动；
//     没写过、戳和留的时候一样 = 用留着的；戳不一样、没留过 = 切、留下；戳是 null = 现切、不留。一次摆世界里同一样东西只切一次。
//     凭的是工件的承诺：没写过 = 算改过的地方就是戳说的那一份；snapShapeOf 只读算改过的地方（表、表的说明、JSON；不读选中那几列）。
//     所以拖动时每一帧倒回记号（写的又退掉了）、撤销、重做回到切过的那一份，都不再重切。
//   · 世界重摆还是靠账，取账的时候才翻；写的时候什么都不做。开账照显示那一层（src/workpiece-view/scene-source.ts）：工件的账一本（表 + JSON）、摆放的账一本。
//     账上有任何东西（含摆放的账交来的边，交 null = 从头重算过）= 世界重摆（walk 一趟，样子照上面认）；摆出来和上一次一样的那几份摆放原样交回（同一个对象：索引靠它认没变的）。
// 「任何时候问到的 = 从头算的」，包括手势开着、写了还没发布：这一步里写过的东西每次现切，读的是此刻的数据；没写过的，留着的那份就是戳说的、也就是此刻的。
//   从头算的那一份（snapWorldOf 不给 shapeOf）读的也是此刻的数据：两边一样。常驻检查（test/snap-check.ts）每一下之后、手势开着时都比。
// 是肉身自己的缓存：不进文件、不进撤销，不碰元婴的口。谁开谁关（close = 关两本账）。
// 大刀第四十三刀（edited 2026-11-26 by Claude Opus 5.5）：样子进 document 的名单（derived.addPerAsset「SnapShape」）——每样东西一份，属于 document，
//   一份 document 只开一次（openSnapShapes，谁搭页面 / 测试谁开），传给每个吸附缓存；缓存只用、不开、不关、不放（forgetExcept 不叫：一个缓存不知道别的缓存在用什么）。
//   所以留着的样子随问过的东西涨，东西删了那一份也还在，只有历史作废整份重来（名单的 rebuildAll）时清（统筹 11-26 定，欠账：什么时候放掉，大场景时定）。
//   算样子拿到的是窄的读法：只读得到这一样东西里算改过的地方（选中那几列读了当场抛）。
import type { AssetChanges, AssetCursor, AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import type { PlaceCursor } from "../../lib/expansion/index.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import { snapShapeOf, type SnapShape } from "./shape.ts";
import type { CutResult } from "../workpiece-view/display-geometry.ts";
import { snapWorldOf, type SnapPart, type SnapWorld } from "./world.ts";
import { buildScreenIndex, cameraStamp, indexPhoto, type ScreenIndex } from "./screen-index.ts";

export interface SnapCache {
  /** 现在的世界。先取账（同步点）：几何变了的东西，丢掉它那一份样子；摆放、藏没藏、现在在哪一层变了就重摆；没变的原样交回（同一个对象）。 */
  world(root: Guid, activePath: readonly string[]): SnapWorld;
  /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
  index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  close(): void;   // 关账
}

/** 一份 document 上照戳留着的能吸的样子（名单上叫 SnapShape）。形状照 document 的 derived.addPerAsset 交回的那一个写（新的线里别处不许 import lib/document）。 */
export interface SnapShapes { get(guid: Guid): SnapShape | null; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void }
type AddPerAsset = <V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void };
/** 样子拍成普通 JSON（名单拍照用）：数组照原样一个一个数。 */
function shapePhoto(s: SnapShape | null): Json {
  if (!s) return null;
  const a = (x: ArrayLike<number>): number[] => Array.from(x);
  return { asset: s.asset, coplanarTol: s.coplanarTol,
    points: { count: s.points.count, position: a(s.points.position), row: a(s.points.row) },
    segments: { count: s.segments.count, ends: a(s.segments.ends), row: a(s.segments.row) },
    faces: { count: s.faces.count, loopStart: a(s.faces.loopStart), loop: a(s.faces.loop), plane: a(s.faces.plane), planar: a(s.faces.planar), row: a(s.faces.row) },
    tris: { count: s.tris.count, corners: a(s.tris.corners), face: a(s.tris.face) } };
}
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。
 *  cuts = 同一份 document 的切好的网格（src/workpiece-view/mesh-cuts.ts openMeshCuts；大刀第四十四刀）：算样子时读它那一份，只问同一样东西（同一个戳），不自己切。 */
export function openSnapShapes(doc: { readonly derived: { readonly addPerAsset: AddPerAsset } }, cuts: { get(guid: Guid): CutResult | null }): SnapShapes {
  if (!cuts || typeof cuts.get !== "function") throw new Error("openSnapShapes: cuts is openMeshCuts(doc) of the same document");
  return doc.derived.addPerAsset<SnapShape | null>("SnapShape", { compute: (r, g) => snapShapeOf(r, g, cuts.get(g)), photo: shapePhoto, loadBearing: false });
}

/** 名单上的一行（形状照 lib/derived 的 Listed 写）。 */
interface ListedRow { rebuild(): void; readonly fault: null; readonly loadBearing: boolean; snapshot(): Json; scratch(): Json }
type Src = { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor; onChanges?(fn: (c: AssetChanges) => void): () => void;
  /** 同一份 document 的名单：世界、屏幕索引各登一行（大刀第四十三刀）。 */
  readonly derived: { add(name: string, listed: ListedRow): () => void } };

/** 一份吸附世界逐栏拍成普通 JSON（路径、样子的每一列、矩阵、层级档、锁、帧）：名单拍照用（大刀第四十三刀从 test/snap-check.ts 的 snapWorldLook 搬来）。 */
export function worldPhoto(w: SnapWorld): Json {
  const A = (a: ArrayLike<number>): number[] => Array.from(a);
  return JSON.parse(JSON.stringify({ frame: w.frame, parts: w.parts.map((p) => {
    const s = p.shape;
    return { path: p.path, tier: p.tier, locked: p.locked, matrix: A(p.matrix), asset: s.asset, tol: s.coplanarTol,
      points: [s.points.count, A(s.points.position), A(s.points.row)], segments: [s.segments.count, A(s.segments.ends), A(s.segments.row)],
      faces: [s.faces.count, A(s.faces.loopStart), A(s.faces.loop), A(s.faces.plane), A(s.faces.planar), A(s.faces.row)],
      tris: [s.tris.count, A(s.tris.corners), A(s.tris.face)] };
  }) }));
}

const samePath = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const sameMatrix = (a: Float64Array, b: Float64Array): boolean => { for (let i = 0; i < 12; i++) if (!Object.is(a[i], b[i])) return false; return true; };

/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World、<name>ScreenIndex 两行（不承重）。 */
export function openSnapCache(src: Src, places: { cursor(): PlaceCursor }, shapes: SnapShapes, name: string): SnapCache {
  if (!src || typeof src.cursor !== "function") throw new Error("openSnapCache: src is the reader + cursor of the workpiece (the document)");
  if (!places || typeof places.cursor !== "function") throw new Error("openSnapCache: places is something with cursor() (PlaceChanges) on the same workpiece");
  if (!shapes || typeof shapes.get !== "function") throw new Error("openSnapCache: shapes is openSnapShapes(doc) of the same document");
  if (typeof name !== "string" || !name) throw new Error("openSnapCache: name is this view's name on the derived list (e.g. \"Snap\")");
  if (!src.derived || typeof src.derived.add !== "function") throw new Error("openSnapCache: src is the document (it has derived.add)");
  const assets = src.cursor({ json: true, tables: true }), place = places.cursor();
  assets.take(); place.take();   // 开账：从现在起记
  let open = true, dirty = true;
  let last: { root: Guid; path: readonly string[]; world: SnapWorld } | null = null;
  let lastIndex: ScreenIndex | null = null;
  let lastCam: { pf: PointerFrame; vp: Viewport } | null = null;   // 上一次问索引的那台相机（名单拍照用）

  const sync = (): void => {
    const edges = place.take(), touched = assets.take();
    if (edges === null || edges.length || touched) dirty = true;
  };
  const cache: SnapCache = {
    world(root, activePath) {
      if (!open) throw new Error("SnapCache: closed");
      sync();
      if (!dirty && last && last.root === root && samePath(last.path, activePath)) return last.world;
      // 一次摆世界里同一样东西只问一次（摆一万处也只切一次，哪怕这一步里写过它）
      const walk = new Map<Guid, SnapShape | null>();
      const shapeOf = (g: Guid): SnapShape | null => {
        if (walk.has(g)) return walk.get(g)!;
        const s = shapes.get(g);
        walk.set(g, s);
        return s;
      };
      const fresh = snapWorldOf(src.reader, root, activePath, shapeOf);
      // 没变的摆放原样交回（同一个 SnapPart）：路径、样子、矩阵、层级档、锁都一样
      const prev = new Map<string, SnapPart>();
      if (last) for (const p of last.world.parts) prev.set(p.path.join("/"), p);
      const parts = fresh.parts.map((p) => {
        const o = prev.get(p.path.join("/"));
        return o && o.shape === p.shape && o.tier === p.tier && o.locked === p.locked && samePath(o.path, p.path) && sameMatrix(o.matrix, p.matrix) ? o : p;
      });
      const world: SnapWorld = { parts, frame: fresh.frame };
      last = { root, path: [...activePath], world };
      dirty = false;
      return world;
    },
    index(world, pf, vp) {
      if (!open) throw new Error("SnapCache: closed");
      if (!pf.project) return null;
      lastCam = { pf, vp };
      if (lastIndex && lastIndex.world === world && lastIndex.stamp === cameraStamp(pf, vp)) return lastIndex;
      return (lastIndex = buildScreenIndex(world, pf, vp, lastIndex));
    },
    close() { open = false; offWorld(); offIndex(); assets.close(); place.close(); last = null; lastIndex = null; lastCam = null; },
  };
  // 名单两行：留着的 = 现在问交回的那一份（先取账）；从头算的 = 不用留着的样子、从头摆（同一个根、同一层）／同一台相机从头建。rebuild = 标成要重做。
  const offWorld = src.derived.add(`${name}World`, {
    fault: null, loadBearing: false,
    rebuild() { dirty = true; },
    snapshot() { return last ? worldPhoto(cache.world(last.root, last.path)) : null; },
    scratch() { return last ? worldPhoto(snapWorldOf(src.reader, last.root, last.path)) : null; },
  });
  const offIndex = src.derived.add(`${name}ScreenIndex`, {
    fault: null, loadBearing: false,
    rebuild() { lastIndex = null; },
    snapshot() { return last && lastCam ? indexPhoto(cache.index(cache.world(last.root, last.path), lastCam.pf, lastCam.vp)) as Json : null; },
    scratch() { return last && lastCam ? indexPhoto(buildScreenIndex(snapWorldOf(src.reader, last.root, last.path), lastCam.pf, lastCam.vp, null)) as Json : null; },
  });
  return cache;
}
