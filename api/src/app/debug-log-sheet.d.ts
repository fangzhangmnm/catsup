/** 老程序的复现包（src/app/repro-box.ts，连着老内核）：老的总接线递进来；没递（新程序）= 那两颗钮不露。2026-12-10 从静态 import 改成递进来，面板自己不认识老内核。 */
export interface ReproBox {
    count(): number;
    toJson(list?: readonly unknown[]): string;
    exportJson(json: string, stem: string, say: (msg: string) => void): Promise<void> | void;
    lastStepEntry(step: never): unknown;
}
export declare function setReproBox(box: ReproBox): void;
/** 别处（图库卡住态钮 / 快捷键）也能开。 */
export declare function openDebugLogSheet(): void;
export declare function closeDebugLogSheet(): void;
export declare function isDebugLogOpen(): boolean;
/** 宿主递「上一步」提供者（Editor.lastStep）；没递 = 没那个钮。 */
export declare function setLastStepProvider(fn: () => unknown): void;
export declare function initDebugLogSheet(): void;
