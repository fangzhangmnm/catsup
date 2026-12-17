// experiments/20261217-recolor-prototype/page.ts —— recolor 的原型页：一个模型、一排色块、一个色轮，拖着颜色模型当场变。created 2026-12-17 by Claude Opus 5.5（绘制工单第 77 刀）
// 一个色组（同一样东西的亮色和暗色）一串调色，整张画另有一串（stack.ts）；平涂的画（flat.ts）只平移缩放、不转。
// 打包和跑 = run.mjs。着色两种：无明暗；固定管线光照 = 三维 render-strategies.ts 的 smooth(0.9, "#5a5a5a")、灯跟着相机 (-30, 55)，式子同 paper-shader.ts。不做像素化。
import { mountColorWheel, mountRampEditor, mountCurveEditor, rampCssGradient, bakeRampLut, setStopColor, hexToRgba8, type ColorRamp } from "@internal/workbench-elements";
import { swatchesOf, lab, labHex, type Swatch, type V3 } from "./palette.ts";
import { flatTones, FLAT_DEFAULTS, type FlatParams } from "./flat.ts";
import { noBalance, oldWeights, weights, WHEEL_REACH, type Wheel } from "./balance.ts";
import { enc } from "./gamut.ts";
import { bake, cellsOf, contactOf, groupTones, makeGroup, moveTogether, nearestTone, rampFn, GROUP_DEFAULTS, LUT, MAX, RECOLOR_FS, type Group, type GroupParams } from "./materials.ts";
import { active, placeHandles, CHANNELS, KINDS, makeStep, walk, type Batch, type Kind, type Spots, type Step } from "./stack.ts";
import type { Cell } from "./balance.ts";

/** try = AI 试调的一版：把离 from 最近的色块换成 to。 */
interface Try { from: string; to: string }
declare const MODELS: { id: string; name: string; swatches: number; glb?: string; image?: string; picture?: ImageData; try?: Try[] }[];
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
precision highp float; in vec3 vN; in vec2 vT; uniform sampler2D uTex; uniform bool uLit, uPicture; uniform vec3 uLight; out vec4 o;
void main() { vec4 t = texture(uTex, vT); vec3 c = t.rgb; if (uLit) { vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; c = mix(c, mix(c * vec3(90. / 255.), c, smoothstep(0., 1., dot(N, uLight) * .5 + .5)), .9); } o = vec4(c, uPicture ? t.a : 1.); }`);
const emptyVao = gl.createVertexArray();

// ---- 读 glb（只读这两个模型用得到的：位置、法线、uv、一张图；节点只有缩放和平移）----
interface Model { /** 平着看的一张画（不是三维模型） */ picture: boolean; own: WebGLTexture | null; flat: ReturnType<typeof flatTones> | null; pos: Float32Array; uv: Float32Array; idx: Uint32Array; vao: WebGLVertexArray; src: WebGLTexture; out: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number; rgba: Uint8ClampedArray; center: number[]; radius: number }
/** 一张画 = 一张立着的板。 */
function loadPicture(px: ImageData): Model {
  const x = px.width / px.height, m = upload(px, [-x, -1, 0, x, -1, 0, x, 1, 0, -x, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 1, 1, 1, 0, 0, 0], [0, 1, 2, 0, 2, 3], false); m.radius = 1.05; m.picture = true; return m;
}
/** 平涂 = 先算好每个 texel 是哪两种颜色；厚涂 = 没有这张归属图，照颜色远近算。 */
function readAsFlat(m: Model, yes: boolean, q?: FlatParams): void {
  if (!yes) { m.flat = null; return; } m.flat = flatTones(m.rgba, m.w, m.h, q); m.own ??= gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, m.own); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.flat.own); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
}
const MOST = 1024;
/** 图片文件 → 长边不超过 1024 的像素。在 2D 画布里缩：透明的边不会渗出底下的颜色。 */
async function readPicture(file: Blob): Promise<ImageData> {
  let from: ImageBitmap | HTMLCanvasElement = await createImageBitmap(file); const k = Math.min(1, MOST / Math.max(from.width, from.height)), w = Math.max(1, Math.round(from.width * k)), h = Math.max(1, Math.round(from.height * k));
  for (const times of [2, 1]) { if (times === 2 && k > 0.5) continue; const c = document.createElement("canvas"); c.width = w * times; c.height = h * times; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, c.width, c.height); from = c; }
  return (from as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, w, h);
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
function upload(bmp: ImageBitmap | ImageData, pos: number[], nrm: number[], uv: number[], idx: number[], pad: boolean): Model {
  const w = bmp.width, h = bmp.height;
  const lo = [0, 1, 2].map((a) => Math.min(...pos.filter((_, i) => i % 3 === a))), hi = [0, 1, 2].map((a) => Math.max(...pos.filter((_, i) => i % 3 === a)));
  const src = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);   // 不经 2D 画布：半透明的 texel 会被预乘改掉
  const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, src, 0);
  const rgba = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  // 没画的地方往外铺 8 圈最近的颜色，平滑取样时接缝不渗黑（alpha 留 0，取色块时不算）
  const full = new Uint8Array(rgba), has = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) has[i] = rgba[i * 4 + 3]! > 0 ? 1 : 0;
  for (let r = 0; pad && r < 8; r++) { const add: number[] = []; for (let i = 0; i < w * h; i++) if (!has[i]) { const x = i % w; for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (k >= 0 && k < w * h && has[k]) { full.set(full.subarray(k * 4, k * 4 + 3), i * 4); add.push(i); break; } } for (const i of add) has[i] = 1; }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, full); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);   // 前后对照的「前」直接画它
  const out = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); [pos, nrm, uv].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { picture: false, own: null, flat: null, pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx), vao, src, out, fbo, w, h, rgba: new Uint8ClampedArray(rgba.buffer), center: lo.map((x, a) => (x + hi[a]!) / 2), radius: Math.hypot(...lo.map((x, a) => hi[a]! - x)) / 2 };
}

// ---- 状态：改过的东西只记在每个色组的那一串和整张画的那一串（steps）里 ----
interface Set { g: Group; steps: Step[] }
type Params = FlatParams & GroupParams;
/** 缺省值。色相差分两种：平涂有描线帮着分开不相干的东西，放宽；厚涂、贴图没有线，只能靠色相，收紧（小红帽的皮肤和红衣服只差 17°）。 */
const defaults = (flat: boolean): Params => ({ ...FLAT_DEFAULTS, ...GROUP_DEFAULTS, hue: flat ? 35 : 15 });
interface Open { model: Model; params: Params; contact: Float64Array; swatches: Swatch[]; groups: Set[]; picked: number; stop: number; cells: Cell[]; whole: Step[]; lut: WebGLTexture; baked: string[]; yaw: number; pitch: number; dist: number; pan: [number, number] }
const opened = new Map<string, Open>(); let cur: Open, curId = "", lit = true, peek = false, together = false, preview: ReadonlySet<number> | null = null, dirty = true, stale = true;
const byShare = (o: Open, tones: number[]) => tones.reduce((a, i) => a + o.swatches[i]!.share, 0);
const fresh = (g: Group): Set => ({ g, steps: [makeStep("ramp", g)] });
const regroup = (o: Open, sets: number[][]): void => { o.groups = sets.map((t) => fresh(makeGroup(o.swatches, t))).sort((a, b) => byShare(o, b.g.tones) - byShare(o, a.g.tones)); o.baked = []; };
/** 一种颜色在这条色带上现在变成什么。 */
function targetOf(g: Group, r: ColorRamp, tone: number): ColorRamp["stops"][number]["rgba"] {
  const at = g.source.stops[g.tones.indexOf(tone)]!, hit = r.stops.find((x) => Math.abs(x.t - at.t) < 1e-6); if (hit) return [...hit.rgba]; return hexToRgba8(labHex(rampFn(g, r)(lab(at.rgba[0], at.rgba[1], at.rgba[2]))))!;
}
/** 照这几种颜色重新拼一组。base = 接着用谁的那一串调色（null = 只有色带）；每种颜色已经调成什么，跟着它走。 */
function remake(o: Open, base: Set | null, tones: readonly number[]): Set {
  const g = makeGroup(o.swatches, tones), home = (t: number) => o.groups.find((x) => x.g.tones.includes(t))!, steps = base ? structuredClone(base.steps) : [makeStep("ramp", g)]; let first = true;
  for (const s of steps) { if (!s.ramp) continue; const lead = first; first = false; s.ramp = { ...s.ramp, stops: g.source.stops.map((x, i) => { const t = g.tones[i]!, from = home(t), src = from === base ? base.steps.find((q) => q.id === s.id) : lead ? from.steps.find((q) => q.ramp && q.on) : undefined; return { t: x.t, rgba: src?.ramp ? targetOf(from.g, src.ramp, t) : x.rgba }; }) }; }
  return { g, steps };
}
/** 把几种颜色挪进一组（to = null：自成一组）。别的组的位置不动。 */
function moveTones(o: Open, tones: readonly number[], to: Set | null): void {
  if (to && tones.every((t) => to.g.tones.includes(t)) || !to && o.groups.some((x) => x.g.tones.length === tones.length && tones.every((t) => x.g.tones.includes(t)))) return;
  const next = o.groups.flatMap((x) => { if (x === to) return [remake(o, x, [...x.g.tones, ...tones.filter((t) => !x.g.tones.includes(t))])]; const left = x.g.tones.filter((t) => !tones.includes(t)); return left.length === x.g.tones.length ? [x] : left.length ? [remake(o, x, left)] : []; });
  if (!to) next.push(remake(o, null, tones)); o.groups = next; o.baked = []; o.picked = next.findIndex((x) => x.g.tones.includes(tones[0]!)); o.stop = next[o.picked]!.g.tones.indexOf(tones[0]!);
}
function take(o: Open, k: number): void {
  const { model: m } = o; o.swatches = m.flat ? m.flat.swatches : swatchesOf(m.rgba, k); o.cells = cellsOf(m.rgba, o.swatches, m.flat?.own ?? null); o.groups = []; o.contact = m.flat ? m.flat.contact : contactOf(m.rgba, m.w, m.h, o.swatches); regroup(o, groupTones(o.swatches, o.contact, o.params)); const vivid = (g: Group) => Math.max(...g.tones.map((i) => Math.hypot(o.swatches[i]!.center[1], o.swatches[i]!.center[2]))) * g.tones.length; o.picked = o.groups.reduce((a, g, i) => (vivid(g.g) > vivid(o.groups[a]!.g) ? i : a), 0);
}
async function open(id: string): Promise<void> {
  if (!opened.has(id)) { const m = MODELS.find((x) => x.id === id)!; if (m.image) m.picture ??= await readPicture(new Blob([Uint8Array.from(atob(m.image), (c) => c.charCodeAt(0))])); const lut = gl.createTexture()!, o: Open = { model: m.picture ? loadPicture(m.picture) : await load(m.glb!), params: defaults(!!m.picture), contact: new Float64Array(0), swatches: [], groups: [], picked: 0, stop: 0, cells: [], whole: [], lut, baked: [], yaw: m.picture ? 0 : 0.45, pitch: m.picture ? 0 : 0.12, dist: 1, pan: [0, 0] };
    gl.bindTexture(gl.TEXTURE_3D, lut); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, LUT, LUT, LUT * MAX); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
    if (m.picture) readAsFlat(o.model, true); take(o, m.swatches); opened.set(id, o); }
  cur = opened.get(id)!; curId = id; preview = null; panel();
}
const group = () => cur.groups[cur.picked]!;
const spotsOf = (g: Group): Spots => { const c = cur.cells.filter((x) => g.tones.includes(x.tone)); return { px: new Uint8ClampedArray(c.flatMap((x) => [...x.rgb, 255])), n: c.map((x) => x.n) }; };
/** 整张画那一串吃进来的 = 每一组走完自己那一串。 */
const beforeWhole = (): Spots => { const all = cur.groups.map((x) => walk(x.steps, x.g, spotsOf(x.g)).out), px = new Uint8ClampedArray(all.reduce((a, s) => a + s.px.length, 0)); let o = 0; for (const s of all) { px.set(s.px, o); o += s.px.length; } return { px, n: all.flatMap((s) => s.n) }; };

// ---- 画 ----
const FOV = 30 * Math.PI / 180;
let compare = false;
/** 画面分成几块（CSS 像素，左上角起）：平时一块；前后对照 = 两块，横着放得下就左右、不然上下。 */
const panes = () => { const W = canvas.clientWidth, H = canvas.clientHeight; return !compare ? [{ x: 0, y: 0, w: W, h: H, old: false }] : W >= H ? [0, 1].map((i) => ({ x: i * W / 2, y: 0, w: W / 2, h: H, old: !i })) : [0, 1].map((i) => ({ x: 0, y: i * H / 2, w: W, h: H / 2, old: !i })); };
const unitOf = () => { const p = panes()[0]!, c = camera(p.w / p.h); return 2 * c.D * c.tan / p.h; };   // 一个 CSS 像素在模型那里多长
function camera(asp: number): { V: number[]; P: number[]; eye: number[]; right: number[]; up: number[]; fwd: number[]; tan: number; asp: number; D: number } {
  const o = cur, tan = Math.tan(FOV / 2), m = o.model, D = o.dist * (m.picture ? 1.05 * Math.max(1, m.w / m.h / asp) / tan : m.radius / Math.sin(FOV / 2) * (asp < 0.8 ? 0.8 / asp : 1));
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), back = [sy * cp, sp, cy * cp], right = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp];
  const at = o.model.center.map((c, i) => c - right[i]! * o.pan[0] - up[i]! * o.pan[1]), eye = at.map((c, i) => c + back[i]! * D), dot = (a: number[]) => -(a[0]! * eye[0]! + a[1]! * eye[1]! + a[2]! * eye[2]!);
  const n = D * 0.01, f = D * 4;
  return { D, eye, right, up, fwd: back.map((x) => -x), tan, asp, V: [right[0]!, up[0]!, back[0]!, 0, right[1]!, up[1]!, back[1]!, 0, right[2]!, up[2]!, back[2]!, 0, dot(right), dot(up), dot(back), 1], P: [1 / (tan * asp), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, (n + f) / (n - f), -1, 0, 0, 2 * n * f / (n - f), 0] };
}
const u = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);
const LIGHT = ((az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)])(-30 * Math.PI / 180, 55 * Math.PI / 180);
function recolorPass(): void {
  const { model: m, swatches: s, groups } = cur, of = s.map((_, i) => groups.findIndex((x) => x.g.tones.includes(i))), whole = cur.whole.some((x) => active(x, null)), wholeFns = whole ? walk(cur.whole, null, beforeWhole()).fns : [], on = groups.map((x) => !peek && (x.steps.some((q) => active(q, x.g)) || whole));
  const wholeKey = whole ? JSON.stringify(cur.whole) : "";
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, cur.lut);
  groups.forEach((x, i) => { if (!on[i]) return; const key = JSON.stringify(x.steps) + wholeKey; if (cur.baked[i] === key) return; cur.baked[i] = key;
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, i * LUT, LUT, LUT, LUT, gl.RGBA, gl.UNSIGNED_BYTE, bake([...walk(x.steps, x.g, spotsOf(x.g)).fns, ...wholeFns])); });
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.own); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, m.fbo); gl.viewport(0, 0, m.w, m.h); gl.disable(gl.DEPTH_TEST); gl.useProgram(recolor); gl.bindVertexArray(emptyVao); gl.bindTexture(gl.TEXTURE_2D, m.src);
  gl.disable(gl.BLEND); gl.uniform1i(u(recolor, "uOwn"), 1); gl.uniform1i(u(recolor, "uLut"), 2); gl.uniform1i(u(recolor, "uFlat"), m.flat ? 1 : 0); gl.uniform1i(u(recolor, "uN"), s.length); gl.uniform1f(u(recolor, "uGroups"), MAX);
  gl.uniform3fv(u(recolor, "uFeat"), s.flatMap((x) => x.feat)); gl.uniform3fv(u(recolor, "uTone"), s.flatMap((x) => { const h = labHex(x.center); return [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255); })); gl.uniform1iv(u(recolor, "uGroup"), of); gl.uniform1iv(u(recolor, "uTouched"), of.map((g) => (on[g] ? 1 : 0)));
  gl.uniform1i(u(recolor, "uPreview"), preview ? 1 : 0); gl.uniform1iv(u(recolor, "uShow"), s.map((_, i) => (preview?.has(i) ? 1 : 0))); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, m.out); gl.generateMipmap(gl.TEXTURE_2D);
}
function frame(): void {
  requestAnimationFrame(frame); if (!cur) return;
  const r = Math.min(devicePixelRatio, 3), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r); if (w !== canvas.width || h !== canvas.height) { canvas.width = w; canvas.height = h; dirty = true; }
  if (stale) { recolorPass(); stale = false; dirty = true; } if (!dirty) return; dirty = false;
  const { picture } = cur.model; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); if (picture && preview && !compare) gl.clearColor(0.6, 0.6, 0.6, 1); else if (picture) gl.clearColor(1, 1, 1, 1); else gl.clearColor(0.93, 0.925, 0.905, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); if (picture) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } gl.useProgram(draw);
  gl.uniform1i(u(draw, "uPicture"), picture ? 1 : 0); gl.uniform1i(u(draw, "uLit"), lit && !picture ? 1 : 0); gl.uniform3fv(u(draw, "uLight"), LIGHT); gl.bindVertexArray(cur.model.vao);
  for (const p of panes()) { const c = camera(p.w / p.h), box = [p.x * r, canvas.height - (p.y + p.h) * r, p.w * r, p.h * r].map(Math.round) as [number, number, number, number]; gl.viewport(...box);
    gl.uniformMatrix4fv(u(draw, "uV"), false, c.V); gl.uniformMatrix4fv(u(draw, "uP"), false, c.P); gl.bindTexture(gl.TEXTURE_2D, p.old ? cur.model.src : cur.model.out); gl.drawElements(gl.TRIANGLES, cur.model.idx.length, gl.UNSIGNED_INT, 0); }
}

// ---- 点模型 = 选中那一格归的色块；拖 = 转；两指 / 滚轮 = 缩放、平移 ----
function pick(x: number, y: number): void {
  const b = canvas.getBoundingClientRect(), q0 = panes().find((p) => x - b.left < p.x + p.w && y - b.top < p.y + p.h)!, c = camera(q0.w / q0.h), nx = ((x - b.left - q0.x) / q0.w * 2 - 1) * c.tan * c.asp, ny = (1 - (y - b.top - q0.y) / q0.h * 2) * c.tan, d = c.fwd.map((f, i) => f + c.right[i]! * nx + c.up[i]! * ny), { pos, uv, idx, rgba, w, h } = cur.model;
  let best = Infinity, hit: number[] | null = null; const P = (i: number) => [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!], sub = (a: number[], e: number[]) => a.map((v, i) => v - e[i]!), cross = (a: number[], e: number[]) => [a[1]! * e[2]! - a[2]! * e[1]!, a[2]! * e[0]! - a[0]! * e[2]!, a[0]! * e[1]! - a[1]! * e[0]!], dot = (a: number[], e: number[]) => a[0]! * e[0]! + a[1]! * e[1]! + a[2]! * e[2]!;
  for (let i = 0; i < idx.length; i += 3) { const [A, B, C] = [idx[i]!, idx[i + 1]!, idx[i + 2]!], p = P(A), e1 = sub(P(B), p), e2 = sub(P(C), p), q = cross(d, e2), det = dot(e1, q); if (Math.abs(det) < 1e-12) continue;
    const s = sub(c.eye, p), a = dot(s, q) / det, r = cross(s, e1), g = dot(d, r) / det, t = dot(e2, r) / det; if (a < 0 || g < 0 || a + g > 1 || t <= 0 || t >= best) continue; best = t; hit = [0, 1].map((k) => uv[A * 2 + k]! * (1 - a - g) + uv[B * 2 + k]! * a + uv[C * 2 + k]! * g); }
  if (!hit) return; const wrap = (v: number, n: number) => Math.min(n - 1, Math.floor((v - Math.floor(v)) * n)), at = (wrap(hit[1]!, h) * w + wrap(hit[0]!, w)) * 4; if (!rgba[at + 3]) return; const own = cur.model.flat?.own, tone = own ? own[at + (own[at + 2]! >= 128 ? 0 : 1)]! : nearestTone(cur.swatches, lab(rgba[at]!, rgba[at + 1]!, rgba[at + 2]!)), g = cur.groups.findIndex((x) => x.g.tones.includes(tone));
  pickGroup(g, cur.groups[g]!.g.tones.indexOf(tone));
}
const fingers = new Map<number, { x: number; y: number }>(); let moved = 0;
canvas.addEventListener("pointerdown", (e) => { if (!fingers.size) moved = 0; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size > 1) moved = 99; });
canvas.addEventListener("pointermove", (e) => {
  const p = fingers.get(e.pointerId); if (!p || !cur) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, unit = unitOf(); moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 1) { if (e.shiftKey || e.buttons === 4 || cur.model.picture) { cur.pan[0] += dx * unit; cur.pan[1] -= dy * unit; } else if (moved > 4) { cur.yaw -= dx * 0.01; cur.pitch = Math.max(-1.5, Math.min(1.5, cur.pitch + dy * 0.01)); } }
  else if (fingers.size === 2) { const o = [...fingers].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (b > 1) zoom(a / b); cur.pan[0] += dx / 2 * unit; cur.pan[1] -= dy / 2 * unit; }
  p.x = e.clientX; p.y = e.clientY; dirty = true;
});
const lift = (e: PointerEvent) => { if (fingers.delete(e.pointerId) && e.type === "pointerup" && moved <= 4 && !fingers.size) pick(e.clientX, e.clientY); };
canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
const zoom = (f: number) => { cur.dist = Math.max(0.15, Math.min(4, cur.dist * f)); dirty = true; };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (cur) zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });

// ---- 面板：上面选色组，下面一串调色；点开哪一步，哪一步的编辑器就长在它下面 ----
const hexOf = (c: readonly number[]) => "#" + [0, 1, 2].map((i) => c[i]!.toString(16).padStart(2, "0")).join("");
const icon = (id: string) => `<svg viewBox="0 0 24 24"><use href="#${id}"/></svg>`;
let scope: "group" | "whole" = "group", openKind: Kind | null = "ramp", openId = 0, zone = 0;
const steps = () => (scope === "whole" ? cur.whole : group().steps), owner = () => (scope === "whole" ? null : group().g), step = () => steps().find((s) => s.id === openId) ?? null;
const inputOf = (s: Step): Spots => walk(steps(), owner(), scope === "whole" ? beforeWhole() : spotsOf(group().g)).inputs[steps().indexOf(s)]!;
const changed = () => { stale = true; paint(); };

const RAMP_TEXT = { interp: "插值", interps: { linear: "线性", constant: "阶跃", ease: "缓和" }, space: "色彩空间", spaces: { srgb: "sRGB", oklab: "OKLab" }, flip: "翻转", addStop: "加色标", removeStop: "删色标", position: "位置" } as const;
// 亮暗一起调
let before: { ramp: ColorRamp; i: number } | null = null;   // 按下那一刻的色带：一起调的时候从它算，来回拖不走样
const wheel = mountColorWheel({ value: "#888888", text: { svPad: "饱和度和明度", hue: "色相", hex: "颜色：#rrggbb" }, emit: (v, changing) => {
  const s = step(); if (!s?.ramp) return; hsbOf = toHsb(hexToRgba8(v)!); before ??= { ramp: structuredClone(s.ramp), i: cur.stop }; if (together) s.ramp = moveTogether(before.ramp, before.i, v); else setStopColor(s.ramp, cur.stop, hexToRgba8(v)!); if (!changing) before = null; ramp.update(s.ramp); changed(); } });   // 一起调 = 别的色标照同一个变法跟着
$("wheel").append(wheel.el);
/** 方块跟着真的大小画，不然上面的圈会压扁。 */
const crisp = (w: { el: HTMLElement; update(v: string): void }, now: () => string | null) => { const pad = w.el.querySelector("canvas")!; new ResizeObserver(() => { if (!pad.clientWidth) return; pad.width = pad.clientWidth; pad.height = pad.clientHeight; const v = now(); if (v) { w.update(v === "#000000" ? "#000001" : "#000000"); w.update(v); } }).observe(pad); };
crisp(wheel, () => { const q = step()?.ramp?.stops[cur.stop]; return q ? hexOf(q.rgba) : null; });
const ramp = mountRampEditor({ value: { stops: [{ t: 0, rgba: [0, 0, 0, 255] }, { t: 1, rgba: [255, 255, 255, 255] }], interp: "linear", space: "oklab" }, selected: 0, ariaLabel: "这一组从暗到亮的颜色",
  text: RAMP_TEXT, selectClass: "strip-select",
  emit: (r) => { const s = step(); if (s?.ramp) { s.ramp = r; changed(); } }, onSelect: (i) => { if (i < 0) return; cur.stop = i; const s = ramp.selectedStop(); if (s) { wheel.update(hexOf(s.rgba)); paint(); } } });
$("ramp").append(ramp.el);
for (const el of ramp.el.querySelectorAll<HTMLElement>("*")) if (!el.children.length && el.textContent === "色彩空间") { const next = el.nextElementSibling as HTMLElement | null; el.hidden = true; if (next) next.hidden = true; }   // 这一页固定在 OKLab 里算，那一格不起作用，不露
for (const b of $("link").querySelectorAll("button")) b.onclick = () => { together = b.dataset.id === "all"; paint(); };

// 曲线（RGB 总的 + 三个通道，同 Photoshop）
const curve = mountCurveEditor({ value: makeStep("curves", null).curves!.comp, lockEndpointsT: true, selectClass: "strip-select", ariaLabel: "曲线", fmt: (t, v) => `${Math.round(t * 255)} → ${Math.round(v * 255)}`,
  text: { tangent: "切线", modes: { clampedAuto: "自动（不过冲）", auto: "自动", free: "自由", flat: "水平", linear: "直线", constant: "阶跃" }, broken: "断开", weighted: "加权", reset: "复位", addKey: "加点", removeKey: "删点" }, emit: (c) => { const s = step(); if (s?.curves) { s.curves[channel] = c; changed(); } } });
$("curve").append(curve.el); let channel: (typeof CHANNELS)[number] = "comp";
for (const b of $("channel").querySelectorAll("button")) b.onclick = () => { channel = b.dataset.id as typeof channel; const s = step(); if (s?.curves) curve.update(s.curves[channel]); paint(); };
// 渐变映射
let mapStop = 0; const mapWheel = mountColorWheel({ value: "#000000", text: { svPad: "饱和度和明度", hue: "色相", hex: "颜色：#rrggbb" }, emit: (v) => { const s = step(); if (!s?.map) return; setStopColor(s.map, mapStop, hexToRgba8(v)!); mapRamp.update(s.map); changed(); } });
const mapRamp = mountRampEditor({ value: makeStep("map", null).map!, selected: 0, ariaLabel: "渐变映射的色带", text: RAMP_TEXT, selectClass: "strip-select", emit: (r) => { const s = step(); if (s?.map) { s.map = r; changed(); } }, onSelect: (i) => { if (i < 0) return; mapStop = i; const q = mapRamp.selectedStop(); if (q) mapWheel.update(hexOf(q.rgba)); } });
$("map").append(mapRamp.el, mapWheel.el); crisp(mapWheel, () => { const q = step()?.map?.stops[mapStop]; return q ? hexOf(q.rgba) : null; });

const slider = (box: string, a: string, b: string, most: number, input: (v: number) => void) => { const row = document.createElement("label"); row.innerHTML = `<span>${a}</span><input type="range" min="${-most}" max="${most}" value="0"><span>${b}</span>`; const el = row.querySelector("input")!; el.oninput = () => { input(+el.value); changed(); }; $(box).append(row); return el; };
// 色标的色相、饱和度、明度：取色板的同一个颜色（HSB，同 Photoshop 的取色器），一根只动一样
let hsbOf: [number, number, number] = [0, 0, 0];
const toHsb = (c: readonly number[]): [number, number, number] => { const [r, g, b] = c as [number, number, number], mx = Math.max(r, g, b), d = mx - Math.min(r, g, b), h = !d ? hsbOf[0] : mx === r ? ((g - b) / d + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60; return [h, mx ? d / mx * 100 : hsbOf[1], mx / 2.55]; };
const ofHsb = ([h, S, B]: readonly number[]) => "#" + [5, 3, 1].map((n) => { const k = (n + h! / 60) % 6; return Math.round(B! * 2.55 * (1 - S! / 100 * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0"); }).join("");
const knob = ([["色相", 360], ["饱和度", 100], ["亮度", 100]] as const).map(([n, most], k) => { const row = document.createElement("label"); row.innerHTML = `<span>${n}</span><input type="range" min="0" max="${most}" step="any"><span class="num"></span>`; const el = row.querySelector("input")!; $("knob").append(row);
  el.oninput = () => { const q = step(); if (!q?.ramp) return; before ??= { ramp: structuredClone(q.ramp), i: cur.stop }; hsbOf[k] = +el.value; const v = ofHsb(hsbOf); if (together) q.ramp = moveTogether(before.ramp, before.i, v); else setStopColor(q.ramp, cur.stop, hexToRgba8(v)!); ramp.update(q.ramp); wheel.update(v); changed(); }; el.onchange = () => { before = null; }; return el; });

// 四个色轮
const wheelUi = ["全局", "阴影", "中间调", "高光"].map((n, z) => {
  const box = document.createElement("div"); box.className = "cw"; box.innerHTML = `<h4>${n}</h4><canvas title="拖 = 往那个颜色偏；点两下 = 归零"></canvas><label><span>明亮度</span><input type="range" min="-100" max="100" value="0"></label><label><span>饱和度</span><input type="range" min="-100" max="100" value="0"></label>`; $("wheels").append(box);
  const cv = box.querySelector("canvas")!, [light, sat] = [...box.querySelectorAll("input")] as [HTMLInputElement, HTMLInputElement], q = (): Wheel | null => step()?.wheels?.z[z] ?? null; let from: { x: number; y: number; px: number; py: number } | null = null;
  light.oninput = () => { q()!.light = +light.value; changed(); }; sat.oninput = () => { q()!.sat = +sat.value; changed(); };
  // 拖的是点，不是点到哪跳到哪：手指盖住也能细调。屏幕的上 = OKLab 的 +b（黄）、右 = +a（红）
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); from = { x: q()!.x, y: q()!.y, px: e.clientX, py: e.clientY }; }; cv.onpointerup = cv.onpointercancel = () => { from = null; };
  cv.onpointermove = (e) => { if (!from) return; const R = cv.clientWidth / 2 - 6; let x = from.x + (e.clientX - from.px) / R, y = from.y - (e.clientY - from.py) / R; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } Object.assign(q()!, { x, y }); changed(); };
  cv.ondblclick = () => { Object.assign(q()!, { x: 0, y: 0 }); changed(); };
  let disc: ImageData | null = null; return () => { const w = q(), W = Math.round(cv.clientWidth * devicePixelRatio); if (!w || !W) return; const g = cv.getContext("2d")!; if (!disc || disc.width !== W) { cv.width = cv.height = W; disc = g.createImageData(W, W); const R = W / 2 - 6 * devicePixelRatio; for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i + .5 - W / 2) / R, y = (W / 2 - j - .5) / R, d = Math.hypot(x, y); if (d > 1 + 1 / R) continue; const c = hexToRgba8(labHex([0.78, x * WHEEL_REACH, y * WHEEL_REACH]))!; disc.data.set([c[0], c[1], c[2], Math.max(0, Math.min(1, (1 - d) * R + 1)) * 255], (j * W + i) * 4); } }
    g.putImageData(disc, 0, 0); const R = W / 2 - 6 * devicePixelRatio, X = W / 2 + w.x * R, Y = W / 2 - w.y * R, p = devicePixelRatio; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = p; g.beginPath(); g.moveTo(W / 2, W / 2); g.lineTo(X, Y); g.stroke(); g.beginPath(); g.arc(X, Y, 6 * p, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2 * p; g.strokeStyle = "#222"; g.stroke(); light.value = String(w.light); sat.value = String(w.sat); };
});

// 色相 / 饱和度
const hsb = ([["色相", 180], ["饱和度", 100], ["亮度", 100], ["对比度", 100]] as const).map(([n, most], k) => slider("hsb", n, "", most, (v) => { const s = step(); if (s?.hsb) s.hsb[k] = v; }));

// 色彩平衡
const bal = () => step()?.balance ?? noBalance([0.25, 0.5, 0.75]), zoned = (): { at: V3; old?: boolean } => step()?.wheels ?? bal();   // zoned = 直方图和把手现在管着的那一份
const sliders = [["青", "红"], ["品红", "绿"], ["黄", "蓝"]].map(([a, b], k) => slider("axes", a!, b!, 100, (v) => { bal().v[zone * 3 + k] = v; })), hist = $<HTMLCanvasElement>("hist"), PAD = 9;
/** 直方图：横 = 明度，柱子 = 这一步吃进来、调过之后的颜色；三条线 = 每个明度各听多少；三个把手。 */
function drawHist(s: Step): void {
  const spots = inputOf(s), b = zoned(), at = b.at, r = devicePixelRatio, W = hist.clientWidth, H = hist.clientHeight, plot = H - 18, g = hist.getContext("2d")!, N = 80, X = (x: number) => PAD + x * (W - 2 * PAD);
  hist.width = W * r; hist.height = H * r; g.scale(r, r); const after = walk([s], owner(), spots).out.px, bins = Array.from({ length: N }, () => [0, 0, 0, 0]); spots.n.forEach((n, i) => { const L = lab(spots.px[i * 4]!, spots.px[i * 4 + 1]!, spots.px[i * 4 + 2]!)[0], q = bins[Math.min(N - 1, Math.max(0, Math.floor(L * N)))]!; q[0]! += n; for (let k = 0; k < 3; k++) q[k + 1]! += after[i * 4 + k]! * n; });
  const top = Math.max(1, ...bins.map((q) => q[0]!)); g.fillStyle = "#e9e6de"; g.fillRect(PAD, 0, W - 2 * PAD, plot);
  bins.forEach((q, i) => { if (!q[0]) return; const h = Math.max(3, (q[0] / top) ** 0.4 * (plot - 4)); g.fillStyle = `rgb(${[1, 2, 3].map((k) => Math.round(q[k]! / q[0]!)).join()})`; g.fillRect(X(i / N), plot - h, (W - 2 * PAD) / N + 0.5, h); });
  const ink = ["#3b4a8f", "#6b6b6b", "#c9822b"]; for (let z = 0; z < 3; z++) { g.beginPath(); for (let i = 0; i <= 120; i++) { const x = i / 120, y = b.old ? oldWeights(enc(x ** 3))[z]! : weights(x, at)[z]!; g[i ? "lineTo" : "moveTo"](X(x), plot - 2 - y * (plot - 6)); } g.strokeStyle = "#fff"; g.lineWidth = 3.5; g.stroke(); g.strokeStyle = ink[z]!; g.lineWidth = z === zone ? 2.2 : 1; g.stroke(); }
  if (!b.old) at.forEach((x, z) => { g.beginPath(); g.moveTo(X(x), plot + 1); g.lineTo(X(x) - 7, plot + 12); g.lineTo(X(x) + 7, plot + 12); g.closePath(); g.fillStyle = ink[z]!; g.fill(); if (z === zone) { g.strokeStyle = "#2b6cb0"; g.lineWidth = 2; g.stroke(); } });
}
let held = -1; const histX = (e: PointerEvent) => { const q = hist.getBoundingClientRect(); return (e.clientX - q.left - PAD) / (q.width - 2 * PAD); }, handles = () => zoned().at;
hist.addEventListener("pointerdown", (e) => { if (zoned().old) return; const at = handles(), x = histX(e); held = at.reduce((a, v, i) => (Math.abs(v - x) < Math.abs(at[a]! - x) ? i : a), 0); zone = held; hist.setPointerCapture(e.pointerId); paint(); });
hist.addEventListener("pointermove", (e) => { if (held < 0) return; const at = [...handles()] as V3, gap = 0.02; at[held] = Math.min(held < 2 ? at[held + 1]! - gap : 1, Math.max(held > 0 ? at[held - 1]! + gap : 0, histX(e))); zoned().at = at; changed(); });
for (const t of ["pointerup", "pointercancel"]) hist.addEventListener(t, () => { held = -1; });
for (const b of $("zone").querySelectorAll("button")) b.onclick = () => { zone = +b.dataset.id!; paint(); };
for (const b of $("formula").querySelectorAll("button")) b.onclick = () => { bal().old = b.dataset.id === "old"; changed(); };
$("auto").onclick = () => { zoned().at = placeHandles(inputOf(step()!)); changed(); }; $("zero").onclick = () => { bal().v.fill(0); changed(); };
$("keep").onchange = () => { bal().keep = $<HTMLInputElement>("keep").checked; changed(); };

// 那一串
function rows(): void {
  if (!step()) openId = (openKind && steps().find((s) => s.kind === openKind) || steps().at(-1))?.id ?? 0;
  for (const k of KINDS) $("shelf").append($("edit-" + k.kind));   // 编辑器只有一份，先收回来再挂到点开的那一步下面
  $("steps").replaceChildren(...steps().map((s) => {
    const el = document.createElement("div"); el.className = "step-row"; el.dataset.id = String(s.id); el.innerHTML = `<div class="head"><button class="grip" title="拖着换先后"><i></i></button><button class="name">${KINDS.find((k) => k.kind === s.kind)!.name}</button><input type="checkbox" class="eye" title="开关"><button class="del" title="拿掉">${icon("trash-can")}</button></div>`;
    (el.querySelector(".name") as HTMLElement).onclick = () => { openId = openId === s.id ? -1 : s.id; openKind = openId === s.id ? s.kind : null; rows(); };
    (el.querySelector(".eye") as HTMLInputElement).onchange = (e) => { s.on = (e.target as HTMLInputElement).checked; changed(); }; (el.querySelector(".del") as HTMLElement).onclick = () => { const l = steps(); l.splice(l.indexOf(s), 1); rows(); changed(); };
    const grip = el.querySelector(".grip") as HTMLElement; grip.onpointerdown = (e) => { grip.setPointerCapture(e.pointerId); $("steps").classList.add("dragging"); el.classList.add("held"); };
    grip.onpointermove = (e) => { if (!el.classList.contains("held")) return; const l = steps(), i = l.indexOf(s), up = el.previousElementSibling as HTMLElement | null, down = el.nextElementSibling as HTMLElement | null, mid = (x: HTMLElement) => { const q = x.getBoundingClientRect(); return q.top + q.height / 2; };   // 挪的是旁边那一行，手里这一行不动，按住才不会断
      if (up && e.clientY < mid(up)) { el.after(up); l.splice(i, 1); l.splice(i - 1, 0, s); changed(); } else if (down && e.clientY > mid(down)) { el.before(down); l.splice(i, 1); l.splice(i + 1, 0, s); changed(); } };
    grip.onpointerup = grip.onpointercancel = () => { $("steps").classList.remove("dragging"); el.classList.remove("held"); };
    if (s.id === openId) { const body = $("edit-" + s.kind); el.append(body); if (s.wheels || s.balance) body.prepend($("histbox")); if (s.ramp) { cur.stop = Math.max(0, Math.min(s.ramp.stops.length - 1, cur.stop)); } } return el; }));
  const s = step(); if (s?.ramp) { ramp.update(s.ramp); ramp.select(cur.stop); wheel.update(hexOf(s.ramp.stops[cur.stop]!.rgba)); } if (s?.curves) curve.update(s.curves[channel]); if (s?.map) { mapStop = Math.min(mapStop, s.map.stops.length - 1); mapRamp.update(s.map); mapRamp.select(mapStop); mapWheel.update(hexOf(s.map.stops[mapStop]!.rgba)); }
  $("add").replaceChildren(...KINDS.filter((k) => scope === "group" || k.kind !== "ramp").map((k) => { const b = document.createElement("button"); b.className = "btn"; b.dataset.id = k.kind; b.textContent = k.name; b.onclick = () => { const n = makeStep(k.kind, owner(), walk(steps(), owner(), scope === "whole" ? beforeWhole() : spotsOf(group().g)).out); steps().push(n); openId = n.id; openKind = k.kind; rows(); }; return b; }));
  paint();
}

function pickGroup(i: number, stop = group().g.tones.length - 1): void { cur.picked = i; cur.stop = Math.max(0, stop); scope = "group"; rows(); }
const show = (tones: readonly number[] | null) => { preview = tones && new Set(tones); stale = true; };
/** 一个能按、能拖的色块：点 = 选中；拖到别的组 = 并进去，拖到「新的一组」= 自成一组；停在上面、按着 = 画面上预览它管的那些像素。 */
function grabbable(el: HTMLElement, tones: readonly number[], click: () => void): void {
  let from: { x: number; y: number } | null = null, ghost: HTMLElement | null = null; const over = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".group, #newgroup") ?? null, mark = (x: HTMLElement | null) => { for (const q of document.querySelectorAll(".target")) q.classList.remove("target"); x?.classList.add("target"); };
  el.onpointerenter = (e) => { if (e.pointerType === "mouse" && !e.buttons) show(tones); }; el.onpointerleave = (e) => { if (e.pointerType === "mouse" && !from) show(null); };
  el.onpointerdown = (e) => { if (e.button) return; e.stopPropagation(); el.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY }; show(tones); };
  el.onpointermove = (e) => { if (!from) return; if (!ghost && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) { ghost = document.createElement("div"); ghost.className = "ghost"; ghost.style.background = strip(tones.map((t) => labHex(cur.swatches[t]!.center))); document.body.append(ghost); $("groups").classList.add("sorting"); } if (ghost) { ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; mark(over(e)); } };
  const end = (e: PointerEvent, drop: boolean) => { if (!from) return; from = null; const dragged = ghost; ghost?.remove(); ghost = null; mark(null); $("groups").classList.remove("sorting"); show(null); if (!dragged) { if (drop) click(); return; }
    const t = drop ? over(e) : null; if (!t) return; moveTones(cur, tones, t.id === "newgroup" ? null : cur.groups[+t.dataset.i!]!); scope = "group"; stale = true; panel(true); };
  el.onpointerup = (e) => end(e, true); el.onpointercancel = (e) => end(e, false);
}
function panel(keep = false): void {
  for (const [box, on] of [["models", curId], ["shading", lit ? "lit" : "flat"]] as const) for (const b of $(box).querySelectorAll("button")) b.classList.toggle("on", b.dataset.id === on);
  const { picture, flat } = cur.model; $("shading").hidden = picture; $("kind").hidden = !picture; for (const b of $("kind").querySelectorAll("button")) b.classList.toggle("on", (b.dataset.id === "flat") === !!flat); $("tones").hidden = !!flat; for (const { p, el, num, row } of paramUi) { el.value = String(cur.params[p.key]); num.textContent = String(cur.params[p.key]); row.hidden = !flat && row.classList.contains("reads"); } $("try").hidden = !MODELS.find((m) => m.id === curId)!.try; $("count").textContent = String(cur.swatches.length);
  $("groups").replaceChildren(...cur.groups.map((x, i) => { const b = document.createElement("div"); b.className = "group"; b.dataset.i = String(i); b.innerHTML = `<div class="chips"></div><span class="share">${Math.max(1, Math.round(byShare(cur, x.g.tones) * 100))}%</span>`;
    for (const [k, t] of x.g.tones.entries()) { const c = document.createElement("div"); c.className = "chip"; c.innerHTML = "<i></i><b></b>"; c.title = "上 = 原来，下 = 现在。拖到别的组里 = 并进去"; grabbable(c, [t], () => pickGroup(i, k)); b.firstElementChild!.append(c); } grabbable(b, x.g.tones, () => pickGroup(i, x.g.tones.length - 1)); return b; }), $("newgroup"));
  if (!keep) { cur.picked = Math.min(cur.picked, cur.groups.length - 1); cur.stop = group().g.tones.length - 1; } stale = true; rows();
}
const strip = (c: readonly string[]) => (c.length === 1 ? c[0]! : `linear-gradient(to right, ${c.map((x, i) => `${x} ${i / c.length * 100}% ${(i + 1) / c.length * 100}%`).join()})`);
/** 每一组的几种颜色走完整串之后（含整张画那一串）。 */
function results(): string[][] { const w: Batch[] = cur.whole.some((s) => active(s, null)) ? walk(cur.whole, null, beforeWhole()).fns : []; return cur.groups.map((x) => { const px = [...walk(x.steps, x.g, spotsOf(x.g)).fns, ...w].reduce((p, f) => f(p), new Uint8ClampedArray(x.g.source.stops.flatMap((c) => c.rgba))); return x.g.tones.map((_, i) => hexOf([...px.subarray(i * 4, i * 4 + 3)])); }); }
const busy = (x: Set) => x.steps.some((s) => active(s, x.g));
function paint(): void {
  const now = results(), s = step(), set = group();
  [...$("groups").querySelectorAll(".group")].forEach((el, i) => { const x = cur.groups[i]!; [...el.querySelectorAll<HTMLElement>(".chip")].forEach((c, k) => { (c.children[0] as HTMLElement).style.background = hexOf(x.g.source.stops[k]!.rgba); (c.children[1] as HTMLElement).style.background = now[i]![k]!; }); el.classList.toggle("on", scope === "group" && i === cur.picked); });
  for (const [box, on] of [["scope", scope], ["link", together ? "all" : "one"], ["zone", String(zone)], ["formula", bal().old ? "old" : "new"], ["channel", channel]] as const) for (const x of $(box).querySelectorAll("button")) x.classList.toggle("on", x.dataset.id === on);
  for (const el of $("steps").children) { const q = steps().find((x) => x.id === +(el as HTMLElement).dataset.id!)!; el.classList.toggle("off", !q.on); el.classList.toggle("idle", !active(q, owner())); (el.querySelector(".eye") as HTMLInputElement).checked = q.on; }
  $("was").style.background = rampCssGradient(bakeRampLut(set.g.source)); $<HTMLButtonElement>("split").disabled = set.g.tones.length < 2;
  const fixed = set.steps.length === 1 && set.steps[0]!.kind === "ramp"; $<HTMLButtonElement>("reset-one").disabled = scope === "whole" ? !cur.whole.length : !busy(set) && fixed; $<HTMLButtonElement>("reset-all").disabled = !cur.whole.length && cur.groups.every((x) => !busy(x) && x.steps.length === 1);
  if (s?.hsb) hsb.forEach((el, k) => { el.value = String(s.hsb![k]); }); if (s?.balance) { sliders.forEach((el, k) => { el.value = String(s.balance!.v[zone * 3 + k]); }); $<HTMLInputElement>("keep").checked = s.balance.keep; $<HTMLInputElement>("keep").disabled = s.balance.old; }
  if (s?.ramp) { hsbOf = before ? hsbOf : toHsb(s.ramp.stops[cur.stop]!.rgba); knob.forEach((el, k) => { el.value = String(hsbOf[k]); el.nextElementSibling!.textContent = String(Math.round(hsbOf[k]!)); }); } if (s?.wheels) wheelUi.forEach((f) => f()); if (s?.wheels || s?.balance) { $<HTMLButtonElement>("auto").disabled = !!zoned().old || placeHandles(inputOf(s)).every((x, i) => Math.abs(x - zoned().at[i]!) < 1e-6); drawHist(s); }
}
for (const b of $("scope").querySelectorAll("button")) b.onclick = () => { scope = b.dataset.id as typeof scope; rows(); };
// 认颜色、分组的参数
const PARAMS: { key: keyof Params; name: string; min: number; max: number; step: number; say: string }[] = [
  { key: "noise", name: "平整容差", min: 0, max: 40, step: 1, say: "和旁边差几级以内算平整。图有噪点、JPEG 压过、有渐变，就调大" }, { key: "near", name: "合并相近色", min: 0.005, max: 0.12, step: 0.001, say: "多接近算同一种颜色。认出一大排差不多的颜色，就调大；两种颜色被当成一种，就调小" }, { key: "least", name: "忽略小块", min: 0, max: 1, step: 0.01, say: "占画面平整处百分之几以下的颜色不要。眼睛、饰品没认出来，就调小" },
  { key: "hue", name: "色相差", min: 0, max: 90, step: 1, say: "同一组里，直接相接的两种颜色色相最多差几度。亮部暗部被分成两组，就调大" }, { key: "vivid", name: "鲜艳差", min: 1, max: 10, step: 0.1, say: "鲜艳程度最多差几倍。暗部比亮部鲜艳很多却没进同一组，就调大" }, { key: "touch", name: "相接程度", min: 0, max: 50, step: 1, say: "直接挨着、中间没有描线的边至少占百分之几。不相干的东西被并成一组，就调大" }, { key: "ink", name: "黑色分界", min: 0, max: 0.6, step: 0.01, say: "比这个还暗的不和别的成组（描线）。黑头发、黑衣服的暗部被单独分开，就调小" } ];
const paramUi = PARAMS.map((p) => { const row = document.createElement("div"); row.className = "param"; row.innerHTML = `<label><span>${p.name}</span><input type="range" min="${p.min}" max="${p.max}" step="${p.step}"><span class="num"></span></label><div class="small">${p.say}</div>`; $("params").append(row); const el = row.querySelector("input")!, reads = p.key in FLAT_DEFAULTS, num = row.querySelector(".num")!; if (reads) row.classList.add("reads");
  el.oninput = () => { cur.params[p.key] = +el.value; num.textContent = el.value; if (!reads) again(false); }; el.onchange = () => { if (reads) again(true); }; return { p, el, num, row }; });
/** 重新分组：每种颜色已经调成什么留着，组上别的调色、手动拖过的分组不留。reads = 连颜色也重新认：全部重来。 */
function again(reads: boolean): void {
  if (!reads) { const sets = groupTones(cur.swatches, cur.contact, cur.params).map((t) => remake(cur, null, t)).sort((a, b) => byShare(cur, b.g.tones) - byShare(cur, a.g.tones)); cur.groups = sets; cur.baked = []; panel(); return; }
  say("正在认颜色…"); setTimeout(() => { readAsFlat(cur.model, true, cur.params); cur.whole = []; take(cur, 0); say(""); panel(); }, 30);
}
$("defaults").onclick = () => { const reads = !!cur.model.flat && (Object.keys(FLAT_DEFAULTS) as (keyof FlatParams)[]).some((k) => cur.params[k] !== FLAT_DEFAULTS[k]); cur.params = defaults(!!cur.model.flat); again(reads); };
const tab = (m: (typeof MODELS)[number]) => { const b = document.createElement("button"); b.textContent = m.name; b.dataset.id = m.id; b.onclick = () => void open(m.id); $("models").append(b); };
MODELS.forEach(tab);
// 打开自己的图：选、拖进来、粘贴。只在这一页里处理，不往外传
const say = (t: string) => { $("say").textContent = t; $("say").hidden = !t; };
async function openFile(file: File | null | undefined): Promise<void> {
  if (!file) return; say("正在认颜色…"); await new Promise((r) => setTimeout(r, 30));
  let picture: ImageData; try { picture = await readPicture(file); } catch { say(`打不开「${file.name}」：浏览器读不了这种图片`); setTimeout(() => say(""), 5000); return; }
  const m = { id: "file-" + MODELS.length, name: file.name.replace(/\.[^.]*$/, "").slice(0, 10) || "图片", swatches: 8, picture }; MODELS.push(m); tab(m); await open(m.id); say("");
}
$("compare").onclick = () => { compare = !compare; $("compare").classList.toggle("on", compare); $("stage").classList.toggle("compare", compare); dirty = true; };
$("pick").onclick = () => $("file").click(); $<HTMLInputElement>("file").onchange = (e) => { const el = e.target as HTMLInputElement; void openFile(el.files?.[0]); el.value = ""; };
addEventListener("dragover", (e) => { if (!e.dataTransfer?.types.includes("Files")) return; e.preventDefault(); $("drop").hidden = false; }); addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").hidden = true; });
addEventListener("drop", (e) => { e.preventDefault(); $("drop").hidden = true; void openFile(e.dataTransfer?.files[0]); }); addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files ?? [])][0]; if (f) { e.preventDefault(); void openFile(f); } });
for (const b of $("kind").querySelectorAll("button")) b.onclick = () => { const flat = b.dataset.id === "flat"; if (flat === !!cur.model.flat) return; say("正在认颜色…"); setTimeout(() => { cur.params = defaults(flat); readAsFlat(cur.model, flat, cur.params); cur.whole = []; take(cur, MODELS.find((m) => m.id === curId)!.swatches || 8); say(""); panel(); }, 30); };
for (const b of $("shading").querySelectorAll("button")) b.onclick = () => { lit = b.dataset.id === "lit"; dirty = true; panel(); };
for (const b of $("link").querySelectorAll("button")) b.onclick = () => { together = b.dataset.id === "all"; for (const x of $("link").querySelectorAll("button")) x.classList.toggle("on", x === b); };
for (const [id, d] of [["less", -1], ["more", 1]] as const) $(id).onclick = () => { const k = cur.swatches.length + d; if (k < 2 || k > 12) return; take(cur, k); panel(); };
$("split").onclick = () => { const x = group(); cur.groups = cur.groups.flatMap((q) => (q === x ? x.g.tones.map((t) => remake(cur, null, [t])) : [q])); cur.baked = []; panel(); };
const clear = () => { cur.groups = cur.groups.map((x) => fresh(x.g)); cur.whole = []; };
$("reset-one").onclick = () => { if (scope === "whole") cur.whole = []; else cur.groups[cur.picked] = fresh(group().g); stale = true; rows(); };
$("reset-all").onclick = () => { clear(); stale = true; rows(); };
function tryIt(list: Try[]): void { clear(); for (const t of list) { const i = nearestTone(cur.swatches, lab(...([1, 3, 5].map((k) => parseInt(t.from.slice(k, k + 2), 16)) as V3)), 1), x = cur.groups.find((q) => q.g.tones.includes(i))!; setStopColor(x.steps[0]!.ramp!, x.g.tones.indexOf(i), hexToRgba8(t.to)!); } scope = "group"; stale = true; rows(); }
$("try").onclick = () => tryIt(MODELS.find((m) => m.id === curId)!.try!);
const hold = (on: boolean) => () => { peek = on; stale = true; }; $("peek").addEventListener("pointerdown", (e) => { $("peek").setPointerCapture(e.pointerId); hold(true)(); }); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) $("peek").addEventListener(t, hold(false));
document.addEventListener("contextmenu", (e) => e.preventDefault());

/** 测试用（run.mjs）。 */
(window as any).__probe = { state: () => { const now = results(), q = step(); return { id: curId, groups: cur.groups.map((x, i) => ({ source: x.g.source.stops.map((c) => hexOf(c.rgba)), now: now[i]! })), picked: cur.picked, steps: steps().map((x) => x.kind), at: q?.balance || q?.wheels ? handles() : null }; }, darkenRamp() { const r = steps().find((x) => x.ramp)!.ramp!; r.stops.forEach((x) => { x.rgba = x.rgba.map((c, k) => (k < 3 ? Math.round(c * 0.6) : c)) as typeof x.rgba; }); changed(); }, tryIt,
  texture() { recolorPass(); const { w, h, rgba, fbo } = cur.model, o = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); stale = true; let worst = 0; for (let i = 0; i < o.length; i += 4) if (rgba[i + 3]) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(o[i + c]! - rgba[i + c]!)); let b = ""; for (let i = 0; i < o.length; i += 32768) b += String.fromCharCode(...o.subarray(i, i + 32768)); return { w, h, worst, rgba: btoa(b) }; } };
void open(MODELS[0]!.id).then(() => frame(), (e) => { document.body.append(Object.assign(document.createElement("pre"), { textContent: "打不开：" + e })); });
