import io, html
W, H = 1100, 1670
out = []
def esc(s): return html.escape(s, quote=False)
def rect(x, y, w, h, fill="#f7fafc", stroke="#4a5568", dash=None, rx=10, sw=1.6):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')
def text(x, y, s, size=15, weight="normal", fill="#1a202c", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(s)}</text>')
def box(x, y, w, h, title, lines=(), sub=None, **kw):
    rect(x, y, w, h, **kw)
    text(x + 14, y + 27, title, 17, "bold")
    if sub: text(x + w - 14, y + 27, sub, 14, "normal", "#4a5568", "end")
    for i, l in enumerate(lines): text(x + 14, y + 52 + i * 22, l, 14.5, "normal", "#2d3748")
def small(x, y, w, h, title, lines=(), **kw):
    rect(x, y, w, h, fill=kw.get("fill", "#ffffff"), stroke=kw.get("stroke", "#4a5568"), rx=8, sw=1.3)
    text(x + 10, y + 24, title, 15, "bold")
    for i, l in enumerate(lines): text(x + 10, y + 46 + i * 20, l, 13.5, "normal", "#2d3748")
def badge(x, y, n):
    out.append(f'<circle cx="{x}" cy="{y}" r="13" fill="#c53030"/>')
    text(x, y + 5, str(n), 14, "bold", "#ffffff", "middle")
def arrow(x1, y1, x2, y2, color="#2d3748", dash=None, label=None, lx=None, ly=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="2"{d} marker-end="url(#ah)"/>')
    if label: text(lx if lx is not None else (x1 + x2) / 2 + 8, ly if ly is not None else (y1 + y2) / 2 + 5, label, 13, "normal", "#4a5568")

text(40, 42, "三维 2.0：新代码现在有什么（11-21 晚）", 24, "bold")
text(40, 68, "箭头 = 「知道」：上面的知道下面的。虚线框 = 还没有。红圈 = 放错地方的知识或者没有主人的东西，说明在图下。", 14.5, "normal", "#4a5568")

# 第 1 排：还没有的
FUT = dict(fill="#ffffff", stroke="#a0aec0", dash="7 5")
box(40, 90, 188, 72, "工具和界面", ["（还没有）"], **FUT)
box(248, 90, 188, 72, "两个建模内核", ["命令以后住这里"], **FUT)
box(456, 90, 188, 72, "引擎", ["只有接口，42 行"], **FUT)
box(664, 90, 188, 72, "存盘、图库、同步", ["（还没有）"], **FUT)
box(872, 90, 188, 72, "口岸", ["从别的文件带进来"], **FUT)
badge(1048, 90, 12)

# 第 2 排
box(40, 212, 320, 122, "底座：命令和手势", ["命令表；手势 = 跑一条、立保存点、退回", "小表四种预设；重新打开一条", "重放；命令的体检"], sub="456 行")
badge(318, 212, 1); badge(348, 212, 2)
box(390, 212, 340, 122, "显示几何 + 交给引擎的那一头", ["读几何的列 → 三角形、线、法线", "场景的版本号、一样东西的数据、", "它摆在哪"], sub="530 行")
badge(718, 212, 7)
box(760, 212, 300, 122, "转换工具（过河的桥）", ["老文件 → 新格式", "只造测试数据，上岸时定去留"], sub="2,236 行", fill="#fffaf0", stroke="#975a16")

# 第 3 排
box(390, 384, 250, 92, "走法", ["照部件一层层走，", "算出每样东西摆在哪"], sub="183 行")
badge(628, 384, 8)

# 工件
rect(40, 524, 1020, 400, fill="#ebf4ff", stroke="#2b6cb0", sw=2)
text(56, 553, "工件：一份打开的文件在内存里的样子", 18, "bold")
text(1044, 553, "2,726 行", 14, "normal", "#4a5568", "end")
xs = [60, 202, 344, 486, 628, 770, 912]
seven = [("元", ["戳、时刻、种类"]), ("property", ["一个 JSON"]), ("几何的列", ["按图元种类分表"]), ("整块字节", ["图片这类"]), ("部件", ["谁摆着谁、", "摆在哪　496 行"]), ("嵌着的画", ["摊开、收回", "232 行"]), ("工作台", ["会话的状态", "进撤销、不存盘"])]
for x, (t, ls) in zip(xs, seven): small(x, 572, 130, 96, t, ls)
badge(746, 572, 3); badge(888, 572, 4)
text(60, 690, "↑ 七样数据，走同一条撤销线", 13, "normal", "#4a5568")
bx = [60, 306, 552, 798]
rowb = [("一步上的 25 个动作", ["开一步、写、落定或取消", "一步里立保存点、退回"]), ("规矩　177 行", ["落定时查", "上层可以递进来"]), ("依赖图　114 行", ["谁指着谁", "没人指着的怎么办"]), ("变动清单　121 行", ["「这个版本号之后", "变了什么」"])]
for x, (t, ls) in zip(bx, rowb): small(x, 702, 232, 96, t, ls)
badge(1018, 702, 5)
small(60, 814, 478, 96, "文件的读写　约 370 行", ["文件夹怎么摆、JSON 怎么写", "版本号不等于自己的就不开；没有迁移"])
badge(526, 814, 6)
small(552, 814, 478, 96, "历史", ["撤销、重做", "每条历史上的戳和会话记号"])
badge(1018, 814, 9)

# 底下
box(40, 974, 180, 250, "画画内核", ["的拷贝", "", "外面的，不许改", "", "只用三个文件：", "令牌、封步、", "撤销栈"], fill="#edf2f7", stroke="#718096")
box(250, 974, 450, 112, "撤销库", ["表、列、行、一步、保存点、时间线", "记旧值、撤销重做、额度、修改锁"], sub="3,283 行")
badge(688, 974, 10)
box(730, 974, 330, 112, "字节库", ["safetensors 的排法、zip、校验"], sub="853 行")
box(250, 1132, 810, 92, "数学库", ["二十二个函数，每台机器算出来每一位都一样；可以切到浏览器自带的"], sub="832 行", fill="#fffaf0", stroke="#c05621", dash="7 5")
badge(1048, 1132, 11)

# 箭头
arrow(200, 334, 200, 520)
arrow(515, 334, 515, 380)
arrow(515, 476, 515, 520)
arrow(690, 334, 690, 520)
arrow(600, 212, 600, 166)
arrow(910, 334, 910, 520)
arrow(130, 924, 130, 970, label="嵌着的画", lx=138, ly=952)
arrow(420, 924, 420, 970)
arrow(895, 924, 895, 970)
arrow(250, 1030, 224, 1030)

# 图下的说明
ly = 1282
text(40, ly, "红圈的说明", 18, "bold"); ly += 30
notes = [
 "① 底座认识「存盘」和「按键」。这些是外面的事，该由还没有的界面那一层知道。",
 "② 底座靠几张「减法名单」认工件：能读什么、不能碰什么，是工件的知识，却写在底座里。",
 "③ 部件成了第三样东西：25 个动作里 7 个专给它；通用的 property 那条路上按名字开了 6 处特例。",
 "④ 嵌着的画没收进统一的口：工件主文件点名它 25 处。（你定了：能画之后再做）",
 "⑤ 变动清单按数据种类各开一栏：加一样数据要改三处定义。",
 "⑥ 文件怎么写，和内存里的数据怎么存，住在同一个文件里。",
 "⑦ 「网格长什么样」（哪一列是位置、面怎么由角拼成）没有主人：只有显示这一头和转换工具各自知道。",
 "⑧ 走法算矩阵用的是浏览器自带的 sin、cos，没用数学库。",
 "⑨ 戳和会话记号记在旁表里，那一条历史被挤掉之后它们不走。（你定了：要修）",
 "⑩ 撤销库踩着画画内核的令牌和撤销栈。",
 "⑪ 数学库现在没有人用。",
 "⑫ 口岸：设计定过（导入和洗白两个动词），上一代做过一版、随老库删了；新的线里没做，只在「元」里留了一格入关记录，还没有动作能写它。",
]
for n in notes:
    text(40, ly, n, 15); ly += 27

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Hiragino Sans GB\',\'Microsoft YaHei\',sans-serif">'
       '<defs><marker id="ah" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="#2d3748"/></marker></defs>'
       f'<rect x="0" y="0" width="{W}" height="{H}" fill="#ffffff"/>' + "".join(out) + '</svg>')
io.open("ai-docs/old-big-pictures/20261121-new-code-architecture.svg", "w", encoding="utf-8").write(svg)
print(len(svg))
