// test/file-format/official-check.ts —— 造几份工程文件交给官方 safetensors 库验（第 2 集刀 3 第二段甲；手动跑，不在测试套里）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 名单的数组排到最前面以后（施工单第二十节第 1 条），后面的 F64 / I32 不一定对齐在自己的宽度上。这里造样本，
// 用我们自己的读法把每个数组的 sha256 记进 <输出>/ours.json；official-check.py 用官方库读同一份、比哈希。
// 用法：node test/file-format/official-check.ts <输出文件夹>
//       ~/venvs/pytorch/bin/python -I test/file-format/official-check.py <输出文件夹>
import { ZipFile, readSafetensors } from "../../lib/binary-layout/index.ts";
import { addObject, meshPackage, nodeZipCodec, sample } from "./kit.ts";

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
{ const S = sample(); files.set("sample.catsup", S.c.save({ passThrough: new Map() }).bytes); }
// ② 单数个实体（名单之后的数组错开）+ 带旋转（F64）、缩放（F64）、一份大几何
{
  const S = sample();
  const s = S.c.doc.begin({ name: "many" });
  const big = S.c.addGeometry(s, "mesh", meshPackage(1001, [S.mat], 3));
  for (let i = 0; i < 1001; i++) addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [i, 2 * i, 3] }, rotation: { axis: [0, 0, 1], angle: 1 + (i % 179) }, scale: { xyz: [1.5, 2, 0.25 + i] }, name: { text: `物 ${i}` } }, { "use_geometry.geometry": i % 2 ? big : S.geo });
  s.commit();
  files.set("odd.catsup", S.c.save({ passThrough: new Map() }).bytes);
}
const ours: Record<string, Record<string, Record<string, string>>> = {};
for (const [name, bytes] of files) {
  fs.writeFileSync(`${out}/${name}`, bytes);
  const z = new ZipFile(bytes, nodeZipCodec);
  ours[name] = {};
  for (const e of z.entries()) {
    if (!e.path.endsWith(".safetensors")) continue;
    const f = readSafetensors(z.read(e.path));
    ours[name][e.path] = {};
    for (const [k, t] of f.tensors) ours[name][e.path][k] = crypto.createHash("sha256").update(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.byteLength)).digest("hex");
  }
}
fs.writeFileSync(`${out}/ours.json`, JSON.stringify(ours, null, 1));
console.log(`wrote ${files.size} files to ${out}`);
