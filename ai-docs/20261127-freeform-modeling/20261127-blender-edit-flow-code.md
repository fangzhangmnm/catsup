# Blender 编辑一个网格的真实代码：进编辑 → 开刀 → 落定 → 出编辑

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of Blender 主干（GitHub 镜像 `blender/blender` main，2026-11-27 拉的）
> user 11-27（总账 1.889）：「先看blender的代码，给我，先给我blender的代码，从进编辑到开刀到落定到出编辑」。
> 代码照抄，`…` = 中间删掉的行；行号是拉下来那一版的。只给 Blender 这一边；我们这边怎么写另起。

## 0. 先说一句结论（事实）

Blender 的存盘态 `Mesh` 和编辑态 `BMesh` 是两份。进编辑时 Mesh 整份转成 BMesh；编辑时所有工具只碰 BMesh；每一步撤销把 BMesh 整份转成一份单独的 Mesh 拷贝存起来；出编辑时 BMesh 整份转回 Mesh。

## 1. 进编辑

`source/blender/editors/object/object_edit.cc` 第 868 行起：

```cpp
bool editmode_enter_ex(Main *bmain, Scene *scene, Object *ob, int flag)
{
  …
  if (BKE_object_is_in_editmode(ob)) {
    return true;
  }
  …
  ob->restore_mode = ob->mode;
  ob->mode = OB_MODE_EDIT;

  if (ob->type == OB_MESH) {
    ok = true;
    const bool use_key_index = mesh_needs_keyindex(bmain, id_cast<const Mesh *>(ob->data));

    EDBM_mesh_make(ob, scene->toolsettings->selectmode, use_key_index);   // ← 建 BMesh

    EditMesh *em = BKE_editmesh_from_object(ob);
    if (em) [[likely]] {
      BKE_editmesh_looptris_and_normals_calc(em, BKE_editmesh_bmesh_ensure(ob));  // ← 算三角形和法向
    }
  …
```

`source/blender/editors/mesh/editmesh_utils.cc` 第 292 行起：

```cpp
void EDBM_mesh_make(Object *ob, const int select_mode, const bool add_key_index)
{
  Mesh *mesh = id_cast<Mesh *>(ob->data);
  EDBM_mesh_make_from_mesh(ob, mesh, select_mode, add_key_index);
}

void EDBM_mesh_make_from_mesh(Object *ob, Mesh *src_mesh, const int select_mode, const bool add_key_index)
{
  Mesh *mesh = id_cast<Mesh *>(ob->data);
  BMeshCreateParams create_params{};
  create_params.use_toolflags = true;
  …
  BMesh *bm = BKE_mesh_to_bmesh(src_mesh, shapenr, add_key_index, &create_params);  // ← Mesh 整份转成 BMesh
  …
  mesh->runtime->edit_mesh = std::make_shared<EditMesh>();   // ← 挂在 Mesh 的运行时上
  mesh->runtime->edit_mesh->bm = bm;
  mesh->runtime->edit_mesh->selectmode = bm->selectmode = select_mode;
  mesh->runtime->edit_mesh->mat_nr = (ob->actcol > 0) ? ob->actcol - 1 : 0;
  …
}
```

## 2. 开刀（只碰 BMesh）

`source/blender/editors/mesh/editmesh_knife.cc`。刀的工具自己记着切线（`KnifeVert` / `KnifeEdge`），用户确认（回车 / 点完）时才真的动网格。

第 4661 行，刀这个操作的登记——`OPTYPE_UNDO` 表示做完要存一步撤销：

```cpp
void MESH_OT_knife_tool(wmOperatorType *ot)
{
  ot->name = "Knife Topology Tool";
  ot->idname = "MESH_OT_knife_tool";
  ot->invoke = knifetool_invoke;
  ot->modal = knifetool_modal;
  ot->cancel = knifetool_cancel;
  ot->poll = ED_operator_editmesh_view3d;
  ot->flag = OPTYPE_REGISTER | OPTYPE_UNDO | OPTYPE_BLOCKING;
  …
```

第 4138 行，确认时：先对每个物体切，再统一重算三角形：

```cpp
/* Called on tool confirmation. */
static void knifetool_finish_ex(KnifeTool_OpData *kcd)
{
  /* Separate pre/post passes are needed because `em->looptris` recalculation from the 'post' pass
   * causes triangle indices in #KnifeTool_OpData.bvh to get out of sync.
   * So perform all the cuts before doing any mesh recalculation, see: #101721. */
  for (int ob_index : kcd->objects.index_range()) {
    knifetool_finish_single_pre(kcd, ob_index);     // → knife_make_cuts
  }
  for (Object *ob : kcd->objects) {
    knifetool_finish_single_post(kcd, ob);           // → 重算三角形、法向
  }
}
```

第 2210 行，真正切的地方：先在边上加点，再一张一张面切：

```cpp
static void knife_make_cuts(KnifeTool_OpData *kcd, int ob_index)
{
  Object *ob = kcd->objects[ob_index];
  BMesh *bm = BKE_editmesh_bmesh_ensure(ob);
  …
  /* Split bmesh edges where needed. */
  for (auto [e, list] : ehash.items()) {
    BLI_listbase_sort_r(list, sort_verts_by_dist_cb, e->v1->co);
    for (LinkData &ref : *list) {
      kfv = static_cast<KnifeVert *>(ref.data);
      pct = line_point_factor_v3(kfv->co, e->v1->co, e->v2->co);
      kfv->v = BM_edge_split(bm, e, e->v1, &enew, pct);     // ← 边中间加一个点
    }
  }
  …
  /* Do cuts for each face. */
  for (auto [f, list] : fhash.items()) {
    knife_make_face_cuts(kcd, bm, f, list);
  }
}
```

第 2075 行起 `knife_make_face_cuts`，一张面里：缺的点、边先建出来，再把这张面按这些边切开：

```cpp
    if (kfe->e == nullptr) {
      if (kfe->v1->v && kfe->v2->v) {
        kfe->e = BM_edge_exists(kfe->v1->v, kfe->v2->v);
      }
    }
    …
    else {
      if (kfe->v1->v == nullptr) {
        kfe->v1->v = BM_vert_create(bm, kfe->v1->co, nullptr, eBMCreateFlag(0));   // ← 面中间的新点
      }
      if (kfe->v2->v == nullptr) {
        kfe->v2->v = BM_vert_create(bm, kfe->v2->co, nullptr, eBMCreateFlag(0));
      }
      kfe->e = BM_edge_create(bm, kfe->v1->v, kfe->v2->v, nullptr, eBMCreateFlag(0));  // ← 新边（还不属于任何面）
      …
    }
  …
#ifdef USE_NET_ISLAND_CONNECT
    if (BM_face_split_edgenet_connect_islands(bm, f, edge_array, edge_array_len, true, …)) {   // ← 面里孤立的圈：补边连到外圈
      …
    }
#endif
    {
      BM_face_split_edgenet(bm, f, edge_array, edge_array_len, nullptr);    // ← 按这些边把面切成几张
    }
```

第 4123 行，切完重算：

```cpp
static void knifetool_finish_single_post(KnifeTool_OpData * /*kcd*/, Object *ob)
{
  EditMesh *em = BKE_editmesh_from_object(ob);
  BMesh *bm = BKE_editmesh_bmesh_ensure(ob);
  EDBM_selectmode_flush(bm, em->selectmode);
  EDBM_uvselect_clear(bm);

  EDBMUpdate_Params params{};
  params.calc_looptris = true;     // ← 重算三角形（derivedTriMesh）
  params.calc_normals = true;
  params.is_destructive = true;
  EDBM_update(id_cast<Mesh *>(ob->data), &params);
}
```

## 3. 落定（存一步撤销）

`source/blender/windowmanager/intern/wm_event_system.cc` 第 1283 行 `wm_operator_finished`，操作做完、登记了 `OPTYPE_UNDO` 的就存一步：

```cpp
  if (wm->op_undo_depth == 0) {
    if (op->type->flag & OPTYPE_UNDO) {
      ED_undo_push_op(C, op);
      …
```

在编辑模式里，这一步交给网格的撤销：`source/blender/editors/mesh/editmesh_undo.cc` 第 1174 行。每个正在编辑的物体各存一份：

```cpp
static bool mesh_undosys_step_encode(bContext *C, Main *bmain, UndoStep *us_p)
{
  MeshUndoStep *us = reinterpret_cast<MeshUndoStep *>(us_p);
  …
  Vector<Object *> objects = ED_undo_editmode_objects_from_view_layer(*bmain, scene, view_layer);
  …
  us->elems = MEM_new_array_zeroed<MeshUndoStep_Elem>(objects.size(), __func__);
  us->elems_len = objects.size();
  …
  for (uint i = 0; i < objects.size(); i++) {
    Object *obedit = objects[i];
    MeshUndoStep_Elem *elem = &us->elems[i];
    elem->obedit_ref.ptr = obedit;
    Mesh *mesh = id_cast<Mesh *>(elem->obedit_ref.ptr->data);
    EditMesh *em = mesh->runtime->edit_mesh.get();
    undomesh_from_editmesh(&elem->data, em, mesh->key, …);   // ← 整份 BMesh → 一份 Mesh 拷贝
    em->needs_flush_to_id = 1;                              // ← 记一笔：物体的 Mesh 已经旧了
    …
  }
  …
}
```

第 931 行 `undomesh_from_editmesh`：新建一份空的 Mesh，把 BMesh 整份转进去：

```cpp
static void *undomesh_from_editmesh(UndoMesh *um, EditMesh *em, Key *key, …, UndoMesh *um_ref)
{
  …
  BMesh *bm = em->bm;
  um->mesh = bke::mesh_new_no_attributes(0, 0, 0, 0);
  …
  BM_mesh_bm_to_me(nullptr, bm, um->mesh, &params);   // ← 转进这份拷贝，不是物体的 Mesh
  …
#ifdef USE_ARRAY_STORE
  /* Add ourselves. */
  BLI_addtail(&um_arraystore.local_links, um);        // ← 和前几步共用没变的数组块（可以放后台线程压）
  …
```

撤销时反过来（第 1028 行 `undomesh_to_editmesh`）：扔掉当前的 BMesh，从存着的那份 Mesh 重建一个：

```cpp
  EDBM_mesh_free_data(em);
  …
  BMesh *bm = BM_mesh_create(&allocsize, &create_params);
  …
  BM_mesh_bm_from_me(bm, um->mesh, &convert_params);
```

## 4. 出编辑

`object_edit.cc` 第 781 行：

```cpp
bool editmode_exit_ex(Main *bmain, Scene *scene, Object *obedit, int flag)
{
  const bool free_data = (flag & EM_FREEDATA) != 0;

  if (editmode_load_free_ex(bmain, obedit, true, free_data) == false) {
    …
  }

  /* `free_data` only false now on file saves and render. */     // ← 存盘、渲染时：写回但不退出编辑
  if (free_data) {
    …
    DEG_id_tag_update(obedit->data, ID_RECALC_GEOMETRY);
    …
    obedit->mode &= ~OB_MODE_EDIT;
  }
  return (obedit->mode & OB_MODE_EDIT) == 0;
}
```

第 636 行：

```cpp
static bool editmode_load_free_ex(Main *bmain, Object *obedit, const bool load_data, const bool free_data)
{
  …
  if (obedit->type == OB_MESH) {
    Mesh *mesh = id_cast<Mesh *>(obedit->data);
    if (mesh->runtime->edit_mesh == nullptr) {
      return false;
    }
    const BMesh *bm = BKE_editmesh_bmesh_get(mesh);
    if (bm->totvert > MESH_MAX_VERTS) {
      CLOG_WARN(&LOG, "Too many vertices for mesh '%s' (%d)", mesh->id.name + 2, bm->totvert);
      return false;
    }
    if (load_data) {
      EDBM_mesh_load_ex(bmain, obedit, free_data);      // ← 写回
    }
    if (free_data) {
      EDBM_mesh_free_data(mesh->runtime->edit_mesh.get());   // ← 扔掉 BMesh
      mesh->runtime->edit_mesh.reset();
    …
```

`editmesh_utils.cc` 第 356 行：

```cpp
void EDBM_mesh_load_ex(Main *bmain, Object *ob, bool free_data)
{
  Mesh *mesh = id_cast<Mesh *>(ob->data);
  BMesh *bm = BKE_editmesh_bmesh_ensure(mesh);
  …
  BMeshToMeshParams params{};
  params.calc_object_remap = true;
  params.update_shapekey_indices = !free_data;
  BM_mesh_bm_to_me(bmain, bm, mesh, &params);          // ← BMesh 整份转回物体的 Mesh
}
```

存盘前（`source/blender/editors/util/ed_util.cc` 第 319 行起 `ED_editors_flush_edits_ex`）：对所有正在编辑的物体做一次上面的写回。

## 5. Blender 为什么不把编辑态直接存盘（user 11-27 1.894 问；事实 = 读了原文）

官方开发者文档 `blender-developer-docs` 仓 `docs/features/objects/mesh/mesh.md`（https://projects.blender.org/blender/blender-developer-docs ，2026-11-27 拉的）：

> Blender uses two main data structures for meshes:
> - `Mesh`: The main data structure associated with the `ID_ME` data-block type. Focuses on performance with many elements. …
> - `BMesh`: Edit mode data structure that prioritizes implementation of small topology-changing operations

> Meshes use data structures oriented around a struct of arrays paradigm. One idea behind that design is to decrease the amount of memory accessed in hot loops that generally only deal with a few data elements at a time. It also allows using generic algorithms that aren't necessarily only designed for mesh.

> It's important to distinguish this topology mapping, the core "first principle" data that everything else is based off of from maps like "which face is this corner a part of?" that can always be recreated from the basic data.

BMesh 头文件 `source/blender/bmesh/bmesh.hh`：

> There can be more than one edge between two vertices in BMesh, though the rest of Blender (i.e. DNA and evaluated Mesh) does not support this. So it should only occur temporarily during editing operations.

> There are some situations where you need 2-sided faces … such faces should only be used as intermediary steps, and should not end up in the final mesh.

同仓 `docs/features/objects/mesh/bmesh.md`：

> BMesh is a non-manifold boundary representation. It was designed to replace the current, limited EditMesh structure …

> As part of the original design, BMesh would be capable of handling multiple boundaries for a single face, which would allow for holes in faces. This has become a non-goal of the first BMesh feature merge, as we have chosen instead to stabilize the existing BMesh feature set to prepare for the first BMesh merge.

读法（推理）：Mesh 不只是存盘格式，是编辑模式以外一切的工作形态（元素多时要快）；BMesh 只给正在编辑的网格，允许其余地方不认的中间态；编辑时另一份结构在 BMesh 之前（EditMesh）就有。对照我们：第 62 刀第十一节「加三：三圈只给要编辑的东西装」、存盘不写运行时的列，是一套数组里分存的一半和编辑时才装的列（faber-leaf 同）；中间态那一条对应 1.884「几何公理不归元婴」。
