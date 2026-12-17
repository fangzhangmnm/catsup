# 本 app 的图标

206 icons · 提取自家族图标库 `../../../../20260708 SVG Icons/icons.svg` · 由 `extract-icons.py` 生成，别手改。

用法：把 sprite 整段内联到 `<body>` 顶部，然后按 id 引用；
⚠ sprite 根自带的隐藏样式（1×1 + `opacity:0`）别换成 `display:none`——
不渲染的子树里 `<mask>`/`<clipPath>` 不生效，靠遮罩留白的图标会静默糊掉；
颜色跟随 CSS `color`（全部 `currentColor`）：

```html
<!-- 内联 icons.svg -->
<svg width="24" height="24"><use href="#blur"/></svg>
```

> 👁 **待过目**（AI 自画、未经人类审阅，`data-review="pending"`）：`blur`、`compass`、`liquify`、`sharpen`、`rotated-rectangle`、`axis-edit`、`axis-lock-n`、`axis-lock-none`、`axis-lock-x`、`axis-lock-xy`、`axis-lock-y`、`axis-lock-yz`、`axis-lock-z`、`axis-lock-zx`、`bevel`、`bridge`、`brush-flatten`、`brush-inflate`、`connect`、`dissolve`、`duplicate-3d`、`edge-mark`、`eraser-soft`、`eraser-weld`、`extrude`、`fill-hole`、`inset`、`knife`、`loft`、`loop-cut`、`merge`、`merge-by-distance`、`merge-center`、`merge-each`、`merge-here`、`merge-last`、`modifier`、`modifier-mirror`、`modifier-remove`、`orient-axes`、`orient-custom`、`orient-normal`、`orient-object`、`orient-world`、`origin-reset`、`pen-knife`、`pivot-bottom`、`pivot-center`、`pivot-custom`、`pivot-object`、`poly-build`、`protractor`、`push-pull`、`select-edge`、`select-face`、`select-linked-stop`、`select-lock`、`select-vertex`、`shade-auto-smooth`、`shade-flat`、`shade-smooth`、`shrink-fatten`、`snap-master`、`snap-to-geometry`、`snap-to-grid`、`target-weld`、`transform-3d`、`tweak`、`walk`、`select-checker`、`select-less`、`select-linked`、`select-loop`、`select-mirror`、`select-more`、`select-non-manifold`、`select-random`、`select-ring`、`select-sharp-edges`、`select-similar`、`selection-replace`、`selection-xor`、`minus`、`badge-clip`、`badge-lock`、`badge-select-off`、`create-parent`、`explode`、`hierarchy-tree`、`kind-brep`、`kind-mesh`、`make-unique`、`replace-parent`、`separate-sibling`、`chevron-left`、`chevron-right`、`forward`、`one-to-one`、`snap-element`、`xray`、`zoom`、`zoom-fit`、`cursor-arrow`、`cursor-grabbing`、`cursor-resize-ew`、`cursor-resize-nesw`、`cursor-resize-ns`、`cursor-resize-nwse`、`cursor-text`、`help`、`key-shift`、`settings`
> 见库 `index.html` 的「待过目」栏；过目后进库/打回归库 session。


## drawing-tool

| name | 说明 |
|------|------|
| `blur` 👁待过目 | 模糊:实心点 + 两圈虚化环(外圈更淡)=低通扩散；与 sharpen(硬边菱形)成对【WeebPaint 手指位长按菜单「模糊（笔刷）」+ 钮面；fable 自画未过目】 |
| `brush-width` | 笔刷宽度:平行两条波浪(标准1.7/粗3.4) |
| `compass` 👁待过目 | 圆规:顶上一截握柄 + 转轴小圆 + 左右对称两条腿(一样粗)张成 Λ,两个腿尖各一个实心小尖 = 以一点为心、按半径作圆；与 circle(圆图元)/ protractor(量角器)分工【CatsUp 左柱测量组展开条里的「圆规」工具（圆 / 球两态：参考圆 / 参考球）；2026-10-26 Claude Opus 5.5 自画；第 2 稿按 user 意见改（「圆规左右应该对称，我建议右边不要粗，然后可以加尖尖，如果不是太小的话」），未过目】 |
| `eraser` | 橡皮:18x11 圆角矩形斜置 -45°, 一道分割线在自下端 30% 处(下段=擦头) |
| `eyedropper` | 吸管:滴管斜置, 管尖在左下, 圆胶头在右上 |
| `liquify` 👁待过目 | 液化:三道水平线被向下推弯(上轻中重下不动)=像素被推着流；与 hand(平移)不撞【WeebPaint 手指位长按菜单「液化」+ 钮面；fable 自画未过目】 |
| `paint-bucket` | 线描桶+实心水滴 (定稿:把手弧高≈4.9=原 -3) |
| `pencil` | 铅笔 Bootstrap Icons MIT |
| `sharpen` 👁待过目 | 锐化:硬边菱形 + 十字棱线(淡)=切面/刃口；与 blur 成对(一软一硬)【WeebPaint 手指位长按菜单「锐化（笔刷）」+ 钮面；fable 自画未过目】 |

## tool

| name | 说明 |
|------|------|
| `hand` | 手/抓取:食指左线裁到与拇指指尖弧交点 y=11.44,不再穿出 |
| `move` | 四向移动箭头 (move tool, for SketchUp-clone) |
| `rotate` | 3D 旋转:双弧+直角括号箭头·逆时针(同 rotate-ccw 画法) |
| `select` | 鼠标指针·空心 |

## shapes

| name | 说明 |
|------|------|
| `arc` | 圆弧:升弧+两端点(shapes 基本图元) |
| `circle` | 圆(shapes 基本图元,无圆心点) |
| `line` | 直线(shapes 基本图元):斜线+两端点, 与 arc 同族(同点径 1.2), 29° 防端点顶角; 20260725 入库 |
| `rectangle` | 矩形(shapes 基本图元) |
| `rotated-rectangle` 👁待过目 | 旋转矩形:rectangle 同体量的圆角矩形整体转 -22° + 左下角外侧一道基线 + 一小段角度弧(=先拉第一边、再转角度；SU Rotated Rectangle 图标同一语义)；与 rectangle(正放)分工【CatsUp 左柱形状格小三角里的「旋转矩形」；2026-10-24 Claude Fable 5.1 自画未过目】 |

## perspective-reference

| name | 说明 |
|------|------|
| `persp-iso` | 等轴测模式·iso 3x3 顶满:hw10.2/hh5.1(x1.8-22.2, 含描边到 0.95/23.05 —— 比库内惯例更满, 看是否可接受); 20260728 候选 3 号入库(顶满版; 2x2 与常规 3x3 落选) |

## 3d-modeling

| name | 说明 |
|------|------|
| `axes` | 3D 坐标轴:等距三轴(三箭头臂长/张角统一) |
| `axis-edit` 👁待过目 | 改轴——三根彩色轴加右下一支铅笔【CatsUp 自由建模右下角工具仪表盘上单独一格的改轴钮（Ctrl + .；UX 表第 76 件，user 2026-12-03「编辑轴需要一个单独好按的按钮」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `axis-lock-n` 👁待过目 | 只沿法向(锁轴到选中的东西的法向):一张面(平行四边形)中间竖起一根品红箭头 = 面的法向(品红 = 锁线不沿任何轴时的颜色；12-03 user「法向可以改成图标」,原来是 N 字母)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid 的磁铁，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-none` 👁待过目 | 不锁轴:左下三根带箭头、带颜色的坐标轴(X 红朝右、Z 蓝朝上、Y 绿斜着往里，同锁轴那几枚) + 右上磁铁 + 一道从左上到右下的取消斜线(斜线不压轴；user 12-03「不锁是轴磁铁加cancel线」「不锁里面轴没有箭头别人看不出是坐标轴，以及也用颜色」)；磁铁一家【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-x` 👁待过目 | 只沿 X 轴(锁轴):左上红色 X 字母 + 一支往右的红色箭头(X 轴)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-xy` 👁待过目 | 只在 XY 面里(锁面 = 去掉 Z):左上红 X + 绿 Y 两个小字母 + 一块地板似的平行四边形，前边红(X)、右边绿(Y)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-y` 👁待过目 | 只沿 Y 轴(锁轴):左上绿色 Y 字母 + 一支往右上斜着往里的绿色箭头(Y 轴)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-yz` 👁待过目 | 只在 YZ 面里(锁面 = 去掉 X):左上绿 Y + 蓝 Z 两个小字母 + 一面压得很窄、往里斜的竖墙(user 12-03「YZ不太好懂，可以拍的再扁很多」)，底边绿(Y)、左边蓝(Z)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-z` 👁待过目 | 只沿 Z 轴(锁轴):左上蓝色 Z 字母 + 一支朝上的蓝色箭头(Z 轴)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `axis-lock-zx` 👁待过目 | 只在 ZX 面里(锁面 = 去掉 Y):左上蓝 Z + 红 X 两个小字母 + 一面正对着人的竖墙(长方形)，底边红(X)、左边蓝(Z)；轴和面照 Z 朝上、X 朝右、Y 往右上斜着往里画(user 12-03「xyz能不能加上轴，然后xy yz zx的面方向也画对」)；磁铁一家：右上一块小的斜 U 形磁铁(同 snap-to-geometry / snap-to-grid，user 12-03「xyz xyyzzx 也加上磁铁」)【CatsUp 自由建模右下角工具仪表盘「对齐」那一节的「锁轴」下拉（左栏的复制先用；user 2026-12-03「x、y、z、xy、yz、zx、n 这个就是一个带色彩的字的图标，建议做成标准共享图标资源。然后是点了弹出个切换窗」）；颜色固定、不跟 currentColor；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `bevel` 👁待过目 | 倒角(Blender Bevel):斜二测立方体(正面 + 顶面 + 右侧面) + 前上那条棱被倒成一条淡填的斜面带(两条长边加粗) = 把边倒成斜面；先画过削掉一个顶点的，user「倒角的对象是边而不是角，边的那个比较好认」改成倒边；11-30 第一版是平面上斜切一角，user「倒角也别偷懒，画一个三维的cube倒了一个角」改成这版；与 selection-expand / inset(插入)分工【CatsUp 自由建模左栏第二组「倒角」（工具还没做，先占格；以后和插入分家）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `bridge` 👁待过目 | 桥接(Blender Bridge Edge Loops / 两块之间搭一段):左右两个斜二测小方块(正面 + 顶面 + 右侧面) + 中间三道加粗虚线把左块的右面和右块的左面连起来(顶上那段淡填；虚线 = 新长出来的面)；全是多边形，硬表面也能用；11-30 第一版是两圈椭圆连成管子，user「不要用圆柱」「bridge用cube可以画吗，这样sketchup也可以用」改成这版；与 loft(光滑截面 + 弯的蒙皮)分工【CatsUp 自由建模左栏第二组「桥接」（工具还没做，灰色占位格）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `brush-flatten` 👁待过目 | 压平(雕刻 Flatten):一条两头还鼓着、中间被压成直线的表面 + 上方一块平板(粗横) + 平板下一支向下箭头 = 压到这一片的平均面上；与 brush-inflate(鼓起)成对【CatsUp 自由建模左柱折叠组「笔刷 ▾」小三角里的一把（软编辑笔刷：按住在网格体上刮，半径 = 左栏 dial 那根滑条）；2026-10-29 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `brush-inflate` 👁待过目 | 鼓起(雕刻 Draw / Inflate):一条横着的表面线中间鼓起一个圆包 + 包顶上一支向上的短箭头 = 沿法线往外推；Ctrl = 反过来压进去；与 brush-flatten(压平)成对【CatsUp 自由建模左柱折叠组「笔刷 ▾」小三角里的一把（软编辑笔刷：按住在网格体上刮，半径 = 左栏 dial 那根滑条）；2026-10-29 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `connect` 👁待过目 | 连线(Blender Connect Vertex Path, J):一张方面(淡细线)的两个对角各一个实心点，中间一道粗线 = 在面上两点之间切一刀；与 knife(随手切)分工【CatsUp 自由建模右键弹出的图标格子：编辑那一栏的推荐格和「更多编辑」里（2026-12-02 胶囊退役后右键全换成格子；user「图标你自己画，我以后慢慢优化」）；Claude Opus 5.5 2026-12-02 画（无头浏览器渲过 24 / 64 px、亮暗底），未过目】 |
| `dimensions` | 更紧:track-2.4(墨迹 11.30->10.10) |
| `dissolve` 👁待过目 | 溶解(Blender Dissolve):淡填的方面中间一道淡虚线 = 那条边化掉、两边并成一张面，形状不变；与 trash-can(删除 = 连面一起没了)分工【CatsUp 自由建模右键弹出的图标格子：编辑那一栏的推荐格和「更多编辑」里（2026-12-02 胶囊退役后右键全换成格子；user「图标你自己画，我以后慢慢优化」）；Claude Opus 5.5 2026-12-02 画（无头浏览器渲过 24 / 64 px、亮暗底），未过目】 |
| `duplicate-3d` 👁待过目 | 三维复制(Ctrl+移动那种):左上一个实线等轴测小立方体(原件) + 从它右上方弯过去的一支箭头 + 右下前景一个稍大的虚线立方体(复制出来的那个；虚线 = 新)；与 copy(两张纸 = 剪贴板)分工【CatsUp 自由建模左栏第一组「复制」（工具还没做，灰色占位格）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `edge-mark` 👁待过目 | 边标注(给边挂标签 · 涂上 / 再涂一遍去掉):下方一条加粗横线(两端实心点 = 一条边) + 一个吊牌斜着立在边上(尖头连圆孔钉在线上，牌身朝右上斜 45°；吊牌形参考 user 给的标签图标)；11-30 先后是网格加缝线、横线下吊着牌，user「边标注是一条线上面挂一个label」「label当然需要斜着画，放在边上面」改成这版；与 select-edge(盒上加粗一条棱 = 只选边)分工【CatsUp 自由建模左栏第二组「边标注」（工具还没做，先占格；命令 mesh.setEdgeMarks）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `eraser-soft` 👁待过目 | 软边橡皮:eraser 本体同 eraser-weld 缩放挪位 + 右下一道正弦小波(=两膜之间的边变软、连成曲面)【CatsUp 左柱橡皮格小三角里的「软边橡皮」（刮两膜之间的边 → 共面删边并面 / 护栏角内软化 + 平滑）；2026-10-24 Claude Fable 5.1 自画未过目】 |
| `eraser-weld` 👁待过目 | 焊边橡皮:eraser 本体缩 0.8 挪到左上(旋 -45 围绕 9.6,9.6) + 右下一条短横线中间一粒实心焊点(=两段边在接点处焊成一条)；与 eraser(擦)/ eraser-soft(软)同族靠右下徽记分辨【CatsUp 左柱橡皮格小三角里的「焊边橡皮」（刮两条相邻的边 → 接点共轴真合并 / 护栏角内焊成一条曲线）；2026-10-24 Claude Fable 5.1 自画未过目】 |
| `extrude` 👁待过目 | 挤出(Extrude):一块厚板(顶面淡填、前面稍深，透视很小；user「挤出的cube高一点，不要那么扁」加厚过) + 板上立一支实心粗箭头 = 把面拉出体；push-pull 的新构图(参考 user 给的图，单色)【CatsUp 自由建模左栏第二组「挤出」（工具 pp）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `fill-hole` 👁待过目 | 补洞:等轴测线框方盒 + 顶面半透明填实 = 没封口的开口补上面；与 push-pull(推拉)/ rectangle(画面)分工【CatsUp 编辑条「补洞…（N 个）」修复入口；2026-10-26 Claude Opus 5.5 自画（渲过亮 / 暗底 24 / 60 px），未过目】 |
| `inset` 👁待过目 | 插入(Blender Inset / SU Offset 构图):里面一道实线弧(原来的圈) + 外面一道虚线弧(新长出来的圈，虚线 = 新) + 一支实心粗箭头从里斜指向外；与 selection-expand(编辑选区)分工【CatsUp 自由建模左栏第二组「插入」（工具 offset）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `knife` 👁待过目 | 切割(雕刻用的美工刀):右上一根细长握柄(粗线圆头) + 一节夹头(更粗的平头短段) + 左下一片短三角刀片(淡填，刀尖朝左下) + 刀下一段短虚线(切出来的新边) = 在网格上切出新边；与 cut(剪切到剪贴板的剪刀)分工【CatsUp 自由建模工作台左柱「切割」(K；同一条边点两下 = 环切)；2026-10-27 Claude Opus 5.5 自画第二版（user「小刀能不能朝着左下，然后刀刃短一点，那种雕刻用的美工刀」；cairosvg 渲过 96 / 24 px），**未过目**】 |
| `loft` 👁待过目 | 放样(Loft):左中右三个大小不一的截面(实线椭圆，中间最大) + 上下两道弯的加粗虚线蒙皮从截面上穿过(虚线 = 新长出来的面)；与 bridge(两圈直连)分工【CatsUp 自由建模左栏第二组「放样」（工具还没做，灰色占位格）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `loop-cut` 👁待过目 | 环切(Blender Loop Cut, Ctrl+R):斜二测立方体(正面方框 + 顶面 + 右侧面，细线) + 一圈加粗虚线从正面竖着上去、翻过顶面到后棱 = 绕一圈切出新的一环边(参考 user 给的立方体加一圈亮线的图；11-30 第一版是圆柱，user「环切不要用圆柱」改掉)；虚线 = 新边同 knife；与 select-loop(圆柱上实线一圈 = 选已有的环)分工【CatsUp 自由建模左栏第二组「环切」（工具还没做，先占格）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `merge` 👁待过目 | 合并点(Blender Merge, M):上面两个空心小圆点各一道带箭头的线汇到下面一个实心大圆点 = 几个点并成一个；与 merge-layers(图层合并)分工【CatsUp 自由建模右键弹出的图标格子：编辑那一栏的推荐格和「更多编辑」里（2026-12-02 胶囊退役后右键全换成格子；user「图标你自己画，我以后慢慢优化」）；Claude Opus 5.5 2026-12-02 画（无头浏览器渲过 24 / 64 px、亮暗底），未过目】 |
| `merge-by-distance` 👁待过目 | 按距离合并(Blender Merge by Distance):merge + 右下一道尺寸线(两头竖线 + 双向箭头 = 距离)；合并一家：左上缩小的 merge 当偏旁，右下一个部件(user 12-03「合并的merge，然后右下角加图标」「想一下中国人是怎么造字的」)【CatsUp 自由建模右键「合并 ›」点开的「按距离 / 按距离（也并到没选中的点上）」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `merge-center` 👁待过目 | 合并到中心:merge + 右下一个准星(圆 + 四道短线 + 中心点 = 中心)；合并一家：左上缩小的 merge 当偏旁，右下一个部件(user 12-03「合并的merge，然后右下角加图标」「想一下中国人是怎么造字的」)【CatsUp 自由建模右键「合并 ›」点开的「到中心」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `merge-each` 👁待过目 | 分别合并(原名塌缩，user 12-03 改名、英文名一起换；三维命令 mesh.mergeEach，原 mesh.collapseEdges；Blender Collapse，名字来自网格简化的 edge collapse；每一块连着的选中的边各自缩成一个点):两个缩小的 merge 一左上一右下错开摆 = 分别并、各成一个点(像造字的叠字「林」「双」；user 12-03「坍缩的语义应该是分别的意思，你想想怎么表达」)；合并一家【CatsUp 自由建模右键「合并 ›」点开的「塌缩」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `merge-here` 👁待过目 | 合并到点中的这一个:merge + 右下一个实心鼠标指针(= 点中的)；合并一家：左上缩小的 merge 当偏旁，右下一个部件(user 12-03「合并的merge，然后右下角加图标」「想一下中国人是怎么造字的」)【CatsUp 自由建模右键「合并 ›」点开的「到点中的这一个」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `merge-last` 👁待过目 | 合并到最后一个(Blender Merge > At Last；并到 Active 的那个点上，位置留在它那里):左边一颗空心小点 + 一支平的箭头 + 右边一颗实心点外面套一圈靶环(= 最后那一个，大家并到它上面)；和 merge(几颗点汇成一颗)、merge-here(到点中的这一个)同一家；user 12-11「merge last就是你画的这个语义，但是箭头不要歪」【CatsUp 自由建模右键「合并 ›」的「到最后一个」；Claude Opus 5.5 2026-12-11 画（无头浏览器渲过 24 / 96 px 亮暗底）】 |
| `modifier` 👁待过目 | 修改器(Blender 的修改器一家用扳手):斜置组合扳手，和 ui 的 wrench 同一个轮廓、线宽 1.6；名字单独立一个，以后修改器一家可以各自改【CatsUp 右键「修改器」一栏、物件设置窗口的修改器那一页；Claude Opus 5.5 2026-12-11 画（无头浏览器渲过 22 / 96 px、亮暗底）】 |
| `modifier-mirror` 👁待过目 | 对称的修改器(mirror):中间一道点划的竖轴 = 镜像面；左边半个形状实线、淡填 = 存着的那一半；右边同一个形状照过去、虚线 = 算出来的另一半。和 select-mirror(选择一家，带虚线圆角框、两个三角)分工：这个没有框，两半在轴上接成一个形状【CatsUp 右键「层次编辑」一栏的「加对称」；以后修改器清单里 mirror 那一行；Claude Fable 5.2 2026-12-07 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `modifier-remove` 👁待过目 | 拿掉修改器:扳手(同 modifier) + 右下角减号徽标(遮罩挖洞，和 select-lock 同一个徽标写法)；不用垃圾桶：拿掉的是修改器、几何不丢【CatsUp 右键「修改器」一栏的「拿掉修改器」；Claude Opus 5.5 2026-12-11 画（无头浏览器渲过 22 / 96 px、亮暗底）】 |
| `orient-axes` 👁待过目 | 朝向：坐标架——就是三根彩色的轴本身，画满（user 12-03「axes就是轴本身，不需要准星」）【CatsUp 自由建模右下角工具仪表盘「把手」那一节「朝向」下拉的一档；坐标架工具还没做，这一档灰着（user 2026-12-03「先露着，灰色，提醒我们这个没做」）；Claude Opus 5.5 2026-12-03 画（第三版：user 12-03「主体就是物体世界比较大，然后你看一下轴能不能叠上去」；无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `orient-custom` 👁待过目 | 朝向：自定义——三根彩色轴歪着（改过的），身后虚线是原来的轴，右上一个转动的小箭头【CatsUp 自由建模右下角工具仪表盘「朝向」下拉里「自定义」那一档：改轴之后、落定之前显示（UX 表第 76 件，user 2026-12-03「轴和朝向如果定轴了，会临时显示变成自定义」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `orient-normal` 👁待过目 | 朝向：法向——一堵立着的墙（淡填，世界的 Y、Z 张成），蓝色 Z 水平伸出墙面（法向朝向下 Z 就是法向），红 X 沿墙的进深、绿 Y 朝上，都躺在墙里；照真的投影算的（user 12-03「法向不要用杨红，而是哪个轴是N就如实画」「orient normal画错了」：上一版的面其实是平躺的，Z 只是朝上）【CatsUp 自由建模右下角工具仪表盘「把手」那一节「朝向」下拉的一档；Claude Opus 5.5 2026-12-03 画（第三版：user 12-03「主体就是物体世界比较大，然后你看一下轴能不能叠上去」；无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `orient-object` 👁待过目 | 朝向：物体——一只画满的大方块，彩色三轴从方块的正中心长出来（user 12-03「物体中心」）【CatsUp 自由建模右下角工具仪表盘「把手」那一节「朝向」下拉的一档；Claude Opus 5.5 2026-12-03 画（第三版：user 12-03「主体就是物体世界比较大，然后你看一下轴能不能叠上去」；无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `orient-world` 👁待过目 | 朝向：世界——一个画满的大地球（圆 + 经线 + 三条纬线），彩色三轴从地球的正中心长出来（user 12-03「轴为什么不在世界中心」）（X 红往右、Y 绿往右上、Z 蓝往上）；朝向一家四枚都是「主体画大、三轴叠上去」【CatsUp 自由建模右下角工具仪表盘「把手」那一节「朝向」下拉的一档（每把工具各记各的；user 2026-12-03「axes，世界，物体，法向」）；Claude Opus 5.5 2026-12-03 画（第三版：user 12-03「主体就是物体世界比较大，然后你看一下轴能不能叠上去」；无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `origin-reset` 👁待过目 | 原点复位(Blender Apply Location):左下一个坐标角(两根轴 + 轴的交点一个原点记号:圆圈 + 中心一点，和 pivot-object 的原点记号同一个画法)，右上一只小一号的盒子，盒子左下角(它自己的原点)一条虚线带箭头回到坐标角的原点;意思 = 这一份的原点回到外面这一层的原点、世界里不动【CatsUp 自由建模右键「层次编辑」那一栏的「原点复位」格子(只选着一个部件、它的位置不是 0 时出)；user 2026-12-06「原点复位、应用缩放……再在右键加两格」「缺图标就画」；Claude Opus 5.5 2026-12-06 画（cairosvg 渲过 24 / 72 px），未过目】 |
| `pen-knife` 👁待过目 | 笔刀(X-Acto 那种，照 user 给的笔刀照片):斜放的长直笔杆(平头) + 前段一截实心握把(橡胶) + 一节收窄的夹头 + 细长刀片(刀尖朝左下，淡填) = 在网格上切出新边；knife(美工刀)的笔刀版，与 cut(剪刀 = 剪贴板)分工【CatsUp 自由建模左栏第二组「刀」（工具 knife；替掉 knife 图标）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `pivot-bottom` 👁待过目 | 变换中心：底面中间——同一只盒子，底面淡填，底面正中一颗实心点【CatsUp 自由建模右下角工具仪表盘「把手」那一节「变换中心」下拉的一档（user：「底面中间（非常有用！！！）」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `pivot-center` 👁待过目 | 变换中心：中间——一只细线盒子（看不见的三条边虚线），正中一颗实心点（包围盒的中心）；变换中心一家三枚同一只盒子、点在不同的地方【CatsUp 自由建模右下角工具仪表盘「把手」那一节「变换中心」下拉的一档（user 2026-12-03「物体（参考blender），中间，底面中间」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `pivot-custom` 👁待过目 | 变换中心：自定义——变换中心一家那只盒子缩小、淡掉，中心的点用虚线挪到盒子外面一颗带准星的实心点【CatsUp 自由建模右下角工具仪表盘「变换中心」下拉里「自定义」那一档（UX 表第 76 件）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `pivot-object` 👁待过目 | 变换中心：物体——同一只盒子往右上挪开，左下单独一个原点记号（圆圈 + 中心一点；原点不一定在东西上）【CatsUp 自由建模右下角工具仪表盘「把手」那一节「变换中心」下拉的一档（照 Blender 的物体原点）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `poly-build` 👁待过目 | 面(Blender Poly Build):四颗实心点围一块淡填的面,三条实线边 + 最后一段虚线(正在点的那一下把面合上)=一下一下点几个点连成面；与 select-vertex(盒上一颗点)分工【CatsUp 自由建模左栏第二组「面」（工具还没做，先占格）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `protractor` 👁待过目 | 量角器:半圆(外弧) + 底下一条直尺边(长方条) + 中间半圆镂空 + 外弧五道刻度 + 底边中点一道短刻 = 量角度；与 compass(圆规)/ rotate(圆箭头)分工；不画指针(画了像车速表)【CatsUp 左柱测量组展开条里的「量角器」工具（以前一直是缺图标虚线框）；2026-10-26 Claude Opus 5.5 重画（user「量角器顺便画一下？」「旧的是以前还不太会画画的你做的，你可以重做」——旧草稿在 WORKBENCH，已撤），未过目】 |
| `push-pull` 👁待过目 | 推拉(push/pull):等距薄板(顶面菱形+三条竖棱+底沿)+从顶面后角竖直向上的箭头=把面拉出体；与 move 十字箭头不撞【CatsUp 左侧工具条「推拉」钮（默认可见）；2026-09-06 fable 自画未过目】 |
| `select-edge` 👁待过目 | 拾取边(Blender 边选模式):等轴测线框盒 + 正前那条竖棱加粗(粗 3.4) = 点一下只选中边；与 fill-hole(顶面淡填 = 补洞)分工：三枚同一只等轴测线框盒(细线)，只差加重的是哪种元素【CatsUp 自由建模工具条「拾取」三个开关（点 / 边 / 面，各自能开关，全关 = 全开）；2026-10-28 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `select-face` 👁待过目 | 拾取面(Blender 面选模式):等轴测线框盒 + 右前那张侧面实填(不透明 0.6) = 点一下只选中面；与 fill-hole(顶面淡填 = 补洞)分工：三枚同一只等轴测线框盒(细线)，只差加重的是哪种元素【CatsUp 自由建模工具条「拾取」三个开关（点 / 边 / 面，各自能开关，全关 = 全开）；2026-10-28 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `select-linked-stop` 👁待过目 | 选连着的一片(从点中的面往外走，碰到棱或者 UV 接缝就停):左边四个淡填方格 = 选上的一片，一道两头出头的粗竖线 = 停在这里，右边两个空方格 = 线那一边没选上；和 select-linked(三个方框，不停)同一种淡填方框的语言【CatsUp 右键「选择」一栏的「连着的一片」；Claude Opus 5.5 2026-12-15 画（无头浏览器渲过 22 / 96 px）】 |
| `select-lock` 👁待过目 | 锁定选择(点不中、框不中，但照样看得见):空心鼠标指针(同 select) + 右下角锁徽标(遮罩挖洞，和 brush-width-locked 同一个徽标写法)；没锁的时候那一格画 select(只有指针)【CatsUp 层级窗口每一行行尾「锁定选择」那一格（亮着 = 这一份锁定了选择）；Claude Opus 5.5 2026-12-07 画，未过目】 |
| `select-vertex` 👁待过目 | 拾取点(Blender 点选模式):等轴测线框盒 + 正前上角一颗实心大圆点 = 点一下只选中顶点；与 fill-hole(顶面淡填 = 补洞)分工：三枚同一只等轴测线框盒(细线)，只差加重的是哪种元素【CatsUp 自由建模工具条「拾取」三个开关（点 / 边 / 面，各自能开关，全关 = 全开）；2026-10-28 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `shade-auto-smooth` 👁待过目 | 着色·按角度(Blender Shade Auto Smooth / Smooth by Angle):左半边是圆的(带高光、淡填)，右半边是折线(一块面实填)，中间一道虚线 = 转得缓的地方平滑、转得急的地方断开；也是修改器「按角度平滑」的图标【CatsUp 右键「着色 ›」里的「按角度」（30°）、物件设置窗口修改器页「按角度平滑」那一块；Claude Opus 5.5 2026-12-15 画（无头浏览器渲过 22 / 96 px、亮暗底）】 |
| `shade-flat` 👁待过目 | 着色·平直(Blender Shade Flat):一个低模的球 = 八边形轮廓 + 一条赤道 + 两条竖线分成几块平的面，左上一块实填、旁边一块淡填 = 每块面自己一个明暗；和 shade-smooth、shade-auto-smooth 成一组【CatsUp 右键「修改器」一栏「着色 ›」里的「平直」（按角度平滑设成 0°）；Claude Opus 5.5 2026-12-15 画（无头浏览器渲过 22 / 96 px、亮暗底）】 |
| `shade-smooth` 👁待过目 | 着色·平滑(Blender Shade Smooth):一个圆的球 + 淡填 + 左上一道弧形高光 = 明暗连续；和 shade-flat、shade-auto-smooth 成一组【CatsUp 右键「修改器」一栏「着色 ›」那一格和里面的「平滑」（按角度平滑设成 180°）；Claude Opus 5.5 2026-12-15 画（无头浏览器渲过 22 / 96 px、亮暗底）】 |
| `shrink-fatten` 👁待过目 | 膨胀 / 收缩(Blender Shrink/Fatten):一块实体的剖面(圆角，淡填) + 外面隔开一圈虚线的壳(膨胀之后的样子，虚线 = 新) + 三支从表面沿各自法向往外的箭头(顶上朝上、两侧朝外) = 每个点沿自己的法向走同样远；和 push-pull/extrude(一支箭头把面拉出体)、brush-inflate(一条表面线鼓一个包)分工【CatsUp 自由建模左栏第二组「膨胀」（工具 shrink；也是 Alt+S 进来时左栏末尾那一格）；Claude Opus 5.5 2026-12-08 画（无头浏览器渲过 24 / 96 px 亮暗底），未过目】 |
| `snap-master` 👁待过目 | 吸附的总开关：一块斜着朝左下吸的大 U 形磁铁（磁铁一家，同 snap-to-geometry / snap-to-grid 右上那块，放大、不带别的）【CatsUp 自由建模右下角工具仪表盘「对齐」那一节第一格：吸附总开关（Ctrl 反的就是它；user 2026-12-03「磁铁是总开关」「好主意」）；旁边两格是 snap-to-geometry、snap-to-grid；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px 亮暗底），未过目】 |
| `snap-to-geometry` 👁待过目 | 吸到几何(点 / 线 / 面):左下一条边、边上一个实心点，右上一个斜着朝左下吸的 U 形磁铁；和 snap-to-grid(吸到格子)成一对；与 snap-element(老的一枚,开口朝上)分工【CatsUp 自由建模右下角工具仪表盘「对齐」那一节：吸附拆成两个开关之后各用一枚（user 2026-12-03「吸附我定个规矩，磁铁，格子算两个图标」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `snap-to-grid` 👁待过目 | 吸到格子(取整:长度、角度一档一档):左下一个分成 2×2 小格的平行四边形，右上同一个斜着朝左下吸的 U 形磁铁；和 snap-to-geometry 成一对【CatsUp 自由建模右下角工具仪表盘「对齐」那一节：吸附拆成两个开关之后各用一枚（user 2026-12-03「吸附我定个规矩，磁铁，格子算两个图标」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 64 px 亮暗底），未过目】 |
| `target-weld` 👁待过目 | 焊接(Maya 的 Target Weld；拖一个点放到另一个点上 = 并过去):一支焊枪斜着从右下伸到左上(粗柄 + 一道横箍 + 细嘴)，嘴尖一颗实心焊点，两侧几道短的火花；枪尖朝左上 = 光标的热点就在尖上(同刀；user 12-11「你用往左上指的焊枪不就可以正好当pointer图标了吗」)；user 12-11「icon应该是weld的语义」(先画的拖过去合并那一枚改作 merge-last)【CatsUp 自由建模左栏第二组「焊接」（工具 target_weld，排在「面」后面；主要给笔用）；Claude Opus 5.5 2026-12-11 画（无头浏览器渲过 24 / 96 px 亮暗底）】 |
| `transform-3d` 👁待过目 | 三维变换(照 user 给的 gizmo 参考图):空心等轴测小立方体 + 贴着它的一圈细虚线圈(旋转) + 往上、往左下、往右下三支实心箭头(三根轴；参考图第三根是方块，user「第三个轴还是箭头」) = 移动和旋转合在一把；user 11-30「小方块加轴蛮好的，再加一个比较细的圈试一下」后给了参考图；11-30 第一版是虚线六边形 + 六个把手 + 三轴小箭头，user「变换可读性还是有点差」改成这版(另试过 free-transform 斜二测拉出纵深，十字在小尺寸糊掉，没用)；与 free-transform(平面虚框 + 十字)、axes(三根细轴)分工【CatsUp 左栏第一组「变换」（工具 transform）；2026-11-30 Claude Opus 5.5 画（cairosvg 渲过 24 / 96 px），未过目】 |
| `tweak` 👁待过目 | 挪(Tweak):左上一颗实心圆点(被挪的那一样东西)，右下一枚小一号的四向移动箭头(和 move 同一个画法，缩到约六成)；意思 = 按住哪个就直接挪哪个【CatsUp 自由建模左栏：和「变换」合租一格(小三角)的那把「挪」；user 2026-12-03「tweak改成一个点右下一个小一点的move图标」(先说过「两条线的光标加一个点」，同日改成这个)；Claude Fable 5.2 2026-12-03 自画，未过目】 |
| `walk` 👁待过目 | 步行(走路的小人):圆头 + 前倾的身子 + 一前一后两条腿(膝盖弯) + 一前一后摆臂 = 进步行相机(第一人称走进模型里)；与 move(四向箭头 = 挪东西)分工【CatsUp「验证」工作台左柱第一格「步行」（放置 → FPS）；2026-10-28 Claude Opus 5.5 自画，**未过目**】 |

## image-processing

| name | 说明 |
|------|------|
| `checkerboard-background` | 透明背景(画框版):圆角框内棋盘 + evenodd 裁掉中心圆, 横向 6 格 (cell 3.0) —— 格子边长整除框宽 18, 边缘不切半格 |
| `color` | 三色文氏图(弱半透明填充,重叠处自然叠深) |
| `merge-layer-down` | 向下合并一层:层宽21 间距0.3 箭尖入层62%(原6号;原名 merge-down, 20260724 改名让位给 merge-layers 双版本) |
| `merge-layers` | 合并多个图层:三层压缩交叠, z-sort 遮挡(bottom 被 top1+top2 联合遮罩留白, top2 被 top1 遮罩), 箭头置顶带白晕入底层 62%; 层宽19 斜率同 merge-layer-down; 20260724 候选 4 号入库 |
| `opacity` | 不透明度:圆内左半实心+右半棋盘(甲方 spec;优于库内 transparency) |
| `separate-colors` | 按颜色分离·【三整圆变体】三个不切的圆(同 color 的 r5.3 与 0.18 淡填充)沿质心方向平推分开: 推 2.3 缩 0.92 -> 圆间隙 -0.58, 最外缘 10.21; 20260730 候选 8 号入库(甲方: 三整圆微交叠版; 切 7 块/4 块并集版均落选) |
| `sliders` | 不写类别 |

## transform

| name | 说明 |
|------|------|
| `flip-horizontal` | 水平翻转(尖端朝内):左空心 右实心+圆角描边。实心那个按 0.88 缩放 —— 外轮廓一致时实心墨迹 41.4(空心 40.2), 视觉上更重, 故需略缩。此处外宽 6.4(空心 7.03) |
| `free-transform` | 自由变换·中心加 move 四向箭头:虚框放大到 4-20(原 6-18 里十字挤成一坨)+手柄缩到 2.9 挪到框角外, 十字臂长 4.6(move 同画法 ×0.51); 20260725 甲方定稿入库(原纯虚框+四手柄版退役) |
| `reset-transform` | transform 浮层复位钮(WebPaint v0.7.37:尺寸回 lift 初始+画布居中+清旋转/透视):maximize-viewport 的同形别名 id(甲方 20260819 拍板「同图不同身份」, 心智同概念; 准星+回位弧/四角向心两案落选); 改动保持与 maximize-viewport 同几何 |
| `scale-uniform` | 等比缩放(正方框+小方虚线) |

## selection

| name | 说明 |
|------|------|
| `select-checker` 👁待过目 | 隔一个取消(Blender Checker Deselect):3×3 棋盘格(user 12-03「隔一个取消就是棋盘格啊」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「隔一个取消（从这一个起）」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-freehand` | 自由套索选区:虚线不规则闭合圈 |
| `select-less` 👁待过目 | 缩一圈(Blender Select Less, Ctrl+小键盘减号):中间一小块淡填方块 + 四边各一支朝里的箭头；与 select-more 成一对；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的格子（现在扩一圈借 selection-expand、缩一圈用 minus；user 12-03「扩一圈和收一圈整治一下」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-linked` 👁待过目 | 选连着的(Blender Select Linked, L):三个淡填方框排成 L 形(user 12-03「连着的画一个L，三个方框」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模「选」的选择胶囊（双击图元弹出，一排五颗：缩一圈 / 连着的一整块 / 一圈 / 一环 / 扩一圈）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-loop` 👁待过目 | 选一圈(Blender 边环 Loop Select, Alt 点):一个压扁的六边形(平行投影下斜看的一圈，像圆柱的横切；user 12-03「六边形有一点平行投影」)，六个角各一个端点，不画里面的面(user 12-03「一圈只需一个六边形，不需要里面的面」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的格子（原来是选择胶囊）；11-30 第一版是细线圆柱，user 12-03「选择里面一圈这个图标我不喜欢，尽量不要用圆柱，用多边形，这样暧昧一点，不用区分是硬表面还是多面体建模」改成正六边形的一圈面；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-mirror` 👁待过目 | 选镜像(Blender Select Mirror):中间一道虚线竖轴 + 左边淡填三角(选着的) + 右边空三角(镜过去的)，两个尖头都朝里对着轴(user 12-03「镜像两个三角尖尖头朝内」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「镜像（X）」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-more` 👁待过目 | 扩一圈(Blender Select More, Ctrl+小键盘加号):中间一小块淡填方块(选着的) + 四边各一支朝外的箭头；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的格子（现在扩一圈借 selection-expand、缩一圈用 minus；user 12-03「扩一圈和收一圈整治一下」）；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-non-manifold` 👁待过目 | 选非流形(Blender Select Non-Manifold；三维 mesh.selectNonManifold 选：不是流形的点、不挂面的线、开口的边、挂三张以上面的边、两边绕向反着的边):一个甜甜圈(流形) + 一道从左上到右下的取消斜线(= 非，同 axis-lock-none 的取消线；user 12-03「非流形你不如画一个流形（甜甜圈）然后用警示号图标？或者你看一下非怎么表达」；试过右上一个警示三角，挤框角、暗底看不清，没用)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「非流形」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-pen` | 选区笔(WebPaint v0.7.25 笔刷手感画选区):描边笔身 45° 只旋转不缩放(线宽恒 1.7)+虚线 2:1 透视椭圆(dash 3 2.4 选区家族参数)圆心=笔尖, 笔压椭圆处 mask 留白(库遮挡惯例); 缩放 Bootstrap 实心笔三案落选(遮罩缺失/线宽跟缩被否); 20260819 拍板入库 |
| `select-random` 👁待过目 | 随机选(Blender Select Random):一颗实心的立体骰子(等轴测正方体整块填满，点和三条棱用遮罩挖空成反色：顶面 1 点、左面 2 点(挨近一点)、右面 3 点(排在这一面较长的那条对角线上；user 12-03「2太开，3不好读，换一个对角线」)；user 12-03「骰子我想要立体的」「能不能做成实心，点是反色」)(user 12-03「随机选还是骰子」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「随机选一半」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-rectangle` | 矩形选区:虚线矩形 |
| `select-ring` 👁待过目 | 选一环(Blender 边圈 Edge Ring, Ctrl+Alt 点):六条竖着的短边，站在和 select-loop 同一个压扁六边形的六个角上(平行投影斜着看，后面三条淡)，每条两头一个端点(user 12-03「环的话可以画平行的三条线」「ring也是竖着」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的格子（原来是选择胶囊）；11-30 第一版是细线圆柱，user 12-03「选择里面一圈这个图标我不喜欢，尽量不要用圆柱，用多边形，这样暧昧一点，不用区分是硬表面还是多面体建模」改成正六边形的一圈面；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-sharp-edges` 👁待过目 | 选尖锐边(Blender Select Sharp Edges):旧的帐篷构图只留屋顶两片斜面(左片淡填)，屋脊加粗(user 12-03「不要三棱柱的底面和侧面，变成一个折纸」「尖锐边用旧的构图更好看只是不需要底面侧面罢了」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「尖锐边（30°）」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `select-similar` 👁待过目 | 选相似的(Blender Select Similar, Shift G):两个淡填三角形(选上的) + 一个淡方框(没选上的)(user 12-03「相似没问题，连连看」)；选择一家：同一个虚线圆角框(同 selection-expand / selection-clear)【CatsUp 自由建模右键「选择」那一栏的「更多选择 ›」里「选相似的…」；Claude Opus 5.5 2026-12-03 画（无头浏览器渲过 24 / 72 px、亮暗底），未过目】 |
| `selection-clear` | 取消选区:虚线方框 + 内部 × |
| `selection-difference` | 差集:后框被前框 mask 遮挡(留 gap)+减号 |
| `selection-expand` | 编辑选区:虚线外框 + 内部实线小方框 |
| `selection-invert` | 反选:圆角方框沿对角线切开, 一半填实一半留空 —— 选区与非选区对调 |
| `selection-replace` 👁待过目 | 替换选区(Blender 工具头 Set):后框淡淡一道虚线(旧的,不填) + 前框虚线淡填(新的) = 新选的换掉原来的；与 selection-union(加选)/ selection-difference(减选)/ selection-xor(切换)同一套两框构图【CatsUp 右下角工具仪表盘「选区方式」下拉的「替换」档（user 2026-12-02「图标也都做一下」）；Claude Opus 5.5 2026-12-02 画，未过目】 |
| `selection-union` | 并集:后框被前框 mask 遮挡(留 gap)+加号 |
| `selection-xor` 👁待过目 | 切换选区(异或, Blender 工具头 Difference):两框都虚线,各自淡填、重叠的那一块空着 = 框到的里面选着的去掉、没选的加上；与 selection-union / selection-difference / selection-replace 同一套两框构图【CatsUp 右下角工具仪表盘「选区方式」下拉的「切换」档（user 2026-12-02「偶尔会有人用xor选。图标也都做一下」）；Claude Opus 5.5 2026-12-02 画，未过目】 |

## edit

| name | 说明 |
|------|------|
| `arrow-redo` | 重做:arrow-undo 的水平镜像 |
| `arrow-undo` | 撤销:向左的直角回勾箭头 |
| `clear-document` | 清空文档:文档 + 右上角橡皮(放大到 0.72;原位置墨迹顶到 x=24 出框, 已左移到 7.7) |
| `copy` | 两个文件叠放 |
| `cut` | 剪切到剪贴板(WebPaint v0.9.22 Ctrl+X): 剪刀 CCW 转 145°(甲方 20260821 拍板取向, 刃朝左下/柄朝右上); 圆环柄 r2.3+描边把手+实心渐尖刃(枢轴半宽 0.85 收到尖), 刃比柄粗=纸剪不是医疗剪。⚠改动时注意: 几何先按 k=0.82 纵向压短再转 —— 原尺寸直接转墨迹会到 20.6x22.0(全家族最大), 而整体 scale 会连线宽一起缩(select-pen 缩放笔即因此落选), 故压几何保线宽恒 1.7; 转后 19.05x19.75 与 grid 同级。落选: 纯描边 X 型(偏医疗剪)、家用不对称柄版、宽刃版 |
| `minus` 👁待过目 | 减号:纯一横(和 new 的十字等长、同线宽) = 减少一档；与 new(纯加号)成一对【CatsUp 选择胶囊最左「缩一圈」（user 11-30「扩一圈、缩一圈 就用+-」，扩一圈用 new）；Claude Opus 5.5 2026-11-30 画，未过目】 |
| `paste` | 粘贴:剪贴板不缩(库尺寸)+文档探出右下角, 按 copy 的前后件比例 |

## media

| name | 说明 |
|------|------|
| `pause` | 暂停:双竖杠 ⏸(粗 3.2 圆帽, brush-width 同款加粗手法); 20260819 media 批入库 |
| `play` | 播放:实心右向三角 ▶(IEC 60417 磁带机惯例统一实心, 描边同色叠加得圆角); 20260819 media 批入库 |
| `skip-next` | 下一曲 ⏭(BR 播放器): 实心右三角+竖杠(stroke 2.8 圆帽), 体量对齐 fast-forward; 与 fast-forward(双三角=快进)分工。20260821 甲方拍板候选1号入库(实心 rect 杠版/轻量版落选) |
| `skip-prev` | 上一曲 ⏮: skip-next 的精确镜像(translate+scale(-1,1), 同 replay 画法)。20260821 入库 |

## file

| name | 说明 |
|------|------|
| `export` | 导出:向上箭头离开托盘(import 的上下镜像) |
| `file` | 文档:单张纸+折角(copy/paste/clear-canvas 共用母题) |
| `floppy-disk` | 软盘/保存:滑盖左右对称(7/17)且两竖线顶到顶边 + 防呆角 k=3 |
| `folder` | 文件夹:左边 tab + 矩形主体 |
| `folder-open` | 打开的文件夹:背板止于盖顶 T 接,不再互相压线 |
| `gallery` | 图库入口:图片堆叠(沿用 image 的太阳+山母题) |
| `image` | 从图片新建:相框+山+太阳 |
| `import` | 导入:向下箭头落进托盘(托盘=开口朝上的 U) |
| `new` | 新建:纯加号(等长十字线) |
| `rename` | 重命名:文字光标+铅笔 |
| `restore-trash` | 同上但盖只掀 -16° |
| `save-as` | 另存为(floppy-disk=保存 的配对键):双软盘叠放(copy 的前后件语法), 后盘右上探出, 前盘遮罩留白; 20260724 候选 3 号入库 |
| `trash-can` | 垃圾桶:桶身收口(feather 是直筒);与 fluent(圆提手/更低)、heroicons(弧形透视)亦不同 — own |

## hierarchy

| name | 说明 |
|------|------|
| `badge-clip` 👁待过目 | 角标·剪贴蒙版:粗的折角箭头，和 clipping-mask 同一个指向(往下折)、箭头实心。只在 11px 左右当角标用，正常大小用 clipping-mask【界面零件库树形列表行尾「状态」图标左下角：这个图层开着剪贴蒙版（CatsUp 大纲窗图层页）；Claude Opus 5.5 2026-12-17 画】 |
| `badge-lock` 👁待过目 | 角标·锁着:实心小锁(锁体实心 + 粗锁梁)，只在 11px 左右当角标用，正常大小用 lock【界面零件库树形列表行尾「状态」图标右下角：这一份锁着（CatsUp 大纲窗层级页；user 2026-12-14「眼睛和锁能不能合租一个图标」）；Claude Opus 5.5 2026-12-14 画（无头浏览器 11px 亮暗底渲过），未过目】 |
| `badge-select-off` 👁待过目 | 角标·锁定了选择:实心箭头 + 一道粗斜杠 = 点不中、框不中；能选的时候不挂（user 2026-12-14「亮鼠标才是可以选吧」）。只在 11px 左右当角标用，正常大小用 select-lock【界面零件库树形列表行尾「状态」图标左下角（CatsUp 大纲窗层级页）；Claude Opus 5.5 2026-12-14 画（无头浏览器 11px 亮暗底渲过），未过目】 |
| `collection` | 收纳箱 (Blender collection · copy of archive-box) |
| `create-parent` 👁待过目 | 创建父物体 / 做成组件：左上一只虚线小框（新的父亲）+ 一根拐弯的树线连到右边两只实线淡填小块（原来的部件，被装进去）；和 explode 成对、方向相反【CatsUp 右键部件那一栏（层次编辑）的「创建父物体」「做成组件」（部件引擎工单第 7、10 刀）；Claude Opus 5.5 2026-12-06 画（无头浏览器渲过 22 / 96 px 亮暗底），未过目】 |
| `explode` 👁待过目 | 炸开：一只虚线大框（被拆掉的那一份），里面三只实线淡填小块，各带一根箭头穿出框外（左上、右上、下）；和 create-parent 成对、方向相反【CatsUp 右键部件那一栏（层次编辑）的「炸开」（部件引擎工单第 7、10 刀）；Claude Opus 5.5 2026-12-06 画（无头浏览器渲过 22 / 96 px 亮暗底；user 从几版里挑的这一版），未过目】 |
| `explode-folder` | 解散文件夹:虚线 folder 残影 + 内容三方块排成一行落在下方 |
| `hierarchy-tree` 👁待过目 | 层级(场景树 / 大纲):顶行一个实心小块 + 横线，下面两行往右缩进、各一个实心小块 + 横线，一根竖线带两个拐弯把它们连起来 = 谁装着谁；与 layers-stack(图层 = 平铺叠放、没有父子)、folder(文件夹)分工【CatsUp 左上一排「层级」钮（开层级浮窗：组 / 物件的树、小三角、小眼睛）；2026-10-30 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `kind-brep` 👁待过目 | 种类·硬表面体(SketchUp 式「肥皂膜」：一张张平的面拼成):等距立方体轮廓、顶面涂实 = 「面是平的、一块一块」；和 object(只有轮廓的立方体 = 泛指物件)分工【CatsUp 层级窗每一行名字前的小图标（这个物件是硬表面体）；2026-10-30 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `kind-mesh` 👁待过目 | 种类·网格体(点连成边、边围成面，能雕能拉):一个三角形轮廓、三个角各一个实心圆顶点 = Blender 的网格数据图标，用惯 Blender 的人一眼认得【CatsUp 层级窗每一行名字前的小图标（这个物件是网格体）；2026-10-30 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `lock` | 锁:体 13x11+锁梁抬高(腿3.5),整体居中 |
| `make-unique` 👁待过目 | 做成唯一：左边一只线框小立方体（同一个定义），右边一只淡填小立方体带一个星号（抄出来的独一份）；和 duplicate-3d 分开【CatsUp 右键部件那一栏（层次编辑）的「做成唯一」（部件引擎工单第 7、10 刀）；Claude Opus 5.5 2026-12-06 画（无头浏览器渲过 22 / 96 px 亮暗底），未过目】 |
| `move-out-folder` | 移出文件夹(定 3 号):folder + 弧 R9.5 由内向外, 箭头方向按弧末端切线求得(80.8°) |
| `move-to-folder` | 移入文件夹(定 2 号):小 folder + 弧箭头, 箭头头部在 folder 内 · 尾巴在外 |
| `object` | 对象:等距 cube(Unity GameObject 式) |
| `replace-parent` 👁待过目 | 顶替父物体：左上一只实线淡填小块（升上来的那一个）+ 一根拐弯的树线连到右下一只虚线小框（原来的父亲，变成了孩子）；右边一根箭头从虚线框往上拐到左上那只 = 它升到了父亲的位置；虚线框 = 父亲，和 create-parent 同一种画法，分工：create-parent 是外面多一层，这一枚是两层换位置【CatsUp 右键部件「父子和原点」一栏的「顶替父物体」（顶替父物体工单第 1 刀）；Claude Opus 5.5 2026-12-17 画（无头浏览器渲过 24 / 96 px 亮暗底）】 |
| `separate-sibling` 👁待过目 | 分离成同级：左边一根树线带两个拐弯，各连一只实线淡填小块（上 = 正在编辑的这一个，下 = 分出来的新物体，两只同一缩进 = 同级）；上面那只的右边伸出一根箭头拐下来指到下面那只 = 从它身上分出来的；和 create-parent（装进去）、explode（拆掉）分工【CatsUp 右键「层次编辑」那一栏的「分离成同级」（选着的点、边、面做成和这一层同级的物体，Blender P）；Claude Fable 5.2 2026-12-07 画（无头浏览器渲过 22 / 96 px 亮暗底），未过目】 |
| `unlock` | 开锁:同 lock 体型+锁梁弹开 |
| `visibility-hide` | 隐藏:同 show 撑高版+斜杠(mask 留 gap) |
| `visibility-show` | 可见:撑高眼裂+瞳孔 r4.3(甲方实测原版太小) |

## common

| name | 说明 |
|------|------|
| `back` | 返回:左向整箭头(带杆;裸 chevron-left 曾因小尺寸渲染差被 sunset) |
| `check` | 勾 |
| `chevron-down` | 下移:竖线 + 底端 ∨ 箭头 |
| `chevron-left` 👁待过目 | ‹ 小尺寸优化裸 chevron:描边 2.4、臂短(14px chip 用)；库里带杆的 back 是另一语义【WeebPaint 参考窗多图时窗底翻页 chip；fable 自画未过目】 |
| `chevron-right` 👁待过目 | › chevron-left 的精确镜像【WeebPaint 参考窗翻页 chip；fable 自画未过目】 |
| `chevron-up` | 上移:竖线 + 顶端 ∧ 箭头 |
| `forward` 👁待过目 | 前进:back 的精确镜像(右向整箭头带杆;与 chevron-right 裸 chevron 分工)【WebXiaoHeiWu 侧栏页头「回退」右邻的「前进」钮（回退之后再回去）；2026-09-10 fable 自画未过目】 |
| `x` | 叉 |

## cloud

| name | 说明 |
|------|------|
| `cloud` | 云 |
| `cloud-conflict` | 云+感叹号(2.4 描边整体收在云内不破轮廓, 点半径=描边半宽; 与 cloud-pending 问号云成对但云为实线); WeebPaint gallery 同步徽章 conflict, 12px 用量 (甲方 20260825 拍板候选 5 号=大号收内) |
| `cloud-download` | 云+下载箭头:cloud-upload 的精确上下镜像(箭头绕 y=14 翻转); WeebPaint gallery 同步徽章 newer-on-cloud, 12px 用量 (甲方 20260825 拍板候选 1 号) |
| `cloud-pending` | 待判定:虚线云 + 云内问号(加粗 2.4, 遮罩描边留白与云脱开;问号下点的半径=描边半宽) |
| `cloud-synced` | 云+勾 |
| `cloud-unavailable` | — |
| `cloud-upload` | 云+上传箭头 (云形统一为 feather 的) |
| `download` | 下载 |
| `local-cache` | 本地缓存副本:database(=本地已缓存, 与 unload-local-cache 同形去掉删除线) |
| `refresh` | 刷新:顺时针 3/4 圆 + 箭头(从 12 点绕到 9 点, 箭头尖在右上) |
| `unload-local-cache` | 卸载本地副本:database(=本地) + 斜删除线(mask 留 gap)【非垃圾桶, 云端仍保留】 |
| `upload` | 上传 |

## viewport

| name | 说明 |
|------|------|
| `grid` | 网格:直角外框 1.2 与内网格线同宽(20260725 甲方定稿; 原 rx1.6 圆角粗框版退役), 内部 4x4 细网格 |
| `maximize-viewport` | 适配视口:四角向外的箭头(reset-transform=同形别名 id, 改动保持同几何) |
| `one-to-one` 👁待过目 | 1:1 像素:四角括号 + 中心一颗实心像素=「一图像素对一屏像素」(不写 1:1 文字)【WeebPaint 参考窗 ＋ 菜单「1:1 像素」项；fable 自画未过目】 |
| `picture-in-picture` | 画中画:大框(主画布) + 右下角内嵌小窗(参考小窗自己) |
| `pixel-grid` | 像素栅格(WeebPaint ☰「像素栅格(放大时)」): 淡细网格(4x4, sw0.55/opacity0.35, butt 端帽)+两枚内缩 0.35 的像素画——方块(2,1) + 右下角 L(1,3)-(3,3)-(3,2), 甲方读作生命游戏的 glider。⚠ L 是**合成单路径**画的(共享边相消), 不逐格 rect —— 逐格必出白缝(resample 8x8 版即因此 sunset)。20260821 甲方拍板 C 案入库; 落选: 5x5 像素空心圆 / 5x5 像素空心矩形(接近粗边框, 与 grid-border 抢语义) / 5x5 里 3x3 空心方 / 同案满格不内缩版 / 更早的 resample AA 圆盘叠网格两案(太糊)。与同族区分: grid=实线密 4x4 · grid-border=虚框+实十字 · snap-grid=实框+虚十字 · pixel-grid=淡网格+像素画 |
| `snap-element` 👁待过目 | 吸附到点 / 边 / 面(自由建模的吸附开关):一块开口朝上的 U 形磁铁(身子粗线 3)，两头各一块实心方磁极、和身子之间留一道缝 = Blender 的吸附开关就是磁铁，用惯 Blender 的人一眼认得；光标靠近就吸到点 > 边 > 面上(第一稿两条边从圆心伸出像钟表指针、第二稿端点 + 虚线圈像放大镜，都弃)；与 snap-grid(实框 + 虚十字 = 格点 / 整格吸附，硬表面那颗)分工：硬表面的推断永远开着、钮只管格点，自由建模默认什么都不吸、钮管吸不吸【CatsUp 自由建模右上角吸附锁钮(锁徽标由宿主另叠)；Claude Opus 5.5 2026-10-30 自画，cairosvg 渲过 96 / 24 px，未过目】 |
| `snap-grid` | 主栅格/对齐网格(WeebPaint ☰「主栅格(对齐网格)」): **实线**外框(1.7, 与 grid-border 同重)+**虚线**十字(1.2, dash 2.25/2.0)。三件并置可辨: grid=实线密 4x4 / grid-border=虚框+实十字 / snap-grid=实框+虚十字。20260821 甲方拍板候选1号入库(全虚线版、3x3 虚线版、细框 1.2 版落选); 原与像素栅格/主栅格尺寸三条菜单同挂 #grid, 本轮分家 |
| `view-settings` | 视口设置:视口框(圆角矩形,右下被挖掉一块) + 右下一个小齿轮(6 齿,和框之间遮罩留空隙) = 这个视口的设置(画风、模拟屏幕、单位都在里面)；与 settings(整个 app 的设置)、sliders(推子 = 调整 / 乐器设置)分工【CatsUp 右上角第一排最右「视图设置」钮（打开视图设置窗）；user 2026-12-14「现在这个比较误导」「我们这里面还有别的视口设置，比如单位」；Claude Opus 5.5 2026-12-14 画（无头浏览器渲过 20 / 24 / 48 px 浅底）；user 2026-12-14「视口框齿轮可以」】 |
| `xray` 👁待过目 | X 光(看得穿):等轴测线框方盒，看得见的边实线，被挡住的背面三条边虚线 = 透过面看见、点得到被挡住的点 / 边；与 visibility-show(眼睛 = 藏 / 显)分工【CatsUp 右上角视图挂件条、吸附锁钮旁边的「X 光」开关（Alt+Z）；2026-10-29 Claude Opus 5.5 自画未过目（cairosvg 渲过 96 / 24 px）】 |
| `zoom` 👁待过目 | 放大镜:左上圆镜片(r6) + 右下短柄(粗 2 圆帽)；与 maximize-viewport(四角取景框=缩放到全部)/ hand(平移)分工【CatsUp 右上角视图 gizmo 下的「缩放」拖柄（按住上下拖）；2026-10-21 fable 自画未过目】 |
| `zoom-fit` 👁待过目 | 缩放到合适:maximize-viewport 的四角取景框 + 正中一个小放大镜(镜片 r3.3 + 粗 2 短柄)；与 maximize-viewport(只有四角 = 适配视口)/ zoom(只有放大镜 = 缩放拖柄)分工【CatsUp 右上角视图 gizmo 下的取景框钮：点一下缩放到选区 / 这一层，点两下缩放到整个场景；user 2026-12-11「小按钮中间加一个放大镜，画一下」；Claude Opus 5.5 2026-12-11 画（无头浏览器渲过 20 / 28 / 56 px 亮暗底）】 |

## ui

| name | 说明 |
|------|------|
| `cursor-arrow` 👁待过目 | 光标·箭头(实心，热点 = 尖 5,2.5)：画布、钮、菜单上的普通光标【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-grabbing` 👁待过目 | 光标·按住的手(握拳，热点 ≈ 手心 13,15)：拖浮窗、拖陀螺时按下去；没按下用 hand【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-resize-ew` 👁待过目 | 光标·左右改大小(双头横箭头，热点 = 正中)【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-resize-nesw` 👁待过目 | 光标·右上左下改大小(双头斜箭头，热点 = 正中)【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-resize-ns` 👁待过目 | 光标·上下改大小(双头竖箭头，热点 = 正中)【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-resize-nwse` 👁待过目 | 光标·左上右下改大小(双头斜箭头，热点 = 正中)【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `cursor-text` 👁待过目 | 光标·文字竖线(I-beam，热点 = 正中)：输入框里【CatsUp 光标（只管鼠标）；user 2026-12-10「图标会画光标特供版本」「开特例」；热点在 CURSORS 表；Claude Opus 5.5 2026-12-10 画（无头浏览器渲过 27 / 54 px 亮暗底），未过目】 |
| `help` 👁待过目 | 帮助:圆 + 路径画的问号(不用 text)【WeebPaint ☰ 设置菜单「帮助」= in-app 说明书入口；fable 自画未过目】 |
| `key-shift` 👁待过目 | 上档键 ⇧:空心上箭头(屋顶形箭头+方柄,一笔闭合)；大写锁定态由 app 侧 CSS 填实【WebXiaoHeiWu app 内软键盘字母层左下「上档」键帽；2026-09-29 fable 自画未过目】 |
| `keyboard` | 键盘:圆点加大收紧+空格上移不压框(与 shortcut 不同语义) |
| `menu` | 汉堡菜单:三条等长横线(y=7/12/17) |
| `more` | 溢出菜单:横向三点(原 ⋯ 字符跨平台字形不一) |
| `settings` 👁待过目 | 设置:齿轮=内圆+外圆+8 根短齿(圆帽)；家族里 sliders 是「调整」别撞【WebXiaoHeiWu 抽屉底栏「设置」入口；fable 自画未过目】 |
| `wrench` | 扳手:斜置组合扳手轮廓(feather:wrench 衍生), 20260724 候选 1 号入库 |
