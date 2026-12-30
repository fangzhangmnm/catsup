// src/systems/paint/arrive.ts —— face 到了另一个定义之后，画跟过去：paint.faces_arrived（绘制系统在 API 的登记处声明的那一条），和给用户态的两个读法。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 30 刀；设计 = 工单第四节「第 26–31 刀的设计」，做出来的样子 = 工单第三十四节）。
// user 12-13：「我们的目的就是让用户不用管理贴图和uv。面包是货架上长出来的，水是水龙头里面流出来的。面上面可以绘制是天经地义的。」
//
// 谁叫它：统筹的系统（部件引擎的 part.explode、selection-broadcasting 的 selection.create_parent / selection.duplicate）做完几何那一步、照 API 登记处的声明叫
//   （src/systems/api/faces-arrived.ts）。这一家不知道是合并、炸开还是分出来；它拿到的只有：从哪个定义、到哪个定义、到了之后是哪几张 face、原来那边还在不在。
//   这时属性的数已经照抄过去了：这几张 face 在 dest 的 UV map 里的 uv = 在 from 里的 uv（同名的列；dest 原来没有这一列 = 管几何的那一家加上了，声明照抄）。
//
// 做什么（全在 dest 里面，只有读像素伸到 from 的 image）：
//   ① 哪张 image 对着哪张：照语义的名字（image_mapping 的键）。from 的每一行带 image 的（语义 S、UV map U、image 甲）：
//        dest 的 S 那一行带着 image 乙、照的也是 U            → 甲的 texel 进乙。
//        dest 没有 S 那一行，或者有、照的是 U、还没有 image    → 新建一张 image 当乙（GUID 从 options.new_images 里取；这几张 face 在 U 上一张都没有位置 = 不建：尽量懒）。
//        dest 的 S 那一行照的是另一个 UV map                 → 这个语义的画不跟，说一句 paintNotCarried（这几张 face 在那个 UV map 上没有 uv；不替人换 UV map）。
//      dest 里照 U 画着、from 里没有对着的 image 的那几张（dest 才有的语义）：这几张 face 落到的 texel 清成空白。
//   ② 位置：每个 UV map 各做一次——记下 before（remapBefore）→ auto_uv.receive（只把到来的 chart 整格平移到空地上；dest 没有这个 UV map 的政策 = 把 from 的抄来，
//      所以新的定义里这几张从空的 atlas 排）→ remapTexels 带 from（第 28 刀：这几张 face 的 texel 住在另一张 image 里，逐字节抄；图层照 layer-pairing.ts 配）。
//      auto uv 说这个 UV map 不归它管（手动的、没有政策）= chart 不动：这一下新建的 image 照原位置抄（上面没有别的 texel 会被盖掉）；已经在的 image 不动、说一句。
//   ③ moved（这几张 face 在 from 里已经没有了 = 分出来）：from 的每个画着的 UV map 重排压紧、画布裁小（paint.repack；手动的 UV map 不排）。
//      user 12-13：「两边都各自重排一下」「重排本来就是包括压缩的」。
// 图层（user 12-13；规矩在 layer-pairing.ts）：照名字合；options.layers = "all_new" = 全部新建图层（马后炮那一格）。
//   配上了而混合模式、不透明度、剪贴蒙版不一样 = 命令照目的那一层的设置并；「做之前问一句」是用户态的事：菜单项先叫下面的 arrivalLayerDifferences。
// 新建的 image 的 GUID 由叫的人先铸好（命令里不铸）：要几张 = arrivalNewImages（上限；实际用几张看到来的 face 有没有位置），取的是 new_images 里头几个还不在这个文件里的
//   （炸开一次有好几份到来，各叫一次、给的是同一份 options）。不够 = 整条不做、说 needImageGuids。
// 不做的：两个定义的 texel density 不一样 = 各是各的（不缩放）；from、dest 有一个不是 mesh = 不归这一家，什么都不做。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { copyJson, type Json } from "../../document-model/undo/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import { defineCommand, type CommandMapOf } from "../api/registry.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { GEOMETRY, LAYOUT_DECLINED, call, cancel, isDict, paintingOf, pixelColumn, storedFacesWithPlace, type Dict } from "./reads.ts";
import { LAYER_PAIRING_HOWS, pairLayers, type LayerPairingHow } from "./layer-pairing.ts";
import { imagesOn, remapBefore, remapShiftsOf, remapTexels } from "./remap.ts";
import { COLOR_SETTINGS, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW, readImageMapping } from "./properties.ts";

const PAINTING_FORMAT = "ora";

/** from 的一行带 image 的语义到了 dest 会怎样：target = dest 里对着的那张 image；null = 要新建一张；"otherUvMap" = dest 的这个语义照的是另一个 UV map，画不跟。 */
export interface ArrivalPair { readonly semantic: string; readonly column: string; readonly source: Guid; readonly target: Guid | null | "otherUvMap" }
/** from 的画到了 dest 各对着谁（只读 image_mapping 的值）。dest = null：dest 还没建（分出来、新建的子物体）= 每一行都要新建。from、dest 有一个不是 mesh = 空。 */
export function arrivalPairs(r: AssetReader, from: Guid, dest: Guid | null): readonly ArrivalPair[] {
  const isMesh = (g: Guid): boolean => r.has(g) && geometryTypeName(r, g) === GEOMETRY;
  if (!isMesh(from) || (dest !== null && r.has(dest) && !isMesh(dest))) return [];
  const rowsOf = (g: Guid) => readImageMapping((r.find(g, []) as Dict | undefined)?.[IMAGE_MAPPING]);
  const there = dest !== null && r.has(dest) ? rowsOf(dest) : [];
  return rowsOf(from).filter((x) => x.image).map((x) => {
    const t = there.find((y) => y.name === x.name);
    return { semantic: x.name, column: x.uv, source: x.image as Guid, target: !t ? null : t.uv !== x.uv ? "otherUvMap" : ((t.image as Guid | null) ?? null) };
  });
}
/** 给用户态先解开用：from 的 face 到了 dest，搬画要用到的每一张 image（源那边跟着走的，加上 dest 画着的）。每张一次。dest 照它现在的样子读。 */
export function arrivalImages(r: AssetReader, from: Guid, dest: Guid): readonly Guid[] {
  const pairs = arrivalPairs(r, from, dest);
  if (!pairs.length && !(r.has(from) && r.has(dest) && geometryTypeName(r, from) === GEOMETRY && geometryTypeName(r, dest) === GEOMETRY)) return [];
  const there = readImageMapping((r.find(dest, []) as Dict | undefined)?.[IMAGE_MAPPING]).filter((x) => x.image).map((x) => x.image as Guid);
  return [...new Set([...pairs.filter((p) => p.target !== "otherUvMap").map((p) => p.source), ...there])];
}
/** 给用户态数 GUID：from 的 face 到了 dest，最多要新建几张 image（options.new_images 给这么多个就够；到来的 face 没有位置的那几张不建，多的不用）。 */
export function arrivalNewImages(r: AssetReader, from: Guid, dest: Guid | null): number {
  return arrivalPairs(r, from, dest).filter((p) => p.target === null).length;
}
/** 给用户态「做之前问一句」：from 的画并进 dest 现成的 image 时，照名字配上了而混合模式、不透明度或者剪贴蒙版不一样的图层的名字（照 dest 那一层的设置并）。
 *  有一张没摊开 = 那一对不算，所以问之前先把 arrivalImages 解开（解不开的命令自己会说 imageNotReady）。 */
export function arrivalLayerDifferences(r: AssetReader, from: Guid, dest: Guid): readonly string[] {
  const out: string[] = [];
  for (const p of arrivalPairs(r, from, dest)) {
    if (p.target === null || p.target === "otherUvMap") continue;
    const a = r.has(p.source) ? r.blob(p.source) : undefined, b = r.has(p.target) ? r.blob(p.target) : undefined;
    const la = a instanceof Painting ? a.tree() : null, lb = b instanceof Painting ? b.tree() : null;
    if (la && lb) for (const d of pairLayers(la, lb).differing) if (!out.includes(d.name)) out.push(d.name);
  }
  return out;
}

/** options 的样子：{ new_images?: GUID 的单子, layers?: "by_name" | "all_new" }。不对 = badArgs。 */
function optionsOf(C: string, o: Json | undefined): { readonly pool: readonly Guid[]; readonly layers: LayerPairingHow } {
  if (o === undefined) return { pool: [], layers: "by_name" };
  if (!isDict(o) || Object.keys(o).some((k) => k !== "new_images" && k !== "layers")) cancel(C, "badArgs", {}, "options is { new_images?, layers? }");
  const pool = o.new_images ?? [], layers = o.layers ?? "by_name";
  if (!Array.isArray(pool) || pool.some((g) => typeof g !== "string" || !g) || new Set(pool).size !== pool.length) cancel(C, "badArgs", {}, "options.new_images is a list of different guids");
  if (!(LAYER_PAIRING_HOWS as readonly unknown[]).includes(layers)) cancel(C, "badArgs", {}, `options.layers is one of ${LAYER_PAIRING_HOWS.join(", ")}`);
  return { pool: pool as readonly Guid[], layers: layers as LayerPairingHow };
}

const FACES_ARRIVED = defineCommand({
  name: "paint.faces_arrived",
  doc: "What the paint system declares for faces that arrived in another definition (called by the orchestrating commands: part.explode, part.join, selection.create_parent, selection.duplicate with dest_path, selection.explode; the faces' UVs were already copied as numbers): the paint follows. Images are matched by the name of the semantic (the key in image_mapping): the texels go into dest's image of the same semantic painted along the same UV map; where dest has none, a new image is made for it (guids from options.new_images, the first ones not in the file yet; too few = nothing is done, needImageGuids) unless none of the faces has UVs in that UV map; where dest paints that semantic along another UV map, that paint does not follow (paintNotCarried). Per UV map: auto_uv.receive moves only the arrived charts by whole texels to free places (the UV map's uv_policy entry comes along when dest has none), then the texels are copied byte for byte from the source image, layer to layer (layers matched by name; both sides one layer = merged; unmatched = a new layer on top; a matched pair with different blend mode or opacity is merged with dest's settings; options.layers all_new = every source layer becomes a new layer). On dest's images with no counterpart, the texels the arrived faces land on are cleared. A UV map auto uv does not manage (manual, no policy): charts stay; only images made here get the texels, in place. With moved (the faces are gone from the source): every painted UV map of the source is repacked tight and its images cropped (paint.repack). The source images are otherwise not changed. Either definition not a mesh = nothing is done. Returns { images: the new images, faces: how many stored faces got their texels }.",
  params: {
    from: { schema: { kind: "guid" }, doc: "The definition the faces came from." },
    dest: { schema: { kind: "guid" }, doc: "The definition they are in now." },
    faces: { schema: { kind: "list", of: { kind: "number" }, allowEmpty: true }, doc: "The faces in dest (element indices)." },
    moved: { schema: { kind: "boolean" }, doc: "true = the faces are gone from the source (separate); false = the source still has them (duplicate, explode)." },
    options: { schema: { kind: "json" }, optional: true, doc: "{ new_images?: guids for images that have to be made in dest; layers?: by_name (default) or all_new }." },
  },
  run(ctx, a, comment) {
    const C = "paint.faces_arrived", r = ctx.reader, from = a.from, dest = a.dest, opts = optionsOf(C, a.options);
    const none = { images: [] as Guid[], faces: 0 };
    if (from === dest || !a.faces.length) return none;
    const isMesh = (g: Guid): boolean => r.has(g) && geometryTypeName(r, g) === GEOMETRY;
    if (!isMesh(from) || !isMesh(dest)) return none;
    const pairs = arrivalPairs(r, from, dest), arrived = new Set(a.faces);
    for (const p of pairs) if (p.target === "otherUvMap") comment({ code: "paintNotCarried", semantic: p.semantic, column: p.column, reason: "otherUvMap", why: `${C}: ${dest} paints ${JSON.stringify(p.semantic)} along another UV map than ${JSON.stringify(p.column)}; that paint did not follow the faces` });
    // 要过一遍的 UV map：from 画着的，加 dest 画着的（dest 才有的语义：到来的 face 落到的 texel 要清）
    const destRows = readImageMapping((r.find(dest, []) as Dict | undefined)?.[IMAGE_MAPPING]).filter((x) => x.image);
    const columns = [...new Set([...pairs.filter((p) => p.target !== "otherUvMap").map((p) => p.column), ...destRows.map((x) => x.uv)])];
    const need = pairs.filter((p) => p.target === null).length, made: Guid[] = [];
    let pool = opts.pool.filter((g) => !r.has(g)), carried = 0, matched = 0, created = 0, differing = 0;
    for (const column of columns) {
      const here = pairs.filter((p) => p.column === column && p.target !== "otherUvMap");
      const have = pixelColumn(r, dest, column);
      if (have !== "ok") { if (here.length) comment({ code: "paintNotCarried", column, reason: have === null ? "uvMapNotThere" : "uvMapNotPixels", why: `${C}: UV map ${JSON.stringify(column)} of ${dest} is not there or is not in px; the paint along it did not follow the faces` }); continue; }
      const placed = [...storedFacesWithPlace(ctx, dest, column)].filter((f) => arrived.has(f)).sort((x, y) => x - y);
      if (!placed.length) continue;   // 到来的 face 在这个 UV map 上没有位置：没有画可跟，也不为它建 image（尽量懒）
      // 对着的 image：没有的新建
      const sourceOf = new Map<Guid, Guid>(), fresh: Guid[] = [];
      for (const p of here) {
        const sourcePainting = paintingOf(C, r, from, p.semantic, p.source);   // 源那张读不了、没摊开 = 整条不做（不静默丢画）
        let target = p.target as Guid | null;
        if (target === null) {
          const image = pool[0];
          if (image === undefined) cancel(C, "needImageGuids", { count: need }, `${dest} needs a new image for ${JSON.stringify(p.semantic)}; give options.new_images (up to ${need} are needed)`);
          pool = pool.slice(1);
          call(ctx, "document.asset.add", { asset: image, type: IMAGE_ASSET_TYPE, properties: { name: { value: p.semantic }, [COLOR_SETTINGS]: copyJson(r.find(p.source, [COLOR_SETTINGS]) as Json, `${C}: color_settings`) } });
          const bg = sourcePainting.background()!;   // 新建的那一张的背景 = 抄源那一张的（第 61 刀；源没有颜色 = 不给，新的那一张也没有背景）
          call(ctx, "document.asset.create_blob", { asset: image, format: PAINTING_FORMAT, spec: { width: 1, height: 1, ...(bg.color !== null ? { background: { color: bg.color, visible: bg.visible } } : {}) } });
          const whole = (r.find(dest, []) as Dict | undefined)?.[IMAGE_MAPPING], row = isDict(whole) && isDict(whole[IMAGE_MAPPING_ITEMS]) ? (whole[IMAGE_MAPPING_ITEMS] as Dict)[p.semantic] : undefined;
          const line: Json = { ...(isDict(row) ? (copyJson(row as Json, `${C}: row`) as { readonly [k: string]: Json }) : {}), [MAPPING_ROW.image]: { own: image }, [MAPPING_ROW.uv]: column };
          if (whole === undefined) call(ctx, "document.asset.set_property_values", { asset: dest, at: [], ids: [IMAGE_MAPPING], values: [{ [IMAGE_MAPPING_ITEMS]: { [p.semantic]: line } }] });
          else call(ctx, "document.asset.set_property_values", { asset: dest, at: [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS], ids: [p.semantic], values: [line] });
          target = image; fresh.push(image); made.push(image);
        }
        sourceOf.set(target, p.source);
      }
      let images = imagesOn(r, dest, column);
      for (const image of images) paintingOf(C, r, dest, "", image);
      const set = new Set(placed), before = remapBefore(ctx, dest, column, set, "whole_texels");
      const received = ctx.call("auto_uv.receive", { asset: dest, uv_map: column, faces: Int32Array.from(placed), from });
      if (!received.done) {
        const code = String((received.said as Dict).code);
        if (!LAYOUT_DECLINED.has(code)) throw new CommandCanceled(received.said);
        // auto uv 不管这个 UV map：chart 留在抄过来的位置。已经在的 image 上那些位置可能画着别的 face 的东西，不盖；这一下新建的照原位置抄
        if (images.some((g) => !fresh.includes(g))) comment({ code: "paintNotCarried", column, reason: code, why: `${C}: auto uv does not manage UV map ${JSON.stringify(column)} of ${dest}, so the arrived charts were not moved to free places; the images already painted along it were left as they are` });
        images = fresh;
        if (!images.length) continue;
      }
      const out = remapTexels(ctx, C, dest, before, column, set, images, received.done ? remapShiftsOf(received.out as Dict) : { shifts: new Map() }, { faces: set, images: sourceOf, layers: opts.layers, fresh: new Set(fresh) });
      carried += out.copied;
      for (const l of out.layers ?? []) { matched += l.matched; created += l.created; differing += l.differing.length; }
    }
    if (carried) comment({ code: "paintCarried", faces: carried, matched, created, differing, why: `${C}: the paint of ${carried} face(s) followed them into ${dest} (${matched} layer(s) merged by name, ${created} new, ${differing} merged with different settings)` });
    // 分出来：原来那个定义重排压紧（手动的 UV map 不排）
    if (a.moved) for (const column of [...new Set(readImageMapping((r.find(from, []) as Dict | undefined)?.[IMAGE_MAPPING]).filter((x) => x.image).map((x) => x.uv))]) {
      if (pixelColumn(r, from, column) !== "ok") continue;
      const packed = ctx.call("paint.repack", { asset: from, uv_map: column });
      if (!packed.done && !LAYOUT_DECLINED.has(String((packed.said as Dict).code))) throw new CommandCanceled(packed.said);
    }
    return { images: made, faces: carried };
  },
});

/** face 到了另一个定义之后画跟过去的那一条命令。 */
export const ARRIVE_COMMANDS = Object.freeze([FACES_ARRIVED] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof ARRIVE_COMMANDS> {} }
