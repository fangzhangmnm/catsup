// minccino/backend/three/env-sky.ts —— 环境图：按涂装车间的环境配方（现在一种：程序海天，minccino/paintshop/sky-sea.ts）画。
// 烘成一张 1024 × 512 的等距柱状图（半精度、带 mip：镜面按粗糙度挑 mip 级，实验室同款近似），漫反射环境光 = 9 个球谐系数（实验室 projectSH：
// 从 64 × 32 那份读回 CPU 投影一遍，系数里乘好余弦卷积和 1/π）。坐标：实验室是 y 朝上，CatsUp 世界 z 朝上——这里一律按实验室的坐标存，
// 读的着色器先 toLab(w) = (w.x, w.z, −w.y) 再查（一个真旋转，右手系不变）。太阳 / 天空变了才重烘（键 = 太阳方向）。
// created 2026-10-29 by Claude Opus 5.5（Tron 第 1 步第四个风格：铸铜）
import * as THREE from "three";
import { ENV_RECIPES, projectSH, type EnvRecipe, type EnvRecipeId } from "../../paintshop/index.ts";
import { PIXEL_WORLD } from "../../paintshop/pixel-world/index.ts";

export const ENV_W = 1024, ENV_H = 512, ENV_MAX_LOD = Math.log2(ENV_W) - 2;

const VS = /* glsl */`void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** 环境图着色器：配方（涂装车间）的 GLSL + 按等距柱状图的像素反推方向。 */
const skyFs = (r: EnvRecipe): string => /* glsl */`
  precision highp float;
  uniform vec3 uSunDir; uniform vec2 uSize;
  layout(location = 0) out vec4 oColor;
  ${r.glsl}
  void main() {
    vec2 uv = gl_FragCoord.xy / uSize;   // 第 0 行 = v 0 = 正上方（和 dirToEquirect 互逆）
    float ph = (uv.x - 0.5) * 6.2831853, th = uv.y * 3.14159265, st = sin(th);
    oColor = vec4(${r.fn}(vec3(st * sin(ph), cos(th), -st * cos(ph)), uSunDir), 1.0);
  }`;

export class EnvSky {
  /** 共享 uniform：环境图、最大 mip 级、球谐（有没有算出来）。 */
  readonly uniforms = { uEnv: { value: null as any }, uEnvMaxLod: { value: ENV_MAX_LOD }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uHasSH: { value: false } };
  private rt: any = null;
  private key = "";
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: any;
  private recipe: EnvRecipeId | null = null;
  /** 上次烘用了多少毫秒。 */
  lastMs = 0;
  constructor() {
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: skyFs(ENV_RECIPES["sky_sea"]), depthTest: false, depthWrite: false, uniforms: { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: new THREE.Vector2(ENV_W, ENV_H) } } });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q);
  }
  /** 配方或太阳（实验室坐标，单位向量）变了才重烘；真烘了返回 true（血槽位按它记次数 / 毫秒）。 */
  ensure(renderer: any, recipe: EnvRecipeId, sunLab: readonly [number, number, number]): boolean {
    const key = `${recipe}|${sunLab.map((x) => x.toFixed(4)).join(",")}`;
    if (key === this.key && this.rt) return false;
    if (recipe !== this.recipe) { this.mat.fragmentShader = skyFs(ENV_RECIPES[recipe]); this.mat.needsUpdate = true; this.recipe = recipe; }
    const t0 = performance.now(), prev = renderer.getRenderTarget();
    if (!this.rt) {
      this.rt = new THREE.WebGLRenderTarget(ENV_W, ENV_H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false });
      this.uniforms.uEnv.value = this.rt.texture;
    }
    this.mat.uniforms.uSunDir.value.set(sunLab[0], sunLab[1], sunLab[2]);
    try {
      this.mat.uniforms.uSize.value.set(ENV_W, ENV_H);
      renderer.setRenderTarget(this.rt); renderer.render(this.scene, this.cam);   // 画完 three 自己生成 mip
      // 球谐：同一个天空画一份 64 × 32 浮点小图读回（实验室读 mip 4 那级；这里直接画那么大，结果同形）
      const sw = ENV_W >> 4, shh = ENV_H >> 4;
      const small = new THREE.WebGLRenderTarget(sw, shh, { type: THREE.FloatType, depthBuffer: false, generateMipmaps: false });
      try {
        this.mat.uniforms.uSize.value.set(sw, shh);
        renderer.setRenderTarget(small); renderer.render(this.scene, this.cam);
        const px = new Float32Array(sw * shh * 4);
        renderer.readRenderTargetPixels(small, 0, 0, sw, shh, px);
        const c = projectSH(px, sw, shh), ok = c.some((v) => v !== 0) && c.every((v) => Number.isFinite(v));
        if (ok) this.uniforms.uSH.value.forEach((v, b) => v.set(c[b * 3], c[b * 3 + 1], c[b * 3 + 2]));
        this.uniforms.uHasSH.value = ok;   // 读不回浮点（老设备）= 漫反射退回简单的天光 / 地光（实验室没开环境时那条），不静默：血槽位里看得到
      } catch { this.uniforms.uHasSH.value = false; } finally { small.dispose(); }
    } finally { renderer.setRenderTarget(prev); }
    this.key = key; this.lastMs = performance.now() - t0;
    return true;
  }
  bytes(): number { return this.rt ? Math.round(ENV_W * ENV_H * 8 * 4 / 3) : 0; }
  /** 只放显存（环境图）；对象留着，下次 ensure 重烘（换走写实 / 铸铜闲置一阵后由 render3 调）。 */
  release(): void { this.rt?.dispose(); this.rt = null; this.key = ""; }
  dispose(): void { this.rt?.dispose(); this.mat.dispose(); }
}

/**
 * 像素天（配方 pixel = true）：只当背景画的等距柱状天空盒，RGBA8、最近邻、没有 mip。
 * 多大按屏幕的像素密度算（2026-12-15，user「就是天空盒，和之前一样，只是算的时候我提醒你一下别算错了」「也许还是1:1」）：
 * 画面中心一个屏幕像素 = 一格 → 每弧度格数 t = (相机整个竖直视野里有几个屏幕像素 ÷ 2) ÷ tan(竖直视野角 ÷ 2)，宽 = 2πt、高 = πt（取 16 的倍数，宽最多 4096）。
 * 屏幕像素数由叫的人给（固定屏：画布高 ÷ 一个屏幕像素几个设备像素——全屏、换窗口大小都会变，变了重烘，所以像素始终 1:1）。
 */
export class PixelSky {
  readonly texture = { value: null as any };
  private rt: any = null;
  private key = "";
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: any;
  private recipe: EnvRecipeId | null = null;
  private data: any = null;                  // 实验室取货的天烘出来的那一张（DataTexture）；老的配方用 rt
  private world: WorldBaker | null = null;
  lastMs = 0;
  constructor() {
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: skyFs(ENV_RECIPES["pixel_meadow"]), depthTest: false, depthWrite: false, uniforms: { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: new THREE.Vector2(16, 8) } } });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q);
  }
  /** 每弧度格数 → 天空盒的宽高。 */
  static size(texelsPerRadian: number): readonly [number, number] {
    const w = Math.min(4096, Math.max(64, Math.round(2 * Math.PI * texelsPerRadian / 16) * 16));
    return [w, w / 2];
  }
  /** 配方、太阳、大小变了才重烘；真烘了返回 true。 */
  ensure(renderer: any, recipe: EnvRecipeId, sunLab: readonly [number, number, number], texelsPerRadian: number): boolean {
    const [w, h] = PixelSky.size(texelsPerRadian);
    const key = `${recipe}|${w}|${sunLab.map((x) => x.toFixed(4)).join(",")}`;
    if (key === this.key && (this.rt || this.data)) return false;
    const r = ENV_RECIPES[recipe] as EnvRecipe;
    if (r.world) {   // 实验室取货的天：在自己的画布上照实验室的做法烘好、读回，交给 three 一张最近邻的数据纹理
      const t0 = performance.now();
      const px = (this.world ??= new WorldBaker()).bake(r.world, w, h);
      this.rt?.dispose(); this.rt = null;
      if (!this.data || this.data.image.width !== w) { this.data?.dispose(); this.data = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); this.data.minFilter = this.data.magFilter = THREE.NearestFilter; this.data.wrapS = THREE.RepeatWrapping; this.data.wrapT = THREE.ClampToEdgeWrapping; this.data.generateMipmaps = false; }
      else this.data.image.data = px;
      this.data.needsUpdate = true; this.texture.value = this.data;
      this.key = key; this.recipe = null; this.lastMs = performance.now() - t0;
      return true;
    }
    this.data?.dispose(); this.data = null;
    if (recipe !== this.recipe) { this.mat.fragmentShader = skyFs(r); this.mat.needsUpdate = true; this.recipe = recipe; }
    const t0 = performance.now(), prev = renderer.getRenderTarget();
    if (!this.rt || this.rt.width !== w) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false });
      this.texture.value = this.rt.texture;
    }
    this.mat.uniforms.uSunDir.value.set(sunLab[0], sunLab[1], sunLab[2]);
    this.mat.uniforms.uSize.value.set(w, h);
    try { renderer.setRenderTarget(this.rt); renderer.render(this.scene, this.cam); } finally { renderer.setRenderTarget(prev); }
    this.key = key; this.lastMs = performance.now() - t0;
    return true;
  }
  bytes(): number { return this.rt ? this.rt.width * this.rt.height * 4 : this.data ? this.data.image.width * this.data.image.height * 4 : 0; }
  release(): void { this.rt?.dispose(); this.rt = null; this.data?.dispose(); this.data = null; this.world?.dispose(); this.world = null; this.texture.value = null; this.key = ""; }
  dispose(): void { this.release(); this.mat.dispose(); }
}

/**
 * 实验室取货的天（paintshop/pixel-world/）：照实验室 page.js 的 bake 烘——prepare 出数据、固定的 shader（2D、3D 各编译一次）画进一张 RGBA8、读回。
 * 用一块自己的 WebGL2 画布，不碰 three 的显卡状态（world.js 的 bind 直接用 gl、占纹理单元 1–7）。全景的映射和老的配方一样（第 0 行 = 正上方）。
 * 3D 的天（海路）一次要画十几秒，画的时候页面卡住（user 12-15「虽然这个很卡」，tentative）。created 2026-12-15 by Claude Opus 5.5
 */
class WorldBaker {
  private readonly gl: WebGL2RenderingContext;
  private readonly progs: { [k: string]: WebGLProgram } = {};
  private readonly fb: WebGLFramebuffer;
  private readonly tex: WebGLTexture;
  constructor() {
    const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("pixel sky: WebGL2 is not available for the lab sky baker");
    this.gl = gl; this.fb = gl.createFramebuffer()!; this.tex = gl.createTexture()!;
  }
  private program(fs: string): WebGLProgram {
    const gl = this.gl;
    const mk = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(`pixel sky shader: ${log}`); } return s; };
    const p = gl.createProgram()!, v = mk(gl.VERTEX_SHADER, WORLD_VS), f = mk(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`pixel sky link: ${gl.getProgramInfoLog(p)}`);
    return p;
  }
  bake(spec: object, w: number, h: number): Uint8Array {
    const gl = this.gl, data = PIXEL_WORLD.prepare(spec), key = data.is2d ? "2d" : "3d";
    const prog = (this.progs[key] ??= this.program(data.is2d ? PIXEL_WORLD.FS2D : PIXEL_WORLD.FS));
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.useProgram(prog);
    gl.uniform2f(gl.getUniformLocation(prog, "uSize"), w, h);
    const unbind = PIXEL_WORLD.bind(gl, prog, data);
    try {
      gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, null); unbind(); }
  }
  dispose(): void { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
/** 盖满画面的一个三角形，不用顶点缓冲（gl_VertexID 0、1、2）。 */
const WORLD_VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; gl_Position = vec4(p, 0.0, 1.0); }`;
