// src/systems/paint/commands.ts —— 绘制系统的两条命令：开始画（paint.add_image）、一笔（paint.stroke）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 11 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第二、五、六节，
//   加第 7 刀结论页「和提案不一样、开工前要知道的」五条）。
// 系统层的命令：拿到的是读的入口（元婴的三样、这份文档的派生数据）和「叫一条已登记的命令」。写只经文件模型 API 和 auto uv 的命令：
//   document.asset.add / addAttribute / setPropertyValues / createBlob / editBlob、auto_uv.unwrap_pack、auto_uv.delete_uvs。不碰浏览器、不 import 用户态、不拿元婴的写入口、不 import 画画内核。
//
// 这一家知道：image_mapping 的一行（哪个语义 → 哪张图、照哪一列）；带图的行指着的列的数是那张图的像素坐标；一笔 = 笔尖在空间里的单子。
//   笔尖怎么变成笔迹缓冲、伪图层 = 绘制的底座 ./base/（open-stroke.ts 一笔，tips-on-surface.ts 算法；绘制返工工单第 2 刀，2026-12-16 Claude Opus 5.5）；这里的命令不带状态，画一笔只经它。
// 这一家不知道：face 的位置怎么来、什么时候铺、照什么设置铺（auto uv；它下面是 UV 系统。绘制工单第 26 刀，2026-12-13：这里只说「这些 face 要位置」）、修改器、材质、相机和屏幕、画画内核、显示。
//
// 读两样派生数据，从命令的上下文里拿（ctx.derivedData；2026-12-10 晚改的——这一刀头一版把「命令的上下文里还没放派生数据」读成了「命令不许读」，
//   绕成总接线每份文档递一份读法；user 12-10：命令和系统里不是命令的函数都可以读元婴和派生数据）：
//   · 每一格归谁（src/derived-data/texel-owners）：这个定义的这一列的那一份。画一笔不问它（绘制返工工单第 4、13 刀：够得着就画），开始画、搬 texel、填一批 face 问。
//   · 最后那一份的表面：照最后那一份切的三角形（和显示画的是同一份）、最后那一份的角上这一列、最后那一份的面 → 存着的哪张面
//     （= derived attributes 的来历，和 derived query「最后那一份上的落点」同一个读法）。
//
// paint.stroke 的五步（提案第〇节）：
//   ① 读 image_mapping 的那一行 → 哪张图、哪一列。行断了（图不在、列不在）、图还收着 = 不做，说一句，不替人重连。
//   ② 笔尖碰到的面里没有位置的（问小库 place-on-canvas，照最后那一份上自己的一圈判）→ 回到存着的面 → 叫 auto_uv.unwrap_pack：这几张 face 要位置（设置是 auto uv 的事）。
//      auto uv 说这个 UV map 不归它铺（手动的、没有指派……）= 这几张不铺、转述一句，有位置的面照画。回不到存着的面（来历是 −1：这张面是从存着的表算出来的、存着的表里没有它）= 不铺、说一句。
//   ③ 比铺之前和之后：新得到位置的面落到的格清成空白（那块地方上可能留着已经删掉的面的像素）——照这个 UV map 画的每张图都清（第 16 刀起，搬 texel 的那个函数 ./remap.ts）；
//      这一列占着的范围比画布大 = 画布长大（只往大长）。
//   ④ 笔尖交给「一笔」（openTipsStroke → extend）：接在这一笔的单子后面，笔迹缓冲跟上，盖在那个图层的伪图层上。
//   ⑤ 收笔（finish）：伪图层落进图层 = 一条 document.asset.edit_blob { op: "land_pseudo_layer" }。一个 texel 都没画到 = 不叫。
// 一条 paint.stroke 就是完整的一笔（绘制返工工单第 2 刀；这之前 = 同一步里同一支笔的几条续成一笔）。笔尖分几次给 = 前面每一条写 unfinished: true，最后一条不写；
//   写了 unfinished 的可以带 tail = 还会变的那几颗，下一条来的时候整个换掉。两种发法落进图层的结果逐字节一样。没收笔就落定 = 整步取消（元婴问参与者）。
//   开着一笔时同一个图层上来了别的笔 = 那一条不做，说 strokeOpen。
//   ② ③ 照 tips 加 tail 碰到的面铺；尾巴铺的不跟着尾巴退。收笔之后删一次（绘制返工工单第 10 刀，2026-12-16；user：「落定的时候收一次」）：
//     这一笔自己铺过、最后一个看得见的 texel 都没画到的 face，名单交给 auto_uv.delete_uvs；删不删是它的事。铺了又删在同一步里，所以这几张 face 和没画过一样。
//     一笔开着时这个定义的面增删过 = 记着的行号作不得数：一张都不删，说 paintLaidFacesUnknown（第 30 刀，2026-12-17；画笔工具碰不到，脚本在同一步里插别的命令才会）。
//     这一步里照这个 UV map 画的别的图层上也有笔 = 不删（那一笔可能画在这几张 face 上）。画布长大过的不缩回去。
// 一笔落在点了名的那个图层（绘制工单第 32 刀，2026-12-14，Claude Fable 5.2；./layers.ts）：layer 不给 = 最上面的一个图层。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { TIP_STRIDE } from "../../utilities/tip-coverage/index.ts";
import { defineCommand, type ApiCommandMap, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { TEXEL_OWNERS_MAX_CELLS } from "../../derived-data/texel-owners/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { NO_FACES, imagesOn, remapBefore, remapTexels } from "./remap.ts";
import { NEW_IMAGE_BACKGROUND, layerOf, topLayer } from "./layers.ts";
import { openStrokeOn, openTipsStroke, otherStrokesOn } from "./base/open-stroke.ts";
import { facesUnderTips, liveTips } from "./base/tips-on-surface.ts";
import { LAYOUT_DECLINED, PIXEL_UNIT, call, cancel, finalSurface, isDict, meshOf, paintingOf, pixelColumn, texelOwners, uvExtent, type Dict, type PaintFinalSurface } from "./reads.ts";
import { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW, COLOR_SETTINGS, isReadableColor, readImageMapping, readColorSettings } from "./properties.ts";

/** 开始画时新建的列的名字（Blender 新建 UV 的默认名；撞名加 .001）。 */
const NEW_COLUMN = "UVMap";
/** 开始画时新建的列没给方法 = 每张面一个 chart（UV 系统的 unwrap 方法的名字；递给 auto uv，它写进这个 UV map 的条目，文件里看得见）。 */
const NEW_COLUMN_METHOD = "per_face";
/** 画的格式名（画的包装）。 */
const PAINTING_FORMAT = "ora";



const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_SEMANTIC = { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param;

const ADD_IMAGE = defineCommand({
  name: "paint.add_image",
  doc: "Starts painting: adds a blank image owned by one entry of the definition's image_mapping, makes the UV map if it is not there, and gives every face that has no UVs in it UVs (auto_uv.unwrap_pack, with the method and texel_density given here, which auto uv then remembers for the UV map). The image starts as large as the UV map's extent. Does nothing and says semanticTaken if the entry already has an image. Returns { image, uv, width, height }.",
  params: {
    asset: P_GUID,
    new_image: { schema: { kind: "guid" }, doc: "The GUID of the new image." },
    semantic: P_SEMANTIC,
    uv_map: { schema: { kind: "string" }, optional: true, doc: `The UV map (a corner attribute) to paint along (texel coordinates of the image; unit ${PIXEL_UNIT}). Default: the UV map of the first entry of image_mapping; if there is no entry, a new column ${NEW_COLUMN} (${NEW_COLUMN}.001, … if taken).` },
    method: { schema: { kind: "string" }, optional: true, doc: `How this UV map is unwrapped (auto_uv.unwrap_pack's method). Default: the method auto uv remembers for the UV map; for a UV map made here, ${NEW_COLUMN_METHOD}.` },
    texel_density: { schema: { kind: "number" }, optional: true, doc: "Texels per meter of surface (auto_uv.unwrap_pack's texel_density). Default: the texel_density auto uv remembers for the UV map." },
  },
  run(ctx, args) {
    const C = "paint.add_image", r = ctx.reader, guid = args.asset, image = args.new_image, semantic = args.semantic ?? COLOR_SEMANTIC;
    meshOf(C, r, guid);
    if (r.has(image)) cancel(C, "assetAlreadyThere", { guid: image }, `asset ${image} is already there`);
    const whole = (r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING], rows = readImageMapping(whole);
    const items = isDict(whole) ? whole[IMAGE_MAPPING_ITEMS] : undefined;
    if (whole !== undefined && !isDict(items)) cancel(C, "imageMappingUnreadable", { guid }, `the ${IMAGE_MAPPING} of ${guid} can't be read`);
    const written = isDict(items) && Object.prototype.hasOwnProperty.call(items, semantic), row = rows.find((x) => x.name === semantic);
    if (row?.image) cancel(C, "semanticTaken", { guid, semantic }, `the row ${JSON.stringify(semantic)} already has an image`);
    if (written && !row) cancel(C, "imageMappingUnreadable", { guid, semantic }, `the row ${JSON.stringify(semantic)} of ${IMAGE_MAPPING} can't be read`);
    // 照哪一列：给了的 → 这一行已经写着的 → image_mapping 里的头一行的 → 新建
    let column = args.uv_map ?? row?.uv ?? rows[0]?.uv, made = false;
    if (row && args.uv_map !== undefined && args.uv_map !== row.uv) cancel(C, "semanticTaken", { guid, semantic }, `the row ${JSON.stringify(semantic)} already reads column ${JSON.stringify(row.uv)}`);
    if (column === undefined) {
      const t = attributeTablesOf(r, guid), taken = new Set(t.domains().includes("corner") ? t.columns("corner").map((c) => c.name) : []);
      column = NEW_COLUMN;
      for (let n = 1; taken.has(column); n++) column = `${NEW_COLUMN}.${String(n).padStart(3, "0")}`;
    }
    const have = pixelColumn(r, guid, column);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    if (have === null) {
      call(ctx, "document.asset.add_attribute", { asset: guid, domain: "corner", spec: { name: column, type: "float_with_unit", unit: PIXEL_UNIT, tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } });
      made = true;
    }
    // 铺：方法和密度递给 auto uv（它记着）。它说这个 UV map 不归它铺 = 转述，图照建
    const method = args.method ?? (made ? NEW_COLUMN_METHOD : undefined), others = made ? [] : imagesOn(r, guid, column);
    const before = others.length ? remapBefore(ctx, guid, column, NO_FACES, "whole_texels") : null;   // 只铺没有位置的面
    const laid = ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, ...(method !== undefined ? { method } : {}), ...(args.texel_density !== undefined ? { texel_density: args.texel_density } : {}) });
    if (!laid.done) {
      if (!LAYOUT_DECLINED.has(String((laid.said as Dict).code))) throw new CommandCanceled(laid.said);   // 它说的那一句已经算进这一条说的话里（APIRegistry）
    } else if (others.length) {
      // 照这个 UV map 画着的别的图：新得到位置的面落到的格清成空白（搬 texel 的那个函数）
      const fresh = new Set(((laid.out as { readonly placed?: readonly number[] } | undefined)?.placed) ?? []);
      if (fresh.size) remapTexels(ctx, C, guid, before, column, fresh, others, "nearest");
    }
    // 图一开始多大 = 这一列现在占着的范围（至少一格）
    const owners = texelOwners(ctx, guid, column), width = Math.max(1, owners?.width ?? 0), height = Math.max(1, owners?.height ?? 0);
    call(ctx, "document.asset.add", { asset: image, type: IMAGE_ASSET_TYPE, properties: { name: { value: semantic }, [COLOR_SETTINGS]: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } });
    call(ctx, "document.asset.create_blob", { asset: image, format: PAINTING_FORMAT, spec: { width, height, background: { ...NEW_IMAGE_BACKGROUND } } });   // 背景的初值写进画里（第 61 刀）；之后只认画自己的
    const line: Json = { [MAPPING_ROW.image]: { own: image }, [MAPPING_ROW.uv]: column };
    if (whole === undefined) call(ctx, "document.asset.set_property_values", { asset: guid, at: [], ids: [IMAGE_MAPPING], values: [{ [IMAGE_MAPPING_ITEMS]: { [semantic]: line } }] });
    else call(ctx, "document.asset.set_property_values", { asset: guid, at: [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS], ids: [semantic], values: [line] });
    return { image, uv: column, width, height };
  },
});

// ───── 拿掉重来

/** user 12-28：「重排和改分辨率之外能不能加一个拿掉重来的，叫做删除」= 这个物体的这套 UV 和照它画的画一起拿掉，回到没开始画的样子，下一笔从头铺。
 *  照这个 UV map 的行都拿掉。行带着的 image 不删：没人用了，归「清理没人用的」（不许哪个动词顺手删掉别的条目）。手动的 UV map 也一样。 */
const DELETE_UV_MAP = defineCommand({
  name: "paint.delete_uv_map",
  doc: "Takes a UV map and the paint along it off the definition, back to before painting started: the entries of image_mapping that read this UV map, what auto uv remembers for it (auto_uv.delete_policy) and the corner attribute itself. The images of those entries stay in the document with no user (asset.delete_orphans cleans them up). The next paint.add_image starts from nothing. Returns { images }: the images no longer used here.",
  params: { asset: P_GUID, uv_map: { schema: { kind: "string" }, doc: `The UV map (a corner attribute in ${PIXEL_UNIT}).` } },
  run(ctx, args): { readonly images: readonly Guid[] } {
    const C = "paint.delete_uv_map", r = ctx.reader, guid = args.asset, column = args.uv_map;
    meshOf(C, r, guid);
    const whole = (r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING], along = readImageMapping(whole).filter((x) => x.uv === column), have = pixelColumn(r, guid, column);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    if (along.length) {
      const items = (whole as Dict)[IMAGE_MAPPING_ITEMS] as Dict;
      // 一行都不剩、也没有不认识的键 = 连 property 一起拿掉
      if (Object.keys(items).length === along.length && Object.keys(whole as Dict).length === 1) call(ctx, "document.asset.delete_property_values", { asset: guid, at: [], ids: [IMAGE_MAPPING] });
      else call(ctx, "document.asset.delete_property_values", { asset: guid, at: [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS], ids: along.map((x) => x.name) });
    }
    const forgot = call(ctx, "auto_uv.delete_policy", { asset: guid, uv_map: column }) as { readonly deleted: boolean };
    if (have === "ok") call(ctx, "document.asset.delete_attribute", { asset: guid, domain: "corner", attribute: column });
    if (!along.length && !forgot.deleted && have !== "ok") cancel(C, "uvMapNotThere", { guid, column }, `${guid} has no UV map ${JSON.stringify(column)}`);
    return { images: along.flatMap((x) => (x.image === null ? [] : [x.image as Guid])) };
  },
});

// ───── 一笔

/** 这几张存着的面要位置（叫 auto uv 铺），新得到位置的面落到的 texel 在照这个 UV map 画的每张图上清成空白、画布长到够大（搬 texel 的那个函数；这几张面 before 里没有位置，所以只有「清」）。
 *  交回铺上了哪几张。auto uv 说这个 UV map 不归它铺 = 不铺，交回 null（它说的那一句已经算进这一条说的话里，APIRegistry）。paint.stroke、paint.fill 共用（2026-12-15 第 65 刀从 paint.stroke 里提出来的）。 */
export function layFaces(ctx: CommandContext, cmd: string, guid: Guid, column: string, faces: Iterable<number>): readonly number[] | null {
  const want = new Set(faces), before = remapBefore(ctx, guid, column, want, "whole_texels");
  const laid = ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from([...want].sort((a, b) => a - b)) });
  if (!laid.done) {
    if (!LAYOUT_DECLINED.has(String((laid.said as Dict).code))) throw new CommandCanceled(laid.said);
    return null;
  }
  const fresh = new Set(((laid.out as { readonly placed?: readonly number[] } | undefined)?.placed) ?? []);
  if (fresh.size) remapTexels(ctx, cmd, guid, before, column, fresh, imagesOn(ctx.reader, guid, column), "nearest");
  return [...fresh];
}
/** 这个图层锁着不透明度吗。锁着 = 往上画只改已有的 texel 的颜色，没有位置的面上本来就没有可以改色的，所以不替它们铺 uv（绘制工单第 90 刀）。橡皮不归这一条：锁不管它。 */
export const alphaLocked = (painting: Painting, layer: number): boolean => painting.layers()!.find((l) => l.id === layer)!.lockAlpha;
/** 锁着的图层上碰到了没有位置的面：一张都不铺，说一句 paintLayerLocked。toLay 就地清空。paint.stroke、paint.fill 共用。 */
export function skipUnplaced(comment: (c: CommandComment) => void, cmd: string, guid: Guid, layer: number, toLay: Set<number>): void {
  if (toLay.size) comment({ code: "paintLayerLocked", guid, layer, count: toLay.size, why: `${cmd}: the alpha of layer ${layer} is locked, so ${toLay.size} face(s) that have no UVs yet got none and were not painted` });
  toLay.clear();
}
/** 把 layer 这一层的伪图层落进图层（收笔时叫）。 */
const landPseudoLayer = (ctx: CommandContext, image: Guid, layer: number) => (): void => { call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "land_pseudo_layer", layer } }); };
/** 这一列占着的范围比画布大 = 画布长大（只往大长）。 */
export function growToUvMap(ctx: CommandContext, image: Guid, painting: Painting, owners: { readonly width: number; readonly height: number }): void {
  const now = painting.size()!, width = Math.max(now.width, owners.width), height = Math.max(now.height, owners.height);
  if (width !== now.width || height !== now.height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width, height } });
}

/** 照这个 UV map 画的每张图的每个图层。 */
export function layersAlong(ctx: CommandContext, guid: Guid, column: string): { readonly image: Guid; readonly layer: number }[] {
  return imagesOn(ctx.reader, guid, column).flatMap((image) => { const p = ctx.reader.has(image) ? ctx.reader.blob(image) : undefined; return p instanceof Painting ? (p.layers() ?? []).map((l) => ({ image, layer: l.id })) : []; });
}

const STROKE = defineCommand({
  name: "paint.stroke",
  doc: "One stroke: the tips (spheres in the definition's own space) leave paint on the image of one entry of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. Faces the tips touch that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. When the stroke ends, faces that got UVs for it but ended up with no paint from it lose them again (auto_uv.delete_uvs), unless another layer along the same UV map was also painted in this step, or faces of the definition were added or removed while the stroke was open (says paintLaidFacesUnknown). One call is one whole stroke: within it, going over the same place again does not build up beyond what accumulate says; two calls are two strokes. To hand a stroke over in parts, give unfinished: true in every call but the last, with the same asset, semantic, layer and brush: the result is the same as one call with all the tips joined in order. Until the last call the stroke is only shown over the layer, and the step cannot end: ending it then cancels the whole step. While a stroke is open, a call with another brush in the same layer does nothing and says strokeOpen. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, or the image is not unfolded yet. Returns { cells: how many texels the stroke put paint on } when the stroke ends, and an empty record while it is unfinished.",
  params: {
    asset: P_GUID,
    semantic: P_SEMANTIC,
    layer: { schema: { kind: "number" }, optional: true, doc: "The layer of the image the stroke lands in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer." },
    tips: { schema: { kind: "numbers", allowEmpty: true }, doc: `The tips in order, ${TIP_STRIDE} numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1). Empty = nothing new (a call that only changes the tail, or only ends the stroke).` },
    unfinished: { schema: { kind: "boolean" }, optional: true, doc: "true = more of this stroke follows in a later call. Default: false (the stroke ends here and lands in the layer)." },
    tail: { schema: { kind: "numbers", allowEmpty: true }, optional: true, doc: "Tips after the given ones that may still change, laid out like tips: shown now, replaced by the next call, never landed. Only together with unfinished: true." },
    brush: { schema: { kind: "record", fields: {
      color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, doc: "sRGB, each from 0 to 1." },
      hardness: { schema: { kind: "number" }, doc: "0 to 1: how much of the radius is the hard core." },
      accumulate: { schema: { kind: "string" }, doc: "Within the stroke: max (each texel keeps the most any tip gave it) or over (tips build up one over another)." },
      erase: { schema: { kind: "boolean" }, optional: true, doc: "Eraser." },
      pixel: { schema: { kind: "boolean" }, optional: true, doc: "Pixel pen: a texel is either fully inside a tip or not at all; the texel a tip sits on is always inside." },
      pixel_size: { schema: { kind: "number" }, optional: true, doc: "Pixel pen only: how many texels wide. 1 = just the texel each tip sits on. More = also a sphere around the tip whose radius is worked out where the tip lands, from how long a texel really is there (the shorter way); the radius in tips is then only used to find the surface. Not given = the spheres in tips as they are." },
    } }, doc: "The brush." },
  },
  run(ctx, args, comment) {
    const C = "paint.stroke", r = ctx.reader, guid = args.asset, semantic = args.semantic ?? COLOR_SEMANTIC;
    const tips = args.tips instanceof Float64Array ? args.tips : Float64Array.from(args.tips);
    const tail = args.tail === undefined ? new Float64Array(0) : args.tail instanceof Float64Array ? args.tail : Float64Array.from(args.tail);
    const brush = args.brush, unfinished = args.unfinished === true;
    if (tips.length % TIP_STRIDE !== 0) cancel(C, "tipsNotRight", { count: tips.length }, `tips is ${TIP_STRIDE} numbers per tip`);
    if (tail.length % TIP_STRIDE !== 0) cancel(C, "tipsNotRight", { count: tail.length }, `tail is ${TIP_STRIDE} numbers per tip`);
    if (args.tail !== undefined && !unfinished) cancel(C, "tailNeedsUnfinished", {}, "tail goes only with unfinished: true (the tail is never landed)");
    if (brush.accumulate !== "max" && brush.accumulate !== "over") cancel(C, "brushNotRight", { accumulate: brush.accumulate }, "brush.accumulate is max or over");
    if (!(brush.hardness >= 0 && brush.hardness <= 1) || brush.color.some((c) => !(c >= 0 && c <= 1))) cancel(C, "brushNotRight", {}, "brush.hardness and each of brush.color are from 0 to 1");
    const pixel = brush.pixel === true, pixelSize = brush.pixel_size ?? null;
    if (pixelSize !== null && !(pixel && pixelSize > 0 && Number.isFinite(pixelSize))) cancel(C, "brushNotRight", { pixel_size: pixelSize }, "brush.pixel_size is a positive number of texels and goes only with pixel: true");
    // ① 哪张图、哪一列
    meshOf(C, r, guid);
    const row = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
    if (!row || !row.image) cancel(C, "semanticNotPainted", { guid, semantic }, `${guid} has no image for ${JSON.stringify(semantic)} (start painting first)`);
    const column = row.uv, image = row.image as Guid, have = pixelColumn(r, guid, column);
    if (have === null) cancel(C, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} of the row ${JSON.stringify(semantic)} is not there`);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    const painting = paintingOf(C, r, guid, semantic, image);
    const layer = args.layer === undefined ? topLayer(painting) : layerOf(C, painting, image, args.layer).id, locked = brush.erase !== true && alphaLocked(painting, layer);
    const reach = tail.length ? Float64Array.from([...tips, ...tail]) : tips, live = liveTips(reach), going = openStrokeOn(ctx, image, layer);
    if (!live.length && !going) return unfinished ? {} : { cells: 0 };   // 没有算数的笔尖，也没有要收的一笔
    const surface = finalSurface(ctx, guid, column);
    if (!surface || !surface.uv) cancel(C, "surfaceNotReadable", { guid }, `the surface of ${guid} can't be read`);
    const placed = (s: PaintFinalSurface, f: number): boolean => ringHasPlace(s.uv!, s.mesh.ringCorner, s.mesh.ringStart[f], s.mesh.ringStart[f + 1] - s.mesh.ringStart[f]);
    // ② 碰到的面里没有位置的 → 存着的面 → 铺
    const toLay = new Set<number>();
    let notStored = 0;
    for (const f of facesUnderTips(surface, reach, { pixel, pixelSize })) if (!placed(surface, f)) { const stored = surface.storedFace(f); if (stored < 0) notStored++; else toLay.add(stored); }
    if (notStored) comment({ code: "paintFacesNotStored", guid, count: notStored, why: `${C}: ${notStored} face(s) under the stroke have no place in column ${JSON.stringify(column)} and are not faces of the stored mesh, so they can't be laid out; they were not painted` });
    if (locked) skipUnplaced(comment, C, guid, layer, toLay);
    // ③ 新得到位置的面落到的格清成空白：在 layFaces 里。一笔记着自己铺过哪几张，攒着的笔迹缓冲不用从头算
    const lay = (): readonly number[] | null => layFaces(ctx, C, guid, column, toLay);
    let first: readonly number[] | null | undefined;   // 新开的一笔：先铺好，开了再告诉它
    if (toLay.size) { if (going) going.laying(lay); else first = lay(); }
    // ③ 画布长大（上面清过的时候已经长过；没铺的时候这一列也可能比画布大）。只问这一列占多大，不问「每一格归谁」：一笔当中要不要它由笔迹缓冲定（绘制返工工单第 4 刀）
    const now = toLay.size ? finalSurface(ctx, guid, column) : surface, extent = now && uvExtent(now);
    if (!extent || extent.width * extent.height > TEXEL_OWNERS_MAX_CELLS) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    growToUvMap(ctx, image, painting, extent);
    // ④ ⑤
    const stroke = openTipsStroke(ctx, C, { asset: guid, column, image, layer, pseudoLayer: painting.pseudoLayer(layer), canvas: () => painting.size()! }, { color: brush.color, hardness: brush.hardness, accumulate: brush.accumulate, erase: brush.erase === true, pixel, pixelSize });
    if (first !== undefined) { const placed = first; stroke.laying(() => placed); }
    const unreadable = (): never => cancel(C, "surfaceNotReadable", { guid }, `the surface of ${guid} can't be read`);
    if (!stroke.extend(tips, tail)) unreadable();
    if (unfinished) return {};   // 画到几个 texel 只在收笔那一条说：一笔当中图在显卡上，不为它每帧读回（绘制返工工单第 4 刀）
    const { cells, unpainted, stale } = stroke.finish(landPseudoLayer(ctx, image, layer)) ?? unreadable();
    // 铺过、最后没画到的 face：删掉 uv。记着的是行号，这一笔当中面增删过 = 不照它删、说一句（多留几张没画到的 uv，好过删到别的面的）
    if (stale) comment({ code: "paintLaidFacesUnknown", guid, why: `${C}: faces were added to or removed from ${guid} while the stroke was open, so the faces that got UVs for it can't be told apart any more; none lost their UVs, painted or not` });
    if (unpainted.length && !otherStrokesOn(ctx, layersAlong(ctx, guid, column), image, layer)) {
      const gone = ctx.call("auto_uv.delete_uvs", { asset: guid, uv_map: column, faces: Int32Array.from(unpainted) });
      if (!gone.done && !LAYOUT_DECLINED.has(String((gone.said as Dict).code))) throw new CommandCanceled(gone.said);
    }
    return { cells };
  },
});

/** 绘制系统的命令。 */
export const PAINT_COMMANDS = Object.freeze([ADD_IMAGE, DELETE_UV_MAP, STROKE] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof PAINT_COMMANDS> {} }
