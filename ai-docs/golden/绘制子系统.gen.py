# 生成 ai-docs/golden/绘制子系统.svg —— 绘制这一摊：谁知道什么、画画内核这个黑箱对三维开着哪些口、一张图的像素怎么更新、多张图怎么排。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-09 by Claude Fable 5.2（user 12-09：「要不golden里面加一个svg说绘制子系统，然后现在可能就是weebpaint一个大黑箱看有多少接口」）。
# 实线的框 = 程序里现在有；虚线的框 = 还没有（设计 = ai-docs/20261209-paint-kernel-architecture-proposal.md，user 没看完；数据契约 = ai-docs/20261209-paint-data-contract.md）。
# 每一格对过的：src/paint-blob/painting.ts、src/paint/kernel/src/backend/workpiece/（hosted-steps.ts、undo-stack.ts、painting-workpiece.ts 的头）、
#   src/paint/kernel/src/common/tile-geometry.ts、test/paint-kernel-surface.test.ts、src/minccino/contract/scene-source.ts、src/document-model/undo/gestures.ts（记命令时抄参数）。
import html, os

W = 1560
PAD = 24
GRAY = "#666"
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
TITLE, WHERE, BODY, LH = 15.5, 11.5, 12.5, 18
def box_h(b, w):
    h = 30
    if b.get("where"): h += len(wrap(b["where"], w - 24, WHERE)) * 15 + 4
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    return h + 8
def draw_box(b, x, y, w, h):
    dash = ' stroke-dasharray="6 4"' if b.get("none") else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{b.get("fill", "#fff")}" stroke="{b.get("stroke", "#555")}" stroke-width="1.5"{dash}/>')
    text(x + 12, y + 22, b["title"], TITLE, "#111", "bold")
    if b.get("none"): text(x + w - 12, y + 21, "还没有", 11.5, "#b04a00", "bold", "end")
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
    ws = [unit * b.get("span", 1) + GAP * (b.get("span", 1) - 1) * 0 for b in boxes]
    h = max(box_h(b, w) for b, w in zip(boxes, ws))
    x = x0
    for b, w in zip(boxes, ws):
        draw_box(b, x, y, w, h); x += w + GAP
    return h
def layer(y, name, boxes):
    """左边一条层名，右边一排框。"""
    LW = 96
    h = row(boxes, y, PAD + LW, W - 2 * PAD - LW)
    out.append(f'<rect x="{PAD}" y="{y}" width="{LW - 10}" height="{h}" rx="6" fill="#37474f"/>')
    for i, ln in enumerate(wrap(name, LW - 26, 14)):
        text(PAD + (LW - 10) / 2, y + 26 + i * 20, ln, 14, "#fff", "bold", "middle")
    return h
def band(y, name, note=""):
    text(PAD, y + 16, name, 17, "#111", "bold")
    if note:
        nw = sum(0.56 if ord(c) < 128 else 1.0 for c in name) * 17
        text(PAD + nw + 14, y + 16, note, 12.5, GRAY)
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
text(PAD, y, "三维 · 绘制子系统", 24, "#111", "bold")
y += 24
text(PAD, y, "在模型上画这一摊：谁知道什么、画画内核这个黑箱对三维开着哪些口、一张图的像素怎么更新、多张图怎么排。as-of 2026-12-09（v0.23.2）。", 13, GRAY)
y += 19
text(PAD, y, "实线的框 = 程序里现在有；虚线的框 = 还没有（设计在绘制工单第 2 刀的提案页，施工没有开始）。这张是《整体的代码架构》里绘制那几格虚框的展开。", 13, GRAY)
y += 28

# ---------------------------------------------------------------- 一
y = band(y, "一、谁知道什么", "上面的叫下面的；下面的不知道上面的。一笔从上往下走。")
USER = [dict(none=True, title="画画的工具和界面", where="src/user-space/tools/ · 第 9–11 刀",
             body=["屏幕上的轨迹和相机 → 射线（定义自己的坐标）；问「最后那一份上的落点」；把落点交给绘制系统的「一笔的手感」，拿回笔尖的单子；叫 paint.stroke。",
                   "笔的大小按屏幕。显卡版的一笔写在这里，由总接线递给绘制系统。不拿元婴的写入口。"])]
SYS = [dict(none=True, title="UV 系统 uv.*", where="src/systems/uv/",
            body=["管「面在画布上的位置」。uv.layout：读角上一列现在的数，给点名的面找位置，写回这一列（增量 / 重排）。uv.snap：取整到格点。",
                  "不知道：像素、图、image_mapping、谁叫它。"]),
       dict(none=True, title="绘制系统 paint.*", where="src/systems/paint/",
            body=["管像素。定义 image_mapping、pixel_format 两个 property。paint.addImage：开始画。paint.stroke：一笔（参数 = 笔尖在空间里的单子）。",
                  "一笔里：读 image_mapping 的那一行 → 没有位置的面照名字叫 uv.layout → 算每一格吃多少 → 把薄层交给图的 blob。",
                  "不知道：位置怎么铺出来的、修改器、材质、相机。"]),
       dict(title="显示", where="src/workpiece-view/ · src/derived-data/display-geometry/",
            body=["现在只把几何交给渲染引擎。", "还没有：照 image_mapping 一行一行带上「这一行的名字、哪张图、每个三角形顶点在那一列上的数」；图的像素经总接线递进来的读法拿，不 import 绘制系统。"])]
DATA = [dict(title="元婴里的三样", where="数据契约 = ai-docs/20261209-paint-data-contract.md（user 12-09 看过）",
             body=["UV = mesh 的定义角上的一列：两个小数，单位像素，整数在像素的角上；NaN = 这个角没有位置。普通的一列，元婴、自由建模、修改器照声明带。（列的声明多的两处第 3 刀做）",
                   "image_mapping = 定义上的 property：语义的名字 → 哪张图、照哪一列。写着的那一列就是 UV。（第 4 刀做）",
                   "图 = 一样东西（asset 类型 textures，第 4 刀改叫 images），带一个 blob。"], span=1.3),
        dict(none=True, title="派生数据：每一格归谁", where="src/derived-data/texel-owners/",
             body=["一个定义的一列一份，读最后那一份表：每一格属于哪张面的那块多边形、这一格在面上的空间位置。一格可以有几个主人（mirror）。", "不知道：这一列是 UV、图、像素。"]),
        dict(none=True, title="derived query：最后那一份上的落点", where="src/derived-data/final-surface-hit/",
             body=["一条射线打在这个定义最后那一份的哪张面、哪一点。不存东西，每问一次过一遍三角形。", "不知道：UV、相机。"])]
INFRA = [dict(title="画的包装", where="src/paint-blob/painting.ts · 写好了，新程序还没有人用",
              body=["一张画 = 元婴里的一个 blob。里面是画画内核的一份作品；内核封的每一步交给三维的撤销；存盘时编成 ORA。", "新程序里 import 画画内核的只有它。（提案里多一个：绘制系统里「一笔的手感」那个文件。）"]),
         dict(none=True, title="小库：铺法 · 笔尖的标准答案", where="src/utilities/uv-packing/ · src/utilities/tip-coverage/",
              body=["铺法：已经占着的多边形和要铺的多边形进，位置出。", "笔尖的标准答案：每一格的空间位置和笔尖的单子进，每一格吃多少出。CPU 版，Node 里能跑；显卡版要和它逐位一样。"]),
         dict(title="渲染引擎", where="src/minccino/",
              body=["接口里现在没有贴图。", "还没有：三角形照名字带的 uv、一份几何照名字带的图、「交出一张图的像素」、账上「哪几张图要重拿」。"])]
for name, boxes in [("用户态", USER), ("系统层", SYS), ("数据基座", DATA), ("基础设施层", INFRA)]:
    y += layer(y, name, boxes) + 12
y += 16

# ---------------------------------------------------------------- 二
y = band(y, "二、画画内核：一个黑箱，对三维开着这些口", "正本在画画仓（WeebPaint），这里逐字节拷贝、不改。三维用它，它不知道三维。")
PORTS = [dict(title="一份作品", body=["PaintingWorkpiece、PaintingData", "一张画 = 内核的一份作品：图层树加每层的像素。画的包装用。"]),
         dict(title="宿主管撤销", body=["HostedSteps、UndoStep、StepOrderError", "内核封好的每一步不进内核自己的栈，交给三维的撤销；三维走到这一步再叫内核翻过去。画的包装用。"]),
         dict(title="写的令牌", body=["WriteToken", "改里面先开令牌，画完 commit 或者 cancel。画的包装用。"]),
         dict(title="ORA 的读写", body=["encodeDocToOra、decodeOraToPainting", "存盘、打开。和画画软件同一份编解码。画的包装用。"]),
         dict(none=True, title="档口", body=["StrokeSession、HostLayerInput", "把宿主画好的一张薄层落进图层：混合、橡皮、选区和蒙版挡着都是内核的规矩。"]),
         dict(none=True, title="显卡接口", body=["Gl2Port", "档口和合成要一个。浏览器里建在渲染引擎的画面上，Node 里是内核自带的软件的那一个；app 壳照口递进来（user 12-09：「白名单可以」）。"]),
         dict(none=True, title="只合成", body=["GLBoard", "合成出交给显示的那张图，不上屏。"]),
         dict(none=True, title="边缘的曲线", body=["stampFalloff", "笔尖边缘的曲线：标准答案和二维的笔尖用同一条；绘制系统拿了递给小库。"]),
         dict(none=True, title="一笔的手感", body=["StrokeCore、resolveBrush、resolveSmooth", "平滑、间距、压感，交出笔尖的单子；和画画软件同一套。"])]
PW = (W - 2 * PAD - GAP * (len(PORTS) - 1)) / len(PORTS)
ph = max(box_h(b, PW) for b in PORTS)
x = PAD
for b in PORTS:
    draw_box(b, x, y, PW, ph)
    out.append(f'<line x1="{x + PW / 2:.1f}" y1="{y + ph:.1f}" x2="{x + PW / 2:.1f}" y2="{y + ph + 18:.1f}" stroke="#555" stroke-width="1.5"{" stroke-dasharray=\"6 4\"" if b.get("none") else ""}/>')
    x += PW + GAP
y += ph + 18
BH = 96
out.append(f'<rect x="{PAD}" y="{y}" width="{W - 2 * PAD}" height="{BH}" rx="10" fill="#263238"/>')
text(W / 2, y + 34, "画画内核  src/paint/kernel/", 19, "#fff", "bold", "middle")
text(W / 2, y + 58, "里面：图层树、256 格见方的小块存像素、合成、一笔的手感、ORA。三维不看里面，只走上面这几个口。", 13, "#cfd8dc", "normal", "middle")
text(W / 2, y + 78, "不用的：内核自己的撤销栈、界面、圈选区和蚂蚁线、内核的二维笔。三维碰了表外的口 = 守卫红（test/paint-kernel-surface.test.ts；新的线的表从左边四样起重新长）。", 12.5, "#cfd8dc", "normal", "middle")
y += BH + 14
text(PAD, y, "左边四个实线的口 = 画的包装现在用着的。右边五个虚线的口 = 提案要多用的；档口、显卡接口、只合成这三样在新的线上通不通，由绘制工单第 7 刀（探路）回答。", 12.5, GRAY)
y += 34

# ---------------------------------------------------------------- 三
y = band(y, "三、一张图的像素怎么更新", "照现在的程序读的；「花费跟什么涨」是读代码的判断，没量。")
y = table(PAD, y, [("什么时候", 200), ("做了什么", 640), ("花费跟什么涨", 330), ("现在有没有", W - 2 * PAD - 1170)], [
    ["画一笔（落一张薄层）", "内核只改这张薄层盖到的小块，封成一步。", "笔碰到的小块的个数", "内核有；新的线上还没有一条命令走到这里（提案第六节：元婴多两条 blob 的命令）"],
    ["撤销的记录", "记的是这一步换下来的小块，不是整张图。额度照小块压缩之后的字节算。", "这一步碰过的小块", "有"],
    ["撤销、重做、手势里退回记号", "内核把那一步翻过去：小块换回来。", "那一步碰过的小块", "有"],
    ["存盘", "没动过内容的画 = 手上留着的那份字节原样交出去，不重编。动过的 = 这一张画整张编成 ORA：同步的那一下把每层的像素拷出来钉住，编是异步的。", "动过的那一张画的大小 × 图层数（别的画不重编）", "有"],
    ["报「哪里变了」", "只分两块：画面、选区。不说是画面上的哪一块。", "—", "有；所以读的人（显示）只知道这张图变了"],
    ["交给显示", "合成出一张图交给渲染引擎。第一期整张重拿。", "整张图的大小；只重拿改到的那一块、和渲染引擎共用显卡画面 = 第 7 刀探路", "还没有"],
    ["手势里的预览", "每挪一下：退回记号、带着整份笔尖的单子重叫 paint.stroke。", "到这一刻为止整条笔的长度（一笔下来跟颗数的平方涨）；要不要「接着上一下往下算」= 第 7 刀", "提案"],
    ["薄层当命令的参数", "提案里薄层是 document.asset.editBlob 的参数；手势记命令的时候把参数抄一份。", "薄层的格数", "提案"],
])
y += 34

# ---------------------------------------------------------------- 四
y = band(y, "四、多张图：在 image_mapping 里一行一行排，照名字认，不照第几个", "user 12-09：「需要一开始数据契约就支持多贴图，不要用123位置来区分，而是image mapping里面排」")
y = table(PAD, y, [("image_mapping 里的一行（键 = 语义的名字）", 330), ("哪张图", 230), ("照哪一列 UV", 200), ("是什么", W - 2 * PAD - 760)], [
    ["color", "图 A", "UVMap", "颜色。没有材质的面，显示直接读这一行。"],
    ["roughness（举例）", "图 B", "UVMap", "另一个语义，另一张图；和 color 写同一列 = 共用一套位置。"],
    ["tile_uv（举例）", "不写", "UVMap.001", "不带图的一行 = 只是一套坐标，材质拿自己引用的图照它铺。"],
])
y += 10
for ln in ["每一层都照名字带全部的行：命令的参数里写语义的名字（paint.stroke 的 semantic）；显示把每一行的名字、图、那一列的数都交给渲染引擎；渲染引擎的接口里没有「第几张图」。",
           "一个定义可以有任意多行、任意多列 UV；几行可以写同一列，也可以各写各的。画到哪一行由人选。第一期界面上只有 color 一行的入口。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 30
text(PAD, y, "没画的：UX（画笔是哪一种工具、左栏、仪表盘）= 绘制工单第 9 刀谈；材质（第一期不建）。生成脚本 = 同名的 .gen.py。2026-12-09 Claude Fable 5.2 画。", 12.5, GRAY)
H = int(y + 26)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "绘制子系统.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
