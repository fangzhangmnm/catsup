# 生成 ai-docs/20261130-interaction-system-big-picture.svg —— 交互系统的大局图（讨论稿；user 11-30：「交互系统的边界就是交互系统的大局图，只是我们先画边界」，先只画边界）。改图改这个脚本，再跑 python3 本文件。
# created 2026-11-30 by Claude Opus 5.5。来源：讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十二轮（user 口述边界：中间黑箱，上 = 输入，下 = gizmo、拾取引擎、内核，侧面 = 持久化进工作台的配置）。
import html, os

W, H = 1500, 1160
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
    n = int(width_px / size) - 1
    for ln in wrap(s, n):
        text(x, y, ln, size, fill); y += lh
    return y
def box(x, y, w, h, title, tag, body, fill="#fff", stroke="#555", dash=False, title_fill="#111", body_fill="#333", blender=None):
    d = ' stroke-dasharray="6 4"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{d}/>')
    text(x + 12, y + 22, title, 15, title_fill, "bold")
    if tag: text(x + w - 10, y + 20, tag, 11, "#666" if title_fill == "#111" else "#ccc", anchor="end")
    yy = y + 44
    for b in body:
        yy = para(x + 12, yy, b, w - 24, 12, body_fill) + 4
    if blender:
        yy = para(x + 12, yy + 2, "Blender：" + blender, w - 24, 11, "#7a5c00" if title_fill == "#111" else "#e8c96a")
    return yy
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
text(20, 58, "2026-11-30 · Claude Opus 5.5 画 · 讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十二轮 · 边界照 user 口述；标「AI 列的」「草案」的没拍 · 中间怎么做先不管", 12, "#555")
text(20, 78, "蓝 = 往下：叫它、交给它 · 橙 = 往上：回话、结果 · 绿 = 读写配置 · 实线框 = user 定的边界 · 虚线框 = AI 列的、可能漏的口子 · 棕字 = Blender 里对应的东西（凭记忆，没核源码的标了）", 12, "#555")

# 上：输入
box(380, 100, 580, 150, "输入输出的抽象（外围）", "user 11-30 定：外围", [
    "设备事件进来：鼠标、笔、手指、VR 手柄、键盘。交出去：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 长按；按了哪个键、打了什么字；这一下是哪种设备。",
    "画画以后要多交压力和倾斜（仓里现在的规矩写着「工具不读压力」，到时要改）。",
], blender="窗口层把系统事件翻成统一的事件（wmEvent：类型、按下 / 松开、修饰键、坐标、平板的压力和倾斜）。")
arrow(670, 252, 670, 318, BLUE, "只往下（user：从 input 只有上没有下）", 680, 290)

# 中：黑箱
box(380, 320, 580, 240, "交互内核（黑箱）", "规则和定义 · 带状态", [
    "承重的是：规则好懂、好抽象、少特例、好改（元婴承重的是正确性）。机制没定：注册表（user 很想要）/ 状态机 / 别的。",
    "第一步：拿到输入 → 控制 gizmo、去问拾取引擎、更新选区。",
    "第二步：拿到 gizmo 和拾取引擎的回话 → 发指令，改自己的状态。",
    "不是：输入抽象、gizmo、拾取 / 选 / 吸附、配置的存储、界面、命令怎么改数据。",
], fill="#2b2b2b", stroke="#111", title_fill="#fff", body_fill="#e6e6e6",
    blender="一叠事件处理器，按先后问，谁接了就停：正在跑的模态操作 → gizmo → 当前工具的键表 → 后备工具（选）的键表 → 编辑器的键表 → 窗口的键表。工具 = 键表 + gizmo 组 + 光标 + 设置的登记（11-30 核过前两样的先后）。")

# 侧：配置
box(20, 320, 300, 270, "配置（持久化进工作台）", "user 11-30 定：外围", [
    "用户配置和工具配置：几把工具共享的、每把工具私有的。",
    "要一个干净、数据化的结构；升版本不兼容丢了也行。",
    "现在：工作台的键 tool_options（工具 → 选项 → 值，照老程序的 21 行表）、snap_lock、tool、editor_camera，都跟着文件、按编辑器场景各记一份。",
], blender="分在四处：场景里的工具设置（吸附、轴心、朝向、软选择）、工作区里每把工具的属性、每个操作上一次的参数、用户偏好（键位、拖的门槛）。前三处存进 .blend。")
arrow(322, 410, 378, 410, GREEN, "读", 336, 402)
arrow(378, 470, 322, 470, GREEN, "写", 336, 492)

# 下：三家
yb = 650
box(60, yb, 380, 210, "gizmo 模块（外围）", "user 11-30 定：外围", [
    "形状、按没按中、画法；可以像 Blender 写几样共用的控件。",
    "现在：src/view/transform-gizmo.ts、handle-pick.ts、handle-aux.ts（经画风交渲染引擎）；表和文案在 src/interface/tools/handles.ts。",
], blender="每个视口一份 gizmo 图，里面按 gizmo 组登记；一个 gizmo 自己判鼠标在不在它上面、能直接驱动一个操作或者改一个属性。")
box(560, yb, 380, 210, "拾取引擎", "user 定的边界", [
    "这一下光标下是什么、吸到哪。三维 = 3d 的拾取基座（拾取、选）+ 各家的吸附；二维画画会是另一份。",
    "它读光标（user 11-30 定的词：这一下指着哪里 = 射线、屏幕上的距离和容差；不是 Blender 那种放在场景里的 3D 游标；代码名还是 PointerFrame、大局图上还叫「指针这一帧的形状」）：桌面相机一份、VR 手柄一份。",
], blender="没有统一的一家：编辑网格找最近的点 / 边 / 面各有函数，物体用画出来的选择缓冲，吸附在变换模块里另一套（凭记忆）。")
box(1060, yb, 380, 210, "内核（命令 → 系统层 → 元婴）", "user 定的边界", [
    "往下只有指令：预演、落定、取消；改选区也是指令（选区在图元的 select 列里，进撤销）。",
    "往上：拒了没有、命令说了什么；读文档和派生数据（选区、选中的标记）。",
], blender="操作（operator）：能不能做（poll）、起手（invoke）、模态（modal）、执行（exec）；做完进撤销，最后一步可以改参数重做。")
arrow(430, 562, 340, yb - 2, BLUE, "出哪几样、原点和轴、\n悬停 / 正抓着的那个", 398, 600, "start")
arrow(270, yb - 2, 395, 562, ORANGE, "抓到哪个把手", 250, 618, "end")
arrow(660, 562, 700, yb - 2, BLUE, "问：光标下是什么", 560, 610, "start")
arrow(800, yb - 2, 760, 562, ORANGE, "点中的东西、吸到的点", 790, 610, "start")
arrow(900, 562, 1180, yb - 2, BLUE, "指令（含改选区）", 1010, 590, "start")
arrow(1300, yb - 2, 962, 520, ORANGE, "拒了 / 说了什么；读选区和文档", 1150, 560, "start")

# 右：可能漏的口子
xr, yr = 1000, 100
out.append(f'<rect x="{xr}" y="{yr}" width="480" height="420" rx="8" fill="#fff" stroke="#999" stroke-width="1.5" stroke-dasharray="6 4"/>')
text(xr + 12, yr + 24, "可能漏的口子（AI 列的，等 user 看）", 15, "#111", "bold")
gaps = [
    ("界面零件：既是输出也是输入", "左栏亮哪格、工具仪表盘、马后炮、右键菜单、提示行要读内核的状态；点左栏、点仪表盘、点菜单又是另一种输入，不经输入抽象。"),
    ("画面上的标记：输出", "预选、拾取高亮、引导线、框选的框、手势中的预览，都要画出来。归 gizmo、画风还是另一个口没定。"),
    ("相机和看的手势", "转视角、平移、缩放算不算交互；光标要用相机算。"),
    ("命令清单：读", "哪些指令存在、这一刻能不能做（合法选区）、上没上架、从哪个入口叫。"),
    ("现在在哪：读", "开着哪个工作台、正在编辑哪一层、手上是哪把工具。"),
    ("时间", "连击、长按、点和拖的门槛：在输入抽象里还是内核里。"),
    ("指令接口（MCP）", "直接从命令那一层进，不经交互：画在边界外面对不对。"),
]
yy = yr + 50
for t, b in gaps:
    text(xr + 14, yy, "· " + t, 13, "#111", "bold"); yy += 18
    yy = para(xr + 26, yy, b, 440, 12, "#444") + 8

# 下：配置的数据模型草案
yd = 900
out.append(f'<rect x="20" y="{yd}" width="1460" height="240" rx="8" fill="#f1f6ef" stroke="{GREEN}" stroke-width="1.5"/>')
text(34, yd + 26, "配置的数据模型（AI 的草案，没拍）", 16, "#111", "bold")
cols = [
    ("一条设置 = 主人 + 键 + 值", [
        "主人 = 一把工具（工具的 id），或者一个设置组（组名，比如 gizmo 那一组、软选择、对称）。每项设置只有一个主人。",
        "现成的雏形：工作台 tool_options 里 handles 那一组（gizmo 开没开、朝向），几把工具共用。",
    ]),
    ("声明在代码里，值在工作台", [
        "主人登记一张声明：键、种类（开关 / 几选一 / 带单位的数 / 整数）、默认值、合法范围。读写只照声明。",
        "工具声明「我读哪几个主人」：自己的 + 哪几个设置组。同一把工具从左栏拿还是快捷键借，读同一份。",
    ]),
    ("存的样子", [
        "平的一张：{ 主人: { 键: 值 } }，按工作台存。",
        "读进来照声明认：认不出的主人、键，不合法的值，丢掉，提示一句（升版本丢了也行）。",
        "只管这一下的（空心框）不进存储，挂在手势上，手势结束就没。",
    ]),
    ("要 user 定的", [
        "跟文件走还是跟设备走（现在全部跟文件、按编辑器场景各记一份；键位、设备这类也许跟设备）。",
        "存全部还是只存改过的（只存改过的 = 「没写就是默认」，和家规第 9 条的说法要对一下；配置丢了也行，可能不在乎）。",
        "设置组有哪几组；吸附、取整各工具共用还是各记各的。",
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
