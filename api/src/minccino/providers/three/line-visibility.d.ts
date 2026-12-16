import { type FaceBaseUniforms } from "./face-base.ts";
/** 地面网格：面（0）之后。 */
export declare const GRID_ORDER = 0.4;
/** 三色轴：网格之后（盖住和它重合的那条格线）、模型的线之前（边压过轴，user 2026-10-24）。 */
export declare const AXES_ORDER = 0.5;
/** 模型的线排在面、网格、坐标轴之后。 */
export declare const LINE_ORDER = 0.6;
/** 判断本身（lineVisibility()：不露 = discard）。着色器里要先算导数的（地面网格）自己拼、在导数之后叫：discard 之后再 dFdx 没有定义。别的用 lineVisibilityFragment。 */
export declare const VIS_FRAG = "\nuniform highp sampler2D uVisDepth;    // \u9762\u7684\u6DF1\u5EA6\nuniform highp usampler2D uVisSlope;   // \u6DF1\u5EA6\u5F80\u53F3\u3001\u5F80\u4E0A\u4E00\u683C\u53D8\u591A\u5C11\uFF08packHalf2x16\uFF0C\u4E58\u8FC7 SLOPE_SCALE\uFF09\nuniform float uVisSnap;     // \u663E\u5361\u628A\u9876\u70B9\u5438\u5230\u591A\u7EC6\u7684\u683C\u5B50\u4E0A\uFF08\u50CF\u7D20\uFF1B\u4E24\u5934\u5404\u5438\u4E00\u6B21 = \u4E58 2\uFF09\nuniform float uVisHidden;   // 1 = \u753B\u88AB\u6321\u4F4F\u7684\u90A3\u4E9B\uFF08X \u5149\uFF09\nuniform float uVisFacesWin;   // 1 = \u4E00\u6837\u6DF1\u7B97\u9762\u8D62\uFF08\u5750\u6807\u8F74\u3001\u7F51\u683C\uFF09\nuniform float uVisAll;        // 1 = \u6700\u8FD1\u7684\u51E0\u683C\u5168\u8BF4\u9732\u624D\u9732\uFF08\u5750\u6807\u8F74\uFF09\uFF1B0 = \u6709\u4E00\u683C\u8BF4\u9732\u5C31\u9732\nvarying highp vec4 vTrue;   // \u7EBF\u4E0A\u7684\u771F\u70B9\uFF08\u88C1\u526A\u7A7A\u95F4\uFF1B\u7C97\u7EBF = \u4E2D\u5FC3\u7EBF\u4E0A\u7684\u70B9\uFF09\nvoid lineVisibility() {\n  highp vec3 t = vTrue.xyz / vTrue.w * 0.5 + 0.5;\n  ivec2 size = textureSize(uVisDepth, 0);\n  highp vec2 s = t.xy * vec2(size);\n  ivec2 c = ivec2(floor(s - 0.5));\n  bool facesWin = uVisFacesWin > 0.5, all = uVisAll > 0.5, seen = all;\n  if (!all || texelFetch(uVisDepth, clamp(ivec2(floor(s)), ivec2(0), size - 1), 0).r < 1.0) for (int i = 0; i < 4; i++) {\n    ivec2 cell = c + ivec2(i & 1, i >> 1), q = clamp(cell, ivec2(0), size - 1);\n    highp vec2 away = abs(s - (vec2(cell) + 0.5));\n    if ((facesWin || all) && max(away.x, away.y) > 0.99) continue;   // \u771F\u70B9\u5728\u522B\u7684\u683C\u5B50\u7684\u6B63\u4E2D\u5FC3\uFF1A\u8FD9\u4E00\u683C\u7684\u6743\u91CD\u662F 0\n    highp float z = texelFetch(uVisDepth, q, 0).r;   // \u6CA1\u6709\u9762 = 1\n    highp vec2 g = unpackHalf2x16(texelFetch(uVisSlope, q, 0).r) / 4096.0;\n    highp float at = z + dot(g, s - (vec2(q) + 0.5)), slack = 1e-6 + uVisSnap * length(g);\n    bool front = z >= 1.0 || (facesWin ? t.z < at - slack : t.z <= at + slack);   // \u4E00\u6837\u6DF1\uFF1A\u7EBF\u8D62\uFF1B\u5750\u6807\u8F74\u3001\u7F51\u683C = \u9762\u8D62\n    if (front != all) { seen = front; break; }\n  }\n  if (seen == (uVisHidden > 0.5)) discard;\n}\n";
/** 把判断接到一份线的片元着色器上（three 自带的源，只有一个 main）。 */
export declare function lineVisibilityFragment(src: string): string;
/** 粗线（LineSegments2 那一族）的顶点着色器：加宽之前的 clip = 中心线上的点。 */
export declare function lineVisibilityThickVertex(src: string): string;
/** 一份线材质挂上判断：uniform + 画的时候不和深度缓冲比、不写深度。hidden = 画被挡住的那些。着色器的源由调用的人接（上面两个函数）。 */
export declare function useLineVisibility(m: any, hidden?: boolean): any;
/** 坐标轴：同一个判断，贴着面时算挡（文件头）。 */
export declare function useAxisVisibility(m: any): any;
/** 坐标轴、网格贴着面时谁在前（一帧输入的 gridCoplanar；接口工单第 9 刀）。onTop = 一样深算它们赢，周围几格全说不挡才露（不然轮廓外一格会漏出来）。网格这时不问深度缓冲：一样深的格和缓冲比不出稳定的结果，前后也照面的平面判。 */
export declare function coplanarOnTop(m: any, onTop: boolean, grid: boolean): void;
/** 地面网格：贴着面时算挡；前后照旧问深度缓冲（文件头）。 */
export declare function useGridVisibility(m: any): any;
/** 那张图（面的平面）：建、画、放。一个引擎一份。 */
export declare class FacePlanes {
    private target;
    private readonly material;
    private asked;
    /** faceBase = 面的底色那一段的 uniform（和三条面 shader 共用同一组对象：图由 Renderer3.bindMap 每画一个槽之前换）。 */
    constructor(faceBase: FaceBaseUniforms);
    /** 画 occluders（模型的面、地面）的平面进 w × h 的图；cam = 这一遍画线用的同一个相机（含视口偏移）。null = 这一遍没有线，不画。 */
    prepare(renderer: any, scene: any, cam: any, w: number, h: number, occluders: ReadonlySet<any> | null, at?: {
        readonly x: number;
        readonly y: number;
        readonly w: number;
        readonly h: number;
    } | null): void;
    /** 这一遍没有那张图 = 当作没有面。 */
    off(): void;
    /** 上一次画的那张图的深度（原分辨率那一遍之前，放大时写回画布）；没画 = null。 */
    get depth(): any;
    bytes(): number;
    release(): void;
}
