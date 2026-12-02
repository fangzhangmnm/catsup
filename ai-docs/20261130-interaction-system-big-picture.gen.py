# 生成 ai-docs/20261130-interaction-system-big-picture.svg —— 交互系统的大局图（讨论稿；user 11-30：「交互系统的边界就是交互系统的大局图，只是我们先画边界」，先只画边界）。
# 改图改这个脚本，再跑 python3 本文件。
# created 2026-11-30 by Claude Opus 5.5。来源：讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十四轮。
# 三层（user 11-30 第三十四轮）：最上 = 输入输出、界面零件；核心 = 黑箱和配置（黑箱以后展开成一个宽的东西）；下面 = gizmo、拾取、画面、内核。MCP 和交互没关系，不画。
import html, os

W, H = 1500, 1250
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
def box(x, y, w, h, title, tag, body, fill="#fff", stroke="#555", dark=False, blender=None):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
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
def band(y, h, name):
    out.append(f'<rect x="10" y="{y}" width="{W - 20}" height="{h}" rx="10" fill="none" stroke="#bbb" stroke-dasharray="3 5"/>')
    text(22, y + 16, name, 12, "#888", "bold")

BLUE, ORANGE, GREEN = "#1f5fbf", "#c8660a", "#2e7d32"
out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', sans-serif">')
out.append("<defs>" + "".join(f'<marker id="a{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>' for c in (BLUE, ORANGE, GREEN)) + "</defs>")
out.append(f'<rect width="{W}" height="{H}" fill="#fafaf7"/>')
text(20, 34, "三维 · 交互系统的大局图（讨论稿：先画边界）", 22, "#111", "bold")
text(20, 58, "2026-11-30 · Claude Opus 5.5 画 · 讨论日记 ai-docs/talks/20261130-gesture-base.md 第三十到三十四轮 · 三层照 user 11-30 · 标「现状」「AI」「草案」的没拍 · 中间怎么做先不管", 12, "#555")
text(20, 78, "user 11-30：「我们现在做的是头，不是元婴。人类的头减去脑子就是输入输出」 · 蓝 = 往下 / 交出去 · 橙 = 往上 / 回话 · 绿 = 读写配置 · 棕字 = Blender 里对应的（凭记忆，标了核过的除外）", 12, "#555")

# ---- 最上一层 ----
band(92, 220, "最上一层：输入输出、界面零件")
box(40, 112, 680, 190, "输入输出的抽象", "外围", [
    "设备事件进来：鼠标、笔、手指、VR 手柄、键盘。交出去：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 长按；键、打的字；哪种设备；光标；每个事件带时间戳。连击、长按、点和拖的门槛归它；交互里不 import 钟（user 11-30）。",
    "现状：新程序里钟只在 src/user-space/input-abstraction/dom.ts 里叫（src/app/gestures.ts 是老程序的，新程序不打它）；画画以后要多交压力和倾斜。2026-12-02（UX 表第 36 件）：键盘也在这里听（keyboard.ts，整页一处；给不给浏览器只看键盘归谁）；接到网页上只有 attachInput 一个入口，交出去的全部是 InputReceiver，交互内核的 kernel.input 实现它；面的名册 = 输入闸 src/controller/input-gate.ts。",
], blender="窗口层把系统事件翻成统一的事件（wmEvent：类型、按下 / 松开、修饰键、坐标、时间、平板的压力和倾斜）。")
box(780, 112, 680, 190, "界面零件（经一个薄的适配器）", "外围", [
    "交互这边只认适配器这一个口：交出「界面要显示的状态」，收回「人在界面上点了什么」（换工具、借工具、发即时命令、改一项设置）。",
    "界面要显示的状态（左栏亮哪格、借着哪把、提示行、工具仪表盘、马后炮、右键菜单该有哪几项）是一座大屎山：归 UX，先尽力整理，抽象是 UI 那一轮的事（user 11-30）。以后整个适配器划给界面零件去优化。",
])

# ---- 核心层 ----
band(330, 330, "核心层：黑箱和配置")
box(40, 352, 1040, 296, "交互内核（黑箱；以后展开成一个宽的东西）", "规则和定义 · 带状态", [
    "承重的是：规则好懂、好抽象、少特例、好改（元婴承重的是正确性）。机制没定：注册表（user 很想要；Blender 那一叠事件处理器可以考虑）/ 状态机 / 别的。",
    "第一步：拿到输入 → 控制 gizmo、去问拾取、更新选区。第二步：拿到 gizmo 和拾取的回话 → 发指令，改自己的状态。往外交出：界面要显示的状态、画面上的标记。",
    "相机：转视角、平移、缩放收进这里（user 11-30：相机不算工具，但现在先管）；相机的值住工作台。以后贴图编辑这类视图归谁、要不要接许多不同的东西，遇到再抽象。现状（2026-12-02，UX 表第 36 件）：输入抽象层认出转、平移、缩放，交给交互内核的输入口（kernel.input.camera），交互内核写工作台的相机键，不经工具的底座。一下键归谁也在这里一处定：弹出的东西（只接 Esc）→ 手势里的工具 → 键表 → 底座（锁轴、打数、回车、Esc）。一下滚轮归谁也在这里定（2026-12-02）：手势里的工具（倒角和圆的段数）→ 手上那把工具标着滚轮的那一格（环切的几刀）→ 软选择的半径 → 缩放；输入抽象层只数格子。",
    "现在在哪（收纳，三处各有主人）：正在编辑哪一层 = 文档里的状态，命令改、进撤销，从内核读；开着哪个工作台、模式、手上的工具 = 工作台的键（配置那一侧）；借着哪把、手势进行到哪 = 黑箱自己的状态。",
    "不要的口：命令的读（user 11-30）。运行时没有人读命令登记册，能不能做由工具读文档判。",
], fill="#2b2b2b", stroke="#111", dark=True,
    blender="一叠事件处理器，按先后问，谁接了就停：正在跑的模态操作 → gizmo → 当前工具的键表 → 后备工具（选）的键表 → 编辑器的键表 → 窗口的键表（11-30 核过 gizmo 和两张工具键表的先后）。转视角是键表里的模态操作。")
box(1120, 352, 340, 296, "配置", "外围", [
    "一条设置 = 主人 + 键 + 值；每个主人有自己的版本拍子；只存改过的（user 11-30）。主人 = 一把工具或一个设置组。",
    "放在哪个家（文件 / 本机 / 库也就是账号）、什么时候存归配置自己管，交互内核不管。",
    "现状：工作台的登记表（src/user-space/workbench/）有三个家，只接了文件、只在内存里；不进撤销、不标脏；存进文件的口没人调。",
], blender="分在四处：场景里的工具设置、每把工具自己的属性、每个操作上一次的参数、用户偏好；前三处存进 .blend。")
arrow(1082, 470, 1118, 470, GREEN, "读", 1088, 462)
arrow(1118, 530, 1082, 530, GREEN, "写", 1088, 552)

# 上 ↔ 核心
arrow(380, 304, 380, 350, BLUE, "只往下", 390, 334)
arrow(980, 350, 980, 304, BLUE)
arrow(1060, 304, 1060, 350, ORANGE)
text(870, 334, "显示的状态", 12, BLUE); text(1068, 334, "点了什么", 12, ORANGE)

# ---- 下面一层 ----
band(678, 250, "下面一层：gizmo、拾取、画面、内核")
yb, bw = 700, 340
box(40, yb, bw, 216, "gizmo", "外围", [
    "形状、按没按中、画法；可以像 Blender 写几样共用的控件（user：不是特别关键）。",
    "现状：src/view/transform-gizmo.ts、handle-pick.ts、handle-aux.ts；表和文案在 src/user-space/tools/handles.ts。",
], blender="每个视口一份 gizmo 图，按 gizmo 组登记；一个 gizmo 自己判鼠标在不在它上面。")
box(400, yb, bw, 216, "拾取", "", [
    "这一下光标下是什么、吸到哪。三维 = 3d 的拾取基座（拾取、选）+ 各家的吸附；二维画画会是另一份。",
    "读光标（user 11-30 定的词：这一下指着哪里；不是 Blender 的 3D 游标）。",
], blender="没有统一的一家：编辑网格找最近的点 / 边 / 面各有函数，物体用画出来的选择缓冲，吸附另一套。")
box(760, yb, bw, 216, "画面（画风 → 渲染引擎）", "", [
    "画面上的标记（预选、拾取高亮、引导线、框选的框、gizmo 的样子）由交互内核交出，长什么样归画风（user 11-30）。",
    "现状（2026-12-02，UX 表第 37 件）：底座的状态分成给界面的和给画面的两份；交互外围的翻译（src/user-space/interaction/periphery/marks.ts）把给画面的那一份翻成辅助几何，有哪几种颜色类型归交互，什么颜色、多少像素归画风。框选的框是屏幕坐标的辅助几何，渲染引擎画。交互的组装单独一个文件（assembly.ts）。选中的标记是派生数据，外框的画法在画风，不在这里。",
])
box(1120, yb, bw, 216, "内核（命令 → 系统层 → 元婴）", "", [
    "往下只有指令：预演、落定、取消；改选区、换正在编辑的那一层也是指令。",
    "往上：拒了没有、命令说了什么；读文档和派生数据。",
], blender="操作（operator）：能不能做、起手、模态、执行；做完进撤销，最后一步可以改参数重做。")
for cx, down, up in [(210, "出哪几样、原点和轴、悬停的那个", "抓到哪个把手"), (570, "问：光标下是什么", "点中的、吸到的"), (930, "标记", None), (1290, "指令", "回话；读文档")]:
    arrow(cx - 30, 650, cx - 30, 698, BLUE)
    text(cx - 36, 668, down, 11, BLUE, anchor="end")
    if up:
        arrow(cx + 30, 698, cx + 30, 650, ORANGE)
        text(cx + 36, 690, up, 11, ORANGE)

# ---- 配置的数据模型 ----
yd = 950
out.append(f'<rect x="20" y="{yd}" width="1460" height="280" rx="8" fill="#f1f6ef" stroke="{GREEN}" stroke-width="1.5"/>')
text(34, yd + 26, "配置的数据模型（第一栏 user 定了；别的是 AI 的草案）", 16, "#111", "bold")
cols = [
    ("一条设置 = 主人 + 键 + 值（定）", [
        "主人 = 一把工具（工具的 id），或者一个设置组（比如 gizmo 那一组、软选择、对称）。每项设置只有一个主人。",
        "每个主人有自己的版本拍子；只存改过的（user 11-30：MoonSinger 存全部是为了渲染正确，交互没那么高的安全需求）。",
    ]),
    ("声明在代码里，值在配置里（草案）", [
        "主人登记一张声明：版本号、键、种类（开关 / 几选一 / 带单位的数 / 整数）、默认值、合法范围、放在哪个家。读写只照声明。",
        "工具声明「我读哪几个主人」：自己的 + 哪几个设置组。同一把工具从左栏拿还是快捷键借，读同一份。",
    ]),
    ("存的样子（草案）", [
        "{ 主人: { 版本, 值: { 改过的键: 值 } } }，各个家各存一份。",
        "读进来：主人的版本比自己新、认不出的键、不合法的值，丢掉，提示一句（升版本丢了也行）。",
        "只管这一下的（空心框）不进配置，挂在手势上，手势结束就没。",
    ]),
    ("还要定的", [
        "设置组有哪几组；吸附、取整各工具共用还是各记各的。",
        "雏形：工作台 tool_options 里 handles 那一组（gizmo 开没开、朝向），几把工具共用；相机现在是工作台的一个键。",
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
