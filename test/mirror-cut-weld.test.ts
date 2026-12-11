// test/mirror-cut-weld.test.ts —— 对称的切开和夹住，从 API 这一层走（照产品的登记：自由建模挪点时照修改器交的坐标面夹住）。
// created 2026-12-08 by Claude Fable 5.2（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第五节）。开发时用的；核的是算出来的。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import type { Call } from "../src/document-model/undo/index.ts";

const G = "00000000-0000-4000-8000-0000000000a1", MOD = "00000000-0000-4000-8000-0000000000b1";
function fresh(center: readonly [number, number, number] = [0, 0, 0]) {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture([...emptyMeshCalls(G), { name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [...center], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }] as Call[]);
  const P = () => { const t = doc.reader.table(G, "point")!, c = t.column("position"), out: { row: number; x: number; y: number; z: number }[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push({ row: r, x: c[3 * r] / 1e6, y: c[3 * r + 1] / 1e6, z: c[3 * r + 2] / 1e6 }); return out; };
  const count = (d: string) => { const t = doc.reader.table(G, d)!; let n = 0; for (let r = 0; r < t.end; r++) if (t.alive(r)) n++; return n; };
  const shown = (d: string) => { const a = derivedAttributesOf(doc).get(G); if (typeof a === "string") throw new Error(a); let n = 0; for (let r = 0; r < a.final.rows(d); r++) if (a.final.alive(d, r)) n++; return n; };
  return { doc, api, P, count, shown };
}

describe("对称：切开和夹住", () => {
  it("加对称 = 存着的切开、清掉不留的那一半，再加修改器；是一步，撤销回到整个方块", () => {
    const { api, P, count, shown } = fresh();
    eq(count("face"), 6, "开头整个方块");
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    eq(count("face"), 5, "存着的：半个方块五张面（切口开着）"); eq(count("point"), 8, "八个点");
    assert(P().every((p) => p.x >= 0), "存着的都在正的一侧"); eq(P().filter((p) => p.x === 0).length, 4, "四个点恰好在镜像面上");
    eq(shown("face"), 10, "算出来的：两半一共十张面"); eq(shown("point"), 12, "镜像面上的四个点两半共用：8 + 4");
    const said = api.lastComments().map((c) => c.code);
    assert(said.includes("bisected"), `说了切开：${said.join()}`);
    api.undo();
    eq(count("face"), 6, "撤销一次回到整个方块"); eq(shown("face"), 6, "修改器也没了");
  });
  it("留负的那一半", () => {
    const { api, P } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "negative") as unknown as Call[]);
    assert(P().every((p) => p.x <= 0), "存着的都在负的一侧");
  });
  it("挪点：镜像面上的点留在面上；拖过镜像面的点停在面上、和另一半共用", () => {
    const { api, P, shown } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    const seam = P().filter((p) => p.x === 0).map((p) => p.row), outer = P().filter((p) => p.x > 0).map((p) => p.row);
    // 镜像面上的点往外拖：x 不动，y、z 照动
    api.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: seam, matrix: [1, 0, 0, 0.5, 0, 1, 0, 0.25, 0, 0, 1, 0] } }] as Call[]);
    assert(seam.every((r) => P().find((p) => p.row === r)!.x === 0), "镜像面上的点还恰好在面上");
    eq(Math.round(Math.min(...seam.map((r) => P().find((p) => p.row === r)!.y)) * 1e6), -750000, "沿着面照常滑了 0.25");
    assert(api.lastComments().some((c) => c.code === "pointsClipped"), "说了有点被夹住");
    // 外面的点拖过镜像面：停在面上
    eq(shown("point"), 12, "拖之前 12 个点");
    api.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [outer[0]], matrix: [1, 0, 0, -3, 0, 1, 0, 0, 0, 0, 1, 0] } }] as Call[]);
    eq(P().find((p) => p.row === outer[0])!.x, 0, "恰好是 0");
    eq(shown("point"), 11, "到了面上的点两半共用：少照一份");
    // 照着面上去的（吸到面上的点时坐标来回换算剩下的 1e-17）：写成恰好是 0；从一米外挪到离面一微米的不算
    api.runGesture([{ name: "mesh.move_points", args: { asset: G, points: [outer[2]], new_positions: [1e-17, 0.3, 0.3] } }] as Call[]);
    eq(P().find((p) => p.row === outer[2])!.x, 0, "舍入误差那么点 = 恰好是 0");
    api.runGesture([{ name: "mesh.move_points", args: { asset: G, points: [outer[3]], new_positions: [1e-6, 0.3, -0.3] } }] as Call[]);
    assert(P().find((p) => p.row === outer[3])!.x > 0, "离面一微米的照样不在面上");
    // 没过面的挪动不受影响
    api.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [outer[1]], matrix: [1, 0, 0, -0.5, 0, 1, 0, 0, 0, 0, 1, 0] } }] as Call[]);
    eq(P().find((p) => p.row === outer[1])!.x, 0.5, "照常挪");
  });
  it("修改器关着 = 不夹；整份几何换坐标架（mesh.transform_all）不夹", () => {
    const { api, P } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture([{ name: "mesh.transform_all", args: { asset: G, transform: { translation: [-5, 0, 0] } } }] as Call[]);
    assert(P().every((p) => p.x < 0), "整份挪过去了");
    api.runGesture([{ name: "mesh.transform_all", args: { asset: G, transform: { translation: [5, 0, 0] } } }] as Call[]);
    api.runGesture([{ name: "modifier.set", args: { asset: G, modifier: MOD, enabled: false } }] as Call[]);
    const outer = P().filter((p) => p.x > 0).map((p) => p.row);
    api.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [outer[0]], matrix: [1, 0, 0, -3, 0, 1, 0, 0, 0, 0, 1, 0] } }] as Call[]);
    eq(P().find((p) => p.row === outer[0])!.x, -2, "关着的时候照常穿过去");
  });
  it("沿着中线挤出顶面：镜像面上不长夹层面，新点恰好在面上", () => {
    const { doc, api, P, count } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    const t = doc.reader.table(G, "face")!, top: number[] = [];
    // 顶面：一圈点 z 都是 1
    const ring = (f: number): number[] => { const cn = doc.reader.table(G, "corner")!, first = t.column("corner")[f], out: number[] = []; for (let c = first; ; ) { out.push(cn.column("point")[c]); c = cn.column("next")[c]; if (c === first) break; } return out; };
    const zTop = Math.max(...P().map((p) => p.z));
    for (let f = 0; f < t.end; f++) if (t.alive(f) && ring(f).every((p) => P().find((q) => q.row === p)!.z === zTop)) top.push(f);
    eq(top.length, 1, "半个方块一张顶面");
    api.runGesture([{ name: "mesh.extrude_region", args: { asset: G, faces: top, offset: [1e-17, 0, 1] } }] as Call[]);
    eq(count("face"), 5 + 3, "多三张侧面（镜像面上那一条边不长侧面），顶面换成新的");
    const up = P().filter((p) => p.z === zTop + 1);
    eq(up.length, 4, "四个新点"); eq(up.filter((p) => p.x === 0).length, 2, "中线上的两个新点恰好在面上（挤出的量带着 1e-17 的误差也一样）");
    const faces: number[][] = []; for (let f = 0; f < t.end; f++) if (t.alive(f)) faces.push(ring(f));
    assert(!faces.some((r) => r.every((p) => P().find((q) => q.row === p)!.x === 0)), "没有躺在镜像面上的面");
  });
});
