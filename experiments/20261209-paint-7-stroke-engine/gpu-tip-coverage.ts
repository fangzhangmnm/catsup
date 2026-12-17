// experiments/20261209-paint-7-stroke-engine/gpu-tip-coverage.ts —— 一笔的引擎的显卡版（探路用的那一份）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 7 刀）。
// 和小库 src/utilities/tip-coverage/ 的 coverageUnits 逐位一样：小数只做「位置减球心、比 reach、乘 2 的整数次幂、截成整数」，之后全是整数（定义在小库的文件头）。
// 每一格一个片段：格的位置、笔尖的那几个数从三张小数的数据贴图里按下标取（texelFetch，不插值）；吃多少写进一张无符号整数的离屏图，读回。
// 笔尖一批最多 TIPS_PER_PASS 颗；多了分几遍画，上一遍的结果当这一遍的起点（over 要照先后接着盖）。
// 产品里这一份住用户态哪里、格的位置贴图怎么留着不每次重传，是第 10、11 刀的事；这里每叫一次整份重传。
import { COVERAGE_ONE, type PreparedTips, type TipShape } from "../../src/utilities/tip-coverage/index.ts";
import type { GroupedCells } from "../../test/tip-coverage-kit.ts";

const TIPS_PER_PASS = 128;
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D uIndex, uPos, uTips;
uniform usampler2D uPrev;
uniform int uCells, uTip0, uTip1, uOutW, uW;
uniform bool uOver, uPixel, uHasPrev;
out uvec4 o;
const int OUT = ${COVERAGE_ONE};
ivec2 at(int i) { return ivec2(i % uW, i / uW); }
int stepAxis(float p, float c, float reach, float scale, int R) {
  float d = p - c;
  if (d > reach || d < -reach) return OUT;
  int n = int(d * scale);
  return (n >= R || n <= -R) ? OUT : n;
}
uint eats(int nx, int ny, int nz, int Ri, int corei, uint alpha) {
  uint R = uint(Ri), core = uint(corei);
  uint d2 = uint(nx * nx) + uint(ny * ny) + uint(nz * nz);
  if (d2 >= R * R) return 0u;
  if (uPixel) return alpha;
  uint s = uint(sqrt(float(d2)));
  for (int i = 0; i < 8; i++) { if (s * s > d2) s--; }
  for (int i = 0; i < 8; i++) { if ((s + 1u) * (s + 1u) <= d2) s++; }
  uint f = ${COVERAGE_ONE}u;
  if (s > core) {
    uint u = ((s - core) * ${COVERAGE_ONE}u) / (R - core);
    uint uu = (u * u) >> 15;
    f = ${COVERAGE_ONE}u - (uu * (${3 * COVERAGE_ONE}u - 2u * u)) / ${COVERAGE_ONE}u;
  }
  return (f * alpha + ${COVERAGE_ONE >> 1}u) >> 15;
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int i = px.y * uOutW + px.x;
  if (i >= uCells) { o = uvec4(0u); return; }
  vec4 ix = texelFetch(uIndex, at(i), 0);
  int from = int(ix.x), to = int(ix.y);
  uint a = uHasPrev ? texelFetch(uPrev, px, 0).r : 0u;
  for (int k = uTip0; k < uTip1; k++) {
    vec4 t0 = texelFetch(uTips, at(2 * k), 0), t1 = texelFetch(uTips, at(2 * k + 1), 0);
    int R = int(t1.y), core = int(t1.z);
    uint alpha = uint(t1.w), best = 0u;
    for (int j = from; j < to; j++) {
      vec3 p = texelFetch(uPos, at(j), 0).xyz;
      int nx = stepAxis(p.x, t0.x, t1.x, t0.w, R); if (nx == OUT) continue;
      int ny = stepAxis(p.y, t0.y, t1.x, t0.w, R); if (ny == OUT) continue;
      int nz = stepAxis(p.z, t0.z, t1.x, t0.w, R); if (nz == OUT) continue;
      uint v = eats(nx, ny, nz, R, core, alpha);
      if (v > best) best = v;
    }
    if (best == 0u) continue;
    a = uOver ? a + ((best * (${COVERAGE_ONE}u - a) + ${COVERAGE_ONE >> 1}u) >> 15) : max(a, best);
  }
  o = uvec4(a, 0u, 0u, 1u);
}`;

export interface GpuTipCoverage {
  /** 和小库的 coverageUnits 同一个样子。 */
  units(grouped: GroupedCells, tips: PreparedTips, shape: TipShape): Uint16Array;
  close(): void;
}

export function compile(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const mk = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vert)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  return p;
}
/** 一张按下标取的小数数据贴图：n 个 RGBA，一行 width 个。 */
export function dataTexture(gl: WebGL2RenderingContext, width: number, rgba: Float32Array): WebGLTexture {
  const n = rgba.length / 4, h = Math.max(1, Math.ceil(n / width)), full = new Float32Array(4 * width * h);
  full.set(rgba);
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, h, 0, gl.RGBA, gl.FLOAT, full);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
/** 格的两张贴图要的数：每一格 (从哪个位置起, 到哪个位置止)、每个位置 (x, y, z)。 */
export function cellData(grouped: GroupedCells): { index: Float32Array; pos: Float32Array } {
  const index = new Float32Array(4 * Math.max(1, grouped.count)), entries = grouped.position.length / 3, pos = new Float32Array(4 * Math.max(1, entries));
  for (let g = 0; g < grouped.count; g++) { index[4 * g] = grouped.start[g]; index[4 * g + 1] = grouped.start[g + 1]; }
  for (let j = 0; j < entries; j++) { pos[4 * j] = grouped.position[3 * j]; pos[4 * j + 1] = grouped.position[3 * j + 1]; pos[4 * j + 2] = grouped.position[3 * j + 2]; }
  return { index, pos };
}
export function tipData(tips: PreparedTips): Float32Array {
  const t = new Float32Array(8 * Math.max(1, tips.count));
  for (let k = 0; k < tips.count; k++) t.set([tips.center[3 * k], tips.center[3 * k + 1], tips.center[3 * k + 2], tips.scale[k], tips.reach[k], tips.radius[k], tips.core[k], tips.alpha[k]], 8 * k);
  return t;
}

export function openGpuTipCoverage(gl: WebGL2RenderingContext): GpuTipCoverage {
  const prog = compile(gl, VERT, FRAG), W = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), vao = gl.createVertexArray()!;
  const u = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, n);
  const target = (w: number, h: number): { tex: WebGLTexture; fbo: WebGLFramebuffer } => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("gpu-tip-coverage: RGBA32UI target is not renderable here");
    return { tex, fbo };
  };
  return {
    units(grouped, tips, shape) {
      const out = new Uint16Array(grouped.count);
      if (!grouped.count || !tips.count) return out;
      const outW = Math.min(W, grouped.count), outH = Math.ceil(grouped.count / outW), cd = cellData(grouped);
      const tIndex = dataTexture(gl, W, cd.index), tPos = dataTexture(gl, W, cd.pos), tTips = dataTexture(gl, W, tipData(tips));
      let a = target(outW, outH), b = target(outW, outH);
      // 这一段自己设全它用到的状态（共用画面时别人留下什么都不靠）
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.disable(gl.RASTERIZER_DISCARD); gl.colorMask(true, true, true, true);
      gl.useProgram(prog); gl.bindVertexArray(vao); gl.viewport(0, 0, outW, outH);
      gl.uniform1i(u("uCells"), grouped.count); gl.uniform1i(u("uOutW"), outW); gl.uniform1i(u("uW"), W);
      gl.uniform1i(u("uOver"), shape.accumulate === "over" ? 1 : 0); gl.uniform1i(u("uPixel"), shape.pixel ? 1 : 0);
      const bind = (unit: number, name: string, tex: WebGLTexture): void => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u(name), unit); };
      bind(0, "uIndex", tIndex); bind(1, "uPos", tPos); bind(2, "uTips", tTips);
      for (let k = 0, pass = 0; k < tips.count; k += TIPS_PER_PASS, pass++) {
        bind(3, "uPrev", b.tex);   // 第一遍不读它（uHasPrev = false），绑着只为了取样器有东西
        gl.uniform1i(u("uHasPrev"), pass > 0 ? 1 : 0); gl.uniform1i(u("uTip0"), k); gl.uniform1i(u("uTip1"), Math.min(tips.count, k + TIPS_PER_PASS));
        gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        [a, b] = [b, a];
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);   // 最后画进去的那一张
      const raw = new Uint32Array(4 * outW * outH);
      gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
      gl.readPixels(0, 0, outW, outH, gl.RGBA_INTEGER, gl.UNSIGNED_INT, raw);
      for (let i = 0; i < grouped.count; i++) out[i] = raw[4 * i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.useProgram(null);
      for (let unit = 0; unit < 4; unit++) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, null); }
      gl.activeTexture(gl.TEXTURE0);
      for (const t of [tIndex, tPos, tTips, a.tex, b.tex]) gl.deleteTexture(t);
      gl.deleteFramebuffer(a.fbo); gl.deleteFramebuffer(b.fbo);
      return out;
    },
    close() { gl.deleteProgram(prog); gl.deleteVertexArray(vao); },
  };
}

// ---- 对照用：照老的写法（距离、曲线全用小数）的显卡版，看它和 CPU 上照 32 位小数一步一步学着算的差多少 ----
const FLOAT_FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uPos, uTips;
uniform int uCells, uOutW, uW, uTipCount;
out uvec4 o;
ivec2 at(int i) { return ivec2(i % uW, i / uW); }
float stampFalloff(float dist, float radius, float innerR) {
  float decayLen = radius - innerR;
  if (decayLen <= 0.0 || dist <= innerR) return 1.0;
  float u = (dist - innerR) / decayLen;
  return 1.0 - u*u*(3.0 - 2.0*u);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  int i = px.y * uOutW + px.x;
  if (i >= uCells) { o = uvec4(0u); return; }
  vec3 p = texelFetch(uPos, at(i), 0).xyz;
  float a = 0.0;
  for (int k = 0; k < uTipCount; k++) {
    vec4 t0 = texelFetch(uTips, at(2 * k), 0), t1 = texelFetch(uTips, at(2 * k + 1), 0);   // t0 = 球心、半径；t1 = 硬芯、浓度
    vec3 d = p - t0.xyz;
    float dist = sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
    if (dist >= t0.w) continue;
    a = max(a, stampFalloff(dist, t0.w, t1.x) * t1.y);
  }
  o = uvec4(floatBitsToUint(a), 0u, 0u, 1u);
}`;
/** 小数的写法：位置一格一个（不并格）、只做 max。交回每一格的 32 位小数。 */
export function floatGpu(gl: WebGL2RenderingContext, pos: Float32Array, tips: Float32Array): Float32Array {
  const n = pos.length / 4, W = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), outW = Math.min(W, n), outH = Math.ceil(n / outW);
  const prog = compile(gl, VERT, FLOAT_FRAG), vao = gl.createVertexArray()!, tPos = dataTexture(gl, W, pos), tTips = dataTexture(gl, W, tips), tex = gl.createTexture()!, fbo = gl.createFramebuffer()!;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, outW, outH);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
  gl.useProgram(prog); gl.bindVertexArray(vao); gl.viewport(0, 0, outW, outH);
  const u = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, name);
  gl.uniform1i(u("uCells"), n); gl.uniform1i(u("uOutW"), outW); gl.uniform1i(u("uW"), W); gl.uniform1i(u("uTipCount"), tips.length / 8);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tPos); gl.uniform1i(u("uPos"), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tTips); gl.uniform1i(u("uTips"), 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const raw = new Uint32Array(4 * outW * outH);
  gl.readPixels(0, 0, outW, outH, gl.RGBA_INTEGER, gl.UNSIGNED_INT, raw);
  const bits = new Uint32Array(n);
  for (let i = 0; i < n; i++) bits[i] = raw[4 * i];
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.useProgram(null);
  gl.deleteTexture(tPos); gl.deleteTexture(tTips); gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); gl.deleteProgram(prog); gl.deleteVertexArray(vao);
  return new Float32Array(bits.buffer);
}
/** 同一条式子在 CPU 上照 32 位小数一步一步算（每一步 Math.fround；先乘后加，不合成一步）。 */
export function floatCpu(pos: Float32Array, tips: Float32Array): Float32Array {
  const f = Math.fround, n = pos.length / 4, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = 0;
    for (let k = 0; k < tips.length / 8; k++) {
      const dx = f(pos[4 * i] - tips[8 * k]), dy = f(pos[4 * i + 1] - tips[8 * k + 1]), dz = f(pos[4 * i + 2] - tips[8 * k + 2]), r = tips[8 * k + 3], inner = tips[8 * k + 4], alpha = tips[8 * k + 5];
      const dist = f(Math.sqrt(f(f(f(dx * dx) + f(dy * dy)) + f(dz * dz))));
      if (dist >= r) continue;
      const decay = f(r - inner);
      let v = 1;
      if (!(decay <= 0 || dist <= inner)) { const u = f(f(dist - inner) / decay); v = f(1 - f(f(u * u) * f(3 - f(2 * u)))); }
      a = Math.max(a, f(v * alpha));
    }
    out[i] = a;
  }
  return out;
}
