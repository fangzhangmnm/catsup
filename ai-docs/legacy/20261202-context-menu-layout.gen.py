# 右键菜单版面草图（讨论用，没批）：同一个比例（1 CSS 像素 = 1 单位）画各种情况，和手机屏、竖排对照。
# 生成：python3 ai-docs/legacy/20261202-context-menu-layout.gen.py → 同名 .svg。created 2026-12-02 by Claude Opus 5.5。
# 图标是占位的符号，不是定稿；键是从 src/controller/keymap.ts 查的（2026-12-02 main v0.19.187）。
from pathlib import Path

CW, CH = 64, 60          # 一格
PAD, HEAD = 8, 20        # 菜单内边距、栏名高
COLS = 4
MW = COLS * CW + 2 * PAD  # 菜单宽 272

# 一格 = (图标, 字, 键, 种类)  种类：fix 固定段 / rec 推荐格 / more 子菜单 / off 灰着 / sel 选择 / layer 这一层 / empty 空格
def menu(bands):
    """bands = [(栏名, [[格,...],...]), ...] → (svg 片段生成函数, 高)"""
    h = PAD
    for _, rows in bands:
        h += HEAD + len(rows) * CH
    h += PAD
    return bands, h

FILL = {"fix": "#ffffff", "rec": "#dceeff", "more": "#f0f0f0", "off": "#ffffff", "sel": "#ffffff", "layer": "#fff6e0", "empty": "none"}

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def draw_menu(x, y, title, bands):
    bands, h = menu(bands)
    out = [f'<text x="{x}" y="{y - 10}" font-size="14" font-weight="bold">{esc(title)}</text>',
           f'<rect x="{x}" y="{y}" width="{MW}" height="{h}" rx="10" fill="#fafafa" stroke="#888"/>']
    cy = y + PAD
    for name, rows in bands:
        out.append(f'<text x="{x + PAD + 2}" y="{cy + 14}" font-size="11" fill="#666">{esc(name)}</text>')
        cy += HEAD
        for row in rows:
            for i, cell in enumerate(row):
                if cell is None:
                    continue
                icon, label, key, kind = cell
                cx = x + PAD + i * CW
                if kind == "empty":
                    out.append(f'<rect x="{cx + 2}" y="{cy + 2}" width="{CW - 4}" height="{CH - 4}" rx="6" fill="none" stroke="#ccc" stroke-dasharray="3 3"/>')
                    continue
                op = ' opacity="0.35"' if kind == "off" else ""
                out.append(f'<g{op}><rect x="{cx + 2}" y="{cy + 2}" width="{CW - 4}" height="{CH - 4}" rx="6" fill="{FILL[kind]}" stroke="#bbb"/>')
                out.append(f'<text x="{cx + CW / 2}" y="{cy + 30}" font-size="20" text-anchor="middle">{esc(icon)}</text>')
                out.append(f'<text x="{cx + CW / 2}" y="{cy + 50}" font-size="11" text-anchor="middle">{esc(label)}</text>')
                if key:
                    out.append(f'<text x="{cx + CW - 5}" y="{cy + 13}" font-size="8.5" text-anchor="end" fill="#777">{esc(key)}</text>')
                out.append("</g>")
            cy += CH
    return out, h

# ---- 格子 ----
MOVE = ("✥", "移动", "G", "fix"); ROT = ("⟳", "旋转", "R", "fix"); SCL = ("⤡", "缩放", "S", "fix"); DEL = ("✕", "删除", "X", "fix")
FIXED = [MOVE, ROT, SCL, DEL]
FIXED_OFF = [(i, l, k, "off") for i, l, k, _ in FIXED]
MORE_EDIT = ("⋯", "更多编辑 ›", "", "more")
MORE_SEL = ("⋯", "更多选择 ›", "", "more")
EMPTY = ("", "", "", "empty")
def rec(icon, label, key): return (icon, label, key, "rec")
def sel(icon, label, key, off=False): return (icon, label, key, "off" if off else "sel")
def lay(icon, label, key): return (icon, label, key, "layer")

SEL_ELEMENT = lambda face=False: [
    [sel("−", "缩一圈", "Ctrl −"), sel("+", "扩一圈", "Ctrl +"), sel("⧉", "连着的", "L"), sel("◯", "一圈", "Alt 点")],
    [sel("‖", "一环", "Ctrl Alt 点", off=face), sel("■", "全选", "A"), sel("◑", "反选", "Ctrl I"), MORE_SEL],
]
SEL_PLAIN = [[sel("■", "全选", "A"), sel("□", "全不选", "Alt A"), sel("◑", "反选", "Ctrl I"), MORE_SEL]]
LAYER = [[lay("＋", "添加", "Shift A"), lay("↖", "退一层", "Esc"), lay("◎", "全部显示", "Alt H"), lay("⤢", "缩放到全部", "Shift Z")]]

CASES = [
    ("① 选着面，右键点在面上", [("编辑", [FIXED, [rec("⇧", "挤出", "E"), rec("▣", "插入", "I"), rec("◩", "倒角", "Ctrl B"), MORE_EDIT]]), ("选择", SEL_ELEMENT(face=True))]),
    ("② 选着边，右键点在边上", [("编辑", [FIXED, [rec("◩", "倒角", "Ctrl B"), rec("⦶", "环切", "Ctrl R"), rec("▰", "造面", "F"), MORE_EDIT]]), ("选择", SEL_ELEMENT())]),
    ("③ 选着点，右键点在点上", [("编辑", [FIXED, [rec("⊕", "合并 ›", "M"), rec("╱", "连线", "J"), rec("▰", "造面", "F"), MORE_EDIT]]), ("选择", SEL_ELEMENT())]),
    ("④ 右键点在部件上", [("编辑", [FIXED, [rec("↘", "进到里面", "双击"), rec("◌", "藏起", "H"), EMPTY, MORE_EDIT]]), ("选择", SEL_PLAIN)]),
    ("⑤ 空处，什么都没选", [("编辑", [FIXED_OFF, [EMPTY, EMPTY, EMPTY, MORE_EDIT]]), ("选择", SEL_PLAIN), ("这一层", LAYER)]),
]

body = []
X0, Y0, GAP = 30, 120, 28
heights = []
for i, (title, bands) in enumerate(CASES):
    frag, h = draw_menu(X0 + i * (MW + GAP), Y0, title, bands)
    body += frag; heights.append(h)
top_h = Y0 + max(heights)

# 说明
body.insert(0, '<text x="30" y="34" font-size="20" font-weight="bold">右键菜单版面草图（讨论用，没批）</text>')
body.insert(1, '<text x="30" y="58" font-size="13" fill="#444">一格 64 × 60 CSS 像素，四列；编辑一栏 = 固定段（移动 旋转 缩放 删除，永远在这四格）+ 推荐格（蓝，照选区换）+ 更多编辑 ›。图标是占位符号。</text>')
body.insert(2, '<text x="30" y="78" font-size="13" fill="#444">灰的 = 这时不能做但留着位置；虚线框 = 推荐格空着（不往左收拢，后面的东西不挪位置）。黄 = 「这一层」那一栏，只在空处出（没定）。</text>')

# ---- 下半：手机屏里的格子 vs 竖排纯文字 ----
Y1 = top_h + 90
PW, PH = 360, 640   # 常见安卓竖屏的 CSS 像素
body.append(f'<text x="{X0}" y="{Y1 - 40}" font-size="16" font-weight="bold">斩杀线：小屏手机（360 × 640 CSS 像素，同一比例）</text>')
body.append(f'<text x="{X0}" y="{Y1 - 20}" font-size="13" fill="#444">左：格子版（情况 ①）放进手机屏；右：同样的内容做成竖排纯文字，一行 44 像素（Apple 的最小触控尺寸），要 19 行。</text>')
# 手机 1
px = X0
body.append(f'<rect x="{px}" y="{Y1}" width="{PW}" height="{PH}" rx="24" fill="#eef1f4" stroke="#333" stroke-width="2"/>')
frag, h = draw_menu(px + (PW - MW) // 2, Y1 + 60, "格子版：放得下，还剩一大截", CASES[0][1])
body += frag
# 手机 2 + 竖排
px2 = X0 + PW + 80
body.append(f'<rect x="{px2}" y="{Y1}" width="{PW}" height="{PH}" rx="24" fill="#eef1f4" stroke="#333" stroke-width="2"/>')
ROWS = ["移动  G", "旋转  R", "缩放  S", "删除  X", "挤出  E", "插入  I", "倒角  Ctrl B", "更多编辑 ›",
        "缩一圈  Ctrl −", "扩一圈  Ctrl +", "连着的  L", "一圈  Alt 点", "一环  Ctrl Alt 点", "全选  A", "反选  Ctrl I", "更多选择 ›",
        "（节名）编辑", "（节名）选择", "分隔线 ×1"]
lx, ly, LW, RH = px2 + 40, Y1 + 60, 280, 44
body.append(f'<text x="{lx}" y="{ly - 10}" font-size="14" font-weight="bold">竖排纯文字：屏幕装不下</text>')
body.append(f'<rect x="{lx}" y="{ly}" width="{LW}" height="{len(ROWS) * RH}" rx="10" fill="#fafafa" stroke="#888"/>')
for i, r in enumerate(ROWS):
    yy = ly + i * RH
    body.append(f'<line x1="{lx}" y1="{yy}" x2="{lx + LW}" y2="{yy}" stroke="#e3e3e3"/>')
    body.append(f'<text x="{lx + 14}" y="{yy + 27}" font-size="13">{esc(r)}</text>')
body.append(f'<line x1="{px2 - 10}" y1="{Y1 + PH}" x2="{px2 + PW + 160}" y2="{Y1 + PH}" stroke="#d00" stroke-width="2" stroke-dasharray="8 5"/>')
body.append(f'<text x="{px2 + PW + 10}" y="{Y1 + PH - 8}" font-size="13" fill="#d00">屏幕底边</text>')
# 文字说明
tx = px2 + PW + 200
notes = [
    "为什么横着排（一行四格），不竖着排：",
    "· 格子带图标和小字，一格是方的；竖排只能是一行一个字条。",
    "· 触控的一格至少要 44 像素高。竖排 19 行 ≈ 836 像素，手机竖屏 640 放不下，要滚动。",
    "  格子版两栏四行 + 栏名 ≈ 300 像素，手机上还留出一半给画布。",
    "· 宽度：四格 272 像素，最窄的手机（320）也放得下；所以列数定 4，",
    "  固定段一行、推荐格加「更多」一行，手机和 iPad 是同一个排法，不用两套。",
    "· 图标是一眼认出来的，不用逐字读：推荐格猜错时，眼睛扫一遍蓝格子就知道没有，",
    "  损失比纯文字小（你说的「图标能救回来」）。",
    "· iPad / 桌面宽度够，也照样四列：位置在所有设备上一样，肌肉记忆通用。",
]
for i, t in enumerate(notes):
    body.append(f'<text x="{tx}" y="{Y1 + 20 + i * 24}" font-size="13" fill="#222">{esc(t)}</text>')

W = max(X0 + len(CASES) * (MW + GAP), tx + 620)
H = max(Y1 + PH, ly + len(ROWS) * RH) + 40
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
       f'font-family="Noto Sans CJK SC, Microsoft YaHei, PingFang SC, sans-serif">'
       f'<rect width="{W}" height="{H}" fill="#fff"/>' + "".join(body) + "</svg>")
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
print("wrote", W, H)
