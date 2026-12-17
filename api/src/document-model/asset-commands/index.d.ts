import type { AssetWriter, Guid, JsonId, JsonPath } from "../asset-workpiece/index.ts";
import type { CommandRegistry } from "../command-registry/index.ts";
/** 一种里面能改的内容怎么新建（类型从写的面的签名上取：这个文件出去的 import 只指向工件和登记册）。 */
type BlobKind = {
    create(spec: unknown): NonNullable<Parameters<AssetWriter["setBlob"]>[2]>;
};
/** 一样东西的内容对象（类型同样从写的面的签名上取）。 */
type WorkpieceBlob = NonNullable<Parameters<AssetWriter["setBlob"]>[2]>;
/** 改里面时并行递过去的大块的数（名字 → 数的数组；类型从内容对象的 edit 的签名上取）。 */
type Buffers = Parameters<NonNullable<NonNullable<WorkpieceBlob["inside"]>["edit"]>>[3];
/** 写的面收的 JSON 值。 */
type Json = Parameters<AssetWriter["put"]>[4][number];
/** 一列的样子、一张表（从写的面的签名上取）。 */
type ColumnSpec = Parameters<AssetWriter["addTable"]>[4][number]["spec"];
/** document.asset.add_attribute 收的那一列的声明：和 ColumnSpec 一样，只是 default_value 写成 JSON 的清单（参数的 schema 没有「数或者 null」这一种，里面是什么由容器查）、继承规则可以只写三栏、缺 interpolation（缺了照默认表补，见那条命令）。 */
type AttributeSpecArg = Omit<ColumnSpec, "inheritance" | "default_value"> & {
    readonly default_value?: readonly Json[];
} & {
    readonly inheritance?: Omit<NonNullable<ColumnSpec["inheritance"]>, "interpolation"> & {
        readonly interpolation?: NonNullable<ColumnSpec["inheritance"]>["interpolation"];
    };
};
/** 把底层命令经登记册登记。名字都以 "document.asset." 开头，级都是 "low"。 */
/** opts.afterAdd（上岸表第 112 件，2026-11-30）：document.asset.add 把东西放进去之后、同一条命令里叫一次（标准的登记单接的是几何类型的「建真相列」；这一层不认识几何类型）。 */
/** opts.defaultInheritance（文件协议收尾，2026-12-04）：document.asset.add_attribute 的 spec 没写 inheritance 时问一次——交回四栏 = 照它补进声明、并且说一声（inheritDefaulted）；
 *  交回 null = 不补。标准的登记单接的是几何类型的默认继承规则表；这一层不认识几何类型。 */
export declare function registerAssetCommands(reg: CommandRegistry<AssetWriter>, hooks?: {
    readonly afterAdd?: (w: AssetWriter, pass: Parameters<AssetWriter["add"]>[0], guid: Guid) => void;
    /** document.asset.add_attribute 的 spec 没写 default_value 时问一次（列的默认值工单第 1 刀，2026-12-17）：交回一份 = 写进声明、并且说一声；没给这个口 = 由容器补，不说。 */
    readonly defaultValue?: (spec: Omit<ColumnSpec, "default_value">) => ColumnSpec["default_value"] | null;
    readonly defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: Omit<ColumnSpec, "inheritance" | "default_value">) => ColumnSpec["inheritance"] | null;
    /** 格式名 → 这种 blob 怎么新建（绘制工单第 11 刀，2026-12-10）：document.asset.create_blob 照格式名找。这一层只存这张表，不看里面。没给 = 一种都没有。 */
    readonly blobKinds?: Readonly<Record<string, BlobKind>>;
}): void;
declare module "../command-registry/index.ts" {
    interface DocumentModelCommandMap {
        "document.asset.add": {
            readonly asset: Guid;
            readonly type: string;
            readonly properties?: {
                readonly [k: string]: Json;
            };
        };
        "document.asset.set_property_values": {
            readonly asset: Guid;
            readonly at: JsonPath;
            readonly ids: readonly JsonId[];
            readonly values?: readonly Json[];
            readonly value?: Json;
            readonly by?: string;
            readonly sub?: JsonPath;
        };
        "document.asset.insert_property_items": {
            readonly asset: Guid;
            readonly at: JsonPath;
            readonly by: string;
            readonly items: readonly Json[];
            readonly before?: JsonId;
        };
        "document.asset.delete_property_values": {
            readonly asset: Guid;
            readonly at: JsonPath;
            readonly ids: readonly JsonId[];
            readonly by?: string;
            readonly sub?: JsonPath;
        };
        "document.asset.delete_unsupported_version_properties": {
            readonly asset: Guid;
            readonly properties: readonly string[];
        };
        "document.asset.delete": {
            readonly assets: readonly Guid[];
        };
        "document.asset.copy": {
            readonly from: Guid;
            readonly new_asset: Guid;
        };
        "document.asset.add_elements": {
            readonly asset: Guid;
            readonly domain: string;
            readonly count: number;
            readonly values?: {
                readonly [attribute: string]: NumbersArg;
            };
        };
        "document.asset.delete_elements": {
            readonly asset: Guid;
            readonly domain: string;
            readonly indices: NumbersArg;
        };
        "document.asset.add_attribute": {
            readonly asset: Guid;
            readonly domain: string;
            readonly spec: AttributeSpecArg;
            readonly values?: NumbersArg;
        };
        "document.asset.delete_attribute": {
            readonly asset: Guid;
            readonly domain: string;
            readonly attribute: string;
        };
        "document.asset.set_attribute_values": {
            readonly asset: Guid;
            readonly domain: string;
            readonly attribute: string;
            readonly indices: NumbersArg;
            readonly values: NumbersArg;
        };
        "document.asset.set_geometry_metadata": {
            readonly asset: Guid;
            readonly key: string;
            readonly value: string;
        };
        "document.asset.delete_geometry_metadata": {
            readonly asset: Guid;
            readonly key: string;
        };
        "document.asset.set_blob": {
            readonly asset: Guid;
            readonly format: string;
            readonly bytes: NumbersArg;
        };
        "document.asset.delete_blob": {
            readonly asset: Guid;
        };
        "document.asset.set_blob_range": {
            readonly asset: Guid;
            readonly offset: number;
            readonly bytes: NumbersArg;
        };
        "document.asset.set_blob_length": {
            readonly asset: Guid;
            readonly length: number;
        };
        "document.asset.create_blob": {
            readonly asset: Guid;
            readonly format: string;
            readonly spec: Json;
        };
        "document.asset.edit_blob": {
            readonly asset: Guid;
            readonly edit: Json;
            readonly read?: readonly Guid[];
            readonly buffers?: Buffers;
        };
    }
}
export {};
