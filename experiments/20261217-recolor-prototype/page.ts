// experiments/20261217-recolor-prototype/page.ts —— recolor 的原型页：一个模型、一排色块、一个色轮，拖着颜色模型当场变。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// 打包和跑 = run.mjs。着色两种：无明暗；固定管线光照 = 三维 render-strategies.ts 的 smooth(0.9, "#5a5a5a")、灯跟着相机 (-30, 55)，式子同 paper-shader.ts。不做像素化。
import { mountColorWheel } from "@internal/workbench-elements";
import { swatchesOf, ownerOf, hexLab, labHex, RECOLOR_FS, MAX_SWATCHES, type Swatch } from "./palette.ts";

declare const MODELS: { id: string; name: string; swatches: number; glb: string }[];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view"), gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true })!;

function program(vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) ?? "shader"); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link"); return p;
}
const recolor = program(`#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }`, RECOLOR_FS);
const draw = program(`#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t; uniform mat4 uV, uP; out vec3 vN; out vec2 vT;
void main() { vN = mat3(uV) * n; vT = t; gl_Position = uP * uV * vec4(p, 1.); }`, `#version 300 es
precision highp float; in vec3 vN; in vec2 vT; uniform sampler2D uTex; uniform bool uLit; uniform vec3 uLight; out vec4 o;
void main() { vec3 c = texture(uTex, vT).rgb; if (uLit) { vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; c = mix(c, mix(c * vec3(90. / 255.), c, smoothstep(0., 1., dot(N, uLight) * .5 + .5)), .9); } o = vec4(c, 1.); }`);
const emptyVao = gl.createVertexArray();

// ---- 读 glb（只读这两个模型用得到的：位置、法线、uv、一张图；节点只有缩放和平移）----
interface Model { pos: Float32Array; uv: Float32Array; idx: Uint32Array; vao: WebGLVertexArray; src: WebGLTexture; out: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; rgba: Uint8ClampedArray; center: number[]; radius: number }
async function load(b64: string): Promise<Model> {
  const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), dv = new DataView(b.buffer), jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jl))), bin = 28 + jl;
  const read = (i: number) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as any)[a.type], size = ({ 5126: 4, 5125: 4, 5123: 2, 5121: 1 } as any)[a.componentType], stride = v.byteStride || n * size, at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const get = (o: number) => (a.componentType === 5126 ? dv.getFloat32(o, true) : size === 4 ? dv.getUint32(o, true) : size === 2 ? dv.getUint16(o, true) : dv.getUint8(o)), r = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) r[k * n + c] = get(at + k * stride + c * size); return r; };
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const node of j.nodes) if (node.mesh !== undefined) for (const q of j.meshes[node.mesh].primitives) {
    const base = pos.length / 3, s = node.scale ?? [1, 1, 1], t = node.translation ?? [0, 0, 0]; read(q.attributes.POSITION).forEach((x, i) => pos.push(x * s[i % 3] + t[i % 3]));
    nrm.push(...read(q.attributes.NORMAL)); uv.push(...read(q.attributes.TEXCOORD_0)); for (const x of read(q.indices)) idx.push(x + base);
  }
  const lo = [0, 1, 2].map((a) => Math.min(...pos.filter((_, i) => i % 3 === a))), hi = [0, 1, 2].map((a) => Math.max(...pos.filter((_, i) => i % 3 === a)));
  const iv = j.bufferViews[j.images[0].bufferView], at = bin + (iv.byteOffset ?? 0);
  const bmp = await createImageBitmap(new Blob([b.subarray(at, at + iv.byteLength)], { type: j.images[0].mimeType }), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), w = bmp.width, h = bmp.height;
  const src = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);   // 不经 2D 画布：半透明的 texel 会被预乘改掉
  const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, 0);
  const rgba = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  // 没画的地方往外铺 8 圈最近的颜色，平滑取样时接缝不渗黑（alpha 留 0，取色块时不算）
  const full = new Uint8Array(rgba), has = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) has[i] = rgba[i * 4 + 3]! > 0 ? 1 : 0;
  for (let r = 0; r < 8; r++) { const add: number[] = []; for (let i = 0; i < w * h; i++) if (!has[i]) { const x = i % w; for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (k >= 0 && k < w * h && has[k]) { full.set(full.subarray(k * 4, k * 4 + 3), i * 4); add.push(i); break; } } for (const i of add) has[i] = 1; }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, full); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  const out = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); [pos, nrm, uv].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx), vao, src, out, fbo, w, h, rgba: new Uint8ClampedArray(rgba.buffer), center: lo.map((x, a) => (x + hi[a]!) / 2), radius: Math.hypot(...lo.map((x, a) => hi[a]! - x)) / 2 };
}

// ---- 状态：色块是唯一真相，改过的颜色只记在 colors 里 ----
interface Open { model: Model; swatches: Swatch[]; from: string[]; colors: string[]; picked: number; yaw: number; pitch: number; dist: number; pan: [number, number] }
const opened = new Map<string, Open>(); let cur: Open, curId = "", lit = true, peek = false, dirty = true, stale = true;
function take(o: Open, k: number): void { o.swatches = swatchesOf(o.model.rgba, k); o.from = o.swatches.map((s) => labHex(s.center)); o.colors = [...o.from]; o.picked = 0; }
async function open(id: string): Promise<void> {
  if (!opened.has(id)) { const m = MODELS.find((x) => x.id === id)!, o: Open = { model: await load(m.glb), swatches: [], from: [], colors: [], picked: 0, yaw: 0.45, pitch: 0.12, dist: 1, pan: [0, 0] }; take(o, m.swatches); opened.set(id, o); }
  cur = opened.get(id)!; curId = id; changed(true);
}
function changed(rows = false): void { stale = true; if (rows) panel(); else paintRows(); }

// ---- 画 ----
const FOV = 30 * Math.PI / 180;
function camera(): { V: number[]; P: number[]; eye: number[]; right: number[]; up: number[]; fwd: number[]; tan: number; asp: number } {
  const o = cur, asp = canvas.width / canvas.height, tan = Math.tan(FOV / 2), D = o.model.radius / Math.sin(FOV / 2) * o.dist * (asp < 0.8 ? 0.8 / asp : 1);
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), back = [sy * cp, sp, cy * cp], right = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp];
  const at = o.model.center.map((c, i) => c - right[i]! * o.pan[0] - up[i]! * o.pan[1]), eye = at.map((c, i) => c + back[i]! * D), dot = (a: number[]) => -(a[0]! * eye[0]! + a[1]! * eye[1]! + a[2]! * eye[2]!);
  const n = D * 0.01, f = D * 4;
  return { eye, right, up, fwd: back.map((x) => -x), tan, asp, V: [right[0]!, up[0]!, back[0]!, 0, right[1]!, up[1]!, back[1]!, 0, right[2]!, up[2]!, back[2]!, 0, dot(right), dot(up), dot(back), 1], P: [1 / (tan * asp), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (n + f) / (n - f), -1, 0, 0, 2 * n * f / (n - f), 0] };
}
const u = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);
const LIGHT = ((az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)])(-30 * Math.PI / 180, 55 * Math.PI / 180);
function recolorPass(): void {
  const { model: m, swatches: s, from, colors } = cur; gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.viewport(0, 0, m.w, m.h); gl.disable(gl.DEPTH_TEST); gl.useProgram(recolor); gl.bindVertexArray(emptyVao); gl.bindTexture(gl.TEXTURE_2D, m.src);
  gl.uniform1i(u(recolor, "uN"), s.length); gl.uniform3fv(u(recolor, "uFeat"), s.flatMap((x) => x.feat)); gl.uniform3fv(u(recolor, "uFrom"), s.flatMap((x) => x.center)); gl.uniform3fv(u(recolor, "uTo"), colors.flatMap(hexLab)); gl.uniform1iv(u(recolor, "uEdited"), colors.map((c, i) => (!peek && c !== from[i] ? 1 : 0)));
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, m.out); gl.generateMipmap(gl.TEXTURE_2D);
}
function frame(): void {
  requestAnimationFrame(frame); if (!cur) return;
  const r = Math.min(devicePixelRatio, 3), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; dirty = true; }
  if (stale) { recolorPass(); stale = false; dirty = true; } if (!dirty) return; dirty = false;
  const c = camera(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clearColor(0.93, 0.925, 0.905, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(draw);
  gl.uniformMatrix4fv(u(draw, "uV"), false, c.V); gl.uniformMatrix4fv(u(draw, "uP"), false, c.P); gl.uniform1i(u(draw, "uLit"), lit ? 1 : 0); gl.uniform3fv(u(draw, "uLight"), LIGHT);
  gl.bindTexture(gl.TEXTURE_2D, cur.model.out); gl.bindVertexArray(cur.model.vao); gl.drawElements(gl.TRIANGLES, cur.model.idx.length, gl.UNSIGNED_INT, 0);
}

// ---- 点模型 = 选中那一格归的色块；拖 = 转；两指 / 滚轮 = 缩放、平移 ----
function pick(x: number, y: number): void {
  const b = canvas.getBoundingClientRect(), c = camera(), nx = ((x - b.left) / b.width * 2 - 1) * c.tan * c.asp, ny = (1 - (y - b.top) / b.height * 2) * c.tan, d = c.fwd.map((f, i) => f + c.right[i]! * nx + c.up[i]! * ny), { pos, uv, idx, rgba, w, h } = cur.model;
  let best = Infinity, hit: number[] | null = null; const P = (i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!], sub = (a: number[], e: number[]) => a.map((v, i) => v - e[i]!), cross = (a: number[], e: number[]) => [a[1]! * e[2]! - a[2]! * e[1]!, a[2]! * e[0]! - a[0]! * e[2]!, a[0]! * e[1]! - a[1]! * e[0]!], dot = (a: number[], e: number[]) => a[0]! * e[0]! + a[1]! * e[1]! + a[2]! * e[2]!;
  for (let i = 0; i < idx.length; i += 3) { const [A, B, C] = [idx[i]!, idx[i + 1]!, idx[i + 2]!], p = P(A), e1 = sub(P(B), p), e2 = sub(P(C), p), q = cross(d, e2), det = dot(e1, q); if (Math.abs(det) < 1e-12) continue;
    const s = sub(c.eye, p), a = dot(s, q) / det, r = cross(s, e1), g = dot(d, r) / det, t = dot(e2, r) / det; if (a < 0 || g < 0 || a + g > 1 || t <= 0 || t >= best) continue; best = t; hit = [0, 1].map((k) => uv[A * 2 + k]! * (1 - a - g) + uv[B * 2 + k]! * a + uv[C * 2 + k]! * g); }
  if (!hit) return; const wrap = (v: number, n: number) => Math.min(n - 1, Math.floor((v - Math.floor(v)) * n)), at = (wrap(hit[1]!, h) * w + wrap(hit[0]!, w)) * 4; select(ownerOf(cur.swatches, rgba[at]!, rgba[at + 1]!, rgba[at + 2]!));
}
const fingers = new Map<number, { x: number; y: number }>(); let moved = 0;
canvas.addEventListener("pointerdown", (e) => { if (!fingers.size) moved = 0; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size > 1) moved = 99; });
canvas.addEventListener("pointermove", (e) => {
  const p = fingers.get(e.pointerId); if (!p || !cur) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, unit = 2 * cur.model.radius * cur.dist / canvas.clientHeight; moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 1) { if (e.shiftKey || e.buttons === 4) { cur.pan[0] += dx * unit; cur.pan[1] -= dy * unit; } else if (moved > 4) { cur.yaw -= dx * 0.01; cur.pitch = Math.max(-1.5, Math.min(1.5, cur.pitch + dy * 0.01)); } }
  else if (fingers.size === 2) { const o = [...fingers].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (b > 1) zoom(a / b); cur.pan[0] += dx / 2 * unit; cur.pan[1] -= dy / 2 * unit; }
  p.x = e.clientX; p.y = e.clientY; dirty = true;
});
const lift = (e: PointerEvent) => { if (fingers.delete(e.pointerId) && e.type === "pointerup" && moved <= 4 && !fingers.size) pick(e.clientX, e.clientY); };
canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
const zoom = (f: number) => { cur.dist = Math.max(0.15, Math.min(4, cur.dist * f)); dirty = true; };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (cur) zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });

// ---- 面板 ----
const wheel = mountColorWheel({ value: "#888888", emit: (v) => { cur.colors[cur.picked] = v; changed(); }, text: { svPad: "饱和度和明度", hue: "色相", hex: "颜色：#rrggbb" } });
$("wheel").append(wheel.el);
function select(i: number): void { cur.picked = i; wheel.update(cur.colors[i]!); paintRows(); }
function panel(): void {
  for (const [box, on] of [["models", curId], ["shading", lit ? "lit" : "flat"]] as const) for (const b of $(box).querySelectorAll("button")) b.classList.toggle("on", b.dataset.id === on);
  $("count").textContent = String(cur.swatches.length);
  $("swatches").replaceChildren(...cur.swatches.map((s, i) => { const b = document.createElement("button"); b.className = "swatch"; b.innerHTML = `<i></i><b></b><span>${Math.max(1, Math.round(s.share * 100))}%</span>`; b.title = "左边的小块 = 原来的颜色"; b.onclick = () => select(i); return b; })); select(Math.min(cur.picked, cur.swatches.length - 1));
}
function paintRows(): void {
  [...$("swatches").children].forEach((el, i) => { (el.children[0] as HTMLElement).style.background = cur.from[i]!; (el.children[1] as HTMLElement).style.background = cur.colors[i]!; el.classList.toggle("on", i === cur.picked); });
  $<HTMLButtonElement>("reset-one").disabled = cur.colors[cur.picked] === cur.from[cur.picked]; $<HTMLButtonElement>("reset-all").disabled = cur.colors.every((c, i) => c === cur.from[i]);
}
for (const m of MODELS) { const b = document.createElement("button"); b.textContent = m.name; b.dataset.id = m.id; b.onclick = () => void open(m.id); $("models").append(b); }
for (const b of $("shading").querySelectorAll("button")) b.onclick = () => { lit = b.dataset.id === "lit"; dirty = true; panel(); };
for (const [id, d] of [["less", -1], ["more", 1]] as const) $(id).onclick = () => { const k = cur.swatches.length + d; if (k < 2 || k > MAX_SWATCHES) return; take(cur, k); changed(true); };
$("reset-one").onclick = () => { cur.colors[cur.picked] = cur.from[cur.picked]!; changed(true); };
$("reset-all").onclick = () => { cur.colors = [...cur.from]; changed(true); };
const hold = (on: boolean) => () => { peek = on; stale = true; }; $("peek").addEventListener("pointerdown", (e) => { $("peek").setPointerCapture(e.pointerId); hold(true)(); }); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) $("peek").addEventListener(t, hold(false));
document.addEventListener("contextmenu", (e) => e.preventDefault());

/** 对拍用（run.mjs）：照给的改法换，交出换完的贴图和取到的色块。 */
(window as any).__probe = { state: () => ({ id: curId, from: cur.from, colors: cur.colors, picked: cur.picked, lit }), texture(edits: Record<string, string>) { const keep = cur.colors; cur.colors = cur.from.map((c, i) => edits[i] ?? c); recolorPass(); const { w, h, rgba } = cur.model, o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); cur.colors = keep; stale = true; return { w, h, src: [...rgba], out: [...o] }; } };
void open(MODELS[0]!.id).then(() => frame(), (e) => { document.body.append(Object.assign(document.createElement("pre"), { textContent: "打不开：" + e })); });
