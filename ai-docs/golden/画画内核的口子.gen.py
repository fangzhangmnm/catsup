# 生成 ai-docs/golden/画画内核的口子.svg —— 画画内核当一个黑盒：三维向它要哪些功能，每样交进去什么、拿回来什么、现在接没接。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Opus 5.5（user 12-15：「我们专门golden里面放一个svg就是画画内核的口子，写的就是画画是一个黑盒，我们向她要什么功能。反正就是写好接口」）。
# 内核里面长什么样、谁叫谁 = 《绘制子系统》。机器查的名单 = test/paint-kernel-surface.test.ts 的 NEW_LINE；两边对不上时信那个测试，再改这张图。
# 2026-12-16 照绘制返工之后的样子改 by Claude Opus 5.5（绘制返工工单第 9 刀）：撤销走子步，落层收伪图层，批了的四样接上了。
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
text(PAD, y, "三维 · 画画内核的口子", 24, "#111", "bold"); y += 24
text(PAD, y, "「画画内核」= 画画那一半的无头骑士（真相加系统）在三维里的拷贝，当一个黑盒：三维只说要什么，不看里面。as-of 2026-12-16，拷的是画画仓 catsup-version 分支的 3da5c366（v0.15.0 加子步）。", 13, GRAY); y += 30
row_h = row([
    dict(title="三维这边：只有一个文件叫它", where="src/paint-blob/painting.ts（画的底座）", body=["绘制系统把 face、UV、点击的位置翻译成画画的词（texel、矩形、蒙版、一张坐标的表），再交给画的底座。别的文件 import 内核 = 测试红。"]),
    dict(title="画画内核：黑盒", where="src/paint/kernel/ · 正本在画画仓，这里逐字节拷贝、不改", fill="#eceff1", body=["只认识：图层、像素、蒙版、矩形、颜色、一步撤销。", "不认识：face、UV、mesh、相机、笔在空间里的位置。这些词不许出现在口子上。"]),
    dict(title="加一个口子", body=["① 用画画的词说得完才加。② 加名字要 user 批。③ 内核里没有的，在画画仓的常驻分支 catsup-version 上加（不进画画的 main），再照提交拉过来。④ 同一个提交改这张图和测试里的名单。"]),
], y); y += row_h + 26
COLS = [("要什么", 190), ("交进去", 400), ("拿回来", 360), ("内核里的名字", 372), ("谁在用", 190)]
def part(name, note, rows):
    global y
    y = band(y, name, note); y = table(PAD, y, COLS, rows) + 26
part("一、在用的", "", [
    ["一张画", "宽、高、图层（或者一份读出来的画）", "一份作品；可以交出整份数据", "PaintingWorkpiece、PaintingData", "每张 image 一份"],
    ["改图层", "哪一层；名字、看不看得见、不透明度、先后；新建、删掉", "改好的图层树，一步撤销", "作品上的 layerTree（不另 import）", "图层页"],
    ["画布改大小", "新的宽、高（左上角不动）", "每层都改好，一步撤销", "作品上的 layerTiles（不另 import）", "笔碰到新的面、重排"],
    ["把一张伪图层落进图层", "哪一层、矩形、一张上好色的图（像素，或者已经在显卡上的贴图）、是不是橡皮", "混好的图层，一步撤销", "装配根 WeebPaintBackend 的 layerLand", "画笔、橡皮；油漆桶也用这一个"],
    ["一笔的手感", "屏幕上的输入点、笔的设置", "一颗一颗笔尖（位置、大小、浓度）", "StrokeCore、resolveBrush、resolveSmooth", "画笔、橡皮"],
    ["照表搬 texel", "一张表：目的 texel → 源坐标；取样方式；可以从另一张画读", "每层都搬好，一步撤销", "warpByTable", "uv 变了、合并、分出来"],
    ["合成一张图", "图层、正开着的一笔", "显卡上的一张贴图，或者字节", "装配根 WeebPaintBackend 的 compositeFrame、compositeToBytes", "显示、吸管、存盘的预览图"],
    ["撤销归三维管", "一步开始了、立子步、退回子步、落定、对调", "退好了；落定时并成一条的撤销记录；变了什么、多大", "HostedSubsteps、SubstepChanges、UndoStep、WriteToken", "三维的 undo history"],
    ["图块的内存", "没压的最多占多少、编码器、漏了往哪说", "压最老的；占了多少", "appTilePool、setTilePoolCodec、setTilePoolLeakReporter、deflateTileCodec", "app 壳：手停着、到后台时压"],
    ["笔尖边缘的曲线", "—", "一段 GLSL，和画画的笔同一条", "STAMP_FALLOFF_GLSL", "笔迹缓冲显卡的那一份"],
    ["存和开", "一份画；合成好的字节", "一个 ORA 文件；读回来一份画", "encodeDocToOra、paintingDataToEncodeDoc、decodeOraToPainting", "存包、开包"],
    ["显卡的接口", "一块显卡画面", "内核在上面画", "Gl2Port、ExternalTexture、BrowserGl2Port", "画的底座建在渲染引擎交的画面上"],
    ["背景", "一个颜色；看不看得见", "合成图垫着颜色，或者透明；一步撤销", "作品上的 background", "图层页的「背景」"],
    ["调色", "哪个图层、哪种调法（色相饱和亮度、色彩平衡、曲线、渐变映射）、参数", "这个图层调好，一步撤销；变没变", "装配根的 filterBegin / filterSetParams / filterCommit；getFilterKernel（只问有哪些参数）", "图层的调色"],
    ["聚颜色", "一块字节、要几种颜色", "几种颜色、各占多少", "clusterColors", "按颜色拆图层"],
    ["按颜色拆成几层", "一块字节、几种颜色；拆出来的几块字节和名字", "原来那一层换成几层，一步撤销", "partitionByNearest；作品上的 layerTree.explodeLeaf", "按颜色拆图层"],
])
part("二、想要、还没批的", "内核里现成的，加名字要批；标「画画仓」的要先在画画仓加", [
    ["漫延", "哪一层、从哪个 texel 起、容差、挡住的蒙版、容隙", "一张蒙版（点一下就交，不经过选区）", "floodRegionFrom", "第 73 刀"],
    ["漫延，邻居由叫的人答", "漫延再加一个函数：从这个 texel 往一个方向走，下一个是哪个（不给 = 上下左右）；不传表", "一张蒙版", "画画仓加（第 72 刀，2026-12-17 重新设计）", "第 73 刀"],
    ["搬 texel 时不要整张画布大的区号表", "只交要搬的那几块的外框", "同「照表搬 texel」", "画画仓加（绘制返工工单第 16 刀）", "重排、重新展开"],
    ["整数倍缩小", "一张图、倍数、平均还是最近邻", "小图", "CPU 的现成：areaResampleBytes、nearestResampleBytes；显卡的由画画仓加（第 80 刀）", "第 78 刀"],
    ["色块（recolor）", "一块字节、要几块、可以省的分区号（哪些 texel 是一片）", "几个色块；每个 texel 归哪几块、各占多少", "研发中（第 77 刀）", "第 77 刀；画画软件同用"],
])
H = int(y + 4)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "画画内核的口子.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
