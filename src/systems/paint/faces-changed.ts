// src/systems/paint/faces-changed.ts —— 同一个定义里的 face 换了之后，画跟上：paint.faces_changed（绘制系统在 API 的登记处声明的那一条）。
// created 2026-12-28 by Claude Code。起因 = user 12-28 报的「突然白一块，有时候白了之后填色也填不了」。
// user 12-28：「apply mirror的时候当然是两倍的独立的画」「但是是同一个画布哦，就是重排在更大的画布上面」；并面「给新面重新铺一块 UV，把两半的画搬过去，并提示一句。 同意，当然」。
//
// 谁叫它：管几何的那一家，每条改 face 的命令做完那一下（src/systems/api/faces-changed.ts）。这一家不知道是哪条命令。
// 要成立的一句话（每张面一块 chart 的 UV map）：一张面的 uv 是一块不折起来的 chart，一格 texel 只归一张面。改 face 会在两处弄坏它：
//   ① 几张面并成一张：并出来的那一圈角上，uv 来自几块 chart = 折起来的一块，换个位置就错。
//      → auto_uv.unwrap_pack 给它重铺一块，再照空间里的位置把原来几块的画搬过来（重采样，取最近的一格）。原来几块在平面上本来就连着（切开又并回来）= 一格不动。
//   ② 一张面抄了一份（应用 mirror、原地复制）：两张面的 uv 一样 = 占着同一批 texel，画一张另一张跟着变、填后一张一格都填不上。
//      → 抄出来的那几张的 chart 整格平移到空地上，texel 逐字节抄一份（paint.pack_remap）。同一张 image，画布只往大长。
// 「重采样必须用户手动」的例外：并面这一处程序自己重采样（user 12-28 同意）。取最近的一格 = 不糊；【AI 定的】。
// auto uv 说这个 UV map 不归它管（手动的）= uv 和画都不动，说一句。图的像素这个程序画不了 = 同样不动、说一句；图还没摊开 = 整条不做（imageNotReady：不静默丢画）。
// 从一张 image 读、写回同一张：画画的 warp 一次交，读的是写之前的样子。
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import { polygonReachesCell } from "../../derived-data/texel-owners/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringTriangles } from "../../utilities/geometry/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { Painting, PAINTING_WARP_KIND } from "../../paint-blob/painting.ts";
import { defineCommand, type CommandContext, type CommandMapOf, type JoinedFaceJson } from "../api/registry.ts";
import { COLOR_SETTINGS, IMAGE_MAPPING, isReadableColor, readColorSettings, readImageMapping } from "./properties.ts";
import { GEOMETRY, LAYOUT_DECLINED, call, cancel, finalSurface, isDict, paintingOf, pixelColumn, texelOwners, type Dict } from "./reads.ts";
import { CLEAR, NO_REGIONS, imagesOn, rowBuffers, stacked, type Row } from "./remap.ts";
import { cellsOf, coverRects } from "./region-rects.ts";

/** 两个 uv 算不算同一个（texel）：并面之前两块挨着的角、抄出来的面和原来的面，差的只会是浮点的尾数。登记在 ai-docs/20261216-render-correctness-and-precision.md 第五节。【AI 定的】 */
const SAME_UV = 1e-6;
/** 从新的 chart 到老的 chart 的仿射变换离「只平移」多近就当成只平移、平移量离半格多近就当成正好半格（texel）：不收，一张面里几个三角形会各取到旁边的一格。同上登记。【AI 定的】 */
const SHIFT_ONLY = 1e-4;

type Pieces = JoinedFaceJson["pieces"];
/** 一块在这一列上的 uv；没有这一列、有角没有数、在平面上没有面积 = null。 */
function uvOf(piece: Pieces[number], column: string): readonly number[] | null {
  const v = piece.values[column];
  if (!v || v.some((x) => x === null)) return null;
  return ringHasPlace(v as readonly number[], Array.from({ length: v.length / 2 }, (_, i) => i), 0, v.length / 2) ? (v as readonly number[]) : null;
}
/** 并出来的这张面在这一列上要不要重铺：一块有 uv 的都没有 = 不用（它也没有）；有的有、有的没有 = 要；都有 = 看它们在平面上连不连成一片（共着的点两个以上、uv 都一样）。 */
function torn(pieces: Pieces, column: string): boolean {
  const uvs = pieces.map((p) => uvOf(p, column));
  if (uvs.every((u) => u === null)) return false;
  if (uvs.some((u) => u === null)) return true;
  const at = pieces.map((p) => new Map(p.points.map((q, i) => [q, i])));
  const together = (a: number, b: number): boolean => {
    let shared = 0;
    for (const [q, i] of at[a]) {
      const j = at[b].get(q);
      if (j === undefined) continue;
      if (Math.abs(uvs[a]![2 * i] - uvs[b]![2 * j]) > SAME_UV || Math.abs(uvs[a]![2 * i + 1] - uvs[b]![2 * j + 1]) > SAME_UV) return false;
      shared++;
    }
    return shared >= 2;
  };
  const reached = new Set([0]), next = [0];
  while (next.length) { const a = next.pop()!; for (let b = 0; b < pieces.length; b++) if (!reached.has(b) && together(a, b)) { reached.add(b); next.push(b); } }
  return reached.size < pieces.length;
}

type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 空间里的一个三角形：第一个角、两条边、照边量位置要的三个数；uv = 三个角在平面上的位置（没有 = null）。 */
interface Tri { readonly o: V3; readonly a: V3; readonly b: V3; readonly aa: number; readonly ab: number; readonly bb: number; readonly det: number; readonly uv: readonly number[] | null; readonly region: number }
/** 一圈点切成三角形，没有面积的不要。 */
function trianglesOf(positions: readonly number[], uv: readonly number[] | null, region: number): Tri[] {
  const m = positions.length / 3, cut = new Int32Array(3 * Math.max(0, m - 2)), n = ringTriangles(positions, m, cut), out: Tri[] = [];
  const at = (i: number): V3 => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
  for (let t = 0; t < n; t++) {
    const [i, j, k] = [cut[3 * t], cut[3 * t + 1], cut[3 * t + 2]], o = at(i), a = sub(at(j), o), b = sub(at(k), o), aa = dot(a, a), ab = dot(a, b), bb = dot(b, b), det = aa * bb - ab * ab;
    if (det > 0) out.push({ o, a, b, aa, ab, bb, det, region, uv: uv && [uv[2 * i], uv[2 * i + 1], uv[2 * j], uv[2 * j + 1], uv[2 * k], uv[2 * k + 1]] });
  }
  return out;
}
/** 点 p 落在三角形的平面上的位置：第二、第三个角各占多少。 */
const weightsIn = (t: Tri, p: V3): readonly [number, number] => { const q = sub(p, t.o), qa = dot(q, t.a), qb = dot(q, t.b); return [(qa * t.bb - qb * t.ab) / t.det, (qb * t.aa - qa * t.ab) / t.det]; };
const distanceAt = (t: Tri, p: V3, w1: number, w2: number): number => { const q = sub(p, t.o), d: V3 = [q[0] - w1 * t.a[0] - w2 * t.b[0], q[1] - w1 * t.a[1] - w2 * t.b[1], q[2] - w1 * t.a[2] - w2 * t.b[2]]; return dot(d, d); };
/** 点 p 到三角形的距离的平方。 */
function distance2(t: Tri, p: V3): number {
  const [w1, w2] = weightsIn(t, p);
  if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) return distanceAt(t, p, w1, w2);
  const q = sub(p, t.o), clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
  const onA = clamp(dot(q, t.a) / t.aa), onB = clamp(dot(q, t.b) / t.bb), c = sub(t.b, t.a), onC = clamp(dot(sub(q, t.a), c) / dot(c, c));
  return Math.min(distanceAt(t, p, onA, 0), distanceAt(t, p, 0, onB), distanceAt(t, p, 1 - onC, onC));
}
/** 新的 chart 上的三角形 to 里的一点 (x, y) → 空间 → 老的一块上的三角形 from 的平面 → 老的 uv：一个仿射变换的六个数。有不是有限的数 = null。 */
function through(to: Tri, from: Tri): readonly number[] | null {
  const T = to.uv!, F = from.uv!, ax = T[2] - T[0], ay = T[3] - T[1], bx = T[4] - T[0], by = T[5] - T[1], det = ax * by - bx * ay;
  /** 新的 uv → 老的 uv（只用来取三个点，仿射变换由三个点定）。 */
  const map = (x: number, y: number): readonly [number, number] => {
    const px = x - T[0], py = y - T[1], w1 = (px * by - py * bx) / det, w2 = (ax * py - ay * px) / det;
    const [v1, v2] = weightsIn(from, [to.o[0] + w1 * to.a[0] + w2 * to.b[0], to.o[1] + w1 * to.a[1] + w2 * to.b[1], to.o[2] + w1 * to.a[2] + w2 * to.b[2]]);
    return [F[0] + v1 * (F[2] - F[0]) + v2 * (F[4] - F[0]), F[1] + v1 * (F[3] - F[1]) + v2 * (F[5] - F[1])];
  };
  // 三个点取在 to 自己的角上：离原点远的地方外推会放大尾数
  const p0 = map(T[0], T[1]), px = map(T[0] + 1, T[1]), py = map(T[0], T[1] + 1);
  const m = [px[0] - p0[0], py[0] - p0[0], px[1] - p0[1], py[1] - p0[1]];
  if (!m.every(Number.isFinite) || !p0.every(Number.isFinite)) return null;
  if (Math.abs(m[0] - 1) < SHIFT_ONLY && Math.abs(m[1]) < SHIFT_ONLY && Math.abs(m[2]) < SHIFT_ONLY && Math.abs(m[3] - 1) < SHIFT_ONLY) {
    const whole = (d: number): number => Math.floor(Math.round(d / SHIFT_ONLY) * SHIFT_ONLY + 0.5);   // 取最近的一格 = 平移整数格；正好半格的一律往同一边
    return [1, 0, whole(p0[0] - T[0]), 0, 1, whole(p0[1] - T[1])];
  }
  return [m[0], m[1], p0[0] - m[0] * T[0] - m[1] * T[1], m[2], m[3], p0[1] - m[2] * T[0] - m[3] * T[1]];
}
/** 平面上的点在哪个三角形里（三个权重里最小的那个最大的那一个）；都没有面积 = −1。 */
function triangleOn(tris: readonly Tri[], x: number, y: number): number {
  let best = -Infinity, found = -1;
  for (let i = 0; i < tris.length; i++) {
    const T = tris[i].uv!, ax = T[2] - T[0], ay = T[3] - T[1], bx = T[4] - T[0], by = T[5] - T[1], det = ax * by - bx * ay, px = x - T[0], py = y - T[1];
    if (!det) continue;
    const w1 = (px * by - py * bx) / det, w2 = (ax * py - ay * px) / det, low = Math.min(1 - w1 - w2, w1, w2);
    if (low > best) { best = low; found = i; }
    if (low >= 0) break;
  }
  return found;
}

/** 并出来的这几张面（都刚铺好 uv）：每个 texel 照空间里的位置回到原来的一块上，读那一块的画。原来没有 uv 的一块 = 空白。 */
function carryJoined(ctx: CommandContext, cmd: string, guid: Guid, column: string, faces: readonly JoinedFaceJson[], images: readonly Guid[]): void {
  const r = ctx.reader, surface = finalSurface(ctx, guid, column), owners = texelOwners(ctx, guid, column), uv = attributeTablesOf(r, guid).column("corner", column);
  if (!surface || !owners) cancel(cmd, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
  const which = new Map(faces.map((j, i) => [j.face, i])), W = owners.width, H = owners.height;
  /** 块 → 是第几张并出来的面；−1 = 不是。 */
  const ofBlock = owners.blockFaces.map((fs) => (fs.length ? which.get(surface.storedFace(fs[0])) ?? -1 : -1));
  // 源：每一块一个区
  const source: Tri[][] = [], polygons: (readonly number[])[] = [];
  for (const j of faces) source.push(j.pieces.flatMap((p) => { const v = uvOf(p, column); if (v) polygons.push(v); return trianglesOf(p.positions, v, v ? polygons.length - 1 : -1); }));
  const box = polygons.map((p) => { let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity; for (let i = 0; i < p.length; i += 2) { u0 = Math.min(u0, p[i]); u1 = Math.max(u1, p[i]); v0 = Math.min(v0, p[i + 1]); v1 = Math.max(v1, p[i + 1]); } return cellsOf([u0, v0, u1, v1], Infinity, Infinity); });
  const readable = stacked(coverRects(box));
  readable.ids.fill(-1);
  const same = polygons.map((_, i) => i), root = (i: number): number => { while (same[i] !== i) i = same[i]; return i; };
  const each = (what: "inside" | "edge", take: (region: number, at: number, x: number, y: number) => void): void => polygons.forEach((p, i) => {
    for (const q of readable.rects) for (let y = Math.max(q.y, box[i].y); y < Math.min(q.y + q.h, box[i].y + box[i].h); y++) for (let x = Math.max(q.x, box[i].x); x < Math.min(q.x + q.w, box[i].x + box[i].w); x++) if (polygonReachesCell(p, x, y) === what) take(i, q.offset + (y - q.y) * q.stride + (x - q.x), x, y);
  });
  // 中心在里面的格归它；两块叠着（老文件里应用过镜像、还没分开的）= 当成一个区，各读各的位置，边上可以读到对方的格
  each("inside", (i, at) => { const had = readable.ids[at]; if (had >= 0 && root(had) !== root(i)) same[root(i)] = root(had); readable.ids[at] = i; });
  // 只碰到边的格：没有归进来、现在也不归别的面的才算（别的面的画不读进来）
  each("edge", (i, at, x, y) => { if (readable.ids[at] >= 0) return; const o = owners.blockAt(x, y); if (o < 0 || ofBlock[o] >= 0) readable.ids[at] = i; });
  for (let i = 0; i < readable.ids.length; i++) if (readable.ids[i] >= 0) readable.ids[i] = root(readable.ids[i]);
  // 目的：新铺的那几块
  const to = stacked(coverRects(ofBlock.flatMap((j, b) => (j >= 0 ? [cellsOf(owners.boundsOf(b), W, H)] : []))));
  const target = faces.map((j) => trianglesOf(j.positions, j.corners.flatMap((c) => [uv[2 * c], uv[2 * c + 1]]), -1));
  const rows: Row[] = [], rowOf = new Map<string, number>(), rowFor = (key: string, make: () => Row): number => { let i = rowOf.get(key); if (i === undefined) { i = rows.length; rowOf.set(key, i); rows.push(make()); } return i; };
  const hint = faces.map(() => 0);   // 上一格读的那个三角形：多半这一格还是它
  for (const q of to.rects) for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
    const at = q.offset + y * q.stride + x, b = owners.blockAt(q.x + x, q.y + y), j = b < 0 ? -1 : ofBlock[b];
    if (j < 0) { to.ids[at] = -1; continue; }
    const cx = q.x + x + 0.5, cy = q.y + y + 0.5, t = triangleOn(target[j], cx, cy), S = source[j];
    if (t < 0 || !S.length) { to.ids[at] = rowFor("clear", () => CLEAR); continue; }
    const T = target[j][t], U = T.uv!, ax = U[2] - U[0], ay = U[3] - U[1], bx = U[4] - U[0], by = U[5] - U[1], det = ax * by - bx * ay, w1 = ((cx - U[0]) * by - (cy - U[1]) * bx) / det, w2 = (ax * (cy - U[1]) - ay * (cx - U[0])) / det;
    const p: V3 = [T.o[0] + w1 * T.a[0] + w2 * T.b[0], T.o[1] + w1 * T.a[1] + w2 * T.b[1], T.o[2] + w1 * T.a[2] + w2 * T.b[2]];
    let s = hint[j], best = distance2(S[s], p);
    if (best > 0) for (let i = 0; i < S.length; i++) { const d = distance2(S[i], p); if (d < best) { best = d; s = i; } }
    hint[j] = s;
    const from = S[s];
    to.ids[at] = from.uv === null ? rowFor("clear", () => CLEAR) : rowFor(`${j} ${t} ${s}`, () => { const by6 = through(T, from); return by6 ? [PAINTING_WARP_KIND.affine, root(from.region), by6] : CLEAR; });
  }
  const read = rows.some((x) => x[0] === PAINTING_WARP_KIND.affine) ? readable : NO_REGIONS;
  for (const image of images) {
    const now = paintingOf(cmd, r, guid, "", image).size()!, w = Math.max(now.width, W), h = Math.max(now.height, H);
    if (w !== now.width || h !== now.height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width: w, height: h } });
    if (to.rects.length) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "warp", filter: "nearest", to: to.rects, readable: read.rects } as unknown as Json, buffers: { to: to.ids, ...rowBuffers(rows), readable: read.ids } });
  }
}

/** 新长出来的面里，和别的面占着同一块 uv 的（两圈角的数一样，不管从哪个角起、往哪边绕）：同一块上留一张（原来就在的；都是新的 = 行号在前的），别的交回。 */
function sharing(r: AssetReader, guid: Guid, column: string, born: ArrayLike<number>): number[] {
  const t = attributeTablesOf(r, guid), uv = t.column("corner", column), fc = t.column("face", "corner"), next = t.column("corner", "next"), rows = t.rows("face");
  const keyOf = (f: number): string | null => {
    const ring: number[] = [];
    for (let c0 = fc[f], c = c0; ; ) { ring.push(c); c = next[c]; if (c === c0) break; }
    return ringHasPlace(uv, ring, 0, ring.length) ? ring.map((c) => `${Math.round(uv[2 * c] / SAME_UV)},${Math.round(uv[2 * c + 1] / SAME_UV)}`).sort().join(" ") : null;
  };
  const alive = (f: number): boolean => f < rows && t.alive("face", f) && fc[f] !== -1;
  const fresh = new Set(Array.from(born).filter(alive)), wanted = new Map<string, number[]>();
  for (const f of [...fresh].sort((a, b) => a - b)) { const k = keyOf(f); if (k === null) continue; const l = wanted.get(k); if (l) l.push(f); else wanted.set(k, [f]); }
  if (!wanted.size) return [];
  const taken = new Set<string>();
  for (let f = 0; f < rows; f++) if (alive(f) && !fresh.has(f)) { const k = keyOf(f); if (k !== null && wanted.has(k)) taken.add(k); }
  return [...wanted].flatMap(([k, fs]) => (taken.has(k) ? fs : fs.slice(1))).sort((a, b) => a - b);
}

const FACES_CHANGED = defineCommand({
  name: "paint.faces_changed",
  doc: "What the paint system declares for faces that changed inside one definition (called by the geometry's own commands when they are done): the paint follows, in the same images. A face made by joining several faces whose UVs do not form one piece gets one new chart (auto_uv.unwrap_pack) and the paint of the joined faces is brought there by place on the surface (nearest texel); parts that had no UVs are blank. New faces that cover the same texels as another face (a duplicate, an applied mirror) get their own copy: their charts move to free places by whole texels and the texels are copied (paint.pack_remap). Images only grow. UV maps auto uv does not manage and images this program can't paint on are left as they are, with a comment (paintNotFollowed). Returns { joined, copied }: how many faces were done each way, over all UV maps.",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition." },
    born: { schema: { kind: "numbers", of: "i32", allowEmpty: true }, doc: "The faces the command added (element indices); empty when it only joined faces." },
    joined: { schema: { kind: "json" }, doc: "The faces made by joining faces: a list of { face, corners, positions, pieces: [{ points, positions, values: { corner attribute: numbers } }] } (JoinedFaceJson in src/systems/api/registry.ts). Positions in meters; a piece is a face as it was when the command started." },
  },
  run(ctx, a, comment: (c: CommandComment) => void) {
    const C = "paint.faces_changed", r = ctx.reader, guid = a.asset, done = { joined: 0, copied: 0 };
    if (!r.has(guid) || geometryTypeName(r, guid) !== GEOMETRY) return done;
    if (!Array.isArray(a.joined)) cancel(C, "badArgs", {}, "joined is a list");
    const joined = a.joined as unknown as readonly JoinedFaceJson[];
    const columns = [...new Set(readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).map((x) => x.uv))];
    for (const column of columns) {
      if (pixelColumn(r, guid, column) !== "ok") continue;
      const folded = joined.filter((j) => torn(j.pieces, column)), copies = sharing(r, guid, column, a.born);
      if (!folded.length && !copies.length) continue;
      const images = imagesOn(r, guid, column);
      const left = (reason: string, why: string): void => comment({ code: "paintNotFollowed", column, reason, joined: folded.length, copied: copies.length, why: `${C}: ${why}` });
      const paintable = (g: Guid): boolean => r.has(g) && r.blob(g) instanceof Painting && isReadableColor(readColorSettings(r.find(g, [COLOR_SETTINGS])));
      if (!images.every(paintable)) { left("imageNotPaintable", `an image painted along ${JSON.stringify(column)} is not one this program paints on; its UV map was left as it is`); continue; }
      for (const image of images) paintingOf(C, r, guid, "", image);   // 还没摊开 = 整条不做
      /** auto uv 不管 = 说一句、交回 null；别的做不了 = 整条不做。 */
      const laid = (x: ReturnType<CommandContext["call"]>): Dict | null => {
        if (x.done) return isDict(x.out) ? x.out : {};
        const code = String((x.said as Dict).code);
        if (!LAYOUT_DECLINED.has(code)) throw new CommandCanceled(x.said);
        left(code, `auto uv does not manage UV map ${JSON.stringify(column)}`);
        return null;
      };
      if (folded.length) {
        const out = laid(ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from(folded.map((j) => j.face)) }));
        if (!out) continue;
        const placed = new Set(out.placed as readonly number[]);
        carryJoined(ctx, C, guid, column, folded.filter((j) => placed.has(j.face)), images);
        done.joined += placed.size;
      }
      if (copies.length) {
        if (!laid(ctx.call("paint.pack_remap", { asset: guid, uv_map: column, faces: Int32Array.from(copies) }))) continue;
        done.copied += copies.length;
      }
    }
    if (done.joined || done.copied) comment({ code: "paintFollowed", joined: done.joined, copied: done.copied, why: `${C}: ${done.joined} joined face(s) got a new chart and the paint was brought there; ${done.copied} copied face(s) got their own texels` });
    return done;
  },
});

/** 同一个定义里的 face 换了之后画跟上的那一条命令。 */
export const FACES_CHANGED_COMMANDS = Object.freeze([FACES_CHANGED] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FACES_CHANGED_COMMANDS> {} }
