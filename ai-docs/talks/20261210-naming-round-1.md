# 用语整改：讨论和决定（一场一节，接着往下记）

> created 2026-12-10 by Claude Opus 5.5。as-of 2026-12-10（主仓 f70b83e9 之后）。
> 范围（user 开场）：「catsup 用语整改轮…这个session只管取名，不管backward compatibility，最后是填定下来的建议表，就是建议改成替换，然后不同颜色放建议和人类定的，以及tentative一共三档」。
> 结果落在 `ai-docs/golden/用语规范/`：`terminology.tsv` 的 verdict 一栏分三档（user定 / tentative / AI 建议：建议改、拿不准、保留），`guidance.txt` 加了五条「定」，`terminology.svg` 重画。**只定名字，代码一个字没改。**
> 带引号的是 user 原话（语音转写，错字照原样）；没带引号的是 AI 的说法。

## 第一场（12-10）：定了的（按话题）

### 1. 别的文件里的 asset：`import_replicas`、`import_origins`
- user：「import叫import的话，origin不应该叫library，因为这相当于你import的from是"工业品出口国"而不是"国家和地区"。而且我一直不喜欢library这个范式。」「origin就叫origin对吧」
- AI 查到：`imports/` 里装的是 replica（只读代理，词典第 7 条）+ 入关记录 `import.json`；`origins/` 是一份别的文件的地址。origin 是 user 11 月定的名（总账 1.260）。
- AI 提 `replicas` / `linked_assets` / `imported_assets`。user：「linked asset不对，我们的范式就是replica+import册子」「replica体现不出foreign. 叫import replica, import origin?」「imported asset replica最好…但是是不是太长了」
- AI 科普：`import_` 是名词作定语（import license），`imported_` 是过去分词（配不上 origins：来源没有被导入），`importation` 是报关文书的词；asset 不用写（workpiece 里都是 asset）。
- **定**：`import_replicas`、`import_origins`，`import.json` 不改。user：「好，所以本体就是replica对吧，可以」。

### 2. 撞词：跨命名空间不用避
- AI 先提 `origins` 和 `part.setOrigin`（几何原点）撞词。user：「part.setOrigin 这两个origin显然没关系，不用太担心撞词，为什么要避免撞词。」
- AI 认错：Fable 的指导意见「一个词只有一个意思」太严。**定**：同一个命名空间里一个词一个意思，跨命名空间、意思不相干的撞词不用避。

### 3. parts → instances，展开的那一次 → occurrence（tentative）
- user：「parts好还是instance occurnace好」
- AI 考古：user 11-26 把 instance 定给了展开出来的那一层（「instance是内存里的物化的东西」→ instanced object，词典第 138 行），part 是定义里的一项（第 101 行）。所以 parts → instances 会和 instanced object 撞。CAD 正好分这两层：装配定义里的一项 = instance，从根沿一条路展开的那一次 = occurrence，地址 = occurrence path。
- user：「这个是伪命题，用children自然代表用parent。我是觉得我元婴那个月过度设计，太中二了」（回 AI 说 children 会请回 parent）；「但是游戏引擎里面我还是希望叫instance，还是其实那时候就叫entity了…occurence其实是一个比较窄的词，只是指经过这个机制来的身份。反正先这么定」
- AI 说 children 放错了层（别家的 children 是展开后场景树里的父子），程序员对 instance 的 OOP 联想在三维这一行是少数（SketchUp ComponentInstance、USD、Blender 的 instance 都存在文件里）。
- **tentative**（「反正先这么定」）：定义里的一项 = `instances`，展开的那一次 = occurrence，路 = occurrence path。界面上的中文叫法另定。跟着走的一串（前缀 `part.`、`document.part.*`、部件引擎、owner）标成 tentative（表 E31、E32、H17）。

### 4. `smooth_default` → `default_smooth_mode`
- user：「smooth default缺了上下文完全读不懂…它是做什么的」
- AI 查到：`{ mode: hard | smooth | angle, angle }`，没手动标的边照什么着色（Blender Auto Smooth、SketchUp 柔化角度）。
- user：「default_smooth_mode可以,叫default还是auto」。AI：default，三种 mode 里只有 angle 是自动的。**定**。

### 5. `image_mapping`：考古
- user：「image_mapping应该是我钦点的吧，考古」。查到 user 12-09「image_mapping 好」（数据契约第 66 行）。**定**，Fable 的 texture_slots 作废。

### 6. `pixel_format` → `color_settings`
- AI 查到：装的是 data、colorspace、alpha_mode（像素怎么解读），不是位深和通道排布；data 和 colorspace 重叠（Blender 的 Non-Color 是一种色彩空间）；alpha 方式不属于色彩空间（Blender 分两格）。
- user：「colorspace_settings 还是color setting?嗯应该是colorspace」→ 看了 alpha 那一条之后：「color_settings 可以，虽然我觉得alpha也可以算colorspace。」**定**，去掉 data。

### 7. 三个官方词：unlisted、unknown、unsupported_version；carried → unknown_fields
- user：「unlisted可以，unknown应该也是一个关键词，这两个有区别的」「carried叫做unknown fields」
- AI 查到：unlisted = 没有定义的 property（正常的自定义数据）；unknown = 读不懂的（声明里不认识的键、列种类、几何类型）；notRead = 有定义但版本不对拒读，是第三样。Fable 表里「三个名字并成一个」是错的。
- user：「有定义但版本不对、拒读 叫illegal? 或者更精确一点，就是________-version?」→ AI 提 unsupported_version（数据本身合法，不是 illegal）→ user：「unsupported_version 非常正」。**定**。

### 8. `width` → `tuple_size`
- user：「width也是一个非常糟糕的名字，n_components?numpy之类的一般会怎么说」
- AI pushback components（Maya 的 component = 点边面；connected components）。user：「tuple_size好」。**定**。

### 9. 继承那一组：attribute inheritance policy；rule / policy 的界定
- user：「inherit只要界定清楚其实可以，比如叫attribute_inheritance_rule. 但是如果attribute_interpolation_rule 这个更窄的界定是准确的话，用更窄的。propagation太generic了」
- AI：interpolation 只是四种情况之一，不准确。user：「attribute-inheritance-rule可以，说起来rule 和policy的区别是什么，我们最好全部统一一下」
- AI 界定：rule = 必须成立的条件，不成立就拒；policy = 一套机制在几种做法里选哪一种。继承那一组是 policy。user：「可以，我就是希望你帮我科普英语，那么那几个就用policy，我语感也是policy」。**定**。键名没逐字定（候选 `inheritance`）。

### 10. domain、element、index；vert → point；rows → indices
- user：「vert改成point合理…point corner edge face」「rows是什么，为什么它会是indice，如果这个的语义就是indices的话那么这确实是一个恶性命名灾难」
- AI 查到：rows 就是 element 在 domain 里的 index；根子是元婴存法的表、行、列漏到了 API 上。user：「row改indices」。**定**。
- user：「能不能都统一用domain…domain是什么？好好界定一下」。AI 给定义，user：「domain = 一份几何里同一类元素的集合…可以」「element = domain 里的一个，用 index 指。 对」「然后domain的名字好好理一下」。
- AI：英语里没有 element domain 的固定说法；Blender 全称 attribute domain。**定**：代码里叫 `domain`，文档缺上下文写 attribute domain（user：「同意」）。
- brep：user「point edge face loop plane corner。curve比较难理解…如果以后加入样条线对象的话，它才是真正的curve」。AI 查到勘探报告里的「曲线」是一串有序的边（SketchUp 的 Curve）。user：「edge_chain 和我想的最naive的一样，可以」「plane算不算domain还是看到时候brep的施工决策，保留这个可能性」。**tentative**：point、edge、face、loop、edge_chain；corner、plane 待 brep 施工。
- user：「uv vs texture coordinate? 其实我比较倾向于uv」。**定**：统一写 uv。

### 11. attribute 名：不写 domain；状态用形容词，动作用动词
- user：「hide_poly还是hide_face? blender的不一致我们不应该学，系统性的普查一下」
- AI：一个 attribute 由 domain + 名字一起认（select 住三个 domain 是先例），后缀多余。user：「attribute 名不写 domain 这个是什么意思？？？attribute不就是point edge吗」→ AI 解释 attribute 是挂在 domain 上的数据，Blender 要后缀是因为它的名字跨 domain 不许重名 → user：「非常好，不过这样command方便吗」「我还是需要知道问什么hide_face vs hide_poly需要纠结，你之前在纠结什么？我不生气，我需要搞清楚」。
- AI：纠结的是「照抄 Blender 原名好对上」和「自己的 domain 词」两条打架；`.hide_poly` 是 Blender MPoly 时代的遗留。命令层本来就用短名字（`mark: hide`），合一之后翻译表能拿掉。
- user：「hide合一」「seam当然应该叫uv_seam」「hide_*可以，但是如果只是一个单独的hide叫hidden?好好想一下blender和unity」「照抄 Blender 的原名，但是blender的历史遗留问题不要照抄，这个原则要」。
- AI 查 Blender（C 的 BM_ELEM_SELECT / BM_ELEM_HIDDEN、Python 的 .select / .hide、物体的 hide_viewport）和 Unity（SceneVisibilityManager.Hide / IsHidden、activeSelf）：动词做动作，形容词或分词做状态。user：「规律很清楚：动词做动作，形容词或分词做状态。按照这个来，不学blender历史遗留」。
- **定**：`selected`、`hidden`（住 edge、face）、`sharp`、`uv_seam`；property 的 `hidden` 和 attribute 是同一个词。

## 写进 guidance.txt 的「定」
1. 同一个命名空间里一个词一个意思；跨命名空间撞词不用避。
2. 照抄 Blender 的原名，Blender 的历史遗留不抄。
3. 动词做动作，形容词或分词做状态。
4. attribute 名不写 domain。
5. rule / policy 的界定。
6. domain / element 的定义；代码 `domain`，文档缺上下文写 attribute domain。
7. 统一写 uv。

## 第一场末尾：AI 照上面的原则重看了表里没谈的那些行（全是 AI 建议，没定）
user：「关键是用这个原则把下半场也更新一下」（user 12-11：不分上下半场，要分很多场）。表里带「（12-10 下半场照新原则重看）」的行：
- 一个概念一个名字：`part.setPlacement` → `part.setTransform`，placement、摆放退役（E13、H09）。
- 不缩写、不写单位：`xform` → `matrix`、`orient` → `orientation`、`sizePx` → `pixelScale`（E17、F04、G16）。
- 表、行、列只在元婴存法内部：`uv.layout` 的 `column` → `uvMap`；命令说明里的 Row、tables 改成 index、domain（E23、E29、H02）。
- domain 当参数名：`selectRandom` 等的 `kind` → `domain`（E28）。
- 「带着的」不能并成一个词，照是 unlisted、unknown、unsupported_version 哪一种说（H06）。
- 跟着 instance 走的一串：前缀、引擎、参数（E31、E32、H10、H17）。
- `deleteNotReadProperties` → `deleteUnsupportedVersionProperties`（E05）。

没动的：画风的键（G 组）、配置组（F 组）、中文说法（H 组大部分）、大小写两种写法（snake_case / camelCase）——原则对它们没给新答案，照第一版的建议留着等下半场。

## 第二场（12-10 晚到 12-11）

### 12. `pp` → `extrude`；推拉 = extrude 的一种模式
- user：「pushpull: pp这个名字太搞笑了。不过pushpull还是extrude是一个送命题，就是brep和mesh里面的同一个生态位，但是实质不同的东西，需要同名吗。英语里面exturde是不是不包括pull或者挖洞？但是blender里面就是啊。以及我快捷键是想统一的」「但是万一未来有一个比fable还厉害的ai帮我实现brep和mesh变成同一个编辑模式的梦想了，怎么办」
- AI 查到：`pp` 是两个模式共用的一把工具类型（同一个位置、同一个键），硬表面里推拉、自由建模里调 `mesh.extrude*`；配置组里两边的字段混着。英语：extrude 本义往外挤，但 CAD 的 Extrude 包括切（Fusion 的 Cut、Onshape 的 Remove、SolidWorks 的 Extruded Cut）；Push/Pull 是 SketchUp 的工具名。实质不同：推拉把模型当实心（推穿挖洞、共面合并），mesh 挤出是复制加连侧面。AI 提命令分开叫（mesh.extrude / pushPull），工具位和键合一。
- user：「能不能统一叫extrude，不用pushpull，反正大家都认识我是山寨」「然后其实反而是那个做梦的场景反而能解决这个问题：如果真的有那种好事，就是两个exturde有区别，是不同的exturde模式，加一个界定，就像blender的extrude manifold那样」「所以extrude定，不要有pushpull」
- **定**：工具位、配置组叫 `extrude`，不留 pushPull。推拉那种行为 = extrude 的一种模式，名字带限定词（Blender 3.0 的 Extrude Manifold 做的就是这件事：往里挤时合并、溶解相邻的面）；候选 `extrudeManifold`，tentative。按行为起名、不按几何类型。

### 13. 推拉的配置、new_starting_face
- user：「配置肯定得分开，你觉得怎么区分？」→ AI 先提按行为分（extrude / extrudeManifold）。user：「或者就叫extrude manifold，但是我觉得数学意义上sketchup的pp也不是extrude maifold啊」。
- AI：manifold 说的是结果保证是 2-流形，SketchUp 不保证；推穿挖洞、共面合并是 SketchUp 对所有几何的清理。推拉和普通挤出只差「旁边顺着方向的面拉长、不长新侧面」，SketchUp 的 Ctrl（create new starting face）就是这个开关。
- user：「或者用extrude_freeform和extrude_hardSurface？但是命令都用extrude对吧」「extrudeFreeform、extrudeHardSurface 好，这样以后只有有歧义的才这么分」「表里的候选 extrudeManifold 撤」。
- **定**：命令都叫 extrude，推拉 = extrude 加开关 `new_starting_face`；配置组按编辑模式分 `extrude_freeform`、`extrude_hard_surface`（后来定 snake_case）；只有会混淆的才加限定词分组。

### 14. 第二批：命令名和参数
- 定：`delete_unsupported_version_properties`；`set_geometry_metadata` / `delete_geometry_metadata`（user：「note确实是常用词（不好的意思）」；它写的是 safetensors 头里的 __metadata__）；`revert_property_override`；`loop_cut`；`make_edge_face`（user：「如果blender也用这么akward的话」）；`collapse` 先定过、后面改谈一个 merge（下面）；`part.set_transform`；`matrix`；`active_path`（user：「之前是出过事故你说的layer我以为是layer系统的layer」）；`join`（user：「你说了一大堆我其实没听懂差别在哪里」→ AI：没有实质差别）；`uv_map`、`texel_density`；`select_around`、`select_linked` 保留；`scale_axes_rotation`（user 提 scaleAxisOrientation / scalePrincipleAxes；AI：是 principal，值是一个旋转）。
- 量 / 增量：user「unity不都是transform.position吗…不过图形学真的在用translation吗」→ AI：Unity 也是 position 是状态、Translate() 是增量；glTF、USD 用 translation。user：「对，量是position，增量是translation」「property 我说过了我偏好position」。offset：user「按这个来，不考虑是不是矢量标量…translation = 自由方向的位移，offset = 沿已知方向（法线、边）走多远」。
- `meters`：AI 查出 movePoints 存的是目标位置，第一版的 offsets 不对，建议 positions（user 没表态）。
- merge：user「对，关键就是一个merge带不同的方式还是不同的merge. 为什么不是一个uber merge，而是bydistance分出来」→ AI：Blender 的 M 菜单就是一个大 merge，两条独立的轴（哪些点并、并到哪），建议一个 `mesh.merge`；**tentative**。weld 并进 merge：**定**。
- 原则：「同一个生态位、行为略不同时，用最知名的名字」三条（user 第 3 条加了「或者有歧义，有不同版本的」）**定**；Blender 旧名不做代理、报错指路 **定**（user：「不做」「可以」）；Unity 的坏命名历史遗留也不学 **定**。
- 大小写：user「我建议是可能命令的函数用camel case，但是名字，数据，以后的脚本，都是snake case；但是脚本可能就是js啊。帮我纠结一下」→ AI：看名字会不会过边界（键位表存命令名、修改器参数原样进文件），过边界的一律 snake_case。user：「好，这么做，做彻底，这个代价不疼，疼的是改数据契约，但是我们今天都不考虑」。**定**。
- partial 的 meta：AI 读成「把程序里绑死的东西拆成写在文件里的参数」= Parameterize Function / defunctionalization；起名上「通用名 + 限定词」说明绑了什么。只是交流，没定规矩。

### 15. 指东西的参数、name、inset
- user：「column其实是which column的语义对吧，能不能普查一下，所有的which xxx都应该有个id之类的」→ AI 普查 610 个参数：同一个角色叫法不一（被操作的 asset 叫 guid / asset / owner；新铸的 GUID 有七种叫法；dest 一个名字两种指法）。
- 定：被操作的 asset 按角色叫 `asset`、部件命令里 `owner`（**tentative**，user：「先试行，我怎么看diff」→ 改名预览 `golden/用语规范/param-renames.tsv`）；新铸的加 `new_` 前缀（**定**）。
- user：「我们系统里面是用int还是string来指的？如果是string或者guid为什么不用_name或者_guid…asset的name? property的name? attribute的name? 抓到一个大象！」→ AI：指东西四种 guid、name、index、path；name 有身份的键和给人看的标签两个意思。user：「指东西的四种叫 guid、name、index、path；name 专指当身份用的键。 可以」；AI 提 USD 的 display_name，user：「name 和displayname，我有点不建议，容易误导新手小白程序员，我们真的需要display_name吗」→ AI 同意不要。**定**：不加 display_name；asset 的 name 是标签、可重名，身份是 GUID。
- 后缀：AI 查 glTF（node.mesh 不加）、USD、Blender（int 常加 _index、名字多半不加）、ORM（_id 是为了和对象本身区分），建议按角色起名不加后缀、两种指法才加。**user 没定**。
- inset：user「快捷键是I对吧，那么叫inset…inset还是insert?…不过我们还是会往外啊，也许反而都叫offset更好？…也许不应该让名字跟着快捷键跑，这么说是不是两个extrude也都叫pushpull好？…以后sketchup的那个多面插件的pushpull又应该叫extrude?」→ AI：是 inset 不是 insert；名字取最知名的、和 Blender 的键同源，不是追快捷键；多面推拉插件就是普通的 extrude，支持 extrude 的决定；往外是 outset 选项。user：「好， 那么inset extrude好了」。**定**。

## 第二场结束时的样子（2026-12-11）
表：142 条，user 定的 57、tentative 8，其余是 AI 建议。命令和参数的改名预览 742 行，由 `param-renames.gen.py` 从 `api/commands.md` 生成。都只是名字，代码没改；真改名另起施工，改数据契约那部分今天不考虑（user）。

## 第三场（12-11）

- 批：parts 改 instances（后来又不定了，见最后一条）；brep 的 domain point、edge、face、loop、edge_chain（plane、corner 等施工）；occurrence、occurrence path；一个 `mesh.merge`；`new_positions`。
- `new_X`：user「newPositions，看一下有没有类似的，也一起改」→ AI 定义 new_X = 命令做完之后的 X（新铸的 GUID 也是），扫出 `new_owner`、`new_name`；`set_*` 不加。user「同意」。**定**。
- 可以：atlas、texel、uv；`mark` 取值和 attribute 同名（「都同名统一」）；`domain`；说明里 index、domain、element indices；`asset`、`owner`；两种指法加后缀；ambient_occlusion、bloom、bezel（「随便吧，可以」）；make local；`pixel_size`（Blender 的 Pixel Size；user 问「pixelScale这个是标准说法吗」）。
- 后缀：user「uv_map attribute property properties 这个_name的议论以及其他类似的情况我刚才好像没看到你的讨论，抱歉」「后缀的关键是你要填的指法的类型是什么，是hint你类型」→ AI：提示放在「每类东西只有一种指法」那张表里，不放在每个参数名上。user「先按你的指导意见来吧。反正有api，要不你再think critically一轮」→ 过了一轮，查出 `document.part.add` 的参数装整条记录、别处同名参数装 GUID，建议叫 `item`（user：「没听懂」→ AI 解释了；没定）。
- orientation：AI 先提 transform_orientation；user「但是前面是transform吗，blender是因为大家合租一个，但是我们这里分语境」「orientation 行」。**定**。配置字段不重复组名：**定**（Blender 加前缀是因为 ToolSettings 扁平，Unity 不加）。
- 光照：user「灯光叫camera这个太屎山了吧哈哈，headlight是专业的说法吗？」→ 是（X3D、VTK）。**定** headlight。user「toon 这个是一个config的名字还是一个概念?」→ 是光照 kind 的一个取值；AI 先提 cel，user「cel还是原神，不接受，你觉得retro的显示叫什么」「等等，这个说的不是屏幕的属性，是光照的属性」「那么我们想一下naive的分阶和全量原神，图形学里面有区分吗」→ AI：朴素的叫 hard / quantized shading，原神那一套叫 anime-style rendering，cel / toon 两边都指。user「quantized 用这个说法」。**定**：`quantized`，参数 `bands` 保留，中文分阶光照。
- 色阶：user「卡通着色不行…色阶化和卡通着色是两个不同的概念…色阶其实最好的词是palette」「我坚持palette，因为我们的语境是retro! 所以palette是一个enum而不是int,如果这个是int的话可以叫levels」→ 查代码：palette 是一组颜色，levels 是整数几档，已经是这样；中文色板、档数。代码注释里把分阶光照写成「色阶」，施工时改。
- full：user「我们不用pbr，我们的standard shader不是pbr…我们不承诺物理准确，我们是游戏引擎的做法，不是守能量的光线追踪」→ `standard`，user「standard可以」。**定**。
- 表面的键：user「如果是shader的键，可以对齐，我批，但是我们自己的数据模型是贴图是color的语义之类的而不是diffuse…考古」→ 考古到 user 10-27「不要给你PBR slots，而是给你语义」。**定**：颜色那一格叫 `color`，数值参数对齐 Blender 4 Principled（metallic、roughness、coat、coat_roughness、specular）。
- 中文说法那一组：user「中文说法那一列好像有问题…这里应该不是golden，而是历史遗留问题的整理panel」→ AI：官方词直接写英文是有意的，H26 的卡通着色写错了。user「那么可以，然后英文列表里面有一些也有中文名字和昵称对吧。不用全」。要不要搬出 golden 没定。
- parts / instances：user「instance, document.instance., instance引擎 这么说反而觉得怪怪的……」→ AI 提 assembly，user「assembly更误导和难受了，我有点想回滚回parts，帮我好好想一下」→ AI 建议数据用 instances、系统中文留「部件引擎」。user「关键是instances还是和实例的概念根深蒂固，而不是蓝图」「你写一个handoff我发给fable求助」。**没定**，交接 = `20261211-handoff-naming-instance-list.md`。
- **结案（12-11，Fable 的会话）**：part 回滚保留，界面上单说的「组件」= definition；instances 撤掉。回执 = `20261211-receipt-naming-instance-list.md`。`document.part.add` 装整条记录的参数：user「entry是不是更窄一点」→ AI：entry = 登记在某张表里、带几栏的一条，item 太泛；user「那么用entry」。**定**。表和改名预览跟着回执改了；指导意见里举例的 instance（指法表、new_instances）等 user 看一眼再改（回执的要求）。
- 指导意见里六条「议」：user「这几个建议是什么意思」→ AI 逐条讲；user「第 1、3、4、5、6 条升成「定」；第 2 条…删掉。可以」。指导意见现在全是「定」。
- published：user「出门的意思也定一下」「过边界和出门有没有更正式化的词」→ AI：Fowler 的 published interface。user「对，published，而且persisted要额外关注，API相对好一点」。**定**：published，分 persisted（文件）和 API（命令和参数）。
- 线的那一格：AI 先提 lineArt，user「为什么我觉得sketchup里面sketch更常用…画建筑的时候有时候线头是要出头的」→ AI：SketchUp 的 Sketchy Edges 是手绘风格，这一格是 Edges；查代码它画的就是模型的 edge（soft 的只在轮廓上画），不是 feature lines。user「edge_style 就叫edge style，现在可以结案了吧」。**定**：`edge_style`（null = 不画，一组设置 = 画；出头 extension 等以后照 SketchUp 取名）。
- **结案（12-11）**：命令、参数、数据里的名字都定了；剩中文说法那一组（14 条，不属于 golden，要不要搬走没定）和 42 条 AI 建议保留、没逐条审的。指导意见里两条规矩举例还写着 instance（指法表、new_instances），回执要求先给 user 看，等 user 一句话改成 part、new_parts。
