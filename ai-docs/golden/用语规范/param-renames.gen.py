#!/usr/bin/env python3
# param-renames.gen.py —— 读 api/commands.md，照 用语规范.tsv 里定下来的名字，列出每条命令、每个参数改名前后的样子（改名预览，看 diff 用）。
# created 2026-12-11 by Claude Opus 5.5（用语整改第一轮；user 12-10「先试行，我怎么看diff」）。只出表，不改代码。
# 档：user定 / tentative / 建议改（AI）/ 只改大小写（snake_case，user 定的 C08、E38）。规则改了改这个文件里的表，再跑一遍。
# 用法：python3 param-renames.gen.py   → param-renames.tsv
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "..", "..", "api", "commands.md")

def snake(s: str) -> str:
    return re.sub(r"(?<=[a-z0-9])([A-Z])", r"_\1", s).lower()

# 命令改名（整条）：老名字 → (新名字, 档, 表里的号)
COMMANDS = {
    "document.asset.setGeometryNote": ("document.asset.set_geometry_metadata", "user定", "E06"),
    "document.asset.deleteGeometryNote": ("document.asset.delete_geometry_metadata", "user定", "E06"),
    "document.asset.deleteNotReadProperties": ("document.asset.delete_unsupported_version_properties", "user定", "E05"),
    "document.part.revertProperty": ("document.instance.revert_property_override", "user定", "E07"),
    "mesh.cutLoop": ("mesh.loop_cut", "user定", "E08"),
    "mesh.fillFaces": ("mesh.make_edge_face", "user定", "E10"),
    "mesh.mergeEach": ("mesh.merge（分组 = 每个连着的组）", "tentative", "E11"),
    "mesh.mergePoints": ("mesh.merge（分组 = 全部）", "tentative", "E11"),
    "mesh.mergeByDistance": ("mesh.merge（分组 = 按距离）", "tentative", "E11"),
    "mesh.weldOnto": ("mesh.merge（按距离 + 只并进没给的点）", "user定", "E12"),
    "part.setPlacement": ("instance.set_transform", "user定", "E13"),
    "part.mergeInto": ("instance.join", "user定", "E21"),
}
# 前缀改名（tentative：跟着 parts → instances）
PREFIX = [("document.part.", "document.instance.", "tentative", "E31"), ("part.", "instance.", "tentative", "E31")]

# 参数改名：(命令的匹配, 老参数) → (新参数, 档, 号)；命令的匹配 "*" = 所有命令
PARAMS = [
    ("*", "guid", "asset", "user定", "E34"),
    ("*", "rows", "indices", "user定", "E02"),
    ("*", "verts", "points", "user定", "E01"),
    ("*", "useVerts", "use_points", "user定", "E01"),
    ("*", "xform", "matrix", "user定", "E17"),
    ("*", "meters", "new_positions", "user定", "E16"),
    ("*", "scaleOrientation", "scale_axes_rotation", "user定", "E15"),
    ("*", "layer", "active_path", "user定", "E20"),
    ("*", "column", "uv_map", "user定", "E23"),
    ("*", "density", "texel_density", "user定", "E23"),
    ("*", "carried", "unknown_fields", "user定", "D17"),
    ("*", "width", "tuple_size", "user定", "D13"),
    ("*", "inherit", "inheritance（候选）", "user定", "D16"),
    ("part.duplicate", "guids", "new_instances", "user定", "E35"),
    ("part.explode", "guids", "new_instances", "user定", "E35"),
    ("part.mergeInto", "guids", "new_instances", "user定", "E35"),
    ("document.asset.delete", "guids", "assets", "tentative", "E34"),
    ("*", "partGuids", "new_instances", "user定", "E35"),
    ("*", "childAssets", "new_child_assets", "user定", "E35"),
    ("*", "childParts", "new_child_instances", "user定", "E35"),
    ("*", "childAsset", "new_child_asset", "user定", "E35"),
    ("*", "childPart", "new_child_instance", "user定", "E35"),
    ("*", "parts", "instances", "tentative", "B07"),
    ("document.asset.deleteNotReadProperties", "names", "properties", "user定", "E36"),
    ("part.addChild", "asset", "new_asset", "user定", "E35"),
    ("part.createParent", "asset", "new_asset", "user定", "E35"),
    ("selection.createParent", "asset", "new_asset", "user定", "E35"),
    ("part.addChild", "part", "new_instance", "user定", "E35"),
    ("part.createParent", "part", "new_instance", "user定", "E35"),
    ("selection.createParent", "part", "new_instance", "user定", "E35"),
    ("part.applyScale", "part", "instance", "tentative", "B07"),
    ("part.resetOrigin", "part", "instance", "tentative", "B07"),
    ("document.part.reorder", "part", "instance", "tentative", "B07"),
    ("document.part.setOwner", "part", "instance", "tentative", "B07"),
        ("document.asset.copy", "to", "new_asset", "user定", "E35"),
    ("document.part.setOwner", "to", "new_owner", "user定", "E39"),
    ("part.setParent", "to", "new_owner", "user定", "E39"),
    ("doc.rename", "name", "new_name", "user定", "E39"),
    ("document.part.add", "part", "item", "建议改", "E40"),
    ("paint.addImage", "image", "new_image", "user定", "E35"),
    ("paint.addImage", "uv", "uv_map", "user定", "E23"),
    ("document.asset.addAttribute", "name", "attribute", "user定", "E36"),
    ("document.asset.deleteAttribute", "name", "attribute", "user定", "E36"),
    ("document.asset.setAttributeValues", "name", "attribute", "user定", "E36"),
    ("document.part.setProperty", "name", "property", "user定", "E36"),
    ("document.part.revertProperty", "name", "property", "user定", "E36"),
    ("selection.duplicate", "dest", "dest_path", "user定", "E37"),
    ("selection.createParent", "dest", "dest_path", "user定", "E37"),
    ("mesh.bevelEdges", "material", "material_slot", "user定", "E37"),
    ("mesh.bevelPoints", "material", "material_slot", "user定", "E37"),
    ("mesh.selectRandom", "kind", "domain", "user定", "E28"),
    ("mesh.selectShortestPath", "kind", "domain", "user定", "E28"),
    ("mesh.transform", "position", "translation", "user定", "E14"),
    ("part.transform", "position", "translation", "user定", "E14"),
    ("selection.transform", "position", "translation", "user定", "E14"),
]

def command_rename(c):
    if c in COMMANDS: return COMMANDS[c]
    for old, new, tier, ref in PREFIX:
        if c.startswith(old):
            head, tail = new, c[len(old):]
            return head + snake(tail), tier, ref
    mod, _, verb = c.partition(".")
    s = mod + "." + ".".join(snake(x) for x in verb.split(".")) if verb else c
    return (s, "只改大小写", "E38") if s != c else (c, "", "")

def param_rename(c, p, top):
    for cm, old, new, tier, ref in PARAMS:
        if old in ("guid", "name") and not top: continue   # 记录里嵌套的 guid 是那一项自己的 GUID（比如 document.part.add 的 part.guid），不是被操作的 asset
        if old == p and (cm == "*" or cm == c): return new, tier, ref
    s = snake(p)
    return (s, "只改大小写", "C08") if s != p else (p, "", "")

out, cmd = [], None
for line in open(SRC, encoding="utf-8"):
    m = re.match(r"^### (\S+)", line)
    if m:
        cmd = m.group(1); new, tier, ref = command_rename(cmd)
        out.append((cmd, new, "", "", tier, ref)); continue
    m = re.match(r"^( +)- `([A-Za-z_]+)`", line)
    if m and cmd and len(m.group(1)) >= 2:
        p = m.group(2); new, tier, ref = param_rename(cmd, p, len(m.group(1)) == 2)
        out.append((cmd, command_rename(cmd)[0], p, new, tier, ref))

with open(os.path.join(HERE, "param-renames.tsv"), "w", encoding="utf-8") as f:
    f.write("command\tnew_command\tparam\tnew_param\ttier\tref\n")
    for r in out: f.write("\t".join(r) + "\n")
changed = [r for r in out if r[4]]
count = {}
for r in changed: count[r[4]] = count.get(r[4], 0) + 1
print(f"param-renames.tsv: {len(out)} 行，改名的 {len(changed)}：" + "，".join(f"{k} {v}" for k, v in count.items()))
