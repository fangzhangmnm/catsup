// 测试入口：node test/run.mjs（node 24 strip-types 直跑导入的 .ts）。
// 加新测试文件：在下面 import 一行即可。这里是唯一的登记处：并行运行器 test/par.mjs（npm test）也从这些 import 行读名单。
// 第三十一刀（2026-11-26 Opus，丙）：老程序的测试挪到 test/run-old.mjs 登记，默认不跑（node test/par.mjs --old 才跑；这条分支不改老程序）。这里只留大刀这一版的。
import "./no-symlinks.test.ts";   // 仓里不许有符号链接（2026-11-11：工作副本的 node_modules 链接被收进仓、主目录的真文件夹被换掉过）
import "./paint-kernel-guard.test.ts";   // 画画内核拷贝：哈希对清单、src/paint/ 以外不直接 import（贴图主线 0-1，2026-11-10 Opus）
import "./paint-kernel-surface.test.ts";
import "./test-tiers-guard.test.ts";   // 测试分档守卫：没登记的、测试之间互相 import、探针表（2026-11-10 Opus）
import "./undo-tables-attacks.test.ts";   // 数据层 lib/undo-tables 的表和令牌：攻击清单（第 2 集刀 1，2026-11-17 Opus）
import "./undo-tables-guard.test.ts";   // 数据层 lib/undo-tables 的边界：只 import 自己和画画内核那三份（第 2 集刀 1）
import "./undo-tables-index.test.ts";   // 数据层 lib/undo-tables 的索引：三问、两行同一个身份、装载、空了的组（第 3 集刀 2 第 ① 段，2026-11-18 Opus）
import "./undo-tables-savepoint.test.ts";   // 撤销库一步里的保存点（第六刀之三第一段，2026-11-21 Opus）
import "./undo-hooks.test.ts";   // 大刀第四刀第 3 节：核心的 beforeSeal、JSON 的 onPut（2026-11-22 Opus）
import "./catsup-file-format.test.ts";   // 大刀第五刀第 2 段：文件库的排版，手写的单个文件对字节（2026-11-22 Opus）
import "./catsup-file-door.test.ts";   // 大刀第五刀第 3 段：文件库的进门（手写的包来回逐字节、坏包一张表、丢）（2026-11-22 Opus）
import "./catsup-file-save.test.ts";   // 大刀第五刀第 4 段：文件库的改没改过、钉、回话（2026-11-22 Opus）
import "./catsup-file-walk.test.ts";   // 大刀第五刀第 5 段：文件库的随机走（二十个种子 × 三百步）（2026-11-22 Opus）
import "./undo-touch.test.ts";   // 大刀第四刀第 1 节：稠密数组的成批直接改（touch）的定点（2026-11-22 Opus）
import "./undo.test.ts";   // 大刀第一刀：新的撤销库 lib/undo（组件的合同、核心、JSON、稠密数组）的合同测试（2026-11-21 Opus）
import "./undo-gestures.test.ts";   // 大刀第三刀：lib/undo 的命令表、手势、直接写的手势、重新打开、会话记号、重放（2026-11-22 Opus）
import "./gesture-policy.test.ts";   // 大刀第三刀：小表 lib/gesture-policy（撤销键、重做键、被打断、要存盘时开着的手势怎么收口）（2026-11-22 Opus）
import "./undo-json-ports.test.ts";   // 大刀第五刀之二第 1 段：JSON 的放 / 插 / 删、带身份的地址、touched（2026-11-22 Opus）
import "./undo-json-in-place.test.ts";   // 大刀第七刀第 2 段：JSON 原地改、只靠订阅维护的影子（2026-11-22 Opus）
import "./undo-ranged-bytes.test.ts";  // 大刀第五刀之二第 3 段：能按范围改的字节（2026-11-22 Opus）
import "./undo-cursors.test.ts";
import "./column-sums-walk.test.ts";   // 大刀第二十三刀第 3 段：跟着表和字节走的假表进随机走（2026-11-25 Opus）
import "./freeform-walk.test.ts";   // 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（2026-11-26 Opus）
import "./index-walk.test.ts";   // 大刀第二十四刀第 3 节：行号进公共随机走（2026-11-26 Opus）
import "./document-reopen.test.ts";   // 大刀第二十四刀第 1 段：document.reopenGesture（2026-11-25 Opus）
import "./undo-arrays-index.test.ts";   // 大刀第二十四刀第 2 段：行号列 + 这一步里死掉的行号不回收（2026-11-25 Opus）
import "./undo-touch-reference.test.ts";   // 大刀第二十五刀：成批直接改写紧之后和最笨的参照逐样一样（2026-11-26 Opus）
import "./workpiece-savepoint.test.ts";   // 工件一步里的保存点（第六刀之三第二段，2026-11-21 Opus）
import "./binary-layout-guard.test.ts";   // 数据层 lib/binary-layout 的边界 + tools/ 没有自己的读写 + component 退役 + 清路（原 file-format-guard；大刀第零刀改名，2026-11-21 Opus）
import "./binary-layout.test.ts";   // 数据层 lib/binary-layout：按范围读 / 一段一段写的 zip、来源 / 去处、I64、垫齐（第二段乙，2026-11-17 Opus）
import "./binary-layout-zip64.test.ts";   // 数据层 lib/binary-layout 的 zip64（常驻，一秒以内）：大数编解码、调小门槛的一组 + 默认门槛、同样内容同样字节、读的一头该拒的都拒、名字像定位记录、从本地头走（施工单第三十七节，2026-11-18 Opus；七万条目 / 真过 4 GB 是一次性验收、不在套里）
import "./workpiece.test.ts";    // 刀一之二（工件收干净，连同 embedded workpieces）：五个 WorkpieceComponent + 进门 / 存盘 + 嵌着的工件，定义第五稿第三、四节（2026-11-20 Opus）
import "./workpiece-knife2.test.ts";   // 第二刀（上报和听、部件、依赖图）：施工单 ai-docs/20261120-knife2-workorder.md 第八节（2026-11-20 Opus）
import "./dep-refs-guard.test.ts";   // 大刀第十五刀第 3 节：工件不认识引用、旧的口不回来、isRef 只在一处（2026-11-23 Opus）
import "./derived-guard.test.ts";   // 大刀第十六刀测试第 7 条：lib/derived 只 import lib/undo 的类型、算差那一族不回来、两张图没有 settled / now（2026-11-23 Opus）
import "./derived-list.test.ts";   // 大刀第十七刀第 1、2 节：算出来的表的名单；load 记进账、图建好之后再 load 一问就对（2026-11-24 Opus）
import "./command-registry.test.ts";   // 大刀第十八刀测试第 1、2 条：命令的登记——define 拒什么、九种样子、查不过什么都不写（2026-11-24 Opus）
import "./command-replay.test.ts";   // 大刀第十八刀测试第 4 条：九条命令照着放一遍字节一样；api/commands.md 不过期（2026-11-24 Opus）
import "./asset-commands.test.ts";   // 大刀第二十刀测试第 1–4 条 + 第 5 条保留的键：底层命令 = 直接叫写的面、撤销重做、规矩照拦、写成认不出不崩（2026-11-24 Opus）
import "./asset-geometry-commands.test.ts";   // 大刀第二十八刀乙：几何和字节十二条底层命令、写的面三个字节动作、有行没列写不出去、数的数组参数（2026-11-26 Opus）
import "./direct-gesture-guard.test.ts";   // 大刀第二十八刀：开直接写的手势只许在撤销库、手势规矩库和它们自己的两个测试里（统筹 11-26 定；第三十刀扩到 test/）
import "./document.test.ts";   // 大刀第二十一刀测试：document 的装配口、手势八个口、历史和修改门、file 只转手（2026-11-25 Opus）
import "./document-walk.test.ts";   // 大刀第二十二刀测试第 3、4、5 条：公共的对拍底座（test/document-walk-kit.ts）和开发检查（2026-11-25 Opus）
import "./derived.test.ts";   // 大刀第十六刀第 3 节：lib/derived 次数表、看护（测试第 6 条零件这一层；2026-11-23 Opus）
import "./part-commands.test.ts";   // 大刀第十刀：部件的两条规矩、七条部件命令（2026-11-23 Opus）
import "./part-asset-word.test.ts";   // 大刀第十九刀：部件里那一格 of 改叫 asset；存着旧字 of 的一项 = 认不出 + 守卫（2026-11-24 Opus）
import "./asset-scene-source.test.ts";   // 大刀第十一刀：显示接到新的线上——上游那一头（AssetSceneSource）、显示几何的读口、随机走三个假引擎（2026-11-23 Opus）
import "./workpiece-knife5.test.ts";   // 第五刀（数据收口）：施工单 ai-docs/20261121-knife5-data-closeout-workorder.md 第六节（2026-11-21 Opus）
import "./workpiece-knife6b.test.ts";   // 弥补刀（第六刀之二）：施工单 ai-docs/20261121-knife6b-fixup-workorder.md 第六节（2026-11-21 Opus）
import "./workpiece-knife7.test.ts";   // 第七刀第一段（工件这一头：工作台、会话记号、试查、三处不点名）：施工单 ai-docs/20261121-knife7-preview-base-workorder.md 第四节第 1–9 条（2026-11-21 Opus）
import "./commands-gestures.test.ts";   // 第七刀第二段（lib/commands 命令表和手势）：施工单第四节第 11–18 条（2026-11-21 Opus）
import "./commands-policy.test.ts";   // 第七刀第三段（小表）：施工单第四节第 19–22 条（2026-11-21 Opus）
import "./commands-reopen.test.ts";   // 第七刀第四段（重新打开、会话、重放）：施工单第四节第 23–29 条（2026-11-21 Opus）
import "./commands-check.test.ts";   // 第七刀第五段（体检、随机三百步）：施工单第四节第 30、31 条（2026-11-21 Opus）
import "./workpiece-knife7b.test.ts";   // 第七刀之二第二段（复制、改指、做成唯一变成一步上的动作）：施工单 20261121-knife7b 第二节第 6、8 条（2026-11-21 Opus）
import "./workpiece-knife7c.test.ts";   // 第七刀之三第二段（戳、时刻、记号跟着那一条历史走）：施工单 20261121-knife7c 第二节第 2、3 条（2026-11-21 Opus）
import "./exact-math.test.ts";   // 弥补刀第三段：处处一样的数学小库（第六节第 17–19 条；2026-11-21 Opus）
import "./exact-math-switch.test.ts";   // 第六刀之五：数学小库的开关（施工单 ai-docs/20261121-knife6e-math-switch-boxing-workorder.md 第五节第 20–24 条；2026-11-21 Opus）
import "./workpiece-display.test.ts";   // 第六刀第二段（显示几何 src/workpiece-view/display-geometry.ts）：施工单 ai-docs/20261121-knife6-display-rewrite-workorder.md 第七节第 1–5、19 条（2026-11-21 Opus）
import "./workpiece-view-imports-guard.test.ts";   // 第六刀第五段：工件、展开、显示三个文件夹往外 import 的名单（写死、行数只许降）：施工单第七节第 17 条（2026-11-21 Opus）
import { run } from "./runner.mjs";
// 漏登记守卫挪进了 test/test-tiers-guard.test.ts（2026-11-10 Opus，测试分档：串跑和并行都当一条测试跑）。

await run();
