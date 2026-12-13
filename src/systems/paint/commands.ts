// src/systems/paint/commands.ts —— 绘制系统的两条命令：开始画（paint.add_image）、一笔（paint.stroke）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 11 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第二、五、六节，
//   加第 7 刀结论页「和提案不一样、开工前要知道的」五条）。
// 系统层的命令：拿到的是读的入口（元婴的三样、这份文档的派生数据）和「叫一条已登记的命令」。写只经文件模型 API 和 UV 系统的命令：
//   document.asset.add / addAttribute / setPropertyValues / createBlob / editBlob、uv.unwrap_pack。不碰浏览器、不 import 用户态、不拿元婴的写入口、不 import 画画内核。
//
// 这一家知道：image_mapping 的一行（哪个语义 → 哪张图、照哪一列）；带图的行指着的列的数是那张图的像素坐标；一笔 = 笔尖在空间里的单子；
//   每一格吃多少之后怎么变成画的包装收的那两种 edit（落一张薄层、画布长大）。
// 这一家不知道：面是怎么铺出来的（UV 系统）、修改器、材质、相机和屏幕、画画内核、显示。
//
// 读两样派生数据，从命令的上下文里拿（ctx.derivedData；2026-12-10 晚改的——这一刀头一版把「命令的上下文里还没放派生数据」读成了「命令不许读」，
//   绕成总接线每份文档递一份读法；user 12-10：命令和系统里不是命令的函数都可以读元婴和派生数据）：
//   · 每一格归谁（src/derived-data/texel-owners）：这个定义的这一列的那一份。
//   · 最后那一份的表面：照最后那一份切的三角形（和显示画的是同一份）、最后那一份的角上这一列、最后那一份的面 → 存着的哪张面
//     （= derived attributes 的来历，和 derived query「最后那一份上的落点」同一个读法）。
//
// paint.stroke 的五步（提案第〇节）：
//   ① 读 image_mapping 的那一行 → 哪张图、哪一列。行断了（图不在、列不在）、图还收着 = 不做，说一句，不替人重连。
//   ② 笔尖碰到的面里没有位置的（问小库 place-on-canvas，照最后那一份上自己的一圈判）→ 回到存着的面 → 叫 uv.unwrap_pack 给这几张 uv（不带方法和密度：照这个 UV map 的 uv_policy 条目）。
//      UV 系统说这一列是手动的、没有指派 = 这几张不铺、转述一句，有位置的面照画。回不到存着的面（来历是 −1：这张面是从存着的表算出来的、存着的表里没有它）= 不铺、说一句。
//   ③ 比铺之前和之后：新得到位置的面落到的格清成空白（那块地方上可能留着已经删掉的面的像素）；这一列占着的范围比画布大 = 画布长大（只往大长）。
//   ④ 读「每一格归谁」；只取笔尖附近的格（每颗笔尖 × 它碰到的三角形，在画布上围出的方框里的格）；每一格的取样点在每个主人面上的空间位置 × 笔尖 → 每一格吃多少（小库 tip-coverage）。
//   ⑤ 吃到的格照 256 格见方的块分开，每一块叫一次 document.asset.edit_blob（一笔的一段）。
// 同一步里的几条 paint.stroke 续成一笔（绘制工单第 23 刀，2026-12-12，Claude Fable 5.2）：同一张图、同一支笔（brush 的每一格都一样）的几条，
//   结果和把它们的笔尖接成一串、一条命令画的一样（半透明的笔来回涂同一处，一笔之内不变深）。开着的一笔由画的包装拿着，这一步收口时落进图层；
//   这里只做两件：④ 算之前先向画的包装读这些 texel 已经攒了多少（strokeCoverageAt），当小库的 from；交回去的是到现在为止的总数。
//   新得到位置的面落到的 texel 清成空白 = 画的包装的 clear（直接清图层，不碰开着的一笔）。
// 一笔之内一格有几个主人（mirror 的两半共用一格）= 小库对每个主人各算一次、取吃得多的。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { derivedAttributesOf, finalTriMeshOf, texelOwnersOf } from "../../derived-data/of-document.ts";
import { MESH_TEXEL_OWNERS } from "../../derived-data/texel-owners/from-mesh.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { TIP_STRIDE, tipCoverage, type CoverageCells } from "../../utilities/tip-coverage/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, MAPPING_ROW, COLOR_SETTINGS, isReadableColor, readImageMapping, readColorSettings } from "./properties.ts";

/** 最后那一份的表面。拿到就用，不留着。 */
interface PaintFinalSurface {
  /** 照最后那一份切的三角形（和显示画的是同一份；位置是定义自己的坐标，米）。 */
  readonly mesh: DerivedTriMesh;
  /** 最后那一份的角上这一列（照角的行号排，两个一组）；这一列不在、不是宽 2 的小数 = null。 */
  readonly uv: ArrayLike<number> | null;
  /** 最后那一份的面 → 存着的哪张面；回不到 = −1。 */
  storedFace(face: number): number;
}
/** 每一格归谁：这个定义的这一列的那一份；不是形状、列不在、算不了 = null。 */
const texelOwners = (C: CommandContext, asset: Guid, column: string): TexelOwnersOf | null => texelOwnersOf(C.derivedData).of(asset, column);
/** 最后那一份的表面；这样东西不是形状、三角形读不懂 = null。 */
function finalSurface(C: CommandContext, asset: Guid, column: string): PaintFinalSurface | null {
  const mesh = finalTriMeshOf(C.derivedData, asset);
  if (mesh === null || typeof mesh === "string") return null;
  const d = derivedAttributesOf(C.derivedData).get(asset), origin = d.origin("final", "face");
  return { mesh, uv: MESH_TEXEL_OWNERS.column(d.final, column), storedFace: (face: number) => (origin ? (face < origin.length ? origin[face] : -1) : face) };
}

/** 这一家会画的几何类型。 */
const GEOMETRY = "mesh";
/** 带图的行指着的列的单位：像素（数据契约第一节）。 */
const PIXEL_UNIT = "px";
/** 开始画时新建的列的名字（Blender 新建 UV 的默认名；撞名加 .001）。 */
const NEW_COLUMN = "UVMap";
/** 开始画时新建的列没给方法 = 每张面一个 chart（UV 系统的词；写进这个 UV map 的 uv_policy 条目，文件里看得见）。 */
const NEW_COLUMN_METHOD = "per_face";
/** 一张薄层一块最多多大（格）：和画画内核的图块一样大。 */
const LAND_BLOCK = 256;
/** 画的格式名（画的包装）。 */
const PAINTING_FORMAT = "ora";
/** UV 系统说「这一列不自动铺」的那几句：转述，不算这一笔没做成。 */
const LAYOUT_DECLINED: ReadonlySet<string> = new Set(["uvPolicyManual", "uvPolicyNotAssigned", "uvPolicyMethodNotKnown", "uvPolicyUnreadable", "noDensity", "noMargin"]);

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown {
  return outOf(ctx.call(name, args));
}
function outOf(r: CallResult): unknown {
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}
type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** 这样东西在、是 mesh。 */
function meshOf(cmd: string, r: AssetReader, guid: Guid): void {
  if (!r.has(guid)) cancel(cmd, "assetNotFound", { guid }, `asset ${guid} is not there`);
  const geometry = geometryTypeName(r, guid);
  if (geometry !== GEOMETRY) cancel(cmd, "paintNotForGeometry", { guid, geometry: geometry ?? "" }, `geometry type ${geometry ?? "(none)"} has no faces to paint on`);
}
/** 角上的一列是不是「一张图的像素坐标」：在、宽 2 的小数、单位是像素。null = 这一列不在。
 *  单位不是像素的列带不了图（user 2026-12-10：像素的列和长度的列之间转换是一个人点的、看得见的操作；程序不照着猜、不换算）。 */
function pixelColumn(r: AssetReader, guid: Guid, column: string): "ok" | "notPixels" | null {
  const t = attributeTablesOf(r, guid);
  if (!t.domains().includes("corner")) return null;
  const spec = t.columns("corner").find((c) => c.name === column);
  if (!spec) return null;
  return spec.tuple_size === 2 && t.column("corner", column) instanceof Float64Array && spec.unit === PIXEL_UNIT ? "ok" : "notPixels";
}

const P_GUID = { schema: { kind: "guid" }, doc: "The definition (a mesh)." } as const satisfies Param;
const P_SEMANTIC = { schema: { kind: "string" }, optional: true, doc: `The name of the semantic (an entry of image_mapping). Default: ${COLOR_SEMANTIC}.` } as const satisfies Param;

const ADD_IMAGE = defineCommand({
  name: "paint.add_image",
  doc: "Starts painting: adds a blank image owned by one entry of the definition's image_mapping, makes the UV map if it is not there, and gives every face that has no UVs in it UVs (uv.unwrap_pack, with the method and texel_density given here, which the UV map's uv_policy entry then remembers). The image starts as large as the UV map's extent. Does nothing and says semanticTaken if the entry already has an image. Returns { image, uv, width, height }.",
  params: {
    asset: P_GUID,
    new_image: { schema: { kind: "guid" }, doc: "The GUID of the new image." },
    semantic: P_SEMANTIC,
    uv_map: { schema: { kind: "string" }, optional: true, doc: `The UV map (a corner attribute) to paint along (texel coordinates of the image; unit ${PIXEL_UNIT}). Default: the UV map of the first entry of image_mapping; if there is no entry, a new column ${NEW_COLUMN} (${NEW_COLUMN}.001, … if taken).` },
    method: { schema: { kind: "string" }, optional: true, doc: `How the UV system unwraps this UV map (uv.unwrap_pack's method). Default: the method in the UV map's uv_policy entry; for a UV map made here, ${NEW_COLUMN_METHOD}.` },
    texel_density: { schema: { kind: "number" }, optional: true, doc: "Texels per meter of surface (uv.unwrap_pack's texel_density). Default: the texel_density in the UV map's uv_policy entry." },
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
    // 铺：方法和密度递给 UV 系统（它记进这个 UV map 的 uv_policy 条目）。它说这一列不自动铺 = 转述，图照建
    const method = args.method ?? (made ? NEW_COLUMN_METHOD : undefined);
    const laid = ctx.call("uv.unwrap_pack", { asset: guid, uv_map: column, ...(method !== undefined ? { method } : {}), ...(args.texel_density !== undefined ? { texel_density: args.texel_density } : {}) });
    if (!laid.done) {
      if (!LAYOUT_DECLINED.has(String((laid.said as Dict).code))) throw new CommandCanceled(laid.said);   // 它说的那一句已经算进这一条说的话里（APIRegistry）
    }
    // 图一开始多大 = 这一列现在占着的范围（至少一格）
    const owners = texelOwners(ctx, guid, column), width = Math.max(1, owners?.width ?? 0), height = Math.max(1, owners?.height ?? 0);
    call(ctx, "document.asset.add", { asset: image, type: IMAGE_ASSET_TYPE, properties: { name: { value: semantic }, [COLOR_SETTINGS]: { data: "color", colorspace: "sRGB", alpha_mode: "STRAIGHT" } } });
    call(ctx, "document.asset.create_blob", { asset: image, format: PAINTING_FORMAT, spec: { width, height } });
    const line: Json = { [MAPPING_ROW.image]: { own: image }, [MAPPING_ROW.uv]: column };
    if (whole === undefined) call(ctx, "document.asset.set_property_values", { asset: guid, at: [], ids: [IMAGE_MAPPING], values: [{ [IMAGE_MAPPING_ITEMS]: { [semantic]: line } }] });
    else call(ctx, "document.asset.set_property_values", { asset: guid, at: [IMAGE_MAPPING, IMAGE_MAPPING_ITEMS], ids: [semantic], values: [line] });
    return { image, uv: column, width, height };
  },
});

// ───── 一笔

/** 点 p 到三角形 abc 上最近的一点有多远的平方（Ericson, Real-Time Collision Detection 5.1.5）。 */
function distance2ToTriangle(px: number, py: number, pz: number, P: Float64Array, a: number, b: number, c: number): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx: number, qy: number, qz: number;
  const at = (v: number, w: number): void => { qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; };
  qx = ax; qy = ay; qz = az;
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

/** 这张图现在能不能画：在、是图、像素这一版读得出、字节是一张画、摊开着。交回那张画。 */
function paintingOf(cmd: string, r: AssetReader, guid: Guid, semantic: string, image: Guid): Painting {
  if (!r.has(image) || r.find(image, ["_type"]) !== IMAGE_ASSET_TYPE) cancel(cmd, "imageNotFound", { guid, semantic, image }, `the image ${image} of the row ${JSON.stringify(semantic)} is not there`);
  if (!isReadableColor(readColorSettings(r.find(image, [COLOR_SETTINGS])))) cancel(cmd, "imageNotPaintable", { guid, semantic, image }, `the pixels of image ${image} are not a kind this program paints on`);
  const blob = r.blob(image);
  if (!(blob instanceof Painting)) cancel(cmd, "imageNotPaintable", { guid, semantic, image }, `the content of image ${image} is not a painting`);
  if (blob.state !== "unfolded") cancel(cmd, "imageNotReady", { guid, semantic, image }, `image ${image} is not unfolded yet (ready it first)`);
  return blob;
}

/** 把一批 texel（每个的 coverage）照 LAND_BLOCK 见方的块分开，每一块叫一次 edit_blob。cells = 一个 texel 两个数（列、行）；amount 照 cells 的先后。
 *  how = 一笔的一段（画的包装的 land：amount 是这一笔到现在为止的总数，pen 一样的续成一笔）或者 "clear"（把图层上的这些 texel 照 amount 擦掉）。
 *  coverage 不是 0 的都交（一笔的一段里，落下去四舍五入是 0 的也要交：下一段接着攒的时候要读到它）。交回 = 落下去看得见的 texel 有几个（每通道 8 位，四舍五入之后不是 0）。 */
function land(ctx: CommandContext, image: Guid, cells: Int32Array, amount: ArrayLike<number>, how: "clear" | { readonly color: readonly number[]; readonly erase: boolean; readonly pen: string }): number {
  const blocks = new Map<string, { bx: number; by: number; x0: number; y0: number; x1: number; y1: number; at: number[] }>();
  let landed = 0;
  for (let i = 0; i < amount.length; i++) {
    if (!(amount[i] > 0)) continue;
    if (Math.round(Math.min(1, amount[i]) * 255) > 0) landed++;
    const x = cells[2 * i], y = cells[2 * i + 1], bx = Math.floor(x / LAND_BLOCK), by = Math.floor(y / LAND_BLOCK), key = `${bx},${by}`;
    let b = blocks.get(key);
    if (!b) blocks.set(key, b = { bx, by, x0: x, y0: y, x1: x, y1: y, at: [] });
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    b.at.push(i);
  }
  for (const b of [...blocks.values()].sort((p, q) => p.by - q.by || p.bx - q.bx)) {
    const width = b.x1 - b.x0 + 1, height = b.y1 - b.y0 + 1, coverage: number[] = new Array<number>(width * height).fill(0);
    for (const i of b.at) coverage[(cells[2 * i + 1] - b.y0) * width + cells[2 * i] - b.x0] = Math.min(1, amount[i]);
    call(ctx, "document.asset.edit_blob", { asset: image, edit: how === "clear" ? { op: "clear", x: b.x0, y: b.y0, width, height, coverage } : { op: "land", x: b.x0, y: b.y0, width, height, coverage, color: [how.color[0], how.color[1], how.color[2]], erase: how.erase, pen: how.pen } });
  }
  return landed;
}

const STROKE = defineCommand({
  name: "paint.stroke",
  doc: "One stroke: the tips (spheres in the definition's own space) leave paint on the image of one entry of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. Faces the tips touch that have no UVs in the UV map get UVs first (uv.unwrap_pack, by the UV map's uv_policy entry) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. Several paint.stroke in one step on the same image with the same brush continue one stroke: the result is the same as one paint.stroke with their tips joined in order (going over the same place again within the step does not build up beyond what accumulate says); the stroke lands in the image when the step ends, or when a paint.stroke with another brush comes. Does nothing and says a line if the entry has no image, the UV map is not there, or the image is not unfolded yet. Returns { cells: how many texels got paint }.",
  params: {
    asset: P_GUID,
    semantic: P_SEMANTIC,
    tips: { schema: { kind: "numbers" }, doc: `The tips in order, ${TIP_STRIDE} numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1).` },
    brush: { schema: { kind: "record", fields: {
      color: { schema: { kind: "tuple", of: [{ kind: "number" }, { kind: "number" }, { kind: "number" }] }, doc: "sRGB, each from 0 to 1." },
      hardness: { schema: { kind: "number" }, doc: "0 to 1: how much of the radius is the hard core." },
      accumulate: { schema: { kind: "string" }, doc: "Within the stroke: max (each texel keeps the most any tip gave it) or over (tips build up one over another)." },
      erase: { schema: { kind: "boolean" }, optional: true, doc: "Eraser." },
      pixel: { schema: { kind: "boolean" }, optional: true, doc: "Pixel pen: a texel is either fully inside a tip or not at all." },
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
    let fresh: ReadonlySet<number> = new Set();
    if (toLay.size) {
      const laid = ctx.call("uv.unwrap_pack", { asset: guid, uv_map: column, faces: Int32Array.from([...toLay].sort((a, b) => a - b)) });
      if (!laid.done) {
        if (!LAYOUT_DECLINED.has(String((laid.said as Dict).code))) throw new CommandCanceled(laid.said);   // 它说的那一句已经算进这一条说的话里（APIRegistry）
      } else {
        fresh = new Set(((laid.out as { readonly placed?: readonly number[] } | undefined)?.placed) ?? []);
        surface = finalSurface(ctx, guid, column);
        if (!surface || !surface.uv) cancel(C, "surfaceNotReadable", { guid }, `the surface of ${guid} can't be read`);
        touched = touchedFaces(surface.mesh, tips, live);
      }
    }
    const owners = texelOwners(ctx, guid, column);
    if (!owners) cancel(C, "surfaceNotReadable", { guid }, `the canvas positions of ${guid} in column ${JSON.stringify(column)} can't be read`);
    // ③ 画布长大；新得到位置的面落到的格清成空白
    const now = painting.size()!, width = Math.max(now.width, owners.width), height = Math.max(now.height, owners.height);
    if (width !== now.width || height !== now.height) call(ctx, "document.asset.edit_blob", { asset: image, edit: { op: "resize", width, height } });
    const polygonOf = new Map<number, number>();   // 最后那一份的面 → 它的那一块多边形
    owners.polygonFaces.forEach((faces, p) => { for (const f of faces) polygonOf.set(f, p); });
    if (fresh.size) {
      const cleared: number[] = [];
      owners.polygonFaces.forEach((faces, p) => {
        if (!faces.some((f) => fresh.has(surface!.storedFace(f)))) return;
        const poly = owners.polygons[p];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]); }
        for (let y = Math.max(0, Math.floor(y0)), ye = Math.min(owners.height - 1, Math.ceil(y1)); y <= ye; y++) for (let x = Math.max(0, Math.floor(x0)), xe = Math.min(owners.width - 1, Math.ceil(x1)); x <= xe; x++) if (owners.owner[y * owners.width + x] === p) cleared.push(x, y);
      });
      if (cleared.length) land(ctx, image, Int32Array.from(cleared), new Float32Array(cleared.length / 2).fill(1), "clear");
    }
    // ④ 笔尖附近的格：每一格的取样点在每个主人面上的空间位置
    const seen = new Set<number>(), cell: number[] = [], position: number[] = [], W = owners.width, H = owners.height;
    for (const [f, pairs] of touched) {
      if (!polygonOf.has(f)) continue;   // 没有位置的面（没铺成的、回不到存着的面的）
      for (let q = 0; q < pairs.length; q += 2) {
        const i = pairs[q], box = reachOnCanvas(surface.mesh, surface.uv!, f, pairs[q + 1], tips[i], tips[i + 1], tips[i + 2], tips[i + 3]);
        if (!box) continue;
        for (let y = Math.max(0, box[1]), ye = Math.min(H - 1, box[3]); y <= ye; y++) for (let x = Math.max(0, box[0]), xe = Math.min(W - 1, box[2]); x <= xe; x++) {
          const id = y * W + x;
          if (seen.has(id)) continue;
          seen.add(id);
          const p = owners.owner[id];
          if (p < 0) continue;
          const at = owners.samplePoint(x, y);
          if (!at) continue;
          for (const face of owners.polygonFaces[p]) {
            const where = owners.positionOn(face, at[0], at[1]);
            if (where) { cell.push(x, y); position.push(where[0], where[1], where[2]); }
          }
        }
      }
    }
    if (!cell.length) return { cells: 0 };
    const cells: CoverageCells = { count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) };
    // 小库交回的照「每个 texel 第一次出现的先后」，一个 texel 只交一次
    const unique: number[] = [], first = new Set<number>();
    for (let i = 0; i < cells.count; i++) { const id = cell[2 * i + 1] * W + cell[2 * i]; if (!first.has(id)) { first.add(id); unique.push(cell[2 * i], cell[2 * i + 1]); } }
    // 接着攒（绘制工单第 23 刀）：这一步里同一支笔在这张图上已经开着一笔 = 这些 texel 已经攒了多少先读出来，小库从它接着算。
    //   算出来的是这一笔到现在为止的总数，和把前后几条 paint.stroke 的笔尖放在一条里算一位不差（小库的 from）。同一支笔 = brush 的每一格都一样。
    const erase = brush.erase === true, pixel = brush.pixel === true, pen = JSON.stringify([brush.color[0], brush.color[1], brush.color[2], brush.hardness, brush.accumulate, erase, pixel]);
    const amount = tipCoverage(cells, tips, { hardness: brush.hardness, accumulate: brush.accumulate, pixel }, painting.strokeCoverageAt(pen, unique));
    // ⑤ 交给画的包装：并进开着的一笔（这一步收口时落进图层）
    return { cells: land(ctx, image, Int32Array.from(unique), amount, { color: brush.color, erase, pen }) };
  },
});

/** 绘制系统的命令。 */
export const PAINT_COMMANDS = Object.freeze([ADD_IMAGE, STROKE] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof PAINT_COMMANDS> {} }
