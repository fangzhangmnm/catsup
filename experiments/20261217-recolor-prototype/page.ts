// experiments/20261217-recolor-prototype/page.ts —— recolor 的原型页：一个模型、一排色块、一个色轮，拖着颜色模型当场变。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// 同日第二轮：一个色组（同一样东西的亮色和暗色）一串调法 = ramp、色彩平衡、明度曲线（materials.ts）；多一种平涂的画（flat.ts），只平移缩放、不转。
// 打包和跑 = run.mjs。着色两种：无明暗；固定管线光照 = 三维 render-strategies.ts 的 smooth(0.9, "#5a5a5a")、灯跟着相机 (-30, 55)，式子同 paper-shader.ts。不做像素化。
import { mountColorWheel, mountRampEditor, mountCurveEditor, identityCurve, rampCssGradient, bakeRampLut, setStopColor, hexToRgba8, type ColorRamp } from "@internal/workbench-elements";
import { swatchesOf, lab, labHex, type Swatch, type V3 } from "./palette.ts";
import { flatTones } from "./flat.ts";
import { autoAt, balancer, balanceTouched, noBalance, oldWeights, weights, type Balance, type Cell } from "./balance.ts";
import { enc, toLin } from "./gamut.ts";
import { bake, cellsOf, contactOf, grader, groupTones, makeGroup, moveTogether, nearestTone, touched, LUT, MAX, RECOLOR_FS, type Group } from "./materials.ts";

/** try = AI 试调的一版：把离 from 最近的色块换成 to。 */
interface Try { from: string; to: string }
declare const MODELS: { id: string; name: string; swatches: number; glb?: string; image?: string; try?: Try[] }[];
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
void main() { vec4 t = texture(uTex, vT); vec3 c = t.rgb; if (uLit) { vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; c = mix(c, mix(c * vec3(90. / 255.), c, smoothstep(0., 1., dot(N, uLight) * .5 + .5)), .9); } o = vec4(c, t.a); }`);
const emptyVao = gl.createVertexArray();

// ---- 读 glb（只读这两个模型用得到的：位置、法线、uv、一张图；节点只有缩放和平移）----
interface Model { own: WebGLTexture | null; flat: ReturnType<typeof flatTones> | null; pos: Float32Array; uv: Float32Array; idx: Uint32Array; vao: WebGLVertexArray; src: WebGLTexture; out: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; rgba: Uint8ClampedArray; center: number[]; radius: number }
/** 平涂的画 = 一张立着的板。 */
async function loadImage(b64: string): Promise<Model> {
  const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), w = bmp.width, h = bmp.height, x = w / h;
  const m = upload(bmp, [-x, -1, 0, x, -1, 0, x, 1, 0, -x, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 1, 1, 1, 0, 0, 0], [0, 1, 2, 0, 2, 3], false); m.flat = flatTones(m.rgba, w, h); m.radius = 1.05;
  m.own = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, m.own); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.flat.own); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); return m;
}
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
  const iv = j.bufferViews[j.images[0].bufferView], at = bin + (iv.byteOffset ?? 0);
  const bmp = await createImageBitmap(new Blob([b.subarray(at, at + iv.byteLength)], { type: j.images[0].mimeType }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  return upload(bmp, pos, nrm, uv, idx, true);
}
function upload(bmp: ImageBitmap, pos: number[], nrm: number[], uv: number[], idx: number[], pad: boolean): Model {
  const w = bmp.width, h = bmp.height;
  const lo = [0, 1, 2].map((a) => Math.min(...pos.filter((_, i) => i % 3 === a))), hi = [0, 1, 2].map((a) => Math.max(...pos.filter((_, i) => i % 3 === a)));
  const src = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);   // 不经 2D 画布：半透明的 texel 会被预乘改掉
  const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, 0);
  const rgba = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  // 没画的地方往外铺 8 圈最近的颜色，平滑取样时接缝不渗黑（alpha 留 0，取色块时不算）
  const full = new Uint8Array(rgba), has = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) has[i] = rgba[i * 4 + 3]! > 0 ? 1 : 0;
  for (let r = 0; pad && r < 8; r++) { const add: number[] = []; for (let i = 0; i < w * h; i++) if (!has[i]) { const x = i % w; for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (k >= 0 && k < w * h && has[k]) { full.set(full.subarray(k * 4, k * 4 + 3), i * 4); add.push(i); break; } } for (const i of add) has[i] = 1; }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, full); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  const out = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); [pos, nrm, uv].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { own: null, flat: null, pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx), vao, src, out, fbo, w, h, rgba: new Uint8ClampedArray(rgba.buffer), center: lo.map((x, a) => (x + hi[a]!) / 2), radius: Math.hypot(...lo.map((x, a) => hi[a]! - x)) / 2 };
}

// ---- 状态：改过的东西只记在每个色组的调法（Group.grade）里 ----
interface Open { model: Model; swatches: Swatch[]; groups: Group[]; picked: number; stop: number; cells: Cell[]; whole: Balance; keepInk: boolean; lut: WebGLTexture; baked: string[]; yaw: number; pitch: number; dist: number; pan: [number, number] }
const opened = new Map<string, Open>(); let cur: Open, curId = "", lit = true, peek = false, together = true, joining = false, dirty = true, stale = true;
const byShare = (o: Open, tones: number[]) => tones.reduce((a, i) => a + o.swatches[i]!.share, 0);
function regroup(o: Open, sets: number[][]): void { const keep = new Map(o.groups.map((g) => [[...g.tones].sort().join(), g])); o.groups = sets.map((t) => keep.get([...t].sort().join()) ?? makeGroup(o.swatches, t)).sort((a, b) => byShare(o, b.tones) - byShare(o, a.tones)); o.baked = []; }
function take(o: Open, k: number): void {
  const { model: m } = o; o.swatches = m.flat ? m.flat.swatches : swatchesOf(m.rgba, k); o.cells = cellsOf(m.rgba, o.swatches, m.flat?.own ?? null); o.groups = []; regroup(o, groupTones(o.swatches, m.flat ? m.flat.contact : contactOf(m.rgba, m.w, m.h, o.swatches))); const vivid = (g: Group) => Math.max(...g.tones.map((i) => Math.hypot(o.swatches[i]!.center[1], o.swatches[i]!.center[2]))) * g.tones.length; o.picked = o.groups.reduce((a, g, i) => (vivid(g) > vivid(o.groups[a]!) ? i : a), 0);
}
async function open(id: string): Promise<void> {
  if (!opened.has(id)) { const m = MODELS.find((x) => x.id === id)!, lut = gl.createTexture()!, o: Open = { model: await (m.image ? loadImage(m.image) : load(m.glb!)), swatches: [], groups: [], picked: 0, stop: 0, cells: [], whole: noBalance(), keepInk: true, lut, baked: [], yaw: m.image ? 0 : 0.45, pitch: m.image ? 0 : 0.12, dist: 1, pan: [0, 0] };
    gl.bindTexture(gl.TEXTURE_3D, lut); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, LUT, LUT, LUT * MAX); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
    take(o, m.swatches); opened.set(id, o); }
  cur = opened.get(id)!; curId = id; joining = false; panel();
}
const group = () => cur.groups[cur.picked]!;
/** 只是对黑色的规矩（明度 < 0.2），不是真的认出了线：黑头发也算，彩色的描线不算。 */
const isInk = (g: Group) => !!cur.model.flat && g.tones.every((i) => cur.swatches[i]!.center[0] < 0.2);
type Spot = { n: number; lab: V3 };
/** 这一组到色彩平衡之前是什么颜色。 */
const before_ = (g: Group): Spot[] => { const f = touched(g) ? grader(g) : null; return cur.cells.filter((c) => g.tones.includes(c.tone)).map((c) => ({ n: c.n, lab: f ? f(...c.lab) : c.lab })); };
const atOf = (b: Balance, spots: () => Spot[]): V3 => b.at ?? autoAt(spots());
/** 整张画的色彩平衡之前：每一组都过完自己的。描线和白纸不参加自动摆把手。 */
function beforeWhole(): Spot[] { return cur.groups.filter((g) => !isInk(g)).flatMap((g) => { const s = before_(g), f = balancer(g.grade.balance, atOf(g.grade.balance, () => s)); return s.map((c) => ({ n: c.n, lab: f(c.lab) })); }); }
const notPaper = (s: Spot[]) => { const r = s.filter((c) => c.lab[0] < 0.995); return r.length ? r : s; };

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
  const { model: m, swatches: s, groups } = cur, of = s.map((_, i) => groups.findIndex((g) => g.tones.includes(i))), whole = balanceTouched(cur.whole), on = groups.map((g) => !peek && (touched(g) || whole && !(cur.keepInk && isInk(g))));
  const wholeAt = whole ? atOf(cur.whole, () => notPaper(beforeWhole())) : null;
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, cur.lut);
  groups.forEach((g, i) => { if (!on[i]) return; const at = atOf(g.grade.balance, () => before_(g)), w = wholeAt && !(cur.keepInk && isInk(g)) ? wholeAt : null, key = JSON.stringify([g.grade, at, w && [cur.whole, w]]); if (cur.baked[i] === key) return; cur.baked[i] = key; gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, i * LUT, LUT, LUT, LUT, gl.RGBA, gl.UNSIGNED_BYTE, bake(g, [balancer(g.grade.balance, at), ...(w ? [balancer(cur.whole, w)] : [])])); });
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.own); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.viewport(0, 0, m.w, m.h); gl.disable(gl.DEPTH_TEST); gl.useProgram(recolor); gl.bindVertexArray(emptyVao); gl.bindTexture(gl.TEXTURE_2D, m.src);
  gl.disable(gl.BLEND); gl.uniform1i(u(recolor, "uOwn"), 1); gl.uniform1i(u(recolor, "uLut"), 2); gl.uniform1i(u(recolor, "uFlat"), m.flat ? 1 : 0); gl.uniform1i(u(recolor, "uN"), s.length); gl.uniform1f(u(recolor, "uGroups"), MAX);
  gl.uniform3fv(u(recolor, "uFeat"), s.flatMap((x) => x.feat)); gl.uniform3fv(u(recolor, "uTone"), s.flatMap((x) => { const h = labHex(x.center); return [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255); })); gl.uniform1iv(u(recolor, "uGroup"), of); gl.uniform1iv(u(recolor, "uTouched"), of.map((g) => (on[g] ? 1 : 0)));
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, m.out); gl.generateMipmap(gl.TEXTURE_2D);
}
function frame(): void {
  requestAnimationFrame(frame); if (!cur) return;
  const r = Math.min(devicePixelRatio, 3), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; dirty = true; }
  if (stale) { recolorPass(); stale = false; dirty = true; } if (!dirty) return; dirty = false;
  const c = camera(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); const flat = !!cur.model.flat; if (flat) gl.clearColor(1, 1, 1, 1); else gl.clearColor(0.93, 0.925, 0.905, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); if (flat) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } gl.useProgram(draw);
  gl.uniformMatrix4fv(u(draw, "uV"), false, c.V); gl.uniformMatrix4fv(u(draw, "uP"), false, c.P); gl.uniform1i(u(draw, "uLit"), lit && !flat ? 1 : 0); gl.uniform3fv(u(draw, "uLight"), LIGHT);
  gl.bindTexture(gl.TEXTURE_2D, cur.model.out); gl.bindVertexArray(cur.model.vao); gl.drawElements(gl.TRIANGLES, cur.model.idx.length, gl.UNSIGNED_INT, 0);
}

// ---- 点模型 = 选中那一格归的色块；拖 = 转；两指 / 滚轮 = 缩放、平移 ----
function pick(x: number, y: number): void {
  const b = canvas.getBoundingClientRect(), c = camera(), nx = ((x - b.left) / b.width * 2 - 1) * c.tan * c.asp, ny = (1 - (y - b.top) / b.height * 2) * c.tan, d = c.fwd.map((f, i) => f + c.right[i]! * nx + c.up[i]! * ny), { pos, uv, idx, rgba, w, h } = cur.model;
  let best = Infinity, hit: number[] | null = null; const P = (i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!], sub = (a: number[], e: number[]) => a.map((v, i) => v - e[i]!), cross = (a: number[], e: number[]) => [a[1]! * e[2]! - a[2]! * e[1]!, a[2]! * e[0]! - a[0]! * e[2]!, a[0]! * e[1]! - a[1]! * e[0]!], dot = (a: number[], e: number[]) => a[0]! * e[0]! + a[1]! * e[1]! + a[2]! * e[2]!;
  for (let i = 0; i < idx.length; i += 3) { const [A, B, C] = [idx[i]!, idx[i + 1]!, idx[i + 2]!], p = P(A), e1 = sub(P(B), p), e2 = sub(P(C), p), q = cross(d, e2), det = dot(e1, q); if (Math.abs(det) < 1e-12) continue;
    const s = sub(c.eye, p), a = dot(s, q) / det, r = cross(s, e1), g = dot(d, r) / det, t = dot(e2, r) / det; if (a < 0 || g < 0 || a + g > 1 || t <= 0 || t >= best) continue; best = t; hit = [0, 1].map((k) => uv[A * 2 + k]! * (1 - a - g) + uv[B * 2 + k]! * a + uv[C * 2 + k]! * g); }
  if (!hit) return; const wrap = (v: number, n: number) => Math.min(n - 1, Math.floor((v - Math.floor(v)) * n)), at = (wrap(hit[1]!, h) * w + wrap(hit[0]!, w)) * 4; if (!rgba[at + 3]) return; const own = cur.model.flat?.own, tone = own ? own[at + (own[at + 2]! >= 128 ? 0 : 1)]! : nearestTone(cur.swatches, lab(rgba[at]!, rgba[at + 1]!, rgba[at + 2]!)), g = cur.groups.findIndex((x) => x.tones.includes(tone));
  pickGroup(g, cur.groups[g]!.grade.ramp.stops.length === cur.groups[g]!.tones.length ? cur.groups[g]!.tones.indexOf(tone) : 0);
}
const fingers = new Map<number, { x: number; y: number }>(); let moved = 0;
canvas.addEventListener("pointerdown", (e) => { if (!fingers.size) moved = 0; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size > 1) moved = 99; });
canvas.addEventListener("pointermove", (e) => {
  const p = fingers.get(e.pointerId); if (!p || !cur) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, unit = 2 * cur.model.radius * cur.dist / canvas.clientHeight; moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 1) { if (e.shiftKey || e.buttons === 4 || cur.model.flat) { cur.pan[0] += dx * unit; cur.pan[1] -= dy * unit; } else if (moved > 4) { cur.yaw -= dx * 0.01; cur.pitch = Math.max(-1.5, Math.min(1.5, cur.pitch + dy * 0.01)); } }
  else if (fingers.size === 2) { const o = [...fingers].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (b > 1) zoom(a / b); cur.pan[0] += dx / 2 * unit; cur.pan[1] -= dy / 2 * unit; }
  p.x = e.clientX; p.y = e.clientY; dirty = true;
});
const lift = (e: PointerEvent) => { if (fingers.delete(e.pointerId) && e.type === "pointerup" && moved <= 4 && !fingers.size) pick(e.clientX, e.clientY); };
canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
const zoom = (f: number) => { cur.dist = Math.max(0.15, Math.min(4, cur.dist * f)); dirty = true; };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (cur) zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });

// ---- 面板 ----
const hexOf = (c: readonly number[]) => "#" + [0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("");
let before: { ramp: ColorRamp; i: number } | null = null;   // 按下那一刻的色带：一起调的时候从它算，来回拖不走样
const changed = () => { stale = true; paint(); };
const wheel = mountColorWheel({ value: "#888888", text: { svPad: "饱和度和明度", hue: "色相", hex: "颜色：#rrggbb" }, emit: (v, changing) => {
  const g = group().grade; before ??= { ramp: structuredClone(g.ramp), i: cur.stop }; if (together) g.ramp = moveTogether(before.ramp, before.i, v); else setStopColor(g.ramp, cur.stop, hexToRgba8(v)!); if (!changing) before = null; ramp.update(g.ramp); changed(); } });
$("wheel").append(wheel.el);
const ramp = mountRampEditor({ value: { stops: [{ t: 0, rgba: [0, 0, 0, 255] }, { t: 1, rgba: [255, 255, 255, 255] }], interp: "linear", space: "oklab" }, selected: 0, ariaLabel: "这一组从暗到亮的颜色",
  text: { interp: "插值", interps: { linear: "线性", constant: "阶跃", ease: "缓和" }, space: "色彩空间", spaces: { srgb: "sRGB", oklab: "OKLab" }, flip: "翻转", addStop: "加色标", removeStop: "删色标", position: "位置" }, selectClass: "strip-select",
  emit: (r) => { group().grade.ramp = r; changed(); }, onSelect: (i) => { if (i < 0) return; cur.stop = i; const s = ramp.selectedStop(); if (s) wheel.update(hexOf(s.rgba)); } });
$("ramp").append(ramp.el);
for (const el of ramp.el.querySelectorAll<HTMLElement>("*")) if (!el.children.length && el.textContent === "色彩空间") { const next = el.nextElementSibling as HTMLElement | null; el.hidden = true; if (next) next.hidden = true; }   // 这一页固定在 OKLab 里算，那一格不起作用，不露
const curve = mountCurveEditor({ value: identityCurve(), lockEndpointsT: true, selectClass: "strip-select", ariaLabel: "明度曲线", fmt: (t, v) => `${Math.round(t * 100)} → ${Math.round(v * 100)}`,
  text: { tangent: "切线", modes: { clampedAuto: "自动（不过冲）", auto: "自动", free: "自由", flat: "水平", linear: "直线", constant: "阶跃" }, broken: "断开", weighted: "加权", reset: "复位", addKey: "加点", removeKey: "删点" }, emit: (c) => { group().grade.curve = c; changed(); } });
$("curve").append(curve.el);
// ---- 色彩平衡 ----
let scope: "group" | "whole" = "group", zone = 0;
const bal = () => (scope === "whole" ? cur.whole : group().grade.balance), spots = () => (scope === "whole" ? beforeWhole() : before_(group())), autoSpots = (s: Spot[]) => (scope === "whole" ? notPaper(s) : s);
[["青", "红"], ["品红", "绿"], ["黄", "蓝"]].forEach(([a, b], k) => { const row = document.createElement("label"); row.innerHTML = `<span>${a}</span><input type="range" min="-100" max="100" value="0"><span>${b}</span>`; const el = row.querySelector("input")!; el.oninput = () => { bal().v[zone * 3 + k] = +el.value; changed(); }; $("axes").append(row); });
const sliders = [...$("axes").querySelectorAll("input")], hist = $<HTMLCanvasElement>("hist"), PAD = 9;
const css = (l: V3) => { const c = toLin(...l).map((x) => Math.round(enc(x) * 255)); return `rgb(${c.join()})`; };
/** 直方图：横 = 明度，柱子 = 画里真有的颜色；三条线 = 每个明度各听多少；三个把手。 */
function drawHist(): void {
  if (!$<HTMLDetailsElement>("balance").open) return; const s = spots(), b = bal(), at = atOf(b, () => autoSpots(s)), r = devicePixelRatio, W = hist.clientWidth, H = hist.clientHeight, plot = H - 18, g = hist.getContext("2d")!, N = 80, X = (x: number) => PAD + x * (W - 2 * PAD);
  hist.width = W * r; hist.height = H * r; g.scale(r, r); const f = balancer(b, at), bins = Array.from({ length: N }, () => [0, 0, 0, 0]); for (const c of s) { const q = bins[Math.min(N - 1, Math.max(0, Math.floor(c.lab[0] * N)))]!, l = f(c.lab); q[0]! += c.n; for (let k = 0; k < 3; k++) q[k + 1]! += l[k]! * c.n; }
  const top = Math.max(1, ...bins.map((q) => q[0]!)); g.fillStyle = "#e9e6de"; g.fillRect(PAD, 0, W - 2 * PAD, plot);
  bins.forEach((q, i) => { if (!q[0]) return; const h = Math.max(3, (q[0] / top) ** 0.4 * (plot - 4)); g.fillStyle = css([q[1]! / q[0], q[2]! / q[0], q[3]! / q[0]]); g.fillRect(X(i / N), plot - h, (W - 2 * PAD) / N + 0.5, h); });
  const ink = ["#3b4a8f", "#6b6b6b", "#c9822b"]; for (let z = 0; z < 3; z++) { g.beginPath(); for (let i = 0; i <= 120; i++) { const x = i / 120, y = b.old ? oldWeights(enc(x ** 3))[z]! : weights(x, at)[z]!; g[i ? "lineTo" : "moveTo"](X(x), plot - 2 - y * (plot - 6)); } g.strokeStyle = "#fff"; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = ink[z]!; g.lineWidth = z === zone ? 2.2 : 1; g.stroke(); }
  if (!b.old) at.forEach((x, z) => { g.beginPath(); g.moveTo(X(x), plot + 1); g.lineTo(X(x) - 7, plot + 12); g.lineTo(X(x) + 7, plot + 12); g.closePath(); g.fillStyle = ink[z]!; g.fill(); if (z === zone) { g.strokeStyle = "#2b6cb0"; g.lineWidth = 2; g.stroke(); } });
  sliders.forEach((el, k) => { el.value = String(b.v[zone * 3 + k]); }); for (const [box, on] of [["scope", scope], ["zone", String(zone)], ["formula", b.old ? "old" : "new"]] as const) for (const x of $(box).querySelectorAll("button")) x.classList.toggle("on", x.dataset.id === on);
  $<HTMLButtonElement>("auto").disabled = !b.at || b.old; $("ink-row").hidden = scope !== "whole" || !cur.model.flat; $<HTMLInputElement>("keep-ink").checked = cur.keepInk;
}
let held = -1; const histX = (e: PointerEvent) => { const q = hist.getBoundingClientRect(); return (e.clientX - q.left - PAD) / (q.width - 2 * PAD); };
hist.addEventListener("pointerdown", (e) => { if (bal().old) return; const at = atOf(bal(), () => autoSpots(spots())), x = histX(e); held = at.reduce((a, v, i) => (Math.abs(v - x) < Math.abs(at[a]! - x) ? i : a), 0); zone = held; hist.setPointerCapture(e.pointerId); drawHist(); });
hist.addEventListener("pointermove", (e) => { if (held < 0) return; const at = [...atOf(bal(), () => autoSpots(spots()))] as V3, gap = 0.02; at[held] = Math.min(held < 2 ? at[held + 1]! - gap : 1, Math.max(held > 0 ? at[held - 1]! + gap : 0, histX(e))); bal().at = at; changed(); });
for (const t of ["pointerup", "pointercancel"]) hist.addEventListener(t, () => { held = -1; });
for (const b of $("scope").querySelectorAll("button")) b.onclick = () => { scope = b.dataset.id as typeof scope; paint(); };
for (const b of $("zone").querySelectorAll("button")) b.onclick = () => { zone = +b.dataset.id!; paint(); };
for (const b of $("formula").querySelectorAll("button")) b.onclick = () => { bal().old = b.dataset.id === "old"; changed(); };
$("auto").onclick = () => { bal().at = null; changed(); }; $("zero").onclick = () => { bal().v.fill(0); changed(); }; $("keep-ink").onchange = () => { cur.keepInk = $<HTMLInputElement>("keep-ink").checked; changed(); }; $("balance").addEventListener("toggle", () => paint());

function pickGroup(i: number, stop = group().grade.ramp.stops.length - 1): void {
  if (joining && i !== cur.picked) { const a = cur.groups[cur.picked]!, b = cur.groups[i]!, all = [...a.tones, ...b.tones]; regroup(cur, [...cur.groups.filter((g) => g !== a && g !== b).map((g) => g.tones), all]); joining = false; cur.picked = cur.groups.findIndex((g) => g.tones.includes(all[0]!)); panel(); return; }
  joining = false; cur.picked = i; cur.stop = Math.max(0, Math.min(group().grade.ramp.stops.length - 1, stop)); sync(); paint();
}
/** 编辑器照现在这一组画。 */
function sync(): void { const g = group(); ramp.update(g.grade.ramp); ramp.select(cur.stop); wheel.update(hexOf(g.grade.ramp.stops[cur.stop]!.rgba)); curve.update(g.grade.curve); }
function panel(): void {
  for (const [box, on] of [["models", curId], ["shading", lit ? "lit" : "flat"], ["link", together ? "all" : "one"]] as const) for (const b of $(box).querySelectorAll("button")) b.classList.toggle("on", b.dataset.id === on);
  const flat = !!cur.model.flat; $("shading").hidden = flat; $("tones").hidden = flat; $("try").hidden = !MODELS.find((m) => m.id === curId)!.try; $("count").textContent = String(cur.swatches.length);
  $("groups").replaceChildren(...cur.groups.map((g, i) => { const b = document.createElement("button"); b.className = "group"; b.innerHTML = `<i></i><b></b><span>${Math.max(1, Math.round(byShare(cur, g.tones) * 100))}%</span>`; b.onclick = () => pickGroup(i); return b; }));
  cur.picked = Math.min(cur.picked, cur.groups.length - 1); cur.stop = group().grade.ramp.stops.length - 1; sync(); stale = true; paint();
}
const strip = (r: ColorRamp) => { const n = r.stops.length; return n === 1 ? hexOf(r.stops[0]!.rgba) : `linear-gradient(to right, ${r.stops.map((s, i) => `${hexOf(s.rgba)} ${i / n * 100}% ${(i + 1) / n * 100}%`).join()})`; };
function paint(): void {
  [...$("groups").children].forEach((el, i) => { const g = cur.groups[i]!; (el.children[0] as HTMLElement).style.background = strip(g.source); (el.children[1] as HTMLElement).style.background = strip(g.grade.ramp); el.classList.toggle("on", i === cur.picked); });
  const g = group(); $("was").style.background = rampCssGradient(bakeRampLut(g.source)); $("join").textContent = joining ? "点要并进来的那一组" : "并入另一组…"; $("join").classList.toggle("on", joining); $<HTMLButtonElement>("split").disabled = g.tones.length < 2; $<HTMLButtonElement>("reset-one").disabled = !touched(g); $<HTMLButtonElement>("reset-all").disabled = !cur.groups.some(touched) && !balanceTouched(cur.whole); drawHist();
}
for (const m of MODELS) { const b = document.createElement("button"); b.textContent = m.name; b.dataset.id = m.id; b.onclick = () => void open(m.id); $("models").append(b); }
for (const b of $("shading").querySelectorAll("button")) b.onclick = () => { lit = b.dataset.id === "lit"; dirty = true; panel(); };
for (const b of $("link").querySelectorAll("button")) b.onclick = () => { together = b.dataset.id === "all"; for (const x of $("link").querySelectorAll("button")) x.classList.toggle("on", x === b); };
for (const [id, d] of [["less", -1], ["more", 1]] as const) $(id).onclick = () => { const k = cur.swatches.length + d; if (k < 2 || k > 12) return; take(cur, k); panel(); };
$("join").onclick = () => { joining = !joining; paint(); };
$("split").onclick = () => { const g = group(); regroup(cur, [...cur.groups.filter((x) => x !== g).map((x) => x.tones), ...g.tones.map((t) => [t])]); panel(); };
const reset = (g: Group) => { g.grade = makeGroup(cur.swatches, g.tones).grade; };
$("reset-one").onclick = () => { reset(group()); cur.stop = 0; sync(); changed(); };
$("reset-all").onclick = () => { cur.groups.forEach(reset); cur.whole = noBalance(); cur.stop = 0; sync(); changed(); };
function tryIt(list: Try[]): void { cur.groups.forEach(reset); cur.whole = noBalance(); for (const t of list) { const i = nearestTone(cur.swatches, lab(...([1, 3, 5].map((k) => parseInt(t.from.slice(k, k + 2), 16)) as V3)), 1), g = cur.groups.find((x) => x.tones.includes(i))!; setStopColor(g.grade.ramp, g.tones.indexOf(i), hexToRgba8(t.to)!); } cur.stop = 0; sync(); changed(); }
$("try").onclick = () => tryIt(MODELS.find((m) => m.id === curId)!.try!);
const hold = (on: boolean) => () => { peek = on; stale = true; }; $("peek").addEventListener("pointerdown", (e) => { $("peek").setPointerCapture(e.pointerId); hold(true)(); }); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) $("peek").addEventListener(t, hold(false));
document.addEventListener("contextmenu", (e) => e.preventDefault());

/** 测试用（run.mjs）。 */
(window as any).__probe = { state: () => ({ id: curId, tones: cur.swatches.map((s) => labHex(s.center)), groups: cur.groups.map((g) => ({ source: g.source.stops.map((s) => hexOf(s.rgba)), now: g.grade.ramp.stops.map((s) => hexOf(s.rgba)) })), picked: cur.picked, at: atOf(bal(), () => autoSpots(spots())) }), tryIt,
  texture() { recolorPass(); const { w, h, rgba, fbo } = cur.model, o = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); stale = true; let worst = 0; for (let i = 0; i < o.length; i += 4) if (rgba[i + 3]) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(o[i + c]! - rgba[i + c]!)); let b = ""; for (let i = 0; i < o.length; i += 32768) b += String.fromCharCode(...o.subarray(i, i + 32768)); return { w, h, worst, rgba: btoa(b) }; } };
void open(MODELS[0]!.id).then(() => frame(), (e) => { document.body.append(Object.assign(document.createElement("pre"), { textContent: "打不开：" + e })); });
