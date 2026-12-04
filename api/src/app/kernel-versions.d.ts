import { type Version } from "../backward-compatibility/index.ts";
/** 一种 property 一个名字，放在哪种 asset 上都是它。 */
export declare const PROPERTY_VERSIONS: Readonly<Record<string, Version>>;
/** 元婴登记着的几何类型（src/document-model/geometry-type）。geometry.safetensors 没有自己的号，跟着这样东西的几何类型的那一行。 */
export declare const GEOMETRY_TYPE_VERSIONS: Readonly<Record<string, Version>>;
