// test/paint-65-bucket.test.ts —— 绘制工单第 65、84 刀：paint.fill（把一批 face 的 texel 在一个图层上填成一个颜色）和油漆桶的「范围」「停在」。
// created 2026-12-15 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是从「每一格归谁」和文档里算出来的。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { derivedAttributesOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import { faceRegionIn } from "../src/user-space/interaction/face-region.ts";
import type { FaceRange } from "../src/user-space/tools/face-region.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { exportWorkbench, importWorkbench, workbenchClient } from "../src/user-space/workbench/files.ts";
import { NAME_CHANGES, listCarried, open, save } from "../src/backward-compatibility/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { OPTION_GROUPS, optionGroup } from "../src/controller/tool-options.ts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), IMAGE = gid(2), COL = "UVMap", GRAPHICS = softPaintingGraphics();
const RED = [1, 0, 0] as const, BLUE = [0, 0, 1] as const;
type Color = readonly [number, number, number];
type Scene = { d: Document; api: APIRegistry };
const run = (s: Scene, ...calls: ApiCall[]): unknown => s.api.runGesture(calls)[0];
const box = (o: [number, number, number], size: number): ApiCall => ({ name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [size, size, size] } });
/** 根 = 一个 1 米见方的方块（六张面 = 第 0–5 行），已经开始画。type = 先加哪种修改器。 */
function scene(type?: string, manual = false): Scene {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), s = { d, api: new APIRegistry(d, PRODUCT_API_MODULES) };
  run(s, { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } }, box([1, 0, 0], 1));
  if (type) run(s, { name: "modifier.add", args: { asset: ROOT, new_modifier: gid(9), type } });
  run(s, { name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 16, ...(manual ? { method: "manual" } : {}) } }, { name: "paint.set_background", args: { asset: ROOT, visible: false } });   // 背景关掉（绘制工单第 61 刀：新建的画带白色的背景）：这份测试看的是图层的像素，没画的地方要是透明的
  return s;
}
const fill = (faces: readonly number[], color: Color, layer?: number): ApiCall => ({ name: "paint.fill", args: { asset: ROOT, faces: Int32Array.from(faces), color: [color[0], color[1], color[2]], ...(layer !== undefined ? { layer } : {}) } });
const pic = (d: Document) => { const p = (d.reader.blob(IMAGE) as Painting).picture()!; return { width: p.width, height: p.height, rgba: p.rgba.slice() }; };
/** 每个 texel 该是什么颜色：照它归谁（存着的哪张面）算；不归谁、归别的面 = 空白。交回有颜色的有几个。 */
function check(d: Document, want: ReadonlyMap<number, Color>): number {
  const o = texelOwnersOf(d).of(ROOT, COL)!, origin = derivedAttributesOf(d).get(ROOT).origin("final", "face"), p = pic(d);
  let n = 0;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const k = x < o.width && y < o.height ? o.owner[y * o.width + x] : -1, i = 4 * (y * p.width + x), got = [...p.rgba.subarray(i, i + 4)].join();
    const c = k < 0 ? undefined : o.polygonFaces[k].map((f) => want.get(origin ? origin[f] : f)).find((z) => z), w = (c ? [...c.map((v) => v * 255), 255] : [0, 0, 0, 0]).join();
    if (c) n++;
    if (got !== w) { assert(false, `texel ${x},${y}：${got} ≠ ${w}`); return n; }
  }
  return n;
}
const said = (s: Scene): string => s.api.lastComments().map((c) => c.code).join(" ");

describe("绘制工单第 65 刀：paint.fill", () => {
  it("点名的 face 的 texel 全填满、别的一个不动；再填盖掉；一条 = 一步撤销", () => {
    const s = scene(), blank = pic(s.d).rgba;
    const out = run(s, fill([0, 3], RED)) as { texels: number };
    eq(check(s.d, new Map([[0, RED], [3, RED]])), out.texels);
    assert(out.texels >= 2 * 16 * 16, "两张 16 × 16 的面");
    run(s, fill([3], BLUE));
    check(s.d, new Map<number, Color>([[0, RED], [3, BLUE]]));
    s.d.undo(); check(s.d, new Map([[0, RED], [3, RED]]));
    s.d.undo(); eq(pic(s.d).rgba.join(), blank.join());
    s.d.redo(); s.d.redo(); check(s.d, new Map<number, Color>([[0, RED], [3, BLUE]]));
  });
  it("同一步里两种颜色各填各的", () => {
    const s = scene();
    run(s, fill([1], RED), fill([2], BLUE));
    check(s.d, new Map<number, Color>([[1, RED], [2, BLUE]]));
  });
  it("填在点了名的图层：底下那一层填的被上面盖住，藏起上面就露出来", () => {
    const s = scene(), low = paintLayers(s.d.reader, ROOT)![0].id, top = (run(s, { name: "paint.add_layer", args: { asset: ROOT, name: "上" } }) as { layer: number }).layer;
    run(s, fill([0], RED)); run(s, fill([0, 1], BLUE, low));
    check(s.d, new Map<number, Color>([[0, RED], [1, BLUE]]));
    run(s, { name: "paint.set_layer", args: { asset: ROOT, layer: top, visible: false } });
    check(s.d, new Map([[0, BLUE], [1, BLUE]]));
  });
  it("没有 uv 的面先铺再填，画布跟着长大，原来填的不动", () => {
    const s = scene(), more = [6, 7, 8, 9, 10, 11];
    run(s, fill([0], BLUE));
    run(s, box([5, 0, 0], 2));
    run(s, fill(more, RED));
    assert(check(s.d, new Map<number, Color>([[0, BLUE], ...more.map((f): [number, Color] => [f, RED])])) >= 6 * 32 * 32, "六张 32 × 32 的面都填上了");
  });
  it("mirror、细分长出来的面跟着存着的那张一起填", () => {
    for (const type of ["mirror", "subdivision"]) { const s = scene(type); run(s, fill([2], RED)); assert(check(s.d, new Map([[2, RED]])) > 0, type); }
  });
  it("做不了的说一句、不写", () => {
    const s = scene(), before = pic(s.d).rgba.join();
    const tried = (c: ApiCall): string => { run(s, c); return said(s); };
    assert(tried(fill([99], RED)).includes("rowNotFound"), said(s));
    assert(tried(fill([0], [2, 0, 0])).includes("colorNotRight"), said(s));
    assert(tried(fill([0], RED, 12345)).includes("layerNotFound"), said(s));
    eq(pic(s.d).rgba.join(), before);
    const m = scene(undefined, true);
    eq((run(m, fill([0], RED)) as { texels: number }).texels, 0);
    assert(said(m).includes("uvPolicyManual"), said(m));
  });
});

describe("绘制工单第 84 刀：油漆桶的一片是多大、停在哪", () => {
  const region = (d: Document, range: FaceRange, face = 0): string => faceRegionIn(d, FREEFORM.faceRegion, ROOT, face, range)!.join();
  const to = (sharp: boolean, uvSeam: boolean): FaceRange => ({ kind: "connected", stopAt: { sharp, uvSeam } });
  const ALL = "0,1,2,3,4,5";
  /** 存着的面 face 一圈的边，照圈的先后。 */
  const ringOf = (d: Document, face: number): number[] => {
    const corner = d.reader.table(ROOT, "corner")!, next = corner.column("next"), edge = corner.column("edge"), first = Number(d.reader.table(ROOT, "face")!.column("corner")[face]), out: number[] = [];
    let c = first;
    do { out.push(Number(edge[c])); c = Number(next[c]); } while (c !== first);
    return out;
  };
  const mark = (s: Scene, edges: readonly number[], what: string): void => { run(s, { name: "mesh.set_edge_marks", args: { asset: ROOT, edges: [...edges], mark: what, on: true } }); };

  it("棱照修改器算过之后的：没有「按角度平滑」= 整个方块；加上之后 = 点中的那一张", () => {
    eq(region(scene().d, to(true, true)), ALL);
    const s = scene("smooth_by_angle");
    eq(region(s.d, to(true, true)), "0"); eq(region(s.d, to(true, false)), "0");
    eq(region(s.d, to(false, false)), ALL); eq(region(s.d, { kind: "all" }), ALL); eq(region(s.d, { kind: "face" }), "0");
  });
  it("棱和 UV 接缝取并集：碰到任何一种就停", () => {
    const s = scene(), ring = ringOf(s.d, 0);
    mark(s, ring.slice(0, 2), "sharp"); mark(s, ring.slice(2), "uv_seam");
    eq(region(s.d, to(true, true)), "0", "两种合起来围住了");
    eq(region(s.d, to(true, false)), ALL, "只看棱 = 从接缝漏出去");
    eq(region(s.d, to(false, true)), ALL, "只看接缝 = 从棱漏出去");
  });
  it("auxiliary 的边三档都越过：这一张面 = 宿主的一张面", () => {
    const s = scene("smooth_by_angle"), e = ringOf(s.d, 0)[0], other = [1, 2, 3, 4, 5].find((f) => ringOf(s.d, f).includes(e))!, two = `0,${other}`;
    mark(s, [e], "auxiliary");
    eq(region(s.d, { kind: "face" }), two); eq(region(s.d, { kind: "face" }, other), two, "从另一半点也一样");
    eq(region(s.d, to(true, true)), two, "这条边同时是棱也照样越过"); eq(region(s.d, { kind: "all" }), ALL);
  });
  it("颜色和画笔是同一格", () => {
    eq(optionGroup("paint_bucket", "color"), "paint_pen");
    assert(!("color" in OPTION_GROUPS.paint_bucket), "油漆桶自己那一组不另存颜色");
  });
  it("第 65 刀存的文件（delimit_sharp、delimit_uv_seam）读成 stop_at_*", () => {
    const wb = openWorkbench(WORKBENCH_KEYS), client = workbenchClient(WORKBENCH_KEYS);
    wb.config.set("paint_bucket", "stop_at_sharp", false);
    const raw = new Map(save(client, exportWorkbench(wb)).raw as ReadonlyMap<string, Uint8Array>), text = new TextDecoder().decode(raw.get("config.json")!);
    assert(text.includes("stop_at_sharp"), "存进了文件");
    raw.set("config.json", new TextEncoder().encode(text.replaceAll("stop_at_", "delimit_")));
    const r = open(client, { raw }, { names: NAME_CHANGES });
    if (r.kind !== "opened") throw new Error(r.kind);
    eq(listCarried(r.carried).length, 0, "没有不认识的键");
    const back = openWorkbench(WORKBENCH_KEYS);
    importWorkbench(back, r.value as never);
    eq(back.config.get("paint_bucket", "stop_at_sharp"), false); eq(back.config.get("paint_bucket", "stop_at_uv_seam"), true);
  });
});
