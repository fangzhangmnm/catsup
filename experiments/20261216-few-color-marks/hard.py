# experiments/20261216-few-color-marks/hard.py —— 接口工单第 8 刀的模拟图：小的、挨着的面、边、点在 GB、卡西欧、Nokia 上的几种画法。一次性，不进产品。
# created 2026-12-16 by Claude Opus 5.5。取点的办法同 small.py。用法：python3 hard.py <截图的文件夹> <输出的文件夹> <中文字体>
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
D, OUT, FONT = sys.argv[1:4]
PTS = [26, 25, 46, 47, 48, 1, 11, 14]
hexa = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)])
# 名字、截图、宽、高、一格几个设备像素、最浅、最深、几档、裁哪一块（左上右下，格）
SCREENS = [("GB", "GB", 160, 144, 8, "#808a5e", "#212b1f", 4, None), ("卡西欧", "卡西欧", 128, 64, 14, "#869791", "#152124", 2, None), ("Nokia", "Nokia_5110", 84, 48, 22, "#a9c29a", "#18261a", 2, None)]
def grow(m, n=1, box=False):
    for _ in range(n):
        o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]
        if box: o[1:, 1:] |= m[:-1, :-1]; o[:-1, :-1] |= m[1:, 1:]; o[1:, :-1] |= m[:-1, 1:]; o[:-1, 1:] |= m[1:, :-1]
        m = o
    return m
def load(scr):
    _, f, w, h, k, off, on, lv, _ = scr; off, on = hexa(off), hexa(on)
    def cells(n):
        a = np.asarray(Image.open(f"{D}/h_{n}/{f}_像素化.png").convert("RGB")).astype(int); H, W = a.shape[:2]; ox, oy = (W - w * k) // 2, (H - h * k) // 2
        return a[np.ix_(H - 1 - (oy + np.arange(h)[::-1] * k + k // 2), ox + np.arange(w) * k + k // 2)]
    b = cells("f7"); v = np.clip((b - on) @ (off - on) / ((off - on) @ (off - on)), 0, 1); im = np.digitize(v, [.17, .5, .83]) if lv == 4 else (v > .45).astype(int)
    im[[0, 1, 2, -3, -2, -1]] = lv - 1; im[:, [0, 1, 2, -3, -2, -1]] = lv - 1
    d = lambda n: np.abs(cells(n) - b).sum(2) > 6
    spots = []
    for p in PTS:
        m = np.argwhere(d(f"hp{p}"))
        if len(m): spots.append(tuple(np.round(m.mean(0)).astype(int)))
    return im, d("hf"), d("he"), spots, lv - 1
def draw(data, kind, t):
    im, F, E, spots, hi = data; im = im.copy(); h, w = im.shape; yy, xx = np.mgrid[:h, :w]; P = np.zeros((h, w), bool)
    for y, x in spots: P[y, x] = True
    flip = lambda m: np.where(im * 2 > hi, 0, hi)[m]
    rim = F & ~(lambda m: m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))(F)
    c = hi if t else 0
    if kind == "f-dots": k = F & (xx % 2 == 0) & (yy % 2 == 0) & ((xx + yy) % 4 == 0); im[k] = flip(k)
    if kind == "f-rim": im[grow(F) & ~F] = 0; im[rim] = hi
    if kind == "f-dots-rim": k = F & (xx % 2 == 0) & (yy % 2 == 0) & ((xx + yy) % 4 == 0); im[k] = flip(k); im[grow(F) & ~F] = 0; im[rim] = hi
    if kind == "f-blink" and t: im[F] = flip(F)
    if kind == "e-rim": im[grow(E)] = 0; im[E] = hi
    if kind == "e-bold": im[grow(E, 2)] = hi; im[grow(E)] = 0
    if kind == "e-blink": im[E] = c
    if kind == "e-rimblink": im[grow(E)] = 0; im[E] = c
    if kind == "e-boldblink": im[grow(E)] = c
    if kind == "p-ring": im[grow(P, 1, True)] = 0; im[P] = hi
    if kind == "p-halo": im[grow(P, 2, True)] = hi; im[grow(P, 1, True)] = 0; im[P] = hi
    if kind == "p-solid": im[grow(P, 2, True)] = hi; im[grow(P, 1, True)] = 0
    if kind == "p-blink": im[grow(P, 1, True)] = c
    if kind == "p-ringblink": im[grow(P, 1, True)] = 0 if t else hi; im[P] = hi if t else 0
    return im
ROWS = {"边": [("没选中", ""), ("亮线镶黑边", "e-rim"), ("粗黑线镶浅边", "e-bold"), ("细线闪", "e-blink"), ("镶黑边的线闪", "e-rimblink"), ("粗线闪", "e-boldblink")],
        "点": [("没选中", ""), ("黑框亮心 3×3", "p-ring"), ("空心方块带浅边 5×5", "p-halo"), ("实心黑带浅边 5×5", "p-solid"), ("3×3 整块闪", "p-blink"), ("黑框亮心，内外对调着闪", "p-ringblink")],
        "小的面": [("没选中", ""), ("疏网点", "f-dots"), ("里面一圈亮边", "f-rim"), ("网点加亮边", "f-dots-rim"), ("整面闪", "f-blink")]}
font = ImageFont.truetype(FONT, 22)
for scr in SCREENS:
    data = load(scr); im, F, E, spots, hi = data; m = F | E
    for y, x in spots: m[y, x] = True
    ys, xs = np.nonzero(m); y0, y1, x0, x1 = max(0, ys.min() - 6), min(im.shape[0], ys.max() + 7), max(0, xs.min() - 6), min(im.shape[1], xs.max() + 7)
    s = max(3, 560 // (x1 - x0)); pal = np.array([hexa(scr[6]) * (1 - i / hi) + hexa(scr[5]) * (i / hi) for i in range(hi + 1)]).astype(np.uint8)
    print(scr[0], (x1 - x0, y1 - y0), "x", s, spots)
    for row, opts in ROWS.items():
        fr = []
        for t in (0, 1):
            cs = []
            for n, k in opts:
                a = np.kron(pal[draw(data, k, t)[y0:y1, x0:x1]], np.ones((s, s, 1), np.uint8))
                if hi == 1: a[s - 1::s] = pal[-1]; a[:, s - 1::s] = pal[-1]
                cs.append((n, Image.fromarray(a)))
            W, H = cs[0][1].size; pg = Image.new("RGB", (3 * (W + 14) + 14, -(-len(cs) // 3) * (H + 46) + 8), (250, 250, 250)); d = ImageDraw.Draw(pg)
            for i, (n, c) in enumerate(cs): x, y = 14 + i % 3 * (W + 14), i // 3 * (H + 46); d.text((x, y + 6), n, (20, 20, 20), font); pg.paste(c, (x, y + 38))
            fr.append(pg)
        fr[0].save(f"{OUT}/hard-{scr[1]}-{row}-0.png"); fr[1].save(f"{OUT}/hard-{scr[1]}-{row}-1.png")
        g = [f.convert("P", palette=Image.ADAPTIVE, colors=32) for f in fr]; g[0].save(f"{OUT}/hard-{scr[1]}-{row}.gif", save_all=True, append_images=g[1:], duration=[700, 200], loop=0)   # 原样 0.7 秒、翻 0.2 秒（user 12-16「闪试一下零点七秒」）
        g[0].save(f"{OUT}/hard-{scr[1]}-{row}-even.gif", save_all=True, append_images=g[1:], duration=[700, 700], loop=0)   # 两边各 0.7 秒
