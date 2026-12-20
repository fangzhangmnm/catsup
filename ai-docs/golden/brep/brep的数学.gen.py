# 生成 ai-docs/golden/brep/brep的数学.svg（给人看的图）和 brep的数学.md（给 agent 查的文字版：定义 + 推论和注释）。
# 两样从这一个脚本里的同一份内容生成，所以天然对齐。改内容改这个脚本，再跑 python3 本文件。不手改 svg 和 md。
# created 2026-12-18 by Claude Fable 5.2（BRep 工单 ai-docs/20261218-brep-workorder.md 第 1 刀；家族根开的会话，和 user 谈了九轮之后落盘）。
# user 2026-12-18 给这一页的三条元要求（原话在下面 META 里）：不当权威；和专门讲 brep 数学的 golden 图对齐、子话题单开文件夹；定义可以在第 2 刀接着进化。
# 标记：【判断】= Claude Fable 5.2 照依据推的，user 没说过；【待核】= 等 BRep 工单第 2 刀读老内核的函数体。
# 依据（读过的）：老内核立宪页 20260902-kernel-constitution.md、src/kernel/ 的 self-check / facefind / planes / face-sides / planarize / tau-flatten / exact/lattice、
#   20261024-exact-geometry-design.md、20261024-d11-tau-band-study.md、20261114-inner-loops-roundtrip-research.md、20261023-curves-and-surfaces-design.md、
#   talks/20261030-double-sided.md、20261104-identity-foundation-plan.md 第 2.9 / 9.2 节、20260902-su-doubleface-research.md、golden/用语规范.md（D20、D10）。
#   没读：journals/（纯人类区，几何 spec 的本体在那里；五条公理照的是立宪页）、老内核其余的函数体（第 2 刀读）。
# edited 2026-12-19 by Claude Fable 5.2（BRep 工单第 2 刀的回写；依据 = ai-docs/20261218-brep-old-kernel-evaluation.md，尤其第九节）：
#   D3 第 2 条用强的写法、第 5 条成了推论、第 9 条删掉；平面是面上的一个值；D4 加 r ≥ 2τ；D6 加面出生、并面时取哪个平面；D5 写明内核不拍平；N15–N19。
#   user 2026-12-19：三条试行（强写法、平面是面上的值、r ≥ 2τ），两条定了（并面时不重新优化、内核不拍平）。原话在 META 和各条里。
# edited 2026-12-20 by Claude Fable 5.2（BRep 工单第 3 刀的回写；依据 = ai-docs/20261220-planar-brep-data-contract.md）：
#   名字改成 planar-brep；D4、D5 的几个数跟着代码走、不进文件；D2「共面」写明读法；D7「不算数的」加平面由哪三个位置写出；D8、N13、N14 跟着改；N20。
#   文件夹和文件名没改（还叫 brep），正文里的 brep 指的都是 planar-brep。
import html, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = "brep的数学"
AS_OF = "2026-12-20"

# ───────────────────────── 内容（图和文字版共用） ─────────────────────────

TITLE = "三维 · planar-brep 的数学（硬表面的定义）"
WHAT = "硬表面是什么：数据、不变量、容差、面的两侧。只写应然。怎么存 = 数据契约 ai-docs/20261220-planar-brep-data-contract.md（BRep 工单第 3 刀）；引擎怎么做 = 第 7 刀。"
LEGEND = "带引号的是 user 的原话；【判断】= Claude Fable 5.2 照依据推的，user 没说过；【试行】= user 2026-12-19 说先试、发现有坑再从头来的（每一条现在是哪一档、什么时候回头见文字版 N18）。"

META = [
    ("不当权威", "user 2026-12-18：「不要当权威，有错就说，勇于批判权威。尤其是brep早期开发阶段」。发现这一页错了，或者和代码、和更好的做法对不上，就说出来，改这一页。"),
    ("图和文字对齐", "user 2026-12-18：「和一个专门讲brep数学的golden svg对齐（专门开一个文件夹放这种子话题）」。这一页的图（.svg）和文字版（.md）由同一个脚本从同一份内容生成。"),
    ("不是冻住的", "user 2026-12-18：「定义也可以第二刀再慢慢进化，而不是一开始做完美frozen」。BRep 工单第 2 刀起，每核出一处和这一页不一样的，回写这一页。"),
    ("名字", "user 2026-12-20：「planar-brep同意」。这种几何类型叫 planar-brep，文件里写 planar_brep；BRep 这个词让给以后工业那一级（带曲面的）。这一页里写 brep 的地方指的都是 planar-brep；文件夹和文件名没改。"),
    ("试行的三条", "user 2026-12-19：「我们先 tentative 的试，等到时候发现有坑之后再从头再来。勇敢，要勇敢。」「我确实是想要数学性质更好更简单，这个大方向是没错的，我们也试试看。」三条 = D3 第 2 条用强的写法；平面是面上的一个值、平面之间不立不变量；r 不小于 2τ。"),
]

D1 = "硬表面（几何类型 planar_brep）是三维空间里的一组点、线段和平面上的区域，满足 D3。没有体：封不封闭不是数据。"

D2 = [
    ("坐标", "定义自己的直角坐标，右手系，单位米。这一页说的是量；数据契约存的是这个量除以 Q 得到的整数（格数），两处是同一个东西的两种写法。"),
    ("点", "空间里的一个点。"),
    ("边", "两个不同的点之间的线段，含两个端点。"),
    ("关联、相邻", "点是边的端点，叫这个点和这条边关联；两条边有公共端点，叫这两条边相邻。"),
    ("距离", "两个元素各取一点，这两点的距离的最小值。边取整条线段，含两个端点。"),
    ("平面", "每张面带着一个平面，不分正负。平面是面上的一个值，不是另外一张表里的东西，没有自己的身份。【试行】user 2026-12-19：「我也喜欢平面不是特殊的几何体」。"),
    ("共面", "两张面共面，当且仅当带着的平面的值相等：两张面带着的值定出的是同一张平面（精确判定）。同一张平面可以有不同的写法（数据契约里是三个位置），写法不同不算不相等。这是等价关系。面出生、被切开、两张并成一张时带哪个值，是 operator 的约定（D6）。"),
    ("P 上的点和边", "到 P 的距离不超过 τ 的点；两个端点都在 P 上的边。"),
    ("P 上的骨架", "P 上的边正交投影到 P，再反复去掉有一个端点只被一条边用到的边，剩下的那些。"),
    ("区域", "从 P 里去掉骨架之后，剩下的部分的一个有界的连通分支。"),
    ("面", "它带着的平面 P 和 P 上的一块区域 R。没有厚度，没有朝向。"),
    ("面的 loop", "R 的边界落在骨架上的部分的一个连通分支，写成首尾相接的一圈带方向的边。挨着 R 外面无界那一块的是外 loop，其余每个是一个洞。"),
    ("面的一侧", "P 把空间分成两个开的半空间。面的一侧 = 这张面和其中一个半空间配成的一对。每张面恰好两侧；两侧对称，没有哪一侧叫正面。等价的两种说法（右手定则对应）：P 的两个单位法向之一；沿外 loop 走的两个方向之一。【判断】"),
    ("同侧", "共面的两张面，对着同一个半空间的两个侧。"),
    ("相邻的侧", "在一条边的内部取一点，取一个足够小的球，去掉挂在这条边上的所有面，剩下几个楔形。挨着同一个楔形的两个侧，叫隔着这条边相邻。边只挂一张面时，这张面的两侧互相相邻。【判断】"),
    ("侧上的值", "「背面」、材质这一类，是全体的侧这个集合上的函数。现在没有；归 BRep 工单第 14 刀。"),
    ("edge_chain", "一串有先后的边，相邻两条有公共端点；首尾相接叫闭合。种类 circle、arc、polyline；circle 和 arc 带参数（圆心、半径、法向、起始方向、段数；arc 另有起止）。一条边至多属于一个 edge_chain。"),
    ("标记", "边上 smooth、hidden、auxiliary，面上 hidden，意思和 mesh 的同名 attribute 相同。硬边：方向是和 mesh 对齐（手标、没标 = 自动），除非 BRep 工单第 4 刀发现拦着的东西（user 2026-12-20：「不拦就按照和mesh对齐。或者按照考古」；N11）。"),
]

D3_HEAD = "每条命令做完都成立；范围是同一份 brep。"
D3 = [
    "每个点的每个坐标是 Q 的整数倍，大小不超过 L。",
    "任意两个不同的元素（点或边）：关联或者相邻的，只在公共的点上相遇；其余的，距离大于 r。分开说是三条：点和点；点和不以它为端点的边；没有公共端点的两条边。【试行】比老内核强（N17）。",
    "每个点至少和一条边关联。",
    "任意两个点之间至多一条边。",
    "（推论，不单独守）对每张面的平面 P：P 上的点和边正交投影到 P 之后，只在公共的点上相遇。由第 2 条和 r ≥ 2τ（D4）推出，证明在 N15。",
    "面的 loop 上的每条边都是 P 上的边。（面是平的；τ 的规程见 D5。）",
    "面的 R 恰好是一块区域。",
    "没有两张面的 loop 完全相同。",
]

D4_HEAD = "这几个数只在这一节定义，在代码里只有一处、作为一组一起调（user 2026-12-19：「我建议容差还是一个能单独调的整体的东西，是跟着代码走的」）；总的容差表（ai-docs/20261216-render-correctness-and-precision.md 第五节）引用这一节。"
D4_ROWS = [
    ("Q", "没定（原来 1 µm）", "坐标的格", "老内核立宪页"),
    ("r", "没定（原来 3 µm）", "点和点、点和边、边和边多近算碰上", "user 2026-10-24：「3um可以，确实要比最小精度要大一点」"),
    ("τ", "没定（原来 10 µm）", "点到平面多近算在平面上（规程见 D5）", "user 2026-10-24：「10um够就10um，这个比较符合我的心理预期」"),
    ("L", "2⁵³ 格", "坐标的范围：双精度能精确表示的整数", "【判断】出界的行为、数用什么表示归 BRep 工单第 13 刀"),
]
D4_NOTES = [
    "三个数之间：τ 至少是 Q 的 6 倍（D5 的下限）；r 不小于 2τ【试行】。原来的 3 µm、10 µm 不满足，三个数要一起重定，归 BRep 工单第 13 刀。候选（Q、τ、r）：1、10、20 µm；0.25、1.5、3 µm；0.5、5、10 µm。",
    "r 不小于 2τ 的用处：同在一张平面上的两个元素，投影相交就说明它们在三维里相距不超过 2τ，也就不超过 r；所以守住 D3 第 2 条，投影自动互不相碰，不用另守一遍（N15）。老内核 r 小于 2τ，为此多做一整遍平面里的并点切边。",
    "管「碰上」的尺只有 r 一把。老内核另有半格的一把（同一格），不再用：同一格是 r 以内的特例。",
    "这几个数跟着代码走，不是每份几何各存一份，r 和 τ 不进文件；Q 在文件里看得见（点的位置那一列的单位）。调这组数时升这种几何类型的号。它们不改变文件里任何一个数的意思：光凭文件画得出同样的形状。所有的几何用同一组数，几何在定义之间抄来抄去不用重新落格。",
    "引擎里别的门槛，要么从这几个数推出来，要么登记进这一节，写明管什么、最坏偏多少。清点做完了（BRep 工单第 2 刀，评估页第五节第 1 项）：老内核里带名字的十来个、行内的四十来处。去留：从 Q、r、τ 推出来的余量（2τ、3τ 这一类）到用的那一刀登记进这里；平面的角度门槛、面积和共线的门槛不要（D3 第 2 条成立时任何三角形的高都大于 r，退化就是精确等于零）；operator 自己的门槛（推拉、跟随、焊成圆）第三段逐个定。登记表现在是空的。",
]

D5_HEAD = "凡是定义、读取、比较共面容差的地方，文档和程序都指到这一节。"
D5 = [
    ("调法", [
        "τ 和 Q、r 是代码里的一组，不大于 r 的一半（D4）；值第 13 刀定。没有改一份几何的 τ 的命令。",
        "改这组数要 user 批，改的是这一节和代码里那一处；已有的文件跟着新的数走。老文件里照新的数不合法的地方（面不平了、两个点比新的 r 近）照下面「处理」里「文件里带来的」那一条办：不自动修。",
        "下限：τ 至少是落格带来的偏差的三倍（点吸到面上再落格，最多偏约 2 µm）。",
        "来历：浮点时期是 1 mm，相距 1 mm 的两堵墙被压成一堵，出过事；user 2026-10-24 定成 10 µm。",
    ]),
    ("上报", [
        "一个 operator 让面不平而折开了：说折了几张面。",
        "一个 operator 因为不平而被拒绝：说哪张面、哪个点、量到的偏差、τ 的值。",
        "查出一份 brep 里有不平的面（打开文件、自检）：报个数和位置；个数多的时候写「不少于 N」，不截成看不出总数的样子。",
    ]),
    ("处理", [
        "operator 造成的不平，在同一条命令里解决，只有两种结果：折开（长出真的边），或者整步拒绝。不丢面，不把点挪回平面。",
        "把点吸到平面上是对齐那一头的事，在命令之前。",
        "文件里带来的不平不自动修。修复是人点的一条命令：把这份几何交给结算机重新吸收一遍。",
        "内核不拍平。user 2026-12-19：「你拍平了的话，你点的位置挪了，你其他的面也要挪，会有多米诺骨牌的反应」。想要更平是人点的一条命令：把这张面的点挪到离它的平面最近的格点上，再照挪点结算。",
        "内核自己造的点（切点、交点）落格时，不让任何一张面的偏差变大（做法第 7 刀定）。",
    ]),
]

D6 = [
    "画线（线、矩形、圆、弧）：这一步画的边让骨架上多出一块没有面的区域，而且这块区域的外 loop 上有这一步画的边，就长出一张面。这是加边命令上明写的参数，不是 state 的规矩。别的 operator 只造自己明说要的面。",
    "面出生时带哪个平面：它的点全在某张挨着的面（共用边或者点的、包着它的）的平面的 τ 以内，就带那个值；不然照自己的点定一个。只看挨着的面，不在整份 brep 里找。【试行】",
    "面被切开：每一块带着原来的值。",
    "两张面并成一张：并了之后全部的点都在其中一张的平面的 τ 以内才并。沿用那一张的平面，不重新优化；两张的平面都行时，取让最大偏差小的那一个。（user 2026-12-19：「赞」）",
]

D7 = [
    ("算数的", "点在哪；哪两个点之间有边；每张面的 P 和 R；标记；每个 edge_chain 的成员、先后、种类、参数；以后还有侧上的值。"),
    ("不算数的", "编号和先后；一个 loop 从哪条边数起、朝哪个方向存；几个洞谁先谁后；平面的法向取正还是取反；同一张平面由哪三个位置写出；存法里哪一侧排在前面。"),
    ("平面", "面带着哪个平面值是算数的。两份 brep 别的都一样、平面的值只差在容差以内，不算同一份。"),
]

D8 = [
    ("点、边、面（带洞，带着平面的值）、面的 hidden", "进"),
    ("边的 smooth、hidden", "进"),
    ("边的 auxiliary", "进：共用的读法会读它；哪个 operator 写它没定"),
    ("edge_chain", "进（user 2026-12-20：「同意」；推断要圆心）：施工排在结算机和基本的 operator 之后"),
    ("面的两侧（定义）", "进；侧上的值（背面、材质）归第 14 刀和材质纪元"),
    ("D4 的几个数", "进：跟着代码走，不进文件"),
    ("uv_seam", "以后"),
    ("组", "这一纪元进，靠后做（user 2026-12-20：「组还是需要的……组和轴可以这个纪元的比较后面做」）；组是什么归 BRep 工单第 18 刀"),
    ("参考线、参考点、参考圆、参考球、绘图轴、「这一步动了哪些 element」", "不是 brep 的数据"),
]

# 推论和注释：只进文字版（给 agent）。图上只留一句指路。
NOTES = [
    ("N1　D3 第 6、7、8 条的推论", [
        "面是连通的。面的面积大于零。同一个平面上的面不重叠。",
        "洞里的岛是另一张面；外面那张面只知道自己有一个洞。",
        "这几条不用另立护栏。",
        "第 2 条的推论：一个点到任何一条不以它为端点的边的距离都大于 r，所以没有高不超过 r 的细长三角形，没有细长的碎面。面积的门槛、共线的门槛不需要。老内核有一个 1e-9 m² 的面积门槛：边长 31 µm 以下的正方形四条边都在、不长面（BRep 工单第 2 刀的探针）。",
    ]),
    ("N2　loop 的特殊走法", [
        "桥：把两圈连起来、两侧都是这张面的边。loop 沿它进去、绕洞一圈、再沿它出来，这条边来回各走一次。",
        "缝：loop 经过同一个点不止一次（洞碰到外圈的一个角；两个洞共用一个点）。",
        "悬着的线（一头或者两头悬空）就是定义骨架时去掉的那些边，不在任何 loop 里，是没挨着面的边。",
        "brep 里的桥是人画的真边。mesh 里程序为了表达洞补的桥是 auxiliary，不是同一回事。",
        "面和面在空间里互相穿过不算不合法，不自动切（照 SketchUp 和老内核的代码）。",
    ]),
    ("N3　谁归 author，谁是推出来的", [
        "归 author：线画在哪；面的有无（存着的；画线时默认长出来，删了不回来）。",
        "推出来的：线被分成几段（只会变细，不会自己变粗）；面的范围（一张面必须正好是它所在的那一块区域，边变了面跟着变）。",
        "所以 loop 不是独立的真相；存它是为了给面一个稳定的身份。这一点交给第 3 刀。",
    ]),
    ("N4　「同一个」是怎么定的；两个关键词", [
        "「在容差以内」这个关系自反、对称，但是不传递，数学上叫 tolerance relation（容差关系，也叫相容关系）。拿它直接当「同一个」，一个接一个接力下去会走样，叫 sorites 悖论。",
        "所以这一页里「同一个」只指存着的同一个元素。点的模式：存着的点两两距离大于 r；归并只发生在新的点进来的那一刻——离某个存着的点不超过 r，它就是那个点，否则加进来。平面不照这个模式立不变量（N16）：只在面出生、两张面并的那一刻，照 τ 取一个现成的值（D6）。",
        "存着的元素不会因为别的元素归到它上面而挪动，所以偏差不累加。",
        "state 只禁止「该并没并、该切没切」，不禁止「多切了」：直线中间多出来的点、共面的两张面之间的边不会被自动拿掉。标准的 operator 把不合法的当场补到合法（重合的并，相交的切）。",
        "点到平面的门槛 τ 和上面不一样：中间没有禁区（刚好在 τ 以内算在，刚好超过算不在）。原因是点在格上，没法正好落在一个斜的平面上。补救是 r 不小于 2τ（D4）：τ 以内的偏差比「同一个点」的分辨率还小一半。",
        "判据对着一个不动的东西、或者对着最后的结果，不会一步一步走样；对着上一步的结果判，会。例子：点并到存着的点上（不走样）对比甲近乙、乙近丙就三个算一个（一长串并成一个）；并面时判整张面的偏差（不走样）对比相邻两张互相在 τ 内再传下去；把一条线上多余的点拿掉时对着原来的线判（不走样）对比拿一个、照新的线再判下一个（缓弯的折线一路被拉直）。",
    ]),
    ("N5　brep 里没有会重新求解的对象", [
        "圆的参数是记录，不是约束：挪其中一个点，参数作废、变成 polyline，不会把别的点拉回圆上。",
        "修改器是几何类型外面的系统。老立宪页第五条公理「急切无历史」的「无历史」原意是「无 modifier / 布尔树」；它和「急切」（eager：结算发生在这条命令之内）现在都由别的层接住了，不再当 brep 的公理。要和参数化、延后求解对比时直接用英文 eager。",
    ]),
    ("N6　格", [
        "用处：给「同一个点」一个说得清的定义；让所有判定在整数上精确算、互不矛盾（2026-10-24 的精确几何路线，user：「用学术上最专业的」「内核数学要完美。除非性能伤的太差」）。不是为联机。",
        "代价：作用在点上的旋转、缩放不能精确地转回去；小于 r 的特征做不出来。",
        "要做很小的东西，就在一个缩小了的部件里做：格和容差是定义自己坐标里的数。（user 2026-12-18：「对」）",
        "老内核里写着「坐标小于 2³¹ 格，约 2147 米」的只是一行注释，没有被执行，也不是谁定的。不照它立范围（user 2026-11-19：不要一开始给一个定长的数组）。",
    ]),
    ("N7　缩放", [
        "部件带着缩放：几何不动。",
        "应用缩放：每个点换位置、重新落格，再照挪点结算。缩小会并点；等比缩放时圆的参数跟着变，不等比时变成 polyline。",
        "应用缩放会并掉点、让面消失时，先问一句 yes / no 并写明个数，不直接拒，也不悄悄做。（user 2026-12-18：「对」）",
    ]),
    ("N8　面的两侧", [
        "检验：把相邻的侧连起来，封闭的方块连成两片（外面、里面）；一张开口的片连成一片（两侧绕过边缘相邻）；莫比乌斯带连成一片。对得上 user 2026-11-04 的例子（「莫比乌斯的话涂了一个面就会把整个环的两侧都标成需要导出」；没涂的流动绕得过去）。",
        "数学上，全体的侧是这张曲面的定向二重覆盖（orientation double cover）。B-rep 行业里叫 face use（Weiler 的 radial-edge 结构），老内核立宪页第 0 节写的本体就是它。",
        "值怎么跟着 operator 走，从定义直接读得出来：仿射变换（包括镜像）跟着半空间的像走；面被切开、共面的面并成一张，同一个半空间的侧相承；面跟着点动、换了平面，侧跟着 loop 的方向；翻面 = 一张面两侧的值互换。",
        "老内核里「镜像时两侧互换」是因为它用法向的正负给侧起名字，是存法带来的，定义里没有这条规矩。",
        "考古：user 定过面无朝向（2026-09-20：「面无朝向、材质按平面侧挂」「正反只是闭流形的渲染优化」；2026-11-04：「brep我一开始提的就是不分正反」「硬表面里面对象是片而不是体」）。",
        "难办的例子（talks/20261030-double-sided.md）：封闭的方块转 mesh 要单面；老游戏一张面当墙；外砖内粉的单层墙；小红帽的外套是面、脸是「懒得做背面的实体」；叶子正反有别；密封的房间和实心块几何上分不开。结论是不猜（user 2026-11-04：「我们的纪律是不静默，不潜规则」），每一侧各存一个事实。",
        "【判断】每一侧以后只需要回答「是不是背面」：不是背面的就是一个表面，表面才谈材质；不需要「正面」这个概念。要不要、默认怎么标、谁读，归第 14 刀。",
        "和 mesh 共用读法时注意：同一圈 corner 的方向，在 mesh 里是朝向，在 brep 里只是存法。",
    ]),
    ("N9　词", [
        "「面的 loop」要写全：Blender 里 loop 指 corner，中文的「环」还指环切、选面环。loop 是 B-rep 行业的词（face → loop → 带方向的边 → edge）。",
        "BRep 工单里的「曲线」= edge_chain；curve 留给以后的样条线对象（用语规范 D20）。",
        "关联（incident）、相邻（adjacent）是图论的词。",
    ]),
    ("N10　edge_chain 跟着边怎么变、在哪断开", [
        "是标准 operator 的约定，第 7 刀定稿。老内核的做法：切开的几段照先后顶替；并出来的那一条顶替；删边后断成两条；同平面的别的边接上来就在那个点断开，断了不自己接回去。",
    ]),
    ("N11　硬边：和 mesh 对齐的方向", [
        "mesh 里边上的手标是三态：标硬（sharp_edge）、标平滑（smooth）、没标 = 自动，自动由按角度平滑的修改器定；唯一的真相是算过之后的 sharp_edge。这一页 2026-12-18 写的是「brep 没有 sharp_edge 这一列，没标就是硬边」，那是判断，2026-12-20 撤掉：user 说这件事更细，mesh 那边定过、可能还会反复，没有东西拦着就和 mesh 对齐，或者照考古。",
        "已知拦着的一处：mesh 的「自动」是修改器算的，修改器吃这种几何不在这一纪元。算过之后的硬边由谁算、列怎么登记，归第 4 刀。",
    ]),
    ("N12　来历", [
        "改了面的 operator 交每张面的来历（官方词：照着一个、夹在几个之间、几个并成一个、凭空）。这是所有几何类型共同的做法，不是 brep 的定义；侧也要交来历（N8 第三条给了默认）。归第 7 刀。",
        "老内核事件表里的词（保住、切开、并成一张、消失、新生）不再用。",
    ]),
    ("N13　没定的", [
        "Q、r、τ 各是多少（第 13 刀；要满足 D4 的两条关系）。",
        "坐标出界时怎么办；数用什么表示（第 13 刀）。",
        "侧上的值：背面（第 14 刀）；编码（材质纪元）。",
        "圆推出来的侧棱标不标 auxiliary、曲面认哪个标记（做 edge_chain 那一刀时定）。",
        "组：这一纪元靠后做（第 18 刀）。预留的一种读法：把 D3 的范围从「同一份 brep」缩小成「同一个组」；是这种读法，还是现成的部件加上轴就够，第 18 刀开头问 user。",
        "参考线、参考点、参考圆、参考球归定义，哪种几何类型都能带；第五段定工具时单独定。",
        "原来标【判断】、user 没回过的四处 2026-12-20 都有了答复：edge_chain 这一纪元进；硬边改成和 mesh 对齐的方向（N11）；组这一纪元要（第 18 刀）；参考几何不属于这种几何（「同意，这个可以以后专门设计一轮」）。",
    ]),
    ("N14　给后面几刀", [
        "第 2 刀做完了：评估 = ai-docs/20261218-brep-old-kernel-evaluation.md（存法、量出来的数、要保住的性质、三处并点切边是同一台机器、结算机的分段）。这一页 2026-12-19 的回写都出自它的第九节。",
        "第 3 刀做完了：数据契约 = ai-docs/20261220-planar-brep-data-contract.md。定的几处见 N20。",
        "第 13 刀定：Q、r、τ 三个数；坐标出界的行为。",
        "第 7 刀定：并点切边的规则（点切进边会来回时并到端点、不收敛就拒绝这一步、内核造的点怎么挑格点、把一条线上的点拿掉要对着原来的线判）；定面从推倒重算改成只动变了的圈；空间索引是派生数据、怎么一轮一轮地用；面出生和并面时取哪个平面的做法。",
    ]),
    ("N15　r 不小于 2τ 时，D3 第 5 条是第 2 条的推论", [
        "同在平面 P 上的两个元素，每个点离 P 不超过 τ（边的两个端点在 τ 以内，整条边就在 τ 以内）。",
        "它们的投影如果交于一点，取各自投到这一点的两个点：连线垂直于 P，长度不超过 2τ，也就不超过 r。所以这两个元素的距离不超过 r。",
        "两个元素不关联也不相邻：和第 2 条矛盾。相邻的两条边投影重叠：短的那条的远端点投在另一条上，这个点和那条边不关联、距离不超过 r，矛盾。一条边垂直于 P、两个端点投成一个点：两个端点相距不超过 2τ，矛盾。",
        "这个证明要第 2 条的强写法：边和边在内部互相靠近、点靠近边的端点附近都要算。老内核的弱写法下不成立。",
        "投影之后互不相碰是精确的（距离大于零），不保证投影之后相距大于 r。判定要用整数算：丢掉法向最大的那个分量的投影是整数到整数的，拓扑不变（2026-10-24 精确几何设计稿定过，老内核没有照做）。",
    ]),
    ("N16　为什么平面之间不立不变量", [
        "想要的是「该共面的都记成共面」：相邻的两张面，一张的点全在另一张的平面的 τ 以内，就带同一个值。取一条很缓地弯过去的面带：相邻两张互相都在对方的 τ 以内，头尾两张不在。带同一个值是等价关系，在 τ 以内不传递，所以这条不变量在这条面带上不可能满足。",
        "有解的写法是不对称的、全局的：不存在两个平面值，其中一个上面全部面的点都在另一个的 τ 以内。它要在所有的平面值之间找，换来的只是两张不挨着的面带同一个值，而这件事没有哪个 operator 看得见。",
        "所以 state 只保证一个方向：面的点都在它带着的平面的 τ 以内（第 6 条）。「该共面的带同一个值」是 operator 的约定，只发生在面出生和两张面并的那一刻（D6）。",
        "老内核的平面是一张登记表：两个平面算同一个 = 法向夹角不超过约 1.4e-5 弧度，并且到原点的距离相差不超过 τ；结果和原点、登记的先后有关；登记表里还装着没有面的候选平面。这些在这一页里没有对应物。",
        "平面的值还要存、不每次从面的点现算：存着的值不因为面的边上多了一个格点而挪动；现算的话，离平面接近 τ 的东西会因为不相干的改动忽然算在平面上或者不算。",
    ]),
    ("N17　D3 第 2 条用强的写法：为什么，代价", [
        "老内核实际守的比这一条弱：点和点大于 r；点不「骑」在边的内部（离边不超过 r，并且沿边离两头都不小于 r）；边和边不相交。点离边不超过 r、沿边离端点不到 r、离端点本身又超过 r 的那一块，它不并也不切。",
        "那一块不是疏忽，是防来回的装置。把「点离边不超过 r 就切进去」直接当规则会来回：A(0,0)、B(5,0)、P(1,3)（µm，r = 3）。P 到 AB 的距离是 3，切成 AP、PB；A 到 PB 的距离又正好是 3，再切成 PA、AB；回到原样。",
        "来回的情形能刻画：切了之后端点 A 又离新的半条边不超过 r，这时三角形 APB 在 A、P 两个角都是锐角、正弦都不超过 r/|AP|，两角之和大于 90°，所以 |AP| 不超过 √2·r。规则因此写得全：点离边不超过 r 就切进去；切了会来回的，改成把这个点并到那个端点，挪动不超过 √2·r，并到操作之前就在的那一个。",
        "强写法给的：一句几何的话说得完、自检写得出来；N1 的最小特征；N15 的定理；线的一层「局部结算 = 全局结算」直接成立（不变量正好是「没有规则可以触发」，没碰到的地方没有事可做）。",
        "代价：多一条「并到端点」的规则；整个迭代收不收敛没有证明（单步不来回有证明），不收敛的后果是这一步被拒绝，state 不会坏；点切进边之后边的走样每一轮不超过 r，连着几轮没有固定的上限，靠轮数上限；和老内核对标时端点附近那一块不比。",
    ]),
    ("N18　每一条现在是哪一档，什么时候回头", [
        "强写法：第 7 刀写并点切边的规则时，出现在这条不变量下没有合法的结果、又不该拒绝的常见情形；或者第三段的随机测试里因为不收敛被拒绝的步明显多于老内核。",
        "平面是面上的值：「看上去共面、擦掉中间的边却并不了」成了常见的情形（两张面带着不同的值，又各自夹不住对方）。",
        "r 不小于 2τ：定了的是三个数中心化在代码里一处、随时可以挑战（user 2026-12-20：「重要的是中心化，和后面可以随时挑战权威」）；不等式本身是开着的。回头的例子：第 13 刀定数的时候，满足这条关系的每一组数都让某一类真实的模型做不出来（r 太大），或者让导入的东西大面积折开（τ 太小）。引擎不把「平面里那一遍不用做」做死。",
        "谁来看：第 7 刀的提案、第 13 刀、第三段的验收。回头 = 回到这一页重定，不在程序里打补丁。",
        "档有四种：定了、试行、观察、没定。空间索引：定了的是要有、是派生数据，算法归第 16 刀。读的那一侧「只重算动过的面」：观察。全表 = BRep 工单第八节末尾。",
    ]),
    ("N19　面的偏差的几条小性质", [
        "记 e(S) = 一组点 S 最好的偏差：在所有平面里，让最远的那个点的距离最小。它是夹住 S 的最薄的那块板的厚度的一半。",
        "S 包含在 T 里，则 e(S) 不超过 e(T)。切开一张面，每一块只会更好或者不变；并两张面，只会更差或者不变。",
        "并面的判据是绝对的（并了之后整张面夹得住），所以不管并多少次，面永远夹在厚 2τ 的板里，不会一张一张滑过去。",
        "并了之后重新取最好的平面，最大偏差不会更大；但这张面的值就和原来共面的别的面不相等了，共面不再是等价关系。τ 以内的偏差大一点小一点对后面没有区别，所以不重新优化（D6）。最小二乘的平面不保证最大偏差：它优化的是平方和，最大偏差可以接近最好的两倍。",
        "拍平做不成不变量：一个点通常在两三张面上，拍到一张的平面上就离开了别的，四张以上一般没有解；点在格上，斜的平面上本来就没有正好落在上面的格点。所以偏差去不掉，τ 这把尺去不掉（D5）。",
    ]),
    ("N20　数据契约（第 3 刀）定的、和这一页有关的", [
        "点的位置是 float64 的列里的整数格数，格的大小 Q 是这一列的单位；元婴逐格查是不是整数（D3 第 1 条归元婴）。D3 别的几条（第 2、3、4、6、7、8 条里除了「两个点之间至多一条边」）归结算机；「两个点之间至多一条边」和 mesh 同一条，归元婴。",
        "平面的值 = 三个位置（九个整数的格数），不是对点的引用。点在 τ 以内动，值不更新：量的始终是离那张不动的平面有多远，不会一点一点滑走。点挪出 τ 之后是换一个值、折开还是拒绝，归第 7 刀。",
        "面的 loop 照 mesh 用 corner 存；外 loop 挂在面上，洞单开一张表；不给每个 corner 存它属于哪张面。",
        "这种几何要局域性（user 2026-12-19）：整批随存量近似线性，平常的一步只跟改动附近的东西涨。拍算法看时间和空间随这一步编辑的元素个数怎么涨，线性最好，带对数因子可以，平方不行。",
    ]),
]

# ───────────────────────── 文字版（.md） ─────────────────────────

def write_md():
    L = []
    L.append(f"# {TITLE.replace('三维 · ', '')}")
    L.append("")
    L.append(f"> 生成物：`{NAME}.gen.py` 生成，不手改。给人看的图是同名的 `.svg`；这一份是给 agent 查的文字版（定义 + 推论和注释）。as-of {AS_OF}。")
    L.append(f"> {WHAT}")
    L.append(f"> {LEGEND}")
    L.append("")
    L.append("## 元要求")
    L.append("")
    for name, body in META:
        L.append(f"- **{name}**。{body}")
    L.append("")
    L.append("## 定义（user 审的是这一部分）")
    L.append("")
    L.append("### D1　是什么")
    L.append("")
    L.append(D1)
    L.append("")
    L.append("### D2　数据")
    L.append("")
    for term, body in D2:
        L.append(f"- **{term}**：{body}")
    L.append("")
    L.append("### D3　不变量")
    L.append("")
    L.append(D3_HEAD)
    L.append("")
    for i, s in enumerate(D3, 1):
        L.append(f"{i}. {s}")
    L.append("")
    L.append("### D4　容差和范围")
    L.append("")
    L.append(D4_HEAD)
    L.append("")
    L.append("| 名字 | 值 | 管什么 | 出处 |")
    L.append("|---|---|---|---|")
    for r in D4_ROWS:
        L.append("| " + " | ".join(r) + " |")
    L.append("")
    for s in D4_NOTES:
        L.append(f"- {s}")
    L.append("")
    L.append("### D5　共面容差 τ 的规程")
    L.append("")
    L.append(D5_HEAD)
    L.append("")
    for name, items in D5:
        L.append(f"**{name}**")
        L.append("")
        for s in items:
            L.append(f"- {s}")
        L.append("")
    L.append("### D6　标准 operator 的约定")
    L.append("")
    for s in D6:
        L.append(f"- {s}")
    L.append("")
    L.append("### D7　什么算同一份 brep")
    L.append("")
    for name, body in D7:
        L.append(f"- **{name}**：{body}")
    L.append("")
    L.append("### D8　这一纪元进不进")
    L.append("")
    L.append("| 哪一样 | 这一纪元 |")
    L.append("|---|---|")
    for a, b in D8:
        L.append(f"| {a} | {b} |")
    L.append("")
    L.append("## 推论和注释（给 agent）")
    L.append("")
    for name, items in NOTES:
        L.append(f"### {name}")
        L.append("")
        for s in items:
            L.append(f"- {s}")
        L.append("")
    p = os.path.join(HERE, NAME + ".md")
    open(p, "w", encoding="utf-8").write("\n".join(L))
    return p

# ───────────────────────── 图（.svg） ─────────────────────────

W, PAD = 1560, 24
BLUE, ORANGE, GREEN, GRAY, PURPLE, RED, TEAL = "#1f5fbf", "#c8660a", "#2e7d32", "#666", "#6b4fa0", "#b3261e", "#00695c"
out = []
def esc(s): return html.escape(s, quote=True)
def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
def wrap(s, width_px, size):
    # 行首不放收尾的标点（挂在上一行末尾）；一串英文、数字不从中间断开（整串挪到下一行）
    CLOSERS = "，。；：、）」』】！？,.;:)]"
    def is_word(c): return ord(c) < 128 and (c.isalnum() or c in "-_./%")
    lines, cur, w = [], "", 0.0
    limit = width_px / size
    for ch in s:
        cw = 0.56 if ord(ch) < 128 else 1.0
        if w + cw > limit and cur and ch not in CLOSERS:
            if is_word(ch) and is_word(cur[-1]):
                k = len(cur)
                while k > 0 and is_word(cur[k - 1]): k -= 1
                if 0 < k and len(cur) - k < 24:
                    tail = cur[k:]; lines.append(cur[:k]); cur = tail; w = sum(0.56 for _ in tail)
                else:
                    lines.append(cur); cur, w = "", 0.0
            else:
                lines.append(cur); cur, w = "", 0.0
        cur += ch; w += cw
    if cur: lines.append(cur)
    return lines
def para(x, y, s, width_px, size=13, fill="#333", lh=None, weight="normal"):
    lh = lh or size + 6
    for ln in wrap(s, width_px, size):
        text(x, y, ln, size, fill, weight); y += lh
    return y
def rect(x, y, w, h, fill="#fff", stroke="#555", sw=1.4, rx=8, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')
def line(x1, y1, x2, y2, color="#333", sw=2, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{sw}" stroke-linecap="round"{d}/>')
def dot(x, y, r=3.6, fill="#222"):
    out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}"/>')
def arrowhead(x, y, ang, color="#333", size=8):
    pts = " ".join(f"{x - size * math.cos(ang + k):.1f},{y - size * math.sin(ang + k):.1f}" for k in (0.42, -0.42))
    out.append(f'<polygon points="{x:.1f},{y:.1f} {pts}" fill="{color}"/>')
def arrow(x1, y1, x2, y2, color="#555", sw=1.6):
    line(x1, y1, x2, y2, color, sw)
    arrowhead(x2, y2, math.atan2(y2 - y1, x2 - x1), color)
def band(y, name, note=""):
    text(PAD, y + 16, name, 17, "#111", "bold")
    if note: para(PAD + sum(0.56 if ord(c) < 128 else 1.0 for c in name) * 17 + 16, y + 16, note, W - PAD * 2 - len(name) * 17 - 40, 12.5, GRAY)
    return y + 30
def table(x, y, cols, rows, size=12.5, bold_first=True):
    tw = sum(c[1] for c in cols)
    out.append(f'<rect x="{x}" y="{y}" width="{tw}" height="28" fill="#37474f"/>')
    cx = x
    for t, w in cols:
        text(cx + 8, y + 19, t, 12.5, "#fff", "bold"); cx += w
    yy = y + 28
    for k, cells in enumerate(rows):
        lines = [wrap(c, w - 16, size) for (_, w), c in zip(cols, cells)]
        rh = max(len(l) for l in lines) * 17 + 11
        out.append(f'<rect x="{x}" y="{yy}" width="{tw}" height="{rh}" fill="{"#fff" if k % 2 == 0 else "#f6f8f9"}" stroke="#ddd"/>')
        cx = x
        for j, ((_, w), ls) in enumerate(zip(cols, lines)):
            for i, ln in enumerate(ls):
                text(cx + 8, yy + 17 + i * 17, ln, size, "#111" if (j == 0 and bold_first) else "#222", "bold" if (j == 0 and bold_first) else "normal")
            cx += w
        yy += rh
    return yy
def numbered(x, y, items, width, size=13):
    for i, s in enumerate(items, 1):
        text(x, y, f"{i}.", size, "#111", "bold")
        y = para(x + 26, y, s, width - 26, size, "#222") + 5
    return y
def figure_frame(x, y, w, h, title):
    rect(x, y, w, h, "#fbfbf7", "#bbb", 1.2, 8)
    text(x + 12, y + 20, title, 13, "#111", "bold")

LEFT_W = 900
FX = PAD + LEFT_W + 22            # 右边一栏的左边
FW = W - PAD - FX                 # 右边一栏的宽

# ── 图一：面、区域、loop
def fig_face(x, y):
    h = 318
    figure_frame(x, y, FW, h, "图一　面 = 存着的平面 P + P 上的一块区域 R；面的 loop")
    ox, oy = x + 26, y + 40
    A = lambda px, py: (ox + px, oy + py)
    outer = [A(0, 0), A(540, 0), A(540, 210), A(0, 210)]
    holeA = [A(50, 55), A(140, 55), A(140, 130), A(50, 130)]
    holeB = [A(230, 95), A(320, 95), A(320, 165), A(230, 165)]
    holeC = [A(430, 210), A(395, 150), A(465, 150)]
    def path(pts): return "M " + " L ".join(f"{px:.1f},{py:.1f}" for px, py in pts) + " Z"
    out.append(f'<path d="{path(outer)} {path(holeA)} {path(holeB)} {path(holeC)}" fill="#dcebfb" fill-rule="evenodd" stroke="none"/>')
    def poly(pts, color="#222", sw=2.2):
        for i in range(len(pts)):
            (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % len(pts)]
            line(x1, y1, x2, y2, color, sw)
        for px, py in pts: dot(px, py)
    poly(outer); poly(holeA); poly(holeB); poly(holeC)
    # 桥
    b1, b2 = A(275, 0), A(275, 95)
    line(*b1, *b2, PURPLE, 3); dot(*b1); dot(*b2)
    # 悬着的线
    d1, d2, d3 = A(540, 60), A(470, 45), A(445, 85)
    line(*d1, *d2, GRAY, 2.2, "6 4"); line(*d2, *d3, GRAY, 2.2, "6 4"); dot(*d1); dot(*d2, fill=GRAY); dot(*d3, fill=GRAY)
    # 外 loop 的方向（屏幕上顺时针画箭头只是示意方向一致；从另一侧看就是逆时针）
    for (px, py, ang) in [(A(120, 0) + (0,)), (A(540, 120) + (math.pi / 2,)), (A(420 - 60, 210) + (math.pi,)), (A(0, 90) + (-math.pi / 2,))]:
        arrowhead(px + 9 * math.cos(ang), py + 9 * math.sin(ang), ang, BLUE, 10)
    text(*A(18, 190), "R", 18, BLUE, "bold")
    text(*A(78, 97), "洞", 13, "#333")
    text(*A(286, 50), "桥：loop 来回各走一次", 12.5, PURPLE)
    text(*A(212, 196), "缝：这个点 loop 经过两次", 12.5, RED)
    dot(*A(430, 210), 5, RED)
    text(*A(352, 30), "悬着的线：不在 loop 里", 12.5, GRAY)
    yy = y + 40 + 210 + 24
    yy = para(x + 12, yy, "外 loop 沿桥进去、绕洞一圈、再出来。骨架 = 去掉悬着的线之后的边；区域 = 骨架把 P 分出来的有界的连通分支。洞里有没有另一张面，不归这张面管。", FW - 24, 12.5, "#333")
    return h

# ── 图二：侧和楔形
def fig_sides(x, y):
    h = 316
    figure_frame(x, y, FW, h, "图二　面的两侧；隔着一条边相邻的侧（顺着边看过去）")
    R = 62
    cy = y + 112
    centers = [x + 100, x + FW / 2, x + FW - 100]
    def sector(cx, a0, a1, fill):
        # 角度：数学上的逆时针，屏幕 y 朝下所以取负
        x0, y0 = cx + R * math.cos(a0), cy - R * math.sin(a0)
        x1, y1 = cx + R * math.cos(a1), cy - R * math.sin(a1)
        large = 1 if (a1 - a0) % (2 * math.pi) > math.pi else 0
        out.append(f'<path d="M {cx:.1f},{cy:.1f} L {x0:.1f},{y0:.1f} A {R} {R} 0 {large} 0 {x1:.1f},{y1:.1f} Z" fill="{fill}" stroke="none"/>')
    def ray(cx, a):
        line(cx, cy, cx + (R + 14) * math.cos(a), cy - (R + 14) * math.sin(a), "#222", 3.2)
    fills = ["#ffe0b2", "#c8e6c9", "#d1c4e9"]
    deg = math.radians
    # ① 两张面
    cx = centers[0]
    sector(cx, deg(0), deg(90), fills[0]); sector(cx, deg(90), deg(360), fills[1])
    ray(cx, deg(0)); ray(cx, deg(90)); dot(cx, cy, 5, RED)
    # ② 一张面
    cx = centers[1]
    out.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{R}" fill="{fills[1]}"/>')
    ray(cx, deg(0)); dot(cx, cy, 5, RED)
    rr = R * 0.6
    out.append(f'<path d="M {cx + rr * math.cos(deg(18)):.1f},{cy - rr * math.sin(deg(18)):.1f} A {rr:.1f} {rr:.1f} 0 1 0 {cx + rr * math.cos(deg(-18)):.1f},{cy - rr * math.sin(deg(-18)):.1f}" fill="none" stroke="{TEAL}" stroke-width="1.8"/>')
    arrowhead(cx + rr * math.cos(deg(-18)), cy - rr * math.sin(deg(-18)), deg(72), TEAL, 8)
    # ③ 三张面
    cx = centers[2]
    sector(cx, deg(90), deg(210), fills[0]); sector(cx, deg(210), deg(330), fills[1]); sector(cx, deg(330), deg(450), fills[2])
    ray(cx, deg(90)); ray(cx, deg(210)); ray(cx, deg(330)); dot(cx, cy, 5, RED)
    labels = ["边挂 2 张面：2 个楔形", "边挂 1 张面：1 个楔形", "边挂 3 张面：3 个楔形"]
    subs = ["每个楔形挨着两张面各一侧", "这张面的两侧互相相邻", "每个楔形挨着相邻两张面各一侧"]
    for cx, a, b in zip(centers, labels, subs):
        text(cx, cy + R + 30, a, 12.5, "#111", "bold", "middle")
        text(cx, cy + R + 47, b, 11.5, "#444", "normal", "middle")
    yy = cy + R + 70
    text(x + 12, yy, "红点 = 边；黑线 = 挂在边上的面；一种颜色 = 一个楔形。", 12, GRAY)
    yy += 20
    para(x + 12, yy, "把相邻的侧连起来：封闭的方块连成 2 片（外面、里面）；一张开口的片连成 1 片；莫比乌斯带连成 1 片。「背面」、材质以后是定义在侧上的值（第 14 刀）。", FW - 24, 12.5, "#333")
    return h

# ── 图三：分离
def fig_separation(x, y, w, h):
    figure_frame(x, y, w, h, "图三　D3 第 2 条：关联或者相邻，否则距离大于 r")
    ox, oy = x + 46, y + 112
    a, b, c = (ox, oy), (ox + 200, oy), (ox + 330, oy - 58)
    rr = 26
    out.append(f'<rect x="{a[0] - rr:.1f}" y="{oy - rr:.1f}" width="{200 + 2 * rr:.1f}" height="{2 * rr}" rx="{rr}" fill="#fff3e0" stroke="{ORANGE}" stroke-width="1.3" stroke-dasharray="5 4"/>')
    line(*a, *b, "#222", 2.6); line(*b, *c, "#222", 2.6)
    dot(*a); dot(*b); dot(*c)
    text(a[0] - rr + 2, oy - rr - 7, "离这条边 r 以内", 11.5, ORANGE)
    p = (ox + 150, oy - 62); dot(*p, 4, GREEN); text(p[0] + 9, p[1] + 4, "距离大于 r：可以", 12, GREEN)
    q = (ox + 110, oy - 12)
    line(q[0] - 6, q[1] - 6, q[0] + 6, q[1] + 6, RED, 2.2); line(q[0] - 6, q[1] + 6, q[0] + 6, q[1] - 6, RED, 2.2)
    text(ox - rr + 2, oy + rr + 18, "✕ 不关联、又在 r 以内：不许", 12, RED)
    text(b[0] + rr + 10, oy + 16, "相邻的两条边", 12, "#333")
    text(b[0] + rr + 10, oy + 32, "只在公共端点相遇", 12, "#333")
    para(x + 12, y + h - 36, "「同一个」只指存着的同一个元素；归并只发生在新元素进来的那一刻。", w - 24, 12.5, "#333")

# ── 图四：平面和 τ
def fig_plane(x, y, w, h):
    figure_frame(x, y, w, h, "图四　点到平面：τ 以内算在 P 上（从侧面看）")
    x0, x1, py = x + 24, x + w - 24, y + 106
    tau = 30
    out.append(f'<rect x="{x0}" y="{py - tau}" width="{x1 - x0}" height="{2 * tau}" fill="#e8f5e9" stroke="none"/>')
    line(x0, py - tau, x1, py - tau, GREEN, 1.2, "6 4"); line(x0, py + tau, x1, py + tau, GREEN, 1.2, "6 4")
    line(x0, py, x1, py, "#222", 2.4)
    text(x1 - 4, py - 6, "P（一张面带着的平面）", 12, "#222", "normal", "end")
    text(x0 + 4, py - tau - 6, "τ", 13, GREEN, "bold")
    for (dx, dy) in [(70, -16), (150, 11), (230, -7), (300, 19)]:
        px, pyy = x0 + dx, py + dy
        line(px, pyy, px, py, BLUE, 1, "2 3"); dot(px, pyy, 4, BLUE)
    text(x0 + 312, py + 23, "在 P 上", 12, BLUE)
    q = (x0 + 180, py - 52); dot(*q, 4, GRAY); text(q[0] + 9, q[1] + 4, "不在 P 上", 12, GRAY)
    para(x + 12, y + h - 54, "点在格上，没法正好落在一个斜的平面上，所以用 τ。r 不小于 2τ 时，P 上的点和边投到 P 之后自动互不相碰（第 5 条）。平面是面上的一个值；两张面共面 = 值相等。", w - 24, 12.5, "#333")

# ── 图五：三个数的尺
def fig_scale(x, y, w, h):
    figure_frame(x, y, w, h, "图五　D4 的三个数的关系（对数的尺；数是候选之一）")
    x0, ly = x + 56, y + 112
    span = w - 130
    def X(v): return x0 + span * math.log10(v) / math.log10(20)
    line(x0 - 30, ly, x0 + span + 30, ly, "#222", 1.6)
    out.append(f'<rect x="{X(10):.1f}" y="{ly - 5}" width="{X(20) - X(10):.1f}" height="10" fill="#e8f5e9" stroke="none"/>')
    for v, name, what, col, up, down in [(1, "Q = 1 µm", "坐标的格", "#222", 18, 28), (10, "τ = 10 µm", "在平面上", GREEN, 18, 28), (20, "r = 20 µm", "同一个点", ORANGE, 38, 46)]:
        xx = X(v)
        line(xx, ly - 10, xx, ly + 10, col, 2.6)
        text(xx, ly - up, name, 12.5, col, "bold", "middle")
        text(xx, ly + down, what, 12, col, "normal", "middle")
    text(x + 16, y + 52, "6Q ≤ τ ，2τ ≤ r", 14, "#111", "bold")
    para(x + 12, y + h - 36, "三个数第 13 刀定。引擎里别的门槛：从这三个数推出来，或者登记进 D4。", w - 24, 12.5, "#333")

# ───────────────────────── 排版 ─────────────────────────

y = 34
text(PAD, y, TITLE, 24, "#111", "bold")
y += 24
y = para(PAD, y, WHAT, W - 2 * PAD, 14, "#333")
y = para(PAD, y, LEGEND + f" as-of {AS_OF}。", W - 2 * PAD, 12.5, GRAY) + 6

# 元要求
mh = 18 + sum(len(wrap(f"{n}。{b}", W - 2 * PAD - 28, 12.5)) * 18 + 3 for n, b in META) + 22
rect(PAD, y, W - 2 * PAD, mh, "#fff8ee", ORANGE, 1.6)
text(PAD + 14, y + 22, "元要求（user 2026-12-18）", 14, ORANGE, "bold")
yy = y + 44
for n, b in META:
    yy = para(PAD + 14, yy, f"{n}。{b}", W - 2 * PAD - 28, 12.5, "#333", 18) + 3
y += mh + 26

# D1 + D2
y = band(y, "D1　是什么")
y = para(PAD, y + 4, D1, W - 2 * PAD, 14, "#111") + 12
y = band(y, "D2　数据")
top = y
ty = table(PAD, y, [("词", 136), ("定义", LEFT_W - 136)], D2)
fy = top
fy += fig_face(FX, fy) + 16
fy += fig_sides(FX, fy)
y = max(ty, fy) + 28

# D3
y = band(y, "D3　不变量", D3_HEAD)
y = numbered(PAD, y + 6, D3, W - 2 * PAD, 13.5) + 8
fw3 = (W - 2 * PAD - 2 * 18) / 3
fh3 = 232
fig_separation(PAD, y, fw3, fh3)
fig_plane(PAD + fw3 + 18, y, fw3, fh3)
fig_scale(PAD + 2 * (fw3 + 18), y, fw3, fh3)
y += fh3 + 28

# D4
y = band(y, "D4　容差和范围")
y = para(PAD, y + 2, D4_HEAD, W - 2 * PAD, 12.5, GRAY) + 6
y = table(PAD, y, [("名字", 70), ("值", 160), ("管什么", 370), ("出处", W - 2 * PAD - 600)], D4_ROWS) + 20
for s_ in D4_NOTES:
    text(PAD + 4, y, "·", 13, "#111", "bold")
    y = para(PAD + 18, y, s_, W - 2 * PAD - 18, 13, "#222") + 4
y += 22

# D5
y = band(y, "D5　共面容差 τ 的规程", D5_HEAD)
cw = (W - 2 * PAD - 2 * 18) / 3
heights = []
for name, items in D5:
    hh = 36
    for s in items: hh += len(wrap(s, cw - 40, 12.5)) * 18 + 6
    heights.append(hh + 8)
bh = max(heights)
for k, (name, items) in enumerate(D5):
    bx = PAD + k * (cw + 18)
    rect(bx, y, cw, bh, "#f3f8f3", GREEN, 1.5)
    text(bx + 12, y + 23, name, 15, GREEN, "bold")
    yy = y + 46
    for s in items:
        text(bx + 12, yy, "·", 13, "#111", "bold")
        yy = para(bx + 26, yy, s, cw - 40, 12.5, "#222", 18) + 6
y += bh + 28

# D6 + D7
y = band(y, "D6　标准 operator 的约定　　D7　什么算同一份 brep")
w6 = 560
w7 = W - 2 * PAD - w6 - 18
h6 = 20 + sum(len(wrap(s_, w6 - 28, 13)) * 19 + 5 for s_ in D6) + 12
h7 = 20 + sum(len(wrap(f"{n}：{b}", w7 - 28, 13)) * 19 + 5 for n, b in D7) + 12
hh = max(h6, h7)
rect(PAD, y, w6, hh, "#f3ecfa", PURPLE, 1.5)
yy = y + 26
for s_ in D6:
    yy = para(PAD + 14, yy, s_, w6 - 28, 13, "#222", 19) + 5
rect(PAD + w6 + 18, y, w7, hh, "#eef4fb", BLUE, 1.5)
yy = y + 26
for n, b in D7:
    yy = para(PAD + w6 + 18 + 14, yy, f"{n}：{b}", w7 - 28, 13, "#222", 19) + 5
y += hh + 28

# D8
y = band(y, "D8　这一纪元进不进")
y = table(PAD, y, [("哪一样", 620), ("这一纪元", W - 2 * PAD - 620)], D8, bold_first=False) + 24

y = para(PAD, y, f"推论和注释（N1–N{len(NOTES)}：推论、loop 的特殊走法、谁归 author、tolerance relation 和 sorites 悖论、格的来历、缩放、面的两侧的检验和考古、词、没定的、给后面几刀的话）在同名的 .md 里，和这张图由同一个脚本生成。", W - 2 * PAD, 12.5, "#333")
y = para(PAD, y, f"生成脚本 = 同一个文件夹里的 {NAME}.gen.py。{AS_OF} Claude Fable 5.2（BRep 工单第 1 刀；第 2 刀回写）。依据和没读的写在脚本的文件头。", W - 2 * PAD, 12.5, GRAY)
H = int(y + 14)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(HERE, NAME + ".svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
print(write_md())
