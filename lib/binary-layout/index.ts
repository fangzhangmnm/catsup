// lib/binary-layout/index.ts —— 管字节的那一层的入口（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// zip 和 safetensors 的读写。这一层不认识表，也不认识契约；不 import 任何别的东西（守卫 test/file-format-guard.test.ts）。
// 压缩、解压由调用的人递进来（ZipCodec）。
export { crc32 } from "./crc32.ts";
export { ZipFile, packEntry, writeZip, type ZipCodec, type ZipEntryIn, type ZipEntryInfo, type ZipRaw, type ZipReadStats } from "./zip.ts";
export { headerSize, parseHeader, readSafetensors, tensorAt, writeSafetensors, type ArrayInfo, type Dtype, type SafeHeader, type Tensor, type TensorData } from "./safetensors.ts";
