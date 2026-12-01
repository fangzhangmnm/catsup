#!/usr/bin/env python3
# 三维（CatsUp）用户态的架构大局（讨论稿）：目录、层的先后、基类和接口、界面零件
# created 2026-11-30 by Claude Opus 5.5 · 讨论记录 = ai-docs/talks/20261130-gesture-base.md 第二十八轮起；交互的定义另在 20261130-gesture-base.svg
# 改图改这个脚本，再跑：python3 20261130-user-state-architecture.gen.py  → 同名 .svg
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
text(30, y, "三维 · 用户态的架构大局（讨论稿）", 30, "#111", "bold")
y += 28
text(30, y, "2026-11-30 · Claude Opus 5.5 画 · 讨论记录 ai-docs/talks/20261130-gesture-base.md 第二十八轮 · 交互的定义另见 20261130-gesture-base.svg", 14, "#666")
y += 26
text(30, y, "用户态以下（系统层、数据基座、基础设施层）→ 内核态大局图 ai-docs/20261130-kernel-big-picture.svg", 14, "#c2571a", "bold")
y += 24
lx = 30
for st, desc in (("定", "user 拍了"), ("倾", "AI 的提案，没拍"), ("待", "要 user 定")):
    lx += chip(lx, y, st) + 6
    text(lx, y, desc, 13, "#444"); lx += 14 * len(desc) + 24
y += 30

# ── 一、现状
y = section(y, "一、现状：新程序用到的用户态代码 64 个文件，散在六处", "打包进来的才算（老程序不进编译）")
cols = [("现在在哪", 230, 17), ("装着什么", 520, 39), ("问题", 590, 44)]
rows = [
    ("待", ["src/interface/", "输入抽象层、工具的底座、工作台、命令上架清单", "底座 tools/base.ts 535 行管六件事：手势的一生、借来的那把、手柄、对齐的空心、提示行、右键"]),
    ("待", ["src/controller/", "键表、放置表、立场表、工具配置表（429 行）、图标和名字、手感、锁轴、单位", "新老程序共用的杂物抽屉；新程序只用其中 15 个"]),
    ("待", ["src/app/", "新页面的零件：落定后的小窗、右键弹出、键的动作（261 行）、工具条、右上角", "和老程序的几十个文件混在一起"]),
    ("待", ["src/app/ui/", "通用小部件：弹出菜单、胶囊、子菜单的壳、字段、图标", "位置还行"]),
    ("待", ["src/view/", "相机、gizmo 的画法和拾取", "gizmo 拆在这里和 tools/handles.ts 两处"]),
    ("待", ["src/freeform/tools/", "自由建模的工具；右键菜单的合并那一组", "右键菜单三处拼：选自己的、自由建模挂的、页面拼的；键盘的即时命令又是一份"]),
]
y = table(30, y, cols, rows, rh=40) + 30

# ── 二、目录方案和层的先后
y = section(y, "二、目录方案和层的先后", "先照这个（user 11-30「目录方案先按你说得来，我马上会微调」）；下面的不知道上面的；顶层叫 src/interface/ 还是 user-shell 待定")
LAYERS = [
    ("app 壳", "src/app/", "总接线 boot.ts、PWA 容器、开存文件"),
    ("界面零件", "panels/", "左栏、工具仪表盘、马后炮、右键菜单（含胶囊）、右上角、提示行"),
    ("工具", "tools/3d-common · 3d-freeform · 3d-hard-surface", "各把工具的做法；只认 contracts 和下面三家服务"),
    ("手势", "gesture/", "手势的一生：开、预演、落定、取消、多步、打数、借来的那把（从 base.ts 拆）"),
    ("三家服务", "selection/ · alignment/ · handles/", "默认选择行为；对齐（减自由度、取整、吸附，空心盖在常驻上）；gizmo 各家把手"),
    ("基类和接口", "contracts/", "工具、手势、即时命令、设置组、入口（第三节）"),
    ("表", "entries/ · settings/", "入口：键表、放置表、上架清单、图标和名字、搜索；设置：工具选项 + 设置共享组"),
    ("输入抽象层", "input/", "设备事件 → 悬停 / 按下 / 点 / 拖 / 右键；手感表、笔的轻重、按设备分的立场"),
]
bw = W - 60
for i, (name, where, what) in enumerate(LAYERS):
    yy = y + i * 54
    c, bg, _ = ST["定"]
    rect(30, yy, bw, 46, "#ffffff" if i % 2 else bg, c, 1.2, 6)
    text(46, yy + 29, name, 16, "#111", "bold")
    text(200, yy + 29, where, 14, "#37474f", "bold")
    text(560, yy + 29, what, 13, "#333")
    if i < len(LAYERS) - 1:
        out.append(f'<path d="M{W - 60} {yy + 46} l0 6" stroke="#555" stroke-width="2"/>')
y += len(LAYERS) * 54 + 6
para(30, y + 10, "上面的认识下面的，下面的不认识上面的。工具不认识手势的内部，所以不知道自己是常驻的还是借来的；界面零件只读手势交出来的状态。另有 widgets/（通用小部件）和 view/（相机）谁都能用。守卫照现有的 import 守卫加几组。", 96, 14, "#333")
y += 56
para(30, y, "要 user 点头的一处：src/freeform/tools 搬到 tools/3d-freeform/ 之后，自由建模对外只交命令和注册单，工具归用户态（大局图上本来就说自由建模的工具属于用户态，但边界变了）。", 96, 14, "#b26a00")
y += 50

# ── 三、基类和接口
y = section(y, "三、基类和接口（contracts/）", "工具作者只填这些；服务和手势的一生不给人继承")
cols = [("名字", 190, 14), ("是什么", 280, 21), ("要说的几件事", 870, 66)]
rows = [
    ("倾", ["工具（Tool，现有）", "一个工具模块 = 读法 + 选项表", "id；和选区的关系（①a ①b ②a ②b ②c）；认哪些按下；挂哪一家把手；光标图标；自己的选项字段；读哪几个设置共享组；变体。能不能借、借来马上起手还是等按下由和选区的关系推出，不另写"]),
    ("倾", ["手势（ToolGesture，现有）", "一次连续操作", "每一帧交命令；打数；多步说还没完；手势里的键；马后炮字段（每个字段带「重要」标记，折叠时露不露）"]),
    ("倾", ["即时命令（新）", "按下就落定一步，不读鼠标", "id、名字、图标；什么选区下能用；出现在右键的哪一份（图元哪几种 / 孩子 / 空地）、哪一组（位置调整、合并、选择……）；交哪几条命令；马后炮字段"]),
    ("倾", ["设置组（新）", "一组设置的主人", "id；字段；全局还是按工作台。每项设置只有一个主人：一把工具或一个设置组（对称全局、软选择几把共用、G R S 的轴对齐各自）"]),
    ("倾", ["入口（新）", "从哪叫到", "左栏格子 / 快捷键 / 空格搜索 / 右键 / VR 左手调色盘 → 指到一把工具（带变体）或一条即时命令"]),
    ("倾", ["界面零件（UiPart，现有）", "页面上一块", "sync() 读状态重画"]),
]
y = table(30, y, cols, rows, rh=46) + 12
para(30, y + 6, "三家服务（默认选择行为、对齐、把手）不是基类，工具通过 ctx 用它们。命令（和系统说话用的）在用户态下面，不在这一页。", 96, 13, "#555")
y += 44

# ── 四、界面零件
y = section(y, "四、界面零件", "内容都由「工具」「即时命令」「设置组」的登记生成，不手写")
panels = [
    ("左栏（toolbar）", "照放置表：常驻 + 用过才长出来（折叠）+ 底部借来的那一格", "定"),
    ("工具仪表盘（tool panel）", "这把工具的选项 + 它读的设置组 + 三个对齐图标 + 「…」", "定"),
    ("马后炮", "从工具仪表盘上面刷出来的小窗：默认折叠只露重要的几项，展开能调全部、里面可以滚动；字段来自刚落定那一步", "定"),
    ("右键菜单", "胶囊（选择那一类）+ 菜单；菜单由即时命令的登记生成，按点中的分三份；键盘的即时命令查同一份登记", "倾"),
]
pw = (W - 60 - 3 * 14) / 4
for i, (name, what, st) in enumerate(panels):
    x = 30 + i * (pw + 14)
    c, bg, _ = ST[st]
    rect(x, y, pw, 150, bg, c, 1.6)
    text(x + 12, y + 28, name, 16, "#111", "bold")
    chip(x + pw - 60, y + 26, st)
    para(x + 12, y + 56, what, 22, 13, "#333", 18)
y += 150 + 40

# ── 五、别的整理
y = section(y, "五、别的可以整理的", "")
items = [
    ("倾", "工具 id 改干净：挤出现在叫 pp、插入叫 offset。新程序还没存盘，工作台只在内存里，现在改不留尾巴。"),
    ("倾", "工具配置表照设置共享组重排：软选择从「移动」那一行搬进软选择组。"),
    ("倾", "src/controller/ 里只有老程序用的文件不动（老程序不许改），新程序用的 15 个搬进 interface/ 各家。"),
    ("倾", "拆线（UX 表第 19 件）和这件一起做：拆掉的落定后小窗、工具条不用先搬再删。"),
    ("倾", "键盘的即时命令（key-actions.ts 那一堆）和右键菜单查同一份即时命令的登记。"),
]
for st, s in items:
    chip(30, y + 2, st)
    h = para(90, y + 2, s, 82, 14, "#222")
    y += max(h, 22) + 6
y += 18

# ── 六、要定的
y = section(y, "六、要 user 定的", "")
asks = [
    "顶层目录叫 src/interface/（现有规矩，user 11-28）还是改叫 user-shell",
    "自由建模的工具搬出 src/freeform/，归到 tools/3d-freeform/：搬不搬",
    "tools/3d-common/ 放哪几把：选、变换、复制、卷尺……还是只放选和变换",
    "第三节那几样基类和接口的名字、要说的几件事，先照这个设计吗",
]
for s in asks:
    chip(30, y + 2, "待")
    para(100, y + 2, s, 84, 14, "#333")
    y += 26
y += 20

H = int(y)
svg = "\n".join([h.replace("__H__", str(H)) for h in out_head] + out + ["</svg>"])
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
print("wrote", H)
