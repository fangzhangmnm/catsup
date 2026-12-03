#!/usr/bin/env python3
# ai-docs/20261203-file-format-contract.gen.py —— 生成 20261203-file-format-contract.svg
# created 2026-12-03 by Claude Fable 5.2
#
# 图上只画一件事：一个 .catsup 文件（zip）里面是什么。照文件库现在写出来的样子画
# （src/catsup-file/types.ts 的 TYPES、write.ts；src/user-space/workbench/files.ts）。
# 改图 = 改这个脚本再跑：python3 ai-docs/20261203-file-format-contract.gen.py
import os
from xml.sax.saxutils import escape

W = 1280
X0 = 40          # 树的左边
STEP = 34        # 一层缩进
ROW = 34         # 一行的高
XDESC = 470      # 右边说明的左边
INK, SUB, LINE, BG = "#1f2328", "#57606a", "#c9d1d9", "#ffffff"
BLUE, GREEN, PURPLE, GRAY = "#0969da", "#1a7f37", "#8250df", "#6e7781"
MONO = "'JetBrains Mono','Noto Sans Mono CJK SC','DejaVu Sans Mono',monospace"

# (层, 名字, 说明, 颜色, 是不是文件夹)
ROWS = [
    (0, "某个文件.catsup", "一个 zip", INK, True),
    (1, "manifest.json", "{ contract, written_by, conventions }　整份的契约号、谁写的、约定（单位、左手右手这类）", GRAY, False),
    (1, "workpiece/", "真相。每样东西一个文件夹：workpiece/<类型>/<GUID>/", BLUE, True),
    (2, "definitions/<GUID>/", "properties.json　+　geometry.safetensors（有表才有）", BLUE, True),
    (2, "materials/<GUID>/", "material.json", BLUE, True),
    (2, "textures/<GUID>/", "texture.json　+　image.<格式>（有内容才有）", BLUE, True),
    (2, "audio/<GUID>/", "audio.json　+　audio.<格式>（有内容才有）", BLUE, True),
    (2, "texts/<GUID>/", "text.json　+　text.<格式>（有内容才有）", BLUE, True),
    (2, "layers/<GUID>/", "layer.json", BLUE, True),
    (2, "imports/<GUID>/", "import.json", BLUE, True),
    (2, "origins/<GUID>/", "origin.json", BLUE, True),
    (2, "editor_scenes/<GUID>/", "editor_scene.json", BLUE, True),
    (1, "workbench/", "工作台。每个模块一个文件，各带自己的拍子", GREEN, True),
    (2, "config.json", "{ beat, groups: { 配置组: { beat, values } } }", GREEN, False),
    (2, "view.json", "{ beat, keys }　相机、现在在哪一层", GREEN, False),
    (2, "app-state.json", "{ beat, keys }　手上的工具、模式", GREEN, False),
    (1, ".catsup/references/", "注册的目录（现在只有参考窗的牌组）。字节原样带着，文件库不看里面", PURPLE, True),
    (1, "别的路径", "没人注册的：不读，存的时候不写回", GRAY, False),
]


def main():
    top = 96
    H = top + ROW * len(ROWS) + 70
    out = [
        f'<rect width="{W}" height="{H}" fill="{BG}"/>',
        f'<text x="{X0}" y="50" font-size="26" font-weight="700" fill="{INK}">一个 .catsup 文件里面是什么</text>',
        f'<text x="{X0}" y="74" font-size="13" fill="{SUB}">照程序现在写出来的样子画（v0.19.234，2026-12-03）。</text>',
    ]
    ys = [top + i * ROW for i in range(len(ROWS))]
    # 连线：每一行往上找它的父亲
    for i, (lv, *_rest) in enumerate(ROWS):
        if lv == 0:
            continue
        p = max(j for j in range(i) if ROWS[j][0] == lv - 1)
        px = X0 + (lv - 1) * STEP + 8
        out.append(f'<path d="M{px} {ys[p]+10} V{ys[i]} H{px+STEP-12}" fill="none" stroke="{LINE}" stroke-width="1.5"/>')
    for i, (lv, name, desc, col, folder) in enumerate(ROWS):
        x, y = X0 + lv * STEP, ys[i]
        weight = "700" if folder else "400"
        out.append(f'<text x="{x}" y="{y+5}" font-size="15" font-family="{MONO}" font-weight="{weight}" fill="{col}">{escape(name)}</text>')
        out.append(f'<text x="{XDESC}" y="{y+5}" font-size="14" fill="{INK if lv < 2 else SUB}">{escape(desc)}</text>')
    yb = top + ROW * len(ROWS) + 14
    out.append(f'<line x1="{X0}" y1="{yb-14}" x2="{W-X0}" y2="{yb-14}" stroke="{LINE}"/>')
    out.append(f'<text x="{X0}" y="{yb+10}" font-size="13" fill="{SUB}">版本的数现在有三处：manifest.json 的 contract（一个整数，现在是 20）、workbench/ 每个文件的 beat、每个配置组的 beat。workpiece/ 里面的东西没有各自的拍子。</text>')
    out.append(f'<text x="{X0}" y="{yb+34}" font-size="12" fill="{SUB}">生成 = 同名 .gen.py。Claude Fable 5.2，2026-12-03。</text>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="\'Noto Sans CJK SC\',\'PingFang SC\',\'Microsoft YaHei\',sans-serif">\n' + "\n".join(out) + "\n</svg>\n")
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "20261203-file-format-contract.svg")
    open(path, "w", encoding="utf8").write(svg)
    print(path, W, H)


main()
