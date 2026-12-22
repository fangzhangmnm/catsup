// GPT-6（小版本、变体未知）· Codex · 2026-12-22
// 第 24 刀。参数为 bfb0afb98 导出的源码根目录。只调老程序的取点、画线、移动和锁，不执行写命令。
// 构造最小编辑环境，绕过 DOM、设备、场景遍历、选区和预演。每行彼此独立，避免上一帧吸附干扰。
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const fromOld = name => import(pathToFileURL(resolve(process.argv[2], "src", name + ".ts")).href);
const { Kernel } = await fromOld("kernel/kernel");
const { OrbitCamera } = await fromOld("editor/camera");
const { Editor } = await fromOld("editor/editor");
const { NO_HAND } = await fromOld("editor/pick");
const { LineTool } = await fromOld("editor/tools/draw");
const { MoveTool } = await fromOld("editor/tools/move");
const { AxisKeys } = await fromOld("editor/axis-keys");

const p = (x, y, z = 0) => ({ x, y, z });
const axes = { origin: p(0, 0), x: p(1, 0), y: p(0, 1), z: p(0, 0, 1) };
const e = { a: p(10, 10), b: p(14, 13) }, v = { a: p(16, 15), b: p(16, 17) };
const A = p(9.5, 12.75), H = p(11, 10.75);
const k = new Kernel();
k.addEdges([[e.a, e.b], [v.a, v.b]]);
const cam = Object.assign(new OrbitCamera(), { target: p(13, 13), halfH: 4, pitch: Math.PI / 2, yaw: -Math.PI / 2 });
const vp = { w: 1000, h: 800 }, at = q => cam.angularPx(q, vp);
const close = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, JSON.stringify({ a, b }));
function setup(edges, keys = []) {
  const axisKeys = new AxisKeys({
    gestureActive: () => true, wants: () => 1, axes: () => axes, buttonLocked: () => false,
    edgeUnder: () => ({ dir: p(4, 3), ref: "e" }), faceUnder: () => ({ n: axes.z, ref: "ground" }),
  });
  for (const key of keys) assert.ok(axisKeys.press(key.at(-1), key.startsWith("+")).ok);
  const ed = Object.assign(Object.create(Editor.prototype), {
    charged: new Map(), chargedEdges: new Map(), axisKeys, mods: { shift: false },
    liveWorld: () => k, frame: () => cam, fvp: () => vp, contextFrame: () => axes,
    axisConstraintNow: () => axisKeys.now() ?? { kind: "free" },
    freshHand: () => NO_HAND, intentOn: () => false, snapPx: () => 8, poolOrigins: () => [],
  });
  Object.defineProperty(ed, "grid", { value: { on: false, snap: 1 } });
  for (const edge of edges) ed.chargeEdge(edge);
  return ed.makeToolCtx();
}
function sample(mode, q, a, edges, keys) {
  const ctx = setup(edges, keys);
  const tool = mode === "move" ? new MoveTool() : new LineTool();
  if (mode === "hover") tool.hover(ctx, at(q));
  else if (mode === "first") tool.down(ctx, at(q));
  else {
    // 只模拟已取起点、已充能的子步。移动不真的搬东西，给一个非空标志让 track 运行。
    if (mode === "move") { tool.vids = [-1]; ctx.setAnchor(a); }
    else tool.down(ctx, at(a));
    close(ctx.anchor(), a);
    tool.track(ctx, at(q));
  }
  return ctx.currentSnap();
}
function check(name, mode, q, kind, expected, a = A, edges = [e], keys = []) {
  const sn = sample(mode, q, a, edges, keys);
  console.log(name, mode, keys, sn.kind, sn.p);
  assert.equal(sn.kind, kind);
  close(sn.p, expected);
}
const beyond = p(15.188, 13.916), onLine = p(15.2, 13.9);
const gap = p(16.02, 14.52), corner = p(16, 14.5);
const off = p(11.088, 13.966), along = p(11.1, 13.95);
const near = p(11.04, 10.78), out = p(11.616, 9.962);
for (const mode of ["hover", "first", "line", "move"]) {
  const direct = mode === "hover" || mode === "move";
  check("一边延长", mode, beyond, direct ? "on-extension" : null, direct ? onLine : beyond);
  check("两边补角", mode, gap, direct ? "intersection" : null, direct ? corner : gap, A, [e, v]);
}
check("自动平行", "line", off, null, off);
check("手动平行", "line", off, "axis-dir", along, A, [], ["t"]);
check("自动垂足", "line", near, "on-edge", near);
check("手动投影到垂足", "line", near, "tool", H, A, [], ["+t"]);
check("从边往外自动垂直", "line", out, null, out, H);
check("手动在地面垂直", "line", out, "axis-dir", p(11.6, 9.95), H, [], ["+n", "+t"]);
