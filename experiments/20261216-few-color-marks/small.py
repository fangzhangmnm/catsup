# experiments/20261216-few-color-marks/small.py —— 接口工单第 8 刀的模拟图，小屏那几块：推荐的一套（静止）和闪烁并排。一次性，不进产品。
# created 2026-12-16 by Claude Opus 5.5。照屏的格子从真的截图上取：一格的中心取一个点，单色的面板分出亮灭；标记落在哪几格 = 选着和没选着两张相减。
# 用法：python3 small.py <截图的文件夹> <输出的文件夹> <中文字体>
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
D, OUT, FONT = sys.argv[1:4]
# 名字、截图、宽、高、一格横竖几个设备像素、底色、墨色、没亮的点、按字分格（字宽、字高）、回字格
SCREENS = [("卡西欧 128 × 64", "卡西欧", 128, 64, 14, 14, "#869791", "#152124", "#869791", None, False), ("Nokia 84 × 48", "Nokia_5110", 84, 48, 22, 22, "#a9c29a", "#18261a", "#a9c29a", None, False),
           ("1602 95 × 17", "1602", 95, 17, 19, 22, "#b9c98a", "#1d2a12", "#adbe7e", (5, 8), False), ("俄罗斯方块机 10 × 20", "俄罗斯方块机", 10, 20, 63, 63, "#99a38a", "#1f241f", "#99a38a", None, True)]
hexa = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)])
def grow(m):
    o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; return o
def load(scr):
    _, f, w, h, kx, ky, *_ = scr
    def cells(n):
        a = np.asarray(Image.open(f"{D}/s_{n}/{f}_像素化.png").convert("RGB")).astype(int); H, W = a.shape[:2]; ox, oy = (W - w * kx) // 2, (H - h * ky) // 2
        ys = H - 1 - (oy + (np.arange(h)[::-1] * ky + ky // 2)); xs = ox + np.arange(w) * kx + kx // 2
        return a[np.ix_(ys, xs)]
    b = cells("f7"); off, on = hexa(scr[6]), hexa(scr[7]); ink = (b - on) @ (off - on) / ((off - on) @ (off - on)) < .45
    d = lambda n, r=b: np.abs(cells(n) - r).sum(2) > 14
    if w >= 84: edge = np.ones_like(ink); edge[2:-2, 2:-2] = False; ink &= ~edge   # 屏四边是壳的影子，取点会误当成墨
    return dict(paper=(~ink).astype(int), face=d("f2") | d("f9"), edge=d("e"), point=d("p"), giz=d("giz", cells("f2")))
def marks(m, kind, t):
    im = m["paper"].copy(); h, w = im.shape; yy, xx = np.mgrid[:h, :w]; f, e, p = m["face"], m["edge"], m["point"]
    if kind == "still":
        k = f & (xx % 2 == 0) & (yy % 2 == 0) & ((xx + yy) % 4 == 0); im[k] = 1 - im[k]
        im[grow(e)] = 0; im[e] = 1; im[grow(p)] = 0; im[p] = 1
    if kind == "now": im[f | e | p] = 0
    if kind == "blink" and t: im[f] = 1 - im[f]
    if kind == "blink": im[e | p] = t          # 边和点在黑白之间来回，底下是什么颜色都看得见
    return im
def paint(scr, im, W=560):
    w, h, kx, ky, off, on, dot, char, ring = scr[2], scr[3], scr[4], scr[5], *map(hexa, scr[6:9]), scr[9], scr[10]
    s = max(1, round(min(W / (w * kx), 300 / (h * ky)) * min(kx, ky))); sx, sy = s, round(s * ky / kx); a = np.zeros((h * sy, w * sx, 3), np.uint8); a[:] = off
    for y in range(h):
        for x in range(w):
            if char and (x % (char[0] + 1) == char[0] or (h - 1 - y) % (char[1] + 1) == char[1]): continue
            c = dot if im[y, x] else on; Y, X = y * sy, x * sx
            if ring:
                c = (off * .93 + on * .07).astype(int) if im[y, x] else on; q = max(1, s // 8)
                a[Y + 1:Y + sy - 1, X + 1:X + sx - 1] = c; a[Y + 1 + q:Y + sy - 1 - q, X + 1 + q:X + sx - 1 - q] = off; a[Y + 1 + 2 * q:Y + sy - 1 - 2 * q, X + 1 + 2 * q:X + sx - 1 - 2 * q] = c
            else: a[Y:Y + sy - (s > 3), X:X + sx - (s > 3)] = c
    return Image.fromarray(a)
font = ImageFont.truetype(FONT, 24); data = [(s, load(s)) for s in SCREENS]
def page(t):
    cols = [("没选中", "none"), ("现在（全变黑）", "now"), ("推荐的静止那套", "still"), ("闪烁", "blink")]; rows = []
    for s, m in data:
        ims = [paint(s, marks(m, k, t)) for _, k in cols]; H = ims[0].height; r = Image.new("RGB", (4 * 576 + 16, H + 84), (250, 250, 250)); d = ImageDraw.Draw(r)
        for i, (im, (n, _)) in enumerate(zip(ims, cols)): d.text((16 + i * 576, 6), f"{s[0]} · {n}", (20, 20, 20), font); r.paste(im, (16 + i * 576, 44))
        rows.append(r)
    o = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)), (250, 250, 250)); y = 0
    for r in rows: o.paste(r, (0, y)); y += r.height
    return o
a, b = page(0), page(1); a.save(f"{OUT}/small-0.png"); b.save(f"{OUT}/small-1.png")
fr = [x.convert("P", palette=Image.ADAPTIVE, colors=64) for x in (a, b)]; fr[0].save(f"{OUT}/small.gif", save_all=True, append_images=fr[1:], duration=[700, 200], loop=0)
