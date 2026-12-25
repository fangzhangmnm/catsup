# 三维大局图的生成脚本：python3 ai-docs/golden/整体的代码架构.gen.py → ai-docs/golden/整体的代码架构.svg
# edited 2026-12-04 by Claude Fable 5.2（user 12-04：「理论上系统层和以下是一个，除了注入的少数白名单的少数浏览器依赖，是一个不需要浏览器的比如可以Nodejs跑的包……总之就是一个headless，只通过mcp交流的东西，你大局图也帮我画好这个线」）：
#   用户态和系统层之间画一条线 = API（user 12-03：「我们的api就是系统层和用户态之间的接口」）= 无头骑士的边界；基础设施层的小标题下面写明哪两家要浏览器、是注入的。
# edited 2026-11-30 by Claude Opus 5.5：回到一整张大局图，不分用户态、内核态大局图（user 11-30：「是不是还是画一整张大局图，然后交互专门拆一张图，更好。不分用户态和内核态，到时候灵活一点」）。
#   ① 用户态从门户换回粗的几格（app 壳、交互、界面、画风 / 相机 / VR），交互只留一格、细节在 ai-docs/golden/交互的规则.svg；
#   画风从系统层挪到用户态（user「画风 用户态同意」）；渲染引擎 Minccino 挪到基础设施层（user「小老鼠 基础设施同意」：它只 import 随仓带的 three）；显示 src/workpiece-view 留在系统层（user「同意」）。
#   系统层加一块虚框地皮「摆放、部件和物体属性」（user 11-30：「摆放和部件我们欠一个和只有建模同等级的系统，property是不是也合租，可以先给一个虚框地皮」）。
#   同晚第二次（user 11-30）：财政部挪到基础设施层（「我觉得应该是基础设施吧。比较它们更接近，以后基础设施层我在想办法设计」）；
#   吸附拆开——自由建模的吸附归自由建模、硬表面的对齐归硬表面，两家共用的叫「3d 的拾取基座」（「两个系统各自招安，然后共用的这一块叫做3d的拾取基座」「有些系统被其他系统当中间层用的，没关系」）；
#   选并进 3d 的拾取基座（user「选为什么不归拾取基座」）。指针这一帧的形状写明是接口、实现在用户态（user「好」）。交互那一格只写清边界（「交互不是专门开一张图吗，让新的agent做，我们这里只要话清楚边界就可以了」）。目录没搬。
#   自由建模的工具 src/freeform/tools 归进交互那一格（三维 CLAUDE.md：自由建模的工具属于用户态）。文件从 20261130-kernel-big-picture.gen.py 改名而来。
# 2026-11-30 Claude Opus 5.5 从 ai-docs/old-big-pictures/20261128-big-picture.gen.py 抄出来改名（user 11-30：「原来的的大局图里面用户态指路一下。改名叫做内核态大局图……可以开一个新的svg，旧的算历史」「两张大局图相互指路」）。
# 旧的大局图留作历史，不再改。
# created 2026-11-28 by Claude Opus 5.5（user「catsup 画一下新的大局图」）。
# edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：最底下那一层定名「基础设施层」，文件库的目录搬到 src/catsup-file（user：「基础设施层 同意 ，然后源码目录下面单开」）。
# edited 2026-12-09 by Claude Fable 5.2（上岸表第 137 件「接库」）：app 壳多一格「图库（又一种家）」，基础设施层多一格「同步库、图库包」，文件库那一格的「没接图库和网盘」拿掉。
# edited 2026-11-30（第二次）by Claude Fable 5.2（上岸表第 116 件做完）：元婴加一排「检查点」；文件库那一格改成不带状态、和元婴互不 import；app 壳那一格写上接两边的模块。
# 图里的话和数都写在下面几张表里；改图 = 改这里再跑一遍，不手改 svg。
# user 11-28：「大局图不显示todo，只管静态的现状」——要做的事在 ai-docs/20261128-todo-before-landing.md，不进这张图。
# 数是 2026-11-28 在分支 foundation-1（aa6c1a42）上用 find + wc 数的：文件数和行数，不算测试。
# edited 2026-11-28 by Claude Fable 5.2：自由建模那一格和老内核那一格照「合并点、溶解换完、转接删了」之后的样子改（那两格的数重数过，别的没动）。
# edited 2026-11-28 深夜（第二次）by Claude Opus 5.5：user「各家系统应该同时读元婴和derived data」「往上走的箭头你也没有画，看一下旧的是怎么画的」→ 元婴和算出来的数据并排放在最底下、各家直接读两样；照 11-27 那张图补回蓝往下 / 橙往上两种箭头和图例。
# edited 2026-11-28 深夜 by Claude Opus 5.5：分层改对（user「编辑和显示应该是同层的系统，都是不同的系统。然后他们依赖的是元婴和derived data as 中间service」）：
#   编辑引擎和读的系统放进同一个框、之间没有箭头；名单（src/document-model/derived，只引 src/document-model/undo 的类型）和三角形的缓存拿出来成「算出来的数据：中间服务」一层，在元婴上面；共用的小库也放这一层、标明不是服务。
# edited 2026-11-28 晚 by Claude Opus 5.5（验收上岸表第 9–15 件）：照 main 的 5527a3a1（v0.19.115，新程序上开发版）重画；红框改成标「下午那张图之后变的」；
#   数全部重数过，数法统一 = .ts、不含测试（以前那版的数法没留下，所以有几格的数和以前差一点不代表改过，比如画画）。
# edited 2026-11-30 by Claude Opus 5.5（上岸表第 114 件）：几何类型那一格加「内置列的声明」「mesh 每一列写继承规则」。
# edited 2026-11-29 by Claude Fable 5.2（上岸表第 99 件）：元婴里「几何类型（geometry type）」那一格从「还没有 · 在谈」改成有了；工件那一格的「内置列删不掉」拿掉。
# edited 2026-11-29 by Claude Fable 5.2（上岸表第 97 件）：元婴里「列的单位（attribute-unit）」那一格从「还没有」改成有了；度量衡那一格的话照登记册改。
# edited 2026-12-03 by Claude Opus 5.5（上岸表第 163 件）：小库加一格 NURBS src/utilities/nurbs。
# edited 2026-11-28 深夜 by Claude Fable 5.2（上岸表第 62 件）：「共用的小库」那一格加上几何算法小库 src/utilities/geometry 和度量衡小库 src/utilities/units（只这一格的数重数过）。
# edited 2026-12-04 晚 by Claude Fable 5.2（文件协议收尾工单第 2 刀）：列的单位那一格——规矩「单位要登记过」拿掉了；几何类型那一格加「必须有是另一件事、角的 edge 进门时恢复」。
# edited 2026-12-06 by Claude Fable 5.2（部件引擎工单第 9 刀）：selection-broadcasting 那一格加「多来一份给了 dest = 抄到另一层」。
# edited 2026-12-16 by Claude Opus 5.5（绘制返工工单第 9 刀）：系统层分两层画——系统（不带状态的函数）、系统的底座（带状态，一种内容的唯一写手）；画画的工具改成实的；画画那一半、笔尖的标准答案照现状。
# edited 2026-12-13 by Claude Fable 5.2（绘制工单第 30 刀）：APIRegistry 那一格加「face 到了另一个定义之后叫谁」。
# edited 2026-12-06 by Claude Fable 5.2（部件引擎工单第 8 刀）：APIRegistry 那一格加「照几何类型找命令」；部件引擎六条；selection-broadcasting 不再有路由的表。
# edited 2026-12-08 by Claude Fable 5.2（对称的切开和夹住）：系统层「修改器系统」那一格多一句——夹住（修改器交坐标面，总接线递给自由建模的登记）、「加对称」先切开。
# edited 2026-12-07 by Claude Fable 5.2（修改器工单第 3、4 刀）：系统层「修改器系统」那一格多一句——位移换算，和「回到存着的」（src/systems/to-stored）。
# edited 2026-12-08 by Claude Fable 5.2（修改器工单第 6 刀）：修改器系统那一格加细分和 modifier.move；derived attributes、三角形的缓存两格写明两份表什么时候不一样、谁读哪一份；小库多 subdivision。
# edited 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：系统层多一格「修改器系统」（src/systems/modifiers）；derived attributes 那一格改成「照清单一步一步算」。
# edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：派生数据那张图最左多一格 derived attributes（三角形的缓存、吸附对象、交给显示的三角形和线读的表从它来），五列。
# edited 2026-12-05 by Claude Opus 5.5（部件引擎工单第 3 刀）：「（地皮）部件引擎」那一格换成部件引擎这一家（src/systems/parts，四条命令）。
# edited 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）：系统层多一格「API 的登记（APIRegistry）」；元婴里「命令的登记」那一格改成只有「名字 → 程序」；自由建模的命令那一格写上 adapter。
# edited 2026-12-18 by Claude Opus 5.5（元婴返工工单第 6 刀）：adapter 那一层没有了——mesh.* 是系统层的命令，经开着的命令写；APIRegistry 那一格写上开着的命令。
# edited 2026-12-04 by Claude Fable 5.2（上岸表第 171 件）：工件那一格写上版本不对拒读的东西；文档的口那一格写上各家交的 property 的定义；
#   文件库、文件协议的判断、开存文件三格照「号归客户自己管」「坏了的和版本不对的分开」改。
# edited 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）：文件库、开存文件两格照新的包重写（zip 容器 2.0.0 → 三维内核 21.0.0 → asset 类型 → property / 几何类型；工作台、参考窗是容器转租出去的客户；
#   不认识的、封着的带着、原样写回；整数的契约号没有了）；基础设施层加一格「文件协议的判断」src/backward-compatibility。
# edited 2026-12-03 by Claude Fable 5.2（接参考窗）：文件库那一格写上注册的目录（契约号 20）；总接线那一格写上参考窗的三处接线。
# edited 2026-12-03 by Claude Fable 5.2（上岸表第 133 件）：工作台、文档的生命周期、文件库三格写上工作台的三个文件存进包（workbench/），契约号 19。
# edited 2026-11-29 by Claude Fable 5.2：整张图重排（user：「元婴里面是有一个顺序的，下面不知道上面，然后文件库，壳都和元婴没关系，放在别的地方」「derived data和中间服务也没分开来」「元婴右边是derived data，然后他们上面是中间服务，再上面是系统，再上面是用户态，然后最下面是壳和文件库和各种utility」；最下面的壳 = PWA 容器，用户态的壳 = app 壳）。
#   元婴和派生数据里面的上下次序 = 代码里的 import（不算测试）；格子里的行数没有重数，拿掉了；红框红字（「上一张图之后变的」）拿掉了，▲ 那几条并进正文。
# edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：系统层加财政部（src/systems/resource-management）；派生数据那张图加 derived query「在不在部件树里」，
#   部件图那一格去掉「孤儿几何各自放掉」、部件图到吸附对象和显示的两条箭头拿掉（第 106 件的订阅没了）。
# edited 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md；user 12-09：「好，现在大局图更新一下」）：还没做的照虚框的先例画——
#   用户态多一格虚框「画画的工具和界面」；系统层多一排两格虚框「UV 系统」「绘制系统」；派生数据多两格虚框「每一格归谁」「最后那一份上的落点」；
#   小库多一格虚框「铺法、笔尖的标准答案」；基础设施层多一格「画画内核」；系统层「画画」那一格照现在的样子改。
# edited 2026-12-09 by Claude Fable 5.2（绘制工单第 6 刀）：派生数据里「每一格归谁」「最后那一份上的落点」改成实的；两格各多一条箭头（每一格归谁也读三角形的缓存，落点也读 derived attributes 的来历）。
# edited 2026-12-09 by Claude Fable 5.2（绘制工单第 5 刀）：「UV 系统」改成实的；小库那一格拆成「铺法」（实的）和「笔尖的标准答案」（虚框）。
#   顺手修：12-09 接库时基础设施层那一排多了「同步库、图库包」，画的还是前四格，「文件库」被挤出了图（「文件协议的判断」12-03 加了格子、一直没画出来）——改成两排，都画上。
# edited 2026-12-21 by GPT-6.2 Sol（Codex，型号由用户在本次会话确认）：BRep 第 11 刀，缓存共用圈界，切法按类型给。
import math
import re
# edited 2026-11-29（第二次）by Claude Fable 5.2：user「系统和中间服务这个划分是我失策了……也许没有中间服务。元婴和派生数据是数据基座。然后编辑网络的底层动作绝对属于自由建模私有」→ 中间服务那一层拿掉；元婴和派生数据外面加「数据基座」的框；「编辑网格」接口画回自由建模里面。
# edited 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）：渲染引擎那一格写「只收八条轴的值」；画风那一格多入口树、读文件的检查。
# edited 2026-12-10 by Claude Fable 5.2（验收画风工单第 2 刀）：画风 = 七条轴加选中的那一套；X 光不在画风里。
# edited 2026-11-29 by Claude Opus 5.5（上岸表第 104 件）：显示把点接上——交给显示的三角形和线带上点；选中的标记出「现在在哪一层」的全部的点和选着的点；显示那一格写上点样子由壳从画风递给引擎。
# edited 2026-11-29（第三次）by Claude Fable 5.2：user「派生数据没有地层关系，只是普通的DAG，然后系统可以分更小的框，小库也是，这样好读一点，然后元婴假的一层你忘了写吗？」（「假的」= 加的，语音）→ 派生数据画成带箭头的图；系统、小库拆成小框；元婴里画上还没有的「几何类型」那一层（虚线），和部件和展开并排。
# edited 2026-12-23 by Claude Code（BRep 工单第 33 刀）：派生数据那张图加一格点边的空间索引。
# edited 2026-12-25 by Claude Code（BRep 工单第 31 刀）：系统层多一格 planar-brep 的底座。
# edited 2026-12-25 by Claude Code（BRep 工单第 34 刀）：派生数据那张图加一格面包围盒。
from html import escape
from pathlib import Path

W = 1800
PAD = 40
GAP = 16
STATUS = {  # 填色, 边色, 角标
    "green": ("#dff1df", "#3d7a3d", "新的线 · 在用"),
    "yellow": ("#fff3c9", "#b08f1f", "新的线 · 缺一块"),
    "orange": ("#ffe1cc", "#c0602a", "老代码 · 新的线还借着用"),
    "grey": ("#ececec", "#8a8a8a", "旧的线"),
    "none": ("#ffffff", "#9a9a9a", "还没有"),
}
CHANGED = "#d0342c"


def tw(s, size):
    """估一行字的宽：中文 1 个字号，别的 0.56 个字号。"""
    return sum(size if ord(ch) > 0x2E80 else size * 0.56 for ch in s)


def wrap(s, size, width):
    out, cur = [], ""
    for ch in s:
        if tw(cur + ch, size) > width:
            # 英文单词不从中间断开：这一行里有空格、断点落在单词中间 = 从最后一个空格断（2026-12-07）
            k = cur.rfind(" ")
            if ch.isascii() and ch.isalnum() and cur[-1:].isascii() and cur[-1:].isalnum() and k > 0:
                out.append(cur[:k])
                cur = cur[k + 1:] + ch
            else:
                out.append(cur)
                cur = ch
        else:
            cur += ch
    if cur:
        out.append(cur)
    return out or [""]


svg = []


def text(x, y, s, size=13, color="#1b1b1b", bold=False, anchor="start"):
    svg.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{"bold" if bold else "normal"}" fill="{color}" text-anchor="{anchor}">{escape(s)}</text>')


def box_lines(b, w):
    """一格里每一行字：(字, 字号, 颜色, 粗)。"""
    inner = w - 28
    rows = [(l, 17, "#1b1b1b", True) for l in wrap(b["title"], 17, inner)]
    if b.get("where"):
        b["where"] = re.sub(r"（[^）]*(是|时)[^）]*）|\s*\d+ 个(?: [\d,]+ 行)?|\s*[\d,]+ 行", "", b["where"])  # 行数没重数，不画
        rows += [(l, 12, "#555", False) for l in wrap(b["where"], 12, inner)]
    rows.append(None)
    for p in b.get("body", []) + b.get("more", []) + b.get("new", []):
        rows += [(l, 13, "#1b1b1b", False) for l in wrap(p, 13, inner)]
    if b.get("design"):
        rows.append(None)
        rows += [(l, 12.5, "#1f5fa8", False) for l in wrap(b["design"], 12.5, inner)]
    return rows


def box_height(b, w):
    h = 46
    for r in box_lines(b, w):
        h += 8 if r is None else r[1] + 6
    return h + 10


def draw_box(b, x, y, w, h):
    fill, stroke, tag = STATUS[b["status"]]
    dash = ' stroke-dasharray="6 4"' if b["status"] == "none" else ""
    sw, sc = 1.3, stroke
    svg.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="8" fill="{fill}" stroke="{sc}" stroke-width="{sw}"{dash}/>')
    label = b.get("tag", tag)
    text(x + 14, y + 20, label, 11.5, stroke, True)
    cy = y + 30
    for r in box_lines(b, w):
        if r is None:
            cy += 8
            continue
        s, size, color, bold = r
        cy += size + 6
        text(x + 14, cy, s, size, color, bold)


def row(boxes, x0, width, y):
    """一排格子，按 span 分宽；返回这一排的高。"""
    total = sum(b.get("span", 1) for b in boxes)
    unit = (width - GAP * (len(boxes) - 1)) / total
    ws = [unit * b.get("span", 1) + GAP * (b.get("span", 1) - 1) for b in boxes]
    h = max(box_height(b, w) for b, w in zip(boxes, ws))
    x = x0
    for b, w in zip(boxes, ws):
        draw_box(b, x, y, w, h)
        x += w + GAP
    return h


def section_title(y, title, note):
    text(PAD, y, title, 21, "#1b1b1b", True)
    if note:
        text(PAD + tw(title, 21) + 18, y, note, 13, "#555")


def arrow(y, label):
    cx = W / 2
    svg.append(f'<line x1="{cx}" y1="{y}" x2="{cx}" y2="{y + 26}" stroke="#2a62b8" stroke-width="2.5"/>')
    svg.append(f'<polygon points="{cx - 7},{y + 20} {cx + 7},{y + 20} {cx},{y + 32}" fill="#2a62b8"/>')
    text(cx + 16, y + 22, label, 13, "#2a62b8")
    return 44


# ───────────────────────── 图的内容 ─────────────────────────

YUAN_TOP = [
    dict(status="green", title="文档的口", where="src/document-model/document 2 个 561 行 · 命令的登记 235 行",
         body=["一份打开的文档对外的口：手势、撤销重做、历史最上面是哪一步、检查点。各模块交来的登记（命令、规矩、派生数据、这一家定义的 property 的名字和号）在这里装起来。宽读窄写，自己不存东西。",
               "property 的定义不在一张中心的表里：给一个 property 定意思的那一家，在自己的文件里、名字常量旁边写定义（名字 → 号），随登记单交上来；这里只收成一张表交出去，不比号。没有人定义的 property 是公共的：没有号，谁都能读写（上岸表第 171 件，12-04）。",
               "建文档 = 空的，或者照一批读好的内容建。不认识文件库。读好的内容进门时各家先整理一遍（现在只有几何类型：没写继承规则的列照默认表补上），要对人说的事从这里交出去（12-04）。"]),
    dict(status="green", title="工件", span=1.25, where="src/document-model/asset-workpiece 1,154 行（11-27 是 882）· 底层的命令 207 行",
         body=["一样东西 = JSON + 表 + 字节；每条命令之后过规矩。",
               "版本不对拒读的东西住这一层（上岸表第 171 件，12-04）：文件里号这个程序不认识的一块内容。这一层对它只知道三件事——它占着一个身份（一个 GUID，或者一样东西上的一个 property 名）；它读不了、写不了；抄、删、撤销的时候整个跟着走。不知道为什么拒读、不知道号、不知道文件。"],
         more=["不认识「编辑态」（11-29 退役）：网格的真相六列都进文件、进撤销。「内置列」这个口 11-29 拿掉了（真相列在不在归几何类型）。",
              "行号反查什么时候放由上面说：问「哪几样东西建着」、说「放掉这一样的」。",
              "每条命令之后查规矩（几何类型的、行号的），不过 = 拒这一条；命令跑出来的一步落定前不再查。"]),
    dict(status="green", title="容器和撤销", span=1.25, where="src/document-model/undo 8 个 3,871 行（11-27 是 3,471）",
         body=["三种容器（JSON、定宽的表、字节）；一步、手势、预演；撤销重做；旧值只在这里。",
               "列是给用户和插件挂东西的（12-04）：列的声明里程序没读懂的键原样带着；不认识的种类的列照声明里写的存法当成普通的数带着，照常维护行。"],
         more=["自己记「谁指着这一行」：每个行号列一份反查，被问到才建、写格子时顺手改、上面说放就放。",
              "落定时排紧：拿表末尾的活行填这一步删出来的洞，步与步之间没有死行；存盘原样写。旧的「出编辑时整样排紧」退场。",
              "列上可以标「不进撤销记录」：派生的列一步之内照常记账，撤销时卸掉、从真相重装。"]),
]
YUAN_BOTTOM = [
    dict(status="green", title="部件和展开", span=1.3, where="src/document-model/expansion 10 个 1,309 行",
         body=["定义、部件、主人；部件不重号、不许摆出圈；九条部件的命令；实例表。"]),
    dict(status="green", title="管引用", where="src/document-model/dependency 4 个 308 行",
         body=["「什么是引用」只在这里说；整批改指；找孤儿。"]),
]

RULES = ("命令就是原子 · 号只在两次写之间有效 · 真相和派生分开：派生的不进文件、不进撤销记录 · 存储只跟改动量成正比，"
         "计算不必躲着整份（人按一下的事可以过一遍整个网格，每帧的事不行）· 角起头的边是真相的第六列 · 几何规则和底层动作照 Blender · 所见就是真相：切了两刀就是两张面 · "
         "行号只在边境（命令层）查一遍，元婴的容器是免疫系统的边界 · 新的线里的数学只走数学小库，随机只有一个带种子的来源")

TESTS = [
    dict(status="green", title="测试", where="test/ 323 个测试文件，脚本合计约 6.7 万行（含夹具和探针）",
         body=["必须绿的：类型检查 + 常驻三样（公共乱走、存了再开、红线）。每个想法配一条开发时每步对账的性质，挂在公共乱走上。"],
         new=["11-28 晚：全套 572 条全过、0 红，墙上 22 秒；新命令都带上了公共乱走（文档版和内存版对拍）。截图探针七个，开头收成一份共用的。"]),
]


BOTTOM = [
    dict(status="green", title="财政部（resource management）", where="src/systems/resource-management（目录还在 systems 里）",
         body=["管内存回收的节律：壳说「一步落定了」就过一遍，不在部件树里的几何，键是几何的四样派生数据放掉留着的那一份。派生数据自己只保新鲜、不判断留不留。",
               "和这一层别的几家不同：它 import 派生数据（在不在部件树里、of-document.ts），认识数据基座。显卡上引擎手里的那一份它不管。"]),
    dict(status="green", title="渲染引擎（Minccino）", tag="新旧两个页面都用", where="src/minccino",
         body=["除了随仓带的 three，什么都不 import：不认识元婴、派生数据、任何系统。显示把派生数据交给它，画风和壳每帧递给它样子。",
               "画风只收七条轴的值加选中的那一套颜色（setLook），不认识画风的名字；画不出来的组合照最近的画、交回一句话。",
               "VR 的两只眼睛画面新页面没开；材质只有架子。"]),
    dict(status="green", title="PWA 容器", where="service-worker.js · src/app/pwa-shell.ts",
         body=["离线缓存、更新、装到主屏。和元婴没有关系。"]),
    dict(status="yellow", title="同步库、图库包", tag="家族的内部库", where="@internal/store · @internal/gallery（vendor 进仓）",
         body=["同步库：一份文档在本机的副本、往网盘或者本地文件夹传、冲突的面、回收站和备份箱；不看内容。图库包：文件的列举、卡片、改名、挪夹。和元婴没有关系。新程序里只有 app 壳的 src/app/library-store.ts（同步库的唯一接缝）、src/app/library.ts（图库页）认识它们（上岸表第 137 件，12-09）。"]),
    dict(status="yellow", title="文件库", tag="新的线", span=1.3,
         where="src/catsup-file · 二进制的排法 src/utilities/binary-layout",
         body=["包和一批普通数据之间来回，不带状态。包的样子照文件协议的大局图（文件契约.svg；上岸表第 165、171 件）：zip 容器 2.0.0（清单 manifest.json：容器自己的号；这块地方给了谁，每个客户一行 = 占哪里、是谁）→ 三维内核 21.0.0（workpiece/，头 kernel.json：内核自己的号、谁写的、约定）→ 每样东西的主 JSON 里一张小表（这样东西的类型的号、带几何的加几何类型的一行、每个有定义的 property 一行，写「读它最低需要哪一版」）。号归客户自己管：每个客户的号写在自己的内容里；房东只记这块地方给了谁、把内容原样交过去。",
               "读 = 交回读好的内容、版本不对拒读的东西、带着的东西和它的单子、坏了的、要对人说的事；写 = 每次交出整个包。版本不对的（号这个程序不认识、号读不出来）和不认识的一律原样带着、原样写回；坏了的（号对得上、内容读不懂）不带着，交一张单子。整份不开只有容器、内核没读成的时候；以前那个整数的契约号不认，不转换。这里没有版本的判断。",
               "它不 import 元婴，元婴也不 import 它（上岸表第 116 件，11-30）：两边由 app 壳的 src/app/document-file.ts 接起来。它只 import 二进制的排法和文件协议的判断。它只认识类型、文件、字节：有定义的 property、几何类型的名字和号由 app 壳递进来（文档的口收的那张表）；容器还转租给谁（工作台、注册的目录）也由叫的人递，里面是什么不看、不认识是谁。"]),
    dict(status="green", title="文件协议的判断", tag="纯模块", span=1.0,
         where="src/backward-compatibility",
         body=["文件协议里所有和版本有关的判断（上岸表第 164、165、171 件）：三个数、判断的函数、客户的抽象类（号在自己内容里的自己读、没有号的概念的不判断、成员的号在装着它的客户的表里）、照客户的声明读进来和写出去、带着的东西和它的单子、坏了的单子。什么都不 import。别处不许出现版本的比较（守卫）。接到它的客户：zip 容器、三维内核、asset 类型、工作台和它的模块、参考窗；成员：property、几何类型、配置组。"]),
    dict(status="green", title="小库（utility）", tag="谁都能用", span=1.3,
         where="src/utilities/exact-math、geometry、units、binary-layout、nurbs、subdivision · lib/mesh · lib/editor-scene",
         body=["向量和精确的几何判断、带种子的随机数；一圈点的法向和平面带洞的切三角；文件里点的位置是什么单位；从图元表顺角读圈。",
               "过渡的老库：src/attr、src/scene。"]),
]

def pick(lst, key):
    return next(b for b in lst if key in b["title"])

# ───────────────────────── 排版 ─────────────────────────

body_w = W - 2 * PAD
DOWN, UP = "#2b62b8", "#c2571a"
y = 50
text(PAD, y, "三维：大局图", 30, bold=True)
text(PAD + 200, y, "2026-11-30 · 照四层排：用户态 / 系统 / 数据基座（元婴和派生数据）/ 基础设施层（财政部、渲染引擎、PWA 容器、文件库、小库）", 17, "#444")
y += 28
text(PAD, y, "主线 main 的 b8e48776（v0.19.120）· 给人看大局用，和代码不一致时信代码 · 只画现在是什么样，要做的事不在图上", 13.5, "#444")
y += 22
text(PAD, y, "交互（输入抽象层、工具、手势、选择 / 对齐 / 把手、键表和放置表）在这里只有一格，细节在另一张：ai-docs/golden/交互的规则.svg", 13.5, "#c2571a", True)
y += 22
text(PAD, y, "格子第二行 = 目录，只是指路 · 元婴里面的上下次序 = 代码里谁 import 谁（不算测试）：下面的不 import 上面的 · 虚线白格 = 还没有的", 13.5, "#444")
y += 18
lx = PAD
for k in ["green", "yellow", "grey", "none"]:
    fill, stroke, tag = STATUS[k]
    dash = ' stroke-dasharray="4 3"' if k == "none" else ""
    svg.append(f'<rect x="{lx}" y="{y}" width="18" height="18" rx="4" fill="{fill}" stroke="{stroke}"{dash}/>')
    text(lx + 25, y + 14, tag, 13)
    lx += 40 + tw(tag, 13)
svg.append(f'<line x1="{lx}" y1="{y + 9}" x2="{lx + 36}" y2="{y + 9}" stroke="{DOWN}" stroke-width="3"/>')
text(lx + 44, y + 14, "蓝色往下：让它做一件事", 13, DOWN)
lx += 230
svg.append(f'<line x1="{lx}" y1="{y + 9}" x2="{lx + 36}" y2="{y + 9}" stroke="{UP}" stroke-width="3"/>')
text(lx + 44, y + 14, "橙色往上：结果传回来", 13, UP)
y += 50



def portal(y, title, desc, where, color="#c2571a"):
    """另一张大局图的门户：扁的一条，一段话说它做什么 + 指路。返回高。"""
    inner = body_w - 40
    lines = wrap(desc, 14, inner)
    h = 50 + len(lines) * 21 + 26
    svg.append(f'<rect x="{PAD}" y="{y}" width="{body_w}" height="{h}" rx="10" fill="#fff7f0" stroke="{color}" stroke-width="2" stroke-dasharray="8 5"/>')
    text(PAD + 18, y + 30, title, 19, "#1b1b1b", True)
    cy = y + 54
    for l in lines:
        text(PAD + 18, cy, l, 14, "#333")
        cy += 21
    text(PAD + 18, cy + 4, "→ " + where, 14, color, True)
    return h


def vflow(x, y0, y1, color, label, anchor):
    up = y1 < y0
    svg.append(f'<line x1="{x}" y1="{y0}" x2="{x}" y2="{y1 + (8 if up else -8)}" stroke="{color}" stroke-width="3"/>')
    tip = f"M {x - 7} {y1 + 10} L {x} {y1} L {x + 7} {y1 + 10} Z" if up else f"M {x - 7} {y1 - 10} L {x} {y1} L {x + 7} {y1 - 10} Z"
    svg.append(f'<path d="{tip}" fill="{color}"/>')
    tx = x + 14 if anchor == "start" else x - 14
    text(tx, (y0 + y1) / 2 + 5, label, 13, color, anchor=anchor)


def api_line(y):
    """用户态和系统层之间的那条线：API，也是无头骑士的边界。交回占的高度。"""
    svg.append(f'<line x1="{PAD}" y1="{y + 18}" x2="{W - PAD}" y2="{y + 18}" stroke="#111827" stroke-width="4"/>')
    name = "API  ·  无头骑士的边界"
    lw = tw(name, 17) + 34
    svg.append(f'<rect x="{PAD + 150}" y="{y + 1}" width="{lw}" height="34" rx="17" fill="#111827"/>')
    text(PAD + 167, y + 24, name, 17, "#ffffff", True)
    text(PAD, y + 58, "这条线 = API：系统层的命令和问法，加元婴对外的文件模型 API（document.*；user 12-04：门开在元婴上，只开这一档，不包）。线以下是一个无头的包：不知道 UX、UI、DOM，不需要浏览器，Node.js 能跑，只经 API（MCP）交流。", 13.5, "#111827")
    text(PAD, y + 79, "浏览器的东西只有白名单里注入的几样：现在是渲染引擎（WebGL）和 PWA 容器；以后文档这一家的文件接口也从口递进来。现状（读代码，12-04）：线以下往上 import 的只有两处——src/freeform/index.ts 拿着用户态的类型（没搬完），显示拿着渲染引擎的接口类型。", 13.5, "#111827")
    return 108


def between(y, down, up):
    vflow(PAD + 70, y + 4, y + 40, DOWN, down, "start")
    vflow(W - PAD - 70, y + 40, y + 4, UP, up, "end")
    return 50


def layers(rows, x, w, y, note):
    """一层一排，从上往下画；排与排之间写一行小字。返回画到的 y。"""
    for k, r in enumerate(rows):
        if k:
            text(x + w / 2, y + 13, note, 11.5, "#777", anchor="middle")
            y += 20
        y += row(r, x, w, y)
    return y


def G(status, title, where, *body, tag=None):
    d = dict(status=status, title=title, where=where, body=list(body))
    if tag:
        d["tag"] = tag
    return d


def group_h(boxes, w):
    return 40 + sum(box_height(b, w - 24) for b in boxes) + GAP * (len(boxes) - 1) + 12


def group(title, boxes, x, y, w, h):
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="#ffffff" fill-opacity="0.5" stroke="#2a62b8" stroke-width="1.5" stroke-dasharray="6 4"/>')
    text(x + 12, y + 24, title, 16, "#1b1b1b", True)
    cy = y + 40
    for b in boxes:
        bh = box_height(b, w - 24)
        draw_box(b, x + 12, cy, w - 24, bh)
        cy += bh + GAP


def groups_row(gs, x, w, y):
    """gs = [(标题, 格子们, 宽的份数)]；返回这一排的高。"""
    total = sum(g[2] for g in gs)
    unit = (w - GAP * (len(gs) - 1)) / total
    ws = [unit * g[2] for g in gs]
    h = max(group_h(g[1], gw) for g, gw in zip(gs, ws))
    for g, gw in zip(gs, ws):
        group(g[0], g[1], x, y, gw, h)
        x += gw + GAP
    return h



# ① 用户态：粗的几格；交互只留一格，指路到交互的定义
section_title(y + 10, "① 用户态", "人从这里进来；改数据只经命令这一个入口，做不成就说一句，什么都不变 · 系统和数据基座都不认识这一层")
y += 26
SHELL = [
    G("yellow", "总接线", "src/app/boot.ts", "照文档的生命周期交来的一份文档装各家系统、叫交互的组装（src/user-space/interaction/assembly.ts）拿回三个口：给适配器的接口、输入口（attachInput 接上；这里没有键盘和指针的监听）、画面的口（标记经画风交给渲染引擎）；把相机、选区、现在在哪一层当参数放进派生数据；一步落定了告诉财政部。只有它谁都认识，没有人 import 它。参考窗（整页一份，宿主 src/app/reference-window-host.ts）由它接到三处：文档的生命周期（牌组的目录登记成注册的目录）、交互内核（浮窗的口）、输入闸的名册。"),
    G("yellow", "文档接到网页上", "src/app/document-page.ts · local-file.ts · crash-store.ts · zip-codec.ts · site-hint.ts；src/deployment.ts · deployment-policy.ts", "文档的生命周期（系统层的一家，下面）要的浏览器的东西由这里照口递进去：对话框和面板、选文件和保存框、拖进来、关页的挽留框、IndexedDB 里的崩溃影子的库、钟、行李牌的锁、开机的提示。三种部署方式（上岸表第 136 件）：装在哪只在叶子文件里认，别处问开关表。总接线建一个「在文档外面的那一类」的登记处、登记文档的生命周期的 doc 模块；交互内核的「文档的口」把 doc.* 经登记处叫，只有界面才有的两样（带着的单子那张面板、图库页）直接交给文档的生命周期。"),
    G("yellow", "图库（又一种家）", "src/app/library.ts · library-store.ts · library-store-ui.ts · cloud-gate.ts · cloud-return.ts · gallery-home.ts", "图库里的一份 = 家的第三种（上岸表第 137 件，12-09）：登录了网盘或者选了本地文件夹的人，做的东西存进图库、别的设备从图库打开。存进图库、自动保存、撞上云端之后重读的规矩在家和文档的生命周期里；这里是同步库的接缝、图库页、登录、网盘掉登录和没网时的闸门、回来时没传的怎么办。没做：开机回到上次那一份、还原出厂、封面、修改锁库的一半、加密。", tag="新的线 · 没对着真的网盘验过"),
    G("grey", "旧的 app 壳和旧的程序", "src/app 其余的 · src/editor", "线上的正式版还是它；新程序的包不打它、一行不改。", tag="旧的线 · 正式版在用"),
]
INTERACT = [
    dict(status="green", title="交互", where="src/user-space（输入抽象层、工具的底座、变换这一族工具）· src/controller · src/freeform/tools · src/view 的把手",
         body=["边界：从设备事件进来，到发出命令为止。里面是输入抽象层、工具（含自由建模的工具）、手势、默认选择行为、对齐、gizmo 把手，和入口、设置的表（键表、放置表、工具选项表）。",
               "不在里面：界面零件本身（左栏、仪表盘、马后炮、右键菜单上放什么由交互定，零件在「界面」那一格）、相机、命令怎么改数据（系统层）。",
               "往下只有两条路：发命令；问 3d 的拾取基座、选、各家的吸附。",
               "对界面零件只留一个接口（交互内核和界面之间的抽象接口，src/user-space/interaction；UX 表第 33 件）：往外交界面要显示的状态，往回只有改一个用户配置字段、点一个交互操作项、拖一个可以拖动的控件、清单里一行上的动作（2026-12-06：层级窗口）；物件设置窗口的一格走「改一个字段」那一路、落成一条命令（2026-12-07）。",
               "对画面留一个口（画面的口，UX 表第 37 件）：画面上的标记翻成辅助几何交给画风；翻译在交互外围 src/user-space/interaction/periphery，组装单独一个文件。",
               "→ 交互系统的大局图 ai-docs/golden/交互系统的代码架构.svg（先画了边界）；交互的定义 ai-docs/golden/交互的规则.svg"]),
]
UI = [
    G("green", "界面零件", "src/user-space/ui-adapter（适配器）· src/app/ui（界面小部件）", "适配器：左栏、撤销钮、右键菜单、右上角、提示行，只认识交互内核留的那一个接口，够不着文档和工作台（有守卫）。界面小部件：弹出菜单、胶囊、拖动手柄、字段、图标，只吃自己的输入和回调。工具仪表盘、马后炮新页面上还没有。"),
    G("green", "工作台", "src/user-space/workbench", "三个顶层对象。配置 = 配置组 + 键 + 值（每把工具一组、几把工具共用的各一组、吸附一组；每组一个版本拍子、只存改过的；家 = 文件或本机），只有交互内核写。视图（相机、现在在哪一层）、AppState（手上的工具、模式）各是一张键的表。不在工件里、不走核心撤销。存进文件 = 三个模块各一个文件、各带版本拍子（files.ts；上岸表第 133 件）：存的时候 app 壳来要、顺手带进包，改了不算改过文档；配置里住本机的那一家经本机键值。"),
]
LOOKS = [
    G("green", "画风", "src/look", "入口树（大类 → 子分类 → 叶子，叶子 = 一组七条轴的值）、读文件时查一份画风合不合法；辅助的线（世界里的、屏幕坐标的）、字、网格的点、软边淡线、选中的部件的外框长什么样，每种颜色类型什么颜色、多少像素（照轴的值推）。视图里的那一份画风的值由壳每帧递给渲染引擎。只 import 渲染引擎。"),
    G("green", "相机", "src/view/camera.ts", "纯数学的相机；壳把它当参数放进派生数据，交给渲染引擎。"),
    G("grey", "VR", "src/player", "旧的线里有走进模型看、手柄和头显的输入；新的线没接。", tag="旧的线"),
]
y += groups_row([("app 壳", SHELL, 1.1), ("交互", INTERACT, 1.1), ("界面", UI, 0.9), ("画风、相机、VR", LOOKS, 0.9)], PAD, body_w, y) + 10
PLUGIN_UX = [
    G("none", "（虚框）插件的用户态那一段", "没做；这一轮只定设计（user 2026-12-04）",
      "插件是竖着的一包，三段：小库、系统层、用户态（user 12-04）。这一段是它的工具、右键项、键、面板，只叫 API；下面系统层、小库各有它的一段。有界面的时候才装这一段。",
      "user：「其实插件会有一个系统层有一个UX层，相当于也是一个vertical的。这一轮不做，只是把设计定下来。大局图里面留下虚框」", tag="还没有"),
]
PAINT_UX = [
    G("green", "画画的工具和界面", "src/user-space/tools/paint（画笔、橡皮、吸管、油漆桶）· 图层页 · 物件设置窗口的「绘制」页",
      "只叫 API：发绘制系统的命令、问落点。屏幕上的点怎么变成笔尖 = 绘制系统的「一笔的手感」。一笔每一帧交一条 paint.stroke，抬笔交收尾的一条。", tag="新的线 · 在用"),
]
y += row(PLUGIN_UX + PAINT_UX, PAD, body_w, y) + 10
y += between(y, "命令进各家系统", "画面回到页面；工具要点中什么、吸到哪也问系统")
y += api_line(y)

# ② 系统：拆成小框。一个虚线小框 = 一个系统，里面从上到下 = 它自己的高层到底层

FREEFORM = [
    G("yellow", "自由建模的吸附", "src/systems/snap/freeform.ts（目录还在 snap 里）", "光标吸附圈里最近的点（含原点）> 线（含三根轴）> 射线打到的面。工具问它；不在下面命令到底座那一串里。读 3d 的拾取基座。"),
    G("green", "命令", "src/freeform/commands.ts · 登记 src/freeform/index.ts", "都照 Blender 4.5 的源码。行号只在这里（边境）查一遍。系统层的命令（12-18 元婴返工工单第 6 刀起；之前是 adapter）：登记在 APIRegistry，每条经 ctx.openCommand 开一段、底座在把手上写，不拿元婴的写入口。"),
    G("green", "操作", "src/freeform/ops", "一个操作一个文件；只叫底座，不认识 asset。倒角是 Blender bmesh_bevel.cc 逐个函数搬的。数学全走数学小库，随机只有一个带种子的来源。"),
    G("green", "底座：「编辑网格」接口", "src/freeform/kernel", "十六个底层动作，都照 Blender。接口不懂 asset，实现才懂；两份实现：接表的、纯内存的。自由建模私有。"),
]
PICKBASE = [
    G("green", "拾取", "src/systems/pick", "拾取读吸附的世界、屏幕索引和调用方带来的吸附对象。硬表面框选和套索有整面入框、碰到就选两档，实体下暂查面心遮挡。普通边选择按摆放读取显式软边的显示状态。"),
    G("green", "光标", "src/systems/pointer-frame", "接口（只有类型，没有实现）：拾取和两家吸附唯一认识的「光标」——射线、到点 / 线段 / 环的度量、容差。桌面可以裁近界再投多边形。实现在用户态：桌面相机 src/view/camera.ts、VR 的指针。"),
    G("green", "选", "src/systems/select", "Selection 住在哪、怎么读、怎么改（selection-broadcasting 和交互的动作门都问它）。选部件这一级两种模式共用。点、边、面的 selected 列和 active 表按几何类型取声明，mesh 和 planar-brep 共用读写。锁定了选择的东西照样吸得到、点得中，选的这一步才拒。每一层各记各的选区，显示（selectionView）和命令（selectionAt）都只读当前层，换层不写选区。"),
    G("green", "吸附里两家共用的口", "src/systems/snap 的 cache.ts · increments.ts · intent.ts", "问「现在的世界」和屏幕索引的那一个口；整格 / 整角取整；按运动方向判意图。后两样归谁说不清（没整理好，上岸表第 144 件）。"),
]
SHOW = [
    G("green", "显示", "src/workpiece-view", "把两样派生数据接到渲染引擎的接口上：交给显示的三角形和线、摆放表。读数据基座又认识渲染引擎的只有它。自己不在元婴上开账、不留几何。",
      "一份几何照 image_mapping 的名字带着每一行：贴图、UV 列（绘制工单第 4 刀，12-09）。贴图的像素经总接线递进来的口拿（绘制系统交），显示不 import 绘制系统。"),
]
OTHERS = [
    G("green", "文档的生命周期（在文档外面）", "src/systems/document-lifecycle：document-lifecycle.ts · home.ts · edit-lock.ts · crash-shadow.ts · document-file.ts · ports.ts · api.ts（上岸表第 168 件，12-09 从 app 壳搬来）",
      "管文档本身的生死，别的系统每开一份文档装一套、它拿着开着的那一份：" + "新建、打开、保存、导出一份副本、改名（上岸表第 132 件，12-02）。三种部署方式（第 136 件）：官网、itch、备用版是同一个包，装在哪只在叶子文件里认，别处问开关表；被套在别人页面里存 = 下载。崩溃影子（第 135 件）：改过没存、30 秒没再写就把保存的那一份字节拍一帧进这台设备上的库，存成了就删；没存就关了、崩了，下次开机问恢复、丢弃、这次不管。拿着开着的那一份和它的家：硬盘上的一个文件（拿得到句柄，存 = 写回原文件，写之前对修改时间）或者还没有家（存 = 保存框；拿不到句柄 = 下载的面板）。打开时有不开的 = 整份拒开，只有丢掉就能开的 = 问人；workpiece/ 外面没读的、工作台里没读的 = 不问，说一句。存、导出时向装着的工作台要三个文件带进包。什么时候装哪一份文档由它定，总接线只管怎么装、怎么收；交互内核经「文档的口」拿名字和存没存，把 doc.* 的动作交回来。",
      "开存文件（document-file.ts）：" + "接文件库和元婴：开包 = 读 → 建试的文档 → 问规矩 → 人选丢掉哪些（只剩过不了规矩的那几样东西）→ 建正式的；存 = 检查点钉一份 → 文件库排成整个包 → 写成了回话。作品里版本不对拒读的东西在这里翻成元婴里的样子放进文档、存的时候取回来原样写回；别的带着的东西（没人认领的路径……）它拿着，每次存原样写回。坏了的：作品里的和过不了规矩的一样问人，工作台里的说一句、存的时候换成这一版的。排成一个包的字节、从字节拆回包也在这里。",
      "不碰浏览器的全局、不 import app 壳和用户态；文件的句柄、崩溃影子的库的样子它自己声明（ports.ts），要人点头的地方都是递进来的口。doc 模块（api.ts）：doc.new / open / save / exportCopy / rename / intoGallery / lock / unlock / state 九条，登记在 API 的登记里「在文档外面的那一类」。"),
    G("green", "API 的登记（APIRegistry）", "src/systems/api（部件引擎工单第 2 刀，12-05）",
      "整个 API 中心化的登记，也是叫命令的唯一一个门。每条命令对外怎么叫住这里：名字的规矩、说明、参数的 schema；参数的 schema在这里查。每个模块（一个前缀一个）有自己的号，另有 API 总的号。在文档外面的那一类（outside-document.ts，12-09）：管文档本身的生死的条目，要等、不在一步里跑、不进撤销，整页一个登记处，一份文档的 APIRegistry 里叫不到。",
      "文件模型 API 的命令交给元婴跑；系统层的命令登记在这里，拿到的只有读的入口（元婴的三样、这份文档的派生数据）、「叫一条命令」和开着的命令（ctx.openCommand：只绑着点名的几样东西的表的把手）。元婴拒了、抛了 = 退回到这一条之前、原因往外说。元婴不知道它。",
      "照几何类型找命令（工单第 8 刀，12-06）：管一种几何的那一家在自己的模块上声明「我管哪种几何类型，这几件事各叫我的哪条命令」；统筹的系统（selection-broadcasting、部件引擎）跑的时候来问。",
      "face 到了另一个定义之后叫谁（绘制工单第 30 刀，12-13）：同一套、方向反过来——在 face 上挂着东西的那一家（绘制系统：画；修改器系统：清单）在自己的模块上声明「face 到了另一个定义之后叫我的这条命令」，参数定死（从哪个定义、到哪个定义、到了之后是哪几张 face、原来那边还在不在、给这一家的那一份参数）；统筹的系统做完几何那一步照声明逐家叫（faces-arrived.ts），不写任何一家的名字。各家自己的参数从统筹的命令的 arrival_options 进来（照模块的前缀分），原样转手。"),
    G("grey", "老的自由建模内核", "src/mesh", "新的线里已经没有文件引它；只有老程序和老的测试还在用。不许改，不抄，不拿它的输出当标准。", tag="旧的线"),
    G("green", "planar-brep 引擎", "src/systems/planar-brep（BRep 工单第 31 刀，12-25）", "现在有系统的底座和并点。底座是 planar_brep 那几张表的唯一写手：一份成批的原子，每个做完表都过得了规矩，前提不满足就抛、一格不写；读的一份和段里的一份同一个样子；不看几何。并点照原子写成。还没有命令叫它，结算机和动词从第 34 刀起往这里加。", tag="新的线 · 还没有人叫"),
    G("grey", "硬表面", "老的硬表面内核 src/kernel · 对齐引擎 src/systems/snap/align", "planar_brep 的数据契约已登记。对齐从 3d 拾取基座读取面和平面，近擦和交线读取三角形的覆盖。对齐工具接线列在 BRep 工单第四段。", tag="搁置"),
    G("grey", "老程序的画画", "src/paint 里除了 kernel 的 · src/scene/uv.ts · src/mesh/unwrap.ts", "旧程序里能在模型上画（空间层、铺法、画跟着面走）。新的线不接它：不改、不抄、不拿它的输出当标准；新的线上的样子 = 下面的 UV 系统、auto uv、绘制系统和系统的底座。", tag="旧的线"),
]
section_title(y + 10, "② 系统", "一个系统干一件事，是不带状态的函数；带状态的放它的底座（这一层最下面一排）；一个虚线小框 = 一个系统，里面从上到下是它自己的高层到底层；别的依赖这张图没画")
y += 26
PLACE = [
    G("green", "部件引擎", "src/systems/parts/（部件引擎工单第 3 刀，12-05）· 部件清单的七条在元婴里（文件模型 API）",
      "和自由建模同一级的编辑引擎：管摆放、部件、物体属性（property）这些物体这一级的东西。十二条命令：挪转缩（照 Blender 的物体变换）、把摆放写成给的数（物件设置窗口用，12-07）、多摆一份、换主人（世界里不动）、创建父物体、做成唯一、新建子物体、改原点（世界里不动：几何整份挪回去交给管那种几何的引擎，自己补里面的部件和每一份摆放）、原点复位、应用缩放、炸开、合并进这一个（挪进去再在里面炸开）。",
      "登记在 APIRegistry 的系统层，写只经文件模型 API，不拿元婴的写入口、不碰浏览器。会让部件带切变的缩放拒（wouldShear）。界面上的入口 = 变换这一族工具（工单第 6 刀，12-05）；右键「层次编辑」一栏 = 部件那一栏（第 7、8、10 刀和 UX 尾巴，12-06）。"),
]
y += groups_row([("自由建模（工具在用户态的交互里）", FREEFORM, 1.2), ("摆放、部件和物体属性", PLACE, 0.8), ("3d 的拾取基座（被各家当中间层用）", PICKBASE, 1.15), ("显示", SHOW, 0.8)], PAD, body_w, y) + GAP
y += row(OTHERS, PAD, body_w, y)
y += GAP
SELECTION_BROADCASTING = [
    G("green", "修改器系统", "src/systems/modifiers/（修改器工单第 2 刀，12-07）· user 12-07：「登记设计一个中心化的修改器系统……建议我们有一个基类」",
      "给一个定义挂一串修改器：存着的 attribute 照这一串算出别人看到的 attribute，命令改的永远是存着的。这一家知道 modifiers 这个 property 的样子和号、登记册（有哪几种修改器）、五条命令（modifier.add / remove / set / apply / move，写只经文件模型 API；应用 = 从头到这一个条目为止算出来的整份表交给管这种几何的那一家的 replaceAll，经 APIRegistry 照几何类型找，12-08）、怎么把 property 读成一步一步、照来历带列。",
      "一个修改器 = 基类 Modifier 的一个子类：五样声明（type、作用域、吃哪几种几何类型、参数的 schema、来历的档）加一个纯函数（吃图元表吐图元表）；它没点名的列由这一家照来历带着走（照抄；夹在几行之间的按权重混；凭空的填默认值）。现在两种：mirror（每一行照着一个）、细分 subdivision（有新造的行，12-08；分的算法在小库 src/utilities/subdivision）。",
      "它把「清单从哪来」交给数据基座的 derived attributes（总接线递）；数据基座不 import 它。它不知道显示、吸附、工具、谁读结果。界面上的入口 = 右键「层次编辑」一栏的「加对称」「加细分」「应用修改器」「拿掉修改器」，物件设置窗口的「修改器」那一页（清单：开关、参数、应用、上移、下移、拿掉）。",
      "夹住（12-08）：修改器可以交「存着的点不许穿过、面上的点不许离开的坐标面」（mirror = 镜像面）。总接线把「一样东西夹在哪几个面上」递给自由建模的登记；自由建模的引擎在挪点的那一处照它办（面上的点留在面上、过了面的停在面上），不认识修改器。「加对称」那一下先叫 mesh.bisect 把存着的几何沿镜像面切开、清掉不留的那一半。",
      "位移换算（第 3、4 刀，12-07）：修改器可以交「吐出来的每一行是它照着的那一行照哪个矩阵摆过去的」，derived attributes 把整串的乘起来，吸附对象和拾取带着。人在算出来的那一半上起手时，工具的底座问「回到存着的」src/systems/to-stored/（只认识两个矩阵）：这一下手势里这一层的矩阵换成乘过位移换算的，各把工具不知道。"),
    G("green", "selection-broadcasting", "src/systems/selection-broadcasting/（部件引擎工单第 5 刀，12-05）· user 2026-12-03：「对selection进行指令，这个可以单独做一个系统」",
      "对 Selection 下指令：变换、多来一份、删除、藏（selection.* 四条命令，对外只有这一样）。每条只做三步：问「选」这一层选着什么 → 部件交给部件引擎的命令、图元照几何类型交给管它的引擎的命令（现在只有 mesh）→ 让「选」把 Selection 改对。",
      "图元交给哪条命令问 APIRegistry（管那种几何的引擎声明的；工单第 8 刀起这里没有表）。对别家只照名字叫命令，不 import 部件引擎和自由建模；里面没有算术、没有哪一种几何的知识。删除、藏起选中的、变换、多来一份都走它。多来一份给了 dest = 抄到另一层（工单第 9 刀，12-06）：两层之间的路线读出来原样交给两家，折进摆放归部件引擎、乘到点上归管几何的引擎。"),
]
SYS_PLACEHOLDERS = [
    G("none", "（虚框）插件的系统层那一段", "没做；这一轮只定设计（user 2026-12-04）",
      "插件竖着三段里中间的一段：命令和问法，只叫 API——文件模型 API（document.*）和别家系统对外的命令；不拿元婴的写入口。登记进 API，MCP 叫得到；无头骑士只装这一段和它的小库。",
      "现在是空的，可能会空很久。头一条设计思想（user 12-04，试行、可以挑战）：官方的和插件没有本质的不同——mesh 是官方第一方，不是插件。", tag="还没有"),
    G("green", "asset 系统", "src/systems/assets（12-17）· 命令 asset.delete_orphans · 前缀 asset.",
      "资源的清理。政策只写在这里：只管组件定义和图；别的类型的东西都当根，从根顺着引用走不到的 = 没人用；文件里有拒读的东西 = 不给清。",
      "命令收明写的名单，删之前核对，有一样在用 = 整条不做。走法和删都是元婴的（orphans、document.asset.delete）。没有后台、没有自动。", tag="新的线 · 在用"),
    G("none", "（虚框）视图的数据模型", "没做，以后做，位置留着（user 2026-12-04）",
      "用户态的视图在系统层也有一份数据模型：现在在哪一层、相机、手上的工具、配置。只管数据，不知道 DOM；有了它，MCP 和脚本可以改视图。",
      "现在这些住用户态的工作台 src/user-space/workbench/（不碰浏览器）。", tag="还没有"),
]
y += row(SELECTION_BROADCASTING, PAD, body_w, y)
y += GAP
PAINT_SYS = [
    G("green", "UV 系统", "src/systems/uv · 命令 uv.unwrap、uv.pack、uv.unwrap_pack、uv.snap、uv.delete_uvs（绘制工单第 5 刀 12-09；第 15 刀 12-12 拆了 uv.layout；第 26 刀 12-13 参数全部明写）· 前缀 uv.",
      "管「面在画布上的位置」：mesh 的角上的 UV 列（单位是像素，整数在像素的角上，允许小数）。三个原子：unwrap = 定 chart 的形状、不找位置；pack = 给点名的 chart 找空地、只平移整数个 texel、没点名的钉住；unwrap_pack = 两样一起（只给新面找空位）。都是普通的命令：吃这一列现在的 UV、交写好的 UV 列。取整到格点是另一条明着的命令。铺法在小库。",
      "方法、texel density、margin 都由叫的人明写；这一家不读、不写任何 property（第 26 刀）。",
      "不知道：政策（哪个 UV map 自动铺、照什么设置）、像素、贴图、语义表、笔、谁叫它。写只经文件模型 API。现在的铺法是最笨的一种：每张面一块，摊平不拉伸，最长的边横着。"),
    G("green", "auto uv", "src/systems/auto-uv · 命令 auto_uv.unwrap_pack、auto_uv.pack、auto_uv.receive、auto_uv.delete_uvs · property uv_policy（第 10 刀立、第 15 刀改名，第 26 刀 12-13 从 UV 系统搬来）· 前缀 auto_uv.",
      "夹在绘制系统和 UV 系统中间，三家排成一条直线、上面叫下面（user 12-13：「自动uv应该是一个专门的系统，不是uv系统」）。管：一个 UV map 归不归它管、什么时候铺、照什么设置铺。尽量懒。",
      "设置记在定义的 property uv_policy 里（这一家定义）：一个 UV map 一个条目（unwrap 一组：method = per_face / manual、texel_density；pack 一组：margin）。方法和密度照「给了的 → 条目里记着的」取，给了的写进条目。没有条目的列、manual 的列 = 手动的，它不碰。条目不说「这一列是 UV」：哪一列是 UV 只有 image_mapping 说。",
      "查过了照名字叫 UV 系统的原子、参数明写。自动铺 UV 不算修改器（user 12-09）：做一次、写进存着的列。",
      "不知道：像素、贴图、语义表、谁在问；一张 face 怎么摊平、chart 怎么找空地。", tag="第 26 刀立的；收下搬来的 chart、全部重排 = 第 29 刀"),
    G("green", "绘制系统", "src/systems/paint · 两个 property 的定义和给显示的两份读法（绘制工单第 4 刀，12-09）· 前缀 paint.",
      "管像素。这一家定义 mesh 的定义上的语义表这个 property：语义的名字 → 贴图的引用、照哪一列 UV。写着的那一列就是 UV：人指定的，不照列的样子认。user 12-09：「颜色是几何的语义，或者说的极端点，和顶点色一样是几何。材质是把语义转变成屏幕上的东西」。画布自己的数据不存：多大在贴图的字节里，占着哪里从 UV 列算。",
      "命令：开始画（建 UV 列、叫 auto uv 铺、建一张图、语义表里加一行，一步）；一笔（参数 = 笔尖在空间里的单子；命令不带状态，画一笔只经下面的底座）；填一批面；图层和颜色；搬 texel。笔碰到没有位置的面 = 同一步里照名字叫 auto uv：这些 face 要位置（和 selection-broadcasting 叫部件引擎同一种接法）；像素跟不跟归它：新面落到的格清成空白、画布不够就长大（挪了位置的面搬像素 = paint.*_remap、paint.repack）。写像素只经文件模型 API 的 document.asset.edit_blob。",
      "每一格归谁、最后那一份的表面这两样派生数据从命令的上下文读（derivedData）。",
      "画的时候：人选画哪个语义 → 笔落到的面的定义 → 语义表里那一行 → 贴图和 UV 列。整条线里没有材质；没有材质的面，显示直接读「颜色」这个语义。",
      "不知道：位置怎么来、什么时候铺、照什么设置铺（auto uv）、修改器（只认识 derived attributes 交的东西，有守卫；UV 是它没点名的列，照来历带）、材质。自由建模也不认识 UV：切出来的新角照列的声明带。", tag="新的线 · 在用"),
]
y += row(PAINT_SYS, PAD, body_w, y)
y += GAP + 22
section_title(y, "系统的底座", "系统里带状态的那一排：一种内容的唯一写手、还没有提交的真相。写一种有底座的内容必须经它的底座，没有底座的直接经文件模型 API；读谁都可以读（user 2026-12-16）。不是工具的底座（那个管手势，在用户态）")
y += 14
BASES = [
    G("green", "自由建模的底座", "src/freeform/kernel", "网格的唯一写手：「编辑网格」接口。上面自由建模那一框里的「底座」就是它。"),
    G("green", "画的底座", "src/paint-blob/painting.ts（以前叫画的包装）· painting-graphics.ts", "一张画的唯一写手，画住元婴的一个 blob 里。只有它和画画那一半打交道；撤销由画画的子步自己答，它不记账。"),
    G("green", "伪图层", "src/paint-blob/pseudo-layer.ts", "一张画的一个图层上这一刻盖着哪张图。不是真相；怎么算出来的它不知道。"),
    G("green", "一笔、笔迹缓冲", "src/systems/paint/base", "一笔 = 笔尖的单子（还没有提交的真相），向开着的一步登记成参与者。笔迹缓冲 = 照单子算的缓存，一份合同两份实现：圆笔在显卡上，像素笔和 Node.js 里在 CPU 上。", "显卡画面由渲染引擎交、总接线递；在显卡上算的知识住系统，app 壳里没有 shader（守卫）。"),
]
y += row(BASES, PAD, body_w, y)
y += GAP
y += row(SYS_PLACEHOLDERS, PAD, body_w, y)
y += between(y, "写：只有经元婴这一条路", "读：元婴的真相、派生数据；元婴每次写完报一份账")

# ③ 数据基座：元婴（左）和派生数据（右）
HGAP = 80
LW = body_w * 0.37
RX, RW = PAD + LW + HGAP, body_w - LW - HGAP
base_top = y - 14
section_title(y + 10, "③ 数据基座", "元婴（左）和派生数据（右）")
y += 34
section_title(y + 10, "元婴", "")
text(PAD + 70, y + 10, "免疫系统的边界：维护不变量 · 加一个口都要你批", 13, "#555")
text(RX, y + 10, "派生数据", 21, "#1b1b1b", True)
text(RX + 110, y + 10, "从真相算出来，不进文件、不进撤销记录；扔了只会慢，不会错 · 里面没有层，箭头 = 谁从谁算出来", 13, "#555")
y += 26
ftop = y
YUAN = YUAN_TOP + YUAN_BOTTOM
GEOTYPE = dict(status="green", title="几何类型（geometry type）", where="src/document-model/geometry-type 3 个",
               body=["注册制；登记着 mesh、planar_brep、empty。知道每种类型的真相列、内置列的声明（含继承规则；自由建模和选择系统都来这里拿）和「表和表之间怎么连」的规矩；知道数据结构，不知道怎么改。mesh 的四张表上每一列都要写继承规则；进门时没写的（打开文件、命令加列）照 mesh 的默认继承规则表（图元 × 列的种类）补进声明，说一声。",
                     "真相列在的时候都照规矩查；必须有是另一件事：mesh 必须有五列，角的 edge 文件里没有 = 打开时照另外五列恢复，说一声。",
                     "规矩 geometry-type：每条命令之后只查这条命令碰过的行，打开文件时整份查。没写或者写的不是登记过的名字 = unknown-type，它的 attribute 不能写。",
                     "和部件和展开并排：谁也不 import 谁。"])
yuan_rows = [
    [pick(YUAN, "文档的口")],
    [pick(YUAN, "部件和展开"), GEOTYPE],
    [pick(YUAN, "管引用"), dict(status="green", title="底层的命令", where="src/document-model/asset-commands", body=["建、删、改一样东西的那几条命令。"]),
     dict(status="green", title="列的单位（attribute-unit）", where="src/document-model/attribute-unit 1 个 28 行", body=["每一列在自己的声明里写明是哪一种：bool、enum、index、float_with_unit、int_with_unit、generic_float、generic_int；文件里写的是别的词 = 不认识的种类。带量纲的两种必须写一句单位，无量纲是明写的一条；那句话程序没登记过 = 照数读、原样带着（不查）。"])],
    [dict(status="green", title="命令的登记", where="src/document-model/command-registry", body=["一条命令在元婴里只是「名字 → 程序」。说明、参数的 schema、查参数是 API 的事（系统层的 APIRegistry，12-05 搬出去的）：元婴的正确性靠写的面和每条命令之后的规矩，不靠上面有人先查过。"])],
    [dict(status="green", title="检查点（checkpoint）", where="src/document-model/checkpoint",
          body=["记下某一刻每样东西的戳，之后回答：和那一刻比，改过没有、哪些东西不一样。四个口：改过没有、哪些不一样、钉、回话。",
                "只认识工件（读戳、订阅变动）。不认识文件、保存、网盘：谁让它记、为什么记，它不知道。只动了「不算改过的地方」不算改过。"])],
    [pick(YUAN, "工件")],
    [pick(YUAN, "容器和撤销")],
]
for r in yuan_rows:
    for b in r:
        b.pop("span", None)
yy = ftop + 16
for k, r in enumerate(yuan_rows):
    if k:
        text(PAD + LW / 2, yy + 13, "▲ 上面的 import 下面的；下面的不知道上面的", 11.5, "#777", anchor="middle")
        yy += 20
    yy += row(r, PAD + 16, LW - 32, yy)
yend = yy + 16
svg.append(f'<rect x="{PAD}" y="{ftop}" width="{LW}" height="{yend - ftop}" rx="12" fill="none" stroke="#6b4fa0" stroke-width="2.5"/>')

# 派生数据：一张图。格子 = (列, 行)；箭头从上游的右边到下游的左边
D = lambda title, where, *body: dict(status="green", title=title, where=where, body=list(body))
NODES = {
    "attr": (0, 0, D("derived attributes", "derived-attributes", "一个定义一份：存着的 attribute → 别人看到的 attribute。总接线递各家步骤。硬表面从 edge.smooth 派生最终的 edge.sharp_edge。步骤声明列依赖且表结构固定时，按列报账。结构或清单变化、未声明列依赖的步骤按整表报。交回得到存着的那份表，以及最后一份表，行的来历逐步合成。细分的显示面用最后一份，线、点、吸附和拾取用能回到存着的那份。")),
    "tri": (1, 0, D("三角形的缓存", "tri-mesh", "每面一段角和三角形，有洞才附洞首。mesh 和 planar_brep 共用读圈、换算和补算，切法按几何类型给。只挪点时只补碰到的面。最后和可追溯的表可各切一份，两份表相同只切一次。")),
    "place": (0, 1, D("摆放表", "placements", "一个根一份：每一行摆的是哪份几何、画不画、能不能选。这两条规矩只写在这里。")),
    "unsaved": (0, 2, D("没存的清单", "unsaved-assets", "哪些东西改了还没存。")),
    "part": (0, 3, D("部件图", "part-graph", "谁摆着谁。摆不出圈那条规矩问它。")),
    "dep": (0, 4, D("依赖图", "dependency-graph", "谁引用着谁；找孤儿。")),
    "snapt": (2, 0, D("吸附对象", "snap-target", "每个定义交点、真线段、按面分组的三角形、面的边界与锁定平面。硬表面保留各洞圈，显式软边只按视图条件参与普通边选择，从吸附及推断候选中排除。")),
    "disp": (2, 2, D("交给显示的三角形和线", "display-geometry", "三角形（位置、法向、照材质分的段）、每条边一段线、每个活着的点一格。三角形按同圈相邻的角接到真实边。")),
    "inst": (1, 3, D("occurrence 的表", "occurrences", "场景里真的东西，一行一个；哪几行生了、死了、变了。")),
    "intree": (2, 3, D("derived query：在不在部件树里", "in-part-tree", "不存任何东西，每次问当场答：这个根的 occurrence 的表里有没有摆着这样东西的行。财政部拿它当问法。")),
    "world": (3, 1, D("吸附的世界", "snap-world", "画的、有吸附对象的那些行，配上层级档、两个锁的记号、现在这一层。")),
    "gbox": (3, 2, D("几何的外框", "geometry-bounds", "一份几何一份，在它自己的坐标里框住它画出来的三角形和线。")),
    "sel": (4, 2, D("选中的标记", "selection-marks", "一个根一份：选中的部件各一个外框（在摆放表那棵树上往下走、拼几何的外框），「现在在哪一层」选着的面、边，和那一层的全部的点、选着的点（别的摆放不画点）。选区由壳放进来。")),
    "texel": (1, 4, D("每一格归谁", "texel-owners", "一个定义的一列一份（绘制系统拿 UV 列的名字来问）：这一列当成画布上的位置，每一格归哪一块（一块 = 回到同一张存着的面的全部小面）、这一格的取样点、画布上一点在一张面上的空间位置。硬表面按全部边界圈判格子覆盖，取样点落在哪由共用三角形插值。UV 变了、挪了点时，只补变了的几块。")),
    "hit": (2, 4, D("derived query：最后那一份上的落点", "final-surface-hit", "不存任何东西：一条射线打在一个定义最后那一份的哪张面、哪一点、存着的哪张面；开了细分时打在光滑的那一份上。每问一次过一遍三角形。不认识 UV：要 UV 坐标，问的人自己照落点去那一列上混。")),
    "near": (3, 4, D("点边的空间索引", "spatial-index", "一个定义一份：离一个点、一条边、一个位置、一条线段 d 以内可能有哪些点和边，不漏，可以多报。点一棵树、边一棵树；直接听元婴存着的表，照报来的行补。硬表面的结算机用，还没有人接。")),
    "fbox": (4, 4, D("面包围盒", "face-boxes", "一个定义一份：一个盒子可能碰到哪些面，不漏，可以多报。一张面的盒照外圈的点算，洞不看。和点边的空间索引用同一种树、同一个按行补的基类。硬表面的结算机用，还没有人接。")),
    "screen": (4, 0, D("屏幕索引", "screen-index", "点、线段、三角形按屏幕上的格子登记；光标来问时只看附近的格。")),
}
EDGES = [("attr", "tri"), ("tri", "snapt"), ("tri", "disp"), ("part", "inst"), ("place", "world"), ("snapt", "world"), ("world", "screen"), ("snapt", "screen"), ("disp", "gbox"), ("gbox", "sel"), ("place", "sel"), ("inst", "intree"), ("attr", "texel"), ("tri", "texel"), ("tri", "hit"), ("attr", "hit")]
base = dict(status="green", title="基类和名单：每一样派生数据都继承基类、登在名单上", where="src/derived-data/base.ts（DerivedData）· subscribers.ts（DerivedDataSubscribers）· unkeyed.ts · 谁要谁问文档拿 = of-document.ts（哪种几何类型用哪份读法由总接线在建文档时递）",
            body=["每一样说得出「坏没坏、留着的样子、从头算的样子」，开发时每一步对一遍；历史作废时把留着的全部扔掉。接法只有订阅变动一种，没有总调度；订阅只用来保新鲜，放不放由财政部叫「照问法放」。",
                  "输入三类：元婴报的账、别的派生数据、app 壳放进来的参数（相机、现在在哪一层、层的眼睛）。行号反查、显卡上的那一份不是派生数据。"])
dy = ftop + 16
bh = box_height(base, RW - 32)
draw_box(base, RX + 16, dy, RW - 32, bh)
dy += bh + 26
CG = 46
cw = (RW - 32 - 4 * CG) / 5   # 五列（2026-12-07 修改器工单第 1 刀：最左多一列 derived attributes）
nrows = 5
rh = [max([box_height(b, cw) for (c, r, b) in NODES.values() if r == k] or [0]) for k in range(nrows)]
ry = [dy + sum(rh[:k]) + 22 * k for k in range(nrows)]
rect = {}
for key, (c, r, b) in NODES.items():
    x = RX + 16 + c * (cw + CG)
    h = box_height(b, cw)
    draw_box(b, x, ry[r], cw, h)
    rect[key] = (x, ry[r], cw, h)
for a, b in EDGES:
    ax, ay, aw, ah = rect[a]
    bx, by, bw, bh2 = rect[b]
    x0, y0, x1, y1 = ax + aw, ay + min(ah, 60) / 2 + 10, bx, by + min(bh2, 60) / 2 + 10
    svg.append(f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="#3d7a3d" stroke-width="2.2"/>')
    ang = math.atan2(y1 - y0, x1 - x0)
    pts = " ".join(f"{x1 - 11 * math.cos(ang) + s * 5.5 * math.sin(ang):.1f},{y1 - 11 * math.sin(ang) - s * 5.5 * math.cos(ang):.1f}" for s in (1, -1))
    svg.append(f'<polygon points="{x1:.1f},{y1:.1f} {pts}" fill="#3d7a3d"/>')
dend = ry[-1] + rh[-1] + 16
svg.append(f'<rect x="{RX}" y="{ftop}" width="{RW}" height="{dend - ftop}" rx="12" fill="none" stroke="#3d7a3d" stroke-width="2.5"/>')
# 元婴 → 派生数据：报账
ay = ftop + 60
x0, x1 = PAD + LW + 8, RX - 8
svg.append(f'<line x1="{x0}" y1="{ay}" x2="{x1 - 8}" y2="{ay}" stroke="{UP}" stroke-width="3"/>')
svg.append(f'<path d="M {x1 - 10} {ay - 7} L {x1} {ay} L {x1 - 10} {ay + 7} Z" fill="{UP}"/>')
text((x0 + x1) / 2, ay - 26, "报账", 13, UP, anchor="middle")
text((x0 + x1) / 2, ay - 10, "照账补", 13, UP, anchor="middle")
ny = ay + 30
for l in wrap("元婴也认识派生数据（你拍的规则）：工件拿着名单；管引用用依赖图；部件和展开用部件图、occurrence 的表。", 11.5, HGAP - 14):
    text(x0 - 2, ny, l, 11.5, "#777")
    ny += 15
y = max(yend, dend, ny) + 24
for l in wrap("几条全局的规矩：" + RULES, 13.5, body_w - 20):
    text(PAD + 10, y, l, 13.5, "#5a3d00")
    y += 20
y += 4
svg.append(f'<rect x="{PAD - 14}" y="{base_top}" width="{body_w + 28}" height="{y - base_top}" rx="14" fill="none" stroke="#555" stroke-width="2" stroke-dasharray="10 6"/>')
y += 44

# ④ 基础设施层（名字 user 2026-11-30 定）
section_title(y, "④ 基础设施层：财政部、渲染引擎、PWA 容器、同步库和图库包、文件库、文件协议的判断、画画内核、小库", "小库 = 不依赖格式契约的 · 财政部认识数据基座，别的几家和元婴没有上下关系；这一层怎么设计 user 以后定")
y += 14
LIBS = [
    G("green", "数学", "src/utilities/exact-math", "向量、精确的几何判断、带种子的随机数。"),
    G("green", "几何算法", "src/utilities/geometry", "一圈点的法向、单圈切面、按平面切带洞的面，以及直线与三角形覆盖相交的区间。"),
    G("green", "拓扑算法", "src/utilities/topology", "只看谁围着谁、不看坐标（吃几个问法和编号，不认识网格怎么存）。现在一样：选着的点、边、面整个围住的边和面（selection cohomology 往高维的那一半）。分出来 mesh.separate 用。"),
    G("green", "照来历带列", "src/utilities/column-inheritance", "一格的值照这一列声明的继承规则怎么取：照抄、按权重混、几行并成一行、凭空。来历是谁、读写表归叫的人。自由建模的中层和修改器共用（BRep 第 29 刀，12-23）。"),
    G("green", "度量衡", "src/utilities/units", "单位的登记册：一句单位是哪一类量、一个国际单位是多少格。"),
    G("green", "二进制的排法", "src/utilities/binary-layout", "zip、safetensors、校验。文件库用。"),
    G("green", "NURBS", "src/utilities/nurbs", "曲线、曲面取点，过点的插值、蒙皮（吃普通数组）。放样用，以后硬表面也用。"),
    G("green", "网格小库", "lib/mesh", "按角读外圈和洞，按列的单位把格数换成米。"),
    G("green", "编辑器场景", "lib/editor-scene", "编辑器场景这种东西的读法。"),
    G("grey", "过渡的老库", "src/attr · src/scene", "老的属性规矩、旧的场景。", tag="旧的线"),
    G("green", "铺法", "src/utilities/uv-packing", "已经占着的多边形和要铺的多边形进，位置出（每个多边形只平移整数格）。不认识元婴、面、UV 的意思（绘制工单第 5 刀，12-09）。"),
    G("green", "画布上有没有位置", "src/utilities/place-on-canvas", "按角列求有向面积。硬表面逐圈闭合再合计。只要有一个角无效或合计面积绝对值不到门槛，整面无位置。UV 系统、格子归属和显示共用。"),
    G("green", "三角形占着哪些 texel", "src/utilities/texel-range", "三个角的 uv 进，占着的 texel 的范围出；里面一点取哪个 texel（floor 之后夹在范围里，没有容差的数）。显示和笔都用它（texel 的映射第 1 刀，12-16）。"),
    G("green", "笔尖的标准答案", "src/utilities/tip-coverage/", "一格的空间位置和一颗笔尖进，这一格吃多少出。全程整数的定义。不认识元婴、UV、图。笔迹缓冲 CPU 的那一份用它；显卡的那一份照登记的容差和它对。"),
    G("none", "（虚框）插件自己的小库", "没做（user 2026-12-04）", "插件竖着三段里最下面一段：它自己的纯算法。放什么是插件作者的事。", tag="还没有"),
]
PAINT_KERNEL = dict(status="green", title="画画那一半（画画内核）", tag="画画软件的真相加系统，一份拷贝", where="src/paint/kernel（正本在画画仓的 catsup-version 分支，这里不改）",
                    body=["图层、小块存储、合成、把伪图层落进图层、调色、一笔的手感、ORA 的读写、子步。不知道三维、元婴、UV。只有画的底座叫它。"])
y += row(BOTTOM[:4], PAD, body_w, y) + GAP
y += row([dict(pick(BOTTOM, "文件库"), span=1), dict(pick(BOTTOM, "文件协议的判断"), span=1), PAINT_KERNEL], PAD, body_w, y) + GAP
gy = y
gh = 40 + max(box_height(b, (body_w - 24 - GAP * (len(LIBS) - 1)) / len(LIBS)) for b in LIBS) + 12
svg.append(f'<rect x="{PAD}" y="{gy}" width="{body_w}" height="{gh}" rx="10" fill="#ffffff" fill-opacity="0.5" stroke="#9a9a9a" stroke-width="1.5" stroke-dasharray="6 4"/>')
text(PAD + 12, gy + 24, "小库（utility）：谁都能用", 16, "#1b1b1b", True)
row(LIBS, PAD + 12, body_w - 24, gy + 40)
y = gy + gh + 40

section_title(y, "测试", "")
y += 14
y += row(TESTS, PAD, body_w * 0.5, y) + 30

text(PAD, y, "没画的：要做的事（在上岸之前那张表里）、讨论的细节、系统之间的依赖。生成脚本 = ai-docs/golden/整体的代码架构.gen.py；四层的排法：Claude Fable 5.2，2026-11-29；回到一整张：Claude Opus 5.5，2026-11-30。", 12.5, "#555")
y += 30

H = int(y)
head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
        "font-family=\"'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif\">"
        f'<rect width="{W}" height="{H}" fill="#fbfbf8"/>')
out = Path(__file__).with_name("整体的代码架构.svg")
out.write_text(head + "\n" + "\n".join(svg) + "\n</svg>\n", encoding="utf-8")
print(out, W, H)
