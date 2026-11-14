// src/format golden：往返 / 幂等 / 未知保留 / 拒开更新版 / 体积预算 / 冻结样本语料（立宪 §7）。created 2026-09-20 by Claude Fable 5.1
import { describe, it, eq, assert } from "./runner.mjs";
import { Kernel } from "../src/kernel/kernel.ts";
import { newDocument, writeCatsup, readCatsup, documentFromScene, sceneFromDocument } from "../src/format/index.ts";
import { readLegacyCatsup } from "../src/format/from-legacy.ts";   // 老样本（冻结样本、手造的老形状）从冻住的读法进来（筑基第一步刀 0）
import { decodeGlb, encodeGlb, isGlb } from "../src/format/glb.ts";
import { isCatsupGltf } from "../src/format/read.ts";
import { FormatTooNewError, EXTENSION_VERSIONS, formatTag } from "../src/format/migrate/index.ts";
import { canonicalize } from "../src/format/brep-codec.ts";
import { headBytesNeeded, extractThumbnail } from "../src/format/peek.ts";
import { SCENES, SCENE_DOCS, DOC_SAMPLES, fingerprint, sceneFingerprint } from "./format-scenes.ts";
import { listFixtures, readFixture, hasFixtureDir, listCorpusDirs } from "./fixtures/format/fixtures.mjs";
import { meshDocFromKernel, kernelFromMeshDoc } from "../src/mesh/mesh-doc.ts";
import type { Scene } from "../src/scene/scene.ts";
import { UV_COLUMN_IDS } from "../src/scene/uv.ts";

const BUDGET_BYTES: Record<string, number> = { box: 2900, holed: 3100, house: 3100, cylinder: 8400, folded: 3400 };   // folded 3300 → 3400（2026-11-13：版本号 v0.19.99 → v0.19.100 多一位、按 4 字节对齐 = +4 B，实测 3304；v0.19.100 起 main 上这一格就红了，Claude Opus 5.5 发 A 时漏跑了全套）   // holed / house 3000 → 3100（2026-11-13：新文档的 settings 写明单位制 "unitSystem":"metric" 等 ≈ +25 B，实测 3012 / 3024）   // 全部 +200（2026-11-04 身份地基）：实测每份多约 130 B = 定义 guid + root + 默认层 guid + 拍子   // folded（DT87 折线，2026-10-26）：两张三角 + 一层 fold，实测 2980   // box 2600 → 2700（2026-10-25：第六个扩展 CATSUP_desk + document minor 键 ≈ +50 B，实测 2648）   // §3.2「抠」：golden 体积预算（实测 2.4–2.6 KB，JSON 结构占 2 KB；超了先问为什么）

/** 同一身份的文档（2026-11-04：根定义现在有 GUID，比字节的测试要钉住它）。 */
const FIXED_ROOT = "11111111-1111-4111-8111-111111111111";
const docOf = (brep: ReturnType<Kernel["toBrep"]>): ReturnType<typeof newDocument> => { const d = newDocument(brep, "t"); d.root.guid = FIXED_ROOT; return d; };
function roundTrip(k: Kernel): { bytes: Uint8Array; k2: Kernel } {
  const bytes = writeCatsup(docOf(k.toBrep()));
  const doc = readCatsup(bytes);
  return { bytes, k2: Kernel.fromBrep(doc.root.brep) };
}

describe("format: golden 往返", () => {
  for (const [name, make] of Object.entries(SCENES)) {
    it(`${name}：write → read → fromBrep 指纹一致；再 write 逐字节一致（规范序 + 幂等）；体积 ≤ ${BUDGET_BYTES[name]} B`, () => {
      const k = make();
      const { bytes, k2 } = roundTrip(k);
      assert(isGlb(bytes));
      eq(fingerprint(k2), fingerprint(k), "指纹");
      eq(k2.faces().length, k.faces().length, "面数");
      const again = writeCatsup(docOf(k2.toBrep()));
      eq(again.byteLength, bytes.byteLength, "长度");
      assert(again.every((b, i) => b === bytes[i]), "逐字节");
      assert(bytes.byteLength <= BUDGET_BYTES[name], `${name} ${bytes.byteLength} B 超预算 ${BUDGET_BYTES[name]}`);
    });
  }

  it("规范序：同一几何不同画法（顺序打乱）→ 同一字节", () => {
    const a = SCENES.box();
    const b = new Kernel();
    // 反向、乱序画同一个盒子
    const S = 2, H = 1.5;
    const P = (x: number, y: number, z = 0) => ({ x, y, z });
    const loops: [number, number, number][][] = [
      [[0, S, 0], [0, 0, 0], [0, 0, H], [0, S, H]],
      [[S, S, 0], [0, S, 0], [0, S, H], [S, S, H]],
      [[0, 0, 0], [0, S, 0], [S, S, 0], [S, 0, 0]],
      [[S, 0, 0], [S, S, 0], [S, S, H], [S, 0, H]],
      [[0, 0, 0], [S, 0, 0], [S, 0, H], [0, 0, H]],
    ];
    for (const l of loops) b.addEdges(l.map((p, i) => [P(...p), P(...l[(i + 1) % l.length])] as [ReturnType<typeof P>, ReturnType<typeof P>]));
    eq(fingerprint(b), fingerprint(a));
    const ba = writeCatsup(docOf(a.toBrep())), bb = writeCatsup(docOf(b.toBrep()));
    assert(ba.byteLength === bb.byteLength && ba.every((x, i) => x === bb[i]), "同几何同字节");
  });

  it("bake 结构（省流档）：没平滑组、没材质 → 一个 mesh，TRIANGLES + LINES 共享顶点、无 NORMAL（加载器自算平面法向）；asset 2.1/minVersion 2.0；extensionsRequired 空", () => {
    const bytes = writeCatsup(newDocument(SCENES.box().toBrep(), "t"));
    const { json } = decodeGlb(bytes) as { json: any };
    eq(json.asset.version, "2.1"); eq(json.asset.minVersion, "2.0");
    eq(json.extensionsRequired.length, 0);
    eq(json.meshes.length, 1);
    const modes = json.meshes[0].primitives.map((p: any) => p.mode).sort();
    eq(JSON.stringify(modes), "[1,4]");
    assert(json.meshes[0].primitives.every((p: any) => p.attributes.NORMAL === undefined), "无 NORMAL（有平滑组或材质时才逐角写 NORMAL）");
    const pos = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
    eq(pos.componentType, 5126); eq(pos.count, 8);
    eq(pos.min[1], 0, "Y-up：z→y 最小 0"); eq(pos.max[1], 1.5, "最大 1.5");
    eq(json.accessors[json.meshes[0].primitives[0].indices].count, 72, "6 面 × 2 三角 × 3 × 两侧（老盒子两侧都是默认正面 = 两面都出）");
    assert(isCatsupGltf(json));
    assert(!isCatsupGltf({ asset: { version: "2.0" } }), "外来 glb 不算文档");
  });

  it("round-trip 保真：未知顶层键 / 未知扩展 / 文档扩展未知字段 / extras 原样带回", () => {
    const k = SCENES.box();
    const bytes = writeCatsup(newDocument(k.toBrep(), "t"));
    const { json, bin } = decodeGlb(bytes) as { json: any; bin: Uint8Array };
    json.myTopLevel = { keep: 1 };
    json.extensions.FOO_plugin = { hello: "world" };
    json.extensions.CATSUP_document.futureField = [1, 2, 3];
    json.extensions.CATSUP_definitions.list[0].extras = { note: "手记" };
    json.extensions.CATSUP_definitions.list[0].brep.attributes.face = { "plugin:heat": { type: "u8", note: "opaque" } };
    const doc = readCatsup(encodeGlb(json, bin));
    const out = decodeGlb(writeCatsup(doc)).json as any;
    eq(out.myTopLevel.keep, 1);
    eq(out.extensions.FOO_plugin.hello, "world");
    eq(JSON.stringify(out.extensions.CATSUP_document.futureField), "[1,2,3]");
    eq(out.extensions.CATSUP_definitions.list[0].extras.note, "手记");
    eq(out.extensions.CATSUP_definitions.list[0].brep.attributes.face["plugin:heat"].type, "u8");
    eq(out.extensions.CATSUP_document.settings.gridStep, 0.2); eq(out.extensions.CATSUP_document.settings.unitSystem, "metric");   // 新文档的 settings（v0.19.78 起 = 写盘门口的形状）原样带回
  });

  it("round-trip 保真（二进制）：未知扩展引用的 bufferView 随行、重写后字节一致且索引重映射", () => {
    const bytes = writeCatsup(newDocument(SCENES.box().toBrep(), "t"));
    const { json, bin } = decodeGlb(bytes) as { json: any; bin: Uint8Array };
    const payload = new Uint8Array([7, 7, 7, 7, 8, 8, 8, 8]);
    const grown = new Uint8Array(bin.byteLength + 8); grown.set(bin); grown.set(payload, bin.byteLength);
    json.bufferViews.push({ buffer: 0, byteOffset: bin.byteLength, byteLength: 8 });
    json.buffers[0].byteLength = grown.byteLength;
    const idx = json.bufferViews.length - 1;
    json.extensions.FOO_bin = { blob: { bufferView: idx, note: "opaque" } };
    json.extensions.CATSUP_definitions.list[0].brep.attributes.face = { "plugin:heat": { type: "u8", bufferView: idx } };
    const doc = readCatsup(encodeGlb(json, grown));
    eq(doc.carry.views.size, 1);
    const out = decodeGlb(writeCatsup(doc)) as { json: any; bin: Uint8Array };
    const newIdx = out.json.extensions.FOO_bin.blob.bufferView;
    assert(typeof newIdx === "number" && newIdx !== idx, "索引重映射");
    eq(out.json.extensions.CATSUP_definitions.list[0].brep.attributes.face["plugin:heat"].bufferView, newIdx, "同一视图同一新索引");
    const bv = out.json.bufferViews[newIdx];
    const got = out.bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength);
    eq(Array.from(got).join(","), Array.from(payload).join(","), "字节一致");
  });

  it("拒开比 app 新的子结构版本（FormatTooNewError），老版本缺迁移步骤报错，缺 version 视为 1", () => {
    const bytes = writeCatsup(newDocument(SCENES.box().toBrep(), "t"));
    const { json, bin } = decodeGlb(bytes) as { json: any; bin: Uint8Array };
    json.extensions.CATSUP_definitions.list[0].brep.version = EXTENSION_VERSIONS.CATSUP_brep + 1;
    let err: unknown;
    try { readCatsup(encodeGlb(json, bin)); } catch (e) { err = e; }
    assert(err instanceof FormatTooNewError, `应为 FormatTooNewError：${String(err)}`);
    delete json.extensions.CATSUP_document.version;
    json.extensions.CATSUP_definitions.list[0].brep.version = EXTENSION_VERSIONS.CATSUP_brep;
    const doc = readLegacyCatsup(encodeGlb(json, bin));
    eq(Kernel.fromBrep(doc.root.brep).faces().length, 6);
  });

  it("headBytesNeeded：头片分步导航（头 → JSON 全 → 缩略图末 → 定局）；无缩略图 → 定局", () => {
    const doc = newDocument(new Kernel().toBrep(), "t");
    doc.thumbnail = { mimeType: "image/jpeg", bytes: new Uint8Array(3000).fill(0xab) };
    const bytes = writeCatsup(doc);
    eq(headBytesNeeded(bytes.subarray(0, 8)), 20, "不到 20 字节 → 先要 20");
    const step2 = headBytesNeeded(bytes.subarray(0, 20))!;
    assert(step2 > 20 && step2 < bytes.byteLength, "20 字节 → 要到 JSON 末 + BIN chunk 头");
    const step3 = headBytesNeeded(bytes.subarray(0, step2))!;
    assert(step3 > step2 && step3 <= bytes.byteLength, "JSON 全 → 要到缩略图末");
    eq(headBytesNeeded(bytes.subarray(0, step3)), null, "缩略图末 → 定局");
    eq(extractThumbnail(bytes.subarray(0, step3))!.bytes.byteLength, 3000, "定局的头片真能抠出缩略图");
    eq(headBytesNeeded(bytes.subarray(0, step3 - 1)), step3, "差一字节仍要");
    eq(headBytesNeeded(new TextEncoder().encode("<html>not a glb....")), null, "不是 GLB → 定局");
    const plain = writeCatsup(newDocument(new Kernel().toBrep(), "p"));
    eq(headBytesNeeded(plain), null, "没有缩略图 → 定局");
    eq(extractThumbnail(plain), null);
  });
  it("缩略图：BIN 首段 + asset.thumbnail → images[0]；往返带回", () => {
    const doc = newDocument(SCENES.box().toBrep(), "t");
    doc.thumbnail = { mimeType: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) };
    const bytes = writeCatsup(doc);
    const { json } = decodeGlb(bytes) as { json: any };
    eq(json.asset.thumbnail, 0);
    eq(json.bufferViews[json.images[0].bufferView].byteOffset, 0, "缩略图在 BIN 首段（头片 peek）");
    const back = readCatsup(bytes);
    eq(back.thumbnail!.bytes.byteLength, 4);
    eq(back.thumbnail!.bytes[1], 0xd8);
  });

  it("canonicalize 幂等且不改拓扑", () => {
    const s = SCENES.house().toBrep();
    const c1 = canonicalize(s), c2 = canonicalize(c1);
    eq(JSON.stringify(c2), JSON.stringify(c1));
    eq(Kernel.fromBrep(c1).faces().length, Kernel.fromBrep(s).faces().length);
  });
});

describe("format: group / component / 软边 往返（v2，2026-10-21）", () => {
  for (const [name, make] of Object.entries(SCENE_DOCS)) {
    it(`${name}：scene → doc → glb → doc → scene 场景指纹一致；再写逐字节一致`, () => {
      const s = make();
      const bytes = writeCatsup(documentFromScene(s, name));
      const doc = readCatsup(bytes);
      const s2 = sceneFromDocument(doc);
      eq(sceneFingerprint(s2), sceneFingerprint(s), "场景指纹");
      const anySoft = (sc: typeof s): boolean => [...sc.defs.values()].some((d) => { if (d.body.kind !== "brep") return false; const b = sc.brep(d.id); return b.kernel.soft.size > 0 || [...b.groups.values()].some((g) => g.kernel.soft.size > 0); });
      const hadSoft = anySoft(s);
      if (hadSoft) assert(anySoft(s2), "软边随文件往返");
      if (s.materials.length) { eq(s2.materials.length, s.materials.length, "材质表往返"); const { json: j2 } = decodeGlb(bytes) as { json: any }; eq(j2.materials.length, s.materials.length, "glTF core materials"); assert(j2.meshes.some((m: any) => m.primitives.some((p: any) => typeof p.material === "number")), "按材质拆了 primitive"); if (s.materials.some((m) => s.colorMapOf(m))) { assert(Array.isArray(j2.images) && Array.isArray(j2.textures), "images / textures"); assert(j2.meshes.some((m: any) => m.primitives.some((p: any) => p.attributes.TEXCOORD_0 !== undefined)), "贴图面带 TEXCOORD_0"); } }
      const again = writeCatsup(documentFromScene(s2, name));
      eq(again.byteLength, bytes.byteLength, "长度");
      assert(again.every((b, i) => b === bytes[i]), "逐字节");
      const { json } = decodeGlb(bytes) as { json: any };
      const bare = (d: { id: number; body: { kind: string } }): boolean => d.body.kind === "empty" || (d.body.kind === "brep" && (() => { const b = s.brep(d.id); return !b.kernel.faces().length && !b.kernel.edges().length && !b.groups.size; })());
      eq(json.meshes.length, [...s.defs.values()].filter((d) => !bare(d)).length, "有几何的 definition 各一个 mesh（空物体、被掏空的根没有；第 1 版第四节）");
      assert(json.nodes.length >= 1 + [...s.defs.values()].reduce((n, d) => n + d.instances.size, 0), "根节点 + 每个实例一个节点");
      assert(json.nodes.some((n: any) => Array.isArray(n.matrix) && n.matrix.length === 16), "实例节点带 4×4 matrix");
    });
  }
});

/** 当前场景去掉贴图坐标：每个网格体的速查表和那两列拿掉、排法表清空（旧存法的画那几个样本只比模型本身用）。 */
function withoutUv(sc: Scene): Scene {
  for (const d of sc.defs.values()) if (d.body.kind === "mesh") { const md = meshDocFromKernel(d.body.kernel, UV_COLUMN_IDS); delete md.columns; d.body.kernel = kernelFromMeshDoc(md); d.body.uvSetSlots = []; }   // 第 1½ 刀：贴图坐标 = 速查表 + 那两列（跳过不写）
  sc.uvSets.clear();
  return sc;
}

describe("format: 冻结样本语料（立宪 §7；老样本永远能开）", () => {
  const vCur = formatTag();   // 任何一个拍子（major / minor / patch）动了 = 新目录；没冻样本 = 这里红
  const filesCur: string[] = hasFixtureDir(vCur) ? listFixtures(vCur) : [];
  it(`v${vCur} 目录里每个 golden 场景都有样本`, () => {
    for (const name of [...Object.keys(SCENES), ...Object.keys(SCENE_DOCS), ...Object.keys(DOC_SAMPLES)]) assert(filesCur.includes(`${name}.glb`), `缺样本 v${vCur}/${name}.glb（node scripts/freeze-format-fixtures.mjs）`);
  });
  for (const v of listCorpusDirs()) for (const f of listFixtures(v)) {
    it(`v${v}/${f}：读 → 复原 → 指纹 = 当前场景；重写后语义一致`, () => {
      const name = f.replace(/\.glb$/, "");
      const doc = readLegacyCatsup(readFixture(v, f));
      const k = Kernel.fromBrep(doc.root.brep);
      if (SCENES[name]) eq(fingerprint(k), fingerprint(SCENES[name]()), "样本 vs 当前场景");
      if (SCENE_DOCS[name]) {
        // 旧存法的画（施工单十八第五节：不做迁移）：网格体还是 2.x 写的带画样本，这一版读不了画、按底色——只比模型本身（当前场景去掉 uv 列和排法表），并且要有那句提示
        if (doc.readNotes?.oldPaintFormat) eq(sceneFingerprint(sceneFromDocument(doc)), sceneFingerprint(withoutUv(SCENE_DOCS[name]())), "旧存法的画：样本 vs 当前场景去掉贴图坐标（模型本身不变）");
        else eq(sceneFingerprint(sceneFromDocument(doc)), sceneFingerprint(SCENE_DOCS[name]()), "样本 vs 当前场景（group / component）");
      }
      if (DOC_SAMPLES[name]) {   // 文档级样本：几何同 newDocument 的那份；参考窗目录逐字节、窗的位置（desk.refPanel）都在
        const want = DOC_SAMPLES[name]();
        eq(fingerprint(k), fingerprint(Kernel.fromBrep(want.root.brep)), "样本 vs 当前文档（几何）");
        const files = (d: typeof doc) => JSON.stringify(d.references.files.map((x) => [x.path, x.mimeType, [...x.bytes]]));
        eq(files(doc), files(want), "参考窗目录原样");
        eq(JSON.stringify(doc.desk.refPanel ?? null), JSON.stringify(want.desk.refPanel ?? null), "参考窗的窗");
        eq(files(readCatsup(writeCatsup(doc))), files(want), "重写后参考窗目录原样");
      }
      const doc2 = readCatsup(writeCatsup(doc));
      eq(JSON.stringify(canonicalize(doc2.root.brep)), JSON.stringify(canonicalize(doc.root.brep)), "重写语义一致");
    });
  }
});
