// host-tile-pool —— 嵌进别的程序时，图块池的一个接线口（整页一份，不属于哪一张画）：装上压缩、定没压的上限、报漏了的，交回「压一点」和「占了多少」。
// created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 24 刀）。画画软件自己的接线在 src/tile-jobs.ts 那一头，不走这里。
// 什么时候压归宿主。没叫过 = 一块都不压、也没有上限（和图块池自己的缺省一样）。
import { appTilePool, setTilePoolCodec, setTilePoolLeakReporter } from "../tiles/app-tile-pool.ts";
import { deflateTileCodec } from "../tiles/cpu-tile-compression.ts";

export interface HostTilePool {
  /** 照建出来的先后压没压的，最多做 budgetMs 毫秒；"more" = 还有没压的。压着的要读时自己解开，像素逐字节不变。 */
  compactOldest(budgetMs: number): "done" | "more";
  /** 字节：raw = 没压的，compressed = 压着的。 */
  stats(): { readonly count: number; readonly raw: number; readonly compressed: number };
}

/** rawQuotaBytes = 没压的图块最多占多少字节：超了，新建图块的那一下当场压最老的。onLeak = 一块图块没人还时往哪说。 */
export function openHostTilePool(opts: { readonly rawQuotaBytes: number; readonly onLeak: (info: string) => void }): HostTilePool {
  setTilePoolCodec(deflateTileCodec);
  setTilePoolLeakReporter(opts.onLeak);
  const pool = appTilePool();
  pool.setRawQuotaBytes(opts.rawQuotaBytes);
  return Object.freeze({
    compactOldest: (budgetMs: number) => pool.compactOldest(budgetMs),
    stats: () => { const s = pool.stats(); return { count: s.count, raw: s.rawBytes, compressed: s.compressedBytes }; },
  });
}
