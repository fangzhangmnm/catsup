// test/paint-58-kernel-0150.test.ts —— 绘制工单第 58 刀的验收：三维收画画内核 v0.15.0（ORA 4）。
// created 2026-12-15 by Claude Fable 5.2。开发时用的测试（Node，画画内核自带的软件的显卡接口）；对照都是算出来的：
//   · 存出来的画的 stack.xml 写着格式的 major 4。
//   · 往存出来的画的图层栈里塞一个这一版不认识的元素，再开：图层还是原来的两个、合成出来的图逐字节一样、读不了的节点列得出来而且排在两个图层之间；
//     图层照常能换先后；再存一次，那个元素还在文件里。
//   · 没有显卡接口：存得上（合成图是占位），并且说了一句。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { paintLayers, paintUnreadableNodes, readyPaintImage } from "../src/systems/paint/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { unzipSync, zipSync, strFromU8, strToU8 } from "../src/paint/kernel/vendor/fflate/fflate.esm.js";
installDomParserShim();

const ROOT = gid(1), IMAGE = gid(2);
const GRAPHICS = softPaintingGraphics(), graphics = () => GRAPHICS;
const FUTURE = '<weebpaint:future-layer name="from the future"/>';

function scene(): { d: Document; api: APIRegistry } {
  const d = withGeometryReadings(productDocument([], graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 16 } }]);
  api.runGesture([{ name: "paint.add_layer", args: { asset: ROOT, name: "上色" } }]);
  return { d, api };
}
const names = (d: Document): string => paintLayers(d.reader, ROOT)!.map((l) => l.name).join(",");
const oraPathOf = (files: Map<string, Uint8Array>): string => { const p = [...files.keys()].filter((k) => k.endsWith(".ora")); eq(p.length, 1, "包里一张画"); return p[0]; };
const stackXmlOf = (ora: Uint8Array): string => strFromU8(unzipSync(ora)["stack.xml"]);
async function reopen(files: Map<string, Uint8Array>): Promise<Document> {
  const door = await inspectPackage(memoryFiles(files), { build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (bytes: Uint8Array) => new Painting(bytes, scriptPaintingOpts(graphics)) } });
  eq(door.blocking.length + door.droppable.length, 0, "再开：不挡、不问丢不丢");
  const d = withGeometryReadings((await door.open()).document as Document);
  await readyPaintImage(d.reader, IMAGE as Guid);
  return d;
}

describe("绘制工单第 58 刀：三维收画画内核 v0.15.0", () => {
  it("存出来的画是 ORA 4；图层栈里这一版读不了的节点：不当图层、列得出来、图层照常换先后、再存原样写回", async () => {
    const { d } = scene();
    const before = (d.reader.blob(IMAGE) as Painting).picture()!.rgba.slice();
    const files = await savedFiles(d), path = oraPathOf(files), xml = stackXmlOf(files.get(path)!);
    assert(/weebpaint:format="4"/.test(xml), `stack.xml 写着格式的 major 4：${xml.slice(0, 300)}`);
    eq(paintUnreadableNodes(d.reader, ROOT)!.length, 0, "自己存的画里没有读不了的节点");
    // 两个 <layer> 之间塞一个不认识的元素（stack.xml 里上面的在前）
    const first = xml.indexOf("<layer"), second = xml.indexOf("<layer", first + 1);
    assert(first >= 0 && second > first, "stack.xml 里有两个 <layer>");
    const parts = unzipSync(files.get(path)!);
    parts["stack.xml"] = strToU8(xml.slice(0, second) + FUTURE + xml.slice(second));
    const order = ["mimetype", ...Object.keys(parts).filter((k) => k !== "mimetype")];
    files.set(path, zipSync(Object.fromEntries(order.map((k) => [k, [parts[k], { level: k === "mimetype" ? 0 : 6 }]])) as Parameters<typeof zipSync>[0]));

    const d2 = await reopen(files);
    eq(names(d2), names(d), "图层还是原来的两个");
    const u = paintUnreadableNodes(d2.reader, ROOT)!;
    eq(u.length, 1, "读不了的节点一个");
    eq(u[0].group, null); eq(u[0].at, 1, "排在两个图层之间");
    eq(u[0].tag, "weebpaint:future-layer");
    const after = (d2.reader.blob(IMAGE) as Painting).picture()!.rgba;
    eq(after.length, before.length);
    for (let i = 0; i < before.length; i++) if (after[i] !== before[i]) { assert(false, `合成出来的图第 ${i} 个字节不一样`); break; }

    const api2 = new APIRegistry(d2, PRODUCT_API_MODULES), top = paintLayers(d2.reader, ROOT)![1];
    const move: ApiCall = { name: "paint.move_layer", args: { asset: ROOT, layer: top.id, to: 0 } };
    api2.runGesture([move]);
    eq(paintLayers(d2.reader, ROOT)![0].id, top.id, "上面的图层挪到了最底下（越过读不了的节点）");
    eq(paintUnreadableNodes(d2.reader, ROOT)!.length, 1, "读不了的节点还在");
    assert(d2.undo(), "撤得回");
    eq(paintLayers(d2.reader, ROOT)![1].id, top.id);

    const again = await savedFiles(d2);
    assert(stackXmlOf(again.get(oraPathOf(again))!).includes("weebpaint:future-layer"), "再存：不认识的元素还在 stack.xml 里");
  });

  it("没有显卡接口：存得上，说了一句", async () => {
    const said: string[] = [];
    const p = Painting.blank(4, 4, { wroteWith: "test", warn: (m) => said.push(m) });
    const bytes = await p.toBytes();
    assert(bytes.byteLength > 0 && "mergedimage.png" in unzipSync(bytes), "存出来的画里有合成图那一项（占位）");
    assert(said.some((m) => m.includes("transparent placeholder")), `说了一句：${JSON.stringify(said)}`);
  });
});
