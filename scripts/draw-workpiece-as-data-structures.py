# scripts/draw-workpiece-as-data-structures.py —— 画「工件就是一组数据结构」那一页设计的图（之后的样子）。
# created 2026-11-21 by Claude Fable 5.2（Catsup统筹）。在仓的根目录跑：python3 -I scripts/draw-workpiece-as-data-structures.py
# 生成 ai-docs/legacy/20261121-workpiece-as-data-structures.svg。配的那一页 = ai-docs/20261121-workpiece-as-data-structures-design.md。
import io, html
W, H = 1100, 1400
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
    text(x + 10, y + 24, title, 15, "bold")
    for i, l in enumerate(lines): text(x + 10, y + 45 + i * 19, l, 13, "normal", "#2d3748")
def tab(x, y, w, s):
    rect(x, y, w, 30, fill="#2b6cb0", stroke="#2b6cb0", rx=6, sw=1)
    text(x + w / 2, y + 20, s, 14, "bold", "#ffffff", "middle")
def arrow(pts, color="#2d3748", dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    p = " ".join(f"{x},{y}" for x, y in pts)
    out.append(f'<polyline points="{p}" fill="none" stroke="{color}" stroke-width="2"{d} marker-end="url(#ah)"/>')

text(40, 42, "工件就是一组数据结构：之后的样子", 24, "bold")
text(40, 68, "箭头 = 「知道」：上面的知道下面的。虚线框 = 还没做，或者是外面的东西。", 14.5, "normal", "#4a5568")

FUT = dict(fill="#ffffff", stroke="#a0aec0", dash="7 5")
OUT = dict(fill="#edf2f7", stroke="#718096")

# 第 1 排：用工件的
box(40, 92, 250, 96, "底座：命令、手势、预演", ["自己留着「这一步」和「历史」", "只把读的面、写的面递给命令"])
box(310, 92, 250, 96, "显示：交给引擎的那一头", ["读的面 + 走法", "跟着「变了什么」更新"])
box(580, 92, 230, 96, "口岸（还没做）", ["读别人的，写自己的", "导入、洗白"], **FUT)
box(850, 92, 210, 96, "别人的那份工件", ["口岸只用它读的面"], **FUT)

# 第 2 排
box(310, 236, 500, 118, "走法：部件和摆放的意思", ["部件列表、摆在哪：写在 JSON 的哪里、怎么读（只此一份）", "自己留一份解析好的数组（算出来的，随时能重算）", "摆、挪、改指、做成唯一；「不许摆自己」这条规矩"])
box(850, 236, 210, 118, "转换工具（桥）", ["老文件 → 新格式", "跟着换调法"], fill="#fffaf0", stroke="#975a16")

# 三维的工件
rect(40, 412, 1020, 250, fill="#ebf4ff", stroke="#2b6cb0", sw=2)
tab(60, 397, 130, "读的面")
tab(202, 397, 250, "写的面（从这一步手里拿）")
tab(464, 397, 120, "这一步")
tab(596, 397, 120, "历史")
text(56, 458, "三维的工件（抽象的工件的一个实例）", 18, "bold")
text(1044, 458, "不认识：部件、摆放、命令、存盘的时机、界面", 13.5, "normal", "#4a5568", "end")
xs = [60, 224, 388, 552, 716, 880]
six = [("一样东西（asset）", ["= GUID + 类型"]), ("文件夹里有什么", ["每类的文件夹、", "文件名"]), ("戳和时刻", ["落定时给变了的", "换新的"]),
       ("谁指着谁", ["JSON 里的引用；", "依赖图"]), ("规矩的登记处", ["落定时、进门时查", "上层可以递进来"]), ("复制、改指", ["照依赖图整批改"])]
for x, (t, ls) in zip(xs, six): small(x, 474, 150, 88, t, ls)
text(60, 588, "它挑的组件：", 14, "bold", "#2c5282")
chips = [(60, 230, "每样东西一份 JSON", "戳、时刻、property 都在里面"), (304, 150, "图元的列", "稠密数组"), (468, 150, "整块字节", "图片、声音"),
         (632, 150, "嵌着的画", "嵌着的工件"), (796, 150, "工作台", "JSON，不存盘")]
for x, w, t, s in chips:
    rect(x, 598, w, 50, fill="#ffffff", stroke="#2b6cb0", rx=8, sw=1.3)
    text(x + 10, y := 619, t, 14.5, "bold"); text(x + 10, y + 19, s, 12.5, "normal", "#4a5568")

# 抽象的工件
rect(40, 710, 1020, 300, fill="#f0fff4", stroke="#2f855a", sw=2)
text(56, 740, "抽象的工件（和撤销库是同一个库）", 18, "bold")
text(1044, 740, "不认识：GUID、类型、戳、引用、部件、三维、画", 13.5, "normal", "#4a5568", "end")
xs = [60, 258, 456, 654, 852]
five = [("这一步", ["开、落定、取消", "保存点、退回"]), ("历史", ["撤销、重做、额度", "每条上可以挂东西"]), ("变了什么", ["版本号之后的那几份", "按组件报，不按种类开栏"]),
        ("锁、改没改过", ["各只有一套"]), ("文件仓库", ["读进来、写出去", "每个组件交自己的文件"])]
for x, (t, ls) in zip(xs, five): small(x, 758, 186, 84, t, ls)
text(60, 868, "组件 = 存东西的结构，四种，守同一份合同：记旧值 · 报变了什么 · 读盘写盘", 14, "bold", "#276749")
xs = [60, 308, 556, 804]
four = [("JSON", ["按名字一份", "可以只换里面一小块", "盘上：一个 .json"]), ("稠密数组", ["按列、定宽", "盘上：一个 safetensors"]),
        ("整块字节", ["只能整块换", "盘上：原样一个文件"]), ("嵌着的工件（壳）", ["里面是另一份工件", "能摊开、收回", "盘上：一段字节"])]
for x, (t, ls) in zip(xs, four): small(x, 880, 235, 108, t, ls, stroke="#2f855a")

# 底下
box(40, 1056, 240, 96, "上一代的格式库", ["只有转换工具用", "接着用撤销库老的口"], **OUT)
box(308, 1056, 235, 96, "字节库", ["safetensors、zip、校验"])
box(600, 1056, 220, 96, "画的包装（一个文件）", ["把画画内核接到壳上"])
box(850, 1056, 210, 96, "画画内核的拷贝", ["外面的，不许改"], **OUT)

# 箭头
arrow([(165, 188), (165, 393)])
arrow([(435, 188), (435, 232)])
arrow([(560, 354), (560, 393)])
arrow([(806, 188), (830, 214), (830, 408)])
arrow([(810, 140), (846, 140)], dash="6 4")
arrow([(955, 354), (955, 408)])
arrow([(550, 662), (550, 706)])
arrow([(425, 988), (425, 1052)])
arrow([(760, 1056), (860, 992)])
arrow([(820, 1104), (846, 1104)])
arrow([(160, 1056), (160, 1014)], color="#718096", dash="6 4")

# 图下的说明
ly = 1196
text(40, ly, "和现在比", 18, "bold"); ly += 30
notes = [
 "· 「一步」从三份收成一份；「变了什么」从两份加一层翻译收成一份；组件的合同从三处收成一处。",
 "· 工件主文件不再点名任何一样数据（现在点名嵌着的画 25 处、按名字给部件开特例 6 处、写盘时七样数据一样样点名）。",
 "· 部件不再是数据层的东西：它就是那份 JSON 里的一段，意思只有走法懂。",
 "· 底座不再靠减法名单认工件：工件自己把四个面分开交。",
 "· 撤销库不再踩着画画内核：画画内核只在「画的包装」那一个文件里出现。（这条要你点头，见那一页最后）",
 "· 口岸不用工件为它开任何口：入关记录就是普通的 JSON。",
]
for n in notes:
    text(40, ly, n, 15); ly += 27

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Hiragino Sans GB\',\'Microsoft YaHei\',sans-serif">'
       '<defs><marker id="ah" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="#2d3748"/></marker></defs>'
       f'<rect x="0" y="0" width="{W}" height="{H}" fill="#ffffff"/>' + "".join(out) + '</svg>')
io.open("ai-docs/legacy/20261121-workpiece-as-data-structures.svg", "w", encoding="utf-8").write(svg)
print(len(svg))
