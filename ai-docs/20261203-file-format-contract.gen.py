#!/usr/bin/env python3
# ai-docs/20261203-file-format-contract.gen.py —— 生成 20261203-file-format-contract.svg
# created 2026-12-03 by Claude Fable 5.2
#
# 这张图只收 user 关于三维文件格式说过的话（带日期，出处 = 本机会话记录里 user 的输入），
# 加一栏程序现在的样子（事实）和一栏没定的。没有 AI 的归纳，也没有新的规矩。
# 考古的经过 = ai-docs/talks/20261203-file-format-contract-archaeology.md
# 改图 = 改这个脚本再跑：python3 ai-docs/20261203-file-format-contract.gen.py
import os
from xml.sax.saxutils import escape

W = 1640
PAD = 28
GAP = 22
COLW = (W - PAD * 2 - GAP) // 2
FS = 15          # 正文字号
LH = 23          # 行高
INK = "#1f2328"
SUB = "#57606a"
LINE = "#d0d7de"
BG = "#ffffff"
TONES = {  # 卡片的色条、底色
    "blue": ("#0969da", "#f3f8fe"),
    "green": ("#1a7f37", "#f2faf4"),
    "purple": ("#8250df", "#f8f5fe"),
    "gray": ("#6e7781", "#f6f8fa"),
    "orange": ("#bc4c00", "#fff6ee"),
    "red": ("#cf222e", "#fff5f5"),
}


def width_of(ch):
    return 1.0 if ord(ch) > 0x2E7F else 0.56


def wrap(text, units):
    # 英文词不从中间断；标点不放在行首
    toks, i = [], 0
    while i < len(text):
        ch = text[i]
        if ch.isascii() and (ch.isalnum() or ch in "._/-"):
            j = i
            while j < len(text) and text[j].isascii() and (text[j].isalnum() or text[j] in "._/-"):
                j += 1
            toks.append(text[i:j]); i = j
        else:
            toks.append(ch); i += 1
    lines, cur, w = [], "", 0.0
    for t in toks:
        tw = sum(width_of(c) for c in t)
        hang = t in "，。、；：！？」）】…"
        if w + tw > units and cur and not hang:
            lines.append(cur.rstrip())
            cur, w = "", 0.0
            if t == " ":
                continue
        cur += t
        w += tw
    if cur:
        lines.append(cur)
    return lines


# 一条 = (种类, 日期或标签, 正文)
#   q = user 的原话      a = 统筹（AI）说的、user 回了话的      f = 事实      o = 没定的
def card(x, y, w, tone, title, note, items):
    bar, fill = TONES[tone]
    out, cy = [], y + 54
    inner = w - 36
    if note:
        for ln in wrap(note, (inner) / 13):
            out.append(f'<text x="{x+22}" y="{cy+4}" font-size="13" fill="{SUB}">{escape(ln)}</text>')
            cy += 19
        cy += 6
    for kind, tag, body in items:
        tagw = 62 if tag else 0
        units = (inner - tagw - 22) / FS
        if kind == "q":
            body_ = "「" + body + "」"
        else:
            body_ = body
        lines = wrap(body_, units)
        if tag:
            tcol = bar if kind in ("q", "a") else SUB
            out.append(f'<text x="{x+22}" y="{cy+4}" font-size="13" font-weight="700" fill="{tcol}">{escape(tag)}</text>')
        col = INK if kind in ("q", "f") else SUB
        style = ' font-style="italic"' if kind == "a" else ""
        for ln in lines:
            out.append(f'<text x="{x+22+tagw}" y="{cy+4}" font-size="{FS}" fill="{col}"{style}>{escape(ln)}</text>')
            cy += LH
        cy += 7
    h = cy - y - 2
    head = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{LINE}"/>',
        f'<rect x="{x}" y="{y}" width="6" height="{h}" rx="3" fill="{bar}"/>',
        f'<text x="{x+22}" y="{y+26}" font-size="18" font-weight="700" fill="{INK}">{escape(title)}</text>',
    ]
    return head + out, h


LEFT = [
    ("blue", "一、包里有什么", "", [
        ("f", "", "manifest.json　·　workpiece/　·　workbench/　·　注册的目录　·　别的（没人认的）"),
        ("q", "11-19", "文件头同意，不过就叫manifest.json"),
        ("q", "11-19", "manifest 肯定还是要的，就比如说版本号"),
        ("q", "11-16", "可以，硬规矩，以后除了property attribute之外没有任何truth"),
        ("q", "11-22", "asset就是json + safetensors + blob，以及可derived class，对吗"),
        ("q", "12-02", "工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子。也许我之前有设计"),
        ("q", "12-03", "加，但是不是一个专门的目录，而是可以注册，以后不同的插件也可以注册。可以注册子目录，比如注册了/A/B的话/A/C就ignore"),
        ("q", "12-03", "reference不归workbench"),
        ("a", "统筹", "真相的文件夹外面不认识的附带文件（工作台、以后的封面）：不读、不弹对话框、存的时候不写回，只说一句。"),
        ("q", "12-02", "对。然后可以专门加一个文件夹放需要带的自定义文件。或者mod的文件。"),
        ("q", "12-03", "workbench是managed，外面其实有点无所谓"),
        ("q", "12-02", "扩展名保留，老文件不恋旧"),
    ]),
    ("purple", "三、碰到不认识的东西", "", [
        ("q", "12-03", "为什么拒开，现在内核已经基本上岸了，不应该是拒开范式。现在旧的内核开也只是不认识罢了"),
        ("q", "12-03", "不用拒绝开，property制度就是碰到不认识的不会坏"),
        ("q", "11-14", "当我们物体转换的时候，碰到不认识的数据块就无脑原谅保留。然后这时候再转换回来的时候还会留着，以后就不用问这些问题了。"),
        ("q", "12-01", "配置的规范是每个主人有自己的版本拍子，然后不认识的字段丢掉，认识的字段读或者升级"),
        ("a", "统筹", "配置丢字段、升级字段时说不说一句"),
        ("q", "12-01", "可以说"),
    ]),
    ("gray", "五、筑基期间对旧文件说过的话", "这几句是筑基没做完时说的。12-03 user：「现在内核已经基本上岸了」。", [
        ("q", "11-14", "在把这个做完之前，不要做任何后向兼容。做完之后，我们的文件格式升一个大版本，然后专门做一个移植的小小程序。"),
        ("q", "11-16", "实在不行文件格式跳一个大版本之前的所有文件都作废我都是可以接受的"),
        ("q", "11-16", "原则是不破不立。大不了攒着不发版，做内部测试。如果你要进化的每一步都后向兼容的话那进化浪费的时间太长了"),
        ("a", "统筹", "9 月那条「永远能开」，我建议正式作废，从新格式定下来那天重新起算。"),
        ("q", "11-16", "可以"),
        ("f", "事实", "user 点头的只有「永远能开」这一条。「重新起算」之后没有人做过。"),
    ]),
]

RIGHT = [
    ("green", "二、版本拍子", "", [
        ("q", "09-20", "每个子数据结构都有自己的版本拍，然后专门一个文件夹放迁移代码"),
        ("q", "10-21", "版本纪律能做成catsup moonsinger一样不同component有自己的拍子，然后有一个专门的代码文件夹放升级代码吗？这个变成全家的版本纪律"),
        ("q", "11-19", "我们不同的 component 或者说不同的 property，它们有自己的版本拍子。我们只要这个大的版本、大的框架定了，其他的就都能定。"),
        ("q", "11-19", "Component 的版本，我说的是文件格式的版本，就是像我们那个唱歌软件一样，以后我们要做这个 backward compatibility 的时候，就每个 Component 按照自己的拍子升。不过这样也不一定，对，不一定，因为它们之间是会互联的，会有一些互联的转换关系，所以可能这个样子想太理想了。但反正这个你再想想吧。"),
        ("q", "11-22", "契约号不一定升，因为我们还没有开始真正接入文件做出过作品，除非是内部文件的引用会乱。就是如果程序员需要的话可以升"),
        ("q", "12-01", "一条设置 = 设置组 + 键 + 值。主人是【配置组】的意思吗，用这个比较抽象的词。不绑死工具。然后每个配置组有自己的版本拍子"),
        ("q", "12-03", "我的设计是每个小部件自己维护自己的版本拍子，大的契约基本不动了！"),
        ("q", "12-03", "三个数，patch是小修小补，minor是会有功能上的变化，major是拒开"),
    ]),
    ("orange", "四、文件就是语义（家族硬规则 #9，11-12 起；写歌会话里说的，管全家）", "", [
        ("q", "11-12", "文件向上升版本的时候严禁静默转换……必须要谈对话框，而且说明白进行哪些转换。"),
        ("q", "11-13", "如果没有转换的话，那对话框也就不要……我最讨厌的就是说，我这个一辈子每多一次改动都会多一轮这个转换，最后一个长长的转换算法……尽量就说文件上怎么写我们就怎么弄，可以吧？就相当于我们文件是永生的。"),
        ("q", "11-13", "其实我的心智模型很简单，把它看成一个第三方的位置软件生成的文档"),
        ("f", "注", "「谈对话框」= 弹对话框，「位置软件」= 未知软件，都是语音转写。没写的值怎么补，user 同一条里回的是「按照现在的」。"),
    ]),
    ("gray", "六、程序现在的样子（事实，2026-12-03，v0.19.232）", "", [
        ("f", "契约号", "manifest.json 里一个整数 contract，现在是 20。读的时候不等于 20 = 整份不开，比 20 新、比 20 老都一样（src/catsup-file/read.ts）。"),
        ("f", "升号", "11-17 是 3，12-03 是 20。11-22 user 说「契约号不一定升」之后升了 12 次（8 到 20）。「每次动格式都升号、不等就整份拒开」是 11-22 统筹自己定的做法，user 没说过。"),
        ("f", "工作台", "workbench/ 三个文件各一个整数 beat；每个配置组另有一个整数 beat。不是三个数。"),
        ("f", "工件", "workpiece/ 里面的东西没有各自的拍子，只跟着整份的契约号。"),
        ("f", "升级", "没有任何升级、转换的代码。"),
    ]),
    ("red", "七、没定的", "12-03 user：「不要折腾了，你收束，我自己重新理文件契约」。下面只列问题，不带建议。", [
        ("o", "1", "三个数（major、minor、patch）写在哪一级：整份的契约、每个部件，还是两级都有。"),
        ("o", "2", "workpiece/ 里面「部件」按什么分：11-19 说的是 component 或者 property，同一天说「你再想想」，之后没有定。"),
        ("o", "3", "升级的代码：09-20、10-21 说专门一个文件夹放；11-13 说最讨厌长长的转换算法。两处怎么摆 user 没说。"),
        ("o", "4", "12-03 user 的问句「元婴是不是只管workbench」，没有记录到回答。"),
        ("o", "5", "已经存下来的契约 19 和更早的文件怎么办。"),
    ]),
]


def column(x, y, cards):
    out = []
    for tone, title, note, items in cards:
        els, h = card(x, y, COLW, tone, title, note, items)
        out += els
        y += h + GAP
    return out, y


def main():
    top = 118
    l, yl = column(PAD, top, LEFT)
    r, yr = column(PAD + COLW + GAP, top, RIGHT)
    H = max(yl, yr) + 34
    head = [
        f'<rect width="{W}" height="{H}" fill="{BG}"/>',
        f'<text x="{PAD}" y="50" font-size="28" font-weight="700" fill="{INK}">三维（CatsUp）文件格式的契约：user 的原话</text>',
        f'<text x="{PAD}" y="78" font-size="14" fill="{SUB}">截至 2026-12-03。「」里是 user 的原话，前面是日期（2026 年）；斜体灰字是统筹（AI）说的、user 接着回了话的；「事实」「注」是查得到的事实。</text>',
        f'<text x="{PAD}" y="98" font-size="14" fill="{SUB}">这张图里没有 AI 的归纳和新规矩。文件格式的契约由 user 自己重新理；这张图只是把说过的话摆在一处。</text>',
        f'<text x="{PAD}" y="{H-14}" font-size="12" fill="{SUB}">出处：本机会话记录里 user 的输入（考古的经过 = ai-docs/talks/20261203-file-format-contract-archaeology.md）。生成 = 同名 .gen.py。Claude Fable 5.2，2026-12-03。</text>',
    ]
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif">\n'
           + "\n".join(head + l + r) + "\n</svg>\n")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "20261203-file-format-contract.svg")
    with open(path, "w", encoding="utf8") as f:
        f.write(svg)
    print(path, W, H)


main()
