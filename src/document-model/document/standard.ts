// src/document-model/document/standard.ts —— 新的线自带的三张登记单（大刀第二十一刀第 2 节）+ 不算改过的地方（大刀第三十五刀，STANDARD_UNSTAMPED）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段）。
// 照这个先后：底层命令、管引用的（列的单位 attribute-unit 那张登记单 2026-12-04 拿掉了：规矩没有了，见 src/document-model/attribute-unit/index.ts 开头）、部件、几何类型（geometry-type，上岸表第 99 件）（部件那张同时建部件图和实例化物体的表；PlaceChanges 第五十四刀删了，edited 2026-11-27 Opus）。「到时候再给」的那个取表的函数（partRules(() => derived().parts)）从此只在这一个文件里出现。
import { registerAssetCommands } from "../asset-commands/index.ts";
import { DependencyGraph, ownRules, registerDependencyCommands } from "../dependency/index.ts";
import { OccurrenceTables, PART_PROPERTY_DEFINITIONS, PartGraph, partRules, registerPartCommands } from "../expansion/index.ts";
import { defaultValueByType } from "../undo/index.ts";
import { geometryTypeRegistration, standardGeometryTypes } from "../geometry-type/index.ts";
import type { AssetTypeSpec } from "../asset-workpiece/index.ts";
import type { Registration } from "./index.ts";

/** 标准的那一本几何类型：规矩和 document.asset.add 的「建真相列」用同一本。 */
const GEOMETRY_TYPES = standardGeometryTypes();
const LIST: Registration[] = [
  // document.asset.add 建完定义，同一条命令里照几何类型的登记建真相列（上岸表第 112 件：规矩挂在每条指令之后，建定义那一条之后真相列就得在）
  // document.asset.add_attribute 没写继承规则的列：同一条命令里照几何类型的默认继承规则表补上（文件协议收尾，2026-12-04）
  { name: "asset-commands", commands: (reg, definitions) => registerAssetCommands(reg, {
    blobKinds: definitions.blobKinds,   // 各家交的「格式名 → 这种 blob 怎么新建」（绘制工单第 11 刀）
    afterAdd: (w, pass, guid) => GEOMETRY_TYPES.addTruthColumns(w, pass, guid),
    defaultValue: (spec) => defaultValueByType(spec),   // 没写 default_value 的列照类型补（列的默认值工单第 1 刀）
    defaultInheritance: (w, guid, domain, spec) => { const t = GEOMETRY_TYPES.of(w, guid); return t === undefined || t === "unknown" ? null : GEOMETRY_TYPES.defaultInheritance(t.name, domain, spec); },
  }) },
  { name: "dependency", commands: registerDependencyCommands, rules: (derived) => ownRules(() => derived().dependency), derived: (src) => ({ dependency: new DependencyGraph(src) }) },
  { name: "parts", commands: registerPartCommands, rules: (derived) => partRules(() => derived().parts), derived: (src) => ({ parts: new PartGraph(src), occurrences: new OccurrenceTables(src) }), properties: PART_PROPERTY_DEFINITIONS },
  geometryTypeRegistration(GEOMETRY_TYPES),   // 几何类型（上岸表第 99 件，added 2026-11-29 by Claude Fable 5.2）：和部件和展开并排；登记着 mesh、planar_brep、empty
];
export const STANDARD_REGISTRATIONS: readonly Registration[] = Object.freeze(LIST.map((r) => Object.freeze(r)));

/** 新的线自带的 asset 类型（上岸表第 116 件，user 2026-11-30：「有哪些 asset 类型」的名单归元婴，不归文件库 对）。
 *  每种类型写明能不能带表（tables）、能不能带内容（blob）（上岸表第 117 件，user 2026-11-30 批）：往不能带的类型上放，工件写的面当场拒。
 *  每种类型在包里怎么放是文件库的另一张表（src/catsup-file/types.ts）；两张表由 app 壳在建文档时对一遍（src/systems/document-lifecycle/document-file.ts）：名字、能不能带表、能不能带内容都得对上。 */
const carries = (tables: boolean, blob: boolean): AssetTypeSpec => Object.freeze({ tables, blob });
export const STANDARD_TYPES: Readonly<Record<string, AssetTypeSpec>> = Object.freeze({
  definitions: carries(true, false),
  materials: carries(false, false),
  images: carries(false, true),   // 原来叫 textures（2026-12-09 改，绘制工单第 4 刀；user：「贴图这种 asset 类型要不要从 textures 改叫 images 要，需要，blender也是这样的」）
  audio: carries(false, true),
  texts: carries(false, true),
  layers: carries(false, false),
  import_replicas: carries(false, false),
  import_origins: carries(false, false),
  editor_scenes: carries(false, false),
});

/** 新的线自带的「不算改过的地方」（大刀第三十五刀）：选区——不换戳、进撤销、进文件、抄的时候照带。（现在在哪一层 2026-12-01 搬到工作台的视图里，不在工件里了；上岸表第 125 件。）
 *  写入的门不让时放不放行不看这张清单：那是装门的那一层随门交的另一张（上岸表第 116 件，user 2026-11-30：「对，算成两件」）。
 *  definitions：点、边、面三张表各一列 select（bool，宽 1；0 = 没选、1 = 选了；第一次选的时候才加，没有这一列 = 都没选）。
 *  definitions：Active Selection 的三列 active.point / active.edge / active.face（上岸表第 126 件，2026-12-02）：写那一格不换戳。表和那一行在建定义时就建好；定义上没有这张表的，第一次设的时候补建，那一下算改过（加表、加行一律算）。
 *  editor_scenes：整个 view_layer（selected / active）。root 不在里面：换根算改过。
 *  谁开 document 谁把它交给 unstamped（不交 = 这些写都算改过）。 */
export const STANDARD_UNSTAMPED = Object.freeze({
  definitions: Object.freeze({ columns: Object.freeze(["point.selected", "edge.selected", "face.selected", "active.point", "active.edge", "active.face"]) }),
  editor_scenes: Object.freeze({ paths: Object.freeze([Object.freeze(["view_layer"])]) }),
});
