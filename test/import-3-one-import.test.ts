// test/import-3-one-import.test.ts —— 导入工单第一期第 3 刀的验收：「一次导入」（src/user-space/interaction/image-import-step.ts）经弹窗、马后炮走一遍。
// created 2026-12-18 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 弹窗开着 = 文档里多一个 mesh 孩子、一张平面、手动的 UV、一张图，图层的像素 = 导入模块照配方算的那一张（逐字节）；从 +z 看左上角是图的左上。
//   · 改一格（最长边）= 重跑：图跟着变小；取消 = 文档回到导入之前，原图放掉。
//   · 确定 = 一步；交给马后炮之后改值 = 换掉那一步、历史条数不变；马后炮收起 = 原图放掉，再改 = 没改成。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import type { AssetDoc } from "../src/document-model/asset-workpiece/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { commandsThroughApi } from "../src/systems/api/through.ts";
import { paintLayers } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { partsOf } from "../src/document-model/expansion/index.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { openFromBitmap, develop, type ImageImport } from "../src/image-import/index.ts";
import { imageImportStep } from "../src/user-space/interaction/image-import-step.ts";
import { openDialogModule } from "../src/user-space/interaction/dialog.ts";
import { openLastStepEdit } from "../src/user-space/interaction/last-step-edit.ts";
installDomParserShim();

const ROOT = gid(1);
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
function scene() {
  const d: Document = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([{ name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } }]);
  return { d, api, doc: commandsThroughApi(d, api) };
}
/** 一张 w × h 的图（颜色各不一样、不透明）。 */
function source(w: number, h: number) {
  const data = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < w * h; i++) data.set([(i * 37 + 5) & 255, (i * 11 + 90) & 255, (i * 53) & 255, 255], 4 * i);
  return { width: w, height: h, data };
}
/** 记一下 close 了没有的一次导入。 */
function watched(w: number, h: number): { imp: ImageImport; closed: () => boolean } {
  const imp = openFromBitmap(source(w, h), "猫.png");
  let closed = false;
  return { imp: { ...imp, close() { closed = true; imp.close(); } }, closed: () => closed };
}
let n = 0;
const mint = (): string => gid(1000 + ++n);
/** 根下面那一个孩子摆的定义。 */
function child(d: Document): string | null {
  const L = partsOf(d.reader, ROOT);
  if (L === "unreadable" || L.length === 0) return null;
  return L[0]!.asset.ref;
}
function picture(d: Document, asset: string) {
  const rows = (d.reader.find(asset, []) as AssetDoc)["image_mapping"] as { items: { color: { image: { own: string } } } };
  const p = (d.reader.blob(rows.items.color.image.own) as Painting).picture();
  if (!p) throw new Error("no picture");
  return p;
}

describe("导入工单第一期第 3 刀：一次导入", () => {
  it("弹窗开着：一张平面、手动 UV、图层的像素逐字节是照配方算的那一张；改一格重跑；取消 = 像没导入过、原图放掉", () => {
    const s = scene(), dialog = openDialogModule(s.doc), w = watched(40, 20);
    const src = source(40, 20), edit = imageImportStep({ imp: w.imp, owner: ROOT, mint });
    eq(dialog.open(edit), null, "开得了");
    const a = child(s.d);
    assert(a !== null, "多了一个孩子");
    const p = picture(s.d, a!);
    eq([p.width, p.height].join("×"), "40×20", "图和源图一样大（不到上限）");
    const want = develop(src, { source: { name: "猫.png", width: 40, height: 20 }, output: { longest_edge: null, sampling: "area" } }).image.data;
    let bad = -1;
    for (let i = 0; i < want.length; i++) if (p.rgba[i] !== want[i]) { bad = i; break; }
    eq(bad, -1, "像素逐字节");
    const t = attributeTablesOf(s.d.reader, a!);
    assert(t.columns("corner").some((c) => c.name === "UVMap"), "有 UVMap 这一列");
    const uvs = t.column("corner", "UVMap"), pts = t.column("point", "position"), corner = t.column("corner", "point");
    for (let c = 0; c < 4; c++) {   // 从 +z 看：u 跟着 x 往右，v 往下 = y 往下
      const k = corner[c]!, x = pts[3 * k]!, y = pts[3 * k + 1]!;
      eq(uvs[2 * c], x < 0 ? 0 : 40, `角 ${c} 的 u`);
      eq(uvs[2 * c + 1], y > 0 ? 0 : 20, `角 ${c} 的 v`);
    }
    dialog.change("longest_edge", 10);
    const q = picture(s.d, child(s.d)!);
    eq([q.width, q.height].join("×"), "10×5", "改了最长边，图跟着变");
    eq(dialog.cancel(), "导入图片：取消了");
    eq(child(s.d), null, "取消 = 孩子没了");
    assert(w.closed(), "取消 = 原图放掉");
  });

  it("确定 = 一步；马后炮改值换掉那一步；马后炮收起 = 原图放掉", () => {
    const s = scene(), dialog = openDialogModule(s.doc), last = openLastStepEdit(s.doc), w = watched(30, 60);
    const edit = imageImportStep({ imp: w.imp, owner: ROOT, mint });
    const before = s.api.topHistoryStep();
    dialog.open(edit, () => last.offer(s.api.topHistoryStep(), edit));
    const r = dialog.confirm();
    assert(r.closed, "关了");
    assert(s.api.topHistoryStep() !== before, "落定了一步");
    assert(!w.closed(), "交给马后炮之后原图还在");
    assert(last.now() !== null, "马后炮出来了");
    const top = s.api.topHistoryStep();
    eq(last.change("longest_edge", 6), "", "马后炮改值");
    eq([picture(s.d, child(s.d)!).width, picture(s.d, child(s.d)!).height].join("×"), "3×6", "竖的图：高是最长边");
    assert(s.api.topHistoryStep() !== top, "换掉了那一步");
    last.dismiss();
    assert(w.closed(), "马后炮收起 = 原图放掉");
  });

  it("撤销之后马后炮收起也放", () => {
    const s = scene(), dialog = openDialogModule(s.doc), last = openLastStepEdit(s.doc), w = watched(8, 8);
    const edit = imageImportStep({ imp: w.imp, owner: ROOT, mint });
    dialog.open(edit, () => last.offer(s.api.topHistoryStep(), edit));
    dialog.confirm();
    s.api.undo();
    assert(last.check(), "撤销 = 马后炮收起");
    assert(w.closed(), "收起 = 原图放掉");
    eq(child(s.d), null, "撤销 = 孩子没了");
  });
});
