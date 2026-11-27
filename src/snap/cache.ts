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
//   一份 document 只开一次（openSnapShapes，谁搭页面 / 测试谁开），传给每个吸附缓存；缓存只用、不开、不关、不放（一个缓存不知道别的缓存在用什么）。
//   所以留着的样子随问过的东西涨，东西删了那一份也还在，只有历史作废整份重来（名单的 rebuildAll）时清（统筹 11-26 定，欠账：什么时候放掉，大场景时定）。
//   算样子拿到的是窄的读法：只读得到这一样东西里算改过的地方（选中那几列读了当场抛）。
import type { AssetChanges, AssetCursor, AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import type { InstanceCursor, InstancedObjects, PlaceCursor } from "../../lib/expansion/index.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import type { SnapShape } from "./shape.ts";
import { snapWorldFromScratch, snapWorldOf, type SnapPart, type SnapWorld } from "./world.ts";
import { buildScreenIndex, cameraStamp, indexPhoto, type ScreenIndex } from "./screen-index.ts";

export interface SnapCache {
  /** 现在的世界。先取账（同步点）：几何变了的东西，丢掉它那一份样子；摆放、藏没藏、现在在哪一层变了就重摆；没变的原样交回（同一个对象）。 */
  world(root: Guid, activePath: readonly string[]): SnapWorld;
  /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
  index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  close(): void;   // 关账
}

/** 一份 document 上照戳留着的能吸的样子（名单上叫 SnapShape）。形状照 document 的 derived.addPerAsset 交回的那一个写（新的线里别处不许 import lib/document）。 */
export interface SnapShapes {
  get(guid: Guid): SnapShape | null; close(): void;
  /** 现切一份、不留（从头算的那一份用；大刀第四十七刀：怎么切归登记它的模块，吸附不认识）。 */
  fresh(guid: Guid): SnapShape | null;
}

/** 名单上的一行（形状照 lib/derived 的 Listed 写）。 */
interface ListedRow { rebuild(): void; readonly fault: null; readonly loadBearing: boolean; snapshot(): Json; scratch(): Json }
type Src = { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor; onChanges?(fn: (c: AssetChanges) => void): () => void;
  /** 同一份 document 的名单：世界、屏幕索引各登一行（大刀第四十三刀）。 */
  readonly derived: { add(name: string, listed: ListedRow): () => void; get(name: string): unknown };
  /** 这个根的实例化物体的表（第五十二刀；document.instances）。 */
  instances(root: Guid): InstancedObjects };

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
export function openSnapCache(src: Src, places: { cursor(): PlaceCursor }, name: string): SnapCache {
  if (!src || typeof src.cursor !== "function") throw new Error("openSnapCache: src is the reader + cursor of the workpiece (the document)");
  if (!places || typeof places.cursor !== "function") throw new Error("openSnapCache: places is something with cursor() (PlaceChanges) on the same workpiece");
  if (typeof name !== "string" || !name) throw new Error("openSnapCache: name is this view's name on the derived list (e.g. \"Snap\")");
  if (!src.derived || typeof src.derived.add !== "function" || typeof src.derived.get !== "function") throw new Error("openSnapCache: src is the document (it has derived.add and derived.get)");
  // 大刀第四十七刀：能吸的样子照名字拿（登记形状的模块在它的注册单里交的），吸附不认识是谁交的
  const shapes = src.derived.get("SnapShapes") as SnapShapes;
  if (!shapes || typeof shapes.get !== "function" || typeof shapes.fresh !== "function") throw new Error("openSnapCache: the document's derived SnapShapes is not snap shapes (get, fresh, close)");
  const assets = src.cursor({ json: true, tables: true }), place = places.cursor();
  assets.take(); place.take();   // 开账：从现在起记
  let open = true, dirty = true;
  let last: { root: Guid; path: readonly string[]; world: SnapWorld } | null = null;
  let lastIndex: ScreenIndex | null = null;
  let lastCam: { pf: PointerFrame; vp: Viewport } | null = null;   // 上一次问索引的那台相机（名单拍照用）

  // 表的账（第五十二刀）：每次都现问 document 要这个根的表（根不在了表会被放掉，再问是新的一张）；
  //   换了一张表 = 新开账、留着的世界一份都不认（旧表的 id 在新表里可能是别的行）；
  //   表从头来过（take 交 null）= 所有 id 都换了，同样一份都不认。只跟最近问的那个根。
  let inst: { table: InstancedObjects; cur: InstanceCursor } | null = null;
  let reuse = false;   // 这一次能不能拿上一次的 SnapPart 原样交回（同一张表、id 都还算数）
  const sync = (root: Guid): void => {
    const edges = place.take(), touched = assets.take();
    if (edges === null || edges.length || touched) dirty = true;
    const t = src.instances(root);
    if (!inst || inst.table !== t) { inst?.cur.close(); inst = { table: t, cur: t.cursor() }; }
    const c = inst.cur.take();
    reuse = c !== null && last !== null && last.root === root;
    if (c === null || c.born.length || c.died.length || c.changed.length) dirty = true;
  };
  const cache: SnapCache = {
    world(root, activePath) {
      if (!open) throw new Error("SnapCache: closed");
      sync(root);
      if (!dirty && last && last.root === root && samePath(last.path, activePath)) return last.world;
      // 一次摆世界里同一样东西只问一次（摆一万处也只切一次，哪怕这一步里写过它）
      const walk = new Map<Guid, SnapShape | null>();
      const shapeOf = (g: Guid): SnapShape | null => {
        if (walk.has(g)) return walk.get(g)!;
        const s = shapes.get(g);
        walk.set(g, s);
        return s;
      };
      const fresh = snapWorldOf(src.instances(root), activePath, shapeOf);
      // 没变的摆放原样交回（同一个 SnapPart）：同一行（instance id，活着的不变；统筹 11-26 第 7 条）、路径、样子、矩阵、层级档、锁都一样
      const prev = new Map<number, SnapPart>();
      if (last && reuse) for (const p of last.world.parts) prev.set(p.instance, p);
      const parts = fresh.parts.map((p) => {
        const o = prev.get(p.instance);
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
    close() { open = false; offWorld(); offIndex(); assets.close(); place.close(); inst?.cur.close(); inst = null; last = null; lastIndex = null; lastCam = null; },
  };
  // 名单两行：留着的 = 现在问交回的那一份（先取账）；从头算的 = 不用留着的样子、从头摆（同一个根、同一层）／同一台相机从头建。rebuild = 标成要重做。
  const offWorld = src.derived.add(`${name}World`, {
    fault: null, loadBearing: false,
    rebuild() { dirty = true; },
    snapshot() { return last ? worldPhoto(cache.world(last.root, last.path)) : null; },
    scratch() { return last ? worldPhoto(snapWorldFromScratch(src.reader, last.root, last.path, (g) => shapes.fresh(g))) : null; },
  });
  const offIndex = src.derived.add(`${name}ScreenIndex`, {
    fault: null, loadBearing: false,
    rebuild() { lastIndex = null; },
    snapshot() { return last && lastCam ? indexPhoto(cache.index(cache.world(last.root, last.path), lastCam.pf, lastCam.vp)) as Json : null; },
    scratch() { return last && lastCam ? indexPhoto(buildScreenIndex(snapWorldFromScratch(src.reader, last.root, last.path, (g) => shapes.fresh(g)), lastCam.pf, lastCam.vp, null)) as Json : null; },
  });
  return cache;
}
