# scripts/blender-export-polys.py —— created 2026-12-14 by Claude Opus 5.5（照 11-12 那份 blender-export-rest-pose.py 改：glb 会把多边形拆成三角形，这里导 JSON，多边形原样）。配 scripts/pack-test-model.mts 用。
# 后台 Blender 里跑：骨架原样（rest pose）、形状键归零，把一个物体求值后的网格按多边形原样写成 JSON（点、多边形、每个角的 UV、硬边、材质的图）。不存盘、不改原件。
# 用法：blender.exe -b --disable-autoexec <原件.blend> --python <本脚本> -- <输出.json> <物体名>
import bpy, sys, json, os
argv = sys.argv[sys.argv.index("--") + 1:]
out, name = argv[0], argv[1]
for a in bpy.data.objects:
    if a.type != "ARMATURE": continue
    a.data.pose_position = "REST"
    ad = a.animation_data
    if ad:
        ad.action = None
        for t in ad.nla_tracks: t.mute = True
o = bpy.data.objects[name]
mods = [(m.type, m.show_viewport) for m in o.modifiers]
for m in o.modifiers:
    if not m.show_viewport: m.show_render = False
keys = o.data.shape_keys
if keys:
    for kb in keys.key_blocks[1:]: kb.value = 0.0
    if keys.animation_data: keys.animation_data.action = None
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
mw = o.matrix_world
pts = [list(mw @ v.co) for v in me.vertices]
polys = [list(p.vertices) for p in me.polygons]
uvl = me.uv_layers.active
uvs = [[list(uvl.data[li].uv) for li in p.loop_indices] for p in me.polygons] if uvl else None
sharp = []
attr = me.attributes.get("sharp_edge")
if attr: sharp = [list(me.edges[i].vertices) for i, d in enumerate(attr.data) if d.value]
smooth = [p.use_smooth for p in me.polygons]
images = []
for mat in me.materials:
    if not mat or not mat.use_nodes: continue
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            img = n.image
            p = os.path.join(os.path.dirname(out), "texture-" + str(len(images)) + ".png")
            img2 = img.copy(); img2.filepath_raw = p; img2.file_format = "PNG"; img2.save()
            images.append({"material": mat.name, "image": img.name, "size": list(img.size), "png": os.path.basename(p), "interp": n.interpolation})
json.dump({"object": name, "modifiers": mods, "uv_layers": [u.name for u in me.uv_layers], "points": pts, "polys": polys, "uvs": uvs, "sharp_edges": sharp, "smooth": smooth, "images": images}, open(out, "w"))
print("EXP:", name, len(pts), "points", len(polys), "polys", "sides", sorted(set(len(p) for p in polys)), "images", images, "mods", mods)
