// minccino/backend/three/env-sky.ts —— 环境图：按涂装车间的环境配方（现在一种：程序海天，minccino/paintshop/sky-sea.ts）画。
// 烘成一张 1024 × 512 的等距柱状图（半精度、带 mip：镜面按粗糙度挑 mip 级，实验室同款近似），漫反射环境光 = 9 个球谐系数（实验室 projectSH：
// 从 64 × 32 那份读回 CPU 投影一遍，系数里乘好余弦卷积和 1/π）。坐标：实验室是 y 朝上，CatsUp 世界 z 朝上——这里一律按实验室的坐标存，
// 读的着色器先 toLab(w) = (w.x, w.z, −w.y) 再查（一个真旋转，右手系不变）。太阳 / 天空变了才重烘（键 = 太阳方向）。
// created 2026-10-29 by Claude Opus 5.5（Tron 第 1 步第四个风格：铸铜）
import * as THREE from "three";
import { ENV_RECIPES, projectSH, type EnvRecipe, type EnvRecipeId } from "../../paintshop/index.ts";
import { PIXEL_BACKDROP, SOFT_SKY, type SoftSkyBake } from "../../paintshop/pixel-world/index.ts";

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
 * 柔的天（SOFT_SKY.accepts；2026-12-16）也走这里：显卡烘、双线性取样、比屏幕的像素密一倍；图案多大照 fovY（相机的竖直视场角；视口 = 屏，所以就是屏里看到的）定，不照像素密度。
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
  private soft: { key: string; mat: any; scene: any } | null = null;   // 柔的天现在这一段 shader（两种，换了才重编译）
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
  private bakeSoft(renderer: any, spec: object, recipe: EnvRecipeId, texelsPerRadian: number, fovY: number): boolean {
    const [w, h] = PixelSky.size(texelsPerRadian * 2), key = `soft|${recipe}|${w}|${fovY.toFixed(5)}`;
    if (key === this.key && this.rt) return false;
    const t0 = performance.now(), prev = renderer.getRenderTarget(), b: SoftSkyBake = SOFT_SKY.prepare(spec, { w, h, fovY });
    this.data?.dispose(); this.data = null;
    if (this.soft?.key !== b.key) {
      this.disposeSoft();
      const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: "in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: b.fs.replace(/^#version 300 es\n/, ""), depthTest: false, depthWrite: false, uniforms: {} });
      const scene = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; scene.add(q);
      this.soft = { key: b.key, mat, scene };
    }
    const U = this.soft!.mat.uniforms;
    for (const [n, v] of [...Object.entries(b.uniforms), ...Object.entries(b.ints)]) U[n] = { value: v };
    let list: any = null;
    if (b.texture) { list = new THREE.DataTexture(b.texture.data, b.texture.w, b.texture.h, THREE.RGBAFormat, THREE.FloatType); list.minFilter = list.magFilter = THREE.NearestFilter; list.needsUpdate = true; U[b.texture.name] = { value: list }; }
    this.soft!.mat.uniformsNeedUpdate = true;
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false });
    this.texture.value = this.rt.texture;
    try { renderer.setRenderTarget(this.rt); renderer.render(this.soft!.scene, this.cam); } finally { renderer.setRenderTarget(prev); list?.dispose(); }
    this.key = key; this.lastMs = performance.now() - t0;
    return true;
  }
  private disposeSoft(): void { if (!this.soft) return; this.soft.scene.children[0].geometry.dispose(); this.soft.mat.dispose(); this.soft = null; }
  /** 配方、太阳、大小变了才重烘；真烘了返回 true。fovY 只有柔的天看。 */
  ensure(renderer: any, recipe: EnvRecipeId, sunLab: readonly [number, number, number], texelsPerRadian: number, fovY: number): boolean {
    const world = (ENV_RECIPES[recipe] as EnvRecipe).world;
    if (world && SOFT_SKY.accepts(world)) return this.bakeSoft(renderer, world, recipe, texelsPerRadian, fovY);
    const [w, h] = PixelSky.size(texelsPerRadian);
    const key = `${recipe}|${w}|${sunLab.map((x) => x.toFixed(4)).join(",")}`;
    if (key === this.key && (this.rt || this.data)) return false;
    const r = ENV_RECIPES[recipe] as EnvRecipe;
    if (r.world) {   // 实验室取货的 2D 背景板：纯 JS 烘好（按屏幕像素定大小：一个屏幕像素 = 1 ÷ 每弧度格数 弧度），交给 three 一张最近邻的数据纹理
      const t0 = performance.now();
      const px = new Uint8Array(PIXEL_BACKDROP.bake(r.world, { w, h, radPerPx: 1 / texelsPerRadian }).buffer);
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
    if (!this.rt || this.rt.width !== w || this.key.startsWith("soft|")) {   // 柔的天留下的那张是双线性的，不接着用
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
  release(): void { this.rt?.dispose(); this.rt = null; this.data?.dispose(); this.data = null; this.texture.value = null; this.key = ""; }
  dispose(): void { this.release(); this.disposeSoft(); this.mat.dispose(); }
}

