// minccino/providers/three/contour-line-material.ts —— 1 像素原生线（GL 线）的材质：画出来和 LineBasicMaterial 一样，多一件事——
// 旗 ≥ 10 的边（软边 / 折线）只在转成外轮廓时画（I12；user 10-30「软边没有变成外轮廓」→ 拍「光滑那片沿软边画折线、不画交线」，
// 「电脑屏幕默认的 1 像素线稿……做，加油」）。粗线那条路的同一件事在 profile-line-shader.ts；判法 = profile-edges.ts lineKind 的镜像，改一边改另一边。
// created 2026-10-30 by Claude Opus 5.5
// · 片元 = three 自带的 basic 那份（LineBasicMaterial 用的就是这份程序）：颜色 / 色彩空间 / 雾 / 不透明处理一字不差 → 没有软边的地方一个像素不变。
// · 顶点 = 自己的源：begin / project / 颜色 / 雾同 basic；多读四个属性 aOther（这条边另一头）/ aW1 / aW2（两张面从边往面里走的方向）/ aFlag（面数，≥ 10 = 只在外轮廓画）。
// · 两个端点各算一次，视线基准取线段中点 → 两头判得一模一样（不然一头收掉一头不收 = 拉出一条怪线）。收掉 = 两头都挪到裁剪体外。
// · 原来对 LineBasicMaterial 的读写照旧：.color 落到 diffuse、.opacity 落到 opacity（标记换色、像素描边那遍的墨线记号、Tron 每帧换色）。
// · 露不露由片元判（line-visibility.ts），线画在真的深度上。2026-10-30 到 12-15 之间线会沿视线往镜头挪（盖过线像素和面像素深度对不上的那半格），低分辨率下后面的线会透出来，拆了。
import * as THREE from "three";
import { LINE_FLAG } from "../../contract/scene-source.ts";
import type { Recipe } from "../../recipe/index.ts";
import { lineVisibilityFragment, useAxisVisibility, useLineVisibility } from "./line-visibility.ts";

export const CONTOUR_LINE_VERTEX = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
attribute vec3 aOther;
attribute vec3 aW1;
attribute vec3 aW2;
attribute float aFlag;
varying highp vec4 vTrue;
// 画哪些边（绘制工单第 53 刀；= profile-line-shader 的 uEdges、profile-edges.ts lineKind 的 edges）：0 = 轮廓 + 结构线；1 = 只画轮廓；2 = 线框（软边也画）
uniform float uEdges;
void main() {
	#include <color_vertex>
	#include <begin_vertex>
	#include <project_vertex>
	#include <fog_vertex>
	if ( aFlag > -0.5 ) {
		bool persp = projectionMatrix[ 2 ][ 3 ] == - 1.0;
		vec4 csA = modelViewMatrix * vec4( position, 1.0 );
		vec4 csB = modelViewMatrix * vec4( aOther, 1.0 );
		vec3 mid = 0.5 * ( csA.xyz + csB.xyz );
		vec3 vdir = persp ? mid : vec3( 0.0, 0.0, - 1.0 );
		vec3 sm = cross( csB.xyz - csA.xyz, vdir );
		vec3 wA = mat3( modelViewMatrix ) * aW1, wB = mat3( modelViewMatrix ) * aW2;
		float sa = dot( wA, sm ), sb = dot( wB, sm );
		bool quiet = aFlag > 9.5;
		float faces = quiet ? aFlag - 10.0 : aFlag;
		bool twoFaced = faces > 1.5 && faces < 2.5;
		bool silhouette = twoFaced && sa * sb > 0.0;
		bool show0 = !quiet || silhouette;
		bool show = uEdges > 1.5 ? true : uEdges > 0.5 ? ( show0 && ( !twoFaced || silhouette ) ) : show0;
		if ( !show ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
	}
	vTrue = gl_Position;
}
`;

/** 线的 flag（几何交的按位打包，LINE_FLAG）→ 两条画线的 shader 读的那一种：面数，平滑的线再加 10（profile-line-shader.ts、contour-line-material.ts）。只在这里换。 */
export const gpuLineFlag = (f: number): number => (f & LINE_FLAG.FACES) + (f & LINE_FLAG.SMOOTH ? 10 : 0);
/** 画哪些边 → 两份线着色器的 uEdges（profile-edges.ts lineKind 的 edges 是它的 TS 镜像；绘制工单第 53 刀）。 */
export const LINE_EDGES_GPU: Readonly<Record<Exclude<Recipe["material"]["edges"], "none">, number>> = { silhouette_structure: 0, silhouette: 1, wireframe: 2 };
/** edges = 画哪些边的 uniform（{ value: 0 | 1 | 2 }）；几份材质共用一个对象 = 一处改、都跟着。不给 = 自己一份 0（轮廓 + 结构线）。 */
export interface ContourLineOpts { edges?: { value: number }; vertexColors?: boolean; color?: number; transparent?: boolean; opacity?: number; depthWrite?: boolean; depthFunc?: number }
const LINE_FRAGMENT = lineVisibilityFragment(THREE.ShaderLib.basic.fragmentShader);
/** LineBasicMaterial 的替身（同参数）：画池里的 1 像素线都用它。 */
export function contourLineMaterial(o: ContourLineOpts = {}): any {
  const uniforms = THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms);
  if (o.color !== undefined) uniforms.diffuse.value.setHex(o.color);
  uniforms.opacity.value = o.opacity ?? 1;
  uniforms.uEdges = o.edges ?? { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: CONTOUR_LINE_VERTEX, fragmentShader: LINE_FRAGMENT,
    vertexColors: !!o.vertexColors, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, depthFunc: o.depthFunc ?? THREE.LessEqualDepth, fog: true,
  });
  useLineVisibility(m, o.depthFunc === THREE.GreaterDepth);
  Object.defineProperty(m, "color", { get: () => uniforms.diffuse.value, configurable: true });
  Object.defineProperty(m, "opacity", { get: () => uniforms.opacity.value, set: (v: number) => { uniforms.opacity.value = v; }, configurable: true });
  return m;
}
/** 叠加层、坐标轴的 1 像素线（没有轮廓属性）：照 basic 画，露不露同一个判断。axis = 坐标轴（贴着面时算挡）。 */
export function plainLineMaterial(o: { vertexColors?: boolean; hidden?: boolean; axis?: boolean } = {}): any {
  const uniforms = THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms);
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: PLAIN_VERTEX, fragmentShader: LINE_FRAGMENT, vertexColors: !!o.vertexColors, depthFunc: o.hidden ? THREE.GreaterDepth : THREE.LessEqualDepth, fog: true });
  if (o.axis) useAxisVisibility(m); else useLineVisibility(m, !!o.hidden);
  Object.defineProperty(m, "color", { get: () => uniforms.diffuse.value, configurable: true });
  Object.defineProperty(m, "opacity", { get: () => uniforms.opacity.value, set: (v: number) => { uniforms.opacity.value = v; }, configurable: true });
  return m;
}
const PLAIN_VERTEX = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
varying highp vec4 vTrue;
void main() {
	#include <color_vertex>
	#include <begin_vertex>
	#include <project_vertex>
	#include <fog_vertex>
	vTrue = gl_Position;
}
`;
