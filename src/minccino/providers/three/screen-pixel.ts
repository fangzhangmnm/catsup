// minccino/backend/three/screen-pixel.ts —— 风格那条路的两遍全屏：像素描边（后处理挂点）+ 整数倍最近邻放大（屏幕一刀的第一块屏）。
// 像素描边的 GLSL 照实验室公用件 `ShaderLab.pixelOutline`（lab/core.js，user 10-28 调过的判法和线色）移植；改的只有两处：
//   ① CatsUp 有正交相机：内部深度跳变的「按对面那格外推」在透视下用 1/z（屏幕上仿射）、正交下用 z 本身（也仿射）；透视那支和实验室逐字一样。
//   ② 背景格：实验室靠清屏色，这里小图清成全零、背景色在这遍补上（渲染目标里 three 不给背景做色彩换算，自己补最稳）。
// 描边那遍把小图的深度一起写进描边后的那张（gl_FragDepth）：排在描边之后画的辅助几何（stage 1）照样被模型挡。
// 放大那遍按需把小图的深度写回画布：只有这一帧有原分辨率的辅助几何（resolution native，缺省没有）才写——不写省一遍全屏深度带宽。
// edited 2026-12-10 by Claude Fable 5.2：放大那一遍只认屏幕的旋钮（面板的号、反射屏的两色、缝、回字格、壳的两色和深浅），不再认哪台机器；描边那一遍末尾的量化认档数、抖不抖、色深；加残影。
// edited 2026-12-10 by Claude Opus 5.5（屏幕效果：铺满也有壳）：铺满时有壳 = 画布扣掉四边各 4 CSS 像素之后放得下几整格就几整格、居中（user 12-10「有塑料壳的时候像素的开始点不要slop」：
//   画面从壳的内沿整格开始，不被壳盖掉半格），余下的都是下陷框，画布最外 1 像素是斜面；屏里四边照样压暗。相机照旧用视口偏移裁那一块，拾取对得上。
// edited 2026-12-10 by Claude Opus 5.5：屏幕补全成实验室的八种（CRT 电视 / 显示器、背光 TFT、GB、GBA、卡西欧、方块机；残影、机框没搬），固定屏居中放大、四周黑边。
// 放大两种外观（屏幕一刀）：none = 最近邻；crt-tv = 实验室 lab/app.js SCREEN_FS 的 CRT 电视（复合视频的色度横糊、电子束横向连续、荧光粉的晕、
// 越亮越粗的扫描线、荫罩三色条、四角暗、关着的荧光屏是深灰）——**弧面先不弯**：叠加层和拾取还没接屏幕的逆变换（不变量 6），弯了就对不上。
// created 2026-10-29 by Claude Opus 5.5（Tron 纪元第 1 步）
import * as THREE from "three";
import type { PixelOutlinePost, QuantizePost, ScreenRecipe } from "../../recipe/index.ts";

const FULLSCREEN_VS = /* glsl */`
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const OUTLINE_FS = /* glsl */`
  precision highp float;
  uniform sampler2D uCol, uDepth;
  uniform vec3 uLineCol, uBg;
  uniform float uLineTint, uNear, uFar, uLineMul;
  uniform bool uInner, uDarkSide, uOrtho, uOn, uInside, uBgTex, uDither;
  uniform vec3 uDark, uLight;
  uniform int uLevels, uBits; uniform float uCurve;   // uCurve = 色阶量化曲线（量化之前对亮度做的伽马；1 = 不动）
  uniform int uWidth;
  // 结构线（绘制工单第 53 刀）：uNormal = 法线小图（视空间、朝镜头那面，xyz × 0.5 + 0.5；a = 1 有面、0 没面）；uStructure = 法线断开处也描（平滑工单第 6 刀：法线只在 evaluated sharp_edge 上断开，这里不判角度；CREASE_EPS 只滤掉浮点误差）
  uniform sampler2D uNormal;
  uniform bool uStructure;
  #define CREASE_EPS 0.002
  #define SLOPE_TOL 3.0
  #define NORMAL_SLOPE_TOL 2.0
  layout(location = 0) out vec4 oColor;   // three r185 的 GLSL3 不再替你定义 gl_FragColor，自己声明输出
  // 量化（颜色轴）：亮度按「暗 → 亮」这一段归一，落到 uLevels 档上（0 = 不分档），每档 = 暗和亮之间的一个颜色；uDither = 档与档之间用 4×4 Bayer 过渡，不开 = 按最近的一档硬切。
  // uBits > 0 = 最后每通道收到这么多位（开着抖动时也照 Bayer 过渡）。函数名照旧叫 dither（描边那一遍的末尾都经过它）。
  vec4 dither(vec4 c, ivec2 p) {
    if (uLevels < 2 && uBits <= 0) return c;
    const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
    float t = uDither ? (B[(p.y & 3) * 4 + (p.x & 3)] + 0.5) / 16.0 : 0.5;
    vec3 o = c.rgb;
    if (uLevels >= 2) {
      vec3 L = vec3(0.299, 0.587, 0.114);
      float y = pow(clamp((dot(o, L) - dot(uDark, L)) / max(dot(uLight, L) - dot(uDark, L), 1e-3), 0.0, 1.0), uCurve);   // 暗色 = 0、亮色 = 1；先过色阶量化曲线
      float n = float(uLevels - 1);
      o = mix(uDark, uLight, min(floor(y * n + t), n) / n);
    }
    if (uBits > 0) { float m = exp2(float(uBits)) - 1.0; if (uLevels < 2) o = pow(max(o, 0.0), vec3(uCurve)); o = min(floor(o * m + t), m) / m; }
    return vec4(o, 1.0);
  }
  float viewZ(float d) { if (uOrtho) return uNear + d * (uFar - uNear); float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / ((uFar + uNear) - z * (uFar - uNear)); }
  // 墨线：模型的边画进小图时透明通道写 0（render3 那几份线材质：不混合、不透明度 0），面 / 网格 / 背景都是 1
  bool inkAt(ivec2 q) { return texelFetch(uCol, q, 0).a < 0.25 && texelFetch(uDepth, q, 0).r < 1.0; }
  vec4 colAt(ivec2 q, float dq) { return dq < 1.0 || uBgTex ? texelFetch(uCol, q, 0) : vec4(uBg, 1.0); }
  const ivec2 K[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  // 法线跳变：p 和往 k 走第 s 格的邻格都有面，法线断开（差过 CREASE_EPS）、又比两侧各自往外一格的变化大 NORMAL_SLOPE_TOL 倍（光滑的曲面一格一格地变 = 不描；明暗断开 = 一下子跳）。
  // 只看 +x、+y 两个方向 = 一条跳变只描一侧、1 格宽（两侧同样远，没有近的那侧可挑）。
  bool creaseAt(ivec2 p, ivec2 k, int s, ivec2 hi) {
    if (k.x + k.y < 0) return false;
    ivec2 q = clamp(p + k * s, ivec2(0), hi);
    vec4 a = texelFetch(uNormal, p, 0), b = texelFetch(uNormal, q, 0);
    if (a.a < 0.5 || b.a < 0.5) return false;
    vec3 na = a.xyz * 2.0 - 1.0, nb = b.xyz * 2.0 - 1.0;
    float j = distance(na, nb);
    if (j < CREASE_EPS) return false;
    vec4 a0 = texelFetch(uNormal, clamp(p - k, ivec2(0), hi), 0), b1 = texelFetch(uNormal, clamp(q + k, ivec2(0), hi), 0);
    float g = max(a0.a > 0.5 ? distance(na, a0.xyz * 2.0 - 1.0) : 0.0, b1.a > 0.5 ? distance(nb, b1.xyz * 2.0 - 1.0) : 0.0);
    return j > NORMAL_SLOPE_TOL * g;
  }
  // p（深度 d）往 k 方向第 s 格：该不该描。outside：描背景那侧（p 是背景 / 远的、邻格是物体 / 近的）；inside：描物体那侧——和线稿同一格
  bool hitAt(ivec2 p, float d, ivec2 k, int s, ivec2 hi) {
    ivec2 q = clamp(p + k * s, ivec2(0), hi);
    float dq = texelFetch(uDepth, q, 0).r;
    bool hit = uInside ? (d < 1.0 && dq >= 1.0) : (d >= 1.0 && dq < 1.0);
    if (d < 1.0 && uInner && dq < 1.0) {
      // 外推对不上多少才算错开：3% + 两侧各自一格的坡度 × SLOPE_TOL（2026-10-30 Opus）——面按坡度往后推（polygonOffset factor）推的量各张面不一样，
      // 侧对镜头的面和旁边那张之间就有一个按坡度算的假台阶；不让开它 = 光滑物体的剪影里侧多描一条点点断断的线（圆锥近看两侧双线）。真的前后错开远大于这个。
      float z = viewZ(d), w = 1.0 / z, dr = texelFetch(uDepth, clamp(p - k * s, ivec2(0), hi), 0).r, dq2 = texelFetch(uDepth, clamp(p + k * (s + 1), ivec2(0), hi), 0).r;
      if (uOrtho) {   // 正交：z 在屏幕上仿射；邻格近（远）4% 以上且外推对不上
        float zq = viewZ(dq), pred = dr < 1.0 ? 2.0 * z - viewZ(dr) : z;
        float tol = 0.03 * z + SLOPE_TOL * max(dr < 1.0 ? abs(z - viewZ(dr)) : 0.0, dq2 < 1.0 ? abs(viewZ(dq2) - zq) : 0.0);
        hit = uInside ? (zq > z * 1.04 && zq - pred > tol) : (zq * 1.04 < z && pred - zq > tol);
      } else {        // 透视：1/z 仿射（实验室原式）
        float wq = 1.0 / viewZ(dq), pred = dr < 1.0 ? 2.0 * w - 1.0 / viewZ(dr) : w;
        float tol = 0.03 * w + SLOPE_TOL * max(dr < 1.0 ? abs(w - 1.0 / viewZ(dr)) : 0.0, dq2 < 1.0 ? abs(1.0 / viewZ(dq2) - wq) : 0.0);
        hit = uInside ? (wq * 1.04 < w && pred - wq > tol) : (wq > w * 1.04 && wq - pred > tol);
      }
    }
    if (!hit && uStructure && d < 1.0) hit = creaseAt(p, k, s, hi);
    return hit;
  }
  bool lineAt(ivec2 q, ivec2 hi) { float dq = texelFetch(uDepth, q, 0).r; for (int i = 0; i < 4; i++) if (hitAt(q, dq, K[i], 1, hi)) return true; return false; }
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(uDepth, 0) - 1;
    float d = texelFetch(uDepth, p, 0).r;
    gl_FragDepth = d;   // 深度跟着写进描边后的那张（排在描边之后的辅助几何要被模型挡）
    vec4 c = colAt(p, d);   // uBgTex：小图已先清成背景色（网格跟内容进小图时，背景上有网格）
    if (!uOn) { oColor = dither(c, p); return; }
    bool line = false; vec3 nb = c.rgb;
    for (int s = 1; s <= 2; s++) {
      if (s > uWidth || line) break;
      for (int i = 0; i < 4; i++) if (!line && hitAt(p, d, K[i], s, hi)) { line = true; nb = uInside ? c.rgb : texelFetch(uCol, clamp(p + K[i] * s, ivec2(0), hi), 0).rgb; }   // inside：线色跟自己这一格（物体）走
    }
    // 清剪影上的碎屑（v0.17.51；user 10-29「像素描边还是有漏的没对齐的像素」「轮子还会闪白」「你给不同的面上不同的颜色就可以啦」）：几乎侧对镜头的面在剪影处只剩 1–2 格厚，
    // 描边吃掉最外一格，厚 2 格的地方里面那格就孤零零露出来（镜头一动换一格 = 闪）。规则：紧挨着描边、不是墨线、看得见的 4 邻格（物体、不是描边、不是墨线）里没有同色的
    // → 改成那些邻格里最多的颜色。只动贴着描边的孤点；墨线靠透明通道记号保护（对角走的墨线 4 邻格本来就不同色）。
    if (!line && uInside && d < 1.0 && !inkAt(p)) {
      bool touches = false, same = false; vec3 cand[4]; int n = 0;
      for (int i = 0; i < 4; i++) {
        ivec2 q = clamp(p + K[i], ivec2(0), hi);
        if (q == p || texelFetch(uDepth, q, 0).r >= 1.0) continue;
        if (lineAt(q, hi)) { touches = true; continue; }
        if (inkAt(q)) continue;
        vec3 cq = texelFetch(uCol, q, 0).rgb;
        if (distance(cq, c.rgb) < 0.01) { same = true; break; }
        cand[n] = cq; n++;
      }
      if (touches && !same && n > 0) {
        int best = 0, bestN = 0;
        for (int i = 0; i < 4; i++) { if (i >= n) break; int m = 0; for (int j = 0; j < 4; j++) { if (j >= n) break; if (distance(cand[i], cand[j]) < 0.01) m++; } if (m > bestN) { bestN = m; best = i; } }
        c = vec4(cand[best], 1.0);
      }
    }
    if (uDarkSide && dot(c.rgb, vec3(0.299, 0.587, 0.114)) < dot(nb, vec3(0.299, 0.587, 0.114))) nb = c.rgb;
    vec3 lc = uLineMul <= 1.0 ? nb * uLineMul : mix(nb, vec3(1.0), uLineMul - 1.0);
    oColor = dither(line ? vec4(mix(uLineCol, lc, uLineTint), 1.0) : c, p);
  }`;

const UPSCALE_FS = /* glsl */`
  precision highp float;
  uniform sampler2D uCol, uDepth;
  uniform int uMode; uniform vec2 uK; uniform bool uDouble;   // uK = 一格横、竖各几个设备像素；uDouble = CRT 显示器每一行送两遍
  uniform vec2 uSrcSize, uDstSize, uOrigin, uLo, uHi, uCanvas;
  uniform bool uShell, uRing, uFill; uniform float uDpr, uGap, uDepthIn, uFrameW, uVig; uniform vec3 uBacklit;   // 带背光的液晶：颜色留几成、黑抬到多亮（z 不用）；uVig = 屏自己的四角暗（每种面板都一样）
  uniform vec3 uFrame, uBody, uOff, uOn, uDot, uTint; uniform float uReflBlack; uniform ivec2 uChar; uniform bool uBinary;
  uniform float uCorner; uniform int uCutN; uniform vec4 uCut[4]; uniform vec3 uCutCol[4];   // 壳的圆角（占屏短边的比例）、屏上盖着的几块（中心 x、y，宽、高，都是屏的比例，左上 = 0, 0）   // uChar = 按字分格（一个字几列 × 几行点；0 = 不分格）   // uDot = 单色液晶没亮的点；uTint、uReflBlack = 彩色反射屏的偏色、黑
  layout(location = 0) out vec4 oColor;
  // 固定屏外面的塑料壳和屏的压暗（做法照小黑屋 styles.css 的「塑料壳」v3.1.15：屏外一道 6 像素的下陷框，再一圈 1 像素的斜面，左上暗、右下亮；
  // 屏里四边往里压暗 = inset 0 0 36px 30% + 上沿 inset 0 2px 8px 30%）。壳的两色是轴上的值（屏幕轴的 shell）；斜面的明暗照机身色算。宽度是 CSS 像素。
  vec3 hex(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
  float Y(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  // 屏的那块矩形 = uLo–uHi（fc 坐标、设备像素）。固定屏：屏外 6 像素下陷框、再 1 像素斜面、外面机身；
  // 铺满（uFill）：屏和画布边之间都是下陷框，画布最外 1 像素是斜面（画布 = uCanvas，fc 加回 uOrigin 是画布上的坐标）。
  // ---- 显像管（CRT 的三种面板）：没有「液晶嵌在塑料窗里」的内阴影。图像四角是圆的，外面一圈没亮的黑玻璃（荧光粉涂层到玻璃边之间），
  //      玻璃再往外是壳的内沿斜面（上沿背光暗、下沿受光亮），然后是机身。玻璃上一道柔和的反光。弧面变形没做（叠加层和拾取没接屏幕的逆变换，UX 表第 108 件）。
  bool crt() { return uMode == 1 || uMode == 2 || uMode == 6; }
  float roundRect(vec2 p, vec2 lo, vec2 hi, float r) { vec2 c = (lo + hi) * 0.5, h = (hi - lo) * 0.5 - r, q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }   // 到圆角矩形的有向距离（里面 < 0）
  float tubeR() { vec2 S = uHi - uLo; return (uMode == 2 ? 0.0 : 0.045) * min(S.x, S.y); }   // 图像四角的圆角半径：电视、街机的管子四角是圆的；电脑显示器（平面管）图像是方的（user 12-14「VGA不应该有圆角吧」「像ipad了」）
  float glassW() { vec2 S = uHi - uLo; return 0.035 * min(S.x, S.y); }   // 图像外面那圈黑玻璃有多宽
  vec3 glassAt(vec2 fc) {   // 黑玻璃：关着的荧光屏是深灰；越往外越弯，带一点室内的光
    vec2 S = uHi - uLo, su = (fc - uLo) / S;
    float outer = clamp(roundRect(fc, uLo, uHi, tubeR()) / max(glassW(), 1.0), 0.0, 1.0);
    vec3 g = hex(14.0, 15.0, 15.0) + vec3(0.025) * outer * outer + vec3(0.02) * clamp(su.y, 0.0, 1.0);
    return g + vec3(0.05) * smoothstep(0.06, 0.0, abs(su.x * 0.55 + su.y - 1.25)) * (1.0 - outer * 0.5);   // 左上一道斜的反光
  }
  vec3 crtShell(vec2 fc) {
    float gw = glassW(), r = tubeR(), lip = 7.0 * uDpr;
    float dg = roundRect(fc, uLo - gw, uHi + gw, uMode == 2 ? 0.25 * gw : r + gw);   // 离玻璃的外沿多远（设备像素）；电脑显示器的壳开口只带一点点圆
    if (dg < 0.0) return glassAt(fc);
    if (dg < lip) {   // 壳的内沿：一圈斜面朝里卷，上沿背光暗、下沿受光亮、贴着玻璃那一线最暗
      vec2 c = (uLo + uHi) * 0.5; float up = (fc.y - c.y) / max(uHi.y - c.y + gw, 1.0);   // GL 坐标 y 朝上
      float t = dg / lip;
      vec3 shade = mix(uBody * 0.45, uBody * 1.12, clamp(0.5 - 0.5 * up, 0.0, 1.0));
      return mix(uBody * 0.25, shade, smoothstep(0.0, 0.35, t));
    }
    return uBody;
  }
  float cornerR() { vec2 S = uHi - uLo; return uCorner * min(S.x, S.y); }
  vec3 shell(vec2 fc) {
    if (crt()) return crtShell(fc);
    vec2 o = max(uLo - fc, fc - uHi); float d = (uCorner > 0.0 ? roundRect(fc, uLo, uHi, cornerR()) : max(o.x, o.y)) / uDpr;   // 离屏多远（CSS 像素；圆角的屏照圆角量，框跟着圆）
    vec2 g = fc + uOrigin; vec2 eo = min(g, uCanvas - g); bool rim = uFill && min(eo.x, eo.y) / uDpr < 1.0;
    if (uFill ? !rim : d < uFrameW) return uFrame;
    if (rim || d < uFrameW + 1.0) {
      vec2 q = fc - uLo, S = uHi - uLo;
      bool upperLeft = q.x < 0.0 ? (q.y > S.y || -q.x >= q.y - S.y) : q.y > S.y && q.x < S.x;   // GL 坐标 y 朝上：上沿、左沿 = 暗的那一面
      bool dark = Y(uBody) < 0.35;
      return upperLeft ? mix(uBody, dark ? vec3(0.0) : hex(40.0, 38.0, 30.0), dark ? 0.55 : 0.22) : mix(uBody, vec3(1.0), dark ? 0.10 : 0.7);
    }
    return uBody;
  }
  // 屏上的圆角和盖着的几块（手机、平板、手表）：圆角外面是框的颜色，盖着的几块是两头圆的长条；边沿 1.5 个设备像素过渡
  vec3 covered(vec3 col, vec2 fc) {
    if (!uShell) return col;
    if (uCorner > 0.0) col = mix(col, shell(fc), smoothstep(-0.75, 0.75, roundRect(fc, uLo, uHi, cornerR())));   // 圆角外面照壳画（框、斜面、机身都跟着圆）
    vec2 S = uHi - uLo;
    for (int n = 0; n < 4; n++) {
      if (n >= uCutN) break;
      vec4 c = uCut[n]; vec2 cp = uLo + vec2(c.x, 1.0 - c.y) * S, hs = 0.5 * vec2(c.z, c.w) * S;   // GL 坐标 y 朝上，屏的位置 y 朝下
      col = mix(col, uCutCol[n], 1.0 - smoothstep(-0.75, 0.75, roundRect(fc, cp - hs, cp + hs, min(hs.x, hs.y))));
    }
    return col;
  }
  vec3 recess(vec3 col, vec2 fc) {
    if (crt()) {   // 显像管：圆角外面是黑玻璃，图像边沿 1.5 像素软一点（荧光粉涂到边）；玻璃的反光盖在图像上
      float d = roundRect(fc, uLo, uHi, tubeR());
      vec3 glass = glassAt(fc);
      vec2 su = (fc - uLo) / (uHi - uLo);
      vec3 lit = col + vec3(0.04) * smoothstep(0.06, 0.0, abs(su.x * 0.55 + su.y - 1.25));
      return mix(lit, glass, smoothstep(-1.5 * uDpr, 0.0, d));
    }
    if (uDepthIn <= 0.0) return col;   // 屏和壳齐平（depth 0）= 不压暗；压多暗只看壳的 depth（屏嵌得多深），和圆角无关（user 12-15「压暗为什么没法配置，其实不同屏压暗也不一样」）
    vec2 e = min(fc - uLo, uHi - fc) / uDpr;   // 离屏的边多远（CSS 像素）
    float a = 0.6 * uDepthIn;   // depth 0.5 = 三成（这次整理之前所有方角的壳都是三成）
    float a1 = a * (1.0 - smoothstep(0.0, 36.0, min(e.x, e.y)));
    float a2 = a * (1.0 - smoothstep(0.0, 8.0, (uHi.y - fc.y) / uDpr - 2.0));
    return mix(col, hex(20.0, 22.0, 18.0), 1.0 - (1.0 - a1) * (1.0 - a2));
  }
  vec3 vignette(vec3 col, vec2 fc) {   // 屏自己的四角暗：照屏的那块矩形、在线性光里压；1 = 四角暗一半（壳的压暗是 recess）
    if (uVig <= 0.0) return col;
    vec2 v = clamp((fc - uLo) / max(uHi - uLo, vec2(1.0)), 0.0, 1.0) * 2.0 - 1.0;
    return col * pow(max(1.0 - uVig * dot(v, v) * 0.25, 0.0), 1.0 / 2.2);
  }
  vec3 px(ivec2 q) { return texelFetch(uCol, clamp(q, ivec2(0), ivec2(uSrcSize) - 1), 0).rgb; }
  float darkAt(vec2 p) {   // 小图上任一点（双线性）的「通电程度」= 1 − 亮度（反射屏的影子用）
    vec2 q = p - 0.5; ivec2 i = ivec2(floor(q)); vec2 t = fract(q);
    return 1.0 - mix(mix(Y(px(i)), Y(px(i + ivec2(1, 0))), t.x), mix(Y(px(i + ivec2(0, 1))), Y(px(i + ivec2(1, 1))), t.x), t.y);
  }
  void main() {
    vec2 fc = gl_FragCoord.xy - uOrigin;
    if (any(lessThan(fc, vec2(0.0))) || any(greaterThanEqual(fc, uDstSize))) { gl_FragDepth = 1.0; oColor = vec4(uShell ? shell(fc) : vec3(0.0), 1.0); return; }   // 固定屏外面 = 塑料壳（没有壳 = 黑）
    ivec2 i = ivec2(floor(fc / uK));
    gl_FragDepth = texelFetch(uDepth, i, 0).r;
    vec3 col = px(i);
    if (uMode == 0) { col = vignette(col, fc); oColor = vec4(covered(uShell ? recess(col, fc) : col, fc), 1.0); return; }   // 屏里四边压不压暗照壳的 depth（recess 里定）
    vec2 scale2 = uK; float scale = min(uK.x, uK.y);
    vec2 uv = fc / uDstSize, sp = fc / scale2, f = fract(sp);
    // 像素缝（液晶的方格）：宽度是一格的 uGap，按它实际盖住这个屏幕像素的比例画（不按「是 / 不是」一刀切，非整数倍放大时不出条纹）
    vec2 w = 1.0 / scale2;
    vec2 db = 0.5 - abs(f - 0.5);
    vec2 cov = uGap > 0.0 ? min(clamp((0.5 * uGap + 0.5 * w - db) / w, 0.0, 1.0), vec2(uGap / w)) : vec2(0.0);
    float gapCov = max(cov.x, cov.y);
    // 回字格（俄罗斯方块机的像素形状）：外框 + 空一圈 + 实心；1 = 这一点在格子的墨上
    vec2 rq = abs(f - 0.5); float rr = max(rq.x, rq.y), raa = 1.0 / scale;
    float ringShape = max(smoothstep(0.3 - raa, 0.3 + raa, rr) * (1.0 - smoothstep(0.42 - raa, 0.42 + raa, rr)), 1.0 - smoothstep(0.2 - raa, 0.2 + raa, rr));
    if (uMode == 1 || uMode == 2 || uMode == 6) {   // CRT：1 电视（复合视频）、2 电脑显示器、6 接红绿蓝信号的（街机）；弧面不弯：叠加层和拾取没接屏幕的逆变换，UX 表第 108 件
      bool tv = uMode == 1, pc = uMode == 2;
      vec3 l = px(i - ivec2(1, 0)), r = px(i + ivec2(1, 0));
      if (tv) { vec3 blur = (l + 2.0 * col + r) * 0.25; col = vec3(Y(col)) + (blur - vec3(Y(blur))); }   // 复合视频：色度横向糊开（红绿蓝分开走线的两种没有）
      float bl = tv ? 0.45 : pc ? 0.2 : 0.3;
      col = mix(col, f.x < 0.5 ? l : r, bl * 0.5 * smoothstep(0.0, 0.5, abs(f.x - 0.5)));   // 电子束横向连续
      float yS = Y(col);
      vec3 lc = pow(max(col, 0.0), vec3(2.2));   // 下面按线性光算
      vec3 halo = pow((l + r + px(i + ivec2(0, 1)) + px(i - ivec2(0, 1))) * 0.25, vec3(2.2));
      lc += max(halo - lc, 0.0) * (tv ? 0.18 : pc ? 0.08 : 0.14);   // 荧光粉的一圈晕
      // 扫描线：越亮越粗，总亮度不变。电脑显示器点距细、行数多，平常看不见；每一行送两遍时一个像素上下两条、中间一道细暗缝
      float lineY = pc && uDouble ? fract(sp.y * 2.0) : f.y, linePx = pc && uDouble ? scale2.y * 0.5 : scale2.y;
      float beam = mix(tv ? 0.3 : pc ? 0.42 : 0.26, 0.8, smoothstep(0.12, 0.85, yS));
      float scan = exp(-pow((lineY - 0.5) / beam, 2.0) * 1.2), scanMean = min(1.0, beam * 1.62);
      float scanAmt = tv ? 0.25 : pc ? (uDouble ? 0.2 : 0.0) : 0.4;
      lc *= mix(1.0, scan / scanMean, scanAmt * smoothstep(1.5, 3.0, linePx));
      int m = int(fc.x) % 3;
      vec3 mask = m == 0 ? vec3(1.0, 0.7, 0.7) : m == 1 ? vec3(0.7, 1.0, 0.7) : vec3(0.7, 0.7, 1.0);
      if (tv && (int(fc.y) % 2) == 1) mask = mask.gbr;
      lc *= mix(vec3(1.0), mask / 0.8, tv ? 0.12 : pc ? 0.0 : 0.14);   // 荫罩（电视、街机）；电脑显示器的栅格看不见
      float floorLift = pc ? 0.005 : 0.015;
      col = pow(lc, vec3(1.0 / 2.2)) * (1.0 - floorLift) + floorLift;   // 关着的荧光屏是深灰（电脑显示器的管子黑得多）
    } else if (uMode == 4 || uMode == 7) {   // 没有背光的单色反射屏：画面 = 反光板的颜色（uOff）× 透光率，通电到底 = uOn
      float dc = 1.0 - Y(col);
      if (uBinary) dc = step(0.5, dc);   // 只有两档的屏：点要么亮要么灭
      bool dead = uChar.x > 0 && (i.x % (uChar.x + 1) == uChar.x || i.y % (uChar.y + 1) == uChar.y);   // 按字分格：字和字之间、行和行之间那一列、一行没有点
      if (dead) col = uOff;
      else if (uRing) col = mix(uOff, uOn, ringShape * mix(0.07, 1.0, dc));   // 回字格：没点亮的格子也淡淡印着
      else {
        ivec2 nb = ivec2(f.x < 0.5 ? -1 : 1, f.y < 0.5 ? -1 : 1);
        float dn = cov.x > cov.y ? 1.0 - Y(px(i + ivec2(nb.x, 0))) : 1.0 - Y(px(i + ivec2(0, nb.y)));
        float sd = 0.35 * (dc + dn), d = mix(dc, sd, gapCov);   // 缝的通电程度 ≈ 两边像素的平均 × 0.7
        float ds = darkAt(sp + vec2(-0.35, 0.35));   // 左上那一点的像素投到这里的影子（光从左上来）
        col = mix(mix(uDot, uOn, dc), mix(uOff, uOn, sd), gapCov) * (uMode == 7 ? 1.0 : 1.0 - 0.22 * ds * (1.0 - d));   // 自己发光的屏没有点投在反光板上的影子   // 点里 = 没亮的点 → 亮的点；缝 = 玻璃（没亮的点和玻璃一样时 = 改之前的式子）
      }
    } else if (uMode == 5) {   // 没有背光的彩色反射屏（GBA 那种），按「台灯下、眼睛适应以后」画
      col = vec3(uReflBlack) + pow(mix(vec3(Y(col)), col, 0.82), vec3(1.15)) * uTint;
      col *= uRing ? mix(0.3, 1.0, ringShape) : pow(1.0 - 0.22 * gapCov, 1.0 / 2.2);
    } else if (uMode == 3) {   // 带背光的液晶：黑不是纯黑，像素之间细黑框
      col = vec3(uBacklit.y) + mix(vec3(Y(col)), col, uBacklit.x) * uTint * (1.0 - uBacklit.y);   // uTint = 背光白点的偏色（#ffffff = 不偏）
      col *= uRing ? mix(0.3, 1.0, ringShape) : pow(1.0 - 0.15 * gapCov, 1.0 / 2.2);
    }
    vec2 su = clamp((fc - uLo) / max(uHi - uLo, vec2(1.0)), 0.0, 1.0);   // 在屏的那块矩形里的位置（窗框的影子、反光照它）
    if (uMode == 4 || uMode == 5) {   // 反射屏：房间的光从上面来（上亮下暗），塑料窗上一道斜的反光；屏嵌在窗框下面（壳的 depth）= 上沿、左沿一条软影
      if (uShell && uDepthIn > 0.0) col *= 1.0 - mix(0.2, 0.35, uDepthIn) * min(smoothstep(0.08 * uDepthIn, 0.0, 1.0 - su.y) + 0.6 * smoothstep(0.06 * uDepthIn, 0.0, su.x), 1.0);
      col *= mix(0.9, 1.04, su.y);
      col += vec3(0.03) * smoothstep(0.22, 0.0, abs(su.x * 0.6 + su.y - 1.05));
    }
    col = vignette(col, fc);
    oColor = vec4(covered(uShell ? recess(col, fc) : col, fc), 1.0);
  }`;

// 残影（实验室 lab/app.js 的 GHOST_FS）：在小图上和上一帧混——液晶两头一样慢（混合），荧光粉只是亮的那头慢慢暗下去（取亮）。uK = 上一帧留多少 = exp(−dt / 衰减时间)。
const GHOST_FS = /* glsl */`
  precision highp float;
  uniform sampler2D uCur, uPrev; uniform float uK; uniform bool uPhosphor;
  layout(location = 0) out vec4 oColor;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(uCur, p, 0).rgb, h = texelFetch(uPrev, p, 0).rgb;
    oColor = vec4(uPhosphor ? max(c, h * uK) : mix(c, h, uK), 1.0);
  }`;

/** 铺满时四边至少让给塑料壳多宽（CSS 像素）：最外 1 像素斜面，余下（至少 3 像素，加上凑不满一格的零头）是下陷框。固定屏的框是 6 + 1。 */
export const FILL_SHELL_PX = 4;

/** 法线小图的材质：视空间的法线，翻到朝镜头那面（存的法线朝向不定，见 editor/profile-edges.ts 头），写成 xyz × 0.5 + 0.5、a = 1。 */
const NORMAL_VS = /* glsl */`
  varying vec3 vN; varying vec3 vP; varying float vPersp;
  void main() { vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; vPersp = projectionMatrix[2][3] == -1.0 ? 1.0 : 0.0; gl_Position = projectionMatrix * mv; }`;
const NORMAL_FS = /* glsl */`
  varying vec3 vN; varying vec3 vP; varying float vPersp;
  void main() { vec3 n = normalize(vN); vec3 v = vPersp > 0.5 ? normalize(-vP) : vec3(0.0, 0.0, 1.0); if (dot(n, v) < 0.0) n = -n; gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }`;
const srgbVec = (hex: number): any => new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

/** 小图（颜色 + 深度贴图）+ 描边后的小图 + 两遍全屏。尺寸变了才重建。 */
export class PixelScreen {
  private low: any = null;
  private post: any = null;
  private readonly quadScene: any;
  private readonly quadCam: any;
  private readonly quad: any;
  private readonly outlineMat: any;
  private readonly upscaleMat: any;
  private readonly ghostMat: any;
  /** 残影的两张历史图（小图那么大，轮流写）；fresh = 还没有上一帧（刚建、刚换过大小）。 */
  private hist: any[] | null = null; private hi = 0; private fresh = true;
  /** 小图尺寸（设备像素 ÷ k，向上取整）和放大倍数 k。 */
  w = 0; h = 0; k = 1;
  /** 竖着一格几个设备像素（像素不是方的时候和 k 不一样；方的 = k）。 */
  ky = 1;
  constructor() {
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.outlineMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader: OUTLINE_FS, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true,
      uniforms: { uCurve: { value: 1 }, uLevels: { value: 0 }, uBits: { value: 0 }, uDither: { value: false }, uDark: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() }, uInside: { value: false }, uBgTex: { value: false }, uCol: { value: null }, uDepth: { value: null }, uLineCol: { value: new THREE.Vector3() }, uBg: { value: new THREE.Vector3() }, uLineTint: { value: 1 }, uNear: { value: 0.1 }, uFar: { value: 100 }, uLineMul: { value: 0.42 }, uInner: { value: false }, uDarkSide: { value: false }, uOrtho: { value: false }, uOn: { value: true }, uWidth: { value: 1 }, uNormal: { value: null }, uStructure: { value: false } },
    });
    this.upscaleMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader: UPSCALE_FS, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true,
      uniforms: { uCol: { value: null }, uDepth: { value: null }, uK: { value: new THREE.Vector2(1, 1) }, uDouble: { value: false }, uMode: { value: 0 }, uSrcSize: { value: new THREE.Vector2() }, uDstSize: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() }, uLo: { value: new THREE.Vector2() }, uHi: { value: new THREE.Vector2() }, uCanvas: { value: new THREE.Vector2() }, uFill: { value: false }, uFrameW: { value: 6 }, uShell: { value: false }, uRing: { value: false }, uDpr: { value: 1 }, uGap: { value: 0 }, uBacklit: { value: new THREE.Vector3(1, 0, 0) }, uDepthIn: { value: 0 }, uVig: { value: 0 }, uFrame: { value: new THREE.Vector3() }, uBody: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3(1, 1, 1) }, uOn: { value: new THREE.Vector3() }, uDot: { value: new THREE.Vector3(1, 1, 1) }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uReflBlack: { value: 0 }, uChar: { value: new THREE.Vector2(0, 0) }, uBinary: { value: false }, uCorner: { value: 0 }, uCutN: { value: 0 }, uCut: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uCutCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } },
    });
    this.ghostMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader: GHOST_FS, depthTest: false, depthWrite: false,
      uniforms: { uCur: { value: null }, uPrev: { value: null }, uK: { value: 0 }, uPhosphor: { value: false } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.outlineMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }
  /** 小图左下角在画布上的位置（设备像素，GL 的坐标：左下原点）：铺满 = (0, 0)；固定屏 = 居中。fixed = 这一帧是固定屏（外面有塑料壳）。 */
  ox = 0; oy = 0; fixed = false;
  /** 铺满、四边让给了塑料壳（小图居中、不盖满画布）。 */
  framed = false;
  /** 画布多大（设备像素）：铺满时壳沿着它的边画。 */
  cw = 0; ch = 0;
  /** 按画布（设备像素）和放大倍数（设备像素）准备小图；fixed = 固定屏（小图就这么大，居中摆，放大倍数是给的 k）；
   *  inset = 铺满时四边让给塑料壳的设备像素（> 0 = 小图取放得下的整格数、居中，像素从壳的内沿整格开始）。返回小图的渲染目标（场景画进它）。 */
  prepare(W: number, H: number, k: number, fixed: { readonly width: number; readonly height: number } | null = null, inset = 0, ky = k): any {
    const framed = !fixed && inset > 0;
    const w = fixed ? fixed.width : framed ? Math.max(1, Math.floor((W - 2 * inset) / k)) : Math.max(1, Math.ceil(W / k));
    const h = fixed ? fixed.height : framed ? Math.max(1, Math.floor((H - 2 * inset) / k)) : Math.max(1, Math.ceil(H / k));
    if (!this.low || this.w !== w || this.h !== h) {
      this.low?.dispose(); this.post?.dispose();
      const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
      this.low = new THREE.WebGLRenderTarget(w, h, { ...nearest, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h) });
      this.post = new THREE.WebGLRenderTarget(w, h, { ...nearest, depthBuffer: true });   // 描边那遍写深度，排在描边之后的辅助几何拿它测
      this.w = w; this.h = h;
    }
    this.k = k; this.ky = fixed ? ky : k; this.cw = W; this.ch = H;
    this.fixed = !!fixed; this.framed = framed;
    this.ox = fixed || framed ? Math.floor((W - w * k) / 2) : 0; this.oy = fixed || framed ? Math.floor((H - h * this.ky) / 2) : 0;
    return this.low;
  }
  private normals: any = null;
  /** 法线小图的材质（场景的 overrideMaterial；只画面，render3 那边把别的藏起来）。 */
  readonly normalMat: any = new THREE.ShaderMaterial({ vertexShader: NORMAL_VS, fragmentShader: NORMAL_FS, side: THREE.DoubleSide });
  /** 法线小图（和小图一样大；描边要结构线时才建、才画）。 */
  normalTarget(): any {
    if (!this.normals || this.normals.width !== this.w || this.normals.height !== this.h) {
      this.normals?.dispose();
      this.normals = new THREE.WebGLRenderTarget(this.w, this.h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
    }
    return this.normals;
  }
  /** 描边后的那张小图（辉光合成也写进它）。 */
  get postTarget(): any { return this.post; }
  get lowTarget(): any { return this.low; }
  /** 小图 → 描边（后处理挂点）→ post。 */
  outline(renderer: any, o: { outline: PixelOutlinePost | null; background: number; near: number; far: number; ortho: boolean; bgInTex?: boolean; quantize?: QuantizePost | null }): void {
    const u = this.outlineMat.uniforms, pl = o.outline;
    const q = o.quantize ?? null;
    u.uCurve.value = q && typeof q.curve === "number" && q.curve > 0 ? q.curve : 1; u.uLevels.value = q?.levels ?? 0; u.uBits.value = q?.bits ?? 0; u.uDither.value = !!q?.dither;
    if (q) { u.uDark.value.copy(srgbVec(q.dark)); u.uLight.value.copy(srgbVec(q.light)); }
    u.uBgTex.value = !!o.bgInTex;
    u.uCol.value = this.low.texture; u.uDepth.value = this.low.depthTexture;
    u.uBg.value.copy(srgbVec(o.background)); u.uOn.value = !!pl;
    if (pl) { u.uLineCol.value.copy(srgbVec(pl.color)); u.uLineTint.value = pl.tint; u.uLineMul.value = pl.shade; u.uDarkSide.value = pl.darkSide; u.uInner.value = pl.inner; u.uWidth.value = pl.width; u.uInside.value = pl.side === "inside"; }
    u.uStructure.value = !!pl?.structure && !!this.normals;  u.uNormal.value = this.normals?.texture ?? null;
    u.uNear.value = o.near; u.uFar.value = o.far; u.uOrtho.value = o.ortho;
    this.quad.material = this.outlineMat;
    renderer.setRenderTarget(this.post); renderer.render(this.quadScene, this.quadCam);
  }
  /** 残影：post 和上一帧混进历史图，交回放大那一遍要读的贴图。seconds = 衰减到 1/e 的秒数；dt = 离上一帧多少秒；phosphor = 荧光粉（CRT）那一种。
   *  seconds = 0 = 不混、历史放掉。 */
  ghost(renderer: any, seconds: number, dt: number, phosphor: boolean): any {
    if (!(seconds > 0)) { this.dropHistory(); return this.post.texture; }
    if (!this.hist || this.hist[0].width !== this.w || this.hist[0].height !== this.h) {
      this.dropHistory();
      const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false };
      this.hist = [new THREE.WebGLRenderTarget(this.w, this.h, nearest), new THREE.WebGLRenderTarget(this.w, this.h, nearest)]; this.hi = 0; this.fresh = true;
    }
    const src = this.hist[this.hi], dst = this.hist[1 - this.hi], u = this.ghostMat.uniforms;
    u.uCur.value = this.post.texture; u.uPrev.value = src.texture; u.uK.value = this.fresh ? 0 : Math.exp(-Math.max(0, Math.min(dt, 0.1)) / seconds); u.uPhosphor.value = phosphor;
    this.quad.material = this.ghostMat;
    renderer.setRenderTarget(dst); renderer.render(this.quadScene, this.quadCam);
    this.hi = 1 - this.hi; this.fresh = false;
    return dst.texture;
  }
  private dropHistory(): void { if (this.hist) for (const h of this.hist) h.dispose(); this.hist = null; this.fresh = true; }
  /** 放大回 target（屏幕一刀）：tex = 要放大的那张（描边后的小图，或者残影混过的）；sc = 屏幕的旋钮（面板、缝、回字格、壳）；writeDepth = 把小图的深度写回 target（后面还要按原分辨率画东西时才要）。
   *  固定屏：小图居中摆，外面画塑料壳（没有壳 = 黑；宽度按 dpr 换成 CSS 像素）、深度写最远；有壳时屏里四边压暗。
   *  铺满带壳（prepare 给了 inset）：小图整格、居中，外面到画布边是下陷框、最外 1 像素斜面，屏里四边压暗。 */
  upscale(renderer: any, target: any, tex: any, sc: ScreenRecipe, writeDepth: boolean, dpr = 1): void {
    this.upscaleMat.depthWrite = writeDepth; this.upscaleMat.depthTest = writeDepth;
    const v = this.upscaleMat.uniforms;
    v.uCol.value = tex; v.uDepth.value = this.low.depthTexture; v.uK.value.set(this.k, this.ky);
    v.uMode.value = sc.panel; v.uSrcSize.value.set(this.w, this.h); v.uDstSize.value.set(this.w * this.k, this.h * this.ky); v.uDouble.value = sc.lineDoubling; v.uOrigin.value.set(this.ox, this.oy);
    v.uBacklit.value.set(sc.backlit.saturation, sc.backlit.black, 0); v.uVig.value = sc.vignette; v.uGap.value = sc.gap; v.uRing.value = sc.ring; v.uOff.value.copy(srgbVec(sc.off)); v.uOn.value.copy(srgbVec(sc.on)); v.uDot.value.copy(srgbVec(sc.dot ?? sc.off)); v.uTint.value.copy(srgbVec(sc.reflTint)); v.uReflBlack.value = sc.reflBlack; v.uBinary.value = sc.binary; v.uChar.value.set(sc.charCell?.[0] ?? 0, sc.charCell?.[1] ?? 0);
    v.uShell.value = !!sc.shell; v.uDpr.value = dpr;
    // 屏的那块矩形 = 放大后的整块小图（固定屏、铺满带壳都是整格；壳在它外面）
    v.uLo.value.set(0, 0); v.uHi.value.set(this.w * this.k, this.h * this.ky); v.uCanvas.value.set(this.cw, this.ch); v.uFill.value = this.framed; v.uDepthIn.value = sc.shell?.depth ?? 0;
    if (sc.shell) { v.uFrame.value.copy(srgbVec(sc.shell.frame)); v.uBody.value.copy(srgbVec(sc.shell.body)); }
    const cuts = sc.shell?.cutouts ?? []; v.uCorner.value = sc.shell?.corner ?? 0; v.uCutN.value = Math.min(4, cuts.length);
    cuts.slice(0, 4).forEach((c, n) => { v.uCut.value[n].set(c.x, c.y, c.w, c.h); v.uCutCol.value[n].copy(srgbVec(c.color)); });
    this.quad.material = this.upscaleMat;
    renderer.setRenderTarget(target); renderer.render(this.quadScene, this.quadCam);
  }
  /** 显存估算（血槽位）：小图颜色 + 深度 + 描边后的小图（颜色 + 深度）。 */
  bytes(): number { return this.low ? this.w * this.h * (4 + 4 + 4 + 4 + (this.hist ? 8 : 0)) : 0; }
  /** 只放显存（两张小图）；材质留着，下次 prepare 重建（常驻表 residency.ts 调）。 */
  release(): void { this.low?.dispose(); this.post?.dispose(); this.low = this.post = null; this.w = this.h = 0; this.dropHistory(); }
  dispose(): void { this.low?.dispose(); this.post?.dispose(); this.normals?.dispose(); this.normals = null; this.normalMat.dispose(); this.low = this.post = null; this.dropHistory(); this.outlineMat.dispose(); this.upscaleMat.dispose(); this.ghostMat.dispose(); this.quad.geometry.dispose(); }
}
