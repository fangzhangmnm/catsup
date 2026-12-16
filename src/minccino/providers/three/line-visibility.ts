// minccino/providers/three/line-visibility.ts —— 线露不露：拿线上的同一个点去比深度。created 2026-12-15 by Claude Opus 5.5
//   （user 12-15：小红帽的线透到前面来；「坐标轴和网格的优先级在面后面，不应该面给他们让路」「我希望我们不是调参，而是能够用鲁棒的方法解决」「优先内容画对」）
//
// 毛病的根：光栅化出来的线像素离真线有半格多，显卡拿「线上的点」的深度和「像素中心」那一点的面深度比 = 两个不同的点，差「面的坡度 × 半格」，有正有负 → 自己的面挡掉自己的线（断成虚线）。
// 以前靠偏移盖过去：面按坡度往后推（polygonOffset factor 2）+ 线往镜头拉（至少 2 个像素的量）。两样都按像素算，低分辨率下一格就是一厘米多，加起来超过前后两层的间距 = 后面的线、后面的面透到前面来。
// 现在：先把面单独画进一张图，每格记深度和深度在屏幕上的梯度（面是平的，深度在屏幕上是仿射的，这两样 = 那张面的整张平面）；画线时片元拿线上的真点（vTrue），
//   算挡在那里的面在**同一点**的深度再比。自己的面在那一点和线一样深 = 不挡；藏在后面的，差多少都挡得住。面的深度是真的，线不拉。
// 取真点周围最近的四格，有一格说不挡就算露：真点正落在轮廓上时，四格里总有一格是自己的面或者空的。
// 余量只有两样有出处的误差：单精度（1e-6），和显卡把顶点吸到亚像素格子上（SUBPIXEL_BITS，一般 1/256 像素）带来的「坡度 × 那么多像素」——小红帽全身镜头里不到 0.1 毫米。
//   不许拿它调「线够不够靠前」：放大到 1e-3 藏着的边就透出来了（2026-12-15 试过）。
// 线不和深度缓冲比、也不写深度：谁盖谁看画的先后（LINE_ORDER：面、网格、坐标轴之后）。
// 被挡住的线（X 光）= 同一个判断反过来。
// 画不了这张图的时候（VR：两只眼睛各一张；显卡不给画浮点贴图）uVisOn = 0，走以前的偏移那条路（FACE_SLOPE、contour-line-material 的 pull）。
import * as THREE from "three";

/** 模型的线排在面（0）和像素画风的网格、坐标轴（0.5）之后。 */
export const LINE_ORDER = 0.6;
/** 只在画不了那张图时用：面按坡度往后推几倍。 */
const FACE_SLOPE = 2;

/** 几份线材质共用的 uniform。同一时刻只有一个引擎在画，每次画之前由 prepare / off 设好。 */
const U = { uVisTex: { value: null as any }, uVisOn: { value: 0 }, uVisSnap: { value: 2 / 256 } };
export const lineVisibilityOn = (): boolean => U.uVisOn.value > 0.5;

const VIS_FRAG = /* glsl */`
uniform highp sampler2D uVisTex;
uniform float uVisOn;
uniform float uVisSnap;     // 显卡把顶点吸到多细的格子上（像素；两头各吸一次 = 乘 2）
uniform float uVisHidden;   // 1 = 画被挡住的那些（X 光）
varying highp vec4 vTrue;   // 线上的真点（裁剪空间；粗线 = 中心线上的点）
void lineVisibility() {
  if (uVisOn < 0.5) return;
  highp vec3 t = vTrue.xyz / vTrue.w * 0.5 + 0.5;
  ivec2 size = textureSize(uVisTex, 0);
  highp vec2 s = t.xy * vec2(size);
  ivec2 c = ivec2(floor(s - 0.5));
  bool seen = false;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(c + ivec2(i & 1, i >> 1), ivec2(0), size - 1);
    highp vec3 f = texelFetch(uVisTex, q, 0).xyz;   // x = 深度，yz = 往右、往上一格深度变多少；没有面 = 1, 0, 0
    highp float at = f.x + dot(f.yz, s - (vec2(q) + 0.5));
    if (f.x >= 1.0 || t.z <= at + 1e-6 + uVisSnap * length(f.yz)) { seen = true; break; }   // 一样深 = 线赢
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
  m.uniforms.uVisTex = U.uVisTex; m.uniforms.uVisOn = U.uVisOn; m.uniforms.uVisSnap = U.uVisSnap; m.uniforms.uVisHidden = { value: hidden ? 1 : 0 };
  const func = m.depthFunc, before = m.onBeforeRender;
  let wrote: boolean | null = null;
  m.onBeforeRender = function (this: any, ...a: unknown[]): void {
    const on = lineVisibilityOn();
    if (wrote === null) wrote = m.depthWrite;   // 材质自己要不要写深度（建好之后才定的也算），只在画不了那张图时用
    m.depthFunc = on ? THREE.AlwaysDepth : func; m.depthWrite = on ? false : wrote;
    before.apply(this, a);
  };
  return m;
}
/** 一份面的材质：深度是真的；画不了那张图时才照以前按坡度往后推。 */
export function trueFaceDepth(m: any): any {
  m.polygonOffset = true;
  m.onBeforeRender = (): void => { m.polygonOffsetFactor = lineVisibilityOn() ? 0 : FACE_SLOPE; };
  return m;
}

const PLANE_VS = /* glsl */`void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const PLANE_FS = /* glsl */`void main() { highp float z = gl_FragCoord.z; gl_FragColor = vec4(z, dFdx(z), dFdy(z), 1.0); }`;

/** 那张图（面的平面）：建、画、放。一个引擎一份。 */
export class FacePlanes {
  private target: any = null;
  private readonly material = new THREE.ShaderMaterial({ vertexShader: PLANE_VS, fragmentShader: PLANE_FS, side: THREE.DoubleSide });
  private ok: boolean | null = null;   // 这块显卡画得了浮点贴图没有；第一次画时问一次
  /** 画 occluders（模型的面、地面）的平面进 w × h 的图；cam = 这一遍画线用的同一个相机（含视口偏移）。画不了 = 走以前的路；null = 这一遍没有线，不画图、面的深度照旧是真的。 */
  prepare(renderer: any, scene: any, cam: any, w: number, h: number, occluders: ReadonlySet<any> | null): void {
    if (this.ok === null) { this.ok = renderer.extensions.has("EXT_color_buffer_float"); const gl = renderer.getContext(); U.uVisSnap.value = 2 / 2 ** gl.getParameter(gl.SUBPIXEL_BITS); }
    if (!this.ok) { this.off(); return; }
    if (!occluders) { U.uVisOn.value = 1; return; }
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
    }
    U.uVisTex.value = this.target.texture; U.uVisOn.value = 1;
    const before = renderer.getRenderTarget(), bg = scene.background, over = scene.overrideMaterial, mask = cam.layers.mask, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    const hidden: any[] = [];
    scene.traverseVisible((o: any) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !occluders.has(o)) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    scene.background = null; scene.overrideMaterial = this.material; cam.layers.enableAll();
    renderer.setClearColor(new THREE.Color().setRGB(1, 0, 0, THREE.LinearSRGBColorSpace), 1);
    try { renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, cam); }
    finally {
      for (const o of hidden) o.visible = true;
      scene.background = bg; scene.overrideMaterial = over; cam.layers.mask = mask; renderer.setClearColor(cc, ca); renderer.setRenderTarget(before);
    }
  }
  /** 这一遍没有那张图：线走以前的偏移。 */
  off(): void { U.uVisOn.value = 0; U.uVisTex.value = null; }
  bytes(): number { return this.target ? this.target.width * this.target.height * 20 : 0; }
  release(): void { this.target?.dispose(); this.target = null; this.off(); }
}
