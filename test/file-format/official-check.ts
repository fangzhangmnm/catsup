// test/file-format/official-check.ts —— 造几份工程文件交给官方 safetensors 库验（第 2 集刀 3 第二段甲；手动跑，不在测试套里）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的存盘和 zip；多一份 64 位整数格的样本（第 84 条那种，带 padding）。
// 名单的数组排到最前面以后（施工单第二十节第 1 条），后面的 F64 / I32 不一定对齐在自己的宽度上。这里造样本，
// 用我们自己的读法把每个数组的 sha256 记进 <输出>/ours.json；official-check.py 用官方库读同一份、比哈希。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿换成定义 + 部件；② 里再加外面的文件、外来的资源、copied_from（当数据存着的 GUID 列；第 3 集刀 1a 起是来历表 imports 的链接行和追加行）、部件的层。
// 第 3 集刀 1c（edited by Claude Opus 5.5 2026-11-18）：④ 带口岸块（imports/）的样本。
// 用法：node test/file-format/official-check.ts <输出文件夹>
//       ~/venvs/pytorch/bin/python -I test/file-format/official-check.py <输出文件夹>
import { ZipReader, memorySource, readSafetensors } from "../../lib/binary-layout/index.ts";
import { defaultBlockPath } from "../../lib/file-format/index.ts";
import { addEntity, addPart, addSlots, chairContent, editSafetensors, makeGeometryBlock as meshPackage, nodeZipCodec, rezip, rowOf, sample, saved } from "./kit.ts";

interface NodeFs { mkdirSync(p: string, o: { recursive: boolean }): void; writeFileSync(p: string, d: Uint8Array | string): void }
interface NodeCrypto { createHash(a: string): { update(d: Uint8Array): { digest(e: string): string } } }
const fs = (await import("node:fs" as string)) as NodeFs;
const crypto = (await import("node:crypto" as string)) as NodeCrypto;
const proc = (globalThis as unknown as { process: { argv: string[]; exit(c: number): never } }).process;
const out = proc.argv[2];
if (!out) { console.error("usage: node test/file-format/official-check.ts <out-dir>"); proc.exit(2); }
fs.mkdirSync(out, { recursive: true });

const files = new Map<string, Uint8Array>();
// ① 测试的样本
{ const S = sample(); files.set("sample.catsup", await saved(S.c)); }
// ② 单数个实体（名单之后的数组错开）+ 带旋转（F64）、缩放（F64）、一份大几何；外面的文件、来历表（第 3 集刀 1a 起；remote_guid = U8 每行 16 个的 GUID 列）、部件的层
{
  const S = sample();
  const s = S.c.doc.begin({ name: "many" });
  const big = S.c.addDefinition(s, { kind: "mesh", geometry: meshPackage(1001, [S.mat], 3), livesIn: S.scene });
  addSlots(S.c, s, big, [S.mat]);
  // 明细（施工单第十八节）：参考线 / 点 / 圆 / 球，点是 I32 的 1 微米格、方向和半径 F64
  const ge = rowOf(S.c, "common", big);
  for (let i = 0; i < 3; i++) S.c.table("common", "guide_line").addRow(s, { entity: ge, point: [i, -i, 1000000 * i], direction: [0, 0.5, 2] });
  S.c.table("common", "guide_point").addRow(s, { entity: rowOf(S.c, "common", S.empty), point: [7, 8, 9] });
  S.c.table("common", "guide_circle").addRow(s, { entity: ge, center: [0, 0, 0], normal: [0, 0, 1], radius: 0.125 });
  S.c.table("common", "guide_sphere").addRow(s, { entity: ge, center: [1, 1, 1], radius: 3 });
  for (let i = 0; i < 1001; i++) addPart(S.c, s, S.scene, i % 2 ? big : S.geo, { position: { xyz: [i, 2 * i, 3] }, rotation: { axis: [0, 0, 1], angle: 1 + (i % 179) }, scale: { xyz: [1.5, 2, 0.25 + i] }, name: { text: `物 ${i}` } }, i % 3 ? {} : { "in_layer.layer": S.layer });
  const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/零件.catsup" } });
  const fd = S.mint();
  addEntity(S.c, s, "common", fd, { imports: { file: xr, remote_guid: "eeeeeeee-0000-4000-8000-000000000021", how: "link", as: "definition" } });
  addPart(S.c, s, S.scene, fd);
  S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", big), remote_guid: "eeeeeeee-0000-4000-8000-000000000022", how: "append" });
  s.commit();
  files.set("odd.catsup", await saved(S.c));
}
// ③ 64 位整数格（一格 1 毫米）的位置：I64 数组、单位写在说明里、前面要垫齐
{
  const S = sample();
  const tp = defaultBlockPath("parts", S.scene);
  files.set("i64.catsup", await rezip(await saved(S.c), (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => {
    const old = t.get("position.xyz")!;
    const v = BigInt64Array.from(old.data as Int32Array, (x) => BigInt(x));
    v[0] = 3_000_000_000_000n; v[1] = -(2n ** 52n);
    t.set("position.xyz", { dtype: "I64", shape: old.shape, data: v });
    meta["unit.position.xyz"] = "1e-3 m";
  }))));
}
// ④ 嵌入的东西（第 3 集刀 1c）：一份外面的文件嵌进来一把椅子（几何 + 一块部件）、木头、石头；口岸块和它带的块在 imports/ 下；我的场景摆着椅子
{
  const S = sample();
  const ext = S.mint(), chair = S.mint();
  let s = S.c.doc.begin({ name: "ext" });
  addEntity(S.c, s, "common", ext, { external_file: { path: "lib/椅子.catsup" } });
  s.commit();
  s = S.c.doc.begin({ name: "embed" });
  S.c.replaceEmbed(s, ext, chairContent({ chair, wood: S.mint(), stone: S.mint() }));
  addPart(S.c, s, S.scene, chair, { position: { xyz: [1, 2, 3] } });
  s.commit();
  files.set("embed.catsup", await saved(S.c));
}
const ours: Record<string, Record<string, Record<string, string>>> = {};
for (const [name, bytes] of files) {
  fs.writeFileSync(`${out}/${name}`, bytes);
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec);
  ours[name] = {};
  for (const e of z.entries()) {
    if (!e.path.endsWith(".safetensors")) continue;
    const f = readSafetensors(await z.read(e.path));
    ours[name][e.path] = {};
    for (const [k, t] of f.tensors) ours[name][e.path][k] = crypto.createHash("sha256").update(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength)).digest("hex");
  }
}
fs.writeFileSync(`${out}/ours.json`, JSON.stringify(ours, null, 1));
console.log(`wrote ${files.size} files to ${out}`);
