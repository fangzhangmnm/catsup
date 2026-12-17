// src/systems/paint/base/stroke-coverage-graphics.ts —— 笔迹缓冲在显卡上的那一份（合同 = ./stroke-coverage.ts 的 StrokeCoverage）：圆笔（max、over、橡皮）。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 4 刀；做法 = 那一页第十五节，user 12-17 批；做出来的样子 = 第十七节）。
// edited 2026-12-16 by Claude Opus 5.5（同一页第 14 刀）：从 src/app/ 搬来。怎么算是绘制的底座的知识；显卡画面由渲染引擎交、总接线递进来，这里不碰浏览器的全局、不听事件。
// 和画画内核、渲染引擎共用一块显卡画面（整页一份，第一次有人画圆笔才建），总接线照 configureStrokeCoverage 递给每份文档。
//
// 手上的图（和画布一样大的两张，照画布留着一对给下一笔用）：
//   · 笔迹缓冲 = R16F 一个通道：定了的笔尖攒到现在的量（0–1）。显卡画不进浮点贴图 = 换成 R8，别的都不变（淡的 over 笔会有台阶）。
//   · 伪图层 = RGBA8 预乘：笔迹缓冲上了色，再盖上尾巴。合成、落层直接用它，不上传。尾巴从不进笔迹缓冲，所以不用为它留底。
// 一帧（add）：
//   ① 定了的这几颗攒进笔迹缓冲；② 这一帧攒到的、上一帧尾巴盖过的小块照笔迹缓冲重新上色；③ 尾巴的几颗用同一个颜色直接画到伪图层上（预乘之后取 MAX、over 都成立）。
// 怎么攒（靠 blend，没有来回倒的两张图）：一份 = 一颗笔尖 × 一个三角形（tips-on-triangles.ts），画它的矩形，片元里判这一格这张面够不够得着、算取样点的位置、离球心多远、吃多少。
//   · max 的笔：直接画进目标，blend 取 MAX。
//   · over 的笔：同一颗笔尖的几份先取 MAX（mirror 的两半、挨着的三角形不许叠浓），再整颗盖上去。中间那张临时图不照画布开：画布切成 CELL 见方的小块，
//     一颗笔尖碰到的每个小块在临时图上占一格；一批笔尖一起画进临时图，再照笔尖的先后一格一格盖到目标上（实例的先后 = 混合的先后，WebGL 保证）。一批两次 draw。
// 片元里不用插值出来的 uv 和位置（正中在三角形外面时插值给的是延出去的数）：三个角当 flat 的数交进去，格号从 gl_FragCoord 来。行的方向：贴图第 0 行 = 图最上面一行，gl_FragCoord.y = 行号 + 0.5，不翻。
// 收笔（finish）：伪图层的 alpha 就是「落成每通道 8 位」之后的样子，把碰过的小块拼成一张读回一次，不读浮点贴图。
// 画布长大（只往右、往下长，左上角不动）= 开一对大的，画过的那一块在显卡上照搬过去，接着攒，不重画（第 15 刀，2026-12-16 Claude Opus 5.5）。
//   那一对图和画布一样大、不多留一圈：画画内核只收和画布一样大的图（HOST_OVERLAY_SIZE）。
// 下第一笔之前先开好（prepare）：编好程序、开好那一对图。
// 画面丢了、画布变小了、比贴图的上限还大 = lost()，一笔扔掉这一份、另开一份照笔尖的单子重画。画面正丢着的时候开不了 = null（一笔改用 CPU 的那一份）。
// 共用的画面：碰显卡之前自己把依赖的状态设好（begin），完了放掉自己绑的（end）；渲染引擎、画画内核各自也这么做。
import { STAMP_FALLOFF_GLSL, type PaintingRect } from "../../../paint-blob/painting.ts";
import type { GraphicsSurface } from "../../../paint-blob/painting-graphics.ts";
import { unionRect } from "../../../paint-blob/pseudo-layer.ts";
import type { StrokeCoverage, StrokeCoverageBrush, StrokeCoverageEnd, StrokeCoverageMaker, StrokeSurface } from "./stroke-coverage.ts";
import { facesNotPainted, tipsOnTriangles, type TipOnTriangle } from "./tips-on-triangles.ts";
import { TIP_STRIDE } from "../../../utilities/tip-coverage/index.ts";

/** 小块多大（texel）；临时图一边几格。 */
const CELL = 64, SLOTS = 16, SCRATCH = CELL * SLOTS;
/** 一次交给显卡最多几份。重画一整笔时笔尖一次过多少颗（CPU 上的单子不至于太长）。 */
const MAX_INSTANCES = 8192, TIPS_AT_ONCE = 256;
/** 硬芯的夹法和小库、画画内核的笔一样。 */
const HARD_MAX = 0.999;
/** 一份几个数：目标矩形 4、三个角的位置 9、半径、硬芯、浓度、三个角的 uv 6、格号到 uv 的差 2、面的边 1、隔壁的角 6。 */
const DAB_FLOATS = 31, TILE_FLOATS = 6;

const DAB_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aRect;
layout(location=2) in vec4 aP0R;
layout(location=3) in vec4 aP1C;
layout(location=4) in vec4 aP2A;
layout(location=5) in vec4 aUv01;
layout(location=6) in vec4 aUv2Base;
layout(location=7) in float aOutline;
layout(location=8) in vec4 aAcross01;
layout(location=9) in vec2 aAcross2;
uniform vec2 uTarget;
flat out vec4 vP0R; flat out vec4 vP1C; flat out vec4 vP2A; flat out vec4 vUv01; flat out vec4 vUv2Base; flat out int vOutline; flat out vec4 vAcross01; flat out vec2 vAcross2;
void main() {
  vP0R = aP0R; vP1C = aP1C; vP2A = aP2A; vUv01 = aUv01; vUv2Base = aUv2Base; vOutline = int(aOutline + 0.5); vAcross01 = aAcross01; vAcross2 = aAcross2;
  gl_Position = vec4((aRect.xy + aCorner * aRect.zw) / uTarget * 2.0 - 1.0, 0.0, 1.0);
}`;
// 够不够得着、取样点在哪 = src/derived-data/texel-owners 文件头 ②③，逐句照它的 clip、reach 写（改一头要改另一头）；判法只用比较。
const DAB_FRAG = `#version 300 es
precision highp float; precision highp int;
flat in vec4 vP0R; flat in vec4 vP1C; flat in vec4 vP2A; flat in vec4 vUv01; flat in vec4 vUv2Base; flat in int vOutline; flat in vec4 vAcross01; flat in vec2 vAcross2;
uniform vec4 uColor;
out vec4 outColor;
${STAMP_FALLOFF_GLSL}
// 线段 a → b 落在方块 [lo, lo + 1]（含边）里的那一段（0–1）；没有 = false
bool clipTo(vec2 a, vec2 b, vec2 lo, out float t0, out float t1) {
  t0 = 0.0; t1 = 1.0;
  vec2 d = b - a;
  for (int k = 0; k < 4; k++) {
    float p = k == 0 ? -d.x : k == 1 ? d.x : k == 2 ? -d.y : d.y;
    float q = k == 0 ? a.x - lo.x : k == 1 ? lo.x + 1.0 - a.x : k == 2 ? a.y - lo.y : lo.y + 1.0 - a.y;
    if (p == 0.0) { if (q < 0.0) return false; continue; }
    float t = q / p;
    if (p < 0.0) { if (t > t1) return false; t0 = max(t0, t); } else { if (t < t0) return false; t1 = min(t1, t); }
  }
  return true;
}
// 从 c 往右的射线穿过线段 p q 吗（奇偶规则；照 v 排：公共的边在两个三角形里算出来是同一个数）
bool crosses(vec2 c, vec2 p, vec2 q) {
  vec2 a = p.y < q.y ? p : q, b = p.y < q.y ? q : p;
  return (a.y > c.y) != (b.y > c.y) && c.x < a.x + ((c.y - a.y) / (b.y - a.y)) * (b.x - a.x);
}
bool within(vec2 c, vec2 p, vec2 q, vec2 r) { return (crosses(c, p, q) != crosses(c, q, r)) != crosses(c, r, p); }
// 面的一条边：落在这一格里的那一段上离正中最近的一点，比手上的近就换（own = 是这个三角形自己的边）；这一段走进格子里面 = enters
void toward(vec2 a, vec2 b, vec2 lo, vec2 c, bool own, inout float best, inout bool mine, inout vec2 s, inout bool enters) {
  float t0, t1;
  if (!clipTo(a, b, lo, t0, t1)) return;
  vec2 d = b - a;
  float l = dot(d, d), t = clamp(l > 0.0 ? dot(c - a, d) / l : t0, t0, t1);
  vec2 p = a + t * d;
  float far = dot(p - c, p - c);
  if (far < best || (own && far == best)) { best = far; s = p; mine = own; }
  if (!enters && t0 < t1) { vec2 m = a + (t0 + t1) * 0.5 * d; enters = m.x > lo.x && m.x < lo.x + 1.0 && m.y > lo.y && m.y < lo.y + 1.0; }
}
void main() {
  vec2 uv[3], across[3];
  across[0] = vAcross01.xy; across[1] = vAcross01.zw; across[2] = vAcross2;
  uv[0] = vUv01.xy; uv[1] = vUv01.zw; uv[2] = vUv2Base.xy;
  vec2 lo = floor(gl_FragCoord.xy) + vUv2Base.zw, c = lo + 0.5, s = c;
  if (!within(c, uv[0], uv[1], uv[2])) {
    for (int i = 0; i < 3; i++) if (((vOutline >> i) & 1) == 0 && within(c, uv[i], uv[i == 2 ? 0 : i + 1], across[i])) discard;   // 归隔壁那个三角形
    bool enters = false, mine = false;
    float best = 1e30;
    for (int i = 0; i < 3; i++) {
      vec2 a = uv[i], b = uv[i == 2 ? 0 : i + 1];
      if (((vOutline >> i) & 1) == 1) toward(a, b, lo, c, true, best, mine, s, enters);
      else {
        if (((vOutline >> (3 + 2 * i)) & 1) == 1) toward(a, across[i], lo, c, false, best, mine, s, enters);
        if (((vOutline >> (4 + 2 * i)) & 1) == 1) toward(across[i], b, lo, c, false, best, mine, s, enters);
      }
    }
    if (!enters || !mine) discard;
  }
  vec2 e1 = uv[1] - uv[0], e2 = uv[2] - uv[0], p = s - uv[0];
  float det = e1.x * e2.y - e1.y * e2.x, w1 = (p.x * e2.y - p.y * e2.x) / det, w2 = (e1.x * p.y - e1.y * p.x) / det;
  vec3 at = vP0R.xyz * (1.0 - w1 - w2) + vP1C.xyz * w1 + vP2A.xyz * w2;
  float dist = length(at);
  if (dist >= vP0R.w) discard;
  outColor = uColor * (stampFalloff(dist, vP0R.w, vP1C.w) * vP2A.w);
}`;
const TILE_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aRect;
layout(location=2) in vec2 aFrom;
uniform vec2 uTarget;
flat out vec2 vFrom;
void main() { vFrom = aFrom; gl_Position = vec4((aRect.xy + aCorner * aRect.zw) / uTarget * 2.0 - 1.0, 0.0, 1.0); }`;
/** 一块一块照搬：从 uSource 取一个通道的数，乘上颜色。 */
const TILE_FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
flat in vec2 vFrom;
uniform sampler2D uSource; uniform vec4 uPick; uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor * dot(texelFetch(uSource, ivec2(floor(gl_FragCoord.xy) + vFrom), 0), uPick); }`;

interface Target { readonly tex: WebGLTexture; readonly fbo: WebGLFramebuffer; readonly w: number; readonly h: number }
interface Program { readonly prog: WebGLProgram; readonly at: Readonly<Record<string, WebGLUniformLocation | null>>; readonly vao: WebGLVertexArrayObject; readonly buffer: WebGLBuffer }
/** 一笔用的两张图。 */
interface Pair { readonly coverage: Target; readonly picture: Target }
type Blend = "none" | "max" | "over";
type Rgba = readonly [number, number, number, number];
const ONE: Rgba = [1, 0, 0, 1], RED: Rgba = [1, 0, 0, 0], ALPHA: Rgba = [0, 0, 0, 1], WHITE: Rgba = [1, 1, 1, 1];

const need = <T>(x: T | null, what: string): T => { if (!x) throw new Error(`stroke coverage: cannot make ${what}`); return x; };
const cellKey = (cx: number, cy: number): number => cy * 65536 + cx;

/** 一块显卡画面上的那一套（画面丢了又回来 = 换一套）。 */
class Device {
  readonly gl: WebGL2RenderingContext;
  readonly #dab: Program; readonly #tile: Program;
  readonly #coverageFormat: "r16f" | "r8";
  /** 一张图一边最多多少格。 */
  readonly maxSide: number;
  #scratch: Target | null = null;
  /** 留给下一笔用的一对（清干净了的）。 */
  #spare: Pair | null = null;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.#dab = this.#program(DAB_VERT, DAB_FRAG, ["uTarget", "uColor"], [4, 4, 4, 4, 4, 4, 1, 4, 2]);
    this.#tile = this.#program(TILE_VERT, TILE_FRAG, ["uTarget", "uColor", "uPick", "uSource"], [4, 2]);
    this.maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    // 画得进 R16F 就画得进 blend（WebGL2 的浮点扩展里，只有 32 位的要另一个扩展才许混合）
    gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_color_buffer_half_float");
    this.begin();
    const probe = this.#target(1, 1, "r16f");
    this.#coverageFormat = probe ? "r16f" : "r8";
    if (probe) this.#drop(probe);
    this.end();
  }
  /** 笔迹缓冲一格几个字节。 */
  get coverageBytes(): number { return this.#coverageFormat === "r16f" ? 2 : 1; }

  #program(vert: string, frag: string, uniforms: readonly string[], attributes: readonly number[]): Program {
    const gl = this.gl, prog = need(gl.createProgram(), "a program");
    const shaders = ([[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const).map(([type, src]) => { const s = need(gl.createShader(type), "a shader"); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`stroke coverage: ${gl.getProgramInfoLog(prog) ?? ""} ${shaders.map((s) => gl.getShaderInfoLog(s) ?? "").join(" ")}`);
    for (const s of shaders) gl.deleteShader(s);
    const vao = need(gl.createVertexArray(), "a vertex array"), quad = need(gl.createBuffer(), "a buffer"), buffer = need(gl.createBuffer(), "a buffer");
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = 4 * attributes.reduce((a, b) => a + b, 0);
    let offset = 0;
    attributes.forEach((n, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, stride, offset); gl.vertexAttribDivisor(i + 1, 1); offset += 4 * n; });
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { prog, at: Object.fromEntries(uniforms.map((n) => [n, gl.getUniformLocation(prog, n)])), vao, buffer };
  }
  /** 一张全是 0 的图，能画进去；这种格式画不进去 = null。 */
  #target(w: number, h: number, format: "r16f" | "r8" | "rgba8"): Target | null {
    const gl = this.gl, tex = need(gl.createTexture(), "a texture"), fbo = need(gl.createFramebuffer(), "a framebuffer");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format === "r16f" ? gl.R16F : format === "r8" ? gl.R8 : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const t: Target = { tex, fbo, w, h };
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.#drop(t); return null; }
    this.clear(t, null);
    return t;
  }
  #drop(t: Target): void { this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null); this.gl.deleteFramebuffer(t.fbo); this.gl.deleteTexture(t.tex); }
  /** 依赖的状态设好：共用的画面上别的两家会留下任意的状态。 */
  begin(): void {
    const gl = this.gl;
    for (const x of [gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.SAMPLE_COVERAGE, gl.RASTERIZER_DISCARD, gl.SCISSOR_TEST, gl.BLEND]) gl.disable(x);
    gl.colorMask(true, true, true, true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.blendEquation(gl.FUNC_ADD);
    gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 4); gl.pixelStorei(gl.PACK_ROW_LENGTH, 0); gl.pixelStorei(gl.PACK_SKIP_ROWS, 0); gl.pixelStorei(gl.PACK_SKIP_PIXELS, 0);
  }
  end(): void {
    const gl = this.gl;
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.blendEquation(gl.FUNC_ADD);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.useProgram(null);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** 清成 0：整张（null），或者一个矩形。 */
  clear(t: Target, r: PaintingRect | null): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    if (r) { gl.enable(gl.SCISSOR_TEST); gl.scissor(r.x, r.y, r.w, r.h); }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
  }
  #draw(p: Program, to: Target, data: Float32Array, count: number, color: Rgba, blend: Blend): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.w, to.h);
    if (blend === "none") gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendEquation(blend === "max" ? gl.MAX : gl.FUNC_ADD); }
    gl.useProgram(p.prog);
    gl.uniform2f(p.at.uTarget, to.w, to.h); gl.uniform4f(p.at.uColor, color[0], color[1], color[2], color[3]);
    gl.bindVertexArray(p.vao); gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
  }
  /** 几份笔尖取 MAX 画进 to。 */
  dabs(to: Target, data: Float32Array, color: Rgba): void { this.#draw(this.#dab, to, data, data.length / DAB_FLOATS, color, "max"); }
  /** 几块从 from 搬到 to：取 pick 那个通道，乘上颜色。 */
  tiles(from: Target, pick: Rgba, to: Target, data: Float32Array, color: Rgba, blend: "none" | "over"): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.useProgram(this.#tile.prog); gl.uniform1i(this.#tile.at.uSource, 0); gl.uniform4f(this.#tile.at.uPick, pick[0], pick[1], pick[2], pick[3]);
    this.#draw(this.#tile, to, data, data.length / TILE_FLOATS, color, blend);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  scratch(): Target { return (this.#scratch ??= need(this.#target(SCRATCH, SCRATCH, this.#coverageFormat), "the scratch image")); }
  /** 一对和画布一样大、全是 0 的图。 */
  pair(w: number, h: number): Pair {
    const had = this.#spare;
    this.#spare = null;
    if (had) { if (had.coverage.w === w && had.coverage.h === h) return had; this.#drop(had.coverage); this.#drop(had.picture); }
    return { coverage: need(this.#target(w, h, this.#coverageFormat), "the coverage image"), picture: need(this.#target(w, h, "rgba8"), "the picture image") };
  }
  /** 下一笔要这么大的一对：手上没有就开好。 */
  prepare(w: number, h: number): void { this.giveBack(this.pair(w, h), null); if (!this.#scratch) this.scratch(); }
  /** 画布长大了：换一对 w × h 的，used 这一块照搬过去（外面两边都是 0），旧的删掉。 */
  grown(p: Pair, w: number, h: number, used: PaintingRect | null): Pair {
    const gl = this.gl, next = this.pair(w, h);
    for (const k of ["coverage", "picture"] as const) {
      if (used) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, p[k].fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, next[k].fbo);
        gl.blitFramebuffer(used.x, used.y, used.x + used.w, used.y + used.h, used.x, used.y, used.x + used.w, used.y + used.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      }
      this.#drop(p[k]);
    }
    return next;
  }
  /** 用完还回来；used = 画过的矩形。手上已经留着一对 = 删掉这一对。 */
  giveBack(p: Pair, used: PaintingRect | null): void {
    if (this.#spare) { this.#drop(p.coverage); this.#drop(p.picture); return; }
    if (used) { this.clear(p.coverage, used); this.clear(p.picture, used); }
    this.#spare = p;
  }
  /** 把 from 上的这几块拼成一张读回来：alpha 不是 0 的有几格、围着的矩形、(x, y) 这一格的 alpha。 */
  alphas(from: Target, cells: readonly number[]): { readonly count: number; readonly box: PaintingRect | null; at(x: number, y: number): number } {
    const gl = this.gl, perRow = Math.min(Math.ceil(Math.sqrt(cells.length)), Math.floor((gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) / CELL)), w = perRow * CELL, h = Math.ceil(cells.length / perRow) * CELL;
    const atlas = need(this.#target(w, h, "rgba8"), "the read-back image"), slot = new Map<number, number>(), data = new Float32Array(cells.length * TILE_FLOATS), got = new Uint8Array(4 * w * h);
    cells.forEach((key, i) => {
      const r = cellRect(key, from.w, from.h), x = (i % perRow) * CELL, y = Math.floor(i / perRow) * CELL;
      slot.set(key, i);
      data.set([x, y, r.w, r.h, r.x - x, r.y - y], i * TILE_FLOATS);
    });
    this.tiles(from, ALPHA, atlas, data, WHITE, "none");
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, got);
    this.#drop(atlas);
    const start = (i: number): number => 4 * (Math.floor(i / perRow) * CELL * w + (i % perRow) * CELL) + 3;
    // 数看得见的、收紧外框：直接扫拼好的那一张，一块一块
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    cells.forEach((key, i) => {
      const r = cellRect(key, from.w, from.h);
      for (let y = 0, row = start(i); y < r.h; y++, row += 4 * w) {
        let first = -1, last = -1;
        for (let x = 0, o = row; x < r.w; x++, o += 4) if (got[o] !== 0) { n++; if (first < 0) first = x; last = x; }
        if (first >= 0) { x0 = Math.min(x0, r.x + first); x1 = Math.max(x1, r.x + last); y0 = Math.min(y0, r.y + y); y1 = Math.max(y1, r.y + y); }
      }
    });
    return { count: n, box: n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null, at: (x, y) => {
      const i = slot.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL)));
      return i === undefined ? 0 : got[start(i) + 4 * ((y % CELL) * w + (x % CELL))];
    } };
  }
}
/** 一个小块在画布上的矩形（裁在画布里）。 */
function cellRect(key: number, w: number, h: number): PaintingRect { const x = (key % 65536) * CELL, y = Math.floor(key / 65536) * CELL; return { x, y, w: Math.min(CELL, w - x), h: Math.min(CELL, h - y) }; }
/** 一份落在哪几个小块上。 */
function eachCell(d: TipOnTriangle, fn: (key: number) => void): void {
  for (let cy = Math.floor(d.y0 / CELL), y1 = Math.floor(d.y1 / CELL); cy <= y1; cy++) for (let cx = Math.floor(d.x0 / CELL), x1 = Math.floor(d.x1 / CELL); cx <= x1; cx++) fn(cellKey(cx, cy));
}

/** 这一串笔尖碰到的小块和围着的矩形。 */
class Touched { readonly cells = new Set<number>(); box: PaintingRect | null = null;
  add(d: TipOnTriangle): void { eachCell(d, (key) => this.cells.add(key)); const r = { x: d.x0, y: d.y0, w: d.x1 - d.x0 + 1, h: d.y1 - d.y0 + 1 }; this.box = this.box ? unionRect(this.box, r) : r; } }

class GraphicsCoverage implements StrokeCoverage {
  readonly #device: Device;
  readonly #alive: () => boolean;
  readonly #brush: StrokeCoverageBrush;
  readonly #canvas: () => { readonly width: number; readonly height: number };
  #pair: Pair;
  readonly #settled = new Touched();
  #tail = new Touched();
  #released = false;
  readonly picture: { texture(): unknown };
  constructor(device: Device, alive: () => boolean, brush: StrokeCoverageBrush, canvas: () => { readonly width: number; readonly height: number }) {
    this.#device = device; this.#alive = alive; this.#brush = brush; this.#canvas = canvas;
    const { width, height } = canvas();
    device.begin();
    try { this.#pair = device.pair(width, height); } finally { device.end(); }
    this.picture = { texture: () => { if (this.lost()) return null; this.#fit(); return this.#pair.picture.tex; } };
  }
  lost(): boolean { const { width, height } = this.#canvas(), { w, h } = this.#pair.coverage; return this.#released || !this.#alive() || width < w || height < h || Math.max(width, height) > this.#device.maxSide; }
  /** 画布长大了 = 换一对大的。 */
  #fit(): void {
    const { width, height } = this.#canvas(), { w, h } = this.#pair.coverage;
    if (w === width && h === height) return;
    this.#device.begin();
    try { this.#pair = this.#device.grown(this.#pair, width, height, this.box); } finally { this.#device.end(); }
  }
  get box(): PaintingRect | null { const a = this.#settled.box, b = this.#tail.box; return a && b ? unionRect(a, b) : a ?? b; }
  get bytes(): number { const { w, h } = this.#pair.coverage; return w * h * (4 + this.#device.coverageBytes); }

  add(on: StrokeSurface, settled: Float64Array, tail: Float64Array): PaintingRect | null {
    this.#fit();
    const { coverage, picture } = this.#pair, [r, g, b] = this.#brush.color, color: Rgba = [r, g, b, 1], before = this.#tail, now = new Touched();
    this.#tail = new Touched();
    this.#device.begin();
    try {
      for (let i = 0; i < settled.length; i += TIPS_AT_ONCE * TIP_STRIDE) this.#stamp(on, settled.subarray(i, i + TIPS_AT_ONCE * TIP_STRIDE), coverage, ONE, [this.#settled, now]);
      const stale = new Set([...before.cells, ...now.cells]);
      if (stale.size) {
        const data = new Float32Array(stale.size * TILE_FLOATS);
        let o = 0;
        for (const key of stale) { const c = cellRect(key, picture.w, picture.h); data.set([c.x, c.y, c.w, c.h, 0, 0], o); o += TILE_FLOATS; }
        this.#device.tiles(coverage, RED, picture, data, color, "none");
      }
      this.#stamp(on, tail, picture, color, [this.#tail]);
    } finally { this.#device.end(); }
    let changed: PaintingRect | null = null;
    for (const t of [before.box, now.box, this.#tail.box]) if (t) changed = changed ? unionRect(changed, t) : t;
    return changed;
  }
  /** 一串笔尖照这支笔的攒法画进 to。 */
  #stamp(on: StrokeSurface, tips: Float64Array, to: Target, color: Rgba, touched: readonly Touched[]): void {
    if (!tips.length) return;
    const dabs = tipsOnTriangles(on.surface, tips, to.w, to.h);
    for (const d of dabs) for (const t of touched) t.add(d);
    if (this.#brush.shape.accumulate === "max") {
      for (let i = 0; i < dabs.length; i += MAX_INSTANCES) { const part = dabs.slice(i, i + MAX_INSTANCES), data = new Float32Array(part.length * DAB_FLOATS); part.forEach((d, k) => this.#write(data, k, d, d, 0, 0)); this.#device.dabs(to, data, color); }
      return;
    }
    // over：每颗笔尖碰到的每个小块在临时图上占一格；满了就先盖上去。一格里的几份要在同一批里
    const scratch = this.#device.scratch();
    let parts: { readonly d: TipOnTriangle; readonly key: number; readonly slot: number }[] = [], slots: number[] = [];
    const flush = (): void => {
      if (!slots.length) return;
      const data = new Float32Array(parts.length * DAB_FLOATS), tiles = new Float32Array(slots.length * TILE_FLOATS);
      parts.forEach(({ d, key, slot }, k) => {
        const c = cellRect(key, to.w, to.h), x0 = Math.max(d.x0, c.x), y0 = Math.max(d.y0, c.y);
        this.#write(data, k, d, { x0, y0, x1: Math.min(d.x1, c.x + c.w - 1), y1: Math.min(d.y1, c.y + c.h - 1) }, (slot % SLOTS) * CELL - c.x, Math.floor(slot / SLOTS) * CELL - c.y);
      });
      slots.forEach((key, slot) => { const c = cellRect(key, to.w, to.h); tiles.set([c.x, c.y, c.w, c.h, (slot % SLOTS) * CELL - c.x, Math.floor(slot / SLOTS) * CELL - c.y], slot * TILE_FLOATS); });
      this.#device.clear(scratch, null);
      this.#device.dabs(scratch, data, ONE);
      this.#device.tiles(scratch, RED, to, tiles, color, "over");
      parts = []; slots = [];
    };
    for (let i = 0; i < dabs.length; ) {
      const byCell = new Map<number, TipOnTriangle[]>(), tip = dabs[i].tip;
      for (; i < dabs.length && dabs[i].tip === tip; i++) { const d = dabs[i]; eachCell(d, (key) => { const had = byCell.get(key); if (had) had.push(d); else byCell.set(key, [d]); }); }
      for (const [key, ds] of byCell) {
        if (slots.length === SLOTS * SLOTS || (parts.length && parts.length + ds.length > MAX_INSTANCES)) flush();
        for (const d of ds) parts.push({ d, key, slot: slots.length });
        slots.push(key);
      }
    }
    flush();
  }
  /** 第 k 份：画布上的矩形 r 画到目标上挪了 (dx, dy) 的地方。 */
  #write(data: Float32Array, k: number, d: TipOnTriangle, r: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }, dx: number, dy: number): void {
    const p = d.position, uv = d.uv, hard = Math.max(0, Math.min(HARD_MAX, this.#brush.shape.hardness));
    data.set([r.x0 + dx, r.y0 + dy, r.x1 - r.x0 + 1, r.y1 - r.y0 + 1, p[0], p[1], p[2], d.radius, p[3], p[4], p[5], hard * d.radius, p[6], p[7], p[8], d.alpha, uv[0], uv[1], uv[2], uv[3], uv[4], uv[5], -dx - d.originX, -dy - d.originY, d.outline, ...d.across], k * DAB_FLOATS);
  }
  finish(on: StrokeSurface, laid: ReadonlySet<number>): StrokeCoverageEnd {
    const cells = [...this.#settled.cells], { picture } = this.#pair;
    if (!cells.length) return { cells: 0, box: null, unpainted: facesNotPainted(on.surface, laid, () => false) };
    this.#device.begin();
    let alpha: ReturnType<Device["alphas"]>;
    try { alpha = this.#device.alphas(picture, cells); } finally { this.#device.end(); }
    return { cells: alpha.count, box: alpha.box, unpainted: facesNotPainted(on.surface, laid, (x, y) => alpha.at(x, y) > 0) };
  }
  release(): void {
    if (this.#released) return;
    this.#released = true;
    if (!this.#alive()) return;   // 那一块画面没了，图跟着没了
    this.#device.begin();
    try { this.#device.giveBack(this.#pair, this.box); } finally { this.#device.end(); }
  }
}

/** 整页一份的做法：surface = 要那块共用的显卡画面（没有 = null），warn = 用不了时往哪说。开不了（没有显卡画面、画面正丢着、画布比贴图的上限大）= 交回 null，一笔用 CPU 的那一份。 */
export function strokeCoverageGraphics(surface: () => GraphicsSurface | null, warn: (msg: string) => void): StrokeCoverageMaker {
  let on: GraphicsSurface | null | undefined, device: { readonly made: Device; readonly born: number } | null = null;
  const ready = (): typeof device => {
    if (on === undefined && !(on = surface())) warn("stroke coverage: the renderer has no WebGL2 to share, strokes are worked out on the CPU");
    const now = on ? on.generation() : null;
    if (!on || now === null) return null;
    if (device?.born !== now) {   // 画面丢过：上面的东西都没了，换一套
      device = null;
      try { device = { made: new Device(on.gl), born: now }; } catch (e) { warn(`${e instanceof Error ? e.message : String(e)}; strokes are worked out on the CPU`); on = null; }
    }
    return device;
  };
  const fits = (d: Device, { width, height }: { readonly width: number; readonly height: number }): boolean => Math.max(width, height) <= d.maxSide;
  return Object.freeze({
    open: (brush, canvas) => {
      const d = ready(), s = on;
      return d && s && fits(d.made, canvas()) ? new GraphicsCoverage(d.made, () => s.generation() === d.born, brush, canvas) : null;
    },
    prepare: (canvas) => {
      const d = ready();
      if (!d || !fits(d.made, canvas)) return;
      d.made.begin();
      try { d.made.prepare(canvas.width, canvas.height); } finally { d.made.end(); }
    },
  } satisfies StrokeCoverageMaker);
}
