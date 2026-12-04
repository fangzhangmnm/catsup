import { type Version } from "../backward-compatibility/index.ts";
/** zip 容器：最外面的客户，不认识 app。2.0.0 之前用一个整数的契约号，不认。 */
export declare const CONTAINER: Readonly<{
    who: "catsup-container";
    version: Version;
}>;
/** 三维内核：占 workpiece/。管 GUID、asset 怎么存、目录结构。 */
export declare const KERNEL: Readonly<{
    who: "catsup-kernel";
    place: "workpiece/";
    version: Version;
}>;
/** 一样东西带着表、表的说明，可是没说自己是哪种几何类型（叫的人交不出名字，或者交的不是登记过的）：它的 geometry.safetensors 跟着这一行。
 *  （元婴的说法：unknown-type。）每种 property、每种登记过的几何类型的号不在文件库：由叫的人递进来（read.ts 的 PackageFormat）。 */
export declare const UNKNOWN_GEOMETRY_TYPE: Readonly<{
    who: "unknown-type";
    version: Version;
}>;
export interface FileType {
    readonly main: string;
    readonly geometry: boolean;
    readonly content: string | null; /** 这种 asset 类型现在的号。 */
    readonly version: Version;
}
export declare const TYPES: Readonly<Record<string, FileType>>;
export declare const hasType: (t: string) => boolean;
/** 一样东西在包里的文件夹。 */
export declare const folderOf: (type: string, guid: string) => string;
/** 容器里一个客户占的地方的写法：以 "/" 结尾的相对路径（"plugin/data/"）。不合规矩 = 一句原因；合 = null。 */
export declare function badPlace(d: unknown): string | null;
/** 一张单子上的地方互相不套着、不重。不合规矩 = 一句原因；合 = null。占了 A/B/ 不等于占了 A/：A/C 没人占 = 没人认领的路径，原样带着。 */
export declare function badPlaces(dirs: readonly string[]): string | null;
