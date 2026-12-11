// 刷选（pickArea 的 rule = crossing）：实体显示下刷到面、边上看得见的任何一处就算；X 光下面照面心（输入模块工单第 10 刀）。
// created 2026-12-11 by Claude Opus 5.5。工单 = ai-docs/20261211-workorder-circle-select-faces.md。开发时用的测试（CLAUDE.md 第四节：不是常驻的三样）。
// 世界是手搭的：每张方面是单独一份（一个摆放、单位阵），样子照 SnapTarget 的格子填；相机 = 正交、几乎正对着往下看。
import { describe, it, eq } from "./runner.mjs";
import { pickArea, type AreaHit, type ScreenArea } from "../src/systems/pick/index.ts";
import { ownFaces, type SnapTarget } from "../src/derived-data/snap-target/index.ts";
import type { SnapWorld } from "../src/derived-data/snap-world/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";

type V = [number, number, number];
const VP = { w: 800, h: 800 };

/** 一张四边形面（四个角，世界坐标），边四条。 */
function quad(c: readonly V[]): SnapTarget {
  const ends = new Int32Array([0, 1, 1, 2, 2, 3, 3, 0]), loopStart = new Int32Array([0, 4]), loop = new Int32Array([0, 1, 2, 3]);
  const own = ownFaces(4, ends, loopStart, loop);
  const u = c[1].map((x, i) => x - c[0][i]), v = c[3].map((x, i) => x - c[0][i]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
  const nn = n.map((x) => x / l), d = nn[0] * c[0][0] + nn[1] * c[0][1] + nn[2] * c[0][2];
  return {
    asset: "asset" as SnapTarget["asset"],
    points: { count: 4, position: new Float64Array(c.flat()), row: new Int32Array([0, 1, 2, 3]), ...own.points },
    segments: { count: 4, ends, row: new Int32Array([0, 1, 2, 3]), ...own.segments },
    faces: { count: 1, loopStart, loop, plane: new Float64Array([...nn, d]), planar: new Uint8Array([1]), row: new Int32Array([0]) },
    tris: { count: 2, corners: new Int32Array([0, 1, 2, 0, 2, 3]), face: new Int32Array([0, 0]) },
    coplanarTol: 1e-6,
    motion: { points: null, segments: null, faces: null },
  };
}
/** 水平的方面：中心 (cx, cy)、边长 s、高 z。 */
const flat = (cx: number, cy: number, s: number, z: number): SnapTarget => quad([[cx - s / 2, cy - s / 2, z], [cx + s / 2, cy - s / 2, z], [cx + s / 2, cy + s / 2, z], [cx - s / 2, cy + s / 2, z]]);

function worldOf(shapes: readonly SnapTarget[]): SnapWorld {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  return {
    count: shapes.length,
    instance: (k) => k as never, shape: (k) => shapes[k], tier: () => 0, path: (k) => [`p${k}`],
    matrix: () => new Float64Array(I), matricesInto: (out) => { for (let k = 0; k < shapes.length; k++) out.set(I, 12 * k); },
    locked: () => false, selectLocked: () => false, find: (p) => (p.length === 1 ? Number(p[0].slice(1)) : -1),
    frame: { origin: { x: 0, y: 0, z: 0 }, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } },
  };
}
function camera(): OrbitCamera {
  const c = new OrbitCamera();
  c.target = { x: 0, y: 0, z: 0 }; c.halfH = 8; c.pitch = 1.5; c.yaw = -Math.PI / 2;   // 正交，几乎正对着往下看
  return c;
}
/** 屏幕上以世界点 p 投下去的地方为心、半径 r px 的圆（32 边）。 */
function circleAt(cam: OrbitCamera, p: V, r: number): ScreenArea {
  const q = cam.project({ x: p[0], y: p[1], z: p[2] }, VP)!;
  return { pts: Array.from({ length: 32 }, (_, i) => ({ x: q.x + r * Math.cos((2 * Math.PI * i) / 32), y: q.y + r * Math.sin((2 * Math.PI * i) / 32) })) };
}
const facesOf = (hits: readonly AreaHit[], k: number): readonly number[] => hits.find((h) => h.path[0] === `p${k}`)?.face ?? [];
const edgesOf = (hits: readonly AreaHit[], k: number): readonly number[] => hits.find((h) => h.path[0] === `p${k}`)?.edge ?? [];
const brush = (w: SnapWorld, cam: OrbitCamera, area: ScreenArea, xray = false): AreaHit[] => pickArea(w, null, cam, VP, area, { rule: "crossing", xray });

describe("刷选：刷到看得见的任何一处就算（输入模块工单第 10 刀）", () => {
  it("一张大面，圈只碰到它的一角（没碰到角上的点、离面心很远）= 选上", () => {
    const w = worldOf([flat(0, 0, 10, 0)]), cam = camera();
    const hits = brush(w, cam, circleAt(cam, [3.5, 3.5, 0], 10));
    eq(facesOf(hits, 0).join(), "0", "面选上");
    eq((hits[0]?.point ?? []).length, 0, "点没进圈");
  });
  it("圈只碰到一条边的四分之一处（两头、中点都不在圈里）= 边选上；别的边不选", () => {
    const w = worldOf([flat(0, 0, 10, 0)]), cam = camera();
    const hits = brush(w, cam, circleAt(cam, [-2.5, -5, 0], 10));
    eq(edgesOf(hits, 0).join(), "0", "第 0 条边（y = −5 那条）");
  });
  it("面被另一张面完全挡住，圈刷过挡在前面的那张 = 只选前面的", () => {
    const w = worldOf([flat(0, 0, 2, 0), flat(0, 0, 4, 1)]), cam = camera();
    const hits = brush(w, cam, circleAt(cam, [0, 0, 1], 30));
    eq(facesOf(hits, 0).length, 0, "后面的不选");
    eq(facesOf(hits, 1).join(), "0", "前面的选上");
  });
  it("面心被挡住、边上一块看得见被刷到 = 选上", () => {
    const w = worldOf([flat(0, 0, 10, 0), flat(0, 0, 3, 1)]), cam = camera();
    // 圈盖住挡着的那张的边缘：圈里一半是上面那张、一半是露出来的地面，不含地面的面心
    const hits = brush(w, cam, circleAt(cam, [1.5, 0, 1], 20));
    eq(facesOf(hits, 0).join(), "0", "地面露出来的那一块被刷到");
    eq(facesOf(hits, 1).join(), "0", "上面那张也刷到");
    // 圈整个落在上面那张里面：地面看不见，不选
    const inner = brush(w, cam, circleAt(cam, [0.5, 0.5, 1], 10));
    eq(facesOf(inner, 0).length, 0, "地面被挡住的地方刷到 = 不算");
  });
  it("开 X 光：面照面心——碰到一角不选，面心在圈里（被挡着也）选", () => {
    const w = worldOf([flat(0, 0, 10, 0), flat(0, 0, 3, 1)]), cam = camera();
    eq(facesOf(brush(w, cam, circleAt(cam, [3.5, 3.5, 0], 10), true), 0).length, 0, "一角不算");
    eq(facesOf(brush(w, cam, circleAt(cam, [0, 0, 0], 10), true), 0).join(), "0", "面心在圈里");
  });
  it("kinds 关掉面 = 不交面", () => {
    const w = worldOf([flat(0, 0, 10, 0)]), cam = camera();
    const hits = pickArea(w, null, cam, VP, circleAt(cam, [3.5, 3.5, 0], 10), { rule: "crossing", kinds: { faces: false } });
    eq(facesOf(hits, 0).length, 0);
  });
});
