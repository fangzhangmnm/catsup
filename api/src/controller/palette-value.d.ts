export interface PaletteEntry {
    readonly color: string;
    readonly label: string;
    readonly note: string;
}
/** 一串字 → 几种颜色；样子不对 = null。 */
export declare function readPalette(text: unknown): readonly PaletteEntry[] | null;
export declare const writePalette: (entries: readonly PaletteEntry[]) => string;
