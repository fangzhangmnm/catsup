# 「插入」：我们的代码和 Blender 的真实代码并排

> created 2026-11-28 by Claude Opus 5.5。as-of 分支 foundation-1（这一页和代码同一个提交）。
> user 11-28：「catsup 用新的底层动作写一个『插入』，和 Blender 的真实代码并排给你我看，当筑基的验收样板。」（上岸表第 9 件）
> Blender 那边：4.5.0 源码，`source/blender/bmesh/operators/bmo_inset.cc`、`intern/bmesh_core.cc`、`intern/bmesh_query.cc`、`blenlib/intern/math_geom_inline.cc`，拷在 `~/jupyter/third-party/blender-source/bmesh-operators/`（GPL-2.0-or-later，这里只摘对照要用的几段）。
> 我们这边：`src/freeform/ops/inset.ts`（插入本体，约 100 行）、`src/freeform/kernel/edit-mesh-core.ts` 的 `separateCorners`（这次新加的「拆角」）。
> **没有拿真 Blender 跑同样的输入对数**（user 11-28「不和blender对」）；数是手算的，测试在 `test/freeform-inset.test.ts`。

## 一、先说结论

- **Blender 的「插入（各自）」一共用了四个底层动作：拆角、建点、建边（有就用现成的）、建面。我们一一对上了，插入本体里没有一行绕过接口去碰表。** 读点、读角、读一圈也全走接口。
- **底层少一口：「拆角」**（Blender 叫 `BM_face_loop_separate`，最底下是 `bmesh_kernel_unglue_region_make_vert`）。底座早就有它要的两块（拆边、把几条边挪到一个新点），中层这次照 Blender 一句一句包成了一口，十几行。**这是给中层加了一个口，底座和数据结构一点没动**——要不要留，你定。
- 插入本体的段落和 Blender 一段一段对齐：剥角 → 算每条边往里的方向 → 建外圈四边形 → 算每个角往哪走 → 挪点。
- 和 Blender 不一样的有四处，都小，第五节列着。
- **插入命令还没换过来**：界面上的插入工具现在还走老内核（老的那份有「插太深就按上限停住」，Blender 没有）。换成这一份是改五六行的事，但手感会变（插太深会翻过去，和 Blender 一样），所以先给你看、等你说。

## 二、插入（各自）是什么

选几张面，每张面在自己里面长一张小面，原来的边和小面之间长一圈四边形。每张面各管各的（「区域」那一种是相邻的几张面当一整块、只收外圈，Blender 里是另一个函数，这次没做）。

Blender 的做法很直接，四步：

1. **把这张面从邻居身上剥下来**：面上每个角各要一个自己的点。剥下来的点留在这张面上，后面要往里收；原来的点留在外面，邻居照旧用它。
2. **建外面那一圈的边和四边形**：外圈的点之间连边（原来就有边的直接用），每条边一张四边形（外圈两个点 + 里圈两个点）。
3. **算每个角往哪走**：沿着这个角两边的边「往面里的方向」的平分线走。
4. **把里圈的点挪过去。**

## 三、底层：拆角（BM_face_loop_separate）

**它干什么**：一张面在某个点上的角，要换成一个只属于这张面的点。先看这个角两边的边：还有别的面走 = 先把这张面那一份拆成单独的一行边（「拆边」）；然后这个点上要是还挂着别的边 = 新建一个点，只把这两条边和这一个角挪过去；点上本来只有这两条边 = 什么都不用做，交回原来的点。

**Blender**（`bmesh_core.cc` 2462–2522，删了调试断言）：

```c
BMVert *bmesh_kernel_unglue_region_make_vert(BMesh *bm, BMLoop *l_sep)
{
  BMVert *v_new = nullptr;
  BMVert *v_sep = l_sep->v;
  BMEdge *e_iter;
  BMEdge *edges[2];
  int i;

  /* peel the face from the edge radials on both sides of the
   * loop vert, disconnecting the face from its fan */
  if (!BM_edge_is_boundary(l_sep->e)) {
    bmesh_kernel_edge_separate(bm, l_sep->e, l_sep, false);
  }
  if (!BM_edge_is_boundary(l_sep->prev->e)) {
    bmesh_kernel_edge_separate(bm, l_sep->prev->e, l_sep->prev, false);
  }

  /* Search for an edge unattached to this loop */
  e_iter = v_sep->e;
  while (!ELEM(e_iter, l_sep->e, l_sep->prev->e)) {
    e_iter = bmesh_disk_edge_next(e_iter, v_sep);
    if (e_iter == v_sep->e) {
      return v_sep;
    }
  }

  v_sep->e = l_sep->e;
  v_new = BM_vert_create(bm, v_sep->co, v_sep, BM_CREATE_NOP);

  edges[0] = l_sep->e;
  edges[1] = l_sep->prev->e;
  for (i = 0; i < ARRAY_SIZE(edges); i++) {
    BMEdge *e = edges[i];
    bmesh_edge_vert_swap(e, v_new, v_sep);
  }
  return v_new;
}
```

**我们**（`edit-mesh-core.ts` 的 `separateCorners`）：

```ts
separateCorners(corners) {
  const seen = new Set<number>();
  for (const c of corners) { mustCorner(c, "separateCorners"); if (seen.has(c)) err(`… given twice`); seen.add(c); }
  return corners.map((c) => {   // 照先后一个一个做：后一个看前一个做完的样子
    const pc = prevCorner(c);
    for (const l of [c, pc]) {   // 两边的边各自从邻面上剥下来（边上只剩这一个角 = 已经是边界，不用剥）
      const e = b.cornerEdge(l);
      if (b.edgeCorners(e).length > 1) b.separateEdge(e, l, rowOf(cellsFor("edge", [e], [-1]), 0));
    }
    const p = b.cornerPoint(c), mine = [b.cornerEdge(c), b.cornerEdge(pc)];
    if (b.edgesOfPoint(p).every((e) => mine.includes(e))) return p;   // 点上只有这两条边 = 交回原来的点
    const f = b.cornerFace(c);
    noteStart(f, ringWas(f));
    const q = b.separatePoint(p, mine, [c], rowOf(cellsFor("point", [p], []), 0));   // 只挪这两条边和这一个角
    copyOf.set(q, p);
    return q;
  });
}
```

**逐句对上**：

| Blender | 我们 | 说明 |
|---|---|---|
| `BM_edge_is_boundary(l_sep->e)` 不是边界 → `bmesh_kernel_edge_separate` | `edgeCorners(e).length > 1` → 底座 `separateEdge` | 同一件事。底座的 `separateEdge` 第 65 刀就照 `bmesh_kernel_edge_separate` 做了 |
| `l_sep->prev->e` 同上 | `prevCorner(c)` 的边同上 | |
| 在点的边圈里找「不是这两条」的边，找不到 = 交回 `v_sep` | `edgesOfPoint(p)` 全是这两条 = 交回 `p` | 我们的点没有边圈，问底座「这个点上的边」 |
| `BM_vert_create(…, v_sep, …)`：新点照原来的点抄 | `separatePoint` 新点照原来的点抄 | |
| `bmesh_edge_vert_swap` 两条边那一头换成新点（边上的角跟着换） | `separatePoint(p, mine, [c])`：两条边那一头、这一个角换成新点 | 底座第 65 刀为拆点做的最底下一步，正好是这个 |
| （没有） | `noteStart`、`copyOf` | 中层自己的账：开始时那一圈（给「照着建」用）、「谁是谁的拷贝」（给推边的来历用）。Blender 没有对应的，因为它用 example 指针当场抄值 |

## 四、插入本体（bmo_face_inset_individual）

下面每一段先 Blender、后我们，段名用 Blender 源码里的注释。

### 4.1 剥角（split off all loops）

**Blender**（`bmo_inset.cc` 287–301）：

```c
  /* split off all loops */
  l_iter = l_first;
  i = 0;
  do {
    BMVert *v_other = l_iter->v;
    BMVert *v_sep = BM_face_loop_separate(bm, l_iter);
    if (v_sep == v_other) {
      v_other = BM_vert_create(bm, l_iter->v->co, l_iter->v, BM_CREATE_NOP);
    }
    verts[i] = v_other;

    /* unrelated to splitting, but calc here */
    BM_edge_calc_face_tangent(l_iter->e, l_iter, edge_nors[i]);
  } while ((void)i++, ((l_iter = l_iter->next) != l_first));
```

**我们**（`inset.ts`）：

```ts
  // split off all loops
  const before = corners.map((c) => A.cornerPoint(c));
  const sep = A.separateCorners(corners);
  const verts = before.map((v, i) => (sep[i] === v ? A.copyPoints([v])[0] : v));
  // unrelated to splitting, but calc here
  const edgeNors = co.map((p, i) => { const t = cross(sub(p, co[(i + 1) % n]), no); normalize(t); return t; });
```

人话：每个角拆下来；拆完角还是原来的点（这个点只有这张面用）= 外面那一圈另起一个点（照原来的点抄）。`verts` = 外面那一圈。Blender 一个循环里一个角一个角调，我们一次把整圈的角交进去，中层照先后一个一个做，结果一样。

边往里的方向：

**Blender**（`bmesh_query.cc` 1394–1405）：

```c
void BM_edge_calc_face_tangent(const BMEdge *e, const BMLoop *e_loop, float r_tangent[3])
{
  float tvec[3];
  BMVert *v1, *v2;
  BM_edge_ordered_verts_ex(e, &v1, &v2, e_loop);
  sub_v3_v3v3(tvec, v1->co, v2->co); /* use for temp storage */
  cross_v3_v3v3(r_tangent, tvec, e_loop->f->no);
  normalize_v3(r_tangent);
}
```

我们那一行就是它：（这一头 − 下一头）× 面的法向，归一。

### 4.2 建外圈的四边形（build rim faces）

**Blender**（303–326，删了角上的值那几行，见第五节）：

```c
  /* build rim faces */
  l_iter = l_first;
  i = 0;
  do {
    BMFace *f_new_outer;
    BMVert *v_other = verts[i];
    BMVert *v_other_next = verts[(i + 1) % f->len];

    BMEdge *e_other = BM_edge_create(bm, v_other, v_other_next, l_iter->e, BM_CREATE_NO_DOUBLE);
    (void)e_other;

    f_new_outer = BM_face_create_quad_tri(
        bm, v_other, v_other_next, l_iter->next->v, l_iter->v, f, BM_CREATE_NOP);
    BMO_face_flag_enable(bm, f_new_outer, ELE_NEW);
  } while ((void)i++, ((l_iter = l_iter->next) != l_first));
```

**我们**：

```ts
  // build rim faces
  A.addEdges(verts.map((v, i) => [v, verts[(i + 1) % n]] as const));
  const inner = corners.map((c) => A.cornerPoint(c));
  const rims = A.buildFaces(verts.map((v, i) => [v, verts[(i + 1) % n], inner[(i + 1) % n], inner[i]]), verts.map(() => ({ from: f }))).faces;
```

| Blender | 我们 |
|---|---|
| `BM_edge_create(…, BM_CREATE_NO_DOUBLE)`：有边就用现成的 | `addEdges`：「这对点没有边才加」 |
| 新边的值照 `l_iter->e`（原来那条边）抄 | 不用说：中层按「两头是谁的拷贝」推出来 = 照原来那条边（例外见第五节第 1 条） |
| `BM_face_create_quad_tri(外, 外下一个, 里下一个, 里, f)`：照着 `f` | `buildFaces` 同一圈点，`{ from: f }` |
| 一圈里一张一张建 | 一次交一串（接口的规矩「成批」）；行号先后不同，形状一样 |

### 4.3 算每个角往哪走（Calculate translation vector for new）

**Blender**（334–378）：

```c
  if (depth != 0.0f) {
    e_length_prev = BM_edge_calc_length(l_iter->prev->e);
  }
  do {
    const float *eno_prev = edge_nors[(i ? i : f->len) - 1];
    const float *eno_next = edge_nors[i];
    float tvec[3];
    float v_new_co[3];

    add_v3_v3v3(tvec, eno_prev, eno_next);
    normalize_v3(tvec);
    copy_v3_v3(v_new_co, l_iter->v->co);

    if (use_even_offset) {
      mul_v3_fl(tvec, shell_v3v3_mid_normalized_to_dist(eno_prev, eno_next));
    }
    if (use_relative_offset) {
      mul_v3_fl(tvec,
                (BM_edge_calc_length(l_iter->e) + BM_edge_calc_length(l_iter->prev->e)) / 2.0f);
    }
    madd_v3_v3fl(v_new_co, tvec, thickness);

    copy_v3_v3(l_iter->v->no, f->no);
    if (depth != 0.0f) {
      const float e_length = BM_edge_calc_length(l_iter->e);
      const float fac = depth * (use_relative_offset ? ((e_length_prev + e_length) * 0.5f) : 1.0f);
      e_length_prev = e_length;
      madd_v3_v3fl(v_new_co, f->no, fac);
    }
    copy_v3_v3(coords[i], v_new_co);
  } while ((void)i++, ((l_iter = l_iter->next) != l_first));
```

**我们**：

```ts
  let eLengthPrev = depth !== 0 ? elen(n - 1) : 0;
  const coords: number[] = [];
  for (let i = 0; i < n; i++) {
    const enoPrev = edgeNors[(i ? i : n) - 1], enoNext = edgeNors[i];
    const tvec: V3 = [enoPrev[0] + enoNext[0], enoPrev[1] + enoNext[1], enoPrev[2] + enoNext[2]];
    normalize(tvec);
    const v = [...co[i]];
    let s = thickness;
    if (even) s *= shellMid(enoPrev, enoNext);
    if (relative) s *= (elen(i) + elen((i + n - 1) % n)) / 2;
    for (let k = 0; k < 3; k++) v[k] += tvec[k] * s;
    if (depth !== 0) {
      const eLength = elen(i), fac = depth * (relative ? (eLengthPrev + eLength) * 0.5 : 1);
      eLengthPrev = eLength;
      for (let k = 0; k < 3; k++) v[k] += no[k] * fac;
    }
    coords.push(v[0], v[1], v[2]);
  }
```

人话：两条边往里的方向加起来归一 = 平分线；「等宽」开着就乘 1 / cos(半角)，直角处多走 √2 倍，这样里圈的边离外圈的边处处正好是收的那么多；「按边长」开着就再乘两边边长的平均；「抬高」沿面的法向加。Blender 把 `tvec` 本身乘倍数、我们把倍数攒在 `s` 里最后乘一次，数学上一样。`copy_v3_v3(l_iter->v->no, f->no)` 是 Blender 顺手写点的法向缓存，我们的法向不存（派生的不进表），没有这一句。

`shell_v3v3_mid_normalized_to_dist`（`math_geom_inline.cc` 145）我们照抄成 `shellMid`，连 `SMALL_NUMBER = 1e-8` 的门槛也一样。

### 4.4 挪点（update the coords）

**Blender**（380–386）：

```c
  l_iter = l_first;
  i = 0;
  do {
    copy_v3_v3(l_iter->v->co, coords[i]);
  } while ((void)i++, ((l_iter = l_iter->next) != l_first));
```

**我们**：

```ts
  A.movePoints(inner, coords);
```

### 4.5 外层（bmo_inset_individual_exec）

Blender 照选区的先后一张一张做，交回长出来的四边形（`faces.out`）。我们 `insetIndividual` 一样：`faces.flatMap((f) => insetOne(…))`。选项和默认值：thickness、depth（默认 0）、even（菜单默认开）、relative（默认关）。

## 五、和 Blender 不一样的地方

1. **一头剥出了新点、另一头没有的那条外圈边，值不抄**。比方一张面一条边挨着邻居、对边空着：挨着邻居的角剥出新点（外圈用原来的点），空着的角没剥出来（外圈另起一个拷贝）。外圈连这两个点的那条边，Blender 照原来那条边抄值（手标的棱、缝线跟着到外圈）；我们按「两头是谁的拷贝」推，推回去那对点上已经没有边了（原来那条边跟着里圈走了），就当新长的、不抄。只在边上有手标的时候看得出来。要修有两条路：中层推边时多认一种来历，或者让插入明说「这条边照着那条边」——后一条要给接口加话，**你定**。
2. **面的法向一律 Newell**（一圈点算），Blender 三角形和四边形用叉乘、多边形才用 Newell。平的面一模一样；扭的四边形会差一点点。
3. **角上的值不插**（Blender 的 `use_interpolate`，默认开）：Blender 会把原面上 UV 之类的连续的值按位置重新算给里圈和四边形。我们的新线现在没有连续的角列，这一段没东西可做；等第一列（UV）进来，照设计第七节第 3 条和别的操作一起做。
4. **拆边时选中抄不抄**：Blender 拆角里拆边不抄选中（`copy_select = false`），我们的拆边连选中一起抄（第 65 刀定的，和 Blender 的拆边命令一致）。插入完了选区由命令那一层重写，这一处看不出来。

5. **里面那一圈边带不带原来的标记**：11-27 的底座稿第一节那张表写的是插入「里面那圈边是凭空的」、「新点是凭空的（不是拷贝）」，第二节第 5 条还专门说「插入用了拷贝，里面那一圈边会带上外圈的棱」是用错了。Blender 恰恰相反：拆边时新边照老边抄，所以里圈的边带着原来的棱、缝线。这一份照 Blender 做（里圈带）。照计划页第二节第 8 条「以 Blender 为准」，那张表那一行算过时；要不要改回不带，你定。

## 六、测试（手算的数）

`test/freeform-inset.test.ts`，在内存那一份上跑同一个中层：

- 拆角：孤立的面 = 交回原来的点、什么都不加；方块顶面一个角 = 多一个点两条边、角换过去、邻面不动；给两遍 / 不是活的 = 抛、一格不写。
- 插入：孤立的单位正方形收 0.1 → 8 个点 12 条边 5 张面，里圈在 0.1 / 0.9；等宽关掉 → 直角处到 0.0707（√2 / 20）；抬高 0.2 → 里圈 z = 0.2；方块顶面收 0.25 → 12 个点 20 条边 10 张面、每条边两张面（还封闭）；两张挨着的面一起插 → 中间那条边两边各一张四边形；面上挂着一条没面的线 → 线留在外圈的点上。
- 写在表上的那一份：「拆角」加进了底层动作的随机乱走（`test/freeform-atoms.test.ts`），每一步之后查表的不变量，绿。

## 七、等你说的

1. ~~中层加的「拆角」留不留~~ **留**（user 11-28：「拆角留，和blender对其」）。
2. **插入命令换不换成这一份**：换了界面上的插入工具就走新的底层，手感照 Blender（插太深会翻过去，不再按上限停住）。
3. **第五节第 1 条修不修、走哪条路。**
4. 「区域」那一种插入（Blender 菜单的默认）要不要接着做——它在 Blender 里是另一个将近 700 行的函数。
