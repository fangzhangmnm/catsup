import type { EnumOption } from "../../../controller/tool-options.ts";
import { type TreeSelectItem as SelectItem } from "../tree-select.ts";
import type { FieldControl } from "./contract.ts";
/** 几档 → 一棵树：分类照它第一次出现的先后排；同一个分类写散了也并在一起。分类的身份 = 从第一级起的一串名字（写成 JSON，不会和哪一档的 id 撞）。 */
export declare function categoryTree(values: EnumOption["values"]): SelectItem[];
export declare const categoryList: FieldControl<"enum">;
