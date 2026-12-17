// src/systems/paint/reads.ts —— 绘制系统几条命令共用的读法和两句话（从 ./commands.ts 搬出来的，绘制工单第 16 刀 2026-12-12 Claude Opus 5.5；
//   搬之前写在 commands.ts 里，第 16 刀的三条命令（./remap.ts）也要用）。只读：元婴、派生数据；写只有 call 转给已登记的命令。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { derivedAttributesOf, finalTriMeshOf, texelOwnersOf } from "../../derived-data/of-document.ts";
import { MESH_TEXEL_OWNERS } from "../../derived-data/texel-owners/from-mesh.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { texelInRange, triangleTexelRange } from "../../utilities/texel-range/index.ts";
import { Painting } from "../../paint-blob/painting.ts";
import type { ApiCommandMap, CallResult, CommandContext } from "../api/registry.ts";
import { IMAGE_ASSET_TYPE, COLOR_SETTINGS, isReadableColor, readColorSettings } from "./properties.ts";

/** 最后那一份的表面。拿到就用，不留着。 */
export interface PaintFinalSurface {
  /** 照最后那一份切的三角形（和显示画的是同一份；位置是定义自己的坐标，米）。 */
  readonly mesh: DerivedTriMesh;
  /** 最后那一份的角上这一列（照角的行号排，两个一组）；这一列不在、不是宽 2 的小数 = null。 */
  readonly uv: ArrayLike<number> | null;
  /** 最后那一份的面 → 存着的哪张面；回不到 = −1。 */
  storedFace(face: number): number;
}
/** 每一格归谁：这个定义的这一列的那一份；不是形状、列不在、算不了 = null。 */
export const texelOwners = (C: Pick<CommandContext, "derivedData">, asset: Guid, column: string): TexelOwnersOf | null => texelOwnersOf(C.derivedData).of(asset, column);
/** 最后那一份的表面；这样东西不是形状、三角形读不懂 = null。 */
export function finalSurface(C: Pick<CommandContext, "derivedData">, asset: Guid, column: string): PaintFinalSurface | null {
  const mesh = finalTriMeshOf(C.derivedData, asset);
  if (mesh === null || typeof mesh === "string") return null;
  const d = derivedAttributesOf(C.derivedData).get(asset), origin = d.origin("final", "face");
  return { mesh, uv: MESH_TEXEL_OWNERS.column(d.final, column), storedFace: (face: number) => (origin ? (face < origin.length ? origin[face] : -1) : face) };
}

/** 账上这样东西写过的这些地方，它的表面（点的位置、面的圈、这一列 UV）动没动过。可以多报，不漏。 */
export const surfaceTouched = (a: AssetTouched, column: string): boolean => MESH_TEXEL_OWNERS.touched(a, column) || (a.tables.get("point")?.columns ?? []).includes("position");
/** 最后那一份的这张面在这一列上有没有多边形（有位置、切得出三角形；和「每一格归谁」的定义 ① 同一句，不为它去算那一份）。 */
export function hasPolygon({ mesh, uv }: PaintFinalSurface, face: number): boolean {
  const s = mesh.ringStart[face];
  return !!uv && mesh.triCount[face] !== 0 && ringHasPlace(uv, mesh.ringCorner, s, mesh.ringStart[face + 1] - s);
}
/** 这一列占着的范围（格）：有位置、切得出三角形的面的 u、v 的最大值往上取整（和「每一格归谁」的定义 ⑤ 同一句，不为它去算那一份）。 */
export function uvExtent(surface: PaintFinalSurface): { readonly width: number; readonly height: number } {
  const { mesh, uv } = surface;
  let u = 0, v = 0;
  if (uv) for (let f = 0; f < mesh.faceRows; f++) {
    if (!hasPolygon(surface, f)) continue;
    for (let j = mesh.ringStart[f], e = mesh.ringStart[f + 1]; j < e; j++) { const c = 2 * mesh.ringCorner[j]; if (uv[c] > u) u = uv[c]; if (uv[c + 1] > v) v = uv[c + 1]; }
  }
  return { width: Math.ceil(u), height: Math.ceil(v) };
}

/** 三角形里的一点（第二、第三个角各占 w1、w2）在一列 UV 上取哪个 texel：三个角的 uv 照权重混，floor 之后夹在这个三角形占着的格里。
 *  和画面上取的是同一格：范围和取法都是小库 src/utilities/texel-range 那一份（交给显示的三角形的范围也是它算的）。有角没有值 = null。 */
export function texelInTriangle(uv: ArrayLike<number>, c0: number, c1: number, c2: number, w1: number, w2: number): [number, number] | null {
  const range: [number, number, number, number] = [0, 0, 0, 0];
  if (!triangleTexelRange(uv, c0, c1, c2, range)) return null;
  const u0 = uv[2 * c0], v0 = uv[2 * c0 + 1];
  return texelInRange(u0 + (uv[2 * c1] - u0) * w1 + (uv[2 * c2] - u0) * w2, v0 + (uv[2 * c1 + 1] - v0) * w1 + (uv[2 * c2 + 1] - v0) * w2, range);
}

/** 一个 texel 在这个三角形上实际多长（空间里的长度，定义自己的坐标）：uv → 空间的那个对应里最短的那个方向（2 × 2 的 JᵀJ 的小特征值开方）。
 *  照它定半径的球，盖着的 uv 在哪个方向上都不超过那么多格。P = 点的位置（三个一组），p0 … p2 = 三个点的行号，c0 … c2 = 三个角的行号。
 *  三角形在 uv 上或者空间里没有面积、有角没有值 = null。 */
export function texelLengthInTriangle(P: ArrayLike<number>, p0: number, p1: number, p2: number, uv: ArrayLike<number>, c0: number, c1: number, c2: number): number | null {
  const du1 = uv[2 * c1] - uv[2 * c0], dv1 = uv[2 * c1 + 1] - uv[2 * c0 + 1], du2 = uv[2 * c2] - uv[2 * c0], dv2 = uv[2 * c2 + 1] - uv[2 * c0 + 1], det = du1 * dv2 - du2 * dv1;
  let a = 0, b = 0, c = 0;   // |∂P/∂u|²、∂P/∂u · ∂P/∂v、|∂P/∂v|²
  for (let k = 0; k < 3; k++) {
    const e1 = P[3 * p1 + k] - P[3 * p0 + k], e2 = P[3 * p2 + k] - P[3 * p0 + k], pu = (e1 * dv2 - e2 * dv1) / det, pv = (e2 * du1 - e1 * du2) / det;
    a += pu * pu; b += pu * pv; c += pv * pv;
  }
  const big = (a + c + Math.sqrt((a - c) * (a - c) + 4 * b * b)) / 2, small = (a * c - b * b) / big;
  return small > 0 && Number.isFinite(small) ? Math.sqrt(small) : null;
}

/** auto uv 说「这个 UV map 不归我铺」的那几句：转述，不算叫它的那一条没做成（三家互相不 import，照代号认）。 */
export const LAYOUT_DECLINED: ReadonlySet<string> = new Set(["uvPolicyManual", "uvPolicyNotAssigned", "uvPolicyMethodNotKnown", "uvPolicyUnreadable", "noDensity", "noMargin"]);
/** 这个定义存着的面里，在这一列上有位置的那几张（在「每一格归谁」的一块里的；回到存着的面）。读不出 = 空。 */
export function storedFacesWithPlace(C: CommandContext, asset: Guid, column: string): Set<number> {
  const out = new Set<number>(), surface = finalSurface(C, asset, column), owners = texelOwners(C, asset, column);
  if (!surface || !owners) return out;
  owners.blockFaces.forEach((faces) => { for (const f of faces) { const s = surface.storedFace(f); if (s >= 0) out.add(s); } });
  return out;
}

/** 这一家会画的几何类型。 */
export const GEOMETRY = "mesh";
/** 带图的行指着的列的单位：像素（数据契约第一节）。 */
export const PIXEL_UNIT = "px";

export function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
export function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown {
  return outOf(ctx.call(name, args));
}
export function outOf(r: CallResult): unknown {
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}
export type Dict = { readonly [k: string]: unknown };
export const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** 这样东西在、是 mesh。 */
export function meshOf(cmd: string, r: AssetReader, guid: Guid): void {
  if (!r.has(guid)) cancel(cmd, "assetNotFound", { guid }, `asset ${guid} is not there`);
  const geometry = geometryTypeName(r, guid);
  if (geometry !== GEOMETRY) cancel(cmd, "paintNotForGeometry", { guid, geometry: geometry ?? "" }, `geometry type ${geometry ?? "(none)"} has no faces to paint on`);
}
/** 角上的一列是不是「一张图的像素坐标」：在、宽 2 的小数、单位是像素。null = 这一列不在。
 *  单位不是像素的列带不了图（user 2026-12-10：像素的列和长度的列之间转换是一个人点的、看得见的操作；程序不照着猜、不换算）。 */
export function pixelColumn(r: AssetReader, guid: Guid, column: string): "ok" | "notPixels" | null {
  const t = attributeTablesOf(r, guid);
  if (!t.domains().includes("corner")) return null;
  const spec = t.columns("corner").find((c) => c.name === column);
  if (!spec) return null;
  return spec.tuple_size === 2 && t.column("corner", column) instanceof Float64Array && spec.unit === PIXEL_UNIT ? "ok" : "notPixels";
}

/** 这张图现在能不能画：在、是图、像素这一版读得出、字节是一张画、摊开着。交回那张画。 */
export function paintingOf(cmd: string, r: AssetReader, guid: Guid, semantic: string, image: Guid): Painting {
  if (!r.has(image) || r.find(image, ["_type"]) !== IMAGE_ASSET_TYPE) cancel(cmd, "imageNotFound", { guid, semantic, image }, `the image ${image} of the row ${JSON.stringify(semantic)} is not there`);
  if (!isReadableColor(readColorSettings(r.find(image, [COLOR_SETTINGS])))) cancel(cmd, "imageNotPaintable", { guid, semantic, image }, `the pixels of image ${image} are not a kind this program paints on`);
  const blob = r.blob(image);
  if (!(blob instanceof Painting)) cancel(cmd, "imageNotPaintable", { guid, semantic, image }, `the content of image ${image} is not a painting`);
  if (blob.state !== "unfolded") cancel(cmd, "imageNotReady", { guid, semantic, image }, `image ${image} is not unfolded yet (ready it first)`);
  return blob;
}
