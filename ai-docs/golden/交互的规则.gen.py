#!/usr/bin/env python3
# 生成 ai-docs/golden/交互的规则.svg —— 三维的交互照什么规矩：工具分几种、默认选择行为、快捷工具的两种范式、底座的规则、左栏。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-11-30 by Claude Opus 5.5（当时叫 ai-docs/20261130-gesture-base：「交互的大局（讨论稿）」，带「定 / 倾向 / 待定」三色）。
# 2026-12-06 Claude Fable 5.2 搬进 golden 整理（user 12-05：「捞进golden的不如整理重写对齐一下」）：
#   只留定了、并且程序里现在是这样的；三色的状态、还开着的那一节、VR 那一节、硬表面那一排左栏（老程序的）拿掉了。
#   每一格对过的：src/user-space/tools/（tool.ts、base.ts 的头、default-selection.ts 的头、transform.ts）、src/freeform/tools/（每把工具的 kind 和把手）、
#   src/controller/placement.ts（左栏的分组）、keymap.ts（键）、tool-options.ts（上条的选项）、src/user-space/input-abstraction/devices.ts（范式）、三维仓 CLAUDE.md 第二节。
#   讨论的经过 = ai-docs/talks/20261130-gesture-base.md；整理之前的那一版在 git 历史里（ai-docs/20261130-gesture-base.svg）。
from pathlib import Path
from xml.sax.saxutils import escape
import re

W = 1400
FONT = "'Noto Sans CJK SC','Source Han Sans SC','PingFang SC','Microsoft YaHei',sans-serif"
out: list[str] = []


def rect(x, y, w, h, fill="#fff", stroke="#999", sw=1.2, r=8, dash=False):
    d = ' stroke-dasharray="6 4"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def text(x, y, s, size=15, color="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>')


def wrap(s, n):
    """按宽度折行：中文算 1、ASCII 算 0.55；英文单词和数字不从中间断；行首不放标点。"""
    toks = re.findall(r"[A-Za-z0-9_./\-+%°]+|\s|.", s)
    wd = lambda t: sum(0.55 if ord(c) < 128 else 1 for c in t)
    lines, cur, cw = [], "", 0.0
    for t in toks:
        tw = wd(t)
        if cw + tw > n and cur and t not in "，。；：、）」":
            lines.append(cur.rstrip()); cur, cw = "", 0.0
            if t == " ":
                continue
        cur += t; cw += tw
    if cur:
        lines.append(cur.rstrip())
    return lines


def para(x, y, s, n, size=14, color="#222", lh=None, weight="normal"):
    lh = lh or size + 6
    ls = wrap(s, n)
    for i, ln in enumerate(ls):
        text(x, y + i * lh, ln, size, color, weight)
    return len(ls) * lh


def section(y, title, sub=""):
    text(30, y, title, 22, "#111", "bold")
    if sub:
        text(30 + 23 * len(title) + 16, y, sub, 14, "#666")
    out.append(f'<line x1="30" y1="{y + 10}" x2="{W - 30}" y2="{y + 10}" stroke="#ccc"/>')
    return y + 30


def table(x, y, cols, rows, head_h=34, size=13):
    """cols = [(标题, 宽, 每行字数)]；rows = [[格...]]，一行里第一格以 '~' 开头 = 这一行是灰的（程序里现在没有）。行高照最多的那一格。"""
    tw = sum(c[1] for c in cols)
    rect(x, y, tw, head_h, "#37474f", "#37474f", 1, 0)
    cx = x
    for t, w, _ in cols:
        text(cx + 8, y + 22, t, 13, "#fff", "bold"); cx += w
    yy = y + head_h
    for k, cells in enumerate(rows):
        grey = cells[0].startswith("~")
        cells = [cells[0][1:] if grey else cells[0], *cells[1:]]
        lines = [wrap(c, n) for (_, _, n), c in zip(cols, cells)]
        rh = max(len(l) for l in lines) * 16 + 14
        rect(x, yy, tw, rh, "#f2f2f2" if grey else ("#ffffff" if k % 2 == 0 else "#f7f9fa"), "#ddd", 1, 0)
        cx = x
        for (t, w, n), ls in zip(cols, lines):
            for i, ln in enumerate(ls):
                text(cx + 8, yy + 19 + i * 16, ln, size, "#8a8a8a" if grey else "#222")
            cx += w
        yy += rh
    return yy


y = 48
text(30, y, "三维 · 交互的规则", 30, "#111", "bold")
y += 28
text(30, y, "人怎么用、工具照什么规矩办事。只留定了、并且程序里现在是这样的；灰的一行 = 有这个名字，程序里现在没有。as-of 2026-12-06（新程序，只有自由建模）。", 14, "#666")
y += 21
text(30, y, "模块和接线在《交互系统的代码架构》；还开着的问题在 UX 表（ai-docs/20261130-ux-todo.md）；讨论的经过在 ai-docs/talks/20261130-gesture-base.md。", 14, "#666")
y += 21
text(30, y, "加一把左栏的工具之前另读 ai-docs/20261202-mode-tool-conventions.md。", 14, "#666")
y += 34

# ── 一、层次
y = section(y, "一、层次", "人在最上面，系统在最下面；每一层只认识下面那一层")
layers = [
    ("输入范式", "用户模型，不是程序里的机制", "六种（名字 user 11-30 定）：键鼠快捷、键鼠直观、平板和笔、虚拟鼠标、VR 手柄、指令接口（MCP）。后两种程序现在认不出来。"),
    ("输入抽象层", "把设备翻成工具读得懂的东西", "认设备；点和拖只在这里分；笔的重按在这里认。范式只改呈现、不改规则。"),
    ("工具", "读输入、管把手、决定发起哪个手势", "常驻的模式工具 + 做完或取消就退出的快捷工具；不认的那一下归默认选择行为。"),
    ("手势", "一次连续操作", "里面反复预演命令，最后落定成一步，或者取消。"),
    ("命令", "和系统说话用的", "名字 + 参数。改数据只经命令这一个入口；做不成就说一句，什么都不变。"),
]
bw, gap = 254, 12
for i, (name, one, two) in enumerate(layers):
    x = 30 + i * (bw + gap)
    rect(x, y, bw, 150, "#eef4f8", "#455a64", 1.6)
    text(x + 12, y + 28, name, 19, "#111", "bold")
    h1 = para(x + 12, y + 52, one, 17, 13, "#333")
    para(x + 12, y + 52 + h1 + 6, two, 18, 12, "#555", 16)
    if i < len(layers) - 1:
        out.append(f'<path d="M{x + bw + 1} {y + 75} l{gap - 3} 0" stroke="#555" stroke-width="2" marker-end="url(#arr)"/>')
y += 150 + 22
h = para(30, y, "工具类型和工具类型变体（user 12-02 定）：工具类型 = 一种叫得出名字的操作在界面上的做法（挤出、刀、环切）；工具类型变体 = 它在某一种进法下的那一份——模式工具的变体（左栏上拿的）、快捷工具的变体（快捷键、右键进来，做完或取消就退出）。每个变体明写自己是下面哪一种，底座只照明写的办事。按 E = 挤出的快捷工具的变体，对选区立刻起手；点左栏的挤出 = 挤出的模式工具的变体，一直拿着。两条路跑同一个手势、同一条命令、同一行工具选项。", 96, 14, "#333")
y += h + 24

# ── 二、工具分几种
y = section(y, "二、工具分八种", "模式工具五种（名字和分法 user 11-30 定）、快捷的三种；边界看「活多久」，不看有没有把手")
cols = [("种类", 250, 17), ("从哪进", 170, 12), ("对谁做", 330, 24), ("怎么定量", 240, 17), ("活多久", 130, 9), ("现在的工具", 220, 16)]
rows = [
    ["①a 选择和 Gizmos 模式工具", "左栏", "选区；按在把手上 = 对选区，别的那一下 = 默认选择行为", "拖把手", "常驻", "选择、变换"],
    ["~①b 锁定选区的 Gizmos 模式工具", "左栏", "选区锁着：把手以外不改选区", "拖把手", "常驻", "现在没有一把工具是这一种"],
    ["~②a 锁定选区指令式模式工具", "左栏", "有选区 = 锁着整个选区，按在哪都是基准点", "多步：点基准点、点目标点", "常驻", "现在没有一把工具是这一种"],
    ["②b 立即选择指令式模式工具", "左栏", "点一下 = 普通的选区操作；按住拖 = 这把工具的事：拖到选区上 = 整个选区，不然 = 拖到的那个。写了把手的，这一层有选区就挂着", "按住拖，或者拖把手", "常驻", "挪、复制、挤出、插入、倒角、环切（环切点一下 = 切在正中）"],
    ["②c 无需选区的直接指令式模式工具", "左栏", "不看选区，每一下都归工具", "多步一下一下点，或者拖", "常驻", "刀、面、创建、橡皮"],
    ["③ 基于选区的快捷工具", "快捷键、右键", "选区；这一层没有选区 = 进不去，提示行说一句", "看范式（第三节）", "一次", "G R S、Shift+D、E、I、Ctrl+B"],
    ["④ 直接指令式快捷工具", "快捷键、右键", "进来不起手，等下一下按下；那一下只问它", "同它的模式工具的变体", "一次", "K、Ctrl+R、面、创建（Shift+A）"],
    ["⑤ 基于选区的即时命令", "快捷键、右键", "选区，或者右键点中的那个", "没有：用默认的量做完，量在马后炮里改", "一步，不进手势", "F、M、J、X；右键里全是它"],
]
y = table(30, y, cols, rows) + 16
h = para(30, y + 4, "模式工具常驻、数量少；快捷工具做完或取消就退出、数量多。进着快捷工具时，左栏末尾长出一格空心的（没进着不画、不占位）；点左栏任何一格、Esc、右键 = 退出快捷工具，手上的模式工具一直没动。同一个工具类型的两个变体不一定同类：挤出 ②b / E ③；环切 ②b / Ctrl+R ④。⑤ 不是工具。", 96, 14, "#333")
y += h + 26

# ── 三、两种范式
y = section(y, "三、快捷工具的两种范式", "看起手那一下的设备，不看工具（user 11-30）")
cols = [("起手那一下的设备", 300, 22), ("从哪进", 380, 28), ("范式", 660, 48)]
rows = [
    ["键盘", "快捷键", "键鼠快捷范式：③ 进来马上起手，不按键挪鼠标定量，按下 = 落定"],
    ["鼠标", "右键菜单里点的", "键鼠快捷范式"],
    ["笔、手指", "长按出来的右键菜单里点的", "gizmo 范式：③ 进来不起手，出这把工具那一家把手（助残 gizmo）；拖把手 = 起手，松手落定、退出；点把手 = 换朝向；点在把手以外 = 退出"],
]
y = table(30, y, cols, rows) + 14
h = para(30, y + 4, "④ 两种范式一样（本来就等下一下按下）。范式只在输入抽象层问（shortcutParadigmOf），工具不为它另写起手。空格搜索的键绑了、功能还没做；VR 没接。", 96, 14, "#333")
y += h + 26

# ── 四、底座的规则
y = section(y, "四、全局的规则", "能写成全局的都不归工具管；各把工具不写自己的落定、取消、选")
rules = [
    "一下按下归这把工具还是归默认选择行为，只在底座判，照变体明写的种类：①a 不认的那一下、②b 的点一下和空白处 → 默认选择行为；②c 每一下都归工具。",
    "快捷工具：③ 先查选区、马上起手；④ 进来不起手、等下一下按下。做完、取消、Esc、右键、点左栏 = 退出。手势里进不了快捷工具。",
    "即时命令、键表认出的动作、界面上点的项进同一个门：一下 = 一步、进撤销；做不成 = 什么都不变、提示行说一句。",
    "同一个工具类型的工具选项只有一份：模式工具的变体和快捷工具的变体读同一行。每项设置只有一个主人：一把工具一个配置组，几把工具共用的各一组（软选择、把手、拾取范围），吸附一组。",
    "拖的手势：松手 / 抬笔落定，Esc 取消。多步的手势：再点一下最后那个点 = 完成，回车也完成（空格不是确认），Esc 取消。笔抬起 = 全部落定；笔按住当中重按一下，要是最后一步 = 在那一点落定。",
    "空心 = 只管这一下，实心 = 常驻。手势外改一个选项 = 常驻；手势中改 = 只管这一下，手势结束复原。",
    "打数：手势里打数 + 回车 = 带着数落定。「量 /N」「量 *N」里的份数是什么意思各把工具自己定（挤出 = 节，插入 = 圈，倒角 = 段数，移动 / 旋转 / 缩放 / 复制 = 复制成几份）。落定后数字不自动进马后炮，回车才打开它的第一格。",
    "马后炮：刚落定的一步还能改的参数。历史最上面不是那一步了、起新手势、换工具 = 收起。再做一次上一步 = Shift+R：对现在的选区、照现在的参数再做一次。",
    "快捷键照 Blender，只对齐「按哪个键发起哪条指令」；手势里怎么读输入归我们的设计。模式工具不配快捷键，选择除外（W）；快捷键只发起快捷工具和即时命令。",
    "界面上一项旁边写的键 = 同一个工具类型或者同一个动作的键，从键表查，不手抄。格子上的键只有字母、数字和符号。",
    "右键里只放即时命令：点一下用默认的量做完。移动、旋转、缩放、切割不在右键里。右键装什么照点中的是什么分三份：这一层的图元、孩子、空处。栏照动作的种类分（编辑、部件、选择、这一层），不照点中的是部件还是图元分；一项出不出看它这一刻能不能做；排在哪一栏只在中心表写。",
    "预选：光标停着就亮出「按下去会作用在谁」。拾取高亮：多步工具里这一下吸到、拾到的点、边、面。",
]
for k, s in enumerate(rules):
    text(34, y + 2, f"{k + 1}", 14, "#455a64", "bold")
    h = para(64, y + 2, s, 92, 14, "#222")
    y += max(h, 22) + 7
y += 16

# ── 五、左栏
y = section(y, "五、左栏（自由建模）", "给没有键盘的人用的；一组 = 常驻的 + 用过才长出来的；栏上有空位时照写的先后先上屏；整条栏末尾一个「…」")
GROUPS = [
    ("第一组 · 露 1 格", ["选择", "变换 ▸", "橡皮"], ["复制", "创建"]),
    ("第二组 · 露 3 格", ["刀", "挤出"], ["环切", "倒角", "面", "插入", "桥接", "放样"]),
    ("第三组 · 露 1 格", [], ["边标注"]),
    ("第四组 · 露 2 格", ["卷尺", "坐标架"], ["量角器", "圆规"]),
]
NONE = {"桥接", "放样", "边标注", "卷尺", "坐标架", "量角器", "圆规"}
SQ, SG, GG = 62, 5, 28
x = 30
for gi, (title, pinned, pool) in enumerate(GROUPS):
    if gi:
        out.append(f'<line x1="{x - GG / 2}" y1="{y + 22}" x2="{x - GG / 2}" y2="{y + 18 + SQ}" stroke="#999" stroke-width="2"/>')
    text(x, y + 10, title, 12, "#666")
    for k, name in enumerate(pinned + pool):
        if k == len(pinned) and pool and pinned:
            out.append(f'<line x1="{x - 1}" y1="{y + 28}" x2="{x - 1}" y2="{y + 12 + SQ}" stroke="#bbb" stroke-dasharray="3 3"/>')
            x += 6
        g = name in NONE
        rect(x, y + 18, SQ, SQ, "#eeeeee" if g else ("#ffffff" if k < len(pinned) else "#f6f6f6"), "#bdbdbd" if g else "#607d8b", 1.4, 8, dash=g)
        text(x + SQ / 2, y + 18 + SQ / 2 + 5, name, 13, "#9e9e9e" if g else "#222", "bold" if k < len(pinned) else "normal", "middle")
        x += SQ + SG
    x += GG
y += 18 + SQ + 22
h = para(30, y, "粗字 = 常驻；细字 = 用过才长出来（第一组平时露着一格，没用过 = 复制）；虚线灰格 = 放置表里有位置、工具还没有。变换那一格带小三角，里面是变换和挪。选取的哲学（user 11-30）：自由建模是修改、生长和细化，所以第一组是选择、变换、橡皮、复制。", 96, 14, "#333")
y += h + 22

text(30, y, "每把工具", 16, "#111", "bold")
y += 12
cols = [("工具", 100, 7), ("模式工具的变体", 150, 10), ("快捷工具的变体", 190, 13), ("有选区时出的把手", 330, 24), ("备注", 570, 41)]
rows = [
    ["选择", "①a", "—（W 拿起它）", "没有", "这一下全归默认选择行为"],
    ["变换", "①a", "③ G / R / S", "变换那一整家：挪的箭头和小方块、转的环、缩的把手", "对 Selection 下指令：部件和图元一起动。把手的朝向、基准点、改轴在工具仪表盘"],
    ["挪", "②b", "—", "没有", "直接拖 = 移动拖到的那个；和变换合租一格"],
    ["复制", "②b", "③ Shift+D", "变换那一整家，中心画成圆圈加号", "拖箭头 = 复制一份挪开；拖环、小方块 = 复制一份再转、再缩"],
    ["橡皮", "②c", "—", "没有；有选区时出一张小页：删除、溶解", "擦过的；小三角里是橡皮和溶解的橡皮"],
    ["创建", "②c", "④ Shift+A 先选形状", "没有", "多步；滚轮 = 圆的段数"],
    ["刀", "②c", "④ K", "没有；等下一个刀点时出「完成」", "多步"],
    ["挤出", "②b", "③ E", "法向的箭头 + 圆点", "选区不是面 = 不出把手"],
    ["环切", "②b，点一下 = 切在正中", "④ Ctrl+R", "圆圈加号：按住拖 = 定在哪", "滚轮、PageUp / PageDown = 几刀；切完接着挪 = 沿边滑"],
    ["倒角", "②b", "③ Ctrl+B", "两根往外分的箭头", "对边和点；滚轮 = 段数"],
    ["面", "②c", "④", "没有；等下一个点时出「完成」", "一下一下点已有的点连成面；点回第一个点 = 合上"],
    ["插入", "②b", "③ I", "一圈环，往里往外都能拖", "只对面"],
]
y = table(30, y, cols, rows) + 30

# ── 六、默认选择行为
y = section(y, "六、默认选择行为", "只有一份；单击那几样照 Blender，双击、三击照 SketchUp（user 逐轮定的）")
cols = [("动作", 220, 16), ("做什么", 700, 51), ("照谁", 420, 30)]
rows = [
    ["点图元", "只选它", "Blender、SketchUp 都一样"],
    ["Shift 点", "加选；点中已经选着的 = 换成 Active，不去掉", "Blender（user 12-02 改）"],
    ["Ctrl 点", "最短路径，从 Active 起", "Blender"],
    ["Alt 点", "选一圈；Shift+Alt = 翻那一圈；Ctrl+Alt = 一环", "Blender"],
    ["双击", "点 = 它和相邻的点；边 = 一圈；面 = 面环。Shift / Ctrl 双击 = 加上 / 去掉", "SketchUp（11-30 定）"],
    ["三击", "连着的一整块", "SketchUp"],
    ["点空白", "全不选", "都一样"],
    ["拖", "框选或者套索，不分方向；Shift 加、Ctrl 减", "Blender（11-30 定）"],
    ["部件", "点 = 选这个部件；双击 = 选当前层级下所有同一定义（Shift / Ctrl 双击 = 加上 / 去掉）；进到里面 = 右键；双击空处 = 退一层（写视图，不是命令，不占撤销步）", "12-02、12-06 定"],
    ["笔、手指", "点 = 切换；框 = 加", "10-28 定"],
]
y = table(30, y, cols, rows) + 14
h = para(30, y + 4, "选区方式（自动 / 替换 / 多选）和拾取范围（点 / 线 / 面）常驻在工具仪表盘的条上。判法（user 12-02）：人一看就知道的不用披露；会让人觉得「为什么选不了、为什么上一个没了」的要披露。", 96, 14, "#333")
y += h + 26

# ── 七、屏幕上的几处
y = section(y, "七、屏幕上的几处", "各管一件事")
panels = [
    ("视口", "看着做", "模型、把手、预选、拾取高亮、吸附点和引导线、框选的圈。跟着选区的小页钉在选区旁边。"),
    ("左栏", "拿哪把工具", "模式工具；末尾一格 = 进着的快捷工具；带成员的格子有小三角。钮上有小字和键。"),
    ("工具仪表盘（右下）", "这把工具的选项", "条上几格 + 「…」。上条的 = 要常驻披露的；别的全部进「…」。马后炮叠在它上方，和工具选项分开。"),
    ("右键弹出", "即时命令", "几栏图标格子（工具调色盘）：编辑、部件（栏名「层次编辑」）、选择、这一层。推荐格照选区的样子挑；「更多 ›」在同一个窗里换一层。"),
    ("右上角", "视图", "导航控件：视图方块 + 平移、缩放的拖柄；浮窗的钮（参考小窗）。"),
]
pw = (W - 60 - 4 * 12) / 5
for i, (name, when, what) in enumerate(panels):
    x = 30 + i * (pw + 12)
    rect(x, y, pw, 176, "#eef4f8", "#455a64", 1.6)
    text(x + 12, y + 28, name, 16, "#111", "bold")
    text(x + 12, y + 52, "管：" + when, 13, "#455a64", "bold")
    para(x + 12, y + 76, what, 17, 13, "#333", 18)
y += 176 + 40

# ── 八、三种高亮
y = section(y, "八、三种高亮", "")
hl = [
    ("Selection", "选中了哪些东西。图元的 Selection 存在图元表的 select 列里；这一层直接选着的部件记在 view_layer.selected。", "#1565c0"),
    ("预选（preselect）", "光标停着时，亮出「按下去会作用在谁」。不存，只是显示。", "#ef6c00"),
    ("拾取高亮", "多步工具里这一下吸到、拾到的点、边、面。不存。", "#6a1b9a"),
]
hw = (W - 60 - 2 * 14) / 3
for i, (name, desc, col) in enumerate(hl):
    x = 30 + i * (hw + 14)
    rect(x, y, hw, 96, "#fff", col, 2)
    text(x + 14, y + 28, name, 17, col, "bold")
    para(x + 14, y + 52, desc, 30, 13, "#333", 18)
y += 96 + 34

h = para(30, y, "没画的：对齐（锁轴、取整、吸附）——工具仪表盘上现在有吸附的总开关、吸到几何、取整和锁轴的披露，规矩这几天还在改，定下来再进这张。VR 里怎么做（没接）。每把工具的手感细节（在程序和 ai-docs/20261202-mode-tool-conventions.md）。", 96, 13, "#666")
y += h + 8
text(30, y + 6, "生成脚本 = 同名的 .gen.py。2026-11-30 Claude Opus 5.5 画；2026-12-06 Claude Fable 5.2 整理进 golden。", 13, "#666")
y += 30

H = int(y)
defs = '<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#555"/></marker></defs>'
svg = "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{FONT}">', f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>', defs] + out + ["</svg>"])
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
print("wrote", H)
