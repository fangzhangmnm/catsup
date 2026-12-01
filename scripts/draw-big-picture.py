# scripts/draw-big-picture.py —— 画筑基这把大刀之后的大局（11-21 晚和 user 谈定之后的样子）。
# created 2026-11-21 by Claude Fable 5.2（Catsup统筹）。在仓的根目录跑：python3 -I scripts/draw-big-picture.py
# 生成 ai-docs/old-big-pictures/20261121-big-picture.svg。
import io, html
W, H = 1100, 1300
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
    for i, l in enumerate(lines): text(x + 14, y + 50 + i * 21, l, 14, "normal", "#2d3748")
def small(x, y, w, h, title, lines=(), fill="#ffffff", stroke="#4a5568"):
    rect(x, y, w, h, fill=fill, stroke=stroke, rx=8, sw=1.3)
    text(x + 9, y + 23, title, 15, "bold")
    for i, l in enumerate(lines): text(x + 9, y + 43 + i * 18, l, 12.5, "normal", "#2d3748")
def tab(x, y, w, s):
    rect(x, y, w, 30, fill="#2b6cb0", stroke="#2b6cb0", rx=6, sw=1)
    text(x + w / 2, y + 20, s, 14, "bold", "#ffffff", "middle")
def chip(x, y, w, t, s, stroke="#2b6cb0", fill="#ffffff"):
    rect(x, y, w, 48, fill=fill, stroke=stroke, rx=8, sw=1.3)
    text(x + 9, y + 20, t, 14.5, "bold"); text(x + 9, y + 38, s, 12.5, "normal", "#4a5568")
def arrow(pts, color="#2d3748", dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    p = " ".join(f"{x},{y}" for x, y in pts)
    out.append(f'<polyline points="{p}" fill="none" stroke="{color}" stroke-width="2"{d} marker-end="url(#ah)"/>')

FUT = dict(fill="#ffffff", stroke="#a0aec0", dash="7 5")
OUT = dict(fill="#edf2f7", stroke="#718096")
AMB, AMBF = "#b7791f", "#fffbeb"
GREEN = "#2f855a"

text(40, 42, "筑基这把大刀之后的大局", 24, "bold")
text(40, 68, "箭头 = 「知道」。虚线框 = 还没做。灰框 = 外面的东西。黄色 = 看法。", 14.5, "normal", "#4a5568")

# 第 1 排
box(40, 92, 230, 92, "工具（还没有）", ["手怎么动是它的事", "拿着手势，跑命令；读写工作台"], **FUT)
box(290, 92, 230, 92, "显示", ["读的面 + 走法；读工作台", "订阅「变了什么」：选区变了也来"])
box(540, 92, 240, 92, "口岸（还没做）", ["读别人的工件，写自己的", "导入、洗白"], **FUT)
box(810, 92, 250, 92, "别人的那份工件", ["口岸只用它读的面"], **FUT)

# 第 2 排
box(40, 226, 230, 100, "命令", ["名字 → 一段能重跑的写法", "住在走法和建模内核里", "只拿到读的面、写的面"])
box(290, 226, 490, 100, "走法：部件和摆放的意思", ["部件列表、摆在哪怎么读，只此一份；自己留一份解析好的数组", "摆、挪、改指、做成唯一；「不许摆自己」这条规矩"])
box(810, 226, 250, 100, "工作台", ["设置的登记处：一张键的表", "三个家：本文件、本机、本库", "不进撤销，不是工件"])

# 三维的工件
rect(40, 372, 740, 262, fill="#ebf4ff", stroke="#2b6cb0", sw=2)
tab(56, 357, 100, "读的面")
tab(166, 357, 200, "写的面（命令里才有）")
tab(376, 357, 90, "手势")
tab(476, 357, 180, "历史、「变了什么」")
text(56, 418, "三维的工件（实例）", 18, "bold")
text(764, 418, "不认识：部件、摆放、存盘的时机、界面", 13, "normal", "#4a5568", "end")
xs = [56, 200, 344, 488, 632]
five = [("一样东西", ["= GUID + 类型"]), ("戳和时刻", ["落定时，内容变了的", "换新的"]), ("谁指着谁", ["JSON 里的引用", "依赖图"]), ("规矩的登记处", ["落定时、进门时查", "上层可以递进来"]), ("复制、改指", ["照依赖图整批改", "不带看法"])]
for x, (t, ls) in zip(xs, five): small(x, 432, 134, 80, t, ls)
text(56, 532, "它装的东西：", 14, "bold", "#2c5282")
chip(56, 540, 196, "每样东西一份 JSON", "戳、property、部件列表")
chip(262, 540, 120, "图元的列", "稠密数组")
chip(392, 540, 150, "图片、声音", "blob：原样字节")
chip(552, 540, 180, "嵌着的画", "blob：包着画画内核")
text(56, 616, "看法：", 14, "bold", AMB)
for x, w, s in [(110, 176, "选中的图元（每行一个标记）"), (296, 196, "选中的部件（每个定义一份名单）"), (502, 130, "现在在哪一层")]:
    rect(x, 596, w, 30, fill=AMBF, stroke=AMB, rx=8, sw=1.3)
    text(x + w / 2, 616, s, 12.5, "normal", "#1a202c", "middle")

# 同一个库
rect(40, 676, 740, 300, fill="#f0fff4", stroke=GREEN, sw=2)
text(56, 705, "同一个库：撤销系统 + 抽象的工件", 18, "bold")
text(764, 705, "不认识：GUID、类型、戳、部件、三维、画", 13, "normal", "#4a5568", "end")
text(56, 730, "撤销系统：管时间", 14, "bold", "#276749")
ws = [("命令表", ["名字 → 写法", "为了能照名字重跑"]), ("手势", ["预演、多步", "马后炮"]), ("一步", ["记号、回到记号", "落定、取消"]), ("历史", ["撤销、重做", "额度"]), ("变了什么", ["版本号之后的几份", "内容和看法都报"])]
for x, (t, ls) in zip(xs, ws): small(x, 740, 134, 76, t, ls, stroke=GREEN)
text(56, 842, "工件：撤销管的全部。组件守同一份合同：记旧值 · 回到记号 · 封成记录 · 对调", 14, "bold", "#276749")
xs3 = [56, 298, 540]
three = [("JSON", ["按名字一份", "可以只换里面一小块"]), ("稠密数组", ["按列、定宽", "每一列带一份说明"]), ("blob（抽象）", ["不知道里面是什么", "多两个口：给字节、从字节建"])]
for x, (t, ls) in zip(xs3, three): small(x, 852, 230, 80, t, ls, stroke=GREEN)
rect(56, 942, 714, 26, fill=AMBF, stroke=AMB, rx=6, sw=1.2)
text(66, 960, "看法 = 标在一份 JSON 或者一列的说明上。别的和普通数据一样：进撤销，变了照样报。", 13, "normal", "#1a202c")

# 右边一列
box(810, 372, 250, 170, "文件库：管序列化", ["捞工件：挑哪些写、怎么写", "文件夹、文件名、契约号、进门检查", "字节库在它里面", "改没改过：只看内容", "看法：存盘时顺手带上"])
box(810, 562, 250, 110, "0.x 的 worktree", ["老程序在那里", "老文件当外来文件：要带进来时", "照我们的格式写，不做转换库"], **OUT)
box(810, 692, 250, 92, "修改锁", ["一道门，工件只留装门的口", "内容拦住，看法放行"])
box(810, 804, 250, 72, "画的包装（一个文件）", ["实现 blob 的合同"])
box(810, 896, 250, 72, "画画内核的拷贝", ["外面的，不许改"], **OUT)

# 箭头
arrow([(155, 184), (155, 222)])
arrow([(155, 326), (155, 353)])
arrow([(405, 184), (405, 222)])
arrow([(535, 326), (535, 353)])
arrow([(772, 184), (772, 212), (795, 224), (795, 392), (784, 402)])
arrow([(250, 184), (250, 198), (850, 198), (850, 222)])
arrow([(500, 184), (500, 198), (850, 198), (850, 222)])
arrow([(780, 138), (806, 138)], dash="6 4")
arrow([(410, 634), (410, 672)])
arrow([(810, 452), (784, 452)])
arrow([(935, 372), (935, 330)])
arrow([(810, 738), (784, 738)])
arrow([(810, 852), (774, 884)])
arrow([(935, 876), (935, 892)])

# 图下
ly = 1016
text(40, ly, "谈定了的几句", 18, "bold"); ly += 30
notes = [
 "· 工件 = 撤销管的全部；存盘的人只挑其中一部分。",
 "· 手势的状态只有三样（跑过的命令和参数、记号、会话记号），在撤销系统手里，它不是数据。",
 "· 看法管四件事：不算改过、不换戳；锁着和只读的也能写；存盘时顺手带上；抄和导入时不带。别的和普通数据一样。",
 "· 部件就是那份 JSON 里的一段，意思只有走法懂。",
 "· blob 是抽象，画是它的一个实现。撤销库自己做一步和历史，画画内核只在「画的包装」里出现。",
 "· 不做转换库：老文件当外来文件；要用老代码的事，去 0.x 的 worktree 里做。",
 "· 命令表归撤销系统：历史里记的是「名字 + 参数」，预演、马后炮、重放都要照名字把那段写法找出来重跑。内容由上面登记。",
 "· 这把刀不碰：口岸、工具、选区怎么点怎么框、认识存盘和按键的那张小表搬家。",
]
for n in notes:
    text(40, ly, n, 15); ly += 27

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Hiragino Sans GB\',\'Microsoft YaHei\',sans-serif">'
       '<defs><marker id="ah" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="#2d3748"/></marker></defs>'
       f'<rect x="0" y="0" width="{W}" height="{H}" fill="#ffffff"/>' + "".join(out) + '</svg>')
io.open("ai-docs/old-big-pictures/20261121-big-picture.svg", "w", encoding="utf-8").write(svg)
print(len(svg))
