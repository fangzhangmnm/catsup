// minccino/backend/three/pbr-shader.ts —— 写实：有光照的表面（实验室 overrides/material/material.js「表面」的底子）。**真实材质都复用它**（user 10-29「应该是真实材质复用写实，
// 而不是写实复用铸铜！」）：铸铜 = 写实 + 材料参数（底色 / 金属 / 粗糙 / 清漆）+ 涂装车间的表面层（砂铸、铜绿…，minccino/paintshop/，按预设给的顺序拼进着色器）。
// 光：太阳（颜色 1.7 / 1.6 / 1.45）+ 太阳投影（遮蔽图集第 21 格）+ 环境（涂装车间的环境配方烘的图）：漫反射 = 球谐、镜面 = 按粗糙度挑 mip + Karis 环境 BRDF；
// GGX 高光 + 几何高光抗锯齿（Tokuyoshi & Kaplanyan 2019）；金属的高光带自己的颜色；清漆（菲涅尔）。底色 = 材料本色或照模型上色（顶点色 / 贴图）。
// 输出 ACES 色调映射 + 曝光 + gamma（实验室原式）。背景 = 环境图本身；地面 = z = 0，太阳 + 天光照着、有遮蔽和投影，远处融进环境（实验室 BG_FS）。
// 还没有：镜头炫光。created 2026-10-29 by Claude Opus 5.5
// edited 2026-12-14 by Claude Opus 5.5（绘制工单第 49 刀；user：「铸铜是阉割版的……把那种圆润的感觉给做出来」）：
//   倒角 = 实验室 lab/core.js 的 shadingNormalR（圆弧那一档，round = 1）：硬边附近把法向往两张面的平分方向弯，离边越近弯得越多，在边上正好到平分方向。
//   硬边是哪几条、对面那张面朝哪、这里有多厚 = bevel-edges.ts 照几何交的拓扑事实算（只在画风开着倒角时算），倒多宽 = 画风的 bevel × 多厚。几何不知道画风，这个 shader 不知道网格。
//   画（显示贴图）在这里是一层漆：盖在这种表面自己的底色上（照模型 = 面的颜色，覆盖 = 材料本色），画到的地方不是金属。
import * as THREE from "three";
import { AO_GLSL, type AoUniforms } from "./ao-bake.ts";
import type { EnvSky } from "./env-sky.ts";
import type { PbrShade, SurfaceLayer } from "../../recipe/index.ts";
import { SURFACE_PRELUDE, SURFACE_RECIPES } from "../../paintshop/index.ts";
import { FACE_BASE_GLSL, FACE_UV_VERT_DECL, FACE_UV_VERT_MAIN, HOLE_FRAG_MAIN, type FaceBaseUniforms } from "./face-base.ts";

const COMMON = /* glsl */`
  const float PI = 3.14159265;
  uniform vec3 uMark;
  uniform sampler2D uEnv; uniform float uEnvMaxLod, uEnvAmt, uExposure; uniform vec3 uSH[9]; uniform bool uHasSH;
  uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol; uniform bool uSunOn;
  vec3 toLab(vec3 w) { return vec3(w.x, w.z, -w.y); }   // 世界 z 朝上 → 实验室 y 朝上（环境图按实验室坐标存）
  vec2 dirToEquirect(vec3 d) { return vec2(atan(d.x, -d.z) / (2.0 * PI) + 0.5, acos(clamp(d.y, -1.0, 1.0)) / PI); }
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  vec3 shIrr(vec3 n) {
    return max(uSH[0] * 0.282095 + 0.488603 * (uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x)
      + 1.092548 * (uSH[4] * n.x * n.y + uSH[5] * n.y * n.z + uSH[7] * n.x * n.z)
      + uSH[6] * 0.315392 * (3.0 * n.z * n.z - 1.0) + uSH[8] * 0.546274 * (n.x * n.x - n.y * n.y), 0.0);
  }
  vec3 skyLight(vec3 nLab, float occl) { return mix(uGroundCol, uSkyCol, nLab.y * 0.5 + 0.5) * (0.3 + 0.7 * occl); }
  vec3 ambient(vec3 nW, float occl) { vec3 n = toLab(nW); return uHasSH ? shIrr(n) * uEnvAmt * (0.3 + 0.7 * occl) : skyLight(n, occl); }
  vec3 envSpec(vec3 rW, float rough, float occl) { return textureLod(uEnv, dirToEquirect(toLab(rW)), rough * uEnvMaxLod).rgb * uEnvAmt * (0.4 + 0.6 * occl); }
  vec3 envBRDF(vec3 F0, float rough, float NoV) {   // Karis 的手机版环境 BRDF 近似
    vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y;
    vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw;
    return F0 * AB.x + AB.y;
  }
  float ggxD(float NH, float a) { float a2 = a * a, d = NH * NH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }`;

const FACE_VS = /* glsl */`
  in vec3 aColor;
  ${FACE_UV_VERT_DECL}
  in vec3 aEdgeN0, aEdgeN1, aEdgeN2, aEdgeH, aEdgeT;   // 倒角那几列（bevel-edges.ts；没有 = 显卡给 0 = 不倒角）
  flat out vec3 vEdgeN0, vEdgeN1, vEdgeN2, vEdgeH, vEdgeT; out vec3 vBary;
  #ifndef SINGLE
  in vec3 aColorB;
  out vec3 vColorB;
  #endif
  out vec3 vColor; out vec3 vPosW; out vec3 vNrmW;
  void main() {
    vColor = aColor; ${FACE_UV_VERT_MAIN}
    int corner = gl_VertexID % 3; vBary = vec3(corner == 0 ? 1.0 : 0.0, corner == 1 ? 1.0 : 0.0, corner == 2 ? 1.0 : 0.0);   // 三角形不共用顶点：第几个顶点 = 重心坐标的哪一格
    mat3 m3 = mat3(modelMatrix);
    vEdgeN0 = m3 * aEdgeN0; vEdgeN1 = m3 * aEdgeN1; vEdgeN2 = m3 * aEdgeN2; vEdgeH = aEdgeH; vEdgeT = aEdgeT;
    #ifndef SINGLE
    vColorB = aColorB;
    #endif
    vec4 pw = modelMatrix * vec4(position, 1.0); vPosW = pw.xyz;
    vNrmW = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * pw;
  }`;
const FACE_FS = /* glsl */`
  precision highp float;
  in vec3 vColor; in vec3 vPosW; in vec3 vNrmW;
  flat in vec3 vEdgeN0, vEdgeN1, vEdgeN2, vEdgeH, vEdgeT; in vec3 vBary;
  #ifndef SINGLE
  in vec3 vColorB;
  #endif
  uniform float uBevel;   // 倒角宽度占「这里有多厚」的比例（0 = 不倒）
  uniform bool uModelColor;   // 照模型上色（写实）：面的底色那一段（face-base.ts：顶点色 + 盖在上面的画）进底色；false = 材料本色（铸铜）
  uniform vec3 uBase;
  uniform float uMetal, uRough, uCoat, uCoatRough, uSpec, uAoAmt;
  uniform float uLayerAmt[4]; uniform vec3 uLayerColor[4];   // 涂装车间的表面层（最多 4 层）
  uniform bool uAoOn;
  layout(location = 0) out vec4 oColor;
  ${AO_GLSL}
  ${COMMON}
  ${SURFACE_PRELUDE}
  ${FACE_BASE_GLSL}
  /*SURFACE_GLSL*/
  // 一条边的倒角：e = 对面那张面的法向（不是硬边 = 0），d = 离这条边多远，f = 这张面的法向，width = 倒多宽。圆弧倒角：法向的转角跟离边的距离成正比，在边上转到平分方向
  vec3 bevelTerm(vec3 e, float d, vec3 f, float width) {
    if (dot(e, e) < 0.25 || width <= 0.0) return vec3(0.0);
    vec3 mid = f + normalize(e);
    if (dot(mid, mid) < 1e-6) return vec3(0.0);   // 两张面背靠背对折：没有平分方向，不倒
    return (normalize(mid) - f) * clamp(1.0 - d / width, 0.0, 1.0);
  }
  void main() {
    #ifdef SINGLE
    vec3 c = vColor;
    #else
    vec3 c = gl_FrontFacing ? vColor : vColorB;
    if (c.r < 0.0) discard;   // 那一侧归贴图网格画
    ${HOLE_FRAG_MAIN}   // 画上的洞（face-base.ts；绘制工单第 61 刀）
    #endif
    vec3 P = vPosW;
    vec3 V = isOrthographic ? normalize((vec4(0.0, 0.0, 1.0, 0.0) * viewMatrix).xyz) : normalize(cameraPosition - P);
    vec3 Nf = normalize(cross(dFdx(vPosW), dFdy(vPosW))); if (dot(Nf, V) < 0.0) Nf = -Nf;
    vec3 N = normalize(vNrmW);
    if (uBevel > 0.0) {   // 倒角：照这张面的正面算，下面再照看到的是哪一面翻
      vec3 f = normalize(cross(dFdx(vPosW), dFdy(vPosW))); if (dot(f, N) < 0.0) f = -f;
      vec3 d = vBary * vEdgeH, w = uBevel * vEdgeT;
      vec3 b = N + bevelTerm(vEdgeN0, d.x, f, w.x) + bevelTerm(vEdgeN1, d.y, f, w.y) + bevelTerm(vEdgeN2, d.z, f, w.z);
      if (dot(b, b) > 1e-12) N = normalize(b);
    }
    if (!gl_FrontFacing) N = -N;
    vec3 dNx = dFdx(N), dNy = dFdy(N);
    float specAA = min(0.3 * (dot(dNx, dNx) + dot(dNy, dNy)), 0.2);
    // 写实那条路（颜色空间约定第二节第 4 条）：贴图不自动解码，取样拿到 sRGB 的数；画盖在底色上（不乘，绘制工单第 34 刀），再和纯色面走同一个 2.2 解成线性
    //   画是一层漆，盖在这种表面自己的底色上（照模型 = 面的颜色，覆盖 = 材料本色；第 49 刀）：画到的地方颜色是画的、不是金属
    vec4 paint = faceTexture();
    vec3 base = pow(max(mix(uModelColor ? c : uBase, paint.rgb, paint.a), 0.0), vec3(2.2));
    float occl = 1.0, sh = 1.0;
    if (uAoOn) { occl = aoAt(P, Nf); if (uSunOn) sh = sunShadow(P, Nf); }
    occl = mix(1.0, occl, uAoAmt);
    // 涂装车间的表面层：按预设给的顺序叠（铸铜 = 砂铸 → 铜绿）；P 按场景半径 = 1
    Surface srf; srf.P = P / max(uAoR, 1e-3); srf.N = N; srf.base = base; srf.rough = clamp(uRough, 0.04, 1.0); srf.metal = uMetal * (1.0 - paint.a); srf.occl = occl;
    /*SURFACE_CALLS*/
    N = srf.N; base = srf.base; float rough = srf.rough, metal = srf.metal;
    rough = sqrt(sqrt(min(pow(rough, 4.0) + specAA, 1.0)));
    float ndl = dot(N, uSunDir), wrapD = clamp(ndl, 0.0, 1.0);
    vec3 col = base * (1.0 - metal) * (uSunCol * wrapD * sh + ambient(N, occl));
    float a = max(rough * rough, 0.002), NH = max(dot(N, normalize(uSunDir + V)), 0.0), NoV = clamp(dot(N, V), 0.0, 1.0);
    float dG = a * a / (PI * pow(NH * NH * (a * a - 1.0) + 1.0, 2.0));
    vec3 F0 = mix(vec3(0.04), base, metal), Fs = F0 + (1.0 - F0) * pow(1.0 - NoV, 5.0);
    col += uSunCol * dG * Fs * uSpec * max(ndl, 0.0) * sh * 0.25;
    col += envSpec(reflect(-V, N), rough, occl) * envBRDF(F0, rough, NoV) * uSpec;
    if (uCoat > 0.0) {   // 清漆（蜡）
      float Fc = 0.04 + 0.96 * pow(1.0 - NoV, 5.0), Dc = ggxD(NH, max(uCoatRough * uCoatRough, 0.001));
      col = col * (1.0 - uCoat * Fc) + uCoat * Fc * (uSunCol * Dc * max(ndl, 0.0) * sh * 0.25 + envSpec(reflect(-V, N), uCoatRough, occl));
    }
    vec3 o = pow(aces(col * uExposure), vec3(1.0 / 2.2));
    #ifdef DIM
    o = mix(o, uMark, 0.5);   // 淡出（上下文之外）：往淡出色拉一半（刀 c）
    #endif
    #ifdef SEL
    o = mix(o, uMark, 0.45);   // 标记（选中 / 悬停）：往状态色拉一半 = 叠色（刀 b；这个风格的材质表 = 叠色，T66「写实反而需要叠加层」）
    #endif
    oColor = vec4(o, 1.0);
  }`;

const GROUND_VS = /* glsl */`
  out vec2 vNdc;
  void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const GROUND_FS = /* glsl */`
  precision highp float;
  in vec2 vNdc;
  uniform mat4 uInvVP; uniform vec3 uGround, uEye; uniform float uGroundOn, uAoAmt; uniform bool uAoOn;
  layout(location = 0) out vec4 oColor;
  ${AO_GLSL}
  ${COMMON}
  void main() {
    vec4 a = uInvVP * vec4(vNdc, -1.0, 1.0), b = uInvVP * vec4(vNdc, 1.0, 1.0);
    vec3 p0 = a.xyz / a.w, d = normalize(b.xyz / b.w - p0);
    vec3 col = textureLod(uEnv, dirToEquirect(toLab(d)), 0.0).rgb;   // 背景 = 环境图本身
    if (uGroundOn > 0.0 && d.z < -1e-6 && p0.z > 0.0) {
      vec3 g = p0 + d * (-p0.z / d.z), up = vec3(0.0, 0.0, 1.0);
      float sh = 1.0, occl = 1.0;
      if (uAoOn) { occl = mix(1.0, aoAt(g, up), uAoAmt); if (uSunOn) sh = sunShadow(g, up); }
      vec3 lit = pow(uGround, vec3(2.2)) * (uSunCol * max(uSunDir.z, 0.0) * sh + skyLight(toLab(up), occl));
      float t = length(g - uEye) / max(uAoR, 1e-3);   // 场景半径 = 1：远处融进环境（实验室 smoothstep(5, 14, t)）
      col = mix(lit, col, smoothstep(5.0, 14.0, t) * uGroundOn + (1.0 - uGroundOn));
    }
    oColor = vec4(pow(aces(col * uExposure), vec3(1.0 / 2.2)), 1.0);
  }`;

/** 拼表面着色器：用到的配方各贴一次 GLSL，按顺序调用（最多 4 层；同一配方用两次只贴一份定义）。 */
function faceFs(layers: readonly SurfaceLayer[]): string {
  const ls = layers.slice(0, 4), defs = [...new Set(ls.map((l) => l.recipe))].map((id) => SURFACE_RECIPES[id].glsl).join("\n");
  const calls = ls.map((l, i) => `${SURFACE_RECIPES[l.recipe].fn}(srf, uLayerAmt[${i}], uLayerColor[${i}]);`).join("\n    ");
  return FACE_FS.replace("/*SURFACE_GLSL*/", defs).replace("/*SURFACE_CALLS*/", calls);
}
const lin3 = (h: number): any => new THREE.Vector3(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);   // sRGB 浮点（着色器里再 pow 2.2）

export class PbrMaterials {
  private readonly light = {
    uEnvAmt: { value: 1 }, uExposure: { value: 1 }, uSunDir: { value: new THREE.Vector3(0, 0, 1) }, uSunCol: { value: new THREE.Vector3(1.7, 1.6, 1.45) },
    uSkyCol: { value: new THREE.Vector3(0.4, 0.46, 0.55) }, uGroundCol: { value: new THREE.Vector3(0.26, 0.24, 0.21) }, uSunOn: { value: false },
  };
  private readonly mat = { uBevel: { value: 0 }, uModelColor: { value: false }, uBase: { value: new THREE.Vector3() }, uMetal: { value: 0 }, uRough: { value: 0.5 }, uCoat: { value: 0 }, uCoatRough: { value: 0.05 }, uSpec: { value: 1 },
    uLayerAmt: { value: [0, 0, 0, 0] }, uLayerColor: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } };
  private readonly aoModel = { uAoRadius: { value: 0.5 }, uAoSoft: { value: 1 }, uAoAmt: { value: 1 }, uAoOn: { value: false } };
  private readonly aoGround = { uAoRadius: { value: 0.25 }, uAoSoft: { value: 1 }, uAoAmt: { value: 1 }, uAoOn: { value: false } };
  private readonly groundU = { uInvVP: { value: new THREE.Matrix4() }, uGround: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uGroundOn: { value: 1 } };
  private readonly mats = new Map<string, any>();
  readonly ground: any;
  /** faceBase = 面的底色那一段的 uniform（和线稿、纸共用同一组对象：图由 Renderer3.bindMap 每画一个槽之前换）。 */
  constructor(private readonly ao: AoUniforms, private readonly faceBase: FaceBaseUniforms, private readonly env: EnvSky, private readonly depthFace: number, private readonly depthOther: number) {
    const gm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: GROUND_VS, fragmentShader: GROUND_FS, depthTest: false, depthWrite: false, uniforms: { ...this.groundU, ...this.light, ...this.aoGround, ...ao, ...env.uniforms } });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), gm);
    this.ground.onBeforeRender = (_r: any, _s: any, cam: any) => { this.groundU.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); };   // 逆矩阵在画的那一刻按当时的相机算：走屏幕那条路时小图那一遍相机带着视口偏移（toLow），在这之前算的会按整块画布铺、地平线对不上（2026-12-15 修）
    this.ground.frustumCulled = false; this.ground.renderOrder = -100; this.ground.visible = false;
  }
  /** 面材质：layers = 涂装车间的表面层（按顺序拼进着色器）。画从面的底色那一段来（第 34 刀起不再按一张图一组材质）。 */
  face(side: "front" | "back" | "double", active: boolean, single: boolean, sel = false, layers: readonly SurfaceLayer[] = []): any {
    const key = `${side}|${active ? 1 : 0}|${single ? 1 : 0}|${sel ? 1 : 0}|${layers.map((l) => l.recipe).join(",")}`;
    let m = this.mats.get(key);
    if (!m) {
      const defines: Record<string, number> = {}; if (single) defines.SINGLE = 1; if (sel) defines.SEL = 1;
      m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: FACE_VS, fragmentShader: faceFs(layers), defines, uniforms: { ...this.light, ...this.mat, ...this.aoModel, ...this.ao, ...this.env.uniforms, ...this.faceBase },
        side: side === "front" ? THREE.FrontSide : side === "back" ? THREE.BackSide : THREE.DoubleSide,
        polygonOffset: true, polygonOffsetUnits: active ? this.depthFace : this.depthOther,
      });
      this.mats.set(key, m);
    }
    return m;
  }
  /** 每帧：材质 / 光 / 遮蔽开没开 / 地面。sunWorld = 世界坐标的太阳方向（单位向量）。 */
  sync(p: PbrShade, layers: readonly SurfaceLayer[], modelColor: boolean, env: { amount: number; exposure: number }, sunWorld: { x: number; y: number; z: number }, ao: { amount: number; radius: number; groundRadius: number; soft: number } | null, aoReady: boolean,
    ground: { color: number; on: number } | null, cam: any, fade: { x: number; y: number; z: number }): void {
    const m = this.mat;
    m.uModelColor.value = modelColor;
    m.uBase.value.copy(lin3(p.base)); m.uMetal.value = p.metal; m.uRough.value = p.rough;
    m.uCoat.value = p.coat; m.uCoatRough.value = p.coatRough; m.uSpec.value = p.spec; m.uBevel.value = p.bevel;
    layers.forEach((l, i) => { if (i < 4) { m.uLayerAmt.value[i] = l.amount; m.uLayerColor.value[i].copy(lin3(l.color)); } });
    this.light.uEnvAmt.value = env.amount; this.light.uExposure.value = env.exposure; this.light.uSunDir.value.set(sunWorld.x, sunWorld.y, sunWorld.z);
    const on = !!ao && aoReady;
    this.aoModel.uAoOn.value = on; this.aoGround.uAoOn.value = on; this.light.uSunOn.value = on;   // 太阳投影和遮蔽在同一张图集里
    if (ao) { this.aoModel.uAoAmt.value = ao.amount; this.aoModel.uAoRadius.value = ao.radius; this.aoModel.uAoSoft.value = ao.soft; this.aoGround.uAoAmt.value = ao.amount; this.aoGround.uAoRadius.value = ao.groundRadius; this.aoGround.uAoSoft.value = ao.soft; }
    this.groundU.uGround.value.copy(lin3(ground?.color ?? 0x9a9a96)); this.groundU.uGroundOn.value = ground ? ground.on : 0;
    this.groundU.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    this.groundU.uEye.value.set(fade.x, fade.y, fade.z);   // 地面淡出按到眼（正交按到视野中心：正交的眼在几千米外）
    this.ground.visible = true;
  }
  hide(): void { this.ground.visible = false; }
  dispose(): void { for (const x of this.mats.values()) x.dispose(); this.ground.material.dispose(); this.ground.geometry.dispose(); }
}
