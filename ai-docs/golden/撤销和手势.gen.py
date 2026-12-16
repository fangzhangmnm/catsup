# 生成 ai-docs/golden/撤销和手势.svg —— 撤销系统怎么接住预演、多步的手势和落定后改参数。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-06 by Claude Fable 5.2（user 12-05：「golden应该积极重构……整理重写对齐一下」）。
# 前身 = ai-docs/20261121-undo-system-gestures.svg（2026-11-21，scripts/draw-undo-system-gestures.py 画的）：那张的 undo history 和「几种用法」留下来了，
#   过时的拿掉了（工具还没有、选区是不存盘的参与者、画是 blob 的一个实现、会话记号的用法、一路真改的画一笔），11-30 之后加的补上了。
# 每一格对过的：src/document-model/undo/（core.ts、gestures.ts 的头和接口）、src/document-model/document/index.ts（手势和历史的口）、
#   src/systems/api/through.ts（APIRegistry 给哪些、不给哪些）、src/user-space/tools/base.ts 的头（底座怎么用这组口）、三维仓 CLAUDE.md 第五节。
import html, os

W = 1560
PAD = 24
BLUE, ORANGE, GREEN, GRAY, PURPLE = "#1f5fbf", "#c8660a", "#2e7d32", "#666", "#6b4fa0"
out = []
def esc(s): return html.escape(s, quote=True)
def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
def wrap(s, width_px, size):
    lines, cur, w = [], "", 0.0
    limit = width_px / size
    for ch in s:
        cw = 0.56 if ord(ch) < 128 else 1.0
        if w + cw > limit and cur:
            lines.append(cur); cur, w = "", 0.0
        cur += ch; w += cw
    if cur: lines.append(cur)
    return lines
def para(x, y, s, width_px, size=13, fill="#333", lh=None):
    lh = lh or size + 6
    for ln in wrap(s, width_px, size):
        text(x, y, ln, size, fill); y += lh
    return y
TITLE, WHERE, BODY, LH = 15.5, 11.5, 12.5, 18
def box_h(b, w):
    h = 30
    if b.get("where"): h += len(wrap(b["where"], w - 24, WHERE)) * 15 + 4
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    return h + 8
def draw_box(b, x, y, w, h):
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{b.get("fill", "#fff")}" stroke="{b.get("stroke", "#555")}" stroke-width="{b.get("sw", 1.5)}"/>')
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
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - GAP * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) for b in boxes]
    h = max(box_h(b, w) for b, w in zip(boxes, ws))
    x = x0
    for b, w in zip(boxes, ws):
        draw_box(b, x, y, w, h); x += w + GAP
    return h
def band(y, name, note=""):
    text(PAD, y + 16, name, 17, "#111", "bold")
    if note: text(PAD + len(name) * 17 + 14, y + 16, note, 12.5, GRAY)
    return y + 28
def table(x, y, cols, rows, size=12.5):
    tw = sum(c[1] for c in cols)
    out.append(f'<rect x="{x}" y="{y}" width="{tw}" height="30" fill="#37474f"/>')
    cx = x
    for t, w in cols:
        text(cx + 8, y + 20, t, 12.5, "#fff", "bold"); cx += w
    yy = y + 30
    for k, cells in enumerate(rows):
        lines = [wrap(c, w - 16, size) for (_, w), c in zip(cols, cells)]
        rh = max(len(l) for l in lines) * 17 + 12
        out.append(f'<rect x="{x}" y="{yy}" width="{tw}" height="{rh}" fill="{"#fff" if k % 2 == 0 else "#f6f8f9"}" stroke="#ddd"/>')
        cx = x
        for (_, w), ls in zip(cols, lines):
            for i, ln in enumerate(ls):
                text(cx + 8, yy + 18 + i * 17, ln, size, "#222")
            cx += w
        yy += rh
    return yy

y = 34
text(PAD, y, "三维 · 撤销和手势", 24, "#111", "bold")
y += 24
text(PAD, y, "预演、多步的手势、落定后改参数、撤销重做，都是「回到某一个点」。只画现在程序里的样子；棕字 = 文件在哪。as-of 2026-12-06。", 13, GRAY)
y += 19
text(PAD, y, "这张是《整体的代码架构》里元婴的「容器和撤销」「文档的口」两格的展开。工具怎么用手势（落定、取消、多步的规矩）在《交互的规则》第四节。", 13, GRAY)
y += 26

# ── 一、undo history 和开着的手势
y = band(y, "一、undo history 和开着的手势", "所有的「回去」都是回到线上的某一个点。写进去的就是真相，只有一份；没有另外一份预演的数据。")
ty = y + 64
x0, x1 = PAD + 30, W - PAD - 30
hist_end = x0 + 560
# 历史
for i in range(4):
    bx = x0 + i * 140
    out.append(f'<rect x="{bx}" y="{ty - 22}" width="128" height="44" rx="6" fill="#e9eef2" stroke="#78909c" stroke-width="1.3"/>')
    text(bx + 64, ty + 5, f"第 {i + 1} 步", 13, "#37474f", "bold", "middle")
text(x0, ty - 34, "落定了的历史：一步 = 旧值 + 这一步跑过的命令和参数", 12.5, "#37474f", "bold")
# 手势
gx0 = hist_end + 40
out.append(f'<rect x="{gx0 - 14}" y="{ty - 50}" width="{x1 - gx0 + 28}" height="100" rx="10" fill="#fff8e6" stroke="{ORANGE}" stroke-width="1.6" stroke-dasharray="7 4"/>')
text(gx0, ty - 34, "开着的手势（还没落定）：开着的那一步 + 还算数的命令 + 记号", 12.5, ORANGE, "bold")
marks = [("开头", gx0 + 20), ("记号 1", gx0 + 250), ("记号 2", gx0 + 500), ("现在", x1 - 20)]
out.append(f'<line x1="{marks[0][1]}" y1="{ty}" x2="{marks[-1][1]}" y2="{ty}" stroke="{ORANGE}" stroke-width="3"/>')
for name, mx in marks:
    out.append(f'<circle cx="{mx}" cy="{ty}" r="7" fill="#fff" stroke="{ORANGE}" stroke-width="2.5"/>')
    text(mx, ty + 28, name, 12.5, "#7a4a00", "bold", "middle")
for name, a, b in (("命令 a", 0, 1), ("命令 b", 1, 2), ("命令 c（这一帧的）", 2, 3)):
    text((marks[a][1] + marks[b][1]) / 2, ty - 10, name, 12, "#7a4a00", anchor="middle")
# 回去的箭头编号
def tag(n, x, yy, col):
    out.append(f'<circle cx="{x}" cy="{yy}" r="11" fill="{col}"/>'); text(x, yy + 4.5, str(n), 12.5, "#fff", "bold", "middle")
tag(1, marks[2][1], ty + 50, BLUE); tag(2, marks[1][1], ty + 50, BLUE); tag(3, marks[0][1], ty + 50, BLUE)
tag(4, x0 + 3 * 140 + 64, ty + 42, PURPLE); tag(5, x0 + 3 * 140 + 100, ty + 42, PURPLE); tag(6, marks[3][1], ty + 50, GREEN)
y = ty + 84
moves = [
    (1, BLUE, "预演的下一帧", "rollbackToMark(最近的记号) → 换参数把命令再跑一遍（appendCommand）→ publishFrame 发布这一帧。工具在每一帧里读到的永远是手势开头的样子，不是上一帧的预演。"),
    (2, BLUE, "回到更早的记号", "rollbackToMark(k)：回到第 k 个记号刚立好时的样子，比它晚的记号作废。"),
    (3, BLUE, "取消", "cancelGesture：回到开头，像没做过。Esc、指针取消、换工具走这里；写被拒（锁着、命令不收）也是取消这一下、提示行说为什么。"),
    (4, PURPLE, "撤销 / 重做", "undo / redo：历史最上面那一步和现在对调。有手势开着时叫 = 抛，得先让手势收口。"),
    (5, PURPLE, "改上一步（马后炮）", "adjustLastGesture(那一步, 新的一串命令)：把最上面那一步换成新的一串重做，历史里不多出一步。元婴先撤掉那一步、从它做之前跑新的一串（不留命令、不重跑，2026-12-15）；跑出来什么都没变 = 原来那一步留着；中间抛了 = 回到原来的样子。"),
    (6, GREEN, "落定", "commitGesture：开头到现在封成一步，不重跑。真的什么都没变 = 不进历史（交回 nothing）。"),
]
colw = (W - 2 * PAD - 2 * 22) / 3
for i, (n, col, name, desc) in enumerate(moves):
    cx = PAD + (i % 3) * (colw + 22); cy = y + (i // 3) * 104
    tag(n, cx + 11, cy + 8, col)
    text(cx + 30, cy + 13, name, 14, col, "bold")
    para(cx + 30, cy + 34, desc, colw - 36, 12.5, "#333", 18)
y += 2 * 104 + 14

# ── 二、谁拿着什么
y = band(y, "二、谁拿着什么", "从上到下；上面的只认识下面那一个口。")
USER = dict(title="用户态：工具的底座、交互内核、马后炮模块", where="src/user-space/tools/base.ts · src/user-space/interaction/",
            body=["按下 = beginGesture + insertMark；每一帧 = rollbackToMark → 工具交的那几条 appendCommand → publishFrame；抬起 / 回车 = commitGesture；Esc = cancelGesture。",
                  "累加的手势（ToolGesture.append，绘制工单第 23 刀）：每一帧不回到手势开头，回到上一帧立的记号；工具交两截——留下的（追加之后在这里立记号）、还会变的（下一帧退掉重交）。",
                  "即时命令 = runGesture(一串命令)，一下 = 一步。马后炮 = adjustLastGesture。",
                  "手势的状态只有跑过的命令和参数、记号，都在撤销系统手里；工具想跨手势记住的东西写进命令的参数里。"],
            fill="#f3ecfa", stroke=PURPLE)
API = dict(title="APIRegistry：用户态叫命令的唯一的门", where="src/systems/api/ · through.ts（commandsThroughApi）",
           body=["给的口和文档上的同名：beginGesture、appendCommand、insertMark、rollbackToMark、publishFrame、commitGesture、cancelGesture、reopenGesture（2026-12-07 开给用户态：工具的底座给上一步打数用）、runGesture、adjustLastGesture、lastComments、undo、redo、canUndo、canRedo、topHistoryStep、gestureOpen。",
                 "不给的：commandNames（经它碰了 = 抛）。reopenGesture 打开的样子 = 那一步做之前；要落定时的样子 = 叫的人照自己留着的重跑一帧。",
                 "一条命令 = 人叫的那一条：一条系统层的命令在元婴里展开成几条，记号数的是人叫的。查参数、命令的说明在这里。"],
           fill="#fff", stroke="#555")
DOC = dict(title="文档的口", where="src/document-model/document/index.ts",
           body=["手势的口（名字 user 定的）和历史的口都在这里转手。多出来的一个：clearHistory（开机建好场景之后叫一次）。modifyPreviousCommand、gestureCommands 2026-12-15 退役（手势工单）。",
                 "joinTopHistoryStep：这一笔落定时接在历史最上面那一步后面，撤销一次连它一起退；站在历史中间、历史空着 = 拒。照自适应的规则办事时用。"],
           fill="#eaf5ea", stroke=GREEN)
h = row([USER, API, DOC], y)
y += h + 16
GEST = dict(title="命令表和手势", where="src/document-model/undo/gestures.ts",
            body=["命令表：名字 → 一段写法。",
                  "撤销记录是「这一步做了什么」的唯一真相（2026-12-15）：手势不留跑过的命令，历史上不记命令，没有重跑。每条命令跑完立一个记号；命令抛了 = 回到它之前的记号；重新打开 = 撤掉那一步、从它做之前开。",
                  "每条命令之后的门（user 11-30 定）：每条命令跑完，工件照这条命令碰过的查全部规矩；不过 = 拒这一条、回到这一条之前、手势照旧开着。所以除了一条命令正在跑的当中，任何时候读到的都满足不变量。",
                  "命令可以说一句（comment）：做成了但有话说，或者参数不对什么都没写。"],
            fill="#eaf5ea", stroke=GREEN, sw=2.2)
CORE = dict(title="核心：一步、记号、历史、发布", where="src/document-model/undo/core.ts · 不 import 任何东西",
            body=["不认识任何具体的数据。只管：一步开没开、立了几个记号、历史的游标和额度、什么时候发布「变了什么」。",
                  "额度按字节算：超了整条丢，最老的先走，最新的一步一直在。",
                  "收尾的路上再出错、组件回不去 = 整条历史作废，听的人（派生数据）把留着的全部扔掉。"],
            fill="#eaf5ea", stroke=GREEN)
COMP = dict(title="组件：数据住在这里，旧值只在这里", where="src/document-model/undo/ · json.ts · arrays.ts（定宽的表）· blobs.ts · ranged-bytes.ts（带范围的字节）",
            body=["三种容器守同一份合同（WorkpieceComponent）：mark（立记号）、rewindTo(k)（回到第 k 个记号）、seal（封成一条记录，真没变 = null）、swap（记录和现在对调，对调两次 = 没动）、bytes（这条记录占多少）。",
                  "表上的列可以标「不进撤销记录」：派生的列一步之内照常记账，撤销时卸掉、从真相重装。"],
            fill="#eaf5ea", stroke=GREEN)
h = row([GEST, CORE, COMP], y)
y += h + 30

# ── 三、几种用法
y = band(y, "三、几种用法，同一组口")
cols = [("用法", 190), ("例子", 280), ("怎么用这组口", 640), ("撤销键撤掉的是", 402)]
rows = [
    ["一次做完", "即时命令：删除、合并、造面；右键里的项", "runGesture(一串命令)：开、跑、落定一口气", "这一步"],
    ["拖着预演", "移动、挤出、插入、倒角", "按下立一个记号；每一帧回到记号、换参数重跑、发布一帧；松手落定，Esc 取消", "整个手势是一步"],
    ["多步的手势，落成一步", "刀、创建、面、环切", "手势一直开着到最后一步才落定；中间每一帧照旧回到记号重跑。完成 = 再点一下最后那个点、回车；Esc = 整个取消", "整个手势是一步"],
    ["累加的手势", "画笔的一笔（工具声明 append；口第 23 刀做了，画笔工具是绘制工单第 25 刀）", "记号跟着留下的命令往前走：每一帧回到上一帧立的记号（只退掉上一帧还会变的那一截）→ 追加定下来的命令 → 立记号 → 追加还会变的那一截。工具读到的是留下的命令都跑过之后的样子。松手落定，Esc = 回到手势开头", "整个手势是一步"],
    ["落定后改参数", "马后炮里改一个值", "adjustLastGesture：最上面那一步换参数重做，历史里不多出一步", "改过之后的那一步"],
    ["再做一次上一步", "Shift+R", "对现在的选区、照现在的参数再 runGesture 一次", "新的那一步"],
    ["接在上一步后面", "照自适应的规则跟着做的那一串", "runGesture(…, joinTopHistoryStep)：并进历史最上面那一步", "连同上一步一起"],
]
y = table(PAD, y, cols, rows) + 28

# ── 四、什么进撤销，什么不进
y = band(y, "四、什么进撤销，什么不进")
IN = dict(title="进撤销", body=["元婴里的真相：每样东西的 JSON（property）、表（attribute）、字节。改它们只经命令；一个手势落定 = 历史里一步。",
                              "元婴里清掉【版本不对拒读的东西】也是跑成一步，撤了原样回来。"], fill="#eaf5ea", stroke=GREEN)
OUT = dict(title="不进撤销", body=["工作台：配置、视图（现在在哪一层、相机）、AppState（手上的工具）。进一层 / 退一层是写视图，不是命令，不占撤销步。换层不写选区（选区进撤销，换层不进）：别的层的选区留在数据里，只画、只读现在这一层的。撤销可以把人所在的部件撤没：存着的那条路不改写，读的只有一处（active-path.ts）= 存着的路上走得通的最长一段，重做回来人又在里面。",
                               "派生数据：不进文件、不进撤销记录；扔了只会慢，不会错。",
                               "app 壳带着的东西（没人认领的路径、清单里不认识的键）：清掉不进撤销历史，它们不在元婴里。"], fill="#f4f4f4")
SEP = dict(title="和撤销分开的两件事", body=["改没改过（要不要存）= 检查点 src/document-model/checkpoint，不看历史的游标。",
                                       "修改锁只管文件，不管内存：锁着时照常能改、能撤销，只是不会存。"], fill="#f4f4f4")
h = row([IN, OUT, SEP], y)
y += h + 30
text(PAD, y, "没画的：每把工具的手势细节（在程序里）；撤销额度的数。生成脚本 = 同名的 .gen.py。2026-12-06 Claude Fable 5.2 画，前身 = ai-docs/20261121-undo-system-gestures.svg。", 12.5, GRAY)
H = int(y + 26)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "撤销和手势.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
