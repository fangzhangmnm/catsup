// src/systems/paint/commands.ts —— 绘制系统的两条命令：开始画（paint.add_image）、一笔（paint.stroke）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 11 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第二、五、六节，
//   加第 7 刀结论页「和提案不一样、开工前要知道的」五条）。
// 系统层的命令：拿到的是读的入口（元婴的三样、这份文档的派生数据）和「叫一条已登记的命令」。写只经文件模型 API 和 auto uv 的命令：
//   document.asset.add / addAttribute / setPropertyValues / createBlob / editBlob、auto_uv.unwrap_pack。不碰浏览器、不 import 用户态、不拿元婴的写入口、不 import 画画内核。
//
// 这一家知道：image_mapping 的一行（哪个语义 → 哪张图、照哪一列）；带图的行指着的列的数是那张图的像素坐标；一笔 = 笔尖在空间里的单子；
//   每一格吃多少之后怎么变成画的包装收的那两种 edit（落一张薄层、画布长大）。
// 这一家不知道：face 的位置怎么来、什么时候铺、照什么设置铺（auto uv；它下面是 UV 系统。绘制工单第 26 刀，2026-12-13：这里只说「这些 face 要位置」）、修改器、材质、相机和屏幕、画画内核、显示。
//
// 读两样派生数据，从命令的上下文里拿（ctx.derivedData；2026-12-10 晚改的——这一刀头一版把「命令的上下文里还没放派生数据」读成了「命令不许读」，
//   绕成总接线每份文档递一份读法；user 12-10：命令和系统里不是命令的函数都可以读元婴和派生数据）：
//   · 每一格归谁（src/derived-data/texel-owners）：这个定义的这一列的那一份。
//   · 最后那一份的表面：照最后那一份切的三角形（和显示画的是同一份）、最后那一份的角上这一列、最后那一份的面 → 存着的哪张面
//     （= derived attributes 的来历，和 derived query「最后那一份上的落点」同一个读法）。
//
// paint.stroke 的五步（提案第〇节）：
//   ① 读 image_mapping 的那一行 → 哪张图、哪一列。行断了（图不在、列不在）、图还收着 = 不做，说一句，不替人重连。
//   ② 笔尖碰到的面里没有位置的（问小库 place-on-canvas，照最后那一份上自己的一圈判）→ 回到存着的面 → 叫 auto_uv.unwrap_pack：这几张 face 要位置（设置是 auto uv 的事）。
//      auto uv 说这个 UV map 不归它铺（手动的、没有指派……）= 这几张不铺、转述一句，有位置的面照画。回不到存着的面（来历是 −1：这张面是从存着的表算出来的、存着的表里没有它）= 不铺、说一句。
//   ③ 比铺之前和之后：新得到位置的面落到的格清成空白（那块地方上可能留着已经删掉的面的像素）——照这个 UV map 画的每张图都清（第 16 刀起，搬 texel 的那个函数 ./remap.ts）；
//      这一列占着的范围比画布大 = 画布长大（只往大长）。
//   ④ 读「每一格归谁」；只取笔尖附近的格（每颗笔尖 × 它碰到的三角形，在画布上围出的方框，裁到这张面自己的那块多边形里）；每一格的取样点在每个主人面上的空间位置 × 笔尖 → 每一格吃多少（小库 tip-coverage）。
//   ⑤ 涨了的 texel 一条 document.asset.edit_blob 交给画的包装（一笔的一段；绘制工单第 82 刀，2026-12-15：edit 是纯 JSON，texel 和 coverage 走并行的 buffers，
//      不照块分、不摊成矩形；只交总数比已经攒的大的 texel）。
// 一笔落在点了名的那个图层（绘制工单第 32 刀，2026-12-14，Claude Fable 5.2；./layers.ts）：layer 不给 = 最上面的一个图层。
// 同一步里的几条 paint.stroke 续成一笔（绘制工单第 23 刀，2026-12-12，Claude Fable 5.2）：同一张图、同一个图层、同一支笔（brush 的每一格都一样）的几条，
//   结果和把它们的笔尖接成一串、一条命令画的一样（半透明的笔来回涂同一处，一笔之内不变深）。开着的一笔由画的包装拿着，这一步收口时落进图层；
//   这里只做两件：④ 算之前先向画的包装读这些 texel 已经攒了多少（strokeCoverageAt），当小库的 from；交回去的是到现在为止的总数。
//   新得到位置的面落到的 texel 清成空白 = 只有清的 warp（第 16 刀的 remapTexels），画的包装不为它封上开着的一笔。
// 一笔之内一格有几个主人（mirror 的两半共用一格）= 小库对每个主人各算一次、取吃得多的。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { TIP_STRIDE, tipCoverage, type CoverageCells } from "../../utilities/tip-coverage/index.ts";
import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import { defineCommand, type ApiCommandMap, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import type { Painting } from "../../paint-blob/painting.ts";
import { imagesOn, remapBefore, remapTexels } from "./remap.ts";
import { NEW_IMAGE_BACKGROUND, layerOf, topLayer } from "./layers.ts";
import { LAYOUT_DECLINED, PIXEL_UNIT, call, cancel, finalSurface, isDict, meshOf, paintingOf, pixelColumn, texelOwners, uvInTriangle, type Dict, type PaintFinalSurface } from "./reads.ts";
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
      call(ctx, "document.asset.add_attribute", { asset: guid, domain: "corner", spec: { name: column, type: "float_with_unit", unit: PIXEL_UNIT, tuple_size: 2, inheritance: { merge: "first", grown: "nan", differ: "quiet", interpolation: "linear" } } });
      made = true;
    }
    // 铺：方法和密度递给 auto uv（它记着）。它说这个 UV map 不归它铺 = 转述，图照建
    const method = args.method ?? (made ? NEW_COLUMN_METHOD : undefined), others = made ? [] : imagesOn(r, guid, column);
    const before = others.length ? remapBefore(ctx, guid, column) : null;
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

// ───── 一笔

/** distance2ToTriangle 上一次的最近点 = a + v·(b − a) + w·(c − a)。 */
let nearV = 0, nearW = 0;
/** 点 p 到三角形 abc 上最近的一点有多远的平方（Ericson, Real-Time Collision Detection 5.1.5）。 */
function distance2ToTriangle(px: number, py: number, pz: number, P: Float64Array, a: number, b: number, c: number): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx: number, qy: number, qz: number;
  const at = (v: number, w: number): void => { nearV = v; nearW = w; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; };
  at(0, 0);
  if (!(d1 <= 0 && d2 <= 0)) {
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) at(1, 0);
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) at(d1 / (d1 - d3), 0);
      else {
        const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) at(0, 1);
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) at(0, d2 / (d2 - d6));
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); at(1 - w, w); }
            else { const den = 1 / (va + vb + vc); at(vb * den, vc * den); }
          }
        }
      }
    }
  }
  const dx = px - qx!, dy = py - qy!, dz = pz - qz!;
  return dx * dx + dy * dy + dz * dz;
}

/** 算数的笔尖：球心、半径都是有限的数，半径和浓度是正的（小库的定义里别的笔尖不吃任何格）。 */
function liveTips(tips: Float64Array): number[] {
  const out: number[] = [];
  for (let i = 0; i + TIP_STRIDE <= tips.length; i += TIP_STRIDE) if (Number.isFinite(tips[i]) && Number.isFinite(tips[i + 1]) && Number.isFinite(tips[i + 2]) && tips[i + 3] > 0 && Number.isFinite(tips[i + 3]) && tips[i + 4] > 0) out.push(i);
  return out;
}

/** 笔尖碰到的面（最后那一份的面的行号 → 碰到它的「笔尖、三角形」一对一对）。碰到 = 笔尖的球心到三角形最近的一点不到半径。 */
function touchedFaces(mesh: DerivedTriMesh, tips: Float64Array, live: readonly number[]): Map<number, number[]> {
  const out = new Map<number, number[]>(), P = mesh.position;
  // 全部笔尖的外框：先筛掉离得远的面
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const i of live) { const r = tips[i + 3]; x0 = Math.min(x0, tips[i] - r); y0 = Math.min(y0, tips[i + 1] - r); z0 = Math.min(z0, tips[i + 2] - r); x1 = Math.max(x1, tips[i] + r); y1 = Math.max(y1, tips[i + 1] + r); z1 = Math.max(z1, tips[i + 2] + r); }
  for (let f = 0; f < mesh.faceRows; f++) {
    const s = mesh.ringStart[f], e = mesh.ringStart[f + 1];
    if (e - s < 3 || mesh.triCount[f] === 0) continue;
    let fx0 = Infinity, fy0 = Infinity, fz0 = Infinity, fx1 = -Infinity, fy1 = -Infinity, fz1 = -Infinity;
    for (let j = s; j < e; j++) { const p = 3 * mesh.ringPoint[j]; fx0 = Math.min(fx0, P[p]); fy0 = Math.min(fy0, P[p + 1]); fz0 = Math.min(fz0, P[p + 2]); fx1 = Math.max(fx1, P[p]); fy1 = Math.max(fy1, P[p + 1]); fz1 = Math.max(fz1, P[p + 2]); }
    if (fx0 > x1 || fx1 < x0 || fy0 > y1 || fy1 < y0 || fz0 > z1 || fz1 < z0) continue;
    let pairs: number[] | undefined;
    for (let k = mesh.triStart[f], ke = k + mesh.triCount[f]; k < ke; k++) {
      const a = 3 * mesh.ringPoint[s + mesh.tri[3 * k]], b = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 1]], c = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 2]];
      for (const i of live) {
        const r = tips[i + 3];
        if (distance2ToTriangle(tips[i], tips[i + 1], tips[i + 2], P, a, b, c) < r * r) (pairs ??= []).push(i, k);
      }
    }
    if (pairs) out.set(f, pairs);
  }
  return out;
}

/** 像素笔（第 86 刀，user 2026-12-15：看到的和写的要对得上）：笔尖落在哪一格，那一格一定画上。
 *  一格画不画看的是它的取样点在不在笔尖里；1 个 texel 的笔半径是半格，落在一格的角附近时够不着这一格的取样点，什么都画不上。
 *  这里把这种笔尖挪到它落着的那一格的取样点上；够得着的不动，所以 2 个 texel 以上的笔不受影响。一颗一颗各算各的：一笔拆成几条命令和放在一条里一样。
 *  落在哪一格 = 离笔尖最近的三角形上最近的那一点的 uv（uvInTriangle）往下取整，和画面上取的是同一格。没有要挪的 = 原样交回。 */
function tipsOnTexels(tips: Float64Array, touched: ReadonlyMap<number, readonly number[]>, surface: PaintFinalSurface, owners: TexelOwnersOf, polygonOf: ReadonlyMap<number, number>): Float64Array {
  const { mesh } = surface, uv = surface.uv!, P = mesh.position, near = new Map<number, { d: number; f: number; u: number; v: number }>();
  for (const [f, pairs] of touched) {
    if (!polygonOf.has(f)) continue;
    const s = mesh.ringStart[f];
    for (let q = 0; q < pairs.length; q += 2) {
      const i = pairs[q], k = pairs[q + 1], j0 = s + mesh.tri[3 * k], j1 = s + mesh.tri[3 * k + 1], j2 = s + mesh.tri[3 * k + 2];
      const d = distance2ToTriangle(tips[i], tips[i + 1], tips[i + 2], P, 3 * mesh.ringPoint[j0], 3 * mesh.ringPoint[j1], 3 * mesh.ringPoint[j2]), had = near.get(i);
      if (had && had.d <= d) continue;
      const at = uvInTriangle(uv, mesh.ringCorner[j0], mesh.ringCorner[j1], mesh.ringCorner[j2], nearV, nearW);
      if (at) near.set(i, { d, f, u: at[0], v: at[1] });
    }
  }
  let out = tips;
  for (const [i, n] of near) {
    const x = Math.floor(n.u), y = Math.floor(n.v);
    if (x < 0 || y < 0 || x >= owners.width || y >= owners.height || owners.owner[y * owners.width + x] !== polygonOf.get(n.f)) continue;   // 这一格归别的面
    const at = owners.samplePoint(x, y), p = at && owners.positionOn(n.f, at[0], at[1]);
    if (!p || hypot(p[0] - tips[i], p[1] - tips[i + 1], p[2] - tips[i + 2]) < tips[i + 3] * 0.9999) continue;   // 够得着（留一点余地：小库里用 32 位小数比）
    if (out === tips) out = tips.slice();
    out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
  }
  return out;
}

/** 一颗笔尖在一个三角形上，在画布上最多够得着的方框（格；[x0, y0, x1, y1]，含两头）。三角形在画布上没有面积 = null。
 *  三角形所在的平面上，空间里的位置 → 画布上的位置是一个仿射的对应；球和平面相交的那个圆盘（半径不超过笔尖的半径）在画布上落在
 *  「球心投到平面上的那一点在画布上的位置 ± 半径 × 这个对应每一行的长度」这个方框里。再往外放一格。 */
function reachOnCanvas(mesh: DerivedTriMesh, uv: ArrayLike<number>, f: number, k: number, cx: number, cy: number, cz: number, radius: number): [number, number, number, number] | null {
  const s = mesh.ringStart[f], P = mesh.position;
  const j0 = s + mesh.tri[3 * k], j1 = s + mesh.tri[3 * k + 1], j2 = s + mesh.tri[3 * k + 2];
  const a = 3 * mesh.ringPoint[j0], b = 3 * mesh.ringPoint[j1], c = 3 * mesh.ringPoint[j2];
  const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
  const u0 = uv[2 * mesh.ringCorner[j0]], v0 = uv[2 * mesh.ringCorner[j0] + 1], du1 = uv[2 * mesh.ringCorner[j1]] - u0, dv1 = uv[2 * mesh.ringCorner[j1] + 1] - v0, du2 = uv[2 * mesh.ringCorner[j2]] - u0, dv2 = uv[2 * mesh.ringCorner[j2] + 1] - v0;
  // 平面上的一点 = a + s·e1 + t·e2；(s, t) = G⁻¹ · (e1·d, e2·d)，d = 这一点 − a
  const g11 = e1x * e1x + e1y * e1y + e1z * e1z, g12 = e1x * e2x + e1y * e2y + e1z * e2z, g22 = e2x * e2x + e2y * e2y + e2z * e2z, det = g11 * g22 - g12 * g12;
  if (!(det > 0) || !Number.isFinite(u0 + v0 + du1 + dv1 + du2 + dv2)) return null;
  // s 对 d 的那一行 = (g22·e1 − g12·e2) / det，t 的那一行 = (g11·e2 − g12·e1) / det
  const sx = (g22 * e1x - g12 * e2x) / det, sy = (g22 * e1y - g12 * e2y) / det, sz = (g22 * e1z - g12 * e2z) / det;
  const tx = (g11 * e2x - g12 * e1x) / det, ty = (g11 * e2y - g12 * e1y) / det, tz = (g11 * e2z - g12 * e1z) / det;
  // 画布上的位置对 d 的两行
  const ux = du1 * sx + du2 * tx, uy = du1 * sy + du2 * ty, uz = du1 * sz + du2 * tz, vx = dv1 * sx + dv2 * tx, vy = dv1 * sy + dv2 * ty, vz = dv1 * sz + dv2 * tz;
  const dx = cx - P[a], dy = cy - P[a + 1], dz = cz - P[a + 2];
  const cu = u0 + ux * dx + uy * dy + uz * dz, cv = v0 + vx * dx + vy * dy + vz * dz;
  const ru = radius * Math.sqrt(ux * ux + uy * uy + uz * uz), rv = radius * Math.sqrt(vx * vx + vy * vy + vz * vz);
  return [Math.floor(cu - ru) - 1, Math.floor(cv - rv) - 1, Math.floor(cu + ru) + 1, Math.floor(cv + rv) + 1];
}


/** 第 p 块多边形自己的 texel 里，落在这些方框（x0、y0、x1、y1 四个一组，含两头）里的，每个交一次（绘制工单第 59 刀）。
 *  方框有整支笔那么大，一张 face 一个 chart 时里面绝大部分是别的 face 的 texel，所以先裁到这块多边形占着的范围；
 *  几个方框叠在一起的地方只扫一遍：先在一张和它们的外框一样大的标记上并起来。（不拿外框当方框用：一条斜的长线在一张大 face 上，外框里绝大部分是空的。） */
function texelsNear(owners: TexelOwnersOf, p: number, boxes: readonly number[], each: (x: number, y: number) => void): void {
  const P = owners.polygons[p], W = owners.width;
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let k = 0; k < P.length; k += 2) { u0 = Math.min(u0, P[k]); u1 = Math.max(u1, P[k]); v0 = Math.min(v0, P[k + 1]); v1 = Math.max(v1, P[k + 1]); }
  const cx0 = Math.max(0, Math.floor(u0)), cy0 = Math.max(0, Math.floor(v0)), cx1 = Math.min(W, Math.ceil(u1)) - 1, cy1 = Math.min(owners.height, Math.ceil(v1)) - 1;
  const clipped: number[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < boxes.length; i += 4) {
    const ax = Math.max(cx0, boxes[i]), ay = Math.max(cy0, boxes[i + 1]), bx = Math.min(cx1, boxes[i + 2]), by = Math.min(cy1, boxes[i + 3]);
    if (ax > bx || ay > by) continue;
    clipped.push(ax, ay, bx, by);
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
  }
  if (!clipped.length) return;
  const w = x1 - x0 + 1, marked = new Uint8Array(w * (y1 - y0 + 1));
  for (let i = 0; i < clipped.length; i += 4) for (let y = clipped[i + 1]; y <= clipped[i + 3]; y++) marked.fill(1, (y - y0) * w + clipped[i] - x0, (y - y0) * w + clipped[i + 2] - x0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (marked[(y - y0) * w + x - x0] && owners.owner[y * W + x] === p) each(x, y);
}

/** 一笔的一段：把一批 texel（每个的 coverage）一条 edit_blob 交给画的包装的 land（绘制工单第 82 刀：texel 和 coverage 走 buffers，类型化数组，不分块）。
 *  cells = 一个 texel 两个数（列、行）；amount 照 cells 的先后，是这一笔到现在为止的总数；pen 一样的续成一笔。
 *  had = 这些 texel 上开着的这一笔已经攒了多少（照 cells 的先后；不给 = 都当 0）：只交总数比它大的 texel——别的 texel 画的包装那边留大的，交了也不变。
 *  落下去四舍五入是 0 的也要交（下一段接着攒的时候要读到它）。
 *  交回 = 落下去看得见的 texel 有几个（每通道 8 位，四舍五入之后不是 0；数的是全部碰到的，不只是这一段涨了的）。 */
export function land(ctx: CommandContext, image: Guid, cells: Int32Array, amount: Float32Array, how: { readonly layer: number; readonly color: readonly number[]; readonly erase: boolean; readonly pen: string }, had?: Float32Array): number {
  const n = amount.length, texels = new Int32Array(2 * n), coverage = new Float32Array(n);
  let landed = 0, m = 0;
  for (let i = 0; i < n; i++) {
    const a = amount[i];
    if (!(a > 0)) continue;
    const c = a < 1 ? a : 1;
    if (Math.round(c * 255) > 0) landed++;
    if (had && !(c > had[i])) continue;
    texels[2 * m] = cells[2 * i]; texels[2 * m + 1] = cells[2 * i + 1]; coverage[m] = c; m++;
  }
  if (m) call(ctx, "document.asset.edit_blob", {
    asset: image, edit: { op: "land", layer: how.layer, color: [how.color[0], how.color[1], how.color[2]], erase: how.erase, pen: how.pen },
    buffers: { texels: m === n ? texels : texels.subarray(0, 2 * m), coverage: m === n ? coverage : coverage.subarray(0, m) },
  });
  return landed;
}

/** 这几张存着的面要位置（叫 auto uv 铺），新得到位置的面落到的 texel 在照这个 UV map 画的每张图上清成空白、画布长到够大（搬 texel 的那个函数；这几张面 before 里没有位置，所以只有「清」）。
 *  auto uv 说这个 UV map 不归它铺 = 不铺，交回 false（它说的那一句已经算进这一条说的话里，APIRegistry）。paint.stroke、paint.fill 共用（2026-12-15 第 65 刀从 paint.stroke 里提出来的）。 */
export function layFaces(ctx: CommandContext, cmd: string, guid: Guid, column: string, faces: Iterable<number>): boolean {
  const before = remapBefore(ctx, guid, column);
  const laid = ctx.call("auto_uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from([...faces].sort((a, b) => a - b)) });
  if (!laid.done) {
    if (!LAYOUT_DECLINED.has(String((laid.said as Dict).code))) throw new CommandCanceled(laid.said);
    return false;
  }
  const fresh = new Set(((laid.out as { readonly placed?: readonly number[] } | undefined)?.placed) ?? []);
  if (fresh.size) remapTexels(ctx, cmd, guid, before, column, fresh, imagesOn(ctx.reader, guid, column), "nearest");
  return true;
}
/** 这一列占着的范围比画布大 = 画布长大（只往大长）。 */
export function growToUvMap(ctx: CommandContext, image: Guid, painting: Painting, owners: { readonly width: number; readonly height: number }): void {
  const now = painting.size()!, width = Math.max(now.width, owners.width), height = Math.max(now.height, owners.height);
  if (width !== now.width || height !== now.height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width, height } });
}

const STROKE = defineCommand({
  name: "paint.stroke",
  doc: "One stroke: the tips (spheres in the definition's own space) leave paint on the image of one entry of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. Faces the tips touch that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. Several paint.stroke in one step on the same image, in the same layer, with the same brush continue one stroke: the result is the same as one paint.stroke with their tips joined in order (going over the same place again within the step does not build up beyond what accumulate says); the stroke lands in the image when the step ends, or when a paint.stroke with another brush or another layer comes. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, or the image is not unfolded yet. Returns { cells: how many texels got paint }.",
  params: {
    asset: P_GUID,
    semantic: P_SEMANTIC,
    layer: { schema: { kind: "number" }, optional: true, doc: "The layer of the image the stroke lands in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer." },
    tips: { schema: { kind: "numbers" }, doc: `The tips in order, ${TIP_STRIDE} numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1).` },
    brush: { schema: { kind: "record", fields: {
      color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, doc: "sRGB, each from 0 to 1." },
      hardness: { schema: { kind: "number" }, doc: "0 to 1: how much of the radius is the hard core." },
      accumulate: { schema: { kind: "string" }, doc: "Within the stroke: max (each texel keeps the most any tip gave it) or over (tips build up one over another)." },
      erase: { schema: { kind: "boolean" }, optional: true, doc: "Eraser." },
      pixel: { schema: { kind: "boolean" }, optional: true, doc: "Pixel pen: a texel is either fully inside a tip or not at all; the texel a tip sits on is always inside." },
    } }, doc: "The brush." },
  },
  run(ctx, args, comment) {
    const C = "paint.stroke", r = ctx.reader, guid = args.asset, semantic = args.semantic ?? COLOR_SEMANTIC;
    const tips = args.tips instanceof Float64Array ? args.tips : Float64Array.from(args.tips);
    const brush = args.brush;
    if (tips.length % TIP_STRIDE !== 0) cancel(C, "tipsNotRight", { count: tips.length }, `tips is ${TIP_STRIDE} numbers per tip`);
    if (brush.accumulate !== "max" && brush.accumulate !== "over") cancel(C, "brushNotRight", { accumulate: brush.accumulate }, "brush.accumulate is max or over");
    if (!(brush.hardness >= 0 && brush.hardness <= 1) || brush.color.some((c) => !(c >= 0 && c <= 1))) cancel(C, "brushNotRight", {}, "brush.hardness and each of brush.color are from 0 to 1");
    // ① 哪张图、哪一列
    meshOf(C, r, guid);
    const row = readImageMapping((r.find(guid, []) as Dict | undefined)?.[IMAGE_MAPPING]).find((x) => x.name === semantic);
    if (!row || !row.image) cancel(C, "semanticNotPainted", { guid, semantic }, `${guid} has no image for ${JSON.stringify(semantic)} (start painting first)`);
    const column = row.uv, image = row.image as Guid, have = pixelColumn(r, guid, column);
    if (have === null) cancel(C, "uvColumnNotFound", { guid, column }, `corner column ${JSON.stringify(column)} of the row ${JSON.stringify(semantic)} is not there`);
    if (have === "notPixels") cancel(C, "uvColumnNotPixels", { guid, column }, `corner column ${JSON.stringify(column)} is not two decimal numbers per corner in ${PIXEL_UNIT}`);
    const painting = paintingOf(C, r, guid, semantic, image);
    const layer = args.layer === undefined ? topLayer(painting) : layerOf(C, painting, image, args.layer).id;
    const live = liveTips(tips);
    if (!live.length) return { cells: 0 };
    let surface = finalSurface(ctx, guid, column);
    if (!surface || !surface.uv) cancel(C, "surfaceNotReadable", { guid }, `the surface of ${guid} can't be read`);
    let touched = touchedFaces(surface.mesh, tips, live);
    const placed = (s: PaintFinalSurface, f: number): boolean => ringHasPlace(s.uv!, s.mesh.ringCorner, s.mesh.ringStart[f], s.mesh.ringStart[f + 1] - s.mesh.ringStart[f]);
    // ② 碰到的面里没有位置的 → 存着的面 → 铺
    const toLay = new Set<number>();
    let notStored = 0;
    for (const f of touched.keys()) if (!placed(surface, f)) { const stored = surface.storedFace(f); if (stored < 0) notStored++; else toLay.add(stored); }
    if (notStored) comment({ code: "paintFacesNotStored", guid, count: notStored, why: `${C}: ${notStored} face(s) under the stroke have no place in column ${JSON.stringify(column)} and are not faces of the stored mesh, so they can't be laid out; they were not painted` });
    if (toLay.size) {
      // ③ 新得到位置的面落到的格清成空白：在 layFaces 里
      if (layFaces(ctx, C, guid, column, toLay)) {
        surface = finalSurface(ctx, guid, column);
        if (!surface || !surface.uv) cancel(C, "surfaceNotReadable", { guid }, `the surface of ${guid} can't be read`);
        touched = touchedFaces(surface.mesh, tips, live);
      }
    }
    const owners = texelOwners(ctx, guid, column);
    if (!owners) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    // ③ 画布长大（上面清过的时候已经长过；没铺的时候这一列也可能比画布大）
    growToUvMap(ctx, image, painting, owners);
    const polygonOf = new Map<number, number>();   // 最后那一份的面 → 它的那一块多边形
    owners.polygonFaces.forEach((faces, p) => { for (const f of faces) polygonOf.set(f, p); });
    // ④ 笔尖附近的格：每一格的取样点在每个主人面上的空间位置（先归拢到多边形再扫，见 texelsNear）
    const boxesOf = new Map<number, number[]>();   // 多边形 → 一个一个方框（x0、y0、x1、y1 四个一组）
    for (const [f, pairs] of touched) {
      const p = polygonOf.get(f);
      if (p === undefined) continue;   // 没有位置的面（没铺成的、回不到存着的面的）
      let boxes = boxesOf.get(p);
      if (!boxes) boxesOf.set(p, boxes = []);
      for (let q = 0; q < pairs.length; q += 2) {
        const i = pairs[q], box = reachOnCanvas(surface.mesh, surface.uv!, f, pairs[q + 1], tips[i], tips[i + 1], tips[i + 2], tips[i + 3]);
        if (box) boxes.push(...box);
      }
    }
    const cell: number[] = [], position: number[] = [], unique: number[] = [];   // unique = 每个 texel 一次，照第一次出现的先后（小库交回的就是这个先后）
    for (const [p, boxes] of boxesOf) texelsNear(owners, p, boxes, (x, y) => {
      const at = owners.samplePoint(x, y);
      if (!at) return;
      let any = false;
      for (const face of owners.polygonFaces[p]) {
        const where = owners.positionOn(face, at[0], at[1]);
        if (where) { cell.push(x, y); position.push(where[0], where[1], where[2]); any = true; }
      }
      if (any) unique.push(x, y);
    });
    if (!cell.length) return { cells: 0 };
    const cells: CoverageCells = { count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) };
    // 接着攒（绘制工单第 23 刀）：这一步里同一支笔在这张图上已经开着一笔 = 这些 texel 已经攒了多少先读出来，小库从它接着算。
    //   算出来的是这一笔到现在为止的总数，和把前后几条 paint.stroke 的笔尖放在一条里算一位不差（小库的 from）。同一支笔 = brush 的每一格都一样。
    const erase = brush.erase === true, pixel = brush.pixel === true, pen = JSON.stringify([brush.color[0], brush.color[1], brush.color[2], brush.hardness, brush.accumulate, erase, pixel]);
    const had = painting.strokeCoverageAt(pen, layer, unique), amount = tipCoverage(cells, pixel ? tipsOnTexels(tips, touched, surface, owners, polygonOf) : tips, { hardness: brush.hardness, accumulate: brush.accumulate, pixel }, had);
    // ⑤ 交给画的包装：并进开着的一笔（这一步收口时落进图层）；只交涨了的 texel
    return { cells: land(ctx, image, Int32Array.from(unique), amount, { layer, color: brush.color, erase, pen }, had) };
  },
});

/** 绘制系统的命令。 */
export const PAINT_COMMANDS = Object.freeze([ADD_IMAGE, STROKE] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof PAINT_COMMANDS> {} }
