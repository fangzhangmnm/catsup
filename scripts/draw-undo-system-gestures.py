# scripts/draw-undo-system-gestures.py —— 画「撤销系统怎么接住预演和多步手势」的图。
# created 2026-11-21 by Claude Fable 5.2（Catsup统筹）。在仓的根目录跑：python3 -I scripts/draw-undo-system-gestures.py
# 生成 ai-docs/legacy/20261121-undo-system-gestures.svg。配的那一页 = ai-docs/20261121-undo-system-gestures-design.md。
import io, html
W, H = 1100, 1590
out = []
def esc(s): return html.escape(s, quote=False)
def rect(x, y, w, h, fill="#f7fafc", stroke="#4a5568", dash=None, rx=10, sw=1.6):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')
def text(x, y, s, size=15, weight="normal", fill="#1a202c", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(s)}</text>')
def box(x, y, w, h, title, lines=(), **kw):
    rect(x, y, w, h, **kw)
    text(x + 14, y + 27, title, 17, "bold")
    for i, l in enumerate(lines): text(x + 14, y + 51 + i * 21, l, 14, "normal", "#2d3748")
def small(x, y, w, h, title, lines=(), fill="#ffffff", stroke="#4a5568"):
    rect(x, y, w, h, fill=fill, stroke=stroke, rx=8, sw=1.3)
    text(x + 10, y + 25, title, 15.5, "bold")
    for i, l in enumerate(lines): text(x + 10, y + 47 + i * 20, l, 13.5, "normal", "#2d3748")
def line(x1, y1, x2, y2, color="#2d3748", sw=2.5, dash=None, arrow=False):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    m = ' marker-end="url(#ah)"' if arrow else ""
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{sw}"{d}{m}/>')
def arc(x1, y1, cx, cy, x2, y2, color="#2b6cb0", dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<path d="M {x1} {y1} Q {cx} {cy} {x2} {y2}" fill="none" stroke="{color}" stroke-width="2"{d} marker-end="url(#ab)"/>')
def num(x, y, n):
    out.append(f'<circle cx="{x}" cy="{y}" r="12" fill="#2b6cb0"/>')
    text(x, y + 5, str(n), 14, "bold", "#ffffff", "middle")
DARK, GREEN = "#2d3748", "#2f855a"
def done(x, y, r=8): out.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{DARK}"/>')
def start(x, y, r=8): out.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ffffff" stroke="{GREEN}" stroke-width="2.5"/>')
def mark(x, y, r=9): out.append(f'<path d="M {x} {y-r} L {x+r} {y} L {x} {y+r} L {x-r} {y} z" fill="{GREEN}"/>')
def now(x, y, r=10): out.append(f'<path d="M {x-r} {y-r} L {x+r} {y} L {x-r} {y+r} z" fill="{GREEN}"/>')

text(40, 42, "撤销系统怎么接住预演和多步手势", 24, "bold")
text(40, 68, "工件 = 可以撤销的、唯一的真相（要存盘的）。手势不进硬盘，所以不在工件里；它是撤销系统自己的东西。", 14.5, "normal", "#4a5568")

# ───── 一、谁在哪 ─────
FUT = dict(fill="#ffffff", stroke="#a0aec0", dash="7 5")
box(40, 92, 250, 72, "工具（还没有）", ["手怎么动是它的事"], **FUT)
box(810, 92, 250, 72, "显示、面板", ["自己来问「变了什么」"])
text(180, 187, "跑命令 · 立记号 · 退回 · 落定 · 取消 · 重新打开上一条", 13, "normal", "#4a5568")
out.append(f'<polyline points="165,164 165,196" fill="none" stroke="{DARK}" stroke-width="2" marker-end="url(#ah)"/>')
out.append(f'<polyline points="850,164 792,204" fill="none" stroke="{DARK}" stroke-width="2" marker-end="url(#ah)"/>')

rect(40, 200, 760, 270, fill="#f0fff4", stroke=GREEN, sw=2)
text(56, 228, "撤销系统：管时间", 18, "bold")
xs = [56, 300, 544]
three = [("命令表", ["名字 → 一段能重跑的写法", "内容由上面的人登记"]), ("手势", ["开着的那一步 +", "跑过的命令和参数 + 记号"]), ("历史", ["落定了的一条条：旧值 +", "命令和参数 + 会话记号"])]
for x, (t, ls) in zip(xs, three): small(x, 240, 232, 88, t, ls, stroke=GREEN)
text(56, 352, "参与者：守同一份撤销的合同（记旧值 · 退回 · 封成记录 · 对调）", 14, "bold", "#276749")
small(56, 364, 232, 92, "选区（不存盘）", ["跟着撤销走，不是工件", "主人是选区那一块"])
small(300, 364, 476, 92, "工件 = 要存盘的那一组，唯一的真相", ["JSON · 稠密数组 · blob（不透明的；画是它的一个实现）", "锁、改没改过、戳，都只看它"], fill="#ebf4ff", stroke="#2b6cb0")
box(830, 238, 230, 92, "工作台", ["设置的登记处", "不进撤销，不是工件"])
box(830, 364, 230, 92, "文件库", ["只捞工件", "字节库在它里面"])
out.append(f'<polyline points="830,410 780,410" fill="none" stroke="{DARK}" stroke-width="2" marker-end="url(#ah)"/>')

# ───── 二、一条时间线 ─────
text(40, 522, "一条时间线：所有的「回去」，都是回到线上的某一个点", 18, "bold")
Y = 670
line(90, Y, 390, Y)
line(390, Y, 510, Y, color="#a0aec0", dash="3 5")
line(510, Y, 850, Y, color=GREEN)
line(850, Y, 1000, Y, color=GREEN, dash="8 5")
for x, n in zip([90, 190, 290, 390], ["条 1", "条 2", "条 3", "条 4"]):
    done(x, Y); text(x, Y + 30, n, 13.5, "normal", "#4a5568", "middle")
start(510, Y); text(510, Y + 30, "开头", 13.5, "normal", "#276749", "middle")
mark(680, Y); text(680, Y + 30, "记号 1", 13.5, "normal", "#276749", "middle")
mark(850, Y); text(850, Y + 30, "记号 2", 13.5, "normal", "#276749", "middle")
now(1008, Y); text(1008, Y + 30, "现在", 13.5, "bold", "#276749", "middle")
text(595, Y - 12, "命令 a", 13.5, "normal", "#276749", "middle")
text(765, Y - 12, "命令 b", 13.5, "normal", "#276749", "middle")
text(930, Y - 12, "命令 c（预演）", 13.5, "normal", "#276749", "middle")
line(450, 560, 450, 742, color="#a0aec0", sw=1.5, dash="5 5")
text(440, 556, "落定了的历史", 13.5, "bold", "#4a5568", "end")
text(460, 556, "开着的手势（还没落定）", 13.5, "bold", "#276749")
# 回去的弧
arc(1004, Y - 14, 930, 592, 856, Y - 14); num(930, 618, 1)
arc(1004, Y - 14, 845, 536, 686, Y - 14); num(845, 592, 2)
arc(1004, Y - 14, 760, 486, 516, Y - 14); num(760, 566, 3)
arc(390, Y + 40, 340, 748, 296, Y + 40); num(340, 742, 4)
arc(394, Y + 40, 452, 760, 506, Y + 40, dash="6 4"); num(452, 748, 5)
out.append(f'<polyline points="510,{Y+52} 510,{Y+62} 1008,{Y+62} 1008,{Y+52}" fill="none" stroke="#2b6cb0" stroke-width="2"/>'); num(760, Y + 62, 6)
ly = 792
legend = [
 "① 预演的下一帧：回到最近的记号，换参数把命令 c 重跑一遍。写进去的就是真相，只有一份。",
 "② 手势里退一步（手势开着时按撤销键）：回到上一个记号。",
 "③ 取消：回到开头，像没做过。",
 "④ 撤销：回到上一条历史的开头。有手势开着时历史是锁着的，得先让手势收口。",
 "⑤ 马后炮：把最上面那一条重新变成开着的手势（照它记着的命令重跑）；改了再落定就换掉它，没改就原样放回。",
 "⑥ 落定：开头到现在这一段封成一条历史。不重跑。",
]
for s in legend:
    text(40, ly, s, 15); ly += 27

# ───── 三、五种用法 ─────
text(40, 992, "五种用法，同一组口", 18, "bold")
rows = [
 ("一次做完", "删除、细分", "跑一条，落定。"),
 ("拖着预演", "移动、挤出", "每帧回到开头重跑；松手落定，Esc 取消。"),
 ("一路真改", "画一笔", "不重跑，直接写；抬笔落定，Esc 整笔退回。"),
 ("多步，落成一条", "画矩形点两下、三点弧", "每点一下立一个记号；撤销键 = 退一个记号。"),
 ("多步，每步一条", "刀连切", "每刀落定一条，带同一个会话记号；撤销键 = 撤一刀。"),
]
y = 1040
for i, (a, b, c) in enumerate(rows):
    text(40, y + 4, a, 16, "bold"); text(40, y + 26, b, 13.5, "normal", "#4a5568")
    text(720, y + 4, c, 14.5)
    X = 250
    if i == 0:
        line(X, y, X + 140, y, color=GREEN); start(X, y); done(X + 140, y)
    elif i == 1:
        line(X, y, X + 300, y, color=GREEN, dash="8 5"); start(X, y); done(X + 300, y)
        arc(X + 292, y - 12, X + 150, y - 60, X + 8, y - 12)
        text(X + 150, y - 42, "每帧回到开头", 13, "normal", "#2b6cb0", "middle")
    elif i == 2:
        line(X, y, X + 300, y, color=GREEN, sw=6); start(X, y); done(X + 300, y)
    elif i == 3:
        line(X, y, X + 200, y, color=GREEN); line(X + 200, y, X + 300, y, color=GREEN, dash="8 5")
        start(X, y); mark(X + 100, y); mark(X + 200, y); done(X + 300, y)
    else:
        for k in range(2):
            line(X + k * 150, y, X + k * 150 + 110, y, color=GREEN); start(X + k * 150, y); done(X + k * 150 + 110, y)
        line(X + 300, y, X + 400, y, color=GREEN, dash="8 5"); start(X + 300, y); now(X + 408, y)
        text(720, y + 26, "接着切时，上一刀的落点从最上面那一条的参数里读。", 14.5)
    y += 86

rect(40, 1474, 1020, 92, fill="#fffaf0", stroke="#975a16", rx=10, sw=1.6)
text(56, 1503, "手势的状态只有三样：跑过的命令和参数、记号、会话记号。都在撤销系统手里，不进工件，不进文件。", 15, "bold")
text(56, 1529, "工具想跨手势记住的东西，写进命令的参数里；要跟着撤销走又不是参数的（选区），做成一个参与者。没有第三种去处。", 14.5)
text(56, 1553, "定律：想中途能一条一条撤销，就不能挂着手势。所以「落成一条」和「每步一条」是两种用法，工具自己选。", 14.5)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Hiragino Sans GB\',\'Microsoft YaHei\',sans-serif">'
       '<defs><marker id="ah" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="#2d3748"/></marker>'
       '<marker id="ab" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="#2b6cb0"/></marker></defs>'
       f'<rect x="0" y="0" width="{W}" height="{H}" fill="#ffffff"/>' + "".join(out) + '</svg>')
io.open("ai-docs/legacy/20261121-undo-system-gestures.svg", "w", encoding="utf-8").write(svg)
print(len(svg))
