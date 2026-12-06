#!/usr/bin/env python3
# 三维（CatsUp）UX 表第 43 件：工具仪表盘的骨架和马后炮那一格——AI 的提案（没拍）
# created 2026-12-02 by Claude Opus 5.5 · 讨论 = ai-docs/talks/20261130-gesture-base.md 第四十九轮
# 改图改这个脚本，再跑：python3 20261202-dashboard-afterthought-proposal.gen.py → 同名 .svg
from pathlib import Path
from xml.sax.saxutils import escape

W, H = 1500, 1380
out = []
BLUE, ORANGE, GREEN, GREY, RED = "#1e6fd9", "#e07b00", "#2e8b57", "#9e9e9e", "#c62828"


def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>')


def lines(x, y, items, size=13, fill="#333", gap=19):
    for s in items:
        text(x, y, s, size, fill)
        y += gap
    return y


def rect(x, y, w, h, fill="#fff", stroke="#607d8b", sw=1.4, rx=8, dash=False):
    d = ' stroke-dasharray="6 4"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def box(x, y, w, h, title, body, fill="#fff", stroke="#607d8b", dash=False, tag=None):
    rect(x, y, w, h, fill, stroke, 1.6, 8, dash)
    text(x + 14, y + 26, title, 15, "#111", "bold")
    if tag:
        text(x + w - 12, y + 24, tag, 12, RED if tag.startswith("新") else "#666", "bold", "end")
    lines(x + 14, y + 52, body)


def arrow(x1, y1, x2, y2, color, label=None, lx=None, ly=None, dash=False):
    d = ' stroke-dasharray="6 4"' if dash else ""
    mid = {BLUE: "b", ORANGE: "o", GREEN: "g", GREY: "k"}[color]
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2"{d} marker-end="url(#a{mid})"/>')
    if label:
        text(lx if lx is not None else x1 + 6, ly if ly is not None else (y1 + y2) / 2, label, 12, color)


def band(y, h, label):
    out.append(f'<rect x="20" y="{y}" width="{W - 40}" height="{h}" rx="10" fill="#f7f7f7" stroke="#ddd"/>')
    text(34, y + 22, label, 13, "#777", "bold")


# ---- 标题 ----
text(20, 36, "三维 · UX 表第 43 件：工具仪表盘的骨架和马后炮那一格（AI 的提案，没拍）", 22, "#111", "bold")
text(20, 62, "照深模块窄接口、单一职责、无知原则审过一次之后的版本 · 讨论 = 设计讨论日记 手势基座那一篇第四十九轮 · 红字「新」= 这一件新加的", 13, "#555")
text(20, 82, "蓝 = 往外交出（display）· 橙 = 往回（set / act）· 绿 = 读写配置 · 灰虚线 = 以后接、这一件不接", 13, "#555")

# ---- 一、屏幕上 ----
band(100, 300, "一、屏幕右下角长什么样（示意，不是定稿的样子）")
# 视口
rect(40, 130, 640, 250, "#eef3f8", "#b0bec5", 1.2, 6)
text(60, 156, "视口", 13, "#78909c")
# 马后炮 折叠
rect(330, 238, 330, 36, "#fff", "#222", 1.6, 6, dash=True)
text(346, 262, "挤出   0.5 m", 14, "#222")
text(640, 262, "▴  ✕", 14, "#555", anchor="end")
# 仪表盘条
rect(330, 284, 330, 40, "#fff", "#222", 2, 6)
text(346, 310, "挤出 │ （条上的几格，先空着） │ …", 14, "#222")
text(345, 350, "下：工具仪表盘（实心框 = 常驻）", 12, "#555")
text(345, 368, "上：马后炮那一格，折叠着（空心 = transient）", 12, "#555")
# 展开
rect(720, 130, 330, 250, "#fff", "#222", 1.6, 6, dash=True)
text(736, 156, "马后炮展开（点 ▴ 或回车打开）", 14, "#111", "bold")
yy = lines(736, 184, ["挤出", "  距离      [ 0.5 m ]", "  方向      沿法向 ▾", "  翻法向    ☐", "  等厚      ☐", "  ⋮ （能滚动）"], 13)
text(736, 368, "开着时数字键归它（第 44 件接打数）", 12, RED)
# 说明
lines(1080, 150, [
    "· 条上：这一刻主人那把工具的几格，",
    "  加「…」。主人 = 进着的快捷工具，",
    "  没有就是手上的模式工具。",
    "· 条上露哪几格 = 工具在配置表里",
    "  声明时打的「上仪表盘」记号；",
    "  没打的进「…」。这一件不打，",
    "  条上先空着。",
    "· 马后炮：刚落定一步、这一步有",
    "  能改的参数才刷出来。折叠时露",
    "  一两个重要的值（来路标的；",
    "  没标露第一个）。",
    "· 历史最上面不是这一步了 / 点 ✕",
    "  = 收起（和现在的底座一样）。",
], 13)

# ---- 二、谁和谁接 ----
band(420, 640, "二、谁和谁接")

# 适配器
box(40, 450, 1420, 110, "适配器 src/user-space/ui-adapter/（界面那一侧）", [
    "新加两个零件：ui-adapter/tool-config.ts（工具仪表盘）、ui-adapter/last-step-edit.ts（马后炮）。只照 display 的两栏换样子；人改了一格 → set，点了 ▴ / ✕ / 「…」里的项 → act。",
    "不读文档、不读配置、不知道一格值是配置还是刚才那一步的参数、不判断能不能改；「…」展没展开这类纯排版的可以记。",
], tag="新：两个零件")

# 接口
box(40, 600, 1420, 120, "交互内核和界面之间的抽象接口 ui-interface.ts（成员还是五个，不加）", [
    "display 多两栏（新）：toolConfig（工具仪表盘）= { 主人, 条上的几格, 「…」里的几格 }；lastStepEdit（马后炮）= { 这一步的名字, 各个参数（空心的字段）, 折叠时露哪几个, 开着没有 } 或 null。",
    "set(主人, 键, 值)：一格值改了。主人多一种「刚落定的那一步」——12-01 提案第 3.3 节原来的四种主人之一。字段这个类型要不要改名 = 问 user。",
    "act(id)：打开 / 收起 / 关掉马后炮，多三个 id。cursor()、drag() 不动。",
], fill="#fffdf5", stroke="#c9a227", tag="新：两栏、三个 id")

arrow(300, 598, 300, 562, BLUE, "display.toolConfig / lastStepEdit", 310, 584)
arrow(1000, 562, 1000, 598, ORANGE, "set / act", 1010, 584)

# 交互内核
box(440, 760, 520, 280, "交互内核 kernel.ts（只写规则）", [
    "挑仪表盘的几格：主人 = 进着的快捷工具 ?? 手上的模式工具；",
    "照主人的声明分成条上 / 「…」两份，值读配置，手势中改过的读",
    "空心那一份（底座现有的规矩）。",
    "set 按主人分路：",
    "  · 一把工具的配置组 / 共享的配置组 → 配置（现有的路）",
    "  · 刚落定的那一步 → 马后炮模块（新）",
    "act：马后炮的打开 / 收起 / 关掉 → 马后炮模块；",
    "  「开着没有」住马后炮模块，以后键盘的分派照它决定数字归谁。",
], fill="#eceff1", stroke="#37474f")

# 配置
box(40, 760, 320, 280, "配置", [
    "src/user-space/workbench/",
    "工具在配置表里的声明",
    "（src/controller/tool-options.ts）",
    "每格多一个可选的记号",
    "「上仪表盘」——和现有的",
    "滚轮记号 wheel 一样，是",
    "声明的一部分。（新）",
    "",
    "马后炮的参数是 transient 的，",
    "不进配置（大局图：只管这一",
    "下的不进配置）。",
], tag="新：一个记号")
arrow(438, 830, 362, 830, GREEN, "读", 392, 822)
arrow(362, 880, 438, 880, GREEN)
text(392, 900, "写", 12, GREEN)

# 马后炮模块
box(1060, 760, 400, 280, "马后炮模块 interaction/last-step-edit.ts", [
    "只认三样：刚落定的那一步（历史上",
    "的哪一步）、能改哪些参数（带声明",
    "和现在的值、哪几个折叠时露）、换",
    "了参数之后交哪串调用。",
    "不认识这一步是从哪条路来的。",
    "改一个值 = 叫文档把最上面那一步",
    "换参数重做（现有的",
    "adjustLastGesture，底座搬过来）。",
    "记着「开着没有」。交互内核拿着它；",
    "底座不认识它。",
], fill="#fff5f5", stroke=RED, tag="新：模块")
arrow(962, 900, 1058, 900, ORANGE, "set / act", 972, 892)
arrow(1058, 960, 962, 960, BLUE, "这一格的样子", 970, 980)

# ---- 三、下面 ----
band(1060, 210, "三、往马后炮模块里交的来路")
box(40, 1110, 580, 140, "工具的底座 base.ts（这一件接）", [
    "工具的手势落定时，问工具一次 lastStepEdit()（原来叫",
    "afterthought），把「这一步 + 交回的声明」放进底座的状态，",
    "交互内核转交给马后炮模块；底座里改参数的代码搬走。",
    "接上的五把：拉出、挤出、插入、倒角、环切（参数都是现成的）。",
])
box(660, 1110, 360, 140, "基于选区的即时命令（以后接）", [
    "位置调整那一组、合并……",
    "落定后也要在马后炮里调参数",
    "（交互表）。上架时往同一个",
    "模块里交，不用再动底座。",
], stroke=GREY, dash=True)
box(1060, 1110, 400, 140, "文档（元婴）", [
    "adjustLastGesture：把历史最",
    "上面那一步换成新的调用重做，",
    "历史条数不变；拒了 = 原样。",
    "（现有的口，不加）",
])
arrow(330, 1108, 560, 1042, ORANGE, None)
text(460, 1090, "底座的状态 → 交互内核转交", 12, ORANGE)
arrow(840, 1108, 880, 1042, GREY, None, dash=True)
arrow(1380, 1042, 1380, 1108, BLUE)
text(1388, 1080, "换参数重做", 12, BLUE)

# 页脚
text(20, H - 24, "要 user 拍的：① 马后炮改参数走 set（推荐）还是接口加 adjust；字段这个类型叫什么 ② 「…」里放全部没上条的选项，还是先空着一项一项上 ③ 马后炮模块这一件里拆不拆", 13, RED)

svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
    f'font-family="Noto Sans CJK SC, Microsoft YaHei, PingFang SC, sans-serif">'
    '<defs>'
    + "".join(
        f'<marker id="a{k}" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'
        for k, c in (("b", BLUE), ("o", ORANGE), ("g", GREEN), ("k", GREY))
    )
    + '</defs><rect width="100%" height="100%" fill="#fff"/>'
    + "".join(out)
    + "</svg>"
)
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
