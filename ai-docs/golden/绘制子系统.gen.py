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
text(PAD, y, "在模型上画这一摊：谁知道什么、画画内核这个黑箱的口和里面、一张画在内存里有哪几份、画一笔动了什么、多张图怎么排。as-of 2026-12-12（绘制工单第 23 刀）。", 13, GRAY)
y += 19
text(PAD, y, "实线的框 = 程序里现在有；虚线的框 = 还没有（系统层和以下第 11 刀做完了；用户态的画笔、橡皮、吸管第 25 刀做了）。这张是《整体的代码架构》里绘制那几格虚框的展开。", 13, GRAY)
y += 28

# ---------------------------------------------------------------- 一
y = band(y, "一、谁知道什么", "上面的叫下面的；下面的不知道上面的。一笔从上往下走。")
USER = [dict(title="画笔、橡皮、吸管", where="src/user-space/tools/paint/brush.ts · 第 25 刀做了（2026-12-13）",
             body=["画笔、橡皮 = ②c；一笔 = 累加的手势：屏幕上的点交给「一笔的手感」，placer = 每个点打一条射线问「最后那一份上的落点」（ctx.surfaceHit），没打中 = 断开；抬笔在 lift 里收笔。",
                   "笔的大小：普通的笔按屏幕像素、落笔那一刻换成空间里的直径；像素笔按 texel。几支笔 = src/controller/brush-presets.ts（画画软件的出厂笔）。",
                   "前提：paint target 那一项没有画布 = 工具护栏，consent「创建画布…」开弹窗（铺的方法、密度）→ paint.add_image。吸管 = ④，取合成好的图那一点的颜色写进画笔的颜色。不拿元婴的写入口。"])]
SYS = [dict(title="绘制系统 paint.*", where="src/systems/paint/ · 第 4、11、16、23 刀做了",
            body=["管像素。定义 image_mapping、color_settings 两个 property，交给显示两份读法（第 4 刀）。两条命令（第 11 刀）：paint.add_image：开始画（建列、叫 auto_uv.unwrap_pack、建图、写 image_mapping）。paint.stroke：一笔（参数 = 笔尖在空间里的单子）。",
                  "一笔里：读 image_mapping 的那一行 → 笔尖碰到的没有 uv 的面照名字叫 auto_uv.unwrap_pack（这些 face 要位置）→ 画布长大、清新面落到的格（照这个 UV map 画的每张图都清）→ 算笔尖附近每一格吃多少 → 照名字叫 document.asset.edit_blob 把这一段交给图的 blob。",
                  "uv 变了画跟着走（第 16 刀，remap.ts）：一个函数收 before、after 两份 uv，算「目的 texel → 源坐标」的表（整数平移的面原样拷贝，别的面重采样，before 里没有 uv 的面清空），交给图的 blob 的 warp（画画内核的 warpByTable）。三条命令：paint.remap（甲 → 乙，filter 必须填，搬完 image_mapping 写乙）、paint.pack_remap（auto_uv.pack + 搬，无损，没有 filter）、paint.unwrap_pack_remap（auto_uv.unwrap_pack + 搬，filter 必须填）、paint.repack（第 29 刀：全部重排压紧 + 搬 + 画布裁到新的范围；物件设置窗口「绘制」页的「重排」叫它）。",
                  "两张 image 之间搬 texel（第 28 刀，remap.ts 的 remapTexels 多一个 from）：面从别的定义搬进这个定义之后，before、after 两份 uv 都在这个定义上，只多一句「这几张面的 texel 住在另一张 image 里」——它们落到的格先清、再从那张 image 逐字节抄进来（只许整格位移）。图层怎么配（best effort：都只有一层 = 并；多层照名字配；没配上的在目的最上面新建）= layer-pairing.ts 的纯函数，配上了而混合模式、不透明度不一样的几层交回给叫的人。还没有命令用它（第 30 刀接）。",
                  "face 到了另一个定义之后画跟过去（第 30 刀，arrive.ts 的 paint.faces_arrived；绘制系统在 API 的登记处声明它，部件引擎、selection-broadcasting 做完几何那一步照声明叫）：image 照语义的名字配，目的没有的新建（GUID 叫的人给）；每个 UV map：记 before → auto_uv.receive（政策跟着 UV map 抄过去）→ 带 from 的 remapTexels；分出来的 = 原来那个定义 paint.repack。合并、炸开、做成组件、分离成同级都走这一条。",
                  "同一步里同一张图、同一支笔的几条 paint.stroke 续成一笔（第 23 刀）：算新笔尖之前先向画的包装读这些 texel 已经攒了多少，小库从它接着算，交回去的是到现在为止的总数；结果和一条命令交整份笔尖一位不差。",
                  "一笔的手感 openStrokeFeel（第 23 刀，stroke-feel.ts；不是命令，给画笔工具）：屏幕上的输入点进，paint.stroke 的笔尖出；里面是画画内核的平滑、间距、压感、起笔收笔的渐细。",
                  "每一格归谁、最后那一份的表面这两样派生数据从命令的上下文读（derivedData）。",
                  "不知道：位置怎么来、懒不懒（auto uv）、修改器、材质、相机、画画内核。"]),
       dict(title="auto uv auto_uv.*", where="src/systems/auto-uv/ · 第 26 刀立的（2026-12-13）",
            body=["夹在绘制系统和 UV 系统中间：三家排成一条直线，上面叫下面。管一个 UV map 归不归它管、什么时候铺、照什么设置铺；尽量懒。三条命令：auto_uv.unwrap_pack（这些 face 要位置）、auto_uv.pack（不点名 = 全部重排压紧）、auto_uv.receive（第 29 刀：收下别的定义带着 uv 搬来的 face，只整数平移找空地；没有 uv 的不铺）。",
                  "定义 uv_policy 这个 property（第 10 刀立，第 15 刀从 uv_layout 改成 uv_policy，第 26 刀从 UV 系统搬来）：一个 UV map 一个条目，unwrap 一组（method = per_face / manual，texel_density）、pack 一组（margin，条目新建时明写成 1）。给了的方法和密度写进条目，没给照条目；没有条目、manual 的 UV map = 手动的，不碰。",
                  "查过了照名字叫 uv.unwrap_pack、uv.pack，参数全部明写。",
                  "不知道：像素、图、image_mapping、谁在问；face 怎么摊平、chart 怎么找空地。"]),
       dict(title="UV 系统 uv.*", where="src/systems/uv/ · 第 5、15 刀做了；第 26 刀参数全部明写",
            body=["管 UV 坐标。三个原子（第 15 刀拆的）：uv.unwrap 给点名的 face 定 chart 的形状、不找位置；uv.pack 给点名的 chart 找位置、只平移整数个 texel、没点名的钉住；uv.unwrap_pack 两样一起。uv.snap：取整到格点。",
                  "方法、texel density、margin 都是叫的人明写的参数；不读、不写任何 property。chart 是什么由给的方法定（per_face = 一张 face）。",
                  "不知道：政策、像素、图、image_mapping、谁叫它。"]),
       dict(title="显示", where="src/workpiece-view/ · src/derived-data/display-geometry/",
            body=["一份几何照 image_mapping 一行一行带上这一行的名字、贴图、每个三角形顶点的 UV 坐标（第 4 刀做了）；贴图的像素经总接线递进来的口拿，不 import 绘制系统。",
                  "渲染引擎现在只把名字是 color 的那一行画成面的颜色（没有材质），只在默认的画风和像素描边里画；没有位置的面（有角是 NaN、画布上没有面积）照白模画。"])]
DATA = [dict(title="元婴里的三样", where="数据契约 = ai-docs/20261209-paint-data-contract.md（user 12-09 看过）",
             body=["UV = mesh 的定义角上的一列：两个小数，单位像素，整数在像素的角上；NaN = 这个角没有位置；加列时已经在的角照声明的「凭空」填成 NaN（第 8 刀）。普通的一列，元婴、自由建模、修改器照声明带。（列的声明多的两处第 3 刀做）",
                   "image_mapping = 定义上的 property：语义的名字 → 哪张图、照哪一列。写着的那一列就是 UV。（第 4 刀做了）",
                   "图 = 一样东西（asset 类型 images；第 4 刀由 textures 改名，老名字在改名表里），带一个 blob；图上的 color_settings 说像素是哪种数。"], span=1.3),
        dict(title="派生数据：每一格归谁", where="src/derived-data/texel-owners/ · 第 6 刀做了",
             body=["一个定义的一列一份，读最后那一份表：每一格归哪一块多边形（一张面的一圈角在这一列上围出来的）、这一格的取样点、平面上一点在一张面上的空间位置。一块可以有几张面（mirror 的两半并成一块）。",
                   "归属按多边形认；取样点取整到 1/1024 格是定义本身（写在文件头）。只挪了点 = 补，格子不重算。", "不知道：这一列是 UV、图、像素。"]),
        dict(title="derived query：最后那一份上的落点", where="src/derived-data/final-surface-hit/ · 第 6 刀做了",
             body=["一条射线打在这个定义最后那一份的哪张面、哪一点、存着的哪张面，打中的三角形的三个角各占多少。不存东西，每问一次过一遍三角形。", "不知道：UV、相机、藏没藏。"])]
INFRA = [dict(title="画的包装", where="src/paint-blob/painting.ts · 第 11 刀接上了落层和合成",
              body=["一张画 = 元婴里的一个 blob。里面是画画内核的一份作品；内核封的每一步交给三维的撤销；存盘时编成 ORA。",
                    "新建（spec = 宽、高）和改里面（edit = 一笔的一段、画布换大小、照表搬 texel、从另一份画照表搬进来；第 32 刀：新建图层、删图层、改名和可见性和不透明度、换先后，转给内核图层树现成的写法）的词是它自己的，元婴的 create_blob / edit_blob 原样转手。从另一份画搬进来（第 28 刀）：源那份画由元婴照 edit_blob 的 read 递过来，只读、不留着；图层照叫的人交的配对表，要新建的图层和搬是内核封的同一步；它交出图层的单子（layers()），照什么规矩配不归它。交给显示的图 = 内核合成的那一份，记着变了的矩形。",
                    "开着的一笔（第 23 刀）：同一步里同一个图层、同一支笔的几段（一段落在哪个图层由叫的人点名，第 32 刀）攒着的 coverage 在它手上（画布坐标），每个 texel 留大的；合成时当一张薄层盖在图层上；这一步收口、换了笔、有搬 texel 的改法时才开内核的档口落进图层（内核封的一步）。退回记号照它自己的账退。两条命令之间内核的令牌不开着，所以一笔当中画布可以长大、可以清 texel。",
                    "内核的显卡接口由 app 壳照口递进来（浏览器里 = src/app/painting-graphics.ts，建在渲染引擎交出来的那块显卡画面上，第 14 刀；Node 里 = 内核自带的软件的那一个）。共用时交给显示的是合成好的那张图在显卡上的贴图，不读回。新程序里 import 画画内核的只有它。"]),
         dict(title="小库：铺法", where="src/utilities/uv-packing/ · 第 5 刀做了",
              body=["已经占着的多边形和要铺的多边形进，位置出：每个多边形一块，只平移整数格，互相不叠。"]),
         dict(title="小库：画布上有没有位置", where="src/utilities/place-on-canvas/ · 第 8 刀做了",
              body=["一圈角在一列 UV 上有没有位置，只有这一处读法：有角是 NaN、或者围着的面积不到门槛（十亿分之一格的平方）= 没有位置。", "问它的：UV 系统、每一格归谁、交给显示的三角形和线（替渲染引擎判好：没有位置的面整张交 NaN）。"]),
         dict(title="小库：笔尖的标准答案", where="src/utilities/tip-coverage/ · 第 7 刀做了，第 11 刀起绘制系统用",
              body=["每一格的空间位置和笔尖的单子进，每一格吃多少出。CPU 版，Node 里能跑。", "定义全程是整数（小数只做一次减法、乘 2 的整数次幂、截成整数），显卡版靠这个和它逐位一样；可以接着上一次的结果往下攒。"]),
         dict(title="渲染引擎", where="src/minccino/",
              body=["接口里的贴图（第 4 刀）：顶点的 UV 坐标（每一列一个属性）、一份几何照名字带的 imageMapping、「交出一张贴图的像素」texture()、账上「哪几张贴图要重拿」。",
                    "第 11 刀：texture() 交的像素多一个可以省的矩形 changed（只有这一块变了），手上那一张大小没变就只重传这一块。第 14 刀：引擎交出自己的显卡画面（sharedGraphics），texture() 可以交一张已经在那块画面上的贴图（TextureOnGraphics），引擎直接取样、不上传、不留第二份。"])]
for name, boxes in [("用户态", USER), ("系统层", SYS), ("数据基座", DATA), ("基础设施层", INFRA)]:
    y += layer(y, name, boxes) + 12
y += 16

# ---------------------------------------------------------------- 二
y = band(y, "二、画画内核：一个黑箱，对三维开着这些口", "正本在画画仓（WeebPaint），这里逐字节拷贝、不改。三维用它，它不知道三维。")
PORTS = [dict(title="一份作品", body=["PaintingWorkpiece、PaintingData", "一张画 = 内核的一份作品：图层树加每层的像素。画的包装用。"]),
         dict(title="宿主管撤销", body=["HostedSteps、UndoStep、StepOrderError", "内核封好的每一步不进内核自己的栈，交给三维的撤销；三维走到这一步再叫内核翻过去。画的包装用。"]),
         dict(title="写的令牌", body=["WriteToken", "改里面先开令牌，画完 commit 或者 cancel。画的包装用。"]),
         dict(title="ORA 的读写", body=["encodeDocToOra、decodeOraToPainting", "存盘、打开。和画画软件同一份编解码。画的包装用。"]),
         dict(title="档口", body=["StrokeSession、StrokeSessionDeps、PaintingView", "把宿主画好的一张薄层落进图层：混合、橡皮、选区和蒙版挡着都是内核的规矩。三维只在开着的一笔落进图层的那一下开它（第 23 刀）。"]),
         dict(title="显卡接口", body=["Gl2Port、ExternalTexture、BrowserGl2Port", "档口和合成要一个。浏览器里建在渲染引擎交出来的那块显卡画面上（第 14 刀；BrowserGl2Port.fromContext），Node 里是内核自带的软件的那一个；app 壳照口递进来（user 12-09：「白名单可以」）。"]),
         dict(title="只合成", body=["GLBoard、DocNode", "合成出交给显示的那张图，不上屏；落层也经它。"]),
         dict(none=True, title="边缘的曲线", body=["（新的线不用）", "笔尖边缘的曲线现在在小库里用整数重写了一份（暂住；欠账表）：画画仓做 multiplayer 那一轮把整数的曲线搬进内核之后，小库改成收内核的那一条。"]),
         dict(title="一笔的手感", body=["StrokeCore、resolveBrush、resolveSmooth", "平滑、间距、压感，交出笔尖的单子；和画画软件同一套。经画的包装过手，绘制系统换成 paint.stroke 的笔尖（第 23 刀）。"])]
PW = (W - 2 * PAD - GAP * (len(PORTS) - 1)) / len(PORTS)
ph = max(box_h(b, PW) for b in PORTS)
x = PAD
for b in PORTS:
    draw_box(b, x, y, PW, ph)
    out.append(f'<line x1="{x + PW / 2:.1f}" y1="{y + ph:.1f}" x2="{x + PW / 2:.1f}" y2="{y + ph + 18:.1f}" stroke="#555" stroke-width="1.5"{" stroke-dasharray=\"6 4\"" if b.get("none") else ""}/>')
    x += PW + GAP
y += ph + 18
INSIDE = [
    dict(title="图层树", body=["每一层的名字、看不看得见、不透明度、混合方式。一小份 JSON。"]),
    dict(title="每层的像素", body=["一张稀疏的表：哪一格位置 → 哪一个小块。没画过的地方没有小块，不占内存。"]),
    dict(title="小块池（CPU，像素唯一的正本）", span=1.35, body=["一块 = 256 × 256 格 × 4 字节 = 256 KB。小块一造出来就不许改；要改 = 造一块新的换上去。按引用计数活着。", "闲着的小块压缩着放；没压缩的总量有额度（出厂 384 MiB），超了先压最老的。整个程序一个池，所有的画合用。"]),
    dict(title="撤销的记录", body=["一步 = 这一步里每一格头一次被换下来的那块旧的小块。和图层指着同一批小块，不另拷像素。"]),
    dict(title="显卡上的小块（缓存）", body=["小块在显存里的另一份，合成用。丢了从 CPU 重传；只传换过的小块。"]),
    dict(title="合成机", body=["照图层树把各层的小块合成一张图，只重画变了的格。结果在显存里。"]),
    dict(title="档口", body=["画画软件里：一次手势 = 一个令牌 = 一步，薄层先只盖在显示上，落定那一下才读回碰到的范围、造新的小块。三维里：一笔当中不开令牌，薄层由画的包装递给合成机盖在显示上，落进图层的那一下才开。"]),
]
IX, IW = PAD + 16, W - 2 * PAD - 32
tot = sum(b.get("span", 1) for b in INSIDE)
unit = (IW - 12 * (len(INSIDE) - 1)) / tot
iws = [unit * b.get("span", 1) for b in INSIDE]
ih = max(box_h(b, w) for b, w in zip(INSIDE, iws))
BH = 74 + ih + 46
out.append(f'<rect x="{PAD}" y="{y}" width="{W - 2 * PAD}" height="{BH}" rx="10" fill="#263238"/>')
text(W / 2, y + 32, "画画内核  src/paint/kernel/", 19, "#fff", "bold", "middle")
text(W / 2, y + 54, "里面大概长这样（照内核各文件的头读的，粗的；三维不看里面，只走上面这几个口）", 12.5, "#cfd8dc", "normal", "middle")
x = IX
for b, w in zip(INSIDE, iws):
    draw_box(dict(b, fill="#eceff1", stroke="#90a4ae"), x, y + 68, w, ih); x += w + 12
text(W / 2, y + 68 + ih + 24, "还有：选区、浮起来的一块、笔的平滑和间距、ORA 的编解码。不用的：内核自己的撤销栈、界面、圈选区和蚂蚁线、内核的二维笔。", 12.5, "#cfd8dc", "normal", "middle")
text(W / 2, y + 68 + ih + 42, "三维碰了表外的口 = 守卫红（test/paint-kernel-surface.test.ts 两张表：老目录 src/paint/ 一张冻住；新的线一张，只有画的包装一个文件，加名字先问 user）。", 12.5, "#cfd8dc", "normal", "middle")
y += BH + 14
text(PAD, y, "实线的口 = 画的包装现在用着的（左边四个从大刀第二刀起；档口、显卡接口、只合成三个第 11 刀接上；一笔的手感第 23 刀接上）。虚线的一个 = 不用：边缘的曲线（新的线不用内核的那一条）。", 12.5, GRAY)
y += 34

# ---------------------------------------------------------------- 三
y = band(y, "三、一张画在内存里有哪几份", "拿一张 2048 × 2048、一层、画满了的画举例：一份没压缩的像素 = 16 MiB。文件里是 ORA。")
y = table(PAD, y, [("哪一份", 250), ("在哪", 250), ("是什么、有多大", 560), ("是不是重复的", W - 2 * PAD - 1060)], [
    ["① 打开时的 ORA 字节", "画的包装手里（内存）", "文件里那一份原样留着，压缩的，比像素小得多。画解开着的时候一直留着。", "是。留着是为了没改过的画存盘时原样写回、不重编。"],
    ["② 小块（正本）", "内核的小块池（内存）", "每一层只有画过的地方有小块；画满一层 16 MiB，闲着的会压缩。", "不是。像素唯一的正本。"],
    ["③ 撤销换下来的旧小块", "内核的小块池（内存）", "每一步只多出这一步改掉的那几块，不是整张。额度满了从最老的一步丢。", "不是。别处没有的旧像素。"],
    ["④ 显卡上的小块", "显存", "②的缓存，最多再一份 16 MiB；丢了能重传。", "是（缓存）。"],
    ["⑤ 合成好的那张图", "显存（内核的）", "各层合起来的一张，16 MiB。只有一层时它和②看上去一样。", "是：能从②重算。"],
    ["⑥ 交给渲染引擎的贴图", "浏览器里（第 14 刀）：没有这一份，渲染引擎直接取样⑤。Node 里照字节走（第 11 刀）：内存一份（画的包装手里），有人要字节时才读回。", "浏览器里不读回、不上传。Node 里⑤读回成字节（只读回变了的矩形）。", "浏览器里没有复制。app 壳另留一张和画布一样大的贴图传薄层用（整页一张，不是每张画一张）。"],
    ["⑦ 最近一次存盘编的 ORA 字节", "画的包装手里（内存）", "压缩的。再存一遍没改过就直接交这一份。", "是。"],
    ["⑧ 存盘那一下的拷贝", "内存，编完就放", "每一层的像素拷出来一份钉住（画满一层 16 MiB），异步编成 ORA。", "临时的。"],
])
y += 10
for ln in ["画还收着（没解开）的时候，内存里只有①；②到⑥都没有。解开 = 把 ORA 解成②：显示问到的图、开始画新建的图是解开的。④⑤ 现在每张解开的画各有一块只合成的画板（各自的显存）。",
           "老程序里给很多张画同时在的办法：只有正在画的那个物件的画醒着（占显存），别的歇着。新的线上还没接（工单第六节「显存统一记账」不在第一期）。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 34

# ---------------------------------------------------------------- 四
y = band(y, "四、画一笔的时候动了什么", "第 2–7 步第 11 刀做了、第 23 刀改成续成一笔（脚本里一个手势里叫几条 paint.stroke 走的就是这条路）；第 1 步和抬笔是画笔工具的事（第 25 刀做了），它用的口（累加的手势、一笔的手感）第 23 刀做了。")
y = table(PAD, y, [("第几步", 70), ("谁", 190), ("做了什么", 760), ("动了上面哪一份", W - 2 * PAD - 1020)], [
    ["1", "画笔工具（用户态）", "笔挪一下：屏幕上的点交给一笔的手感，拿回两截笔尖。累加的手势的一帧（工具的底座）：退回上一帧立的记号（上一帧的尾巴退掉）→ 新定型的笔尖叫一条 paint.stroke、留下 → 立记号 → 还会变的尾巴再叫一条。", "都不动"],
    ["2", "绘制系统", "读 image_mapping 的那一行。笔尖碰到的面里有没有位置的 → 回到存着的面 → 叫 auto uv（它查 uv_policy、叫 UV 系统铺），UV 列多写几格（几何的表，进撤销）。这一列占着的范围比画布大 = 画布长大；新面落到的格清成空白。", "画布长大、清格 = ②③ 动（和落层同一条路）"],
    ["3", "绘制系统 + 小库（笔尖的标准答案）", "读「每一格归谁」；只取笔尖附近的格（每颗笔尖 × 它碰到的三角形在画布上围出的方框）；向画的包装读这些格在开着的一笔里已经攒了多少，小库从它接着算新笔尖 = 到现在为止的总数。", "临时的：笔尖附近的格"],
    ["4", "元婴", "document.asset.edit_blob：吃到的格照 256 格见方的块分开，每一块的 coverage 和它的矩形原样交给这张图的 blob（一笔的一段）。手势记命令时把参数抄一份。", "多一份 coverage 的拷贝（落定后跟着这一步留在历史里）"],
    ["5", "画的包装", "这一段并进开着的一笔（每个 texel 留大的），记一笔账（退回记号用）。合成时把开着的一笔当一张薄层递给内核，盖在当前那一层上；图层没被写。只把新碰到的那一块传上显卡。", "⑤ 变（只重画碰到的格）；②③ 不动"],
    ["6", "画的包装 → 内核的档口", "这一步收口（抬笔落定）、换了笔、有搬 texel 的改法时：开令牌，开着的一笔照混合方式、橡皮落进当前那一层，只读回它的矩形；矩形盖到的小块各造一块新的换上去，旧的进这一步的撤销记录。封成一步，交给三维的撤销。", "② 换掉几块；③ 多出几块旧的；④ 重传这几块"],
    ["7", "显示", "知道这张图变了，重拿贴图交给渲染引擎：画的包装只读回变了的矩形，渲染引擎只重传那一块。", "⑥ 只重写变了的矩形（撤销、重做、画布长大 = 整张）"],
    ["抬笔", "工具的底座", "一笔的手感收尾，剩下的笔尖叫最后一条 paint.stroke；落定：这一笔在历史里是一步（第 6 步在这里发生）。Esc = 整个手势取消：开着的一笔丢掉，图层没被写过。撤销 = 第 6 步的小块换回去、UV 列写回去。", "①⑦ 不动；存盘时这张画才整张重编"],
])
y += 10
for ln in ["一笔下来的花费（第 23 刀）：每一帧只算新来的笔尖和尾巴那几颗 × 它们附近的格；定了型的那一段不重算、不重传。尾巴每一帧退掉重画（平滑和收笔渐细还会改它）。一笔当中笔碰到没有 uv 的 face：UV 系统铺、画布长大、新面落到的格清成空白（只有清的 warp），开着的一笔接着画（它攒的 coverage 照画布坐标记，uv.pack 把没点名的 chart 钉住，所以坐标不变）。",
           "矩形（range）：内核的档口只读回薄层的矩形；画的包装记着「上一次交给显示之后画面上变了的矩形」，显示照它只重拿那一块（第 11 刀）。撤销、重做翻的那一步碰了哪一块画的包装没有记，照整张重拿。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 34

# ---------------------------------------------------------------- 三
y = band(y, "五、每件事的花费跟什么涨", "照现在的程序读的；「花费跟什么涨」是读代码的判断，没量。")
y = table(PAD, y, [("什么时候", 200), ("做了什么", 640), ("花费跟什么涨", 330), ("现在有没有", W - 2 * PAD - 1170)], [
    ["画一笔（落一张薄层）", "内核只改这张薄层盖到的小块，封成一步。", "笔碰到的小块的个数", "有（第 11 刀：paint.stroke → document.asset.edit_blob → 画的包装）"],
    ["撤销的记录", "记的是这一步换下来的小块，不是整张图。额度照小块压缩之后的字节算。", "这一步碰过的小块", "有"],
    ["撤销、重做、手势里退回记号", "内核把那一步翻过去：小块换回来。", "那一步碰过的小块", "有"],
    ["存盘", "没动过内容的画 = 手上留着的那份字节原样交出去，不重编。动过的 = 这一张画整张编成 ORA：同步的那一下把每层的像素拷出来钉住，编是异步的。", "动过的那一张画的大小 × 图层数（别的画不重编）", "有"],
    ["报「哪里变了」", "只分两块：画面、选区。不说是画面上的哪一块。", "—", "有；所以读的人（显示）只知道这张图变了"],
    ["交给显示", "内核合成出一张图；浏览器里渲染引擎直接取样这一张（共用显卡画面），Node 里读回变了的矩形。", "浏览器里只有合成那一下（内核只重合成变了的块）；Node 里随变了的矩形的大小", "有（第 14 刀：共用显卡画面；第 11 刀：照字节走，留给 Node）"],
    ["手势里的预览", "每挪一下：退回记号、带着整份笔尖的单子重叫 paint.stroke。", "到这一刻为止整条笔的长度（一笔下来跟颗数的平方涨）；「接着上一下往下算」小库已经有这个口（第 7 刀），怎么接进手势 = 第 18 刀", "有（第 23 刀续成一笔、第 25 刀画笔工具：每一帧只追加新定型的笔尖）"],
    ["薄层当命令的参数", "薄层是 document.asset.edit_blob 的参数（一块最多 256 格见方，JSON 的一串数）；手势记命令的时候把参数抄一份。", "吃到的格数", "有（第 11 刀）"],
])
y += 34

# ---------------------------------------------------------------- 六
y = band(y, "六、多张图：在 image_mapping 里一行一行排，照名字认，不照第几个", "user 12-09：「需要一开始数据契约就支持多贴图，不要用123位置来区分，而是image mapping里面排」")
y = table(PAD, y, [("image_mapping 里的一行（键 = 语义的名字）", 330), ("哪张图", 230), ("照哪一列 UV", 200), ("是什么", W - 2 * PAD - 760)], [
    ["color", "图 A", "UVMap", "颜色。没有材质的面，显示直接读这一行。"],
    ["roughness（举例）", "图 B", "UVMap", "另一个语义，另一张图；和 color 写同一列 = 共用一套位置。"],
    ["tile_uv（举例）", "不写", "UVMap.001", "不带图的一行 = 只是一套坐标，材质拿自己引用的图照它铺。"],
])
y += 10
for ln in ["每一层都照名字带全部的行：命令的参数里写语义的名字（paint.stroke 的 semantic）；显示把每一行的名字、贴图、UV 坐标都交给渲染引擎；渲染引擎的接口里没有「第几张图」。",
           "一个定义可以有任意多行、任意多列 UV；几行可以写同一列，也可以各写各的。画到哪一行由人选。第一期界面上只有 color 一行的入口。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 30
text(PAD, y, "没画的：UX（画笔是哪一种工具、左栏、仪表盘）= 绘制工单第 17 刀谈；材质（第一期不建）。生成脚本 = 同名的 .gen.py。2026-12-09 Claude Fable 5.2 画。", 12.5, GRAY)
H = int(y + 26)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "绘制子系统.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
