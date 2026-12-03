#!/usr/bin/env python3
# ai-docs/20261203-file-format-contract.gen.py —— 生成 20261203-file-format-contract.svg
# created 2026-12-03 by Claude Fable 5.2
#
# 图 = 文件协议的设计稿（2026-12-03 user 和统筹讨论中的样子，程序还不是这样）。
# 每一行前面的小牌子：「定」= user 定了的；「提」= 统筹提的、user 还没回。
# user 的原话和每一轮的经过 = ai-docs/talks/20261203-file-protocol-design.md
# 改图 = 改这个脚本再跑：python3 ai-docs/20261203-file-format-contract.gen.py
import os
from xml.sax.saxutils import escape

W = 1700
PAD = 28
GAP = 22
COLW = (W - PAD * 2 - GAP) // 2
FS, LH = 15, 23
INK, SUB, LINE, BG = "#1f2328", "#57606a", "#d0d7de", "#ffffff"
MONO = "'JetBrains Mono','Noto Sans Mono CJK SC','DejaVu Sans Mono',monospace"
TONES = {
    "blue": ("#0969da", "#f3f8fe"), "green": ("#1a7f37", "#f2faf4"), "purple": ("#8250df", "#f8f5fe"),
    "gray": ("#6e7781", "#f6f8fa"), "orange": ("#bc4c00", "#fff6ee"), "red": ("#cf222e", "#fff5f5"),
}
CHIP = {"定": ("#116329", "#dafbe1"), "提": ("#7d4e00", "#fff1c2")}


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
    toks = glued
    lines, cur, w = [], "", 0.0
    for t in toks:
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


def chip(x, y, tag):
    fg, bg = CHIP[tag]
    return [f'<rect x="{x}" y="{y-13}" width="26" height="20" rx="5" fill="{bg}"/>',
            f'<text x="{x+13}" y="{y+2}" font-size="13" font-weight="700" text-anchor="middle" fill="{fg}">{tag}</text>']


def frame(x, y, w, h, tone, title):
    bar, fill = TONES[tone]
    return [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{LINE}"/>',
            f'<rect x="{x}" y="{y}" width="6" height="{h}" rx="3" fill="{bar}"/>',
            f'<text x="{x+22}" y="{y+28}" font-size="18" font-weight="700" fill="{INK}">{escape(title)}</text>']


# 一行 = (牌子, 左栏, 正文)。kw = 左栏的宽（0 = 没有左栏）；mono = 左栏用等宽字
def card(x, y, w, tone, title, sub, rows, kw=0, mono=False):
    out, cy = [], y + 58
    if sub:
        for ln in wrap(sub, (w - 44) / 13):
            out.append(f'<text x="{x+22}" y="{cy}" font-size="13" fill="{SUB}">{escape(ln)}</text>')
            cy += 19
        cy += 8
    for tag, key, text in rows:
        tx = x + 22
        if tag:
            out += chip(tx, cy, tag)
        kx = tx + 38
        indent = 0
        if mono and key.startswith("  "):
            indent, key = 22, key.strip()
        klines = ([key] if mono else wrap(key, kw / FS)) if kw and key else []
        txx = kx + (kw + 14 if kw else 0)
        tlines = wrap(text, (x + w - 20 - txx) / FS)
        fam = f' font-family="{MONO}"' if mono else ""
        for i, ln in enumerate(klines):
            out.append(f'<text x="{kx+indent}" y="{cy+4+i*LH}" font-size="{14 if mono else FS}" font-weight="700" fill="{INK}"{fam}>{escape(ln)}</text>')
        for i, ln in enumerate(tlines):
            out.append(f'<text x="{txx}" y="{cy+4+i*LH}" font-size="{FS}" fill="{INK}">{escape(ln)}</text>')
        cy += max(len(klines), len(tlines), 1) * LH + 8
    h = cy - y - 4
    return frame(x, y, w, h, tone, title) + out, h


LEFT = [
    ("blue", "一、zip 里面", "", 250, True, [
        ("", "某个文件.catsup", "一个 zip。容器不认识 app，只管最基本的元规则（目录这一类）。"),
        ("定", "容器的清单", "容器的号 2.0.0，以前的整数不认；从这里起按生产的标准，不随意丢旧文件。每个客户一行。"),
        ("定", "缩略图、加密", "归容器的规则，照 user 已有的方案。"),
        ("定", "workpiece/", "客户：三维内核，第一个号 21.0.0，基本不动。内核自己的头：号、约定（单位、左右手）。管 GUID、asset 怎么存、目录结构。"),
        ("定", "  <类型>/<GUID>/主 JSON", "里面一张小表：这个 asset 用到的每种 property 一行，写最低需要的号。"),
        ("定", "  geometry.safetensors", "没有自己的号，跟着对应的 property。"),
        ("定", "workbench/", "客户：工作台，一个专门的模块，自己的拍子。"),
        ("定", ".catsup/references/", "客户：参考窗，自己管。"),
        ("定", "没人认领的路径", "带着，原样写回。可以有专门的命令清。"),
        ("定", "加一个客户", "= 容器的清单里多一行。容器的号、内核的号都不动。"),
    ]),
    ("purple", "三、带东西的一层和它的客户", "同一个形状重复三层。每种 asset 类型、每种 property、每种 geometry type 都是拍子各不相同的客户。", 150, False, [
        ("定", "zip 容器", "带着：三维内核、工作台、参考窗、以后的插件。"),
        ("定", "三维内核", "带着：每种 asset 类型、每种 property、每种 geometry type。"),
        ("定", "工作台", "带着：配置、视图、AppState；配置下面是各配置组。"),
        ("定", "不认识的", "都带着：不认识的客户、不认识的字段。免得每次都要开口子。"),
        ("定", "过不过期", "带着的东西由它的主人自己管版本；带它的一层无知。"),
        ("定", "抽象类", "客户抽一个抽象类。"),
        ("提", "客户交", "占哪块地方；现在的号；有哪些字段；读和写（写的时候交「这份内容最低需要哪一版」）。"),
        ("提", "带的一层做", "把客户的东西原样交给它；没人认领的原样带着；留一个格子放客户的号，格子里的数归客户填、归客户解释。"),
        ("提", "带着的单子", "凡是没读的都进一张看得见的单子，写着是什么、多大；清理的命令在这里。"),
    ]),
    ("orange", "五、名字怎么改", "", 150, False, [
        ("定", "不接受", "「定了就不改，拼错也留着」。AI 起坏名字的概率很高；名字不逐个批，开发一段时间之后攒一批一起修。"),
        ("定", "吃书的空间", "同一个会话里反复改主意，不该每次升号。开发版不承诺稳定。"),
        ("定", "登记", "「发过的 / 没发过的」可以考虑，放在仓里的规矩那一侧，不出现在文件里。"),
        ("定", "改名表", "要，用 Unity 那一种：读的时候认老名字，写的时候写新名字。文件会慢慢变干净，也能表达搬家。"),
        ("提", "改名表的限制", "只认名字，不看号。只管纯改名、纯搬家，值一个字节不动。写只写新名字，所以搬家不会留两处。只在一处做，客户看不到老名字。"),
        ("提", "名字不重用", "用过的名字永远不许装别的意思，守卫拦住。加回来而且意思一样，带着的值自己活过来。"),
        ("提", "出过门的名字", "仓里一份登记，每推一次开发版自动记。出过门的名字不见了，必须写明是改名（去向）还是不要了（退役），否则测试是红的。"),
        ("提", "号什么时候动", "开发版里只有 major 动号（user 批）。minor、patch 在发正式版那一下，拿前后两次的登记比出来。"),
        ("提", "要换算的", "合并、拆分、跨 asset 的搬家不进改名表：升 major 写「读旧 major」的代码，或者不救（值带着）。"),
    ]),
]

RIGHT = [
    ("green", "二、三个数：major.minor.patch", "量的是人要不要知道这个东西变了，和工作量无关，也不分是文件契约还是 app 的行为。", 110, False, [
        ("定", "patch", "人不会觉得出 bug。对用户静默。不是数学等价：猫娘换一个发型、加一个发型的字段是 patch；一把工具整个重做也可能只是 patch。"),
        ("定", "minor", "影响行为的变动：人会觉得出 bug，或者被误导。告诉人一句（提示行，不弹框）。"),
        ("定", "major", "会导致重大安全事故。要专门的转换工具（user 批、设计 UX），或者不能开。"),
        ("定", "怎么分", "minor 一样、patch 不一样：新程序开老文件、老程序开新文件，原则上都不会有大问题。"),
        ("定", "文件里写", "读这份内容最低需要哪一版，不是写它的程序是哪一版。"),
        ("定", "少升 major", "模块几乎不升 major：意思要变就换一个新名字。真升的时候才写「读旧 major」的代码。两条都做。"),
        ("定", "升级代码", "patch 和 minor 不放（尽量争取）：新程序读老的，没写的按现在的默认补。"),
        ("定", "告诉人", "两级：minor 提示行一句；major 的转换弹框，一次打开合成一个框。"),
    ]),
    ("gray", "四、判断只有一处：src/backward-compatibility", "比较号、决定怎么读，只在这个文件夹里；别处不许出现版本比较（定）。按模块分文件夹，写得少而精（定）。下面这张表是照定了的几条按大于、小于排出来的，user 还没回。", 300, False, [
        ("", "文件的号比程序的号", "做什么（patch 那一位不看）"),
        ("提", "major 相同，minor 小于或等于", "读；不说话。"),
        ("提", "major 相同，minor 大于", "读看得懂的，看不懂的字段带着；提示一句。存回去时号不低于原来的。"),
        ("提", "major 大于（文件比程序新）", "不读，整个带着，一个字节不动；提示一句。"),
        ("提", "major 小于，有读旧 major 的代码", "弹框说明，同意了才转；不同意就整个带着。"),
        ("提", "major 小于，没有那段代码", "不读，整个带着；提示一句。"),
        ("定", "容器、内核对不上", "只有这两层 major 对不上才整份不开；转换工具只为这两层准备。"),
        ("提", "容器、内核 major 大于", "整份不开，告诉人要更新的程序。"),
        ("提", "容器、内核 major 小于", "走转换工具；没有工具就整份不开。"),
    ]),
    ("red", "六、等 user 说一句的", "", 0, False, [
        ("提", "", "1　改名表生效时（新程序读老文件）不出提示、只在单子里看得见，可以吗。要在硬规则 #9 里明写一句「纯改名、纯搬家不算转换」。"),
        ("提", "", "2　存的时候认识的字段全部明写，不靠「没写就是默认」，可以吗。不这样的话，每改一次默认，没写这个字段的老文件都会跟着变。"),
    ]),
    ("gray", "七、还没动的", "", 0, False, [
        ("", "", "程序现在不是这个样子：整份文件一个整数 20，不等就整份不开；工作台的文件和配置组各一个整数拍子；没有升级文件夹。"),
        ("定", "", "硬规则 #9 的条文跟着改两处（「非转换不可才弹框」对应 major；「不许攒转换链」对应 minor 和 patch 不放升级代码）。"),
        ("定", "", "画画、写歌以后慢慢学过来。落实由另一个 agent 做。"),
    ]),
]


def column(x, y, cards):
    out = []
    for tone, title, sub, kw, mono, rows in cards:
        els, h = card(x, y, COLW, tone, title, sub, rows, kw, mono)
        out += els
        y += h + GAP
    return out, y


def main():
    top = 112
    l, yl = column(PAD, top, LEFT)
    r, yr = column(PAD + COLW + GAP, top, RIGHT)
    H = max(yl, yr) + 30
    head = [
        f'<rect width="{W}" height="{H}" fill="{BG}"/>',
        f'<text x="{PAD}" y="50" font-size="28" font-weight="700" fill="{INK}">三维（CatsUp）文件协议：设计稿</text>',
        f'<text x="{PAD}" y="80" font-size="14" fill="{SUB}">2026-12-03 讨论到这里的样子，程序还没有照它改。每行前面的小牌子：</text>',
    ]
    head += chip(PAD + 470, 80, "定") + [f'<text x="{PAD+502}" y="80" font-size="14" fill="{SUB}">user 定了的</text>']
    head += chip(PAD + 600, 80, "提") + [f'<text x="{PAD+632}" y="80" font-size="14" fill="{SUB}">统筹提的，user 还没回</text>']
    foot = [f'<text x="{PAD}" y="{H-10}" font-size="12" fill="{SUB}">user 的原话和每一轮的经过 = ai-docs/talks/20261203-file-protocol-design.md。生成 = 同名 .gen.py。Claude Fable 5.2，2026-12-03。</text>']
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif">\n'
           + "\n".join(head + l + r + foot) + "\n</svg>\n")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "20261203-file-format-contract.svg")
    open(path, "w", encoding="utf8").write(svg)
    print(path, W, H)


main()
