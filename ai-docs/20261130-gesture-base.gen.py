#!/usr/bin/env python3
# 三维（CatsUp）自由建模的统一手势基座：交互定义图（讨论稿）
# created 2026-11-30 by Claude Opus 5.5 · 讨论记录 = ai-docs/talks/20261130-gesture-base.md
# 改图改这个脚本，再跑：python3 20261130-gesture-base.gen.py  → 同名 .svg
from pathlib import Path
from xml.sax.saxutils import escape

W = 1400
FONT = "'Noto Sans CJK SC','Source Han Sans SC','PingFang SC','Microsoft YaHei',sans-serif"
ST = {  # 状态：边框色、底色、标签
    "定": ("#2e7d32", "#e8f5e9", "定"),
    "倾": ("#b26a00", "#fff3e0", "倾向"),
    "待": ("#757575", "#f2f2f2", "待定"),
}
out: list[str] = []


def rect(x, y, w, h, fill="#fff", stroke="#999", sw=1.2, r=8, dash=False):
    d = ' stroke-dasharray="6 4"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def text(x, y, s, size=15, color="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>')


def wrap(s, n):
    """按宽度折行：中文算 1、ASCII 算 0.55；英文单词和数字不从中间断；行首不放标点。"""
    import re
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
    for i, ln in enumerate(wrap(s, n)):
        text(x, y + i * lh, ln, size, color, weight)
    return len(wrap(s, n)) * lh


def chip(x, y, st):
    c, bg, lab = ST[st]
    w = 14 * len(lab) + 10
    rect(x, y - 14, w, 19, bg, c, 1, 9)
    text(x + w / 2, y, lab, 12, c, "bold", "middle")
    return w


def section(y, title, sub=""):
    text(30, y, title, 22, "#111", "bold")
    if sub:
        text(30 + 23 * len(title) + 16, y, sub, 14, "#666")
    out.append(f'<line x1="30" y1="{y + 10}" x2="{W - 30}" y2="{y + 10}" stroke="#ccc"/>')
    return y + 30


def table(x, y, cols, rows, rh=46, head_h=34, size=13):
    """cols = [(标题, 宽, 每行字数)]；rows = [(状态, [格...])]，格以 '?' 开头 = 待定（灰）。"""
    cx = x
    tw = sum(c[1] for c in cols)
    rect(x, y, tw, head_h, "#37474f", "#37474f", 1, 0)
    for t, w, _ in cols:
        text(cx + 8, y + 22, t, 13, "#fff", "bold")
        cx += w
    yy = y + head_h
    for st, cells in rows:
        c, bg, _ = ST[st]
        rect(x, yy, tw, rh, bg, "#ddd", 1, 0)
        cx = x
        for (t, w, n), cell in zip(cols, cells):
            grey = cell.startswith("?")
            s = cell[1:] if grey else cell
            lines = wrap(s, n)
            for i, ln in enumerate(lines[:3]):
                text(cx + 8, yy + 18 + i * 16, ln, size, "#888" if grey else "#222")
            cx += w
        yy += rh
    return yy


out_head = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="__H__" viewBox="0 0 {W} __H__" font-family="{FONT}">',
            f'<rect width="{W}" height="__H__" fill="#fbfbf8"/>']

y = 48
text(30, y, "三维 · 自由建模的统一手势基座（讨论稿）", 30, "#111", "bold")
y += 28
text(30, y, "2026-11-30 · Claude Opus 5.5 画 · 讨论记录 ai-docs/talks/20261130-gesture-base.md · 头脑风暴阶段，没立案", 14, "#666")
y += 26
lx = 30
for st, desc in (("定", "user 拍了"), ("倾", "AI 的提案，没拍"), ("待", "还开着")):
    lx += chip(lx, y, st) + 6
    text(lx, y, desc, 13, "#444"); lx += 14 * len(desc) + 24
y += 30

# ── 一、层次
y = section(y, "一、层次", "人在最上面，系统在最下面；每一层只认识下面那一层")
layers = [
    ("输入范式", "用户模型，不是程序里的机制", "键鼠快捷 · 键鼠直观 · 平板和笔 · 虚拟鼠标 · VR 手柄 · 指令接口（MCP）", "定"),
    ("输入抽象层", "把设备翻成工具读得懂的东西；认设备、推出可能的范式", "看设备能做什么：悬停 / 轻重 / 修饰键 / 右键 / 点击；推出的范式只改呈现、不改规则", "倾"),
    ("工具", "状态机：读输入、管 gizmo、决定发起哪个手势", "一个栈：底下是常驻的那把，快捷键临时拿起的压在上面，做完放下", "定"),
    ("手势", "一次连续操作（词典）", "里面反复预演命令，最后落定成一步，或者取消", "定"),
    ("命令", "和系统说话用的（像 MCP、Blender 的 Python API）", "名字 + 参数；筑基做的就是它；MCP 直接从这一层进", "定"),
]
bw, gap = 254, 12
for i, (name, one, two, st) in enumerate(layers):
    x = 30 + i * (bw + gap)
    c, bg, _ = ST[st]
    rect(x, y, bw, 150, bg, c, 1.6)
    text(x + 12, y + 28, name, 19, "#111", "bold")
    h1 = para(x + 12, y + 52, one, 17, 13, "#333")
    para(x + 12, y + 52 + h1 + 6, two, 18, 12, "#555", 16)
    if i < len(layers) - 1:
        ax = x + bw
        out.append(f'<path d="M{ax + 1} {y + 75} l{gap - 3} 0" stroke="#555" stroke-width="2" marker-end="url(#arr)"/>')
y += 150 + 16
para(30, y + 4, "E 命令不是 E 工具：按 E = 临时拿起「挤出」这把工具、对选区立刻起手；点工具栏的挤出 = 一直拿着、等人在模型上按。两条路最后跑同一个手势、同一条命令。", 92, 14, "#333")
y += 46

# ── 二、两种模式
y = section(y, "二、一条指令的两种模式", "官方用语：快捷键模式 / gizmo 模式")
cols = [("", 150, 10), ("快捷键模式", 590, 42), ("gizmo 模式", 590, 42)]
rows = [
    ("定", ["从哪进", "快捷键 · 空格搜索（回车，默认这个模式，可切）· 右键菜单 · 马后炮上的钮", "工具栏；搜索里切到这个模式"]),
    ("定", ["对谁做", "立刻对选区做", "先选好、在工具里选、或者直接拖光标下那个（预选）"]),
    ("定", ["量怎么给", "键鼠：挪鼠标（不按键）；平板：出把手给人拖", "拖 gizmo / 把手；直接拖图元时没有 gizmo"]),
    ("定", ["做完", "放下，回到原来那把工具（栈）", "一直拿着，接着做下一块"]),
    ("定", ["工具栏上", "顶上画空心框", "实心框"]),
]
y = table(30, y, cols, rows, rh=34) + 30

# ── 三、全局规则
y = section(y, "三、全局规则", "能写成全局的都不归工具管；工具只填第四节那张表")
rules = [
    ("定", "拖的手势：松手 / 抬笔就落定；Esc 取消。"),
    ("定", "多步手势：再点一下最后那个点就完成；回车也完成（空格不是确认）；Esc 取消；笔抬起 = 全部落定。"),
    ("定", "对齐按什么时候改：手势外改 = 实心，常驻；手势中改 = 空心，只管这一下，结束就复原。和用哪种输入无关。"),
    ("倾", "混着几种图元：看点的是哪个（右键点在面上 = 面的命令，选区里同种的一起做，别的种类不参与、说一句）；快捷键起手用光标下预选的那个。11-30 改口，原来拍的「按最高维」撤回。"),
    ("倾", "右键按点在哪分：点在选区上 = 对选区；点在没选的图元上 = 对它；点空白 = 对这一层 / 场景（加东西、粘贴、全选）。"),
    ("定", "预选高亮：光标停着就亮出「按下去会作用在谁」；拾取（多步工具里吸到的点、边）用另一种清楚的样子。"),
    ("定", "快捷键只对齐「按哪个键发起哪条指令」（照 Blender）；手势里怎么读输入归我们的设计。"),
    ("定", "直观的那一路不用键盘能做全量：每条命令登记一个不靠键盘的入口，生成清单给人看，红了不拦；命令、马后炮、对齐选项默认下架，一个一个上。"),
    ("定", "gizmo：挪鼠标定量（快捷键模式）、直接拖图元，都不出；先选好再进工具、拖把手定量，出。平板上的快捷键模式没法挪鼠标，也出把手。"),
    ("定", "点中已选着的图元（不拖、不按修饰键）= 选区不变、弹选择小窗（同意）；只在「选」里、再点一下关是提案。"),
    ("定", "点击和拖动要分得非常清楚（输入抽象层的事），特别是笔的误滑；不报压感的笔也要兜住。怎么分、怎么兜还没定。"),
]
for st, s in rules:
    chip(30, y + 2, st)
    h = para(90, y + 2, s, 82, 14, "#222")
    y += max(h, 22) + 6
y += 18

# ── 四、工具表
y = section(y, "四、工具表", "工具栏上的工具；每把只填这几格，不写自己的读法")
cols = [("工具", 120, 8), ("对谁做", 300, 22), ("拖一下 / 多步", 140, 10), ("gizmo / 把手", 230, 17), ("按在图元上拖", 250, 18), ("按在空白处拖", 150, 11), ("备注", 150, 11)]
rows = [
    ("定", ["选", "编辑选区", "拖一下", "没有", "框", "框", "?点已选的弹小窗"]),
    ("定", ["变换", "选区", "拖一下", "三合一（移动旋转缩放）", "框（要挪拖 gizmo）", "框", "三个 gizmo 合租一格"]),
    ("定", ["Tweak", "按在已选的上 = 整块选区；没选的 = 只它自己，选区不变", "拖一下", "没有", "挪", "框", "?放哪一格没定"]),
    ("倾", ["挤出", "先选好 = 选区；直接拖 = 光标下亮着的面", "拖一下", "选好时出把手；直接拖没有", "挤出它", "框", "两个工作台都叫挤出（定）"]),
    ("待", ["刀", "?光标下的边、面", "多步", "没有", "?下点", "?", "再点最后一个点完成"]),
    ("待", ["面", "?点（选几个点连成面）", "?多步", "没有", "?", "?", "在工具栏（定）"]),
    ("待", ["加", "?光标下的面 / 地面", "多步（底、高）", "?", "?", "?", "F 矩形、C 圆是不是变体"]),
    ("待", ["环切", "预选的那一圈边", "点一下", "没有（悬停预览）", "?", "?", "要（定）"]),
    ("待", ["插入 / 倒角", "选区，看点的是哪个", "拖一下", "?圆圈把手", "?", "?", "合不合租没定"]),
    ("待", ["橡皮", "擦过的", "拖一下", "没有", "擦", "?", ""]),
]
y = table(30, y, cols, rows, rh=40) + 12
para(30, y + 8, "Blender 对照（源码核过）：拿着带 gizmo 的工具时，gizmo 以外的拖默认交给「选」（框选）；插入、倒角这类工具在选区中心出一个圆圈把手，从菜单或快捷键叫的同一个操作没有 gizmo。SketchUp：推拉悬停的面会亮，已选着的面优先。", 96, 13, "#555")
y += 70

# ── 五、对齐 + 六、三种高亮（并排）
y0 = section(y, "五、对齐：实心和空心", "")
cols = [("范式", 170, 12), ("手势外改 → 实心常驻", 230, 17), ("手势中改 → 空心这一下", 230, 17)]
rows = [
    ("定", ["键鼠快捷", "点右上角", "按轴键、按住 Ctrl"]),
    ("定", ["键鼠直观 / 虚拟鼠标", "点右上角", "点右上角"]),
    ("定", ["平板和笔", "点右上角", "另一只手点右上角"]),
]
ye = table(30, y0, cols, rows, rh=34)
para(30, ye + 22, "对齐选项全在右上角，和马前炮分开（定）。11-13 的「快捷键按的锁是空心」是这条的前身。", 44, 13, "#555")
ye += 60

x6 = 700
text(x6, y, "六、三种高亮", 22, "#111", "bold")
hl = [
    ("选区", "选中了哪些东西（词典）。存在图元的 select 列里。", "定", "#1565c0"),
    ("预选（preselect）", "光标停着时，亮出「按下去会作用在谁」。不存，只是显示。名字取自 Blender 代码。", "定", "#ef6c00"),
    ("拾取高亮", "多步工具里这一下吸到 / 拾到的点、边、面。要清楚。", "定", "#6a1b9a"),
]
yy = y0
for name, desc, st, col in hl:
    rect(x6, yy, 670, 62, "#fff", col, 2)
    text(x6 + 14, yy + 26, name, 17, col, "bold")
    chip(x6 + 600, yy + 26, st)
    para(x6 + 14, yy + 48, desc, 44, 13, "#333")
    yy += 72
y = max(ye, yy) + 20

# ── 七、各管哪一刻
y = section(y, "七、各个面板管哪一刻", "小窗是注意力的聚焦点，马后炮兜底")
panels = [
    ("选择小窗", "现在、这里", "对眼前这个最常用的几样：扩一圈、缩一圈、连着的一整块（L）、一圈、一环、反选、只留这一个、取消这一个", "倾"),
    ("马前炮", "下一个手势之前", "会改变下一个手势怎么读、怎么做的设置（软选择、对称、刀的选项）；不放对齐", "倾"),
    ("右上角", "常驻", "对齐选项全部在这里（定）；默认下架，一个一个上", "定"),
    ("马后炮", "刚落定的那一步", "只放这一步命令的参数，用来改它；可以折叠更碎的东西；默认下架，一个一个上", "倾"),
]
pw = (W - 60 - 3 * 14) / 4
for i, (name, when, what, st) in enumerate(panels):
    x = 30 + i * (pw + 14)
    c, bg, _ = ST[st]
    rect(x, y, pw, 150, bg, c, 1.6)
    text(x + 12, y + 28, name, 18, "#111", "bold")
    chip(x + pw - 60, y + 26, st)
    text(x + 12, y + 52, "管：" + when, 14, c, "bold")
    para(x + 12, y + 76, what, 22, 13, "#333", 18)
y += 150 + 50

# ── 八、开着的
y = section(y, "八、还开着的", "")
opens = [
    "混着几种图元：看点的是哪个（11-30 改口），快捷键起手、光标下没东西时怎么办",
    "插入 / 倒角合不合租（和上一条一起想）",
    "Tweak 放哪一格；卷尺进不进工具栏；对称开关放马前炮",
    "选择小窗的内容、和马后炮怎么分；硬表面的双击 / 三击以后对齐",
    "没有鼠标时的确认：「再点最后一个点」定了，固定位置的「好」没定（不用浮钮）",
    "阵列一个命令一个命令磨；硬表面以后对齐，现在设计时要估计它",
]
for s in opens:
    chip(30, y + 2, "待")
    para(100, y + 2, s, 84, 14, "#333")
    y += 26
y += 20

H = int(y)
defs = '<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#555"/></marker></defs>'
svg = "\n".join([h.replace("__H__", str(H)) for h in out_head] + [defs] + out + ["</svg>"])
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
print("wrote", H)
