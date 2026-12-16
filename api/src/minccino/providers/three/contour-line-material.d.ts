import type { Recipe } from "../../recipe/index.ts";
export declare const CONTOUR_LINE_VERTEX = "\n#include <common>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\nattribute vec3 aOther;\nattribute vec3 aW1;\nattribute vec3 aW2;\nattribute float aFlag;\nvarying highp vec4 vTrue;\n// \u753B\u54EA\u4E9B\u8FB9\uFF08\u7ED8\u5236\u5DE5\u5355\u7B2C 53 \u5200\uFF1B= profile-line-shader \u7684 uEdges\u3001profile-edges.ts lineKind \u7684 edges\uFF09\uFF1A0 = \u8F6E\u5ED3 + \u7ED3\u6784\u7EBF\uFF1B1 = \u53EA\u753B\u8F6E\u5ED3\uFF1B2 = \u7EBF\u6846\uFF08\u8F6F\u8FB9\u4E5F\u753B\uFF09\nuniform float uEdges;\nvoid main() {\n\t#include <color_vertex>\n\t#include <begin_vertex>\n\t#include <project_vertex>\n\t#include <fog_vertex>\n\tif ( aFlag > -0.5 ) {\n\t\tbool persp = projectionMatrix[ 2 ][ 3 ] == - 1.0;\n\t\tvec4 csA = modelViewMatrix * vec4( position, 1.0 );\n\t\tvec4 csB = modelViewMatrix * vec4( aOther, 1.0 );\n\t\tvec3 mid = 0.5 * ( csA.xyz + csB.xyz );\n\t\tvec3 vdir = persp ? mid : vec3( 0.0, 0.0, - 1.0 );\n\t\tvec3 sm = cross( csB.xyz - csA.xyz, vdir );\n\t\tvec3 wA = mat3( modelViewMatrix ) * aW1, wB = mat3( modelViewMatrix ) * aW2;\n\t\tfloat sa = dot( wA, sm ), sb = dot( wB, sm );\n\t\tbool quiet = aFlag > 9.5;\n\t\tfloat faces = quiet ? aFlag - 10.0 : aFlag;\n\t\tbool twoFaced = faces > 1.5 && faces < 2.5;\n\t\tbool silhouette = twoFaced && sa * sb > 0.0;\n\t\tbool show0 = !quiet || silhouette;\n\t\tbool show = uEdges > 1.5 ? true : uEdges > 0.5 ? ( show0 && ( !twoFaced || silhouette ) ) : show0;\n\t\tif ( !show ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );\n\t}\n\tvTrue = gl_Position;\n}\n";
/** 线的 flag（几何交的按位打包，LINE_FLAG）→ 两条画线的 shader 读的那一种：面数，平滑的线再加 10（profile-line-shader.ts、contour-line-material.ts）。只在这里换。 */
export declare const gpuLineFlag: (f: number) => number;
/** 画哪些边 → 两份线着色器的 uEdges（profile-edges.ts lineKind 的 edges 是它的 TS 镜像；绘制工单第 53 刀）。 */
export declare const LINE_EDGES_GPU: Readonly<Record<Exclude<Recipe["material"]["edges"], "none">, number>>;
/** edges = 画哪些边的 uniform（{ value: 0 | 1 | 2 }）；几份材质共用一个对象 = 一处改、都跟着。不给 = 自己一份 0（轮廓 + 结构线）。 */
export interface ContourLineOpts {
    edges?: {
        value: number;
    };
    vertexColors?: boolean;
    color?: number;
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
    depthFunc?: number;
}
/** LineBasicMaterial 的替身（同参数）：画池里的 1 像素线都用它。 */
export declare function contourLineMaterial(o?: ContourLineOpts): any;
/** 叠加层、坐标轴的 1 像素线（没有轮廓属性）：照 basic 画，露不露同一个判断。axis = 坐标轴（贴着面时算挡）。 */
export declare function plainLineMaterial(o?: {
    vertexColors?: boolean;
    hidden?: boolean;
    axis?: boolean;
}): any;
