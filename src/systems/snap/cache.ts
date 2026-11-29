// src/systems/snap/cache.ts —— 吸附和拾取问「现在的世界」和「屏幕索引」的那一个口（大刀第三十七刀；user 1.701「留一份算好的加屏幕索引，按blender的路走」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十七刀」。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 79 件）：世界不再在这里摆、不再在这里留——它是地基里的一样派生数据（src/derived-data/snap-world，摆放表的下游），
//   这里只把问的人这一下「在哪一层」放进它的参数、问它要。原来的两本账（工件的、实例表的）、脏标记、「上一次问的根和层」比法、世界那一行手写的名单都移走了；
//   画不画不再向显示借（原来 import src/workpiece-view/drawn.ts）：摆放表说了算，层的眼睛关着的也不在世界里。
//   还留在这里手写的只有屏幕索引（上岸表第 80 件搬进派生数据）：它还是比「世界是不是同一个对象」和相机的戳，名单上 <名字>ScreenIndex 一行。
// 一个根一份世界（名单上 <名字>World:<根>），第一次问到才开；世界没动 = 交回同一个对象。
// 「任何时候问到的 = 从头算的」，包括手势开着、写了还没发布：派生数据问到时先取账。常驻检查（test/snap-check.ts）每一下之后、手势开着时都比。
// 不进文件、不进撤销，不碰元婴的口。谁开谁关（close = 关掉这里开的世界、拿掉屏幕索引那一行）。吸附对象、摆放表属于 document，这里照名字 / 照根拿来用，不关。
import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { PointerFrame, Viewport } from "../../view/pointer-frame.ts";
import type { SnapTargets } from "../../derived-data/snap-target/index.ts";
import { placementsOf } from "../../derived-data/placements/index.ts";
import { SnapWorlds, type SnapWorld } from "../../derived-data/snap-world/index.ts";
import { buildScreenIndex, cameraStamp, indexPhoto, type ScreenIndex } from "./screen-index.ts";

export interface SnapCache {
  /** 现在的世界（root 这个根、现在在 activePath 这一层）。没动 = 原样交回（同一个对象）。 */
  world(root: Guid, activePath: readonly string[]): SnapWorld;
  /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
  index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  close(): void;
}

/** 名单上的一行（形状照 src/document-model/derived 的 Listed 写）。 */
interface ListedRow { rebuild(): void; readonly fault: { readonly error: unknown } | null; readonly loadBearing: boolean; readonly discard: "never" | "leaveEditTime" | "anytime"; snapshot(): Json; scratch(): Json }
type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription;
  /** 同一份 document 的名单：世界（每个根一行）、屏幕索引各登一行。 */
  readonly derived: { add(name: string, listed: ListedRow): () => void; get(name: string): unknown };
  /** 这个根的实例化物体的表（document.instances）。 */
  instances(root: Guid): InstancedObjects };

/** name：这个视图在名单上的名字（boot 给 "Snap"），名单上登 <name>World:<根>（每个问过的根一行）、<name>ScreenIndex（不承重）。 */
export function openSnapCache(src: Src, name: string): SnapCache {
  if (!src || typeof src.subscribeChanges !== "function") throw new Error("openSnapCache: src is the reader + subscribeChanges of the workpiece (the document)");
  if (typeof name !== "string" || !name) throw new Error("openSnapCache: name is this view's name on the derived list (e.g. \"Snap\")");
  if (!src.derived || typeof src.derived.add !== "function" || typeof src.derived.get !== "function" || typeof src.instances !== "function") throw new Error("openSnapCache: src is the document (it has derived.add, derived.get and instances)");
  // 大刀第四十七刀：吸附对象照名字拿（登记形状的模块在它的注册单里交的），吸附不认识是谁交的
  const targets = src.derived.get("SnapTargets") as SnapTargets;
  if (!targets || typeof targets.get !== "function" || typeof targets.fromScratch !== "function") throw new Error("openSnapCache: the document's derived SnapTargets is not snap targets (get, fromScratch)");
  let open = true;
  const worlds = new Map<Guid, SnapWorlds>();
  const of = (root: Guid): SnapWorlds => {
    let w = worlds.get(root);
    if (!w) worlds.set(root, (w = new SnapWorlds(`${name}World:${root}`, src.derived, placementsOf(src, root), targets)));
    return w;
  };
  // 屏幕索引（第 80 件之前还手写）：上一次问的世界是哪个根、哪一层，上一次的相机——名单拍照用
  let last: { root: Guid; path: readonly string[] } | null = null;
  let lastIndex: ScreenIndex | null = null;
  let lastCam: { pf: PointerFrame; vp: Viewport } | null = null;
  const cache: SnapCache = {
    world(root, activePath) {
      if (!open) throw new Error("SnapCache: closed");
      const w = of(root);
      w.activePath.set([...activePath]);
      last = { root, path: [...activePath] };
      return w.world();
    },
    index(world, pf, vp) {
      if (!open) throw new Error("SnapCache: closed");
      if (!pf.project) return null;
      lastCam = { pf, vp };
      if (lastIndex && lastIndex.world === world && lastIndex.stamp === cameraStamp(pf, vp)) return lastIndex;
      return (lastIndex = buildScreenIndex(world, pf, vp, lastIndex));
    },
    close() { if (!open) return; open = false; offIndex(); for (const w of worlds.values()) w.close(); worlds.clear(); last = null; lastIndex = null; lastCam = null; },
  };
  // 屏幕索引那一行：留着的 = 现在问交回的那一份；从头算的 = 世界也从头摆（派生数据的 fromScratch：摆放表、吸附对象都从头算）、同一台相机从头建。rebuild = 标成要重做。
  const offIndex = src.derived.add(`${name}ScreenIndex`, {
    fault: null, loadBearing: false, discard: "anytime",
    rebuild() { lastIndex = null; },
    snapshot() { return last && lastCam ? indexPhoto(cache.index(cache.world(last.root, last.path), lastCam.pf, lastCam.vp)) as Json : null; },
    scratch() { if (!last || !lastCam) return null; const w = of(last.root); w.activePath.set(last.path); return indexPhoto(buildScreenIndex(w.fromScratch(null), lastCam.pf, lastCam.vp, null)) as Json; },
  });
  return cache;
}
