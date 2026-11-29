# 三维大局图的生成脚本：python3 ai-docs/20261128-big-picture.gen.py → ai-docs/20261128-big-picture.svg
# created 2026-11-28 by Claude Opus 5.5（user「catsup 画一下新的大局图」）。
# 图里的话和数都写在下面几张表里；改图 = 改这里再跑一遍，不手改 svg。
# user 11-28：「大局图不显示todo，只管静态的现状」——要做的事在 ai-docs/20261128-todo-before-landing.md，不进这张图。
# 数是 2026-11-28 在分支 foundation-1（aa6c1a42）上用 find + wc 数的：文件数和行数，不算测试。
# edited 2026-11-28 by Claude Fable 5.2：自由建模那一格和老内核那一格照「合并点、溶解换完、转接删了」之后的样子改（那两格的数重数过，别的没动）。
# edited 2026-11-28 深夜（第二次）by Claude Opus 5.5：user「各家系统应该同时读元婴和derived data」「往上走的箭头你也没有画，看一下旧的是怎么画的」→ 元婴和算出来的数据并排放在最底下、各家直接读两样；照 11-27 那张图补回蓝往下 / 橙往上两种箭头和图例。
# edited 2026-11-28 深夜 by Claude Opus 5.5：分层改对（user「编辑和显示应该是同层的系统，都是不同的系统。然后他们依赖的是元婴和derived data as 中间service」）：
#   编辑引擎和读的系统放进同一个框、之间没有箭头；名单（src/document-model/derived，只引 src/document-model/undo 的类型）和三角形的缓存拿出来成「算出来的数据：中间服务」一层，在元婴上面；共用的小库也放这一层、标明不是服务。
# edited 2026-11-28 晚 by Claude Opus 5.5（验收上岸表第 9–15 件）：照 main 的 5527a3a1（v0.19.115，新程序上开发版）重画；红框改成标「下午那张图之后变的」；
#   数全部重数过，数法统一 = .ts、不含测试（以前那版的数法没留下，所以有几格的数和以前差一点不代表改过，比如画画）。
# edited 2026-11-28 深夜 by Claude Fable 5.2（上岸表第 62 件）：「共用的小库」那一格加上几何算法小库 src/utilities/geometry 和度量衡小库 src/utilities/units（只这一格的数重数过）。
from html import escape
from pathlib import Path

W = 1800
PAD = 40
GAP = 16
STATUS = {  # 填色, 边色, 角标
    "green": ("#dff1df", "#3d7a3d", "新的线 · 在用"),
    "yellow": ("#fff3c9", "#b08f1f", "新的线 · 缺一块"),
    "orange": ("#ffe1cc", "#c0602a", "老代码 · 新的线还借着用"),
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
    for p in b.get("body", []) + b.get("more", []):  # more = 以前那张图标红、这次没变的，照普通字画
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
         where="src/app 里新页面那部分 · 工作台 src/interface/workbench 2 个 159 行",
         body=["能用：画布、转视角、工具栏、撤销重做、提示行、吸附的标记和锁轴线、工具选项条、落定后的小窗。",
               "「现在编辑到哪一层」决定元婴的行号反查给谁留着：落定、撤销、重做之后，别的东西的都放掉；只在一处说，和手势无关。",
               "没接：菜单、保存、各种面板、视图挂件、图库、同步界面；吸附锁钮的键有了、钮没画。"],
         new=["开发版 v0.19.115 起线上跑的就是它（只有自由建模，存不住）。",
              "页面上只给截图脚本用的后门（__boot）拿掉了；截图脚本只读人看得见的地方。",
              "框选 / 套索的虚线画上了；工具条跟着选区换（选了面露插入的开关，选了边 / 点露倒角的）。"],),
    dict(status="green", title="手势和工具", span=1.15,
         where="工具的底座 src/interface/tools 7 个 770 行 · 选 139 行 · 拾取 216 行 · 手感和键位 src/controller 26 个 2,622 行 · 相机 src/view 5 个 539 行",
         body=["笔、手指、鼠标、键进来，命令出去。拖动的每一帧先退回手势开头，再问工具要这一帧的命令。",
               "工具：选、移动、旋转、缩放、删除、拉出、操纵手柄。"],
         new=["新接的工具：挤出（E）、插入（I）、倒角（Ctrl+B）、切割（K）、环切（Ctrl+R）；移动 / 旋转 / 缩放带软选择（O、[ ]）和沿边滑；选成环（Alt 点）、扩选缩选。",
              "框选 / 套索：选择工具空处拖，移动 / 旋转 / 缩放没选区时空处拖。",
              "工具配置表老的 21 行全搬过来、不再引老代码；吸附、多选、框选怎么合进选区的规矩都收进立场表一处，输入层不知道设备。",
              "命令有了、页面上还没有入口的：合并点、按距离合并、塌缩、有限溶解、溶解退化的、删松散的、只删不清（没有菜单）。"]),
    dict(status="grey", title="VR：头显里的视图和操作", span=0.85,
         where="src/player 9 个 1,164 行",
         body=["旧的线里有：走进模型看、手柄和头显的输入、固定步进的走路。",
               "新的线没接，也没有设计。"]),
    dict(status="grey", title="旧的壳和旧的程序", span=0.85, tag="旧的线 · 线上在用",
         where="src/app 其余的 · 老的编辑器 src/editor 151 个 21,512 行",
         body=["线上的正式版还是它；新程序的包不打它、一行不改。"],
         new=["开发版从 v0.19.115 起不再是它（新程序已经合进主线）。"]),
]

ENGINES = [
    dict(status="yellow", title="自由建模", span=1.6,
         where="src/freeform 45 个 10,605 行（下午那张图时 39 个 9,356 行）",
         body=["里面三层：操作（ops，一个操作一个文件，只叫底座）→ 底座（「编辑网格」这个接口，两份实现：接表的、纯内存的）→ 表。",
               "底座的十六个底层动作都照 Blender；网格 = 点、边、角、面四张表：真相 5 列 + 给编辑用的派生 1 列，反查问元婴。"],
         new=["二十三条命令，全部照 Blender 4.5 的源码写在新的底层动作上：新建、移动点（带软选择）、变换、挤出、插入、倒边、倒点、刀（一张刀网，可以跨面）、环切、删除（含只删不清）、删松散的、溶解、有限溶解、溶解退化的、合并点、塌缩、按距离合并、补面、边的标记、翻面、选成环、扩选、缩选。",
              "倒角是 Blender bmesh_bevel.cc 逐个函数搬的：角上的细分圆顶、全部截面和宽度量法、斜接、夹住重叠。",
              "到老内核的 import = 0：凹面切三角也是自己的了（耳切 + 翻边）。",
              "数学全走数学小库、随机只有一个带种子的来源，每台机器算出来逐位一样（守卫拦着）。",
              "行号只在边境查一遍：命令层是边境，中间的接口算体内，成批写的口不再重复查。"],
         design="设计：厚。计划页（八件事）、列的登记册、照 Blender 删除的设计稿；几何规则以 Blender 为准，一开始面不带洞。"),
    dict(status="grey", title="老的自由建模内核",
         where="src/mesh 39 个 4,751 行",
         body=["新的线里已经没有文件引它（转接 kernel-bridge.ts 删了）；只有老程序和老的测试还在用。",
               "不许改，不抄，不拿它的输出当标准。"]),
    dict(status="grey", title="硬表面", tag="搁置",
         where="老的硬表面内核 src/kernel 29 个 6,488 行",
         body=["老的自由建模内核还在用它的几何算法；新的线连切三角都不借它了。",
               "在新的表里怎么放没有设计。"]),
    dict(status="grey", title="画画", tag="旧的线",
         where="src/paint 120 个 23,161 行",
         body=["旧程序里能在模型上画；画画内核是从画画软件拷来的，不改。",
               "元婴备好了：一张画 = 一块字节，接得住撤销；新的线上没接。"]),
    dict(status="yellow", title="摆放和部件", tag="命令有了 · 界面没有",
         where="命令在元婴的「部件和展开」里",
         body=["九条部件的命令都能叫；壳里没有摆放的工作台和物体的面板。"]),
]

READ = [
    dict(status="yellow", title="吸附和对齐", where="src/systems/snap 12 个 1,452 行 · 拾取 src/systems/pick 218 行",
         body=["自由建模的吸附接上了；硬表面的对齐引擎没接。", "读吸附的世界和屏幕索引；画不画、能不能选不自己判。锁定了选择的东西照样吸得到、点得中、挡得住，选的那一步才拒。"],
         new=["开不开吸附不再写死成「按鼠标算」：照这一下的设备、吸附锁钮、Shift 查立场表（鼠标默认关，笔 / 手指跟锁钮）。"]),
    dict(status="green", title="显示", where="src/workpiece-view 2 个 302 行 · 画风 src/look 2 个 265 行",
         body=["把两样派生数据接到渲染引擎的接口上：交给显示的三角形和线、摆放表。哪几份要重拿 = 这两样报的；自己不在元婴上开账、不留几何、不判画不画。选中的标记也在这里。"]),
    dict(status="green", title="渲染引擎（Minccino）", tag="新旧两个页面都用",
         where="src/minccino 36 个 4,371 行",
         body=["照内部库的边界写。里面有 VR 的两只眼睛画面，新页面没开；材质只有架子。"]),
]

MIDDLE = [
    dict(status="green", title="名单：派生数据都登记在这", span=1.3, where="src/derived-data/subscribers.ts（DerivedDataSubscribers），基类 base.ts",
         body=["登记的就是派生数据本身（继承基类 DerivedData 的才收）。每一样说得出「坏没坏、留着的样子、从头算的样子」，开发时每一步对一遍；历史作废时把每一样留着的全部扔掉。不进文件。"],
         more=["行号反查不是派生数据，不上名单、没有照片；历史作废、全部扔掉时 document 顺手叫工件把它整个放掉。引擎手里显卡上的那一份不是派生数据，不上名单，由乱走的测试比；选中的标记暂时不上名单，等它接基类。"]),
    dict(status="green", title="部件图、依赖图、实例化物体的表、没存的清单", where="src/derived-data/part-graph、dependency-graph、instanced-objects、unsaved-assets",
         body=["元婴里面原来手写的四样，现在都继承基类：问到才算、才照账补。摆不出圈那条规矩问部件图；实例表的细账（哪几行生了、死了、变了）留在它自己里面。"]),
    dict(status="green", title="三角形的缓存", where="src/derived-data/tri-mesh 2 个 290 行",
         body=["一样东西的几何切好的样子只留一份，显示、吸附、拾取都问它；在名单上登记着。三角形的缓存、吸附对象、交给显示的三角形和线都不经任何注册单：第一次有人问文档要才开（src/derived-data/of-document.ts）。",
               "只挪点时只补碰到的面。「多边形网格怎么切、怎么补」的做法和缓存住一起，只读元婴的真相和小库，不靠编辑引擎。"]),
    dict(status="green", title="吸附对象", where="src/derived-data/snap-target 2 个 184 行",
         body=["一样东西一份「点、线段、面、三角形」，吸附和拾取都读；从三角形的缓存和真相算出来，在名单上登记着。接在派生数据的基类上：三角形的缓存动了它自己知道。",
               "「多边形网格怎么变成它」的做法和它住一起，不靠编辑引擎；它不认识吸附、拾取。"]),
    dict(status="green", title="交给显示的三角形和线", where="src/derived-data/display-geometry 2 个",
         body=["一样东西一份：三角形（位置、平滑的法向、照材质分的段）和每条边一段线，画的引擎要的那一份；从三角形的缓存和真相算出来，在名单上登记着。种类换了、整个加了没了也报给下游。",
               "「多边形网格怎么变成它」的做法和它住一起，直接读真相（角起头的边那一列），不靠编辑引擎；样子自己定，不认识渲染引擎。"]),
    dict(status="green", title="摆放表", where="src/derived-data/placements 157 行",
         body=["一个根一份：场景里每一行摆的是哪份几何、画不画、能不能选。这两条规矩只写在这里，显示、吸附、拾取都读它。",
               "两种问法：问一份几何画的那几行；问全场每一行。听实例表、层的眼睛（壳放进来的参数）、层的锁定选择。矩阵不抄，读的人问实例表。"]),
    dict(status="green", title="吸附的世界", where="src/derived-data/snap-world 2 个 211 行",
         body=["摆放表的下游：画的、有吸附对象的那些行，各配上吸附对象、层级档、两个锁的记号，加现在这一层的帧。吸附和拾取共用。",
               "听摆放表、吸附对象、现在在哪一层（壳放进来的参数）。改几何、进出一层只动它，不动摆放表。"]),
    dict(status="green", title="屏幕索引", where="src/derived-data/screen-index 263 行",
         body=["吸附的世界的下游：每一份摆放的点、线段、三角形、面按屏幕上的格子登记，指针来问时只看附近的格。吸附和拾取共用。",
               "听吸附的世界、相机（壳放进来的参数，带戳）。相机动了整份重建；世界动了只重建变了的那几份。相机的形状自己定，不认识指针帧。"]),
    dict(status="green", title="共用的小库", tag="不是服务 · 谁都能用", where="lib/mesh 119 行 · 数学库 src/utilities/exact-math 4 个 984 行 · 几何算法 src/utilities/geometry 3 个 163 行 · 度量衡 src/utilities/units 11 行 · 编辑器场景 63 行",
         body=["网格认得出 / 认不出；向量和精确的几何判断；一圈点的法向和切三角（吃普通数组）；文件里点的位置是什么单位（只在度量衡说一次）。",
               "过渡：老的属性规矩 src/attr 260 行、旧的场景 src/scene 2,323 行。"],
         new=["数学库多了带种子的随机数（每台机器一样）；精确的二维定向判断对外开放了。"]),
]

YUAN_TOP = [
    dict(status="green", title="文档的口", where="src/document-model/document 2 个 561 行 · 命令的登记 235 行",
         body=["一份打开的文档对外的口：手势、撤销重做、历史最上面是哪一步。各模块交来的登记（命令、规矩、算出来的数据）在这里装起来。宽读窄写，自己不存东西。"]),
    dict(status="green", title="工件", span=1.25, where="src/document-model/asset-workpiece 1,154 行（11-27 是 882）· 底层的命令 207 行",
         body=["一样东西 = JSON + 表 + 字节；落定前过规矩。"],
         more=["不认识「编辑态」（11-29 退役）：网格的真相六列都进文件、进撤销；内置列删不掉。",
              "行号反查什么时候放由上面说：问「哪几样东西建着」、说「放掉这一样的」。",
              "落定的门里不查几何规矩（开发时查，要管也归编辑引擎）。"]),
    dict(status="green", title="容器和撤销", span=1.25, where="src/document-model/undo 8 个 3,871 行（11-27 是 3,471）",
         body=["三种容器（JSON、定宽的表、字节）；一步、手势、预演；撤销重做；旧值只在这里。"],
         more=["自己记「谁指着这一行」：每个行号列一份反查，被问到才建、写格子时顺手改、上面说放就放。",
              "落定时排紧：拿表末尾的活行填这一步删出来的洞，步与步之间没有死行；存盘原样写。旧的「出编辑时整样排紧」退场。",
              "列上可以标「不进撤销记录」：派生的列一步之内照常记账，撤销时卸掉、从真相重装。"]),
]
YUAN_BOTTOM = [
    dict(status="green", title="部件和展开", span=1.3, where="src/document-model/expansion 10 个 1,309 行",
         body=["定义、部件、主人；部件不重号、不许摆出圈；九条部件的命令；实例表。"]),
    dict(status="green", title="管引用", where="src/document-model/dependency 4 个 308 行",
         body=["「什么是引用」只在这里说；整批改指；找孤儿。"]),
    dict(status="yellow", title="文件库", tag="新的线 · 没接图库和网盘", where="src/document-model/catsup-file 7 个 695 行 · 二进制的排法 5 个 853 行",
         body=["存、开一个包：JSON + 数组 + 原样的字节。格式号 12，对旧文件零兼容。",
               "已知有七种状态做得出来却存不出去。"]),
]

RULES = ("命令就是原子 · 号只在两次写之间有效 · 真相和派生分开：派生的不进文件、不进撤销记录 · 存储只跟改动量成正比，"
         "计算不必躲着整份（人按一下的事可以过一遍整个网格，每帧的事不行）· 角起头的边是真相的第六列 · 几何规则和底层动作照 Blender · 所见就是真相：切了两刀就是两张面 · "
         "行号只在边境（命令层）查一遍，元婴的容器是免疫系统的边界 · 新的线里的数学只走数学小库，随机只有一个带种子的来源")

TESTS = [
    dict(status="green", title="测试", where="test/ 323 个测试文件，脚本合计约 6.7 万行（含夹具和探针）",
         body=["必须绿的：类型检查 + 常驻三样（公共乱走、存了再开、红线）。每个想法配一条开发时每步对账的性质，挂在公共乱走上。"],
         new=["11-28 晚：全套 572 条全过、0 红，墙上 22 秒；新命令都带上了公共乱走（文档版和内存版对拍）。截图探针七个，开头收成一份共用的。"]),
]

# ───────────────────────── 排版 ─────────────────────────

body_w = W - 2 * PAD
y = 50
text(PAD, y, "三维：大局图", 30, bold=True)
text(PAD + 200, y, "2026-11-28 晚 · 自由建模的操作和零碎（上岸表第 9–15 件）做完、新程序上开发版之后", 17, "#444")
y += 28
text(PAD, y, "主线 main 的 5527a3a1（新程序已合进主线，开发版 v0.19.115 = 新程序；正式版还是旧程序）· 给人看大局用，和代码不一致时信代码", 13.5, "#444")
y += 22
text(PAD, y, "格子第二行 = 那个目录的文件数和行数（不算测试），只是指路，不代表分量 · 蓝字 = 有多少设计 · 这张图只画现在是什么样，要做的事不在图上", 13.5, "#444")
y += 18
lx = PAD
for k in ["green", "yellow", "orange", "grey"]:
    fill, stroke, tag = STATUS[k]
    dash = ' stroke-dasharray="4 3"' if k == "none" else ""
    svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="{fill}" stroke="{stroke}"{dash}/>')
    text(lx + 25, y + 14, tag, 13)
    lx += 40 + tw(tag, 13)
svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="#fff" stroke="{CHANGED}" stroke-width="2.5"/>')
text(lx + 25, y + 14, "红框、红字 ▲ = 11-28 下午那张图（八件事做完）之后变了的", 13, CHANGED)
y += 30
svg.append(f'<line x1="{PAD}" y1="{y + 9}" x2="{PAD + 36}" y2="{y + 9}" stroke="#2b62b8" stroke-width="3"/>')
text(PAD + 44, y + 14, "蓝色往下：让它做一件事", 13, "#2b62b8")
svg.append(f'<line x1="{PAD + 230}" y1="{y + 9}" x2="{PAD + 266}" y2="{y + 9}" stroke="#c2571a" stroke-width="3"/>')
text(PAD + 274, y + 14, "橙色往上：结果传回来（元婴报哪里变了 → 照账补、重画 → 画面回到页面）", 13, "#c2571a")
y += 44

DOWN, UP = "#2b62b8", "#c2571a"  # 照 11-27 那张图：蓝往下 = 让它做一件事，橙往上 = 结果传回来


def vflow(x, y0, y1, color, label, anchor):
    """一根竖箭头，从 y0 指到 y1（y1 < y0 = 往上）；字在箭头旁边。"""
    up = y1 < y0
    svg.append(f'<line x1="{x}" y1="{y0}" x2="{x}" y2="{y1 + (8 if up else -8)}" stroke="{color}" stroke-width="3"/>')
    tip = f"M {x - 7} {y1 + 10} L {x} {y1} L {x + 7} {y1 + 10} Z" if up else f"M {x - 7} {y1 - 10} L {x} {y1} L {x + 7} {y1 - 10} Z"
    svg.append(f'<path d="{tip}" fill="{color}"/>')
    tx = x + 14 if anchor == "start" else x - 14
    text(tx, (y0 + y1) / 2 + 5, label, 13, color, anchor=anchor)


def stack(boxes, x, w, y):
    """一列格子竖着排；返回总高。"""
    y0 = y
    for b in boxes:
        h = box_height(b, w)
        draw_box(b, x, y, w, h)
        y += h + GAP
    return y - y0 - GAP


section_title(y, "人怎么进来动手", "不管从哪种方式进来，改数据都只经命令这一个入口；做不成就说一句，什么都不变")
y += 14
y += row(ENTRY, PAD, body_w, y)
vflow(PAD + 70, y + 4, y + 44, DOWN, "改：命令进编辑引擎，一条命令就是一个原子", "start")
vflow(W - PAD - 70, y + 44, y + 4, UP, "画好的画面显示在页面上；工具要点中什么、吸到哪也问读的系统", "end")
y += 52

# 同一层的各家系统：编辑的、读的，各是一家，互不依赖、之间没有箭头（user 11-28 晚纠正：编辑和显示是同层的不同系统）
section_title(y + 10, "各家系统：同一层，互不依赖", "编辑的和读的各是一家；独有的知识住在自己里面，对外只交一份登记（命令、规矩、算出来的数据、工具）；谁也不经过谁")
y += 24
sys_top = y
inner_x, inner_w = PAD + 16, body_w - 32
y += 30
text(inner_x, y - 8, "编辑引擎：改数据（只经命令、只经元婴写）", 15, "#1b1b1b", True)
y += row(ENGINES, inner_x, inner_w, y) + 30
text(inner_x, y - 8, "读的系统：显示、吸附（只读，不写）", 15, "#1b1b1b", True)
y += row(READ, inner_x, inner_w * 0.62, y) + 16
svg.append(f'<rect x="{PAD}" y="{sys_top}" width="{body_w}" height="{y - sys_top}" rx="12" fill="none" stroke="#2a62b8" stroke-width="2" stroke-dasharray="8 5"/>')

# 底下两样并排：左 = 元婴，右 = 算出来的数据（中间服务）。各家系统两样都直接读（user 11-28 深夜：「各家系统应该同时读元婴和derived data」）
HGAP = 96
LW = body_w * 0.68
RX, RW = PAD + LW + HGAP, body_w - LW - HGAP
band = y
vflow(PAD + 70, band + 6, band + 62, DOWN, "命令：改数据只有经元婴这一条路", "start")
vflow(PAD + LW - 70, band + 62, band + 6, UP, "元婴每次写完报一份账（哪样东西的哪里被写过）；各家直接读真相、照账重画", "end")
vflow(RX + 50, band + 62, band + 6, UP, "各家直接问算出来的数据", "start")
y += 74

section_title(y + 10, "元婴：保证文件模型的正确性（不管几何对不对）", "")
text(RX, y + 10, "算出来的数据：中间服务", 21, "#1b1b1b", True)
y += 24
text(PAD, y + 4, "lib/ 里除去名单和共用小库约 9,200 行（下午那张图之后没变）· 加一个口、改一个名字都要你批 · 从下往上一层搭一层", 13, "#555")
for k, l in enumerate(wrap("从元婴的真相算出来，不进文件、不进撤销记录；照元婴报的账补；谁要就来问。", 13, RW)):
    text(RX, y + 4 + 18 * k, l, 13, "#555")
y += 44
frame_top = y
yin = y + 16
yi_x, yi_w = PAD + 16, LW - 32
yin += row(YUAN_TOP, yi_x, yi_w, yin) + GAP
yin += row(YUAN_BOTTOM, yi_x, yi_w, yin) + 14
for l in wrap("几条全局的规矩：" + RULES, 13.5, yi_w - 20):
    yin += 20
    text(yi_x + 10, yin, l, 13.5, "#5a3d00")
yin += 16
svg.append(f'<rect x="{PAD}" y="{frame_top}" width="{LW}" height="{yin - frame_top}" rx="12" fill="none" stroke="#6b4fa0" stroke-width="2.5"/>')
mid_h = stack(MIDDLE, RX, RW, frame_top)
# 横着的橙箭头：元婴报账 → 算出来的数据照账补
ay = frame_top + 120
x0, x1 = PAD + LW + 8, RX - 8
svg.append(f'<line x1="{x0}" y1="{ay}" x2="{x1 - 8}" y2="{ay}" stroke="{UP}" stroke-width="3"/>')
svg.append(f'<path d="M {x1 - 10} {ay - 7} L {x1} {ay} L {x1 - 10} {ay + 7} Z" fill="{UP}"/>')
text((x0 + x1) / 2, ay - 26, "报账", 13, UP, anchor="middle")
text((x0 + x1) / 2, ay - 10, "照账补", 13, UP, anchor="middle")
y = max(yin, frame_top + mid_h) + 40

section_title(y, "测试", "")
y += 14
y += row(TESTS, PAD, body_w * 0.5, y) + 30

text(PAD, y, "旁注：lib 46 个 10,540 行 · src 675 个 102,647 行（其中旧的画画 23,200、老的编辑器 21,500、老的两个内核 11,200）· 数法 = .ts、不含测试，2026-11-28 晚在 main 的 5527a3a1 上数的。", 12.5, "#555")
y += 20
text(PAD, y, "没画的：要做的事（在上岸之前那张表里）、讨论的细节（在计划页和列的登记册里）。画的人：Claude Opus 5.5，2026-11-28（晚上重画一次）；生成脚本 = ai-docs/20261128-big-picture.gen.py。", 12.5, "#555")
y += 30

H = int(y)
head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
        "font-family=\"'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif\">"
        f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>')
out = Path(__file__).with_name("20261128-big-picture.svg")
out.write_text(head + "\n" + "\n".join(svg) + "\n</svg>\n", encoding="utf-8")
print(out, W, H)
