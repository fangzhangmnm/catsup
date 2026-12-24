#!/usr/bin/env python3
# ai-docs/golden/文件契约.gen.py —— 生成 文件契约.svg
# created 2026-12-03 by Claude Fable 5.2
#
# 文件协议的大局图（设计稿，2026-12-03）。只画结构，不放待办、不放原话。
# edited 2026-12-04 by Claude Fable 5.2（user 12-04 定的；经过 = ai-docs/talks/20261203-sealed-things-and-who-declares-versions.md）：
#   · 号归客户自己管：写在自己的内容里、自己读、自己说读不读得了；房东只记「这块地方给了谁」、把内容原样交过去（清单每一行不再有号）；没有号的概念的客户不编号。
#   · property 不是客户（太细），有自己的号。（号写在哪 12-04 深夜改过：见下面「12-04 深夜」那一条。）
#   · 加密不在这张图里：整份文件的加密在文件外面，由家族的加密库包一层（同步库第 12 号决定记录）；单个 blob 的加密归它的主人。
#   · 原来图上说的「封着」改名：那样东西叫【版本不对拒读的东西】，那个动作写成「拒读，原样带着」。
#   · 坏了的和版本不对的分开（user 12-04 让重新想的）：号读不出来、号这个程序不认识 = 不知道的事 = 拒读，原样带着；
#     号对得上、内容读不懂 = 坏了 = 知道的事：不带着，作品里的问人丢不丢，别的说一句、存的时候换成这一版的。
# edited 2026-12-04（收尾）by Claude Fable 5.2（user 12-04 第二到五轮；经过 = ai-docs/talks/20261204-remaining-three-file-protocol-workorders.md）：
#   · 最上面加一条核心承诺：asset、property、attribute 是泛型的宿主；一共两档，内核和用户。
#   · 2026-12-04 晚（文件协议收尾工单第 2 刀，Claude Fable 5.2）：内核的定义照 user 改——「可以没有，但是有了一定得对，算内核」「内核和必须有是两个正交的概念」；
#     加「必须有」一行和内核的名单；用户那一行写上单位没登记过的列原样带着（user：「原样带着」）。
#   · 「表里面」重画：列的种类只是词（不是客户、没有号）；不认识的种类照数组自己写的类型当成数带着、照常维护行；声明里不认识的键带着；
#     没写继承规则的列进门时照默认继承规则表补上、明写、说一声。转租的链里「一种列的种类」那一条拿掉。
# edited 2026-12-04 夜 by Claude Fable 5.2（文件协议收尾工单第 3、4 刀；user 12-04「一起做」）：第三组、第四组照做出来的样子改——
#   · 砍掉三样：编译时的类型检查（换成一条测试：守卫）、「形状变了也不过」、「出过门的规矩」（只留真相列的声明）。
#   · 「放在哪」照程序：出过门的名字、改名和退役的表各是一份数据（里面按客户分）；子文件夹只放读旧 major 的代码。
# edited 2026-12-04 夜（文件协议收尾工单第 5、6 刀）by Claude Fable 5.2：
#   · 「带着的单子」那一格照做出来的样子写：在哪看、每一种怎么清。
#   · 最下面加第 5 组「文件里长什么样」（user 12-04：「把json长什么样safetensors长什么样给说清楚」）：清单和头、一样东西的主 JSON、
#     geometry.safetensors、每个 property 的值的样子（user 同晚：「property长什么样也写一下」；照各家读它的那个函数抄）。照文件库现在真写出来的字节抄的（一个方块存出来的包）；文件库的写法变了，这一组跟着改。
# edited 2026-12-04 深夜 by Claude Fable 5.2 / Claude Opus 5.5（user 12-04 夜：「为什么property的val不是一个dict」「对，内部的号用下划线」
#   「一个json除了下划线之外就是一堆property，一视同仁」；经过 = ai-docs/talks/20261203-sealed-things-and-who-declares-versions.md 第六轮）：
#   · 小表 _needs 退掉。号住在它管的那一块里：这样东西的类型的号 = 主 JSON 最上面的 "_version"；有定义的 property 的号 = 它的值里的 "_version"；
#     几何类型的号 = geometry_type 的值里的 "_geometry_version"。
#   · property 的值是一个字典；只有一个值的 = { "value": … }；parts = { "items": [ … ] }。下划线开头的键不是 property。
#   · 「公共的 property」这个叫法拿掉：没有定义的 property 一样是字典，只是值里没有这一版写的号。
#   · 没说几何类型的几何（unknown-type）没有号。
# 讨论的经过 = ai-docs/talks/20261203-file-protocol-design.md
# 改图 = 改这个脚本再跑：python3 ai-docs/golden/文件契约.gen.py
import os
from xml.sax.saxutils import escape

PROPS_H = 398
SHAPES_H = 742 + PROPS_H
W, H = 1800, 2424 + 198 + 26 + SHAPES_H
INK, SUB, BG = "#1f2328", "#57606a", "#ffffff"
MONO = "'JetBrains Mono','Noto Sans Mono CJK SC','DejaVu Sans Mono',monospace"
GRAY = ("#6e7781", "#f6f8fa")
BLUE = ("#0969da", "#eef5fe")
GREEN = ("#1a7f37", "#eefaf1")
PURPLE = ("#8250df", "#f6f1fe")
ORANGE = ("#bc4c00", "#fff4e8")
RED = ("#cf222e", "#ffefef")
YELLOW = ("#9a6700", "#fff8c5")

out = []


def width_of(ch):
    return 1.0 if ord(ch) > 0x2E7F else 0.56


def wrap(text, units):
    toks, i = [], 0
    while i < len(text):
        ch = text[i]
        if ch.isascii() and (ch.isalnum() or ch in "._/-<>"):
            j = i
            while j < len(text) and text[j].isascii() and (text[j].isalnum() or text[j] in "._/-<>"):
                j += 1
            toks.append(text[i:j]); i = j
        else:
            toks.append(ch); i += 1
    glued = []
    for t in toks:
        if glued and glued[-1][-1] in "「（【":
            glued[-1] += t
        else:
            glued.append(t)
    lines, cur, w = [], "", 0.0
    for t in glued:
        tw = sum(width_of(c) for c in t)
        hang = t in "，。、；：！？」）】…"
        if w + tw > units and cur and not hang:
            lines.append(cur.rstrip()); cur, w = "", 0.0
            if t == " ":
                continue
        cur += t; w += tw
    if cur:
        lines.append(cur)
    return lines


def T(x, y, s, size=14, weight=400, fill=INK, anchor="start", mono=False):
    fam = f' font-family="{MONO}" xml:space="preserve"' if mono else ""
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{fam}>{escape(s)}</text>')


def R(x, y, w, h, tone, sw=1.4, rx=10, dash=None, fill=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill or tone[1]}" stroke="{tone[0]}" stroke-width="{sw}"{d}/>')


def pill(x, y, s, tone, size=13):
    """号的小牌子。x = 左边，y = 文字基线。交回右边的 x。"""
    w = int(sum(width_of(c) for c in s) * size + 18)
    out.append(f'<rect x="{x}" y="{y-size-3}" width="{w}" height="{size+9}" rx="{(size+9)//2}" fill="{tone[0]}"/>')
    T(x + w / 2, y, s, size, 700, "#ffffff", "middle", mono=True)
    return x + w


def para(x, y, text, width, size=14, fill=INK, weight=400, lh=None):
    lh = lh or int(size * 1.5)
    for ln in wrap(text, width / size):
        T(x, y, ln, size, weight, fill)
        y += lh
    return y


def arrow(x1, y1, x2, y2, color=SUB):
    out.append(f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{color}" stroke-width="1.6" fill="none" marker-end="url(#arr)"/>')


# ───────────────────────── 一、zip 里面 ─────────────────────────
def zip_picture(X, Y):
    Wd, Hd = 984, 800
    R(X, Y, Wd, Hd, GRAY, sw=2.2, rx=14)
    T(X + 20, Y + 32, "某个文件.catsup", 19, 700, mono=True)
    T(X + 196, Y + 32, "zip 容器", 19, 700)
    pill(X + 282, Y + 31, "2.0.0", GRAY)
    T(X + 20, Y + 56, "最外面的客户，不认识 app。只管两样：这块地方给了谁、缩略图。2.0.0 之前的整数不认。", 13, fill=SUB)

    # 容器自己的三样
    y0 = Y + 72
    R(X + 20, y0, 500, 112, GRAY, fill="#ffffff")
    T(X + 34, y0 + 24, "容器的清单", 15, 700)
    T(X + 122, y0 + 24, "这块地方给了谁，每个客户一行：占哪里 · 是谁（不写号）", 12, fill=SUB)
    rows = [("workpiece/", "三维内核", "号在内核的头里"), ("workbench/", "工作台", "号在每个模块的文件里"), (".catsup/references/", "参考窗", "不编号，库自己读")]
    for i, (p, who, v) in enumerate(rows):
        yy = y0 + 48 + i * 22
        T(X + 34, yy, p, 13, mono=True)
        T(X + 250, yy, who, 13)
        T(X + 506, yy, v, 12, fill=SUB, anchor="end")
    R(X + 536, y0, 214, 112, GRAY, fill="#ffffff")
    T(X + 550, y0 + 24, "缩略图", 15, 700)
    para(X + 550, y0 + 44, "根上的 thumbnail.jpg，清单里写着它；zip 里最后一个，图库只拉文件尾巴就拿得到。192 见方的白模，存的时候现拍。", 186, 12, SUB, lh=16)
    R(X + 766, y0, 198, 112, GRAY, fill="#ffffff", dash="6 5")
    T(X + 780, y0 + 24, "加密不在这里", 15, 700)
    para(X + 780, y0 + 44, "整份文件的加密在文件外面，加密库再包一层，这里谁都不知道。blob 自己的加密归它的主人。", 172, 12, SUB, lh=16)

    # 客户一：三维内核
    kx, ky, kw, kh = X + 20, Y + 200, 610, 580
    R(kx, ky, kw, kh, BLUE, sw=1.8)
    T(kx + 16, ky + 28, "workpiece/", 16, 700, mono=True)
    T(kx + 128, ky + 28, "客户：三维内核", 16, 700)
    pill(kx + 252, ky + 27, "21.0.0", BLUE)
    T(kx + 16, ky + 50, "管 GUID、asset 怎么存、目录结构。基本不动。", 13, fill=SUB)
    R(kx + 16, ky + 62, kw - 32, 38, BLUE, fill="#ffffff", sw=1)
    T(kx + 30, ky + 86, "内核的头", 14, 700)
    T(kx + 104, ky + 86, "内核的号、约定（单位、左右手）", 13, fill=SUB)

    # 一个 definition
    ax, ay, aw, ah = kx + 16, ky + 112, kw - 32, 268
    R(ax, ay, aw, ah, BLUE, fill="#ffffff", sw=1)
    T(ax + 14, ay + 24, "definitions/<GUID>/", 14, 700, mono=True)
    T(ax + 196, ay + 24, "一个 asset 一个文件夹", 12, fill=SUB)
    jx, jy, jw, jh = ax + 14, ay + 38, 318, 216
    R(jx, jy, jw, jh, BLUE, sw=1, rx=8)
    T(jx + 12, jy + 22, "properties.json", 13, 700, mono=True)
    T(jx + 12, jy + 42, "号住在它管的那一块里，都写", 12, fill=SUB)
    T(jx + 12, jy + 58, "「读它最低需要哪一版」：", 12, fill=SUB)
    table = [("_version（这样东西的类型）", "1.0.0", BLUE), ("geometry_type._geometry_version", "1.0.0", BLUE), ("parts._version", "1.2.0", BLUE), ("hidden._version", "1.0.1", BLUE), ("这一版不认识的", "3.1.0", GRAY)]
    for i, (n, v, tone) in enumerate(table):
        yy = jy + 84 + i * 26
        out.append(f'<line x1="{jx+12}" y1="{yy-17}" x2="{jx+jw-12}" y2="{yy-17}" stroke="#d0d7de"/>')
        T(jx + 14, yy, n, 13, mono=not n.startswith("这"), fill=INK if tone is BLUE else SUB)
        pill(jx + jw - 74, yy, v, tone, 12)
    T(jx + 12, jy + jh + 0, "", 12)
    sx, sy, sw_, sh = ax + 350, ay + 78, 214, 148
    R(sx, sy, sw_, sh, BLUE, sw=1, rx=8)
    T(sx + 12, sy + 24, "geometry.safetensors", 13, 700, mono=True)
    para(sx + 12, sy + 46, "没有自己的号，跟着 geometry_type 的值里那个号。每一列在文件头里自己声明；声明里不认识的键带着。", 190, 13, SUB)
    arrow(jx + jw - 2, jy + 84 + 1 * 26 - 5, sx - 2, sy + 40, BLUE[0])
    para(ax + 350, ay + 246, "不认识的那一行：原样带着，不读。", 210, 12, SUB)
    T(ax + 350, ay + 56, "表里的名字和数是例子", 12, fill=SUB)

    # 一个 material
    mx, my, mh = ax, ay + ah + 12, 76
    R(mx, my, aw, mh, BLUE, fill="#ffffff", sw=1)
    T(mx + 14, my + 24, "materials/<GUID>/", 14, 700, mono=True)
    T(mx + 14, my + 52, "material.json", 13, mono=True)
    T(mx + 130, my + 52, "最上面：", 12, fill=SUB)
    T(mx + 186, my + 52, "_version", 13, mono=True)
    pill(mx + 296, my + 52, "1.0.0", BLUE, 12)
    para(kx + 16, my + mh + 28, "images/ · audio/ · texts/ · layers/ · imports/ · origins/ · editor_scenes/ 同一个样子：每个 asset 一个文件夹，主 JSON 最上面一个 _version。每种 asset 类型、每种几何类型是内核的客户；每种有定义的 property 有自己的号，不是客户，号写在它自己的值里。", kw - 32, 13, SUB, lh=20)

    # 右边一列：别的客户
    rx_, rw = X + 646, 318
    R(rx_, ky, rw, 250, GREEN, sw=1.8)
    T(rx_ + 16, ky + 28, "workbench/", 16, 700, mono=True)
    T(rx_ + 126, ky + 28, "客户：工作台", 16, 700)
    pill(rx_ + 16, ky + 56, "1.0.0", GREEN)
    T(rx_ + 84, ky + 55, "自己的拍子", 13, fill=SUB)
    for i, (f, d) in enumerate([("config.json", "配置：每个配置组各有各的号"), ("view.json", "视图：每个子模块各有各的号"), ("app_state.json", "AppState：每个子模块各有各的号")]):
        yy = ky + 72 + i * 56
        R(rx_ + 16, yy, rw - 32, 46, GREEN, fill="#ffffff", sw=1, rx=8)
        T(rx_ + 28, yy + 20, f, 13, 700, mono=True)
        T(rx_ + 28, yy + 38, d, 12, fill=SUB)

    ry = ky + 266
    R(rx_, ry, rw, 112, PURPLE, sw=1.8)
    T(rx_ + 16, ry + 28, ".catsup/references/", 15, 700, mono=True)
    T(rx_ + 16, ry + 52, "客户：参考窗", 15, 700)
    para(rx_ + 16, ry + 76, "格式和号它自己管。容器只把字节原样交给它。", rw - 32, 13, SUB)

    uy = ry + 128
    R(rx_, uy, rw, 118, GRAY, sw=1.6, dash="6 5", fill="#ffffff")
    T(rx_ + 16, uy + 28, "没人认领的路径", 15, 700)
    para(rx_ + 16, uy + 52, "原样带着，原样写回。凡是带着没读的，都列在一张看得见的单子上（是什么、多大），清理的命令在那里。", rw - 32, 13, SUB)

    ny = uy + 132
    R(rx_, ny, rw, 60, ORANGE, sw=1.2, rx=8)
    para(rx_ + 14, ny + 24, "加一个客户 = 转租给它的那个客户多一行。别人的号都不动。", rw - 28, 14, INK, 700, lh=20)


# ───────────────────────── 二、三个数 ─────────────────────────
def three_numbers(X, Y):
    Wd = 738
    T(X, Y + 22, "三个数：major . minor . patch", 17, 700)
    T(X, Y + 44, "量的是：号对不上的时候，人要不要知道、要不要有人动手。和工作量无关。", 13, fill=SUB)
    cols = [X + 108, X + 430, X + 592]
    T(cols[0], Y + 72, "号对不上时，老程序照常用下去会怎样", 12, 700, SUB)
    T(cols[1], Y + 72, "老程序", 12, 700, SUB)
    T(cols[2], Y + 72, "对人", 12, 700, SUB)
    rows = [
        ("patch", GREEN, "无伤大雅的 bug，或者影响不大的行为变化。不是数学等价：猫娘加一个发型字段、一把工具整个重做，都可以只是 patch。", "照常用", "不说"),
        ("minor", YELLOW, "会丢东西、看不见，或者和人在意的预期行为不对。", "照常用", "提示行一句"),
        ("major", RED, "会出重大安全事故：把人写的东西弄坏、弄丢。", "不许碰：拒读，原样带着", "转换要弹框，一次打开合成一个框"),
    ]
    y = Y + 84
    for name, tone, a, b, c in rows:
        h = 70
        R(X, y, Wd, h, tone, sw=1.2, rx=8)
        out.append(f'<rect x="{X}" y="{y}" width="92" height="{h}" rx="8" fill="{tone[0]}"/>')
        T(X + 46, y + 42, name, 18, 700, "#ffffff", "middle", mono=True)
        para(cols[0], y + 24, a, 306, 13, lh=19)
        para(cols[1], y + 24, b, 150, 13, lh=19)
        para(cols[2], y + 24, c, 140, 13, lh=19)
        y += h + 8
    T(X, y + 16, "文件里写的号 = 读这份内容最低需要哪一版，不是写它的程序是哪一版。patch 那一位不参与判断。", 13, fill=INK)


# ───────────────────────── 三、打开文件时的判断 ─────────────────────────
def gate(X, Y):
    Wd, Hd = 738, 536
    R(X, Y, Wd, Hd, GRAY, sw=1.8, rx=14, fill="#ffffff")
    T(X + 18, Y + 30, "判断只在一处", 19, 700)
    T(X + 150, Y + 30, "src/backward-compatibility/", 16, 700, mono=True)
    T(X + 18, Y + 52, "每个客户自己从自己的内容里读出号，拿来问这里。比较、决定怎么读只在这个文件夹里；别处不许出现版本比较。", 13, fill=SUB)
    lx, c1, c2, cw = X + 18, X + 170, X + 452, 268
    T(c1 + cw / 2, Y + 84, "◀  文件比程序老", 14, 700, anchor="middle")
    T(c2 + cw / 2, Y + 84, "文件比程序新  ▶", 14, 700, anchor="middle")
    rows = [
        ("minor 不一样", "（major 相同）", GREEN, "读。没写的按现在的默认补。不说话。", YELLOW, "读看得懂的；看不懂的字段带着。提示一句。"),
        ("major 不一样", "（别的客户）", PURPLE, "客户声明了「老的可以直接读」：照读。有「读旧 major」的代码：弹框，同意才转；不同意 = 整份不打开。都没有：拒读，原样带着，提示一句。", PURPLE, "拒读，原样带着，一个字节不动。提示一句。"),
        ("major 不一样", "（离不了的：容器、内核）", RED, "走转换工具；没有工具就整份不开。", RED, "整份不开：要更新的程序。"),
    ]
    y = Y + 98
    for a, b, t1, s1, t2, s2 in rows:
        h = 104
        T(lx, y + 46, a, 14, 700)
        T(lx, y + 66, b, 12, fill=SUB)
        R(c1, y, cw, h, t1, sw=1.2, rx=8)
        para(c1 + 12, y + 26, s1, cw - 24, 13, lh=20)
        R(c2, y, cw, h, t2, sw=1.2, rx=8)
        para(c2 + 12, y + 26, s2, cw - 24, 13, lh=20)
        y += h + 10
    y = para(X + 18, y + 16, "号读不出来 = 不知道是哪一版 = 拒读，原样带着。号对得上、内容却读不懂 = 坏了：不带着；作品里的在门口问人丢不丢，别的客户里的说一句、存的时候换成这一版的。", Wd - 36, 13, INK, lh=20)
    para(X + 18, y + 4, "这个文件夹里只为 major 放代码，按模块分子文件夹。patch 和 minor 不放：模块几乎不升 major，意思要变就换一个新名字。", Wd - 36, 13, INK, lh=20)


# ───────────────────────── 四、名字的一生 ─────────────────────────
def names(X, Y):
    Wd, Hd = 1744, 372
    R(X, Y, Wd, Hd, ORANGE, sw=1.8, rx=14, fill="#ffffff")
    T(X + 20, Y + 30, "名字的一生", 17, 700)
    T(X + 116, Y + 30, "字段的名字、转租出去的位置的名字，都一样。同一个 JSON 文件里可以跨客户搬。", 13, fill=SUB)
    steps = [
        ("加", "客户在自己的代码里声明字段。下一次升补丁号，脚本把新名字追加进「出过门的名字」。"),
        ("改名、搬家", "表里加一行：老名字 → 新名字，同一个 JSON 文件里可以跨客户。读认老名字，写只写新名字。值不动，不留两处，不出提示。"),
        ("不要了", "表里标成退役。老文件里的值带着。这个名字永远不许装别的意思。"),
        ("加回来", "意思一样：把退役那一行拿掉，带着的值自己活过来。意思不一样：换一个新名字。"),
    ]
    bw, bh, gap = 264, 166, 22
    x = X + 20
    for i, (t, d) in enumerate(steps):
        R(x, Y + 50, bw, bh, ORANGE, sw=1.2, rx=10)
        T(x + 14, Y + 78, t, 16, 700)
        para(x + 14, Y + 104, d, bw - 28, 13, lh=20)
        if i < len(steps) - 1:
            arrow(x + bw + 2, Y + 50 + bh / 2, x + bw + gap - 3, Y + 50 + bh / 2, ORANGE[0])
        x += bw + gap
    y2 = Y + 50 + bh + 16
    half = (4 * bw + 3 * gap - 16) // 2
    R(X + 20, y2, half, 120, RED, sw=1.2, rx=10)
    T(X + 34, y2 + 28, "要换算的合并、拆分；搬到别的文件里", 15, 700)
    para(X + 34, y2 + 52, "不进这张表。这个客户升 major、写「读旧 major」的代码、弹框；或者不救，值留在老名字下面带着。", half - 28, 13, lh=19)
    R(X + 36 + half, y2, half, 120, GREEN, sw=1.2, rx=10)
    T(X + 50 + half, y2 + 28, "默认值", 15, 700)
    para(X + 50 + half, y2 + 52, "存的时候，认识的字段全部明写。默认只在新建那一下、和文件里从来没有这个字段的时候用。改默认不动老文件。", half - 28, 13, lh=19)

    # 这些东西放在哪
    fx = X + 20 + 4 * bw + 3 * gap + 20
    fw = X + Wd - 20 - fx
    R(fx, Y + 50, fw, Hd - 70, GRAY, sw=1.4, rx=10)
    T(fx + 16, Y + 76, "放在哪、怎么查", 16, 700)
    T(fx + 16, Y + 104, "src/backward-compatibility/", 14, 700, mono=True)
    tree = [
        (0, "判断和换名字的通用代码", "一份，所有客户共用"),
        (0, "出过门的名字", "数据，按客户分，只增不减；升补丁号时追加"),
        (0, "改名和退役的表", "手写的数据，按主人分；照写的先后挨个做"),
        (0, "<客户>/", "每个客户一个子文件夹"),
        (1, "读旧 major 的代码", "升过 major 才有"),
    ]
    ty = Y + 130
    for lv, name, d in tree:
        tx = fx + 28 + lv * 26
        out.append(f'<path d="M{tx-12} {ty-18} V{ty-5} H{tx-3}" fill="none" stroke="#8c959f" stroke-width="1.4"/>')
        T(tx, ty, name, 13, 700, mono=name.startswith("<"))
        T(fx + 226, ty, d, 12, fill=SUB)
        ty += 26
    R(fx + 16, ty - 4, fw - 32, 78, BLUE, sw=1.2, rx=8)
    T(fx + 28, ty + 18, "守卫（一条测试）", 14, 700)
    para(fx + 28, ty + 38, "出过门的每个名字，要么还声明着，要么在表里有去向；老名字不许再声明；真相列在同一个 major 里不许变。", fw - 56, 12, lh=17)


def beats(X, Y):
    Wd = 738
    R(X, Y, Wd, 134, GRAY, sw=1.8, rx=14, fill="#ffffff")
    T(X + 18, Y + 30, "号什么时候动", 19, 700)
    T(X + 18, Y + 62, "开发版", 14, 700)
    para(X + 92, Y + 62, "只有 major 会动，要 user 批，并且配「读旧 major」的代码（2026-12-17 起）。同一个会话里改多少次主意，号都不动。开发版不承诺稳定。", Wd - 110, 13, lh=20)
    T(X + 18, Y + 110, "发正式版", 14, 700)
    para(X + 92, Y + 110, "拿前后两次的登记比：该告诉人的算 minor，别的算 patch。", Wd - 110, 13, lh=20)


def carried(X, Y):
    Wd = 738
    R(X, Y, Wd, 92, GRAY, sw=1.4, rx=12, fill="#ffffff")
    T(X + 18, Y + 26, "不认识或者", 14, 700)
    T(X + 18, Y + 46, "读不了的数据", 14, 700)   # 全名在右边那一段的头一句（user 2026-12-09 定的叫法）
    para(X + 110, Y + 26, "☰ 里「文件里这个程序不认识或者读不了的数据…」（有才出现），现算：拒读的东西和 property、不认识的客户和字段、attributes 块里面列种类不认识或者读不了的列、attributes 块里面不认识或者读不了的键。点一行 = 清掉：元婴里的 = 一步，能撤销；别的 = 存的时候才从文件里拿掉，存之前放得回去；声明里的键清不了。坏了的不在这里。", Wd - 128, 12, lh=17)


def clients(X, Y):
    Wd, Hd = 1744, 208
    R(X, Y, Wd, Hd, GRAY, sw=1.8, rx=14, fill="#ffffff")
    T(X + 20, Y + 30, "客户", 19, 700)
    T(X + 70, Y + 30, "唯一的概念，一个抽象类。子类里没有和历史有关的代码。", 13, fill=SUB)
    w3 = (Wd - 40 - 32) // 3
    boxes = [
        (BLUE, "每个客户交四样", "占哪块地方 · 现在的号 · 有哪些字段 · 读和写。号是自己的事：写在自己的内容里，自己读，自己说读不读得了。没有号的概念的客户（一张 png）不编号。"),
        (GREEN, "可以转租", "把自己的地方分给下一层客户。对每个租客只做两件事：记下这块地方给了谁 · 把内容原样交给它。没人认的原样带着。里面是什么不看，号也不看。"),
        (RED, "离不了谁", "声明自己离不了哪几个租客。离不了的拒读，自己也拒读；一路传到最外面 = 整份不开。"),
    ]
    for i, (tone, t, d) in enumerate(boxes):
        x = X + 20 + i * (w3 + 16)
        R(x, Y + 46, w3, 96, tone, sw=1.2, rx=10)
        T(x + 14, Y + 72, t, 15, 700)
        para(x + 14, Y + 96, d, w3 - 28, 13, lh=19)
    chains = [
        [("zip 容器", GRAY), ("三维内核", BLUE), ("一个 asset", BLUE)],
        [("zip 容器", GRAY), ("工作台", GREEN), ("配置", GREEN), ("一个配置组", GREEN)],
        [("zip 容器", GRAY), ("参考窗", PURPLE)],
    ]
    T(X + 20, Y + 178, "转租的链", 13, 700, SUB)
    x = X + 96
    yy = Y + 178
    for chain in chains:
        for i, (name, tone) in enumerate(chain):
            w = int(sum(width_of(c) for c in name) * 13 + 20)
            R(x, yy - 16, w, 24, tone, sw=1.2, rx=12)
            T(x + w / 2, yy + 1, name, 13, 700, anchor="middle")
            x += w
            if i < len(chain) - 1:
                arrow(x + 3, yy - 4, x + 21, yy - 4, SUB)
                x += 24
        x += 40


def tables(X, Y):
    Wd, Hd = 984, 262
    R(X, Y, Wd, Hd, BLUE, sw=1.8, rx=14, fill="#ffffff")
    T(X + 20, Y + 30, "表里面", 19, 700)
    T(X + 86, Y + 30, "geometry.safetensors。只有骨架归内核；列是给用户和插件挂东西的，不认识的照常带着、照常能改。", 13, fill=SUB)
    w3 = (Wd - 40 - 32) // 3
    boxes = [
        (GRAY, "骨架（归内核）", "文件头是一串列的声明。骨架 = 哪种图元 · 叫什么 · 数在哪个数组，加上那个数组自己写着的类型和形状（一格多大）。骨架读不懂 = 这份几何读不懂。"),
        (BLUE, "列的种类（只是一个词）", "不是客户，没有号。认识的七种：照种类查类型。不认识的词：照数组自己写的类型当成普通的数带着，跟着行增删（新行填 0），表照常能改；那个词原样写回。"),
        (GREEN, "声明里多出来的键", "单位、显示用的提示、插件自己的版本这一类。不认识的键、样子不认识的继承规则：带着，原样写回。"),
    ]
    for i, (tone, t, d) in enumerate(boxes):
        x = X + 20 + i * (w3 + 16)
        R(x, Y + 46, w3, 132, tone, sw=1.2, rx=10)
        T(x + 14, Y + 72, t, 15, 700)
        para(x + 14, Y + 96, d, w3 - 28, 13, lh=19)
    y = para(X + 20, Y + 204, "没写继承规则的列：进门时（打开文件、命令加列）照这种几何类型的 attributes 列默认的继承规则表（图元 × 列的种类）补上，写进这一列自己的声明，说一声；之后文件里自己写着。", Wd - 40, 13, INK, lh=19)
    para(X + 20, y, "真相列的种类不对 = 这个几何过不了规矩，在门口问人。拒的是一个几何，不是整份文件。", Wd - 40, 13, INK, lh=19)


def approvals(X, Y):
    Wd, Hd = 1744, 318
    R(X, Y, Wd, Hd, PURPLE, sw=1.8, rx=14, fill="#ffffff")
    T(X + 20, Y + 30, "两个问题，取贵的那个定档", 17, 700)
    T(X + 236, Y + 30, "正确性由机器保证；user 只批意图和承诺。", 13, fill=SUB)
    T(X + 20, Y + 56, "文件：做错了，老文件和老程序那边改不改得回来？　　结构：放错了地方，以后整理时挪不挪得动？", 13, fill=INK)
    lw = 930
    rows = [
        ("不说", GREEN, "字段：加、改名、改默认、退役、在同一个 JSON 文件里搬。AI 直接做。"),
        ("说一声", YELLOW, "多一种 property、多一个配置组、工作台多一个模块；老程序会看不见的新东西；选了「不救」。AI 做完不等批，攒到整理那一页。"),
        ("先批", RED, "要改大局图的：多一种 asset 类型、几何类型、列的种类，zip 顶层多一个客户，改「离不了谁」。任何客户升 major；转换的弹框、转换工具。"),
    ]
    y = Y + 72
    for name, tone, d in rows:
        h = 72
        R(X + 20, y, lw, h, tone, sw=1.2, rx=8)
        out.append(f'<rect x="{X+20}" y="{y}" width="96" height="{h}" rx="8" fill="{tone[0]}"/>')
        T(X + 68, y + 43, name, 17, 700, "#ffffff", "middle")
        para(X + 132, y + 28, d, lw - 130, 13, lh=20)
        y += h + 8
    cx = X + 20 + lw + 16
    cw = (X + Wd - 20 - cx - 16) // 2
    R(cx, Y + 72, cw, 232, GRAY, sw=1.2, rx=10)
    T(cx + 14, Y + 98, "要批，靠检查变红", 15, 700)
    para(cx + 14, Y + 122, "不靠 AI 自己判断。三种红，红了绕不过去：", cw - 28, 13, SUB, lh=19)
    yy = Y + 166
    for t in ["出过门的名字没了去向，或者被拿去装别的意思", "一列真相列变了，几何类型的 major 没动", "动了离不了的客户的骨架"]:
        out.append(f'<circle cx="{cx+20}" cy="{yy-5}" r="4" fill="{RED[0]}"/>')
        yy = para(cx + 32, yy, t, cw - 46, 13, lh=19) + 8
    rx_ = cx + cw + 16
    R(rx_, Y + 72, cw, 232, GRAY, sw=1.2, rx=10)
    T(rx_ + 14, Y + 98, "user 只在两个时刻被叫到", 15, 700)
    T(rx_ + 14, Y + 126, "major", 13, 700, mono=True)
    para(rx_ + 14, Y + 146, "当场问，一次只问这一件。", cw - 28, 13, lh=19)
    T(rx_ + 14, Y + 180, "整理那一页", 13, 700)
    para(rx_ + 14, Y + 200, "user 随时可以叫，发正式版前必有一次。按客户分组：新加的名字和客户 · 哪些算 minor · 这一期批过的 major。", cw - 28, 13, lh=19)


def promise(X, Y):
    """最上面的一条：核心承诺和两档。"""
    Wd = W - 56
    R(X, Y, Wd, 184, YELLOW, sw=2, rx=14)
    T(X + 20, Y + 30, "核心承诺", 19, 700)
    T(X + 110, Y + 30, "asset、property、attribute 是泛型的宿主：用户和插件可以往上面挂任何自定义的东西。程序不认识的 = 用户数据：带着、照常能改、不检查、不因此拒读。", 14, 700)
    T(X + 20, Y + 58, "一共两档", 14, 700)
    T(X + 96, Y + 58, "内核", 14, 700, BLUE[0])
    T(X + 130, Y + 58, "= 可以没有，但是有了一定得对：在的时候元婴照规矩查。范围很小。property 有号（在它自己的值里），列跟着几何类型的号。", 13)
    T(X + 96, Y + 80, "用户", 14, 700, GREEN[0])
    T(X + 130, Y + 80, "= 别的全部，含各家系统、插件约定的名字。不查，只保证行号指着活着的行、引用指着在的东西；带量纲的列写的单位程序没登记过 = 照数读、那句话原样带着。", 13)
    T(X + 20, Y + 106, "必须有", 14, 700)
    T(X + 96, Y + 106, "是另一件事，和是不是内核不相干。内核的东西多半可以没有：没有 = 默认，或者由程序照别的恢复。每种几何的必需列由登记册定。", 13)
    T(X + 20, Y + 132, "内核的名单", 14, 700)
    T(X + 110, Y + 132, "列", 13, 700, BLUE[0])
    T(X + 130, Y + 132, "mesh 有六列真相，角的 edge 可恢复。planar_brep 2.0.0 共用这六列，另需 face.plane、face.front_clockwise、hole.face、hole.corner、point.group、group.axes。点和面的平面以 1 µm 的整数格存。", 13)
    T(X + 130, Y + 152, "点、边、面的 selected 和 active 表（Active Selection 的三条规矩）：没有 = 没选。", 13)
    T(X + 110, Y + 174, "property", 13, 700, BLUE[0])
    T(X + 176, Y + 174, "parts、transform、hidden、locked、select_locked、layer、geometry_type：都可以不写（不写 = 各自的默认），写了就查。", 13)


def badge(x, y, n, tone):
    out.append(f'<circle cx="{x+15}" cy="{y-6}" r="15" fill="{tone[0]}"/>')
    T(x + 15, y, n, 17, 700, "#ffffff", "middle")


# ───────────────────────── 五、文件里长什么样 ─────────────────────
def code(x, y, lines, size=12, lh=17):
    """一段等宽的字。一行 = 字符串，或者 (字, 旁边的说明)。交回下一行的 y。"""
    for ln in lines:
        s, note = ln if isinstance(ln, tuple) else (ln, None)
        T(x, y, s, size, mono=True)
        if note:
            T(x + int(len(s) * size * 0.62) + 14, y, "← " + note, size, fill=SUB)
        y += lh
    return y


def shapes(X, Y):
    Hd = SHAPES_H - PROPS_H - 60
    cw = [520, 560, 648]
    xs = [X, X + cw[0] + 8, X + cw[0] + cw[1] + 16]
    for x, w in zip(xs, cw):
        R(x, Y, w, Hd, GRAY, sw=1.4, rx=12, fill="#ffffff")
    # 甲：清单和头
    x = xs[0] + 16
    T(x, Y + 28, "清单和头（JSON）", 16, 700)
    y = Y + 56
    T(x, y, "manifest.json", 13, 700, mono=True); T(x + 120, y, "zip 容器的清单", 12, fill=SUB)
    y = code(x, y + 20, ['{ "container": "2.0.0",', '  "thumbnail": "thumbnail.jpg",', '  "tenants": [', '    { "place": "workpiece/", "who": "catsup_kernel" },', '    { "place": "workbench/", "who": "catsup_workbench" } ] }'])
    y = para(x, y + 2, "tenants 每行只有占哪里、是谁，没有号。thumbnail = 根上的缩略图（没有就不写这个键）。", cw[0] - 32, 12, SUB) + 12
    T(x, y, "workpiece/kernel.json", 13, 700, mono=True); T(x + 180, y, "内核的头", 12, fill=SUB)
    y = code(x, y + 20, ['{ "kernel": "21.0.0",', '  "written_by": "CatsUp v0.20.2-…",', '  "conventions": { "up": "+Z", "length": "m",', '                   "angle": "deg", "color": "sRGB" } }'])
    y += 14
    T(x, y, "workbench/workbench.json", 13, 700, mono=True); T(x + 204, y, "工作台的头", 12, fill=SUB)
    y = code(x, y + 20, ['{ "workbench": "1.0.0" }'])
    y += 14
    T(x, y, "workbench/<模块>.json", 13, 700, mono=True); T(x + 180, y, "config · view · app-state", 12, fill=SUB)
    y = code(x, y + 20, ['{ "version": "1.0.0", "content": { … } }'])
    y = para(x, y + 2, "模块自己的号在自己的文件里。config 的 content：", cw[0] - 32, 12, SUB)
    y = code(x, y + 2, ['{ "groups": { "<配置组>": {', '    "version": "1.0.0",', '    "values": { "<键>": <值>, … } } } }'])
    y = para(x, y + 2, "配置组是配置里的成员，号写在这张表里；住文件的键全部明写。", cw[0] - 32, 12, SUB)
    y = para(x, y + 2, "view、app-state 的 content：子模块也是成员，各有自己的号。", cw[0] - 32, 12, SUB)
    yend = code(x, y + 2, ['{ "submodules": { "<子模块>": { "version": "1.0.0",', '    "values": { "<键>": { "<scope>": <值> } } } } }'])
    # 乙：一样东西的主 JSON
    x = xs[1] + 16
    T(x, Y + 28, "一样东西的主 JSON", 16, 700)
    y = Y + 56
    T(x, y, "workpiece/definitions/<GUID>/properties.json", 13, 700, mono=True)
    y = code(x, y + 20, [
        '{',
        ('  "_version": "1.0.0",', "这样东西的类型的号"),
        '  "_etag": "…", "_timestamp": "…",',
        ('  "name": { "value": "house" },', "没有定义的：没有号"),
        ('  "geometry_type": { "_version": "1.0.0",', "有定义的：号在值里"),
        ('                     "_geometry_version": "3.0.0",', "有几何文件的才有"),
        '                     "value": "mesh" },',
        '  "parts": { "_version": "1.0.0",',
        '             "items": [ { "guid": "<部件的 GUID>",',
        '                          "asset": { "ref": "<GUID>" } } ] }',
        '}'])
    y += 6
    for t in ["类型不写在 JSON 里：文件夹的名字就是类型（definitions/、editor_scenes/ ……），GUID 是下一层文件夹的名字。主 JSON 的文件名每种类型一个（definitions = properties.json）。",
              "除了下划线开头的键，最上面一层的每个键 = 一个 property，值是一个字典。号都写「读这份内容最低需要哪一版」；读的时候取走，写的时候盖上，内存里的值不带号。",
              "引用 = 恰好一个键 ref 的字典。",
              "这个程序不认识号的 property：值原样（连同里面的号）留在原处。没有定义的 property 的值里有没有 _version 是写它的人自己的事，原样来回。最上面不认识的下划线键：带着。",
              "同一个文件夹里还可以有 geometry.safetensors（右边）和内容文件（贴图、声音、文字的字节）。"]:
        T(x, y + 14, "·", 13, 700)
        y = para(x + 14, y + 14, t, cw[1] - 46, 12, SUB, lh=17) - 14 + 4
    # 丙：safetensors
    x = xs[2] + 16
    T(x, Y + 28, "geometry.safetensors（一样东西的全部表）", 16, 700)
    y = Y + 56
    y = code(x, y, [("8 个字节", "头有多长（u64，小端）"), ("头（JSON）", "下面这一段"), ("数据", "一个数组接一个；data_offsets 从数据开头算")], 13, 19)
    y += 10
    y = code(x, y, [
        '{ "0":  { "dtype": "F64",  "shape": [8, 3],  "data_offsets": [0, 192] },',
        '  "1":  { "dtype": "I32",  "shape": [24, 1], "data_offsets": [192, 288] },',
        '  "2":  { "dtype": "BOOL", "shape": [8],     "data_offsets": [288, 296] },',
        '  …',
        '  "__metadata__": { "attributes": "<一段 JSON 文字>" } }'])
    y = para(x, y + 4, "数组的名字只是编号。shape 的第一维 = 这张表有几行，第二维 = 这一列多宽（宽 1 写不写第二维都行）。dtype 四种：F64、I32、U8、BOOL。", cw[2] - 32, 12, SUB, lh=17) + 10
    T(x, y, "attributes：每一列一条声明", 13, 700)
    y = code(x, y + 20, [
        '{ "domain": "point", "name": "position",',
        '  "type": "float_with_unit", "unit": "1e-6 m",',
        '  "default_value": [0, 0, 0], "array": "0" }',
        '{ "domain": "corner", "name": "next",',
        '  "type": "index", "of": "corner",',
        '  "default_value": [-1], "array": "1" }',
        '{ "domain": "corner", "name": "UVMap",',
        '  "type": "float_with_unit", "unit": "px",',
        '  "inheritance": { "merge": "first", "grown": "default_value",',
        '    "differ": "quiet", "interpolation": "linear" },',
        '  "default_value": [null, null], "array": "2" }'])
    y += 6
    for t in ["domain = 哪张表（point、corner、face、edge、active……），name = 列名（任何不空的字符串），array = 数在哪个数组。这三样加数组的 dtype 和 shape 是声明的骨架。",
              "type = 列的种类，七个词：bool、enum、index、float_with_unit、int_with_unit、generic_float、generic_int。别的词 = attributes 块里面不认识或者读不了的列种类，照数组的 dtype 当成普通的数带着。",
              "of（行号列指着哪张表）、unit（单位那句话）、names（enum 的名字）、inheritance（继承规则四栏；grown = default_value 或者 neighbour）跟着种类走；别的键程序不读、原样带着。",
              "default_value = 一格凭空来、没有人给值时填什么：每一列都写，一个分量一个数；行号列是 -1；null = NaN（「没有」），只有写了 null 的列里许有 NaN。",
              "读的时候只照声明认，不从数组的名字里拆任何东西。"]:
        T(x, y + 14, "·", 13, 700)
        y = para(x + 14, y + 14, t, cw[2] - 46, 12, SUB, lh=17) - 14 + 4


def properties(X, Y):
    """property 长什么样（user 12-04：「property长什么样也写一下」）。照各家读它的那个函数抄的。"""
    Wd, Hd = 1744, PROPS_H - 14
    R(X, Y, Wd, Hd, GRAY, sw=1.4, rx=12, fill="#ffffff")
    T(X + 16, Y + 28, "property 长什么样", 16, 700)
    T(X + 172, Y + 28, "一个 property = 主 JSON 最上面一层不以下划线开头的一个键，值是一个字典；只有一个值的 = { \"value\": … }。有定义的值里有 \"_version\"（下面不写出来）；没有定义的没有。", 12, fill=SUB)
    cols = [X + 16, X + 196, X + 880, X + 1010]
    y = Y + 54
    for x, h in zip(cols, ["名字", "值的样子", "内核 · 定义", "意思"]):
        T(x, y, h, 12, 700, SUB)
    rows = [
        ("geometry_type", '{ "value": "mesh" }', "内核", "这样东西的几何是哪一种：登记过的名字（mesh、empty、planar_brep）。几何的号也住这里（_geometry_version）。"),
        ("parts", '{ "items": [ { "guid": "<部件的 GUID>", "asset": { "ref": "<GUID>" }, "override": { "<名字>": { … } } } ] }', "内核", "部件清单。override 可以不写：这一个部件盖掉的 property（值和 asset 上的一样是字典，不带号），整个为单位。"),
        ("transform", '{ "position": [x, y, z], "rotation": { "axis": [x, y, z], "angle": a }, "scale": [x, y, z] }', "内核", "摆放。三样都可以不写；多出来的键留在原处、不看。"),
        ("hidden", '{ "value": true }', "内核", "藏。只有 value 是 true 算开，别的、没写 = 没藏。"),
        ("locked", '{ "value": true }', "内核", "不能改。同上。"),
        ("select_locked", '{ "value": true }', "内核", "锁定选择。同上。"),
        ("layer", '{ "value": { "ref": "<层的 GUID>" } }', "内核", "在哪一层。"),
        ("root", '{ "value": { "ref": "<根的 GUID>" } }', "有定义", "编辑器场景的根（editor_scenes 上）。"),
        ("view_layer", '{ "selected": [ ["<部件的 GUID>", …], … ], "active": ["<部件的 GUID>", …] | null }', "有定义", "选了哪些部件，每一个 = 从根下来的路径；最后选的那一个。不算改过。"),
        ("default_smooth_mode", '{ "mode": "hard", "angle": 30 }', "有定义", "网格的显示做法定的：没单独标的边怎么算软硬。"),
        ("name ……", '{ "value": "house" } 或者别的字典', "没有定义", "没有哪一家登记过定义的名字：没有这一版写的号，谁都能读写，永远带着、不拒读。"),
    ]
    y += 8
    for name, shape, tier, mean in rows:
        y += 25
        out.append(f'<line x1="{X + 16}" y1="{y - 17}" x2="{X + Wd - 16}" y2="{y - 17}" stroke="#d0d7de" stroke-width="1"/>')
        T(cols[0], y, name, 13, 700, mono=True)
        T(cols[1], y, shape, 12, mono=True)
        tone = BLUE if tier == "内核" else GREEN if tier == "有定义" else GRAY   # 「没有定义」= 灰
        pill(cols[2], y, tier, tone, 11)
        T(cols[3], y, mean, 12, fill=SUB)
    para(X + 16, y + 30, "内核的七个都可以不写（「可以没有，但是有了一定得对」）：写了、样子不对 = 过不了元婴的规矩。内核的七个也都有定义（有号）；「有定义」那三个不是内核，元婴不查它们的样子。", Wd - 32, 12, SUB)


def summary():
    items = [
        ("1", BLUE, "结构", "只有一个概念：客户。客户可以转租，号归客户自己管，不认识的原样带着。"),
        ("2", GREEN, "号", "号对不上只有三种后果：照常用、说一句、拒读（原样带着）。判断只在一个文件夹里。"),
        ("3", ORANGE, "名字", "名字可以改：改名表管读得回来，守卫管一个都不漏。"),
        ("4", PURPLE, "谁来批", "正确性归机器。user 只批改不回来的事，只在两个时刻被叫到。"),
    ]
    w = (W - 56 - 48) // 4
    for i, (n, tone, t, d) in enumerate(items):
        x = 28 + i * (w + 16)
        R(x, 92, w, 76, tone, sw=1.4, rx=12)
        badge(x + 14, 136, n, tone)
        T(x + 56, 118, t, 17, 700)
        para(x + 56, 140, d, w - 70, 13, lh=18)


def group(x, y, n, tone, title):
    badge(x, y, n, tone)
    T(x + 40, y, title, 20, 700)


def main():
    out.append(f'<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>')
    out.append(f'<rect width="{W}" height="{H}" fill="{BG}"/>')
    T(28, 50, "三维（CatsUp）文件协议", 28, 700)
    T(28, 76, "设计稿 · 2026-12-03 · 2026-12-04 改过（号归客户自己管 · property 不是客户 · 加密不在这里 · 核心承诺和两档 · 不认识的列照常带着 · 内核和必须有是两件事）", 13, fill=SUB)
    summary()
    promise(28, 180)
    D = 198   # 核心承诺那一条占的高度：下面的整体往下挪
    group(28, 206 + D, "1", BLUE, "结构：客户和转租")
    clients(28, 220 + D)
    zip_picture(28, 444 + D)
    tables(28, 1260 + D)
    group(1034, 468 + D, "2", GREEN, "号：对不上的时候怎么办")
    three_numbers(1034, 482 + D)
    gate(1034, 852 + D)
    beats(1034, 1404 + D)
    carried(1034, 1554 + D)
    group(28, 1614 + D + 26, "3", ORANGE, "名字：怎么改")
    names(28, 1628 + D + 26)
    group(28, 2038 + D + 26, "4", PURPLE, "谁来批")
    approvals(28, 2052 + D + 26)
    group(28, H - SHAPES_H + 16, "5", GRAY, "文件里长什么样（文件库现在真写出来的）")
    shapes(28, H - SHAPES_H + 32)
    properties(28, H - PROPS_H - 20)
    T(28, H - 12, "生成 = 同名 .gen.py。Claude Fable 5.2，2026-12-03；2026-12-04 改过五次（第五次 = property 的值是字典、号住在值里、小表退掉，Claude Fable 5.2 / Claude Opus 5.5；第四次 = 带着的单子、第 5 组；2026-12-09 四个叫法照 user 定的改；第二次 = 收尾：核心承诺、表里面；第三次 = 内核的定义、必须有、内核的名单）。", 12, fill=SUB)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif">\n' + "\n".join(out) + "\n</svg>\n")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "文件契约.svg")
    open(path, "w", encoding="utf8").write(svg)
    print(path, W, H)


main()
