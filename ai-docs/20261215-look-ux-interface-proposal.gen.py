# 生成 ai-docs/20261215-look-ux-interface-proposal.svg —— 画风和 UX（把手、叠加层、选择）之间的接口：提案，给 user 审。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Fable 5.2（user 12-15：「我想画风和UX（比如各种gizmos，叠加层，选择）之间收一个中心化的窄接口，需要在画风的定义svg上面写全」
#   「现在我需要审查接口，是svg吗」）。
# > as-of v0.23.195 / 2026-12-15。这是提案，不是现在的样子：user 批了之后并进 ai-docs/golden/画风的定义.gen.py，这一份留作经过。
# 2026-12-15 并进了 ai-docs/golden/画风的定义.gen.py 第六节（接口工单第 1 刀，Claude Opus 5.5）：以后改那边，这一份留作经过、不再改。
# 标色：绿 = user 说定了的；蓝 = Fable 建议、user 没回；红 = 等 user 定；棕 = 现在程序里的样子（读代码看到的）。
# 画法照 ai-docs/golden/画风的定义.gen.py（那几个小函数是抄的）。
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
TITLE, BODY, LH = 15.5, 12.5, 18
STATUS = {"定了": "#2e7d32", "建议": "#1565c0", "等定": "#c62828", "现状": "#7a4a00"}
def box_h(b, w):
    h = 30
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    return h + 8
def draw_box(b, x, y, w, h):
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="#fff" stroke="#555" stroke-width="1.5"/>')
    text(x + 12, y + 22, b["title"], TITLE, "#111", "bold")
    if b.get("tag"): text(x + w - 12, y + 21, b["tag"], 11.5, STATUS.get(b["tag"], "#555"), "bold", "end")
    yy = y + 30
    for p in b["body"]:
        fill = "#333"
        for k, c in STATUS.items():
            if p.startswith(k + "："): fill = c
        for ln in wrap(p, w - 24, BODY):
            yy += LH; text(x + 12, yy - 4, ln, BODY, fill)
        yy += 5
GAP = 18
def row(boxes, y, x0=PAD, width=W - 2 * PAD):
    unit = (width - GAP * (len(boxes) - 1)) / len(boxes)
    h = max(box_h(b, unit) for b in boxes)
    x = x0
    for i, b in enumerate(boxes):
        draw_box(b, x, y, unit, h)
        if i < len(boxes) - 1 and b.get("arrow", True):
            ax = x + unit + 2
            out.append(f'<path d="M{ax:.1f},{y + h / 2:.1f} l{GAP - 6},0 m-6,-5 l6,5 l-6,5" stroke="#555" stroke-width="1.6" fill="none"/>')
        x += unit + GAP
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
        for (_, w), ls, c in zip(cols, lines, cells):
            fill = STATUS.get(c, "#222")
            for i, ln in enumerate(ls):
                text(cx + 8, yy + 18 + i * 17, ln, size, fill, "bold" if c in STATUS else "normal")
            cx += w
        yy += rh
    return yy
def bullets(y, lines, fill="#333"):
    for ln in lines:
        for i, part in enumerate(wrap(ln, W - 2 * PAD - 10, 12.5)):
            y += 19; text(PAD + (0 if i == 0 else 14), y, part, 12.5, fill)
    return y

y = 34
text(PAD, y, "三维 · 画风和 UX 之间的接口（提案，2026-12-15；已经并进 golden《画风的定义》第六节，这一份留作经过、不再改）", 22, "#111", "bold")
y += 22
for ln in [
    "UX = 把手（gizmos）、叠加层、选择、吸附和引导。目的：把画风的变动和 UX 隔开——UX 加一样东西不改渲染引擎，画风以后装进材质、管线、光照也不用管 UX。",
    "绿 = user 说定了的；蓝 = Fable 建议、user 没回；红 = 等 user 定；棕 = 画这张图时程序里的样子。",
]:
    y += 18; text(PAD, y, ln, 12.5, GRAY)
y += 26

# ---------- 一 ----------
y = band(y, "一、三方各知道什么", "概念的接口：只定两头交什么，不定谁来画")
h = row([
    {"title": "UX：只说「是什么」", "tag": "定了", "body": [
        "交的一项 = 一个词 + 几何从哪来（第二节）。",
        "不带颜色值、像素数、材质的名字、深度怎么比。",
        "不替画风合并词：现在同色的两样（选中的边、选中的点）也交两个词。",
        "谁能交：交互、工具的底座、「选」、模式表。"]},
    {"title": "画风的函数：词进，几格答案出", "tag": "定了", "body": [
        "画风管的一个小类；代码里是真的一处（一个词表的类型 + 一个函数），UX 往渲染引擎交东西只有这一条路。",
        "谁和谁用同一个颜色，只写在这里。",
        "它向画风别的部分只要几样事实：背景色、面大致多暗多亮、有没有色板和最暗最亮的颜色、线是不是发光和线色、一个画面像素多大。",
        "盖的先后：标准的答案 → 照这几样事实推 → 主题色预设 → 本机的选中色。"]},
    {"title": "渲染引擎：只认图元和 GL 量", "tag": "定了", "arrow": False, "body": [
        "收的 = 一串画好样子的图元：颜色值、粗细、形状、深度怎么比、叠放次序、哪一遍、哪个分辨率。",
        "UX 的词一个都不认识：没有「选中」「Active」「编辑线」「把手」这些名字，没有为它们专门开的格。",
        "要它改的只有一种时候：要一种它还不会画的图元或者画法。",
        "现状：「正在编辑的是哪一层」这一句事实留着（共面时谁赢）；深度的做法不在这次的范围里。"]},
], y)
y += h + 30

# ---------- 二 ----------
y = band(y, "二、UX 交的一项：一个词 + 几何从哪来", "词 = 语义，闭集；可以带一个限定（哪根轴、哪种吸附）")
y = table(PAD, y, [("几何从哪来", 330), ("意思", 560), ("哪些词用", 622)], [
    ["自带坐标", "世界里的线、点、三角形、标记物；屏幕坐标的折线；一行字。", "把手、吸附和引导、预选和拾取、框选的圈、外框、轴和字"],
    ["指着一份摆放的面、边、点的某几行", "不带坐标；画的人去模型那一份几何里取这几行。", "选中、Active、悬停的面 / 边 / 点；将删；检查"],
    ["指着一份摆放的全部边、全部点、全部软边", "不带坐标、不带行号；整份。", "编辑线、点、软边淡线；外面变淡"],
]) + 14
y = bullets(y, ["建议：词是语义（「预选」），图元是线、点还是面由交来的几何定。现状：辅助几何的词是按图元分的，「预选」要在线、点、面三张表里各写一行。"], STATUS["建议"])
y += 30

# ---------- 三 ----------
y = band(y, "三、画风对每个词答同样的几格")
y = table(PAD, y, [("格", 190), ("答什么", 640), ("状态", 70), ("说明", 612)], [
    ["颜色", "一个颜色值。标准的答案写成相对画风的事实（比背景深、比面亮、用线色），不写死一个数。", "建议", "现状：两级——词 → 颜色类型（四十几个）→ 底色（十种彩色、五级灰）。两个词指到同一个底色 = 对齐。"],
    ["粗细、大小", "CSS 像素。", "现状", "辅助几何的表里每行都有。"],
    ["形状、线型", "点：实心 / 空心 / 方；线：实线 / 虚线；面：涂多浓。", "建议", "两色的画风里颜色分不开选中和没选中，只能靠这一格。空心的点、三维里的虚线渲染引擎还不会画。"],
    ["被挡住时", "不画 / 照画 / 淡淡地再画一遍；另加一格「贴着面时算露还是算挡」。", "建议", "v0.23.201 起三档是同一个判断（拿线上的同一个点和面的平面比；不画 = 照判断，照画 = 不判断，淡淡再画 = 判断反过来）。模型的线、辅助几何的线接上了；坐标轴、网格没接。贴着面时：内容的线算露，坐标轴、网格算挡（建议；user 12-15「面是主，坐标轴、网格迎合面」）。"],
    ["叠放次序", "谁压在谁上面。", "现状", "v0.23.201 起线不写深度、线和线之间不比深度，谁盖谁只看这一格。"],
    ["过不过后处理", "跟内容（描边、量化、抖动都过）/ 排在后处理之后（还在像素格上）。", "现状", "现在一行一行写死：只有点和框选的圈排在后面。建议提成每族一个开关（把手不被像素描边、抖动弄花）。"],
    ["哪个分辨率", "画面的像素 / 画布原分辨率。", "现状", "只有框选的圈用原分辨率。「原分辨率 + 要被模型挡」：新的判断存的是每格面的平面，原分辨率的线也许可以直接问它，没试过。"],
    ["看不清的取舍", "画风可以明写「这个词在这个画风里看不清，是取舍」。", "定了", "user 12-15：对比度的检查「不做硬规则，只做建议，而且可以explicit sorry」。检查只出一张建议的单子，不拦提交。"],
]) + 30


# ---------- 三之二：字段 ----------
def code(y, lines):
    h = len(lines) * 17 + 20
    out.append(f'<rect x="{PAD}" y="{y}" width="{W - 2 * PAD}" height="{h}" rx="6" fill="#f3f1ea" stroke="#d8d3c4"/>')
    yy = y + 8
    for ln in lines:
        yy += 17
        out.append(f'<text x="{PAD + 14}" y="{yy}" font-size="12.5" fill="#7a4a00" font-family="ui-monospace, Menlo, Consolas, monospace" xml:space="preserve">{esc(ln)}</text>' if ln.lstrip().startswith("//") else
                   f'<text x="{PAD + 14}" y="{yy}" font-size="12.5" fill="#222" font-family="ui-monospace, Menlo, Consolas, monospace" xml:space="preserve">{esc(ln)}</text>')
    return y + h
y = band(y, "三之二、字段（提案的样子）", "名字都是暂用的，照用语规范另定；要审的是有哪几格、每格几档")
y = code(y, [
    "// ---- UX 交的 ----",
    "interface UxItem { word: UxWord; which?: UxWhich; state?: \"idle\" | \"hot\" | \"dragging\"; geometry: UxGeometry }",
    "type UxWord  = \"selected\" | \"active\" | \"hover\" | \"dim\" | \"warn\"                    // 选区",
    "             | \"edit_edge\" | \"edit_point\" | \"soft_edge\"                            // 编辑叠加层",
    "             | \"preselect\" | \"pick\" | \"remove\"                                     // 预选和拾取",
    "             | \"gizmo\" | \"snap\" | \"guide\" | \"lock_axis\" | \"knife\" | \"tape\" | \"protractor\"   // 把手、吸附和引导",
    "             | \"selection_box\" | \"layer_box\" | \"area_select\" | \"origin_axes\" | \"unit_label\"  // 外框、框选、轴和字",
    "type UxWhich = \"x\" | \"y\" | \"z\" | \"normal\" | \"uniform\" | \"view\"                      // 把手、锁轴线：哪根轴",
    "             | \"endpoint\" | \"midpoint\" | \"on_edge\" | \"on_face\" | \"intersection\" | \"inferred\" | \"grid\" | \"step\"   // 吸附：哪一种",
    "type UxGeometry =",
    "  | { from: \"own\";  lines | points | triangles | screen_path | text: … }               // 自带坐标",
    "  | { from: \"own\";  part: \"arrow_head\" | \"scale_handle\" | \"center\" | \"plane_handle\" | \"landing\"; at; direction; }   // 把手的一个零件：UX 说是哪个零件，长什么形状画风定",
    "  | { from: \"rows\"; placement; domain: \"face\" | \"edge\" | \"point\"; rows }             // 模型上的某几行",
    "  | { from: \"all\";  placement; domain: \"edge\" | \"point\" | \"soft_edge\" | \"face\" }       // 模型上的整份",
    "",
    "// ---- 画风答的 ----",
    "function uxLook(word, which, state, primitive: \"line\" | \"point\" | \"face\" | \"part\", facts: LookFacts): UxAnswer",
    "interface LookFacts { background; face_dark; face_light; palette: Color[] | null; glow_line: Color | null; pixel_css: number }",
    "interface UxAnswer {",
    "  color: Color; alpha: number;                      // 颜色、涂多浓",
    "  size_px: number;                                  // 线的粗细、点的大小、零件的大小",
    "  shape: \"solid\" | \"dashed\"                         // 线",
    "       | \"disc\" | \"ring\" | \"square\"                  // 点",
    "       | \"cone\" | \"box\" | \"sphere\" | \"half_sphere\" | \"ring\" | \"plane\" | \"flat_arrow\";   // 零件（user 12-15：把手的形状归画风，窄分辨率时可能得换）",
    "  occluded: \"hide\" | \"same\" | \"faint\";              // 被挡住时：不画 / 照画 / 淡淡地再画一遍（X 光开着才有第三种）",
    "  layer: number;                                    // 叠放次序",
    "  stage: \"content\" | \"after_post\";                  // 过不过后处理",
    "  resolution: \"render\" | \"native\";                  // 画面的像素 / 画布原分辨率",
    "  sorry?: string;                                   // 这个画风里看不清，是取舍（写一句为什么）",
    "}",
]) + 14
y = bullets(y, ["建议：这一节是提案的接口头（照家族的规矩，施工时形状变了回写这里）。state 那一格现状是三个颜色类型（把手、指着的把手、只有一种拖法时指着的），提成一格。"], STATUS["建议"])
y += 24

y = band(y, "三之三、几个例子", "「标准」「CRT Tron」两栏的数是现在程序里读到的；标「建议」的是现在没有、这个接口要能答的")
y = table(PAD, y, [("UX 交的", 300), ("标准的画风", 400), ("CRT Tron（线发光、面近黑）", 380), ("两色的画风（1-bit）", 432)], [
    ["edit_edge · 整份的边", "边线色 #2a2a2a · 跟线稿一样粗 · 实线 · 被挡住不画 · 跟内容", "线色（标准的深色在近黑的面上看不见）", "色板最暗的一色；像素格上 1 格宽"],
    ["edit_point · 整份的点", "墨色 #222 · 5 px 实心圆 · 排在后处理之后", "线色", "最暗的一色。建议：没选中 = 空心、选中 = 实心（两色里颜色分不开）"],
    ["selected · 某几行的边", "选中的蓝（画风的「选中的那一套」；本机选中色可以整组换）· 粗线", "画风写明的橙，不跟本机选中色", "画风写明，不跟本机选中色。建议：加粗或者虚线来分"],
    ["selected · 某几行的面", "现状：换面的材质槽（涂 / 染）。定了：那几张面再画一遍，选中的蓝、半透明，被挡住不画", "现状：面不涂，它的边亮成选中的边的颜色", "现状：涂黑之后点和边一起没了（工单第 78 件）。建议：只画边线，或者网点"],
    ["preselect · 自带坐标的三角形", "淡蓝 #6fa8dc · 涂 25% · 被挡住不画 · 压在面上面一层", "同标准", "建议：sorry（半透明会混出色板之外的颜色），改成只画边线"],
    ["gizmo · which x · part arrow_head", "X 轴的红 · 圆锥 · 不被模型挡 · 跟内容（像素画风里会被像素化）", "红绿蓝照旧（参考轴换成线色，把手不换）", "建议：排在后处理之后；画面很窄时圆锥换成方块"],
    ["gizmo · which x · state hot", "橙", "橙", "建议：两色里用加粗"],
    ["snap · which on_edge · 自带坐标的点", "橙 · 5 px 的小球 · 被挡住不画", "同标准", "建议：不同种类的吸附用不同的形状（方、圆、叉）"],
    ["area_select · 屏幕坐标的折线", "深灰 #666 · 1 px · 虚线 画 4 空 3 · 排在后处理之后 · 画布原分辨率", "同标准", "同标准（原分辨率，不受两色限制）"],
    ["soft_edge · 整份的软边", "深灰 #666 · 1 像素线 · 被挡住不画", "线色压暗一半", "建议：虚线（三维里的虚线渲染引擎还不会画）"],
]) + 30
# ---------- 四 ----------
y = band(y, "四、词表：UX 现在能说的全部", "读代码整理的；「现在走哪」是要收的起点")
y = table(PAD, y, [("族", 130), ("词", 500), ("几何从哪来", 190), ("现在走哪", 480), ("谁开关", 212)], [
    ["选区", "选中 / Active / 悬停的面；选中 / Active 的边；选中 / Active 的点", "某几行", "面、边 = 渲染引擎的标记槽（引擎里各有材质）；点 = 点的槽。颜色 = 画风的「选中的那一套」→ 主题色预设 → 本机选中色", "模式；叠加层"],
    ["选区", "外面变淡；刮擦将删；检查", "整份 / 某几行", "渲染引擎的标记槽", "叠加层"],
    ["选区", "选中的部件的外框；打开的组件的外框", "自带坐标", "辅助几何", "叠加层"],
    ["编辑叠加层", "编辑线；全部点；软边淡线", "整份", "一帧输入上各一格，另加「哪一层」「开没开」两格", "模式；叠加层"],
    ["被挡住的边", "X 光", "（是「被挡住时」那一格的开关）", "一帧输入上一个布尔，样子写死在渲染引擎里", "X 光"],
    ["把手", "变换的箭头、环、方块、中心、平面块（带哪根轴：X / Y / Z / 法向 / 等比 / 视线）；只有一种拖法的把手；指着的、拖着的", "自带坐标", "辅助几何", "叠加层"],
    ["吸附和引导", "吸附点（端点、中点、在边上、在面上、交点、推断、网格、步长、参考线）；引导线；锁轴线；卷尺；量角器；刀线", "自带坐标", "辅助几何", "叠加层"],
    ["预选和拾取", "预选；拾取高亮；将删", "自带坐标", "辅助几何（线、点、面各一行）", "叠加层"],
    ["屏幕坐标", "框选、套索的圈", "自带坐标（屏幕）", "辅助几何", "叠加层"],
    ["轴、字、网格", "原点的三根轴；「1 m」的字；地面网格", "自带坐标 / 渲染引擎自己画", "辅助几何；网格 = 一帧输入上单独一格，颜色在画风的环境里", "叠加层"],
]) + 14
y = bullets(y, [
    "开关三个：模式（MODE_FACES 的一格，绘制模式关编辑叠加层和选区的面、边、点）、视图设置的「叠加层」（关 = 全部不画）、X 光。建议：哪个开关管哪几族写成一张表，合成只在一处。",
], STATUS["建议"])
y += 30

# ---------- 五 ----------
y = band(y, "五、现在哪里不是这样（要收的）")
y = bullets(y, [
    "· 标记槽：渲染引擎的契约里写着「选中的边」「Active 的边」「刮擦将删」「检查」「外面变淡」，每个槽在引擎里有自己的材质。加一种标记要改引擎。",
    "· 选中色：渲染引擎有一个专门的口收「选中的那一套颜色」，自己定哪个槽用哪个。",
    "· 编辑叠加层：一帧输入上四格（开没开、编辑线、点、软边淡线），引擎里照「是不是正在编辑的那一层」分路。",
    "· 第 51 刀审查的三处借用，12-15 测过（屏幕和画风工单第 78 件）：选中的边跟着画风的「画哪些边」走 → 像素画风里选中的软边不亮；X 光下正在编辑的那一层被挡住的一半是灰色细线、不跟编辑线；编辑线粗细走哪条路由画风定。",
    "· 黑白的画风里（1-bit、卡西欧、GB）把手和选中的面糊成一团黑，点和线同色看不见（同一件）。",
    "· 点的样子写了两遍（两张表，数是抄的）；「选中」的颜色有三个来处。",
    "· 守卫圈的是老程序的目录：查「UX 里不出现颜色值和 GL 量」的那两条对新程序不起作用；查「引擎不认识 UX 的词」的那一条只查八个写死的词。",
], STATUS["现状"])
y += 30

# ---------- 六 ----------
y = band(y, "六、定了的和等测的")
y = bullets(y, [
    "· 把手的形状归画风（user 12-15：「算画风吧，因为窄分辨率的时候可能得换」）：UX 说是哪个零件，圆锥还是方块画风答。",
    "· 工单名 =「画风和 UX 之间的接口」（user 12-15）。",
    "· 对比度的检查只出建议、不拦，画风可以明写 sorry（user 12-15）。",
    "· 坐标轴、网格贴着面时算挡，必须真的在面前面才画；把手照旧不被模型挡（user 12-15：「同意」「反正我们有xray，要不就这样」）。",
    "· 刀表 = ai-docs/20261215-look-ux-interface-workorder.md（十一刀）。",
    "· 选中的面只走叠加层一边（那几张面再画一遍、半透明，材质不用配合）；接口里不留「面的渲染」那一格（user 12-15：「好」；小红帽那一轮测过：会透、有条纹的原因 v0.23.201 没了）。",
], STATUS["定了"])
y = bullets(y, [
    "· X 光开着时，被面挡住的坐标轴、网格要不要淡淡地画出来；重名的 hidden 改不改；外面变淡改成盖一层之后的样子。",
], STATUS["等定"])
y += 26
y = band(y, "不在这张图里的")
y = bullets(y, [
    "· 深度的做法：v0.23.201–205 已经换成「面的深度是真的、拿同一个点比」，老的偏移拆了（屏幕和画风工单第 73 件结案）。「共面时正在编辑的那一层赢」还在（别的层往后 3 档、不带坡度）。",
    "· 切口上的 boundary edge 不画轮廓（屏幕和画风工单第 72 件）。",
    "· 黑白像素的画风里点的毛病：还差 user 说一句看到的现象。",
])
y += 30

# ---------- 七 ----------
y = band(y, "七、施工的先后（建议）")
y = table(PAD, y, [("刀", 60), ("做什么", 900), ("画面", 190), ("动哪里", 362)], [
    ["1", "这张图批了之后并进《画风的定义》。", "不变", "只动文档"],
    ["2", "代码里立那一处：词表的类型、画风的函数；辅助几何现有的词照语义重排；两张点的表并掉、三个选中色收成一处；守卫圈到新程序。", "不变", "画风、用户态的交互外围"],
    ["3", "渲染引擎的标记槽、选中色的口、编辑叠加层的四格、被挡住的边，都改成从那个函数拿样子。第 51 刀审查的三处借用在这里修掉。", "应该不变，要看", "渲染引擎、总接线"],
    ["4", "选中的面改走叠加层。", "会变，要 user 看", "渲染引擎、画风"],
    ["5", "两色的画风里用形状区分；每族「跟内容 / 后处理之后」的开关和面板；对比度的建议单。", "会变，要 user 看", "渲染引擎、画风、视图设置"],
]) + 30

svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{y}" viewBox="0 0 {W} {y}" font-family="system-ui, -apple-system, \'PingFang SC\', \'Noto Sans CJK SC\', sans-serif">\n<rect width="100%" height="100%" fill="#fafafa"/>\n' + "\n".join(out) + "\n</svg>\n"
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "20261215-look-ux-interface-proposal.svg"), "w", encoding="utf-8").write(svg)
print("wrote", y)
