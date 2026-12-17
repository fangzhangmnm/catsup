// test/mesh-2-sample-kit.ts —— 冻住的「mesh 第 2 版」样本文件是怎么做出来的；测试用同一份配方在现在的程序上再做一份来对照（列的默认值工单第 3 刀）。不叫 .test.ts。
// created 2026-12-17 by Claude Opus 5.5。
// 样本 = test/fixtures/catsup-file/mesh-2-painted.catsup：v0.23.269（提交 0019fe3f5，mesh 2.0.0、声明里还没有 default_value）自己存出来的，不重新生成、不改。
//   做法：那个提交的树里放上这个文件，跑 sampleBytes("mesh 2")，把字节写成文件。
// 里面有什么：一个方块；UV 列（paint.add_image 建的）、画过一笔；自己建的列——角上抄老角的、角上会填 NaN 的、面上跟旁边的、点上的小数、棱上的布尔、角上的行号列；
//   画完之后挤出一块面，侧面的角在 UV 列上是 NaN。
import { softPaintingGraphics } from "./painting-kit.ts";
import { installDomParserShim } from "../src/paint/kernel/test/xml-shim.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, isCanceledComment, type ApiCall } from "../src/systems/api/registry.ts";
import { texelOwnersOf } from "../src/derived-data/of-document.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { memorySink, writeZip } from "../src/catsup-file/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import { savedFiles } from "./document-file-kit.ts";
import { gid } from "./document-walk-kit.ts";
installDomParserShim();

export const SAMPLE_ROOT = gid(1), SAMPLE_IMAGE = gid(2), SAMPLE_UV = "UVMap";
/** 同一个意思在两版格式里的写法：抄老角 / 凭空 = 没有（NaN）/ 凭空 = 默认值。 */
const WORDS = {
  "mesh 2": { copyCorner: { grown: "empty" }, none: { grown: "nan" }, byDefault: { grown: "empty" } },
  now: { copyCorner: { grown: "neighbour" }, none: { grown: "default_value" }, byDefault: { grown: "default_value" } },
} as const;
export type SampleWords = keyof typeof WORDS;
const graphics = softPaintingGraphics();

export function sampleDocument(words: SampleWords): Document {
  const d = withGeometryReadings(productDocument([], () => graphics)), api = new APIRegistry(d, PRODUCT_API_MODULES), w = WORDS[words], now = words === "now";
  /** 一步几条命令；有一条没做 = 抛（样本里不许悄悄少一样）。 */
  const run = (...calls: ApiCall[]): void => { api.runGesture(calls); const no = api.lastComments().filter(isCanceledComment); if (no.length) throw new Error(`sample: ${JSON.stringify(no)}`); };
  const column = (domain: string, spec: Record<string, unknown>, rule: { readonly grown: string }, more: { merge?: string; interpolation: string }, default_value: readonly (number | null)[]): void => {
    // 两版的 spec 差在词和 default_value 这一格，类型照现在的：这里一处转
    const full = { ...spec, inheritance: { merge: more.merge ?? "first", grown: rule.grown, differ: "quiet", interpolation: more.interpolation }, ...(now ? { default_value } : {}) } as never;
    run({ name: "document.asset.add_attribute", args: { asset: SAMPLE_ROOT, domain, spec: full } });
  };
  run(
    { name: "document.asset.add", args: { asset: SAMPLE_ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: SAMPLE_ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  );
  column("corner", { name: "tag", type: "generic_int" }, w.copyCorner, { interpolation: "nearest" }, [0]);
  column("corner", { name: "place", type: "generic_float", tuple_size: 2 }, w.none, { interpolation: "linear" }, [null, null]);
  column("corner", { name: "partner", type: "index", of: "face" }, w.copyCorner, { interpolation: "nearest" }, [-1]);
  column("face", { name: "weight", type: "generic_float" }, { grown: "neighbour" }, { interpolation: "linear" }, [0]);
  column("point", { name: "heat", type: "generic_float" }, w.byDefault, { merge: "same", interpolation: "linear" }, [0]);
  column("edge", { name: "crease", type: "bool" }, w.byDefault, { merge: "all", interpolation: "nearest" }, [0]);
  const ids = (n: number): Int32Array => Int32Array.from({ length: n }, (_, i) => i), rows = (domain: string): number => d.reader.table(SAMPLE_ROOT, domain)!.end;
  const set = (domain: string, name: string, values: Float64Array | Int32Array | Uint8Array): void => { run({ name: "document.asset.set_attribute_values", args: { asset: SAMPLE_ROOT, domain, attribute: name, indices: ids(rows(domain)), values } }); };
  set("corner", "tag", Int32Array.from({ length: rows("corner") }, (_, i) => i + 1));
  set("corner", "place", Float64Array.from({ length: 2 * rows("corner") }, (_, i) => i / 4));
  set("corner", "partner", Int32Array.from({ length: rows("corner") }, (_, i) => (i % 2 ? 0 : -1)));   // 只指第 0 张面：挤出会删掉第 1 张，指着它的行号列会被规矩拒
  set("face", "weight", Float64Array.from({ length: rows("face") }, (_, i) => 10 + i));
  set("point", "heat", Float64Array.from({ length: rows("point") }, (_, i) => i / 8));
  set("edge", "crease", Uint8Array.from({ length: rows("edge") }, (_, i) => i % 2));
  run({ name: "paint.add_image", args: { asset: SAMPLE_ROOT, new_image: SAMPLE_IMAGE, texel_density: 24 } });
  // 一笔：第一块多边形中间往一边走几颗
  const o = texelOwnersOf(d).of(SAMPLE_ROOT, SAMPLE_UV)!, f = o.blockFaces[0][0], poly = o.polygonOn(f)!;
  let u = 0, v = 0; for (let i = 0; i < poly.length; i += 2) { u += poly[i]; v += poly[i + 1]; }
  const at = o.positionOn(f, u / (poly.length / 2), v / (poly.length / 2))!, tips = new Float64Array(5 * 4);
  for (let i = 0; i < 4; i++) tips.set([at[0] + i * 0.03, at[1] + i * 0.03, at[2], 0.12, 1], 5 * i);
  run({ name: "paint.stroke", args: { asset: SAMPLE_ROOT, tips, brush: { color: [0.9, 0.35, 0.2], hardness: 0.5, accumulate: "max" } } });
  run({ name: "mesh.extrude_region", args: { asset: SAMPLE_ROOT, faces: Int32Array.from([1]), offset: [0, 0, 0.5] } });
  return d;
}
export async function sampleBytes(words: SampleWords): Promise<Uint8Array> {
  const sink = memorySink();
  await writeZip(await savedFiles(sampleDocument(words)), sink, nodeZipCodec);
  return sink.bytes();
}
