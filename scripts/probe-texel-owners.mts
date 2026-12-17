// scripts/probe-texel-owners.mts —— 绘制工单第 6 刀的探针：在 node 里把「光标下的那一格」标出来，画成 SVG（不开浏览器）。
// created 2026-12-09 by Claude Fable 5.2。用法：node scripts/probe-texel-owners.mts <输出文件夹>
//   同一份几何（2 × 1 × 0.5 米的方块，一米 16 格，铺好）三张图：
//     1-box.svg          没有修改器。
//     2-mirror.svg       加了对称：光标落在镜出来的那一半上，标出来的是和存着的那一半共用的同一格。
//     3-subdivision.svg  再加细分：光标打在光滑的那一份上。
//   每张图左边 = 从相机看过去的模型（最后那一份的面的边；红叉 = 光标；红框 = 那一格在模型上的样子，共用这一格的每张面各一个），
//   右边 = 画布（每一格照它归的那一块上色；没人的格留白；黑线 = 每块多边形；红框 = 光标下的那一格，红点 = 它的取样点）。
//   光标 → 射线是这里自己摆的一台相机（屏幕到射线是画笔工具的事，第 18 刀）。
import { APIRegistry } from "../src/systems/api/registry.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { finalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { derivedAttributesOf, finalTriMeshOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "./gen-commands.mts";

const fs = (await import("node:fs" as string)) as { mkdirSync(p: string, o: { recursive: boolean }): void; writeFileSync(p: string, s: string): void };
const out = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
if (!out) throw new Error("usage: node scripts/probe-texel-owners.mts <out dir>");
fs.mkdirSync(out, { recursive: true });

const ROOT = "00000000-0000-4000-8000-000000000001" as Guid, COL = "UVMap";
let d: Document = productDocument();
try { texelOwnersOf(d); } catch { d = withGeometryReadings(d); }
const api = new APIRegistry(d, PRODUCT_API_MODULES);
api.runGesture([
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
  { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [1.5, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 1, 0.5] } },
  { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
]);
const corners = d.reader.table(ROOT, "corner")!.end;
d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: corners }, (_, i) => i), values: new Float64Array(2 * corners).fill(NaN) } }], { label: "no place" });
api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);

type V = readonly [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const HUES = ["#f6c8a8", "#bfe3b4", "#b9d4f1", "#f3e3a2", "#e0c3ee", "#b8e6e0"];

/** 一张图：相机在 eye 看着 look，光标在屏幕的 (sx, sy)（−1…1）。 */
function draw(file: string, title: string, eye: V, look: V, sx: number, sy: number): void {
  const fwd = unit(sub(look, eye)), right = unit(cross(fwd, [0, 0, 1])), up = cross(right, fwd), F = 1.6;   // F = 焦距
  const project = (p: ArrayLike<number>): [number, number] => { const q = sub([p[0], p[1], p[2]], eye), z = dot(q, fwd); return [F * dot(q, right) / z, F * dot(q, up) / z]; };
  const dir: V = [fwd[0] * F + right[0] * sx + up[0] * sy, fwd[1] * F + right[1] * sx + up[1] * sy, fwd[2] * F + right[2] * sx + up[2] * sy];
  const tri = finalTriMeshOf(d, ROOT), owners = texelOwnersOf(d).of(ROOT, COL), hit = finalSurfaceHit(d, ROOT, { origin: eye, dir });
  if (tri === null || typeof tri === "string" || !owners) throw new Error(`${file}: nothing to draw`);
  const uv = derivedAttributesOf(d).get(ROOT).final.column("corner", COL);
  // 光标下的那一格：落点在这一列上的值 = 三个角上的值照 weights 混
  let cell: [number, number] | null = null, at: [number, number] | null = null;
  if (hit) { at = [0, 1].map((k) => hit.corners.reduce((s, c, i) => s + hit.weights[i] * uv[2 * c + k], 0)) as [number, number]; if (Number.isFinite(at[0]) && Number.isFinite(at[1])) cell = [Math.floor(at[0]), Math.floor(at[1])]; }
  const polygon = cell && cell[0] >= 0 && cell[1] >= 0 && cell[0] < owners.width && cell[1] < owners.height ? owners.owner[cell[1] * owners.width + cell[0]] : -1;
  const at = cell ? owners.sample(cell[0], cell[1]) : null, sample = at ? [at.u, at.v] as const : null;

  const L = 520, H = 420, S = 7, M = 24, K = 300, W = L + 2 * M + owners.width * S + M;
  const X3 = (p: [number, number]) => L / 2 + p[0] * K, Y3 = (p: [number, number]) => 30 + H / 2 - p[1] * K, XU = (u: number) => L + M + u * S, YU = (v: number) => 40 + v * S;
  const s: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Math.max(H + 40, 60 + owners.height * S)}" font-family="sans-serif">`, `<rect width="100%" height="100%" fill="#fff"/>`,
    `<text x="12" y="20" font-size="14">${title}</text>`];
  // 左：模型。面的边照离相机的远近从远到近画（面涂成它那一块的颜色）
  const order = Array.from({ length: tri.faceRows }, (_, f) => f).filter((f) => tri.ringStart[f + 1] - tri.ringStart[f] >= 3)
    .map((f) => { let z = 0; const m = tri.ringStart[f + 1] - tri.ringStart[f]; for (let k = tri.ringStart[f]; k < tri.ringStart[f + 1]; k++) { const o = 3 * tri.ringPoint[k]; z += dot(sub([tri.position[o], tri.position[o + 1], tri.position[o + 2]], eye), fwd) / m; } return [f, z] as const; })
    .sort((a, b) => b[1] - a[1]);
  const polygonOfFace = new Map<number, number>();
  owners.blockFaces.forEach((fs_, i) => fs_.forEach((f) => polygonOfFace.set(f, i)));
  for (const [f] of order) {
    const pts: string[] = [];
    for (let k = tri.ringStart[f]; k < tri.ringStart[f + 1]; k++) { const o = 3 * tri.ringPoint[k], q = project([tri.position[o], tri.position[o + 1], tri.position[o + 2]]); pts.push(`${X3(q).toFixed(1)},${Y3(q).toFixed(1)}`); }
    const i = polygonOfFace.get(f);
    s.push(`<polygon points="${pts.join(" ")}" fill="${i === undefined ? "#eee" : HUES[i % HUES.length]}" fill-opacity="0.85" stroke="#555" stroke-width="0.8"/>`);
  }
  // 那一格在模型上的样子：共用这一格的每张面各一个（格的四个角在这张面上的空间位置）
  if (cell && polygon >= 0) for (const f of owners.blockFaces[polygon]) {
    const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => owners.positionOn(f, cell![0] + a, cell![1] + b)).filter((p) => p !== null).map((p) => { const q = project(p!); return `${X3(q).toFixed(1)},${Y3(q).toFixed(1)}`; });
    s.push(`<polygon points="${quad.join(" ")}" fill="#e00" fill-opacity="0.35" stroke="#e00" stroke-width="1.5"/>`);
  }
  const cx = L / 2 + sx * K, cy = 30 + H / 2 - sy * K;
  s.push(`<path d="M${cx - 7} ${cy - 7}L${cx + 7} ${cy + 7}M${cx - 7} ${cy + 7}L${cx + 7} ${cy - 7}" stroke="#e00" stroke-width="2"/>`);
  // 右：画布
  for (let y = 0; y < owners.height; y++) for (let x = 0; x < owners.width; x++) { const i = owners.owner[y * owners.width + x]; if (i >= 0) s.push(`<rect x="${XU(x)}" y="${YU(y)}" width="${S}" height="${S}" fill="${HUES[i % HUES.length]}"/>`); }
  for (let i = 0; i <= owners.width; i++) s.push(`<line x1="${XU(i)}" y1="${YU(0)}" x2="${XU(i)}" y2="${YU(owners.height)}" stroke="#fff" stroke-width="0.5"/>`);
  for (let j = 0; j <= owners.height; j++) s.push(`<line x1="${XU(0)}" y1="${YU(j)}" x2="${XU(owners.width)}" y2="${YU(j)}" stroke="#fff" stroke-width="0.5"/>`);
  for (const P of owners.blockFaces.flat().map((f) => owners.polygonOn(f)!)) { const pts: string[] = []; for (let k = 0; k < P.length; k += 2) pts.push(`${XU(P[k])},${YU(P[k + 1])}`); s.push(`<polygon points="${pts.join(" ")}" fill="none" stroke="#333" stroke-width="1"/>`); }
  s.push(`<rect x="${XU(0)}" y="${YU(0)}" width="${owners.width * S}" height="${owners.height * S}" fill="none" stroke="#999"/>`);
  if (cell) s.push(`<rect x="${XU(cell[0])}" y="${YU(cell[1])}" width="${S}" height="${S}" fill="none" stroke="#e00" stroke-width="2"/>`);
  if (sample) s.push(`<circle cx="${XU(sample[0])}" cy="${YU(sample[1])}" r="1.8" fill="#e00"/>`);
  const say = !hit ? "没打中" : `面 ${hit.face}（存着的面 ${hit.storedFace}）· UV (${at![0].toFixed(2)}, ${at![1].toFixed(2)}) · 格 (${cell?.[0]}, ${cell?.[1]}) · ${polygon < 0 ? "没人" : `归第 ${polygon} 块（面 ${owners.blockFaces[polygon].join("、")}）`}`;
  s.push(`<text x="12" y="${H + 30}" font-size="13">${say}</text>`, `<text x="${XU(0)}" y="30" font-size="13">画布 ${owners.width} × ${owners.height} 格 · ${owners.blockFaces.length} 块</text>`, "</svg>");
  fs.writeFileSync(`${out}/${file}`, s.join("\n"));
  console.log(`${file}: ${say}`);
}

draw("1-box.svg", "没有修改器", [4.2, -3, 2.2], [1.5, 0, 0], -0.15, 0.1);
api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "mirror", new_modifier: "00000000-0000-4000-8000-000000000007", params: { axis: "x" } } }]);
draw("2-mirror.svg", "对称：光标落在镜出来的那一半上", [-1.5, -6, 3.5], [0, 0, 0], -0.42, 0.02);
api.runGesture([{ name: "modifier.add", args: { asset: ROOT, type: "subdivision", new_modifier: "00000000-0000-4000-8000-000000000008", params: { levels: 2 } } }]);
draw("3-subdivision.svg", "对称 + 细分两级：光标打在光滑的那一份上", [-1.5, -6, 3.5], [0, 0, 0], 0.4, 0.05);
