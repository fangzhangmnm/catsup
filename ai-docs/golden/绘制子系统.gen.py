# 生成 ai-docs/golden/绘制子系统.svg —— 绘制这一摊：谁知道什么、画画内核这个黑箱对三维开着哪些口、一张图的像素怎么更新、多张图怎么排。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-09 by Claude Fable 5.2（user 12-09：「要不golden里面加一个svg说绘制子系统，然后现在可能就是weebpaint一个大黑箱看有多少接口」）。
# 2026-12-16 重画 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 9 刀；user：「随意，这个我还没开始pin」）：照返工之后的样子——多一层系统的底座，一笔、撤销、内存、花费几节重写。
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
    """折行：标点不放行首，英文词不从中间断（一个词比一行还长才断）。"""
    import re
    limit = width_px / size
    wid = lambda t: sum(0.56 if ord(c) < 128 else 1.0 for c in t)
    toks = re.findall(r"[!-~]+|.", s)
    units = []
    for t in toks:
        if units and t[0] in "，。；：、！？）」』】…": units[-1] += t
        else: units.append(t)
    lines, cur = [], ""
    for u in units:
        if cur and wid(cur) + wid(u) > limit: lines.append(cur); cur = ""
        while wid(u) > limit:
            k = len(u)
            while wid(u[:k]) > limit: k -= 1
            lines.append(u[:k]); u = u[k:]
        if cur or u != " ": cur += u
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
text(PAD, y, "在模型上画这一摊：谁知道什么、画画内核这个黑箱的口和里面、一张画在内存里有哪几份、画一笔动了什么、多张图怎么排。as-of 2026-12-17（绘制返工工单第 30 刀）。", 13, GRAY)
y += 19
text(PAD, y, "这张是《整体的代码架构》里绘制那几格的展开。画画那一半也是一个无头骑士（真相加系统），三维里放的是它的一份拷贝；拷贝的文件夹和几处标题还叫「画画内核」。", 13, GRAY)
y += 28

# ---------------------------------------------------------------- 一
y = band(y, "一、谁知道什么", "上面的叫下面的；下面的不知道上面的。一笔从上往下走。")
USER = [dict(title="画笔、橡皮、吸管", where="src/user-space/tools/paint/brush.ts · 第 25 刀做了（2026-12-13）",
             body=["画笔、橡皮 = ②c。屏幕上的点交给「一笔的手感」，placer = 每个点打一条射线问「最后那一份上的落点」（ctx.surfaceHit），没打中 = 断开。每一帧交一条 paint.stroke（写明还没完），不退回子步；抬笔、回车交收尾的一条；Esc = 整步取消。手势写了 leavesOpen = 「开着一样要收尾的」，底座在落定之前叫它收。",
                   "笔的大小：普通的笔按屏幕像素、落笔那一刻换成空间里的直径；像素笔按 texel：1 格的只写落点取到的那一格，大的照落点那里一个 texel 实际多长算空间里的球。几支笔 = src/controller/brush-presets.ts（画画软件的出厂笔）。",
                   "前提：paint target 那一项没有画布 = 工具护栏，consent「创建画布…」开弹窗（铺的方法、密度）→ paint.add_image。吸管 = ④，从左栏点或者按键进，取完退回原来那把，取合成好的图那一点的颜色写进画笔的颜色。不拿元婴的写入口。"]),
        dict(title="油漆桶", where="src/user-space/tools/paint/bucket.ts", body=["点一下：从点中的那个 texel 往外，颜色连着的一片（跨 UV 接缝，停在线、棱、标了的接缝）填成一个颜色或者清空。这里只把点中的那一点换成一张面和一个 texel，一片是什么归绘制系统的 paint.flood_fill。点一下就落定，不算一笔；选项（容隙、自动扩张、停在哪）用马后炮改。"], span=0.4),
        dict(title="替第一笔备好", where="src/user-space/interaction/periphery/paint-ahead.ts", body=["进绘制模式、换 paint target 时对绘制系统说一声「接下来在这个定义上、照这一列 UV 画这张图」（prepareToPaint，不是命令）。开什么、开多大它不知道。"], span=0.5)]
SYS = [dict(title="绘制系统 paint.*", where="src/systems/paint/",
            body=["管像素。定义 image_mapping、color_settings 两个 property，交给显示两份读法。命令都不带状态；画一笔只经系统的底座。",
                  "开始画 paint.add_image：建 UV 列、叫 auto uv 铺、建图、写 image_mapping。",
                  "一笔 paint.stroke：一条就是完整的一笔；笔尖分几条给 = 前面每条写 unfinished，可以带还会变的尾巴，最后一条不写。两种发法落进图层的结果逐字节一样。没收笔就落定 = 整步取消。",
                  "油漆桶 paint.flood_fill：从一个 texel 出发，颜色连着的一片填成一个颜色或者清空。漫延和容隙是画画的（经画的底座的 flood），从一格另外挨着谁、停在哪 = flood-pieces.ts；照参考层判颜色，没设 = 照要填的那一层；漫延到没有 uv 的面先铺。填 = 叫画画的照区号图填，不经一笔和伪图层。",
                  "填一批面 paint.fill：点了名的面的 texel 填成一个颜色或者清空；界面上现在没有地方叫它，留给把颜色从面搬到图上那一刀。",
                  "uv 变了画跟着走（remap.ts）：搬 texel 只有一个函数，收 before、after 两份 uv，交「每格属哪个区」的图加每个区一行怎么搬，给画的底座。只过点了名的那几块的外框。命令 paint.remap、paint.pack_remap、paint.unwrap_pack_remap、paint.repack。",
                  "face 到了另一个定义画跟过去：paint.faces_arrived，统筹的系统照 API 登记处的声明叫。",
                  "图层和颜色：加、删、改、换先后一个图层，背景，调色四条，按颜色拆。",
                  "一笔的手感 openStrokeFeel（不是命令）：屏幕上的输入点进，paint.stroke 的笔尖出；里面是画画的平滑、间距、压感、渐细。",
                  "不知道：位置怎么来、懒不懒（auto uv）、修改器（只认识 derived attributes 交的东西，有守卫）、材质、相机、画画那一半。"]),
       dict(title="auto uv auto_uv.*", where="src/systems/auto-uv/ · 第 26 刀立的（2026-12-13）",
            body=["夹在绘制系统和 UV 系统中间：三家排成一条直线，上面叫下面。管一个 UV map 归不归它管、什么时候铺、照什么设置铺；尽量懒。四条命令：auto_uv.delete_uvs（点了名的 face 删掉 uv，归它管才删；face 不动；返工第 10 刀）、auto_uv.unwrap_pack（这些 face 要位置）、auto_uv.pack（不点名 = 全部重排压紧）、auto_uv.receive（第 29 刀：收下别的定义带着 uv 搬来的 face，只整数平移找空地；没有 uv 的不铺）。",
                  "定义 uv_policy 这个 property（第 10 刀立，第 15 刀从 uv_layout 改成 uv_policy，第 26 刀从 UV 系统搬来）：一个 UV map 一个条目，unwrap 一组（method = per_face / manual，texel_density）、pack 一组（margin，条目新建时明写成 1）。给了的方法和密度写进条目，没给照条目；没有条目、manual 的 UV map = 手动的，不碰。",
                  "查过了照名字叫 uv.unwrap_pack、uv.pack、uv.delete_uvs，参数全部明写。",
                  "不知道：像素、图、image_mapping、谁在问；face 怎么摊平、chart 怎么找空地。"]),
       dict(title="UV 系统 uv.*", where="src/systems/uv/ · 第 5、15 刀做了；第 26 刀参数全部明写",
            body=["管 UV 坐标。三个原子（第 15 刀拆的）：uv.unwrap 给点名的 face 定 chart 的形状、不找位置；uv.pack 给点名的 chart 找位置、只平移整数个 texel、没点名的钉住；uv.unwrap_pack 两样一起。uv.snap：取整到格点。uv.delete_uvs：点了名的 face 删掉 uv（写成 NaN），face 不动。",
                  "方法、texel density、margin 都是叫的人明写的参数；不读、不写任何 property。chart 是什么由给的方法定（per_face = 一张 face）。",
                  "不知道：政策、像素、图、image_mapping、谁叫它。"]),
       dict(title="显示", where="src/workpiece-view/ · src/derived-data/display-geometry/",
            body=["一份几何照 image_mapping 一行一行带上这一行的名字、贴图、每个三角形顶点的 UV 坐标（第 4 刀做了）；贴图的像素经总接线递进来的口拿，不 import 绘制系统。",
                  "渲染引擎现在只把名字是 color 的那一行画成面的颜色（没有材质），只在默认的画风和像素描边里画；没有位置的面（有角是 NaN、画布上没有面积）照白模画。", "一笔当中要不要重画：听发布的第二栏（看得见、但不是真相的变了）。不认识「一笔」。"])]
BASE = [dict(title="画的底座", where="src/paint-blob/painting.ts（以前叫画的包装）", span=1.3,
             body=["一张画的唯一写手。一张画 = 元婴里的一个 blob；里面是画画的一份作品，存盘时编成 ORA。三维里只有它和画画那一半打交道。",
                   "怎么新建、怎么改里面的词是它自己的，元婴原样转手：换大小、落伪图层、照区号图搬 texel（也可以从另一份画搬）、照区号图填色或者清空、图层的几种改法、背景、调色、按颜色拆。大块的数走并行的 buffers（类型化数组）。",
                   "撤销不记账：立子步、退回子步、落定、对调、变了什么都由画画的子步模块 HostedSubsteps 答。",
                   "一张画只拿画画的一个装配根 WeebPaintBackend：改法都叫它的方法，或者叫画画的插件、递装配根。写令牌由它开、由它关，画的底座不开（守卫）。"]),
        dict(title="伪图层", where="src/paint-blob/pseudo-layer.ts",
             body=["一个图层上这一刻盖着哪张图。画的底座拿着全部的格，合成时盖上去。", "两个动作：换一张图、清空。图可以交像素，也可以交一张已经在显卡上的贴图（不上传）。", "不是真相：不进文件、不进撤销、不算画变了。", "不知道：这张图怎么算出来的、网格、一步。"]),
        dict(title="一笔", where="src/systems/paint/base/open-stroke.ts",
             body=["还没有提交的真相 = 笔尖的单子；它向开着的一步登记，是参与者：跟着退回子步，没收尾不许落定。", "手上的笔迹缓冲是缓存：单子变短了、表面动过、缓冲说不在了 = 扔掉、照单子从头重算，只有这一条路。", "记着这一笔自己铺过哪些面（行号）；收笔时最后没画到的那几张，UV 交给 auto uv 删。一笔当中面增删过 = 行号作不得数，不删、说一句。", "不知道：缓冲在 CPU 上还是显卡上、画画那一半。"]),
        dict(title="笔迹缓冲：一份合同，两份实现", where="src/systems/paint/base/stroke-coverage.ts · stroke-coverage-graphics.ts", span=1.2,
             body=["一笔之内每个 texel 攒到现在的量。一张面够得着、又在笔里面的格就画，几张面够得着同一格取大的；不问「每一格归谁」。",
                   "显卡的一份：圆笔（画笔、橡皮）。手上两张和画布一样大的图：缓冲（R16F）和上了色的伪图层（RGBA8）。画布长大 = 在显卡上照搬，不重画。",
                   "CPU 的一份：像素笔，和 Node.js 里的全部。算法 = 小库「笔尖的标准答案」。",
                   "两份对得上的容差登记在「正确性和精度」那一页第五节第 12、13 行，tentative。改笔尖怎么吃 texel = 两份都改，手动跑一次对照。"])]
DATA = [dict(title="元婴里的三样", where="数据契约 = ai-docs/20261209-paint-data-contract.md（user 12-09 看过）",
             body=["UV = mesh 的定义角上的一列：两个小数，单位像素，整数在像素的角上；NaN = 这个角没有位置；加列时已经在的角照声明的「凭空」填成 NaN（第 8 刀）。普通的一列，元婴、自由建模、修改器照声明带。（列的声明多的两处第 3 刀做）",
                   "image_mapping = 定义上的 property：语义的名字 → 哪张图、照哪一列。写着的那一列就是 UV。（第 4 刀做了）",
                   "图 = 一样东西（asset 类型 images；第 4 刀由 textures 改名，老名字在改名表里），带一个 blob；图上的 color_settings 说像素是哪种数。"], span=1.3),
        dict(title="派生数据：每一格归谁", where="src/derived-data/texel-owners/",
             body=["一个定义的一列一份，读最后那一份表：每一格归哪一块（一块 = 回到同一张存着的面的全部小面：细分、mirror 出来的都在里面）、这一格的取样点（一块一个）、平面上一点在一张面上的空间位置。",
                   "归属按块认；够得着一格 = 和这一格重叠的面积大于零，没有容差的数（texel 的映射第 2 刀），取样点不取整。UV 变了、挪了点 = 补：只重算变了的那几块的外框里的格（绘制返工工单第 12 刀）；长了面 = 从头算。", "现在只给不能交换的写用：搬 texel（铺新面时清格也是它）、油漆桶；开始画问一次占多大。笔不问它。", "头一次问才从头算（4K 上约半秒），所以进绘制模式时先问一次；这一句是替财政部暂放在绘制系统里的。", "不知道：这一列是 UV、图、像素。"]),
        dict(title="derived query：最后那一份上的落点", where="src/derived-data/final-surface-hit/ · 第 6 刀做了",
             body=["一条射线打在这个定义最后那一份的哪张面、哪一点、存着的哪张面，打中的三角形的三个角各占多少。不存东西，每问一次过一遍三角形。", "不知道：UV、相机、藏没藏。"])]
INFRA = [dict(title="小库：铺法", where="src/utilities/uv-packing/ · 第 5 刀做了",
              body=["已经占着的多边形和要铺的多边形进，位置出：每个多边形一块，只平移整数格，互相不叠。"]),
         dict(title="小库：画布上有没有位置", where="src/utilities/place-on-canvas/ · 第 8 刀做了",
              body=["一圈角在一列 UV 上有没有位置，只有这一处读法：有角是 NaN、或者围着的面积不到门槛（十亿分之一格的平方）= 没有位置。", "问它的：UV 系统、每一格归谁、交给显示的三角形和线（替渲染引擎判好：没有位置的面整张交 NaN）。"]),
         dict(title="小库：三角形占着哪些 texel", where="src/utilities/texel-range/ · texel 的映射第 1 刀做了",
              body=["一个三角形占着的 texel 的范围（照 64 位小数算），和里面一点取哪个 texel（floor 之后夹在范围里），只有这一处算法，没有容差的数。", "问它的：交给显示的三角形和线（四个整数随几何交给渲染引擎，引擎不自己算范围）、绘制系统（像素笔、吸管）。"]),
         dict(title="小库：笔尖的标准答案", where="src/utilities/tip-coverage/",
              body=["一格的一个空间位置和一颗笔尖进，这一格吃多少出；再一条 = 一笔之内怎么攒（max、over）。不收一批格的单子。笔迹缓冲 CPU 的那一份用它，Node.js 里能跑。", "定义全程是整数，所以在哪台机器上都逐位一样；从哪一颗笔尖断开、分几次攒都一样。显卡的那一份不和它逐位一样，照登记的容差对。"]),
         dict(title="渲染引擎", where="src/minccino/",
              body=["接口里的贴图（第 4 刀）：顶点的 UV 坐标（每一列一个属性）、一份几何照名字带的 imageMapping、「交出一张贴图的像素」texture()、账上「哪几张贴图要重拿」。",
                    "第 11 刀：texture() 交的像素多一个可以省的矩形 changed（只有这一块变了），手上那一张大小没变就只重传这一块。第 14 刀：texture() 可以交一张已经在共用画面上的贴图（TextureOnGraphics），引擎直接取样、不上传、不留第二份。",
                    "显卡画面从这里来：sharedGraphics() 交 { gl, generation() }（第几次活过来的；正丢着 = null），总接线递给画的底座和笔迹缓冲。画面丢没丢只有引擎听。在显卡上算的知识住各自的系统，app 壳里没有 shader（守卫）。"])]
for name, boxes in [("用户态", USER), ("系统层", SYS), ("系统的底座（带状态）", BASE), ("数据基座", DATA), ("基础设施层", INFRA)]:
    y += layer(y, name, boxes) + 12
y += 16

# ---------------------------------------------------------------- 二
y = band(y, "二、画画那一半（画画内核）：一个黑箱", "三维向它要哪些功能 = 《画画内核的口子》那一张。正本在画画仓的常驻分支 catsup-version，这里逐字节拷贝、不改；画画的 main 有新的 = 先并进那条分支再拉。")
INSIDE = [
    dict(title="图层树", body=["每一层的名字、看不看得见、不透明度、混合方式。一小份 JSON。"]),
    dict(title="每层的像素", body=["一张稀疏的表：哪一格位置 → 哪一个小块。没画过的地方没有小块，不占内存。"]),
    dict(title="小块池（CPU，像素唯一的正本）", span=1.35, body=["一块 = 256 × 256 格 × 4 字节 = 256 KB。小块一造出来就不许改；要改 = 造一块新的换上去。按引用计数活着。", "整个程序一个池，所有的画合用。没压的上限在三维里是 128 MB，超了当场压最老的；手停着、到后台时也压（什么时候压 = app 壳 painting-tile-compaction.ts，以后归财政部）。"]),
    dict(title="撤销的记录", body=["一步 = 这一步里每一格头一次被换下来的那块旧的小块。和图层指着同一批小块，不另拷像素。", "三维里步交给宿主：子步的模块 HostedSubsteps 答退到哪个子步，落定时同一个小块只留最早的那一块。"]),
    dict(title="显卡上的小块（缓存）", body=["小块在显存里的另一份，合成用。丢了从 CPU 重传；只传换过的小块。"]),
    dict(title="合成机", body=["照图层树把各层的小块合成一张图，只重画变了的格。结果在显存里。"]),
    dict(title="档口", body=["把一张伪图层落进图层：混合、橡皮都是画画的规矩，一次 = 一个令牌 = 一步。三维里一笔当中不开它，抬笔落层的那一下才开、当场关。"]),
]
IX, IW = PAD + 16, W - 2 * PAD - 32
tot = sum(b.get("span", 1) for b in INSIDE)
unit = (IW - 12 * (len(INSIDE) - 1)) / tot
iws = [unit * b.get("span", 1) for b in INSIDE]
ih = max(box_h(b, w) for b, w in zip(INSIDE, iws))
BH = 74 + ih + 46
out.append(f'<rect x="{PAD}" y="{y}" width="{W - 2 * PAD}" height="{BH}" rx="10" fill="#263238"/>')
text(W / 2, y + 32, "画画内核  src/paint/kernel/", 19, "#fff", "bold", "middle")
text(W / 2, y + 54, "里面大概长这样（照内核各文件的头读的，粗的；三维不看里面，只走《画画内核的口子》里那几个口）", 12.5, "#cfd8dc", "normal", "middle")
x = IX
for b, w in zip(INSIDE, iws):
    draw_box(dict(b, fill="#eceff1", stroke="#90a4ae"), x, y + 68, w, ih); x += w + 12
text(W / 2, y + 68 + ih + 24, "还有：选区、浮起来的一块、笔的平滑和间距、ORA 的编解码。不用的：它自己的撤销栈、界面、圈选区和蚂蚁线、内核的二维笔。", 12.5, "#cfd8dc", "normal", "middle")
text(W / 2, y + 68 + ih + 42, "三维碰了表外的口 = 守卫红（test/paint-kernel-surface.test.ts 两张表：老目录 src/paint/ 一张冻住；新的线一张，只有画的底座一个文件，加名字先问 user）。", 12.5, "#cfd8dc", "normal", "middle")
y += BH + 14
y += 34

# ---------------------------------------------------------------- 三
y = band(y, "三、一张画在内存里有哪几份", "拿一张 2048 × 2048、一层、画满了的画举例：一份没压缩的像素 = 16 MiB。文件里是 ORA。")
y = table(PAD, y, [("哪一份", 250), ("在哪", 250), ("是什么、有多大", 560), ("是不是重复的", W - 2 * PAD - 1060)], [
    ["① 打开时的 ORA 字节", "画的底座手里（内存）", "文件里那一份原样留着，压缩的，比像素小得多。画解开着的时候一直留着。", "是。留着是为了没改过的画存盘时原样写回、不重编。"],
    ["② 小块（正本）", "内核的小块池（内存）", "每一层只有画过的地方有小块；画满一层 16 MiB，闲着的会压缩。", "不是。像素唯一的正本。"],
    ["③ 撤销换下来的旧小块", "内核的小块池（内存）", "每一步只多出这一步改掉的那几块，不是整张；落定时同一个小块只留最早的一块。额度满了从最老的一步丢（额度只在落定、撤销、重做的那一刻问大小，之后压缩省下来的它看不到）。", "不是。别处没有的旧像素。"],
    ["④ 显卡上的小块", "显存", "②的缓存，最多再一份 16 MiB；丢了能重传。", "是（缓存）。"],
    ["⑤ 合成好的那张图", "显存（内核的）", "各层合起来的一张，16 MiB。只有一层时它和②看上去一样。", "是：能从②重算。"],
    ["⑥ 交给渲染引擎的贴图", "浏览器里（第 14 刀）：没有这一份，渲染引擎直接取样⑤。Node 里照字节走（第 11 刀）：内存一份（画的底座手里），有人要字节时才读回。", "浏览器里不读回、不上传。Node 里⑤读回成字节（只读回变了的矩形）。", "浏览器里没有复制。"],
    ["⑦ 最近一次存盘编的 ORA 字节", "画的底座手里（内存）", "压缩的。再存一遍没改过就直接交这一份。", "是。"],
    ["⑧ 存盘那一下的拷贝", "内存，编完就放", "拿住这一刻的小块，不拷像素；一层一层编，没动过的图层用上次编好的 PNG。合成图在编的那一下现合成。", "临时的。"],
    ["⑨ 圆笔的一对图：笔迹缓冲、伪图层", "显存（笔迹缓冲手里）", "和画布一样大：4K 上 32 + 64 = 96 MB。整页一对，进绘制模式时开好，收了笔留给下一笔，退出绘制模式也不放（什么时候放归财政部，没做）。", "不是真相；抬笔之前的一笔在这里。"],
    ["⑩ 传伪图层用的一张图", "显存（画的底座手里）", "像素笔的伪图层从 CPU 传上去用：和画布一样大，4K 上 64 MB，留着一张。", "临时的。"],
    ["⑪ 每一格归谁", "内存（派生数据）", "一个定义的一列一份，块数装得下时一格 2 字节：4K 上 32 MB（装不下 = 4 字节）。进绘制模式时，有没位置的面才先算。", "扔了能重算。"],
])
y += 10
for ln in ["画还收着（没解开）的时候，内存里只有①；②到⑥都没有。解开 = 把 ORA 解成②：显示问到的图、开始画新建的图是解开的。④⑤ 现在每张解开的画各有一套（住它的装配根里，各自的显存）。",
           "老程序里给很多张画同时在的办法：只有正在画的那个物件的画醒着（占显存），别的歇着。新的线上还没接（工单第六节「显存统一记账」不在第一期）。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 34

# ---------------------------------------------------------------- 四
y = band(y, "四、画一笔的时候动了什么", "画的时候不写像素的真相；抬笔才写一次。")
y = table(PAD, y, [("第几步", 70), ("谁", 190), ("做了什么", 760), ("动了上面哪一份", W - 2 * PAD - 1020)], [
    ["进来", "交互外围 → 绘制系统", "进绘制模式、换 paint target：开好圆笔的一对图；模型上有没位置的面 = 先算好每一格归谁。", "⑨⑪"],
    ["1", "画笔工具（用户态）", "每一帧把屏幕上的点交给一笔的手感，拿回两截笔尖：新定型的、还会变的尾巴。交一条 paint.stroke，写明还没完。不退回上一帧。", "都不动"],
    ["2", "绘制系统", "笔尖（连尾巴）碰到的面里有没有位置的 → 叫 auto uv 铺，UV 列多写几格（几何的表，进撤销）。占着的范围比画布大 = 画布长大；新面落到的格清成空白。", "只在碰到新面时：②③⑪ 动，⑨ 换一对大的、在显卡上照搬"],
    ["3", "一笔", "新定型的笔尖接在单子后面；缓冲还作数就接着攒，不作数就照单子从头重算。", "笔尖的单子（每颗几十字节）"],
    ["4", "笔迹缓冲", "圆笔在显卡上：碰到的三角形一个个画进去，够得着的格就画，靠 blend 攒；尾巴只盖在伪图层上，不攒进去。像素笔在 CPU 上算同一件事。", "⑨（像素笔：内存里的小块，再经 ⑩）"],
    ["5", "伪图层 → 画画的合成", "这个图层的那一格换成新的图；参与者报「看得见的变了」，显示重拿合成好的那一张。图层没被写。", "⑤ 变了的格；②③ 不动"],
    ["抬笔", "画笔工具 → 绘制系统", "底座在落定之前叫收尾的一条：剩下的笔尖，不写「还没完」。伪图层落进图层 = 一条 edit_blob，画画封成一步，交给这一步的子步。这一笔铺过、最后没画到的面，UV 交给 auto uv 删。", "② 换掉几块；③ 多出几块旧的"],
    ["落定", "元婴", "问参与者收了没有；没收 = 整步取消，并且说出来。各样内容合并自己的子步，交撤销记录。", "③ 每个小块只留最早的一块"],
    ["Esc、撤销", "元婴", "Esc = 整步取消：伪图层清空，铺过的 UV 退回去，图层没被写过。撤销 = 小块换回去、UV 列写回去。", "②③④⑤"],
])
y += 10
for ln in ["要退回去、画面丢了、别人动过网格：都是同一条路，照笔尖的单子从头重算一次。所以一笔手上只要留单子和一对图，不随画多久涨（单子除外，每颗几十字节）。",
           "同一步里可以同时开着几笔：两张图、两个图层各是一个参与者，互不相干。"]:
    for l2 in wrap(ln, W - 2 * PAD, 12.5):
        y += 18; text(PAD, y, l2, 12.5, "#333")
y += 34

# ---------------------------------------------------------------- 三
y = band(y, "五、每件事的花费跟什么涨", "读代码的判断；量过的数在绘制返工工单第六、十七、二十七、二十八节。")
y = table(PAD, y, [("什么时候", 200), ("做了什么", 640), ("花费跟什么涨", 330), ("现在有没有", W - 2 * PAD - 1170)], [
    ["画一笔，一帧", "圆笔在显卡上攒新来的笔尖和尾巴；像素笔在 CPU 上。", "新来的笔尖 × 碰到的三角形；不随已经画了多长涨", "有"],
    ["抬笔，落层", "伪图层落进图层：只改它盖到的小块，封成一步。", "笔碰到的小块的个数。大画布上大笔的下一个卡点", "有"],
    ["碰到没有位置的面", "铺 UV、清格、补每一格归谁。", "新铺的那几张面的外框；画布要长大时另加画布的面积", "有"],
    ["搬 texel（重排、重新展开）", "照区号图搬：目的、源各一张「每格属哪个区」的图，加每个区一行怎么搬；没有像素的小块跳过。", "点了名的面的外框的面积", "有"],
    ["撤销的记录", "记的是这一步换下来的小块，不是整张图。额度照小块压缩之后的字节算。", "这一步碰过的小块", "有"],
    ["撤销、重做、退回子步", "画画把那几步翻过去：小块换回来。", "那一步碰过的小块", "有"],
    ["存盘", "没动过内容的画 = 手上留着的那份字节原样交出去，不重编。动过的 = 重编成 ORA：只编动过的图层，编是异步的。", "动过的图层的大小，加一张合成图", "有"],
    ["报「哪里变了」", "真相那一栏只说画面变了，不分哪一块。一笔当中另走第二栏，报画布上的哪一块。", "—", "有"],
    ["交给显示", "内核合成出一张图；浏览器里渲染引擎直接取样这一张（共用显卡画面），Node 里读回变了的矩形。", "浏览器里只有合成那一下（内核只重合成变了的块）；Node 里随变了的矩形的大小", "有（第 14 刀：共用显卡画面；第 11 刀：照字节走，留给 Node）"],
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
text(PAD, y, "没画的：材质（第一期不建）；笔的手感里面。生成脚本 = 同名的 .gen.py。2026-12-09 Claude Fable 5.2 画，2026-12-16 Claude Opus 5.5 照绘制返工重画。", 12.5, GRAY)
H = int(y + 26)

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "绘制子系统.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
