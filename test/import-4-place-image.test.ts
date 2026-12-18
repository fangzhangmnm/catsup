// test/import-4-place-image.test.ts —— 导入工单第一期第 4 刀的验收：摆平面（「一次导入」的 place 和马后炮的几格）、原点的规则。
// created 2026-12-18 by Claude Opus 5.5。开发时用的测试；对照都是算出来的（宽、高、原点照规则推出来的四个角），不抄期望的几何。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { AssetDoc } from "../src/document-model/asset-workpiece/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { commandsThroughApi } from "../src/systems/api/through.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { partsOf } from "../src/document-model/expansion/index.ts";
import { TRANSFORM, parseTransform, placementValue } from "../src/document-model/expansion/placement.ts";
import { SELECT_LOCKED, selectLockedOf } from "../src/document-model/expansion/flags.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { openFromBitmap, type ImageImport } from "../src/image-import/index.ts";
import { imageImportStep } from "../src/user-space/interaction/image-import-step.ts";
import { openLastStepEdit } from "../src/user-space/interaction/last-step-edit.ts";
import { originBy } from "../src/user-space/tools/origin-rule.ts";
import { POINT_POSITION_UNIT } from "../src/utilities/units/index.ts";
/** 点的那一列一个数多少米（单位写成「1e-6 m」）。 */
const PER_UNIT = Number(POINT_POSITION_UNIT.split(" ")[0]);
installDomParserShim();

const ROOT = gid(1);
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
function scene() {
  const d: Document = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } }]);
  return { d, api, doc: commandsThroughApi(d, api) };
}
function imp(w: number, h: number): { imp: ImageImport; closed: () => boolean } {
  const data = new Uint8ClampedArray(4 * w * h).fill(200);
  const i = openFromBitmap({ width: w, height: h, data }, "图.png");
  let closed = false;
  return { imp: { ...i, close() { closed = true; i.close(); } }, closed: () => closed };
}
let n = 0;
const mint = (): string => gid(2000 + ++n);
/** 根下面那一个孩子：摆在哪（位置）、它的定义里的点（这一层的坐标 = 位置 + 定义的坐标）、角上的 UV、锁没锁选择。 */
function placed(d: Document) {
  const L = partsOf(d.reader, ROOT);
  if (L === "unreadable" || !L.length) return null;
  const it = L[0]!, asset = it.asset.ref, own = (d.reader.find(asset, []) as AssetDoc)[TRANSFORM];
  const block = placementValue(it.override, own), t = block === undefined ? {} : parseTransform(block)!, at = t.position ?? [0, 0, 0];
  const tb = attributeTablesOf(d.reader, asset), P = tb.column("point", "position"), C = tb.column("corner", "point"), uv = tb.column("corner", "UVMap");
  const corners = [0, 1, 2, 3].map((c) => { const k = C[c]!; return { p: [0, 1, 2].map((j) => at[j]! + P[3 * k + j]! * PER_UNIT), uv: [uv[2 * c]!, uv[2 * c + 1]!] }; });
  return { at, corners, selectLocked: selectLockedOf(it.override?.[SELECT_LOCKED]) };
}
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;   // 点存成整数微米
const box = (ps: readonly (readonly number[])[]) => [0, 1, 2].map((k) => [Math.min(...ps.map((p) => p[k]!)), Math.max(...ps.map((p) => p[k]!))]);
/** uv (0,0) = 图的左上角在哪。 */
const topLeft = (cs: NonNullable<ReturnType<typeof placed>>["corners"]) => cs.find((c) => c.uv[0] === 0 && c.uv[1] === 0)!.p;

describe("导入工单第一期第 4 刀：原点的规则", () => {
  it("水平、竖直两格互不相干；照原来的 = 来源坐标的 0", () => {
    const pts = [[1, 2, 3], [5, 6, 9]];
    eq(originBy(pts, 2, "keep", "keep").join(","), "0,0,0");
    eq(originBy(pts, 2, "center", "keep").join(","), "3,4,0");
    eq(originBy(pts, 2, "keep", "bottom").join(","), "0,0,3");
    eq(originBy(pts, 2, "center", "middle").join(","), "3,4,6");
    eq(originBy([], 2, "center", "bottom").join(","), "0,0,0", "没有点 = 照原来的");
  });
});

describe("导入工单第一期第 4 刀：摆平面", () => {
  it("平放、缺省居中：原点落在 at，宽 = 给的宽，高照长宽比；图从 +z 看是正的；texel 对像素", () => {
    const s = scene(), w = imp(40, 20), step = imageImportStep({ imp: w.imp, owner: ROOT, mint });
    s.api.runGesture(step.place({ at: [2, 3, 0], facing: "-y" }, 4));
    const r = placed(s.d)!;
    eq(r.at.join(","), "2,3,0", "部件摆在 at");
    const b = box(r.corners.map((c) => c.p));
    assert(near(b[0]![0]!, 0) && near(b[0]![1]!, 4) && near(b[1]![0]!, 2) && near(b[1]![1]!, 4) && near(b[2]![0]!, 0) && near(b[2]![1]!, 0), `四个角 = 以 (2,3) 为中、4 × 2 平放：${JSON.stringify(b)}`);
    const tl = topLeft(r.corners);
    assert(near(tl[0]!, 0) && near(tl[1]!, 4), "图的左上 = -x +y 那一角");
    eq(step.values.height, 2, "高照长宽比");
    assert(!r.selectLocked, "缺省不当参考");
  });

  it("马后炮：改成立着 = 原点跟着换成「居中、底」；平面朝 facing、底落在 at；宽高锁比例；当参考用 = 锁定选择", () => {
    const s = scene(), last = openLastStepEdit(s.doc), w = imp(30, 10), step = imageImportStep({ imp: w.imp, owner: ROOT, mint });
    s.api.runGesture(step.place({ at: [1, 1, 0], facing: "-y" }, 3));
    last.offer(s.api.topHistoryStep(), step);
    eq(last.change("orientation", "upright"), "", "改成立着");
    eq(last.now()!.values.origin_v, "bottom", "原点竖直跟着换成底");
    let r = placed(s.d)!, b = box(r.corners.map((c) => c.p));
    assert(near(b[1]![0]!, 1) && near(b[1]![1]!, 1), "立在 y = 1 的面上（朝 -y）");
    assert(near(b[2]![0]!, 0) && near(b[2]![1]!, 1), `底落在 at、高 1：${JSON.stringify(b)}`);
    assert(near(b[0]![0]!, -0.5) && near(b[0]![1]!, 2.5), "横向居中");
    let tl = topLeft(r.corners);
    assert(near(tl[0]!, -0.5) && near(tl[2]!, 1), "从 -y 看图是正的：左上 = -x、上");
    eq(last.change("height", 2), "", "改高");
    eq(last.now()!.values.width, 6, "宽跟着长宽比");
    r = placed(s.d)!; b = box(r.corners.map((c) => c.p));
    assert(near(b[0]![1]! - b[0]![0]!, 6) && near(b[2]![1]!, 2), "平面跟着变大");
    eq(last.change("origin_h", "keep"), "", "水平照原来的 = 图的左上角");
    r = placed(s.d)!; tl = topLeft(r.corners);
    assert(near(tl[0]!, 1), "左上角的横向落在 at");
    eq(last.change("reference", true), "", "当参考用");
    assert(placed(s.d)!.selectLocked, "锁定选择开着");
    const steps = s.api.topHistoryStep();
    assert(steps !== null, "一直只有那一步被换掉");
    last.dismiss();
    assert(w.closed(), "马后炮收起 = 原图放掉");
  });
});
