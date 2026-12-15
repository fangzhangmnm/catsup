import type { GlowLine, TronFace } from "../../recipe/index.ts";
export declare class TronMaterials {
    private readonly depthFace;
    private readonly depthOther;
    private readonly depthSlope;
    private readonly u;
    private readonly faces;
    private readonly profileAdd;
    readonly lineThick: any;
    readonly linePixel: any;
    readonly hiddenThick: any;
    readonly hiddenPixel: any;
    private hidden;
    /** edges = 画风的线画哪些边（render3 的 lineEdges，几份画风的线材质共用；绘制工单第 53 刀）。 */
    constructor(depthFace: number, depthOther: number, depthSlope: number, edges?: {
        value: number;
    });
    /** 面材质：side / 深度偏移按槽；single = 贴图网格（只有 aColor）；sel = 选中 / 悬停的那份（认领色）。 */
    face(side: "front" | "back" | "double", active: boolean, single: boolean, sel?: boolean): any;
    /** 每帧：面的参数（f，null = 这一帧没有轮廓光的面）、线的参数 + 线宽换算（g，null = 没有发光的线；pxScale = 画布 CSS 高 ÷ 小图高：LineSegments2 按画布视口算像素，见文件头）。 */
    sync(f: TronFace | null, g: GlowLine | null, pxScale: number): void;
    /** 辉光那遍：面只出轮廓光，被挡住的边 × 0.4（实验室 oGlow = uLine · a · 0.4）。 */
    setGlowPass(on: boolean): void;
    dispose(): void;
}
