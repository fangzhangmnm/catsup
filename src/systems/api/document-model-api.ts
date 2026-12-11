// src/systems/api/document-model-api.ts —— 文件模型 API（document.*）对外怎么叫：每条命令的说明和参数的样子；history 的两个动作的说明。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。这些原来写在元婴各处的命令登记里（src/document-model/asset-commands、dependency、expansion），
//   2026-12-05 搬到这里（user：「我觉得元婴的正确性是对api系统无知的」「参数的样子搬到 APIRegistry 一起做」）：元婴里只剩「名字 → 程序」。
// 往元婴加一条命令 = 那边写程序，这里加一条说明和参数的样子（APIRegistry 建的时候对：文档里每条命令都得在某个模块里登记过，这里登记的每一条文档里都得有）。
// 改一条命令的参数的样子、改名、删 = 这个模块的号要照规矩升（升 app 的版本号时 scripts/api-out-the-door.mts 对）。
// part.makeUnique 部件引擎工单第 3 刀（2026-12-05）搬进部件引擎 src/systems/parts/，这里不再有 part 这个模块。edited by Claude Opus 5.5
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule } from "./registry.ts";

const V1 = version(1, 0, 0);
// document.asset 1.1.0（2026-12-09，绘制工单第 3 刀）：document.asset.addAttribute 的 spec.inherit 多一栏可以省的 interpolation、grown 多一个词 nan；老的叫法照样叫得通。
//   当天先照升号脚本的判法升成过 2.0.0，user：「改回minor」；脚本同一天改成认得「record 里只多了可以省的键 = minor」。
// document.asset 1.2.0（2026-12-10，绘制工单第 11 刀；user 12-09 批）：多两条命令 document.asset.createBlob、document.asset.editBlob。
const ASSET_VERSION = version(2, 0, 0);   // 2.0.0（2026-12-11，改名施工；user 12-11 批）：命令名一律 snake_case、参数照用语规范改名；去向在 src/systems/api/name-changes.ts

const DOCUMENT_ASSET: ApiModule = {
  prefix: "document.asset", version: ASSET_VERSION, layer: "document-model",
  commands: [
    { name: "document.asset.add",
      doc: "Adds a new asset with the given type and properties. A definition whose geometry_type is a registered geometry type gets that type's truth columns (with no rows) in the same command.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
        type: { shape: { kind: "string" }, doc: "The asset type (one of the registered types)." },
        properties: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Its properties (default: none)." },
      } },
    { name: "document.asset.add_attribute",
      doc: "Adds an attribute (column) to one table of an asset; if the asset has no table of that kind yet, makes one with no elements. Every element already in the table gets the value the column declares for an element that comes from nothing: NaN if spec.inheritance.grown is nan, otherwise the default (0, false, the first name; -1 for type index).",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        domain: { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." },
        spec: { shape: { kind: "record", fields: { name: { shape: { kind: "string" } }, type: { shape: { kind: "string" }, doc: "bool, enum, index, float_with_unit, int_with_unit, generic_float or generic_int; or unknown for a type this program does not know (then give store, and the type word in unknown_fields.type)." }, store: { shape: { kind: "string" }, optional: true, doc: "For type unknown: how each number is stored: f64, i32, u8 or bool." }, tuple_size: { shape: { kind: "number" }, optional: true, doc: "Numbers per element (default 1)." }, of: { shape: { kind: "string" }, optional: true, doc: "For type index: the kind of element the numbers point at." }, unit: { shape: { kind: "string" }, optional: true, doc: "For type float_with_unit / int_with_unit: the unit, one of the registered units (a dimensionless number says \"1\")." }, names: { shape: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "For type enum: the name of each value (value i is names[i])." }, inheritance: { shape: { kind: "record", fields: { merge: { shape: { kind: "string" }, doc: "When several elements merge into one: all, any, first or same." }, grown: { shape: { kind: "string" }, doc: "When an element grows next to another out of nothing: empty, neighbour, or nan (float_with_unit / generic_float only: filled with NaN, meaning none; such a column may hold NaN)." }, differ: { shape: { kind: "string" }, doc: "When the merged values differ: say or quiet." }, interpolation: { shape: { kind: "string" }, optional: true, doc: "When an element lies between several: linear (mixed by weight; float_with_unit / generic_float only) or nearest (the one with the most weight). Left out = filled in from the mesh's default table, and said." } } }, optional: true, doc: "How its values are inherited. Left out on a mesh's point / corner / face / edge table = filled in from the mesh's default table (by element kind and type), and the command says so." }, unknown_fields: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Keys of its declaration this program does not read; kept as they are and written back to the file." } } }, doc: "The attribute." },
        values: { shape: { kind: "numbers", allowEmpty: true }, optional: true, doc: "Its values for the elements already there (elements x tuple_size); left out = every element gets the default (0 / false; -1 for a row-number attribute)." },
      } },
    { name: "document.asset.add_elements",
      doc: "Adds elements (rows) to one table of an asset; gives back their row numbers. The table must already have an attribute.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        domain: { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." },
        count: { shape: { kind: "number" }, doc: "How many elements to add." },
        values: { shape: { kind: "map", keys: "string", of: { kind: "numbers", allowEmpty: true } }, optional: true, doc: "Attribute name to values for the new elements (count x that attribute's tuple_size); an attribute that is not given gets its default (0 / false; -1 for a row-number attribute)." },
      } },
    { name: "document.asset.copy",
      doc: "Copies an asset (its properties, tables and blob) to a new guid. The copy points at what the original points at; so copying an asset that owns something (points at it with { own }) is refused by the rule one-owner: use document.asset.shallow_copy, which copies the owned things along.",
      params: {
        from: { shape: { kind: "guid" }, doc: "The asset to copy." },
        new_asset: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
      } },
    { name: "document.asset.delete",
      doc: "Removes the given assets; their users are left pointing at nothing.",
      params: {
        assets: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "Assets in this file." },
      } },
    { name: "document.asset.delete_attribute",
      doc: "Removes an attribute (column) from one table of an asset. Removing the last one removes the table, and is refused while the table still has elements.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        domain: { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." },
        attribute: { shape: { kind: "string" }, doc: "The attribute (column) name." },
      } },
    { name: "document.asset.delete_blob",
      doc: "Takes an asset's bytes away.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
      } },
    { name: "document.asset.delete_elements",
      doc: "Removes elements (rows) from one table of an asset; the table stays even if it is left empty.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        domain: { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." },
        indices: { shape: { kind: "numbers", of: "i32" }, doc: "Row numbers in that table." },
      } },
    { name: "document.asset.delete_geometry_metadata",
      doc: "Removes one note from an asset's tables.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        key: { shape: { kind: "string" } },
      } },
    { name: "document.asset.delete_unsupported_version_properties",
      doc: "Removes properties of an asset that this program carries without reading (their version is not one it knows): the carried content is dropped and the names become free again. Undoing brings the content back as it was.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        properties: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Property names held by content this program does not read." },
      } },
    { name: "document.asset.delete_property_values",
      doc: "Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        at: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the container to write in (empty = the top)." },
        ids: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true }, doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list." },
        by: { shape: { kind: "string" }, optional: true, doc: "The id field when the container is a list of items with ids." },
        sub: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, optional: true, doc: "Path inside each child to the place actually written (default: the child itself)." },
      } },
    { name: "document.asset.insert_property_items",
      doc: "Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        at: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the list." },
        by: { shape: { kind: "string" }, doc: "The id field of the list's items." },
        items: { shape: { kind: "list", of: { kind: "json" } }, doc: "The items to insert, in order." },
        before: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, optional: true, doc: "Insert before the item with this id (default: at the end)." },
      } },
    { name: "document.asset.remap_users",
      doc: "Remaps users: references to each old asset are changed to the new one, in the given users or in every user of an old one.",
      params: {
        map: { shape: { kind: "map", keys: "guid", of: { kind: "guid" } }, doc: "Old asset guid to new asset guid; the old one may be gone, the new one must be in this file." },
        within: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "Only edit these users (default: every user of an old asset)." },
      } },
    { name: "document.asset.set_attribute_values",
      doc: "Sets one attribute's values on the given elements (indices x tuple_size numbers, in the order of indices).",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        domain: { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." },
        attribute: { shape: { kind: "string" }, doc: "The attribute (column) name." },
        indices: { shape: { kind: "numbers", of: "i32" }, doc: "Row numbers in that table." },
        values: { shape: { kind: "numbers" }, doc: "indices x tuple_size numbers." },
      } },
    { name: "document.asset.set_blob",
      doc: "Puts bytes on an asset (or replaces its bytes entirely) as the kind written by range.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        format: { shape: { kind: "string" }, doc: "What the bytes are." },
        bytes: { shape: { kind: "numbers", of: "u8", allowEmpty: true } },
      } },
    { name: "document.asset.create_blob",
      doc: "Puts new content of a registered kind on an asset (or replaces its content entirely); the kind is found by format, and spec is handed to that kind unread.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        format: { shape: { kind: "string" }, doc: "Which kind of content (a kind must be registered for this format)." },
        spec: { shape: { kind: "json" }, doc: "What to make; its meaning belongs to that kind of content." },
      } },
    { name: "document.asset.edit_blob",
      doc: "Edits the inside of an asset's content; edit is handed to the content unread, and content that cannot be edited inside refuses.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset whose content to edit." },
        edit: { shape: { kind: "json" }, doc: "The edit; its meaning belongs to that kind of content." },
      } },
    { name: "document.asset.set_blob_length",
      doc: "Changes the length of an asset's bytes (longer = zeros at the end); they must be the kind written by range.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        length: { shape: { kind: "number" } },
      } },
    { name: "document.asset.set_blob_range",
      doc: "Writes bytes into an asset's bytes from offset on; they must be the kind written by range, and the range must lie within their length.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        offset: { shape: { kind: "number" } },
        bytes: { shape: { kind: "numbers", of: "u8" } },
      } },
    { name: "document.asset.set_geometry_metadata",
      doc: "Sets one note on an asset's tables (key to text).",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        key: { shape: { kind: "string" } },
        value: { shape: { kind: "string" } },
      } },
    { name: "document.asset.set_property_values",
      doc: "Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two.",
      params: {
        asset: { shape: { kind: "guid" }, doc: "The asset to write." },
        at: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, doc: "Path from the top of the asset's properties to the container to write in (empty = the top)." },
        ids: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] }, unique: true }, doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list." },
        values: { shape: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per child, in the same order as ids." },
        value: { shape: { kind: "json" }, optional: true, doc: "One value for every child." },
        by: { shape: { kind: "string" }, optional: true, doc: "The id field when the container is a list of items with ids." },
        sub: { shape: { kind: "list", of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: { kind: "union", of: [{ kind: "string" }, { kind: "number" }] } } } }] }, allowEmpty: true }, optional: true, doc: "Path inside each child to the place actually written (default: the child itself)." },
      } },
    { name: "document.asset.shallow_copy",
      doc: "Shallow copy: copies only the listed assets, each to its new guid (properties, tables, table notes and blob). Among the copies, a user of a listed asset now uses its copy (both kinds of reference, { ref } and { own }, keep their kind); assets not listed keep being used as the originals (shared). What a listed asset owns (points at with { own }) must be listed too, level after level, because a thing can have only one owner: if something owned is left out nothing is copied and ownedNotCopied names what is missing (document.dependency.ownClosure gives the whole list). For a deep copy, list everything it uses (its dependency closure).",
      params: {
        pairs: { shape: { kind: "list", of: { kind: "tuple", of: [{ kind: "guid" }, { kind: "guid" }] } }, doc: "[old guid, new guid] pairs." },
      } },
  ],
};

const DOCUMENT_PART: ApiModule = {
  prefix: "document.part", version: version(2, 0, 0),   // 1.0.1（2026-12-09）：document.part.add、setProperty 拒只认定义上的 property（Registration.definitionOnly：modifiers、default_smooth_mode）
  layer: "document-model",
  commands: [
    { name: "document.part.add",
      doc: "Adds one part to the owner's parts list, before the given part or at the end.",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        entry: { shape: { kind: "record", fields: { guid: { shape: { kind: "guid" } }, asset: { shape: { kind: "guid" }, doc: "The asset this part places." }, override: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "This part's own property values (each a dictionary of fields); each covers the property of the same name on the asset it uses." } } } },
        before: { shape: { kind: "string" }, optional: true, doc: "A part's guid (a non-empty string)." },
      } },
    { name: "document.part.delete",
      doc: "Removes the given parts from the owner's parts list.",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
      } },
    { name: "document.part.reorder",
      doc: "Changes the place of one part in its owner's parts list: just before `before`, or at the end if `before` is left out.",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        part: { shape: { kind: "string" }, doc: "A part's guid (a non-empty string)." },
        before: { shape: { kind: "string" }, optional: true, doc: "A part's guid (a non-empty string)." },
      } },
    { name: "document.part.revert_property_override",
      doc: "Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped.",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        property: { shape: { kind: "string" }, doc: "The property name." },
      } },
    { name: "document.part.set_asset",
      doc: "Makes the given parts place another asset.",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        asset: { shape: { kind: "guid" }, doc: "The asset the parts will place." },
      } },
    { name: "document.part.set_owner",
      doc: "Gives one part a new owner: it goes to the end of the parts list of `new_owner`, keeping its guid and everything in it. `new_owner` must not be the current owner (to change the order, use document.part.reorder).",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        part: { shape: { kind: "string" }, doc: "A part's guid (a non-empty string)." },
        new_owner: { shape: { kind: "guid" }, doc: "The new owner (not the current one)." },
      } },
    { name: "document.part.set_property",
      doc: "Sets one property on each of the given parts: one value per part (`values`), or one value for all of them (`value`); give exactly one of the two. It covers the property of the same name on the asset the part uses. A property value is a dictionary of fields, the same shape as on an asset (a single value is written as a dictionary with one field named value).",
      params: {
        owner: { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." },
        parts: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." },
        property: { shape: { kind: "string" }, doc: "The property name." },
        values: { shape: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per part, in the same order." },
        value: { shape: { kind: "json" }, optional: true, doc: "One value for every part." },
      } },
  ],
};

/** 历史的两个动作：不是编辑命令，是文档的 undo / redo 两个口；只登记名字和说明。 */
const HISTORY: ApiModule = {
  prefix: "history", version: V1, layer: "document-model", commands: [],
  actions: [
    { name: "history.undo", doc: "Undo the last committed gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." },
    { name: "history.redo", doc: "Redo the last undone gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." },
  ],
};

/** 文件模型 API 的模块。 */
export const DOCUMENT_MODEL_API: readonly ApiModule[] = Object.freeze([DOCUMENT_ASSET, DOCUMENT_PART, HISTORY]);
