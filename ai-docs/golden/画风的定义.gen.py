# 生成 ai-docs/golden/画风的定义.svg —— 画风的定义：存的一份画风怎么填满成引擎收的七条轴、每一帧颜色经过哪几步、每一步在哪个颜色空间里算、真机的校色数据从哪来。
# 改图改这个脚本，再跑 python3 本文件。不手改 svg。
# created 2026-12-15 by Claude Opus 5.5（user 12-15：「你做好的时候在catsup svg里面把整个流程给整理出来，叫做画风的定义，我以后会系统的整理」
#   「我估计会很乱，你只用画你知道的，然后别的我会让下一个agent去调查」「这个就是svg的意义」）。
# 只画这一次读代码、跑无头截图核实过的；没核实的标「待查」（橙字），已知不对、等定的标「问题」（红字）。要定的事记在屏幕和画风工单（ai-docs/20261214-screen-and-look-workorder.md）第 62–67 件。
# 每一格对过的：src/look/stored.ts（fillTemplate、resolveLook）、src/look/devices.ts、src/minccino/recipe/compile.ts、src/minccino/recipe/index.ts（recipePasses）、
#   src/minccino/providers/three/screen-pixel.ts（OUTLINE_FS 的 dither、UPSCALE_FS、GHOST_FS）、src/minccino/providers/three/render3.ts（render、captureRgba）。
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
STATUS = {"查实": "#2e7d32", "待查": "#b04a00", "问题": "#c62828", "分支": "#1565c0"}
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
]:
    y += 18; text(PAD, y, ln, 12.5, GRAY)
y += 26

# ---------- 一、填满 ----------
y = band(y, "一、存的一份画风怎么填满成七条轴", "每帧在总接线里做；纯函数，node 里能跑")
h = row([
    {"title": "文件里存的", "tag": "查实", "where": "视图的子模块 look（按编辑器场景各一份）、look_presets；src/look/stored.ts 的 StoredLook",
     "body": ["preset = 画风模板的名字；environment_preset = 环境预设的名字；device = 模拟屏幕的名字。", "别的格只写和跟的那一份不一样的参数（look 子模块 2.15.0 起）。"]},
    {"title": "画风模板", "tag": "查实", "where": "src/look/tree.ts 的叶子；fillTemplate",
     "body": ["填光照、表面、环境、线、选中的那一套、颜色（色板、抖动）、模拟屏幕的名字。", "文件写了的 → 画风模板写了的 → 屏幕模板的。"]},
    {"title": "环境预设", "tag": "查实", "where": "src/look/environments.ts",
     "body": ["一起填光照、环境（天、地面、遮蔽、背景色、网格色）、选中的那一套。"]},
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
     "body": ["光照、表面（材质色、贴图）、环境（天、地面、遮蔽）、线、网格、辅助几何。",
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

svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{y}" viewBox="0 0 {W} {y}" font-family="system-ui, -apple-system, \'PingFang SC\', \'Noto Sans CJK SC\', sans-serif">\n<rect width="100%" height="100%" fill="#fafafa"/>\n' + "\n".join(out) + "\n</svg>\n"
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "画风的定义.svg"), "w", encoding="utf-8").write(svg)
print("wrote", y)
