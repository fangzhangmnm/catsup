// src/systems/auto-uv/density-scale.ts —— 密度倍数：面上的一列，这张面的 texel 密度 = uv_policy 里的 texel_density × 它。列长什么样、怎么读。
// created 2026-12-17 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 66 刀；user 12-17：「存倍数 同意」「texel_density_scale 可以」）。
// 读哪一列只认 uv_policy 条目里的 unwrap.texel_density_scale_attribute（./property.ts），不照列名猜。没有那一格 = 每张面都是 1。
// 读出来的要是正的有限的数；不是 = 断了，叫的人说一句、不做，不拿 1 顶上。写只在 ./commands.ts 的 auto_uv.set_texel_density_scale。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { attributeTablesOf } from "../../utilities/attribute-tables/index.ts";
import { UV_POLICY, readUvPolicyEntry } from "./property.ts";

/** auto uv 自己建这一列时用的名字（条目里明写着，文件里叫别的也行）。 */
export const TEXEL_DENSITY_SCALE = "texel_density_scale";
/** 这一列的声明：凭空 = 1；新长出来的面抄旁边；几张面并成一张 = 头一张的；夹在几张之间 = 占得最多的那一张的（不混出半截的倍数）。 */
export const densityScaleSpec = (name: string) => ({ name, type: "generic_float", tuple_size: 1, default_value: [1], inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "nearest" } }) as const;

/** 面上的这一列；不在、不是一个面一个小数 = null。 */
export function densityScaleColumn(reader: AssetReader, asset: Guid, name: string): Float64Array | null {
  const t = attributeTablesOf(reader, asset), spec = t.domains().includes("face") ? t.columns("face").find((c) => c.name === name) : undefined, col = spec ? t.column("face", name) : undefined;
  return spec && spec.tuple_size === 1 && col instanceof Float64Array ? col : null;
}
export const isDensityScale = (v: number): boolean => v > 0 && Number.isFinite(v);

/** 一张存着的面在一个 UV map 上的密度倍数：没有指派 = 1；指派了而列不在、数不对 = null。只读，给用户态（右键的读数、画笔估没铺过的面一个 texel 多大）。 */
export function texelDensityScaleOf(reader: AssetReader, asset: Guid, column: string, face: number): number | null {
  const read = readUvPolicyEntry((reader.find(asset, []) as AssetDoc | undefined)?.[UV_POLICY], column);
  const name = read === "unreadable" ? undefined : read.entry?.densityScaleAttribute;
  if (name === undefined) return 1;
  const v = densityScaleColumn(reader, asset, name)?.[face];
  return v !== undefined && isDensityScale(v) ? v : null;
}
