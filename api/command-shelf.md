# 上架清单

<!-- 生成物：scripts/gen-command-shelf.mts 照命令登记册和上架登记写的，不手改；重跑 node scripts/gen-command-shelf.mts。不是测试，缺入口不拦。 -->

每条命令从哪个不靠键盘的入口叫得到（UX 表第 5 件；user 11-30「小白模式争取可以不用键盘可以做全量操作」「做成一条能机械查的规矩 红了不拦」「先默认所有命令全部下架」）。键盘入口不在这一页。
上架登记 = `src/user-space/command-shelf.ts`（现有入口）+ `src/freeform/tools/context-menu.ts`（自由建模的右键菜单，菜单照它生成）；不上架的组 = `asset`（只给程序和指令接口用）。

一共 157 条命令：上架了 54 条，没上架 102 条，不上架 1 条。

## 登记对不上的

- `part.make_unique`（右键点在部件上 › 层次编辑 › 做成唯一）：`src/user-space/tools/hierarchy-items.ts` 里没写着这条命令的名字
- `modifier.add`（右键点在一个部件上、点在点边面上、空处（那个定义还没有对称 / 细分）› 层次编辑 › 加对称（轴在马后炮里改）、加细分（级数在马后炮里改））：`src/user-space/tools/hierarchy-items.ts` 里没写着这条命令的名字
- `modifier.set`（物件设置窗口 › 修改器那一页 › 一个条目的「开着」和参数的格子）：`src/user-space/interaction/object-sections/modifiers.ts` 里没写着这条命令的名字

## 上架了（54 条）

| 命令 | 入口 |
| --- | --- |
| `document.part.reorder` | 层级窗口：左上「层级」› 在同一个父亲底下把一行拖到两行之间（排序） |
| `mesh.add_primitive` | 工具栏：工具栏 › 创建 |
| `mesh.bridge_edge_loops` | 右键菜单：右键点在这一层的点、边、面上 › 桥接（选着两圈边或者两片面） |
| `mesh.delete_elements` | 工具栏：工具栏 › 橡皮 |
| `mesh.extrude_faces` | 工具条：工具栏 › 挤出 › 工具条的挤法「各自的面」 |
| `mesh.extrude_region` | 工具栏：工具栏 › 挤出 |
| `mesh.inset_faces` | 工具栏：工具栏 › 插入 |
| `mesh.knife` | 工具栏：工具栏 › 刀<br>右键菜单：右键点在这一层的点、边、面上 › 连线 |
| `mesh.merge` | 右键菜单：右键点在这一层的点、边、面上 › 合并 › 到中心<br>右键菜单：右键点在这一层的点、边、面上 › 合并 › 到点中的这一个<br>右键菜单：右键点在这一层的点、边、面上 › 合并 › 到最后一个<br>右键菜单：右键点在这一层的点、边、面上 › 合并 › 分别合并<br>右键菜单：右键点在这一层的点、边、面上 › 合并 › 按距离<br>右键菜单：右键点在这一层的点、边、面上 › 合并 › 按距离（含没选的） |
| `mesh.move_points` | 工具条：工具栏 › 变换 › 工具条的「软选择」 |
| `mesh.select_less` | 右键胶囊：「选」里右键 › 胶囊的 − |
| `mesh.select_linked` | 右键胶囊：「选」里右键点在图元上 › 连着的一整块 |
| `mesh.select_loop` | 右键胶囊：「选」里右键点在图元上 › 一圈 / 一环 |
| `mesh.select_mirror` | 胶囊「…」：「选」里右键 › … › 镜像（X） |
| `mesh.select_more` | 右键胶囊：「选」里右键 › 胶囊的 + |
| `mesh.select_non_manifold` | 胶囊「…」：「选」里右键 › … › 非流形 |
| `mesh.select_nth` | 胶囊「…」：「选」里右键点在图元上 › … › 隔一个取消 |
| `mesh.select_random` | 胶囊「…」：「选」里右键 › … › 随机选一半 |
| `mesh.select_sharp_edges` | 胶囊「…」：「选」里右键 › … › 尖锐边 |
| `mesh.select_similar` | 胶囊「…」：「选」里右键点在图元上 › … › 选相似的 |
| `mesh.transform_points` | 工具栏：工具栏 › 挪（按在没选着的点、边、面上拖）；这一层被不均匀地缩过时的变换 |
| `modifier.add` | 右键菜单：右键点在一个部件上、点在点边面上、空处（那个定义还没有对称 / 细分）› 层次编辑 › 加对称（轴在马后炮里改）、加细分（级数在马后炮里改） |
| `modifier.apply` | 物件设置窗口：物件设置窗口 › 修改器那一页 › 一个条目的「应用」；右键 › 层次编辑 › 应用修改器 |
| `modifier.move` | 物件设置窗口：物件设置窗口 › 修改器那一页 › 一个条目的「上移」「下移」 |
| `modifier.remove` | 右键菜单：右键点在一个部件上、点在点边面上、空处（那个定义有修改器）› 层次编辑 › 拿掉修改器 |
| `modifier.set` | 物件设置窗口：物件设置窗口 › 修改器那一页 › 一个条目的「开着」和参数的格子 |
| `paint.clear_layer` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 清空内容 |
| `paint.color_balance` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 色彩平衡… |
| `paint.curves` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 曲线… |
| `paint.delete_uv_map` | 物件设置窗口：物件设置窗口 › 绘制那一页 › 一个 UV map 那一节的「删除」 |
| `paint.duplicate_layer` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 复制图层 |
| `paint.flood_fill` | 工具栏：工具栏 › 油漆桶（绘制模式） |
| `paint.gradient_map` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 渐变映射… |
| `paint.hue_saturation` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 色相 / 饱和度 / 亮度… |
| `paint.merge_all_to_new_layer` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 合并全部为新层 |
| `paint.merge_layer_down` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 向下合并 |
| `paint.repack` | 物件设置窗口：物件设置窗口 › 绘制那一页 › 自动的 UV map 那一节的「重排」 |
| `paint.resample` | 物件设置窗口：物件设置窗口 › 绘制那一页 › 自动的 UV map 那一节的「改分辨率…」 |
| `paint.scale_atlas` | 物件设置窗口：物件设置窗口 › 绘制那一页 › 手动的 UV map 那一节的「改分辨率…」 |
| `paint.set_texel_density_scale` | 右键菜单：自由建模里选着面右键（这一层有自己的画布）› 编辑 › 贴图密度 ›（×2、÷2、还原；任意倍数、取样在马后炮里改） |
| `paint.split_layer_by_color` | 大纲窗：大纲窗 › 图层页 › 一个图层的「…」› 按颜色拆分… |
| `part.add_child` | 右键菜单：右键点在空处、点在点边面上 › 层次编辑 › 新建子物体 |
| `part.apply_scale` | 右键菜单：只选着一个部件（缩放不是 1），右键点在它上 › 层次编辑 › 应用缩放 |
| `part.join` | 右键菜单：选着几个部件，右键点在其中一个上 › 层次编辑 › 合并进这个 |
| `part.make_unique` | 右键菜单：右键点在部件上 › 层次编辑 › 做成唯一 |
| `part.reset_origin` | 右键菜单：只选着一个部件（位置不是 0），右键点在它上 › 层次编辑 › 原点复位 |
| `part.set_origin` | 右键菜单：进到一个部件里 › 右键 › 层次编辑 › 设置原点 |
| `part.set_parent` | 层级窗口：左上「层级」› 把一行拖到别的行上（换父亲，世界里不动） |
| `part.transform` | 工具栏：工具栏 › 挪（按在没选着的部件上拖） |
| `selection.create_parent` | 右键菜单：右键点在部件上、点在点边面上 › 层次编辑 › 创建父物体 / 做成组件<br>右键菜单：右键点在点边面上（不在最外面一层）› 层次编辑 › 分离成同级（P）<br>右键菜单：在最外面一层、什么都没选着，右键点在空处 › 父子和原点 › 创建父物体（给根包一层） |
| `selection.duplicate` | 工具栏：工具栏 › 复制 |
| `selection.explode` | 右键菜单：右键点在部件上 › 层次编辑 › 炸开 |
| `selection.replace_parent` | 右键菜单：只选着一个部件，右键点在它上（大纲窗里那一行的「…」同样）› 父子和原点 › 顶替父物体 |
| `selection.transform` | 工具栏：工具栏 › 变换 |

## 没上架：还没有不靠键盘的入口（102 条）

| 命令 | 做什么 |
| --- | --- |
| `auto_uv.delete_policy` | Forgets a UV map: removes its entry from the definition's property uv_policy (whatever its method, manual included), and the face attribute the entry reads its density scale from, unless another entry reads it too. |
| `auto_uv.delete_uvs` | Deletes the UVs of the given faces (uv.delete_uvs) when this UV map is given to auto uv: they have no UVs afterwards and get new ones when next painted. |
| `auto_uv.faces_arrived` | What auto uv declares for faces that arrived in another definition (called by the orchestrating commands; the face attributes were already copied as numbers): for every UV map whose uv_policy entry in the source names a density scale attribute, the entry here names it too, so the scales that came along count. |
| `auto_uv.pack` | Packs charts by the UV map's policy: moves the charts of the given faces to free places in the atlas by whole texels (uv.pack), keeping pack.margin texels between charts, with the method and margin of the UV map's uv_policy entry. |
| `auto_uv.receive` | Takes in faces that came from another definition with their UVs (merge, explode, separate; with from given, the UV map's uv_policy entry comes along when there is none here): moves only the charts of these faces, each by whole texels only, to free places in the atlas clear of every other chart, which stays exactly where it is (uv.pack of the given faces, with the method and pack.margin of the UV map's uv_policy entry). |
| `auto_uv.set_texel_density_scale` | Sets how much finer or coarser than the rest the given faces are: a number per face in a face attribute that multiplies the texel_density of the uv_policy entry. |
| `auto_uv.unwrap_pack` | Gives faces UVs by the UV map's policy: unwraps and packs the given faces (uv.unwrap_pack) with the method, texel_density and pack.margin of the UV map's entry in the definition's property uv_policy (one entry per UV map). |
| `document.asset.add` | Adds a new asset with the given type and properties. |
| `document.asset.add_attribute` | Adds an attribute to one domain of an asset; if the asset has no such domain yet, makes it with no elements. |
| `document.asset.add_elements` | Adds elements to one domain of an asset; gives back their indices. |
| `document.asset.copy` | Copies an asset (its properties, domains with their attributes, and blob) to a new guid. |
| `document.asset.create_blob` | Puts new content of a registered kind on an asset (or replaces its content entirely); the kind is found by format, and spec is handed to that kind unread. |
| `document.asset.delete` | Removes the given assets; their users are left pointing at nothing. |
| `document.asset.delete_attribute` | Removes an attribute from one domain of an asset. |
| `document.asset.delete_blob` | Takes an asset's bytes away. |
| `document.asset.delete_elements` | Removes elements from one domain of an asset; the domain stays even if it is left empty. |
| `document.asset.delete_geometry_metadata` | Removes one note from an asset's geometry. |
| `document.asset.delete_property_values` | Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each. |
| `document.asset.delete_unsupported_version_properties` | Removes properties of an asset that this program carries without reading (their version is not one it knows): the carried content is dropped and the names become free again. |
| `document.asset.edit_blob` | Edits the inside of an asset's content; edit is handed to the content unread, and content that cannot be edited inside refuses. |
| `document.asset.insert_property_items` | Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end. |
| `document.asset.remap_users` | Remaps users: references to each old asset are changed to the new one, in the given users or in every user of an old one. |
| `document.asset.set_attribute_values` | Sets one attribute's values on the given elements (indices x tuple_size numbers, in the order of indices). |
| `document.asset.set_blob` | Puts bytes on an asset (or replaces its bytes entirely) as the kind written by range. |
| `document.asset.set_blob_length` | Changes the length of an asset's bytes (longer = zeros at the end); they must be the kind written by range. |
| `document.asset.set_blob_range` | Writes bytes into an asset's bytes from offset on; they must be the kind written by range, and the range must lie within their length. |
| `document.asset.set_geometry_metadata` | Sets one note on an asset's geometry (key to text). |
| `document.asset.set_property_values` | Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two. |
| `document.asset.shallow_copy` | Shallow copy: copies only the listed assets, each to its new guid (properties, domains with their attributes, geometry metadata and blob). |
| `document.part.add` | Adds one part to the owner's parts list, before the given part or at the end. |
| `document.part.delete` | Removes the given parts from the owner's parts list. |
| `document.part.revert_property_override` | Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped. |
| `document.part.set_asset` | Makes the given parts place another asset. |
| `document.part.set_owner` | Gives one part a new owner: it goes to the end of the parts list of `new_owner`, keeping its guid and everything in it. |
| `document.part.set_property` | Sets one property on each of the given parts: one value per part (`values`), or one value for all of them (`value`); give exactly one of the two. |
| `mesh.bevel_edges` | Bevels edges the way Blender's Bevel (affect edges) does, ported from bmesh_bevel.cc: every width type, profile, miter, corner fill and clamp option. |
| `mesh.bevel_points` | Bevels points the way Blender's Bevel (affect vertices) does, ported from bmesh_bevel.cc. |
| `mesh.bisect` | Cuts the whole geometry along one coordinate plane of its own frame (Blender Bisect): edges and faces that cross the plane are split there, the new points lie exactly on it. |
| `mesh.curve` | Turns loops into smooth curves (LoopTools Curve): along each loop through a given point, the given points are the knots and the other points move onto a spline through them. |
| `mesh.delete_loose` | Deletes the loose ones among what is given, the way Blender's Delete Loose does: faces that share no edge with another face, edges with no face, points with no edge. |
| `mesh.dissolve` | Dissolves points / edges / faces the way Blender's Dissolve Vertices / Edges / Faces do (bmo_dissolve.cc): removes them and joins what was around them, without leaving a hole. |
| `mesh.dissolve_degenerate` | Dissolves degenerate geometry among the given edges, the way Blender's Degenerate Dissolve does: collapses edges shorter than the distance and clips face corners that have folded flat onto a line. |
| `mesh.dissolve_limited` | Limited dissolve, the way Blender's Limited Dissolve does (bmesh_decimate_dissolve.cc): joins faces across the given edges where they are nearly flat, then removes the given points where their two edges are nearly straight. |
| `mesh.duplicate` | Duplicates points / edges / faces the way Blender's Duplicate does (MESH_OT_duplicate; bmesh duplicate): each given element gets a copy in place, not connected to the original; a face brings its edges and points, an edge its two points; every attribute is copied. |
| `mesh.duplicate_all` | Duplicates the whole geometry of this asset (every point, edge and face) into dest's mesh: what mesh.duplicate with dest does, with nothing to name. |
| `mesh.duplicate_move` | Duplicate and move, the way Blender's Add Duplicate does (MESH_OT_duplicate_move = MESH_OT_duplicate, then TRANSFORM_OT_translate): duplicates as mesh.duplicate does, then moves the copies by value. |
| `mesh.flatten` | Flattens points onto a plane (LoopTools Flatten; 拍平, nicknamed 二向箔). |
| `mesh.flip_faces` | Flips faces (reverses their corner order; each corner keeps its values, so they stay with their points). |
| `mesh.loft` | Lofts a smooth NURBS surface through two or more edge loops (sections) and meshes it as quads: the surface goes exactly through every point of every loop (global surface interpolation / skinning, The NURBS Book 9.2.5 and 10.3), cuts rows are added between each two loops. |
| `mesh.loop_cut` | Loop cut and slide through an edge, the way Blender's Loop Cut and Slide does (edge ring over quads, subdivided together, then edge slide). |
| `mesh.make_circle` | Moves loops into circles (LoopTools Circle). |
| `mesh.make_edge_face` | Makes a face from what is given, the way the F menu verb does: fill an open ring of edges, or make one face / one edge from a chain, two edges or points. |
| `mesh.randomize` | Moves points by random amounts (Blender Randomize): each goes offset × t in a random direction, t between uniform and 1; normal bends the directions toward the point normal. |
| `mesh.relax` | Relaxes chains of edges so they are smoother (LoopTools Relax): every other point moves halfway to a spline through its neighbours, alternating, for some iterations. |
| `mesh.replace_all` | Replaces the whole geometry of this asset with the given tables (domain -> { rows, dead, columns: name -> { tuple_size, values } }): the stored elements keep their indices, extra elements are added at the end, elements dead in the given tables are deleted, and only the values that differ are written. |
| `mesh.select_around` | Selects the clicked element and what touches it, the way a double-click does in SketchUp: a face = the faces reached from it across edges not marked sharp, and their edges (Blender Select Linked with delimit Sharp); an edge = the edge and the faces on either side; a point = the point and the points joined to it by an edge. |
| `mesh.select_shortest_path` | Selects the shortest path between two points, edges or faces, the way Blender's Pick Shortest Path does (Ctrl+click; BM_mesh_calc_path_*): if every element on the path is already selected they are all deselected, else all selected. |
| `mesh.separate` | Separates points / edges / faces into dest's mesh the way Blender's Separate > Selection does (MESH_OT_separate, mesh_separate_selected): what is given is first completed upwards as Blender's selection flush does (an edge whose two points are both given comes along; a face all of whose edges come along comes along), then copied into dest as mesh.duplicate with dest does, then removed here as bmesh's delete with DEL_FACES does: the faces that went are deleted; an edge that went is deleted unless a face that stays still runs along it; a point that went is deleted unless an edge that stays still uses it. |
| `mesh.set_edge_marks` | Sets or clears one mark on edges: sharp / smooth (turning one on clears the other; turning one off clears only edges that have it; smooth = the surface neither breaks nor ends here: between two faces no structure line, on an edge with one face no outline), auxiliary (an edge that only exists to define a hole), hidden, uv_seam. |
| `mesh.shrink_fatten` | Moves each point along its own normal by the same distance, the way Blender's Shrink/Fatten does: a point on given faces uses the angle-weighted normal of those faces, any other point the angle-weighted normal of all faces around it. |
| `mesh.smooth_laplacian` | Laplacian smooth (Blender Smooth Laplacian): solves for new places with cotangent weights over the faces whose points are all given; points on an open border or next to faces not given smooth only along the border. |
| `mesh.smooth_points` | Smooths points (Blender Smooth Vertices): each point moves toward the average of all the points joined to it by an edge; all are worked out first, then moved; repeated. |
| `mesh.space_evenly` | Spaces the points of each chain of edges evenly along it (LoopTools Space): the points move along a spline through where they are now; an open chain's ends stay. |
| `mesh.straighten` | Moves points onto a straight line (S X 0 S Y 0 in Blender). |
| `mesh.to_sphere` | Pushes points toward a sphere (Blender To Sphere): each point slides along the line from the center, toward the average distance of all of them. |
| `mesh.transform` | Moves, rotates and scales points / edges / faces: first scale along this geometry's axes, then rotate, then move, all about pivot (the same transform part.transform takes). |
| `mesh.transform_all` | Moves, rotates and scales the whole geometry of this asset (every point): the same transform mesh.transform takes, with nothing to name. |
| `modifier.copy_all` | Copies every modifier item of one definition (readable or not, in order, params and enabled as they are) to the end of another definition's modifiers (the ones that don't stay last go before the first one there that stays last), each with a new guid. |
| `modifier.faces_arrived` | What the modifier system declares for faces that arrived in another definition (called by the orchestrating commands; see selection.create_parent's arrival_options). |
| `paint.add_group` | Adds an empty layer group to the image of one entry of image_mapping (opacity 1, normal blending). |
| `paint.add_image` | Starts painting: adds a blank image owned by one entry of the definition's image_mapping, makes the UV map if it is not there, and gives every face that has no UVs in it UVs (auto_uv.unwrap_pack, with the method and texel_density given here, which auto uv then remembers for the UV map). |
| `paint.add_layer` | Adds a layer to the image of one entry of image_mapping: empty, or (pixels and rect given) with these pixels. |
| `paint.faces_arrived` | What the paint system declares for faces that arrived in another definition (called by the orchestrating commands: part.explode, part.join, selection.create_parent, selection.duplicate with dest_path, selection.explode; the faces' UVs were already copied as numbers): the paint follows. |
| `paint.faces_changed` | What the paint system declares for faces that changed inside one definition (called by the geometry's own commands when they are done): the paint follows, in the same images. |
| `paint.fill` | Fills every texel of the given faces with one opaque color, or clears them (erase), in one layer of the image of one entry of image_mapping. |
| `paint.merge_group` | Composites one layer group of the image of one entry of image_mapping into one layer that takes its place, its name and its settings (pass-through becomes normal); the group and the layers in it are gone. |
| `paint.move_into_group` | Moves one layer or one layer group of the image of one entry of image_mapping into a layer group, keeping what is above what: coming from below the group it lands at the bottom of the group, coming from above it lands on top. |
| `paint.move_layer` | Moves one layer or one layer group of the image of one entry of image_mapping to another place in the order layers are composited in: within the group it is in (or the outermost level), into another group, or out to the outermost level. |
| `paint.move_out_of_group` | Moves one layer or one layer group of the image of one entry of image_mapping out of the layer group it is in, next to that group: right below it if it was at the bottom of the group, right above it otherwise. |
| `paint.pack_remap` | auto_uv.pack (uv.pack with the UV map's policy), then every image painted along the UV map follows: the charts move by whole texels only, so their texels are copied byte for byte (lossless; there is no filter). |
| `paint.remap` | Moves the texels of every image painted along one UV map so that they follow another UV map of the same definition, then rewrites every entry of image_mapping that names the first UV map to name the second. |
| `paint.remove_layer` | Removes one layer of the image of one entry of image_mapping, with what is painted on it; or one layer group, with everything in it (if no layer is left, the image gets one blank layer). |
| `paint.set_background` | Changes the background of the image of one entry of image_mapping: its color, whether it shows. |
| `paint.set_layer` | Changes one layer or one layer group of the image of one entry of image_mapping: its name, whether it is visible, its opacity, its blend mode, its clipping mask, its alpha lock. |
| `paint.set_reference_layer` | Says which layer of the image of one entry of image_mapping is its reference layer: paint.flood_fill reads colors there instead of in the layer it fills, so lines on one layer bound what is filled on another. |
| `paint.stroke` | One stroke: the tips (spheres in the definition's own space) leave paint on the image of one entry of image_mapping, wherever the surface (as displayed: mirrored and subdivided faces included) lies inside them. |
| `paint.ungroup` | Takes one layer group of the image of one entry of image_mapping apart: what is in it moves to where the group was, in the same order, and the group is gone, with its opacity, blend mode, visibility and clipping mask. |
| `paint.unwrap_pack_remap` | auto_uv.unwrap_pack (uv.unwrap_pack with the UV map's policy), then every image painted along the UV map follows: the texels of faces that had UVs are resampled with filter (or copied byte for byte where a face only moved by whole texels), and the texels of faces that had none are cleared. |
| `part.align_axes` | Turns the axes of the asset a part places so that the part's rotation becomes zero (its axes line up with its owner's), as Blender's Apply Rotation; nothing moves in the world (part.set_origin with the rotation that does it; every other part placing the same asset is compensated by it). |
| `part.create_parent` | Makes a new definition with no geometry yet (of geometry type empty, or the one given), places it in the owner where the first of the given parts was (in the owner's order), and moves the given parts into it in their order; nothing moves in the world. |
| `part.duplicate` | Places each of the given parts once more: the same asset, the same overrides, a new guid. |
| `part.explode` | Explodes the given parts, as SketchUp's Explode does: for each, everything in the definition it places — that definition's own parts (part.duplicate with dest: new guids, the same assets and overrides) and its whole geometry (the duplicateAll command the engine of its geometry type declares; what hangs on its faces follows by the commands systems declare for arriving faces, e.g. |
| `part.replace_parent` | Swaps a part with the definition it is in: the asset the part places (the child) takes the place of `parent`, and parent becomes a part of the child. |
| `part.set_transform` | Writes the placement of the given parts as given: each key given replaces that part of each part's placement (position in the owner's coordinates; rotation as an axis and an angle in degrees, stored as given; scale along the part's own axes); a key left out stays as it is. |
| `selection.delete` | Deletes what is selected in this layer: selected points / edges / faces go to the delete command of the layer's geometry type (mesh.delete_elements); selected parts are taken out of the selection and deleted from the owner's parts. |
| `selection.hide` | Hides what is selected in this layer: selected parts are taken out of the selection and get hidden = true. |
| `uv.delete_uvs` | Deletes the UVs of the given faces in this UV map: every corner of them becomes NaN, so they have no UVs and take no room in the atlas. |
| `uv.pack` | Packs charts: moves the charts of the given faces to free places in the atlas, each by whole texels only (shapes do not change, so the texels under them can be copied as they are). |
| `uv.scale` | Multiplies the UVs of every face that has UVs in this UV map by one positive number, about the origin (the top left corner of the atlas): the arrangement stays, only its size changes. |
| `uv.snap` | Snaps positions to the grid: every corner of the given faces moves to the nearest whole texel (u and v each rounded). |
| `uv.unwrap` | Unwraps faces: gives each given face the shape of its chart in the UV map, without looking for a place (charts unwrapped alone lie on top of each other at the top-left corner of the atlas; uv.pack places them). |
| `uv.unwrap_pack` | Unwraps and packs faces: gives each given face UVs in the atlas, its chart unwrapped (as uv.unwrap) and placed (as uv.pack) clear of every face not given, which stays exactly where it is. |

## 不上架（1 条）

`asset.delete_orphans`

## 历史（2 个动作，不是命令）

`history.undo`、`history.redo`：页面上的撤销、重做钮。
