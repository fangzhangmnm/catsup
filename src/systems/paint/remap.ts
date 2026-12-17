// src/systems/paint/remap.ts —— uv 变了，画跟着走：绘制系统里搬 texel 的那一个函数，和四条命令 paint.remap、paint.pack_remap、paint.unwrap_pack_remap、paint.repack。
// created 2026-12-12 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 16 刀；设计 = 工单第四节「第 13、15、16 刀：uv 变了，画跟着」，user 12-12 定）。
//
// 要成立的一句话：image_mapping 里带 image 的一行写着 UV map 甲 = 这张 image 的 texel 和甲的 uv 对得上。UV 系统改了 uv，这句话就不成立；这里让它重新成立。
//
// 一个函数，两种 before（设计第四节「before 的两种来源」）：
//   ① 两个 UV map（paint.remap）：before = 甲现在的值，after = 乙现在的值；搬完把写甲的行改写成乙。
//   ② 同一个 UV map 在一条命令开头和结尾的值（全家桶、paint.stroke、paint.add_image）：开头 remapBefore 拷一份，叫完 UV 系统再 remapTexels。
// 两种都走 remapBefore → remapTexels。
//
// 表怎么算（写死；坐标和派生数据「每一格归谁」同一个：单位 = texel，整数在 texel 的角上，原点左上，x 往右、y 往下，texel (x, y) 的中心 = (x + 0.5, y + 0.5)）：
//   · 用的面 = 最后那一份的面（mirror、细分出来的都在里面；画画和显示用的就是这一份），回到存着的面看点没点名。
//   · 目的 texel = after 的「每一格归谁」里归给一块、这一块是一张点了名的面的 texel（一块 = 存着的一张面的全部小面）。别的 texel 一个不动（face 搬走后老位置上的 texel 不清，12-09 的规矩）。
//   · 每一块分三种（看 before、after 两份 uv 在这一块的全部小面的角上的值；texel 的映射第 7 刀起照块分，2026-12-16）：
//       清 —— before 里这张面没有位置（没有 uv、没有位置）：它的目的 texel 清成空白。
//       原样拷贝 —— 整格平移 (dx, dy)：平移了几格由叫的人交（uv.pack 自己知道，经 auto uv 交回；RemapShifts），不从 uv 的差里猜（texel 的映射第 8 刀，2026-12-16）。
//         没有人交得出的两处（两个 UV map 之间的 paint.remap、重新展开的 paint.unwrap_pack_remap）才比：每个角 after − before 都是同一个整数（SHIFT_EPS，登记着）。
//         源坐标 = 目的 texel 的中心 − (dx, dy)，正好在一个 texel 的中心，内核逐字节抄。
//         位移是 (0, 0) 的面不出行（抄到自己身上，什么都不变），也不算进交回的数。
//       重采样 —— 别的：目的 texel 的中心在 after 里落在这一块的哪张小面（「每一格归谁」的取样点那一张）的哪个三角形（和它的 positionOn 同一种找法：三个权重里最小的那个最大的三角形；
//         中心在面外 = 收回到最接近盖着的那个三角形的边上），同样的权重混 before 里那三个角的值 = 源坐标。
//   · 读哪些 texel（交给内核的分区）：一行只读 before 里归给这张面那一块的 texel（区号 = before 的块的号）。现在 per_face 一张面 = 一个 chart 所以对；
//     有了跨几张面的 chart 之后改成按 chart 分（标准做法是 chart 里面连续地读；工单第五节第 11 条）。原样拷贝的行读的就是一格，它的区号 = 那一格在 before 里归谁的区号
//     （没人的格 = 记成头一个来抄它的那一块的），所以抄的那一格一定可读：贴边的 texel 在 before、after 里归属可能不一样；几张面的 uv 叠在一起时，它们抄的是同一格。
//   · 画布：每张 image 先长到 after 占着的范围（只往大长）；表照 texel 的 (x, y) 算一次，每张 image 照自己的宽翻成序号。
//   · 从另一张 image 搬进来（第 28 刀，2026-12-13 Claude Fable 5.2；remapTexels 的 from）：面从别的定义搬进这个定义之后（uv 的数照抄，auto uv 再整格平移给它们找空地），
//     before、after 两份 uv 都在这个定义、同一批面上，和上面是同一件事；不一样的只有这几张面在 before 里的 texel 住在另一张 image 上。
//     所以只多一句「这几张面从那张 image 读」：它们落到的格先在这张 image 的每个图层上清，再从源那张 image 逐字节抄进来（document.asset.edit_blob 的 read 把源递过去），图层照 layer-pairing.ts 配。
//     只许整格位移；位移是 (0, 0) 也搬。源那张 image 不改（它上面搬走的 texel 不清，12-09 的规矩；压紧是另一条命令）。
// 搬 texel 本身是画画内核的 warpByTable（经画的包装的 edit { op: "warp" }，一张 image 一次 = 内核封的一步），这里只交表，不碰像素。
//
// paint.repack（绘制工单第 29 刀，2026-12-13 Claude Opus 5.5；user 12-13：「重排本来就是包括压缩的，就是你说的裁小」）= 全部重排压紧：
//   auto_uv.pack 不点名（全部 chart 从空的 atlas 排）→ 画照整数平移跟着走（remapTexels）→ 照这个 UV map 画的每张 image 裁到它新的范围（右边、下面；
//   范围 = 「每一格归谁」的宽高，和长大用的是同一个数）。裁掉的只有哪张 face 都不占的 texel（删掉的面留下的像素）。人点的「重排」叫它。
// 改分辨率（绘制工单第 89 刀，2026-12-17 Claude Opus 5.5；user 12-17：「有一个更大的乌龟痛点我们都忘了，resample」）= 整张画变细、变粗，画跟着缩放。
//   两条命令，搬画的只有一份（resampleAlong），差别只在 uv 怎么变：
//     paint.resample（归 auto uv 管的 UV map）：已经有位置的面照新的 texel density 重新 unwrap、pack。画布 = 新的范围。
//     paint.scale_atlas（手动的 UV map）：排法是人的，uv 整个乘一个倍数（uv.scale）。画布 = 给的宽，高照比例。
//   两种都是每张面只读自己那一块；搬完哪张面都不占的 texel 清空。
//   取样 = 画画内核的四种（PAINTING_WARP_FILTERS），再加 area（缩小优化）= 缩小超过一半时分几次、一半一半地缩，每次 2 × 2 平均：一次缩过一半会漏掉细线。
// 「整格平移可以静默，重采样必须用户手动」落在结构上（设计第四节）：paint.pack_remap 前面是 auto_uv.pack（它下面是 uv.pack，只平移整数个 texel），所以只有原样拷贝，没有 filter 参数；
//   paint.remap、paint.unwrap_pack_remap 的 filter 必须填（没有默认）。程序自己叫的地方（paint.stroke、paint.add_image）只对没有 uv 的面 unwrap，那里只有「清」。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { defineCommand, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { PAINTING_MAX_SIDE, PAINTING_WARP_FILTERS } from "../../paint-blob/painting.ts";
import { LAYOUT_DECLINED, storedFacesWithPlace, uvExtent, PIXEL_UNIT, call, cancel, finalSurface, hasPolygon, isDict, meshOf, outOf, paintingOf, pixelColumn, texelOwners, type Dict } from "./reads.ts";
import { pairLayers, type LayerPairingHow } from "./layer-pairing.ts";
import { IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW, readImageMapping } from "./properties.ts";

/** 取样方式（名字照 glTF、gamedev 的 filter mode；不叫 interpolation——那是 attribute 继承里的另一个概念）。 */
export type RemapFilter = (typeof PAINTING_WARP_FILTERS)[number];
/** 整格平移：存着的面 → 平移了几格；不在里面的点了名的面 = 没有平移。 */
export interface RemapShifts { readonly shifts: ReadonlyMap<number, readonly [number, number]> }
/** auto_uv.pack、auto_uv.receive 交回的 moved、shifts → 搬 texel 用的样子。 */
export function remapShiftsOf(out: Dict): RemapShifts {
  const moved = out.moved as readonly number[], by = out.shifts as readonly number[];
  return { shifts: new Map(moved.map((f, i) => [f, [by[2 * i], by[2 * i + 1]] as const])) };
}
/** 没有人交得出平移的整数时，判「同一个整数的位移」的容差（texel）：两份 uv 各是浮点数，平移之后差的是尾数。登记在 ai-docs/20261216-render-correctness-and-precision.md 第五节。 */
const SHIFT_EPS = 1e-6;

/** 一条命令开头记下的 before：点了名的面在最后那一份上的这一列，和它们的「每一格归谁」。只拷这几张面的（绘制返工工单第 12 刀，2026-12-16）。 */
export interface RemapBefore {
  readonly faceRows: number;
  /** 点了名的、有位置的小面（最后那一份的行号）→ 它在哪一块、它那一圈角的值（照圈的先后，u、v 两个一组）。不在里面 = before 里没有位置，或者没有点名。 */
  readonly faces: ReadonlyMap<number, { readonly block: number; readonly uv: Float64Array }>;
  /** 每张小面在 before 里有没有位置（1 = 有），不管点没点名：搬的时候碰到有位置、却没有点名的 = 抛，不当成没画过的去清。 */
  readonly placed: Uint8Array;
  /** 这几块各自的外框里，before 的每一格归哪一块（−1 = 没人）。 */
  readonly windows: ReadonlyMap<number, OwnerWindow>;
}
/** 一块外框里的归属：[x, x + w) × [y, y + h)，照行排。 */
interface OwnerWindow { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly owner: Int32Array }
/** 搬了几张存着的面：原样拷贝、重采样、清成空白。 */
export interface RemapCounts { readonly copied: number; readonly resampled: number; readonly cleared: number }

/** 这个定义的这一列现在的样子，拷下 faces（存着的面；null = 全部）的那几块：之后 remapTexels 点名的面、在这里有位置的，都要在 faces 里。
 *  这几张面现在都没有位置 = 没有要拷的，也不去问「每一格归谁」。这一列不在、读不出 = null（这时每张面都算 before 里没有 uv）。 */
export function remapBefore(ctx: CommandContext, guid: Guid, column: string, faces: ReadonlySet<number> | null = null): RemapBefore | null {
  const surface = finalSurface(ctx, guid, column);
  if (!surface || !surface.uv) return null;
  const { mesh, uv } = surface, kept = new Map<number, { readonly block: number; readonly uv: Float64Array }>(), windows = new Map<number, OwnerWindow>();
  const named: number[] = [], placed = new Uint8Array(mesh.faceRows);
  for (let f = 0; f < mesh.faceRows; f++) if (hasPolygon(surface, f)) { placed[f] = 1; if (faces === null || faces.has(surface.storedFace(f))) named.push(f); }
  const owners = named.length ? texelOwners(ctx, guid, column) : null;
  if (named.length && !owners) return null;
  for (const f of named) {
    const s = mesh.ringStart[f], m = mesh.ringStart[f + 1] - s, ring = new Float64Array(2 * m), block = owners!.blockOf(f);
    for (let i = 0; i < m; i++) { const c = mesh.ringCorner[s + i]; ring[2 * i] = uv[2 * c]; ring[2 * i + 1] = uv[2 * c + 1]; }
    kept.set(f, { block, uv: ring });
    if (windows.has(block)) continue;
    const b = owners!.boundsOf(block), x = Math.max(0, Math.floor(b[0])), y = Math.max(0, Math.floor(b[1])), w = Math.max(0, Math.min(owners!.width, Math.ceil(b[2])) - x), h = Math.max(0, Math.min(owners!.height, Math.ceil(b[3])) - y);
    const owner = new Int32Array(w * h);
    for (let k = 0; k < h; k++) { const at = (y + k) * owners!.width + x; owner.set(owners!.owner.subarray(at, at + w), k * w); }
    windows.set(block, { x, y, w, h, owner });
  }
  return { faceRows: mesh.faceRows, faces: kept, placed, windows };
}

/** image_mapping 里照这一列画的每一张 image（去重，照行的先后）。 */
export function imagesOn(r: AssetReader, guid: Guid, column: string): Guid[] {
  const out: Guid[] = [];
  for (const row of readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING])) if (row.uv === column && row.image && !out.includes(row.image as Guid)) out.push(row.image as Guid);
  return out;
}

/** 有几张面的 texel 在搬之前住在另一张 image 里（绘制工单第 28 刀）：这些面是从别的定义搬进这个定义的，uv 的数照抄过来、还没有 texel 跟着。
 *  faces = 这几张存着的面（要在点了名的面里）；images = 要跟的每张 image（这个定义的）→ 这几张面的 texel 现在住的那张 image。没有对着的源的 image 上，这几张面落到的格清成空白。
 *  这些面只许是整格位移（auto uv 收下的时候只平移整数个 texel，filter 那一格交 RemapShifts）：逐字节拷贝；不是整格 = 整条不做。两张 image 的图层照 layer-pairing.ts 配。 */
export interface RemapFrom { readonly faces: ReadonlySet<number>; readonly images: ReadonlyMap<Guid, Guid>; /** 图层怎么配（不给 = 照名字合）。 */ readonly layers?: LayerPairingHow }
/** 一张 image 从另一张收 texel 时图层是怎么配的：进了现成的图层的有几层、新建了几层、配上了而混合模式或者不透明度不一样的图层的名字（照目的那一层的设置并的）。 */
export interface RemapLayers { readonly image: Guid; readonly from: Guid; readonly matched: number; readonly created: number; readonly differing: readonly string[] }

type FaceWay = { readonly kind: "clear" } | { readonly kind: "copy"; readonly dx: number; readonly dy: number; readonly region: number } | { readonly kind: "resample"; readonly region: number };

/** 照 before 和这一列现在的值搬 texel：faces = 点名的存着的面（null = 全部）；images = 要跟的 image（每张都先读得出、摊开着，否则整条不做）。
 *  filter = 重采样的面怎么读；交 RemapShifts = 这几张面都是整格平移、各平移几格，没有重采样。
 *  命令的上下文里叫；写只经 document.asset.edit_blob。交回搬了几张存着的面。 */
export function remapTexels(ctx: CommandContext, cmd: string, guid: Guid, before: RemapBefore | null, column: string, faces: ReadonlySet<number> | null, images: readonly Guid[], filter: RemapFilter | RemapShifts, from?: RemapFrom): RemapCounts & { readonly layers?: readonly RemapLayers[] } {
  const r = ctx.reader;
  for (const image of images) paintingOf(cmd, r, guid, "", image);   // 先全部查过：有一张不能画 = 一个字节都不写
  if (from) for (const source of from.images.values()) paintingOf(cmd, r, guid, "", source);
  const elsewhere = (f: number): boolean => { if (!from) return false; const s = surface!.storedFace(f); return s >= 0 && from.faces.has(s); };
  const surface = finalSurface(ctx, guid, column), owners = texelOwners(ctx, guid, column);
  if (!surface || !surface.uv || !owners) cancel(cmd, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
  const mesh = surface.mesh, A = surface.uv;
  const sameRing = (f: number, uv: Float64Array): boolean => uv.length === 2 * (mesh.ringStart[f + 1] - mesh.ringStart[f]);
  if (before && (before.faceRows !== mesh.faceRows || [...before.faces].some(([f, b]) => !sameRing(f, b.uv)))) cancel(cmd, "remapTopologyChanged", { guid }, `the faces of ${guid} changed between before and after; texels can only follow UVs on the same faces`);
  const moved = (f: number): boolean => { if (faces === null) return true; const s = surface.storedFace(f); return s >= 0 && faces.has(s); };
  // 每一块（存着的一张面）属哪一种
  const ways = owners.blockFaces.map((fs): FaceWay | null => {
    if (!fs.length || !moved(fs[0])) return null;   // 没有位置的面、没点名的面
    if (before) for (const f of fs) if (before.placed[f] && !before.faces.has(f)) throw new Error(`${cmd}: face ${f} had a place before, but remapBefore was not asked to keep it`);
    let w: FaceWay;
    const region = before ? Math.max(...fs.map((f) => before.faces.get(f)?.block ?? -1)) : -1;   // 一张存着的面的小面在 before 里是同一块；有几张挤没了 = 看还在的
    if (region < 0) w = { kind: "clear" };
    else if (typeof filter !== "string") { const [dx, dy] = filter.shifts.get(surface.storedFace(fs[0])) ?? [0, 0]; w = { kind: "copy", dx, dy, region }; }
    else {
      let du = NaN, dv = NaN, shift = true;
      for (const f of fs) {
        const B = before!.faces.get(f)?.uv, s = mesh.ringStart[f];
        if (!B) { shift = false; break; }   // 有几张挤没了的小面 = 不是整格平移
        for (let j = 0, m = B.length >> 1; j < m && shift; j++) {
          const c = mesh.ringCorner[s + j], u = A[2 * c] - B[2 * j], v = A[2 * c + 1] - B[2 * j + 1];
          if (Number.isNaN(du)) { du = u; dv = v; } else if (!(Math.abs(u - du) <= SHIFT_EPS && Math.abs(v - dv) <= SHIFT_EPS)) shift = false;
        }
      }
      shift = shift && Math.abs(du - Math.round(du)) <= SHIFT_EPS && Math.abs(dv - Math.round(dv)) <= SHIFT_EPS;
      w = shift ? { kind: "copy", dx: Math.round(du), dy: Math.round(dv), region } : { kind: "resample", region };
    }
    return w;
  });
  let copied = 0, resampled = 0, cleared = 0;
  for (const [p, w] of ways.entries()) {
    if (!w) continue;
    const f = owners.blockFaces[p][0], other = elsewhere(f), s = surface.storedFace(f);
    if (other && w.kind === "resample") cancel(cmd, "notWholeTexelsFromAnotherImage", { guid, face: s }, `face ${s} did not move by whole texels; texels only come from another image byte for byte`);
    if (w.kind === "clear") cleared++; else if (w.kind === "resample") resampled++; else if (other || w.dx !== 0 || w.dy !== 0) copied++;
  }
  // 表：照 texel 的 (x, y)，两个一行（画的包装的词；绘制工单第 82 刀起不乘成一维序号）。从另一张 image 读的面另记一张（fromDst、fromSrc：目的 texel 和源坐标；
  //   没有分区——整格位移，抄的那一格就是源坐标落在的那一格）
  const dst: number[] = [], src: number[] = [], region: number[] = [], clear: number[] = [];
  const fromDst: number[] = [], fromSrc: number[] = [];
  const W0 = owners.width, H0 = owners.height;
  /** before 里没人的格、被原样拷贝的行读到 = 记成头一个来抄它的那一块的（[x, y, 区号]）。 */
  const claimed = new Map<string, readonly [number, number, number]>();
  const regionOfSource = (x: number, y: number, mine: number): number => {
    const b = before!.windows.get(mine)!, had = x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h ? b.owner[(y - b.y) * b.w + x - b.x] : -1;
    if (had >= 0) return had;
    const key = `${x},${y}`, c = claimed.get(key);
    if (c) return c[2];
    claimed.set(key, [x, y, mine]);
    return mine;
  };
  // 一块一块过，只过它外框里的格（第 12 刀；之前过整张画布）
  for (const [p, w] of ways.entries()) if (w) {
    const b = owners.boundsOf(p), other = w.kind === "copy" && elsewhere(owners.blockFaces[p][0]);
    if (w.kind === "copy" && !other && w.dx === 0 && w.dy === 0) continue;
    for (let y = Math.max(0, Math.floor(b[1])), y1 = Math.min(H0, Math.ceil(b[3])); y < y1; y++) for (let x = Math.max(0, Math.floor(b[0])), x1 = Math.min(W0, Math.ceil(b[2])); x < x1; x++) {
      if (owners.owner[y * W0 + x] !== p) continue;
      const cx = x + 0.5, cy = y + 0.5;
      if (w.kind === "clear") { clear.push(x, y); continue; }
      if (w.kind === "copy" && other) {   // 这张面的 texel 住在另一张 image 里：位移是 (0, 0) 也要搬；这张 image 上的这一格先清（没配上的图层上不留老的 texel）
        clear.push(x, y); fromDst.push(x, y); fromSrc.push(cx - w.dx, cy - w.dy);
        continue;
      }
      if (w.kind === "copy") {
        dst.push(x, y); src.push(cx - w.dx, cy - w.dy); region.push(regionOfSource(x - w.dx, y - w.dy, w.region));
        continue;
      }
      const at = sourceOf(mesh, A, before!, owners.sample(x, y)!.face, cx, cy);
      if (!at) { clear.push(x, y); continue; }
      dst.push(x, y); src.push(at[0], at[1]); region.push(w.region);
    }
  }
  // 大块的数走 edit_blob 的 buffers（类型化数组）；几张 image 交的是同一份（只读）
  const table = { dst: Int32Array.from(dst), src: Float64Array.from(src), ofRow: Int32Array.from(region), clear: Int32Array.from(clear) };
  const fromTable = { dst: Int32Array.from(fromDst), src: Float64Array.from(fromSrc) };
  const layers: RemapLayers[] = [];
  // 每张 image：先长到 after 占着的范围，再交给画的包装（每个 texel 的区号那一张图照这张 image 自己的宽排）
  for (const image of images) {
    const now = paintingOf(cmd, r, guid, "", image).size()!, W = Math.max(now.width, W0), H = Math.max(now.height, H0);
    if (W !== now.width || H !== now.height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width: W, height: H } });
    if (!dst.length && !clear.length) continue;
    // 读的分区：内核要一张和画布一样大的。只有要搬的行才读它：一行都不搬（只清）= 不开
    const ofTexel = new Int32Array(dst.length ? W * H : 0).fill(-1);
    if (before && dst.length) for (const b of before.windows.values()) for (let y = b.y; y < Math.min(H, b.y + b.h); y++) for (let x = b.x; x < Math.min(W, b.x + b.w); x++) ofTexel[y * W + x] = b.owner[(y - b.y) * b.w + x - b.x];
    for (const [x, y, mine] of claimed.values()) if (x >= 0 && y >= 0 && x < W && y < H) ofTexel[y * W + x] = mine;
    call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "warp", filter: typeof filter === "string" ? filter : "nearest" }, buffers: { ...table, ofTexel } });
    // 从另一张 image 搬进来的那几张面（绘制工单第 28 刀）：上面已经把这些格在每个图层上清了；这张 image 没有对着的源 = 就停在清了的样子
    const source = from?.images.get(image);
    if (!fromDst.length || source === undefined) continue;
    const pairing = pairLayers(paintingOf(cmd, r, guid, "", source).layers()!, paintingOf(cmd, r, guid, "", image).layers()!, from!.layers);
    layers.push({ image, from: source, matched: pairing.matched, created: pairing.created, differing: pairing.differing.map((d) => d.name) });
    call(ctx, "document.asset.edit_blob", { asset: image, read: [source], edit: { op: "warp", filter: "nearest", from: { read: 0, layers: pairing.rows as unknown as Json } }, buffers: fromTable });
  }
  return from ? { copied, resampled, cleared, layers } : { copied, resampled, cleared };
}

/** 目的点 (u, v) 在 after 里落在面 f 的哪个三角形、几个权重 → 同样的权重混 before 里那三个角。找法同「每一格归谁」的 positionOn。没有一个三角形有面积 = null。 */
function sourceOf(mesh: { readonly ringStart: Int32Array; readonly ringCorner: Int32Array; readonly triStart: Int32Array; readonly triCount: Int32Array; readonly tri: Int32Array }, A: ArrayLike<number>, before: RemapBefore, f: number, u: number, v: number): [number, number] | null {
  const s = mesh.ringStart[f], B = before.faces.get(f)?.uv;
  if (!B) return null;
  let best = -Infinity, w0 = 0, w1 = 0, w2 = 0, c0 = 0, c1 = 0, c2 = 0;
  for (let k = mesh.triStart[f], e = k + mesh.triCount[f]; k < e; k++) {
    const a = mesh.ringCorner[s + mesh.tri[3 * k]], b = mesh.ringCorner[s + mesh.tri[3 * k + 1]], c = mesh.ringCorner[s + mesh.tri[3 * k + 2]];
    const ax = A[2 * a], ay = A[2 * a + 1], bx = A[2 * b] - ax, by = A[2 * b + 1] - ay, qx = A[2 * c] - ax, qy = A[2 * c + 1] - ay;
    const det = bx * qy - by * qx;
    if (det === 0 || !Number.isFinite(det)) continue;
    const px = u - ax, py = v - ay, m1 = (px * qy - py * qx) / det, m2 = (bx * py - by * px) / det, m0 = 1 - m1 - m2, low = Math.min(m0, m1, m2);
    if (low > best) { best = low; w0 = m0; w1 = m1; w2 = m2; c0 = mesh.tri[3 * k]; c1 = mesh.tri[3 * k + 1]; c2 = mesh.tri[3 * k + 2]; }
    if (low >= 0) break;
  }
  if (best === -Infinity) return null;
  if (best < 0) { w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const sum = w0 + w1 + w2; w0 /= sum; w1 /= sum; w2 /= sum; }   // 中心在面外：收回到三角形的边上。往外延的话，缩小时会读到这张面够不着的 texel，斜边上变空白（绘制工单第 89 刀）
  const sx = w0 * B[2 * c0] + w1 * B[2 * c1] + w2 * B[2 * c2], sy = w0 * B[2 * c0 + 1] + w1 * B[2 * c1 + 1] + w2 * B[2 * c2 + 1];
  return Number.isFinite(sx) && Number.isFinite(sy) ? [sx, sy] : null;
}

// ───── 三条命令

const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_FILTER = { schema: { kind: "string" }, doc: "How a texel is read where the faces are resampled: nearest (the texel the point falls in), linear (the 2 × 2 texels around it, weighted), bicubic, or spline (prefiltered cubic B-spline; stays sharpest when resampled again and again). A face only reads its own texels. Required; there is no default." } as const satisfies Param;
const COUNTS_DOC = "Returns { copied: stored faces whose texels moved by whole texels, copied byte for byte; resampled: stored faces resampled with filter; cleared: stored faces that had no UVs before, whose texels were cleared }.";

/** 这一列是一张图的像素坐标：在、宽 2 的小数、单位 px。 */
function pixelColumnHere(cmd: string, r: AssetReader, guid: Guid, column: string): void {
  const have = pixelColumn(r, guid, column);
  if (have === null) cancel(cmd, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} is not there`);
  if (have === "notPixels") cancel(cmd, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
}
function filterOf(cmd: string, filter: string): RemapFilter {
  if (!(PAINTING_WARP_FILTERS as readonly string[]).includes(filter)) cancel(cmd, "filterNotRight", { filter }, `filter is one of ${PAINTING_WARP_FILTERS.join(", ")}`);
  return filter as RemapFilter;
}
/** 一张面都不点。 */
export const NO_FACES: ReadonlySet<number> = new Set();
const faceSet = (faces: ArrayLike<number> | undefined): ReadonlySet<number> | null => (faces === undefined ? null : new Set(Array.from(faces)));
/** UV 系统那一条做没做成：没做成 = 这一条也不做，原话转述（它说的那一句已经算进这一条说的话里，APIRegistry）。 */
function uvStep(done: CallResult): Dict {
  if (!done.done) throw new CommandCanceled(done.said);
  return (isDict(done.out) ? done.out : {}) as Dict;
}

const REMAP = defineCommand({
  name: "paint.remap",
  doc: `Moves the texels of every image painted along one UV map so that they follow another UV map of the same definition, then rewrites every entry of image_mapping that names the first UV map to name the second. The UV maps are not changed. Faces whose UVs differ by whole texels are copied byte for byte; other faces are resampled with filter; faces with no UVs in the first UV map get their texels cleared; only texels the given faces cover in the second UV map are written. Images grow to the second UV map's extent. ${COUNTS_DOC}`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map the images follow now (a corner attribute in ${PIXEL_UNIT}).` },
    to_uv_map: { schema: { kind: "string" }, doc: `The UV map the images will follow (a corner attribute in ${PIXEL_UNIT}).` },
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces whose texels to move (element indices). Default: every face." },
    filter: P_FILTER,
  },
  run(ctx, args) {
    const C = "paint.remap", r = ctx.reader, guid = args.asset, from = args.uv_map, to = args.to_uv_map, filter = filterOf(C, args.filter);
    meshOf(C, r, guid);
    if (from === to) cancel(C, "sameUvMap", { guid, column: from }, "uv_map and to_uv_map are the same UV map");
    pixelColumnHere(C, r, guid, from); pixelColumnHere(C, r, guid, to);
    const rows = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).filter((x) => x.uv === from);
    if (!rows.length) cancel(C, "uvMapNotPainted", { guid, column: from }, `no entry of ${IMAGE_MAPPING} names UV map ${JSON.stringify(from)}`);
    const counts = remapTexels(ctx, C, guid, remapBefore(ctx, guid, from, faceSet(args.faces)), to, faceSet(args.faces), imagesOn(r, guid, from), filter);
    outOf(ctx.call("document.asset.set_property_values", { asset: guid, at: [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS], ids: rows.map((x) => x.name), values: rows.map(() => to), sub: [MAPPING_ROW.uv] }));
    return counts;
  },
});

const PACK_REMAP = defineCommand({
  name: "paint.pack_remap",
  doc: `auto_uv.pack (uv.pack with the UV map's policy), then every image painted along the UV map follows: the charts move by whole texels only, so their texels are copied byte for byte (lossless; there is no filter). Images grow if the UV map's extent outgrows them. Says what auto_uv.pack said and does nothing if it does nothing. ${COUNTS_DOC}`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` },
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces whose charts to pack (auto_uv.pack's faces). Default: every face that has UVs." },
  },
  run(ctx, args) {
    const C = "paint.pack_remap", r = ctx.reader, guid = args.asset, column = args.uv_map;
    meshOf(C, r, guid); pixelColumnHere(C, r, guid, column);
    const images = imagesOn(r, guid, column);
    for (const image of images) paintingOf(C, r, guid, "", image);
    const before = remapBefore(ctx, guid, column, faceSet(args.faces));
    const out = uvStep(ctx.call("auto_uv.pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}) }));
    return remapTexels(ctx, C, guid, before, column, new Set(out.moved as readonly number[]), images, remapShiftsOf(out));
  },
});

const UNWRAP_PACK_REMAP = defineCommand({
  name: "paint.unwrap_pack_remap",
  doc: `auto_uv.unwrap_pack (uv.unwrap_pack with the UV map's policy), then every image painted along the UV map follows: the texels of faces that had UVs are resampled with filter (or copied byte for byte where a face only moved by whole texels), and the texels of faces that had none are cleared. Images grow if the UV map's extent outgrows them. Says what auto_uv.unwrap_pack said and does nothing if it does nothing. ${COUNTS_DOC}`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` },
    faces: { schema: { kind: "numbers", of: "i32" }, optional: true, doc: "The faces to unwrap and pack (auto_uv.unwrap_pack's faces). Default: every face that has no UVs in this UV map." },
    method: { schema: { kind: "string" }, optional: true, doc: "auto_uv.unwrap_pack's method." },
    texel_density: { schema: { kind: "number" }, optional: true, doc: "auto_uv.unwrap_pack's texel_density." },
    filter: P_FILTER,
  },
  run(ctx, args) {
    const C = "paint.unwrap_pack_remap", r = ctx.reader, guid = args.asset, column = args.uv_map, filter = filterOf(C, args.filter);
    meshOf(C, r, guid); pixelColumnHere(C, r, guid, column);
    const images = imagesOn(r, guid, column);
    for (const image of images) paintingOf(C, r, guid, "", image);
    const before = remapBefore(ctx, guid, column, faceSet(args.faces) ?? NO_FACES);   // 不点名 = 只铺没有位置的面，before 里没有要拷的
    const out = uvStep(ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, ...(args.faces !== undefined ? { faces: args.faces } : {}), ...(args.method !== undefined ? { method: args.method } : {}), ...(args.texel_density !== undefined ? { texel_density: args.texel_density } : {}) }));
    return remapTexels(ctx, C, guid, before, column, new Set((out.placed as readonly number[] | undefined) ?? []), images, filter);
  },
});

const REPACK = defineCommand({
  name: "paint.repack",
  doc: `Repacks the atlas tight: every chart of the UV map is packed again from an empty atlas by the UV map's policy (auto_uv.pack with no faces given), every image painted along the UV map follows (charts move by whole texels only, so their texels are copied byte for byte; there is no filter), then each of those images is cropped at the right and bottom to the UV map's new extent; only texels no face covers are cropped away. Says what auto_uv.pack said and does nothing if it does nothing. Returns { copied, resampled, cleared as paint.pack_remap; width, height: the extent the images were cropped to (0 when no face has UVs, and then nothing is cropped) }.`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` },
  },
  run(ctx, args) {
    const C = "paint.repack", r = ctx.reader, guid = args.asset, column = args.uv_map;
    meshOf(C, r, guid); pixelColumnHere(C, r, guid, column);
    const images = imagesOn(r, guid, column);
    for (const image of images) paintingOf(C, r, guid, "", image);
    const before = remapBefore(ctx, guid, column);
    const out = uvStep(ctx.call("auto_uv.pack", { asset: guid, uv_map: column }));
    const counts = remapTexels(ctx, C, guid, before, column, new Set(out.moved as readonly number[]), images, remapShiftsOf(out));
    // 裁小：范围 = 「每一格归谁」的宽高（remapTexels 长大用的也是它，所以这时每张 image 都不比它小）
    const owners = texelOwners(ctx, guid, column), width = owners?.width ?? 0, height = owners?.height ?? 0;
    if (width > 0 && height > 0) for (const image of images) {
      const now = paintingOf(C, r, guid, "", image).size()!;
      if (now.width !== width || now.height !== height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width, height } });
    }
    return { ...counts, width, height };
  },
});

/** 改分辨率、改密度倍数之后画布超过这么多 texel（4096 × 4096）= 先不做、说 canvasTooBig，叫的人问过人再带着 allow_large_canvas 叫一次（user 2026-12-17：「需要和其他的护栏对齐，其他的都是yes no的」）。
 *  数是【AI 定的】：搬 texel 的表照格子数占内存，再大 iPad 上可能被系统关掉。一边超过 PAINTING_MAX_SIDE = 存不了，问也没用，说 canvasCannotHold。 */
export const RESAMPLE_MOST_TEXELS = 4096 * 4096;
function checkCanvas(cmd: string, guid: Guid, width: number, height: number, large: boolean): void {
  if (width > PAINTING_MAX_SIDE || height > PAINTING_MAX_SIDE) cancel(cmd, "canvasCannotHold", { guid, width, height, most: PAINTING_MAX_SIDE }, `the canvas would be ${width} x ${height}; an image holds at most ${PAINTING_MAX_SIDE} on a side`);
  if (!large && width * height > RESAMPLE_MOST_TEXELS) cancel(cmd, "canvasTooBig", { guid, width, height }, `the canvas would be ${width} x ${height}, more than ${RESAMPLE_MOST_TEXELS} texels; give allow_large_canvas to do it anyway`);
}
/** 有位置的面从 before 到现在，长度上缩到了几分之一（> 1 = 变粗了；看缩得最多的那一张）。 */
function shrinkSince(ctx: CommandContext, guid: Guid, column: string, before: RemapBefore): number {
  const surface = finalSurface(ctx, guid, column);
  if (!surface?.uv) return 1;
  const { mesh, uv } = surface;
  const twice = (at: (i: number, k: number) => number, n: number): number => { let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += at(j, 0) * at(i, 1) - at(i, 0) * at(j, 1); return Math.abs(a); };
  let most = 0;
  for (const [f, b] of before.faces) {
    const s = mesh.ringStart[f], n = mesh.ringStart[f + 1] - s, now = twice((i, k) => uv[2 * mesh.ringCorner[s + i] + k], n);
    if (now > 0) most = Math.max(most, Math.sqrt(twice((i, k) => b.uv[2 * i + k], n) / now));
  }
  return most || 1;
}
/** 哪张面都不占的 texel 清空（每张 image、每个图层）。 */
function clearUnowned(ctx: CommandContext, guid: Guid, column: string, images: readonly Guid[]): void {
  const owners = texelOwners(ctx, guid, column);
  if (!owners) return;
  const { owner, width, height } = owners;
  let n = 0;
  for (let i = 0, e = width * height; i < e; i++) if (owner[i] < 0) n++;
  if (!n) return;
  const clear = new Int32Array(2 * n);
  for (let y = 0, at = 0; y < height; y++) for (let x = 0; x < width; x++) if (owner[y * width + x] < 0) { clear[at++] = x; clear[at++] = y; }
  for (const image of images) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "warp", filter: "nearest" }, buffers: { dst: new Int32Array(0), src: new Float64Array(0), ofRow: new Int32Array(0), ofTexel: new Int32Array(0), clear } });
}

/** 改分辨率的几种取样，照画画软件「画布重采样」的先后，第一个 = 默认。 */
export const RESAMPLE_FILTERS = ["bicubic", "area", "linear", "spline", "nearest"] as const satisfies readonly (RemapFilter | "area")[];
const P_RESAMPLE_FILTER = { schema: { kind: "string" }, doc: "How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required." } as const satisfies Param;
const P_LARGE = { schema: { kind: "boolean" }, optional: true, doc: `true = do it even if the canvas becomes larger than ${RESAMPLE_MOST_TEXELS} texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.` } as const satisfies Param;
interface CanvasSize { readonly width: number; readonly height: number }

/** 改分辨率里搬画的那一份：uv 变 → 画跟着 → 画布换成 canvas 说的大小 → 哪张面都不占的 texel 清空。
 *  place(faces, times) = 把这些面的 uv 摆成「要的分辨率的 times 倍」，交回摆了的面；area 缩小时会叫几次（先 2 倍、4 倍……再一半一半地回到 1）。
 *  canvas(范围) = 搬完之后画布多大，不比范围小。 */
function resampleAlong(ctx: CommandContext, C: string, guid: Guid, column: string, how: string, place: (faces: ReadonlySet<number>, times: number) => ReadonlySet<number>, canvas: (extent: CanvasSize) => CanvasSize, large: boolean): { readonly faces: number } & CanvasSize {
  if (!(RESAMPLE_FILTERS as readonly string[]).includes(how)) cancel(C, "filterNotRight", { filter: how }, `filter is one of ${RESAMPLE_FILTERS.join(", ")}`);
  const r = ctx.reader, images = imagesOn(r, guid, column), filter = how === "area" ? "linear" : how as RemapFilter;
  if (!images.length) cancel(C, "uvMapNotPainted", { guid, column }, `no image is painted along UV map ${JSON.stringify(column)}`);
  for (const image of images) paintingOf(C, r, guid, "", image);
  const faces = storedFacesWithPlace(ctx, guid, column);
  if (!faces.size) cancel(C, "noFacesWithUvs", { guid, column }, `no face has UVs in UV map ${JSON.stringify(column)}`);
  const extent = (): CanvasSize => uvExtent(finalSurface(ctx, guid, column)!);
  let before = remapBefore(ctx, guid, column, faces), laid = place(faces, 1), times = 1;
  const size = canvas(extent());
  checkCanvas(C, guid, size.width, size.height, large);   // 只查要的大小：原来就太大的画布要能缩下来
  // 要分几次：上面已经照要的分辨率摆过一遍，量出缩了多少倍。fround = 面积开方的尾数不算多缩一次
  if (how === "area" && before) for (let k = Math.fround(shrinkSince(ctx, guid, column, before)); k > 2; k /= 2) times *= 2;
  if (times > 1) laid = place(faces, times);
  for (;;) {
    remapTexels(ctx, C, guid, before, column, laid, images, filter);
    if (times === 1) break;
    before = remapBefore(ctx, guid, column, faces);
    laid = place(faces, times /= 2);
  }
  // 先裁到占着的范围、清掉没人占的，再长到要的大小：长出来的本来就是空白
  for (const image of images) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", ...extent() } });
  clearUnowned(ctx, guid, column, images);
  for (const image of images) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", ...size } });
  return { faces: laid.size, ...size };
}

const RESAMPLE = defineCommand({
  name: "paint.resample",
  doc: `Changes the resolution of a UV map that auto uv manages, paint included: every face that has UVs is unwrapped and packed again at texel_density (auto_uv.unwrap_pack, which also remembers the density for faces painted later), every image painted along the UV map is resampled with filter, then cropped to the UV map's new extent, and texels no face covers are cleared. Faces that have no UVs stay without. Faces at different densities all end up at texel_density, times their own density scale if they have one (auto_uv.set_texel_density_scale). Making it coarser loses detail. Says what auto_uv.unwrap_pack said and does nothing if it does nothing (a UV map edited by hand: use paint.scale_atlas). Returns { faces: how many stored faces were laid out again; width, height: the canvas }.`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` },
    texel_density: { schema: { kind: "number" }, doc: "The new density, texels per meter of surface. A positive number." },
    filter: P_RESAMPLE_FILTER, allow_large_canvas: P_LARGE,
  },
  run(ctx, args): { readonly faces: number } & CanvasSize {
    const C = "paint.resample", guid = args.asset, column = args.uv_map, density = args.texel_density;
    meshOf(C, ctx.reader, guid); pixelColumnHere(C, ctx.reader, guid, column);
    if (!(density > 0) || !Number.isFinite(density)) cancel(C, "densityNotRight", { density }, "texel_density is a positive number of texels per meter");
    return resampleAlong(ctx, C, guid, column, args.filter,
      (faces, times) => new Set(uvStep(ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from(faces), texel_density: density * times })).placed as readonly number[]),
      (extent) => extent, args.allow_large_canvas === true);
  },
});

const SCALE_ATLAS = defineCommand({
  name: "paint.scale_atlas",
  doc: `Changes the resolution of a UV map whose arrangement is kept, paint included: the UVs are multiplied (uv.scale) so that the canvas becomes width texels wide (the height follows), every image painted along the UV map is resampled with filter, and texels no face covers are cleared. Meant for UV maps edited by hand; for one auto uv manages use paint.resample, which keeps charts on whole texels. Charts can end up between texels, and the gaps between charts scale too. Returns { faces: how many stored faces' UVs changed; width, height: the canvas }.`,
  params: {
    asset: P_GUID,
    uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` },
    width: { schema: { kind: "number" }, doc: "The new width of the canvas, a whole number of texels." },
    filter: P_RESAMPLE_FILTER, allow_large_canvas: P_LARGE,
  },
  run(ctx, args): { readonly faces: number } & CanvasSize {
    const C = "paint.scale_atlas", r = ctx.reader, guid = args.asset, column = args.uv_map, width = args.width;
    meshOf(C, r, guid); pixelColumnHere(C, r, guid, column);
    if (!(Number.isInteger(width) && width >= 1)) cancel(C, "widthNotRight", { width }, "width is a whole number of texels, at least 1");
    const sizes = imagesOn(r, guid, column).map((image) => paintingOf(C, r, guid, "", image).size()!), W = Math.max(1, ...sizes.map((x) => x.width)), H = Math.max(1, ...sizes.map((x) => x.height));
    if (sizes.length && width === W) cancel(C, "sameSize", { guid, width }, "the canvas already has this width");
    const scale = width / W;
    let now = 1;   // uv 已经乘了多少
    return resampleAlong(ctx, C, guid, column, args.filter,
      (_faces, times) => { const by = (scale * times) / now; now = scale * times; return new Set((call(ctx, "uv.scale", { asset: guid, uv_map: column, scale: by }) as { readonly scaled: readonly number[] }).scaled); },
      (extent) => ({ width: Math.max(width, extent.width), height: Math.max(1, Math.round(H * scale), extent.height) }), args.allow_large_canvas === true);
  },
});

const SET_DENSITY_SCALE = defineCommand({
  name: "paint.set_texel_density_scale",
  doc: "Makes the given faces finer or coarser than the rest, paint included (auto_uv.set_texel_density_scale on every UV map painted here): those of the faces that have UVs are unwrapped again at their new density, all charts are packed tight (the others move by whole texels only, so their texels are copied byte for byte), every image painted along the UV map follows and is cropped to the new extent. Faces that have no UVs only remember their scale and get UVs at it when they are painted. Give times or texel_density_scale, not both. UV maps edited by hand are left out; if there is no other, the command does nothing and says densityScaleManual. Returns { changed: how many faces got another scale; resampled: how many of them had UVs, summed over the UV maps }. Says paintCoarser when faces with paint lost resolution.",
  params: {
    asset: P_GUID,
    faces: { schema: { kind: "numbers", of: "i32" }, doc: "The faces (element indices)." },
    times: { schema: { kind: "number" }, optional: true, doc: "Multiplies the density scale each face has now: 2 = four times the texels." },
    texel_density_scale: { schema: { kind: "number" }, optional: true, doc: "The density scale every face given gets; 1 = the same density as the rest." },
    filter: P_RESAMPLE_FILTER, allow_large_canvas: P_LARGE,
  },
  run(ctx, args, comment): { readonly changed: number; readonly resampled: number } {
    const C = "paint.set_texel_density_scale", r = ctx.reader, guid = args.asset;
    meshOf(C, r, guid);
    const columns = [...new Set(readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).filter((x) => x.image).map((x) => x.uv))];
    if (!columns.length) cancel(C, "uvMapNotPainted", { guid }, `${guid} has no image of its own to paint on`);
    const asked = ctx.call("auto_uv.set_texel_density_scale", { asset: guid, uv_maps: columns, faces: args.faces, ...(args.times !== undefined ? { times: args.times } : {}), ...(args.texel_density_scale !== undefined ? { texel_density_scale: args.texel_density_scale } : {}) });
    if (!asked.done && LAYOUT_DECLINED.has(String((asked.said as Dict).code))) cancel(C, "densityScaleManual", { guid }, "auto uv manages none of the UV maps painted here, so it cannot lay faces out at another density");
    const set = uvStep(asked);
    const changed = new Set(set.changed as readonly number[]), coarser = new Set(set.coarser as readonly number[]);
    let resampled = 0, lost = 0;
    for (const column of changed.size ? (set.uv_maps as readonly string[]) : []) {
      pixelColumnHere(C, r, guid, column);
      const laid = [...storedFacesWithPlace(ctx, guid, column)], mine = laid.filter((f) => changed.has(f));
      if (!mine.length) continue;
      const painted = imagesOn(r, guid, column).some((image) => { const p = paintingOf(C, r, guid, "", image); return p.layers()!.some((l) => !p.layerIsBlank(l.id)); });
      resampleAlong(ctx, C, guid, column, args.filter, (faces, times) => {
        uvStep(ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from(mine), times }));
        uvStep(ctx.call("auto_uv.pack", { asset: guid, uv_map: column }));
        return faces;
      }, (extent) => extent, args.allow_large_canvas === true);
      resampled += mine.length;
      if (painted) lost = Math.max(lost, mine.filter((f) => coarser.has(f)).length);
    }
    if (lost) comment({ code: "paintCoarser", guid, count: lost, why: `${C}: the paint on ${lost} face(s) was resampled to a lower density and lost detail` });
    return { changed: changed.size, resampled };
  },
});

/** 绘制系统搬 texel 的七条命令。 */
export const REMAP_COMMANDS = Object.freeze([REMAP, PACK_REMAP, UNWRAP_PACK_REMAP, REPACK, RESAMPLE, SCALE_ATLAS, SET_DENSITY_SCALE] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof REMAP_COMMANDS> {} }
