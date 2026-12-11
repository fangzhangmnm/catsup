// src/catsup-file/types.ts —— 文件库里每个客户是谁、现在的号；类型的九行（大刀第五刀第 3、4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段）。
// edited 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）：以前那个整数的契约号没有了。包照文件协议的大局图 ai-docs/golden/文件契约.svg：
//   zip 容器 2.0.0 → 三维内核 21.0.0 → 每种 asset 类型 → 每种有定义的 property、每种几何类型，各有各的号（三个数），都从 1.0.0 起。
//   号写在文件里的哪：asset 类型的 = 主 JSON 最上面的 "_version"；property 的 = 它的值里的 "_version"；几何类型的 = 说几何是哪一种的那个 property 的值里的 "_geometry_version"（src/catsup-file/kernel.ts）。
//   property、几何类型的名字和号不在文件库（文件库只认识类型、文件、字节）：由叫的人递进来。
//   这里只写每个客户现在的号；号对不对得上、怎么读只在 src/backward-compatibility/。升哪一位看大局图第二组；任何客户升 major 要 user 先批。
// 类型 = 放它的文件夹。main = 它自己那份 JSON 的文件名；geometry = 能不能带 geometry.safetensors；
//   content = 带一个 blob 时文件名的前半（image.png 的 image），null = 不能带。没写的 = 不能带几何、不能带内容。
import { version, type Version } from "../backward-compatibility/index.ts";

/** zip 容器：最外面的客户，不认识 app。2.0.0 之前用一个整数的契约号，不认。 */
export const CONTAINER = Object.freeze({ who: "catsup_container", version: version(3, 0, 0) });
/** 三维内核：占 workpiece/。管 GUID、asset 怎么存、目录结构。 */
export const KERNEL = Object.freeze({ who: "catsup_kernel", place: "workpiece/", version: version(22, 0, 0) });   // 22.0.0（2026-12-11，改名施工）：存进文件的名字照用语规范全部换过，不留改名表；这之前存的文件整份拒开（user 12-11：「好，升major」）。容器同一天 2 → 3：清单里写的 who 换成了下划线。上一条：   // 21.1.0（2026-12-10，绘制工单第 9 刀）：引用多一种写法 { "own": GUID }（归属的引用）；21.0.0 的程序把它当普通数据、看不到这条引用

/** 一样东西带着表、表的说明，可是没说自己是哪种几何类型（没有那个 property，或者它说的不是登记过的名字）：它的 geometry.safetensors 照声明读。
 *  （元婴的说法：unknown_type。）没有号的概念，不编号（2026-12-04 夜：几何的号住在说几何是哪一种的那个 property 的值里；没有哪一种 = 没有号）。
 *  每种 property、每种登记过的几何类型的号不在文件库：由叫的人递进来（read.ts 的 PackageFormat）。 */
export const UNKNOWN_GEOMETRY_TYPE = Object.freeze({ who: "unknown_type" });

export interface FileType { readonly main: string; readonly geometry: boolean; readonly content: string | null; /** 这种 asset 类型现在的号。 */ readonly version: Version }
const row = (main: string, geometry = false, content: string | null = null): FileType => Object.freeze({ main, geometry, content, version: version(1, 0, 0) });

export const TYPES: Readonly<Record<string, FileType>> = Object.freeze({
  definitions: row("properties.json", true),
  materials: row("material.json"),
  images: row("image.json", false, "image"),   // 2026-12-09 绘制工单第 4 刀：原来叫 textures、主 JSON 叫 texture.json（user 12-09 定，照 Blender）；老名字在改名和退役的表里（src/backward-compatibility/name-changes.ts）
  audio: row("audio.json", false, "audio"),
  texts: row("text.json", false, "text"),
  layers: row("layer.json"),
  import_replicas: row("import_replica.json"),
  import_origins: row("import_origin.json"),
  editor_scenes: row("editor_scene.json"),   // 大刀第三十五刀：现在在哪一层、选了哪些部件（不带几何、不带内容）
});

export const hasType = (t: string): boolean => Object.prototype.hasOwnProperty.call(TYPES, t);
/** 一样东西在包里的文件夹。 */
export const folderOf = (type: string, guid: string): string => `${KERNEL.place}${type}/${guid}/`;

/** 容器里一个客户占的地方的写法：以 "/" 结尾的相对路径（"plugin/data/"）。不合规矩 = 一句原因；合 = null。 */
export function badPlace(d: unknown): string | null {
  if (typeof d !== "string") return "is not a string";
  const segments = d.split("/");
  if (!d.endsWith("/") || segments.length < 2 || segments.slice(0, -1).some((s: string) => s === "" || s === "." || s === "..") || d.includes("\\")) return `is not a relative path that ends with "/"`;
  return null;
}
/** 一张单子上的地方互相不套着、不重。不合规矩 = 一句原因；合 = null。占了 A/B/ 不等于占了 A/：A/C 没人占 = 没人认领的路径，原样带着。 */
export function badPlaces(dirs: readonly string[]): string | null {
  for (const d of dirs) { const why = badPlace(d); if (why !== null) return `${JSON.stringify(d)} ${why}`; }
  for (let i = 0; i < dirs.length; i++) for (let j = 0; j < dirs.length; j++) if (i !== j && dirs[j].startsWith(dirs[i])) return dirs[i] === dirs[j] ? `${JSON.stringify(dirs[i])} is listed twice` : `${JSON.stringify(dirs[j])} is inside ${JSON.stringify(dirs[i])}`;
  return null;
}
