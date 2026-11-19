// lib/asset-pack —— 存储：一份文件里的 asset 怎么放、怎么进出（定义第三稿；筑基第一刀）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 两层：pack-io = 很窄的口（按路径取、列、写字节；现在只接 zip）；store = asset、property、geometry、引用、撤销、版本。
// 不认识 property 的名字和图元种类的名字（守卫 test/asset-pack.test.ts）。只 import lib/binary-layout。
export { ZipPack, ZipPackWriter, type PackReader, type PackWriter } from "./pack-io.ts";
export { ASSET_FILES, AssetStore, CONTRACT, Edit, GEOMETRY_META, MANIFEST, geometryProblem, kindOf, refsIn, type AssetInfo, type AssetType, type Found, type Json, type JsonObject, type Problem, type Ref, type StepInfo, type StoreOptions } from "./store.ts";
