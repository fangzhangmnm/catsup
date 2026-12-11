# 命令清单

<!-- 生成物：scripts/gen-commands.mts 照 APIRegistry 写的，不手改；过期 = test/command-replay.test.ts 红。 -->

一共 111 条，按程序在哪一层分三段，段里照名字排；最后一段是历史的 2 个动作，不是命令。参数不是字典、多出来的键、少了必有的键、样子不对，APIRegistry 先拒（说一句 badArgs，「<名字>: …」），什么都没写；样子之外的检查（在不在、重没重）在各条命令自己里。

参数的样子（十一种）：guid = 小写 8-4-4-4-12；string = 非空的字符串；number；boolean；json = 任何 JSON；list = 清单，默认非空（「可以空」另写；「不许重」= 里面不许有一样的）；map = 字典，键是 guid 或 string，默认非空（「可以空」另写）；tuple = 定长的清单，一格一种样子；record = 固定键的字典（多出来的键、少了必有的键都不对；带 ? 的键可省）；a | b = 几种样子里合上一种就算对；numbers<f64 / i32 / u8> = 数的数组。

## 模块和号

号是三个数，意思和文件协议的一样；管的是对外的样子（名字、参数）。删了、改名、参数的样子变了 = 这个模块升 major；加了命令、加了可以省的参数 = 升 minor。只在升 app 的版本号的时候对一次。

API 总的号：2.0.0

- `document.asset` 2.0.0（文件模型 API）
- `document.part` 2.0.0（文件模型 API）
- `history` 1.0.0（文件模型 API）
- `mesh` 2.0.0（adapter）
- `modifier` 2.0.0（系统层）
- `paint` 2.0.0（系统层）
- `part` 2.0.0（系统层）
- `selection` 2.0.0（系统层）
- `uv` 2.0.0（系统层）
- `doc` 2.0.0（在文档外面）

## 文件模型 API（29 条）

元婴对外的一层：正确性由元婴保证（写的面当场拒、每条命令之后查规矩）。用户态、MCP 可以直接叫。

### document.asset.add

Adds a new asset with the given type and properties. A definition whose geometry_type is a registered geometry type gets that type's truth columns (with no rows) in the same command.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The new asset's guid (not in this file yet).
  - `type`（必有）：string — The asset type (one of the registered types).
  - `properties`（可省）：map string → json（可以空） — Its properties (default: none).

### document.asset.add_attribute

Adds an attribute (column) to one table of an asset; if the asset has no table of that kind yet, makes one with no elements. Every element already in the table gets the value the column declares for an element that comes from nothing: NaN if spec.inheritance.grown is nan, otherwise the default (0, false, the first name; -1 for type index).

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which of the asset's tables.
  - `spec`（必有）：record { name, type, store?, tuple_size?, of?, unit?, names?, inheritance?, unknown_fields? } — The attribute.
    - `name`（必有）：string
    - `type`（必有）：string — bool, enum, index, float_with_unit, int_with_unit, generic_float or generic_int; or unknown for a type this program does not know (then give store, and the type word in unknown_fields.type).
    - `store`（可省）：string — For type unknown: how each number is stored: f64, i32, u8 or bool.
    - `tuple_size`（可省）：number — Numbers per element (default 1).
    - `of`（可省）：string — For type index: the kind of element the numbers point at.
    - `unit`（可省）：string — For type float_with_unit / int_with_unit: the unit, one of the registered units (a dimensionless number says "1").
    - `names`（可省）：list of string（不许重） — For type enum: the name of each value (value i is names[i]).
    - `inheritance`（可省）：record { merge, grown, differ, interpolation? } — How its values are inherited. Left out on a mesh's point / corner / face / edge table = filled in from the mesh's default table (by element kind and type), and the command says so.
      - `merge`（必有）：string — When several elements merge into one: all, any, first or same.
      - `grown`（必有）：string — When an element grows next to another out of nothing: empty, neighbour, or nan (float_with_unit / generic_float only: filled with NaN, meaning none; such a column may hold NaN).
      - `differ`（必有）：string — When the merged values differ: say or quiet.
      - `interpolation`（可省）：string — When an element lies between several: linear (mixed by weight; float_with_unit / generic_float only) or nearest (the one with the most weight). Left out = filled in from the mesh's default table, and said.
    - `unknown_fields`（可省）：map string → json（可以空） — Keys of its declaration this program does not read; kept as they are and written back to the file.
  - `values`（可省）：numbers<f64>（可以空） — Its values for the elements already there (elements x tuple_size); left out = every element gets the default (0 / false; -1 for a row-number attribute).

### document.asset.add_elements

Adds elements (rows) to one table of an asset; gives back their row numbers. The table must already have an attribute.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which of the asset's tables.
  - `count`（必有）：number — How many elements to add.
  - `values`（可省）：map string → numbers<f64>（可以空） — Attribute name to values for the new elements (count x that attribute's tuple_size); an attribute that is not given gets its default (0 / false; -1 for a row-number attribute).

### document.asset.copy

Copies an asset (its properties, tables and blob) to a new guid. The copy points at what the original points at; so copying an asset that owns something (points at it with { own }) is refused by the rule one-owner: use document.asset.shallow_copy, which copies the owned things along.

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

Removes an attribute (column) from one table of an asset. Removing the last one removes the table, and is refused while the table still has elements.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which of the asset's tables.
  - `attribute`（必有）：string — The attribute (column) name.

### document.asset.delete_blob

Takes an asset's bytes away.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.

### document.asset.delete_elements

Removes elements (rows) from one table of an asset; the table stays even if it is left empty.

- 模块：document.asset
- 参数：
  - `asset`（必有）：guid — The asset to write.
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which of the asset's tables.
  - `indices`（必有）：numbers<i32> — Row numbers in that table.

### document.asset.delete_geometry_metadata

Removes one note from an asset's tables.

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
  - `edit`（必有）：json — The edit; its meaning belongs to that kind of content.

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
  - `domain`（必有）：string — The kind of element (point, corner, face, edge, ...): which of the asset's tables.
  - `attribute`（必有）：string — The attribute (column) name.
  - `indices`（必有）：numbers<i32> — Row numbers in that table.
  - `values`（必有）：numbers<f64> — indices x tuple_size numbers.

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

Sets one note on an asset's tables (key to text).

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

Shallow copy: copies only the listed assets, each to its new guid (properties, tables, table notes and blob). Among the copies, a user of a listed asset now uses its copy (both kinds of reference, { ref } and { own }, keep their kind); assets not listed keep being used as the originals (shared). What a listed asset owns (points at with { own }) must be listed too, level after level, because a thing can have only one owner: if something owned is left out nothing is copied and ownedNotCopied names what is missing (document.dependency.ownClosure gives the whole list). For a deep copy, list everything it uses (its dependency closure).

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

## adapter（55 条）

系统层的东西，程序却登记在元婴的登记里、拿着元婴的写入口（现在只有自由建模的 mesh.*）。要慢慢消灭：新写的系统层的命令不许这么登记。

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
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges to bevel in the asset's own tables.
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
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to bevel in the asset's own tables.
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

Bridges two or more edge loops with faces, the way Blender's Bridge Edge Loops does (bmo_bridge.cc): loops are ordered and paired as Blender does; loops of different lengths are joined with triangles, then beautified; with faces given, they are removed and their boundary loops are bridged. Can merge the loops instead, and cut the bridge like Subdivide Edge-Ring.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of the selected edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of the selected faces (removed, and their boundary used; their edges count as selected) in the asset's own tables.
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
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the knots in the asset's own tables.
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
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `only`（可省）：boolean — Delete just these and leave everything else behind (default false). Faces: Blender's Only Faces (their edges and points stay). Edges: Blender's Only Edges & Faces (the faces along them go, their points stay). Points cannot be given with it.

### mesh.delete_loose

Deletes the loose ones among what is given, the way Blender's Delete Loose does: faces that share no edge with another face, edges with no face, points with no edge. Faces first, then edges, then points.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.

### mesh.dissolve

Dissolves points / edges / faces the way Blender's Dissolve Vertices / Edges / Faces do (bmo_dissolve.cc): removes them and joins what was around them, without leaving a hole. Points first, then edges, then faces.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `use_points`（可省）：boolean — Also dissolve points left with exactly two edges. Edges: default true; faces: default false. Blender's use_verts.
  - `face_split`（可省）：boolean — Points and edges: first split the corners off the surrounding faces, so those faces are not joined into one (default false). Blender's use_face_split.
  - `boundary_tear`（可省）：boolean — Points only: on an open border, remove the corner instead of joining across it (default false). Blender's use_boundary_tear.
  - `angle_threshold`（可省）：number — Edges only: with use_points, do not dissolve a point where its two edges turn by more than this, radians (0 to pi; default pi = no limit). Blender's angle_threshold.

### mesh.dissolve_degenerate

Dissolves degenerate geometry among the given edges, the way Blender's Degenerate Dissolve does: collapses edges shorter than the distance and clips face corners that have folded flat onto a line.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges to look among in the asset's own tables.
  - `distance`（可省）：number — Shorter than this counts as zero, meters (more than 0; default 0.0001, as in Blender). Blender's threshold.

### mesh.dissolve_limited

Limited dissolve, the way Blender's Limited Dissolve does (bmesh_decimate_dissolve.cc): joins faces across the given edges where they are nearly flat, then removes the given points where their two edges are nearly straight.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `angle_limit`（可省）：number — Max angle, radians (0 to pi; default 5 degrees; more than 90 degrees counts as 90, as in Blender). Blender's angle_limit.
  - `dissolve_boundaries`（可省）：boolean — Remove every given point that has exactly two edges, whatever the angle (default false). Blender's use_dissolve_boundaries.
  - `delimit`（可省）：json — What stops faces from joining: a list of "normal" (faces wound opposite ways), "material", "seam", "sharp". Default ["normal"], as in Blender.

### mesh.duplicate

Duplicates points / edges / faces the way Blender's Duplicate does (MESH_OT_duplicate; bmesh duplicate): each given element gets a copy in place, not connected to the original; a face brings its edges and points, an edge its two points; every column is copied. Without dest: inside the same geometry; then, as in Blender, everything is deselected and the copies are selected; the active element moves to its copy. With dest (bmesh duplicate's dest: 'optionally into a destination mesh'): the copies go into dest's mesh; point positions go through route, every other column is copied as the numbers it holds; row-number columns follow the copies (a row not copied along = -1); a column dest lacks is added with its declaration, a column declared differently on the two sides refuses the whole command (columnMismatch). The source's selection stays; in dest everything is deselected and the copies are selected. Returns the copies' rows (with dest: rows in dest).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `dest`（可省）：guid — The definition whose mesh gets the copies (default: the same geometry).
  - `route`（可省）：record { up?, down? } — Only with dest: the way from this geometry's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### mesh.duplicate_all

Duplicates the whole geometry of this asset (every point, edge and face) into dest's mesh: what mesh.duplicate with dest does, with nothing to name. Point positions go through route, every other column is copied as it is; in dest everything is deselected and the copies are selected. A geometry with nothing in it = nothing is done.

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
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `value`（可省）：tuple [number, number, number] — How far the copies move, meters, in this geometry's own space (Blender's translate value; default [0, 0, 0] = leave them in place).

### mesh.extrude_faces

Extrudes each face on its own the way Blender's Extrude Individual Faces does (bmo_extrude_discrete_faces): every face gets its own copy and a ring of side faces; then each copy moves along its face's normal. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Row numbers of the faces to extrude in the asset's own tables.
  - `along`（可省）：number — How far each face moves along its own normal, meters (default 0 = leave it in place).
  - `steps`（可省）：number — Extrude this many times, each time from the faces the previous time made, each time moved by along (as Blender's Extrude Repeat; whole number 1 to 1000, default 1).

### mesh.extrude_region

Extrudes the way Blender's Extrude Region does (bmo_extrude_face_region): the given faces as one region, edges and points too; then moves the new part by an offset, or each new point along its own normal direction. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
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
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to flatten in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges joining the points into pieces in the asset's own tables.
  - `plane`（可省）：json — "best_fit" (default), "normal", or a normal [x, y, z] (S X 0 = [1, 0, 0]; the view direction for LoopTools' View).
  - `origin`（可省）：tuple [number, number, number] — A point the result goes through, meters (default: each piece's center).
  - `groups`（可省）：string — "connected" (default; each piece joined by the given edges is done on its own, as LoopTools does) or "together" (all the given points as one, as S X 0 in Blender).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.flip_faces

Flips faces (reverses their corner order; each corner keeps its values, so they stay with their points).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Row numbers of the faces to flip in the asset's own tables.

### mesh.inset_faces

Insets faces the way Blender's Inset Faces does (bmo_inset.cc): by default the given faces as one region (only its border is inset); individual = each face on its own. Lengths in meters.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（必有）：numbers<f64>（可以空） — Row numbers of the faces to inset in the asset's own tables.
  - `distance`（必有）：number — Inset thickness, meters (0 or more). Blender's thickness.
  - `individual`（可省）：boolean — Each face on its own instead of one region (default false, as in Blender).
  - `depth`（可省）：number — Raise the inset along the normals, meters (default 0).
  - `even`（可省）：boolean — Offset even: keep the inset width the same at corners (default true).
  - `relative`（可省）：boolean — Offset relative: scale by the lengths of nearby edges (default false).
  - `boundary`（可省）：boolean — Region only: inset open borders too (default true).
  - `edge_rail`（可省）：boolean — Region only: slide along the edge two adjacent faces share (default false).
  - `outset`（可省）：boolean — Region only: outset rather than inset, i.e. inset every face that is not given (hidden ones left out) with no open borders; depth still raises the given faces (Blender's Outset; default false).
  - `select_outer`（可省）：boolean — Select the new ring of faces instead of the given faces (Blender's Select Outer; default false).
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).

### mesh.knife

Knife cut the way Blender's Knife tool lands its cuts (knife_make_cuts): knife points {point: row} | {edge: row, t} | {face: row, at: [x, y, z] meters}, and knife edges {a, b, face} between them, each lying in one face.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：list of json — Knife points: {point: row} on a point; {edge: row, t} on an edge, t from the first point the table writes for it (between 0 and 1); {face: row, at: [x, y, z]} inside a face, meters.
  - `edges`（必有）：list of json — Knife edges {a, b, face}: a, b = indexes into points; face = row of the face this piece of the cut lies in (both ends must be on it).

### mesh.loft

Lofts a smooth NURBS surface through two or more edge loops (sections) and meshes it as quads: the surface goes exactly through every point of every loop (global surface interpolation / skinning, The NURBS Book 9.2.5 and 10.3), cuts rows are added between each two loops. Loops are found, ordered and aligned as Bridge Edge Loops does; every loop needs the same number of points and all open or all closed. With faces given, they are removed and their boundary loops are used.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of the selected edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of the selected faces (removed, and their boundary used; their edges count as selected) in the asset's own tables.
  - `cuts`（可省）：number — Rows added between each two loops (0 to 1000; default 4).
  - `closed`（可省）：boolean — Connect the last loop back to the first (three loops or more; default false).
  - `degree`（可省）：number — Degree across the loops (1 to 7; default 3; lowered when there are too few loops: two loops = 1, straight).
  - `method`（可省）：string — How the surface parameters between loops are spaced: chord (default; by distance) | centripetal (square root of distance; fewer wiggles at sharp turns).
  - `sections`（可省）：list of numbers<i32> — Give the sections directly instead of edges / faces: an ordered list of sections, each an ordered list of point rows (all the same length). Point i of section k connects to point i of section k + 1; nothing is reordered, flipped or rotated, and the face direction follows the given order. Needs sections_closed.
  - `sections_closed`（可省）：boolean — With sections: each section is closed (its last point joins its first).

### mesh.loop_cut

Loop cut and slide through an edge, the way Blender's Loop Cut and Slide does (edge ring over quads, subdivided together, then edge slide).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edge`（必有）：number — Row of the edge the loop starts from.
  - `cuts`（可省）：number — How many loops (1 to 64; default 1). Blender's number_cuts.
  - `smoothness`（可省）：number — Bulge the new loops out along the normals (-1000 to 1000; default 0). Blender's smoothness.
  - `falloff`（可省）：string — Smoothness falloff: inverse_square (default) | smooth | sphere | root | sharp | linear.
  - `factor`（可省）：number — Edge slide after the cut (-1 to 1; default 0 = in the middle); positive = towards the second point the table writes for the start edge.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).

### mesh.make_circle

Moves loops into circles (LoopTools Circle). Loops come from the given edges (edges inside the given faces do not count); a lone given point makes the ring of faces around it a circle and is flattened onto it.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges (they join the points into pieces / loops) in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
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
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.

### mesh.merge_by_distance

Merges points closer than a distance the way Blender's Merge > By Distance does (remove_doubles): each group merges into one point, which stays where it was.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to look among (two or more) in the asset's own tables.
  - `distance`（可省）：number — Merge distance, meters (0 or more; default 0.0001, as in Blender).
  - `unselected`（可省）：boolean — Also merge the given points onto points that are not given; those stay where they are and are never merged away (default false). Blender's use_unselected. With it one point is enough.

### mesh.merge_each

Merges each connected group of the given edges into its own point at that group's center (分别合并; Blender's Merge > Collapse, bmo_collapse_exec; old names: 塌缩, Collapse, Blender 中文版的塌陷).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges; each connected group becomes one point in the asset's own tables.

### mesh.merge_points

Merges points into one the way Blender's Merge does (pointmerge): at their center, at the first or the last one given, or at a position in meters (Blender's At Cursor). The point with the lowest row is the one left.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to merge (two or more) in the asset's own tables.
  - `target`（必有）：json — "center", "first", "last", or [x, y, z] in meters.

### mesh.move_points

Moves points to the given positions (this geometry's own space, meters). Writes point.position directly; nothing else changes. Used by proportional editing, where each point moves by its own amount.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to move in the asset's own tables.
  - `new_positions`（必有）：numbers<f64>（可以空） — x y z for each point, in the same order as points, meters.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false).

### mesh.randomize

Moves points by random amounts (Blender Randomize): each goes offset × t in a random direction, t between uniform and 1; normal bends the directions toward the point normal. The same seed and points give the same result.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points in the asset's own tables.
  - `offset`（可省）：number — Distance in meters, -10 to 10 (default 0.1, as Blender's menu gives it).
  - `uniform`（可省）：number — 0 to 1 (default 0): the least share of offset each point moves.
  - `normal`（可省）：number — 0 to 1 (default 0): how much the directions follow the point normals.
  - `seed`（可省）：number — Whole number 0 to 10000 (default 0).

### mesh.relax

Relaxes chains of edges so they are smoother (LoopTools Relax): every other point moves halfway to a spline through its neighbours, alternating, for some iterations.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges (chains and loops) in the asset's own tables.
  - `interpolation`（可省）：string — "cubic" (default) or "linear".
  - `iterations`（可省）：number — How many times, 1 to 100 (default 1; LoopTools offers 1, 3, 5, 10, 25).
  - `regular`（可省）：boolean — Also even out the spacing (default true).

### mesh.replace_all

Replaces the whole geometry of this asset with the given tables (domain -> { rows, dead, columns: name -> { width, values } }): the stored rows keep their row numbers, extra rows are added at the end, rows dead in the given tables are deleted, and only the values that differ are written. A column the stored tables lack is added only if it is one of the mesh's built-in columns. The mesh rules are checked once, after everything is written.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `tables`（必有）：json — The whole geometry, as tables (AttributeTablesJson): row-number columns already point at rows of these tables.

### mesh.select_around

Selects the clicked element and what touches it, the way a double-click does in SketchUp: a face = the faces reached from it across edges not marked sharp, and their edges (Blender Select Linked with delimit Sharp); an edge = the edge and the faces on either side; a point = the point and the points joined to it by an edge. Points of a face or edge are not added. Adds to the selection; deselect = take the same elements out instead (Ctrl double-click).

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `point`（可省）：number — Row of the clicked point.
  - `edge`（可省）：number — Row of the clicked edge.
  - `face`（可省）：number — Row of the clicked face.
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
  - `point`（可省）：number — Row of the clicked point.
  - `edge`（可省）：number — Row of the clicked edge.
  - `face`（可省）：number — Row of the clicked face.
  - `deselect`（可省）：boolean — Take the linked part out of the selection instead of adding it (default false).

### mesh.select_loop

Selects a loop the way Blender's Loop Select does (mouse_mesh_loop). Give the edge, point or face that was clicked: an edge = edge loop (or ring) from it; a point = the points of the loop (Blender's vertex mode); a face = the face loop (Blender's face mode). For a point or face, the start edge is its edge nearest the cursor ray, as Blender takes the edge nearest the cursor. On a boundary edge whose loop is already all selected, it takes the whole boundary instead (and back), as Blender cycles.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edge`（可省）：number — Row of the clicked edge (start edge).
  - `point`（可省）：number — Row of the clicked point: select the points of the loop through its edge nearest the ray.
  - `face`（可省）：number — Row of the clicked face: select the face loop across its edge nearest the ray.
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
  - `point`（可省）：number — Row of the start point.
  - `edge`（可省）：number — Row of the start edge.
  - `face`（可省）：number — Row of the start face.
  - `skip`（可省）：number — How many to deselect in each repeat (1 or more; default 1). Blender's Deselected.
  - `nth`（可省）：number — How many to keep in each repeat (1 or more; default 1). Blender's Selected.
  - `offset`（可省）：number — Shift of the repeat (whole number; default 0).

### mesh.select_random

Selects (or deselects) a random share of the elements of one kind, the way Blender's Select Random does: all elements of that kind in row order, shuffled with Blender's random number generator from seed, the first ratio of them.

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
  - `from`（可省）：number — Row of the element the path starts at. Left out = the Active Selection (Blender's active element); no Active Selection of that kind = says so and changes nothing.
  - `to`（必有）：number — Row of the element the path ends at (the clicked one).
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

Separates points / edges / faces into dest's mesh the way Blender's Separate > Selection does (MESH_OT_separate, mesh_separate_selected): what is given is first completed upwards as Blender's selection flush does (an edge whose two points are both given comes along; a face all of whose edges come along comes along), then copied into dest as mesh.duplicate with dest does, then removed here as bmesh's delete with DEL_FACES does: the faces that went are deleted; an edge that went is deleted unless a face that stays still runs along it; a point that went is deleted unless an edge that stays still uses it. Nothing that was not given or completed is touched. Here, what is left of the given elements is deselected; in dest everything is deselected and the copies are selected. Says facesCameAlong / edgesCameAlong when the completion added something. Returns the copies' rows in dest.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `dest`（必有）：guid — The definition whose mesh gets what is separated (not this one).
  - `route`（可省）：record { up?, down? } — The way from this geometry's layer to dest's layer (default: both have the same coordinates).
    - `up`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.
    - `down`（可省）：list of record { position?, rotation?, scale? }（可以空） — The placements of the layers entered on the way down to dest's layer, outermost first.

### mesh.set_edge_marks

Sets or clears one mark on edges: sharp / smooth (turning one on clears the other; turning one off clears only edges that have it), soft, hidden, uv_seam.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges in the asset's own tables.
  - `mark`（必有）：string — sharp | smooth | soft | hidden | uv_seam
  - `on`（必有）：boolean — Set (true) or clear (false).

### mesh.shrink_fatten

Moves each point along its own normal by the same distance, the way Blender's Shrink/Fatten does: a point on given faces uses the angle-weighted normal of those faces, any other point the angle-weighted normal of all faces around it. An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `distance`（必有）：number — How far each point moves along its normal, meters; > 0 = fatten (outward), < 0 = shrink.
  - `even`（可省）：boolean — Offset Even: scale each point by its shell factor so the thickness stays even (default false, as in Blender).

### mesh.smooth_laplacian

Laplacian smooth (Blender Smooth Laplacian): solves for new places with cotangent weights over the faces whose points are all given; points on an open border or next to faces not given smooth only along the border.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points in the asset's own tables.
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
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points in the asset's own tables.
  - `factor`（可省）：number — How far toward the average, -10 to 10 (default 0.5, as Blender's menu gives it).
  - `repeat`（可省）：number — How many times, 1 to 1000 (default 1).
  - `axes`（可省）：tuple [boolean, boolean, boolean] — Which of x, y, z may change (default all three).

### mesh.space_evenly

Spaces the points of each chain of edges evenly along it (LoopTools Space): the points move along a spline through where they are now; an open chain's ends stay.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `edges`（必有）：numbers<f64>（可以空） — Row numbers of the edges (chains and loops) in the asset's own tables.
  - `interpolation`（可省）：string — "cubic" (default) or "linear" (points stay on the edges as they are).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.straighten

Moves points onto a straight line (S X 0 S Y 0 in Blender). The line is the best fit, the line through the two ends of a chain of edges, or one along a given direction.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to straighten in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges joining the points into pieces (needed for "ends") in the asset's own tables.
  - `line`（可省）：json — "best_fit" (default), "ends" (through the two ends of each open chain; the ends stay), or a direction [x, y, z].
  - `origin`（可省）：tuple [number, number, number] — A point the result goes through, meters (default: each piece's center).
  - `groups`（可省）：string — "connected" (default; each piece joined by the given edges is done on its own, as LoopTools does) or "together" (all the given points as one, as S X 0 in Blender).
  - `influence`（可省）：number — How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.

### mesh.to_sphere

Pushes points toward a sphere (Blender To Sphere): each point slides along the line from the center, toward the average distance of all of them.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points in the asset's own tables.
  - `factor`（可省）：number — 0 = as they are, 1 = on the sphere (default 1).
  - `center`（可省）：tuple [number, number, number] — The center in meters (default: the points' median point).

### mesh.transform

Moves, rotates and scales points / edges / faces: first scale along this geometry's axes, then rotate, then move, all about pivot (the same transform part.transform takes). An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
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
  - `points`（必有）：numbers<f64>（可以空） — Row numbers of the points to move in the asset's own tables.
  - `matrix`（必有）：numbers<f64> — 12 numbers: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz], translation in meters.
  - `correct_face_attributes`（可省）：boolean — Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false).

### mesh.weld_onto

Welds the named elements onto the rest of the mesh: each point of the named points / edges / faces that is within the distance of a point that is not named merges into that point, which stays where it is. Named points are never merged with each other, and points that are not named are never merged away. (Merge by Distance restricted to pairs across the two sets; used after exploding a part into this layer.)

- 模块：mesh
- 参数：
  - `asset`（必有）：guid — The definition whose freeform geometry this changes.
  - `points`（可省）：numbers<f64>（可以空） — Row numbers of points in the asset's own tables.
  - `edges`（可省）：numbers<f64>（可以空） — Row numbers of edges in the asset's own tables.
  - `faces`（可省）：numbers<f64>（可以空） — Row numbers of faces in the asset's own tables.
  - `distance`（可省）：number — Weld distance, meters (0 or more; default 0.0001, as mesh.merge_by_distance).

## 系统层（27 条）

一条系统层的命令 = 一段只叫已登记命令的程序：拿到的只有读的入口和「叫一条命令」，拿不到元婴的写入口。

### modifier.add

Adds a modifier to a definition's modifiers. Every param is written out in the item (the modifier's defaults fill the ones not given). Where it goes: a modifier whose every row comes from one stored row (mirror) goes before the first modifier that makes new rows (subdivision), so that what it makes can still be picked; any other goes at the end. modifier.move changes the order.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `type`（必有）：string — The kind of modifier: mirror | subdivision.
  - `new_modifier`（必有）：guid — The guid of the new item (the caller mints it).
  - `params`（可省）：json — The modifier's own params (a dictionary); the ones not given take the modifier's defaults.
  - `enabled`（可省）：boolean — Default true.

### modifier.apply

Applies a modifier: what the definition's modifiers make, from the first item up to and including this one, is written into the stored geometry, and those items are removed from the list, in one step. Only items that run count: switched-off items and items this program does not run stay in the list, so what is seen does not change. The item itself must run. Returns the guids of the items applied.

- 模块：modifier
- 参数：
  - `asset`（必有）：guid — The definition that carries the modifiers.
  - `modifier`（必有）：guid — The modifier item, by its guid.

### modifier.move

Moves one modifier item (readable or not) to just before another item of the same definition, or to the end. The modifiers run in the order of the list.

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

### paint.add_image

Starts painting: adds a blank image owned by one row of the definition's image_mapping, makes the UV column if it is not there, and lays out every face that has no place in it (uv.layout, with the method and texel_density given here, which the column's uv_layout entry then remembers). The image starts as large as the column's extent. Does nothing and says semanticTaken if the row already has an image. Returns { image, uv, width, height }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `new_image`（必有）：guid — The GUID of the new image.
  - `semantic`（可省）：string — The name of the semantic (a row of image_mapping). Default: color.
  - `uv_map`（可省）：string — The corner column to paint along (pixel coordinates of the image; unit px). Default: the column of the first row of image_mapping; if there is no row, a new column UVMap (UVMap.001, … if taken).
  - `method`（可省）：string — How the UV system lays this column out (uv.layout's method). Default: the method in the column's uv_layout entry; for a column made here, per_face.
  - `texel_density`（可省）：number — Texels per meter of surface (uv.layout's texel_density). Default: the texel_density in the column's uv_layout entry.

### paint.stroke

One stroke: the tips (spheres in the definition's own space) leave paint on the image of one row of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. Faces the tips touch that have no place in the UV column are laid out first (uv.layout, by the column's uv_layout entry) and the cells they land on are cleared; the canvas grows if the column's extent outgrows it. Does nothing and says a line if the row has no image, the column is not there, or the image is not unfolded yet. Returns { cells: how many cells got paint }.

- 模块：paint
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `semantic`（可省）：string — The name of the semantic (a row of image_mapping). Default: color.
  - `tips`（必有）：numbers<f64> — The tips in order, 5 numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1).
  - `brush`（必有）：record { color, hardness, accumulate, erase?, pixel? } — The brush.
    - `color`（必有）：tuple [number, number, number] — sRGB, each from 0 to 1.
    - `hardness`（必有）：number — 0 to 1: how much of the radius is the hard core.
    - `accumulate`（必有）：string — Within the stroke: max (each cell keeps the most any tip gave it) or over (tips build up one over another).
    - `erase`（可省）：boolean — Eraser.
    - `pixel`（可省）：boolean — Pixel pen: a cell is either fully inside a tip or not at all.

### part.add_child

Makes a new empty definition of the given geometry type (no geometry yet) and places it last in the owner's parts. The geometry type is written as given; whether this program has an engine for it is not checked here.

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `geometry_type`（必有）：string — The new definition's geometry type, e.g. "empty" or "mesh".
  - `new_asset`（必有）：guid — The new definition's guid (not in this file yet).
  - `new_part`（必有）：string — The new part's guid (not in the owner's parts yet).
  - `name`（可省）：string — The new definition's name (default: it has no name property).
  - `transform`（可省）：record { translation?, rotation?, scale?, scale_axes_rotation? } — Where the new part is placed in the owner (default: at the owner's origin, not rotated or scaled).
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.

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
  - `transform`（可省）：record { translation?, rotation?, scale?, scale_axes_rotation? } — Where the new parent is placed in the owner (default: at the owner's origin, not rotated or scaled). The moved parts' transforms are changed so they stay where they were.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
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

Explodes the given parts, as SketchUp's Explode does: for each, everything in the definition it places — that definition's own parts (part.duplicate with dest: new guids, the same assets and overrides) and its whole geometry (the duplicateAll command the engine of its geometry type declares) — is put into the owner where the part showed it, and the part is deleted from the owner's parts. Nothing moves in the world. The definition itself stays. When the owner's definition is not of the same geometry type as the exploded one, the geometry goes into a new child of that geometry type placed where the part was (new_child_assets / new_child_parts). Refused when a copy can't stay in place (cannotKeepPlace) or when the geometry is of a type no engine can copy as a whole (noGeometryCommand).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_parts`（必有）：list of string（不许重）（可以空） — The guids for the parts that come out: for each exploded part in the given order, one per part of the definition it places, in that definition's order. The wrong count = nothing is done (needPartGuids says how many).
  - `new_child_assets`（可省）：list of guid（不许重） — One per exploded part: the guid for the definition of the new child that holds the geometry when the owner can't. Needed and missing = nothing is done (needChildGuids); given and not needed = not used.
  - `new_child_parts`（可省）：list of string（不许重） — One per exploded part: the guid for that new child's part in the owner (goes with new_child_assets).
  - `weld`（可省）：number — Weld distance, meters (0 or more): each exploded part's geometry, once copied into the owner's own geometry, is welded onto what else is in it at that moment (the weldElements command the engine of that geometry type declares; for a mesh, mesh.weld_onto): one part's own points are never welded together, a part welds onto what was there and onto the parts copied in before it. Geometry that goes into a new child is not welded. Says weldSkipped when the geometry type has no weld. Default: no weld.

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

### part.make_unique

Copies the one asset the given parts place to a new guid and makes those parts place the copy. What that asset owns (points at with { own }, level after level; document.dependency.ownClosure lists it) is copied along, each to the new guid given in owned, and the copy owns the copies; if owned leaves one out nothing is done (ownedNotCopied names what is missing).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `new_asset`（必有）：guid — The new guid for the copy.
  - `owned`（可省）：map string → guid（可以空） — Old guid to new guid for each thing the asset owns (default: none).

### part.reset_origin

Puts the origin of the asset a part places where its owner's origin is, as Blender's Apply Location: the part's position becomes zero, its rotation and scale stay, and nothing moves in the world (part.set_origin with the point that does it; every other part placing the same asset is compensated by it). Refused as part.set_origin is, and when the part's scale has a 0 (zeroScale).

- 模块：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — The part, in the owner's parts.

### part.set_origin

Moves the origin of a definition to the given point of its current coordinates, and nothing moves in the world: the definition's whole geometry is moved back (by the command the engine of its geometry type declares), its own parts are moved back, and every part that places it gets its position compensated. Refused when no part places it (the root of a scene: the world would move), when something other than a parts list points at it, or when it has geometry no engine can move as a whole.

- 模块：part
- 参数：
  - `asset`（必有）：guid — The definition whose origin moves.
  - `origin`（必有）：tuple [number, number, number] — The new origin, in the definition's current coordinates.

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

Makes what is selected in this layer a component (SketchUp's Make Component; with only parts selected: Unity's create empty parent): a new definition is made and placed in this layer; the selected parts are moved into it (part.create_parent: they keep their guids and stay where they are in the world); the selected points / edges / faces are separated into it (the separate command of the layer's geometry type: what comes along and what stays is that geometry's rule; for a mesh, Blender's Separate). With elements selected the new definition is of the layer's geometry type, otherwise empty. Afterwards the new part is the layer's selected part.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).
  - `new_asset`（必有）：guid — The new definition's guid (not in this file yet).
  - `new_part`（必有）：string — The new part's guid (not in the layer's parts yet).
  - `name`（可省）：string — The new definition's name (default: it has no name property).
  - `transform`（可省）：record { translation?, rotation?, scale?, scale_axes_rotation? } — Where the new part is placed in this layer (default: at the layer's origin, not rotated or scaled). What goes into it stays where it was in the world.
    - `translation`（可省）：tuple [number, number, number] — Move by this (in the owner's coordinates).
    - `rotation`（可省）：record { axis, angle }
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
    - `scale`（可省）：tuple [number, number, number] — Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).
    - `scale_axes_rotation`（可省）：record { axis, angle } — The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.
      - `axis`（必有）：tuple [number, number, number] — Not zero; need not be unit length.
      - `angle`（必有）：number — Degrees, counterclockwise looking down the axis.
  - `dest_path`（可省）：list of string（可以空） — The path of the layer that gets the new part instead of this layer (part guids from the scene's root; empty = the root); the new part stays where it is in the world (part.set_parent). With the layer's own owner as dest_path: Blender's Separate (the new part is a sibling of the object being edited). Afterwards the new part is selected in dest_path and this layer has no selected parts. Default: this layer.
  - `before`（可省）：string — Only with dest_path: the part of dest_path the new part is put in front of (default: last).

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

### selection.hide

Hides what is selected in this layer: selected parts are taken out of the selection and get hidden = true. Mesh points / edges / faces cannot be hidden yet: they stay, and the command says notSupported.

- 模块：selection
- 参数：
  - `scene`（必有）：guid — The editor scene whose view_layer holds the selection.
  - `active_path`（必有）：list of string（可以空） — The path of the layer being edited (part guids from the scene's root; empty = the root).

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

### uv.layout

Lays faces out: finds each face a place on the canvas and writes it into the corner column (every corner of a laid-out face is written). A face has no place when one of its corners is NaN, or when its corners enclose no area on the canvas (less than a billionth of a square cell: they sit on one point or one line). Each face becomes one block: the face flattened onto its own plane, its longest edge horizontal, no stretching; blocks do not overlap and sit at whole cells. Pixels are not its business: the caller compares the column before and after. How a column is laid out is remembered in the definition's property uv_layout, one entry per column (method, density): method and density each come from the argument if given, else from the entry; what is given is written into the entry in the same step. A column with no entry is not assigned to automatic layout: the command does nothing and says uvLayoutNotAssigned. Method manual: nothing is laid out (uvLayoutManual, unless manual was given just now, which records it). Returns { placed: the faces written }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The corner column that holds the positions: two decimal numbers (u, v) per corner, in cells.
  - `faces`（可省）：numbers<i32> — The faces to lay out (row numbers). Default: every face that has no place in this column.
  - `existing`（可省）：string — keep (default): faces not given stay exactly where they are, and the given ones keep clear of them. move: every face that has a place may move too (it keeps its shape and moves by whole cells; faces that have no place and are not given stay as they are).
  - `method`（可省）：string — per_face: each face becomes one chart. manual: the UV system lays nothing out in this column; the positions are edited by hand. Given = used and remembered in the column's uv_layout entry. Default: the method in the entry.
  - `texel_density`（可省）：number — Units of this column per meter of surface for the faces laid out (texels per meter in a px column). Given = used and remembered in the column's uv_layout entry. Default: the density in the entry; if there is none, the command does nothing and says noDensity.

### uv.snap

Snaps positions to the grid: every corner of the given faces moves to the nearest whole cell (u and v each rounded). Faces that have no place are left alone. Returns { snapped: the faces a corner of which moved }.

- 模块：uv
- 参数：
  - `asset`（必有）：guid — The definition (a mesh).
  - `uv_map`（必有）：string — The corner column that holds the positions: two decimal numbers (u, v) per corner, in cells.
  - `faces`（可省）：numbers<i32> — The faces to snap (row numbers). Default: every face that has a place in this column.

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
