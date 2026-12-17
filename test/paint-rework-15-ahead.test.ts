// test/paint-rework-15-ahead.test.ts —— 绘制模式里先替第一笔备好（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 15、17 刀）：什么时候说、说的是哪张图多大、「每一格归谁」先算好。
// created 2026-12-16 by Claude Opus 5.5。显卡那一头（备好之后第一笔多少毫秒、画布长大照搬过去）在 experiments/20261216-paint-rework-4-graphics。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { configureStrokeCoverage, paintTargetState, sampleImageColor } from "../src/systems/paint/index.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { openPaintAhead } from "../src/user-space/interaction/periphery/paint-ahead.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { MODE, PAINT_TARGET, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import type { Painting } from "../src/paint-blob/painting.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { apiHandOf } from "./step-hand.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), IMAGE = gid(2), SCENE = gid(3), GRAPHICS = softPaintingGraphics(), J = JSON.stringify;

describe("绘制模式里先替第一笔备好", () => {
  it("进绘制模式说一次；画布换了大小、换了 paint target 再说；不在绘制模式、没有画、手势开着不说", () => {
    const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES), wb = openWorkbench(WORKBENCH_KEYS), said: string[] = [];
    configureStrokeCoverage(d, { open: () => null, prepare: (c) => { said.push(`${c.width}x${c.height}`); } });
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    ]);
    const a = openPaintAhead({ doc: d, wb, scene: SCENE, layerPath: () => [] }), heard = (): string => { a.sync(); a.sync(); const out = J(said); said.length = 0; return out; };
    const size = (): string => { const s = (d.reader.blob(IMAGE) as Painting).size()!; return J([`${s.width}x${s.height}`]); };
    eq(heard(), "[]", "不在绘制模式");
    wb.appState.set(MODE, "paint", SCENE); eq(heard(), "[]", "绘制模式里还没有画");
    api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }]); eq(heard(), size(), "开始画了");
    eq(heard(), "[]", "什么都没变不再说");
    wb.appState.set(MODE, "freeform", SCENE); eq(heard(), "[]", "退出来"); wb.appState.set(MODE, "paint", SCENE); eq(heard(), size(), "再进来");
    apiHandOf(api).beginGesture("长大"); apiHandOf(api).appendCall({ name: "document.asset.edit_blob", args: { asset: IMAGE, edit: { op: "resize", width: 300, height: 310 } } }); eq(heard(), "[]", "手势开着");
    apiHandOf(api).commitGesture(); eq(heard(), J(["300x310"]), "落定了，画布大了");
    wb.view.set(PAINT_TARGET, "nothing", SCENE); eq(heard(), "[]", "这个 target 没有图"); wb.view.set(PAINT_TARGET, "color", SCENE); eq(heard(), J(["300x310"]), "换回来");
    a.close();
  });
  it("「每一格归谁」也先算好：手上没有那一份时进绘制模式算一次，之后头一次碰没有位置的面只补、不再从头算（第 17 刀）", () => {
    const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES), wb = openWorkbench(WORKBENCH_KEYS);
    const box = (x: number) => ({ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [x, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }) as const;
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
      box(0),
    ]);
    api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 32 } }]);
    api.runGesture([box(3)]);   // 旁边六张没有位置的面
    const owners = texelOwnersOf(d) as unknown as { compute(...a: unknown[]): unknown; releaseUnless(keep: () => boolean): void }, compute = owners.compute.bind(owners);
    let fromScratch = 0;
    owners.compute = (...a) => { fromScratch++; return compute(...a); };
    owners.releaseUnless(() => false);   // 和刚重开文件一样：手上没有
    const a = openPaintAhead({ doc: d, wb, scene: SCENE, layerPath: () => [] });
    a.sync(); eq(fromScratch, 0, "不在绘制模式不算");
    wb.appState.set(MODE, "paint", SCENE); a.sync(); a.sync(); eq(fromScratch, 1, "进来算一次");
    const uv = (paintTargetState(d.reader, ROOT, "color") as { uv: string }).uv, placed = (): number => texelOwnersOf(d).of(ROOT, uv)!.blockFaces.filter((b) => b.length > 0).length;
    eq(placed(), 6, "画之前有位置的面");
    api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.from([3.5, 0.5, 1, 0.2, 1]), brush: { color: [1, 0, 0], hardness: 1, accumulate: "max" } } }]);
    eq(placed() > 6, true, "这一笔真的给新的面铺了位置");
    eq(fromScratch, 1, "头一笔碰到没有位置的面：不再从头算");
    api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.from([2, 0.5, 0.5, 4, 1]), brush: { color: [0, 1, 0], hardness: 1, accumulate: "max" } } }]);   // 一颗盖住两个方块
    eq(placed(), 12, "每张面都有位置了");
    owners.releaseUnless(() => false); fromScratch = 0;
    wb.appState.set(MODE, "freeform", SCENE); a.sync(); wb.appState.set(MODE, "paint", SCENE); a.sync();
    eq(fromScratch, 0, "没有一张还没位置的面：不先算（第 22 刀）");
    const o = texelOwnersOf(d).of(ROOT, uv)!; eq(o.owner.constructor, Uint16Array, "装得下 = 16 位"); eq(o.nobody, o.blockFaces.length);
    const img = d.reader.blob(IMAGE) as Painting, pic = img.picture()!, seen = new Set<string>();
    for (let y = 0; y < pic.height; y += 3) for (let x = 0; x < pic.width; x += 3) { const k = 4 * (y * pic.width + x), want = J([...pic.rgba.subarray(k, k + 4)]); seen.add(want); eq(J(sampleImageColor(d.reader, IMAGE, x, y)), want, `吸管 (${x}, ${y})`); }
    assert(seen.size > 1, "吸到过不止一种颜色"); eq(sampleImageColor(d.reader, IMAGE, pic.width, 0), null); eq(sampleImageColor(d.reader, IMAGE, 0, -1), null);
    a.close();
  });
});
