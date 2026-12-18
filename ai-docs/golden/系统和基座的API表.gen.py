#!/usr/bin/env python3
# ai-docs/golden/系统和基座的API表.gen.py —— API 表（上岸表第 162 件）的生成脚本。
# created 2026-12-03 by Claude Fable 5.2。user 12-03：「我们以后需要维护一张api表的svg」「你先出一个svg看一下」
#   「我的建议是分三档 元婴的原子 然后system层也分基础和糖 甚至有些糖和算法比如各种fancy的loft可以搬更上面？这里我没想明白」。
# 现成的命令的名单从 api/commands.md 读（生成的清单，和登记册同一个来源）；哪一条归哪一档写在下面的 BANDS 里——
#   归法是 Claude Fable 5.2 照 user 说的三档排的草稿，user 没批。2026-12-09 加了「在文档外面」一档（doc.*）、修改器系统一组、mesh.bisect（同样是草稿）。清单里有、下面没归类的命令会单列成一组「没归类」，不会悄悄漏掉。
# 用法：python3 ai-docs/golden/系统和基座的API表.gen.py   → 写 ai-docs/golden/系统和基座的API表.svg
import re, os, html

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
existing = re.findall(r"(?m)^### ([a-zA-Z_]+(?:\.[a-zA-Z_]+)+)", open(os.path.join(ROOT, "api", "commands.md"), encoding="utf-8").read())
EXIST = set(existing)

# 一格的三种样子：cmd = 命令（在清单里 = 现成，不在 = 没做）；inner = 现在只是内部的接口，照名字叫不到；plain = 只是文字
def cmd(*names): return [("cmd", n) for n in names]
def inner(*names): return [("inner", n) for n in names]
def plain(*names): return [("plain", n) for n in names]
def todo(*names): return [("todo", n) for n in names]   # 没做，名字也还没起

BANDS = [
  dict(title="用户态", sub=["从设备事件进来，到叫 API 为止。", "这里的东西只叫 API 这条线下面的。"], groups=[
    dict(name="各家的工具和右键项（大局图画在用户态的交互那一格）", note="自由建模的工具现在住 src/freeform/tools/，目录没搬；部件的右键项以后放 src/user-space/", items=plain("变换 / 移动 / 旋转 / 缩放 / 复制", "挤出", "插入", "倒角", "刀", "环切", "橡皮", "创建", "右键里的即时命令")),
    dict(name="文档这一级只有界面才有的两样", note="别的 doc.* 2026-12-09 进了 API（下面「在文档外面」那一档）；这两样是面板和页，直接交给文档的生命周期", items=plain("doc.carried（文件里这个程序不认识或者读不了的数据的那张面板）", "doc.gallery（图库页）")),
    dict(name="写视图（不是命令、不进撤销）", note="以后经系统层的视图数据模型（下面的虚框），MCP 和脚本也改得到", items=plain("进一层 / 退一层", "相机", "手上的工具", "配置")),
    dict(name="（虚框）插件的用户态那一段", note="现在是空的，这一轮只定设计（user 12-04）：插件是竖着的一包，三段（小库、系统层、用户态），这一段是它的工具、右键项、键、面板", items=todo("工具", "右键项", "键", "面板")),
  ]),
  dict(title="（虚框）视图的数据模型", dashed=True, sub=["系统层。没做，以后做，位置留着", "（user 12-04）。只管数据模型，", "不知道 DOM。有了它，MCP 和脚本", "可以改视图。"], groups=[
    dict(name="现在住用户态的工作台 src/user-space/workbench/（三个顶层对象：配置、视图、AppState）", note="工作台现在不碰浏览器；以后搬到 API 这条线下面，写视图照旧不是命令、不进撤销", items=todo("现在在哪一层", "相机", "手上的工具", "配置", "层的眼睛")),
  ]),
  dict(title="在文档外面", sub=["系统层。文档的生命周期（user 12-04", "「同意」；12-09 目录、前缀「可以」）。", "管文档本身的生死：要等、不在一步里", "跑、不进撤销；整页一个登记处，", "不在一份文档的 APIRegistry 里。"], groups=[
    dict(name="文档的生命周期 src/systems/document-lifecycle/（doc 模块 1.0.0）", note="2026-12-09 从 app 壳搬来（上岸表第 168 件）；每一条原样叫文档的生命周期现成的口；要人点头的地方经装它的那一方递进来的问人的口，API 不替人答；doc.unlock 现在对脚本和 MCP 开放（user 12-09）", items=cmd("doc.new", "doc.open", "doc.save", "doc.export_copy", "doc.rename", "doc.into_gallery", "doc.lock", "doc.unlock", "doc.state")),
    dict(name="不进 API 的", note="崩溃影子是附加层，钟和开机的提示归装它的那一方", items=plain("崩溃影子的拍和恢复")),
  ]),
  dict(title="对选区下指令", sub=["系统层。selection-broadcasting", "（user 12-03：「应该是系统层吧，", "系统之间是可以相互依赖的」）。", "对着 Blender 的 bpy.ops.transform.*。"], groups=[
    dict(name="selection-broadcasting src/systems/selection-broadcasting/", note="四条 2026-12-05 做了（部件引擎工单第 5 刀），做成组件、炸开 2026-12-06（第 10 刀），顶替父物体、给根包一层（create_parent 在根这一层、什么都没选着时）2026-12-17（都改指编辑器场景的 root）：问「选」这一层选着什么，部件交给 part.* / document.part.*，图元照几何类型交给管它的引擎声明的命令（问 APIRegistry；现在 = mesh.*）；对别家只照名字叫命令", items=cmd("selection.transform", "selection.duplicate", "selection.delete", "selection.hide", "selection.create_parent", "selection.explode", "selection.replace_parent")),
  ]),
  dict(title="（虚框）插件的系统层那一段", dashed=True, sub=["系统层。现在是空的，可能会空很久。", "插件是竖着的一包，三段：小库、系统层、", "用户态。这一段是命令和问法。", "头一条设计思想（user 12-04，试行、", "可以挑战）：官方的和插件没有本质的不同。"], groups=[
    dict(name="现在是空的", note="mesh 是官方第一方，不是插件（user 12-04）；这一轮只定设计、不做", items=todo("以后的插件交来的命令和问法")),
  ]),
  dict(title="糖和算法", sub=["系统层。用基础 API 拼的；参数写明，不看选区。", "对着 Blender 的 bmesh.ops。"], groups=[
    dict(name="部件引擎 src/systems/parts/", note="专门的一家，建在 document.part.* 上面（user 12-04）；四条 2026-12-05 做了（部件引擎工单第 3 刀）：makeUnique 从元婴搬过来，写只经文件模型 API；addChild 2026-12-06（第 7 刀）；setOrigin 2026-12-06（第 8 刀）；explode 2026-12-06（第 10 刀）；mergeInto 2026-12-06（合并进这一个：挪进去再在里面 explode）；setParent 2026-12-06（换主人、世界里不动；层级窗口里拖一行）；setPlacement 2026-12-07（把摆放写成给的数；物件设置窗口）；align_axes 2026-12-11（轴对齐 = Apply Rotation；set_origin 可以转轴、reset_origin 可以逐轴，原点工具用）；replace_parent 2026-12-17（顶替父物体：孩子升到主人的位置、主人变成它的孩子，不搬几何）", items=cmd("part.make_unique", "part.transform", "part.set_transform", "part.duplicate", "part.set_parent", "part.create_parent", "part.replace_parent", "part.add_child", "part.set_origin", "part.explode", "part.join", "part.reset_origin", "part.align_axes", "part.apply_scale")),
    dict(name="修改器系统 src/systems/modifiers/", note="2026-12-07、12-08 做的（修改器工单）：改的是定义上 modifiers 这个 property 的清单；apply 把算出来的整份表交给管这种几何的那一家写回；copy_all 2026-12-11（分出来的几何带着原来的修改器走）", items=cmd("modifier.add", "modifier.remove", "modifier.set", "modifier.move", "modifier.apply", "modifier.copy_all", "modifier.faces_arrived")),
    dict(name="UV 系统 src/systems/uv/", note="2026-12-09 做的（绘制工单第 5 刀）：管面在画布上的位置（角上的一列，单位 = 格）；写只经 document.asset.set_attribute_values；方法、texel density、margin 由叫的人明写（第 26 刀），不读 uv_policy；不认识像素、图、image_mapping", items=cmd("uv.unwrap", "uv.pack", "uv.unwrap_pack", "uv.snap", "uv.delete_uvs")),
    dict(name="auto uv src/systems/auto-uv/", note="2026-12-13 立的（绘制工单第 26 刀）：管 uv_policy、一个 UV map 归不归它管、照什么设置铺；查过了照名字叫 UV 系统的原子；不认识像素、图、谁在问", items=cmd("auto_uv.unwrap_pack", "auto_uv.pack", "auto_uv.receive", "auto_uv.delete_uvs")),
    dict(name="绘制系统 src/systems/paint/", note="2026-12-10 做的（绘制工单第 11 刀）：管像素；写只经 document.asset.* 和 auto_uv.*；每一格归谁、最后那一份的表面从命令的上下文读（derivedData）；不认识面怎么铺、修改器、材质、相机", items=cmd("paint.add_image", "paint.stroke", "paint.fill", "paint.remap", "paint.pack_remap", "paint.unwrap_pack_remap", "paint.repack", "paint.faces_arrived", "paint.add_layer", "paint.remove_layer", "paint.set_layer", "paint.move_layer", "paint.hue_saturation", "paint.color_balance", "paint.curves", "paint.gradient_map", "paint.split_layer_by_color")),
    dict(name="asset 系统 src/systems/assets/", note="2026-12-17 做的：清理没人用的定义和图；收明写的名单、先核对；建在 document.asset.* 上面", items=cmd("asset.delete_orphans")),
    dict(name="自由建模：改网格的", note="", items=cmd("mesh.add_primitive", "mesh.bisect", "mesh.extrude_faces", "mesh.extrude_region", "mesh.inset_faces", "mesh.bevel_edges", "mesh.bevel_points", "mesh.knife", "mesh.loop_cut", "mesh.make_edge_face", "mesh.dissolve", "mesh.dissolve_limited", "mesh.dissolve_degenerate", "mesh.delete_loose", "mesh.merge", "mesh.duplicate_move")),
    dict(name="自由建模：位置调整（只挪点；照 LoopTools 和 Blender 搬的）", note="", items=cmd("mesh.curve", "mesh.flatten", "mesh.make_circle", "mesh.relax", "mesh.space_evenly", "mesh.straighten", "mesh.to_sphere", "mesh.randomize", "mesh.smooth_points", "mesh.smooth_laplacian")),
    dict(name="自由建模：桥接、放样", note="", items=cmd("mesh.loft", "mesh.bridge_edge_loops")),
    dict(name="自由建模：选的算法", note="", items=cmd("mesh.select_around", "mesh.select_less", "mesh.select_more", "mesh.select_linked", "mesh.select_loop", "mesh.select_mirror", "mesh.select_non_manifold", "mesh.select_nth", "mesh.select_random", "mesh.select_sharp_edges", "mesh.select_shortest_path", "mesh.select_similar")),
  ]),
  dict(title="基础 API", sub=["系统层最下面一档（user 12-04 定的官方词）：", "各家系统自己的基本动作，一条命令里", "几张表一起写（造面、切边……）。", "文件模型 API 不在这里再包一份。"], groups=[
    dict(name="自由建模：已经是命令的", note="", items=cmd("mesh.move_points", "mesh.transform_points", "mesh.transform", "mesh.transform_all", "mesh.delete_elements", "mesh.flip_faces", "mesh.set_edge_marks", "mesh.duplicate", "mesh.duplicate_all", "mesh.separate", "mesh.shrink_fatten", "mesh.replace_all")),
    dict(name="自由建模：底座「编辑网格」接口的底层动作", note="现在是自由建模私有的接口，照名字叫不到（MCP 叫不到）", items=inner("addPoints", "addEdges", "buildFaces", "copyPoints", "copyEdges", "splitEdges", "splitFaces", "joinEdges", "joinFaces", "joinFaceRegions", "weldPoints", "separatePoints", "separateEdges", "separateCorners", "splicePoints", "deletePoints", "deleteEdges", "deleteFaces", "dropUnused")),
  ]),
  dict(title="文件模型 API（document-model API）", sub=["user 12-04 定的官方词。元婴层。", "正确性元婴保证：单独叫一下，", "文档就是对的。", "写法是 document.asset.add。", "用户态、MCP 可以直接叫。"], groups=[
    dict(name="一样东西在不在", note="", items=cmd("document.asset.add", "document.asset.delete", "document.asset.copy")),
    dict(name="property（JSON）", note="", items=cmd("document.asset.set_property_values", "document.asset.delete_property_values", "document.asset.insert_property_items")),
    dict(name="geometry 的表", note="", items=cmd("document.asset.add_attribute", "document.asset.delete_attribute", "document.asset.set_attribute_values", "document.asset.add_elements", "document.asset.delete_elements", "document.asset.set_geometry_metadata", "document.asset.delete_geometry_metadata")),
    dict(name="字节", note="后两条（2026-12-10，绘制工单第 11 刀）：里面能改的那一种内容——照格式名新建、改里面；spec、edit 原样交给那种内容自己，元婴不看；改里面可以带 read（第 28 刀，2026-12-13）= 另外几样东西的内容也递过去给它读，只读、只在这一条命令里", items=cmd("document.asset.set_blob", "document.asset.set_blob_length", "document.asset.set_blob_range", "document.asset.delete_blob", "document.asset.create_blob", "document.asset.edit_blob")),
    dict(name="拒读的东西", note="", items=cmd("document.asset.delete_unsupported_version_properties")),
    dict(name="对正确性敏感的两条（user 12-04：「当然是在元婴层」）", note="", items=cmd("document.asset.shallow_copy", "document.asset.remap_users")),
    dict(name="部件清单的七条", note="只有这一份，部件引擎不再包一遍", items=cmd("document.part.add", "document.part.delete", "document.part.set_owner", "document.part.reorder", "document.part.set_asset", "document.part.set_property", "document.part.revert_property_override")),
    dict(name="历史", note="", items=cmd("history.undo", "history.redo")),
    dict(name="读（问法）", note="现在经同一个只读的入口读，没有名字、不在清单上；契约页 11-24 有草稿（read 加宾语），设计 = 上岸表第 161 件", items=inner("hasAsset", "listAssets", "readProperty", "listDomains", "readTable", "readGeometryNotes", "readBlob")),
  ]),
]

# 两条接口的线（user 12-03：「Kernel API，就是元婴的系统往上暴露的」「那么我们的api就是系统层和用户态之间的接口」）：画在第几条带子的下面
SEPS = {0: ("API  ·  无头骑士的边界", "整个接口都叫 API：系统层的，加元婴的文件模型 API（user 12-04）。线以下不知道 UX、UI、DOM，不需要浏览器，Node.js 能跑，只经 API（MCP）交流（user 12-03、12-04）。"),
        6: ("文件模型 API", "元婴对外的一层，写法 document.*。门开在元婴上、只开这一档、不包（user 12-04「可以」）：用户态、MCP 可以直接叫；系统建在它上面，再加糖和算法。")}

classified = {n for b in BANDS for g in b["groups"] for k, n in g["items"] if k == "cmd"}
left = [n for n in existing if n not in classified]
if left:
    BANDS[5]["groups"].append(dict(name="没归类（清单里新加的，脚本里还没写归哪一档）", note="", items=cmd(*left)))

# ---------- 画 ----------
W, PAD, LEFT = 1640, 26, 340
FONT = "'Noto Sans CJK SC','PingFang SC','Microsoft YaHei','Source Han Sans SC',sans-serif"
MONO = "ui-monospace,'SF Mono',Menlo,Consolas,'Noto Sans Mono CJK SC',monospace"
def tw(s, size, mono=False):
    w = 0.0
    for ch in s:
        w += size * (1.0 if ord(ch) > 0x2E7F else (0.61 if mono else 0.56))
    return w
out = []
def text(x, y, s, size=13, fill="#1f2328", weight="400", mono=False, anchor="start", italic=False):
    out.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" font-family="{MONO if mono else FONT}" text-anchor="{anchor}"{" font-style=\"italic\"" if italic else ""}>{html.escape(s)}</text>')

BAND_FILL = ["#f4f1fb", "#f6eef5", "#fbefe9", "#e6f3f1", "#fdf6e9", "#eef6f0", "#eef4fb", "#f3f3f5"]
BAND_EDGE = ["#8a6fd1", "#b0569a", "#c2571a", "#2f8f85", "#d49a2a", "#4d9a66", "#4a7fc4", "#7a7f8a"]
CH, GAPX, GAPY, CPAD = 24, 7, 7, 9

def chip_style(kind, name):
    if kind == "inner": return dict(fill="#f0f0f2", stroke="#b5b8c0", dash="", color="#5a5f6a", italic=True, mono=True)
    if kind == "todo": return dict(fill="#ffffff", stroke="#c2410c", dash="5 3", color="#9a3412", italic=False, mono=False)
    if kind == "plain": return dict(fill="#ffffff", stroke="#b5b8c0", dash="", color="#3a3f4a", italic=False, mono=False)
    if name in EXIST: return dict(fill="#ffffff", stroke="#3b6fd4", dash="", color="#17325f", italic=False, mono=True)
    return dict(fill="#ffffff", stroke="#c2410c", dash="5 3", color="#9a3412", italic=False, mono=True)

y = PAD
text(PAD, y + 22, "三维的 API 表（草稿）", 24, weight="700")
text(PAD, y + 46, f"生成的：现成的命令照 api/commands.md（{len(existing)} 条）；归到哪一档是照 user 2026-12-03 说的三档排的草稿（Claude Fable 5.2），user 没批。上面一层只叫下面的层。", 13, fill="#57606a")
y += 64
# 图例
lx = PAD
for kind, name, label in [("cmd", "document.asset.add", "现成的命令"), ("cmd", "__todo__", "没做的命令"), ("inner", "x", "现在只是内部的接口，照名字叫不到"), ("todo", "x", "没做、名字也没起的"), ("plain", "x", "用户态的东西（不是命令）")]:
    st = chip_style(kind, name); sample = "part.xxx" if kind == "cmd" else ("addPoints" if kind == "inner" else ("变换选中的" if kind == "todo" else "doc.save"))
    w = tw(sample, 12, st["mono"]) + 2 * CPAD
    out.append(f'<rect x="{lx}" y="{y}" width="{w:.1f}" height="{CH}" rx="6" fill="{st["fill"]}" stroke="{st["stroke"]}" stroke-width="1.3"{" stroke-dasharray=\"" + st["dash"] + "\"" if st["dash"] else ""}/>')
    text(lx + CPAD, y + 16.5, sample, 12, fill=st["color"], mono=st["mono"], italic=st["italic"])
    text(lx + w + 8, y + 16.5, label, 12.5, fill="#3a3f4a")
    lx += w + 8 + tw(label, 12.5) + 34
y += CH + 18

for bi, b in enumerate(BANDS):
    top = y
    gy = top + 16
    gx0, gx1 = PAD + LEFT, W - PAD - 16
    for g in b["groups"]:
        text(gx0, gy + 13, g["name"], 13.5, weight="700", fill="#24292f")
        gy += 21
        if g["note"]:
            text(gx0, gy + 11, g["note"], 12, fill="#6e7781"); gy += 19
        gy += 3
        cx = gx0
        for kind, name in g["items"]:
            st = chip_style(kind, name)
            w = tw(name, 12, st["mono"]) + 2 * CPAD
            if cx + w > gx1: cx = gx0; gy += CH + GAPY
            out.append(f'<rect x="{cx:.1f}" y="{gy}" width="{w:.1f}" height="{CH}" rx="6" fill="{st["fill"]}" stroke="{st["stroke"]}" stroke-width="1.3"{" stroke-dasharray=\"" + st["dash"] + "\"" if st["dash"] else ""}/>')
            text(cx + CPAD, gy + 16.5, name, 12, fill=st["color"], mono=st["mono"], italic=st["italic"])
            cx += w + GAPX
        gy += CH + 16
    h = max(gy - top, 40 + 20 * len(b["sub"]) + 16)
    out.insert(len(out) - sum(1 for _ in ()), "")  # 占位（保持顺序）
    band_rect = f'<rect x="{PAD}" y="{top}" width="{W - 2 * PAD}" height="{h}" rx="10" fill="{BAND_FILL[bi]}" stroke="{BAND_EDGE[bi]}" stroke-width="{2 if b.get("dashed") else 1.5}"{' stroke-dasharray="9 6"' if b.get("dashed") else ''}/>'
    b["_rect"] = (band_rect, top, h)
    y = top + h + 12
    if bi in SEPS:
        b["_sep"] = y + 14
        y += 44

# 带子的底色要画在字的下面：重新排一遍
body = out[:]
out = []
out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{y + 96}" viewBox="0 0 {W} {y + 96}">')
out.append(f'<rect width="{W}" height="{y + 96}" fill="#ffffff"/>')
for bi, b in enumerate(BANDS):
    rect, top, h = b["_rect"]
    out.append(rect)
    text_buf = []
    out.append(f'<text x="{PAD + 16}" y="{top + 30}" font-size="17" font-weight="700" fill="{BAND_EDGE[bi]}" font-family="{FONT}">{html.escape(b["title"])}</text>')
    for i, s in enumerate(b["sub"]):
        out.append(f'<text x="{PAD + 16}" y="{top + 54 + 19 * i}" font-size="12.5" fill="#57606a" font-family="{FONT}">{html.escape(s)}</text>')
for bi, b in enumerate(BANDS):
    if "_sep" in b:
        name, say = SEPS[bi]; sy = b["_sep"]
        out.append(f'<line x1="{PAD}" y1="{sy}" x2="{W - PAD}" y2="{sy}" stroke="#111827" stroke-width="2.5"/>')
        lw = tw(name, 15) + 26
        out.append(f'<rect x="{PAD + 14}" y="{sy - 14}" width="{lw:.1f}" height="28" rx="14" fill="#111827"/>')
        out.append(f'<text x="{PAD + 27}" y="{sy + 5.5}" font-size="15" font-weight="700" fill="#ffffff" font-family="{FONT}">{html.escape(name)}</text>')
        sw = tw(say, 12.5) + 16
        out.append(f'<rect x="{PAD + 14 + lw + 10}" y="{sy - 11}" width="{sw:.1f}" height="22" fill="#ffffff"/>')
        out.append(f'<text x="{PAD + 14 + lw + 18}" y="{sy + 4.5}" font-size="12.5" fill="#24292f" font-family="{FONT}">{html.escape(say)}</text>')
out.extend(x for x in body if x)
fy = y + 6
notes = [
  f"现在的样子：{len([n for n in existing if n.startswith('mesh.')])} 条 mesh.* 写数据时都在开着的命令里经把手写（元婴返工工单第 6 刀起；之前直接拿元婴的写入口），没有一条是叫文件模型 API 写的。单靠文件模型 API 做不出所有的事：加一张面要几张表一起变，一条一条加会被规矩拒。",
  "照「只能用 API 写」（上岸表第 160 件）：部件引擎的新命令从第一天起只叫文件模型 API；自由建模的底座是要收进 adapter 的那一处。",
  "2026-12-05（部件引擎工单第 2 刀）：登记和叫命令的门 = APIRegistry（src/systems/api）；mesh.* 圈成了 adapter（命令清单上单独一段）；每个模块和 API 总的号都从 1.0.0 起，印在 api/commands.md 页首。",
  "2026-12-18（元婴返工工单第 6 刀）：adapter 没有了——mesh.* 是系统层的命令，每条经 ctx.openCommand 开一段、底座在把手上写（逐格记账），元婴外面没有人拿元婴的写入口；mesh 模块 2.1.2。",
  "2026-12-05（部件引擎工单第 3 刀）：部件引擎的四条（挪转缩、多摆一份、创建父物体、做成唯一）登记在 APIRegistry 的系统层，part 模块 1.1.0；界面上还没有入口。",
  "2026-12-05（部件引擎工单第 5 刀）：selection-broadcasting 的四条（变换、多来一份、删除、藏）登记在 APIRegistry 的系统层，selection 模块 1.0.0；mesh 多了 mesh.transform（1.1.0）；API 总的号 1.1.0。删除、藏起选中的已经走它；变换、多来一份界面上的入口是工单第 6 刀。",
  "2026-12-06（部件引擎工单第 8 刀）：照几何类型找命令的声明放进 APIRegistry（管几何的那一家在自己的模块上声明，统筹的系统来问）；部件引擎多 part.set_origin（1.4.0），mesh 多 mesh.transform_all（1.3.0）。",
  "2026-12-06（部件引擎工单第 9 刀）：三条 duplicate（mesh.duplicate、part.duplicate、selection.duplicate）各多一个可以省的 dest = 同一份文件里抄进另一个定义 / 另一个主人 / 另一层，共用一条路线 route；mesh 1.4.0、part 1.5.0、selection 1.2.0。没有新的命令。",
  "2026-12-06（部件引擎工单第 10 刀）：选中的东西做成组件 selection.create_parent、炸开 selection.explode / part.explode，都是拿第 9 刀的 duplicate 带 dest 拼的；mesh 多 mesh.duplicate_all（整份几何抄进另一个定义）；mesh 1.5.0、part 1.6.0、selection 1.3.0。",
  "2026-12-06：分出来 mesh.separate（Blender 的 Separate：给的点、边、面先往高维带上整个被围住的边和面，抄进 dest，原处只删留下来的面不再要的；mesh 模块 1.6.0）；selection.create_parent 的图元改叫它（管几何的那一家多一件可以声明的事 separateElements；selection 模块 1.3.1）。往高维带上什么 = 拓扑小库 src/utilities/topology 的 containedCells。",
  "2026-12-06（部件引擎的 UX 尾巴）：合并进这一个 part.join（其余的挪进留下的那一份摆的定义、世界里不动，再在里面 part.explode；part 模块 1.7.0）；「选」多一个 sameAssetCalls（选当前层级下所有同一定义）。",
  "2026-12-07：自动焊接收成一条——part.explode、part.join 各多一个可以省的 weld（part 1.10.0），抄进主人的几何之后交给 weldElements（mesh.weld_onto）；selection.explode 的 weld 原样往下交（selection 1.6.0）；APIRegistry 的 lastComments 在 runGesture / adjustLastGesture 之后交整串说的话。",
  "2026-12-08（修改器工单第 5 刀）：应用修改器 modifier.apply（modifier 1.1.0）：从头到这一个条目为止算出来的整份表交给管几何的那一家多一件可以声明的事 replaceAll（mesh.replace_all，mesh 1.10.0；角和面只能在同一条命令里一起加，所以不能拿文件模型 API 一条一条写）。一份表和 JSON 来回、两份表的差 = 小库 src/utilities/attribute-tables。",
  "2026-12-08（修改器工单第 6 刀）：第二种修改器细分 subdivision（参数 levels）；换先后 modifier.move { asset, guid, before? }（modifier 1.2.0）；modifier.add 排在哪：每一行都回得到存着的行的那一种（mirror）排到头一个有新造的行的（细分）前面，别的排最后。",
  "2026-12-09（绘制工单第 5 刀）：UV 系统的两条命令 uv.layout { guid, column, faces?, existing?, density? }、uv.snap { guid, column, faces? }（uv 模块 1.0.0；API 总的号 1.4.0）。",
  "2026-12-10（绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method（per_face / manual）；方法和密度记在定义的 property uv_layout 里，给了的写进条目，没给照条目，没有条目 = 不做（uv 模块 1.1.0）。",
  "2026-12-12（绘制工单第 15 刀，改名的 major 轮里，uv 模块照旧 2.0.0）：uv.layout 拆成 uv.unwrap { asset, uv_map, faces?, method?, texel_density? }、uv.pack { asset, uv_map, faces? }、uv.unwrap_pack { asset, uv_map, faces?, method?, texel_density? }；参数 existing 没有了；property uv_layout 退役，换成 uv_policy（unwrap、pack 两组）。",
  "2026-12-13（绘制工单第 26 刀）：立 auto uv——auto_uv.unwrap_pack { asset, uv_map, faces?, method?, texel_density? }、auto_uv.pack { asset, uv_map, faces? }（auto_uv 模块 1.0.0；API 总的号 2.1.0），读 uv_policy 的那一段从 UV 系统搬来；uv.unwrap { …, method, texel_density }、uv.pack { …, method, margin }、uv.unwrap_pack { …, method, texel_density, margin } 参数必填、不读 uv_policy（uv 模块照旧 2.0.0：改名那一轮还开着，不另升 major）；paint.* 改叫 auto_uv.*，名字没变。",
  "2026-12-10（绘制工单第 11 刀）：绘制系统的两条命令 paint.add_image { guid, image, semantic?, uv?, method?, density? }、paint.stroke { guid, semantic?, tips, brush }（paint 模块 1.0.0；API 总的号 1.5.0）；文件模型 API 多两条 document.asset.create_blob { guid, format, spec }、document.asset.edit_blob { guid, edit }（document.asset 1.2.0）。",
  "2026-12-12（绘制工单第 16 刀）：uv 变了画跟着走——paint.remap { asset, uv_map, to_uv_map, faces?, filter }、paint.pack_remap { asset, uv_map, faces? }、paint.unwrap_pack_remap { asset, uv_map, faces?, method?, texel_density?, filter }，三条都交回 { copied, resampled, cleared }；filter 必须填（nearest / linear），pack_remap 没有 filter（paint 模块 2.1.0）。",
  "2026-12-13（绘制工单第 29 刀）：auto_uv.receive { asset, uv_map, faces }（收下从别的定义带着 uv 搬来的 face：只把它们的 chart 整数平移到空地上，别的钉住；没有 uv 的不铺，交回 { moved, left }；auto_uv 模块 1.1.0）；全部重排压紧 = auto_uv.pack 不点名，不另立命令。paint.repack { asset, uv_map }（全部重排压紧、画照整格平移跟着、画布裁到新的范围，交回 { copied, resampled, cleared, width, height }；paint 模块 2.3.0）。",
  "2026-12-13（绘制工单第 30 刀）：APIRegistry 多一种声明——face 到了另一个定义之后叫哪条命令（ApiModule.facesArrived，参数定死 { from, dest, faces, moved, options? }）；声明的两条 paint.faces_arrived（画跟过去；paint 2.4.0）、modifier.faces_arrived（options.new_modifiers 给了 = modifier.copy_all；modifier 2.2.0）。统筹的命令 part.explode、part.join（part 2.2.0）、selection.create_parent、selection.duplicate 带 dest_path、selection.explode（selection 2.3.0）多一个转手的参数 arrival_options（键 = 声明的模块的前缀）；selection.create_parent 的 new_modifiers 收进它。auto_uv.receive 多可以省的 from（这个 UV map 这边没有政策 = 把那边的抄来；auto_uv 1.2.0）。",
  "2026-12-17（资源页的孤儿和清理）：立 asset 系统——asset.delete_orphans { assets }（asset 模块 1.0.0；API 总的号 2.3.0）。",
  "2026-12-16（绘制返工工单第 10 刀）：删 uv——uv.delete_uvs { asset, uv_map, faces }（点了名的就删；uv 模块 2.1.0）、auto_uv.delete_uvs { asset, uv_map, faces }（归 auto uv 管才删；auto_uv 1.3.0），都交回 { deleted }；paint.stroke 收笔时把自己铺过、最后没画到的 face 交给它（paint 3.1.0）；document.asset.set_attribute_values 的 values 可以有 NaN，收不收由元婴照列的声明判（document.asset 2.3.0）。",
  "插件的虚框（竖着的一包，三段：小库、系统层、用户态；小库不是 API，这张表上没有）现在是空的，这一轮只定设计。官方的和插件没有本质的不同（user 12-04，试行）。",
]
for i, s in enumerate(notes):
    text(PAD + 4, fy + 18 + 22 * i, s, 13, fill="#3a3f4a")
out.append("</svg>")
open(os.path.join(HERE, "系统和基座的API表.svg"), "w", encoding="utf-8").write("\n".join(out) + "\n")
print("existing", len(existing), "unclassified", left)
