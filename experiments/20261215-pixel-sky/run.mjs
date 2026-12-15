// experiments/20261215-pixel-sky/run.mjs —— 像素天的快速预览：不开 app，直接把涂装车间的配方烘成全景图，再按屏幕的视野和分辨率切几个视角拼成一张。
// created 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 52 件：user「你就专门写几个不同的天空盒子」「先找一个顺手的环境」）。
// 用法：node experiments/20261215-pixel-sky/run.mjs <输出文件夹> [配方 id ...]（不写 = 涂装车间里所有 pixel = true 的配方）
//   环境变量 SCREEN=gba|nds|psp（默认 gba：240×160、视野 45°）。每个配方出两张：<id>-pano.png（全景，烘出来的原样）、<id>-views.png（八个视角，每格放大 3 倍）。
// 和引擎对齐的地方（改了引擎要回来对）：
//   · 烘的映射 = src/minccino/providers/three/env-sky.ts 的 skyFs（第 0 行 = 正上方；ph = (u − 0.5)·2π，th = v·π，方向 = (sinθ·sinφ, cosθ, −sinθ·cosφ)，y 朝上）；
//   · 大小 = env-sky.ts 的 PixelSky.size：每弧度格数 t = (屏幕竖着的像素数 ÷ 2) ÷ tan(视野 ÷ 2)，宽 = round(2πt ÷ 16)·16，高 = 宽 ÷ 2；
//   · 取样 = paper-shader.ts 的背景：世界 z 朝上 → 实验室 (x, z, −y)，dirToEquirect，最近邻。
// 视角里叠的网格是参考：z = 0 平面上 1 单位一格，眼睛高度照工作台相机的起始值（离目标 4、仰角 asin(1/|(0.9,−1.4,1)|)，约 2 单位高）。
import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENV_RECIPES } from "../../src/minccino/paintshop/index.ts";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
function loadPlaywright() {
  try { return createRequire(path.join(repo, "package.json"))("playwright"); } catch { /* 往上找兄弟仓 */ }
  for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) { const wp = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(wp)) return createRequire(wp)("playwright"); }
  throw new Error("找不到 playwright");
}

const SCREENS = { gba: { w: 240, h: 160 }, nds: { w: 256, h: 192 }, psp: { w: 480, h: 272 } };
const screen = SCREENS[process.env.SCREEN ?? "gba"];
const FOV = 45 * Math.PI / 180;
const tpr = (screen.h / 2) / Math.tan(FOV / 2);
const PW = Math.round(2 * Math.PI * tpr / 16) * 16, PH = PW / 2;

const out = process.argv[2]; if (!out) throw new Error("用法：run.mjs <输出文件夹> [配方 id ...]");
mkdirSync(out, { recursive: true });
const ids = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(ENV_RECIPES).filter((k) => ENV_RECIPES[k].pixel && !ENV_RECIPES[k].world);

// 八个视角：俯视（工作台默认）、稍抬、平视、仰看；各两个方向
const DIR = { x: 0.9, y: -1.4, z: 1.0 }, L = Math.hypot(DIR.x, DIR.y, DIR.z);
const pitch0 = -Math.asin(DIR.z / L) * 180 / Math.PI, yaw0 = Math.atan2(-DIR.y, -DIR.x) * 180 / Math.PI;
// HEADINGS=1：换成同一个俯仰角（默认俯视；PITCH=-10 之类可改）转一圈的八个朝向，每 45° 一张（user 12-15「得看一下不同heading的效果」）
const HEADING_PITCH = process.env.PITCH ? Number(process.env.PITCH) : pitch0;
const VIEWS = process.env.HEADINGS ? [0, 45, 90, 135, 180, 225, 270, 315].map((h) => [HEADING_PITCH, yaw0 + h, `朝向 +${h}°`]) : [[pitch0, yaw0, "默认俯视"], [pitch0, yaw0 + 150, "默认俯视·转 150°"], [-10, yaw0, "稍抬"], [-10, yaw0 + 150, "稍抬·转 150°"],
  [0, yaw0, "平视"], [0, yaw0 + 150, "平视·转 150°"], [18, yaw0, "仰看"], [18, yaw0 + 150, "仰看·转 150°"]];
const EYE_H = 4 * DIR.z / L;

const VS = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
const bakeFs = (r) => `#version 300 es
precision highp float;
uniform vec3 uSunDir; uniform vec2 uSize;
out vec4 oColor;
${r.glsl}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float ph = (uv.x - 0.5) * 6.2831853, th = uv.y * 3.14159265, st = sin(th);
  oColor = vec4(${r.fn}(vec3(st * sin(ph), cos(th), -st * cos(ph)), uSunDir), 1.0);
}`;
const viewFs = `#version 300 es
precision highp float;
uniform sampler2D uSky; uniform vec2 uRes; uniform float uPitch, uYaw, uFov, uEyeH;
out vec4 oColor;
vec2 dirToEquirect(vec3 d) { return vec2(atan(d.x, -d.z) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265); }
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  float t = tan(uFov / 2.0);
  vec3 f = vec3(cos(uPitch) * cos(uYaw), cos(uPitch) * sin(uYaw), sin(uPitch));   // 世界 z 朝上
  vec3 r = normalize(cross(f, vec3(0.0, 0.0, 1.0))), u = cross(r, f);
  vec3 d = normalize(f + r * q.x * t * uRes.x / uRes.y + u * q.y * t);
  vec2 uv = dirToEquirect(vec3(d.x, d.z, -d.y));
  ivec2 sz = textureSize(uSky, 0);
  vec3 c = texelFetch(uSky, ivec2(min(floor(uv * vec2(sz)), vec2(sz) - 1.0)), 0).rgb;
  if (d.z < 0.0) {   // 参考网格：z = 0 平面上 1 单位一格
    vec2 g = vec2(d.x, d.y) * (uEyeH / -d.z);
    vec2 a = abs(fract(g + 0.5) - 0.5) / max(fwidth(g), vec2(1e-4));
    float line = 1.0 - min(min(a.x, a.y), 1.0);
    c = mix(c, vec3(0.25, 0.3, 0.25), line * 0.5 * (1.0 - smoothstep(6.0, 16.0, length(g))));
  }
  oColor = vec4(c, 1.0);
}`;

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  await page.setContent("<canvas id=c></canvas>");
  for (const id of ids) {
    const r = ENV_RECIPES[id]; if (!r) throw new Error(`没有这个配方：${id}`);
    const res = await page.evaluate(({ vs, fs, viewFs, PW, PH, views, sw, sh, fov, eyeH }) => {
      const cv = document.getElementById("c"), gl = cv.getContext("webgl2", { preserveDrawingBuffer: true });
      const prog = (f) => {
        const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
        const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
      };
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      // ① 烘全景（RGBA8、最近邻，和 PixelSky 一样）
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PW, PH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const pb = prog(fs); gl.useProgram(pb);
      gl.uniform2f(gl.getUniformLocation(pb, "uSize"), PW, PH); gl.uniform3f(gl.getUniformLocation(pb, "uSunDir"), 0.5, 0.7, -0.5);
      gl.viewport(0, 0, PW, PH); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const px = new Uint8Array(PW * PH * 4); gl.readPixels(0, 0, PW, PH, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const toUrl = (w, h, data, flip, scale) => {   // 读回的第 0 行在下；全景要第 0 行（正上方）在上 = 不翻
        const c2 = document.createElement("canvas"); c2.width = w * scale; c2.height = h * scale; const x = c2.getContext("2d"); x.imageSmoothingEnabled = false;
        const im = new ImageData(w, h); for (let y = 0; y < h; y++) { const sy = flip ? h - 1 - y : y; im.data.set(data.subarray(sy * w * 4, (sy + 1) * w * 4), y * w * 4); }
        const c1 = document.createElement("canvas"); c1.width = w; c1.height = h; c1.getContext("2d").putImageData(im, 0, 0);
        x.drawImage(c1, 0, 0, w * scale, h * scale); return c2;
      };
      const pano = toUrl(PW, PH, px, false, 1).toDataURL();
      // ② 八个视角
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); cv.width = sw; cv.height = sh;
      const pv = prog(viewFs); gl.useProgram(pv); gl.bindTexture(gl.TEXTURE_2D, tex);
      const S = 3, gap = 8, cols = 2, rows = Math.ceil(views.length / cols);
      const sheet = document.createElement("canvas"); sheet.width = cols * sw * S + (cols + 1) * gap; sheet.height = rows * (sh * S + 22) + (rows + 1) * gap;
      const sx = sheet.getContext("2d"); sx.fillStyle = "#222"; sx.fillRect(0, 0, sheet.width, sheet.height); sx.imageSmoothingEnabled = false; sx.font = "14px sans-serif"; sx.fillStyle = "#ddd";
      views.forEach(([pitch, yaw, name], i) => {
        gl.viewport(0, 0, sw, sh);
        gl.uniform2f(gl.getUniformLocation(pv, "uRes"), sw, sh); gl.uniform1f(gl.getUniformLocation(pv, "uPitch"), pitch * Math.PI / 180);
        gl.uniform1f(gl.getUniformLocation(pv, "uYaw"), yaw * Math.PI / 180); gl.uniform1f(gl.getUniformLocation(pv, "uFov"), fov); gl.uniform1f(gl.getUniformLocation(pv, "uEyeH"), eyeH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const v = new Uint8Array(sw * sh * 4); gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, v);
        const c = toUrl(sw, sh, v, true, S), col = i % cols, row = Math.floor(i / cols);
        const x0 = gap + col * (sw * S + gap), y0 = gap + row * (sh * S + 22 + gap);
        sx.fillText(`${name}（俯仰 ${pitch.toFixed(0)}°）`, x0, y0 + 15); sx.drawImage(c, x0, y0 + 22);
      });
      return { pano, views: sheet.toDataURL() };
    }, { vs: VS, fs: bakeFs(r), viewFs, PW, PH, views: VIEWS, sw: screen.w, sh: screen.h, fov: FOV, eyeH: EYE_H });
    const save = (name, url) => writeFileSync(path.join(out, name), Buffer.from(url.split(",")[1], "base64"));
    save(`${id}-pano.png`, res.pano); save(`${id}-views.png`, res.views);
    console.log(`${id}：全景 ${PW}×${PH}，视角 8 个 → ${out}`);
  }
} finally { await browser.close(); }
