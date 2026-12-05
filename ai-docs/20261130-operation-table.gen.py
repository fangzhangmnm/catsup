#!/usr/bin/env python3
# 三维（CatsUp）自由建模的操作表（讨论稿）：一条操作一行，看一共有多少操作、各从哪进
# created 2026-11-30 by Claude Opus 5.5 · 讨论记录 = ai-docs/talks/20261130-gesture-base.md 第十六轮
# 来源：新程序的命令清单 api/commands.md（11-30）+ src/user-space/interaction/actions.ts（2026-12-01 之前是 src/app/key-actions.ts）里绑了键的动作；
#       Blender 5.3 手册 modeling/meshes/editing/{vertex,edge,face,mesh}、selecting 的目录；
#       user 11-30 给的「Blender 有、我们一样都没有的」清单；ai-docs/20261127-freeform-modeling/20261127-tool-inventory.md 的九类。
# 2026-12-02（Claude Opus 5.5）：备注列补上手势里滚轮做什么（整理稿 ai-docs/20261202-wheel-in-gestures.md）；「加基本体」原来的备注「F 矩形、C 圆是不是变体（待定）」挪到页脚。
# 改表改这个脚本，再跑：python3 20261130-operation-table.gen.py → 同名 .svg
from pathlib import Path
from xml.sax.saxutils import escape
import re

W = 1400
FONT = "'Noto Sans CJK SC','Source Han Sans SC','PingFang SC','Microsoft YaHei',sans-serif"
out: list[str] = []


def rect(x, y, w, h, fill, stroke="none", sw=1, r=0):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')


def text(x, y, s, size=13, color="#222", weight="normal", anchor="start"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>')


def fit(s, n):
    """一行放不下就截短加省略号（中文算 1，ASCII 算 0.55）。"""
    w = 0.0
    for i, c in enumerate(s):
        w += 0.55 if ord(c) < 128 else 1
        if w > n:
            return s[:i] + "…"
    return s


# 列：标题、宽、可放字数
COLS = [("操作", 210, 15), ("Blender 键", 150, 15), ("新程序", 200, 15), ("工具栏（gizmo 模式）", 170, 12),
        ("右键点在", 150, 10), ("别的入口", 190, 13), ("备注", 270, 20)]
# 每行：操作, Blender 键, 新程序（以「有」开头 = 有；「?」开头 = 没核）, 工具, 右键, 别的入口, 备注
DATA = [
    ("选", [
        ("点选 / 框选 / 套索", "W（循环）", "有（选）", "选", "", "", "拖 = 框（定）"),
        ("全选 / 反选", "A / Ctrl+I", "?", "", "空白", "小窗（反选）", ""),
        ("扩一圈 / 缩一圈", "Ctrl+小键盘 + / −", "有 selectMore/Less", "", "选区", "小窗", ""),
        ("连着的一整块", "L / Ctrl+L", "有 selectLinked", "", "选区", "小窗", ""),
        ("一圈（loop）", "Alt+点", "有 selectLoop", "", "选区", "小窗", ""),
        ("一环（ring）", "Ctrl+Alt+点", "没有", "", "选区", "小窗", ""),
        ("只留这一个 / 取消这一个", "Shift+点（切换）", "没有", "", "", "小窗", "点中已选着的弹小窗（倾向）"),
        ("最短路径", "Ctrl+点", "没有", "", "", "小窗", "user 清单"),
        ("选相似", "Shift+G", "没有", "", "选区", "小窗", "user 清单"),
        ("选非流形", "Ctrl+Shift+Alt+M", "没有", "", "空白", "", "user 清单"),
        ("隔一个取消", "（菜单）", "没有", "", "", "小窗", ""),
        ("尖锐边 / 随机 / 镜像选", "（菜单）", "没有", "", "", "", ""),
        ("只选点 / 边 / 面", "1 / 2 / 3", "?", "", "", "视口上方三颗钮", ""),
        ("隐藏 / 全部显示 / 藏别的", "H / Alt+H / Shift+H", "有（键）", "", "选区 / 空白", "", ""),
    ]),
    ("挪点（只改位置）", [
        ("移动 / 旋转 / 缩放", "G / R / S", "有 transformPoints", "变换", "", "", "三个 gizmo 合租一格"),
        ("直接拖着挪", "（Tweak 工具）", "?", "Tweak", "", "", "按在已选的上 = 整块（定）"),
        ("沿法线", "Alt+S", "?", "", "选区", "", ""),
        ("沿边滑 / 沿点滑", "G G / Shift+V", "有（键：滑动开关）", "", "选区", "", ""),
        ("切变 / 弯曲", "（工具 / 菜单）", "没有", "", "选区", "", ""),
        ("软选择", "O", "?", "", "", "马前炮（开关）", "半径：滚轮、[ ]（开着时）"),
    ]),
    ("位置调整（只挪点，按规则重排选中的点；user 11-30 全要）", [
        ("二向箔（投到平面）", "S X 0 / LoopTools Flatten", "没有", "", "选区", "", "方向、压到哪、力度"),
        ("拉直（投到直线）", "S X 0 S Y 0", "没有", "", "选区", "", ""),
        ("成圆（投到圆）", "LoopTools Circle", "没有", "", "选区", "", ""),
        ("变成球（投到球面）", "Shift+Alt+S", "没有", "", "选区", "", ""),
        ("等距", "LoopTools Space", "没有", "", "选区", "", ""),
        ("曲线", "LoopTools Curve", "没有", "", "选区", "", ""),
        ("松弛", "LoopTools Relax", "没有", "", "选区", "", ""),
        ("光滑点", "（菜单）", "没有", "", "选区", "", "和松弛很像"),
        ("拉普拉斯光滑", "（菜单）", "没有", "", "选区", "", "保体积"),
        ("随机", "（菜单）", "没有", "", "选区", "", ""),
        ("照笔迹拉", "LoopTools Gstretch", "没有", "", "选区", "", "要先有画笔迹的工具"),
    ]),
    ("贴标记（形状不变）", [
        ("边标记（棱、缝、锐）", "Ctrl+E 菜单", "有 setEdgeMarks", "", "边", "", ""),
        ("翻面", "Alt+N 菜单", "有 flipFaces", "", "面", "", ""),
        ("法线重算朝外", "Shift+N", "没有", "", "面 / 空白", "", ""),
        ("折痕", "Shift+E", "没有", "", "边", "", ""),
        ("指定材质", "（材质面板）", "没有", "", "面", "", ""),
    ]),
    ("补（在空处加面）", [
        ("加基本体", "Shift+A", "有 addPrimitive", "加", "空白", "", "圆：拖着时滚轮 = 段数"),
        ("复制并挪", "Shift+D", "有（键）", "", "选区", "", "阵列在这里磨"),
        ("连成面", "F", "有 fillFaces（键）", "面", "点 / 边", "", "面在工具栏（定）"),
        ("连接两点", "J", "有（键）", "", "点", "", ""),
        ("补洞", "Alt+F", "没有", "", "边", "", "user 清单"),
        ("网格填充", "（菜单）", "没有", "", "边", "", "user 清单"),
        ("桥接两圈", "（菜单）", "没有", "左栏（第二组）", "边", "", "user 清单"),
        ("放样（几圈连成管子）", "LoopTools Loft", "没有", "左栏（第二组）", "边", "", "user 11-30 要"),
        ("面中间加一个点", "（菜单）", "没有", "", "面", "", ""),
    ]),
    ("长出来（原来的推出去，中间长一圈）", [
        ("挤出（整块）", "E", "有 extrudeRegion", "挤出", "面 / 边 / 点", "", "两个工作台都叫挤出（定）"),
        ("各自挤出", "Alt+E 菜单", "有 extrudeFaces", "", "面", "", ""),
        ("插入", "I", "有 insetFaces", "?", "面", "", "合不合租：右键分开后各在各的菜单"),
        ("倒角（边）", "Ctrl+B", "有 bevelEdges", "?", "边", "", "拖着时滚轮 = 段数"),
        ("倒角（点）", "Ctrl+Shift+B", "有 bevelPoints", "?", "点", "", "拖着时滚轮 = 段数"),
        ("旋转成型", "（工具 / 菜单）", "没有", "", "选区", "", "阵列类：段数"),
        ("螺旋", "（菜单）", "没有", "", "选区", "", ""),
        ("加厚", "（菜单）", "没有", "", "面", "", "user 清单"),
        ("线框", "（菜单）", "没有", "", "面", "", ""),
        ("挤到光标处", "Ctrl+右键", "没有", "", "", "", ""),
    ]),
    ("切（点和边变多）", [
        ("刀", "K", "有 knife", "刀", "", "", "引导线 = 真会走的路；再点末点完成"),
        ("环切", "Ctrl+R", "有 cutLoop", "环切", "边", "", "按下定圈，拖 / 挪 = 滑；滚轮 = 几刀"),
        ("平面一刀切", "（工具）", "没有", "", "", "", "user 清单"),
        ("细分", "（菜单）", "没有", "", "边 / 面", "", "user 清单"),
        ("三角化", "Ctrl+T", "没有", "", "面", "", "user 清单"),
        ("投影刀", "（菜单）", "没有", "", "", "", ""),
        ("偏移环切", "（工具）", "没有", "", "边", "", ""),
    ]),
    ("并和删（点边面变少）", [
        ("删除", "X 菜单 / Delete", "有 deleteElements", "", "选区", "", ""),
        ("溶解", "X 菜单 / Backspace", "有 dissolve", "", "边 / 点", "", ""),
        ("有限溶解", "（菜单）", "有 dissolveLimited", "", "选区", "", ""),
        ("溶解退化", "（清理菜单）", "有 dissolveDegenerate", "", "空白", "", ""),
        ("删孤立的", "（清理菜单）", "有 deleteLoose", "", "空白", "", ""),
        ("合并点", "M 菜单", "有 mergePoints", "", "点", "", ""),
        ("按距离合并", "M 菜单", "有 mergeByDistance", "", "选区 / 空白", "", ""),
        ("塌边", "M 菜单", "有 collapseEdges", "", "边", "", ""),
        ("三角并四边", "Alt+J", "没有", "", "面", "", "user 清单"),
        ("擦掉", "（橡皮工具）", "?", "橡皮", "", "", ""),
    ]),
    ("撕开（连着的断开）", [
        ("撕开", "V", "没有", "", "点 / 边", "", "user 清单"),
        ("撕开并填", "Alt+V", "没有", "", "点 / 边", "", ""),
        ("拆开", "Y", "没有", "", "选区", "", "user 清单"),
        ("分离成另一个物体", "P", "没有", "", "选区", "", "user 清单"),
    ]),
    ("整体重算（看整个网格）", [
        ("对称化 / 镜像", "（菜单）", "没有", "", "空白", "马前炮（对称开关）", "user 清单；修改器那一层另想"),
        ("布尔", "（菜单）", "没有", "", "选区", "", "user 清单"),
        ("相交切", "（菜单）", "没有", "", "选区", "", "user 清单"),
        ("凸包", "（菜单）", "没有", "", "选区", "", ""),
        ("减面", "（清理菜单）", "没有", "", "空白", "", ""),
        ("展开 UV", "U", "没有", "", "空白", "", ""),
    ]),
    ("物体和部件（不是网格里的）", [
        ("复制 / 剪切 / 粘贴", "Ctrl+C / X / V", "有（键）", "", "物体 / 空白", "", ""),
        ("删部件", "X / Delete", "有 document.part.delete", "", "物体", "", ""),
        ("建组件 / 炸开", "Ctrl+G / Ctrl+Shift+G", "有（键）", "", "物体", "", ""),
        ("做成唯一", "（菜单）", "有 part.makeUnique", "", "物体", "", ""),
        ("换主人 / 排顺序", "（层级面板）", "有 setOwner / reorder", "", "物体", "", ""),
        ("合并成一个物体", "Ctrl+J", "有（键）", "", "物体", "", ""),
    ]),
    ("历史", [
        ("撤销 / 重做", "Ctrl+Z / Ctrl+Shift+Z", "有 history.undo/redo", "", "", "两颗钮", ""),
    ]),
]

RH, HH, CH = 26, 34, 30
rows_n = sum(len(r) for _, r in DATA)
have = sum(1 for _, r in DATA for row in r if row[2].startswith("有"))
none = sum(1 for _, r in DATA for row in r if row[2].startswith("没有"))
unk = rows_n - have - none

y = 48
text(30, y, "三维 · 自由建模的操作表（讨论稿）", 30, "#111", "bold")
y += 28
text(30, y, "2026-11-30 · Claude Opus 5.5（12-02 补滚轮）· 一条操作一行；分类照 11-27 的九类（按「对网格做了什么」）；全部默认下架，一个一个上（定）", 14, "#666")
y += 22
text(30, y, f"共 {rows_n} 行：新程序有 {have} · 没有 {none} · 没核 {unk}。「新程序」列写的是 api/commands.md 里的命令名，或者 key-actions 里绑了键的动作（写「有（键）」）。", 14, "#666")
y += 22
lx = 30
for fill, lab in (("#e8f5e9", "新程序有"), ("#f4f4f4", "新程序没有"), ("#fff8e1", "没核")):
    rect(lx, y - 13, 18, 16, fill, "#bbb", 1, 3); text(lx + 24, y, lab, 13, "#444"); lx += 24 + 14 * len(lab) + 24
text(lx, y, "右键点在：选区 / 没选的图元（面、边、点）/ 空白 / 物体（第十五轮的分法，没拍）", 13, "#444")
y += 22

tw = sum(c[1] for c in COLS)
rect(30, y, tw, HH, "#37474f")
cx = 30
for t, w, _ in COLS:
    text(cx + 8, y + 22, t, 13, "#fff", "bold"); cx += w
y += HH
for cat, rows in DATA:
    rect(30, y, tw, CH, "#cfd8dc")
    text(38, y + 20, f"{cat}（{len(rows)}）", 14, "#111", "bold")
    y += CH
    for i, row in enumerate(rows):
        st = row[2]
        fill = "#e8f5e9" if st.startswith("有") else ("#fff8e1" if st.startswith("?") else "#f4f4f4")
        rect(30, y, tw, RH, fill)
        out.append(f'<line x1="30" y1="{y + RH}" x2="{30 + tw}" y2="{y + RH}" stroke="#e0e0e0"/>')
        cx = 30
        for (t, w, n), cell in zip(COLS, row):
            col = "#888" if cell in ("没有", "?") else "#222"
            text(cx + 8, y + 18, fit(cell, n), 13, col, "bold" if cx == 30 else "normal"); cx += w
        y += RH
y += 24
for s in ("手势里的滚轮（2026-12-02）：环切 = 几刀、倒角和加基本体的圆 = 段数、移动 / 旋转 / 缩放开着软选择 = 半径（照 Blender；按着 Ctrl / Alt 的滚轮照旧缩放）。别的操作滚轮 = 缩放。整理稿 ai-docs/20261202-wheel-in-gestures.md。",
          "加基本体：F 矩形、C 圆是不是变体（待定）。",
          "还没放进来的：视图类（缩放到全部、X 光）、画画、硬表面独有的（画线、卷尺、推拉的 CAD 吸附）、修改器那一层。",
          "Blender 的「工具」和「菜单操作」常是同一个操作的两种模式（例：插入工具出圆圈把手，按 I 是挪鼠标定量），所以表里一个操作只占一行，工具和入口分列写。"):
    text(30, y, s, 13, "#555"); y += 20
y += 16

H = int(y)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{FONT}">\n'
       f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>\n' + "\n".join(out) + "\n</svg>")
Path(__file__).with_suffix("").with_suffix(".svg").write_text(svg, encoding="utf-8")
print("wrote", H, rows_n, have, none, unk)
