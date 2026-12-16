// minccino/providers/three/line-visibility.ts —— 线露不露：拿线上的同一个点去比深度。created 2026-12-15 by Claude Opus 5.5
//   （user 12-15：小红帽的线透到前面来；「坐标轴和网格的优先级在面后面，不应该面给他们让路」「我希望我们不是调参，而是能够用鲁棒的方法解决」「优先内容画对」）
//
// 毛病的根：光栅化出来的线像素离真线有半格多，显卡拿「线上的点」的深度和「像素中心」那一点的面深度比 = 两个不同的点，差「面的坡度 × 半格」，有正有负 → 自己的面挡掉自己的线（断成虚线）。
// 以前靠偏移盖过去：面按坡度往后推（polygonOffset factor 2）+ 线往镜头拉（至少 2 个像素的量）。两样都按像素算，低分辨率下一格就是一厘米多，加起来超过前后两层的间距 = 后面的线、后面的面透到前面来。
// 现在：先把面单独画一遍，每格有深度（这一遍自己的深度缓冲）和深度在屏幕上的梯度（面是平的，深度在屏幕上是仿射的，这两样 = 那张面的整张平面）；画线时片元拿线上的真点（vTrue），
//   算挡在那里的面在**同一点**的深度再比。自己的面在那一点和线一样深 = 不挡；藏在后面的，差多少都挡得住。面的深度是真的，线不拉。
// 取真点周围最近的四格，有一格说不挡就算露：真点正落在轮廓上时，四格里总有一格是自己的面或者空的。
// 余量只有两样有出处的误差：单精度（1e-6），和显卡把顶点吸到亚像素格子上（SUBPIXEL_BITS，一般 1/256 像素）带来的「坡度 × 那么多像素」——小红帽全身镜头里不到 0.1 毫米。
//   不许拿它调「线够不够靠前」：放大到 1e-3 藏着的边就透出来了（2026-12-15 试过）。
// 坐标轴、网格问同一张图，一样深 = 面赢（接口工单第 2 刀，2026-12-15 Claude Opus 5.5；user 12-15 定：贴着面时算挡，真的在面前面才画）。两样再各有一条：
//   坐标轴（useAxisVisibility）：最近的四格全说在前面才算露——轴只比皮低一两毫米时，凹的折痕旁边那张面的平面延过来会比真的面远，有一格说露就算露的话会漏出来。真点那一格没有面 = 露，不问旁边的。
//   网格（useGridVisibility）：它是一张面，片元的深度就是像素中心那一点的，和面的深度缓冲比的是同一个点 → 前后照旧问深度缓冲；这里只管「一样深」。真点正落在格子中心 = 只问那一格。
// 线、坐标轴不和深度缓冲比，都不写深度：谁盖谁看画的先后：面（0）→ 网格（GRID_ORDER）→ 坐标轴（AXES_ORDER）→ 模型的线（LINE_ORDER）。
// 被挡住的线（X 光）= 同一个判断反过来。
// 每格 8 字节：深度贴图（24 位）+ 一个 32 位无符号整数（两个梯度各 16 位小数，packHalf2x16）。两样都是 WebGL2 一定能画的格式，不用问显卡支不支持（浮点贴图能不能画是可选的；v0.23.201 到 204 用过，每格 20 字节）。
// 只有这一条路。没有那张图的时候（VR 还没接，要两只眼睛各画一张）= 当作没有面，线全露，不另走一套偏移。
// 2026-12-15 同一天拆掉了以前的偏移（面按坡度后推、线往镜头拉）：新程序没有 VR 入口、iPad 画得了浮点贴图，没有人用（user：「是不是老算法可以摘了？免得误导？」）。
import * as THREE from "three";
import { FACE_BASE_GLSL, FACE_UV_VERT_DECL, FACE_UV_VERT_MAIN, HOLE_FRAG_MAIN, type FaceBaseUniforms } from "./face-base.ts";

/** 地面网格：面（0）之后。 */
export const GRID_ORDER = 0.4;
/** 三色轴：网格之后（盖住和它重合的那条格线）、模型的线之前（边压过轴，user 2026-10-24）。 */
export const AXES_ORDER = 0.5;
/** 模型的线排在面、网格、坐标轴之后。 */
export const LINE_ORDER = 0.6;
/** 没有面（1 × 1，深度最远、梯度 0）：什么都不挡。 */
const NO_DEPTH = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); NO_DEPTH.needsUpdate = true;
const NO_SLOPE = new THREE.DataTexture(new Uint32Array([0]), 1, 1, THREE.RedIntegerFormat, THREE.UnsignedIntType); NO_SLOPE.internalFormat = "R32UI"; NO_SLOPE.needsUpdate = true;
/** 梯度存之前乘多少：一格深度变 1e-7 到 16 都放得进 16 位小数；精度（千分之一以内）比顶点吸格子那一项细一个量级。 */
const SLOPE_SCALE = "4096.0";
/** 几份线材质共用的 uniform。同一时刻只有一个引擎在画，每次画之前由 prepare / off 设好。 */
const U = { uVisDepth: { value: NO_DEPTH as any }, uVisSlope: { value: NO_SLOPE as any }, uVisSnap: { value: 2 / 256 } };

/** 判断本身（lineVisibility()：不露 = discard）。着色器里要先算导数的（地面网格）自己拼、在导数之后叫：discard 之后再 dFdx 没有定义。别的用 lineVisibilityFragment。 */
export const VIS_FRAG = /* glsl */`
uniform highp sampler2D uVisDepth;    // 面的深度
uniform highp usampler2D uVisSlope;   // 深度往右、往上一格变多少（packHalf2x16，乘过 SLOPE_SCALE）
uniform float uVisSnap;     // 显卡把顶点吸到多细的格子上（像素；两头各吸一次 = 乘 2）
uniform float uVisHidden;   // 1 = 画被挡住的那些（X 光）
uniform float uVisFacesWin;   // 1 = 一样深算面赢（坐标轴、网格）
uniform float uVisAll;        // 1 = 最近的几格全说露才露（坐标轴）；0 = 有一格说露就露
varying highp vec4 vTrue;   // 线上的真点（裁剪空间；粗线 = 中心线上的点）
void lineVisibility() {
  highp vec3 t = vTrue.xyz / vTrue.w * 0.5 + 0.5;
  ivec2 size = textureSize(uVisDepth, 0);
  highp vec2 s = t.xy * vec2(size);
  ivec2 c = ivec2(floor(s - 0.5));
  bool facesWin = uVisFacesWin > 0.5, all = uVisAll > 0.5, seen = all;
  if (!all || texelFetch(uVisDepth, clamp(ivec2(floor(s)), ivec2(0), size - 1), 0).r < 1.0) for (int i = 0; i < 4; i++) {
    ivec2 cell = c + ivec2(i & 1, i >> 1), q = clamp(cell, ivec2(0), size - 1);
    highp vec2 away = abs(s - (vec2(cell) + 0.5));
    if ((facesWin || all) && max(away.x, away.y) > 0.99) continue;   // 真点在别的格子的正中心：这一格的权重是 0
    highp float z = texelFetch(uVisDepth, q, 0).r;   // 没有面 = 1
    highp vec2 g = unpackHalf2x16(texelFetch(uVisSlope, q, 0).r) / ${SLOPE_SCALE};
    highp float at = z + dot(g, s - (vec2(q) + 0.5)), slack = 1e-6 + uVisSnap * length(g);
    bool front = z >= 1.0 || (facesWin ? t.z < at - slack : t.z <= at + slack);   // 一样深：线赢；坐标轴、网格 = 面赢
    if (front != all) { seen = front; break; }
  }
  if (seen == (uVisHidden > 0.5)) discard;
}
`;
/** 把判断接到一份线的片元着色器上（three 自带的源，只有一个 main）。 */
export function lineVisibilityFragment(src: string): string {
  const main = "void main() {";
  if (src.split(main).length !== 2) throw new Error("line-visibility: the fragment shader must have exactly one `void main() {`");
  return VIS_FRAG + src.replace(main, `${main}\n\tlineVisibility();`);
}
/** 粗线（LineSegments2 那一族）的顶点着色器：加宽之前的 clip = 中心线上的点。 */
export function lineVisibilityThickVertex(src: string): string {
  const at = "gl_Position = clip;", off = "// adjust for linewidth", pick = "vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;";
  if (!src.includes(at) || !src.includes(off) || !src.includes(pick)) throw new Error("line-visibility: anchors missing in the thick line vertex shader");
  return "varying highp vec4 vTrue;\n" + src.replace(at, `${at}\n\t\t\tvTrue = ( position.y < 0.5 ) ? clipStart : clipEnd;`);
}
/** 一份线材质挂上判断：uniform + 画的时候不和深度缓冲比、不写深度。hidden = 画被挡住的那些。着色器的源由调用的人接（上面两个函数）。 */
export function useLineVisibility(m: any, hidden = false): any {
  m.uniforms.uVisDepth = U.uVisDepth; m.uniforms.uVisSlope = U.uVisSlope; m.uniforms.uVisSnap = U.uVisSnap; m.uniforms.uVisHidden = { value: hidden ? 1 : 0 }; m.uniforms.uVisFacesWin = { value: 0 }; m.uniforms.uVisAll = { value: 0 };
  m.depthFunc = THREE.AlwaysDepth; m.depthWrite = false;
  return m;
}
/** 坐标轴：同一个判断，贴着面时算挡（文件头）。 */
export function useAxisVisibility(m: any): any { useLineVisibility(m); m.uniforms.uVisFacesWin.value = 1; m.uniforms.uVisAll.value = 1; return m; }
/** 坐标轴、网格贴着面时谁在前（一帧输入的 gridCoplanar；接口工单第 9 刀）。onTop = 一样深算它们赢，周围几格全说不挡才露（不然轮廓外一格会漏出来）。网格这时不问深度缓冲：一样深的格和缓冲比不出稳定的结果，前后也照面的平面判。 */
export function coplanarOnTop(m: any, onTop: boolean, grid: boolean): void {
  m.uniforms.uVisFacesWin.value = onTop ? 0 : 1; m.uniforms.uVisAll.value = onTop || !grid ? 1 : 0;
  if (grid) m.depthFunc = onTop ? THREE.AlwaysDepth : THREE.LessDepth;
}
/** 地面网格：贴着面时算挡；前后照旧问深度缓冲（文件头）。 */
export function useGridVisibility(m: any): any { useLineVisibility(m); m.uniforms.uVisFacesWin.value = 1; m.depthFunc = THREE.LessDepth; return m; }
// 画上的洞不挡线（绘制工单第 61 刀）：面的平面这一遍照面 shader 同一个 faceHole 丢掉（face-base.ts）。地面这类没有 aUv 的几何 = 缺省 0 = 不是洞。
const PLANE_VS = /* glsl */`${FACE_UV_VERT_DECL}
  void main() { ${FACE_UV_VERT_MAIN} gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PLANE_FS = /* glsl */`
  ${FACE_BASE_GLSL}
  layout(location = 0) out highp uint oSlope;
  void main() { ${HOLE_FRAG_MAIN} highp float z = gl_FragCoord.z; oSlope = packHalf2x16(vec2(dFdx(z), dFdy(z)) * ${SLOPE_SCALE}); }`;

/** 那张图（面的平面）：建、画、放。一个引擎一份。 */
export class FacePlanes {
  private target: any = null;
  private readonly material: any;
  private asked = false;
  /** faceBase = 面的底色那一段的 uniform（和三条面 shader 共用同一组对象：图由 Renderer3.bindMap 每画一个槽之前换）。 */
  constructor(faceBase: FaceBaseUniforms) {
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PLANE_VS, fragmentShader: PLANE_FS, uniforms: { ...faceBase }, side: THREE.DoubleSide });
  }
  /** 画 occluders（模型的面、地面）的平面进 w × h 的图；cam = 这一遍画线用的同一个相机（含视口偏移）。null = 这一遍没有线，不画。 */
  prepare(renderer: any, scene: any, cam: any, w: number, h: number, occluders: ReadonlySet<any> | null, at: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null = null): void {
    if (!this.asked) { this.asked = true; const gl = renderer.getContext(); U.uVisSnap.value = 2 / 2 ** gl.getParameter(gl.SUBPIXEL_BITS); }
    if (!occluders) { this.off(); return; }
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.release();
      this.target = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedIntegerFormat, type: THREE.UnsignedIntType, internalFormat: "R32UI", minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h) });
    }
    if (at) this.target.viewport.set(at.x, at.y, at.w, at.h); else this.target.viewport.set(0, 0, w, h);   // 画布那么大的图里，屏只占一块
    U.uVisDepth.value = this.target.depthTexture; U.uVisSlope.value = this.target.texture;
    const before = renderer.getRenderTarget(), bg = scene.background, over = scene.overrideMaterial, mask = cam.layers.mask, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    const hidden: any[] = [];
    scene.traverseVisible((o: any) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !occluders.has(o)) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    scene.background = null; scene.overrideMaterial = this.material; cam.layers.enableAll();
    renderer.setClearColor(new THREE.Color(0, 0, 0), 0);   // 没有面的格子看深度 = 1，梯度是多少不读
    try { renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, cam); }
    finally {
      for (const o of hidden) o.visible = true;
      scene.background = bg; scene.overrideMaterial = over; cam.layers.mask = mask; renderer.setClearColor(cc, ca); renderer.setRenderTarget(before);
    }
  }
  /** 这一遍没有那张图 = 当作没有面。 */
  off(): void { U.uVisDepth.value = NO_DEPTH; U.uVisSlope.value = NO_SLOPE; }
  /** 上一次画的那张图的深度（原分辨率那一遍之前，放大时写回画布）；没画 = null。 */
  get depth(): any { return this.target?.depthTexture ?? null; }
  bytes(): number { return this.target ? this.target.width * this.target.height * 8 : 0; }
  release(): void { this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = null; this.off(); }
}
