# 三维大局图的生成脚本：python3 ai-docs/20261128-big-picture.gen.py → ai-docs/20261128-big-picture.svg
# created 2026-11-28 by Claude Opus 5.5（user「catsup 画一下新的大局图」）。
# 图里的话和数都写在下面的 SECTIONS 里；改图 = 改这里再跑一遍，不手改 svg。
# 数是 2026-11-28 在分支 foundation-1（aa6c1a42）上用 find + wc 数的：文件数和行数，不算测试。
from html import escape
from pathlib import Path

W = 1800
PAD = 40
GAP = 16
STATUS = {  # 填色, 边色, 角标
    "green": ("#dff1df", "#3d7a3d", "新的线 · 在用"),
    "yellow": ("#fff3c9", "#b08f1f", "新的线 · 缺一块"),
    "orange": ("#ffe1cc", "#c0602a", "过渡 · 要删"),
    "grey": ("#ececec", "#8a8a8a", "旧的线"),
    "none": ("#ffffff", "#9a9a9a", "还没有"),
}
CHANGED = "#d0342c"


def tw(s, size):
    """估一行字的宽：中文 1 个字号，别的 0.56 个字号。"""
    return sum(size if ord(ch) > 0x2E80 else size * 0.56 for ch in s)


def wrap(s, size, width):
    out, cur = [], ""
    for ch in s:
        if tw(cur + ch, size) > width:
            out.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        out.append(cur)
    return out or [""]


svg = []


def text(x, y, s, size=13, color="#1b1b1b", bold=False, anchor="start"):
    svg.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{"bold" if bold else "normal"}" fill="{color}" text-anchor="{anchor}">{escape(s)}</text>')


def box_lines(b, w):
    """一格里每一行字：(字, 字号, 颜色, 粗)。"""
    inner = w - 28
    rows = [(b["title"], 17, "#1b1b1b", True)]
    if b.get("where"):
        rows += [(l, 12, "#555", False) for l in wrap(b["where"], 12, inner)]
    rows.append(None)
    for p in b.get("body", []):
        rows += [(l, 13, "#1b1b1b", False) for l in wrap(p, 13, inner)]
    for p in b.get("new", []):
        first = True
        for l in wrap("▲ " + p, 13, inner):
            rows.append((l if first else "　" + l, 13, CHANGED, False))
            first = False
    if b.get("design"):
        rows.append(None)
        rows += [(l, 12.5, "#1f5fa8", False) for l in wrap(b["design"], 12.5, inner)]
    return rows


def box_height(b, w):
    h = 46
    for r in box_lines(b, w):
        h += 8 if r is None else r[1] + 6
    return h + 10


def draw_box(b, x, y, w, h):
    fill, stroke, tag = STATUS[b["status"]]
    dash = ' stroke-dasharray="6 4"' if b["status"] == "none" else ""
    sw = 2.5 if b.get("new") else 1.3
    sc = CHANGED if b.get("new") else stroke
    svg.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{fill}" stroke="{sc}" stroke-width="{sw}"{dash}/>')
    label = b.get("tag", tag)
    text(x + 14, y + 20, label, 11.5, stroke, True)
    cy = y + 30
    for r in box_lines(b, w):
        if r is None:
            cy += 8
            continue
        s, size, color, bold = r
        cy += size + 6
        text(x + 14, cy, s, size, color, bold)


def row(boxes, x0, width, y):
    """一排格子，按 span 分宽；返回这一排的高。"""
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - GAP * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) + GAP * (b.get("span", 1) - 1) for b in boxes]
    h = max(box_height(b, w) for b, w in zip(boxes, ws))
    x = x0
    for b, w in zip(boxes, ws):
        draw_box(b, x, y, w, h)
        x += w + GAP
    return h


def section_title(y, title, note):
    text(PAD, y, title, 21, "#1b1b1b", True)
    if note:
        text(PAD + tw(title, 21) + 18, y, note, 13, "#555")


def arrow(y, label):
    cx = W / 2
    svg.append(f'<line x1="{cx}" y1="{y}" x2="{cx}" y2="{y + 26}" stroke="#2a62b8" stroke-width="2.5"/>')
    svg.append(f'<polygon points="{cx - 7},{y + 20} {cx + 7},{y + 20} {cx},{y + 32}" fill="#2a62b8"/>')
    text(cx + 16, y + 22, label, 13, "#2a62b8")
    return 44


# ───────────────────────── 图的内容 ─────────────────────────

ENTRY = [
    dict(status="yellow", title="壳（新的页面）", span=1.15,
         where="src/app 里新页面那部分 · 工作台 src/workbench 2 个 152 行",
         body=["能用：画布、转视角、工具栏、撤销重做、提示行、吸附的标记和锁轴线、工具选项条。",
               "没接：菜单、保存、各种面板、视图挂件、图库、同步界面。"],
         new=["「现在编辑到哪一层」决定哪样东西在编辑态：进出编辑态只在这一处叫（src/tools/follow-edit-layer.ts），和手势无关。"],
         design="上岸表：接持久化（第 17 件）、摆放的面板（第 36 件）、老界面搬过来（第 39 件）都没做。"),
    dict(status="green", title="手势和工具", span=1.15,
         where="工具的底座 src/tools 6 个 675 行 · 选 119 行 · 拾取 155 行 · 手感和键位 src/controller 26 个 2,405 行 · 相机 src/view 5 个 536 行",
         body=["笔、手指、鼠标、键进来，命令出去。拖动的每一帧先退回手势开头，再问工具要这一帧的命令。",
               "做了的工具：选、移动、旋转、缩放、删除、拉出、操纵手柄。",
               "挤出、插入、倒角、切割、环切、合并点还没在新的底层动作上重写（第 12–14 件）。"]),
    dict(status="grey", title="VR：头显里的视图和操作", span=0.85,
         where="src/player 9 个 1,164 行",
         body=["旧的线里有：走进模型看、手柄和头显的输入、固定步进的走路。",
               "新的线没接，也还没设计（第 40 件）。"]),
    dict(status="grey", title="旧的壳和旧的程序", span=0.85, tag="旧的线 · 线上在用",
         where="src/app 其余的 · 老的编辑器 src/editor 151 个 21,512 行",
         body=["线上的开发版 v0.19.114 就是它。",
               "这条分支不打包它、一行不改；收尾时清掉，要留的界面搬到新的壳（第 19、39 件）。"]),
]

ENGINES = [
    dict(status="yellow", title="自由建模", span=1.6,
         where="src/freeform 24 个 3,988 行（11-27 是 22 个 3,066 行）",
         body=["里面三层：操作（ops，一个操作一个文件，只叫底座）→ 底座（「编辑网格」这个接口，两份实现：接表的、纯内存的）→ 表。",
               "十二条命令：新写的有新建、删除、补面、翻面、边的标记、移动点；还借老内核的七条：挤出、切面、环切、插入、倒角、合并点、溶解。"],
         new=["底座的十六个底层动作都有实现了（11-27 还有七个空壳），照 Blender；删边、删点照 Blender。",
              "网格 = 点、边、角、面四张表：真相 5 列 + 给编辑用的派生 1 列（角上的「从这里出发的边」）。原来另外八列反查删了，改问元婴。"],
         design="设计：厚。计划页（八件事）、列的登记册、照 Blender 删除的设计稿；几何规则以 Blender 为准，一开始面不带洞。"),
    dict(status="orange", title="老的自由建模内核和转接",
         where="src/mesh 39 个 4,751 行 · 转接 kernel-bridge.ts",
         body=["那七条命令还经它：读进老内核、跑老操作、把差写回表。",
               "等第 12–14 件把操作重写完删转接，收尾时清内核。不许改，不抄，不拿它的输出当标准。"]),
    dict(status="grey", title="硬表面", tag="搁置 · 第四站",
         where="老的硬表面内核 src/kernel 29 个 6,488 行",
         body=["老的自由建模内核还在用它的几何算法；新写的不碰它。",
               "在新的表里怎么放还没设计（第 29 件），以后直接在新的表上写，老内核只当对标。"]),
    dict(status="grey", title="画画", tag="旧的线 · 第二站",
         where="src/paint 121 个 24,542 行",
         body=["旧程序里能在模型上画；画画内核是从画画软件拷来的，不改。",
               "元婴备好了：一张画 = 一块字节，接得住撤销。接到新的线 = 第 22 件。"]),
    dict(status="yellow", title="摆放和部件", tag="命令有了 · 界面没有",
         where="命令在元婴的「部件和展开」里",
         body=["九条部件的命令都能叫；壳里还没有摆放的工作台和物体的面板（第 36 件）。"]),
]

READ = [
    dict(status="none", title="三角形的缓存 derivedTriMesh", tag="还没有 · 第 10 件",
         body=["显示、吸附、拾取共用一份，两种建模都用；只挪点时只补碰到的面。",
               "有设计（自由建模设计稿第七节），user 没批。"]),
    dict(status="yellow", title="吸附和对齐", where="src/snap 15 个 1,940 行",
         body=["自由建模的吸附接上了；硬表面的对齐引擎没接（第 32 件）。"]),
    dict(status="green", title="显示", where="src/workpiece-view 3 个 333 行 · 画风 src/look 2 个 265 行",
         body=["听元婴每次发布，算出引擎要重拿哪几份；自己不留几何。选中的标记也在这里。"]),
    dict(status="green", title="渲染引擎（Minccino）", tag="新旧两个页面都用",
         where="src/minccino 36 个 4,371 行",
         body=["照内部库的边界写。里面有 VR 的两只眼睛画面，新页面没开。材质纪元还没开始（第 20 件）。"]),
    dict(status="green", title="几个小的读法", where="lib/mesh 119 行 · 数学库 lib/exact-math 967 行 · 编辑器场景 63 行",
         body=["网格认得出 / 认不出；向量和精确的几何判断。",
               "过渡：老的属性规矩 src/attr 260 行、旧的场景 src/scene 2,323 行。"]),
]

YUAN_TOP = [
    dict(status="green", title="文档的口", where="lib/document 2 个 561 行 · 命令的登记 235 行",
         body=["一份打开的文档对外的口：手势、撤销重做、历史最上面是哪一步。各模块交来的登记（命令、规矩、算出来的数据）在这里装起来。宽读窄写，自己不存东西。"]),
    dict(status="green", title="工件", span=1.25, where="lib/asset-workpiece 1,154 行（11-27 是 882）· 底层的命令 207 行",
         body=["一样东西 = JSON + 表 + 字节；落定前过规矩。"],
         new=["记着「哪几样东西在编辑态」：只住在这一次打开里，不进文件、不进撤销；打开文件什么都不装。",
              "不在编辑态不能改拓扑（加行、删行、改行号）：做不成、说得出原因、一格不动。",
              "落定的门里不查几何规矩（开发时查，要管也归编辑引擎）。"]),
    dict(status="green", title="容器和撤销", span=1.25, where="lib/undo 8 个 3,871 行（11-27 是 3,471）",
         body=["三种容器（JSON、定宽的表、字节）；一步、手势、预演；撤销重做；旧值只在这里。"],
         new=["自己记「谁指着这一行」：每个行号列一份反查，写格子时顺手改；只给在编辑态的东西装。",
              "落定时排紧：拿表末尾的活行填这一步删出来的洞，步与步之间没有死行；存盘原样写。旧的「出编辑时整样排紧」退场。",
              "列上可以标「不进撤销记录」：派生的列一步之内照常记账，撤销时卸掉、从真相重装。"]),
]
YUAN_BOTTOM = [
    dict(status="green", title="算出来的数据（名单）", span=1.4, where="lib/derived 180 行，加各层自己建的表",
         body=["名单上每一行交「怎么重建、坏没坏、承不承重、现在的样子、从头算的样子」，开发时每一步对一遍。不进文件。"],
         new=["每一行多记一样「什么时候扔」：一直留着（谁引用谁、谁摆着谁、改过没存的）/ 出了编辑态就扔（派生列、行号反查）/ 随时能扔（实例表、吸附、显示）。名单只登记，不替人扔。"]),
    dict(status="green", title="部件和展开", where="lib/expansion 10 个 1,309 行",
         body=["定义、部件、主人；部件不重号、不许摆出圈；九条部件的命令；实例表。"]),
    dict(status="green", title="管引用", where="lib/dependency 4 个 308 行",
         body=["「什么是引用」只在这里说；整批改指；找孤儿。"]),
    dict(status="yellow", title="文件库", tag="新的线 · 没接图库和网盘", where="lib/catsup-file 7 个 695 行 · 二进制的排法 5 个 853 行",
         body=["存、开一个包：JSON + 数组 + 原样的字节。格式号 12，对旧文件零兼容。",
               "做得出来却存不出去的状态有七种，接持久化之前要收（第 16 件）。"]),
]

RULES = ("命令就是原子 · 号只在两次写之间有效 · 真相和派生分开：派生的不进文件、不进撤销记录 · 存储只跟改动量成正比，"
         "计算不必躲着整份（人按一下的事可以过一遍整个网格，每帧的事不行）· 改拓扑必须在编辑态 · 几何规则和底层动作照 Blender · 所见就是真相：切了两刀就是两张面")

STATIONS = [
    dict(status="yellow", title="第一站：白模小红帽（22 件，做了 8）", span=1.5, tag="在做",
         body=["做完了：自由建模的数据怎么存，八件（11-28）。",
               "没做：插入的样板和 Blender 的代码并排给你看；三角形的缓存；挤出插入倒角、切割环切、合并溶解重写（然后删转接）；零碎；「前提由谁查」定主人；底座注释过时；显示用的几何搬出引擎；存盘前收七种状态；接持久化；测试收紧；收尾清老代码。",
               "八件之后先做哪件、怎么批，你还没定。"]),
    dict(status="none", title="第二站：带贴图（5 件）",
         body=["材质和贴图进新的地基、展开贴图、画画接到新的线、抄东西带上字节、画画的界面。"]),
    dict(status="none", title="第三站：修改器（4 件）",
         body=["修改器的设计归你；对称、细分、贴图跟着重新展开都靠它。已定的只有：对称只有一半是真的、分两层。"]),
    dict(status="none", title="第四站：硬表面（4 件）",
         body=["在表里怎么放（先谈）、直接在新的表上写、和自由建模来回转、对齐引擎接上。"]),
]
LATER = [
    dict(status="none", title="还有 13 件没排进站", span=1.5,
         body=["七样里剩下的三件：画风切换、复制粘贴、口岸（导入导出）。",
               "上岸前多半还要的十件（算不算你定）：底座的纯内存那份白模上岸后再考虑删、摆放的面板、「在哪一层 / 选中谁」的住处、修改锁、老界面搬家、步行和 VR、省事写法的欠账、文件格式下一版、删上一代三个库、合回主线发开发版。"]),
    dict(status="none", title="上岸之后", span=1.3,
         body=["把 three 换成自己写的；动画、绑骨、表情；大世界和跨文件引用（星际公民那个量级是定了的目标）；财政部（自适应的规则，只有定义稿）；愿望单。"]),
    dict(status="green", title="测试", where="test/ 约 580 个脚本，6.5 万行（含夹具）",
         body=["必须绿的：类型检查 + 常驻三样（公共乱走、存了再开、红线）。每个想法配一条开发时每步对账的性质，挂在公共乱走上。"]),
]

# ───────────────────────── 排版 ─────────────────────────

body_w = W - 2 * PAD
y = 50
text(PAD, y, "三维：大局图", 30, bold=True)
text(PAD + 200, y, "2026-11-28 · 自由建模的数据怎么存（八件事）做完之后", 17, "#444")
y += 28
text(PAD, y, "分支 foundation-1（只在本机和网盘备份，没合主线；线上的开发版还是旧程序 v0.19.114）· 给人看大局用，和代码不一致时信代码", 13.5, "#444")
y += 22
text(PAD, y, "格子第二行 = 那个目录的文件数和行数（不算测试），只是指路，不代表分量 · 蓝字 = 有多少设计 · 「第 N 件」= 上岸之前那张表里的编号（一共 48 件）", 13.5, "#444")
y += 18
lx = PAD
for k in ["green", "yellow", "orange", "grey", "none"]:
    fill, stroke, tag = STATUS[k]
    dash = ' stroke-dasharray="4 3"' if k == "none" else ""
    svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="{fill}" stroke="{stroke}"{dash}/>')
    text(lx + 25, y + 14, tag, 13)
    lx += 40 + tw(tag, 13)
svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="#fff" stroke="{CHANGED}" stroke-width="2.5"/>')
text(lx + 25, y + 14, "红框、红字 ▲ = 11-27 凌晨那张图之后变了的", 13, CHANGED)
y += 50

section_title(y, "人怎么进来动手", "不管从哪种方式进来，改数据都只经命令这一个入口；做不成就说一句，什么都不变")
y += 14
y += row(ENTRY, PAD, body_w, y) + 6
y += arrow(y, "命令：一条命令就是一个原子")

section_title(y + 10, "编辑引擎", "各是一家小引擎，独有的知识住在自己里面；对外只交一份登记（命令、规矩、算出来的数据、工具）")
y += 24
y += row(ENGINES, PAD, body_w, y) + 6
y += arrow(y, "改数据只有经元婴这一条路；元婴每次写完报一份账：哪样东西的哪里被写过")

section_title(y + 10, "读的一侧：显示、吸附、拾取", "")
y += 24
y += row(READ, PAD, body_w, y) + 22

# 元婴：一个大框，里面两排
section_title(y + 10, "元婴：保证文件模型的正确性（不管几何对不对）", "lib/ 一共约 10,500 行 · 加一个口、改一个名字都要你批 · 从下往上一层搭一层")
y += 24
frame_top = y
inner_x, inner_w = PAD + 16, body_w - 32
y += 16
y += row(YUAN_TOP, inner_x, inner_w, y) + GAP
y += row(YUAN_BOTTOM, inner_x, inner_w, y) + 14
rule_lines = wrap("几条全局的规矩：" + RULES, 13.5, inner_w - 20)
for l in rule_lines:
    y += 20
    text(inner_x + 10, y, l, 13.5, "#5a3d00")
y += 16
svg.append(f'<rect x="{PAD}" y="{frame_top}" width="{body_w}" height="{y - frame_top}" rx="12" fill="none" stroke="#6b4fa0" stroke-width="2.5"/>')
y += 40

section_title(y, "往后：上岸之前一共 48 件，做了 8 件", "什么叫上岸你自己判断；下面只按你定过的次序排成几站")
y += 14
y += row(STATIONS, PAD, body_w, y) + GAP
y += row(LATER, PAD, body_w, y) + 30

text(PAD, y, "旁注：lib 约 10,500 行 · src 约 107,700 行（其中旧的画画 24,500、老的编辑器 21,500、老的两个内核 11,200）· 数是 2026-11-28 在 foundation-1 的 aa6c1a42 上用脚本数的。", 12.5, "#555")
y += 20
text(PAD, y, "没画的：每一件的做法、讨论的细节（在计划页和列的登记册里）。画的人：Claude Opus 5.5，2026-11-28；生成脚本 = ai-docs/20261128-big-picture.gen.py。", 12.5, "#555")
y += 30

H = int(y)
head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
        "font-family=\"'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif\">"
        f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>')
out = Path(__file__).with_name("20261128-big-picture.svg")
out.write_text(head + "\n" + "\n".join(svg) + "\n</svg>\n", encoding="utf-8")
print(out, W, H)
