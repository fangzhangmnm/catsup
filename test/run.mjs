// 测试入口：node test/run.mjs（node 24 strip-types 直跑导入的 .ts）。
// 加新测试文件：在下面 import 一行即可。这里是唯一的登记处：并行运行器 test/par.mjs（npm test）也从这些 import 行读名单。
// 第三十一刀（2026-11-26 Opus，丙）：老程序的测试挪到 test/run-old.mjs 登记，默认不跑（node test/par.mjs --old 才跑；这条分支不改老程序）。这里只留大刀这一版的。
import "./no-symlinks.test.ts";   // 仓里不许有符号链接（2026-11-11：工作副本的 node_modules 链接被收进仓、主目录的真文件夹被换掉过）
import "./paint-kernel-guard.test.ts";   // 画画内核拷贝：哈希对清单、src/paint/ 以外不直接 import（贴图主线 0-1，2026-11-10 Opus）
import "./paint-kernel-surface.test.ts";
import "./test-tiers-guard.test.ts";   // 测试分档守卫：没登记的、测试之间互相 import、探针表（2026-11-10 Opus）
import "./catsup-file-format.test.ts";   // 大刀第五刀第 2 段：文件库的排版，手写的单个文件对字节（2026-11-22 Opus）
import "./catsup-file-door.test.ts";   // 大刀第五刀第 3 段：文件库的进门（手写的包来回逐字节、坏包一张表、丢）（2026-11-22 Opus）
import "./paint-display.test.ts";   // 绘制工单第 4 刀：image_mapping 的行、UV 列、图的像素经显示入口交给渲染引擎；存了再开（2026-12-09 Fable）
import "./catsup-file-save.test.ts";   // 大刀第五刀第 4 段：文件库的改没改过、钉、回话（2026-11-22 Opus）
import "./catsup-file-walk.test.ts";   // 大刀第五刀第 5 段：文件库的随机走（二十个种子 × 三百步）（2026-11-22 Opus）
import "./backward-compatibility.test.ts";   // 上岸表第 164 件：三个数、判断的函数逐格、客户转租 / 离不了谁 / 带着不认识的东西（2026-12-03 Fable）
import "./name-changes.test.ts";   // 文件协议收尾工单第 3、4 刀：出过门的名字的守卫；改名和退役的表存了再开（2026-12-04 Fable）
import "./undo.test.ts";   // 大刀第一刀：新的撤销库 src/document-model/undo（组件的合同、核心、JSON、稠密数组）的合同测试（2026-11-21 Opus）
import "./column-sums-walk.test.ts";   // 大刀第二十三刀第 3 段：跟着表和字节走的假表进随机走（2026-11-25 Opus）
import "./row-level-subscription.test.ts";   // BRep 工单第 23 刀：元婴的行级订阅，只凭行号跟着走的抄本和表对拍（2026-12-22 Claude Code）
import "./spatial-index.test.ts";   // BRep 工单第 33 刀：点边的空间索引，和逐个过全部元素的笨办法对拍（2026-12-23 Claude Code）
import "./face-boxes.test.ts";   // BRep 工单第 34 刀：面包围盒，和逐张绕外圈的全扫对拍（2026-12-25 Claude Code）
import "./freeform-walk.test.ts";   // 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（2026-11-26 Opus）
import "./freeform-atoms.test.ts";   // 大刀第四十刀：新内核的原子 / 现算的邻接 / 翻两次，挂在公共随机走上（2026-11-26 Opus）
import "./freeform-delete-blender.test.ts";   // 删边、删点照 Blender：四种情形 + 中层的跳过 / 抛（2026-11-28 Opus）
import "./freeform-mid-blender.test.ts";   // 中层五个照 Blender 核对时改的三处：三角形上溶点删面、溶点后删重复面、焊点做不出的面删掉（2026-11-28 Opus）
import "./freeform-inset.test.ts";   // 插入（各自）+ 拆角：照 Blender 的 bmo_inset_individual，手算的数（2026-11-28 Opus）
import "./freeform-loop-cut.test.ts";   // 细分边 + 环切：照 Blender 的 bmo_subdivide_edges_exec / BMW_EDGERING / loopcut_slide，手算的数（2026-11-28 Opus，上岸表第 13 件）
import "./nurbs.test.ts";   // NURBS 小库：插值过点、直线还是直线、圆还是圆、有理的四分之一圆、蒙皮在列上 = 列的插值曲线（2026-12-03 Opus，桥接和放样那一轮）
import "./freeform-bridge-loft.test.ts";   // 桥接（照 Blender 的 bmo_bridge / subdivide_edgering）、放样（NURBS 蒙皮）：手算的个数、朝向、位置（2026-12-03 Opus）
import "./freeform-knife.test.ts";
import "./freeform-bisect.test.ts";   // 沿坐标面切开（2026-12-08）
import "./mirror-cut-weld.test.ts";   // 对称的切开和夹住（2026-12-08）
import "./origin-on-separate.test.ts";   // 分出去的物体的原点、修改器跟着走；原点的命令（转轴、轴对齐、逐轴归零）世界里不动（2026-12-11）
import "./modifier-apply.test.ts";   // 应用修改器（修改器工单第 5 刀，2026-12-08）
import "./column-inheritance.test.ts";   // 照来历带列的取值规则（BRep 工单第 29 刀，2026-12-23 Claude Code）
import "./modifier-subdivision.test.ts";   // 细分的修改器、换先后（修改器工单第 6 刀，2026-12-08）
import "./modifier-smooth-by-angle.test.ts";   // 按角度平滑（平滑工单第 2 刀，2026-12-15）
import "./smooth-open-edge.test.ts";   // 开放边上标 smooth 不画轮廓（屏幕和画风工单第 72 件，2026-12-15）
import "./mesh-2-to-3.test.ts";   // 「读旧 major」的头一条：几何类型 mesh 2 → 3，冻住的样本（列的默认值工单第 3 刀，2026-12-17 Opus）
import "./paint-3-interpolation.test.ts";   // 列属性继承规则的「夹在几个之间」和 NaN = 「没有」的列（绘制工单第 3 刀，2026-12-09）
import "./paint-5-uv-layout.test.ts";   // 铺法的小库、uv.layout、uv.snap（绘制工单第 5 刀，2026-12-09 Fable）
import "./paint-6-texel-owners.test.ts";   // 每一格归谁、最后那一份上的落点（绘制工单第 6 刀，2026-12-09 Fable）
import "./paint-8-no-place.test.ts";   // 「没有位置」只有一处读法：小库 place-on-canvas、三家答的一样、元婴照声明的凭空填（绘制工单第 8 刀，2026-12-10 Fable）
import "./paint-9-own-reference.test.ts";   // 归属的引用 { own }：规矩 one-owner、抄一组带着归属的东西、做成唯一（绘制工单第 9 刀，2026-12-10）
import "./paint-10-uv-layout-property.test.ts";   // uv_layout：一列一个条目（method、density），uv.layout 照它办、给了的记进去；没有条目 = 不做（绘制工单第 10 刀，2026-12-10）
import "./pick-circle-select.test.ts";   // 刷选：实体显示下刷到面、边上看得见的任何一处就算，X 光下面照面心（输入模块工单第 10 刀，2026-12-11 Opus）
import "./tip-coverage.test.ts";   // 笔尖的标准答案（小库 tip-coverage；绘制工单第 7 刀，2026-12-09）
import "./paint-11-paint-system.test.ts";   // 绘制工单第 11 刀：paint.addImage、paint.stroke（脚本里开始画、画一笔、撤销、存了再开；mirror、细分开着）；替掉第 7 刀探路的 paint-7-stall（2026-12-10 Fable）
import "./paint-12-correct-face-attributes.test.ts";   // 绘制工单第 12 刀：correctFaceAttributes（环切带滑动、内插、挪 point；拖到退化再拖回来）（2026-12-10 Fable）
import "./paint-14-shared-graphics.test.ts";   // 绘制工单第 14 刀：画的显卡接口建在别人的显卡画面上时只合成不读回、号照旧换、之后要字节仍然对（Node 里拿软件的显卡接口装；2026-12-10 Fable）
import "./paint-16-remap.test.ts";   // 绘制工单第 16 刀：paint.remap、paint.pack_remap、paint.unwrap_pack_remap（重排 atlas 每个图层逐 texel 不差、重新 unwrap 画还在原来的 face 上、没有 uv 的面清空、filter 必须填、撤销）（2026-12-12 Opus）
import "./paint-29-receive-repack.test.ts";   // 绘制工单第 29 刀：auto_uv.receive（收下搬来的 chart 只整数平移、没点名的不动、没有 uv 的不铺）、paint.repack（全部重排压紧、画逐 texel 跟着、画布裁到新的范围、撤销）（2026-12-13 Opus）
import "./paint-89-resample.test.ts";   // 绘制工单第 89 刀：改分辨率
import "./paint-66-density-scale.test.ts";   // 绘制工单第 66 刀：面的密度倍数、做之前问 yes / no
import "./paint-90-clip-lock.test.ts";
import "./paint-faces-changed.test.ts";   // 同一个定义里并面、应用镜像、复制之后画跟上；删除一个 UV map（2026-12-28）   // 绘制工单第 90、91 刀：剪贴蒙版、锁定不透明度、图层行上的小标
import "./paint-28-across.test.ts";   // 绘制工单第 28 刀：两张 image 之间搬 texel（整格位移逐字节、图层照名字配、没配上的新建）、document.asset.edit_blob 的 read（2026-12-13 Fable）
import "./paint-30-faces-arrived.test.ts";   // 绘制工单第 30 刀：face 到了另一个定义之后画跟过去（合并、炸开进子物体、做成组件带着画 + 原定义重排压紧、新建 image 的 GUID、全部新建图层）（2026-12-13 Fable）
import "./paint-32-layers.test.ts";   // 绘制工单第 32 刀：一张 image 里的图层（新建、删、改名、换先后、可见性、不透明度；一笔落在点了名的那一层；撤销、存了再开）
import "./import-1-layer-pixels.test.ts";   // 导入工单第一期第 1 刀（= 绘制工单第 93 刀）：paint.add_layer 带 pixels、rect = 新图层的像素照给的位图（撤销、存了再开、做不了的说一句）
import "./import-2-image-import.test.ts";   // 导入工单第一期第 2 刀：导入模块的第一天（配方 → 像素、四个口）
import "./import-3-one-import.test.ts";   // 导入工单第一期第 3 刀：一次导入（弹窗、马后炮、原图什么时候放）
import "./import-4-place-image.test.ts";   // 导入工单第一期第 4、5 刀：摆平面（平放 / 立着、原点两格、宽高锁比例、当参考用）、原点的规则、生在这一层的原点时的默认
import "./image-import-guard.test.ts";   // 导入模块是另一个星球：只 import 自己、不碰浏览器、别处只从入口拿
import "./model-exchange.test.ts";   // 模型进出工单：坐标约定、四种格式写出去再读回来、坏文件
import "./model-exchange-guard.test.ts";   // 模型进出的枢纽是另一个星球
import "./model-exchange-from-document.test.ts";   // 模型进出工单第 2 刀：文档 → 枢纽的场景
import "./model-exchange-to-document.test.ts";   // 模型进出工单第 4 刀：枢纽 → 文档
import "./paint-37-ora-merged.test.ts";   // 绘制工单第 37 刀：存进 ORA 的合成图（mergedimage.png）= picture() 的字节，不是透明的占位
import "./paint-64-split.test.ts";   // 绘制工单第 64 刀：paint.split_layer_by_color、图层行「…」里的「按颜色拆分…」
import "./paint-63-adjust.test.ts";   // 绘制工单第 63 刀：paint.hue_saturation、paint.color_balance、图层行「…」里的弹窗
import "./paint-76-curves.test.ts";   // 绘制工单第 76 刀：paint.curves、paint.gradient_map、两扇弹窗、取色面板指着色标
import "./paint-65-bucket.test.ts";   // 绘制工单第 65 刀：paint.fill、油漆桶的一片
import "./paint-72-flood.test.ts";   // 绘制工单第 72、73、94 刀：paint.flood_fill 颜色连着的一片、跨 UV 接缝、容隙；参考层（2026-12-17 Opus 5.5）
import "./paint-33-layers-page.test.ts";   // 绘制工单第 33 刀：大纲窗的图层页（列出画和图层、点着哪一层、新建、删、眼睛、改名、拖着换先后、不透明度；UV 读数）
import "./paint-58-kernel-0150.test.ts";   // 绘制工单第 58 刀：收画画内核 v0.15.0（存出来是 ORA 4；读不了的节点不当图层、列得出来、原样写回；没有显卡接口也存得上）
import "./paint-61-background.test.ts";   // 绘制工单第 61 刀：画的背景（新建 = 白、显示着；关着 = 合成图保留 alpha；存了再开；图层页的「背景」一行）
import "./paint-88-layer-ops.test.ts";   // 绘制工单第 88 刀：图层的合并、复制、清空、混合模式
import "./paint-86-sampling.test.ts";   // 绘制工单第 86 刀：写和看对得上（像素笔点在哪一格，画上的就是那一格）
import "./texel-range.test.ts";   // texel 的映射第 1 刀：取格 = 整数夹，显示和笔对同一点取到同一格（2026-12-16 Opus 5.5）
import "./texel-pen.test.ts";   // texel 的映射第 6、7 刀：像素笔画上的就是看到的那一格，开没开修改器都一样；一笔拆几条发和整条发一样（2026-12-16 Opus 5.5）
import "./frozen-texel-samples.test.ts";   // 常驻：冻住的样本——切三角形的算法、细分吐出来的角上的 uv；红了 = 先报 user（texel 的映射第 3 刀，2026-12-16 Opus 5.5）
import "./paint-mode-select-entry.test.ts";   // 绘制模式里的选择；进模式时画笔的前提不满足就拿选择（2026-12-14）
import "./hierarchy-control.test.ts";   // 层次控件（大纲窗几页共用的交互）拿一页假的跑：同一样东西出现在几行上、在自己的祖先里不再展开、新行闪一次、抽屉、不 import 系统（层次控件工单第 1 刀，2026-12-17）
import "./orphan-cleanup.test.ts";   // 没人用的定义和图：asset.delete_orphans 和大纲窗的资源页（2026-12-17 Opus 5.5）
import "./layer-groups.test.ts";   // 层次控件工单第 5 刀：图层组（命令、图层页、前提、合并两个带组的物体、存了再开；2026-12-17 Opus 5.5）
import "./outliner-status.test.ts";   // 大纲窗层级页行尾的状态和「…」：点状态照页头选的那一样改、划过几行一步、Alt+点 solo、上移下移（2026-12-14 tentative）
import "./paint-23-stroke-gesture.test.ts";   // 一笔（绘制返工工单第 2 刀，重写了第 23 刀的）：参与者的合同；一条带整笔 = 分很多条发；尾巴；换了笔不许来；内存
import "./paint-rework-26-bucket.test.ts";   // 绘制返工工单第 26 刀：油漆桶一下做完就落定、马后炮改；清空；一笔开着时不填（2026-12-17 Opus 5.5）
import "./paint-rework-3-brush.test.ts";   // 画笔工具经底座画一笔：每帧一条、不回到记号、收尾；显示听发布的第二栏（绘制返工工单第 3 刀）
import "./paint-rework-5-tile-compaction.test.ts";   // 绘制返工工单第 5 刀：画的旧图块的压缩
import "./paint-rework-15-ahead.test.ts";   // 绘制返工工单第 15 刀：进绘制模式先替第一笔备好，什么时候说
import "./tool-leaves-open-guard.test.ts";   // 守卫：交「后面还有」的工具必须写收尾的口（绘制返工工单第 3 刀）
import "./painting-token-guard.test.ts";   // 守卫：画的底座里画画的写令牌不留着、撤销的账不另记（绘制返工工单第 8 刀）
import "./painting-buffers-guard.test.ts";   // 往画上交的 buffers 只有图和每个区一行，没有一个 texel 一行的表；一个还是两个矩形（绘制返工工单第 16 刀，2026-12-17）
import "./modifier-tails.test.ts";   // 修改器和对称的收尾：新造的几何落到另一侧、左手的坐标架、挤出各自的面、重切（2026-12-09 Opus，试行）
import "./freeform-merge-dissolve.test.ts";   // 合并点、溶解：照 Blender 的 bmo_removedoubles.cc / bmo_dissolve.cc，手算的个数 + 面积守恒（2026-11-28 Fable，上岸表第 14 件前一半）
import "./freeform-delete-more.test.ts";   // 删除剩下的：只删不清、删松散的、并到没给的点上、有限溶解、溶解退化的（2026-11-28 Fable，上岸表第 14 件剩下的）
import "./freeform-select.test.ts";   // 选成环、扩选 / 缩选、软选择的距离和衰减（2026-11-28 Fable，上岸表第 14 件剩下的）
import "./freeform-triangulate.test.ts";   // 新的线自己的凹面切三角：耳切 + 翻边（2026-11-28 Fable，上岸表第 54 件）
import "./freeform-extrude.test.ts";   // 挤出（区域）：照 Blender 的 bmo_extrude_face_region，手算的数（2026-11-28 Opus）
import "./freeform-duplicate.test.ts";   // 复制：照 Blender 的 bmo_duplicate / MESH_OT_duplicate(_move)，手算的数（2026-12-02 Fable）
import "./freeform-bevel.test.ts";   // 倒边 / 倒点：全量照 Blender bmesh_bevel.cc，个数和位置手算（2026-11-28 Opus，上岸表第 12 / 51 件）
import "./index-walk.test.ts";   // 大刀第二十四刀第 3 节：行号进公共随机走（2026-11-26 Opus）
import "./document-reopen.test.ts";   // 大刀第二十四刀第 1 段：document.reopenGesture（2026-11-25 Opus）
import "./file-protocol-columns.test.ts";   // 文件协议收尾：用户挂的列存了再开（不认识的键、不认识的种类、默认的继承规则；2026-12-04 Fable）
import "./planar-brep-geometry-type.test.ts";
import "./document-lifecycle.test.ts";   // 上岸表第 132 件：文档的生命周期，存了再开，从 app 壳这一层走（2026-12-02 Fable）
import "./sealed-cover.test.ts";   // 图库卡片上加密件的封面：登记成 zip 包 + 封面口（2026-12-11 Opus）
import "./reference-window-guard.test.ts";   // 参考窗的接缝：只有宿主认识库，宿主不认识生命周期和内核（2026-12-03 Fable）
import "./typed-api-guard.test.ts";   // 叫命令的名字和参数不绕过类型：不强转成 ApiCall、叫命令的括号里没有 as any / as never（给 API 加类型的工单第 5 刀，2026-12-12 Fable）
import "./deployment-guard.test.ts";   // 上岸表第 136 件：部署方式只认一次、开关表逐格、浏览器里存的东西全带自家前缀（2026-12-02 Fable）
import "./edit-lock.test.ts";   // 上岸表第 134 件：修改锁（无地的一半）的「一处回答」和守卫（2026-12-02 Fable）
import "./undo-touch-reference.test.ts";
import "./open-command.test.ts";
import "./open-command-document.test.ts";
import "./open-command-whole.test.ts";   // 元婴返工工单第 4 刀：整列抄和比那一条路（2026-12-18 Opus）
import "./open-command-guard.test.ts";   // 大刀第二十五刀：成批直接改写紧之后和最笨的参照逐样一样（2026-11-26 Opus）
import "./binary-layout-guard.test.ts";   // 数据层 src/utilities/binary-layout 的边界 + tools/ 没有自己的读写 + component 退役 + 清路（原 file-format-guard；大刀第零刀改名，2026-11-21 Opus）
import "./binary-layout.test.ts";   // 数据层 src/utilities/binary-layout：按范围读 / 一段一段写的 zip、来源 / 去处、I64、垫齐（第二段乙，2026-11-17 Opus）
import "./binary-layout-zip64.test.ts";   // 数据层 src/utilities/binary-layout 的 zip64（常驻，一秒以内）：大数编解码、调小门槛的一组 + 默认门槛、同样内容同样字节、读的一头该拒的都拒、名字像定位记录、从本地头走（施工单第三十七节，2026-11-18 Opus；七万条目 / 真过 4 GB 是一次性验收、不在套里）
import "./dep-refs-guard.test.ts";   // 大刀第十五刀第 3 节：工件不认识引用、旧的口不回来、isRef 只在一处（2026-11-23 Opus）
import "./derived-guard.test.ts";   // 大刀第十六刀测试第 7 条：src/document-model/derived 只 import src/document-model/undo 的类型、算差那一族不回来、两张图没有 settled / now（2026-11-23 Opus）
import "./api-registry.test.ts";   // 部件引擎工单第 2 刀：APIRegistry——参数的样子、登记、系统层的命令、手势的口、adapter 的守卫（2026-12-05 Fable；替掉 command-registry.test.ts）
import "./step-participants.test.ts";   // 绘制返工工单第 1 刀：开着的一步上的参与者——名册、落定前问收尾、发布的两栏、命令的上下文登记和照名字查（2026-12-16 Fable）
import "./gesture-ticket.test.ts";   // 绘制返工工单第 6 刀：票——一步开着时只有拿着票的人插得进来；旧票作废；命令跑完留下来的 ctx 作废（2026-12-16 Opus）
import "./document-model-bad-args.test.ts";   // 红线（部件引擎工单第 2 刀，2026-12-05 Fable）：样子不对的参数直接打元婴，元婴自己拒、不写坏
import "./command-replay.test.ts";   // 大刀第十八刀测试第 4 条：九条命令照着放一遍字节一样；api/commands.md 不过期（2026-11-24 Opus）
import "./document.test.ts";   // 大刀第二十一刀测试：document 的装配口、手势八个口、历史和修改门、file 只转手（2026-11-25 Opus）
import "./document-walk.test.ts";   // 大刀第二十二刀测试第 3、4、5 条：公共的对拍底座（test/document-walk-kit.ts）和开发检查（2026-11-25 Opus）
import "./adversarial-scene.test.ts";   // 第五十六刀：对抗性的场景（写死的场景 + 攻击清单，照剧本走公共底座；2026-11-27 Opus）
import "./placements.test.ts";   // 上岸表第 79 件：摆放表（哪几行画、能不能选）和吸附的世界（2026-11-29 Fable）
import "./window-placement.test.ts";   // 窗口系统整理：一扇窗第一次打开不落在已经开着的窗上（2026-12-10 Fable）
import "./mesh-reads-without-freeform.test.ts";   // 上岸表第 96 件的验收：不登记自由建模的文档里摆一个方块，画得出、吸得到、点得中（2026-11-29 Fable）
import "./screen-index.test.ts";   // 上岸表第 80 件：屏幕索引进派生数据（2026-11-29 Opus）
import "./exact-math.test.ts";   // 弥补刀第三段：处处一样的数学小库（第六节第 17–19 条；2026-11-21 Opus）
import "./exact-math-switch.test.ts";   // 第六刀之五：数学小库的开关（施工单 ai-docs/20261121-knife6e-math-switch-boxing-workorder.md 第五节第 20–24 条；2026-11-21 Opus）
import "./exact-lattice.test.ts";   // 格点整数的距离比较、有理数、平面的整数正交基，含 ±L 附近（BRep 工单第 28 刀，2026-12-23 Claude Code）
import "./exact-geometry.test.ts";   // 精确谓词 + snap rounding；谓词搬进数学小库，从 run-old.mjs 挪来（2026-12-23 Claude Code）
import "./workpiece-view-imports-guard.test.ts";   // 第六刀第五段：工件、展开、显示三个文件夹往外 import 的名单（写死、行数只许降）：施工单第七节第 17 条（2026-11-21 Opus）
import "./minccino-guard.test.ts";  // Minccino 引擎边界：three 围栏棘轮 / 引擎零 three 零 DOM 不认识编辑器 / pass 不判设备 / frame graph 规划器（Tron 第一刀步 2，2026-10-29 Fable）
import "./minccino-material.test.ts";  // Minccino 材质模块接口（开放槽表 / 翻译只写一次 / 管线 reads 守卫）+ 预算核对（步 7 / 8，2026-10-29 Fable）
import "./look-axes.test.ts";   // 画风工单第 2 刀：七条轴 → 引擎的旋钮、入口树的叶子、文件里的检查（前身 = minccino-preset.test.ts，大刀第三十三刀从 run-old.mjs 挪来；2026-12-10 Opus）
import "./look-section-presets.test.ts";   // 屏幕和画风工单第 74 件：每一节的预设只管自己的格，画风只点名子预设（2026-12-15 Opus）
import "./look-ux-guard.test.ts";   // 画风和 UX 之间的接口工单第 3 刀：UX 只说词、画风的函数在一处、只有 facts.ts 读画风的值（2026-12-16 Fable）
import "./screen-viewport-guard.test.ts";   // 屏是 3D 的唯一视口：换窗口、换设备像素比，屏里的东西一个数都不变；3D 这边不读窗口的尺寸（user 2026-12-16；Opus）
import "./look-partial-cells.test.ts";   // 画风只记改了的参数：只留不一样的参数、叠回去读（屏幕和画风工单第 60 件；2026-12-15 Opus）
import "./minccino-vocabulary.test.ts";   // 大刀第三十三刀从 run-old.mjs 挪过来（引擎自己的测试）
import "./input-pen-channel.test.ts";   // 输入模块：笔的硬件模型 → 中心化抽象层（施工单第 2 刀，2026-12-11 Opus）
import "./kernel-cancel-and-keys.test.ts";   // 交互内核：取消的先后、右键页开着时按快捷键（输入模块施工单第 21 刀，2026-12-11 Opus）
import "./active-path.test.ts";   // 「现在在哪一层」只有一处读法：存着的路上走得通的最长一段（撤销把所在的部件撤没了不抛）；守卫 = 别处不读视图里那一格（2026-12-14 Fable）
import "./dialog.test.ts";   // 弹窗：一条即时命令跑之前先填参数（绘制工单第 20 刀，2026-12-12 Fable）
import "./tool-premise.test.ts";
import "./ready-images.test.ts";   // 要用一张画的人先把它解开：炸开、合并、做成组件，解不开说是哪一张（2026-12-30 Claude Code）
import "./input-long-press.test.ts";   // 输入模块：长按 → 右键，笔要先重按（施工单第 24 刀，2026-12-11 Opus）
import "./on-screen-keys.test.ts";   // 屏幕上的修饰键：☰ 下面的 Shift、「…」钮（2026-12-11 Opus）
import "./input-module-entry-guard.test.ts";   // 输入模块的入口：两个目录以外只从 input-abstraction/index.ts 取，设备层不认识上层（施工单第 11 刀，2026-12-11 Opus）
import "./input-listen-guard.test.ts";   // 输入模块的第二层守卫：从 boot.ts 走得到的代码里，输入模块以外不在 window、document、画布上听输入（施工单第 19 刀，2026-12-11 Opus）
import "./camera-module.test.ts";   // 摄像机模块：视角音位 → 转 / 平移 / 缩放（输入模块施工单第 13 刀，2026-12-11 Opus）
import "./tool-phonology.test.ts";   // 每把工具自己声明音系（输入模块施工单第 14 刀，2026-12-11 Opus）
import "./tool-base.test.ts";   // 大刀第三十八刀：工具的底座三道常驻检查（经底座跑 = 直接跑、取消不留痕、锁着能选不能动）（2026-11-26 Opus）
import "./tool-options-pinned-when.test.ts";   // 绘制工单第 19 刀：工具选项的声明 pinned、when；工具仪表盘的四串（2026-12-12 Opus）
import "./color-panel.test.ts";   // 绘制工单第 24 刀：颜色的选项、取色面板指着谁、交互内核里的开关（2026-12-12 Fable）
import "./field-drag.test.ts";   // UI 预制件工单第 2 刀：拖着改一格字段 = 一步、没等到松手怎么收口、宿主一定交「定了」（2026-12-16 Opus）
import "./paint-22-mode.test.ts";   // 绘制工单第 22 刀：模式、paint target、物件设置窗口「绘制」那一页（2026-12-12 Opus）
import "./press-pulse-flag.test.ts";   // 笔尖闪一圈：输入抽象层只在判到的重按上带 hard（2026-12-11 Opus）
import "./interaction-ui-interface.test.ts";   // UX 表第 33 件：交互内核和界面之间的抽象接口只过数据、界面零件只用接口（2026-12-01 Fable）
import "./cursor-images.test.ts";   // 鼠标光标全部自己画：热点表、styles.css 不写裸关键字、零件库的光标都盖了（2026-12-10 Opus）
import "./keyboard-owner.test.ts";   // 一下键、一下按下归谁：超然的面开着什么都漏不进来、指着浮窗归浮窗、文档的键、条子、一条链上一个键一个主人（输入模块施工单第 27、28 刀，2026-12-17 Opus）
import "./keyboard-whitelist-vs-keymap.test.ts";   // 放回浏览器的白名单不和键表撞（2026-12-02 Opus；Ctrl+R = 环切被刷新拿走过）
import "./context-menu-layout.test.ts";   // 右键弹出的统一排法：点在哪哪一栏在最上、每栏行数封顶、「更多」只放没摆出来的（2026-12-11 Opus）
import "./bridge-tool.test.ts";   // 左栏的桥接工具：点两下、中间转视角，三种设备（2026-12-16 Opus）
import "./planar-brep-base.test.ts";   // BRep 第 31 刀：planar-brep 系统的底座，每个原子和每种拒绝（2026-12-25 Claude Code）
import "./planar-brep-merge-points.test.ts";   // BRep 第 31 刀：并点（照原子写的复合动作）的对照例和短圈全走（2026-12-25 Claude Code）
import "./planar-brep-base-walk.test.ts";   // BRep 第 31 刀：随机叫原子和并点，每一下照定义对做完的样子（2026-12-25 Claude Code）
import "./planar-brep-base-guard.test.ts";   // BRep 第 31 刀：只有底座从开着的一段的把手上拿 planar-brep 的表（2026-12-25 Claude Code）
import "./planar-brep-self-check.test.ts";   // BRep 第 32 刀：整份自检（定义页 D3 逐条）、照 D7 比两份几何、全扫的候选（2026-12-25 Claude Code）
import "./planar-brep-compare.test.ts";   // BRep 第 32 刀：同一串操作喂给老内核和新 API 的驱动（2026-12-25 Claude Code）
import "./planar-brep-walk.test.ts";   // BRep 第 32 刀：planar-brep 的公共随机乱走，和故意做错的步（2026-12-25 Claude Code）
import "./planar-brep-regions.test.ts";  // BRep 第 36 刀：从线到区域
import "./planar-brep-settle.test.ts";   // BRep 第 35 刀：点和边的结算
import "./handbook.test.ts";   // 使用手册：露出来的快捷键都有英文、没做的不出（2026-12-28 Claude Code，首发工单第 3 刀）
import { run } from "./runner.mjs";
// 漏登记守卫挪进了 test/test-tiers-guard.test.ts（2026-11-10 Opus，测试分档：串跑和并行都当一条测试跑）。

await run();
