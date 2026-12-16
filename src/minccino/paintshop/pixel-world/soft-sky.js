// pixel-sky/soft-sky.js —— 柔的天（不是像素画）：「苍白之血」和「圆」。走显卡，和像素天的 backdrop2d.js 是两套画法（user 12-16「另外一种完全不同的画风，完全不同的画的逻辑……开一个新的 JavaScript」）。
// created 2026-12-16 by Claude Opus 5.5。替掉 0.3.40 的 pale-blood.js（CPU 版，标签 pixel-sky-v0.3.40 里有）。
// 对外：SoftSky.accepts(天的数据)；SoftSky.prepare(天的数据, { w, h, fovY }) → { key, fs, uniforms, texture? }，bind(gl, prog, 它) → 画完叫的清理函数：key 一样的 shader 只用编译一次；uniforms = { 名字: 数 | 数组 }。
//   烘：全屏三角形，gl_FragCoord.y = 0 那一行 = 正上方；输出 RGBA8，取样用双线性、方位绕回。
// 大小由 fovY 定 = **屏幕里真正看得到的竖直视场角**（弧度；固定屏是从画布中间裁的一块，要用裁完的，不是相机的 fov_y）。分辨率（w、h）只管清晰度。
//   不照像素天的「一个像素多少弧度」定：那样屏的分辨率一高，绸子就缩成细细一条。S = 参考 45° ÷ 现在的；天上的东西角度都除以 S，一圈的份数跟着取整，接缝对得上。
// 天的数据两种：
//   { name, flesh: { silk, silk_sheets 1–3 几张绸, silk_height 绸摆多高（倍）, veil, veil_lift 焰抬高几度, smoke, smoke_heat, hide 各画多浓（0 = 不画）, heat, line }, ground: { kind: "mirror" | "crack" | "pale", strength, reach 走出去几度, cell 一块几米, heat, dome?: [眼高, 半球的半径, 墙根圆角]（米） }；这两种的 reach = 地板离脚边几米才开始暗   crack、pale = 整个曲面都是兽皮，不画别的, colors: { void? 底, deep, flesh, pale 实体暗中亮, blood, lava 发光的暗和亮 } }
//   { name, circles: { style: "flat", seed, large, medium, small, size 再放大几倍, white 画不画白圆（白底不画）, spread 撒满整个天空并互相让开（large、medium、small = 整个上半球各几个）, gap 大圆之间至少隔几度, clusters 一簇一簇地摆（地平线一圈几簇，往上每 34° 一层照样摆；簇里几个圆相交，簇间留空）, print 相交处叠色, panel 画在立着的平板上（不写 = 球面上）, mirror }, colors: { sky, floor, main, light, pale, white } }   平涂：实色、没有渐变，圆是偏心的、很大
//   { name, circles: { seed, large, medium, small 一圈各几个（参考屏上）, alpha, mirror }, colors: { zenith, horizon, floor, main, light, white } }
(function () {
"use strict";
const TAU = Math.PI * 2, D = Math.PI / 180;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), lin = (h) => rgb(h).map((v) => v ** 2.2);
const HEAD = `#version 300 es
precision highp float; precision highp int;
out vec4 oColor; uniform vec2 uSize; uniform float uS;
const float PI = 3.14159265, TAU = 6.2831853, D = 0.017453293;
float hash(ivec3 p) { uint h = uint(p.x) * 374761393u ^ uint(p.y) * 668265263u ^ uint(p.z) * 0x24a2e16au; h = (h ^ h >> 13) * 1274126177u; return float((h ^ h >> 16) >> 8) / 16777216.0; }
`;
const FLESH = HEAD + `
uniform vec4 uAmt;      // 绸、焰、烟、兽皮
uniform vec4 uOpt;      // 几张绸、绸多高、焰抬高（度）、烟的血色
uniform vec2 uGlow;     // 血色、地平线
uniform int uGround; uniform vec4 uG;   // 浓、走多远（度）、一块多大、血色
uniform vec3 uVoid, uDeep, uFlesh, uPale, uBlood, uLava;
#define sm(a, b, x) smoothstep(a, b, x)
float fall(float a, float b, float x) { return 1.0 - smoothstep(b, a, x); }   // a > b：x 越大越小
float F(float n) { return max(1.0, floor(n * uS + 0.5)); }   // 一圈几个来回：跟着视场角变，取整 = 接缝对得上
float noise(vec3 p) { vec3 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); ivec3 k = ivec3(i);
  #define Q(a, b, c) hash(k + ivec3(a, b, c))
  return mix(mix(mix(Q(0,0,0), Q(1,0,0), u.x), mix(Q(0,1,0), Q(1,1,0), u.x), u.y), mix(mix(Q(0,0,1), Q(1,0,1), u.x), mix(Q(0,1,1), Q(1,1,1), u.x), u.y), u.z); }
float fbm(vec3 p, int n) { float s = 0.0, a = 0.5, w = 0.0; for (int i = 0; i < n; i++) { s += a * noise(p); w += a; p = p * 2.03 + vec3(17.0, 31.0, 7.0); a *= 0.5; } return s / w; }
vec3 ring(float a, float r, float y) { return vec3(cos(a) * r * uS, y, sin(a) * r * uS); }
// 最近两个格心的距离差（格子的边 = 0）；N > 0 = x 方向一圈 N 格
float cells(vec2 g, int N) { vec2 ip = floor(g); float f1 = 9.0, f2 = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 c = ivec2(ip) + ivec2(i, j); int cx = N > 0 ? ((c.x % N) + N) % N : c.x;
    float d = length(vec2(c) + 0.15 + 0.7 * vec2(hash(ivec3(cx, c.y, 5)), hash(ivec3(cx, c.y, 8))) - g); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  return f2 - f1; }
// ── 绸：一张薄绸 = 很多根线，这里直接算「这个像素盖住了多少根」，线挤的地方（折边）自己变亮。E = 参考屏上的仰角（度），pe = 一个像素几度
void silk(float a, float E, float pe, inout vec2 o) {
  float wpx = max(pe, 0.17);
  for (int k = 0; k < 3; k++) { if (float(k) >= uOpt.x) break;
    vec3 q = k == 0 ? vec3(7.0, 0.0, 8.0) : k == 1 ? vec3(3.5, 4.4, 4.5) : vec3(11.0, 2.1, 12.0); vec2 q2 = k == 0 ? vec2(0.2, 1.0) : k == 1 ? vec2(0.15, 0.7) : vec2(0.12, 0.25);
    float p = q.y, A2 = F(2.0) * a, A3 = F(3.0) * a, A4 = F(4.0) * a;
    float mid = q.x + 3.4 * sin(A2 + p) + 2.1 * sin(A3 + p * 1.7) + 0.9 * sin(F(7.0) * a + p * 3.0), tw = 0.9 * sin(A3 + p) + 0.7 * sin(F(5.0) * a - p * 2.0);
    float open = 0.55 + 0.45 * sin(A2 + p * 2.3), glow = sm(0.55, 1.0, 0.5 + 0.5 * sin(A2 + p + 0.6)), fade = 0.3 + 0.7 * sm(-0.5, 0.8, sin(A2 + p * 1.9) * 0.6 + sin(A3 - p) * 0.5);
    mid *= uOpt.y; float wd = q.z * open * uOpt.y, e = E; if (abs(e - mid) > wd * 0.95 + wpx) continue;
    float lo = e - wpx * 0.5, hi = e + wpx * 0.5, y0 = 0.0; vec2 acc = vec2(0.0); const int N = 72;
    for (int n = 0; n <= N; n++) { float t = float(n) / float(N) * 2.0 - 1.0, y1 = mid + wd * (sin(t * 2.2 + tw * 2.0) * 0.62 + 0.28 * sin(t * 5.0 + A4 + p));
      if (n > 0) { float l = min(y0, y1), h = max(y0, y1), len = h - l, c = len < 1e-4 ? step(lo, l) * step(l, hi) : max(0.0, min(h, hi) - max(l, lo)) / len, tm = t - 1.0 / float(N);
        acc += c * (1.0 - tm * tm) * vec2(1.0, q2.y * glow * sm(0.35, 0.95, -tm) * 2.6); }
      y0 = y1; }
    o += uAmt.x * q2.x * fade * 190.0 * (0.17578 / wpx) / float(N) * acc; } }
// ── 焰幕：下摆沿一条弯弯的线，往上烧、往上散
void veil(float a, float E, inout vec2 o) { for (int k = 0; k < 3; k++) {
    vec3 q = k == 0 ? vec3(3.0, 0.3, 15.0) : k == 1 ? vec3(6.0, 2.6, 20.0) : vec3(1.5, 4.6, 9.0); vec2 q2 = k == 0 ? vec2(0.75, 0.8) : k == 1 ? vec2(0.34, 0.3) : vec2(0.6, 0.8); float p = q.y;
    float fold = a + (0.16 * sin(F(3.0) * a + p) + 0.07 * sin(F(8.0) * a + p * 2.0)) / uS, hem = q.x + uOpt.z + 2.6 * sin(F(2.0) * a + p) + 1.5 * sin(F(5.0) * a + p * 2.0);
    float pres = sm(0.4, 0.9, 0.5 + 0.32 * sin(F(2.0) * a + p * 1.3) + 0.26 * sin(F(3.0) * a - p)); if (pres <= 0.0) continue;
    float h = q.z * (0.45 + 0.9 * noise(ring(fold, 9.0, p))), warm = sm(0.5, 0.8, noise(ring(fold, 4.5, 40.0 + p))), u = (E - hem) / h; if (u < -0.1 || u > 3.0) continue;
    float s = sm(-0.07, 0.05, u), up = max(0.0, u); vec3 r = ring(fold + 0.03 / uS * sin(u * 4.0 + p + F(6.0) * a), 34.0, 0.0);
    float str = 0.45 + 0.85 * noise(vec3(r.x, u * 0.7 + p * 9.0, r.z)) * (0.6 + 0.6 * noise(vec3(r.x * 2.7, u * 0.5, r.z * 2.7)));
    o += uAmt.y * pres * s * str * vec2(q2.x * exp(-up * 1.9), q2.y * warm * exp(-up * 11.0) * 0.9); } }
// ── 烟：揉过两遍，裂缝里透出血色
void smoke(float a, float E, inout vec2 o) { float e = E * D; if (e < -0.02 || e > 1.25) return; float env = uAmt.z * sm(-0.02, 0.07, e) * exp(-max(0.0, e - 0.1) * 3.1);
  vec3 b = ring(a + e * 0.35 / uS, 2.1, e * 2.2); float q = fbm(b, 4), s = fbm(vec3(b.x + 3.2 * q, b.y * 1.1 + 9.0 - q * 1.5, b.z + 2.6 * q), 5), v = fbm(vec3(b.x * 1.5 + 4.0 * s, b.y * 1.5 + 2.0 * q, b.z * 1.5 + 30.0), 4), rg = 1.0 - abs(2.0 * v - 1.0), c = sm(0.9, 1.0, rg);
  o += env * vec2(sm(0.46, 0.82, s) * (0.5 + 0.8 * sm(0.6, 1.0, rg)), uOpt.w * c * c * sm(0.44, 0.6, s) * sm(0.5, 0.62, q) * fall(0.45, 0.05, e) * 0.9); }
// ── 兽皮：高度图（大褶 + 鳞甲 + 细皱），光擦着照；a 和 e 都是参考屏上的弧度
vec2 hideH(float a, float e) { vec3 b = ring(a + e * 0.5 / uS, 2.6, e * 2.6), w = b * 0.9; float q = fbm(w, 3), q2 = fbm(w + vec3(9.0, 5.0, 0.0), 3), m = fbm(vec3(b.x * 1.1 + 2.4 * q, b.y * 2.3 + 2.8 * q2, b.z * 1.1 + 2.4 * q), 3), fold = 1.0 - abs(2.0 * m - 1.0);
  float NC = F(150.0), cell = TAU / 150.0, g = cells(vec2(a / TAU * NC + 9.0 * (q - 0.5), e / cell * 0.8 + 9.0 * (q2 - 0.5)), int(NC));
  return vec2((fold * 5.5 + sm(0.0, 0.38, g) * 0.42 * (0.35 + 0.65 * sm(0.3, 0.7, q)) + 0.16 * noise(ring(a, 60.0, e * 60.0))) * cell, (1.0 - sm(0.0, 0.13, g)) * (0.35 + 0.65 * fall(0.75, 0.3, fold))); }
void hide(float a, float E, float px, inout vec2 o) { float e = E * D; if (e < -0.01 || e > 1.1) return; float env = uAmt.w * sm(-0.5, 3.0, E) * exp(-max(0.0, e - 7.0 * D) * 4.2), d = max(px, 0.0015);   // 黑水那一版用的：皮画在天上
  vec2 n = -vec2(hideH(a + d / uS, e).x - hideH(a - d / uS, e).x, hideH(a, e + d).x - hideH(a, e - d).x) / (2.0 * d); float l = length(vec3(n, 1.0));
  float lit = max(0.0, (n.x * -0.45 + n.y * 0.85 + 0.05) / l), sp = pow(max(0.0, (n.x * -0.36 + n.y * 0.62 + 0.7) / l), 18.0), pa = 0.12 + 0.88 * sm(0.42, 0.66, fbm(ring(a, 1.5, e * 2.0 + 4.0), 3));
  o += env * vec2(pa * (lit * lit * 1.15 + sp * 0.6), hideH(a, e).y * sm(0.58, 0.78, fbm(ring(a + 0.7, 2.2, e * 3.0 + 20.0), 3)) * sm(0.42, 0.68, noise(ring(a, 26.0, e * 26.0))) * exp(-max(0.0, e) * 5.0) * 0.9); }
// ── 一只兽的肚子里：真的几何（米）、正确的透视，地平线上下是同一个曲面（user 12-16「地平线以上的兽皮也是用透视正确化」「我说的不是不做透视压扁，而是做正确的透视……做一个 dome 的几何体」）。
//    人站在正中，眼高 uDome.x；地是平的，到离墙 uDome.z 的地方用半径 uDome.z 的圆弧翘起来，接上半径 uDome.y 的半球顶。每个像素一条视线和它求交，花纹按交点的三维位置取（没有接缝、不拉伸）。
//    形状 = 一个半球扣在一块平地上，交界清清楚楚、漏一道红光（user 12-16「我还是看不见地板呀！我说了多少遍了，我们是个半圆形的 dome」；0.3.51 把墙根做成 8 米的大弧，墙和地糊在一起）。
//    半球小，交界才落在视线下方够低的地方（atan(眼高 ÷ 半径)，7.5 米 = 15°），地板看得见、也不太扁。
uniform vec3 uDome;
void domeHit(float e, out vec2 p, out vec2 t) { float h = uDome.x, R = uDome.y, q = uDome.z, R0 = R - q; vec2 d = vec2(cos(e), sin(e));   // p = (离中轴多远, 多高)，t = 沿剖面往上的方向
  if (e < 0.0 && h * d.x <= -d.y * R0) { p = vec2(-h * d.x / d.y, 0.0); t = vec2(1.0, 0.0); return; }
  vec2 o = vec2(-R0, h - q); float k = dot(o, d), z = k * k - dot(o, o) + q * q; if (z > 0.0) { p = vec2(0.0, h) + d * (-k + sqrt(z)); if (p.y <= q && p.x >= R0) { vec2 u = (p - vec2(R0, q)) / q; t = vec2(-u.y, u.x); return; } }
  o = vec2(0.0, h - q); k = dot(o, d); p = vec2(0.0, h) + d * (-k + sqrt(k * k - dot(o, o) + R * R)); vec2 u = (p - vec2(0.0, q)) / R; t = vec2(-u.y, u.x); }
float cells3(vec3 g) { ivec3 ip = ivec3(floor(g)); float f1 = 9.0, f2 = 9.0;   // 三维的格子，曲面切过去就是一块块的皮
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec3 c = ip + ivec3(i, j, k); int s = c.z * 57 + 5; float d = length(vec3(c) + 0.15 + 0.7 * vec3(hash(ivec3(c.xy, s)), hash(ivec3(c.xy, s + 19)), hash(ivec3(c.xy, s + 38))) - g); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  return f2 - f1; }
// w = 离缝多远（格子的差值，没量过宽度）。皮的高度（米）：low = 1 墙根和地上（大块的皮）→ 0 高处（横着的大褶 + 小鳞）。y = 缝里有多深，z = 多苍白
vec4 skinH(vec3 P, float low) { vec3 w = P * 0.19; float q = fbm(w, 3), q2 = fbm(w + vec3(9.0, 5.0, 0.0), 3), C = uG.z; vec3 r = vec3(q, q2, q) - 0.5;
  float g = cells3(P / C + 2.4 * r), g2 = cells3(P / C * 3.1 + 5.0 * r.yxz + 40.0), fo = 0.0; bool cr = uGround == 1;
  if (low < 0.98) { float m = fbm(vec3(P.x * 0.21 + 2.4 * q, P.y * 0.44 + 2.8 * q2, P.z * 0.21 + 2.4 * q), 3); fo = 1.0 - abs(2.0 * m - 1.0); }
  float plate = cr ? 0.3 * sm(0.02, 0.22, g) + 0.1 * noise(P / C * 4.0) : 0.34 * sqrt(sm(0.0, 0.5, g));
  return vec4(2.6 * fo * (1.0 - 0.7 * low) + C * plate * mix(0.45, 1.0, low) + C * 0.06 * sm(0.0, 0.2, g2) * mix(1.6, 1.0, low), 1.0 - sm(0.012, cr ? 0.085 : 0.06, g), 0.7 + 0.3 * sm(0.3, 0.7, q2), g); }
float beastK() { return max(1.0, floor(uS + 0.5)); }
void beast(float a, float e, float px, inout vec2 o) { float k = beastK(), a2 = a * k, e2 = clamp(e * k, -1.55, 1.55); vec2 p, t; domeHit(e2, p, t);   // 视场角窄（S 大）：一圈重复 k 次、角度放大 k 倍，皮块在屏上照样那么大；45–60° 时 k = 1，就是原样的透视
  float R0 = uDome.y - uDome.z, fl = 1.0 - sm(0.05, 0.75, p.y), low = max(fl, 0.75 * exp(-p.y / 1.6));   // fl = 是不是地板；low = 大块的皮有多少
  float env = mix(uAmt.w * exp(-max(0.0, p.y - 1.5) / 2.6), uG.x * sm(uG.y * 0.25, uG.y, p.x), fl); if (env < 0.003) return;   // 墙往上暗下去；地板走到离脚边 uG.y 米才开始暗
  vec3 ca = vec3(cos(a2), 0.0, sin(a2)), P = ca * p.x + vec3(0.0, p.y, 0.0), T1 = vec3(-ca.z, 0.0, ca.x), T2 = ca * t.x + vec3(0.0, t.y, 0.0); float s = max(px * k * length(p - vec2(0.0, uDome.x)), 0.02);
  vec4 h = skinH(P, low), d1 = skinH(P + T1 * s, low) - skinH(P - T1 * s, low), d2 = skinH(P + T2 * s, low) - skinH(P - T2 * s, low); vec2 n = -vec2(d1.x, d2.x) / (2.0 * s);
  float gs = length(vec2(d1.w, d2.w)) / (2.0 * s) * uG.z; h.y = 1.0 - sm(0.012, uGround == 1 ? 0.075 : 0.055, h.w * 1.3 / max(gs, 0.12));   // 缝的宽度在曲面上量：格子的墙和曲面几乎贴着的地方，不除一下会摊成一大团
  float l = length(vec3(n, 1.0));
  vec2 L = vec2(-0.45, 0.85); float lit = max(0.0, (dot(n, L) + 0.12) / l), sp = pow(max(0.0, (dot(n, L * 0.7) + 0.74) / l), 20.0), f = sm(0.42, 0.7, fbm(P * 0.22 + vec3(0.0, 4.0, 0.0), 3)), pa = mix(0.06 + 0.94 * f, 0.5 + 0.5 * f, fl);   // pa：墙有的地方亮出来、有的沉进黑里；地板处处看得见
  float base = fl * (uGround == 1 ? 0.35 : 0.6), body = h.z * (base + lit * mix(1.5 * lit, 1.7, low) + sp * 0.5) * (1.0 - 0.88 * h.y), hot = h.y * sm(0.52, 0.72, fbm(P * 0.34 + 33.0, 3)) * mix(0.3, 1.0, low);
  o += env * vec2(pa * body, hot * uG.w); }
vec2 sky(float a, float e, float px) { vec2 o = vec2(0.0); float E = e * uS / D;
  if (uAmt.x > 0.0) silk(a, E, px * uS / D, o); if (uAmt.y > 0.0) veil(a, E, o); if (uAmt.z > 0.0) smoke(a, E, o); if (uAmt.w > 0.0) hide(a, E, px * uS, o); return o; }
void main() { float a = gl_FragCoord.x / uSize.x * TAU, px = PI / uSize.y, e = PI * 0.5 - gl_FragCoord.y * px, E = e * uS / D, m = 1.0; vec2 o = vec2(0.0); if (uGround > 0) E = (e + atan(uDome.x, uDome.y - uDome.z * 0.4) / beastK()) * uS / D;   // 兽皮：红光在墙和地的交界上，不在地平线上
  if (uGround > 0) beast(a, e, px, o); else if (e >= 0.0) o = sky(a, e, px); else { m = uG.x * exp(E / 7.0); if (m > 0.002) o = sky(a, -e * 1.6, px); }
  float line = uGlow.y * (0.34 * exp(-pow(abs(E) / 0.16, 0.8)) + 0.05 * exp(-abs(E) / (E > 0.0 ? 5.0 : 2.5))) * (0.35 + 0.65 * sm(-0.6, 1.0, sin(F(2.0) * a + 0.9) * 0.6 + sin(F(1.0) * a) * 0.4));
  float d = 1.0 - exp(-o.x * 1.15), h = 1.0 - exp(-o.y * 1.5 * uGlow.x); vec3 col = d < 0.5 ? mix(uDeep, uFlesh, d * 2.0) : mix(uFlesh, uPale, d * 2.0 - 1.0);
  vec3 v = uVoid + m * (col * d * 0.62 * (1.0 - 0.75 * h) + mix(uBlood, uLava, sm(0.45, 0.95, h)) * h * 0.95) + line * (uBlood * 0.8 + uFlesh * 0.25);
  oColor = vec4(floor(255.0 * pow(v, vec3(1.0 / 2.2)) + hash(ivec3(gl_FragCoord.xy, 1))) / 255.0, 1.0); }`;   // 加一格以内的噪声再取整，暗部不出圈
const MAXC = 512;   // 圆的清单是一张 MAXC × 2 的 RGBA32F 贴图（只读、最近邻，WebGL2 一定有）：视场角窄的时候一圈要几百个圆，uniform 放不下
const CIRCLES = HEAD + `
uniform int uN; uniform highp sampler2D uList;   // 第 0 行 uC、第 1 行 uK。uC = 圆心方向 xyz、半径（弧度）；uK = 哪一种、什么颜色、多浓、种子
uniform vec3 uZenith, uHorizon, uFloor, uMain, uLight, uWhite, uPale; uniform float uPrint;   // 1 = 叠色：圆相交的地方两层颜色相乘，像印刷
uniform float uMirror, uFlat, uPanel;   // uPanel = 1：uC = 平板朝哪个方位、圆心在板上的横、高、半径（眼睛到板 = 1）
vec3 paint(vec3 dir, vec3 c, float px, float keep) { float w = px * 0.75;
  for (int i = 0; i < uN; i++) { vec4 Ci = texelFetch(uList, ivec2(i, 0), 0), Ki = texelFetch(uList, ivec2(i, 1), 0); vec3 q = Ci.xyz; float R = Ci.w, kd = Ki.x, u, aw; vec2 q2;   // q2 = 圆自己的坐标（半径 = 1）
    if (uPanel > 0.5) { vec3 n = vec3(cos(q.x), 0.0, sin(q.x)), s = vec3(-n.z, 0.0, n.x); float f = dot(dir, n); if (f < 0.08) continue; q2 = (vec2(dot(dir, s), dir.y) / f - q.yz) / R; u = length(q2); aw = w / (f * f) / R; if (u > 1.0 + aw * 2.0) continue; }
    else { float ch = length(dir - q); if (ch > R * 1.02 + w * 2.0) continue; u = 2.0 * asin(min(1.0, ch * 0.5)) / R; aw = w / R; vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), q)), sy = cross(q, sx); q2 = vec2(dot(dir, sx), dot(dir, sy)) / R; }
    #define BAND(lo, hi) (smoothstep(lo - aw, lo + aw, u) * (1.0 - smoothstep(hi - aw, hi + aw, u)))
    float th = atan(q2.y, q2.x) / TAU + 0.5, cv = 0.0;
    if (kd > 4.5) { float t = Ki.w * TAU; cv = BAND(-1.0, 1.0) * smoothstep(0.68 - aw, 0.68 + aw, length(q2 - (kd > 5.5 ? 0.46 : 0.22) * vec2(cos(t), sin(t)))); }   // 偏心的环：一边厚一边薄，洞是真的洞
    else if (kd < 0.5) cv = BAND(-1.0, 1.0);                                   // 实心
    else if (kd < 1.5) cv = BAND(0.62 + 0.2 * Ki.w, 1.0);              // 圆环（镂空）
    else if (kd < 2.5) cv = max(max(BAND(0.9, 1.0), BAND(0.6, 0.78) * 0.75), max(BAND(0.44, 0.48), BAND(-1.0, 0.26)));   // 同心圆
    else if (kd < 3.5) { float n = 36.0, k = (fract(th * n) - 0.5) / n * TAU * 0.93; cv = 1.0 - smoothstep(0.032 - aw, 0.032 + aw, length(vec2(k, u - 0.93))); cv = max(cv, BAND(0.5, 0.74) * 0.8); }   // 一圈小点 + 环
    else { float n = 3.0, s = fract(th * n + Ki.w), g = aw / max(u, 0.1) / TAU * n; cv = BAND(0.8, 1.0) * smoothstep(0.0, g * 2.0, s) * (1.0 - smoothstep(0.72 - g * 2.0, 0.72, s)); cv = max(cv, BAND(0.64, 0.68)); cv = max(cv, BAND(-1.0, 0.4) * 0.6); }   // 断开的环
    vec3 col = Ki.y < 0.5 ? uMain : Ki.y < 1.5 ? uLight : Ki.y < 2.5 ? uWhite : uPale; c = mix(c, uPrint > 0.5 ? c * col : col, cv * Ki.z * keep); }
  return c; }
void main() { float px = PI / uSize.y, a = gl_FragCoord.x / uSize.x * TAU, e = PI * 0.5 - gl_FragCoord.y * px, E = e * uS / D; vec3 dir = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), c;
  if (e >= 0.0) c = paint(dir, mix(uHorizon, uZenith, smoothstep(0.0, 34.0, E)), px, 1.0);
  else { float k = uFlat > 0.5 ? uMirror : uMirror * exp(E / 9.0); c = paint(dir * vec3(1.0, -1.0, 1.0), uFlat > 0.5 ? uFloor : mix(uHorizon, uFloor, smoothstep(0.0, 26.0, -E)), uFlat > 0.5 ? px : px * 2.5, k); }   // 地 = 上了釉的白，倒影很淡
  if (uFlat < 0.5) c = mix(c, uWhite, 0.85 * exp(-abs(E) / 0.35) + 0.25 * exp(-abs(E) / 3.0));
  oColor = vec4(floor(255.0 * c + (uFlat > 0.5 ? 0.5 : hash(ivec3(gl_FragCoord.xy, 1)))) / 255.0, 1.0); }`;
// 摆圆：大的少、淡、压在地平线附近；中的围着大的；小的成串。黄金比例错开，不扎堆也不整齐
function layout(k, S) {
  let s = (k.seed * 7919) >>> 0; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return ((s ^ s >>> 15) >>> 0) / 4294967296; };
  for (let i = 0; i < 8; i++) R();
  const C = [], K = [], G = 0.6180339887, add = (az, el, r, kind, col, al) => { if (C.length >= MAXC) return; const e = el * D / S; C.push([Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az), r * D / S]); K.push([kind, col, al * k.alpha, R()]); };
  if (k.style === "flat" && k.clusters) {   // 一簇 = 一个大圆 + 一两个和它相交的 + 几颗小的；簇和簇离得远，中间空着，只飘几颗小的（user「圆的分布太均匀了，我们应该有些圆相交，然后有些地方留出比较大的空间」）
    const z = k.size, cs = [], dots = [], dist = (p, q) => Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) / D;
    const vec = (az, el) => [Math.cos(el * D) * Math.cos(az), Math.sin(el * D), Math.cos(el * D) * Math.sin(az)], put = (az, el, r, kind, col) => { if (el > -0.8 * r / S) add(az, el * S, r, kind, col, 1 / k.alpha); };
    const off = (p, ang, d) => [p[0] + Math.cos(ang) * d / S * D / Math.max(0.2, Math.cos(p[1] * D)), Math.min(86, p[1] + Math.sin(ang) * d / S)];   // 从 p 往 ang 方向挪 d 度（参考屏）
    // 一层一层地放（每层隔 34°，第一层贴着地平线），每层按方位分格、格里随机错开：转到哪边都有东西，又不整齐（0.3.51 随机撒，有一段方位是空的）
    for (let el0 = 8, row = 0; el0 / S < 80 && cs.length < Math.floor(MAXC / 12); el0 += 34, row++) { const m = Math.max(1, Math.round(k.clusters * S * Math.cos(el0 / S * D))), a0 = R();
      for (let i = 0; i < m; i++) { const az = (i + a0 + (R() - 0.5) * 0.4) / m * TAU, el = (el0 + (R() - 0.5) * (row ? 16 : 10)) / S; cs.push({ az, el, v: vec(az, el) }); } }
    const n = cs.length;
    cs.forEach((c, i) => { const r = (13 + 7 * R()) * z, p = [c.az, c.el], a0 = R() * TAU; put(p[0], p[1], r, [5, 0, 5, 0, 6][i % 5], [1, 3, 0, 1, 3][i % 5]);   // 主圆：偏心环、实心，偶尔一个月牙
      const m = 1 + (i % 2 ? 1 : 0) + (R() > 0.6 ? 1 : 0); for (let q = 0; q < m; q++) { const r2 = r * (0.34 + 0.34 * R()), t = a0 + q * (2 + R()), d = r + r2 * (0.1 + 0.35 * R()); let o = off(p, t, d); for (let w = 1; w < 16 && o[1] * S < r2 * 1.08; w++) o = off(p, t + w * 0.4, d);   // 小的不许被地平线切开：半个环加上倒影就是一只眼睛
        put(o[0], o[1], r2, q === 1 ? 5 : 0, [0, 1, 3][(i + q) % 3]); }   // 跨在主圆的边上，不套在里面
      for (let q = 0; q < 3; q++) { dots.push([p, a0 + 2.2, r, 0.8 + 1.8 * R() * R(), [0, 1, 1][q]]); } });
    // 小点最后放，碰到别的圆就换地方：压在大圆上会叠成深色的一点，像瞳孔（user「尽量不要让它们看得像眼睛」）
    const free = (az, el, r) => C.every((c) => dist(vec(az, el), c) * D > c[3] + (r + 0.8) * D / S), dot = (pick, r, col) => { for (let t = 0; t < 30; t++) { const o = pick(); if (o[1] * S > r * 1.3 && free(o[0], o[1], r)) { put(o[0], o[1], r, 0, col); return; } } };
    for (const [p, ang, r, rr, col] of dots) dot(() => off(p, ang + R() * 2.4, r * (1.15 + 0.6 * R())), rr, col);
    for (let i = 0; i < n * 2; i++) dot(() => [R() * TAU, Math.asin(R() * 0.95) / D], 0.6 + 1.5 * R() * R(), [1, 0][i % 2]);
    return { C, K };
  }
  if (k.style === "flat" && k.spread) {   // 撒满上半球：每放一个，试很多个位置，挑离别的圆最远的那个；高低按球面的面积匀着来，不都趴在地平线上
    const z = k.size, W = k.white !== false, total = k.large * 1.5 + k.medium + k.small, f = Math.min(S * S, (MAXC - 4) / total), n = [k.large, k.medium, k.small].map((x) => Math.max(1, Math.round(x * f))), put = [];
    const place = (r, elMin, pad) => { let best = null, score = -1e9; for (let t = 0; t < 200; t++) { const az = R() * TAU, el = Math.asin(Math.sin(elMin * D) + (Math.sin(82 * D) - Math.sin(elMin * D)) * R()) / D, e = el * D, v = [Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)];
        let m = 1e9; for (const q of put) { const d = Math.acos(Math.min(1, v[0] * q.v[0] + v[1] * q.v[1] + v[2] * q.v[2])) / D * 1; m = Math.min(m, d - (q.r + r) / S - pad / S); }
        const sc = Math.min(m, 6 * R()) ; if (sc > score) { score = sc; best = { az, el, r, v }; } }   // 让得开就行，不追求最远（最远 = 排得太整齐）
      put.push(best); return best; };
    const at = (p, r, kind, col) => add(p.az, p.el * S, r, kind, col, 1 / k.alpha);   // add 里高度会除以 S，这里的高度已经是真的角度
    const big = []; for (let i = 0; i < n[0]; i++) big.push(place((13 + 6 * ((i * G) % 1)) * z, 2, k.gap));
    big.forEach((p, i) => { const solid = i % 3 === 1, col = [1, 0, 3, 1, 3][i % 5]; at(p, p.r, solid ? 0 : 5, col);
      if (solid) { const t = R() * TAU, o = p.r * 0.28 / S; at({ az: p.az + Math.cos(t) * o * D / Math.max(0.25, Math.cos(p.el * D)), el: p.el + Math.sin(t) * o }, p.r * 0.56, 0, W ? 2 : col === 3 ? 1 : 3); } });
    for (let i = 0; i < n[1]; i++) { const r = 2.6 + 3 * R(); at(place(r, 3, 2), r, i % 3 === 1 ? 5 : 0, [0, 1, 3, 1][i % 4]); }
    for (let i = 0; i < n[2]; i++) { const r = 0.7 + 1.1 * R(); at(place(r, 2, 1), r, 0, [0, 1, 1][i % 3]); }
    return { C, K };
  }
  if (k.style === "flat" && k.panel) {   // 立着的平板：大圆牌一块接一块围一圈，小一点的实心圆和大圆同一块板、靠着一边
    const T = (deg) => Math.tan(deg * D / S), z = k.size, put = (az, x, y, r, kind, col) => { if (C.length < MAXC) { C.push([az, x, y, r]); K.push([kind, col, 1, R()]); } }, n = [k.large, k.medium, k.small].map((x) => Math.max(1, Math.round(x * S)));
    for (let i = 0; i < n[0]; i++) { const az = (i + 0.5 + (R() - 0.5) * 0.3) / n[0] * TAU, r = T(Math.min(17 + 8 * R(), 25) * z), y = r * (0.1 + 0.5 * R()), t = R() * TAU, hole = i % 2 === 0;
      put(az, 0, y, r, hole ? 5 : 0, [1, 0, 3, 0, 1, 3][i % 6]); if (!hole) put(az, Math.cos(t) * r * 0.3, y + Math.sin(t) * r * 0.3, r * 0.58, 0, i % 6 === 5 ? 1 : 3); }
    for (let i = 0; i < n[1]; i++) put((i * G + 0.11 + 0.04 * R()) * TAU, 0, T(5 + 12 * R()), T(4 + 3.5 * R()), i % 3 === 1 ? 5 : 0, [0, 1, 3, 1][i % 4]);
    for (let i = 0; i < n[2]; i++) put((i * G * 1.7 + 0.03 * R()) * TAU, 0, T(3 + 16 * R()), T(0.9 + 1.2 * R()), 0, [0, 1, 1][i % 3]);
    return { C, K };
  }
  if (k.style === "flat") {   // 大的几个撑满画面、被地平线切掉一截；每个大圆里靠着一边放一个小一点的实心圆；中、小的只有几颗。颜色轮着来，深的那个绿少用
    const z = k.size, W = k.white !== false, put = (az, el, r, kind, col) => add(az, el, r * z, kind, col, 1 / k.alpha), n = [k.large, k.medium, k.small].map((x) => Math.max(1, Math.round(x * S)));
    for (let i = 0; i < n[0]; i++) { const az = (i + 0.5 + (R() - 0.5) * 0.35) / n[0] * TAU, el = 1 + 9 * R(), r = 15 + 8 * R(), t = R() * TAU, kind = i % 2 ? 0 : 5;
      put(az, el, r, kind, [3, 0, 1][i % 3]); if (kind === 0) put(az + Math.cos(t) * r * z * 0.3 * D / S, el + Math.sin(t) * r * z * 0.3, r * 0.6, 0, (W ? [2, 3, 2] : [0, 3, 3])[i % 3]); }
    for (let i = 0; i < n[1]; i++) put((i * G + 0.11 + 0.04 * R()) * TAU, 4 + 12 * R(), 3.6 + 2.6 * R(), i % 3 === 1 ? 5 : 0, [0, 1, W ? 2 : 3, 1][i % 4]);
    for (let i = 0; i < n[2]; i++) put((i * G * 1.7 + 0.03 * R()) * TAU, 3 + 15 * R(), 0.9 + 1.1 * R(), 0, [0, W ? 2 : 1, 1][i % 3]);
    return { C, K };
  }
  const nL = Math.round(k.large * S), nM = Math.round(k.medium * S), nS = Math.round(k.small * S);
  for (let i = 0; i < nL; i++) add((i + 0.5 + (R() - 0.5) * 0.4) / nL * TAU, 2 + 9 * R(), 9 + 6 * R(), [2, 1, 4, 2, 1][i % 5], i % 3 === 2 ? 0 : 1, i % 3 === 2 ? 0.3 : 0.5);
  for (let i = 0; i < nM; i++) add((i * G % 1 + 0.02 * R()) * TAU, 3 + 14 * R(), 2.2 + 2.8 * R(), [1, 3, 0, 2, 4][i % 5], i % 4 === 2 ? 2 : i % 2, i % 4 === 2 ? 0.8 : 0.55);
  for (let i = 0; i < nS; i++) add((i * G * 1.7 % 1 + 0.03 * R()) * TAU, 1.5 + 19 * R() * R(), 0.35 + 1.1 * R(), i % 3 === 0 ? 1 : 0, i % 5 === 1 ? 2 : 0, 0.75);
  return { C, K };
}
const list = (C, K) => { const f = new Float32Array(MAXC * 8); C.forEach((r, i) => f.set(r, i * 4)); K.forEach((r, i) => f.set(r, (MAXC + i) * 4)); return { name: "uList", w: MAXC, h: 2, data: f }; };
const accepts = (s) => !!s && (!!s.flesh || !!s.circles);
function prepare(spec, size) {
  const S = Math.tan(22.5 * D) / Math.tan(size.fovY / 2), c = spec.colors;
  if (spec.circles) { const flat = spec.circles.style === "flat", { C, K } = layout({ alpha: 1, size: 1, ...spec.circles }, S);
    return { key: "soft-circles", fs: CIRCLES, count: C.length, ints: { uN: C.length }, texture: list(C, K), uniforms: { uSize: [size.w, size.h], uS: S, uMirror: spec.circles.mirror, uFlat: flat ? 1 : 0, uPanel: spec.circles.panel ? 1 : 0, uPrint: spec.circles.print ? 1 : 0, uPale: rgb(c.pale ?? c.light), uZenith: rgb(flat ? c.sky : c.zenith), uHorizon: rgb(flat ? c.sky : c.horizon), uFloor: rgb(c.floor), uMain: rgb(c.main), uLight: rgb(c.light), uWhite: rgb(c.white) } }; }
  const f = spec.flesh, g = spec.ground, kind = ["mirror", "crack", "pale"].indexOf(g.kind); if (kind < 0) throw new Error(`不认识的地面：${g.kind}`);
  return { key: "soft-flesh", fs: FLESH, ints: { uGround: kind }, uniforms: { uSize: [size.w, size.h], uS: S, uAmt: [f.silk, f.veil, f.smoke, f.hide], uOpt: [f.silk_sheets, f.silk_height, f.veil_lift, f.smoke_heat], uGlow: [f.heat, f.line], uG: [g.strength, g.reach, g.cell, g.heat], uDome: g.dome ?? [2, 7.5, 0.6], uVoid: lin(c.void ?? "#0c0909"), uDeep: lin(c.deep), uFlesh: lin(c.flesh), uPale: lin(c.pale), uBlood: lin(c.blood), uLava: lin(c.lava) } };
}
function bind(gl, prog, p) { const at = (n) => gl.getUniformLocation(prog, n);
  for (const [n, v] of Object.entries(p.uniforms)) if (typeof v === "number") gl.uniform1f(at(n), v); else gl[`uniform${v.length}fv`](at(n), v);
  for (const [n, v] of Object.entries(p.ints)) gl.uniform1i(at(n), v); 
  if (p.texture) { const t = gl.createTexture(), q = p.texture; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, q.w, q.h, 0, gl.RGBA, gl.FLOAT, q.data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.uniform1i(at(q.name), 1); gl.activeTexture(gl.TEXTURE0);
    return () => gl.deleteTexture(t); }   // 画完叫一下
  return () => {}; }
globalThis.SoftSky = { accepts, prepare, bind };
})();
