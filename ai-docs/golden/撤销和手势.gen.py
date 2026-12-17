# 生成 ai-docs/golden/撤销和手势.svg —— 撤销系统：一个动作怎么变成能退掉的一步。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-06 by Claude Fable 5.2；2026-12-16 整张重画 by Claude Opus 5.5（user：「先把撤销重做了吧」），词照词典
#   （ai-docs/20261119-two-kinds-of-data-definition.md 第〇节：手势、一步、子步、子步合并、落定、取消、undo history、撤销记录、WorkpieceComponent）。
# 每一格对过的：src/document-model/undo/（core.ts、gestures.ts）、src/document-model/document/index.ts（手势的口）、src/systems/api/registry.ts（一条命令做不成怎么退）、
#   src/user-space/tools/base.ts、interaction/dialog.ts、field-drag.ts（谁开手势）、绘制返工工单第 1–3 刀做出来的样子（参与者、画笔）。
# 2026-12-16 又改 by Claude Opus 5.5（绘制返工工单第 9 刀）：只改和程序对不上的两处——第六节的口在票上，第八节「别人往里插命令」由票守着。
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


RED, TEAL = "#b3261e", "#00695c"
def rect(x, y, w, h, fill="#fff", stroke="#555", sw=1.4, rx=8, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')
def arrow(x1, y1, x2, y2, color="#555", sw=1.8):
    import math
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{sw}"/>')
    t = math.atan2(y2 - y1, x2 - x1)
    pts = " ".join(f"{x2 - 9 * math.cos(t + k):.1f},{y2 - 9 * math.sin(t + k):.1f}" for k in (0.45, -0.45))
    out.append(f'<polygon points="{x2:.1f},{y2:.1f} {pts}" fill="{color}"/>')

y = 34
text(PAD, y, "三维 · 撤销系统", 24, "#111", "bold")
y += 24
text(PAD, y, "为了让人敢试：任何一个动作都能整个退掉，做到一半也能不算。", 14, "#333")
y += 20
text(PAD, y, "词照词典。只画现在程序里的样子；棕字 = 文件在哪；红字 = 和定义对不上的地方。as-of 2026-12-16。", 12.5, GRAY)
y += 24

# ── 一、四个词
y = band(y, "一、手势和一步", "上面一行是发生的事情，下面一行是程序里对应的对象。")
gx, gw, gh = PAD + 92, 720, 92
cmds = ["命令 1", "命令 2", "命令 3"]
cw = (gw - 40 - 2 * 14) / 3
text(PAD, y + 52, "发生的事情", 13, PURPLE, "bold")
rect(gx, y, gw, gh, "#f3ecfa", PURPLE, 2)
text(gx + 14, y + 22, "手势：用户的一个完整动作（拖一下、画一笔、点一条菜单命令）", 13.5, PURPLE, "bold")
for i, c in enumerate(cmds):
    bx = gx + 20 + i * (cw + 14)
    rect(bx, y + 36, cw, 42, "#fff", PURPLE)
    text(bx + cw / 2, y + 62, c, 13.5, "#222", "bold", "middle")
y2 = y + gh + 34
text(gx + 20 + cw / 2 + 10, y + gh + 21, "一条命令留下一个子步", 12, GRAY)
text(PAD, y2 + 52, "程序里", 13, GREEN, "bold")
rect(gx, y2, gw, gh, "#eaf5ea", GREEN, 2)
text(gx + 14, y2 + 22, "一步", 13.5, GREEN, "bold")
text(gx + 20 + cw / 2 + 14, y2 + 22, "开着时能往回倒", 13, GREEN)
for i in range(3):
    bx = gx + 20 + i * (cw + 14)
    rect(bx, y2 + 36, cw, 42, "#fff", GREEN, 1.4, 8, "5 4")
    text(bx + cw / 2, y2 + 62, f"子步 {i + 1}", 13.5, "#222", "bold", "middle")
for i in range(3):
    bx = gx + 20 + i * (cw + 14) + cw / 2
    arrow(bx, y + 80, bx, y2 + 34, "#888")
# 右边：落定 / 取消
hx = gx + gw + 190
arrow(gx + gw + 4, y2 + 46, hx - 8, y2 + 46, GREEN, 2.4)
text(gx + gw + 97, y2 + 36, "落定", 14, GREEN, "bold", "middle")
text(gx + gw + 97, y2 + 66, "子步合并成一份", 12, GREEN, "normal", "middle")
hw = W - PAD - hx
rect(hx, y2, hw, gh, "#e9eef2", "#78909c", 2)
text(hx + 14, y2 + 22, "undo history：做过的每一步，加一个游标", 13.5, "#37474f", "bold")
sw_ = (hw - 40 - 3 * 12) / 4
for i in range(4):
    bx = hx + 20 + i * (sw_ + 12); new = i == 3
    rect(bx, y2 + 36, sw_, 42, "#c8e6c9" if new else "#fff", GREEN if new else "#78909c", 2 if new else 1.4)
    text(bx + sw_ / 2, y2 + 62, "这一步" if new else f"第 {i + 1} 步", 13, "#222", "bold" if new else "normal", "middle")
cx_ = hx + 20 + 4 * sw_ + 3 * 12 + 8
out.append(f'<line x1="{cx_}" y1="{y2 + 32}" x2="{cx_}" y2="{y2 + 82}" stroke="{RED}" stroke-width="3"/>')
text(cx_, y2 + 108, "游标", 12, RED, "bold", "middle")
arrow(gx + gw + 4, y + 46, hx - 8, y + 46, RED, 2.4)
text(gx + gw + 97, y + 36, "取消", 14, RED, "bold", "middle")
rect(hx, y + 18, hw, 56, "#fff", RED, 1.6)
text(hx + 14, y + 42, "回到手势开头，像没做过", 13.5, RED, "bold")
text(hx + 14, y + 62, "undo history 不变。Esc、换工具走这里", 12.5, "#333")
y = y2 + gh + 22
y = para(gx, y, "子步落定之后就没有了，按撤销退不到它：撤销一次退一整步。手势里什么都没变 = 不留一步。", gw, 12.5, "#333", 18) + 16

# ── 二、五种「退」
y = band(y, "二、五种「退」", "各退各的，互相不借。")
cols = [("什么时候", 250), ("退到哪", 330), ("undo history", 260), ("谁管", 672)]
rows = [
    ["一条命令做不成", "这条命令之前。前面做好的留着，手势照旧开着", "不变", "命令的登记那一层自己退（退掉这一个子步）。子步只为这一件事存在；组合命令、一直在交命令的手势才用得上"],
    ["预演：拖着看", "手势开头，换参数重做", "不变", "用户态：工具的底座、弹窗、拖着改一格。不靠子步"],
    ["取消", "手势开头，手势结束", "不变", "用户态叫，一步自己退"],
    ["撤销、重做", "前一步、后一步", "游标挪一格", "undo history 把撤销记录还给交它的 WorkpieceComponent，让它自己退"],
    ["马后炮：改刚才那一步", "最上面那一步做之前，换参数重做", "最上面那一步换成新的，条数不变", "马后炮自己记着上一步的参数。不用历史里记的命令，历史里也没有命令"],
]
y = table(PAD, y, cols, rows) + 28

# ── 三、子步合并
y = band(y, "三、子步合并", "例：一步里三条命令都改同一个数，1 → 2 → 3 → 4。")
bx0, bw, bh = PAD, 486, 128
rect(bx0, y, bw, bh, "#fff", ORANGE, 1.6)
text(bx0 + 14, y + 24, "手势开着：每个子步留一份自己动手之前的样子", 13.5, ORANGE, "bold")
for i, v in enumerate(["1", "2", "3"]):
    qx = bx0 + 24 + i * 112
    rect(qx, y + 40, 92, 36, "#fff3e0", ORANGE); text(qx + 46, y + 64, f"留着 {v}", 13.5, "#222", "bold", "middle")
text(bx0 + 24 + 3 * 112 + 8, y + 64, "现在是 4", 13.5, "#222")
para(bx0 + 14, y + 100, "三个地方都可能要退回去，所以都得留。", bw - 28, 12.5, "#333", 18)
ax = bx0 + bw
arrow(ax + 6, y + 58, ax + 104, y + 58, GREEN, 2.4); text(ax + 55, y + 48, "落定", 14, GREEN, "bold", "middle")
bx1 = ax + 112
rect(bx1, y, 330, bh, "#eaf5ea", GREEN, 1.6)
text(bx1 + 14, y + 24, "落定之后：只会整步退", 13.5, GREEN, "bold")
rect(bx1 + 24, y + 40, 92, 36, "#c8e6c9", GREEN); text(bx1 + 70, y + 64, "留着 1", 13.5, "#222", "bold", "middle")
text(bx1 + 132, y + 64, "2 和 3 没人要了，扔掉", 13, "#222")
para(bx1 + 14, y + 100, "每个 WorkpieceComponent 合并自己的。", 302, 12.5, "#333", 18)
bx2 = bx1 + 330 + 18; bw2 = W - PAD - bx2
rect(bx2, y, bw2, bh, "#f6f8f9", "#78909c", 1.4)
yy = para(bx2 + 14, y + 22, "工具交命令是 fire and forget，不回头合并，所以不合并的话，撤销记录会随着手势的长度线性涨。", bw2 - 28, 12.5, "#333", 18)
yy = para(bx2 + 14, yy + 4, "手势开着时的堆积不归它管：靠系统的底座自己攒着，少写作品。画笔就是这样。", bw2 - 28, 12.5, "#333", 18)
yy = para(bx2 + 14, yy + 4, "子步越少越好：能随手合并的就合并，不做极限操作（user 2026-12-16）。", bw2 - 28, 12.5, "#333", 18)
para(bx2 + 14, yy + 4, "画的底座也合并了：同一个图块只留最早的那一块。", bw2 - 28, 12.5, "#333", 18)
y += bh + 30

# ── 四、谁知道什么
y = band(y, "四、谁知道什么", "从上到下，上面的叫下面的。")
cols = [("谁", 300), ("知道", 520), ("不知道", 330), ("文件", 362)]
rows = [
    ["用户态：工具的底座、弹窗、拖着改一格、马后炮", "一个动作什么时候开始、什么时候算数、什么时候不算。马后炮记着上一步的参数", "原值、撤销记录", "src/user-space/ 的 tools/base.ts、interaction/"],
    ["API 登记处", "命令的名字和参数。一条组合命令里面叫了哪几条，做不成就一起退", "数据怎么存", "src/systems/api/registry.ts"],
    ["系统的底座：一步的参与者", "还没有提交的真相（一笔的笔尖）。跟着这一步走：往回倒它也倒，没收尾就不许落定", "undo history。它不交撤销记录，一步结束就没了", "src/systems/paint/base/open-stroke.ts"],
    ["手势和命令表", "命令一条一条跑；每条做完查规则，不过就退掉这一条", "命令做的是什么", "src/document-model/undo/gestures.ts"],
    ["核心：一步和 undo history", "一步开没开，有几个子步；历史的先后、占多大，超了从最老的丢起；什么时候往外说「变了」", "任何数据。撤销记录里面是什么它不看", "src/document-model/undo/core.ts"],
    ["WorkpieceComponent：JSON、表、blob", "自己那一类数据，和改之前的样子", "undo history，别的 WorkpieceComponent", "src/document-model/undo/（json、arrays、blobs）"],
]
y = table(PAD, y, cols, rows) + 28

# ── 五、两份合同
y = band(y, "五、两份合同", "有了这两份合同，加一类新数据、加一个新系统，不用动撤销系统。")
A = dict(title="WorkpieceComponent：真相，交撤销记录", where="core.ts 的 WorkpieceComponent", span=1.15,
         body=["承诺：这类数据怎么改都退得回去，变了哪里说得出来。",
               "mark / rewindTo：记下一个子步；退回某个子步。",
               "seal：落定时交出撤销记录，真没变就不交。子步合并在这里。",
               "swap：记录和现在的数据对调。撤销调一次，重做再调一次，调两次等于没动。",
               "changes：变了哪里。可以多报，不许漏。",
               "bytes / dispose：一份记录多大；不要了就放掉。"], fill="#eaf5ea", stroke=GREEN)
B = dict(title="参与者：还没有提交的真相，不交记录", where="core.ts 的 StepParticipant", span=1,
         body=["给画笔这种「做到一半、还没写进作品」的东西用。一步当中登记，一步结束就离开。",
               "marked / rewound：记下子步；跟着退回去。",
               "unfinished：要落定了，收尾了吗。没收尾 = 整步取消，并且说出来。",
               "left：这一步没你的事了，把手上的放掉。",
               "visibleChanges：看得见的变了哪里。只给显示看，派生数据不听。"], fill="#e0f2f1", stroke=TEAL)
h = row([A, B], y); y += h + 30

# ── 六、工具怎么用
y = band(y, "六、工具怎么用", "开手势 = beginGesture，交回一张票；往里加命令、退回、落定、取消（appendCommand、rollbackToMark、commit、cancel）都在票上。一口气做完的 = runGesture。")
cols = [("样子", 190), ("例子", 300), ("每一下做什么", 722), ("撤销一次退掉", 300)]
rows = [
    ["一次做完", "删除、合并、右键里的项；油漆桶", "开手势、跑完、落定，一口气（runGesture；工具的手势写 atOnce）", "这一下"],
    ["拖着预演", "移动、挤出、插入、倒角", "每一帧退到手势开头，照新的距离重做。所以拖多久都只有一份", "整个拖动"],
    ["好几下才做完", "刀、创建、面、环切", "手势一直开着，每一帧照样退到开头重做；最后一下或者回车才落定", "整个动作"],
    ["一直往前加", "画笔、橡皮", "每一帧交一条命令，不退。像素先不写，底座攒着，抬笔收尾时写一次（碰到没有 UV 的面会当场铺）", "整笔"],
    ["开着小窗调", "弹窗；拖着改一格字段", "改一格 = 退到开头，换参数重做；确定 = 落定，取消 = 像没做过", "整次调整"],
    ["改刚才那一步", "马后炮；给上一步打数", "撤掉最上面那一步，从它做之前换参数重做", "改过之后的那一步"],
]
y = table(PAD, y, cols, rows) + 28

# ── 七、进不进
y = band(y, "七、什么进撤销，什么不进")
IN = dict(title="进", body=["作品：property、attribute、blob。选区也在里面。"], fill="#eaf5ea", stroke=GREEN)
OUT = dict(title="不进", span=1.9, body=["工作台：配置、相机、现在在哪一层、手上的工具。撤销把人所在的部件撤没了 = 人退到还在的最里面一层。",
                             "派生数据：扔了能重算，真相变了它自己跟上。还没有提交的真相：一步结束就没了。"], fill="#f4f4f4")
SEP = dict(title="另外两件事，别混", span=1.5, body=["改过没存（检查点）：不看 undo history。", "修改锁：只管存不存，锁着时照常能改、能撤销。"], fill="#f4f4f4")
h = row([IN, OUT, SEP], y); y += h + 30

# ── 八、账
y = band(y, "八、对不上的、守着的、弃用的")
N1 = dict(title="现在和定义对不上的", body=["代码里子步还叫 mark（insertMark、rollbackToMark）。",
                              "并进上一步（joinTopHistoryStep）、会话记号：口在，没有工具在用。"], fill="#fff", stroke=RED)
N3 = dict(title="守着的：手势开着时别人往里插命令", body=["这是威胁模型，原则上不行。", "由票守着（绘制返工工单第 6 刀）：一步开着时，只有手上有票的人能往里加命令、退回、落定、取消；文档和 API 登记处上没有这些口。一步结束了，旧票再用 = 报错。系统层的命令跑完，它手上「叫一条命令」的口也关了，留着也插不进来。"], fill="#eaf5ea", stroke=GREEN)
N2 = dict(title="弃用的说法", body=["microstep：以前画画软件里落定后还留在历史里的小步。子步不留。",
                          "历史里记命令：以前给马后炮用，2026-12-15 拿掉。",
                          "记号：改说子步。时间线：改说 undo history。捕获：WorkpieceComponent 自己的实现，不另起名。"], fill="#f4f4f4")
h = row([N1, N3, N2], y); y += h + 26
text(PAD, y, "生成脚本 = 同名的 .gen.py。2026-12-16 Claude Opus 5.5 重画；上一版 2026-12-06 Claude Fable 5.2。没想清楚的 = ai-docs/20261216-dictionary-round-ledger.md。", 12.5, GRAY)
H = int(y + 26)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "撤销和手势.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
