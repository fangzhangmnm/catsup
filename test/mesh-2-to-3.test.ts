// test/mesh-2-to-3.test.ts —— 「读旧 major」的头一条：几何类型 mesh 2 → 3（src/backward-compatibility/mesh/from-2.ts；列的默认值工单第 3 刀）。
// created 2026-12-17 by Claude Opus 5.5。对照都是算出来的：冻住的样本（怎么做的 = ./mesh-2-sample-kit.ts）转过来，和同一份配方在现在的程序上再做的一份逐列比。
// 「问一次、不同意就不打开」从 app 壳走的那一条在 test/document-lifecycle.test.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { APIRegistry, type ApiCall } from "../src/systems/api/registry.ts";
import { documentBuild, inspectPackage, packageSource } from "../src/systems/document-lifecycle/document-file.ts";
import { OLD_MAJOR_READERS, Unreadable, formatVersion } from "../src/backward-compatibility/index.ts";
import { readSafetensors, writeSafetensors, type Tensor } from "../src/utilities/binary-layout/index.ts";
import { PRODUCT_API_MODULES, productDocumentOptions, scriptPaintingOpts } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { readyPaintImage } from "../src/systems/paint/index.ts";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { savedFiles } from "./document-file-kit.ts";
import { SAMPLE_IMAGE, SAMPLE_ROOT, SAMPLE_UV, sampleDocument } from "./mesh-2-sample-kit.ts";

const { readFile } = (await import("node:fs/promises" as string)) as { readFile(p: URL): Promise<Uint8Array> };
const SAMPLE = new Uint8Array(await readFile(new URL("./fixtures/catsup-file/mesh-2-painted.catsup", import.meta.url)));
const GEOMETRY = `workpiece/definitions/${SAMPLE_ROOT}/geometry.safetensors`;
const G = softPaintingGraphics(), graphics = () => G, J = JSON.stringify;
const options = () => ({ build: documentBuild(productDocumentOptions([], graphics)), blobs: { ora: (b: Uint8Array) => new Painting(b, scriptPaintingOpts(graphics)) } });
const source = () => packageSource(SAMPLE, nodeZipCodec);

/** 一份文档的几何：表.列 → 声明和数（NaN 写成字）。 */
function columns(d: Document): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of [...d.reader.domains(SAMPLE_ROOT)].sort()) {
    const t = d.reader.table(SAMPLE_ROOT, k)!;
    for (const spec of t.columns()) out[`${k}.${spec.name}`] = `${J(Object.entries(spec).sort(([a], [b]) => (a < b ? -1 : 1)))} ${Array.from({ length: t.end * (spec.tuple_size ?? 1) }, (_, i) => String(t.column(spec.name)[i])).join()}`;
  }
  return out;
}
function sameColumns(a: Document, b: Document): void {
  const x = columns(a), y = columns(b);
  eq(J(Object.keys(x).sort()), J(Object.keys(y).sort()), "有哪几列");
  for (const k of Object.keys(x)) eq(x[k], y[k], k);
}
const picture = (d: Document): string => { const p = (d.reader.blob(SAMPLE_IMAGE) as Painting).picture()!; return `${p.width}x${p.height} ${p.rgba.join()}`; };
async function converted(): Promise<Document> {
  const door = await inspectPackage(await source(), options(), { consented: true });
  eq(J([door.blocking, door.droppable, door.needsConsent, door.columnNotes]), "[[],[],[],[]]", "不挡、不问丢不丢、没有要说的");
  eq(door.converted.map((c) => `${c.who} ${formatVersion(c.from)} → ${formatVersion(c.to)}`).join(), "mesh 2.0.0 → 3.0.0");
  const d = withGeometryReadings(door.open().document);
  await readyPaintImage(d.reader, SAMPLE_IMAGE as Guid);
  return d;
}

describe("mesh 2 → 3：冻住的样本", () => {
  it("没问过人：一处要转，不读", async () => {
    const door = await inspectPackage(await source(), options());
    eq(door.needsConsent.map((c) => `${c.who} ${formatVersion(c.from)} → ${formatVersion(c.to)}`).join(), "mesh 2.0.0 → 3.0.0"); assert(door.blocking.length > 0, "打不开");
  });
  it("同意：和现在的程序照同一份配方做的那一份逐列一样（声明、数），画也一样；不算改过，规矩都过", async () => {
    const d = await converted(), now = sampleDocument("now");
    const uv = d.reader.table(SAMPLE_ROOT, "corner")!.column(SAMPLE_UV); let none = 0, some = 0; for (let i = 0; i < uv.length; i++) if (Number.isNaN(uv[i])) none++; else some++;
    assert(none > 0 && some > 0, `样本里有位置的、没有位置的角都有（${some}、${none}）`);
    sameColumns(d, now); eq(picture(d), picture(now)); assert(/[1-9]/.test(picture(d).split(" ")[1]), "真画了");
    eq(d.checkpoint.dirty, false); eq(d.checkRules().length, 0);
  });
  it("接着挤出、内插：和现在的程序那一份做的一样（角上照抄老角的照旧照抄，UV 照旧是 NaN）", async () => {
    const both = [await converted(), sampleDocument("now")];
    const ops: ApiCall[] = [{ name: "mesh.extrude_faces", args: { asset: SAMPLE_ROOT, faces: [3], along: 0.25 } }, { name: "mesh.inset_faces", args: { asset: SAMPLE_ROOT, faces: [2], distance: 0.1, correct_face_attributes: false } }];
    for (const op of ops) { for (const d of both) new APIRegistry(d, PRODUCT_API_MODULES).runGesture([op]); sameColumns(both[0], both[1]); }
  });
  it("存：写的是第 3 版，再开不问，一样", async () => {
    const d = await converted(), files = await savedFiles(d);
    const door = await inspectPackage(memoryFiles(files), options());
    eq(J([door.needsConsent, door.converted, door.blocking, door.droppable, door.columnNotes]), "[[],[],[],[],[]]"); sameColumns(door.open().document, d);
  });
});

describe("mesh 2 → 3：转换的代码", () => {
  const reader = OLD_MAJOR_READERS.find((r) => r.who === "mesh" && r.fromMajor === 2)!;
  const convert = (b: Uint8Array): Uint8Array => reader.convert(b).raw as Uint8Array;
  const dataOf = (b: Uint8Array): Uint8Array => b.subarray(readSafetensors(b).header.headerBytes);
  const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
  /** 一份第 2 版的几何：每条声明一个数组（两行，都是 0）。 */
  const geometry = (list: readonly Record<string, unknown>[], width = 1): Uint8Array => {
    const t = new Map<string, Tensor>(list.map((_, i) => [String(i), { dtype: "F64", shape: width === 1 ? [2] : [2, width], data: new Float64Array(2 * width) }]));
    return writeSafetensors(t, { note: "留着", attributes: J(list.map((x, i) => ({ name: `c${i}`, type: "generic_float", ...x, array: String(i) }))) });
  };
  const after = (list: readonly Record<string, unknown>[], width = 1): Record<string, unknown>[] => { const h = readSafetensors(convert(geometry(list, width))).header; eq(h.meta.note, "留着"); return JSON.parse(h.meta.attributes) as Record<string, unknown>[]; };
  const rule = (grown: string) => ({ merge: "first", grown, differ: "say", interpolation: "nearest" });

  it("只动文件头：样本的数那一段逐字节一样，吃进来的字节没改；头是 8 的倍数", async () => {
    const z = await source(), old = await z.read(GEOMETRY), copy = old.slice(), out = convert(old);
    assert(same(old, copy), "旧的没改"); assert(same(dataOf(old), dataOf(out)), "数一样"); eq(readSafetensors(out).header.headerBytes % 8, 0); assert(!same(old, out), "头变了");
  });
  it("每一种写法换成什么", () => {
    const grown = (x: Record<string, unknown>) => (x.inheritance as { grown: string } | undefined)?.grown ?? "没写";
    const list = [
      { domain: "corner", inheritance: rule("nan") }, { domain: "corner", inheritance: rule("empty") }, { domain: "corner", inheritance: rule("neighbour") }, { domain: "point", inheritance: rule("nan") }, { domain: "face", inheritance: rule("empty") },
      { domain: "face", inheritance: rule("neighbour") }, { domain: "corner", type: "index", of: "point" }, { domain: "mine", plugin: 7 }, { domain: "corner", inheritance: rule("nan"), default_value: [null, null] }, { domain: "face", inheritance: rule("empty"), default_value: [5, 6] }, { domain: "edge", inheritance: { merge: "majority", grown: "someday" } },
    ];
    const out = after(list, 2);
    eq(out.map((x) => `${grown(x)} ${J(x.default_value)}`).join("|"), [
      "default_value [null,null]", "neighbour [0,0]", "neighbour [0,0]", "default_value [null,null]", "default_value [0,0]",
      "neighbour [0,0]", "没写 [-1,-1]", "没写 [0,0]", "default_value [null,null]", "default_value [5,6]", "someday [0,0]",
    ].join("|"));
    out.forEach((x, i) => { const { inheritance: a, default_value: _, ...rest } = x, { inheritance: b, default_value: __, ...was } = { name: `c${i}`, type: "generic_float", array: String(i), ...list[i] } as Record<string, unknown>; eq(J(Object.entries(rest).sort()), J(Object.entries(was).sort()), "别的键不动"); if (a) eq(J({ ...(a as object), grown: 0 }), J({ ...(b as object), grown: 0 })); });
    eq(J(after([{ domain: "corner", inheritance: rule("nan") }])[0].default_value), "[null]", "宽 1 也是一张清单");
  });
  it("一列都没有 = 原样；头读不懂 = 抛 Unreadable（算坏了，不是程序出错）", () => {
    const none = writeSafetensors(new Map(), { note: "x" }); assert(same(convert(none), none));
    const bad = geometry([{ domain: "corner" }]), notList = writeSafetensors(new Map(), { attributes: "{}" });
    for (const b of [new Uint8Array(3), bad.slice(0, 20), bad.map((x, i) => (i === 8 ? 0x21 : x)), notList]) { let e: unknown = null; try { convert(b); } catch (x) { e = x; } assert(e instanceof Unreadable, String(e)); }
  });
});
