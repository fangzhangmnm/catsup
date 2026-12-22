# 生成 ai-docs/golden/元婴的机制.svg —— 元婴的机制：一条命令怎么跑、开着的命令、撤销的账、免疫系统、元婴外面。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-18 by Claude Fable 5.2（元婴返工工单第 7 刀；user 12-18：「专门一张讲元婴的机制的 SVG」）。图的名字是工作叫法，user 定。
# 每一格的出处：ai-docs/20261218-yuanying-rework-workorder.md 第十一、十二、十四、十五、十七、二十、二十二、二十三、二十四节；
#   ai-docs/20261124-invariants.md（页头几段、第一到四节、第八节、第八之二节）；src/document-model/undo/gestures.ts 的头注释、arrays.ts 末尾把手的类型。
# 和《撤销和手势》的分工：那一张从用户态往下看（手势、一步、五种「退」、工具怎么用）；这一张讲元婴里面。词照词典：撤销里的「记号」说子步，代码里叫 mark。
import html, math, os

W = 1560
PAD = 24
BLUE, ORANGE, GREEN, GRAY, PURPLE, RED, TEAL = "#1f5fbf", "#c8660a", "#2e7d32", "#666", "#6b4fa0", "#b3261e", "#00695c"
out = []
def esc(s): return html.escape(s, quote=True)
def text(x, y, s, size=13, fill="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>')
def wrap(s, width_px, size):
    lines, cur, w = [], "", 0.0
    limit = width_px / size
    for ch in s:
        cw = 0.56 if ord(ch) < 128 else 1.0
        if w + cw > limit and cur and ch not in "。，；：、）」》":
            lines.append(cur); cur, w = "", 0.0
        cur += ch; w += cw
    if cur: lines.append(cur)
    return lines
def para(x, y, s, width_px, size=12.5, fill="#333", lh=18):
    for ln in wrap(s, width_px, size):
        text(x, y, ln, size, fill); y += lh
    return y
TITLE, WHERE, BODY, LH = 15, 11.5, 12.5, 18
def box_h(b, w):
    h = 30
    if b.get("where"): h += len(wrap(b["where"], w - 24, WHERE)) * 15 + 4
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    return h + 8
def rect(x, y, w, h, fill="#fff", stroke="#555", sw=1.4, rx=8, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')
def draw_box(b, x, y, w, h):
    rect(x, y, w, h, b.get("fill", "#fff"), b.get("stroke", "#555"), b.get("sw", 1.5))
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
def row(boxes, y, x0=PAD, width=W - 2 * PAD, gap=GAP, arrows=None):
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - gap * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) for b in boxes]
    h = max(box_h(b, w) for b, w in zip(boxes, ws))
    x = x0
    for i, (b, w) in enumerate(zip(boxes, ws)):
        draw_box(b, x, y, w, h)
        if arrows and i < len(boxes) - 1: arrow(x + w + 2, y + h / 2, x + w + gap - 2, y + h / 2, arrows, 2.2)
        x += w + gap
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
        for j, ((_, w), ls) in enumerate(zip(cols, lines)):
            for i, ln in enumerate(ls):
                text(cx + 8, yy + 18 + i * 17, ln, size, "#111" if j == 0 else "#222", "bold" if j == 0 else "normal")
            cx += w
        yy += rh
    return yy
def arrow(x1, y1, x2, y2, color="#555", sw=1.8):
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{sw}"/>')
    t = math.atan2(y2 - y1, x2 - x1)
    pts = " ".join(f"{x2 - 9 * math.cos(t + k):.1f},{y2 - 9 * math.sin(t + k):.1f}" for k in (0.45, -0.45))
    out.append(f'<polygon points="{x2:.1f},{y2:.1f} {pts}" fill="{color}"/>')
def line(x1, y1, x2, y2, color="#555", sw=1.6, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{sw}"{d}/>')

y = 34
text(PAD, y, "三维 · 元婴的机制", 24, "#111", "bold")
y += 24
text(PAD, y, "元婴 = 真相（property、attribute、blob）加上守着真相的规矩。上面的系统只管算对，撤销、存盘、不变量由元婴接住。", 14, "#333")
y += 20
text(PAD, y, "元婴对上面的承诺：除了一条命令正在跑的当中，任何时候读到的都满足不变量；发布出去的每一帧都查过。", 14, "#333")
y += 20
text(PAD, y, "只画现在程序里的样子；棕字 = 文件在哪。手势、一步、五种「退」、工具怎么用看《撤销和手势》。子步在代码里叫 mark。as-of 2026-12-18。", 12.5, GRAY)
y += 26

# ── 一、一条命令怎么跑
y = band(y, "一、一条命令怎么跑", "两种进法，进来之后是同一条路。命令只能在一个开着的手势（一步）里跑。")
ew = 452
E1 = dict(title="照名字跑", where="gestures.ts 的 run；命令表", fill="#eef3fb", stroke=BLUE,
          body=["文件模型 API 的命令（document.*）。程序住在元婴里，照名字从命令表里找。",
                "参数是什么都得要么被拒、要么照元婴自己的规矩写对，不靠上面有人先查过。"])
E2 = dict(title="开着的命令：递一段程序", where="gestures.ts 的 runOpen；系统层 ctx.openCommand([点名的 asset], 程序)", fill="#f3ecfa", stroke=PURPLE,
          body=["系统层的命令（mesh.* 这一类）递一段程序给元婴跑。元婴不知道程序是谁的、叫什么。",
                "程序拿到把手，只绑着点名的那几样东西的表（第二节）。"])
h1, h2 = box_h(E1, ew), box_h(E2, ew)
draw_box(E1, PAD, y, ew, h1)
draw_box(E2, PAD, y + h1 + 14, ew, h2)
eh = h1 + 14 + h2
px = PAD + ew + 56; pw = W - PAD - px; pg = 30
P = [dict(title="① 程序跑", body=["写真相。每一下写当场过写的把关，旧值记进账（第三节）。"], fill="#fff", stroke="#555"),
     dict(title="② 每条命令之后的门", body=["照这条命令碰过的，查全部规矩（第四节）。"], fill="#fff8e1", stroke=ORANGE),
     dict(title="③ 立一个子步", body=["之后退得回这一刻。子步数 = 还算数的命令有几条。"], fill="#eaf5ea", stroke=GREEN),
     dict(title="这一步照旧开着", body=["等下一条命令，或者落定、取消。"], fill="#f4f4f4", stroke="#888")]
unit = (pw - pg * 3) / 4
ph = max(box_h(b, unit) for b in P)
py = y + 6
for i, b in enumerate(P):
    bx = px + i * (unit + pg)
    draw_box(b, bx, py, unit, ph)
    if i < 3: arrow(bx + unit + 3, py + ph / 2, bx + unit + pg - 3, py + ph / 2, "#555", 2.2)
arrow(PAD + ew + 3, y + h1 / 2, px - 4, py + ph / 2 - 8, BLUE, 2.2)
arrow(PAD + ew + 3, y + h1 + 14 + h2 / 2, px - 4, py + ph / 2 + 8, PURPLE, 2.2)
# 失败的那一条
fy = py + ph + 34
fw = 3 * unit + 2 * pg
for i in range(3):
    cx = px + i * (unit + pg) + unit / 2
    arrow(cx, py + ph + 2, cx, fy - 3, RED, 1.8)
rect(px, fy, fw, 64, "#fff", RED, 1.6)
text(px + 12, fy + 22, "①②③ 哪一处抛了 = 回到跑之前的那个子步", 14, RED, "bold")
text(px + 12, fy + 44, "这一条什么都没写，前面做好的留着，这一步照旧开着，原样往外抛。命令自己说做不了（CommandCanceled）也走这里。", 12.5, "#333")
rect(px + fw + pg, fy, unit, 64, "#fff", RED, 1.4, 8, "5 4")
ty = para(px + fw + pg + 10, fy + 20, "越权：命令跑完，这一步关了、子步数变了 = 手势关掉，抛 CommandMisuseError。", unit - 20, 12, "#333", 16)
y = max(y + eh, fy + 64) + 14
y = para(PAD, y + 4, "一条系统层的命令里可以先后开几段，中间照常叫别的命令（ctx.call）；开着的那一段里面不叫命令。开着的命令什么都不说：跑过之后「上一条命令说了什么」是空的。", W - 2 * PAD) + 14

# ── 二、开着的命令里面
y = band(y, "二、开着的命令里面", "把手是窄的：只读写点名的东西的表，摸不到手势、历史、通行证。")
H1 = dict(title="把手：几样点名的东西", where="工件 _openTables；类型 OpenTables", fill="#f3ecfa", stroke=PURPLE,
          body=["照（GUID，哪种图元）要表。没点名的 = 抛。", "加一张空表（经工件写的面：不能带表的类型、版本不对拒读的东西加不了）。"])
H2 = dict(title="表", where="undo/arrays.ts 末尾：OpenTable", fill="#f3ecfa", stroke=PURPLE,
          body=["读：end（行数的上界）、alive(行)、columns()（挂着的列的声明）。",
                "动这张表：addRows、removeRows、addColumn、reserve（先留够地方，之后加行不换内存）。每动一下过一次修改门。"])
H3 = dict(title="列的柄", where="OpenColumn（拿一次，之后读写不再查名字）", fill="#f3ecfa", stroke=PURPLE, span=1.25,
          body=["读：data = 这一列现在的整个数组，类型是只读的。",
                "写：下面两条路，一列在一段里只走一条。",
                "只有行号列有 referrers：绑在这一列上的反查（谁指着那张表的这一行），不分配、不回调别的列。"])
h = row([H1, H2, H3], y, arrows=PURPLE); y += h + 18
A = dict(title="写的路之一：逐格记账 —— set、setRow、setMany", where="改得少的时候用：挪点、雕刻的每一帧、边改边反查的拓扑操作。自由建模的底座现在全走这一条", fill="#eaf5ea", stroke=GREEN,
         body=["写和记是同一个函数：这一格在这一段里第一次被动，先抄旧值进账，再写。",
               "每一下当场查：行活着、数装得下这一列的种类（有限的数 / 放开 NaN 的列 / 整数范围 / enum / 行号 ≥ −1 / bool）。不过 = 抛，这一格没动。setMany 先全部查过再写。",
               "修改门：每一列在一段里第一次写时过一次。",
               "行号列的反查每一下写完当场对上，所以边写边问是对的。"])
B = dict(title="写的路之二：整列抄和比 —— writable()", where="改得多的时候用：整份换掉、拆分合并、应用修改器、整列重算。产品里现在还没有命令走这一条", fill="#e0f2f1", stroke=TEAL,
         body=["第一次叫：过修改门，元婴把整列抄一份，交回这一列的数组，之后原生地写（写和记分开）。",
               "什么时候比：这一段关的时候；这张表每动一下（加行、删行、先留够地方）之前。照位比（−0 和 0 算不一样），变了的格先全部查，过了才把抄的那一份里的旧值记进账。进的账和逐格那一条一样。",
               "查不过、程序抛了：没进账的格照抄的那一份放回去，进了账的由手势退回。",
               "整列写的当中，这一列的反查（绑定的、读的面上通用的）都抛；比完的那一下对上。",
               "关的时候换内存：抄的那一份换成这一列的数组，交出去的那一块作废（开发检查开着时填毒值）。留着再写，写不进真相。"])
h = row([A, B], y); y += h + 18
C1 = dict(title="一段开着时做不了的", fill="#fff", stroke=RED,
          body=["叫命令、再开一段；立子步、退回子步；发布；落定、取消、撤销、重做；取派生数据的账（所以程序里读不了派生数据）。",
                "程序交回 Promise 这一类 = 抛：开和关在同一次同步的调用里。",
                "一段关了之后，把手、表、列的柄、绑定的反查再用 = 抛。"])
C2 = dict(title="三层强制", fill="#fff", stroke="#555",
          body=["类型：data 是只读的数组，写只经三个函数和 writable()。",
                "守卫：碰开着的命令的文件里不许把只读的强转成可写的（test/open-command-guard.test.ts）。",
                "开发检查：一张表第一次被一段拿到时拍照，关的时候数变了却不在账上的格 = 照照片放回去、抛。"])
C3 = dict(title="读出来的整列保到什么时候", fill="#fff", stroke="#555",
          body=["读的面上的 column()、把手上的 data 都一样：",
                "保到这张表下一次加行、加列让容量长了（先 reserve 过的不换内存）；",
                "保到这一列下一次被整列写的那一段关了。",
                "过期了重新拿。开发检查开着时过期的那一块是毒值，读到就露出来。"])
h = row([C1, C2, C3], y); y += h + 30

# ── 三、撤销的账
y = band(y, "三、撤销的账", "住在撤销库的表里（undo/arrays.ts）。一步开着时是一串段，落定封成一条稀疏的撤销记录。")
cx0 = PAD + 8; cw = 930
bounds = [("这一步开头", 0.0), ("子步", 0.24), ("发布", 0.44), ("子步", 0.66), ("现在", 1.0)]
by = y + 34; bh_ = 56
for i in range(len(bounds) - 1):
    xa = cx0 + bounds[i][1] * cw; xb = cx0 + bounds[i + 1][1] * cw
    cur = i == len(bounds) - 2
    rect(xa + 3, by, xb - xa - 6, bh_, "#c8e6c9" if cur else "#fff", GREEN if cur else "#78909c", 2 if cur else 1.4)
    text((xa + xb) / 2, by + 24, "当前这一段" if cur else f"段 {i + 1}", 13.5, "#111", "bold", "middle")
    text((xa + xb) / 2, by + 43, "写只记在这里" if cur else "不再写", 12, GREEN if cur else GRAY, "normal", "middle")
for name, f in bounds:
    bx = cx0 + f * cw
    line(bx, by - 10, bx, by + bh_ + 10, "#37474f", 2.2)
    text(bx, by - 16, name, 12.5, "#37474f", "bold", "start" if f == 0 else ("end" if f == 1 else "middle"))
qy = by + bh_ + 30
Q = [(0.0, "「这一步开头到现在」", "落定时封撤销记录、换戳", GREEN),
     (0.44, "「上一次发布到现在」", "发布：告诉派生数据和显示变了哪里", BLUE),
     (0.66, "「最近一个子步到现在」", "每条命令之后查规矩；退回子步", ORANGE)]
for f, name, use, col in Q:
    xa = cx0 + f * cw + 3; xb = cx0 + cw - 3
    line(xa, qy, xb, qy, col, 2.4); line(xa, qy - 6, xa, qy + 6, col, 2.4); line(xb, qy - 6, xb, qy + 6, col, 2.4)
    text(xa + 8, qy + 18, name, 13, col, "bold")
    text(xa + 8 + len(name) * 13 + 6, qy + 18, use, 12.5, "#333")
    qy += 40
rx_ = cx0 + cw + 28; rw_ = W - PAD - rx_
NOTES = ["一段 = 两个边界之间的写。边界 = 这一步开头、一个子步、一次发布，还有订到行的派生数据取一次账。每一段记的是：每一格在这一段里第一次被动之前的值。",
          "写的时候只记当前这一段：比一次号，第一次碰到抄一次旧值。同一格在一段里写多少遍只记一次。",
          "问的时候几段合起来看，同一格照最早记着它的那一段。只有一段记着东西 = 直接交它，不抄。",
          "一条开着的命令里面立不了子步，所以它写多少遍都在同一段里。拖动每一帧先退回子步再重做，段不攒。",
          "退回子步 = 照那个子步之后的几段把格子放回去，那几段截掉。越过了一次发布 = 另立一段只给发布看的，发布不会少报。",
          "派生数据订变动（subscribeChanges）可以要到行：格子在一段里第一次被动时顺手报行号，取账时立一个边界，之后再写同一行又报得到。可以多报，不许漏；太多就只说整列。没人要行号时段和账都不变。"]
nh = sum(len(wrap(t, rw_ - 24, 12.5)) * 18 + 5 for t in NOTES) + 22
rect(rx_, y + 4, rw_, nh, "#f6f8f9", "#78909c", 1.4)
yy = y + 26
for t in NOTES:
    yy = para(rx_ + 12, yy, t, rw_ - 24) + 5
y = max(qy, y + 4 + nh + 14) + 6
S1 = dict(title="落定：封成一条稀疏的撤销记录", fill="#eaf5ea", stroke=GREEN,
          body=["从「这一步开头到现在」封：每一列只记变了、而且和这一步开头真不一样的格的行号和值。写了又写回原值的不记；真没变的一步不进 undo history。",
                "所以反复写同一批图元，记录的大小只跟碰过的格数走，不跟写的次数走。",
                "比的约定：NaN 和 NaN 算一样，−0 和 0 算一样。",
                "改过的东西换戳。戳和内容在同一步里，撤销一起回去。"])
S2 = dict(title="落定时填洞", fill="#fff", stroke="#555",
          body=["这一步删出来的洞，拿表末尾的活行填上；指着被搬的行的格照反查改过去。是普通的写，进同一条撤销记录；发布时报搬了哪几行。",
                "所以没有一步开着时，每张表没有死行，存盘原样写。",
                "一步之内：刚删的行读得到，删过的行号不再发，退回子步不填洞。"])
S3 = dict(title="撤销、重做 = 对调", fill="#fff", stroke="#555",
          body=["撤销记录和现在的数据对调，对调出来的就是反过来的那一条：一条记录管撤销和重做，对调两次等于没动。",
                "JSON、表、字节三种容器的改动在同一步里一起落定、一起撤销。",
                "undo history 是一条线，额度按字节算，超了整条整条地丢最老的。"])
h = row([S1, S2, S3], y); y += h + 30

# ── 四、免疫系统
y = band(y, "四、免疫系统：什么时候拦", "每一条不变量归一层，由那一层在几个时刻各拦一次。全文 = ai-docs/20261124-invariants.md。")
cols = [("什么时候", 150), ("拦什么", 760), ("谁守", 250), ("不过怎么办", 352)]
rows = [
    ["写的当场", "写只能在一步里、带通行证；修改门。GUID 的样子、类型登记过、保留的键只有工件写；表和内容只能属于在的、能带它的类型的东西；property 的名字不以下划线开头、值是字典；版本不对拒读的东西写不进去。表里：行活着、数装得下这一列的种类；这一步里删过的行号不发给新行；带身份的清单里身份不重。",
     "工件写的面；容器（JSON、表、字节）", "抛。这一下没写"],
    ["每条命令之后", "全部规矩，照这条命令碰过的查。工件自带、关不掉的两条：index（行号列的每一格是 −1 或者指着活着的行）、table-columns（一张表至少一列）。几何类型 geometry-type：真相列都在、种类对；mesh 的圈、角的边、边的两头、Active Selection、每一列带继承规则。部件：no-place-loop、part-guid-unique。引用：one-owner。",
     "手势的门叫工件；规矩由各层随登记单交进来", "拒这一条，回到它之前的子步；这一步照旧开着"],
    ["落定", "没变就不记；填洞；改过的换戳。参与者没收尾 = 整步取消。不是命令跑出来的一步在这里查规矩（命令跑出来的每条之后查过了）。",
     "容器；核心", "整步什么都没落"],
    ["发布", "一次发布对着真相一个完整的样子，不会在一条命令跑到一半时发布。交出去的「变了的」可以多报，不许漏。开发检查：表的照片和账对不上 = 有人绕过表改了数组；派生数据照账补的 = 从头算的。",
     "核心；容器；开发检查", "开发检查抛"],
    ["打开文件", "整份从头查全部规矩和上面写的面的每一条。版本不对拒读的东西原样带着，不算坏。",
     "工件读入的口；文档的生命周期在门口问人", "当场抛，或者列给人、人选丢不丢。工件自己从不丢、从不修"],
    ["编译和测试", "元婴外面没有人拿写入口（例外名单是空的）；碰开着的命令的文件不许把只读的强转成可写的；命令的名字和参数对不上 = 编译不过。",
     "类型；守卫测试", "红"],
]
y = table(PAD, y, cols, rows) + 18
R1 = dict(title="行号的保证", where="登记处第八之二节", fill="#fff8e1", stroke=ORANGE, span=1.25,
          body=["行号列的每一格是 −1，或者指着目标那张表里活着的一行（规矩 index，每条命令之后）。",
                "删掉一个图元，别的图元的行号不变；这一步里删过的行号不发给新行。",
                "退回子步，「这一步里删过的行号」那本账也回去：照原参数重跑，发出来的行号和第一次一样。",
                "「谁指着这一行」问到的那一刻和格子一致；填洞搬行时指着它的格跟着改。",
                "行号只在一步之内不变：落定填洞会搬行。"])
R2 = dict(title="元婴不管的", fill="#f4f4f4", stroke="#888",
          body=["元婴只需要知道类型，不需要知道几何：退化的几何、值算得对不对，归编辑引擎。",
                "「不在」「认不出」是答得出来的正常状态：指着不在的东西、认不出的清单不连锁，上面各层容错。",
                "不认识的列、不认识的 property 照常带着、照常维护，不查它们的意思。"])
R3 = dict(title="空着的：没有东西拦，靠人记得", where="登记处第八节里没划掉的", fill="#fff", stroke=RED, span=1.25,
          body=["行号存到声明过的行号列以外：元婴认不出一个整数是不是行号。跨步拿着行号的地方各有各的做法（马后炮先撤回那一步；一笔开着时面增删过就一张都不删；命令交回的新行号只在这一步里用）。",
                "读出去的 JSON 和数组是活的对象：类型上标只读，开发检查开着时当场红；产品里开发检查关着，没有东西拦。",
                "断了的引用现在列不出来、没有地方看。"])
h = row([R1, R2, R3], y); y += h + 30

# ── 五、元婴外面
y = band(y, "五、元婴外面：写只有一条路进来", "从上到下，上面的叫下面的。")
lw = 880
L = [("用户态", "开手势拿到票。往这一步里加命令、退回子步、落定、取消都只在票上。", "#f3ecfa", PURPLE),
     ("APIRegistry", "叫命令的唯一一个门：查名字和参数。一条系统层的命令做不成，它里面叫过的一起退。", "#eef3fb", BLUE),
     ("系统层的命令（部件引擎、selection、paint、uv、mesh.* ……）", "拿到的只有：读的入口、叫一条命令（ctx.call）、开一段（ctx.openCommand）。命令跑完这几个口就关了。", "#eef3fb", BLUE),
     ("元婴：手势 → 命令表 / 开着的命令 → 工件 → 容器", "第一到四节。通行证不出元婴。", "#eaf5ea", GREEN)]
ly = y
for i, (name, what, fill, col) in enumerate(L):
    rect(PAD, ly, lw, 58, fill, col, 2 if i == 3 else 1.5)
    text(PAD + 14, ly + 23, name, 14, "#111", "bold")
    text(PAD + 14, ly + 44, what, 12.5, "#333")
    if i < 3:
        arrow(PAD + lw / 2, ly + 60, PAD + lw / 2, ly + 58 + 20, "#555", 2.2)
        text(PAD + lw / 2 + 12, ly + 74, ["票上的 appendCommand；一口气做完的 runGesture", "照名字找到这条命令的程序，跑", "ctx.call(document.*) 照名字跑；ctx.openCommand 递一段程序"][i], 12, GRAY)
    ly += 58 + 22
ly -= 22
nx = PAD + lw + 24; nw = W - PAD - nx
rect(nx, y, nw, ly - y, "#f6f8f9", "#78909c", 1.4)
yy = y + 24
for s in ["元婴外面没有人拿写入口：AssetWriter、元婴的命令表在元婴外面没有人 import，例外名单是空的（守卫 test/api-registry.test.ts）。",
          "自由建模的 mesh.* 是普通的系统层命令：每条开一段，底座经 BaseTable 在把手上逐格写（src/freeform/kernel/edit-mesh-on-asset.ts）。",
          "元婴外面 import 得到通行证的只有自己实现一种字节内容的人：画的底座（src/paint-blob/painting.ts）。",
          "读不经过门：读的面是只读的；派生数据听发布、照账补；显示听看得见的变动。",
          "元婴不 import 上面任何一层，不知道 API、几何、UX。"]:
    yy = para(nx + 12, yy, s, nw - 24) + 6
y = max(ly, yy) + 26

text(PAD, y, "生成脚本 = 同名的 .gen.py。2026-12-18 Claude Fable 5.2（元婴返工工单第 7 刀）；订到行的那两句 2026-12-22 Claude Code（BRep 工单第 23 刀）。出处 = ai-docs/20261218-yuanying-rework-workorder.md、ai-docs/20261124-invariants.md。", 12.5, GRAY)
y += 18
text(PAD, y, "runOpen、openCommand、OpenTables、「把手」「段」是工作叫法，出门的名字 user 定。", 12.5, GRAY)
H = int(y + 24)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "元婴的机制.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
