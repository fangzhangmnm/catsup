// src/catsup-file/types.ts —— 契约号和类型的九行（第三十五刀加了一行）（大刀第五刀第 3、4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段）。
// 类型 = 放它的文件夹。main = 它自己那份 JSON 的文件名；geometry = 能不能带 geometry.safetensors；
//   content = 带一个 blob 时文件名的前半（image.png 的 image），null = 不能带。没写的 = 不能带几何、不能带内容。

export const CONTRACT = 20;  // 19 → 20：注册的目录（user 2026-12-03：「给文件库加一个……口，文件契约号从 19 升到 20。加，但是不是一个专门的目录，而是可以注册，以后不同的插件也可以注册。可以注册子目录，比如注册了/A/B的话/A/C就ignore」）：workpiece/、workbench/ 之外，叫的人注册的目录下的文件原样带着（路径 → 字节），里面是什么文件库不看；没注册的照旧不读、不写回；19 的整份拒开，不转换；18 → 19：上岸表第 133 件（包里多一个 workbench/ 文件夹：工作台每个模块一个 JSON 文件，文件库只管 JSON 和字节之间来回、不解释内容；workpiece/ 外面别的东西不读、不算毛病、不写回，交回「没读的」；18 的整份拒开，不转换。user 2026-12-02 夜「可以」）；17 → 18：上岸表第 127 件（每一格永远有值：文件头里一列只声明一个数组，没有「写了没有」那一排；行号列用 −1 表示不指着任何一行；选中是普通的布尔；17 的整份拒开，不转换。user 2026-11-30「has建议拿掉，太浪费空间了，照着blender来」）；16 → 17：上岸表第 117 件（几何的文件头里每一列的声明写全：图元种类一栏、列名一栏、数在哪个数组、「写了没有」在哪个数组；读的时候只照声明认，不从数组的名字里拆；列名放得进 Blender 的全量命名；16 的整份拒开，不转换。user 2026-11-30「同意」）；15 → 16：上岸表第 114 件（列的继承规则进每一列的声明：文件头 attributes 里多一栏 inherit；自由建模的网格四张表上除了真相列都必须带，没带 = 读不懂；15 的整份拒开，不转换。user 2026-11-30 批）；14 → 15：上岸表第 97 件 attribute-unit（每一列在文件头的 attributes 里写明自己是哪一种、带量纲的写单位；index_of 并进去；点的位置的单位从表的说明 unit.point.position 搬到这一列的声明；14 的整份拒开，不转换。user 11-29；同一个 15 里还有第 98 件：定义的 property definition_type 改名成 geometry_type，user 11-29「应该叫geometry type，几何类型」）。13 → 14：上岸表第 95 件（网格的真相多一列 corner.edge = 这个角起头的那条边，进文件；没有这一列的网格读不懂。user 11-29：「契约号升到 14，整份拒开」）；12 → 13：第 62 刀（网格读不读得懂多两条：面上的每条边边表里都有一行、一对点最多一行边；邻接的三圈是derivedEditTime 列，不进文件）；11 → 12：大刀第三十五刀（加一样类型；不算改过的列照写进文件）；10 → 11：大刀第二十七刀甲（自由建模的面和角之间只用行号列，「一段到哪为止」的那一列退役；列名只在 lib/mesh）；9 → 10：大刀第二十六刀（行号列一律可以空着：index_of 点到的列必须带 .has）；8 → 9：第二十四刀（行号列成了列的类型，文件头的 index_of 字典）；不写转换，老号照规矩拒开
// 7 → 8：大刀第十九刀（上层存的一个键改了名，user 1.568）

export interface FileType { readonly main: string; readonly geometry: boolean; readonly content: string | null }
const row = (main: string, geometry = false, content: string | null = null): FileType => Object.freeze({ main, geometry, content });

export const TYPES: Readonly<Record<string, FileType>> = Object.freeze({
  definitions: row("properties.json", true),
  materials: row("material.json"),
  textures: row("texture.json", false, "image"),
  audio: row("audio.json", false, "audio"),
  texts: row("text.json", false, "text"),
  layers: row("layer.json"),
  imports: row("import.json"),
  origins: row("origin.json"),
  editor_scenes: row("editor_scene.json"),   // 大刀第三十五刀：现在在哪一层、选了哪些部件（不带几何、不带内容）
});

export const hasType = (t: string): boolean => Object.prototype.hasOwnProperty.call(TYPES, t);
/** 一样东西在包里的文件夹。 */
export const folderOf = (type: string, guid: string): string => `workpiece/${type}/${guid}/`;

/** 注册的目录（契约 20）：包里 workpiece/、workbench/ 之外的一个目录，文件库原样带它下面的字节、不看里面。写法 = 以 "/" 结尾的相对路径（"plugin/data/"）。
 *  注册了 A/B/ 不等于注册了 A/：A/C 没人注册 = 照旧不读、不写回。一张单子里不许一个目录套着另一个。不合规矩 = 抛。 */
export function checkRegisteredDirectories(dirs: readonly string[], who: string): readonly string[] {
  if (!Array.isArray(dirs) || dirs.some((d) => typeof d !== "string")) throw new Error(`${who}: registered is a list of directory paths`);
  for (const d of dirs) {
    const segments = d.split("/");
    if (!d.endsWith("/") || segments.length < 2 || segments.slice(0, -1).some((s: string) => s === "" || s === "." || s === "..") || d.includes("\\")) throw new Error(`${who}: registered directory ${JSON.stringify(d)} is not a relative path that ends with "/"`);
    if (d.startsWith("workpiece/") || d.startsWith("workbench/")) throw new Error(`${who}: registered directory ${JSON.stringify(d)} is inside workpiece/ or workbench/`);
  }
  for (const a of dirs) for (const b of dirs) if (a !== b && b.startsWith(a)) throw new Error(`${who}: registered directory ${JSON.stringify(b)} is inside ${JSON.stringify(a)}`);
  if (new Set(dirs).size !== dirs.length) throw new Error(`${who}: a registered directory is listed twice`);
  return dirs;
}
