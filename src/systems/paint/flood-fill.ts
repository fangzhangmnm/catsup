// src/systems/paint/flood-fill.ts —— 油漆桶的那一下：从一个 texel 出发，颜色连着的一片（跨 UV 接缝）在一个图层上填成一个颜色，或者清空（paint.flood_fill）。
// created 2026-12-17 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 72、73 刀；user 12-17：「这个变成默认的油漆桶，容隙是可选项」）。
//
// 怎么做：① 起点的面没有 uv = 先铺（连着的、没有 uv 的面一起）→ ② 漫延（画画的 floodAcrossPieces，经画的底座；另外挨着谁、哪里停 = ./flood-pieces.ts）
//   → ③ 漫延到了没有 uv 的面的边上、空白又走得过去 = 那一片也铺上，再漫延一次，直到没有新的（没画过的面就是空白的，不铺就填不过去）
//   → 要扩张 = 最后再漫延一次、往外长几圈（长出来的这几圈不算「漫延到了」，不为它铺新的面）
//   → ④ 一条 document.asset.edit_blob { op: "fill" }：漫延交回的蒙版原样当区号图 → ⑤ 这一下铺过、最后一个 texel 都没填到的面，删掉 uv（和 paint.stroke 收笔时同一句）。
// 照哪个图层的像素判：画里设了参考层 = 它，没有 = 要填的那一层（画画软件的规矩，getFloodSourceLayer）。
// 颜色差多少算连着：画画的容差，度量 = oklab（画画软件的缺省）。
// 不算一笔：不经伪图层、不经笔迹缓冲。清空、锁着不透明度 = 不铺 uv，和 paint.fill 一样。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { PAINTING_MAX_FLOOD_EXPAND, PAINTING_MAX_FLOOD_GAP, type PaintingFlood } from "../../paint-blob/painting.ts";
import { defineCommand, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { openStrokeOn } from "./base/open-stroke.ts";
import { alphaLocked, growToUvMap, layFaces, layersAlong, skipUnplaced } from "./commands.ts";
import { floodPieces, surfaceEdges, unplacedFrom } from "./flood-pieces.ts";
import { imageToPaint, layerOf, topLayer } from "./layers.ts";
import { LAYOUT_DECLINED, PIXEL_UNIT, call, cancel, finalSurface, pixelColumn, texelOwners, type Dict } from "./reads.ts";
import { COLOR_SEMANTIC, IMAGE_MAPPING, readImageMapping } from "./properties.ts";

const hexOf = (color: readonly number[]): string => `#${color.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
/** 漫延、铺、再漫延最多几回；每回至少铺上一张面，正常两三回就停。 */
const MOST_ROUNDS = 64;

const FLOOD_FILL = defineCommand({
  name: "paint.flood_fill",
  doc: "Paint bucket: starting from one texel, fills the connected texels of similar color with one opaque color, or clears them (erase), in one layer of the image of one entry of image_mapping. The flood crosses UV seams on the surface as displayed (mirrored and subdivided faces included) and stops at edges asked for: evaluated sharp edges, edges marked as UV seams; never at auxiliary edges. Colors are read from the reference layer of the image if it has one (paint.set_reference_layer), else from the layer being filled. Faces without UVs that the flood runs into get UVs first (auto_uv.unwrap_pack); the ones that end up with nothing filled lose them again. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, the image is not unfolded yet, or a stroke is open in an image painted along the UV map. Returns { texels: how many texels are in the filled area }.",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param,
    semantic: { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param,
    layer: { schema: { kind: "number" }, optional: true, doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer." } as const satisfies Param,
    face: { schema: { kind: "number" }, doc: "The face to start on (element index of the stored mesh)." } as const satisfies Param,
    texel: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }] }, optional: true, doc: "The texel to start from, [x, y]: whole numbers, from the top left of the image. Not given, or the face has no UVs yet = any texel of the face." } as const satisfies Param,
    color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, optional: true, doc: "sRGB, each from 0 to 1. Not given only together with erase: true." } as const satisfies Param,
    erase: { schema: { kind: "boolean" }, optional: true, doc: "true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false." } as const satisfies Param,
    tolerance: { schema: { kind: "number" }, optional: true, doc: "0 to 100: how far a texel's color may be from the starting texel's and still be filled (OKLab distance; alpha counts too). Default: 20." } as const satisfies Param,
    gap: { schema: { kind: "number" }, optional: true, doc: `A whole number of texels, 0 to ${PAINTING_MAX_FLOOD_GAP}: the flood does not pass through openings narrower than this, counted in the texels of the face the opening is on. 0 = off. Default: 0.` } as const satisfies Param,
    expand: { schema: { kind: "number" }, optional: true, doc: `A whole number of texels, 0 to ${PAINTING_MAX_FLOOD_EXPAND}: after the flood, grow the area by this many texels whatever their colors, diagonals included, so the half-transparent edge of a line gets covered. It grows across UV seams but not past the edges the flood stops at. It also covers a line in the same layer that is no wider than this. Default: 0.` } as const satisfies Param,
    stop_at_sharp: { schema: { kind: "boolean" }, optional: true, doc: "Stop at sharp edges, as evaluated. Default: true." } as const satisfies Param,
    stop_at_uv_seam: { schema: { kind: "boolean" }, optional: true, doc: "Stop at edges marked as UV seams. Default: true." } as const satisfies Param,
  },
  run(ctx, args, comment): { readonly texels: number } {
    const C = "paint.flood_fill", r = ctx.reader, guid: Guid = args.asset, semantic = args.semantic ?? COLOR_SEMANTIC, color = args.color, erase = args.erase === true, tolerance = args.tolerance ?? 20, gap = args.gap ?? 0, expand = args.expand ?? 0;
    if (erase === (color !== undefined)) cancel(C, "colorNotRight", {}, "give either color or erase: true");
    if (color?.some((c) => !(c >= 0 && c <= 1))) cancel(C, "colorNotRight", {}, "each of color is from 0 to 1");
    if (!(tolerance >= 0 && tolerance <= 100)) cancel(C, "toleranceNotRight", { tolerance }, "tolerance is from 0 to 100");
    if (!Number.isInteger(gap) || gap < 0 || gap > PAINTING_MAX_FLOOD_GAP) cancel(C, "gapNotRight", { gap }, `gap is a whole number from 0 to ${PAINTING_MAX_FLOOD_GAP}`);
    if (!Number.isInteger(expand) || expand < 0 || expand > PAINTING_MAX_FLOOD_EXPAND) cancel(C, "expandNotRight", { expand }, `expand is a whole number from 0 to ${PAINTING_MAX_FLOOD_EXPAND}`);
    const { image, painting } = imageToPaint(C, r, guid, semantic);
    const column = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic)!.uv, have = pixelColumn(r, guid, column);
    if (have === null) cancel(C, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} of the row ${JSON.stringify(semantic)} is not there`);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    const layer = args.layer === undefined ? topLayer(painting) : layerOf(C, painting, image, args.layer).id, source = painting.referenceLayer() ?? layer, stopAt = { sharp: args.stop_at_sharp !== false, uvSeam: args.stop_at_uv_seam !== false };
    const t = attributeTablesOf(r, guid);
    if (!Number.isInteger(args.face) || args.face < 0 || args.face >= t.rows("face") || !t.alive("face", args.face)) cancel(C, "rowNotFound", { guid, face: args.face }, `there is no face ${args.face}`);
    const open = layersAlong(ctx, guid, column).find((l) => openStrokeOn(ctx, l.image, l.layer));
    if (open) cancel(C, "strokeOpen", { image: open.image, layer: open.layer }, `a stroke is still open in layer ${open.layer} of image ${open.image} (finish it first)`);

    /** 这一刻的表面：铺过之后要重新拿。 */
    const look = () => {
      const surface = finalSurface(ctx, guid, column), owners = texelOwners(ctx, guid, column);
      if (!surface?.uv || !owners) return cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
      // 存着的面 → 它的几块：一次做好，不每问一张面就把全部块翻一遍（面多时是面数的平方；第 73 刀重新打开的第 2 处）
      const blocks = new Map<number, number[]>();
      owners.blockFaces.forEach((fs, k) => { if (!fs.length) return; const f = surface.storedFace(fs[0]), had = blocks.get(f); if (had) had.push(k); else blocks.set(f, [k]); });
      return { surface, owners, edges: surfaceEdges(ctx, guid, surface, stopAt), blocks };
    };
    const laid = new Set<number>();
    /** 铺这几张；一张都没铺上 = false。 */
    const lay = (want: Set<number>): boolean => {
      if (erase) return false;
      if (alphaLocked(painting, layer)) { skipUnplaced(comment, C, guid, layer, want); return false; }
      const placed = want.size ? layFaces(ctx, C, guid, column, want) : null;
      for (const f of placed ?? []) laid.add(f);
      return !!placed?.length;
    };
    let now = look();
    const own = (f: number): readonly number[] => now.blocks.get(f) ?? [];
    if (!own(args.face).length) { if (!lay(unplacedFrom(now.edges, now.surface, now.owners, { storedFace: args.face }))) return { texels: 0 }; now = look(); }
    const start = startTexel(now.owners, new Set(own(args.face)), args.texel);
    if (!start) return { texels: 0 };   // 这张面小到一个 texel 都没分到
    // 铺新面不挪已经铺好的（auto_uv.unwrap_pack 只铺点名的），所以起点一直是那一格
    let got: PaintingFlood | null = null, reached = (_x: number, _y: number): boolean => false;
    for (let round = 0; round < MOST_ROUNDS; round++) {
      got = painting.flood({ layer: source, x: start[0], y: start[1], tolerance, gap, pieces: floodPieces(now.edges, now.surface, now.owners) });
      if (!got) return { texels: 0 };
      reached = maskReader(got);
      if (!got.blankPasses || erase || !lay(unplacedFrom(now.edges, now.surface, now.owners, { reached }))) break;
      now = look();
    }
    if (expand) { got = painting.flood({ layer: source, x: start[0], y: start[1], tolerance, gap, expand, pieces: floodPieces(now.edges, now.surface, now.owners) }); reached = maskReader(got!); }
    growToUvMap(ctx, image, painting, now.owners);
    call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "fill", layer, color: color ? hexOf(color) : null, to: got!.to.map((q) => ({ ...q })) }, buffers: { to: got!.ids, regions: Int32Array.of(1) } });
    // 铺过、没填到的
    if (laid.size) {
      const empty = [...laid].filter((f) => !own(f).some((b) => { const [u0, v0, u1, v1] = now.owners.boundsOf(b); for (let y = Math.floor(v0); y < v1; y++) for (let x = Math.floor(u0); x < u1; x++) if (now.owners.blockAt(x, y) === b && reached(x, y)) return true; return false; }));
      if (empty.length) { const gone = ctx.call("auto_uv.delete_uvs", { asset: guid, uv_map: column, faces: Int32Array.from(empty.sort((a, b) => a - b)) }); if (!gone.done && !LAYOUT_DECLINED.has(String((gone.said as Dict).code))) throw new CommandCanceled(gone.said); }
    }
    return { texels: got!.texels };
  },
});

/** 起点：给了的那一格归这张面 = 它；归了别的面（边上的格）= 旁边一格里归这张面的；都不是 = 这张面的随便一格，中心在面里面的优先。 */
function startTexel(owners: NonNullable<ReturnType<typeof texelOwners>>, blocks: ReadonlySet<number>, texel: readonly [number, number] | undefined): readonly [number, number] | null {
  if (texel) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = Math.floor(texel[0]) + dx, y = Math.floor(texel[1]) + dy; if (blocks.has(owners.blockAt(x, y))) return [x, y]; }
  let any: readonly [number, number] | null = null;
  for (const b of blocks) { const [u0, v0, u1, v1] = owners.boundsOf(b); for (let y = Math.max(0, Math.floor(v0)); y < v1; y++) for (let x = Math.max(0, Math.floor(u0)); x < u1; x++) if (owners.blockAt(x, y) === b) { const s = owners.sample(x, y)!; if (s.u === x + 0.5 && s.v === y + 0.5) return [x, y]; any ??= [x, y]; } }
  return any;
}
function maskReader(f: PaintingFlood): (x: number, y: number) => boolean {
  return (x, y) => { for (const r of f.to) if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return f.ids[r.offset + (y - r.y) * r.stride + x - r.x] === 1; return false; };
}

export const FLOOD_FILL_COMMANDS = Object.freeze([FLOOD_FILL] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FLOOD_FILL_COMMANDS> {} }
