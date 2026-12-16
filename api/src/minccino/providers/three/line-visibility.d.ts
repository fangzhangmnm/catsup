/** 模型的线排在面（0）和像素画风的网格、坐标轴（0.5）之后。 */
export declare const LINE_ORDER = 0.6;
/** 把判断接到一份线的片元着色器上（three 自带的源，只有一个 main）。 */
export declare function lineVisibilityFragment(src: string): string;
/** 粗线（LineSegments2 那一族）的顶点着色器：加宽之前的 clip = 中心线上的点。 */
export declare function lineVisibilityThickVertex(src: string): string;
/** 一份线材质挂上判断：uniform + 画的时候不和深度缓冲比、不写深度。hidden = 画被挡住的那些。着色器的源由调用的人接（上面两个函数）。 */
export declare function useLineVisibility(m: any, hidden?: boolean): any;
/** 那张图（面的平面）：建、画、放。一个引擎一份。 */
export declare class FacePlanes {
    private target;
    private readonly material;
    private asked;
    /** 画 occluders（模型的面、地面）的平面进 w × h 的图；cam = 这一遍画线用的同一个相机（含视口偏移）。null = 这一遍没有线，不画。 */
    prepare(renderer: any, scene: any, cam: any, w: number, h: number, occluders: ReadonlySet<any> | null): void;
    /** 这一遍没有那张图 = 当作没有面。 */
    off(): void;
    bytes(): number;
    release(): void;
}
