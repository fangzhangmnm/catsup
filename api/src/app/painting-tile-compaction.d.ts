import type { PaintingTiles } from "../paint-blob/painting.ts";
export interface TileCompaction {
    /** 手在动：从现在起重新数。 */
    busy(now: number): void;
    /** 每一帧问一次：停够了就压一点。 */
    tick(now: number): void;
    /** 页面到后台 / 回到前台。 */
    setHidden(hidden: boolean): void;
}
/** later = 让出主线程之后再叫（浏览器 = setTimeout 0；测试 = 假的）。warn = 压的时候抛了往哪说。 */
export declare function openTileCompaction(tiles: Pick<PaintingTiles, "compactOldest">, o: {
    readonly now: number;
    readonly later: (fn: () => void) => void;
    readonly warn: (msg: string) => void;
}): TileCompaction;
