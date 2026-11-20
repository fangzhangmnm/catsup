// lib/workpiece/properties.ts —— properties（定义第五稿第三节）：每一行一份有先后的 property，值是不用声明的 JSON。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 一行存成一份冻住的 [名字, 值] 表（先后就在表里，撤销时跟着回来）；改一个 property = 换一份新表。不知道戳，不认识别的容器。
import type { Doc } from "../undo-tables/index.ts";
import { Keyed, deepFreeze, sameJson, jsonSize } from "./keyed.ts";
import type { Json } from "./types.ts";

export type PropList = readonly (readonly [string, Json])[];

export class Properties extends Keyed<PropList> {
  constructor(doc: Doc) { super("properties", doc, sameJson, jsonSize); }
  static list(entries: Iterable<readonly [string, Json]>): PropList {
    return deepFreeze([...entries].map(([k, v]) => [k, structuredClone(v)] as const));
  }
  /** 改一个（value = undefined 拿掉）之后的新表：已有的留在原位，新的排最后。 */
  static with(list: PropList, name: string, value: Json | undefined): PropList {
    const i = list.findIndex(([k]) => k === name);
    const out = list.slice();
    if (value === undefined) { if (i >= 0) out.splice(i, 1); }
    else if (i >= 0) out[i] = [name, value];
    else out.push([name, value]);
    return Properties.list(out);
  }
}
