// src/controller/field-parts.ts —— 一格字段的值里的一部分怎么读、怎么换（照字段的数据类型查；UI 预制件工单第 3 刀）。
// created 2026-12-16 by Claude Opus 5.5。
// 路径照值的 JSON 结构（和 reader.find 的路径同一种写法）：色带的第 2 个色标的颜色 = ["stops", 1, "color"]。
// 一部分自己也是一种数据类型（这里交回它的声明），所以能用那种数据类型的预制块改它。换一部分 = 交回换过的整个值，照那一格自己的路 set 回去：接口上没有「写一部分」这回事。
// 加一种有一部分可改的数据类型 = PARTS 加一行；取色面板、交互内核、容器都不用改。
// 纯函数，不碰 DOM。
import type { FieldDef, OptionDef, OptionValue } from "./tool-options.ts";
import { coerceOption } from "./tool-options.ts";
import { readRamp, writeRamp } from "./curve-ramp-values.ts";

export type PartPath = readonly (string | number)[];
export interface FieldPart { readonly def: OptionDef; readonly value: OptionValue }
interface Parts {
  read(value: OptionValue, path: PartPath): FieldPart | null;
  /** next 已经照那一部分的声明查过。 */
  write(value: OptionValue, path: PartPath, next: OptionValue): OptionValue | null;
}

const stopAt = (path: PartPath): number | null => (path.length === 3 && path[0] === "stops" && typeof path[1] === "number" && path[2] === "color" ? path[1] : null);
const PARTS: Partial<Record<FieldDef["kind"], Parts>> = {
  ramp: {
    read(value, path) {
      const i = stopAt(path), s = i === null ? undefined : readRamp(value)?.stops[i];
      return s ? { def: { kind: "color", label: "色标颜色", def: s.color, scope: "session" }, value: s.color } : null;
    },
    write(value, path, next) {
      const i = stopAt(path), r = readRamp(value);
      return r ? writeRamp({ ...r, stops: r.stops.map((s, k) => (k === i ? { t: s.t, color: String(next) } : s)) }) : null;
    },
  },
};

/** 值里的这一部分；这种数据类型没有可以单独改的一部分、路径指空 = null。 */
export const partOf = (def: FieldDef, value: OptionValue, path: PartPath): FieldPart | null => PARTS[def.kind]?.read(value, path) ?? null;
/** 换掉值里的这一部分，交回整个值；路径指空、next 不合法 = null。 */
export function withPart(def: FieldDef, value: OptionValue, path: PartPath, next: OptionValue): OptionValue | null {
  const p = partOf(def, value, path), ok = p ? coerceOption(p.def, next) : undefined;
  return ok === undefined ? null : PARTS[def.kind]!.write(value, path, ok);
}
