# 生成 ai-docs/golden/画风的定义.svg —— 画风的定义：存的一份画风怎么填满成引擎收的七条轴、每一帧颜色经过哪几步、每一步在哪个颜色空间里算、真机的校色数据从哪来。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Opus 5.5（user 12-15：「你做好的时候在catsup svg里面把整个流程给整理出来，叫做画风的定义，我以后会系统的整理」
#   「我估计会很乱，你只用画你知道的，然后别的我会让下一个agent去调查」「这个就是svg的意义」）。
# 只画这一次读代码、跑无头截图核实过的；没核实的标「待查」（橙字），已知不对、等定的标「问题」（红字）。要定的事记在屏幕和画风工单（ai-docs/20261214-screen-and-look-workorder.md）第 62–67 件。
# 每一格对过的：src/look/stored.ts（fillTemplate、resolveLook）、src/look/devices.ts、src/minccino/recipe/compile.ts、src/minccino/recipe/index.ts（recipePasses）、
#   src/minccino/providers/three/screen-pixel.ts（OUTLINE_FS 的 dither、UPSCALE_FS、GHOST_FS）、src/minccino/providers/three/render3.ts（render、captureRgba）。
# 第七节「目标的结构」= 2026-12-16 加（屏幕和画风工单第 81 件，Claude Fable 5.2）：材质和渲染纪元讨论定的五节、面的着色四档、渲染策略、判据、编辑辅助；现状和目标差在哪几处。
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
STATUS = {"查实": "#2e7d32", "待查": "#b04a00", "问题": "#c62828", "分支": "#1565c0",
          "定了": "#2e7d32", "建议": "#6a1b9a", "等定": "#c62828", "现状": "#7a4a00", "差": "#c62828"}   # 第二行只有第六、七节用
def box_h(b, w):
    h = 30
    if b.get("where"): h += len(wrap(b["where"], w - 24, WHERE)) * 15 + 4
    for p in b["body"]: h += len(wrap(p, w - 24, BODY)) * LH + 5
    return h + 8
def draw_box(b, x, y, w, h):
    dash = ' stroke-dasharray="6 4"' if b.get("dashed") else ""
    out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{b.get("fill", "#fff")}" stroke="{b.get("stroke", "#555")}" stroke-width="1.5"{dash}/>')
    text(x + 12, y + 22, b["title"], TITLE, "#111", "bold")
    if b.get("tag"): text(x + w - 12, y + 21, b["tag"], 11.5, STATUS.get(b["tag"], "#555"), "bold", "end")
    yy = y + 30
    if b.get("where"):
        for ln in wrap(b["where"], w - 24, WHERE):
            yy += 15; text(x + 12, yy - 3, ln, WHERE, "#7a4a00")
        yy += 4
    for p in b["body"]:
        fill = "#333"
        for k, c in STATUS.items():
            if p.startswith(k + "："): fill = c
        for ln in wrap(p, w - 24, BODY):
            yy += LH; text(x + 12, yy - 4, ln, BODY, fill)
        yy += 5
GAP = 18
def row(boxes, y, x0=PAD, width=W - 2 * PAD):
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - GAP * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) + GAP * (b.get("span", 1) - 1) for b in boxes]
    h = max(box_h(b, w) for b, w in zip(boxes, ws))
    x = x0
    for i, (b, w) in enumerate(zip(boxes, ws)):
        draw_box(b, x, y, w, h)
        if i < len(boxes) - 1 and b.get("arrow", True):
            ax = x + w + 2
            out.append(f'<path d="M{ax:.1f},{y + h / 2:.1f} l{GAP - 6},0 m-6,-5 l6,5 l-6,5" stroke="#555" stroke-width="1.6" fill="none"/>')
        x += w + GAP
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

y = 34
text(PAD, y, "三维 · 画风的定义", 24, "#111", "bold")
y += 22
for ln in [
    "一份画风 = 文件里存的几格（StoredLook）→ 照模板、环境预设、模拟屏幕填满 → 引擎收的七条轴（Look）→ 翻成引擎的旋钮（Recipe）→ 每一帧几遍着色器 → 画布 → 浏览器 → 人看的那块屏。",
    "这张图只画 2026-12-15 读代码、跑无头截图核实过的。绿 = 查实；橙 = 待查（下一轮调查的起点）；红 = 已知不对、等定；蓝 = 在分支 screen-color-calibration 上、没合进 main。要定的事在屏幕和画风工单第 62–67 件。",
    "第六节「画风和 UX 之间的接口」、第七节「目标的结构」不一样：这两节是定义，程序里还没有，颜色的意思写在各自开头。第一到四节画的是现在的样子；它和目标差在哪 = 7.6。",
]:
    y += 18; text(PAD, y, ln, 12.5, GRAY)
y += 26

# ---------- 一、填满 ----------
y = band(y, "一、存的一份画风怎么填满成七条轴", "每帧在总接线里做；纯函数，node 里能跑")
h = row([
    {"title": "文件里存的", "tag": "查实", "where": "视图的子模块 look（按编辑器场景各一份）、look_presets；src/look/stored.ts 的 StoredLook",
     "body": ["preset = 画风模板的名字；environment_preset = 环境预设、render_strategy = 渲染策略、theme_preset = 主题色预设的名字；device = 模拟屏幕的名字。", "别的格只写和跟的那一份不一样的参数（look 子模块 2.15.0 起）。"]},
    {"title": "画风模板", "tag": "查实", "where": "src/look/tree.ts 的叶子；fillTemplate",
     "body": ["点名环境预设、渲染策略、主题色预设、模拟屏幕；自己只填表面、抖动。", "一格取值的先后 = 文件写了的 → 这一节的预设 → 画风点名用哪个预设。"]},
    {"title": "环境预设", "tag": "查实", "where": "src/look/environments.ts",
     "body": ["一起填光源（灯跟不跟相机、方位、高度；或者天里的太阳）、环境（天、地面、遮蔽、背景色、网格色）、选中的那一套。"]},
    {"title": "渲染策略", "tag": "查实", "where": "src/look/render-strategies.ts",
     "body": ["一起填面的着色（四档）、线。"]},
    {"title": "模拟屏幕", "tag": "查实", "where": "src/look/devices.ts 的设备表；resolveLook",
     "body": ["填屏幕的七块：几档和色深、像素、面板、像素形状、辉光、残影秒数、塑料壳。", "每块不写 = 跟屏幕；面板的颜色可以选屏的配色（src/look/palettes.ts）。"]},
    {"title": "视图里另外两格", "tag": "查实", "where": "withScreenFill、withQuantCurve",
     "body": ["全屏（screen_fill）、色阶量化曲线（quant_curve）不进画风，交给引擎之前填进去。"]},
    {"title": "七条轴 → 旋钮", "tag": "查实", "where": "src/minccino/recipe/compile.ts 的 compileLook（唯一翻译的地方）",
     "body": ["引擎只收轴的值，不认识设备和画风的名字。", "颜色在这里全是 sRGB 的十六进制数（#rrggbb）。"]},
], y)
y += h + 30

# ---------- 二、每一帧 ----------
y = band(y, "二、每一帧颜色走过的几遍（走模拟屏幕那条路）", "src/minccino/recipe/index.ts 的 recipePasses；不走屏幕那条路时没有后面三遍，模型直接画到画布")
h = row([
    {"title": "① 画进小图", "tag": "待查", "where": "ground → scene → grid → aux，写进 lowres（8 位、最近邻，画面像素那么大）",
     "body": ["光源、面的着色、表面（材质色、贴图）、环境（天、地面、遮蔽）、线、网格、辅助几何。",
              "待查：模型那一遍写进小图的数是什么编码——代码里没看到明写；实测（线稿 × 不模拟 / GBA / PSP）色块的数和直接画到画布的同一个量级，所以后面几遍都把它当 sRGB 编码值。",
              "待查：色调映射（写实那几档）在哪一步、用哪一种（工单第 31、34 件）。"]},
    {"title": "② 描边 + 量化", "tag": "查实", "where": "screen-pixel.ts 的 OUTLINE_FS；开了辉光 = 走辉光合成那一遍（bloom.ts），不走这一遍",
     "body": ["背景色在这一遍补上（uBg = sRGB 数）。", "像素描边、结构线。",
              "量化（末尾的 dither）：有档数 = 照「暗 → 亮」的亮度（0.299 / 0.587 / 0.114，在编码值上）先过色阶量化曲线再分档；有色深 = 每通道收到几位（GBA 5 位、NDS 6 位），在编码值上收——这就是真机存的数。抖动 = 4×4 Bayer。",
              "待查：开了辉光时量化还做不做。"]},
    {"title": "③ 残影", "tag": "分支", "where": "screen-pixel.ts 的 GHOST_FS，在小图上和上一帧混",
     "body": ["液晶 = 混合；荧光粉 = 取亮的那个。", "main：混的是编码值。", "分支：先换成线性光（2.2）再混。"]},
    {"title": "④ 放大到画布", "tag": "查实", "where": "screen-pixel.ts 的 UPSCALE_FS",
     "body": ["面板（下一节）→ 像素形状（缝、回字格、按字分格）→ 屏自己的四角暗（屏幕的 vignette：照屏的那块矩形、在线性光里压，每种面板都一样；v0.23.183 起）→ 反射屏的室内光和窗框影 → 屏里四边压暗（壳的 depth）→ 塑料壳、圆角、盖着的几块。",
              "写进画布的就是 sRGB 编码值，没有再转换。"]},
    {"title": "⑤ 画布之后", "tag": "待查",
     "body": ["画布照 sRGB 交给浏览器；浏览器按系统的色彩管理换到人那块屏（iPad、Mac 是 P3）。", "待查：画布有没有标颜色空间、P3 屏上饱和度会不会被拉高。"]},
], y)
y += h + 30

# ---------- 三、面板 ----------
y = band(y, "三、面板：画面像素在屏上怎么发光", "UPSCALE_FS 里按 panel 分；数都是轴上的值，引擎里没有哪台机器的名字")
cols = [("面板", 170), ("哪几台", 220), ("怎么算", 640), ("在哪个空间", 240), ("状态", 242)]
rows = [
    ["none 不模拟", "无、手机这一类", "最近邻放大，什么都不加", "—", "查实"],
    ["backlit 带背光的液晶（main）", "GBA、NDS、PSP、文曲星", "黑抬 black + 褪色 mix(亮度, 颜色, saturation) × 背光偏色 tint × (1 − black)；缝 × (1 − 0.15 × 缝占的比例) 的 1/2.2 次方", "sRGB 编码值上（褪色的亮度权重 0.299 / 0.587 / 0.114）", "问题"],
    ["backlit 带背光的液晶（分支）", "同上", "2.2 伽马解码 → 色域 gamut（3×3）→ 褪色（亮度权重 0.2126 / 0.7152 / 0.0722）→ × tint 的光 → 漏光的黑 → 缝 → 2.2 编码。black、tint 的意思 = 全黑、全白的像素上屏时的颜色，两头和 main 一样", "线性光", "分支"],
    ["reflective_color 彩色反射屏", "屏的配色「GBA 原版（台灯下）」", "黑抬 + (褪到 0.82 的颜色)^1.15 × tint", "编码值上", "待查"],
    ["reflective_mono 单色反射屏", "GB、卡西欧、方块机、1602、12864、Nokia 5110", "通电程度 = 1 − 亮度；颜色 = 没亮的点 / 玻璃 → 亮的点；两档的屏一刀切；左上的点投影子；上亮下暗、一道斜的反光", "编码值上（亮度当通电程度）", "待查"],
    ["emissive_mono 自己发光的单色屏", "OLED、VFD", "同单色反射屏，没有影子和室内光", "编码值上", "待查"],
    ["crt_tv / crt_pc / crt_rgb", "老电视游戏机、DOS、VGA、街机 CRT", "色度横糊（电视）、电子束横向连续，然后换成光（2.2）：荧光粉的晕、越亮越粗的扫描线、荫罩，再换回来、抬一点关着的荧光屏的灰", "糊在编码值上，扫描线、荫罩在线性光", "查实"],
]
y = table(PAD, y, cols, rows) + 30

# ---------- 四、校色数据 ----------
y = band(y, "四、真机的校色数据", "色域矩阵 = libretro slang-shaders handheld/shaders/color（Pokefan531 实测，公有领域）；都在 2.2 伽马的线性光里乘，每一行加起来是 1（白点归到 D65）")
cols = [("屏", 130), ("数据", 520), ("出处", 520), ("用了没有", 342)]
rows = [
    ["GBA（SP 背光版）", "色域 sp101-color：R = 0.96 R + 0.11 G − 0.07 B；G = 0.0325 R + 0.89 G + 0.0775 B；B = 0.001 R − 0.03 G + 1.029 B；亮度 0.935", "libretro；偏色 #f0f4ff 略冷 = 爱好者站「a bit blue」、照片（没有实测）", "分支：色域用了，亮度没照搬（user 12-14「真机的暗、灰没必要照搬」）"],
    ["NDS（初代）", "色域 nds-color：R = 0.835 R + 0.27 G − 0.105 B；G = 0.10 R + 0.6375 G + 0.2625 B；B = 0.105 R + 0.175 G + 0.72 B；亮度 0.905", "libretro；偏色 #fffaf2 略暖 = libretro 论坛有人用色度计量（白比 6500K 略暖）", "分支：用了；蓝偏青、黄偏橙粉，和 user 喜欢的现状差很多 → 工单第 62 件"],
    ["DS Lite", "色域 dslite-color：接近 sRGB（对角 0.93 / 0.90 / 1.022）；亮度 0.935", "libretro", "没用（工单第 62 件的一个选项）"],
    ["PSP-1000", "色域 psp-color：R = 0.965 R + 0.185 G − 0.15 B；G = 0.0425 R + 0.79 G + 0.1675 B；B = 0.0175 R + 0.01 G + 0.9725 B；亮度 0.87", "libretro；另一份 = 私仓 PSP prepare 的实测（灰阶近 sRGB、黑 0、白不削、淡色要提 1.5 倍）", "main：褪色 1/1.5（私仓那份）；分支：换成 libretro 的色域、褪色 1 → 工单第 63 件"],
    ["GB Micro、GBC、原版 GBA", "gbMicro-color、gbc-color、gba-color（原版 GBA 和 GBC 是同一组数）", "libretro", "没用"],
    ["卡西欧、12864、1602……", "两色 = 照片取色、读书 / 小黑屋的色表", "设备表 src/look/devices.ts 文件头", "没有实测"],
    ["文曲星彩屏", "没有资料", "user 12-14「不应该偏黄，然后平艳一点」", "分支上同一个 saturation 1.15 在线性光里更艳 → 工单第 64 件"],
]
y = table(PAD, y, cols, rows) + 30

# ---------- 五、没核实的 ----------
y = band(y, "五、这一次没核实的（下一轮调查从这里起）")
for ln in [
    "· 模型那一遍写进小图的编码（三维内置的材质是不是全在编码值上算光照、贴图是不是被解码成线性再没编回去）。",
    "· 不走屏幕那条路时（直接画到画布）three 的输出颜色空间、色调映射，和走屏幕那条路是不是同一套。",
    "· 辉光（bloom.ts，半浮点）在哪个空间叠、开了辉光时量化做不做。",
    "· 选中的标记、叠加层、网格的颜色在屏幕那条路上过不过面板（看截图像过了）。",
    "· 浏览器那一侧：画布的颜色空间、P3 屏。",
    "· 截图脚本 scripts/probe-screen-preview.mts 自带的测试模型现在建不起来（脚本自己登记的命令过不了 APIRegistry 的检查；工单第 67 件）。",
]:
    y += 20; text(PAD, y, ln, 12.5, "#333")
y += 30

# ---------- 六、画风和 UX 之间的接口 ----------
# 2026-12-15 从提案图 ai-docs/20261215-look-ux-interface-proposal.gen.py（Claude Fable 5.2）并进来（接口工单第 1 刀，Claude Opus 5.5）；以后改这里，提案图留作经过。
# 2026-12-16 接口工单第 3 刀（Claude Fable 5.2）：6.1、6.4、6.5、6.7、6.8 照做出来的样子回写。
# 「现状」几处照当天的代码重对过：src/look/aux.ts、points.ts、themes.ts、environments.ts，src/minccino/contract/render-provider.ts，
#   src/minccino/providers/three/render3.ts（markHex、hiddenPixelMat）、line-visibility.ts，src/app/boot.ts（一帧的输入），test/aux-look-guard.test.ts、minccino-vocabulary.test.ts。
def bullets(y, lines, fill="#333"):
    for ln in lines:
        for i, part in enumerate(wrap(ln, W - 2 * PAD - 10, 12.5)):
            y += 19; text(PAD + (0 if i == 0 else 14), y, part, 12.5, fill)
    return y

out.append(f'<line x1="{PAD}" y1="{y:.1f}" x2="{W - PAD}" y2="{y:.1f}" stroke="#b58900" stroke-width="3" stroke-dasharray="12 6"/>')
y += 22
text(PAD, y + 16, "六、画风和 UX 之间的接口", 20, "#111", "bold")
y += 24
for ln in [
    "UX = 把手（gizmos）、叠加层、选择、吸附和引导。目的：把画风的变动和 UX 隔开——UX 加一样东西不改渲染引擎，画风以后装进材质、管线、光照也不用管 UX。",
    "虚线以下是定义（要成为的样子）。那一处 = src/look/ux/（接口工单第 3 刀，2026-12-16 立）：words.ts 词表的类型 · facts.ts 画风的几样事实 · answer.ts 画风的函数 · to-engine.ts 翻成渲染引擎现在收的样子。施工 = ai-docs/20261215-look-ux-interface-workorder.md（接口工单）。",
    "这一节的颜色：绿「定了」= user 说定的；紫「建议」= Fable 建议、user 没逐条回；棕「现状」= 现在程序里的样子；红 = 现在和定义不一样、没定的。",
]:
    y += 18; text(PAD, y, ln, 12.5, GRAY)
y += 26

# ---------- 一 ----------
y = band(y, "6.1 三方各知道什么", "概念的接口：只定两头交什么，不定谁来画")
h = row([
    {"title": "UX：只说「是什么」", "tag": "定了", "dashed": True, "body": [
        "交的一项 = 一个词 + 几何从哪来（6.2）。",
        "不带颜色值、像素数、材质的名字、深度怎么比。",
        "不替画风合并词：现在同色的两样（选中的边、选中的点）也交两个词。",
        "谁能交：交互、工具的底座、「选」、模式表。"]},
    {"title": "画风的函数：词进，几格答案出", "tag": "定了", "dashed": True, "body": [
        "概念的接口，可以是画风管的一个小类。",
        "建议：代码里是真的一处（一个词表的类型 + 一个函数），UX 往渲染引擎交东西只有这一条路。",
        "谁和谁用同一个颜色，只写在这里。",
        "它向画风别的部分只要几样事实（facts.ts，这一摊里只有它读画风的值）：背景色、线是不是发光和线色、有没有色板、画风推荐的选中的那一套。画风理成五节时只改这一个文件。",
        "盖的先后：标准的答案 → 照这几样事实推 → 画风推荐的选中的那一套 → 本机的选中色（那一套标了 keep 的不换）。"]},
    {"title": "渲染引擎：只认图元和 GL 量", "tag": "定了", "dashed": True, "arrow": False, "body": [
        "收的 = 一串画好样子的图元：颜色值、粗细、形状、深度怎么比、叠放次序、哪一遍、哪个分辨率。",
        "UX 的词一个都不认识：没有「选中」「Active」「编辑线」「把手」这些名字，没有为它们专门开的格。",
        "要它改的只有一种时候：要一种它还不会画的图元或者画法。",
        "现状：「正在编辑的是哪一层」这一句事实留着（共面时谁赢）；深度的做法不在这次的范围里。"]},
], y)
y += h + 30

# ---------- 二 ----------
y = band(y, "6.2 UX 交的一项：一个词 + 几何从哪来", "词 = 语义，闭集；可以带一个限定（哪根轴、哪种吸附）")
y = table(PAD, y, [("几何从哪来", 330), ("意思", 560), ("哪些词用", 622)], [
    ["自带坐标", "世界里的线、点、三角形、标记物；屏幕坐标的折线；一行字。", "把手、吸附和引导、预选和拾取、框选的圈、外框、轴和字"],
    ["指着一份摆放的面、边、点的某几行", "不带坐标；画的人去模型那一份几何里取这几行。", "选中、Active、悬停的面 / 边 / 点；将删；检查"],
    ["指着一份摆放的全部边、全部点、全部软边", "不带坐标、不带行号；整份。", "编辑线、点、软边淡线；外面变淡"],
]) + 14
y = bullets(y, ["建议：词是语义（「预选」），图元是线、点还是面由交来的几何定。现状：辅助几何的词是按图元分的，「预选」要在线、点、面三张表里各写一行。"], STATUS["建议"])
y += 30

# ---------- 三 ----------
y = band(y, "6.3 画风对每个词答同样的几格")
y = table(PAD, y, [("格", 190), ("答什么", 640), ("状态", 70), ("说明", 612)], [
    ["颜色", "一个颜色值。标准的答案写成相对画风的事实（比背景深、比面亮、用线色），不写死一个数。", "建议", "现状：两级——词 → 颜色类型（四十几个）→ 底色（十种彩色、五级灰）。两个词指到同一个底色 = 对齐。"],
    ["粗细、大小", "手感像素（6.8）。", "现状", "辅助几何的表里每行都有。"],
    ["形状、线型", "点：实心 / 空心 / 方；线：实线 / 虚线；面：涂多浓。", "建议", "两色的画风里颜色分不开选中和没选中，只能靠这一格。空心的点、三维里的虚线渲染引擎还不会画。"],
    ["被挡住时", "不画 / 照画 / 淡淡地再画一遍；另加一格「贴着面时算露还是算挡」。", "建议", "v0.23.201 起三档是同一个判断（拿线上的同一个点和面的平面比；不画 = 照判断，照画 = 不判断，淡淡再画 = 判断反过来）。模型的线、辅助几何的线、坐标轴、网格都接上了。贴着面时：内容的线算露；坐标轴、网格算挡，必须真的在面前面才画（user 12-15 定；接口工单第 2 刀）；把手照旧不被模型挡。"],
    ["叠放次序", "谁压在谁上面。", "现状", "v0.23.201 起线不写深度、线和线之间不比深度，谁盖谁只看这一格。"],
    ["画在哪一步", "跟内容一起（描边、量化、抖动都过）/ 量化之后（还是画面的像素，颜色不受屏限制）/ 屏幕之后（画布的分辨率）。", "现状", "把手、点线面各由人选一档，缺省自动（视图的编辑辅助）；自动怎么定 = 6.8。外面变淡跟内容一起，框选的圈在屏幕之后。"],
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
y = band(y, "6.4 接口头（字段）", "第 3、4、5 刀做出来的样子（src/look/ux/）；后面几刀形状变了回写这里")
y = code(y, [
    "// ---- UX 交的（words.ts；UX 只 import 这个文件、只拿类型）----",
    "type UxWord  = \"selected\" | \"active\" | \"hover\" | \"scrub\" | \"warn\"                  // 选区（scrub = 刮擦将删）",
    "             | \"edit_edge\" | \"edit_point\" | \"soft_edge\"                            // 编辑叠加层",
    "             | \"preselect\" | \"pick\" | \"remove\"                                     // 预选和拾取",
    "             | \"gizmo\" | \"snap\" | \"lock_axis\"                                      // 把手、吸附和引导",
    "             | \"selection_box\" | \"layer_box\" | \"area_select\"                       // 外框、框选",
    "type UxWhich = \"x\" | \"y\" | \"z\" | \"single\" | \"uniform\" | \"view\" | \"center\"            // 把手、锁轴线：哪根轴（single = 只有一种拖法的把手）",
    "             | \"endpoint\" | \"on_edge\" | \"on_face\" | \"inferred\"                       // 吸附：哪一种",
    "interface UxTone { which?: UxWhich; state?: \"idle\" | \"hot\" }                         // hot = 指着或者拖着",
    "type UxItem =                                                                      // 自带坐标的五种 + 指着一份摆放的（第 4 刀；涂的面、外面变淡第 6 刀起也是）",
    "  | { geometry: \"lines\";  word; part?: \"shaft\" | \"ring\" | \"center_mark\"; positions; tone? | tones? }   // tones = 每段一份",
    "  | { geometry: \"points\"; word; positions; tone? }",
    "  | { geometry: \"faces\";  word; part?: \"flat_arrow_head\"; positions; tone? }",
    "  | { geometry: \"solid\";  word; part: \"arrow_head\" | \"scale_handle\" | \"center\" | \"plane_handle\"; at; size; orient?; tone? }   // 把手的零件：长什么形状画风答",
    "  | { geometry: \"screen_path\"; word; points; closed }",
    "  | { geometry: \"placement\"; word; placement: { pool; id }; element: \"edges\" | \"smooth_edges\" | \"points\" | \"faces\" | \"look_lines\"; rows? }   // look_lines = 画风自己画在上面的线；不带坐标：照那份摆放现在的几何画；rows 不给 = 全部",
    "",
    "// ---- 画风答的（answer.ts）----",
    "function uxLookOf(facts: LookFacts, prefs: UxPreferences, switches: UxSwitches): { answer(q: UxQuery): UxAnswer; key; auto_tier(feel_per_render_pixel); blinks(word) }",
    "interface UxQuery  { word; primitive: \"line\" | \"point\" | \"face\" | \"solid\" | \"screen_line\"; part?; which?; state?; feel_per_render_pixel?; phase? }   // feel_per_render_pixel = 一个渲染像素有多少个手感像素",
    "interface LookFacts { background; glow_line: Color | null; palette: Color[] | null; selection; selection_in_color; shades; pixelated; screen_pixels; screen_short_side }   // facts.ts",
    "interface UxPreferences { selection: DeviceSelection | null }                      // 本机的选中色",
    "interface UxSwitches { reveals_occluded: readonly UxWord[]; tier_group(word); tiers: { gizmo; element } }                       // 视图的编辑辅助：哪些词的线被挡住的那一段也画（X 光）",
    "interface UxAnswer {",
    "  color: Color; alpha?: number;                     // 颜色、涂多浓",
    "  size_px?: number;                                 // 线的粗细、点的大小（实心的零件多大是 UX 给的世界长度）",
    "  shape: \"solid\" | \"dashed\"                         // 线（dash_px = 画几个像素、空几个）",
    "       | \"disc\" | \"ball\"                            // 点：平的圆点 / 小球",
    "       | \"fill\" | \"outline\"                         // 面：涂 / 不涂、画它那一圈边（Tron）",
    "       | \"cone\" | \"box\" | \"half_sphere\" | \"plane\" | \"pixel_square\";   // 零件（pixel_square = 数着渲染像素画的方块，size_cells 格）",
    "  occluded: \"hide\" | \"same\" | \"faint\"; occluded_alpha?;   // 被挡住时：不画 / 照画 / 那一段淡淡地画（涂多浓；X 光开着时线的词答这一档）",
    "  layer?: number;                                   // 叠放次序",
    "  pass: \"with_content\" | \"after_quantize\" | \"after_screen\"; // 跟内容一起 / 量化之后（还是画面的像素）/ 屏幕之后",
    "  nudge?: number;                                   // 点往相机拉多少（现在的引擎画点要的数）",
    "  replaces_look_lines?: boolean;                    // 指着一份摆放的边：这一样画着的那份摆放上画风的线不画（编辑线 = true）",
    "}",
]) + 14
y = bullets(y, [
    "和提案不一样的地方：词表只收新程序现在有人交的词（刀线、卷尺、量角器、原点的轴、「1 m」的字新程序没有人交）；状态只有指着没有；事实里没放面的明暗（现在没有答案用它，第 10 刀要时加），一个画面像素多大是这一帧的事、不算画风的事实；sorry、空心的点、三维里的虚线还没有（第 8、10 刀）。",
    "这一刀标准的答案只有现成的几条是照事实写的（线发光时用线色、有色板时用最暗的一色、选中的那一套）；别的还是底色的常数，因为这一刀要求画面不变。",
], STATUS["现状"])
y += 24

y = band(y, "6.5 几个例子", "「标准」「CRT Tron」两栏的数是现在程序里读到的；标「建议」的是现在没有、这个接口要能答的")
y = table(PAD, y, [("UX 交的", 300), ("标准的画风", 400), ("CRT Tron（线发光、面近黑）", 380), ("两色的画风（1-bit）", 432)], [
    ["edit_edge · 整份的边", "边线色 #2a2a2a · 跟线稿一样粗 · 实线 · 被挡住不画 · 跟内容", "线色（标准的深色在近黑的面上看不见）", "色板最暗的一色；像素格上 1 格宽"],
    ["edit_point · 整份的点", "墨色 #222 · 5 px 实心圆 · 排在后处理之后", "线色", "最暗的一色。建议：没选中 = 空心、选中 = 实心（两色里颜色分不开）"],
    ["selected · 某几行的边", "选中的蓝（画风的「选中的那一套」；本机选中色可以整组换）· 粗线", "画风写明的橙，不跟本机选中色", "画风写明，不跟本机选中色。建议：加粗或者虚线来分"],
    ["selected · 某几行的面", "现状：换面的材质槽（涂 / 染）。定了：那几张面再画一遍，选中的蓝、半透明，被挡住不画", "现状：面不涂，它的边亮成选中的边的颜色", "现状：不抖动的涂成墨，点和边一起没了（屏幕和画风工单第 78 件）；抖动的涂灰、抖成网点。建议：只画边线，或者网点"],
    ["preselect · 自带坐标的三角形", "淡蓝 #6fa8dc · 涂 25% · 被挡住不画 · 压在面上面一层", "同标准", "建议：sorry（半透明会混出色板之外的颜色），改成只画边线"],
    ["gizmo · which x · part arrow_head", "X 轴的红 · 圆锥 · 不被模型挡 · 跟内容（像素画风里会被像素化）", "现状：线色（12-02 把手改读参考轴那一套之后，把手的三根轴跟着参考轴一起换成了线色；这之前写的是红绿蓝照旧，哪个对等 user 看）", "建议：排在屏幕之后；画面很窄时圆锥换成方块"],
    ["gizmo · which x · state hot", "橙", "橙", "建议：两色里用加粗"],
    ["snap · which on_edge · 自带坐标的点", "橙 · 5 px 的小球 · 被挡住不画", "同标准", "建议：不同种类的吸附用不同的形状（方、圆、叉）"],
    ["area_select · 屏幕坐标的折线", "深灰 #666 · 1 px · 虚线 画 4 空 3 · 排在后处理之后 · 画布原分辨率", "同标准", "同标准（原分辨率，不受两色限制）"],
    ["soft_edge · 整份的软边", "深灰 #666 · 1 像素线 · 被挡住不画", "线色压暗一半", "建议：虚线（三维里的虚线渲染引擎还不会画）"],
]) + 30
# ---------- 四 ----------
y = band(y, "6.6 词表：UX 现在能说的全部", "读代码整理的；「现在走哪」是要收的起点")
y = table(PAD, y, [("族", 130), ("词", 500), ("几何从哪来", 190), ("现在走哪", 480), ("谁开关", 212)], [
    ["选区", "选中 / Active / 悬停的面；选中 / Active 的边；选中 / Active 的点", "某几行", "边、点 = 照一份摆放画的辅助几何；涂的面也是（第 6 刀）。颜色 = 选中的那一套（文件写的 → 主题色预设 → 环境预设推荐的），本机的选中色盖在最上面，标了 keep 的不换", "模式；叠加层"],
    ["选区", "外面变淡（面、画风自己的线）；刮擦将删；检查", "整份 / 某几行", "照一份摆放画的辅助几何（刮擦将删、检查新程序还没有人交）", "模式；叠加层"],
    ["选区", "选中的部件的外框；打开的组件的外框", "自带坐标", "辅助几何", "叠加层"],
    ["编辑叠加层", "编辑线；全部点；软边淡线", "整份", "一帧输入上各一格，另加「哪一层」「开没开」两格", "模式；叠加层"],
    ["被挡住的边", "X 光", "（是「被挡住时」那一格的开关）", "正在编辑的那一层 = 画风的函数答；别的摆放上内容自己的线 = 一帧输入上一个布尔，样子在渲染引擎里", "X 光"],
    ["把手", "变换的箭头、环、方块、中心、平面块（带哪根轴：X / Y / Z / 法向 / 等比 / 视线）；只有一种拖法的把手；指着的、拖着的", "自带坐标", "辅助几何", "叠加层"],
    ["吸附和引导", "吸附点（端点、中点、在边上、在面上、交点、推断、网格、步长、参考线）；引导线；锁轴线；卷尺；量角器；刀线", "自带坐标", "辅助几何", "叠加层"],
    ["预选和拾取", "预选；拾取高亮；将删", "自带坐标", "辅助几何（线、点、面各一行）", "叠加层"],
    ["屏幕坐标", "框选、套索的圈", "自带坐标（屏幕）", "辅助几何", "叠加层"],
    ["轴、字、网格", "原点的三根轴；「1 m」的字；地面网格", "自带坐标 / 渲染引擎自己画", "辅助几何；网格 = 一帧输入上单独一格，颜色在画风的环境里", "叠加层"],
]) + 14
y = bullets(y, [
    "开关三个：模式（绘制模式关编辑叠加层、选区的面边点、外面变淡；选中的部件的外框照画）、视图设置的「叠加层」（= 只看成品，关 = 编辑器专用的全部不画）、X 光。哪个开关管哪几族是一张表，合成只在一处 = src/user-space/interaction/edit-aids.ts（第 7 刀）。",
], STATUS["建议"])
y += 30

# ---------- 6.7 ----------
y = band(y, "6.7 现在的程序和这一节不一样的地方", "照 2026-12-15 的代码；每条后面是接口工单里收它的那一刀")
y = bullets(y, [
    "· 标记槽〔第 5、6 刀收了〕：渲染引擎没有标记了，契约和面的 shader 里没有选中、悬停、变淡；画风的值里选中的那一套（marks）还住在渲染引擎的契约文件 look.ts（屏幕和画风工单第 92 件退掉）。",
    "· 〔第 5 刀收了〕选中色只在画风的函数里合成（画风推荐的 → 本机的选中色）；渲染引擎没有选中色的口了。",
    "· 〔第 6 刀收了〕选中的面 = 盖一层、垫在线底下；涂多浓、涂还是亮一圈边由画风的函数答（两色的涂实，线发光的亮边，别的一半）。",
    "· 编辑叠加层：一帧的输入上四格（editOverlay、editLineLook、pointLook、softEdgeLook），引擎里照「是不是正在编辑的那一层」分路（第 4 刀）。",
    "· 〔第 4、5 刀收了〕选中的软边在像素画风里亮了；X 光下被挡住的那一半跟它那条线自己的颜色，软边也画。选中的边多粗还是跟线稿粗细走、不是函数答的一个数。",
    "· 被挡住的边：正在编辑的那一层〔第 5 刀收了〕；别的摆放上内容自己的线还是一帧输入上的一个布尔（hiddenEdges），样子在渲染引擎里（Tron 的归线那一格）。",
    "· 〔第 3 刀收了〕点的样子、「预选」在线、点、面的样子现在只在画风的函数里（answer.ts 的 STYLES）；src/look/points.ts 没了，src/look/aux.ts 只剩老程序用。",
    "· 〔第 9 刀收了〕黑白的画风里把手和选中的面画在量化之后，颜色留得住；〔第 8 刀收了〕人选了「像素化并量化」时靠形状分：GB、1-bit 静止（网点、镶边），卡西欧和更小的屏闪。",
    "· 守卫：〔第 3 刀收了〕新程序里说词的文件不出现颜色值和 GL 量、画风的函数只有总接线叫、只有 facts.ts 读画风的值 = test/look-ux-guard.test.ts。查「引擎不认识 UX 的词」的两条（aux-look-guard、minccino-vocabulary）各查一串写死的词，〔第 6 刀加了一条〕渲染引擎的代码里不出现选中、悬停、变淡、标记。",
], STATUS["问题"])
y += 30

# ---------- 6.8 ----------
y = band(y, "6.8 两个单位：手感像素和渲染像素", "user 2026-12-16：「窗口大小不得进入任何3d。屏的大小是唯一真相」；两个都只由屏定")
y = table(PAD, y, [("单位", 200), ("管什么", 420), ("量的是哪些", 520), ("唯一的主人", 372)], [
    ["手感像素（屏高的 1/800）", "手感：抓不抓得到。1602、VFD 这种特别矮的屏 = 从 16:9 的屏上裁下来的一条，照没裁之前的屏高算。", "把手多大；拾取、吸附、点和拖的容差。换模拟屏幕、换画风都不动它们。细的在《交互的规则》四之二。", "手感表 src/controller/feel.ts"],
    ["渲染像素（屏的一格）", "看不看得清：一样东西分到几格。", "一格多少个手感像素 = 屏高 ÷ 行数，是屏自己的数。窗口只定一格放大成几个设备像素，永远整数倍。", "src/minccino/screen-layout.ts"],
    ["相遇的地方", "把手的「自动」：旋转环的直径 ÷ 一格多大 = 占几格；不到 12 格 = 不像素化。", "一块屏只有一个答案，窗口多大都不换档。64 行的屏（LowRez 64、卡西欧）约 9 格。", "画风的函数 src/look/ux/answer.ts"],
]) + 14
y = bullets(y, [
    "· 要知道一样东西在屏上看不看得清 = 拿它的手感像素大小除以一格多大；不从短边、总格数去猜（v0.23.238、239 猜过两次）。",
    "· 窗口只定两件事：屏摆在画布的哪里、一格放大成几个设备像素（整数）。3D 不读窗口的尺寸；二维界面照旧用窗口（守卫 test/screen-viewport-guard.test.ts）。",
    "· 点线面贴着模型，没有自己的大小可除：它的「自动」看屏本身（少于 64 × 64 格 = 不像素化）。",
], STATUS["定了"])
y += 26

# ---------- 6.9 ----------
y = band(y, "6.9 user 定了的和没定的", "原话在 ai-docs/20261215-look-ux-interface-workorder.md 第二节")
y = bullets(y, [
    "· 概念的接口，不是一个系统的接口；可以是画风管的一个小类。UX 说词和几何从哪来，画风是一个函数，谁和谁同色只在画风里，渲染引擎只认图元和 GL 量。",
    "· 把手的形状归画风：UX 说是哪个零件，圆锥还是方块画风答。",
    "· 选中的面只走叠加层一边（那几张面再画一遍、半透明，材质不用配合）；接口里没有「面的渲染」那一格。",
    "· 坐标轴、网格贴着面时算挡；把手照旧不被模型挡。",
    "· 对比度的检查只出建议、不拦；画风可以明写 sorry。",
], STATUS["定了"])
y = bullets(y, [
    "· 没定：X 光开着时，被面挡住的坐标轴、网格要不要淡淡地画出来；hiddenEdges（被挡住的边）和 hiddenLines（人藏起来的边）重名，改不改、叫什么；外面变淡改成盖一层之后的样子。",
], STATUS["等定"])
y = bullets(y, [
    "· 12-15、12-16 材质和渲染纪元的讨论定的（屏幕和画风工单第 81–95 件）和这一节的关系：画风理成五节（环境 / 材质覆盖 / 渲染 / 显示变换 / 屏幕）= 这里只改 facts.ts；主题色拿出画风 = 选中的那一套只由画风推荐、本机的选中色盖（第 92 件）；编辑辅助（只看成品、X 光、网格和坐标轴）住视图、在画风外面 = 6.6 的开关表住视图（接口工单第 7 刀）；把手和选区默认排在屏幕之后、跟内容可选 = 「过不过后处理」那一格多一档「排在屏幕之后」（接口工单第 9 刀）。",
], STATUS["定了"])
y += 26

# ---------- 七、目标的结构 ----------
# 2026-12-16 加（屏幕和画风工单第 81 件，Claude Fable 5.2）。「定了」的出处 = ai-docs/talks/20261215-material-render-epoch-environment-vs-rendering.md 开头「现在的理解」和用语规范 G22–G31；
#   「现状」「差」照当天的代码对过：src/minccino/contract/look.ts（lighting 的五种 kind、surface 的三种 kind、environment 的 override、LookSky.exposure）、src/look/environments.ts、themes.ts、
#   src/user-space/interaction/view-settings.ts（renderPage：环境、渲染、显示变换、屏幕、主题色五节；叠加层的开关）；每片画风落在哪一档 = 那一页讨论记录里「调查的结果」（读代码，没截图）。
out.append(f'<line x1="{PAD}" y1="{y:.1f}" x2="{W - PAD}" y2="{y:.1f}" stroke="#b58900" stroke-width="3" stroke-dasharray="12 6"/>')
y += 22
text(PAD, y + 16, "七、目标的结构", 20, "#111", "bold")
y += 24
for ln in [
    "材质和渲染纪元（2026-12-15 / 16 的讨论）定的结构：画风下面五节、面的着色四档、渲染策略、三条判据、编辑辅助在画风外面。只定了规则和结构，不设计持久化；数据契约到材质纪元重做。",
    "这一节是定义（要成为的样子）；施工 = 屏幕和画风工单第 82–95 件（第 82 件做了）。原话和每一轮的经过 = ai-docs/talks/20261215-material-render-epoch-environment-vs-rendering.md；词 = 用语规范 G22–G31。",
    "这一节的颜色：绿「定了」= user 说定的；紫「建议」= Fable 的说法、user 没拍；棕「现状」= 现在程序里的样子；红「差」= 现状和目标不一样的地方，括号里是收它的那一件；红「等定」= 没定的。",
]:
    y += 18; text(PAD, y, ln, 12.5, GRAY)
y += 26

y = band(y, "7.1 画风下面五节，照管线的先后", "作品的数据一份不动，换画风只换怎么看；用处只有一个 = 外观开发（look development），定成品的样子")
h = row([
    {"title": "① 环境", "tag": "定了", "dashed": True, "body": [
        "虚拟世界里有什么。一份 volume 的内容：背景或天空盒、环境光、无穷远的光、雾、天气、后处理有什么（bloom、曝光）。",
        "物体上绑的灯和粒子不算环境，画风覆盖时不动。不用 world 这个词。",
        "现状：环境预设填光源（light）、环境（天、地面、遮蔽、背景色、网格色）两格，另带一套推荐的选中色。",
        "差：遮蔽在这一节，要搬去渲染的阴影（第 87 件）。",
        "差：背景和环境光是同一格（天），要分成两格（第 90 件）。",
        "差：后处理没有自己的格：天的曝光在天里，内容的 bloom 借屏幕的辉光那一格（第 86 件）。"]},
    {"title": "② 材质覆盖", "tag": "定了", "dashed": True, "body": [
        "material override。不盖，或者全部换成一种材质（粘土、铸铜）。",
        "现状：没有这一节。覆盖成哪种材质（表面的 kind = override，金属度、表面层、倒角）和「一件一色」「显示贴图」同在表面（surface）一格，由画风模板填；白模、几种金属是画风的叶子。",
        "差：表面那一格要拆——覆盖成哪种材质归这一节、做成这一节的预设；一件一色、显示贴图归渲染（第 88 件）。"]},
    {"title": "③ 渲染", "tag": "定了", "dashed": True, "body": [
        "怎么把上面的信息变成画面。里面 = 面的着色（7.2）、线、阴影（遮蔽在这里）、边缘。",
        "这一节的预设 = 渲染策略（7.3）。渲染可以读屏幕声明的色板。",
        "现状：视图设置里有「渲染」一节，标题行右边选渲染策略（src/look/render-strategies.ts，填面的着色、线）；表面、显示贴图还由画风模板自己填。",
        "差：阴影那一格（第 87 件）；边缘硬不硬、贴图取样（第 91 件）；读屏幕的色板（第 85 件）；表面要拆（第 88 件）。"]},
    {"title": "④ 显示变换", "tag": "定了", "dashed": True, "body": [
        "display transform。把渲染出来的画面变成这块屏吃得下的信号：色阶量化曲线、抖动、以后的色调映射。",
        "现状：视图设置里有「显示变换」一节，在渲染和屏幕之间：抖动（画风模板填）、色阶量化曲线（视图的 quant_curve，不进任何预设；影子照色板画的屏上它是面的前处理，别的屏在这里过）。",
        "差：色调映射归不归这里还没定（第 86 件）。"]},
    {"title": "⑤ 屏幕", "tag": "定了", "dashed": True, "arrow": False, "body": [
        "吃什么信号（色板、档数、色深）、分辨率、面板的物理。",
        "屏幕对渲染无知，收的是 RGB。",
        "现状：屏幕预设（模拟屏幕）填这几块，已经在位。",
        "差：辉光一格两用——面板自己的晕留在这里，画面内容的 bloom 归环境里的后处理（第 86 件）。"]},
], y)
y += h + 14
y = bullets(y, [
    "· 定了：用法三级 = 选画风（粗）→ 换每一节的预设（细）→ 调节里面的格（更细）；预设带子预设，改了就是自己的；一个作品存的几份样子地位平等。映射为主，材质里自己写的 fallback 为辅。",
    "· 定了：主题色不是画风的一节，拿出画风，用画风推荐的。现状：视图设置的「编辑视图」页里还有「主题色」一节（主题色预设 + 本机的选中色）→ 第 92 件。",
], STATUS["定了"])
y += 30

y = band(y, "7.2 面的着色四档", "渲染那一节里的一格；不说「卡通渲染」「写实」")
y = table(PAD, y, [("档", 190), ("意思", 380), ("现在哪几片画风落在这一档（读代码，没截图）", 470), ("现在代码里怎么写的；差在哪", 472)], [
    ["shadeless（无明暗）", "面只有自己的颜色。", "像素描边、LowRez64、1-bit 两片、卡西欧、1602、12864、OLED、Nokia 5110、VFD、方块机。CRT Tron 挂名轮廓光，shade、rim 都是 0。", "kind = shadeless。差：Tron 还是 rim（第 89 件）。"],
    ["分阶光照", "明暗分成几档；二阶 = 亮面和影子两档。", "一片都没有。", "kind = quantized（第 82 件起是真的分阶）；渲染策略「像素画三渲二」= 二阶。差：GB、GBA 和更小的屏先试它（第 83 件）。"],
    ["固定管线光照", "平滑的明暗。开关：ambient、diffuse、specular、球面贴图。", "线稿、GBA、文曲星彩屏、老电视（正反两面一样亮的那一种）；GB、NDS、剪纸（背着灯的一面最暗的那一种；NDS 影子的偏色是纯白，画面上看不出明暗）。", "kind = fixed_function，falloff 分这两种。差：specular、球面贴图没有格。"],
    ["全量渲染", "照材质设定的画，不做变化；降档归财政部。", "写实、白模、三种金属、PSP、DOS、VGA", "kind = standard。"],
]) + 14
y = bullets(y, [
    "· 定了：四档之外占坑不做 = 高精度二次元风格化渲染（原神那一类；和分阶光照是两个概念）。轮廓光不算一档、算后处理；现状：面的着色里有 kind = rim 一种，只有 Tron 用 → 第 89 件退役。",
], STATUS["定了"])
y = bullets(y, ["· 等定：纯线稿算不算一档，到时候看。"], STATUS["等定"])
y += 30

y = band(y, "7.3 渲染策略", "渲染那一节的预设：一次填面的着色、线、阴影、边缘")
y = table(PAD, y, [("渲染策略", 190), ("是什么", 700), ("例子", 622)], [
    ["全量渲染", "照材质设定的画。", "写实"],
    ["像素画三渲二", "用 3D 冒充人手点出来的像素画；面的着色用分阶光照或者 shadeless。Sprite 三渲二的一支。", "GB、GBA 那一代的 sprite"],
    ["预渲染 sprite", "用图形学味的明暗器渲一张图、缩小了当 sprite；面的着色用固定管线光照或者全量渲染。Sprite 三渲二的一支。", "空之轨迹、FF7 场景、博德之门、帝国时代、Factorio"],
]) + 14
y = bullets(y, [
    "· 定了：改一个渲染策略里的一格（今天二阶、明天 shadeless），点名它的画风一起变。Tron 不开特例、照管线走；引擎里四条面 shader 并成一条路；材质写死、不跟代码更新。",
], STATUS["定了"])
y = bullets(y, [
    "· 现状：表 = src/look/render-strategies.ts，每片画风点名一个；这三个在表里，后两个还没有画风用；另有十一个是从现有画风收来的，等第 83 件分配完删没人用的。阴影、边缘还没有格。",
    "· 差：引擎里四条面 shader（线稿、纸、Tron、PBR）互不相通，compile.ts 里十来条「画不出来、照最近的画」（第 94 件）。",
    "· 等定：每片复古画风用哪种渲染策略，user 逐片分配（第 83 件）。渲染策略向材质要哪几个量（第 95 件，材质纪元设计时谈）。像素画三渲二的灯从哪来。",
], STATUS["差"])
y += 30

y = band(y, "7.4 判据", "一个效果归哪一节，照这三条问")
h = row([
    {"title": "后处理 / 显示变换 / 屏幕", "tag": "定了", "dashed": True, "arrow": False, "body": [
        "问：「屏幕是完美的，这个效果还在不在」。",
        "在 = 后处理（有什么住环境的 volume 里：bloom、曝光）。",
        "不在、因为屏吃不下 = 显示变换（色阶量化曲线、抖动）。",
        "不在、是屏的物理 = 屏幕（面板的晕、缝、残影、塑料壳）。",
        "差：辉光现在是屏幕的一格，Tron 的线发光（后处理）和 CRT 面板的晕（屏幕）共用它（第 86 件）。",
        "等定：色调映射——用语规范 G28 把它列在显示变换里，工单第 86 件写的是归后处理；施工前对一次。"]},
    {"title": "画风里写语义", "tag": "定了", "dashed": True, "arrow": False, "body": [
        "视觉上没有形成风格的显著差异的几种技术算一种，由引擎挑、财政部降档。",
        "例：抗锯齿开不开是画风，用哪一种不是。",
        "差：边缘硬不硬、贴图一格一格现在画风里没有格（第 91 件）。"]},
    {"title": "环境和场景", "tag": "定了", "dashed": True, "arrow": False, "body": [
        "没有位置、「这一片空间里都这样」的住 volume = 环境。",
        "有位置、跟着物体的（物体上绑的灯、粒子）是场景的内容，画风覆盖时不动。",
        "建议：护栏 = 无穷远的光、天空盒、天气只能住 volume；画风覆盖场景 = 硬切。",
        "差：现在只有全局的一份环境预设，没有 volume 这个形状（第 90 件只做全局的一份）。"]},
], y)
y += h + 30

y = band(y, "7.5 编辑辅助在画风外面", "归视图，和 X 光同一家；不进画风的任何一节，画风只负责接得住")
y = bullets(y, [
    "· 只做三颗：只看成品（藏掉所有编辑器专用的）、网格和坐标轴（不急）、X 光。编辑线和点不单独给。",
    "· 把手和选区默认排在屏幕之后（原分辨率、全彩），跟内容可选；跟内容没做好之前不无脑跟内容。",
    "· 选中、把手、网格的颜色由画风推荐（第六节那个函数答），不另立主题色。",
], STATUS["定了"])
y = bullets(y, [
    "· 现状：视图里有 X 光（子模块 xray）和「叠加层」总开关（编辑线、选中的标记、把手、网格、坐标轴一起开关），两颗都在视图设置的「编辑视图」页（2026-12-16），主题色也在这一页。",
    "· 现状：过不过后处理一行一行写死，只有点和框选的圈排在后面（6.3）；主题色预设（src/look/themes.ts、theme_preset）和本机的选中色还在。",
], STATUS["现状"])
y = bullets(y, [
    "· 差：三颗和「排在屏幕之后」= 第 93 件（住处 = 接口工单第 7、9 刀）；主题色退掉 = 第 92 件。等定：本机的选中色退不退，施工前和 user 对一次。",
], STATUS["差"])
y += 30

y = band(y, "7.6 现状和目标差在哪几处", "一格一行；「件」= 屏幕和画风工单第几件")
y = table(PAD, y, [("现在的格", 300), ("现在住哪", 370), ("目标住哪", 420), ("怎么动", 110), ("件", 312)], [
    ["每片复古画风用哪种渲染策略", "第 82 件照以前的样子原样收进表里", "user 逐片分配", "改", "83"],
    ["遮蔽", "环境（ambient_occlusion）", "渲染的阴影（没有 / 遮蔽 / 太阳的投影）", "搬", "87"],
    ["天的曝光", "环境的天（sky.exposure）", "环境里的后处理", "搬", "86"],
    ["辉光", "屏幕的一格，两用", "面板自己的晕 = 屏幕；内容的 bloom = 环境里的后处理", "拆", "86"],
    ["覆盖成哪种材质、金属度、表面层、倒角", "表面（surface），画风模板填", "材质覆盖（这一节的预设）", "拆", "88"],
    ["一件一色、显示贴图", "表面（surface）", "渲染", "拆", "88"],
    ["背景、环境光", "环境的天，同一格", "环境里两格（像素天、卡通天只当背景）", "分", "90"],
    ["轮廓光、背面色", "面的着色的 kind = rim、表面的背面色（只有 Tron 用）", "退役；Tron = 材质覆盖 + shadeless + 发光的线 + 后处理的 bloom + 街机 CRT 屏", "退", "89"],
    ["选中的那一套（主题色）", "画风的值里一格 marks，主题色预设 + 环境预设推荐 + 本机的选中色", "画风外面；颜色由画风推荐", "退", "92"],
    ["只看成品、网格和坐标轴", "只有「叠加层」总开关（= 只看成品），在视图设置的「编辑视图」页", "视图的编辑辅助，和 X 光同一家", "新", "93"],
    ["边缘硬不硬、贴图取样", "画风里没有", "渲染", "新", "91"],
    ["分阶光照的影子用色板里的颜色", "做了（2026-12-16）：屏幕的色板带影子表，面的 shader 过曲线、吸到色板、查表", "渲染读屏幕声明的色板；显示变换只做保底", "做了", "85"],
    ["引擎里面的着色、材质覆盖、贴图、线互相独立", "四条面 shader 互不相通；compile.ts 十来条「画不出来、照最近的画」", "一条路", "并", "94（先出设计给 user 批）"],
]) + 14
y = bullets(y, [
    "· 已经在位、不用动的：光源、天、地面、背景色、网格色 = 环境；面的着色、线 = 渲染（渲染策略，第 82 件做了）；色板、档数、色深、分辨率、面板 = 屏幕；预设的链条（文件里写的 → 这一节的预设 → 画风点名用哪个预设，第 74 件）。",
    "· 第一到四节讲的「七条轴」是现在引擎收的形状（2026-12-16 起光照拆成光源、面的着色两格；表面、环境、线、颜色、像素、屏幕照旧）；五节是界面和预设的结构。七条轴怎么照五节重排、文件里怎么存，到材质纪元和数据契约一起定，这张图不画。",
], GRAY)
y += 26

svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{y}" viewBox="0 0 {W} {y}" font-family="system-ui, -apple-system, \'PingFang SC\', \'Noto Sans CJK SC\', sans-serif">\n<rect width="100%" height="100%" fill="#fafafa"/>\n' + "\n".join(out) + "\n</svg>\n"
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "画风的定义.svg"), "w", encoding="utf-8").write(svg)
print("wrote", y)
