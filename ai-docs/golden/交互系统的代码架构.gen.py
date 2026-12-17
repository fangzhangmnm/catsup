# 生成 ai-docs/golden/交互系统的代码架构.svg —— 交互这一块里面的模块和接线。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-11-30 by Claude Opus 5.5（当时是讨论稿「交互系统的大局图：先画边界」）。
# 2026-12-06 Claude Fable 5.2 整张重写（user 12-05：「golden应该积极重构……整理重写对齐一下」）：只画现在程序里的样子，对着 src 的文件画；
#   讨论稿里没拍的、Blender 的对照、配置的草案都拿掉了。规则（工具分几类、默认选择行为、两种范式）不在这张，在 ai-docs/golden/交互的规则.svg。
#   来源：src/user-space/（interaction、tools、input-abstraction、ui-adapter、workbench）、src/controller、src/app/ui、src/app/boot.ts 的 import 和接口，
#   和三维仓 CLAUDE.md 第二节。旧的那一版在 git 历史里（7f71f0bf 之前）。
import html, os

W = 1560
PAD = 24
BLUE, ORANGE, GREEN, GRAY = "#1f5fbf", "#c8660a", "#2e7d32", "#666"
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
    return h + 8
def draw_box(b, x, y, w, h):
    fill, stroke = b.get("fill", "#fff"), b.get("stroke", "#555")
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="{b.get("sw", 1.5)}"/>')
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
GAP = 18
def row(boxes, y, x0=PAD, width=W - 2 * PAD):
    """一排格子，宽度照 span 分；交回这一排的高度和每格的 (x, w)。"""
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

# ───────── 内容 ─────────
y = 34
text(PAD, y, "三维 · 交互系统的代码架构", 24, "#111", "bold")
y += 24
text(PAD, y, "交互这一块里面有哪些模块、谁和谁接。边界：从设备事件进来，到发出命令为止。只画现在程序里的样子；棕字 = 文件在哪。as-of 2026-12-06（v0.19 的新程序）。", 13, GRAY)
y += 19
text(PAD, y, "规则（工具分几类、默认选择行为、两种范式、对齐）不在这张，在 ai-docs/golden/交互的规则.svg。整个程序的四层在《整体的代码架构》，这张是它用户态里交互那一格的展开。", 13, GRAY)
y += 19
text(PAD, y, "箭头：", 13, GRAY); text(PAD + 44, y, "蓝 = 往外交出 / 往下发", 13, BLUE); text(PAD + 210, y, "橙 = 往回 / 回话", 13, ORANGE); text(PAD + 340, y, "绿 = 读写工作台", 13, GREEN)
y += 22

# ── 一、两个外围
y = band(y, "一、两个外围", "人看到的和人碰到的。两边互不认识，各自只认识下面那一个口。")
UI_WIDGETS = dict(title="界面小部件", where="src/app/ui/ · tool-rail（工具栏）· on-screen-key-row（☰ 下面屏幕上的键）· icon-grid（工具调色盘）· nav-menu（多级菜单）· pinned-page（钉在三维位置上的页）· anchored-window（钉在一个钮上的窗）· field-strip（条上几格 + 「…」）· field-control（一格的控件：开关、数、下拉、文字）· drag-handle（拖动手柄）",
                  body=["只吃自己的输入和回调。不认识交互内核、文档、工作台。",
                        "树形列表（只画看得见的行、拖、右键）在界面零件库 @internal/workbench-elements（2026-12-07 搬过去），适配器直接用。",
                        "色轮和色名也在界面零件库（0.7.0，2026-12-12，从画画仓搬）：三维里只有 color-wheel.ts 认识它，配上字和色表；取色面板那扇窗的适配器从 color-wheel.ts 拿。",
                        "排版的规则和 DOM 的画法分开（tool-rail 的 ToolRailModel、pinned-page-placement、anchored-placement 都不碰 DOM），VR 换一种画法时规则不抄第二份。"],
                  fill="#f4f4f4")
ADAPTER = dict(title="适配器", where="src/user-space/ui-adapter/ · toolbar · on-screen-keys · tool-config · last-step-edit · dialog（弹窗）· tool-guard（工具护栏）· context-popup · view-column · canvas-cursor · hierarchy（层级窗口）· object-window（物件设置窗口）；入口 mountUiAdapter",
               body=["界面这一侧唯一认识接口的地方。只做两件事：display 的一栏变了 → 换零件的样子；人点了、改了、拖了 → act / set / drag / list。",
                     "可以记排版、判断「是点还是拖」。不读文档、不跑命令、不写工作台、不判断能不能做、不拼提示行的话。"],
               fill="#e8f0fb", stroke=BLUE)
INPUT = dict(title="输入抽象层", where="src/user-space/input-abstraction/ · dom · press · devices · wheel · keyboard-input-router（键盘输入路由）· context-menu（右键那一半）· text-control；入口 attachInput", span=1.25,
             body=["设备事件进来（鼠标、笔、手指、键盘、滚轮），悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 重按出去。点和拖只在这里分；认设备、推范式（shortcutParadigmOf）。",
                   "整页只在这里听键盘和右键：键给不给浏览器只看键盘现在归谁（白名单），不看键表。",
                   "键盘归谁 = 输入闸 input-abstraction/input-gate.ts：超然的面开着时什么都不进交互内核；指着浮窗时键归浮窗。"],
             fill="#e8f0fb", stroke=BLUE)
h1, p1 = row([UI_WIDGETS, ADAPTER, INPUT], y)
y1_bottom = y + h1
y = y1_bottom + ARROW_GAP

# ── 二、两个口
y_port_label = y - ARROW_GAP
y = band(y - 6, "二、交互对外的口", "接口上只过数据，不过函数。改成员先报 user。")
UI_IF = dict(title="交互内核和界面之间的抽象接口（六个成员）", where="src/user-space/interaction/ui-interface.ts · InteractionUiInterface", span=1.6,
             body=["display：界面要显示的状态，一份算出来的只读数据，十六栏——rail（左栏）、shortcutTool（进着的快捷工具）、fixed（撤销、重做）、popup（右键弹出）、page（跟着选区的小页）、pointerIcon、pointerBlocked（光标打叉）、toolGuard（工具护栏：一句为什么 + 一颗 consent 钮；没有 = null）、status（提示行）、chrome（窗藏没藏）、viewNavigation（右上角）、toolConfig（工具仪表盘）、lastStepEdit（马后炮）、dialog（弹窗：一条即时命令跑之前先填参数；没开 = null）、document（开着的文档）、windows（浮窗的钮）、refused（做不了）、lists（清单：一张一格，窗没开 = null；现在只有层级）、object（物件设置窗口：盯着的是谁、一节一节的字段；窗没开 = null）。",
                   "cursor()：开一本账，问哪几栏变了。set(配置组, 键, 值, 手还没松)：改一个用户配置字段，拖着时带「手还没松」、松手交一次定了；配置组写保留的名字 = 马后炮的一个参数、物件设置窗口的一格（落成一条命令，不进配置）。act(id)：点了一个交互操作项。drag(id, 挪了多少)：拖了一个可以拖动的控件。list(哪张清单, 动作)：清单里一行上的动作，带参数（点、展开、点「×N」、点行尾的格子、改名、拖到谁下面、右键；窗上的：标题栏的开关、换页；2026-12-06 加的，12-07 补）。"],
             fill="#fff7e0", stroke="#b58900", sw=2.2)
IN_IF = dict(title="输入的口（十四个成员）", where="src/user-space/input-abstraction/index.ts · InputReceiver；交互内核的 kernel.input 实现它", span=1.0,
             body=["key、pointer、cursor、context（右键）、camera（转 / 平移 / 缩放）、wheel、multiFingerTap。",
                   "输入抽象层要问的三件事：gestureInProgress、penPress（笔在这把工具里要不要重按）、viewport。"],
             fill="#fff7e0", stroke="#b58900", sw=2.2)
MARKS_IF = dict(title="画面的口", where="src/user-space/interaction/periphery/marks.ts · InteractionMarks", span=0.8,
                body=["画面上的标记：吸附点、引导线、预选、拾取高亮、把手、框选的圈。交出去的是辅助几何（AuxItem）。"],
                fill="#fff7e0", stroke="#b58900", sw=2.2)
h2, p2 = row([UI_IF, IN_IF, MARKS_IF], y)
y2_top, y2_bottom = y, y + h2
# 外围 ↔ 口 的箭头
ax = p1[1][0] + p1[1][1] * 0.35
varrow(ax, y2_top - 30, y1_bottom + 4, BLUE, "display、cursor()")
varrow(ax + 190, y1_bottom + 4, y2_top - 30, ORANGE, "set / act / drag / list")
ix = p1[2][0] + p1[2][1] * 0.45
varrow(ix, y1_bottom + 4, y2_top - 30, BLUE, "键、指针、滚轮、右键、相机手势")
y = y2_bottom + ARROW_GAP

# ── 三、交互
y3_label = y - 6
y = band(y3_label, "三、交互", "src/user-space/interaction/。交互内核只写规则；不带规则的功能放交互外围；把几块装起来只在组装。")
KERNEL = dict(title="交互内核", where="kernel.ts 483 行 · actions.ts 371 行（动作的门）· command-say.ts（命令说的话 → 提示行）· last-step-edit.ts（马后炮模块）· dialog.ts（弹窗模块）· field-drag.ts（拖着改一格字段）", span=1.7,
              body=["算 display：左栏照放置表、键照键表、仪表盘的几格照工具选项的声明、文档那一栏照文档的口。",
                    "一下键归谁，一处定：弹出的东西（只接 Esc）→ 手势里的工具 → 键表（认出的动作和 act 进同一个门）→ 底座（锁轴、打数、回车、Esc）。没有手势、马后炮亮着时的回车 = 收起马后炮；反引号 = 叫底座给上一步打数。",
                    "一下滚轮归谁，一处定：手势里的工具 → 手上那把工具标着 wheel 的那一格 → 软选择的半径 → 缩放。",
                    "set 分路：一把工具的配置组 / 共享的配置组 → 工作台的配置；马后炮的保留组 → 马后炮模块（把历史最上面那一步换参数重做；记着能再做一次的那一步）。",
                    "拖着改一格会落成命令的字段（field-drag.ts，2026-12-16）= 文档里一个开着的手势：每一下回到记号重跑，松手落定成一步，Esc = 像没拖过；点了别处、别的动作 = 先落定。",
                    "弹窗（dialog.ts，2026-12-12）：一条即时命令声明了「跑之前先填参数」= 点它开弹窗。弹窗开着 = 文档里一个开着的手势（不经底座）：改一格 = 回到记号、换参数重跑；确定 = 落定成一步；取消 = 像没做过。它开着时「确定」「取消」先归它，别的键、指针、右键、别的交互操作项都不收；界面那一侧照它叫窗口系统把别的浮窗藏起、关了复原。",
                    "工具的前提（2026-12-12）：整把工具这一刻能不能用只在底座问（工具类型的 premise，加底座自带的「基于选区的快捷工具要有选区」）。交互内核只把底座的两样翻成 display：打叉 → pointerBlocked，被拦的那一下交的内容 → toolGuard；点 consent = 护栏收、照那一份走点一项即时命令的同一个入口（一串调用落定成一步，或者开弹窗）；「取消」排在菜单之后先收护栏。",
                    "相机手势写工作台的相机键，不经底座。右键弹出、跟着选区的小页钉在屏幕上的哪里（pinOf）在这里算。"],
              fill="#eaf5ea", stroke=GREEN, sw=2.2)
PERIPHERY = dict(title="交互外围", where="periphery/marks.ts 67 行", span=0.75,
                 body=["把底座的 base.marks 五栏翻成辅助几何。有哪几种颜色类型、「吸附的种类 → 颜色类型」归这里；什么颜色、多少像素、虚线怎么画归画风。",
                       "交互内核不 import 它。"],
                 fill="#eaf5ea", stroke=GREEN)
ASSEMBLY = dict(title="组装", where="assembly.ts 77 行 · assembleInteraction", span=0.95,
                body=["把吸附的缓存、工具的底座、交互内核、交互外围装起来，交出三个口：ui、input、marks。",
                      "工具从三处来：底座自带的、变换这一族、各家引擎交的（排在后面）。右键弹出的项在这里拼：工具交的 + 不分引擎的 + 各家挂的。",
                      "app 壳不直接装底座和交互内核。"],
                fill="#eaf5ea", stroke=GREEN)
LISTS = dict(title="清单；物件设置窗口", where="lists/list.ts（形状）· lists/hierarchy.ts（层级）· object-window.ts（物件设置窗口）· object-sections/（窗里的节由各家交）· asset-name.ts", span=1.0,
             body=["一种视图一份，都是一个形状：把数据基座里的东西排成一行一行带深度的、收行上的动作。交互内核只照名字接。不是派生数据：展开着哪些、同一个定义的几份合不合成一行住工作台的视图（跟着文件走），清单读它；写只在行上的动作和上游变了先跟一遍那一步，排行只读。",
                   "层级：读实例化物体的表；点一行 = 画布上点中同一个部件的那条规矩（先写视图进到它的主人那一层）；行尾的格子 = 部件的 hidden / locked / select_locked（写法只有「选」的 partFlagCalls 一份）；右键一行 = 底座的 context、点中的由清单交，弹出来的钉在那一行上；改名 = 定义的 name；拖 = part.set_parent（世界里不动）/ document.part.reorder。",
                   "资源（读依赖图和 asset 系统）、图层各写一份，以后的素材架也是，接口和树形列表不用改。",
                   "物件设置窗口（2026-12-07）：一样东西的字段。盯着谁是这扇窗自己的一个显式的指针（默认 = 现在在的这一层；右键「物件设置」换成点中的那一份部件），不跟着选区变、不进撤销、不写选区。名字的读法和改名的写法 = asset-name.ts（和层级共用）；藏起、锁定、锁定选择 = 「选」的 partFlagCalls（和层级行尾的格子共用）；摆放的数 = part.set_transform；做成唯一 = part.make_unique。窗只管盯着谁、开着哪一页；窗里的节由各家交（object-sections/source.ts：page、sections、set、act），现在两家：part.ts（名字、这一份、摆放）、modifiers.ts（「修改器」那一页：清单里一个条目一节）。加一摊东西 = 写一家、交互内核递的那一串里加一行。"],
             fill="#eaf5ea", stroke=GREEN)
h3, p3 = row([KERNEL, LISTS, ASSEMBLY, PERIPHERY], y)
y3_top, y3_bottom = y, y + h3
kx = p3[0][0] + p3[0][1] * 0.3
varrow(kx, y3_top - 30, y2_bottom + 4, BLUE, "算出 display")
varrow(kx + 140, y2_bottom + 4, y3_top - 30, ORANGE, "set / act / drag / list")
varrow(p3[0][0] + p3[0][1] * 0.78, y2_bottom + 4, y3_top - 30, BLUE, "输入（kernel.input）")
varrow(p3[3][0] + p3[3][1] * 0.5, y3_top - 30, y2_bottom + 4, BLUE, "标记")
y = y3_bottom + ARROW_GAP

# ── 四、工具
y = band(y - 6, "四、工具", "src/user-space/tools/。工具只填自己的那几格；能写成全局的规矩都在底座。")
BASE = dict(title="工具的底座", where="base.ts 832 行 · openToolBase", span=1.35,
            body=["拿着：手上的模式工具（state.tool）、进着的快捷工具（state.shortcutTool）、开着的手势、把手、打的数、锁的轴、落定的那一步交的马后炮（state.lastStepEdit）、刚落定的那一下手势（留着给上一步打数时重新打开，寿命同马后炮）。",
                  "一下按下归这把工具还是归默认选择行为，只在这里判（pressGoesTo，照变体明写的种类）。",
                  "手势的生命：起手、每一下预演、落定、取消、多步的下一步、把刚落定的那一下重新打开（retypeLast：给上一步打数，走的还是手势里打数、锁轴那一段）；笔抬起和重按的收尾。吸附、拾取、预选在这里问系统层。",
                  "交出 base.marks 五栏给交互外围。不认识马后炮模块、不认识界面。"],
            fill="#f3ecfa", stroke="#6b4fa0", sw=2.2)
TOOL = dict(title="工具类型和工具类型变体", where="tool.ts 291 行 · ToolClass", span=1.0,
            body=["一个工具类型 = 一到两个变体：模式工具的变体 mode（kind 五种）、快捷工具的变体 shortcut（kind：selection-based / direct-command）。每个变体明写自己是哪一种。",
                  "模式工具的变体上写的：begin（起手，交回一个手势）、handles（把手）、page（跟着选区的小页）、context（右键）、hover、tapBegins。",
                  "手势（ToolGesture）上写的：frame（每一下）、append（累加的手势：每一下交留下的和还会变的两截，不回到手势开头；画笔）、typed（打数）、press / lift / more（多步和笔的收尾）、key、wheel、secondary、settled、lastStepEdit（马后炮）。"],
            fill="#f3ecfa", stroke="#6b4fa0")
SHARED = dict(title="全局只有一份的", where="default-selection.ts · select.ts · area-select.ts · select-extra.ts · context-menu.ts · typed-repeat.ts · handles.ts · key-hints.ts", span=1.0,
              body=["默认选择行为：点、Shift 点、Ctrl 点、Alt 点、双击、框选。各把工具里不写选的代码。",
                    "右键的中心表 CONTEXT_TABLE：各家只交项，排在哪一栏、哪一档、什么选区下推荐只在这里写。",
                    "打数里的份数（/N、*N）怎么拆；把手的家族和朝向。"],
              fill="#f3ecfa", stroke="#6b4fa0")
h4, p4 = row([BASE, TOOL, SHARED], y)
y4_top, y4_bottom = y, y + h4
bx = p4[0][0] + p4[0][1] * 0.3
varrow(bx, y3_bottom + 4, y4_top - 30, BLUE, "指针、键、换工具、\n进 / 退出快捷工具")
varrow(bx + 190, y4_top - 30, y3_bottom + 4, ORANGE, "底座的状态\n（给界面的一份）")
varrow(p3[3][0] + p3[3][1] * 0.5, y4_top - 30, y3_bottom + 4, ORANGE, "底座的 base.marks")
y = y4_bottom + 14
TRANSFORM = dict(title="变换这一族", where="src/user-space/tools/transform.ts · transform-elements.ts（管那种几何的引擎交的那一半）", span=1.0,
                 body=["变换、移动、旋转、缩放、复制、挪。住用户态，对 Selection 下指令：部件和图元一起动。手感（量法、锁、吸附、打数、阵列、马后炮）在这个文件。"],
                 fill="#f3ecfa", stroke="#6b4fa0")
ENGINE_TOOLS = dict(title="各家引擎交的工具", where="src/freeform/tools/ · extrude · inset · bevel · knife · poly-build · create · erase · context-menu · transform-elements · handle-gizmo", span=1.0,
                    body=["自由建模的那几把。属于用户态，经组装的 tools 递进来。右键里图元那一份、键表里归引擎的动作（M 合并、J 连线）也由这一家交。"],
                    fill="#f3ecfa", stroke="#6b4fa0")
TABLES = dict(title="声明的表", where="src/controller/ · keymap（键表）· placement（放置表：左栏的分组）· tool-options（工具选项的声明：onBar、section、wheel）· tool-faces · stance（立场表：笔要不要重按）· feel（门槛的像素数）· input-gate", span=1.35,
              body=["不带状态的表和手感的数。交互内核和底座照表办事；界面上写的键从键表查（keyTextOf、toolKeyTextOf），不手抄。"],
              fill="#f4f4f4")
h5, p5 = row([TRANSFORM, ENGINE_TOOLS, TABLES], y)
y5_bottom = y + h5
y = y5_bottom + ARROW_GAP

# ── 五、交互下面的
y = band(y - 6, "五、交互下面的", "不属于交互。交互往下只有三种事：发命令、读、问系统层。")
WB = dict(title="工作台", where="src/user-space/workbench/ · config.ts + config-groups.ts · keys.ts · files.ts", span=1.05,
          body=["三个顶层对象：配置 config（配置组 + 键 + 值；只有交互内核写，底座只写把手那一组）、视图 view（现在在哪一层、相机）、appState（手上的工具、模式）。",
                "不进撤销。存进文件、读回来归 files.ts 和文档的生命周期，交互不管。"],
          fill="#eaf5ea", stroke=GREEN)
API = dict(title="命令：APIRegistry", where="src/systems/api/ · 总接线用 commandsThroughApi 把文档上手势和历史的口换成它的", span=1.0,
           body=["用户态叫命令的唯一的门。往下只有指令：开手势、跑一条、回到记号、落定、取消；撤销、重做。往上：做没做成、命令说了什么。",
                 "对 Selection 下指令 = selection-broadcasting，它再分给部件引擎和管那种几何的引擎。"],
           fill="#fff", stroke="#555")
READ = dict(title="读：文档和派生数据", where="src/document-model/（读的面）· src/derived-data/（摆放表、吸附对象）· lib/editor-scene", span=0.85,
            body=["能不能做由工具读文档判；运行时没有人读命令的登记。交互不往回写派生数据。"],
            fill="#fff", stroke="#555")
PICK = dict(title="3d 的拾取基座和吸附", where="src/systems/pick · pointer-frame（光标）· select · snap（cache、freeform）", span=0.85,
            body=["这一下光标下是什么、吸到哪、选区现在是什么。底座和动作的门来问。"],
            fill="#fff", stroke="#555")
LOOK = dict(title="画风和相机", where="src/look/ux/（画风和 UX 之间的接口：词表、画风的函数）· selection-box.ts · src/view/camera.ts · transform-gizmo.ts · handle-pick.ts", span=0.85,
            body=["标记长什么样归画风。把手的形状和按没按中在 src/view。选中的部件的外框不是交互的标记，来处是派生数据「选中的标记」。"],
            fill="#fff", stroke="#555")
h6, p6 = row([WB, API, READ, PICK, LOOK], y)
y6_top, y6_bottom = y, y + h6
varrow(p6[0][0] + p6[0][1] * 0.4, y5_bottom + 4, y6_top - 30, GREEN, "读、写（set 的那一路）")
varrow(p6[1][0] + p6[1][1] * 0.3, y5_bottom + 4, y6_top - 30, BLUE, "指令")
varrow(p6[1][0] + p6[1][1] * 0.3 + 70, y6_top - 30, y5_bottom + 4, ORANGE, "回话")
varrow(p6[2][0] + p6[2][1] * 0.4, y6_top - 30, y5_bottom + 4, ORANGE, "读")
varrow(p6[3][0] + p6[3][1] * 0.4, y5_bottom + 4, y6_top - 30, BLUE, "问")
varrow(p6[4][0] + p6[4][1] * 0.4, y5_bottom + 4, y6_top - 30, BLUE, "标记（经画面的口）")
y = y6_bottom + 26

# ── 六、谁把它们接起来；守卫
y = band(y, "六、总接线和守卫")
BOOT = dict(title="总接线（app 壳）", where="src/app/boot.ts", span=1.0,
            body=["交互这一块只叫三个入口：assembleInteraction（组装）、mountUiAdapter（适配器）、attachInput（输入抽象层）。只有它 import 适配器。",
                  "递给交互的口：文档的口 DocumentPort（名字、存没存、修改锁；doc.new / doc.open / doc.save 这几个动作原样交回文档的生命周期）、浮窗的口 PageWindowsPort（参考小窗：开关、眼前的样子、照存着的摆回去；样子和视图里那一格之间的换算在总接线）。",
                  "交互交出的标记由它交给画风的函数（translateUx）；输入闸的名册在它这里登记。"],
            fill="#f4f4f4")
GUARD = dict(title="守卫（import 的方向有测试守着）", where="test/interaction-ui-interface.test.ts · test/keyboard-whitelist-vs-keymap.test.ts", span=1.2,
             body=["适配器和它用到的界面小部件，import 只许指向接口的类型文件、界面小部件、src/controller、src/utilities。",
                   "交互内核（kernel、actions、command-say、ui-interface）不 import 适配器、app 壳、交互外围、组装。",
                   "各把工具不 import 默认选择行为那几个文件。键盘的监听只许在输入抽象层；放回浏览器的白名单不许和键表撞。",
                   "总接线不直接装底座和交互内核、不读底座。"],
             fill="#f4f4f4")
h7, _ = row([BOOT, GUARD], y)
y += h7 + 30
text(PAD, y, "没画的：每把工具的手感、键位的清单、界面长什么样（那些在程序和 UX 表里）；VR 的画法（没做）。生成脚本 = 同名的 .gen.py。2026-12-06 Claude Fable 5.2 重写；2026-12-07 加物件设置窗口。", 12.5, GRAY)
H = int(y + 26)

defs = "".join(f'<marker id="a{c[1:]}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>' for c in (BLUE, ORANGE, GREEN))
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<defs>{defs}</defs>\n<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "交互系统的代码架构.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
