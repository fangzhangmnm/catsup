import type { LookColor } from "./render-engine.ts";
export type PanelPalette = {
    readonly id: string;
    readonly name: string;
    readonly kind: "reflective_mono" | "emissive_mono";
    readonly off: LookColor;
    readonly dot: LookColor | null;
    readonly on: LookColor;
} | {
    readonly id: string;
    readonly name: string;
    readonly kind: "reflective_color";
    readonly tint: LookColor;
    readonly black: number;
};
export declare const PANEL_PALETTES: readonly PanelPalette[];
export declare const panelPalette: (id: string) => PanelPalette | null;
