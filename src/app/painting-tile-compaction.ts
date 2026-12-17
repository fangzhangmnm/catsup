// src/app/painting-tile-compaction.ts —— 画的旧图块什么时候压：手停下来压一点，页面到后台接着压完。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 5 刀）。
// 怎么压、压哪些 = 画画内核的图块池（经画的底座 src/paint-blob/painting.ts 的 openPaintingTiles）；这个文件只定时机，不认识画、文档、DOM。
//
// 手停着：停 1 / 5 / 30 秒，每次给 5 / 15 / 50 毫秒，每 250 毫秒最多一次（画画软件 background-sync-jobs 的那张表，老程序 src/paint/tile-jobs.ts 同一张）。
//   「手在动」由总接线说（busy：要重画、有手势开着），不另外听输入。没有自己的定时器：跟着界面的同步点每帧问一次 tick；没有画 = 池是空的，问了什么都不做。
// 到后台：画画软件是当场一口气压完；这里切成一段一段，段和段之间让出主线程——同一刻崩溃影子、图库正在把没存的落到本机，压缩不许挡着它们。回到前台 = 不再往下压。
// 压的时候抛了 = 说一次、以后不再压（图块原样留着，只是不省内存）。
import type { PaintingTiles } from "../paint-blob/painting.ts";

/** 停了多久 → 这一次给几毫秒。 */
const BUDGET_AFTER_IDLE: readonly (readonly [idleMs: number, budgetMs: number])[] = [[1000, 5], [5000, 15], [30_000, 50]];
const CHECK_EVERY_MS = 250;
/** 在后台一段压多久。 */
const HIDDEN_SLICE_MS = 50;

export interface TileCompaction {
  /** 手在动：从现在起重新数。 */
  busy(now: number): void;
  /** 每一帧问一次：停够了就压一点。 */
  tick(now: number): void;
  /** 页面到后台 / 回到前台。 */
  setHidden(hidden: boolean): void;
}

/** later = 让出主线程之后再叫（浏览器 = setTimeout 0；测试 = 假的）。warn = 压的时候抛了往哪说。 */
export function openTileCompaction(tiles: Pick<PaintingTiles, "compactOldest">, o: { readonly now: number; readonly later: (fn: () => void) => void; readonly warn: (msg: string) => void }): TileCompaction {
  let lastBusy = o.now, lastCheck = o.now, hidden = false, queued = false, broken = false;
  const compact = (ms: number): "done" | "more" => {
    if (broken) return "done";
    try { return tiles.compactOldest(ms); }
    catch (e) { broken = true; o.warn(`painting tiles: compacting failed, the tiles stay as they are (${e instanceof Error ? e.message : String(e)})`); return "done"; }
  };
  const slice = (): void => {
    queued = false;
    if (hidden && compact(HIDDEN_SLICE_MS) === "more") queue();
  };
  const queue = (): void => { if (!queued) { queued = true; o.later(slice); } };
  return {
    busy(now) { lastBusy = now; },
    tick(now) {
      if (now - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = now;
      let budget = 0;
      for (const [idle, ms] of BUDGET_AFTER_IDLE) if (now - lastBusy >= idle) budget = ms;
      if (budget) compact(budget);
    },
    setHidden(on) { hidden = on; if (on) queue(); },
  };
}
