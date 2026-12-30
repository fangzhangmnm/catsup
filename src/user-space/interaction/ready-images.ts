// src/user-space/interaction/ready-images.ts —— 要用一张画的人负责先把它解开（异步）；用户态里叫画解开只有这一处。
// created 2026-12-30 by Claude Code。起因：猪龟存档里最外层的定义没有面、还挂着一张画，显示画不到它就不叫它解开（src/systems/paint/image-pixels.ts：显示问到的才解开），
//   炸开要把画并进这一张，命令说 imageNotReady，等多久都不会好。图收没收着不该取决于显示画没画过它。
// 谁来叫（都在交互内核、动作门里）：
//   · 现在这一层的定义的画：人到了这一层就叫解开（kernel.ts）。手势的每一帧等不了异步，手势改的又都是这一层，所以提前解。图层页也问同一份状态。
//   · 即时命令声明了要用哪几张画（SelectionWindowItem.images：炸开、合并进这个）：先解开，再决定弹不弹窗、再跑（actions.ts）。
//   · 别的命令跑了说 imageNotReady：把它说的那几张解开，同一串调用再跑一次（actions.ts 的 step）。
// 解开不是文档里的写，不进撤销。解不开 = 记着为什么、说一次，不再试，直到这张图的字节换过（换了 = 另一个 Painting）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { readyPaintImage } from "../../systems/paint/index.ts";
import { Painting } from "../../paint-blob/painting.ts";

/** unfolded = 能用；unfolding = 正在解开；failed = 解不开；notPainting = 这样东西不在，或者不是一张画。 */
export type ImageState = "unfolded" | "unfolding" | "failed" | "notPainting";
export interface ImageReadier {
  /** 这张图现在怎么样；还收着 = 这一下就叫它解开。 */
  state(image: Guid): ImageState;
  /** 解不开的那一张为什么；没有解不开 = null。 */
  whyFailed(image: Guid): string | null;
  /** 里面有还没解开的 = 叫解开、交回 true，等到都有了结果（解开了或者解不开）叫一次 run；一张都不用等 = 交回 false，run 不叫。
   *  只记最后一次要等的：等的时候又来了一次，前一次的 run 不叫了。 */
  wait(images: readonly Guid[], run: () => void): boolean;
  /** 不再叫任何人。 */
  close(): void;
}
/** settled = 有一张解开了（why = null）或者解不开（why = 为什么）。 */
export function openImageReadier(reader: AssetReader, settled: (image: Guid, why: string | null) => void): ImageReadier {
  const running = new WeakMap<Painting, Promise<void>>(), failed = new WeakMap<Painting, string>();
  let open = true, turn = 0;
  const paintingAt = (image: Guid): Painting | null => { const b = reader.has(image) ? reader.blob(image) : undefined; return b instanceof Painting ? b : null; };
  function state(image: Guid): ImageState {
    const p = paintingAt(image);
    if (!p || p.state === "released") return "notPainting";
    if (p.state === "unfolded") return "unfolded";
    if (failed.has(p)) return "failed";
    if (open && !running.has(p)) {
      const end = (why: string | null): void => { running.delete(p); if (why !== null) failed.set(p, why); if (open) settled(image, why); };
      running.set(p, readyPaintImage(reader, image).then(() => end(null), (e: unknown) => end(e instanceof Error ? e.message : String(e))));
    }
    return "unfolding";
  }
  return {
    state,
    whyFailed: (image) => { const p = paintingAt(image); return p ? failed.get(p) ?? null : null; },
    wait(images, run) {
      const all = images.filter((g) => state(g) === "unfolding").map((g) => running.get(paintingAt(g)!)!);
      if (!all.length) return false;
      const mine = ++turn;
      void Promise.all(all).then(() => { if (open && mine === turn) run(); });
      return true;
    },
    close() { open = false; },
  };
}

/** 命令说的话里因为还没解开而没做的那几张画：哪一张、哪个定义的、哪个语义（命令没说 = ""）。 */
export function imagesNotReady(comments: readonly { readonly code: string }[]): readonly { readonly image: Guid; readonly asset: Guid; readonly semantic: string }[] {
  return comments.filter((c) => c.code === "imageNotReady").map((c) => { const s = c as { readonly image?: unknown; readonly guid?: unknown; readonly semantic?: unknown }; return { image: String(s.image ?? ""), asset: String(s.guid ?? ""), semantic: String(s.semantic ?? "") }; });
}
