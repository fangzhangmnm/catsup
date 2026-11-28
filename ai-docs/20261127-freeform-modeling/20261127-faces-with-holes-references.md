# 面里有洞：收集到的资料

> created 2026-11-27 by Claude Opus 5.5（三维统筹 2 号）
> as-of 2026-11-27
> user 11-27 拍板支持面里有洞（总账 1.871）。这一页只记资料，不带统筹的建议（user：「现在你不要提什么建议，你只是把你收集到的资料都记账」）。每条注明怎么核的：**读了源码 / 读了原文 / 只看了搜索摘要 / 照记忆**。

## 一、Blender

### 1.1 源码（读了源码，GitHub 主干）

- `source/blender/bmesh/bmesh_class.hh` 第 24 行：`// #define USE_BMESH_HOLES`，开关注释掉了 = 关着。
- 同文件，开关打开时的结构：一张面存 `int totbounds;`（注释：「边界数 = 1 + 洞数」）和一串圈 `ListBaseT<BMLoop> loops;`；开关关着时只有 `BMLoop *l_first;`（一张面一个圈）。另有 `struct BMLoopList { next, prev, first, last }`。
- 同文件 ideasman42（Campbell Barton）的注释原话：「NOTE(@ideasman42): this structure was planned for supporting holes in faces. although there are no near term plans for this.」
- `bmesh_core.cc` 里有好几处 `#ifdef USE_BMESH_HOLES` 的分支（建面、删面等）。
- `source/blender/editors/mesh/editmesh_knife.cc` 第 76–77 行：`/* Detect isolated holes and fill them. */ #define USE_NET_ISLAND_CONNECT`；第 2147 行调 `BM_face_split_edgenet_connect_islands`。= 刀在面里画了孤立的圈，会补边把它连到外圈。

### 1.2 开发者的原话（读了原文：devtalk.blender.org「Holes for mesh surfaces」，76 帖）

- **Howard Trickey**（Blender 建模工具开发者，布尔、倒角），2019-08-28，#7：
  - 「The original BMesh design allowed for these … But it was never carried through, I think mainly to expedite launching BMesh.」
  - 好处：「It makes some algorithms easier to implement: it is a pain to deal with booleans or knife cuts that make a hole right now, because you have to arrange for 2 support edges to be added to connect the hole to the surrounding face.」「Blender also doesn't want vertices repeated in a face, so there are other funny cases that knife and boolean have to fix up with extra support edges anyway.」
  - 坏处：大量 Blender 内部和插件的代码假设面没有洞，改之前「would not work (in the best case) or maybe crash (in the worst case)」；「developers are not great at documenting all such hidden invariant assumptions」；每张面「at least 8 more bytes」；导出到不支持洞的格式「one could always add the needed support edges on export, so this isn't too big a deal」。
  - 估计：「a 3 month full-time job to put holes properly into Blender's BMesh and Mesh representations」。
- Trickey，#9：另开一种「带洞的面」类型对性能和内存更好、老代码不容易崩，但「would not much improve the time needed」——所有处理面的代码都得加上处理带洞的面，否则这些面会被跳过（「the faces with holes might just disappear」）。
- Trickey，2019-09-30，#40（回「二维曲线 + 网格的混合物体」）：难处之一「what to do if the curve that is suppose to be in a face doesn't lie exactly in the same plane as the face?」；另外内插、倒角、滑点、细分都得改。
- **Joseph Eagar**（BMesh 重构的牵头人之一（他 2020 年在 bf-committers 邮件列表说和 Geoffrey Bantle 一起牵头，核心 API 是 Bantle 写的；只看了搜索摘要）；11-27 更正，原来写的「BMesh 原作者」说重了），2020-06-15，#67：
  - 「Blender doesn't support holes in faces for one reason: resources. Ten years ago when the mesh system was rewritten there were exactly two of us working on it.」
  - 「At one point I actually did start coding support for holes in faces, but it seemed too ambitious so I dropped it. I kind of regret that; I've since implemented holes in faces in other 3D modelling projects of mine and it wasn't as bad as I thought.」
  - 「It's a real problem for CAD modelling.」
- Trickey，2020-06-15，#69：最怕的是很多算法里藏着「没有洞」的前提，「may take years to find and fix」；Eagar 那句「没我想的那么糟」给了他希望；前提可能是先给 BMesh 核心和建模操作补上好得多的单元测试。
- 论坛用户 1D_Inc，2023-03-06，#72（反方）：CAD 工作流难在精确吸附、约束这些，不在洞；「The main problem with holes is that in mesh-based paradigm you cannot export them in any widespread mesh format … Sketchup and maya already faced that.」
- 论坛帖里另有人说开关关掉是为了省每张面的内存，工具也都不认得洞（只看了搜索摘要）。
- Blender 开发任务 #68888「Mesh support for n-gons with holes」：有开发者说不一定是关键功能、会让插件和工具更复杂、让用户心里的模型更复杂（只看了搜索摘要；网页没解析出来）。
- Blender 手册里 PDT 插件「Holes in Faces」页：允许洞会让雕刻这类功能做不了（只看了搜索摘要）。

## 二、工业 CAD 的边界表示（B-rep）

- 半边结构（Mäntylä 一派）：一张面 = 一个外圈 + 若干内圈；内圈方向和外圈相反。有专利文档写成「外圈顺时针、内圈逆时针」（方向约定各家不同）。（只看了搜索摘要：Berkeley CS285 讲义、几份专利）
- 翼边结构：Ohio State 讲义说「if some faces of a solid have holes, the above form of winged-edge data structure does not work」；变通 = 每个内圈和外圈之间补一条辅助边，这条边两侧是同一张面。（只看了搜索摘要）
- SMLib 手册：一张面必须有一个外边界，可以有多个内边界（洞）。（只看了搜索摘要）
- 工业 CAD 的面 = 一块底层曲面（平面、圆柱、自由曲面）+ 几条剪裁线；洞是在曲面的参数域（展开图）里多剪一圈。所以不平的面带洞在 CAD 里是常态。（照记忆；UberTopo 文档第四节也这么写）

## 三、别的软件

- **Rhino / openNURBS**（读了源码 `opennurbs_brep.h`，8.x 分支）：圈的种类 `outer = 1`（「2d loop curves form a simple closed curve with a counterclockwise orientation」）、`inner = 2`（「… simple closed curve with a clockwise orientation」）、`slit = 3`（「always closed - used internally during splitting operations」）、`crvonsrf`、`ptonsrf`。剪裁线（trim）的种类里也有一个 `slit = 7`，注释「reserved for future use, currently an invalid value」。
- **SketchUp**：
  - 一张面有几个圈（`loops`），其中一个是外圈（`outer_loop`）；洞 = 除外圈以外的圈。不能一步建出带洞的面，通常先建外面，再用内圈各建一张面、删掉。（只看了搜索摘要：SketchUp 论坛）
  - 已知毛病：内圈的点落在外圈的边上时，建圈的逻辑会建出拧着的圈（顺时针、逆时针交替）；有人说打了好几个洞的面不好用。（只看了搜索摘要：论坛）
  - C 接口里分两样：`SUFaceGetNumInnerLoops`（面上真的有边的洞）和 `SUFaceGetNumOpenings`；官方说 opening 是「a hole in a face created by an attached component instance or group」（窗、门这类组件贴上去挖出来的显示上的空）。（只看了搜索摘要：官方 C API 文档 + 论坛）
- **Maya**：多边形的面支持洞；接口有 `MFnMesh.getHoles`（每个洞记：哪张面、几个点、起始号）和 `addHoles`，文档说洞通常和外圈方向相反。限制没查到。（只看了搜索摘要：Autodesk API 文档）
- **CGAL、OpenMesh**（学术界常用的两个网格库）：面是简单多边形，一面一圈，不支持洞；它们的「补洞」（hole filling）指的是网格边上的破口（边界圈）。（只看了搜索摘要：CGAL 文档）
- **OpenCascade**：别人项目（IfcOpenShell）的一个补丁说明：碰到外圈的内圈，OpenCascade 会悄悄修掉或丢掉这张面，洞就丢了。（只看了搜索摘要；弱证据，没核）
- 交换格式：OBJ、PLY 不能存洞；STEP、IFC（`IfcFaceOuterBound` 和 `IfcFaceBound`）、CityGML、GIS 的多边形内环能存。（UberTopo 文档里写的）

## 四、Joseph Eagar 的私人项目

- **faber-leaf**（MIT 协议）：网格核心「一张面拥有一串圈」。详见 `20261127-faber-leaf-notes.md`。
- **UberTopo 是什么**（user 11-27 1.905 问；事实 = GitHub 接口 + 读了原文）：https://github.com/joeedh/UberTopo ，公开，C++，2026-11-17 建，0 星（GitHub 搜索多半没收录，直接开网址能看），没有协议文件。`docs/requirements.md`（作者写给 AI 的需求）：「I need to create a system to model human and natural environments at a variety of levels of detail. This will require a decent CAD kernel and a procedural modeling core. The purpose is developing and testing drone defense systems.」场景：建筑、森林沼泽沙漠、道路、基础设施、水体；用途：靠麦克风 / 摄像头网络发现和定位无人机群（要算声音反射），评估场地对无人机的脆弱性；最低要求第一条「A general non-manifold brep with holes in faces … BMesh with holes is a typical design」。`initialprompt.txt` 是给 Claude 的开工指令（建 CLAUDE.md、做深入调研、计划交新上下文的 agent 压力测试）；提交者只有「Claude」和「Joe Eagar」，到 11-26 已过 100 次提交；`source/` 220 个文件、`docs/` 94 个、带 test 的 86 个。研究结论（`docs/research/brep-topology/README.md`）：非流形、混合维度、带显式体积（region）的胞腔复形；面由任意几圈围成、不存外圈标记、没有桥边和接缝边；面里悬着的点线（inclusion）一等公民；「Frozen and editable are *modes of one layout*, not two formats. That avoids Blender's BMesh↔Mesh conversion lesson.」；分块写时复制的版本 + 记账的底层操作做撤销；身份从来历派生。
- **UberTopo**（2026-11-17 建，C++ 的 CAD 内核，面向建筑、地形、声学仿真；**没有协议文件 = 保留全部权利，可以读和参考思路，不能照搬代码**）。研究文档 `docs/research/brep-topology/03-faces-with-holes.md`（读了原文）的内容：
  - 面带洞常见于：墙上的门窗、地形上挖掉的建筑底座和池塘、屋顶的烟囱和天窗、湖里的岛……「Most of these holes are semantic」：窗洞要有身份、属性、自己的填充面（玻璃）。
  - 四种做法：
    - (A) 一张面存几个边界圈（外圈 + 内圈）。用的人：Mäntylä 的 GWB（rings）、radial-edge、Parasolid、ACIS、OpenCascade（一张面好几个 wire）、Topologic、VGC、Q-Complex、Blender 没做完的那版。好处：规范（同一个形状只有一种表示）、几何诚实（没有零宽的缝和假边）、改的时候稳（挪窗只挪一个圈）、和 STEP/IFC/CityGML/GIS 对得上。代价：多一层（面 → 圈 → 角），每个圈约 12 字节，多数面只有一圈，可以把第一个圈直接放在面里；算法要逐圈走（点在不在面里、面积、三角化）；三角化要用约束三角化（或者内部临时搭桥的耳切法）；圈要嵌套一致（内圈在外圈里、内圈不互相重叠），要在面的参数域里查；欧拉公式多一项。
    - (B) 桥边（钥匙孔、缝）。用的人：实际上的 Blender n 边形、很多多边形库、耳切三角化（内部）；OpenCascade 周期曲面上的 seam 边也是这种（一条边被一张面用两次）。好处：不加新东西。代价：不规范（桥选在哪是任意的）、几何退化（零宽的缝，法线、偏移、点在不在面里、三角化、布尔都要特殊处理「同一张面用了两次的边」；这条边的 radial 圈里同一张面出现两次）、脆（洞一挪，桥可能穿过别的洞）、语义差（假边出现在所有按边查的地方）。他们的结论：只许在三角化内部临时用，不许进主模型。
    - (C) 拆成几张不带洞的面（极端是三角形）。代价：面的身份没了（「墙」变成 30 张面）、切线任意、表示跟着三角化走。结论：这是派生出来的渲染、仿真用的三角网，不是主模型。
    - (D) 一堆不带洞的小面 + 每张标一个「属于哪个多边形」（CityJSON 语义面、Blender 的 face sets）。结论：「this is (A) implemented badly」，只在导入导出时用。
  - 他们推荐 (A)，并且更一般：「a face is bounded by an unordered set of boundary cycles」，不存「哪个是外圈」。
  - 细节（第三节）：
    - 「外圈」不是拓扑性质：平的面上外圈 = 带符号面积为正的那个；圆柱上的两圈谁都不是外圈。只存方向（材质在左手边），「外圈」是派生的缓存。
    - 没有圈的面（整个球、整个环面）：推荐允许。
    - **圈在一个点上相碰**（门洞碰到墙的底边）：两种做法——合成一个圈、经过那个点两次（「pinched」）；或者两个圈共用一个点（面的内部在那个点断开，欧拉记账要变）。推荐：每个圈 = 面边界里连在一起的一块，可以经过同一个点多次，这种点标成面内非流形。
    - **面里悬着的点和线**（墙上的传感器、地形上画的路中线、没把面切开）：叫 inclusion，不是圈（不围面积），单独存一张表；要把面沿路切开是另一个明着的操作。
    - **被填上的洞**：窗洞通常被另一张面（玻璃）填上，玻璃和墙共用洞那一圈边，这些边成了挂 3–4 张面的非流形边。「This is the strongest reason holes must be first-class together with a non-manifold radial cycle.」
  - 第四节：圈的嵌套、方向、在不在里面，在面的二维参数域里用精确谓词判（Shewchuk 的 orient2d 等），三维里判不稳；平的面的参数域就是投影到它的平面。
  - 第五节：三角化——平的和近乎平的面在参数域里做约束三角化（Shewchuk 的 Triangle、CGAL CDT_2、earcut 快但不稳、Clipper2 做预处理）；曲面在参数域三角化再按三维误差加密。
  - 参考文献：Mäntylä 1988；BMesh 的 `BMLoopList`；Dalstein 等 Vector Graphics Complexes；Q-Complex；OpenCascade TopoDS 的 INTERNAL/EXTERNAL；Shewchuk 1997；Triangle；CGAL CDT_2；Clipper2；earcut；OGC Simple Features；CityGML 3.0。
  - 这组文档看格式多半是借助 AI 写的（统筹的猜测）；user：「他自己也在用 AI 写，无所谓」。

## 五、别家的叫法（「补洞」怎么拆用得上）

- 网格边上的破口：Blender 叫 boundary（边界边、非流形边界），CGAL 叫 border / boundary cycle；它们的「补洞」「hole filling」指的都是这个。Blender 的补法叫 Fill、Grid Fill。
- 面里的洞：CAD 叫 inner loop（内圈）、inner bound；Mäntylä 叫 ring（环），开洞封洞是 KEMR / MEKR；Maya 叫 hole；UberTopo 叫 hole / boundary cycle。
- SketchUp 多一种：inner loop（真有边的洞）vs opening（组件挖出来的显示上的空）。
- UberTopo 另有：aperture（填洞的面，比如窗玻璃）；inclusion（面里悬着的点和线）。

## 六、三件还没定的事，别家各怎么做（只列做法）

1. **不平的面能不能带洞**
   - 工业 CAD：面底下有曲面，洞在参数域里剪，常态。
   - UberTopo：圈的嵌套在面的二维参数域里判。
   - faber-leaf：面的法向用外圈的 Newell 平均法向，洞按这个朝向排方向；没看到要求面必须平（读了源码文件头）。
   - Blender（Trickey #40）：提过「那圈不正好在面的平面上怎么办」这个难处。
   - SketchUp：面总是平的。
2. **洞能不能碰到外圈**
   - Blender：一张面不许经过同一个点两次；碰的情况刀和布尔都补支撑边。
   - Rhino：外圈、内圈都要是自己不碰自己的闭合曲线；slit 型圈只在切分操作内部临时用。
   - OpenCascade：弱证据说会被悄悄修掉或丢掉。
   - SketchUp：允许，老毛病集中在这里。
   - UberTopo：允许点上相碰（每个圈 = 边界里连在一起的一块，经过同一个点多次，标记）；桥边不进主模型；面里悬着的点和线单独存。
   - 我们的硬表面：五种都有（洞、桥、缝、洞里套岛、几个洞共一个点），见 `../20261114-inner-loops-roundtrip-research.md` 第一节、第八节（第八节把它们看成同一种东西：面 = 平面上连成一片的一块，边界是几条闭合的走法）。
   - 照记忆：经典欧拉操作里 MEV 在面里长出的边（strut），同一个圈会把它走两遍，是合法的。
3. **「补洞」拆成两个词**：见第五节。

## 七、统筹 2 号当时推出来的后果（读法，推理，没验证）

支持面里有洞，每个工具都要说清楚碰到带洞的面怎么办，例：

- 插入：外圈往里缩、洞往外扩，两圈可能撞上。
- 溶解：溶掉最后一条把洞连到外圈的边 → 变成开洞（KEMR），不是做不成。
- 合并点：把洞上的点并到外圈上 → 洞碰到外圈。
- 环切：带洞的面不是四边形，环到这里停，和 n 边形一样。
- 挤出带窗的墙：窗洞四周也长墙。
- 显示：带洞的面要约束三角化；硬表面那边已有切带洞的面的代码（11-14 研究计划第三节）。
- 光滑细分（Catmull-Clark）对带洞的面没有定义，要先临时切开。
- 导出 OBJ、glTF 要切。
- 存法多一层（一张面几个圈）；每张面多一点内存。
