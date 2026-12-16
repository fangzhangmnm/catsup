# 生成 ai-docs/golden/可移植性、可复现性和联机的Readiness（无头骑士）的设计.svg
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Fable 5.2（user 12-15，家族根开的三维会话：「我建议你在golden里立个SVG，叫做可移植性，可复现性和联机的Readiness（无头骑士）的设计」）。
# 这张是定义（和《输入模块的定义》一样）：框里是 user 12-15 讲的设计；红框 = 现在的程序和定义不一样的地方；标【AI 读代码】的是 Claude Fable 5.2 对着代码填的，user 没逐条看过。
# 原话和经过 = ai-docs/talks/20261215-core-mantle-crust.md。地核 / 地幔 / 地壳是 user 这一轮先用的比喻；官方词 = 元婴、系统、API、用户态。「内核」不是官方词，这张图里不用。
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


RED, REDFILL = "#b3261e", "#fdf3f2"
def line(y, name, note):
    """两层之间的一条边界。"""
    LW = 96
    out.append(f'<rect x="{PAD + LW}" y="{y}" width="{W - 2 * PAD - LW}" height="34" rx="4" fill="#fff8e1" stroke="#c79100" stroke-width="1.5"/>')
    text(PAD + LW + 12, y + 22, name, 14, "#5d4200", "bold")
    nw = sum(0.56 if ord(c) < 128 else 1.0 for c in name) * 14
    text(PAD + LW + 12 + nw + 14, y + 22, note, 12.5, "#5d4200")
    return 34

y = 34
text(PAD, y, "可移植性、可复现性和联机的 Readiness（无头骑士）的设计", 24, "#111", "bold"); y += 24
text(PAD, y, "user 2026-12-15 讲的设计。地核 / 地幔 / 地壳是这一轮先用的比喻（user：「比喻不是特别好，但先用这个」）；官方词 = 元婴、系统、API、用户态。「内核」不是官方词，有歧义，这张图不用。", 13, GRAY); y += 18
text(PAD, y, "这张是定义：红框 = 现在的程序和定义不一样的地方（user：「如果现状有漂移，是我们漂了，不是我的设计漂了」）。标【AI 读代码】的 user 没逐条看过。", 13, GRAY); y += 30

y = band(y, "一、动机：这个分法是被三个需求逼出来的")
y += row([
    dict(title="持久化：文件模型跨版本稳定", body=["存进文件的是地核。", "地幔会拼命吃书、拼命改，不会毁存档。", "真正重要的东西下沉到地核。"]),
    dict(title="撤销", body=["地核不知道算符，但是知道怎么回退。", "对地核的每一个改变都可回滚。"]),
    dict(title="lockstep 联机的确定性", body=["平时发的是指令，所以是地幔这一层。", "地幔尽量用确定性的东西（浮点数、随机数），但是太复杂，没法数学上保证每一步都确定——和 Factorio、环世界的联机 mod 一样，大部分时候能 lockstep，偶尔 desync。", "desync 了 = 重新传地核。地核是第二道保障。"]),
], y) + 26

y = band(y, "二、三层", "从上到下；MVC 里：地核 = 数据的 M，地幔 = 动词的 M，地壳 = V + C")
y += layer(y, "地壳 = 用户态", [
    dict(title="V + C", body=["UX、VR、不同的操作系统。怎么舒服怎么写。"]),
    dict(title="改它的代价", body=["无所谓。"]),
]) + 8
y += line(y, "API = 无头骑士的脖子（被砍掉的那一刀）", "数据进、数据出。只认识二进制、电脑语言，不认识交互。尽量在 Node.js 里能无头地跑；能嵌进别的软件，当成一个函数。") + 8
y += layer(y, "地幔 = 系统", [
    dict(title="动词的 M；算符", body=["承载所有的复杂性：手感、参数、调参、性能。", "说「画画软件的核心」的时候，说的是地核加地幔。"]),
    dict(title="不被平台绑死", body=["不被浏览器、操作系统绑死，方便写成别的语言。", "不绝对：为了效率会递东西进来——显卡、canvas、管不了的第三方的库。"]),
    dict(title="确定性", body=["尽量：浮点数、随机数都用确定性的。", "保证不了：太复杂。所以要地核做第二道保障。"]),
    dict(title="改它的代价", body=["一直长，乱动，会吃书。熵多、不好控制；尽量让它好控制、好预测。"]),
]) + 8
y += line(y, "窄接口", "对地核的改变只走有限的、人审过的规则，不能随便改。") + 8
y += layer(y, "地核 = 元婴", [
    dict(title="数据的 M；场、态", fill="#eceff1", body=["三维 = 元婴；画画 = workpiece。", "一个数据结构、数据容器；静态的数据模型，像宿主、字典。", "对算法、对应用尽量无知。不知道算符。"]),
    dict(title="对它的每一个改变", fill="#eceff1", body=["① 确定性的。", "② 可回滚的（知道怎么回退）。", "③ 走窄接口。"]),
    dict(title="简单到鲁棒", fill="#eceff1", body=["联机 desync 时拿它重传；存档存的是它。所以要简单到不会错。"]),
    dict(title="改它的代价", fill="#eceff1", body=["尽量不动。动的代价大。"]),
]) + 26

y = band(y, "三、三维的元婴为什么带着规矩", "user 的类比：普通的场和规范场")
y += row([
    dict(title="约束在数据结构里", body=["三维的元婴比较特殊：数据结构里带了约束。", "规范场要把希尔伯特空间挖掉一块；用朴素的存法，状态空间里有一块是不合法的。"]),
    dict(title="所以多了规矩和免疫边界", body=["理论物理里是鬼，三维这里是元婴的制度：规则、免疫边界。", "加这些代码是为了保护状态空间的正确性。"]),
    dict(title="它们不是算符", body=["看上去是动力学的东西、是算符，但不是。", "描述的还是一个静态的位形，是一份数据：纤维丛上的一个点的位置。只是这个状态空间长得怪。"]),
], y) + 26

y = band(y, "四、联机：desync 之后怎么接回来", "user：「这个只是一个比较初级的思路，到时候好好设计」")
y += row([
    dict(title="① 平时", body=["各端互相发指令（地幔层），各自算。"]),
    dict(title="② 碰到哪份对哪份", body=["一条指令碰到哪几份 asset（地核的原子），就给改了之后的 hash，对一下。"]),
    dict(title="③ 对不上 = desync", body=["只把现在碰到的那几份地核的原子重新传一遍。"]),
    dict(title="④ 别处也不一样怎么办", body=["地核别的部分这时也许也不一样，但是不威胁现在这个局部的操作。", "下一次碰到、对不上的时候再传。网络传输的成本降到最低。", "以后做游戏也照这个设计。"]),
], y) + 26

y = band(y, "五、两个产品里各层现在是什么", "【AI 读代码，2026-12-15；画画 = 三维里的拷贝 v0.15.0】")
y = table(PAD, y, [("层", 150), ("三维", 640), ("画画", 722)], [
    ["地壳", "用户态 src/user-space/、app 壳 src/app/", "画画的 app 壳：图层面板、调色面板、裁切条、按颜色拆的面板……"],
    ["API", "APIRegistry（src/systems/api/）：命令的名字、参数的 schema、每个模块的号。用户态叫命令只经它。", "WeebPaintBackendInterface（src/backend/weebpaint-backend-interface.ts）：只收、只吐标量、JSON、类型化数组。文件头写着它同时是进程内的 api、postMessage 协议、MCP 的 tool schema、multiplayer 的序列化面。"],
    ["地幔", "各家系统 src/systems/（绘制、UV、部件引擎、修改器……）、自由建模 src/freeform/。", "图层操作 LayersFace、落一笔的档口 StrokeSession、滤镜、算法、合成、ORA 的编解码。装起来 = WeebPaintBackend。"],
    ["窄接口", "文件模型 API（document.*）。每条命令之后元婴查规矩。", "写令牌（一次只开一个）加各个组件自己的写法：图层树、图块、选区、背景。"],
    ["地核", "元婴 src/document-model/：asset、property、attribute、blob；撤销记录；规矩。", "workpiece（src/backend/workpiece/）和图块（src/backend/tiles/）：图层树、图块、选区、背景；撤销记录。"],
]) + 8
text(PAD, y + 10, "派生数据（三维）放在这三层的哪里，user 这一轮没有说，这张表没有填。", 12.5, GRAY); y += 36

y = band(y, "六、现在和定义不一样的地方", "红框；前两处是 user 12-15 自己说的；第三处 AI 读代码、user 12-15 确认；后两处【AI 读代码】")
y += row([
    dict(title="两个撤销系统", stroke=RED, fill=REDFILL, body=["user：「我们有两个撤销系统这个东西确实是我没好好设计，这就是我们这个画画软件嵌入的问题。」", "画画的地核整个住在三维的元婴里（一张 image 的内容）；画画封的每一步交给三维的撤销栈存。"]),
    dict(title="显卡画大笔刷的效率", stroke=RED, fill=REDFILL, body=["user：「之前那个显卡的画大笔刷的效率也是这个问题。」", "user：「以后要思考下怎么做双黄蛋，这个也归那一轮。」"]),
    dict(title="三维绕过了画画的地幔", stroke=RED, fill=REDFILL, body=["user 12-15：「对，这错了，地核加地幔才是无头骑士，可能画画那时候我也没有界定的特别清楚吧。」", "三维的画的包装（src/paint-blob/painting.ts）拿着画画的地核，自己开令牌，直接叫图层树的写法；没有经画画的图层操作、画画的 API。", "所以画画地幔里的规矩，三维要么没有（向下合并），要么另写了一份（调色的落法、裁画布、按颜色拆的收尾）。"]),
], y) + 12
y += row([
    dict(title="画画的 API 早就能把撤销交给宿主", stroke=RED, fill=REDFILL, body=["【AI 读代码】WeebPaintBackend 的注入口 stepHost（2026-11-10 为三维加的）：给了 = 封好的步交给宿主的栈。", "三维 11-22 接的时候没有用它，直接拿了 workpiece。"]),
    dict(title="画画自己的地壳里也有地幔的东西", stroke=RED, fill=REDFILL, body=["【AI 读代码】盖印、把图层组烤成一层：合成是画画的 app 壳做的。按颜色拆图层：丢掉空的、排先后、重名加序号在 app 壳里。", "画画的 app 壳自己也没有全经画画的 API（WeebPaintBackend 文件头：app.ts 还自己装同一套零件）。"]),
    dict(title="三维的地幔还不是无头的地方", body=["这张图没有重查。现在的名单在三维仓 CLAUDE.md 第五节「系统层和以下是无头骑士」：线以下碰浏览器的只有渲染引擎和 PWA 容器；往上 import 的只有两处。"]),
], y) + 12

H = int(y + 8)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "可移植性、可复现性和联机的Readiness（无头骑士）的设计.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
