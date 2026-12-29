# 命令清单

<!-- 生成物：scripts/gen-commands.mts 照 APIRegistry 写的，不手改；过期 = test/command-replay.test.ts 红。 -->

一共 157 条，按程序在哪一层分三段，段里照名字排；最后一段是历史的 2 个动作，不是命令。参数不是字典、多出来的键、少了必有的键、样子不对，APIRegistry 先拒（说一句 badArgs，「<名字>: …」），什么都没写；样子之外的检查（在不在、重没重）在各条命令自己里。

参数的样子（十二种）：guid = 小写 8-4-4-4-12；string = 非空的字符串；number；boolean；json = 任何 JSON；list = 清单，默认非空（「可以空」另写；「不许重」= 里面不许有一样的）；map = 字典，键是 guid 或 string，默认非空（「可以空」另写）；tuple = 定长的清单，一格一种样子；record = 固定键的字典（多出来的键、少了必有的键都不对；带 ? 的键可省）；a | b = 几种样子里合上一种就算对；numbers<f64 / f32 / i32 / u8> = 数的数组（类型化数组或者普通的数的清单）；buffers = 名字 → 类型化数组的字典，只看是哪种数组、不看里面的数。类型化数组收这几种：8、16、32 位的整数（有符号、无符号）、Uint8ClampedArray、Float32Array、Float64Array。

## 模块和号

号是三个数，意思和文件协议的一样；管的是对外的样子（名字、参数）。删了、改名、参数的样子变了 = 这个模块升 major；加了命令、加了可以省的参数 = 升 minor。只在升 app 的版本号的时候对一次。

API 总的号：2.3.0

- `asset` 1.0.0（系统层）
- `auto_uv` 1.6.0（系统层）
- `document.asset` 2.4.0（文件模型 API）
- `document.part` 2.0.0（文件模型 API）
- `history` 1.0.0（文件模型 API）
- `mesh` 2.1.3（系统层）
- `modifier` 2.3.0（系统层）
- `paint` 3.15.0（系统层）
- `part` 2.3.0（系统层）
- `selection` 2.5.0（系统层）
- `uv` 2.3.0（系统层）
- `doc` 2.0.0（在文档外面）

## 文件模型 API（29 条）

元婴对外的一层：正确性由元婴保证（写的面当场拒、每条命令之后查规矩）。用户态、MCP 可以直接叫。

### document.asset.add

Adds a new asset with the given type and properties. A definition whose geometry_type is a registered geometry type gets that type's truth attributes (with no elements) in the same command.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The new asset's guid (not in this file yet).
  - `type`（必有）：string — The asset type (one of the registered types).
  - `properties`（可省）：map string → json（可以空） — Its properties (default: none).

### document.asset.add_attribute

Adds an attribute to one domain of an asset; if the asset has no such domain yet, makes it with no elements. Every element already in the domain gets the value the attribute declares for an element that comes from nothing (spec.default_value).

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which domain of the asset.
  - `spec`（必有）：record { name, type, store?, tuple_size?, of?, unit?, names?, inheritance?, default_value?, unknown_fields? } — The attribute.
    - `name`（必有）：string
    - `type`（必有）：string — bool, enum, index, float_with_unit, int_with_unit, generic_float or generic_int; or unknown for a type this program does not know (then give store, and the type word in unknown_fields.type).
    - `store`（可省）：string — For type unknown: how each number is stored: f64, i32, u8 or bool.
    - `tuple_size`（可省）：number — Numbers per element (default 1).
    - `of`（可省）：string — For type index: the kind of element the numbers point at.
    - `unit`（可省）：string — For type float_with_unit / int_with_unit: the unit, one of the registered units (a dimensionless number says "1").
    - `names`（可省）：list of string（不许重） — For type enum: the name of each value (value i is names[i]).
    - `inheritance`（可省）：record { merge, grown, differ, interpolation? } — How its values are inherited. Left out on a mesh's point / corner / face / edge domain = filled in from the mesh's defaults (by domain and type), and the command says so.
      - `merge`（必有）：string — When several elements merge into one: all, any, first or same.
      - `grown`（必有）：string — When an element grows next to another out of nothing: default_value (filled with the attribute's default_value) or neighbour (copied from the element next to it).
      - `differ`（必有）：string — When the merged values differ: say or quiet.
      - `interpolation`（可省）：string — When an element lies between several: linear (mixed by weight; float_with_unit / generic_float only) or nearest (the one with the most weight). Left out = filled in from the mesh's defaults, and said.
    - `default_value`（可省）：list of json — What an element gets when it comes from nothing and no value is given: tuple_size entries, each a number of the attribute's type (bool 0 / 1, enum the index of the name, index always -1) or null (NaN, meaning none; float_with_unit / generic_float only; an attribute with a null here may hold NaN). Left out = filled in by type (-1 for index, otherwise 0), and the command says so.
    - `unknown_fields`（可省）：map string → json（可以空） — Keys of its declaration this program does not read; kept as they are and written back to the file.
  - `values`（可省）：numbers<f64>（可以空） — Its values for the elements already there (elements x tuple_size); left out = every element gets the attribute's default_value.

### document.asset.add_elements

Adds elements to one domain of an asset; gives back their indices. The domain must already have an attribute.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which domain of the asset.
  - `count`（必有）：number — How many elements to add.
  - `values`（可省）：map string → numbers<f64>（可以空） — Attribute name to values for the new elements (count x that attribute's tuple_size); an attribute that is not given gets its default_value.

### document.asset.copy

Copies an asset (its properties, domains with their attributes, and blob) to a new guid. The copy points at what the original points at; so copying an asset that owns something (points at it with { own }) is refused by the rule one-owner: use document.asset.shallow_copy, which copies the owned things along.

- 模块：document.asset
- 参数：
  - `from`（必有）：guid — The asset to copy.
  - `new_asset`（必有）：guid — The new asset's guid (not in this file yet).

### document.asset.create_blob

Puts new content of a registered kind on an asset (or replaces its content entirely); the kind is found by format, and spec is handed to that kind unread.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `format`（必有）：string — Which kind of content (a kind must be registered for this format).
  - `spec`（必有）：json — What to make; its meaning belongs to that kind of content.

### document.asset.delete

Removes the given assets; their users are left pointing at nothing.

- 模块：document.asset
- 参数：
  - `assets`（必有）：list of guid（不许重） — Assets in this file.

### document.asset.delete_attribute

Removes an attribute from one domain of an asset. Removing the last one removes the domain, and is refused while the domain still has elements.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which domain of the asset.
  - `attribute`（必有）：string — The attribute name.

### document.asset.delete_blob

Takes an asset's bytes away.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.

### document.asset.delete_elements

Removes elements from one domain of an asset; the domain stays even if it is left empty.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which domain of the asset.
  - `indices`（必有）：numbers<i32> — Element indices in that domain.

### document.asset.delete_geometry_metadata

Removes one note from an asset's geometry.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `key`（必有）：string

### document.asset.delete_property_values

Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `at`（必有）：list of string | record { by, is }（可以空） — Path from the top of the asset's properties to the container to write in (empty = the top).
  - `ids`（必有）：list of string | number（不许重） — The children of that container: keys of a dictionary, or ids (by `by`) of items in a list.
  - `by`（可省）：string — The id field when the container is a list of items with ids.
  - `sub`（可省）：list of string | record { by, is }（可以空） — Path inside each child to the place actually written (default: the child itself).

### document.asset.delete_unsupported_version_properties

Removes properties of an asset that this program carries without reading (their version is not one it knows): the carried content is dropped and the names become free again. Undoing brings the content back as it was.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `properties`（必有）：list of string（不许重） — Property names held by content this program does not read.

### document.asset.edit_blob

Edits the inside of an asset's content; edit is handed to the content unread, and content that cannot be edited inside refuses.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset whose content to edit.
  - `edit`（必有）：json — The edit; its meaning belongs to that kind of content. Plain JSON: the small, structured half. Large runs of numbers go in buffers.
  - `buffers`（可省）：buffers — Large runs of numbers for the edit, as typed arrays by name (integers of 8, 16 or 32 bits, signed or unsigned, Uint8ClampedArray, Float32Array or Float64Array); handed to the content unread, read-only and for this call only. Which names, of which type and length, belongs to that kind of content. Default: none.
  - `read`（可省）：list of guid（不许重） — Other assets in this file whose content is handed, read-only and for this call only, to the content being edited (in this order); each must have content and none may be the asset being edited. Whether the edit uses them belongs to that kind of content. Default: none.

### document.asset.insert_property_items

Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `at`（必有）：list of string | record { by, is }（可以空） — Path from the top of the asset's properties to the list.
  - `by`（必有）：string — The id field of the list's items.
  - `items`（必有）：list of json — The items to insert, in order.
  - `before`（可省）：string | number — Insert before the item with this id (default: at the end).

### document.asset.remap_users

Remaps users: references to each old asset are changed to the new one, in the given users or in every user of an old one.

- 模块：document.asset
- 参数：
  - `map`（必有）：map guid → guid — Old asset guid to new asset guid; the old one may be gone, the new one must be in this file.
  - `within`（可省）：list of guid（不许重） — Only edit these users (default: every user of an old asset).

### document.asset.set_attribute_values

Sets one attribute's values on the given elements (indices x tuple_size numbers, in the order of indices).

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which domain of the asset.
  - `attribute`（必有）：string — The attribute name.
  - `indices`（必有）：numbers<i32> — Element indices in that domain.
  - `values`（必有）：numbers<f64> — indices x tuple_size numbers. NaN (no value) is accepted only in a Float64Array and only by an attribute whose default_value has a null.

### document.asset.set_blob

Puts bytes on an asset (or replaces its bytes entirely) as the kind written by range.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `format`（必有）：string — What the bytes are.
  - `bytes`（必有）：numbers<u8>（可以空）

### document.asset.set_blob_length

Changes the length of an asset's bytes (longer = zeros at the end); they must be the kind written by range.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `length`（必有）：number

### document.asset.set_blob_range

Writes bytes into an asset's bytes from offset on; they must be the kind written by range, and the range must lie within their length.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `offset`（必有）：number
  - `bytes`（必有）：numbers<u8>

### document.asset.set_geometry_metadata

Sets one note on an asset's geometry (key to text).

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `key`（必有）：string
  - `value`（必有）：string

### document.asset.set_property_values

Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `at`（必有）：list of string | record { by, is }（可以空） — Path from the top of the asset's properties to the container to write in (empty = the top).
  - `ids`（必有）：list of string | number（不许重） — The children of that container: keys of a dictionary, or ids (by `by`) of items in a list.
  - `values`（可省）：list of json — One value per child, in the same order as ids.
  - `value`（可省）：json — One value for every child.
  - `by`（可省）：string — The id field when the container is a list of items with ids.
  - `sub`（可省）：list of string | record { by, is }（可以空） — Path inside each child to the place actually written (default: the child itself).

### document.asset.shallow_copy

Shallow copy: copies only the listed assets, each to its new guid (properties, domains with their attributes, geometry metadata and blob). Among the copies, a user of a listed asset now uses its copy (both kinds of reference, { ref } and { own }, keep their kind); assets not listed keep being used as the originals (shared). What a listed asset owns (points at with { own }) must be listed too, level after level, because a thing can have only one owner: if something owned is left out nothing is copied and ownedNotCopied names what is missing (document.dependency.ownClosure gives the whole list). For a deep copy, list everything it uses (its dependency closure).

- 模块：document.asset
- 参数：
  - `pairs`（必有）：list of tuple [guid, guid] — [old guid, new guid] pairs.

### document.part.add

Adds one part to the owner's parts list, before the given part or at the end.

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `entry`（必有）：record { guid, asset, override? }
    - `guid`（必有）：guid
    - `asset`（必有）：guid — The asset this part places.
    - `override`（可省）：map string → json（可以空） — This part's own property values (each a dictionary of fields); each covers the property of the same name on the asset it uses.
  - `before`（可省）：string — A part's guid (a non-empty string).

### document.part.delete

Removes the given parts from the owner's parts list.

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.

### document.part.reorder

Changes the place of one part in its owner's parts list: just before `before`, or at the end if `before` is left out.

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — A part's guid (a non-empty string).
  - `before`（可省）：string — A part's guid (a non-empty string).

### document.part.revert_property_override

Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped.

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `property`（必有）：string — The property name.

### document.part.set_asset

Makes the given parts place another asset.

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `asset`（必有）：guid — The asset the parts will place.

### document.part.set_owner

Gives one part a new owner: it goes to the end of the parts list of `new_owner`, keeping its guid and everything in it. `new_owner` must not be the current owner (to change the order, use document.part.reorder).

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — A part's guid (a non-empty string).
  - `new_owner`（必有）：guid — The new owner (not the current one).

### document.part.set_property

Sets one property on each of the given parts: one value per part (`values`), or one value for all of them (`value`); give exactly one of the two. It covers the property of the same name on the asset the part uses. A property value is a dictionary of fields, the same shape as on an asset (a single value is written as a dictionary with one field named value).

- 模块：document.part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `property`（必有）：string — The property name.
  - `values`（可省）：list of json — One value per part, in the same order.
  - `value`（可省）：json — One value for every part.

## 系统层（128 条）

一条系统层的命令 = 一段程序：拿到的只有读的入口、「叫一条命令」和开着的命令的把手（只绑着点名的几样东西的表），拿不到元婴的写入口。

### asset.delete_orphans

Delete definitions and images that nothing in use points at. The list is explicit and checked first: if one of them is in use (reachable from anything that is not a definition or an image), nothing is deleted (notOrphan). If the file holds data this version can't read, nothing is deleted (unreadableData), because that data may point at things. Returns { deleted }.

- 模块：asset
- 参数：
  - `assets`（必有）：list of guid（不许重） — The definitions and images to delete.

### auto_uv.delete_policy

Forgets a UV map: removes its entry from the definition's property uv_policy (whatever its method, manual included), and the face attribute the entry reads its density scale from, unless another entry reads it too. The property goes away with its last entry. The UVs themselves are not touched. No entry = nothing to do. Returns { deleted }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.

### auto_uv.delete_uvs

Deletes the UVs of the given faces (uv.delete_uvs) when this UV map is given to auto uv: they have no UVs afterwards and get new ones when next painted. Which faces, and why, is the caller's business; what is painted there is not looked at. The faces themselves and images stay. A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual. Returns { deleted: the given faces that had UVs }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（必有）：numbers<i32> — The faces whose UVs to delete (element indices).

### auto_uv.faces_arrived

What auto uv declares for faces that arrived in another definition (called by the orchestrating commands; the face attributes were already copied as numbers): for every UV map whose uv_policy entry in the source names a density scale attribute, the entry here names it too, so the scales that came along count. A UV map with no entry here gets the source's entry; an entry here that names another attribute is left as it is. No UVs change. Takes no options.

- 模块：auto_uv
- 参数：
  - `from`（必有）：guid — The definition the faces came from.
  - `dest`（必有）：guid — The definition they are in now.
  - `faces`（必有）：list of number（可以空） — The faces in dest (element indices).
  - `moved`（必有）：boolean — true = the faces are gone from the source (separate); false = the source still has them. Not used.
  - `options`（可省）：json — Not used.

### auto_uv.pack

Packs charts by the UV map's policy: moves the charts of the given faces to free places in the atlas by whole texels (uv.pack), keeping pack.margin texels between charts, with the method and margin of the UV map's uv_policy entry. Faces not given stay exactly where they are. With no faces given, every chart is repacked from an empty atlas (the atlas is packed tight). A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual; no pack.margin: noMargin. Returns { moved: the faces whose UVs changed; shifts: how far each moved (uv.pack's) }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs.

### auto_uv.receive

Takes in faces that came from another definition with their UVs (merge, explode, separate; with from given, the UV map's uv_policy entry comes along when there is none here): moves only the charts of these faces, each by whole texels only, to free places in the atlas clear of every other chart, which stays exactly where it is (uv.pack of the given faces, with the method and pack.margin of the UV map's uv_policy entry). Charts are not rescaled or unwrapped again, so the two definitions may keep different texel densities. Given faces that have no UVs in this UV map are left without UVs (auto uv is lazy: they get UVs when first painted). A UV map with no uv_policy entry: the command does nothing and says uvPolicyNotAssigned; method manual: uvPolicyManual; no pack.margin: noMargin. Returns { moved: the faces whose UVs changed; shifts: how far each moved (uv.pack's); left: the given faces that have no UVs }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（必有）：numbers<i32> — The faces that came in (element indices).
  - `from`（可省）：guid — The definition the faces came from. When this UV map has no uv_policy entry here and has one there, that entry is copied here first (the UV map came along with the faces, so its policy comes along too). An entry that is already here is never changed.

### auto_uv.set_texel_density_scale

Sets how much finer or coarser than the rest the given faces are: a number per face in a face attribute that multiplies the texel_density of the uv_policy entry. Give times (multiplies what each face has now) or texel_density_scale (the same value for all), not both. Every UV map given that auto uv manages reads the attribute its entry names (unwrap.texel_density_scale_attribute); an entry that names none gets texel_density_scale written there, and the attribute is made with 1 on every face when it is not there. UV maps edited by hand or without an entry are left out; if none is left the command does nothing and says why. No UVs change: unwrap the faces again (auto_uv.unwrap_pack) or use paint.set_texel_density_scale. Returns { uv_maps: the UV maps that read the scale; changed: the faces whose scale changed; coarser: those that went down }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_maps`（必有）：list of string（不许重） — The UV maps (corner attributes) whose density follows the scale.
  - `faces`（必有）：numbers<i32> — The faces (element indices).
  - `times`（可省）：number — Multiplies the scale each face has now. A positive number.
  - `texel_density_scale`（可省）：number — The scale every face given gets. A positive number; 1 = the same density as the rest.

### auto_uv.unwrap_pack

Gives faces UVs by the UV map's policy: unwraps and packs the given faces (uv.unwrap_pack) with the method, texel_density and pack.margin of the UV map's entry in the definition's property uv_policy (one entry per UV map). method and texel_density given here are used and written into the entry in the same step (the entry is made with pack.margin 1 when the UV map is first given to auto uv). A UV map with no entry is not given to auto uv: the command does nothing and says uvPolicyNotAssigned. Method manual: nothing is done (uvPolicyManual, unless manual was given just now, which records it). No texel_density: noDensity. When the entry has unwrap.texel_density_scale_attribute, each face is unwrapped at texel_density times its value in that face attribute (a face without a positive value there: nothing is done, densityScaleNotRight). Faces not given stay exactly where they are. Pixels are not its business: the caller compares the UV map before and after. Returns { placed: the faces written }.

- 模块：auto_uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces that need UVs (element indices). Default: every face that has no UVs in this UV map.
  - `method`（可省）：string — manual: auto uv does not touch this UV map; the UVs are edited by hand. Any other word: the UV system's unwrap method (per_face: each face becomes one chart). Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry.
  - `texel_density`（可省）：number — Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity.
  - `times`（可省）：number — Multiplies the density for this call only; it is not remembered. Default: 1.

### mesh.add_primitive

Adds a primitive (box, plane, cylinder, cone, sphere, circle loop, square loop) to the freeform geometry; lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `kind`（必有）：string — One of box, plane, cylinder, cone, sphere, circle_loop, square_loop.
  - `frame`（必有）：record { o, x, y, z } — Where it goes: origin o and the three axes x, y, z, in meters.
    - `o`（必有）：tuple [number, number, number]
    - `x`（必有）：tuple [number, number, number]
    - `y`（必有）：tuple [number, number, number]
    - `z`（必有）：tuple [number, number, number]
  - `size`（必有）：tuple [number, number, number] — Box: width, depth, height; cylinder / cone: radius, radius, height; sphere: radius x3; plane / square loop: width, depth, 0; circle loop: x radius, y radius, 0.
  - `segments`（可省）：number — Segments around for round kinds (3 to 1024; default 16).

### mesh.bevel_edges

Bevels edges the way Blender's Bevel (affect edges) does, ported from bmesh_bevel.cc: every width type, profile, miter, corner fill and clamp option. Width in meters (percent: 0 to 100).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Indices of the edges to bevel.
  - `width`（必有）：number — Bevel amount (more than 0): meters, or percent when offset_type is percent.
  - `offset_type`（可省）：string — How width is measured, as Blender's Width Type: offset (default) | width | depth | percent | absolute.
  - `segments`（可省）：number — Segments across the bevel (1 to 1000; default 1).
  - `profile`（可省）：number — Profile shape 0 to 1 (default 0.5 = round; 1 = square; below 0.25 = concave).
  - `custom_profile`（可省）：json — Custom profile: [[x, y], ...] polyline from (1, 0) to (0, 1), sampled evenly by length; replaces the superellipse.
  - `clamp_overlap`（可省）：boolean — Clamp the width so the bevel does not overlap (default false, as in Blender).
  - `loop_slide`（可省）：boolean — Prefer sliding along edges over even widths (default true).
  - `mark_seam`（可省）：boolean — Extend seams across the bevel (default false).
  - `mark_sharp`（可省）：boolean — Extend sharp edges across the bevel (default false).
  - `miter_outer`（可省）：string — Outer miter: sharp (default) | patch | arc.
  - `miter_inner`（可省）：string — Inner miter: sharp (default) | arc.
  - `spread`（可省）：number — Inner arc miter spread, meters (default 0.1).
  - `vmesh_method`（可省）：string — Corner fill: adj (grid fill, default) | cutoff.
  - `material_slot`（可省）：number — Material slot for the new faces; -1 (default) = take it from the faces next to them.

### mesh.bevel_points

Bevels points the way Blender's Bevel (affect vertices) does, ported from bmesh_bevel.cc. Width in meters (percent: 0 to 100).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points to bevel.
  - `width`（必有）：number — Bevel amount (more than 0): meters, or percent when offset_type is percent.
  - `offset_type`（可省）：string — How width is measured, as Blender's Width Type: offset (default) | width | depth | percent | absolute.
  - `segments`（可省）：number — Segments across the bevel (1 to 1000; default 1).
  - `profile`（可省）：number — Profile shape 0 to 1 (default 0.5 = round; 1 = square; below 0.25 = concave).
  - `custom_profile`（可省）：json — Custom profile: [[x, y], ...] polyline from (1, 0) to (0, 1), sampled evenly by length; replaces the superellipse.
  - `clamp_overlap`（可省）：boolean — Clamp the width so the bevel does not overlap (default false, as in Blender).
  - `loop_slide`（可省）：boolean — Prefer sliding along edges over even widths (default true).
  - `mark_seam`（可省）：boolean — Extend seams across the bevel (default false).
  - `mark_sharp`（可省）：boolean — Extend sharp edges across the bevel (default false).
  - `miter_outer`（可省）：string — Outer miter: sharp (default) | patch | arc.
  - `miter_inner`（可省）：string — Inner miter: sharp (default) | arc.
  - `spread`（可省）：number — Inner arc miter spread, meters (default 0.1).
  - `vmesh_method`（可省）：string — Corner fill: adj (grid fill, default) | cutoff.
  - `material_slot`（可省）：number — Material slot for the new faces; -1 (default) = take it from the faces next to them.

### mesh.bisect

Cuts the whole geometry along one coordinate plane of its own frame (Blender Bisect): edges and faces that cross the plane are split there, the new points lie exactly on it. clear removes everything on one side (what lies on the plane stays); the cut is left open, no cap. Nothing is selected or deselected.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `axis`（必有）：string — x | y | z: the plane is where this coordinate is 0.
  - `clear`（可省）：string — positive | negative: also delete the faces, edges and points on that side of the plane. Left out: only cut.

### mesh.bridge_edge_loops

Bridges two or more edge loops with faces, the way Blender's Bridge Edge Loops does (bmo_bridge.cc): loops are ordered and paired as Blender does; loops of different lengths are joined with triangles, then beautified; with faces given, they are removed and their boundary loops are bridged. Does nothing when a loop forks or open and closed loops are mixed (Blender skips or joins those). Can merge the loops instead, and cut the bridge like Subdivide Edge-Ring.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of the selected edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of the selected faces (removed, and their boundary used; their edges count as selected).
  - `type`（可省）：string — How several loops connect: single (default; one after another, Blender's Open Loop) | closed (last back to first, three loops or more) | pairs (two by two).
  - `merge`（可省）：boolean — Merge each pair of loops into one instead of making faces (default false; loops need the same number of points).
  - `merge_factor`（可省）：number — With merge: where the merged loop goes, 0 = first loop, 1 = second (default 0.5).
  - `twist`（可省）：number — For closed loops: shift which points connect by this many (-1000 to 1000; default 0).
  - `cuts`（可省）：number — Cut the bridge this many times (0 to 1000; default 0). Blender's number_cuts.
  - `interpolation`（可省）：string — Where the cuts go: path (default; along a curve between the loop centers, Blend Path) | surface (each bridge edge curves with the surfaces at its ends, Blend Surface) | linear.
  - `smoothness`（可省）：number — How much the cuts curve (0 to 1000; default 1).
  - `profile_shape`（可省）：string — Shape of the size change along the bridge: smooth (default) | sphere | root | inverse_square | sharp | linear.
  - `profile_factor`（可省）：number — How much the cut loops shrink (< 0) or grow (> 0) in the middle (-1000 to 1000; default 0).

### mesh.curve

Turns loops into smooth curves (LoopTools Curve): along each loop through a given point, the given points are the knots and the other points move onto a spline through them. A fully given loop works on the loops across it instead.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the knots.
  - `interpolation`（可省）：string — "cubic" (default) or "linear".
  - `regular`（可省）：boolean — Space the moved points evenly (default true).
  - `boundaries`（可省）：boolean — Only change the part of each loop between its first and last given point (default false).
  - `restriction`（可省）：string — "none" (default), "extrude" (points only move out along their normal) or "indent" (only in).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.delete_elements

Deletes points / edges / faces the way Blender's Delete menu does: a face goes with its corners, an edge no face goes along any more goes with it, and points left with no edge or face go too.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `only`（可省）：boolean — Delete just these and leave everything else behind (default false). Faces: Blender's Only Faces (their edges and points stay). Edges: Blender's Only Edges & Faces (the faces along them go, their points stay). Points cannot be given with it.

### mesh.delete_loose

Deletes the loose ones among what is given, the way Blender's Delete Loose does: faces that share no edge with another face, edges with no face, points with no edge. Faces first, then edges, then points.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.

### mesh.dissolve

Dissolves points / edges / faces the way Blender's Dissolve Vertices / Edges / Faces do (bmo_dissolve.cc): removes them and joins what was around them, without leaving a hole. Points first, then edges, then faces.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `use_points`（可省）：boolean — Also dissolve points left with exactly two edges. Edges: default true; faces: default false. Blender's use_verts.
  - `face_split`（可省）：boolean — Points and edges: first split the corners off the surrounding faces, so those faces are not joined into one (default false). Blender's use_face_split.
  - `boundary_tear`（可省）：boolean — Points only: on an open border, remove the corner instead of joining across it (default false). Blender's use_boundary_tear.
  - `angle_threshold`（可省）：number — Edges only: with use_points, do not dissolve a point where its two edges turn by more than this, radians (0 to pi; default pi = no limit). Blender's angle_threshold.

### mesh.dissolve_degenerate

Dissolves degenerate geometry among the given edges, the way Blender's Degenerate Dissolve does: collapses edges shorter than the distance and clips face corners that have folded flat onto a line.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Indices of the edges to look among.
  - `distance`（可省）：number — Shorter than this counts as zero, meters (more than 0; default 0.0001, as in Blender). Blender's threshold.

### mesh.dissolve_limited

Limited dissolve, the way Blender's Limited Dissolve does (bmesh_decimate_dissolve.cc): joins faces across the given edges where they are nearly flat, then removes the given points where their two edges are nearly straight.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `angle_limit`（可省）：number — Max angle, radians (0 to pi; default 5 degrees; more than 90 degrees counts as 90, as in Blender). Blender's angle_limit.
  - `dissolve_boundaries`（可省）：boolean — Remove every given point that has exactly two edges, whatever the angle (default false). Blender's use_dissolve_boundaries.
  - `delimit`（可省）：json — What stops faces from joining: a list of "normal" (faces wound opposite ways), "material", "uv_seam", "sharp". Default ["normal"], as in Blender.

### mesh.duplicate

Duplicates points / edges / faces the way Blender's Duplicate does (MESH_OT_duplicate; bmesh duplicate): each given element gets a copy in place, not connected to the original; a face brings its edges and points, an edge its two points; every attribute is copied. Without dest: inside the same geometry; then, as in Blender, everything is deselected and the copies are selected; the active element moves to its copy. With dest (bmesh duplicate's dest: 'optionally into a destination mesh'): the copies go into dest's mesh; point positions go through route, every other attribute is copied as the numbers it holds; index attributes follow the copies (an element not copied along = -1); an attribute dest lacks is added with its declaration, an attribute declared differently on the two sides refuses the whole command (columnMismatch). The source's selection stays; in dest everything is deselected and the copies are selected. Returns the copies' rows (with dest: rows in dest).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `dest`（可省）：guid — The definition whose mesh gets the copies (default: the same geometry).
  - `route`（可省）：record { up?, down? } — Only with dest: the way from this geometry's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### mesh.duplicate_all

Duplicates the whole geometry of this asset (every point, edge and face) into dest's mesh: what mesh.duplicate with dest does, with nothing to name. Point positions go through route, every other attribute is copied as it is; in dest everything is deselected and the copies are selected. A geometry with nothing in it = nothing is done.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `dest`（必有）：guid — The definition whose mesh gets the copies.
  - `route`（可省）：record { up?, down? } — The way from this geometry's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### mesh.duplicate_move

Duplicate and move, the way Blender's Add Duplicate does (MESH_OT_duplicate_move = MESH_OT_duplicate, then TRANSFORM_OT_translate): duplicates as mesh.duplicate does, then moves the copies by value. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `value`（可省）：tuple [number, number, number] — How far the copies move, meters, in this geometry's own space (Blender's translate value; default [0, 0, 0] = leave them in place).

### mesh.extrude_faces

Extrudes each face on its own the way Blender's Extrude Individual Faces does (bmo_extrude_discrete_faces): every face gets its own copy and a ring of side faces; then each copy moves along its face's normal. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Indices of the faces to extrude.
  - `along`（可省）：number — How far each face moves along its own normal, meters (default 0 = leave it in place).
  - `steps`（可省）：number — Extrude this many times, each time from the faces the previous time made, each time moved by along (as Blender's Extrude Repeat; whole number 1 to 1000, default 1).

### mesh.extrude_region

Extrudes the way Blender's Extrude Region does (bmo_extrude_face_region): the given faces as one region, edges and points too; then moves the new part by an offset, or each new point along its own normal direction. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `offset`（可省）：tuple [number, number, number] — How far the extruded part moves, meters (default [0, 0, 0] = leave it in place).
  - `along`（可省）：number — Instead of offset: each new point moves this far along its own normal direction (faces: as Blender's Extrude Along Normals, the angle-weighted normal of the given faces at that point; edges: of the faces beside them; points: of the faces around), meters.
  - `even`（可省）：boolean — With along and faces: Offset Even of Blender's Shrink/Fatten, scale each point by its shell factor so the thickness stays even (default false, as in Blender).
  - `normal_flip`（可省）：boolean — Flip the normals of the new side faces (Blender's Flip Normals; default false).
  - `dissolve_ortho`（可省）：boolean — Extrude Manifold: side faces perpendicular to the extrusion join the face next to them (Blender's Dissolve Orthogonal Edges; default false).
  - `steps`（可省）：number — Extrude this many times, each time from the part the previous time made, each time moved by offset / along (Blender's Extrude Repeat; whole number 1 to 1000, default 1).

### mesh.flatten

Flattens points onto a plane (LoopTools Flatten; 拍平, nicknamed 二向箔). The plane is the best fit, the average point normal, or one with a given normal; it goes through each piece's center or a given origin.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points to flatten.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges joining the points into pieces.
  - `plane`（可省）：json — "best_fit" (default), "normal", or a normal [x, y, z] (S X 0 = [1, 0, 0]; the view direction for LoopTools' View).
  - `origin`（可省）：tuple [number, number, number] — A point the result goes through, meters (default: each piece's center).
  - `groups`（可省）：string — "connected" (default; each piece joined by the given edges is done on its own, as LoopTools does) or "together" (all the given points as one, as S X 0 in Blender).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.flip_faces

Flips faces (reverses their corner order; each corner keeps its values, so they stay with their points).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Indices of the faces to flip.

### mesh.inset_faces

Insets faces the way Blender's Inset Faces does (bmo_inset.cc): by default the given faces as one region (only its border is inset); individual = each face on its own. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Indices of the faces to inset.
  - `distance`（必有）：number — Inset thickness, meters (0 or more). Blender's thickness.
  - `individual`（可省）：boolean — Each face on its own instead of one region (default false, as in Blender).
  - `depth`（可省）：number — Raise the inset along the normals, meters (default 0).
  - `even`（可省）：boolean — Offset even: keep the inset width the same at corners (default true).
  - `relative`（可省）：boolean — Offset relative: scale by the lengths of nearby edges (default false).
  - `boundary`（可省）：boolean — Region only: inset open borders too (default true).
  - `edge_rail`（可省）：boolean — Region only: slide along the edge two adjacent faces share (default false).
  - `outset`（可省）：boolean — Region only: outset rather than inset, i.e. inset every face that is not given (hidden ones left out) with no open borders; depth still raises the given faces (Blender's Outset; default false).
  - `select_outer`（可省）：boolean — Select the new ring of faces instead of the given faces (Blender's Select Outer; default false).
  - `clamp_overlap`（可省）：boolean — Stop at the smallest inner ring (just before an inner edge shrinks to nothing and the ring folds over) instead of overshooting; individual = each face stops on its own (default false, as in Blender, whose Inset has no clamp; name from Bevel's clamp_overlap). Comments inset.clamped with the width used.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).

### mesh.knife

Knife cut the way Blender's Knife tool lands its cuts (knife_make_cuts): knife points {point: index} | {edge: index, t} | {face: index, at: [x, y, z] meters}, and knife edges {a, b, face} between them, each lying in one face.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：list of json — Knife points: {point: index} on a point; {edge: index, t} on an edge, t from the edge's first point (between 0 and 1); {face: index, at: [x, y, z]} inside a face, meters.
  - `edges`（必有）：list of json — Knife edges {a, b, face}: a, b = indexes into points; face = index of the face this piece of the cut lies in (both ends must be on it).

### mesh.loft

Lofts a smooth NURBS surface through two or more edge loops (sections) and meshes it as quads: the surface goes exactly through every point of every loop (global surface interpolation / skinning, The NURBS Book 9.2.5 and 10.3), cuts rows are added between each two loops. Loops are found, ordered and aligned as Bridge Edge Loops does; every loop needs the same number of points and all open or all closed. With faces given, they are removed and their boundary loops are used.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of the selected edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of the selected faces (removed, and their boundary used; their edges count as selected).
  - `cuts`（可省）：number — Rows added between each two loops (0 to 1000; default 4).
  - `closed`（可省）：boolean — Connect the last loop back to the first (three loops or more; default false).
  - `degree`（可省）：number — Degree across the loops (1 to 7; default 3; lowered when there are too few loops: two loops = 1, straight).
  - `method`（可省）：string — How the surface parameters between loops are spaced: chord (default; by distance) | centripetal (square root of distance; fewer wiggles at sharp turns).
  - `sections`（可省）：list of numbers<i32> — Give the sections directly instead of edges / faces: an ordered list of sections, each an ordered list of point indices (all the same length). Point i of section k connects to point i of section k + 1; nothing is reordered, flipped or rotated, and the face direction follows the given order. Needs sections_closed.
  - `sections_closed`（可省）：boolean — With sections: each section is closed (its last point joins its first).

### mesh.loop_cut

Loop cut and slide through an edge, the way Blender's Loop Cut and Slide does (edge ring over quads, subdivided together, then edge slide).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edge`（必有）：number — Index of the edge the loop starts from.
  - `cuts`（可省）：number — How many loops (1 to 64; default 1). Blender's number_cuts.
  - `smoothness`（可省）：number — Bulge the new loops out along the normals (-1000 to 1000; default 0). Blender's smoothness.
  - `falloff`（可省）：string — Smoothness falloff: inverse_square (default) | smooth | sphere | root | sharp | linear.
  - `factor`（可省）：number — Edge slide after the cut (-1 to 1; default 0 = in the middle); positive = towards the start edge's second point.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).

### mesh.make_circle

Moves loops into circles (LoopTools Circle). Loops come from the given edges (edges inside the given faces do not count); a lone given point makes the ring of faces around it a circle and is flattened onto it.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges (they join the points into pieces / loops).
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `fit`（可省）：string — "best" (default; least-squares circle) or "inside" (points only move toward the center).
  - `radius`（可省）：number — Radius in meters (default: the fitted one).
  - `regular`（可省）：boolean — Same distance between all points along the circle (default true).
  - `angle`（可省）：number — Turn the circle by this many radians (default 0).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.make_edge_face

Makes a face from what is given, the way the F menu verb does: fill an open ring of edges, or make one face / one edge from a chain, two edges or points.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.

### mesh.merge

Merges points the way Blender's Merge menu does (M). group says which points merge together: "all" = all the given points into one (At Center / At First / At Last / At Cursor, see target); "connected" = each connected group of the given edges into its own point at that group's center (Merge > Collapse; 分别合并); "by_distance" = points closer than distance (Merge > By Distance), each group merging into one point that stays where it was. The points are the given points plus the points of the given edges and faces.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `group`（必有）：string — "all", "connected" or "by_distance".
  - `target`（可省）：json — Where the merged point goes, for group all: "center" (default), "first" or "last" (of the points as given), or [x, y, z] in meters. group connected always merges at each group's center; group by_distance keeps the surviving point where it was.
  - `distance`（可省）：number — For group by_distance: merge distance, meters (0 or more; default 0.0001, as in Blender).
  - `unselected`（可省）：boolean — For group by_distance: also merge the given points onto points that are not given; those stay where they are and are never merged away (default false). Blender's use_unselected. With it one point is enough.
  - `only_unselected`（可省）：boolean — For group by_distance: the given points merge only onto points that are not given, never with each other (weld onto the rest of the mesh; default false). Nothing within the distance = nothing is done.

### mesh.move_points

Moves points to the given positions (this geometry's own space, meters). Writes point.position directly; nothing else changes. Used by proportional editing, where each point moves by its own amount.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points to move.
  - `new_positions`（必有）：numbers<f64>（可以空） — x y z for each point, in the same order as points, meters.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false).

### mesh.randomize

Moves points by random amounts (Blender Randomize): each goes offset × t in a random direction, t between uniform and 1; normal bends the directions toward the point normal. The same seed and points give the same result.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points.
  - `offset`（可省）：number — Distance in meters, -10 to 10 (default 0.1, as Blender's menu gives it).
  - `uniform`（可省）：number — 0 to 1 (default 0): the least share of offset each point moves.
  - `normal`（可省）：number — 0 to 1 (default 0): how much the directions follow the point normals.
  - `seed`（可省）：number — Whole number 0 to 10000 (default 0).

### mesh.relax

Relaxes chains of edges so they are smoother (LoopTools Relax): every other point moves halfway to a spline through its neighbours, alternating, for some iterations.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Indices of the edges (chains and loops).
  - `interpolation`（可省）：string — "cubic" (default) or "linear".
  - `iterations`（可省）：number — How many times, 1 to 100 (default 1; LoopTools offers 1, 3, 5, 10, 25).
  - `regular`（可省）：boolean — Also even out the spacing (default true).

### mesh.replace_all

Replaces the whole geometry of this asset with the given tables (domain -> { rows, dead, columns: name -> { tuple_size, values } }): the stored elements keep their indices, extra elements are added at the end, elements dead in the given tables are deleted, and only the values that differ are written. An attribute the stored geometry lacks is added only if it is one of the mesh's built-in attributes. The mesh rules are checked once, after everything is written.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `tables`（必有）：json — The whole geometry, as tables (AttributeTablesJson): index attributes already point at elements of these tables.

### mesh.select_around

Selects the clicked element and what touches it, the way a double-click does in SketchUp: a face = the faces reached from it across edges not marked sharp, and their edges (Blender Select Linked with delimit Sharp); an edge = the edge and the faces on either side; a point = the point and the points joined to it by an edge. Points of a face or edge are not added. Adds to the selection; deselect = take the same elements out instead (Ctrl double-click).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `point`（可省）：number — Index of the clicked point.
  - `edge`（可省）：number — Index of the clicked edge.
  - `face`（可省）：number — Index of the clicked face.
  - `deselect`（可省）：boolean — Take them out of the selection instead of adding (default false).

### mesh.select_less

Shrinks the selection by one step the way Blender's Select Less does (region_extend, contract). Points, edges and faces are each shrunk on their own, as in Blender's vertex, edge and face select modes. Unlike Blender, a kind that would shrink to nothing is left as it is.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `face_step`（可省）：boolean — Blender's Face Step: step across faces sharing a point (default true); false = across edges.

### mesh.select_linked

Selects everything linked to the clicked point, edge or face, the way Blender's Select Linked Pick does (L; no delimit): the points reachable along edges, given back as the clicked kind (points, edges or faces). deselect = take them out of the selection instead (Shift+L).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `point`（可省）：number — Index of the clicked point.
  - `edge`（可省）：number — Index of the clicked edge.
  - `face`（可省）：number — Index of the clicked face.
  - `deselect`（可省）：boolean — Take the linked part out of the selection instead of adding it (default false).

### mesh.select_loop

Selects a loop the way Blender's Loop Select does (mouse_mesh_loop). Give the edge, point or face that was clicked: an edge = edge loop (or ring) from it; a point = the points of the loop (Blender's vertex mode); a face = the face loop (Blender's face mode). For a point or face, the start edge is its edge nearest the cursor ray, as Blender takes the edge nearest the cursor. On a boundary edge whose loop is already all selected, it takes the whole boundary instead (and back), as Blender cycles.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edge`（可省）：number — Index of the clicked edge (start edge).
  - `point`（可省）：number — Index of the clicked point: select the points of the loop through its edge nearest the ray.
  - `face`（可省）：number — Index of the clicked face: select the face loop across its edge nearest the ray.
  - `ray`（可省）：numbers<f64> — With point or face: the cursor ray in this geometry's own space, [ox, oy, oz, dx, dy, dz] (meters).
  - `ring`（可省）：boolean — Edge ring instead of edge loop (Blender's Ctrl+Alt click; ignored for face, as in Blender). Default false.
  - `mode`（可省）：string — replace (default): clear this geometry's selection first, then select; toggle: deselect when the start edge is already selected, else add (Blender's Shift+Alt click); add: always add, never take out (Shift double-click); remove: always take the loop out (Ctrl double-click).

### mesh.select_mirror

Selects the mirror image of the selection across one or more axes of this geometry's own space, the way Blender's Select Mirror does (positions within 0.00002 m; no topology mirror). Points, edges and faces are each mirrored on their own. With several axes they are done one after another, x then y then z, as in Blender.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `axes`（可省）：string — Letters from x, y, z (default x).
  - `extend`（可省）：boolean — Keep the current selection and add the mirror (default false = the mirror replaces it).

### mesh.select_more

Grows the selection by one step the way Blender's Select More does (region_extend). Points, edges and faces are each grown on their own, as in Blender's vertex, edge and face select modes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `face_step`（可省）：boolean — Blender's Face Step: step across faces sharing a point (default true); false = across edges.

### mesh.select_non_manifold

Selects the non-manifold parts the way Blender's Select All by Trait > Non Manifold does: points that are not manifold (points), and edges that are wire, boundary, between more than two faces, or between two faces whose windings disagree. Points go into the point selection, edges into the edge selection.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `extend`（可省）：boolean — Keep the current selection (default true); false = clear points, edges and faces first.
  - `wire`（可省）：boolean — Wire edges (no faces). Default true.
  - `boundary`（可省）：boolean — Boundary edges (one face). Default true.
  - `multi_face`（可省）：boolean — Edges with more than two faces. Default true.
  - `non_contiguous`（可省）：boolean — Edges between two faces with opposite windings. Default true.
  - `points`（可省）：boolean — Points that are loose, on wire or many-face edges, or where faces around them do not form one fan. Default true.

### mesh.select_nth

Deselects every Nth element the way Blender's Checker Deselect does: walks the selected elements connected to the start one, layer by layer, and deselects those whose layer falls in the skip part of the repeat. Give at most one start as point, edge or face; none given = the Active Selection (Blender's active element), and no Active Selection = says so and changes nothing. A start that is not selected = says so and changes nothing.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `point`（可省）：number — Index of the start point.
  - `edge`（可省）：number — Index of the start edge.
  - `face`（可省）：number — Index of the start face.
  - `skip`（可省）：number — How many to deselect in each repeat (1 or more; default 1). Blender's Deselected.
  - `nth`（可省）：number — How many to keep in each repeat (1 or more; default 1). Blender's Selected.
  - `offset`（可省）：number — Shift of the repeat (whole number; default 0).

### mesh.select_random

Selects (or deselects) a random share of the elements of one kind, the way Blender's Select Random does: all elements of that domain in index order, shuffled with Blender's random number generator from seed, the first ratio of them.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `domain`（必有）：string — point, edge or face.
  - `ratio`（可省）：number — Share of the elements, 0 to 1 (default 0.5).
  - `seed`（可省）：number — Whole number 0 or more (default 0).
  - `deselect`（可省）：boolean — Deselect them instead (Blender's Action: Deselect; default false).

### mesh.select_sharp_edges

Selects edges between exactly two faces whose normals differ by more than sharpness, the way Blender's Select Sharp Edges does. Adds to the edge selection.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `sharpness`（可省）：number — Radians (0.01 degrees to pi; default 30 degrees, as in Blender).

### mesh.select_shortest_path

Selects the shortest path between two points, edges or faces, the way Blender's Pick Shortest Path does (Ctrl+click; BM_mesh_calc_path_*): if every element on the path is already selected they are all deselected, else all selected. fill = select the whole region between the two instead (Blender's Fill Region, Ctrl+Shift+click). When from and to are the same, or no path joins them, only to is toggled, as in Blender.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `domain`（必有）：string — point, edge or face.
  - `from`（可省）：number — Index of the element the path starts at. Left out = the Active Selection (Blender's active element); no Active Selection of that kind = says so and changes nothing.
  - `to`（必有）：number — Index of the element the path ends at (the clicked one).
  - `face_step`（可省）：boolean — Blender's Face Stepping: also step across faces (points: to points of the face not beside it; edges: across faces instead of along points, giving edge rings; faces: across shared points). Default false.
  - `topology_distance`（可省）：boolean — Blender's Topology Distance: count steps instead of measuring length. Default false.
  - `fill`（可省）：boolean — Blender's Fill Region: select every element between the two ends (default false).
  - `skip`（可省）：number — Checker along the path: how many to leave out in each repeat (0 or more; default 0 = none left out). Not used with fill.
  - `nth`（可省）：number — Checker along the path: how many to take in each repeat (1 or more; default 1).
  - `offset`（可省）：number — Checker along the path: shift of the repeat (whole number; default 0).

### mesh.select_similar

Adds elements similar to the selected ones of the same kind, the way Blender's Select Similar does (Shift+G). The kind comes from type. Never deselects.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `type`（必有）：string — One of point_normal, point_faces, point_edges, edge_length, edge_direction, edge_faces, edge_face_angle, edge_seam, edge_sharp, face_material, face_area, face_sides, face_perimeter, face_normal, face_coplanar. Lengths and areas in meters; edge_length compares squared lengths, as Blender does.
  - `compare`（可省）：string — equal (default), greater or less (Blender's Compare; not used by the yes/no types, and edge_face_angle always uses equal, as in Blender).
  - `threshold`（可省）：number — Blender's Threshold (0 to 100000; default 0.01, Blender's tool setting default). Angles: threshold × pi radians.

### mesh.separate

Separates points / edges / faces into dest's mesh the way Blender's Separate > Selection does (MESH_OT_separate, mesh_separate_selected): what is given is first completed upwards as Blender's selection flush does (an edge whose two points are both given comes along; a face all of whose edges come along comes along), then copied into dest as mesh.duplicate with dest does, then removed here as bmesh's delete with DEL_FACES does: the faces that went are deleted; an edge that went is deleted unless a face that stays still runs along it; a point that went is deleted unless an edge that stays still uses it. Nothing that was not given or completed is touched. Here, what is left of the given elements is deselected; in dest everything is deselected and the copies are selected. Says facesCameAlong / edgesCameAlong when the completion added something. Returns the copies' indices in dest.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `dest`（必有）：guid — The definition whose mesh gets what is separated (not this one).
  - `route`（可省）：record { up?, down? } — The way from this geometry's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### mesh.set_edge_marks

Sets or clears one mark on edges: sharp / smooth (turning one on clears the other; turning one off clears only edges that have it; smooth = the surface neither breaks nor ends here: between two faces no structure line, on an edge with one face no outline), auxiliary (an edge that only exists to define a hole), hidden, uv_seam.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Indices of the edges.
  - `mark`（必有）：string — sharp | smooth | auxiliary | hidden | uv_seam
  - `on`（必有）：boolean — Set (true) or clear (false).

### mesh.shrink_fatten

Moves each point along its own normal by the same distance, the way Blender's Shrink/Fatten does: a point on given faces uses the angle-weighted normal of those faces, any other point the angle-weighted normal of all faces around it. An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `distance`（必有）：number — How far each point moves along its normal, meters; > 0 = fatten (outward), < 0 = shrink.
  - `even`（可省）：boolean — Offset Even: scale each point by its shell factor so the thickness stays even (default false, as in Blender).

### mesh.smooth_laplacian

Laplacian smooth (Blender Smooth Laplacian): solves for new places with cotangent weights over the faces whose points are all given; points on an open border or next to faces not given smooth only along the border.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points.
  - `repeat`（可省）：number — How many times, 1 to 1000 (default 1).
  - `lambda_factor`（可省）：number — Strength inside, 1e-7 to 1000 (default 1).
  - `lambda_border`（可省）：number — Strength on borders, 1e-7 to 1000 (default 0.00005).
  - `axes`（可省）：tuple [boolean, boolean, boolean] — Which of x, y, z may change (default all three).
  - `preserve_volume`（可省）：boolean — Scale the points about the origin afterwards so the whole mesh keeps its volume (default true).

### mesh.smooth_points

Smooths points (Blender Smooth Vertices): each point moves toward the average of all the points joined to it by an edge; all are worked out first, then moved; repeated.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points.
  - `factor`（可省）：number — How far toward the average, -10 to 10 (default 0.5, as Blender's menu gives it).
  - `repeat`（可省）：number — How many times, 1 to 1000 (default 1).
  - `axes`（可省）：tuple [boolean, boolean, boolean] — Which of x, y, z may change (default all three).

### mesh.space_evenly

Spaces the points of each chain of edges evenly along it (LoopTools Space): the points move along a spline through where they are now; an open chain's ends stay.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Indices of the edges (chains and loops).
  - `interpolation`（可省）：string — "cubic" (default) or "linear" (points stay on the edges as they are).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.straighten

Moves points onto a straight line (S X 0 S Y 0 in Blender). The line is the best fit, the line through the two ends of a chain of edges, or one along a given direction.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points to straighten.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges joining the points into pieces (needed for "ends").
  - `line`（可省）：json — "best_fit" (default), "ends" (through the two ends of each open chain; the ends stay), or a direction [x, y, z].
  - `origin`（可省）：tuple [number, number, number] — A point the result goes through, meters (default: each piece's center).
  - `groups`（可省）：string — "connected" (default; each piece joined by the given edges is done on its own, as LoopTools does) or "together" (all the given points as one, as S X 0 in Blender).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.to_sphere

Pushes points toward a sphere (Blender To Sphere): each point slides along the line from the center, toward the average distance of all of them.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points.
  - `factor`（可省）：number — 0 = as they are, 1 = on the sphere (default 1).
  - `center`（可省）：tuple [number, number, number] — The center in meters (default: the points' median point).

### mesh.transform

Moves, rotates and scales points / edges / faces: first scale along this geometry's axes, then rotate, then move, all about pivot (the same transform part.transform takes). An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Indices of points.
  - `edges`（可省）：numbers<f64>（可以空） — Indices of edges.
  - `faces`（可省）：numbers<f64>（可以空） — Indices of faces.
  - `transform`（必有）：record { translation?, rotation?, scale?, scale_axes_rotation? } — What to do, in this geometry's own space (meters, degrees); a key left out is not done.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
  - `pivot`（可省）：tuple [number, number, number] — The center for the scale and the rotation, in this geometry's own space, meters (default: the origin).
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false).

### mesh.transform_all

Moves, rotates and scales the whole geometry of this asset (every point): the same transform mesh.transform takes, with nothing to name. Writes point.position; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `transform`（必有）：record { translation?, rotation?, scale?, scale_axes_rotation? } — What to do, in this geometry's own space (meters, degrees); a key left out is not done.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
  - `pivot`（可省）：tuple [number, number, number] — The center for the scale and the rotation, in this geometry's own space, meters (default: the origin).

### mesh.transform_points

Moves points by an affine transform (3x4, row major, meters). Writes point.position directly; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Indices of the points to move.
  - `matrix`（必有）：numbers<f64> — 12 numbers: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz], translation in meters.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false).

### modifier.add

Adds a modifier to a definition's modifiers. Every param is written out in the item (the modifier's defaults fill the ones not given). Where it goes: a modifier that stays last (smooth_by_angle) goes at the end; any other goes before the first one that stays last. Among those, a modifier whose every element comes from one stored element (mirror) goes before the first modifier that makes new elements (subdivision), so that what it makes can still be picked. modifier.move changes the order.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `type`（必有）：string — The kind of modifier: mirror | smooth_by_angle | subdivision.
  - `new_modifier`（必有）：guid — The guid of the new item (the caller mints it).
  - `params`（可省）：json — The modifier's own params (a dictionary); the ones not given take the modifier's defaults.
  - `enabled`（可省）：boolean — Default true.

### modifier.apply

Applies a modifier: what the definition's modifiers make, from the first item up to and including this one, is written into the stored geometry, and those items are removed from the list, in one step. Only items that run count: switched-off items and items this program does not run stay in the list, so what is seen does not change. The item itself must run. Returns the guids of the items applied.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `modifier`（必有）：guid — The modifier item, by its guid.

### modifier.copy_all

Copies every modifier item of one definition (readable or not, in order, params and enabled as they are) to the end of another definition's modifiers (the ones that don't stay last go before the first one there that stays last), each with a new guid. Used when elements are separated into a new definition (Blender's Separate keeps the modifiers). The source has no modifiers = nothing is written.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition whose modifiers are copied.
  - `dest`（必有）：guid — The definition that gets the copies.
  - `new_modifiers`（必有）：list of guid（不许重）（可以空） — One new guid per item of the source's modifiers list, in its order. The wrong count = nothing is done (needModifierGuids says how many).

### modifier.faces_arrived

What the modifier system declares for faces that arrived in another definition (called by the orchestrating commands; see selection.create_parent's arrival_options). With options.new_modifiers (one new guid per item of the source's modifiers): the source's modifiers are copied to dest (modifier.copy_all), as Blender's Separate keeps the modifiers. Without options: nothing is done (merge, explode: dest keeps its own modifiers).

- 模块：modifier
- 参数：
  - `from`（必有）：guid — The definition the faces came from.
  - `dest`（必有）：guid — The definition they are in now.
  - `faces`（必有）：list of number（可以空） — The faces in dest (element indices). Not used.
  - `moved`（必有）：boolean — Whether the faces are gone from the source. Not used.
  - `options`（可省）：json — { new_modifiers?: one new guid per item of the source's modifiers list, in its order }.

### modifier.move

Moves one modifier item (readable or not) to just before another item of the same definition, or to the end. The modifiers run in the order of the list. A modifier that stays last (smooth_by_angle) can't be moved in front of one that doesn't, and none can be moved behind it (modifierStaysLast).

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `modifier`（必有）：guid — The modifier item, by its guid.
  - `before`（可省）：guid — Put it just before this item (default: at the end).

### modifier.remove

Removes one modifier item from a definition's modifiers (readable or not).

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `modifier`（必有）：guid — The modifier item, by its guid.

### modifier.set

Changes one modifier item: its params (the given ones replace the written ones, the rest stay) and / or whether it is enabled.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `modifier`（必有）：guid — The modifier item, by its guid.
  - `params`（可省）：json — The params to change (a dictionary).
  - `enabled`（可省）：boolean — Whether the modifier is on.

### paint.add_group

Adds an empty layer group to the image of one entry of image_mapping (opacity 1, normal blending). What is in a group is composited together first, then mixed with what is below the group. Does nothing and says layerNotFound if above is not a layer or a group of the image. Returns { layer }: the id of the group.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `name`（必有）：string — The name of the new group (not empty; names need not be unique).
  - `above`（可省）：number — Put the new group right above this layer or layer group, in the group that one is in. Default: on top of all layers.

### paint.add_image

Starts painting: adds a blank image owned by one entry of the definition's image_mapping, makes the UV map if it is not there, and gives every face that has no UVs in it UVs (auto_uv.unwrap_pack, with the method and texel_density given here, which auto uv then remembers for the UV map). The image starts as large as the UV map's extent. Does nothing and says semanticTaken if the entry already has an image. Returns { image, uv, width, height }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `new_image`（必有）：guid — The GUID of the new image.
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `uv_map`（可省）：string — The UV map (a corner attribute) to paint along (texel coordinates of the image; unit px). Default: the UV map of the first entry of image_mapping; if there is no entry, a new column UVMap (UVMap.001, … if taken).
  - `method`（可省）：string — How this UV map is unwrapped (auto_uv.unwrap_pack's method). Default: the method auto uv remembers for the UV map; for a UV map made here, per_face.
  - `texel_density`（可省）：number — Texels per meter of surface (auto_uv.unwrap_pack's texel_density). Default: the texel_density auto uv remembers for the UV map.

### paint.add_layer

Adds a layer to the image of one entry of image_mapping: empty, or (pixels and rect given) with these pixels. Layers are composited from the bottom up; a stroke lands in the one layer paint.stroke names. Does nothing and says a line if the entry has no image, the image is not unfolded yet, above is not a layer of the image, the image already holds as many layers as it can (tooManyLayers), only one of pixels and rect is given (pixelsNeedRect), rect is not inside the image (rectOutsideImage) or pixels is not 4 × w × h numbers (pixelsNotRect). Returns { layer }: the id of the new layer.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `name`（必有）：string — The name of the new layer (not empty; names need not be unique).
  - `above`（可省）：number — Put the new layer right above this layer or layer group, in the group that one is in. Default: on top of all layers.
  - `pixels`（可省）：numbers<u8> — What is on the new layer: a decoded bitmap, not a PNG or JPEG file (decoding is the caller's). RGBA row by row, straight (not premultiplied) alpha, 4 × rect.w × rect.h numbers from 0 to 255; a Uint8ClampedArray or Uint8Array goes in as it is. Outside rect the layer is blank. Goes with rect.
  - `rect`（可省）：record { x, y, w, h } — Where pixels goes, in texels of the image: x, y = its top left corner (0, 0 = the top left of the image), w, h = its size. Whole numbers, w and h at least 1, all inside the image; nothing is cropped for you. Goes with pixels.
    - `x`（必有）：number
    - `y`（必有）：number
    - `w`（必有）：number
    - `h`（必有）：number

### paint.clear_layer

Makes every texel of one layer of the image of one entry of image_mapping blank. The layer stays, with its name, visibility, opacity and blend mode. Does nothing and says layerNotFound if it is not a layer of the image, layerBlank if it is blank already.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).

### paint.color_balance

Shifts the color of the dark, middle and light parts of one layer of the image of one entry of image_mapping, each on its own. Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, the layer is blank (layerBlank), or a number is out of range. Returns { changed: whether any texel changed }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer to change (its id, as paintLayers / paint.add_layer gave it).
  - `shadows`（可省）：tuple [number, number, number] — The dark parts: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).
  - `midtones`（可省）：tuple [number, number, number] — The middle parts: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).
  - `highlights`（可省）：tuple [number, number, number] — The light parts: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).

### paint.curves

Maps the old channel values of one layer of the image of one entry of image_mapping to new ones through curves: first rgb on all three channels, then red, green and blue each on its own. Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, the layer is blank (layerBlank), or a curve is not right. Returns { changed: whether any texel changed }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer to change (its id, as paintLayers / paint.add_layer gave it).
  - `rgb`（可省）：list of record { t, v, in_mode?, out_mode?, in_tangent?, out_tangent?, in_weight?, out_weight? } — All three channels: keys in order of t. Default: no change.
  - `red`（可省）：list of record { t, v, in_mode?, out_mode?, in_tangent?, out_tangent?, in_weight?, out_weight? } — Red: keys in order of t. Default: no change.
  - `green`（可省）：list of record { t, v, in_mode?, out_mode?, in_tangent?, out_tangent?, in_weight?, out_weight? } — Green: keys in order of t. Default: no change.
  - `blue`（可省）：list of record { t, v, in_mode?, out_mode?, in_tangent?, out_tangent?, in_weight?, out_weight? } — Blue: keys in order of t. Default: no change.

### paint.delete_uv_map

Takes a UV map and the paint along it off the definition, back to before painting started: the entries of image_mapping that read this UV map, what auto uv remembers for it (auto_uv.delete_policy) and the corner attribute itself. The images of those entries stay in the document with no user (asset.delete_orphans cleans them up). The next paint.add_image starts from nothing. Returns { images }: the images no longer used here.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).

### paint.duplicate_layer

Puts a copy of one layer, or of one layer group with everything in it, of the image of one entry of image_mapping right above it: same pixels, name, visibility, opacity and blend mode. Does nothing and says layerNotFound if it is not a layer or a group of the image, tooManyLayers if the image already holds as many layers as it can. Returns { layer }: the id of the copy.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.

### paint.faces_arrived

What the paint system declares for faces that arrived in another definition (called by the orchestrating commands: part.explode, part.join, selection.create_parent, selection.duplicate with dest_path, selection.explode; the faces' UVs were already copied as numbers): the paint follows. Images are matched by the name of the semantic (the key in image_mapping): the texels go into dest's image of the same semantic painted along the same UV map; where dest has none, a new image is made for it (guids from options.new_images, the first ones not in the file yet; too few = nothing is done, needImageGuids) unless none of the faces has UVs in that UV map; where dest paints that semantic along another UV map, that paint does not follow (paintNotCarried). Per UV map: auto_uv.receive moves only the arrived charts by whole texels to free places (the UV map's uv_policy entry comes along when dest has none), then the texels are copied byte for byte from the source image, layer to layer (layers matched by name; both sides one layer = merged; unmatched = a new layer on top; a matched pair with different blend mode or opacity is merged with dest's settings; options.layers all_new = every source layer becomes a new layer). On dest's images with no counterpart, the texels the arrived faces land on are cleared. A UV map auto uv does not manage (manual, no policy): charts stay; only images made here get the texels, in place. With moved (the faces are gone from the source): every painted UV map of the source is repacked tight and its images cropped (paint.repack). The source images are otherwise not changed. Either definition not a mesh = nothing is done. Returns { images: the new images, faces: how many stored faces got their texels }.

- 模块：paint
- 参数：
  - `from`（必有）：guid — The definition the faces came from.
  - `dest`（必有）：guid — The definition they are in now.
  - `faces`（必有）：list of number（可以空） — The faces in dest (element indices).
  - `moved`（必有）：boolean — true = the faces are gone from the source (separate); false = the source still has them (duplicate, explode).
  - `options`（可省）：json — { new_images?: guids for images that have to be made in dest; layers?: by_name (default) or all_new }.

### paint.faces_changed

What the paint system declares for faces that changed inside one definition (called by the geometry's own commands when they are done): the paint follows, in the same images. A face made by joining several faces whose UVs do not form one piece gets one new chart (auto_uv.unwrap_pack) and the paint of the joined faces is brought there by place on the surface (nearest texel); parts that had no UVs are blank. New faces that cover the same texels as another face (a duplicate, an applied mirror) get their own copy: their charts move to free places by whole texels and the texels are copied (paint.pack_remap). Images only grow. UV maps auto uv does not manage and images this program can't paint on are left as they are, with a comment (paintNotFollowed). Returns { joined, copied }: how many faces were done each way, over all UV maps.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition.
  - `born`（必有）：numbers<i32>（可以空） — The faces the command added (element indices); empty when it only joined faces.
  - `joined`（必有）：json — The faces made by joining faces: a list of { face, corners, positions, pieces: [{ points, positions, values: { corner attribute: numbers } }] } (JoinedFaceJson in src/systems/api/registry.ts). Positions in meters; a piece is a face as it was when the command started.

### paint.fill

Fills every texel of the given faces with one opaque color, or clears them (erase), in one layer of the image of one entry of image_mapping. Faces that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. Mirrored and subdivided faces that come from a given face are filled with it. Texels of other faces are not touched. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, the image is not unfolded yet, or a stroke is open in an image painted along the UV map. Faces without UVs get none when erasing. Returns { texels: how many texels belong to the given faces }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（可省）：number — The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.
  - `faces`（必有）：numbers<i32> — The faces to fill (element indices of the stored mesh).
  - `color`（可省）：tuple [number, number, number] — sRGB, each from 0 to 1. Not given only together with erase: true.
  - `erase`（可省）：boolean — true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false.

### paint.flood_fill

Paint bucket: starting from one texel, fills the connected texels of similar color with one opaque color, or clears them (erase), in one layer of the image of one entry of image_mapping. The flood crosses UV seams on the surface as displayed (mirrored and subdivided faces included) and stops at edges asked for: evaluated sharp edges, edges marked as UV seams; never at auxiliary edges. Colors are read from the reference layer of the image if it has one (paint.set_reference_layer), else from the layer being filled. Faces without UVs that the flood runs into get UVs first (auto_uv.unwrap_pack); the ones that end up with nothing filled lose them again. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, the image is not unfolded yet, or a stroke is open in an image painted along the UV map. Returns { texels: how many texels are in the filled area }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（可省）：number — The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.
  - `face`（必有）：number — The face to start on (element index of the stored mesh).
  - `texel`（可省）：tuple [number, number] — The texel to start from, [x, y]: whole numbers, from the top left of the image. Not given, or the face has no UVs yet = any texel of the face.
  - `color`（可省）：tuple [number, number, number] — sRGB, each from 0 to 1. Not given only together with erase: true.
  - `erase`（可省）：boolean — true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false.
  - `tolerance`（可省）：number — 0 to 100: how far a texel's color may be from the starting texel's and still be filled (OKLab distance; alpha counts too). Default: 20.
  - `gap`（可省）：number — A whole number of texels, 0 to 64: the flood does not pass through openings narrower than this, counted in the texels of the face the opening is on. 0 = off. Default: 0.
  - `expand`（可省）：number — A whole number of texels, 0 to 32: after the flood, grow the area by this many texels whatever their colors, diagonals included, so the half-transparent edge of a line gets covered. It grows across UV seams but not past the edges the flood stops at. It also covers a line in the same layer that is no wider than this. Default: 0.
  - `stop_at_sharp`（可省）：boolean — Stop at sharp edges, as evaluated. Default: true.
  - `stop_at_uv_seam`（可省）：boolean — Stop at edges marked as UV seams. Default: true.

### paint.gradient_map

Replaces every color of one layer of the image of one entry of image_mapping by the color of a ramp at its brightness (Rec. 709 luma, 0 to 1). Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, the layer is blank (layerBlank), or the ramp is not right. Returns { changed: whether any texel changed }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer to change (its id, as paintLayers / paint.add_layer gave it).
  - `stops`（必有）：list of record { t, color } — The color stops, in order of t (two may be at the same t). Before the first and after the last the color stays.
  - `interpolation`（可省）：string — Between two stops: linear, constant (the color of the stop before) or ease. Default: linear.
  - `color_space`（可省）：string — Where colors are mixed: srgb or oklab. Default: srgb.

### paint.hue_saturation

Changes the hue, saturation, brightness and contrast of one layer of the image of one entry of image_mapping. Texels that are blank stay blank and no alpha changes. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image, the layer is blank (layerBlank), or a number is out of range. Returns { changed: whether any texel changed }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer to change (its id, as paintLayers / paint.add_layer gave it).
  - `hue`（可省）：number — How far the hue turns, in whole degrees, -180 to 180. Default: 0 (no change).
  - `saturation`（可省）：number — Saturation; -100 = gray. -100 to 100. Default: 0 (no change).
  - `brightness`（可省）：number — Brightness; -100 = black. -100 to 100. Default: 0 (no change).
  - `contrast`（可省）：number — Contrast around middle gray; -100 = all middle gray. -100 to 100. Default: 0 (no change).
  - `saturation_method`（可省）：string — linear (every texel by the same factor) or vibrance (texels that are already saturated change less). Default: linear.

### paint.merge_all_to_new_layer

Composites everything visible in the image of one entry of image_mapping into a new layer on top of all layers (opacity 1, normal blending) and hides the layers it came from; they all stay. The background of the image is not merged in. Does nothing and says tooManyLayers if the image already holds as many layers as it can. Returns { layer }: the id of the new layer.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `name`（必有）：string — The name of the new layer (not empty; names need not be unique).

### paint.merge_group

Composites one layer group of the image of one entry of image_mapping into one layer that takes its place, its name and its settings (pass-through becomes normal); the group and the layers in it are gone. The image looks the same as with the group blended as normal. Does nothing and says groupNotFound if it is not a layer group of the image, tooManyLayers if the group holds no layer and the image already holds as many layers as it can. Returns { layer }: the id of the new layer.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `group`（必有）：number — The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.

### paint.merge_layer_down

Merges one layer of the image of one entry of image_mapping into the layer right below it. The lower layer stays (its id, name and visibility) with opacity 1 and normal blending; the opacities of both and the blend mode of the upper one go into the pixels. The background of the image is not merged in. Does nothing and says layerNotFound if it is not a layer of the image, cannotMergeDown with why_not = bottom (no layer below), belowNotLayer (a group or an unreadable node is right below), belowClipped (the one below has a clipping mask and this one does not) or blank (this layer is blank: there is nothing to merge). Returns { layer }: the id of the layer that stays.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).

### paint.move_into_group

Moves one layer or one layer group of the image of one entry of image_mapping into a layer group, keeping what is above what: coming from below the group it lands at the bottom of the group, coming from above it lands on top. To choose the place, use paint.move_layer. Does nothing and says layerNotFound, groupNotFound, or groupInsideItself if a group would go into itself.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.
  - `group`（必有）：number — The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.

### paint.move_layer

Moves one layer or one layer group of the image of one entry of image_mapping to another place in the order layers are composited in: within the group it is in (or the outermost level), into another group, or out to the outermost level. Does nothing and says layerNotFound if it is not a layer or a group of the image, groupNotFound if into_group is not a group of the image, groupInsideItself if a group would go into itself, placeNotRight if to is not a place.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.
  - `to`（必有）：number — The place it ends up at among its siblings, counted from the bottom: 0 = the bottom, (number of siblings, itself included, − 1) = the top.
  - `into_group`（可省）：number — Put it into this layer group. Default: it stays in the group it is in.
  - `to_outermost`（可省）：boolean — true = put it on the outermost level, in no group. Not together with into_group.

### paint.move_out_of_group

Moves one layer or one layer group of the image of one entry of image_mapping out of the layer group it is in, next to that group: right below it if it was at the bottom of the group, right above it otherwise. Does nothing and says layerNotFound if it is not a layer or a group of the image, notInGroup if it is in no group.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.

### paint.pack_remap

auto_uv.pack (uv.pack with the UV map's policy), then every image painted along the UV map follows: the charts move by whole texels only, so their texels are copied byte for byte (lossless; there is no filter). Images grow if the UV map's extent outgrows them. Says what auto_uv.pack said and does nothing if it does nothing. Returns { copied: stored faces whose texels moved by whole texels, copied byte for byte; resampled: stored faces resampled with filter; cleared: stored faces that had no UVs before, whose texels were cleared }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).
  - `faces`（可省）：numbers<i32> — The faces whose charts to pack (auto_uv.pack's faces). Default: every face that has UVs.

### paint.remap

Moves the texels of every image painted along one UV map so that they follow another UV map of the same definition, then rewrites every entry of image_mapping that names the first UV map to name the second. The UV maps are not changed. Faces whose UVs differ by whole texels are copied byte for byte; other faces are resampled with filter; faces with no UVs in the first UV map get their texels cleared; only texels the given faces cover in the second UV map are written. Images grow to the second UV map's extent. Returns { copied: stored faces whose texels moved by whole texels, copied byte for byte; resampled: stored faces resampled with filter; cleared: stored faces that had no UVs before, whose texels were cleared }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map the images follow now (a corner attribute in px).
  - `to_uv_map`（必有）：string — The UV map the images will follow (a corner attribute in px).
  - `faces`（可省）：numbers<i32> — The faces whose texels to move (element indices). Default: every face.
  - `filter`（必有）：string — How a texel is read where the faces are resampled: nearest (the texel the point falls in), linear (the 2 × 2 texels around it, weighted), bicubic, or spline (prefiltered cubic B-spline; stays sharpest when resampled again and again). A face only reads its own texels. Required; there is no default.

### paint.remove_layer

Removes one layer of the image of one entry of image_mapping, with what is painted on it; or one layer group, with everything in it (if no layer is left, the image gets one blank layer). Does nothing and says lastLayer if it is the only layer (an image always has at least one), layerNotFound if it is not a layer or a group of the image.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.

### paint.repack

Repacks the atlas tight: every chart of the UV map is packed again from an empty atlas by the UV map's policy (auto_uv.pack with no faces given), every image painted along the UV map follows (charts move by whole texels only, so their texels are copied byte for byte; there is no filter), then each of those images is cropped at the right and bottom to the UV map's new extent; only texels no face covers are cropped away. Says what auto_uv.pack said and does nothing if it does nothing. Returns { copied, resampled, cleared as paint.pack_remap; width, height: the extent the images were cropped to (0 when no face has UVs, and then nothing is cropped) }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).

### paint.resample

Changes the resolution of a UV map that auto uv manages, paint included: every face that has UVs is unwrapped and packed again at texel_density (auto_uv.unwrap_pack, which also remembers the density for faces painted later), every image painted along the UV map is resampled with filter, then cropped to the UV map's new extent, and texels no face covers are cleared. Faces that have no UVs stay without. Faces at different densities all end up at texel_density, times their own density scale if they have one (auto_uv.set_texel_density_scale). Making it coarser loses detail. Says what auto_uv.unwrap_pack said and does nothing if it does nothing (a UV map edited by hand: use paint.scale_atlas). Returns { faces: how many stored faces were laid out again; width, height: the canvas }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).
  - `texel_density`（必有）：number — The new density, texels per meter of surface. A positive number.
  - `filter`（必有）：string — How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.
  - `allow_large_canvas`（可省）：boolean — true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.

### paint.scale_atlas

Changes the resolution of a UV map whose arrangement is kept, paint included: the UVs are multiplied (uv.scale) so that the canvas becomes width texels wide (the height follows), every image painted along the UV map is resampled with filter, and texels no face covers are cleared. Meant for UV maps edited by hand; for one auto uv manages use paint.resample, which keeps charts on whole texels. Charts can end up between texels, and the gaps between charts scale too. Returns { faces: how many stored faces' UVs changed; width, height: the canvas }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).
  - `width`（必有）：number — The new width of the canvas, a whole number of texels.
  - `filter`（必有）：string — How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.
  - `allow_large_canvas`（可省）：boolean — true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.

### paint.set_background

Changes the background of the image of one entry of image_mapping: its color, whether it shows. An image is a background (one color and one switch, not pixels) under its layers. Showing with a color = the composited image is opaque (that color wherever nothing is painted); otherwise the composited image keeps its alpha, and the display draws a hole wherever alpha is under one half. Only what is given changes. Does nothing and says nothingToSet if neither is given, colorNotRight if color is not "#rrggbb", backgroundHasNoColor if visible is true while the background has no color and none is given (an image saved before backgrounds existed has none).

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `color`（可省）：string — The color, sRGB, as "#rrggbb".
  - `visible`（可省）：boolean — Whether the background shows.

### paint.set_layer

Changes one layer or one layer group of the image of one entry of image_mapping: its name, whether it is visible, its opacity, its blend mode, its clipping mask, its alpha lock. Only what is given changes. Does nothing and says nothingToSet if none of them is given, layerNotFound if it is not a layer or a group of the image, modeNotRight if mode is not one of the words, groupHasNoAlphaLock if lock_alpha is given for a group.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.
  - `name`（可省）：string — The new name (not empty).
  - `visible`（可省）：boolean — Whether the layer shows in the composited image.
  - `opacity`（可省）：number — 0 to 1.
  - `mode`（可省）：string — How its colors mix with what is below it in the same image (the words of W3C Compositing and Blending; source-over = normal): source-over, multiply, screen, overlay, darken, lighten, color-dodge, color-burn, hard-light, soft-light, difference, exclusion. A layer group also takes pass-through: what is in it mixes directly with what is below the group.
  - `clipping_mask`（可省）：boolean — true = the layer shows only where the layer it is clipped to has paint: the first one below it that has no clipping mask itself, is visible and is not blank. With no such layer it does not show at all.
  - `lock_alpha`（可省）：boolean — true = painting (paint.stroke, paint.fill) recolors what is already on the layer and never changes its alpha, so blank texels stay blank; the eraser still erases. Commands that move or rescale texels, clear or merge do not look at it.

### paint.set_reference_layer

Says which layer of the image of one entry of image_mapping is its reference layer: paint.flood_fill reads colors there instead of in the layer it fills, so lines on one layer bound what is filled on another. An image has at most one. It is saved with the image and does not change how the image looks. Does nothing and says layerNotFound if it is not a layer of the image.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（可省）：number — The layer (its id, as paintLayers / paint.add_layer gave it). Not given = no reference layer.

### paint.set_texel_density_scale

Makes the given faces finer or coarser than the rest, paint included (auto_uv.set_texel_density_scale on every UV map painted here): those of the faces that have UVs are unwrapped again at their new density, all charts are packed tight (the others move by whole texels only, so their texels are copied byte for byte), every image painted along the UV map follows and is cropped to the new extent. Faces that have no UVs only remember their scale and get UVs at it when they are painted. Give times or texel_density_scale, not both. UV maps edited by hand are left out; if there is no other, the command does nothing and says densityScaleManual. Returns { changed: how many faces got another scale; resampled: how many of them had UVs, summed over the UV maps }. Says paintCoarser when faces with paint lost resolution.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `faces`（必有）：numbers<i32> — The faces (element indices).
  - `times`（可省）：number — Multiplies the density scale each face has now: 2 = four times the texels.
  - `texel_density_scale`（可省）：number — The density scale every face given gets; 1 = the same density as the rest.
  - `filter`（必有）：string — How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.
  - `allow_large_canvas`（可省）：boolean — true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.

### paint.split_layer_by_color

Splits one layer of the image of one entry of image_mapping into one layer per color: the layer is replaced, in its place, by new layers (bottom to top in the order given) that keep its visibility, opacity and blend mode. Every texel that is not blank goes unchanged, whole, to the color nearest to it (distance between the three sRGB numbers), so the new layers together look exactly like the old one. A color no texel is nearest to makes no layer. Does nothing and says a line if the entry has no image, the image is not unfolded yet, layer is not a layer of the image (layerNotFound), a color is not "#rrggbb" (colorNotRight), the image could not hold that many layers (tooManyLayers), or fewer than two of the colors get any texel (nothingToSplit). Returns { layers: [{ part: which of the given ones, layer: the id of the new layer, texels }] }, bottom to top.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（必有）：number — The layer to split (its id, as paintLayers / paint.add_layer gave it). It is gone afterwards.
  - `parts`（必有）：list of record { color, name } — The colors to split into, bottom layer first.

### paint.stroke

One stroke: the tips (spheres in the definition's own space) leave paint on the image of one entry of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. Faces the tips touch that have no UVs in the UV map get UVs first (auto_uv.unwrap_pack) and the texels they land on are cleared; the image grows if the UV map's extent outgrows it. When the stroke ends, faces that got UVs for it but ended up with no paint from it lose them again (auto_uv.delete_uvs), unless another layer along the same UV map was also painted in this step, or faces of the definition were added or removed while the stroke was open (says paintLaidFacesUnknown). One call is one whole stroke: within it, going over the same place again does not build up beyond what accumulate says; two calls are two strokes. To hand a stroke over in parts, give unfinished: true in every call but the last, with the same asset, semantic, layer and brush: the result is the same as one call with all the tips joined in order. Until the last call the stroke is only shown over the layer, and the step cannot end: ending it then cancels the whole step. While a stroke is open, a call with another brush in the same layer does nothing and says strokeOpen. Does nothing and says a line if the entry has no image, layer is not a layer of the image, the UV map is not there, or the image is not unfolded yet. Returns { cells: how many texels the stroke put paint on } when the stroke ends, and an empty record while it is unfinished.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `layer`（可省）：number — The layer of the image the stroke lands in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.
  - `tips`（必有）：numbers<f64>（可以空） — The tips in order, 5 numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1). Empty = nothing new (a call that only changes the tail, or only ends the stroke).
  - `unfinished`（可省）：boolean — true = more of this stroke follows in a later call. Default: false (the stroke ends here and lands in the layer).
  - `tail`（可省）：numbers<f64>（可以空） — Tips after the given ones that may still change, laid out like tips: shown now, replaced by the next call, never landed. Only together with unfinished: true.
  - `brush`（必有）：record { color, hardness, accumulate, erase?, pixel?, pixel_size? } — The brush.
    - `color`（必有）：tuple [number, number, number] — sRGB, each from 0 to 1.
    - `hardness`（必有）：number — 0 to 1: how much of the radius is the hard core.
    - `accumulate`（必有）：string — Within the stroke: max (each texel keeps the most any tip gave it) or over (tips build up one over another).
    - `erase`（可省）：boolean — Eraser.
    - `pixel`（可省）：boolean — Pixel pen: a texel is either fully inside a tip or not at all; the texel a tip sits on is always inside.
    - `pixel_size`（可省）：number — Pixel pen only: how many texels wide. 1 = just the texel each tip sits on. More = also a sphere around the tip whose radius is worked out where the tip lands, from how long a texel really is there (the shorter way); the radius in tips is then only used to find the surface. Not given = the spheres in tips as they are.

### paint.ungroup

Takes one layer group of the image of one entry of image_mapping apart: what is in it moves to where the group was, in the same order, and the group is gone, with its opacity, blend mode, visibility and clipping mask. Does nothing and says groupNotFound if it is not a layer group of the image.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (an entry of image_mapping). Default: color.
  - `group`（必有）：number — The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.

### paint.unwrap_pack_remap

auto_uv.unwrap_pack (uv.unwrap_pack with the UV map's policy), then every image painted along the UV map follows: the texels of faces that had UVs are resampled with filter (or copied byte for byte where a face only moved by whole texels), and the texels of faces that had none are cleared. Images grow if the UV map's extent outgrows them. Says what auto_uv.unwrap_pack said and does nothing if it does nothing. Returns { copied: stored faces whose texels moved by whole texels, copied byte for byte; resampled: stored faces resampled with filter; cleared: stored faces that had no UVs before, whose texels were cleared }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute in px).
  - `faces`（可省）：numbers<i32> — The faces to unwrap and pack (auto_uv.unwrap_pack's faces). Default: every face that has no UVs in this UV map.
  - `method`（可省）：string — auto_uv.unwrap_pack's method.
  - `texel_density`（可省）：number — auto_uv.unwrap_pack's texel_density.
  - `filter`（必有）：string — How a texel is read where the faces are resampled: nearest (the texel the point falls in), linear (the 2 × 2 texels around it, weighted), bicubic, or spline (prefiltered cubic B-spline; stays sharpest when resampled again and again). A face only reads its own texels. Required; there is no default.

### part.add_child

Makes a new empty definition of the given geometry type (no geometry yet) and places it last in the owner's parts. The geometry type is written as given; whether this program has an engine for it is not checked here.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `geometry_type`（必有）：string — The new definition's geometry type, e.g. "empty" or "mesh".
  - `new_asset`（必有）：guid — The new definition's guid (not in this file yet).
  - `new_part`（必有）：string — The new part's guid (not in the owner's parts yet).
  - `name`（可省）：string — The new definition's name (default: it has no name property).
  - `placement`（可省）：record { position?, rotation?, scale? } — Where the new part is placed in the owner (default: at the owner's origin, not rotated or scaled).
    - `position`（可省）：tuple [number, number, number]
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees.
    - `scale`（可省）：tuple [number, number, number]

### part.align_axes

Turns the axes of the asset a part places so that the part's rotation becomes zero (its axes line up with its owner's), as Blender's Apply Rotation; nothing moves in the world (part.set_origin with the rotation that does it; every other part placing the same asset is compensated by it). Refused as part.set_origin is: a part whose scale is not uniform would shear (wouldShear; apply its scale first).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — The part, in the owner's parts.

### part.apply_scale

Bakes a part's scale into the asset it places, as Blender's Apply Scale: the asset's whole geometry (the transformAll command its engine declares) and its own parts (part.transform) are scaled along its axes by the part's scale, the part's scale becomes 1, and every other part placing the same asset gets its scale divided by it; nothing moves in the world. Refused as part.set_origin is, when the scale has a 0 (zeroScale) or is negative (mirrored), or when a child would shear (wouldShear).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — The part, in the owner's parts.

### part.create_parent

Makes a new definition with no geometry yet (of geometry type empty, or the one given), places it in the owner where the first of the given parts was (in the owner's order), and moves the given parts into it in their order; nothing moves in the world. One part = create an empty parent; several = make the selected parts a component.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_asset`（必有）：guid — The new definition's guid (not in this file yet).
  - `new_part`（必有）：string — The new part's guid (not in the owner's parts yet).
  - `name`（可省）：string — The new definition's name (default: it has no name property).
  - `placement`（可省）：record { position?, rotation?, scale? } — Where the new parent is placed in the owner (default: at the owner's origin, not rotated or scaled). The moved parts' transforms are changed so they stay where they were.
    - `position`（可省）：tuple [number, number, number]
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees.
    - `scale`（可省）：tuple [number, number, number]
  - `geometry_type`（可省）：string — The new definition's geometry type (default "empty"); written as given, like part.add_child's.

### part.duplicate

Places each of the given parts once more: the same asset, the same overrides, a new guid. Without dest: in the same owner, each copy right after its original. With dest (as Blender's duplicate takes a destination): the copies go last in dest's parts, in the given order, and stay where the originals are in the world — route says how to get from the owner's layer to dest's layer. Refused when a copy can't stay in place (it would need a shear, a mirror, or a scale of 0: cannotKeepPlace) or when dest is, or is inside, an asset being placed (wouldLoop).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_parts`（必有）：list of string（不许重） — The copies' guids, one per part in the same order (not in the owner's parts yet; with dest: not in dest's parts yet).
  - `dest`（可省）：guid — The asset whose parts list gets the copies (default: the owner itself).
  - `route`（可省）：record { up?, down? } — Only with dest: the way from the owner's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### part.explode

Explodes the given parts, as SketchUp's Explode does: for each, everything in the definition it places — that definition's own parts (part.duplicate with dest: new guids, the same assets and overrides) and its whole geometry (the duplicateAll command the engine of its geometry type declares; what hangs on its faces follows by the commands systems declare for arriving faces, e.g. paint.faces_arrived) — is put into the owner where the part showed it, and the part is deleted from the owner's parts. Nothing moves in the world. The definition itself stays. When the owner's definition is not of the same geometry type as the exploded one, the geometry goes into a new child of that geometry type placed where the part was (new_child_assets / new_child_parts). Refused when a copy can't stay in place (cannotKeepPlace) or when the geometry is of a type no engine can copy as a whole (noGeometryCommand).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_parts`（必有）：list of string（不许重）（可以空） — The guids for the parts that come out: for each exploded part in the given order, one per part of the definition it places, in that definition's order. The wrong count = nothing is done (needPartGuids says how many).
  - `new_child_assets`（可省）：list of guid（不许重） — One per exploded part: the guid for the definition of the new child that holds the geometry when the owner can't. Needed and missing = nothing is done (needChildGuids); given and not needed = not used.
  - `new_child_parts`（可省）：list of string（不许重） — One per exploded part: the guid for that new child's part in the owner (goes with new_child_assets).
  - `weld`（可省）：number — Weld distance, meters (0 or more): each exploded part's geometry, once copied into the owner's own geometry, is welded onto what else is in it at that moment (the weldElements command the engine of that geometry type declares; for a mesh, mesh.merge with group by_distance and only_unselected): one part's own points are never welded together, a part welds onto what was there and onto the parts copied in before it. Geometry that goes into a new child is not welded. Says weldSkipped when the geometry type has no weld. Default: no weld.
  - `arrival_options`（可省）：json — For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).

### part.join

Merges the given parts into one more part of the same owner, as the old program's "merge the rest into this one": each given part is moved into the asset that part places, staying where it is in the world, and exploded there (see part.explode: its own parts get new guids, its geometry is copied as a whole, or into a new child when that asset can't hold it). Every place that asset is placed shows the merged things. Refused when a given part places that asset or something it is inside (wouldLoop), or can't stay in place under it (cannotKeepPlace).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `into`（必有）：string — The part that stays (in the owner's parts, not one of parts).
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_parts`（必有）：list of string（不许重）（可以空） — As part.explode's new_parts, for the given parts in order.
  - `new_child_assets`（可省）：list of guid（不许重） — As part.explode's new_child_assets.
  - `new_child_parts`（可省）：list of string（不许重） — As part.explode's new_child_parts.
  - `weld`（可省）：number — As part.explode's weld: the merged geometry is welded onto the geometry of the asset the part that stays places, and onto the parts merged before it. Default: no weld.
  - `arrival_options`（可省）：json — For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).

### part.make_unique

Copies the one asset the given parts place to a new guid and makes those parts place the copy. What that asset owns (points at with { own }, level after level; document.dependency.ownClosure lists it) is copied along, each to the new guid given in owned, and the copy owns the copies; if owned leaves one out nothing is done (ownedNotCopied names what is missing).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_asset`（必有）：guid — The new guid for the copy.
  - `owned`（可省）：map string → guid（可以空） — Old guid to new guid for each thing the asset owns (default: none).

### part.replace_parent

Swaps a part with the definition it is in: the asset the part places (the child) takes the place of `parent`, and parent becomes a part of the child. No geometry is moved; parent keeps its geometry and its other parts. With owner and parent_part (the part of owner that places parent): the child's part goes into owner's parts where parent_part was, parent_part goes last into the child's parts, both keep their guids, and nothing moves in the world. With new_parent_part instead (no part places parent: it is the root of a scene): the child's part is deleted, the child is left with no placement (its own transform property is removed), and parent is placed in the child by a new part with that guid; only the relative placement is kept, and pointing the scene at the new root is the caller's. Every other place that parent or the child is placed changes too (sharedDefinitionsChanged says how many). Refused when parent would still contain the child (wouldLoop) or when a placement can't be kept (cannotKeepPlace: it would need a shear, a mirror, or a scale of 0).

- 模块：part
- 参数：
  - `parent`（必有）：guid — The definition whose parts list holds the part.
  - `part`（必有）：string — The part that takes the parent's place (in parent's parts).
  - `owner`（可省）：guid — The asset whose parts list holds parent_part (goes with parent_part).
  - `parent_part`（可省）：string — The part of owner that places parent.
  - `new_parent_part`（可省）：string — Instead of owner and parent_part: the guid of the new part that places parent in the child (not in the child's parts yet).

### part.reset_origin

Puts the origin of the asset a part places where its owner's origin is, as Blender's Apply Location: the part's position becomes zero (or only the given components of it, in the owner's coordinates), its rotation and scale stay, and nothing moves in the world (part.set_origin with the point that does it; every other part placing the same asset is compensated by it). Refused as part.set_origin is, and when the part's scale has a 0 (zeroScale).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — The part, in the owner's parts.
  - `axes`（可省）：list of string（不许重） — x / y / z: which components of the part's position become zero, in the owner's coordinates (2026-12-11; the origin tool's per-axis buttons). Default: all three.

### part.set_origin

Moves the origin of a definition to the given point of its current coordinates, and optionally turns its axes (rotation), and nothing moves in the world: the definition's whole geometry is moved back (by the command the engine of its geometry type declares), its own parts are moved back, and every part that places it gets its placement compensated. Refused when no part places it (the root of a scene: the world would move), when something other than a parts list points at it, when it has geometry no engine can move as a whole, or when turning the axes would give a part that places it a shear (its scale is not uniform; wouldShear).

- 模块：part
- 参数：
  - `asset`（必有）：guid — The definition whose origin moves.
  - `origin`（必有）：tuple [number, number, number] — The new origin, in the definition's current coordinates.
  - `rotation`（可省）：record { axis, angle } — The new axes: the current axes turned by this rotation (about the new origin). Default: the axes stay.
    - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
    - `angle`（必有）：number — Degrees.

### part.set_parent

Moves the given parts into another owner's parts list, keeping their guids, and they stay where they are in the world (as Blender's Parent Set with Keep Transform): route is the way from the owner's layer to the new owner's layer, the same as part.duplicate's. They go last in the new owner's parts in the given order, or just before `before`. Refused when a part places the new owner or something it is inside (wouldLoop), or can't stay in place (cannotKeepPlace: it would need a shear, a mirror, or a scale of 0). Every other place the old owner is placed loses these parts too.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_owner`（必有）：guid — The new owner (not the current one).
  - `route`（可省）：record { up?, down? } — The way from the owner's layer to the new owner's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.
  - `before`（可省）：string — A part in the new owner's parts: the moved parts go just before it (default: last).

### part.set_transform

Writes the placement of the given parts as given: each key given replaces that part of each part's placement (position in the owner's coordinates; rotation as an axis and an angle in degrees, stored as given; scale along the part's own axes); a key left out stays as it is. Nothing is applied on top of what is there (for that, part.transform). Other keys in the transform block stay. A part with no transform of its own gets one, starting from the transform of the asset it places.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `placement`（必有）：record { position?, rotation?, scale? } — The values to write; a key left out is not written.
    - `position`（可省）：tuple [number, number, number]
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees.
    - `scale`（可省）：tuple [number, number, number]

### part.transform

Moves, rotates and scales the given parts in their owner, like Blender's object transform: first scale along the owner's axes, then rotate, then move, all about pivot. Rotation and scale are applied to each part's own rotation and scale. A placement can't hold a shear: a non-uniform scale along axes tilted against a part's own axes is refused (wouldShear), nothing is done; give scale_axes_rotation to scale along other axes than the owner's. A part with no transform of its own gets one, starting from the transform of the asset it places.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `transform`（必有）：record { translation?, rotation?, scale?, scale_axes_rotation? } — What to do; a key left out is not done.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
  - `pivot`（可省）：tuple [number, number, number] — The center for the scale and the rotation, in the owner's coordinates (default: the owner's origin).

### selection.create_parent

Makes what is selected in this layer a component (SketchUp's Make Component; with only parts selected: Unity's create empty parent): a new definition is made and placed in this layer; the selected parts are moved into it (part.create_parent: they keep their guids and stay where they are in the world); the selected points / edges / faces are separated into it (the separate command of the layer's geometry type: what comes along and what stays is that geometry's rule; for a mesh, Blender's Separate). With elements selected the new definition is of the layer's geometry type, otherwise empty. Afterwards the new part is the layer's selected part. With nothing selected and active_path the root: the root itself gets a parent. A new empty definition becomes the scene's root and new_part is the part in it that places the old root; nothing moves in the world, and what is selected in other layers stays selected (placement, dest_path, before and arrival_options are not for this). selection.replace_parent on that part goes back to the old root.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `new_asset`（必有）：guid — The new definition's guid (not in this file yet).
  - `new_part`（必有）：string — The new part's guid (not in the layer's parts yet). When the root gets a parent: the part that places the old root.
  - `name`（可省）：string — The new definition's name (default: it has no name property).
  - `placement`（可省）：record { position?, rotation?, scale? } — Where the new part is placed in this layer (default: at the layer's origin, not rotated or scaled). What goes into it stays where it was in the world.
    - `position`（可省）：tuple [number, number, number]
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees.
    - `scale`（可省）：tuple [number, number, number]
  - `dest_path`（可省）：list of string（可以空） — The path of the layer that gets the new part instead of this layer (part guids from the scene's root; empty = the root); the new part stays where it is in the world (part.set_parent). With the layer's own owner as dest_path: Blender's Separate (the new part is a sibling of the object being edited). Afterwards the new part is selected in dest_path and this layer has no selected parts. Default: this layer.
  - `before`（可省）：string — Only with dest_path: the part of dest_path the new part is put in front of (default: last).
  - `arrival_options`（可省）：json — Only when points / edges / faces are separated. For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs). Here: modifier: { new_modifiers } = the new definition gets copies of this layer's definition's modifiers (Blender's Separate keeps the modifiers); paint: { new_images } = the paint of the separated faces goes into new images of the new definition, and this layer's definition is repacked.

### selection.delete

Deletes what is selected in this layer: selected points / edges / faces go to the delete command of the layer's geometry type (mesh.delete_elements); selected parts are taken out of the selection and deleted from the owner's parts.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).

### selection.duplicate

Duplicates what is selected in this layer. Selected parts go to part.duplicate, selected points / edges / faces to the duplicate command of the layer's geometry type (mesh.duplicate). Without dest_path: in place; afterwards the copies are selected instead of the originals (as in Blender). With dest_path (another layer of the same scene): the copies go into that layer and stay where the originals are in the world; this layer's selection stays, in dest_path the copies are selected. When dest_path's definition is not of the same geometry type as the selected elements, a new child of that geometry type is made in dest_path (part.add_child, with new_child_asset / new_child_part) and the elements go into it.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `new_parts`（可省）：list of string（不许重）（可以空） — The guids of the copied parts: one per selected part of this layer, in the order of the owner's parts list. The wrong count = nothing is done (needPartGuids says how many).
  - `dest_path`（可省）：list of string（可以空） — The path of the layer that gets the copies (part guids from the scene's root; empty = the root). Default: this layer, in place.
  - `new_child_asset`（可省）：guid — Only with dest_path: the guid for the new child's definition, used when dest_path can't hold the selected elements itself. Needed and missing = nothing is done (needChildGuids).
  - `new_child_part`（可省）：string — Only with dest_path: the guid for the new child's part in dest_path (goes with new_child_asset).
  - `arrival_options`（可省）：json — For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).

### selection.explode

Explodes the parts selected in this layer (part.explode): what each one shows is put into this layer and the part is deleted. Selected points / edges / faces have no explode: they stay, and the command says notSupported. Afterwards what came out is selected instead of the exploded parts.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `new_parts`（必有）：list of string（不许重）（可以空） — The guids for the parts that come out (part.explode's guids): for each selected part in the order of the owner's parts list, one per part of the definition it places. The wrong count = nothing is done (needPartGuids says how many).
  - `new_child_assets`（可省）：list of guid（不许重） — One per selected part (part.explode's new_child_assets): the guid for the new child that holds the geometry when this layer can't.
  - `new_child_parts`（可省）：list of string（不许重） — One per selected part (goes with new_child_assets).
  - `weld`（可省）：number — Weld distance, meters: passed to part.explode (its weld: the geometry that comes out into this layer is welded onto what is already here; one part's own points are not welded together). Default: no weld.
  - `arrival_options`（可省）：json — Passed to part.explode. For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).

### selection.hide

Hides what is selected in this layer: selected parts are taken out of the selection and get hidden = true. Mesh points / edges / faces cannot be hidden yet: they stay, and the command says notSupported.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).

### selection.replace_parent

The one part selected in this layer takes the place of its parent (the definition of this layer), and the parent becomes its child (part.replace_parent: no geometry is moved, the parent keeps its geometry and its other parts). When this layer is not the root, nothing moves in the world. When it is the root of the scene, the scene's root becomes the asset the part places, with no placement: everything keeps its relative place, and the whole scene is seen in the new root's coordinates. What was selected stays selected, except the new root itself. The path of this layer no longer exists afterwards (unless it is the root). Selected points / edges / faces are not affected.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `new_part`（可省）：string — The guid of the new part that places the old root in the new one. Only used when this layer is the root; needed and missing = nothing is done (needPartGuids).

### selection.transform

Moves, rotates and scales what is selected in this layer: the selected parts go to part.transform, the selected points / edges / faces to the transform command of the layer's geometry type (mesh.transform). First scale, then rotate, then move, all about pivot, in the layer's coordinates.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `transform`（必有）：record { translation?, rotation?, scale?, scale_axes_rotation? } — What to do; a key left out is not done.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
  - `pivot`（可省）：tuple [number, number, number] — The center for the scale and the rotation, in the layer's coordinates (default: the layer's origin).
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes (as in Blender), passed to the geometry's transform command for the selected points / edges / faces: corner values declared linear follow where the moved points now lie. Parts are not affected. Default: the geometry's own default.

### uv.delete_uvs

Deletes the UVs of the given faces in this UV map: every corner of them becomes NaN, so they have no UVs and take no room in the atlas. The faces themselves, the UVs of other faces and the UV map stay. Every face given loses its UVs, whatever is painted there; images are not touched. Returns { deleted: the given faces that had UVs }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（必有）：numbers<i32> — The faces whose UVs to delete (element indices).

### uv.pack

Packs charts: moves the charts of the given faces to free places in the atlas, each by whole texels only (shapes do not change, so the texels under them can be copied as they are). Faces not given stay exactly where they are and the given ones keep clear of them. What a chart is comes from the method given (per_face: one face is one chart); it is not guessed from the UVs. Charts keep margin texels between each other. Nothing is read from or written to any property. Returns { moved: the faces whose UVs changed; shifts: how far each of them moved, two whole numbers of texels (du, dv) per face, in the order of moved }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs.
  - `method`（必有）：string — The unwrap method that made the charts, which says what a chart is. per_face: one face is one chart. Any other word: the command does nothing and says methodNotRight.
  - `margin`（必有）：number — UV pack margin: charts keep at least this many texels between each other. A whole number, not negative.

### uv.scale

Multiplies the UVs of every face that has UVs in this UV map by one positive number, about the origin (the top left corner of the atlas): the arrangement stays, only its size changes. Charts are not kept on whole texels and the gaps between them scale too. Faces that have no UVs are left alone. Images are not touched. Returns { scaled: the faces written }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `scale`（必有）：number — The factor, a positive number.

### uv.snap

Snaps positions to the grid: every corner of the given faces moves to the nearest whole texel (u and v each rounded). Faces that have no UVs are left alone. Returns { snapped: the faces a corner of which moved }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces to snap (element indices). Default: every face that has UVs in this UV map.

### uv.unwrap

Unwraps faces: gives each given face the shape of its chart in the UV map, without looking for a place (charts unwrapped alone lie on top of each other at the top-left corner of the atlas; uv.pack places them). Faces not given are not touched. The method and texel_density are given by the caller; nothing is read from or written to any property. Method per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching, sized by texel_density. A face has no UVs when one of its corners is NaN or its corners enclose no area in the atlas. Returns { unwrapped: the faces written }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces to unwrap (element indices). Default: every face that has no UVs in this UV map.
  - `method`（必有）：string — The unwrap method. per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching. Any other word: the command does nothing and says methodNotRight.
  - `texel_density`（必有）：number — Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). A positive number.

### uv.unwrap_pack

Unwraps and packs faces: gives each given face UVs in the atlas, its chart unwrapped (as uv.unwrap) and placed (as uv.pack) clear of every face not given, which stays exactly where it is. How the two steps are done is the method's business (per_face: unwrap each face, then pack). The method, texel_density and margin are given by the caller; nothing is read from or written to any property. Pixels are not its business: the caller compares the UV map before and after. Returns { placed: the faces written }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.
  - `faces`（可省）：numbers<i32> — The faces to unwrap and pack (element indices). Default: every face that has no UVs in this UV map.
  - `method`（必有）：string — The unwrap method. per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching. Any other word: the command does nothing and says methodNotRight.
  - `texel_density`（必有）：number — Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). A positive number.
  - `margin`（必有）：number — UV pack margin: charts keep at least this many texels between each other. A whole number, not negative.

## 在文档外面（14 条）

管的是文档本身的生死，不是编辑命令：不在一份文档的 APIRegistry 里、不在一步里跑、不进历史；要等（交回 Promise）。整页一个登记处（src/systems/api/outside-document.ts）。要人点头的地方经装它的那一方递进来的问人的口。

### doc.new

Leave the open document (asks first if it has unsaved changes) and start a new one. Returns null.

- 模块：doc
- 参数：没有

### doc.open

Open a document: the gallery item named by library, or (not given) a file the person picks. Returns the open outcome (opened / refused / cancelled), or null when it did not get its turn.

- 模块：doc
- 参数：
  - `library`（可省）：string — The identifier of an item in the attached gallery. Not given: ask the person to pick a file.

### doc.save

Save = write the open document back to its home. Returns the save outcome (blank / written / downloaded / locked / declined / cancelled ...), or null when it did not get its turn.

- 模块：doc
- 参数：没有

### doc.export_copy

Hand a copy of the open document to the person (download or share). Does not clear the unsaved mark. Returns null.

- 模块：doc
- 参数：没有

### doc.rename

Rename the open document: to new_name, or (not given) to what the person types. A file on disk cannot be renamed here. Returns null.

- 模块：doc
- 参数：
  - `new_name`（可省）：string — The new name, without the suffix. Not given: ask the person.

### doc.into_gallery

Save the open document into the attached gallery as a new item. Returns the save outcome, or null when it did not get its turn.

- 模块：doc
- 参数：没有

### doc.lock

Lock the open file again: unsaved changes are saved first, and it locks only if that worked. Returns the lock state (none / locked / unlocked).

- 模块：doc
- 参数：没有

### doc.unlock

Unlock the open file (or gallery item) so that saving writes to it. Returns the lock state (none / locked / unlocked).

- 模块：doc
- 参数：没有

### doc.unlock_with_version

For a locked gallery item: save a version of it first, and unlock only if that worked. Returns the lock state.

- 模块：doc
- 参数：没有

### doc.save_version

For a gallery item: save a copy of it as a version next to it (born locked). Returns null.

- 模块：doc
- 参数：没有

### doc.revert

Go back to what the file says: read the file on disk (or the stored gallery item) again; the changes in memory are lost. Asks the person first. Returns null.

- 模块：doc
- 参数：没有

### doc.encrypt

Encrypt the open document (asks for the password). A gallery item is encrypted by the gallery; a file is written encrypted from the next save. Returns the crypt state (off / sealed / plain).

- 模块：doc
- 参数：没有

### doc.decrypt

Remove the encryption of the open document (asks the person first). Returns the crypt state (off / sealed / plain).

- 模块：doc
- 参数：没有

### doc.state

Read the state of the open document: name, home, dirty, blank, lock ...

- 模块：doc
- 参数：没有

## 历史（2 条）

不是编辑命令：不在手势里跑、不进历史、不能预演。是 document 的 undo / redo 两个口。

### history.undo

Undo the last committed gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed.

### history.redo

Redo the last undone gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed.
