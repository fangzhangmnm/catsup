# 三维（CatsUp）用户态的架构大局：python3 ai-docs/20261130-user-state-architecture.gen.py → 同名 .svg
# created 2026-11-30 by Claude Opus 5.5 · 讨论记录 = ai-docs/talks/20261130-gesture-base.md 第二十八轮起。
# 2026-11-30 照内核态大局图的画法重画（user：「用户态大局图能不能照着内核态大局图的画法画，就是模块的依赖，嵌套，上下层关系」）；画格子的函数从 20261130-kernel-big-picture.gen.py 抄来。
# 用户态以下 → 20261130-kernel-big-picture.svg；交互的定义 → 20261130-gesture-base.svg。
import math
import re
from html import escape
from pathlib import Path

W = 1800
PAD = 40
GAP = 16
STATUS = {  # 填色, 边色, 角标
    "green": ("#dff1df", "#3d7a3d", "有了 · 搬过去就行"),
    "yellow": ("#fff3c9", "#b08f1f", "有了 · 要拆或要改"),
    "grey": ("#ececec", "#8a8a8a", "要拿掉"),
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
    rows = [(l, 17, "#1b1b1b", True) for l in wrap(b["title"], 17, inner)]
    if b.get("where"):
        b["where"] = re.sub(r"（[^）]*(是|时)[^）]*）|\s*\d+ 个(?: [\d,]+ 行)?|\s*[\d,]+ 行", "", b["where"])  # 行数没重数，不画
        rows += [(l, 12, "#555", False) for l in wrap(b["where"], 12, inner)]
    rows.append(None)
    for p in b.get("body", []) + b.get("more", []) + b.get("new", []):
        rows += [(l, 13, "#1b1b1b", False) for l in wrap(p, 13, inner)]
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
    sw, sc = 1.3, stroke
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


def vflow(x, y0, y1, color, label, anchor):
    up = y1 < y0
    svg.append(f'<line x1="{x}" y1="{y0}" x2="{x}" y2="{y1 + (8 if up else -8)}" stroke="{color}" stroke-width="3"/>')
    tip = f"M {x - 7} {y1 + 10} L {x} {y1} L {x + 7} {y1 + 10} Z" if up else f"M {x - 7} {y1 - 10} L {x} {y1} L {x + 7} {y1 - 10} Z"
    svg.append(f'<path d="{tip}" fill="{color}"/>')
    tx = x + 14 if anchor == "start" else x - 14
    text(tx, (y0 + y1) / 2 + 5, label, 13, color, anchor=anchor)


def between(y, down, up):
    vflow(PAD + 70, y + 4, y + 40, DOWN, down, "start")
    vflow(W - PAD - 70, y + 40, y + 4, UP, up, "end")
    return 50


def layers(rows, x, w, y, note):
    """一层一排，从上往下画；排与排之间写一行小字。返回画到的 y。"""
    for k, r in enumerate(rows):
        if k:
            text(x + w / 2, y + 13, note, 11.5, "#777", anchor="middle")
            y += 20
        y += row(r, x, w, y)
    return y


def G(status, title, where, *body, tag=None):
    d = dict(status=status, title=title, where=where, body=list(body))
    if tag:
        d["tag"] = tag
    return d


def group_h(boxes, w):
    return 40 + sum(box_height(b, w - 24) for b in boxes) + GAP * (len(boxes) - 1) + 12


def group(title, boxes, x, y, w, h):
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="#ffffff" fill-opacity="0.5" stroke="#2a62b8" stroke-width="1.5" stroke-dasharray="6 4"/>')
    text(x + 12, y + 24, title, 16, "#1b1b1b", True)
    cy = y + 40
    for b in boxes:
        bh = box_height(b, w - 24)
        draw_box(b, x + 12, cy, w - 24, bh)
        cy += bh + GAP


def groups_row(gs, x, w, y):
    """gs = [(标题, 格子们, 宽的份数)]；返回这一排的高。"""
    total = sum(g[2] for g in gs)
    unit = (w - GAP * (len(gs) - 1)) / total
    ws = [unit * g[2] for g in gs]
    h = max(group_h(g[1], gw) for g, gw in zip(gs, ws))
    for g, gw in zip(gs, ws):
        group(g[0], g[1], x, y, gw, h)
        x += gw + GAP
    return h



DOWN, UP = "#2b62b8", "#c2571a"
body_w = W - 2 * PAD


def portal(y, title, desc, where, color="#c2571a"):
    """另一张大局图的门户：扁的一条，一段话说它做什么 + 指路。返回高。"""
    inner = body_w - 40
    lines = wrap(desc, 14, inner)
    h = 50 + len(lines) * 21 + 26
    svg.append(f'<rect x="{PAD}" y="{y}" width="{body_w}" height="{h}" rx="10" fill="#fff7f0" stroke="{color}" stroke-width="2" stroke-dasharray="8 5"/>')
    text(PAD + 18, y + 30, title, 19, "#1b1b1b", True)
    cy = y + 54
    for l in lines:
        text(PAD + 18, cy, l, 14, "#333")
        cy += 21
    text(PAD + 18, cy + 4, "→ " + where, 14, color, True)
    return h
y = 50
text(PAD, y, "三维：用户态的架构大局", 30, bold=True)
text(PAD + 380, y, "2026-11-30 · 讨论稿 · 目录方案 user 11-30「先按你说得来，我马上会微调」 · 画法照内核态大局图", 17, "#444")
y += 28
text(PAD, y, "用户态以下（命令、系统层、数据基座、基础设施层）→ 内核态大局图 ai-docs/20261130-kernel-big-picture.svg · 交互的定义 → ai-docs/20261130-gesture-base.svg", 13.5, "#c2571a", True)
y += 22
text(PAD, y, "一个虚线大框 = 一个目录（src/interface/ 下面；顶层叫 interface 还是 user-shell 待定）· 格子第二行 = 它现在在哪 · 从上往下 = 上面的 import 下面的，下面的不知道上面的", 13.5, "#444")
y += 18
lx = PAD
for kk in ["green", "yellow", "grey", "none"]:
    fill, stroke, tag = STATUS[kk]
    dash = ' stroke-dasharray="4 3"' if kk == "none" else ""
    svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="{fill}" stroke="{stroke}"{dash}/>')
    text(lx + 25, y + 14, tag, 13)
    lx += 40 + tw(tag, 13)
svg.append(f'<line x1="{lx}" y1="{y + 9}" x2="{lx + 36}" y2="{y + 9}" stroke="{DOWN}" stroke-width="3"/>')
text(lx + 44, y + 14, "蓝色往下：叫它、读它", 13, DOWN)
lx += 220
svg.append(f'<line x1="{lx}" y1="{y + 9}" x2="{lx + 36}" y2="{y + 9}" stroke="{UP}" stroke-width="3"/>')
text(lx + 44, y + 14, "橙色往上：状态、结果交回来", 13, UP)
y += 50

# ⑦ app 壳
section_title(y, "⑦ app 壳", "src/app/ 只留这几样；总接线，谁都认识")
y += 14
y += row([
    G("yellow", "总接线", "src/app/boot.ts", "建文档、建底座、装工具、装界面零件、接键盘和指针。现在还自己处理好几种键（扩选、全选、软选择），要交给入口和即时命令。"),
    G("green", "PWA 容器", "src/app/pwa-shell.ts", "离线缓存、更新、装到主屏。"),
    G("green", "开存文件", "src/app/document-file.ts", "文件库和文档的口在这里接起来。"),
], PAD, body_w * 0.75, y)
y += between(y, "装配：把下面各家接起来", "页面要画的状态")

# ⑥ 界面零件 + widgets
section_title(y + 10, "⑥ 界面零件", "panels/：页面上一块一块；内容由「工具」「即时命令」「设置组」的登记生成，不手写 · 旁边 widgets/ 是通用小部件")
y += 26
y += groups_row([
    ("panels/", [
        G("yellow", "左栏", "src/app/boot.ts 里的 toolbarPart", "照放置表：常驻 + 用过才长出来（折叠）+ 底部借来的那一格（还没有）。"),
        G("none", "工具仪表盘", "原来的工具选项条 src/app/tool-strip.ts 要拆掉重做", "这把工具的选项 + 它读的设置组 + 三个对齐图标 + 「…」。"),
        G("none", "马后炮", "原来的落定后小窗 src/app/afterthought-panel.ts 要拆掉重做", "从工具仪表盘上面刷出来：默认折叠只露重要的几项，展开能调全部、里面可以滚动。"),
        G("yellow", "右键菜单（胶囊 + 菜单）", "src/app/context-popup.ts · src/interface/tools/select.ts · src/freeform/tools/context-menu.ts", "现在三处拼。改成：胶囊照选择那一类；菜单照即时命令的登记，按点中的分三份（图元、孩子、空地）。"),
        G("green", "右上角", "src/app/view-column.ts", "从右到左：视图设置、X 光、参考小窗；对齐的钮下架。"),
        G("green", "提示行", "src/app/boot.ts 里的 hintPart · 拼法 src/interface/tools/key-hints.ts", "按什么做什么，跟着工具和光标下的东西。"),
    ], 2.2),
    ("widgets/", [
        G("green", "弹出菜单、子菜单的壳", "src/app/ui/popup-menu.ts · choice-layer.ts", "一层子菜单、光标处弹出。"),
        G("green", "胶囊", "src/app/ui/capsule.ts", "一张表生成一排图标钮，放不下折进「…」。"),
        G("green", "字段、图标、提示框", "src/app/ui/field-control.ts · icon.ts · notice.ts · select-field.ts", ""),
    ], 1),
], PAD, body_w, y)
y += between(y, "读状态、叫入口", "手势的状态、提示、标记")

# ⑤ 工具
section_title(y + 10, "⑤ 工具", "tools/：每把工具 = 读法 + 选项表；只认 contracts 和三家服务，不认手势的内部（所以不知道自己是常驻的还是借来的）")
y += 26
y += groups_row([
    ("tools/3d-common/", [
        G("green", "选", "src/interface/tools/select.ts", "①a；就是默认选择行为那把（第 ③ 层 selection/）的左栏格子。"),
        G("green", "变换", "src/freeform/tools/transform.ts", "①a；三家合租的手柄。现在住在自由建模里，网格以外也要用。"),
        G("none", "复制、卷尺、坐标架、量角器、圆规", "左栏上是灰的", "复制 = ②b；卷尺这几把 = ②c。"),
    ], 1),
    ("tools/3d-freeform/", [
        G("green", "挤出、插入、倒角、刀、橡皮、创建", "src/freeform/tools/*.ts", "挤出、插入、倒角 = ②b；刀、橡皮、创建 = ②c。插入和倒角要分家（现在合租一把 offset）。"),
        G("none", "面、环切、边标注、桥接、放样", "左栏上是灰的", "面 = Poly Build，两个点 = 连线。"),
        G("none", "定轴移动、定轴旋转、带框缩放", "没有", "②a（带框缩放也许 ①b）。放不放进自由建模的左栏没定。"),
    ], 1.2),
    ("tools/3d-hard-surface/", [
        G("none", "硬表面的工具", "老程序里有，新程序没有", "选择、画线、画形、橡皮 | 挤出、移动 | 插入、跟随、旋转、缩放、变换 | 卷尺、坐标架 | 量角器、圆规。"),
    ], 0.8),
], PAD, body_w, y)
y += between(y, "工具交命令调用；手势照工具的种类走", "这一下的样本、锁、吸附、把手")

# ④ 手势
section_title(y + 10, "④ 手势", "gesture/：手势的一生，底座本身，不给人继承 · 现在全在 src/interface/tools/base.ts（535 行，管六件事），要拆")
y += 26
y += groups_row([
    ("gesture/", [
        G("yellow", "手势的一生", "src/interface/tools/base.ts", "开、每一帧退回记号再问工具、发布、落定、取消；多步（抬起说还没完、等下一下）；全局规则（松手落定、Esc 取消、再点最后那个点完成、笔抬起全部落定）。"),
        G("yellow", "借来的那把", "src/interface/tools/base.ts（keyboardStart）", "常驻的那把只住工作台；借来的挂在手势上，做完放下。要补：对象来自选区的马上起手、②c 等下一下按下。"),
        G("yellow", "打数", "src/interface/tools/base.ts（typed）", "手势中打数、回车落定；/N *N；落定后要明着打开马后炮。"),
        G("none", "工具不认的那一下", "现在各把工具自己调 selectFirstGesture", "照工具的种类（①a…②c）交给默认选择行为。"),
    ], 1),
], PAD, body_w, y)
y += between(y, "问三家服务", "选区、对齐后的位置、按在哪个把手上")

# ③ 三家服务
section_title(y + 10, "③ 三家服务", "工具和手势通过 ctx 用它们；不是基类")
y += 26
y += groups_row([
    ("selection/：默认选择行为", [
        G("green", "点选、双击三击、Alt 点一圈", "src/interface/tools/select.ts", "照 Blender：Shift 点切换、Ctrl 点最短路径。"),
        G("green", "框选 / 套索", "src/interface/tools/area-select.ts", "不分方向；Shift 加、Ctrl 减；穿不穿透看 X 光（X 光那一条还没接）。"),
        G("green", "选相似这类", "src/interface/tools/select-extra.ts", ""),
    ], 1),
    ("alignment/：对齐", [
        G("green", "减自由度（锁轴、锁面、法向）", "src/controller/axis-constraint.ts · axis-apply.ts · lock-drag.ts", "只在快捷工具的键鼠快捷范式里有；工具仪表盘上只读。"),
        G("none", "取整、吸附开关", "现在只有吸附锁钮 + 手势中按住 Ctrl", "工具仪表盘上两个图标；常驻的是实心，手势中改的是空心。"),
    ], 1),
    ("handles/：gizmo 的各家把手", [
        G("yellow", "把手的形状、朝向、拾取、画法", "src/interface/tools/handles.ts · src/view/handle-pick.ts · handle-aux.ts · transform-gizmo.ts", "现在拆在两处。助残 gizmo 也用这里的同一家把手。"),
    ], 1),
], PAD, body_w, y)
y += between(y, "照接口实现", "")

# ② 基类和接口 + 表
section_title(y + 10, "② 基类和接口、表", "contracts/ 只放类型；entries/、settings/ 是纯数据的表")
y += 26
y += groups_row([
    ("contracts/：基类和接口", [
        G("green", "工具（Tool）", "src/interface/tools/tool.ts", "要补：和选区的关系（①a ①b ②a ②b ②c）、光标图标、读哪几个设置组。"),
        G("green", "手势（ToolGesture）", "src/interface/tools/tool.ts", "马后炮字段要补「重要」标记。"),
        G("none", "即时命令", "没有（现在散在 key-actions.ts、context-menu.ts）", "什么选区下能用、出现在右键哪一份哪一组、交哪几条命令、马后炮字段。"),
        G("none", "设置组", "没有", "每项设置一个主人：一把工具或一个设置组。"),
        G("none", "入口", "没有（左栏、键表、上架清单各一张）", "左栏格子 / 快捷键 / 搜索 / 右键 / VR 调色盘 → 一把工具或一条即时命令。"),
    ], 1.2),
    ("entries/：入口的表", [
        G("green", "键表", "src/controller/keymap.ts", ""),
        G("green", "放置表（左栏）", "src/controller/placement.ts", ""),
        G("green", "命令上架清单", "src/interface/command-shelf.ts", ""),
        G("green", "工具的图标和名字", "src/controller/tool-faces.ts", ""),
        G("yellow", "键的动作", "src/app/key-actions.ts", "全选、扩选、F、X……各写各的；改成查即时命令的登记。"),
    ], 1),
    ("settings/：设置", [
        G("yellow", "工具选项表", "src/controller/tool-config.ts", "老程序 21 行原样搬来；照设置组重排（软选择搬出「移动」那一行）。"),
        G("green", "工作台的键", "src/interface/workbench/", "设置的值住这里。"),
        G("none", "设置共享组", "没有", "对称全局、软选择几把共用、G R S 的轴对齐各自。"),
    ], 1),
], PAD, body_w, y)
y += between(y, "读设备事件", "")

# ① 输入抽象层 + view
section_title(y + 10, "① 输入抽象层", "input/：设备事件 → 悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键；谁都不认识 · 旁边 view/ 是相机")
y += 26
y += groups_row([
    ("input/", [
        G("green", "分点和拖、连击、认设备", "src/interface/input-abstraction/press.ts · dom.ts · devices.ts", ""),
        G("green", "手感表、笔的轻重、按设备分的立场", "src/controller/feel.ts · hard-press.ts · stance.ts · input-gate.ts", ""),
    ], 1.4),
    ("view/", [
        G("green", "相机", "src/view/camera.ts", ""),
    ], 0.6),
], PAD, body_w, y)
y += between(y, "命令进各家系统", "画面回到页面；工具要点中什么、吸到哪也问系统")

y += portal(y, "内核态（用户态以下）",
    "命令是和系统说话的唯一入口；系统层各家（自由建模的编辑引擎、吸附、拾取、选、显示和画风、渲染引擎、财政部）只读、订阅数据基座，彼此不依赖；数据基座 = 元婴（真相和不变量，每条命令之后查规矩）+ 派生数据（从真相算出来，扔了只会慢不会错）；最下面是基础设施层：小库、文件库、PWA 容器。",
    "内核态大局图 ai-docs/20261130-kernel-big-picture.svg") + 30
section_title(y, "要 user 定的", "")
y += 24
for s in ["顶层目录叫 src/interface/（现有规矩，user 11-28）还是改叫 user-shell。",
          "自由建模的工具搬出 src/freeform/、归到 tools/3d-freeform/：搬不搬（自由建模对外就只交命令和注册单）。",
          "tools/3d-common/ 放哪几把：选、变换、复制、卷尺……还是只放选和变换。",
          "② 层那几样基类和接口的名字、要说的几件事，先照这个设计吗。",
          "src/controller/ 里只有老程序用的文件不动（老程序不许改），新程序用的 15 个搬进 interface/ 各家。"]:
    text(PAD + 10, y, "· " + s, 14, "#333")
    y += 24
y += 16

H = int(y)
head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
        "font-family=\"'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif\">"
        f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>')
out = Path(__file__).with_name("20261130-user-state-architecture.svg")
out.write_text(head + "\n" + "\n".join(svg) + "\n</svg>\n", encoding="utf-8")
print(out, W, H)
