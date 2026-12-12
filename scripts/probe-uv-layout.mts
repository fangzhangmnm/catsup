// scripts/probe-uv-layout.mts —— 绘制工单第 5 刀的探针：在 node 里铺一遍，把画布上每张面占的那一块画成一张 SVG（不开浏览器）。
// created 2026-12-09 by Claude Fable 5.2。用法：node scripts/probe-uv-layout.mts <输出文件夹>
//   三张图，同一份几何（2 × 1 × 0.5 米的方块，一米 16 格）：
//     1-first.svg     头一次铺（给了密度）：六张面各占一块。
//     2-keep.svg      倒角两条边、挤出一张面之后（长出来的面没有位置）不给密度再铺（keep）：老面一格不动（灰），新面（蓝）躲开老面、密度照老面。
//     3-move.svg      重排（existing: "move"）：每张面都重新找地方，形状不变。
//   一格 = 画布上的一个像素；细线 = 格子；面上的数 = 面的行号。
import { APIRegistry } from "../src/systems/api/registry.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "./gen-commands.mts";

const fs = (await import("node:fs" as string)) as { mkdirSync(p: string, o: { recursive: boolean }): void; writeFileSync(p: string, s: string): void };
const out = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
if (!out) throw new Error("usage: node scripts/probe-uv-layout.mts <out dir>");
fs.mkdirSync(out, { recursive: true });

const ROOT = "00000000-0000-4000-8000-000000000001", COL = "UVMap";
const d: Document = productDocument(), api = new APIRegistry(d, PRODUCT_API_MODULES);
api.runGesture([
  { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
  { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 1, 0.5] } },
  { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "nan", differ: "quiet", interpolation: "linear" } } } },
] as never);
// 加的列默认填 0；「开始画」那一步会把现有的角全部写成 NaN（数据契约第二节）。这里照它做一遍：直接对着文档写（API 的参数的 schema只收有限的数）。
const corners = d.reader.table(ROOT, "corner")!.end;
d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: corners }, (_, i) => i), values: new Float64Array(2 * corners).fill(NaN) } }] as never, { label: "no place" });

/** 每张活着的、有位置的面在画布上的多边形。 */
function polygons(): Map<number, number[][]> {
  const F = d.reader.table(ROOT, "face")!, C = d.reader.table(ROOT, "corner")!, fc = F.column("corner"), cn = C.column("next"), uv = C.column(COL);
  const m = new Map<number, number[][]>();
  for (let f = 0; f < F.end; f++) {
    if (!F.alive(f) || fc[f] === -1) continue;
    const p: number[][] = [];
    for (let c0 = fc[f], cur = c0; ; ) { p.push([uv[2 * cur], uv[2 * cur + 1]]); cur = cn[cur]; if (cur === c0) break; }
    if (p.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v))) m.set(f, p);
  }
  return m;
}
function draw(file: string, title: string, fresh: ReadonlySet<number>): void {
  const P = polygons(), S = 10, M = 30;
  let w = 1, h = 1;
  for (const p of P.values()) for (const [u, v] of p) { w = Math.max(w, Math.ceil(u)); h = Math.max(h, Math.ceil(v)); }
  const X = (u: number) => M + u * S, Y = (v: number) => M + 24 + v * S;
  const s: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${2 * M + w * S}" height="${2 * M + 24 + h * S}" font-family="sans-serif">`, `<rect width="100%" height="100%" fill="#fff"/>`, `<text x="${M}" y="${M}" font-size="15">${title} · 画布 ${w} × ${h} 格 · ${P.size} 张面</text>`];
  for (let i = 0; i <= w; i++) s.push(`<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(h)}" stroke="${i % 8 ? "#eee" : "#ccc"}" stroke-width="1"/>`);
  for (let j = 0; j <= h; j++) s.push(`<line x1="${X(0)}" y1="${Y(j)}" x2="${X(w)}" y2="${Y(j)}" stroke="${j % 8 ? "#eee" : "#ccc"}" stroke-width="1"/>`);
  for (const [f, p] of P) {
    const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    s.push(`<polygon points="${p.map(([u, v]) => `${X(u)},${Y(v)}`).join(" ")}" fill="${fresh.has(f) ? "#9cc3ff" : "#d9d9d9"}" fill-opacity="0.8" stroke="#333" stroke-width="1.5"/>`);
    s.push(`<text x="${X(cx)}" y="${Y(cy) + 5}" font-size="13" text-anchor="middle">${f}</text>`);
  }
  s.push("</svg>");
  fs.writeFileSync(`${out}/${file}`, s.join("\n"));
  console.log(`${file}: ${title} · ${w} × ${h} · ${P.size} faces`);
}

const first = (api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }] as never) as [{ placed: number[] }])[0];
draw("1-first.svg", "头一次铺（一米 16 格）", new Set(first.placed));
api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0, 5], width: 0.2 } }] as never);
api.runGesture([{ name: "mesh.extrude_faces", args: { asset: ROOT, faces: [1], along: 0.25 } }] as never);
console.log("after edits:", api.lastComments().map((c) => c.code).join(" ") || "ok");
const keep = (api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL } }] as never) as [{ placed: number[] }])[0];
draw("2-keep.svg", "改了几刀之后再铺（keep）：蓝 = 这一次铺的", new Set(keep.placed));
const move = (api.runGesture([{ name: "uv.layout", args: { asset: ROOT, uv_map: COL, existing: "move" } }] as never) as [{ placed: number[] }])[0];
draw("3-move.svg", "重排（move）：每张面都重新找地方", new Set(move.placed));
