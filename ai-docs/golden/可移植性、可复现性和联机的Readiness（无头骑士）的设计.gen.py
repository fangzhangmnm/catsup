# 生成 ai-docs/golden/可移植性、可复现性和联机的Readiness（无头骑士）的设计.svg
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Fable 5.2（user 12-15，家族根开的三维会话：「我建议你在golden里立个SVG，叫做可移植性，可复现性和联机的Readiness（无头骑士）的设计」）。
# 这张是定义（和《输入模块的定义》一样）：框里是 user 12-15 讲的设计；红框 = 现在的程序和定义不一样的地方；标【AI 读代码】的是 Claude Fable 5.2 对着代码填的，user 没逐条看过。
# 原话和经过 = ai-docs/talks/20261215-core-mantle-crust.md。地核 / 地幔 / 地壳是 user 这一轮先用的比喻；官方词 = 真相、系统、系统的底座、API、用户态。「内核」不是官方词，这张图里不用。
# 2026-12-16 更新 by Claude Opus 5.5（user：「尽量只做改，增，勘误更新，你不要做大的重构」「不要用昵称」）：动机分两层、系统的底座、派生数据、元婴的来历、第五节照绘制返工第 1–3、10 刀更新。词照词典（ai-docs/20261119-two-kinds-of-data-definition.md 第〇节）。
# 2026-12-16 又更新 by Claude Opus 5.5（绘制返工工单第 9 刀；user 逐句回过的 = 那一页 29.2 第 3 条、29.4）：第五节的表、第六节改成现状和进度、系统那一格补半句、第七节只占个位置。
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
    for i, ln in enumerate(name.split("|")):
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
GREEN, GREENFILL = "#2e7d32", "#f1f8f1"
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
text(PAD, y, "user 2026-12-15 讲的设计，12-16 又定了几处。词照词典：用户态、系统、系统的底座、真相；括号里是 user 先用的比喻（「比喻不是特别好，但先用这个」）。「内核」不是官方词，有歧义，这张图不用。", 13, GRAY); y += 18
text(PAD, y, "这张是定义：红框 = 现在的程序和定义不一样的地方（user：「如果现状有漂移，是我们漂了，不是我的设计漂了」）。标【AI 读代码】的 user 没逐条看过。as-of 2026-12-16。", 13, GRAY); y += 30

y = band(y, "一、动机：这个分法是被需求逼出来的", "四件要做到的事")
y += row([
    dict(title="持久化：文件模型跨版本稳定", body=["存进文件的是真相。", "系统会拼命吃书、拼命改，不会毁存档。", "真正重要的东西下沉到真相。"]),
    dict(title="撤销", body=["真相不知道算符，但是知道怎么回退。", "对真相的每一个改变都可回滚。"]),
    dict(title="成长性", body=["算法、手感、功能一直长、一直改，旧作品不坏，也不用重写。"]),
    dict(title="lockstep 联机的确定性", span=1.6, body=["平时发的是指令，所以是系统这一层。", "系统尽量用确定性的东西（浮点数、随机数），但是太复杂，没法数学上保证每一步都确定——和 Factorio、环世界的联机 mod 一样，大部分时候能 lockstep，偶尔 desync。", "desync 了 = 重新传真相。真相是第二道保障。"]),
], y) + 14
text(PAD, y + 12, "为了做到上面四件，要追求的性质：", 14, "#111", "bold"); y += 22
y += row([
    dict(title="可回退性", fill="#eaf5ea", stroke="#2e7d32", body=["每一个改变都退得回去。怎么做 = 《撤销系统》那张图。"]),
    dict(title="持久化格式稳定性", fill="#eaf5ea", stroke="#2e7d32", body=["存档的样子尽量不动，和算法怎么改没有关系。"]),
    dict(title="可移植性", fill="#eaf5ea", stroke="#2e7d32", body=["不依赖特定的硬件、操作系统、框架，甚至语言。换容器只重做用户态。"]),
    dict(title="可复现性", fill="#eaf5ea", stroke="#2e7d32", body=["同样的作品、同样的指令，算出同样的结果。"]),
], y) + 26

y = band(y, "二、三层", "从上到下；MVC 里：真相 = 数据的 M，系统 = 动词的 M，用户态 = V + C。无头骑士 = 真相 + 系统，没有头 = 没有用户态")
y += layer(y, "用户态|（地壳）", [
    dict(title="V + C", body=["UX、VR、不同的操作系统。", "由专门负责交互的架构师设计架构，无头骑士原则不对它提任何约束。换框架、换容器（操作系统、浏览器、VR），只需要重做这一层。"]),
    dict(title="改它的代价", body=["无所谓。"]),
]) + 8
y += line(y, "API = 无头骑士的脖子（被砍掉的那一刀）", "数据进、数据出。只认识二进制、电脑语言，不认识交互。尽量在 Node.js 里能无头地跑；能嵌进别的软件，当成一个函数。") + 8
y += layer(y, "系统|（地幔）", [
    dict(title="动词的 M；算符", body=["承载所有的复杂性：手感、参数、调参、性能。", "说「画画软件的核心」的时候，说的是真相加系统。"]),
    dict(title="不被平台绑死", body=["不被浏览器、操作系统绑死，方便写成别的语言。", "不绝对：为了效率会递东西进来——显卡、canvas、管不了的第三方的库。显卡画面由基础设施交，在显卡上算的知识住系统。"]),
    dict(title="确定性", body=["尽量：浮点数、随机数都用确定性的。", "保证不了：太复杂。所以要真相做第二道保障。"]),
    dict(title="改它的代价", body=["一直长，乱动，会吃书。熵多、不好控制；尽量让它好控制、好预测。"]),
]) + 8
y += layer(y, "系统的|底座|（地幔）", [
    dict(title="系统里带状态的那一层", body=["上面一排的系统 = 不带状态的函数；状态放这里。", "它懂业务，装得下复杂的东西，但是不负责持久化：丢了只丢手上这一下，存档没事。", "不是工具的底座（那个管手势，在用户态）。"]),
    dict(title="放什么", body=["还没有提交的真相，和由它算出来的缓存。例：画到一半的一笔，笔尖的单子是前者，笔迹缓冲是后者。"]),
    dict(title="管写，不管读", body=["已经提交的真相谁都可以直接读；还没提交的只有它手上有。", "哪些数据必须经它写：没想好（账单第 1 条）。不是每种内容都有底座。"]),
    dict(title="派生数据", fill="#e8f0fb", stroke="#1f5fbf", body=["用真相算出来的缓存，扔了只会慢，不会错。不进存档，不进撤销。", "贴着真相，和系统的底座在一层。它算不算系统这一层的：以后专门谈（账单第 11 条）。"]),
]) + 8
y += line(y, "窄接口", "对真相的改变只走有限的、人审过的规则，不能随便改。") + 8
y += layer(y, "真相|（地核）", [
    dict(title="数据的 M；场、态", fill="#eceff1", body=["三维 = 元婴里的真相；画画 = workpiece。", "一个数据结构、数据容器；静态的数据模型，像宿主、字典。", "对算法、对应用尽量无知。不知道算符。"]),
    dict(title="对它的每一个改变", fill="#eceff1", body=["① 确定性的。", "② 可回滚的（知道怎么回退）。", "③ 走窄接口。"]),
    dict(title="简单到鲁棒", fill="#eceff1", body=["联机 desync 时拿它重传；存档存的是它。所以要简单到不会错。"]),
    dict(title="改它的代价", fill="#eceff1", body=["尽量不动。动的代价大。"]),
]) + 26

y = band(y, "三、三维的元婴为什么带着规矩", "user 的类比：普通的场和规范场")
y += row([
    dict(title="约束在数据结构里", body=["三维的元婴比较特殊：数据结构里带了约束。", "规范场要把希尔伯特空间挖掉一块；用朴素的存法，状态空间里有一块是不合法的。"]),
    dict(title="所以多了规矩和免疫边界", body=["理论物理里是鬼，三维这里是元婴的制度：规则、免疫边界。", "加这些代码是为了保护状态空间的正确性。"]),
    dict(title="它们不是算符", body=["看上去是动力学的东西、是算符，但不是。", "描述的还是一个静态的位形，是一份数据：纤维丛上的一个点的位置。只是这个状态空间长得怪。"]),
], y) + 12
GOLD, GFILL = "#c79100", "#fffaf0"
y += row([
    dict(title="具体是怎么逼出来的", stroke=GOLD, fill=GFILL, span=1.5, body=["① 三维的网格存成一条条数组，互相用下标指，比互相拿指针高效。", "② 下标会指错：角 7 写着「在第 5 个点上」，第 5 个点删了，它就指着空处。", "③ 检查没有统一的去处，每一层都自己查一遍，又重复又臃肿。", "④ 冲突：真相要越无知越好，查错需要知识。", "⑤ 折中：从建模的海量知识里，只取最基本、最要命、相对不变的一小块放进来。所以元婴是真相里有意破的一个例，不是每个无头骑士都有。"]),
    dict(title="放进来了哪些知识", stroke=GOLD, fill=GFILL, span=1.3, body=["下标：每个都指着活着的一行。", "网格的骨架：一张面的角连得成一圈；一条边两个不同的端点，两点之间只有一条边。", "引用：谁指着谁随时答得出；部件不许自己套自己。", "新陈代谢：删出来的空位自己填，指着被搬动的行的下标一起改。", "不管的：面积是零、流形不流形、数值合不合理。没人用的整份 asset 也不自动删，由人清。"]),
    dict(title="它是一个迷你的无头骑士", stroke=GOLD, fill=GFILL, span=1.2, body=["小的真相 = 数组；小的系统 = 查规则、反查谁指着谁、填空位；脖子 = 文件模型 API。", "没有头：它不记「现在在弄哪个」，每条命令自己写明白。", "像编程语言的托管运行时（越界了它报错，删了它填空位）和数据库的外键（写的号必须真有那一行）。"]),
    dict(title="它保证什么", stroke=GOLD, fill=GFILL, body=["真相永远合法，派生数据永远跟得上真相。边界外面怎么折腾，作品都不会坏。", "元婴 = 真相 + 派生数据。和三层是两种切法：三层按能不能改切，它按谁保证正确切。"]),
], y) + 26

y = band(y, "四、联机：desync 之后怎么接回来", "user：「这个只是一个比较初级的思路，到时候好好设计」")
y += row([
    dict(title="① 平时", body=["各端互相发指令（系统层），各自算。"]),
    dict(title="② 碰到哪份对哪份", body=["一条指令碰到哪几份 asset，就给改了之后的 hash，对一下。"]),
    dict(title="③ 对不上 = desync", body=["只把现在碰到的那几份 asset 重新传一遍。"]),
    dict(title="④ 别处也不一样怎么办", body=["真相别的部分这时也许也不一样，但是不威胁现在这个局部的操作。", "下一次碰到、对不上的时候再传。网络传输的成本降到最低。", "以后做游戏也照这个设计。"]),
], y) + 26

y = band(y, "五、两个产品里各层现在是什么", "【AI 读代码，2026-12-17，绘制返工第 30 刀；画画 = 三维里的拷贝：画画仓的 catsup-version 分支】")
y = table(PAD, y, [("层", 150), ("三维", 640), ("画画", 722)], [
    ["用户态", "用户态 src/user-space/、app 壳 src/app/", "画画的 app 壳：图层面板、调色面板、裁切条、按颜色拆的面板……"],
    ["API", "APIRegistry（src/systems/api/）：命令的名字、参数的 schema、每个模块的号。用户态叫命令只经它。", "WeebPaintBackendInterface（src/backend/weebpaint-backend-interface.ts）：只收、只吐标量、JSON、类型化数组。文件头写着它同时是进程内的 api、postMessage 协议、MCP 的 tool schema、multiplayer 的序列化面。"],
    ["系统", "各家系统 src/systems/（绘制、UV、部件引擎、修改器……）、自由建模 src/freeform/。", "图层操作 LayersFace、落一笔的档口 StrokeSession、滤镜、算法、合成、ORA 的编解码。装起来 = WeebPaintBackend。"],
    ["系统的底座", "自由建模的底座 src/freeform/kernel/（网格）。绘制的底座四样：画的底座 src/paint-blob/painting.ts（一张画的唯一写手，以前叫画的包装）；伪图层 src/paint-blob/pseudo-layer.ts（一个图层上这一刻盖着哪张图）；一笔 src/systems/paint/base/open-stroke.ts（笔尖的单子，跟着这一步走）；笔迹缓冲 src/systems/paint/base/stroke-coverage.ts（每个 texel 攒到现在的量；圆笔在显卡上算，像素笔和 Node.js 里在 CPU 上算）。一笔当中像素不写进真相，抬笔才写一次。", "没有单独立这一层。带状态的是落一笔的档口 StrokeSession；给三维用的子步 HostedSubsteps 也带状态。"],
    ["派生数据", "src/derived-data/：三角形、吸附对象、每一格归谁……", "没有单独立这一层。合成好的图在显卡的画板里。"],
    ["窄接口", "文件模型 API（document.*）。每条命令之后元婴查规矩。", "写令牌（一次只开一个）加各个组件自己的写法：图层树、图块、选区、背景。"],
    ["真相", "元婴 src/document-model/：asset、property、attribute、blob；撤销记录；规矩。", "workpiece（src/backend/workpiece/）和图块（src/backend/tiles/）：图层树、图块、选区、背景；撤销记录。"],
]) + 8
y += 18

y = band(y, "六、现在和定义不一样的地方", "红框 = 还不一样；绿框 = 绘制返工里改好了的（2026-12-17）")
y += row([
    dict(title="两个撤销系统：undo history 只剩一条", stroke=GREEN, fill=GREENFILL, body=["user 12-15：「我们有两个撤销系统这个东西确实是我没好好设计，这就是我们这个画画软件嵌入的问题。」", "现在：undo history 只有三维的一条。画画的真相整个住在三维的元婴里（一张 image 的内容）；画画封的每一步经子步的口交进来，退到哪个子步、落定时怎么合并由画画自己答，三维不替它记账。", "user：「以后要思考下怎么做双黄蛋，这个也归那一轮。」"]),
    dict(title="画画把撤销交给宿主的那个口，用上了", stroke=GREEN, fill=GREENFILL, body=["【AI 读代码】画画给三维留的口 = 封好的步交给宿主存（2026-11-10 加的；画画的 API 上叫 stepHost，里面是 HostedSteps）。", "现在三维用的是它：画的底座建一张画时，经子步的模块 HostedSubsteps 把 HostedSteps 递进去。一张画只拿画画的一个装配根 WeebPaintBackend，步的账是装配根建的那一份（2026-12-17）。"]),
    dict(title="三维绕过了画画的系统：三样都改好了", stroke=GREEN, fill=GREENFILL, span=1.4, body=["user 12-15：「对，这错了，地核加地幔才是无头骑士，可能画画那时候我也没有界定的特别清楚吧。」", "做了：① 一笔——三维的系统算出伪图层，直接递给画画的系统去合成、落层，不经过两边的真相。② 撤销——左边两格。", "③ 图层的操作、合成和落层、存和开都叫画画的装配根；搬 texel、填色叫画画的插件、递装配根。能不能做、做完什么样只有画画那一份规矩。画的底座不开写令牌，没有直接写画画真相的地方。", "守着它的：画的底座拿内核的每个模块要说得出是哪一种（装配根、插件、类型、算法和常数、显卡接口），画画的零件不许有（test/paint-kernel-surface.test.ts、painting-token-guard.test.ts）。"]),
], y) + 12
y += row([
    dict(title="画画自己的用户态里也有系统的东西", stroke=RED, fill=REDFILL, body=["【AI 读代码，2026-12-16，没有重查画画的 main】盖印、把图层组烤成一层：合成是画画的 app 壳做的（三维用的 catsup-version 分支上已经收进装配根）。按颜色拆图层：丢掉空的、排先后、重名加序号在 app 壳里。", "画画的 app 壳自己也没有全经画画的 API（WeebPaintBackend 文件头：app.ts 还自己装同一套零件）。"]),
    dict(title="三维的系统还不是无头的地方", body=["这张图没有重查。现在的名单在三维仓 CLAUDE.md 第五节「系统层和以下是无头骑士」：线以下碰浏览器的只有渲染引擎和 PWA 容器；往上 import 的只有两处。", "绘制这一摊查过、有守卫：绘制系统、画的底座不碰浏览器的全局，app 壳里没有 shader。"]),
], y) + 26

y = band(y, "七、双黄蛋：系统叫系统")
text(PAD, y + 12, "找时间专门写。", 13, "#333"); y += 24

H = int(y + 8)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="system-ui, \'PingFang SC\', \'Noto Sans CJK SC\', \'Microsoft YaHei\', sans-serif">\n'
       f'<rect width="{W}" height="{H}" fill="#fcfcfa"/>\n' + "\n".join(out) + "\n</svg>\n")
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "可移植性、可复现性和联机的Readiness（无头骑士）的设计.svg")
open(p, "w", encoding="utf-8").write(svg)
print(p, W, H)
