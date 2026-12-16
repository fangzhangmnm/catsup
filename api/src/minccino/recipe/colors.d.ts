/** 纸是深色的吗（相对亮度 < 0.35）：界面用夜间那套（面板底、图标、字一起换）。 */
export declare function isDarkPaper(paper: number): boolean;
/** OKLab（0xRRGGBB，sRGB）；和 providers/three/palette-snap.ts 里 shader 的 okLab 同一条算式：色板的这一份在 CPU 上算好。 */
export declare function okLabOf(hex: number): [number, number, number];
