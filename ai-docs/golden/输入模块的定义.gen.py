# 生成 ai-docs/golden/输入模块的定义.svg —— 输入模块（输入抽象层）的定义：吃进哪些设备、交出什么、问进来的是什么、VR 怎么接。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-11 by Claude Opus 5.5。user 12-11：「先画一个新的svg，进golden，就是【输入模块的定义图】，仿照其他的架构图画，看一下输入模块吃的什么设备，然后输出的是什么，需要想一下以后vr怎么办」
#   「其实能不能输入的抽象层输出的不是鼠标对齐的，而是语义？鼠标也换成语义？」「所以是工具告诉你解读方法？」
# 这张是定义（要成为的样子）：实框 = 现在程序里有的；虚框 = 定义里有、程序里还没有（照《绘制子系统》用虚框的先例）。每格里「现在：」后面写程序现在的样子。
# 来源：src/user-space/input-abstraction/（index、press、phonology）、src/user-space/input-devices/（dom、pen、devices、wheel、keyboard-input-router、context-menu、device-model）、src/user-space/tools/base.ts、
#   src/user-space/interaction/kernel.ts、src/controller/stance.ts、src/controller/hard-press.ts；
#   原话：ai-docs/20261113-freeform-pen-grammar.md 第一节（笔的三条）、ai-docs/talks/20261130-gesture-base.md（六种交互范式、层次）、
#   ai-docs/20260907-vr-input-reflection.md（VR：一条语义路径、射线 + 度量）；讨论记录 ai-docs/talks/20261211-pen-input-logic-model.md。
import html, os

W = 1560
PAD = 24
BLUE, ORANGE, GREEN, GRAY, RED = "#1f5fbf", "#c8660a", "#2e7d32", "#666", "#b03030"
out = []
def esc(s): return html.escape(s, quote=True)
def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
def wrap(s, width_px, size):
    """照宽度折行：中文算 1 个字宽，ASCII 算 0.56。"""
    lines, cur, w = [], "", 0.0
    limit = width_px / size
    for ch in s:
        cw = 0.56 if ord(ch) < 128 else 1.0
        if w + cw > limit and cur:
            lines.append(cur); cur, w = "", 0.0
        cur += ch; w += cw
    if cur: lines.append(cur)
    return lines

TITLE, WHERE, BODY, LH = 15.5, 11.5, 12.5, 18
def box_h(b, w):
    h = 30
    if b.get("where"): h += len(wrap(b["where"], w - 24, WHERE)) * 15 + 4
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    if b.get("now"): h += len(wrap("现在：" + b["now"], w - 24, BODY)) * LH + 5
    return h + 8
def draw_box(b, x, y, w, h):
    fill, stroke = b.get("fill", "#fff"), b.get("stroke", "#555")
    dash = ' stroke-dasharray="7 5"' if b.get("none") else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="{b.get("sw", 1.5)}"{dash}/>')
    text(x + 12, y + 22, b["title"], TITLE, "#111", "bold")
    yy = y + 30
    if b.get("where"):
        for ln in wrap(b["where"], w - 24, WHERE):
            yy += 15; text(x + 12, yy - 3, ln, WHERE, "#7a4a00")
        yy += 4
    for p in b["body"]:
        for ln in wrap(p, w - 24, BODY):
            yy += LH; text(x + 12, yy - 4, ln, BODY, "#333")
        yy += 5
    if b.get("now"):
        for ln in wrap("现在：" + b["now"], w - 24, BODY):
            yy += LH; text(x + 12, yy - 4, ln, BODY, RED)
        yy += 5
GAP = 18
def row(boxes, y, x0=PAD, width=W - 2 * PAD):
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - GAP * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) for b in boxes]
    h = max(box_h(b, w) for b, w in zip(boxes, ws))
    x, places = x0, []
    for b, w in zip(boxes, ws):
        draw_box(b, x, y, w, h); places.append((x, w)); x += w + GAP
    return h, places
def band(y, name, note=""):
    text(PAD, y + 16, name, 17, "#111", "bold")
    if note: text(PAD + len(name) * 17 + 14, y + 16, note, 12.5, GRAY)
    return y + 28
def varrow(x, y1, y2, color, label, side="right"):
    out.append(f'<line x1="{x:.1f}" y1="{y1:.1f}" x2="{x:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="2.4" marker-end="url(#a{color[1:]})"/>')
    for i, ln in enumerate(label.split("\n")):
        text(x + (9 if side == "right" else -9), (y1 + y2) / 2 - (label.count("\n")) * 8 + 4 + i * 16, ln, 12, color, anchor="start" if side == "right" else "end")
ARROW_GAP = 64

def table(y, cols, rows, widths, head_fill="#fff7e0"):
    """一张表：cols = 表头，rows = 每行的格子（字串；以 ~ 开头的格 = 还没做，画灰）。交回表的底边。"""
    x0, total = PAD, sum(widths)
    ws = [(W - 2 * PAD) * w / total for w in widths]
    def line_h(cells):
        return max(len(wrap(c.lstrip("~"), w - 16, BODY)) for c, w in zip(cells, ws)) * LH + 10
    hh = line_h(cols)
    out.append(f'<rect x="{x0}" y="{y:.1f}" width="{W - 2 * PAD}" height="{hh:.1f}" fill="{head_fill}" stroke="#b58900"/>')
    x = x0
    for c, w in zip(cols, ws):
        for i, ln in enumerate(wrap(c, w - 16, BODY)): text(x + 8, y + 18 + i * LH, ln, BODY, "#111", "bold")
        x += w
    y += hh
    for r in rows:
        rh = line_h(r)
        out.append(f'<rect x="{x0}" y="{y:.1f}" width="{W - 2 * PAD}" height="{rh:.1f}" fill="#fff" stroke="#ccc"/>')
        x = x0
        for c, w in zip(r, ws):
            todo = c.startswith("~")
            for i, ln in enumerate(wrap(c.lstrip("~"), w - 16, BODY)): text(x + 8, y + 18 + i * LH, ln, BODY, "#999" if todo else "#333")
            x += w
        y += rh
    return y

# ───────── 内容 ─────────
y = 34
text(PAD, y, "三维 · 输入模块的定义", 24, "#111", "bold")
y += 24
for ln in [
    "输入模块 = 硬件驱动层（src/user-space/input-devices/）+ 中心化抽象层（src/user-space/input-abstraction/，唯一入口 index.ts；外面只从这里取）。吃进设备事件，交出和设备无关的语义；下游（交互内核、工具的底座、工具）不认设备。as-of 2026-12-11（v0.23.64，施工单第 19 刀）；第八节 as-of 2026-12-16（v0.23.251）。",
    "这张是定义（要成为的样子）：实框 = 现在程序里有的，虚框 = 定义里有、程序里还没有；红字「现在：」= 程序现在和定义不一样的地方。交出去的语义里标〔AI 拟〕的名字没定。",
    "层次（user 11-30）：交互范式（人）→ 输入抽象层 → 工具 → 手势 → 命令。工具 = 一个状态机，解决对输入的读法（user 11-30「【工具】类似一个状态机，解决对你输入的读法」）。",
]:
    text(PAD, y, ln, 13, GRAY); y += 19
text(PAD, y, "箭头：", 13, GRAY); text(PAD + 44, y, "蓝 = 往下交", 13, BLUE); text(PAD + 140, y, "橙 = 往回问", 13, ORANGE)
y += 24

# ── 一、人：交互范式
y = band(y, "一、交互范式（大纲）", "用户模型，纯概念、不进机制（user 11-30「这个是用户模型，而不是一个程序里面的机制」，12-11 重申）；和设备没有上下层，是大纲（user 12-11）。三族：第一族共用一份；键鼠快捷、VR 直接触碰各是另一回事。MCP 走 API，不碰交互。")
P = lambda t, b, **k: dict(title=t, body=b, fill="#f4f4f4", **k)
h, pp = row([
    P("键鼠快捷交互范式", ["〔另一回事〕鼠标 + 键盘。Blender 那一套：选 → 快捷键 → 挪鼠标定量 → 点或回车落定。和杨过按时间分：按键才进，选择借杨过的（user 12-11）。指针可以是鼠标、笔、虚拟鼠标，有键盘就行。"]),
    P("键鼠直观交互范式（杨过模式）", ["〔第一族·中心〕一只手、一个指针。工具栏 → 选、拖把手或直接拖图元 → 松手落定。承重 = 选择和 gizmo（user 12-11）。"], sw=2.4),
    P("平板和笔交互范式", ["〔第一族〕笔 + 手指。笔 = 工具，手指 = 视角。笔的三条：轻按是找，重按是 commit，抬笔是 commit all（user 11-13）。"]),
    P("VR 射线交互范式", ["〔第一族〕拿手柄的射线指着点，有悬停（user 12-11 从「VR 手柄交互范式」拆出来）。"], none=True),
    P("VR 直接触碰交互范式", ["〔另一回事〕挥笔、挥刀、直接碰、直接捏：探针是手边的一块空间。和 VR 射线按空间分、同时在：同一把刀近处碰、远处指（user 12-11）。"], none=True),
], y)
y_par = y + h
def brace(x1, x2, y, label, color="#444"):
    """朝下的横花括号：x1..x2，顶在 y，尖在 y + 16；尖下面写 label。"""
    m, d = (x1 + x2) / 2, 8
    out.append(f'<path d="M{x1:.1f} {y:.1f} q0 {d} {d} {d} L{m - d:.1f} {y + d:.1f} q{d} 0 {d} {d} q0 {-d} {d} {-d} L{x2 - d:.1f} {y + d:.1f} q{d} 0 {d} {-d}" fill="none" stroke="{color}" stroke-width="1.8"/>')
    text(m, y + 2 * d + 16, label, 13, color, "bold", "middle")
yb = y_par + 8
brace(pp[1][0], pp[3][0] + pp[3][1], yb, "第一族：共用一份（杨过是中心）")
for i in (0, 4):
    brace(pp[i][0], pp[i][0] + pp[i][1], yb, "另一回事", GRAY)
y = yb + 60

# ── 二、硬件驱动层
y = band(y - 6, "二、输入模块的硬件驱动层", "接线、归类、硬件的毛病；实现由 AI 定（user 12-11）。往下只交输入设备模型。下面各格的分法是 AI 拟的，没拍。")
R = lambda t, w, b, **k: dict(title=t, where=w, body=b, fill="#f1f1f8", stroke="#555", **k)
h, pr = row([
    R("接线", "input-devices/：dom.ts · keyboard-input-router.ts · context-menu.ts · text-control.ts · controller/input-gate.ts（输入闸）",
      ["浏览器的指针、触摸、键盘、滚轮、WebXR 事件接进来；指针捕获；键盘、浏览器的右键菜单给不给浏览器（焦点在能打字的控件上、输入法组字）；开着的面拿走输入。滚轮按像素 / 行 / 页折成像素。"], span=1.3),
    R("归类触摸", "input-devices/dom.ts", ["一次触摸算手指、手掌（palm rejection：笔在屏上、或者笔最后一次活动不到 150 ms 时落下的单指；多指、单指轻点另按 600 ms 挡；施工单第 9 刀，user 12-11「恢复那个防触的时间，但是改短一点」）、幽灵指针（iOS 丢了抬起），还是虚拟鼠标的控件。见过笔的设备，单指和手掌物理上分不开。"]),
    R("归类笔", "input-devices/pen.ts · controller/hard-press.ts", ["这支笔报不报压感（恒报 0 / 0.5 / 1 = 不报）：报的归「笔」，不报的不是笔、归另一种（user 12-11）。轻按、重按在这里判（user 12-11：「轻按重按应该是硬件模型定义的」）：短时间猛地变重才算重按（user 10-24：机械阈值不行），点下在猛升之前那一刻。断触：抬笔先等一小段（抬笔宽限）。判到重按当场报、笔尖闪一圈（user 12-11：「重按的闪烁应该是设备驱动层的事情」），不问音系、不问工具，哪把工具里都闪。"],
      now="抬笔宽限留在中心化抽象层（等不等由音系定；施工单第三节）。"),
    R("屏幕上的修饰键", "input-devices/on-screen-keys.ts", ["☰ 下面挂的一行钮（Unity 叫 On-Screen Controls；user 12-11「汉堡下面挂这两个钮」），只在有触屏的设备上有（user 12-11；devices.ts 的 hasTouchScreen = 报的触点数 > 0，壳照它给不给）。Shift：切换，点一下锁住、再点一下放开（Caps 的做法；user 12-11 晚由按住改成切换：「把shift换成切换的，然后去掉这些复杂的machinery」，按住那一版 iPad 上手指按着笔进不来、钮还卡住）；交成键盘：锁住、放开各交一下 Shift 键，锁着时每一下指针、视角、滚轮、键的修饰键里 shift 为真；不算按过实体键盘；露不露、写什么照交互内核的 display.shiftKey（工具声明 Shift 的意思），锁着的时候不藏。「…」：点一下 = 右键音位（第六节第 5 行），位置 = 画布上最后一下指针的落点（还没有 = 视口正中）；哪把工具里都露。"]),
    R("VR、头显", "没做", ["WebXR 的手柄位姿、按键，头显的位姿和视场角；tracking space 里 normalize，recenter = normalize 到中间（user 12-11）。"], none=True),
], y)
y_drv = y + h
y = y_drv + 22
# 两层的分界
out.append(f'<line x1="{PAD}" y1="{y:.1f}" x2="{W - PAD}" y2="{y:.1f}" stroke="#b58900" stroke-width="3" stroke-dasharray="12 6"/>')
text(W - PAD, y - 6, "两层的分界：接口 = 输入设备模型（user 12-11）", 13, "#b58900", "bold", "end")
y += 22

# ── 三、输入设备模型
y = band(y, "三、输入设备模型", "硬件驱动层和中心化抽象层之间的接口。合在一格 = 收到的是同一种模型；接线不同、按键多少不同，在硬件驱动层里消化。")
D = lambda t, w, b, **k: dict(title=t, where=w, body=b, fill="#fff7e0", stroke="#b58900", sw=2.0, **k)
h, pd = row([
    D("摄像机、HMD", "合租一格（user 12-11）", ["视点：位置、朝向、视场角、位移事件，口子仿照鼠标留（user 12-11）。VR = 头显的读数；桌面 = 编辑器的那台相机。"], none=True,
      now="桌面的相机是被手势改动、存进视图的状态，不当设备；VR 新程序没接。"),
    D("鼠标（触控板、虚拟鼠标）", "", ["位置（画布上的像素）、按键、滚轮（像素和格数）。触控板在浏览器里报的就是鼠标的事件；虚拟鼠标 = 一只单键鼠标（user 12-11，设计是 user 11-13 的，没做）。"]),
    D("键盘", "", ["键（带修饰键）；只交键盘此刻归画布的那些。屏幕上的修饰键交成同一种：收的那一方分不出（2026-12-11）。"]),
    D("笔", "", ["位置、悬空（有的设备才有）、轻按、重按（user 12-11：轻按重按由硬件模型定义）；压力、倾角原样带着（user 12-11：「笔的硬件模型当然有压感」）。"]),
    D("不报压感的笔（名字没定）", "", ["不是笔，是另一种设备抽象（user 12-11）。位置、贴上，有的设备有悬空；没有压力，没有轻按和重按之分。"]),
    D("手指", "", ["几根手指各自的位置；手掌、幽灵指针已经在硬件驱动层丢掉。"], now="手掌在 dom.ts 里判；长按的计时在 long-press.ts（第 24 刀）：笔要先重按、再停住；手指按下就算；不分工具；手势开着不起算。"),
    D("VR 手柄", "", ["位姿（tracking space 里，已 normalize）、扳机（模拟量）、握键、摇杆、按钮。"], none=True),
], y)
y_dev = y + h
y = y_dev + ARROW_GAP

# ── 四、中心化抽象层
y = band(y - 6, "四、输入模块的中心化抽象层", "接下来讨论的「输入模块」就是这一层（user 12-11）。往上只认输入设备模型，往下交音位；只归类，从不做事。")
M = lambda t, w, b, **k: dict(title=t, where=w, body=b, fill="#eaf5ea", stroke=GREEN, **k)
h, pm = row([
    M("归成音位", "input-abstraction/press.ts", ["物理上的几种做法归成同一个音位（音位变体）：鼠标左键按下、笔碰到或重按、扣扳机 = 点选。哪些差别算区别照工具的音系（第五节）。"],
      span=1.15),
    M("query", "现在 = 画布上的像素", ["悬停、点选、右键带 query：桌面 = 相机过这一点的射线；VR 射线 = 手柄的射线；VR 直接触碰 = 手边的一块空间。query 的种类由拾取基座认，工具只问拾取基座（user 12-11）。"],
      span=1.15, now="交的是像素（InputSample.x / y），交互内核自己补相机（pf）。"),
    M("点和拖、连击", "input-abstraction/press.ts · controller/feel.ts（手感表）", ["点和拖只在这里分（容差按设备、按视口高折）；连着几下在这里数。"],
      now="底座「再点最后那个点」又拿手感表的容差自己量了一遍（base.ts onLastPress）。"),
    M("delta 和来源", "", ["拖、视角、滚轮、抓拽带 delta：形状（屏幕二维位移、格数、位姿变化、标量）+ 来源（设备 + 控件）。多数工具只看形状（AI 拟，没拍）。"], none=True),
    M("认设备和用户手上有什么", "input-devices/devices.ts", ["交出去的每一下带这一下是哪种设备；另外记这次打开以后见过哪些设备（手指、鼠标、键盘、笔），见过笔之后单指不再画（user 12-11「比起交互范式，不如判断用户有什么」）。交互范式不进机制，程序里不推、不交。按设备分的规则都在立场表一处：键鼠「先选、再快捷键、再拖」和笔「先选工具、再选、再拖」（user 11-29）、快捷工具起手那一下的设备定马上起手还是出把手（user 11-30）。手指照现状跟着笔走（user 12-11：程序判断不了，键鼠的人也会摸触屏）。"],
      now="见过哪些设备记了，除了「见过笔」都没有人读。"),
], y)
y_mod_top, y_mod = y, y + h
varrow(W / 2, y_dev + 4, y_mod_top - 30, BLUE, "输入设备模型")
y = y_mod + ARROW_GAP

# ── 五、工具的音系
y = band(y - 6, "五、工具的音系：哪些差别算区别（tentative）", "每把工具 = 一门交互的语言（user 12-11）。")
ASK = dict(title="笔的轻按和重按：当两个音位，还是并成一个", where="tentative（user 12-11）：一张默认的音系（杨过：并成一个），要区分的工具自己声明", span=1.3, fill="#fff7e0", stroke="#b58900", sw=2.2,
           body=["要先找位置的工具当两个：轻按 = 悬停，重按 = 点选（user 11-13：「所有需要鼠标滑动找位置的，都禁止用盲戳」）：刀、拉出、移动、旋转、缩放、挤出、插入、复制。",
                 "碰到就算的工具并成一个 = 点选（user 11-13：「很多操作不需要微调的轻按也算click」）：选、套索、框选、点钮、拖把手、橡皮、画画的一笔。",
                 "这是工具的性质，不是笔的：鼠标只有一档，从来不用区分。"],
           now="交互内核答音系（InputReceiver.phonology：笔的轻按是点选还是悬停；长按第 24 刀拿出了音系，user 12-11 定「拿掉」），照手上那把工具自己的声明答（ToolClass.phonology，只写和默认不一样的格子；第 14 刀）。另外还问「有没有手势开着」。")
OTHER = dict(title="别的都不问", span=0.7, fill="#fff7e0", stroke="#b58900",
             body=["视口大小（折容差）也算一个，但那是事实不是读法。",
                   "右键弹不弹菜单、手势里的右键算什么、滚轮是改段数还是缩放：音位照常交，意思归下层（子状态机）。"])
h, pa = row([ASK, OTHER], y)
y_ask_top, y_ask = y, y + h
varrow(pa[0][0] + pa[0][1] * 0.93, y_ask_top - 6, y_mod + 4, ORANGE, "工具的音系", side="left")
y = y_ask + 18
y = table(y, ["交互范式", "当两个音位时（要先找位置）", "并成一个时（碰到就算）", "备注"], [
    ["键鼠（快捷、直观）", "悬停 = 鼠标挪；点选 = 按下", "点选 = 按下", "鼠标只有一档"],
    ["平板和笔（笔）", "悬停 = 悬空或轻按着滑；点选 = 重按", "点选 = 轻按就算", "轻按着滑只在当两个音位时才是悬停"],
    ["平板和笔（不报压感的笔）", "悬停 = 悬空（设备有的话）；点选 = 碰到", "点选 = 碰到", "只有一档（user 11-13：「这个确实兜不住」）"],
    ["~VR 射线", "~悬停 = 射线指着；点选 = 扣扳机", "~点选 = 扣扳机", "~扳机上的电容可以给两档（碰着 / 扣下）"],
    ["~VR 直接触碰", "~悬停 = 手边碰着；点选 = 捏 / 扣扳机", "~点选 = 碰到、捏住", "~"],
], [1.1, 1.6, 1.0, 1.6])
y += ARROW_GAP

# ── 六、交出去的：音位
y = band(y - 6, "六、交出去的：音位", "音位没有意思，只用来区分（user 12-11：音素 = 音位）。每个都可以带来源。归类（user 12-11 定）：有通用意思 = 已有音位的变体；同一设备上同时在、对立 = 新音位；没有通用意思 = 键。")
y = table(y, ["#", "音位", "带什么", "变体（哪些物理动作算它）", "下层给的意思（例）"], [
    ["1", "悬停", "query", "鼠标挪；笔悬空；当两个音位时笔轻按着滑；VR 射线指着；手边碰着", "预选的高亮（共同注意）"],
    ["2", "点选", "query、连击数", "鼠标左键按下；笔碰到或重按；扣扳机", "选择、在这里下点、起手"],
    ["3", "拖", "query、delta", "按着走出容差以后的每一下（画画的一笔也是，带采样）", "框选、拉动、画"],
    ["4", "松开", "是点还是拖", "鼠标松键；抬笔；松扳机", "落定这一步、全部落定（笔）"],
    ["5", "右键（昵称【...】）", "query", "鼠标右键；手指长按；笔重按之后停住（第 24 刀，不分工具）；☰ 下面屏幕上的「…」钮（触屏，位置借最后一下指针，2026-12-11）；笔的小按钮（tentative）；VR 菜单键", "弹菜单；手势里 = 原地留下或取消"],
    ["6", "键", "键、修饰键、按下 / 抬起", "键盘（焦点在能打字的控件上的不交）；屏幕上的修饰键（☰ 下面的 Shift 钮，切换）；VR 手柄上没有通用意思的按钮（A、X、摇杆按下）", "照键表和上下文认成动作；手势里锁轴、打数"],
    ["7", "取消", "无", "Esc 键；单指轻点；VR 的 B / Y（暂定）", "取消、关菜单、退一层"],
    ["8", "确定", "无", "回车（焦点在能打字的控件上的不交）；以后别的设备上的变体没定", "落定、定这个值、收起马后炮"],
    ["9", "视角", "怎么按的、按下时的修饰键、delta、捏、那一点", "鼠标中键、右键拖；单指、双指拖（手掌不算）；VR 摇杆", "转 / 平移 / 缩放（摄像机模块做，交互内核定交不交）"],
    ["10", "滚轮", "delta（格数、像素）", "鼠标滚轮；触控板双指滑", "缩放、改段数"],
    ["11", "多指轻点", "几根（2 / 3 / 4）", "手指", "撤销、重做、藏起所有窗"],
    ["~12", "~抓住 / 抓拽 / 放开（没做）", "~query；抓拽带位姿的 delta", "~VR 握键（和扳机同时在、意思不同 = 单独一家）；以后的手部追踪（捏、握拳）", "~直接挪"],
], [0.25, 1.05, 1.0, 2.3, 1.5])
y += ARROW_GAP

# ── 七、交互内核怎么接音位（施工单第 15 刀；AI 拟，等 user 看）
y = band(y - 6, "七、一下输入走到哪：键、确定、取消、右键、菜单、小窗", "施工单第 15–17、20–22、24 刀。AI 拟，等 user 看图（user 12-11「先更新svg，关键是我要懂是什么结构」）。三层各管一件：驱动层定这一下落在哪，中心化抽象层定是哪个音位，交互内核定意思。")
y = table(y, ["一下输入", "硬件驱动层：落在哪", "中心化抽象层：交哪个音位（每样只交一次）", "交互内核：给什么意思（从上往下，先认的先拿走）", "现在"], [
    ["一下键",
     "焦点在能打字的控件上（输入框、输入法组字）= 给浏览器，不交；开着的面（图库页、对话框）= 输入闸拦下；落在旁边的小窗（参考窗、画布小窗）= 交，标「旁边」；别的 = 画布的",
     "回车 = 确定；Esc = 取消；别的 = 键（带修饰键）",
     "⓪ 弹窗开着：确定 = 落定、取消 = 像没做过；别的键不接，按在视口上的那一下吃掉。① 旁边的小窗：只认文档的动作（Ctrl+S、Ctrl+O）。② 菜单开着：取消 = 关菜单；右键页开着、键表认出了动作 = 先关页、再照做（user 定）。③ 手势开着：先问这把工具认不认（插入拖着时 I / B / O）。④ 马后炮亮着：确定 = 收起；没有手势时取消也 = 收起，右下只剩仪表盘（user 定）。⑤ 键表 + 上下文认成动作。⑥ 都不认：交工具的底座（锁轴、打数、确定 = 落定、取消 = 取消这一下）",
     "做了（第 15、21 刀）：回车、Esc 交成 confirm() / cancel()，不再当键交；取消先关弹出、再收马后炮；右键页开着时快捷键先关页。没做到的：弹出菜单、多级菜单开着时还登记在输入闸上、把键盘拿走，Esc 是设备层的键盘路由问输入闸、由菜单自己关的，没经过交互内核的「取消」（第 29 刀）"],
    ["键盘归哪一块",
     "有悬停的设备（鼠标、近屏的笔）= 指针底下那一块；没有悬停的（手指）= 最后按在哪一块；手势开着时不挪。焦点在能打字的控件上照旧先给浏览器",
     "—（交出 keyboardPlace：那一下的落点，不透明）",
     "—（不归交互内核：地盘是宿主认的；输入闸照它登记「键盘归参考窗」，键带「旁边」交进来）",
     "做了（第 22 刀，暂定）：参考窗照它判，浏览器的焦点跟过去。以前看焦点：点过窗身再点视口，键留在窗上进不了三维。画布小窗只在老程序里，没换"],
    ["指针按下",
     "每一下按下都先报上去，带落在哪（画布上没有、落点）；落在界面元素上（菜单、小窗、工具栏）= 报完网页自己处理；落在视口上 = 报完没被吃掉再交",
     "按下（pressAnywhere，不管落在哪）；落在视口上的再交点选（或者悬停、拖……照第六节）",
     "① 菜单开着、按在它外面：关菜单；落在视口上 = 被吃掉，不交给工具（以前出过「点外面关菜单的同时起了一笔」），落在别的钮上 = 钮照常。② 手势开着：交工具。③ 别的：交工具的底座",
     "做了（第 17 刀）：四个菜单零件不再自己在 document 上听，登记进开着的菜单的名册；输入闸本来就不挡菜单外的指针，菜单那一类只拿键盘"],
    ["右键",
     "鼠标右键（没拖成视角）；手指长按；笔重按之后停住（不分工具，手势开着不起算；第 24 刀）",
     "右键",
     "手势外 = 弹菜单；手势里 = 问工具（原地留下这一步，或者取消）",
     "做了（第 16 刀）：只交 rightClick() 一次，交互内核分（手势里 base.secondary、手势外 base.context）"],
    ["界面上的「完成」「取消」钮",
     "—（网页的钮）",
     "—（不经输入模块）",
     "直接是确定、取消，走和回车、Esc 同一条路",
     "做了（第 15 刀）：钮直接叫交互内核的确定、取消"],
], [1.0, 1.9, 1.3, 2.6, 1.5])
y += 14
KM = dict(title="键鼠快捷 = 一门语言，不是新的输入", fill="#f4f4f4", span=1.0,
          body=["用的就是第六节的音位：按 G / R / S = 键，挪鼠标定量 = 悬停，点一下或回车落定 = 点选或确定，Esc = 取消（user 12-11「键鼠快捷就是音位啊，就是相当于更像一个语言」）。",
                "输入模块不为它加东西；要谈的是这门语言的语法（《交互的规则》那一边）。"])
SUB = dict(title="菜单、小窗是交互内核的子状态", fill="#f4f4f4", span=1.3,
           body=["菜单开着、手势开着、马后炮亮着、键落在旁边的小窗：都是交互内核里的状态，它们决定同一个音位此刻是什么意思。输入模块不知道它们。",
                 "输入闸只留给不归交互内核的面（图库页、对话框）：那些面开着时，键盘和指针整个不进来。（现在：弹出菜单、多级菜单还在输入闸上，见上表「一下键」那一行。）"])
h, _ = row([KM, SUB], y)
y += h + 14
DEC = dict(title="user 12-11 晚定的（第 20、24 刀写进这张图）", fill="#eef6ee", stroke=GREEN, span=1.6,
           body=["Esc 先后一层一层关，先右键（user 定）：取消 = 关弹出 → 收马后炮 → 键表（退一层）→ 工具。",
                 "马后炮 Esc 收起之后变成马前炮，右下只剩工具仪表盘（user 定）。",
                 "右键菜单开着时按快捷键 = 按了菜单上的一颗实体钮：菜单关掉、照做；回车不选高亮项，没有摇杆导航（user 定）。",
                 "Ctrl+Z 全局共通；画画和三维共用一本撤销（user 定）。窗吃哪些键 12-16 定了，见第八节。",
                 "键盘归哪一块：有悬停的看指针在哪，没有悬停的看最后按在哪（user 暂定：「先这样tentative吧，以后再改」）。",
                 "笔的长按需要重按：轻贴着停多久都不算（留给瞄准），重按之后停住才算右键；音系里长按那一格拿掉（user 定，第 24 刀）。手指的长按处处算右键（AI 拟，照 iOS）。"])
h, _ = row([DEC], y)
y += h + ARROW_GAP

# ── 八、菜单、窗口和快捷键（专栏；user 12-16「专门开一个菜单窗口和快捷键关系的专栏」）
y = band(y - 6, "八、菜单、窗口和快捷键", "2026-12-16 谈的。标〔user 定〕的定了；标〔AI 拟〕的没拍。灰字 = 定义里有、程序里还没做到。")
y = table(y, ["哪一类", "有哪些", "快捷键", "Esc、点外面", "什么时候收掉"], [
    ["常驻窗口：非模态，能开很多扇", "参考窗、大纲、物件设置、视图设置、取色", "~只声明自己要的键（参考窗：空格、左右键、粘贴），别的全部放给三维，包括撤销、存、切工具〔user 定〕。现在参考窗只放存、打开这类文档的动作（第 28 刀）", "不关", "人自己关"],
    ["上下文菜单、弹窗：临时弹出来的。长得不像菜单的弹窗也算〔user 定〕", "右键弹出、M 这类键叫出来的小菜单、☰、各种下拉、「…」；填参数的弹窗（创建画布、炸开和合并时问图层怎么并；调色、按颜色拆图层先算这里，改成拖动才开手势之后归常驻窗口〔user 定〕，UX 表第 136 件）", "~关掉、照做；菜单自己要用的键（上下键、回车）归菜单〔user 定〕。现在只有右键弹出做到了，下拉、☰ 把键吞掉（第 29 刀）。填参数的弹窗开着手势：回车 = 确定，别的键不接（现状）", "Esc 关最上面一层；点外面就关，落在视口上的那一下吃掉。滚轮不关，钉在三维里的跟着那一点走；在视口上按下去转视角 = 先关〔user 定，现状〕。填参数的弹窗：Esc = 取消，点外面只吃掉、不关（现状）", "打开它的上下文没了：选区变了、换工具、起手势、撤销、那颗钮所在的窗关了〔AI 拟〕"],
    ["Gizmo：画在二维的小按钮也算〔user 定〕", "跟着选区的小页：橡皮的「删除、溶解」", "不拿键", "不是菜单，Esc 不关它", "和把手一样：有选区就在。VR 里换一种表现，比如三维的实体按钮〔user 定〕"],
    ["超然于编辑器之外的面", "图库页、对话框、冲突面", "键盘和指针整个不进三维", "Esc 由最上面那一个自己接", "人自己关"],
], [1.25, 1.35, 2.1, 1.9, 1.3])
y += 14
ORDER = dict(title="一下快捷键先问谁", fill="#eef6ee", stroke=GREEN, span=1.35,
             body=["① 能打字的框、输入法：归浏览器。② 超然的面、填参数的弹窗开着：到它为止。",
                   "③ 菜单开着：菜单自己要用的归菜单；别的 = 关掉菜单，接着往下问〔user 定〕。",
                   "④ 焦点所在的控件：自己要用的键归它，三维不再收（滑条的方向键和 PageUp / PageDown，曲线和色带的方向键和 Delete）〔user 定〕。",
                   "⑤ 键盘此刻归的那扇常驻窗口：声明过的键归它〔user 定〕。④⑤ 只在指针还在那扇窗上时算；手指看最后按在哪〔user 定〕。⑥ 都不要 = 三维：手势里的工具 → 键表 → 工具的底座。"],
             now="键先交给三维，控件自己再收一遍；④ 没有，⑤ 只有参考窗、只放文档的动作。焦点归谁分在几处答，没有一个中心化的模块（第 26、27 刀）。")
MENU = dict(title="菜单和弹窗的深模块（第 29 刀）", none=True, fill="#fff", stroke=BLUE,
            body=["一个模块管全部：现在开着哪几层、钉在哪（三维里一点、一颗钮、清单的一行）、什么时候收。规矩只写一份，写控件的人不用自己登记。",
                  "从哪弹出来不是分类：顶栏的右键钮弹出来的也是上下文菜单，等于在最后一次点的位置按右键〔user 定，现状〕。"])
OUT = dict(title="不在这里的", fill="#f4f4f4", span=0.8,
           body=["画画小窗、UV 编辑窗的输入：归「图片和UV编辑」工单（user 12-16）。",
                 "二维的小按钮怎么和三维的把手收成一套：UX 表第 135 件。",
                 "工具栏、快捷栏、微调栏、工具仪表盘：常驻的条，不是窗也不是菜单，不拿键。"])
h, _ = row([ORDER, MENU, OUT], y)
y += h + ARROW_GAP

# ── 六、VR 怎么接
y = band(y - 6, "九、VR 怎么接", "一条语义路径，物理指针 N 个适配器（20260907-vr-input-reflection.md 第 3.6 节，没拍）。工具一行不改。")
VR1 = dict(title="指向 = 射线，不是像素", none=True, fill="#fff", stroke=BLUE,
           body=["射线从手出发，不从头（09-07 user 纠正：「不要用视口，用射线」）。度量用角度、在球面上算，没有平面投影的 1/z 奇点。",
                 "所以第四节的 query 不交像素：桌面的相机射线、VR 的手柄射线、手边的一块空间是同一个口，种类由拾取基座认。VR 手柄交位姿 v、q，射线和手边的球都从它算，两种 VR 交互范式可以混（user 12-11）。"])
VR2 = dict(title="拖量：远处用手的平移放大（提案）", none=True, fill="#fff", stroke=BLUE,
           body=["取点用射线；按下之后拖的量用手的平移乘增益（HOMER：增益 = 目标距离 / 手的距离；PRISM：手慢增益小）。都在 VR 的适配器里，工具看到的还是「拖到这里」。",
                 "09-08 user：「纯激光笔 almost good enough」，平移手搁置。"])
VR3 = dict(title="按键归成哪个音位", none=True, fill="#fff", stroke=BLUE,
           body=["扳机 = 点选；菜单键 = 【...】；摇杆 = 视角，或者滚轮那样的几格；握键留着（锁还是离合器没拍）。取消、全部落定用哪颗键没定。",
                 "框选在 VR 里没有（屏幕上的矩形是桌面特例）。"])
h, _ = row([VR1, VR2, VR3], y)
y += h + ARROW_GAP - 30

# ── 七、规矩
y = band(y, "十、规矩")
RULES = dict(title="谁不许知道什么", fill="#f4f4f4", span=1.4,
             body=["交互内核、工具的底座、工具：不量点按容差，不拿压力分手势（压力是数据，工具可以读，比如画笔；重按算不算音位照工具的音系在输入抽象层判；12-12 拿掉「不读压力」）；可以照这一下的设备、用户手上有什么分规则，分法只写在立场表。交互范式是纯概念、不进机制（user 11-30、12-11）。",
                   "中心化抽象层只归类，从不做事：弹菜单、转视角、撤销、关菜单都是下层给音位的意思（user 12-11 讨论；12-11 的长按 bug = 这一层做了事）。",
                   "输入模块：不认识工具名、不认识交互内核；工具的音系由工具声明（第五节）。",
                   "输入模块不知道屏的边界（user 12-17）：只换算成屏的坐标，屏外的按下、悬停、右键一律往上交（坐标可以是负的、超出屏的宽高）；算不算数归工具的底座（《交互的规则》四之二：起手要有格，续手只要位置）。",
                   "键盘整页只在输入模块里听；指令接口（MCP）不走输入模块。",
                   "输入设备模型两笔之间可以变，一笔当中不变（user 12-11）：比如一支笔报不报压感，要等压力变过一次才知道，下一笔起才归成「笔」。"])
OPEN = dict(title="没定的", fill="#f4f4f4", span=1.0,
            body=["移动、挤出这一族的「轻点 = 选、轻按把手 = 拖」（user 10-24 的「笔轻 = 选、重 = 抓」）要不要在第四节单分一种。",
                  "笔的菜单按钮放哪。",
                  "调色这类改成常驻窗口之后，去做别的时调到一半的怎么落定。",
                  "第六节「拖」写着带 delta，代码里拖交的是绝对位置，拖了多少由工具拿按下那一下和现在这一下的射线自己算（总量，不是每一下的增量）；图照哪边改没定。"])
h, _ = row([RULES, OPEN], y)
y += h + 30
text(PAD, y, "没画的：每种设备的手感数值（手感表 controller/feel.ts）、键位（键表）、交互内核怎么用这些语义（《交互系统的代码架构》《交互的规则》）。生成脚本 = 同名的 .gen.py。2026-12-11、12-16 Claude Opus 5.5。", 12.5, GRAY)
H = int(y + 26)

defs = "".join(f'<marker id="a{c[1:]}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>' for c in (BLUE, ORANGE, GREEN, GRAY))
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<defs>{defs}</defs>\n<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "输入模块的定义.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
