// src/systems/snap/cache.ts —— 吸附和拾取问「现在的世界」和「屏幕索引」的那一个口（大刀第三十七刀；user 1.701「留一份算好的加屏幕索引，按blender的路走」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十七刀」。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 79 件）：世界不再在这里摆、不再在这里留——它是地基里的一样派生数据（src/derived-data/snap-world，摆放表的下游），
//   这里只把问的人这一下「在哪一层」放进它的参数、问它要。原来的两本账（工件的、实例表的）、脏标记、「上一次问的根和层」比法、世界那一行手写的名单都移走了；
//   画不画不再向显示借（原来 import src/workpiece-view/drawn.ts）：摆放表说了算，层的眼睛关着的也不在世界里。
// 2026-11-29 edited by Claude Opus 5.5（上岸表第 80 件）：屏幕索引也搬进派生数据（src/derived-data/screen-index，吸附的世界的下游 + 相机参数）。
//   这里只把问的人这一下的相机放进它的参数、问它要；原来手写的「比世界是不是同一个对象、比相机的戳」、「上一次的相机」、名单上手写的那一行都移走了。
// 一个根一份世界、一份屏幕索引（名单上 <名字>World:<根>、<名字>ScreenIndex:<根>），第一次问到才开；没动 = 交回同一个对象。
// 「任何时候问到的 = 从头算的」，包括手势开着、写了还没发布：派生数据问到时先取账。常驻检查（test/snap-check.ts）每一下之后、手势开着时都比。
// 不进文件、不进撤销，不碰元婴的口。谁开谁关（close = 关掉这里开的世界、拿掉屏幕索引那一行）。吸附对象、摆放表属于 document，这里照名字 / 照根拿来用，不关。
import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../../derived-data/base.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import type { SnapTargets } from "../../derived-data/snap-target/index.ts";
import { placementsOf } from "../../derived-data/placements/index.ts";
import { SnapWorlds, type SnapWorld } from "../../derived-data/snap-world/index.ts";
import { ScreenIndexes, cameraView, type ScreenIndex } from "../../derived-data/screen-index/index.ts";

export interface SnapCache {
  /** 现在的世界（root 这个根、现在在 activePath 这一层）。没动 = 原样交回（同一个对象）。 */
  world(root: Guid, activePath: readonly string[]): SnapWorld;
  /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。
   *  world 要是刚从 world() 拿的那一个：中间写过、或者又问了别的层 = 抛（索引是照现在的世界建的，对不上）。 */
  index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  close(): void;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription;
  /** 同一份 document 的名单：世界、屏幕索引每个根各登一行。 */
  readonly derived: DerivedDataList & { get(name: string): unknown };
  /** 这个根的实例化物体的表（document.instances）。 */
  instances(root: Guid): InstancedObjects };

/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World:<根>、<name>ScreenIndex:<根>（每个问过的根各一行，都不承重）。 */
export function openSnapCache(src: Src, name: string): SnapCache {
  if (!src || typeof src.subscribeChanges !== "function") throw new Error("openSnapCache: src is the reader + subscribeChanges of the workpiece (the document)");
  if (typeof name !== "string" || !name) throw new Error("openSnapCache: name is this view's name on the derived list (e.g. \"Snap\")");
  if (!src.derived || typeof src.derived.add !== "function" || typeof src.derived.get !== "function" || typeof src.instances !== "function") throw new Error("openSnapCache: src is the document (it has derived.add, derived.get and instances)");
  // 大刀第四十七刀：吸附对象照名字拿（登记形状的模块在它的注册单里交的），吸附不认识是谁交的
  const targets = src.derived.get("SnapTargets") as SnapTargets;
  if (!targets || typeof targets.get !== "function" || typeof targets.fromScratch !== "function") throw new Error("openSnapCache: the document's derived SnapTargets is not snap targets (get, fromScratch)");
  let open = true;
  const roots = new Map<Guid, { readonly worlds: SnapWorlds; readonly index: ScreenIndexes }>();
  /** 交出去的世界 → 它是哪个根的（index 照它找那个根的屏幕索引）。 */
  const rootOf = new WeakMap<SnapWorld, Guid>();
  const of = (root: Guid) => {
    let r = roots.get(root);
    if (!r) {
      const worlds = new SnapWorlds(`${name}World:${root}`, src.derived, placementsOf(src, root), targets);
      roots.set(root, (r = { worlds, index: new ScreenIndexes(`${name}ScreenIndex:${root}`, src.derived, worlds) }));
    }
    return r;
  };
  const cache: SnapCache = {
    world(root, activePath) {
      if (!open) throw new Error("SnapCache: closed");
      const r = of(root);
      r.worlds.activePath.set([...activePath]);
      const w = r.worlds.world();
      rootOf.set(w, root);
      return w;
    },
    index(world, pf, vp) {
      if (!open) throw new Error("SnapCache: closed");
      if (!pf.project) return null;
      const root = rootOf.get(world), r = root === undefined ? undefined : roots.get(root);
      if (!r) throw new Error("SnapCache.index: world is not one this cache handed out");
      r.index.camera.set(cameraView(pf, vp));
      const ix = r.index.index();
      if (ix && ix.world !== world) throw new Error("SnapCache.index: world is stale (written since, or another layer asked since): ask world() again");
      return ix;
    },
    close() { if (!open) return; open = false; for (const r of roots.values()) { r.index.close(); r.worlds.close(); } roots.clear(); },
  };
  return cache;
}
