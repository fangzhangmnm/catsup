// src/systems/api/document-model-api.ts —— 文件模型 API（document.*）对外怎么叫：每条命令的说明和参数的 schema；history 的两个动作的说明。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。这些原来写在元婴各处的命令登记里（src/document-model/asset-commands、dependency、expansion），
//   2026-12-05 搬到这里（user：「我觉得元婴的正确性是对api系统无知的」「参数的 schema搬到 APIRegistry 一起做」）：元婴里只剩「名字 → 程序」。
// 往元婴加一条命令 = 那边写程序、在同一个文件末尾往 DocumentModelCommandMap 登记它的参数类型；这里加一条 defineCommand（说明和参数的 schema）。
//   APIRegistry 建的时候对：文档里每条命令都得在某个模块里登记过，这里登记的每一条文档里都得有；编译的时候对：这里的参数和元婴的类型（文件末尾的 DOCUMENT_MODEL_TYPES_MATCH）。
// 改一条命令的参数的 schema、改名、删 = 这个模块的号要照规矩升（升 app 的版本号时 scripts/api-out-the-door.mts 对）。
// part.makeUnique 部件引擎工单第 3 刀（2026-12-05）搬进部件引擎 src/systems/parts/，这里不再有 part 这个模块。edited by Claude Opus 5.5
import { version } from "../../backward-compatibility/index.ts";
import type { DocumentModelCommandMap } from "../../document-model/command-registry/index.ts";
import type { Json, Numbers } from "../../document-model/undo/index.ts";
import { defineCommand, type ApiModule, type CommandMapOf, type CommandNamesOf } from "./registry.ts";

const V1 = version(1, 0, 0);
// document.asset 1.1.0（2026-12-09，绘制工单第 3 刀）：document.asset.addAttribute 的 spec.inherit 多一栏可以省的 interpolation、grown 多一个词 nan；老的叫法照样叫得通。
//   当天先照升号脚本的判法升成过 2.0.0，user：「改回minor」；脚本同一天改成认得「record 里只多了可以省的键 = minor」。
// document.asset 1.2.0（2026-12-10，绘制工单第 11 刀；user 12-09 批）：多两条命令 document.asset.createBlob、document.asset.editBlob。
// document.asset 2.1.0（2026-12-13，绘制工单第 28 刀；user 12-13 批）：document.asset.edit_blob 多一个可以省的 read（另外几样东西的内容递过去给被改的那一样读）。
// document.asset 2.2.0（2026-12-15，绘制工单第 82 刀；user 12-15 批）：document.asset.edit_blob 多一个可以省的 buffers（大块的数走并行的类型化数组，edit 照旧是纯 JSON）。
// document.asset 2.3.0（2026-12-16，绘制返工工单第 10 刀；user 12-16 批）：document.asset.set_attribute_values 的 values 可以有 NaN；这一列收不收由元婴照列的声明判（default_value 里有 null 的收；2026-12-17 之前是写了 grown: "nan" 的）。
// 2026-12-17（列的默认值工单第 3 刀；user 12-17 批）：spec.inheritance.grown 的词 empty、neighbour、nan → default_value、neighbour。并进改名那一轮还开着的 major，号不另动。
// document.asset 2.4.0（2026-12-17，绘制返工工单第 22 刀；user 12-17 批）：命令参数里能夹的类型化数组从四种收全（8、16、32 位整数各两种、Uint8ClampedArray、两种小数）；老的叫法照样叫得通。
//   每个模块里收数的数组的参数都跟着多收，只是读参数的规矩变宽，别的模块的号不为它动。
const ASSET_VERSION = version(2, 4, 0);   // 2.0.0（2026-12-11，改名施工；user 12-11 批）：命令名一律 snake_case、参数照用语规范改名；去向在 src/systems/api/name-changes.ts

const DOCUMENT_ASSET_COMMANDS = [
    defineCommand({ name: "document.asset.add",
      doc: "Adds a new asset with the given type and properties. A definition whose geometry_type is a registered geometry type gets that type's truth attributes (with no elements) in the same command.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
        type: { schema: { kind: "string" }, doc: "The asset type (one of the registered types)." },
        properties: { schema: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Its properties (default: none)." },
      } }),
    defineCommand({ name: "document.asset.add_attribute",
      doc: "Adds an attribute to one domain of an asset; if the asset has no such domain yet, makes it with no elements. Every element already in the domain gets the value the attribute declares for an element that comes from nothing (spec.default_value).",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        domain: { schema: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset." },
        spec: { schema: { kind: "record", fields: { name: { schema: { kind: "string" } }, type: { schema: { kind: "string" }, doc: "bool, enum, index, float_with_unit, int_with_unit, generic_float or generic_int; or unknown for a type this program does not know (then give store, and the type word in unknown_fields.type)." }, store: { schema: { kind: "string" }, optional: true, doc: "For type unknown: how each number is stored: f64, i32, u8 or bool." }, tuple_size: { schema: { kind: "number" }, optional: true, doc: "Numbers per element (default 1)." }, of: { schema: { kind: "string" }, optional: true, doc: "For type index: the kind of element the numbers point at." }, unit: { schema: { kind: "string" }, optional: true, doc: "For type float_with_unit / int_with_unit: the unit, one of the registered units (a dimensionless number says \"1\")." }, names: { schema: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "For type enum: the name of each value (value i is names[i])." }, inheritance: { schema: { kind: "record", fields: { merge: { schema: { kind: "string" }, doc: "When several elements merge into one: all, any, first or same." }, grown: { schema: { kind: "string" }, doc: "When an element grows next to another out of nothing: default_value (filled with the attribute's default_value) or neighbour (copied from the element next to it)." }, differ: { schema: { kind: "string" }, doc: "When the merged values differ: say or quiet." }, interpolation: { schema: { kind: "string" }, optional: true, doc: "When an element lies between several: linear (mixed by weight; float_with_unit / generic_float only) or nearest (the one with the most weight). Left out = filled in from the mesh's defaults, and said." } } }, optional: true, doc: "How its values are inherited. Left out on a mesh's point / corner / face / edge domain = filled in from the mesh's defaults (by domain and type), and the command says so." }, default_value: { schema: { kind: "list", of: { kind: "json" } }, optional: true, doc: "What an element gets when it comes from nothing and no value is given: tuple_size entries, each a number of the attribute's type (bool 0 / 1, enum the index of the name, index always -1) or null (NaN, meaning none; float_with_unit / generic_float only; an attribute with a null here may hold NaN). Left out = filled in by type (-1 for index, otherwise 0), and the command says so." }, unknown_fields: { schema: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Keys of its declaration this program does not read; kept as they are and written back to the file." } } }, doc: "The attribute." },
        values: { schema: { kind: "numbers", allowEmpty: true }, optional: true, doc: "Its values for the elements already there (elements x tuple_size); left out = every element gets the attribute's default_value." },
      } }),
    defineCommand({ name: "document.asset.add_elements",
      doc: "Adds elements to one domain of an asset; gives back their indices. The domain must already have an attribute.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        domain: { schema: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset." },
        count: { schema: { kind: "number" }, doc: "How many elements to add." },
        values: { schema: { kind: "map", keys: "string", of: { kind: "numbers", allowEmpty: true } }, optional: true, doc: "Attribute name to values for the new elements (count x that attribute's tuple_size); an attribute that is not given gets its default_value." },
      } }),
    defineCommand({ name: "document.asset.copy",
      doc: "Copies an asset (its properties, domains with their attributes, and blob) to a new guid. The copy points at what the original points at; so copying an asset that owns something (points at it with { own }) is refused by the rule one-owner: use document.asset.shallow_copy, which copies the owned things along.",
      params: {
        from: { schema: { kind: "guid" }, doc: "The asset to copy." },
        new_asset: { schema: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
      } }),
    defineCommand({ name: "document.asset.delete",
      doc: "Removes the given assets; their users are left pointing at nothing.",
      params: {
        assets: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "Assets in this file." },
      } }),
    defineCommand({ name: "document.asset.delete_attribute",
      doc: "Removes an attribute from one domain of an asset. Removing the last one removes the domain, and is refused while the domain still has elements.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        domain: { schema: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset." },
        attribute: { schema: { kind: "string" }, doc: "The attribute name." },
      } }),
    defineCommand({ name: "document.asset.delete_blob",
      doc: "Takes an asset's bytes away.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
      } }),
    defineCommand({ name: "document.asset.delete_elements",
      doc: "Removes elements from one domain of an asset; the domain stays even if it is left empty.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        domain: { schema: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset." },
        indices: { schema: { kind: "numbers", of: "i32" }, doc: "Element indices in that domain." },
      } }),
    defineCommand({ name: "document.asset.delete_geometry_metadata",
      doc: "Removes one note from an asset's geometry.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        key: { schema: { kind: "string" } },
      } }),
    defineCommand({ name: "document.asset.delete_unsupported_version_properties",
      doc: "Removes properties of an asset that this program carries without reading (their version is not one it knows): the carried content is dropped and the names become free again. Undoing brings the content back as it was.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        properties: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Property names held by content this program does not read." },
      } }),
    defineCommand({ name: "document.asset.delete_property_values",
      doc: "Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        at: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the container to write in (empty = the top)." },
        ids: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true }, doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list." },
        by: { schema: { kind: "string" }, optional: true, doc: "The id field when the container is a list of items with ids." },
        sub: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, optional: true, doc: "Path inside each child to the place actually written (default: the child itself)." },
      } }),
    defineCommand({ name: "document.asset.insert_property_items",
      doc: "Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        at: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the list." },
        by: { schema: { kind: "string" }, doc: "The id field of the list's items." },
        items: { schema: { kind: "list", of: { kind: "json" } }, doc: "The items to insert, in order." },
        before: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, optional: true, doc: "Insert before the item with this id (default: at the end)." },
      } }),
    defineCommand({ name: "document.asset.remap_users",
      doc: "Remaps users: references to each old asset are changed to the new one, in the given users or in every user of an old one.",
      params: {
        map: { schema: { kind: "map", keys: "guid", of: { kind: "guid" } }, doc: "Old asset guid to new asset guid; the old one may be gone, the new one must be in this file." },
        within: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "Only edit these users (default: every user of an old asset)." },
      } }),
    defineCommand({ name: "document.asset.set_attribute_values",
      doc: "Sets one attribute's values on the given elements (indices x tuple_size numbers, in the order of indices).",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        domain: { schema: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset." },
        attribute: { schema: { kind: "string" }, doc: "The attribute name." },
        indices: { schema: { kind: "numbers", of: "i32" }, doc: "Element indices in that domain." },
        values: { schema: { kind: "numbers", allowNaN: true }, doc: "indices x tuple_size numbers. NaN (no value) is accepted only in a Float64Array and only by an attribute whose default_value has a null." },
      } }),
    defineCommand({ name: "document.asset.set_blob",
      doc: "Puts bytes on an asset (or replaces its bytes entirely) as the kind written by range.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        format: { schema: { kind: "string" }, doc: "What the bytes are." },
        bytes: { schema: { kind: "numbers", of: "u8", allowEmpty: true } },
      } }),
    defineCommand({ name: "document.asset.create_blob",
      doc: "Puts new content of a registered kind on an asset (or replaces its content entirely); the kind is found by format, and spec is handed to that kind unread.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        format: { schema: { kind: "string" }, doc: "Which kind of content (a kind must be registered for this format)." },
        spec: { schema: { kind: "json" }, doc: "What to make; its meaning belongs to that kind of content." },
      } }),
    defineCommand({ name: "document.asset.edit_blob",
      doc: "Edits the inside of an asset's content; edit is handed to the content unread, and content that cannot be edited inside refuses.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset whose content to edit." },
        edit: { schema: { kind: "json" }, doc: "The edit; its meaning belongs to that kind of content. Plain JSON: the small, structured half. Large runs of numbers go in buffers." },
        buffers: { schema: { kind: "buffers" }, optional: true, doc: "Large runs of numbers for the edit, as typed arrays by name (integers of 8, 16 or 32 bits, signed or unsigned, Uint8ClampedArray, Float32Array or Float64Array); handed to the content unread, read-only and for this call only. Which names, of which type and length, belongs to that kind of content. Default: none." },
        read: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "Other assets in this file whose content is handed, read-only and for this call only, to the content being edited (in this order); each must have content and none may be the asset being edited. Whether the edit uses them belongs to that kind of content. Default: none." },
      } }),
    defineCommand({ name: "document.asset.set_blob_length",
      doc: "Changes the length of an asset's bytes (longer = zeros at the end); they must be the kind written by range.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        length: { schema: { kind: "number" } },
      } }),
    defineCommand({ name: "document.asset.set_blob_range",
      doc: "Writes bytes into an asset's bytes from offset on; they must be the kind written by range, and the range must lie within their length.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        offset: { schema: { kind: "number" } },
        bytes: { schema: { kind: "numbers", of: "u8" } },
      } }),
    defineCommand({ name: "document.asset.set_geometry_metadata",
      doc: "Sets one note on an asset's geometry (key to text).",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        key: { schema: { kind: "string" } },
        value: { schema: { kind: "string" } },
      } }),
    defineCommand({ name: "document.asset.set_property_values",
      doc: "Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two.",
      params: {
        asset: { schema: { kind: "guid" }, doc: "The asset to write." },
        at: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the container to write in (empty = the top)." },
        ids: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true }, doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list." },
        values: { schema: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per child, in the same order as ids." },
        value: { schema: { kind: "json" }, optional: true, doc: "One value for every child." },
        by: { schema: { kind: "string" }, optional: true, doc: "The id field when the container is a list of items with ids." },
        sub: { schema: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { schema: { kind: "string" } }, is: { schema: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, optional: true, doc: "Path inside each child to the place actually written (default: the child itself)." },
      } }),
    defineCommand({ name: "document.asset.shallow_copy",
      doc: "Shallow copy: copies only the listed assets, each to its new guid (properties, domains with their attributes, geometry metadata and blob). Among the copies, a user of a listed asset now uses its copy (both kinds of reference, { ref } and { own }, keep their kind); assets not listed keep being used as the originals (shared). What a listed asset owns (points at with { own }) must be listed too, level after level, because a thing can have only one owner: if something owned is left out nothing is copied and ownedNotCopied names what is missing (document.dependency.ownClosure gives the whole list). For a deep copy, list everything it uses (its dependency closure).",
      params: {
        pairs: { schema: { kind: "list", of: { kind: "tuple", of: [{ kind: "guid" }, { kind: "guid" }] } }, doc: "[old guid, new guid] pairs." },
      } }),
] as const;

const DOCUMENT_ASSET: ApiModule<CommandNamesOf<typeof DOCUMENT_ASSET_COMMANDS>> = {
  prefix: "document.asset", version: ASSET_VERSION, layer: "document-model", commands: DOCUMENT_ASSET_COMMANDS,
};

const DOCUMENT_PART_COMMANDS = [
    defineCommand({ name: "document.part.add",
      doc: "Adds one part to the owner's parts list, before the given part or at the end.",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        entry: { schema: { kind: "record", fields: { guid: { schema: { kind: "guid" } }, asset: { schema: { kind: "guid" }, doc: "The asset this part places." }, override: { schema: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "This part's own property values (each a dictionary of fields); each covers the property of the same name on the asset it uses." } } } },
        before: { schema: { kind: "string" }, optional: true, doc: "A part's guid (a non-empty string)." },
      } }),
    defineCommand({ name: "document.part.delete",
      doc: "Removes the given parts from the owner's parts list.",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
      } }),
    defineCommand({ name: "document.part.reorder",
      doc: "Changes the place of one part in its owner's parts list: just before `before`, or at the end if `before` is left out.",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        part: { schema: { kind: "string" }, doc: "A part's guid (a non-empty string)." },
        before: { schema: { kind: "string" }, optional: true, doc: "A part's guid (a non-empty string)." },
      } }),
    defineCommand({ name: "document.part.revert_property_override",
      doc: "Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped.",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        property: { schema: { kind: "string" }, doc: "The property name." },
      } }),
    defineCommand({ name: "document.part.set_asset",
      doc: "Makes the given parts place another asset.",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        asset: { schema: { kind: "guid" }, doc: "The asset the parts will place." },
      } }),
    defineCommand({ name: "document.part.set_owner",
      doc: "Gives one part a new owner: it goes to the end of the parts list of `new_owner`, keeping its guid and everything in it. `new_owner` must not be the current owner (to change the order, use document.part.reorder).",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        part: { schema: { kind: "string" }, doc: "A part's guid (a non-empty string)." },
        new_owner: { schema: { kind: "guid" }, doc: "The new owner (not the current one)." },
      } }),
    defineCommand({ name: "document.part.set_property",
      doc: "Sets one property on each of the given parts: one value per part (`values`), or one value for all of them (`value`); give exactly one of the two. It covers the property of the same name on the asset the part uses. A property value is a dictionary of fields, the same shape as on an asset (a single value is written as a dictionary with one field named value).",
      params: {
        owner: { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        property: { schema: { kind: "string" }, doc: "The property name." },
        values: { schema: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per part, in the same order." },
        value: { schema: { kind: "json" }, optional: true, doc: "One value for every part." },
      } }),
] as const;

const DOCUMENT_PART: ApiModule<CommandNamesOf<typeof DOCUMENT_PART_COMMANDS>> = {
  prefix: "document.part", version: version(2, 0, 0),   // 1.0.1（2026-12-09）：document.part.add、setProperty 拒只认定义上的 property（Registration.definitionOnly：modifiers、image_mapping、uv_policy；default_smooth_mode 2026-12-15 退役）
  layer: "document-model",
  commands: DOCUMENT_PART_COMMANDS,
};

/** 历史的两个动作：不是编辑命令，是文档的 undo / redo 两个口；只登记名字和说明。 */
const HISTORY: ApiModule<never> = {
  prefix: "history", version: V1, layer: "document-model", commands: [],
  actions: [
    { name: "history.undo", doc: "Undo the last committed gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." },
    { name: "history.redo", doc: "Redo the last undone gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." },
  ],
};

/** 文件模型 API 的模块。 */
export const DOCUMENT_MODEL_API = Object.freeze([DOCUMENT_ASSET, DOCUMENT_PART, HISTORY] as const);

// ---- 登记进 ApiCommandMap，并且和元婴自己写的参数类型对账（给 API 加类型的工单第 3 刀，2026-12-12 Claude Opus 5.5；工单 ai-docs/20261212-typed-api-workorder.md 第三节第 5 条）----
declare module "./registry.ts" {
  interface ApiCommandMap extends CommandMapOf<typeof DOCUMENT_ASSET_COMMANDS>, CommandMapOf<typeof DOCUMENT_PART_COMMANDS> {}
}

// 对账：元婴的 DocumentModelCommandMap（类型住在元婴各命令文件里）↔ 上面的声明推出来的参数类型。对不上 = 下面那一句编译不过，报的是对不上的命令名。
//   ① 命令名两边一字不差；② 每条命令的参数名一字不差、哪些可以省一字不差（record 里面一层一层同样）；
//   ③ 声明推出来的类型赋得进元婴那一份——只是元婴写的枚举词（ColumnSpec 的 type、inheritance 的几栏）先放宽成 string 再比：
//      schema 没有枚举这一种，这些词由写的面在运行时查（undo/arrays.ts 的 checkSpec）。
type Declared = CommandMapOf<typeof DOCUMENT_ASSET_COMMANDS> & CommandMapOf<typeof DOCUMENT_PART_COMMANDS>;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** 一模一样（不是「互相赋得进」：多一个可以省的键也算不一样）。只当下面 KeysMatch 的捷径用。 */
type Identical<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;
type OptionalKeys<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? K : never }[keyof T];
/** 字面量的词放宽成 string（数同理）；JSON、数的数组原样。 */
type WidenWords<T> = [Json] extends [T] ? T : T extends string ? string : T extends number ? number : T extends Numbers ? T
  : T extends readonly unknown[] ? { readonly [I in keyof T]: WidenWords<T[I]> } : T extends object ? { readonly [K in keyof T]: WidenWords<T[K]> } : T;
/** 键（和可不可以省）一层一层对得上。 */
type KeysMatch<A, B> = Identical<A, B> extends true ? true : [Json] extends [B] ? true
  : [B] extends [readonly (infer EB)[]] ? ([A] extends [readonly (infer EA)[]] ? KeysMatch<EA, EB> : false)
  : [B] extends [object] ? ([A] extends [object]
      ? (Same<keyof A, keyof B> extends true ? (Same<OptionalKeys<A>, OptionalKeys<B>> extends true
          ? ({ [K in keyof B]-?: KeysMatch<NonNullable<A[K & keyof A]>, NonNullable<B[K]>> }[keyof B] extends true ? true : false) : false) : false)
      : false)
  : true;
type Mismatched =
  | Exclude<keyof Declared, keyof DocumentModelCommandMap>
  | { [N in keyof DocumentModelCommandMap]: N extends keyof Declared
      ? (KeysMatch<Declared[N], DocumentModelCommandMap[N]> extends true ? (Declared[N] extends WidenWords<DocumentModelCommandMap[N]> ? never : N) : N)
      : N }[keyof DocumentModelCommandMap];
/** 编译时的断言：对得上 = true；对不上 = 这里红，类型里写着是哪几条命令。 */
const DOCUMENT_MODEL_TYPES_MATCH: [Mismatched] extends [never] ? true : Mismatched = true;
void DOCUMENT_MODEL_TYPES_MATCH;
