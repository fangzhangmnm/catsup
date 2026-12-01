# 生成 ai-docs/20261130-interaction-system-big-picture.svg —— 交互系统的大局图（讨论稿；user 11-30：「交互系统的边界就是交互系统的大局图，只是我们先画边界」，先只画边界）。
# 改图改这个脚本，再跑 python3 本文件。
# created 2026-11-30 by Claude Opus 5.5。来源：讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十三轮。
import html, os

W, H = 1500, 1290
out = []
def esc(s): return html.escape(s, quote=True)
def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
def wrap(s, n):
    lines, cur, w = [], "", 0
    for ch in s:
        cw = 1 if ord(ch) < 128 else 2
        if w + cw > n * 2 and cur:
            lines.append(cur); cur, w = "", 0
        cur += ch; w += cw
    if cur: lines.append(cur)
    return lines
def para(x, y, s, width_px, size=12, fill="#333", lh=None):
    lh = lh or size + 5
    for ln in wrap(s, int(width_px / size) - 1):
        text(x, y, ln, size, fill); y += lh
    return y
def box(x, y, w, h, title, tag, body, fill="#fff", stroke="#555", dash=False, dark=False, blender=None):
    d = ' stroke-dasharray="6 4"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{d}/>')
    text(x + 12, y + 22, title, 15, "#fff" if dark else "#111", "bold")
    if tag: text(x + w - 10, y + 20, tag, 11, "#ccc" if dark else "#666", anchor="end")
    yy = y + 44
    for b in body:
        yy = para(x + 12, yy, b, w - 24, 12, "#e6e6e6" if dark else "#333") + 4
    if blender:
        para(x + 12, yy + 2, "Blender：" + blender, w - 24, 11, "#e8c96a" if dark else "#7a5c00")
def arrow(x1, y1, x2, y2, color, label=None, lx=None, ly=None, anchor="start"):
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2.2" marker-end="url(#a{color[1:]})"/>')
    if label:
        for i, ln in enumerate(label.split("\n")):
            text(lx if lx is not None else (x1 + x2) / 2 + 8, (ly if ly is not None else (y1 + y2) / 2) + i * 16, ln, 12, color, anchor=anchor)

BLUE, ORANGE, GREEN = "#1f5fbf", "#c8660a", "#2e7d32"
out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', sans-serif">')
out.append("<defs>" + "".join(f'<marker id="a{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>' for c in (BLUE, ORANGE, GREEN)) + "</defs>")
out.append(f'<rect width="{W}" height="{H}" fill="#fafaf7"/>')
text(20, 34, "三维 · 交互系统的大局图（讨论稿：先画边界）", 22, "#111", "bold")
text(20, 58, "2026-11-30 · Claude Opus 5.5 画 · 讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十三轮 · 实线框 = user 定的边界；标「AI」「草案」「现状」的没拍 · 中间怎么做先不管", 12, "#555")
text(20, 78, "user 11-30：「我们现在做的是头，不是元婴。人类的头减去脑子就是输入输出」「指令接口直接碰内核。无头骑士」 · 蓝 = 往下 / 交出去 · 橙 = 往上 / 回话 · 绿 = 读写配置 · 棕字 = Blender 里对应的（凭记忆，标了核过的除外）", 12, "#555")

# 上：输入输出的抽象
box(380, 100, 580, 160, "输入输出的抽象（外围）", "user 11-30 定：外围", [
    "设备事件进来：鼠标、笔、手指、VR 手柄、键盘。交出去：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 长按；键、打的字；哪种设备；每个事件带时间戳。连击、长按、点和拖的门槛这类时间上的判断归它（user：交互里不 import 钟）。",
    "现状：钟只在 src/interface/input-abstraction/dom.ts 和壳里的 src/app/gestures.ts 里叫（两份长得很像）；工具和底座不叫钟。画画以后要多交压力和倾斜。",
], blender="窗口层把系统事件翻成统一的事件（wmEvent：类型、按下 / 松开、修饰键、坐标、时间、平板的压力和倾斜）。")
arrow(670, 262, 670, 318, BLUE, "只往下", 680, 296)

# 中：黑箱
box(380, 320, 580, 260, "交互内核（黑箱）", "规则和定义 · 带状态", [
    "承重的是：规则好懂、好抽象、少特例、好改（元婴承重的是正确性）。机制没定：注册表（user 很想要；Blender 那一叠事件处理器可以考虑）/ 状态机 / 别的。",
    "第一步：拿到输入 → 控制 gizmo、去问拾取引擎、更新选区。第二步：拿到 gizmo 和拾取引擎的回话 → 发指令，改自己的状态。",
    "往右交出：界面要显示的状态、画面上的标记。",
    "现状：转视角、平移、缩放不经这里：壳里另一条路（src/app/gestures.ts → 工作台的相机键）。user 倾向相机也是工具。",
], fill="#2b2b2b", stroke="#111", dark=True,
    blender="一叠事件处理器，按先后问，谁接了就停：正在跑的模态操作 → gizmo → 当前工具的键表 → 后备工具（选）的键表 → 编辑器的键表 → 窗口的键表（11-30 核过 gizmo 和两张工具键表的先后）。转视角是键表里的模态操作，不是工具。")

# 左：配置
box(20, 320, 320, 330, "配置（外围）", "user 11-30 定：外围", [
    "一条设置 = 主人 + 键 + 值；每个主人有自己的版本拍子（user 11-30 定）。主人 = 一把工具或一个设置组。",
    "放在哪个家（文件 / 本机 / 库也就是账号）、什么时候存，归配置自己管，交互内核不管（user 11-30）。",
    "现状：工作台的登记表（src/interface/workbench/）已经有三个家，只接了「文件」那一家，只在内存里；不进撤销、不标脏，存文件的口（exportFile / importFile）还没人调。键：tool、mode、tool_options、snap_lock、editor_camera（相机），都跟文件、按编辑器场景各记一份。",
], blender="分在四处：场景里的工具设置、每把工具自己的属性、每个操作上一次的参数、用户偏好。前三处存进 .blend。")
arrow(342, 420, 378, 420, GREEN, "读", 348, 412)
arrow(378, 480, 342, 480, GREEN, "写", 348, 502)

# 右：界面零件的适配器、画面
box(1010, 320, 470, 150, "界面零件的适配器（外围，薄）", "user 11-30：先做薄的适配器", [
    "交互这边只认这一个口：交出「界面要显示的状态」（手上哪把工具、借着哪把、提示行、工具仪表盘和右键菜单该有哪几项），收回「人在界面上点了什么」（换工具、借工具、发即时命令、改一项设置）。",
    "界面零件（左栏、工具仪表盘、马后炮、右键菜单、提示行）在适配器后面；以后整个适配器划给界面零件去优化。",
])
arrow(962, 360, 1008, 360, BLUE)
arrow(1008, 420, 962, 420, ORANGE)
text(966, 352, "显示的状态", 11, BLUE); text(966, 440, "点了什么", 11, ORANGE)
box(1010, 480, 470, 115, "画面（画风 → 渲染引擎）", "现状", [
    "画面上的标记（预选、拾取高亮、引导线、框选的框、gizmo）是交互内核的输出（user 11-30）；长什么样归画风。现状：底座把这些放在自己的状态里，壳每帧读了、经画风交给渲染引擎（src/app/boot.ts）。选中的标记不在这里：它是派生数据，经显示走。",
])
arrow(962, 535, 1008, 535, BLUE, "标记", 966, 555)

# 右上：还开着的
xr, yr = 1010, 100
out.append(f'<rect x="{xr}" y="{yr}" width="470" height="200" rx="8" fill="#fff" stroke="#999" stroke-width="1.5" stroke-dasharray="6 4"/>')
text(xr + 12, yr + 24, "还开着的（AI 列的）", 15, "#111", "bold")
yy = yr + 48
for t in [
    "相机：算不算一把工具；工作台有自己的相机（user 11-30）——现在已经是工作台的一个键。",
    "现在在哪：查下来拆在三处，可能不需要单独一个口（见对话）。",
    "光标（英文 pointer）：user 倾向；VR 里那根线叫什么。",
    "命令的读：查下来运行时没有人读命令清单，可以不要这个口（见对话）。",
]:
    yy = para(xr + 14, yy, "· " + t, 440, 12, "#444") + 6

# 下：三家 + 指令接口
yb = 700
box(60, yb, 380, 200, "gizmo 模块（外围）", "user 11-30 定：外围", [
    "形状、按没按中、画法；可以像 Blender 写几样共用的控件（user：不是特别关键）。",
    "现状：src/view/transform-gizmo.ts、handle-pick.ts、handle-aux.ts；表和文案在 src/interface/tools/handles.ts。",
], blender="每个视口一份 gizmo 图，按 gizmo 组登记；一个 gizmo 自己判鼠标在不在它上面，能驱动一个操作或者改一个属性。")
box(560, yb, 380, 200, "拾取引擎", "user 定的边界", [
    "这一下光标下是什么、吸到哪。三维 = 3d 的拾取基座（拾取、选）+ 各家的吸附；二维画画会是另一份。",
    "读光标（这一下指着哪里 = 射线、屏幕上的距离和容差；不是 Blender 放在场景里的 3D 游标；代码名 PointerFrame）。",
], blender="没有统一的一家：编辑网格找最近的点 / 边 / 面各有函数，物体用画出来的选择缓冲，吸附在变换模块里另一套。")
box(1060, yb, 380, 200, "内核（命令 → 系统层 → 元婴）", "user 定的边界", [
    "往下只有指令：预演、落定、取消；改选区、换「正在编辑哪一层」也是指令（都在文档里，进撤销）。",
    "往上：拒了没有、命令说了什么；读文档和派生数据。",
], blender="操作（operator）：能不能做（poll）、起手、模态、执行；做完进撤销，最后一步可以改参数重做。")
arrow(430, 582, 340, yb - 2, BLUE, "出哪几样、原点和轴、\n悬停 / 正抓着的那个", 398, 625)
arrow(270, yb - 2, 395, 582, ORANGE, "抓到哪个把手", 250, 672, "end")
arrow(660, 582, 700, yb - 2, BLUE, "问：光标下是什么", 560, 640)
arrow(800, yb - 2, 760, 582, ORANGE, "点中的东西、吸到的点", 790, 640)
arrow(920, 582, 1120, yb - 2, BLUE, "指令（含改选区）", 1035, 650)
arrow(1340, yb - 2, 945, 582, ORANGE, "回话；读文档", 1200, 640)
out.append(f'<rect x="1060" y="925" width="380" height="50" rx="8" fill="#fff" stroke="#555" stroke-width="1.5"/>')
text(1072, 947, "指令接口（MCP）", 14, "#111", "bold")
text(1072, 966, "直接碰内核，不经交互（user：无头骑士）", 12, "#333")
arrow(1250, 923, 1250, yb + 202, BLUE)

# 最下：配置的数据模型
yd = 1000
out.append(f'<rect x="20" y="{yd}" width="1460" height="270" rx="8" fill="#f1f6ef" stroke="{GREEN}" stroke-width="1.5"/>')
text(34, yd + 26, "配置的数据模型（user 定了第一栏；别的是 AI 的草案）", 16, "#111", "bold")
cols = [
    ("一条设置 = 主人 + 键 + 值（定）", [
        "主人 = 一把工具（工具的 id），或者一个设置组（比如 gizmo 那一组、软选择、对称）。每项设置只有一个主人。",
        "每个主人有自己的版本拍子（user 11-30）：主人改了自己的键，只动自己的号。",
        "雏形：工作台 tool_options 里 handles 那一组（gizmo 开没开、朝向），几把工具共用。",
    ]),
    ("声明在代码里，值在配置里（草案）", [
        "主人登记一张声明：版本号、键、种类（开关 / 几选一 / 带单位的数 / 整数）、默认值、合法范围、放在哪个家。读写只照声明。",
        "工具声明「我读哪几个主人」：自己的 + 哪几个设置组。同一把工具从左栏拿还是快捷键借，读同一份。",
    ]),
    ("存的样子（草案）", [
        "{ 主人: { 版本, 值: { 键: 值 } } }，各个家各存一份。",
        "读进来：主人的版本比自己新、认不出的键、不合法的值，丢掉，提示一句（user：升版本丢了也行）。",
        "只管这一下的（空心框）不进配置，挂在手势上，手势结束就没。",
    ]),
    ("还要定的", [
        "存全部还是只存改过的（只存改过的 = 「没写就是默认」，和家规第 9 条要对一下；配置丢了也行，可能不在乎）。",
        "设置组有哪几组；吸附、取整各工具共用还是各记各的。",
        "相机算不算一条配置（现在是工作台的一个键）。",
    ]),
]
cx = 34
for t, bs in cols:
    text(cx, yd + 60, t, 14, GREEN, "bold")
    yy = yd + 84
    for b in bs:
        yy = para(cx, yy, b, 330, 12, "#333") + 6
    cx += 362

out.append("</svg>")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "20261130-interaction-system-big-picture.svg")
open(p, "w").write("\n".join(out))
print(p)
