import { type Version } from "../../backward-compatibility/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
/** 定义上的 property：哪个 UV map → 怎么 unwrap、怎么 pack。 */
export declare const UV_POLICY = "uv_policy";
/** 1.0.0（2026-12-12，绘制工单第 15 刀）：取代 uv_layout（2.0.0，退役）。 */
export declare const UV_POLICY_VERSION: Version;
/** 一个一个条目放在值里的哪个键。 */
export declare const UV_POLICY_ITEMS = "items";
/** 条目里的两组、组里的键。 */
export declare const POLICY_GROUP: Readonly<{
    readonly unwrap: "unwrap";
    readonly pack: "pack";
}>;
export declare const UNWRAP_KEY: Readonly<{
    readonly method: "method";
    readonly density: "texel_density";
    readonly densityScaleAttribute: "texel_density_scale_attribute";
}>;
export declare const PACK_KEY: Readonly<{
    readonly margin: "margin";
}>;
/** unwrap.method 里这个程序会写的两个词：manual 是 auto uv 自己的词（不碰）；per_face 是 UV 系统的 unwrap 方法的名字（auto uv 原样递下去，认不认识由 UV 系统说）。 */
export declare const UNWRAP_METHOD: Readonly<{
    readonly perFace: "per_face";
    readonly manual: "manual";
}>;
/** 条目新建时写进 pack.margin 的数：留 2 个 texel，平滑取样之外再保一级 mipmap 时两个 chart 的颜色不混（user 2026-12-13「margin 2. 我抠。但是这个是auto pack可以调的」；绘制工单第 31 刀。只管新建的条目，文件里写着别的数的不动）。 */
export declare const DEFAULT_PACK_MARGIN = 2;
/** 读出来的一个条目：没写的那一格 = undefined；没写的组 = 那一组的格都是 undefined。method 是文件里写的词，原样（认不认识由用它的人看）。 */
export interface UvPolicyEntry {
    readonly method: string | undefined;
    readonly density: number | undefined;
    readonly margin: number | undefined;
    /** 密度倍数读面上的哪一列；没写 = 不乘。 */
    readonly densityScaleAttribute: string | undefined;
    /** 条目里写着这一组没有（写的人要知道往哪一级写）。 */
    readonly hasUnwrap: boolean;
    readonly hasPack: boolean;
}
/** uv_policy 的值里这个 UV map 的条目。
 *  · property 没写、items 里没有这个 UV map = null（没有指派）；`written` 说 property 写着没有。
 *  · 整个值、items、条目、组不是字典，method 不是字符串，texel_density 不是正的有限的数，texel_density_scale_attribute 不是不空的字符串，margin 不是不为负的整数 = "unreadable"。 */
export declare function readUvPolicyEntry(value: unknown, column: string): {
    readonly entry: UvPolicyEntry | null;
    readonly written: boolean;
} | "unreadable";
/** 往一个 UV map 的条目的一组里写几格要叫的 document.asset.set_property_values（一个调用一份 at、ids、values）。auto_uv.unwrap_pack 记方法和密度、物件设置窗口改一格都走这一份（绘制工单第 22 刀提出来的）。
 *  · property 没写 = 整个 property 写上这一个条目；没有这个条目 = 条目新建；条目里没有这一组 = 这一组写上；不然 = 只写这几格。
 *  · 条目新建 = 交给 auto uv 管的那一下：默认值明写进去（pack.margin = DEFAULT_PACK_MARGIN；给了的格盖过默认）。
 *  · 读不懂 = "unreadable"（不写）。changed 空 = 没有要写的。值合不合法这里不查（写的人照 readUvPolicyEntry 的规矩给）。 */
export declare function uvPolicyWrites(value: unknown, column: string, group: "unwrap" | "pack", changed: {
    readonly [k: string]: Json;
}): readonly {
    readonly at: string[];
    readonly ids: string[];
    readonly values: Json[];
}[] | "unreadable";
/** 文档的登记单：uv_policy 的定义。只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 image_mapping、modifiers 同一个做法）。 */
export declare const AUTO_UV_REGISTRATION: Readonly<{
    name: "auto_uv";
    properties: Readonly<{
        uv_policy: Version;
    }>;
    definitionOnly: readonly string[];
}>;
