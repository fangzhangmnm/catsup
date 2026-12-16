# experiments/20261216-few-color-marks/draw.py —— 接口工单第 8 刀的模拟图：两色屏、四档灰的屏上，选中的面 / 边 / 点、把手怎么画。一次性，不进产品。
# created 2026-12-16 by Claude Opus 5.5。底图和标记落在哪几格 = 产品真的渲染出来的（experiments/20261216-ux-tiers/shoot.mts 拍的几张相减），花样是这里画的。
# 用法：python3 draw.py <截图的文件夹> <输出的文件夹> <中文字体>
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
D, OUT, FONT = sys.argv[1:4]
X0, X1, Y0, Y1 = 92, 284, 14, 184   # 裁到小屋（画面的格子）

def cells(name, look="1-bit_线稿"):
    a = np.asarray(Image.open(f"{D}/{name}/{look}.png").convert("RGB")).astype(int); H, W = a.shape[:2]
    h, w = H // 6, W // 6   # 一格 6 个设备像素，从左下角起
    ys = H - (np.arange(h)[::-1] * 6 + 3) - 1; xs = np.arange(w) * 6 + 3
    return a[np.ix_(ys, xs)][Y0:Y1, X0:X1]
base = cells("f7"); diff = lambda a, b: np.abs(a - b).sum(2) > 12
WALL, ROOF, EDGE, POINT = (diff(cells(n), base) for n in ("f2", "f9", "e", "p")); GIZ = diff(cells("giz"), cells("f2"))
ONE = (base.sum(2) > 380).astype(int)                                   # 0 = 墨，1 = 纸
g = cells("f7", "GB_像素_×3") @ np.array([.299, .587, .114]); GB = np.digitize(g, [60, 125, 200])   # 0 最深 … 3 最浅
h, w = ONE.shape; yy, xx = np.mgrid[:h, :w]
# 每条选中的边沿着自己的长度数格子（虚线用）
py, px = np.nonzero(EDGE); A = np.array([px[py.argmin()], py.min()]); L = np.array([px.min(), py[px.argmin()]]); F = np.array([px[py.argmax()], py.max()])
ALONG = np.zeros((h, w), int); best = np.full((h, w), 1e9)
for p, q in ((A, L), (A, F), (L, F)):
    d = (q - p) / np.linalg.norm(q - p); dist = np.abs((xx - p[0]) * d[1] - (yy - p[1]) * d[0]); m = dist < best; best[m] = dist[m]; ALONG[m] = ((xx - p[0]) if abs(d[0]) > abs(d[1]) else (yy - p[1]))[m]

def grow(m, n=1, diag=True):
    for _ in range(n):
        o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]
        if diag: o[1:, 1:] |= m[:-1, :-1]; o[:-1, :-1] |= m[1:, 1:]; o[1:, :-1] |= m[:-1, 1:]; o[:-1, 1:] |= m[1:, :-1]
        m = o
    return m
def spots():   # 三个选中的点的中心
    seen, out = POINT.copy(), []
    while seen.any():
        y, x = np.argwhere(seen)[0]; blob = np.zeros_like(seen); blob[y, x] = True
        while True:
            n = grow(blob) & seen
            if (n == blob).all(): break
            blob = n
        seen &= ~blob; out.append(tuple(np.argwhere(blob).mean(0).round().astype(int)))
    return out
SPOTS = spots()
def square(r):
    m = np.zeros((h, w), bool)
    for y, x in SPOTS: m[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1] = True
    return m

def face(im, hi, kind, t):
    m = WALL | ROOF
    if kind == "ink": im[m] = 0
    if kind == "invert" or (kind == "blink" and t % 8 < 4): im[m] = hi - im[m]
    if kind == "half": k = m & ((xx + yy) % 2 == 0); im[k] = hi - im[k]
    if kind == "dots": k = m & (xx % 2 == 0) & (yy % 2 == 0) & ((xx + yy) % 4 == 0); im[k] = np.where(im[k] * 2 > hi, 0, hi)
    if kind == "hatch": k = m & ((xx + yy) % 5 == 0); im[k] = np.where(im[k] * 2 > hi, 0, hi)
def edge(im, hi, kind, t):
    if kind == "ink": im[EDGE] = 0
    if kind in ("ants", "dash"): im[EDGE] = np.where((ALONG - (t if kind == "ants" else 0)) % 6 < 3, 0, hi)[EDGE]
    if kind == "rim": im[grow(EDGE, 1, False)] = 0; im[EDGE] = hi
    if kind == "invert": k = grow(EDGE, 1, False); im[k] = hi - im[k]
    if kind == "blink": im[grow(EDGE, 1, False)] = 0; im[EDGE] = hi if t % 8 < 4 else 0
def point(im, hi, kind, t):
    if kind == "ink": im[square(1)] = 0
    if kind == "hollow": im[square(3)] = hi; im[square(2)] = 0; im[square(1)] = hi
    if kind == "invert": k = square(2); im[k] = hi - im[k]
    if kind == "blink": im[square(2)] = 0; im[square(1)] = hi if t % 8 < 4 else 0
def gizmo(im, hi, kind, t):
    if kind == "ink": im[GIZ] = 0
    if kind == "halo": im[grow(GIZ, 1, False)] = hi; im[GIZ] = 0
    if kind == "invert": im[GIZ] = hi - im[GIZ]
    if kind == "contrast": im[GIZ] = np.where(im[GIZ] * 2 > hi, 0, hi)   # 底下深就画最浅，底下浅就画最深（四档灰也认得出；反色在中间两档上看不出来）
PAL = {1: [(17, 17, 17), (244, 241, 232)], 3: [(33, 43, 31), (70, 84, 50), (108, 121, 72), (150, 160, 104)]}
def shot(src, hi, f=None, e=None, p=None, z=None, t=0, scale=4, crop=None):
    im = src.copy(); face(im, hi, f, t); edge(im, hi, e, t); point(im, hi, p, t); gizmo(im, hi, z, t)
    r = Image.fromarray(np.array(PAL[hi], np.uint8)[im]);
    if crop: r = r.crop(crop)
    return r.resize((r.width * scale, r.height * scale), 0)
font = ImageFont.truetype(FONT, 26)
def sheet(items, cols, bg=(250, 250, 250)):
    W, H = items[0][1].size; pad, cap = 16, 42; rows = -(-len(items) // cols)
    s = Image.new("RGB", (cols * (W + pad) + pad, rows * (H + cap + pad) + pad), bg); d = ImageDraw.Draw(s)
    for k, (name, im) in enumerate(items):
        x, y = pad + k % cols * (W + pad), pad + k // cols * (H + cap + pad); d.text((x, y + 2), name, (20, 20, 20), font); s.paste(im, (x, y + cap))
    return s
def gif(name, make, n=24):
    fr = [make(t).convert("P", palette=Image.ADAPTIVE, colors=32) for t in range(n)]; fr[0].save(f"{OUT}/{name}", save_all=True, append_images=fr[1:], duration=110, loop=0)
C = (0, 4, 192, 148)
BEST = dict(f="dots", e="rim", p="blink", z="halo")   # 点的 blink 取 t = 0 那一张 = 亮心黑边，不闪
parts = {
    "1-选中的面": ("f", [("现在：整面涂黑", "ink"), ("反色", "invert"), ("密网点：隔一格翻一格", "half"), ("疏网点：隔几格翻一格", "dots"), ("斜线", "hatch"), ("没选中", None)]),
    "2-选中的边": ("e", [("现在：黑线", "ink"), ("虚线", "dash"), ("亮线镶黑边", "rim"), ("反色（加粗一格）", "invert")]),
    "3-选中的点和把手": (None, [("点：现在", dict(p="ink")), ("点：空心方块", dict(p="hollow")), ("点：反色方块", dict(p="invert")), ("把手：现在", dict(z="ink")), ("把手：镶浅边", dict(z="halo")), ("把手：反色", dict(z="invert"))]),
}
for name, (key, opts) in parts.items():
    sheet([(c, shot(ONE, 1, **(v if key is None else {key: v}), scale=3, crop=C)) for c, v in opts], 3 if len(opts) != 4 else 2).save(f"{OUT}/{name}.png")
SETS = [("现在：全变黑", dict(f="ink", e="ink", p="ink", z="ink")), ("甲 蚂蚁线：虚线在爬 · 疏网点 · 空心点 · 把手镶边", dict(f="dots", e="ants", p="hollow", z="halo")),
        ("乙 反色：碰到什么翻什么", dict(f="invert", e="invert", p="invert", z="invert")), ("丙 战棋光标：亮线镶黑边，闪 · 把手镶边", dict(f="dots", e="blink", p="blink", z="halo"))]
for name, src, hi in (("4-整套-黑白屏", ONE, 1), ("5-整套-GB四档灰", GB, 3)):
    make = lambda t: sheet([(c, shot(src, hi, t=t, scale=3, crop=C, **k)) for c, k in SETS], 2)
    make(0).save(f"{OUT}/{name}.png"); gif(f"{name}.gif", make)
sheet([(c, shot(src, hi, t=0, scale=4, crop=C, **k)) for src, hi, n in ((ONE, 1, "黑白屏"), (GB, 3, "GB 四档灰")) for c, k in ((f"{n} · 现在", SETS[0][1]), (f"{n} · 推荐", BEST))], 2).save(f"{OUT}/0-推荐.png")
