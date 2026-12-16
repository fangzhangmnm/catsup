import type { FieldControl } from "./contract.ts";
export interface SwatchFace {
    readonly el: HTMLElement; /** color = null：没有颜色可改，色块点不动。 */
    set(label: string, color: string | null): void;
}
/** 标签 + 色块（色带下面那一行「色标颜色」也是它）。 */
export declare function swatchFace(pick: () => void): SwatchFace;
export declare const swatch: FieldControl<"color">;
