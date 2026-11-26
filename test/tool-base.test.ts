// 大刀第三十八刀：工具的底座的三道常驻检查（施工单 ai-docs/20261121-big-knife-workorder.md「第三十八刀」第 8 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
//   ① 经底座跑 = 同一串命令调用直接跑（随机的指针 / 键，每个手势落定的那一份调用记下来，另一份文档 runGesture 照放，样子逐字一样）；
//      顺带：每一帧问工具的时候，文档的样子 = 按下那一刻的样子（底座先退回记号再问；第四十刀统筹批的规矩）；
//   ② 取消之后一个字不变、历史不多一步（拖到一半 Esc / 指针取消 / 换工具）；
//   ③ 锁着时能选、不能移动旋转缩放（document 的写锁：选区是看法、照写；挪点被拒 = 这一下取消、一个字不变）。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document } from "../lib/document/index.ts";
import type { Call } from "../lib/undo/index.ts";
import { selectedElements } from "../lib/editor-scene/index.ts";
import { FREEFORM_REGISTRATION } from "../src/freeform/commands.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { openSnapCache } from "../src/snap/cache.ts";
import { openToolBase, type PointerInput } from "../src/tools/base.ts";
import { SELECT_TOOL } from "../src/tools/select.ts";
import { MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL } from "../src/tools/transform.ts";
import type { Tool, ToolGesture } from "../src/tools/tool.ts";
import { look as jsonLook } from "./document-walk-kit.ts";

const ROOT = "00000000-0000-4000-8000-000000000001", BOX = "00000000-0000-4000-8000-000000000002", SCENE = "00000000-0000-4000-8000-000000000003";
const PART = "00000000-0000-4000-9000-000000000001";
const VP = { w: 800, h: 600 };

function makeDoc(): Document {
  let n = 0;
  const d = createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM_REGISTRATION], unstamped: STANDARD_UNSTAMPED }, { conventions: {}, writtenBy: "tool-base" });
  d.runGesture([
    { name: "asset.add", args: { guid: BOX, type: "definitions", properties: { name: "box", definition_type: "mesh" } } },
    { name: "asset.add", args: { guid: ROOT, type: "definitions", properties: { name: "root", parts: [{ guid: PART, asset: { ref: BOX } }] } } },
    { name: "asset.add", args: { guid: SCENE, type: "editor_scenes", properties: { root: { ref: ROOT }, view_layer: { active_path: [PART], selected: [], active: null } } } },
  ] as never);
  d.runGesture([{ name: "mesh.addPrimitive", args: { guid: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }] as never);
  return d;
}
function camera(): OrbitCamera {
  const c = new OrbitCamera(); c.projection = "persp"; c.target = { x: 0, y: 0, z: 0 }; c.halfH = Math.tan(c.fovY / 2) * 3; c.yaw = -0.8; c.pitch = 0.5;
  return c;
}
/** 记下每个手势落定的那一份调用（最后一次 frame / typed 交的）。给了 d：每一帧问工具时比一下文档的样子 = 按下那一刻的样子。 */
function recording(tools: readonly Tool[], log: { last: readonly Call[] | null }, d?: Document): Tool[] {
  return tools.map((t) => ({
    id: t.id,
    begin(ctx, at) {
      const at0 = d ? look(d) : "";
      const g = t.begin(ctx, at);
      if (!g) return null;
      const same = (how: string) => { if (d) eq(look(d), at0, `${t.id} ${how}：问工具的时候读到的不是这一下开头的样子`); };
      const w: ToolGesture = { label: g.label, frame: (c, s) => { same("frame"); return (log.last = g.frame(c, s)); } };
      if (g.typed) { const ty = g.typed; (w as { typed?: ToolGesture["typed"] }).typed = (c, x) => { same("typed"); return (log.last = ty(c, x)); }; }
      return w;
    },
  }));
}
/** 文档的样子：JSON（jsonLook）+ 每张表的活行和每一格（挪点、选区都在表里，只比 JSON 看不出来）。 */
function look(d: Document): string {
  const r = d.reader, out: unknown[] = [jsonLook(d)];
  for (const g of [...r.guids()].sort()) for (const k of r.domains(g)) {
    const t = r.table(g, k)!, alive: number[] = [];
    for (let i = 0; i < t.end; i++) if (t.alive(i)) alive.push(i);
    out.push([g, k, t.end, alive, t.columns().map((c) => [c.name, Array.from(t.column(c.name), String)])]);
  }
  return JSON.stringify(out);
}
/** 撤销栈里有几步（撤到头数、再重做回来；锁着时撤销也被拒，先放开锁再数）。 */
const steps = (d: Document, gate: ((w: string) => string | null) | null = null): number => { d.setWriteLock(null); const n = countSteps(d); d.setWriteLock(gate); return n; };
const countSteps = (d: Document): number => { let n = 0; while (d.canUndo()) { d.undo(); n++; } for (let k = 0; k < n; k++) d.redo(); return n; };
const rnd = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
const ALL = [SELECT_TOOL, MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL];

function rig(d: Document, tools: readonly Tool[] = ALL) {
  const cam = camera(), snap = openSnapCache(d, d.placeChanges), base = openToolBase({ doc: d, scene: SCENE, snap, tools });
  const c = cam.project({ x: 0, y: 0, z: 0 }, VP)!, top = cam.project({ x: 0, y: 0, z: 1 }, VP)!;
  let t = 0;
  const P = (kind: PointerInput["kind"], x: number, y: number, mods = { shift: false, ctrl: false, alt: false }, clicks = 1): PointerInput =>
    ({ kind, x, y, pf: cam, vp: VP, device: "mouse", pressure: 0.5, t: (t += 16), mods, clicks });
  const key = (k: string, shift = false) => base.key({ kind: "down", key: k, mods: { shift, ctrl: false, alt: false } });
  return { base, snap, c, top, P, key };
}

describe("工具的底座（第三十八刀）", () => {
  it("① 随机的指针 / 键经底座跑 = 同一串命令调用直接跑", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const A = makeDoc(), B = makeDoc(), log = { last: null as readonly Call[] | null };
      const r = rig(A, recording(ALL, log, A)), R = rnd(seed);
      let committed = 0;
      for (let g = 0; g < 24; g++) {
        r.base.setTool(ALL[Math.floor(R() * ALL.length)].id);
        const x0 = r.c.x + (R() - 0.5) * 120, y0 = (r.c.y + r.top.y) / 2 + (R() - 0.5) * 120;
        const mods = { shift: R() < 0.3, ctrl: false, alt: false };
        log.last = null;
        const before = steps(A);
        r.base.pointer(r.P("down", x0, y0, mods));
        let x = x0, y = y0;
        for (let k = 0; k < 4; k++) {
          x += (R() - 0.5) * 60; y += (R() - 0.5) * 60;
          r.base.pointer(r.P("move", x, y, mods));
          if (R() < 0.2) r.key("xyz"[Math.floor(R() * 3)], R() < 0.3);
        }
        if (R() < 0.2) for (const ch of String(Math.round(R() * 30) / 10)) r.key(ch);
        const end = R();
        if (end < 0.15) r.key("Escape"); else if (end < 0.3) r.key("Enter"); else r.base.pointer(r.P("up", x, y, mods));
        if (r.base.state.gesture) r.base.pointer(r.P("up", x, y, mods));
        if (steps(A) === before + 1) { assert(log.last !== null, `种子 ${seed} 第 ${g} 下：多了一步却没有调用`); B.runGesture(log.last!, { label: "x" }); committed++; }
        else eq(steps(A), before, `种子 ${seed} 第 ${g} 下：步数只能不变或多一步`);
        eq(look(A), look(B), `种子 ${seed} 第 ${g} 下：经底座跑和直接跑不一样`);
      }
      assert(committed > 3, `种子 ${seed}：落定的太少（${committed}），检查等于没查`);
      r.base.close(); r.snap.close();
    }
  });

  it("② 取消之后一个字不变、历史不多一步（Esc / 指针取消 / 换工具）", () => {
    const d = makeDoc(), r = rig(d);
    r.base.setTool("select"); r.base.pointer(r.P("down", r.top.x, r.top.y)); r.base.pointer(r.P("up", r.top.x, r.top.y));   // 顶面的正中（盒子底面中心是原点，原点是一条竖边的投影附近）
    for (const [tool, how] of [["move", "esc"], ["rotate", "cancel"], ["scale", "switch"], ["move", "leave-typed"]] as const) {
      const s0 = steps(d), l0 = look(d);
      r.base.setTool(tool);
      r.base.pointer(r.P("down", r.top.x, r.top.y));
      r.base.pointer(r.P("move", r.top.x + 40, r.top.y + 30));
      r.key("x");
      assert(r.base.state.gesture !== null && d.gestureOpen, `${tool}：手势应该开着`);
      assert(look(d) !== l0, `${tool}：拖到一半应该已经在预演（不然取消等于没测）`);
      if (how === "esc") r.key("Escape");
      else if (how === "cancel") r.base.pointer(r.P("cancel", 0, 0));
      else if (how === "switch") r.base.setTool("select");
      else { r.key("2"); r.key("Escape"); }
      eq(d.gestureOpen, false, `${tool} ${how}：手势关了`);
      eq(look(d), l0, `${tool} ${how}：一个字不变`);
      eq(steps(d), s0, `${tool} ${how}：历史不多一步`);
      eq(r.base.state.gesture, null, `${tool} ${how}：底座的状态里没有手势`);
      eq(r.base.state.locks.axis, null, `${tool} ${how}：锁跟着手势丢`);
    }
  });

  it("③ 锁着时能选、不能移动旋转缩放", () => {
    const d = makeDoc(), r = rig(d);
    const gate = () => "作品锁着";
    d.setWriteLock(gate);
    const mid = { x: r.top.x, y: r.top.y };   // 顶面的正中
    const s0 = steps(d, gate);
    r.base.setTool("select"); r.base.pointer(r.P("down", mid.x, mid.y)); r.base.pointer(r.P("up", mid.x, mid.y));
    eq(steps(d, gate), s0 + 1, "锁着也选得上（一步）");
    eq(selectedElements(d.reader, BOX, "face").length, 1, "选中一张面");
    for (const tool of ["move", "rotate", "scale"]) {
      const l0 = look(d), s1 = steps(d, gate);
      r.base.setTool(tool);
      r.base.pointer(r.P("down", mid.x, mid.y)); r.base.pointer(r.P("move", mid.x + 50, mid.y - 40)); r.base.pointer(r.P("up", mid.x + 50, mid.y - 40));
      eq(look(d), l0, `${tool}：锁着时一个字不变`);
      eq(steps(d, gate), s1, `${tool}：锁着时历史不多一步`);
      eq(d.gestureOpen, false, `${tool}：手势没留着`);
      assert(/没做成/.test(r.base.state.hint), `${tool}：提示行说为什么（现在：${r.base.state.hint}）`);
    }
  });
});
