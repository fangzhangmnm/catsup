// test/file-format-head.test.ts —— 第 3 集刀 1b：公共块的头（readHead）和存盘时按归谁排。created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18 · foundation-1
// 施工单 ai-docs/20261118-episode3-definition-graph-workorder.md 第二十节第 1 条、第二十一节「刀 1b」；提案 ai-docs/20261118-definition-graph-proposal.md 2.1 乙。
// H 开头 = 头；O 开头 = 写出来的先后。
import { describe, it, eq, assert } from "./runner.mjs";
import { COMMON_BLOCK, COMMON_FIRST, COMMON_PATH, CONTRACT, FileFormatError, defaultBlockPath, MANIFEST_PATH, PADDING, ProjectFile, readHead, stampOfBytes, type Head } from "../lib/file-format/index.ts";
import { memorySource, parseHeader, tensorAt, type Tensor } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { addEntity, addPart, editSafetensors, guidSeq, nodeZipCodec, openBytes, opts, partsBlock, rezip, rowOf, sameBytes, sample, saved, unzip, zipOf, type Sample } from "./file-format/kit.ts";

function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
const head = (bytes: Uint8Array): Promise<Head> => readHead(memorySource(bytes), { codec: nodeZipCodec });
/** 打开、装上公共块。 */
async function opened(bytes: Uint8Array): Promise<ProjectFile> { const c = await openBytes(bytes); await c.load(COMMON_BLOCK); return c; }
async function throwsAsync(fn: () => Promise<unknown>, re: RegExp, msg: string): Promise<void> {
  try { await fn(); } catch (e) { assert(e instanceof FileFormatError && re.test(e.message), `${msg}: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`); return; }
  assert(false, `${msg}: did not throw`);
}

/** 样本 + 头里该有的每一种：外面的文件两份、链接来的材质、同一份文件里抄的、从别处追加来的、货架两层文件夹两样东西。 */
function headSample(): Sample & { readonly xr: string; readonly link: string; readonly f1: string; readonly f2: string } {
  const S = sample(opts({ devChecks: false }));
  let xr = "", link = "", f1 = "", f2 = "";
  step(S.c, "head rows", (s) => {
    xr = S.mint();
    const xrRow = addEntity(S.c, s, "common", xr, { external_file: { path: "lib/零件 库.catsup" } });
    addEntity(S.c, s, "common", S.mint(), { external_file: { path: "../共用/b.catsup" } });
    link = S.mint();
    addEntity(S.c, s, "common", link, { imports: { file: xrRow, remote_guid: "0000abcd-0000-4000-8000-000000000001", how: "link", as: "material" } });
    S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.geo2), remote_guid: S.geo, how: "append" });
    S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.mat), file: xrRow, remote_guid: "0000abcd-0000-4000-8000-000000000002", how: "append" });
    f1 = S.mint(); f2 = S.mint();
    const f1Row = addEntity(S.c, s, "common", f1, { shelf_folder: { parent_folder: null } });
    const f2Row = addEntity(S.c, s, "common", f2, { shelf_folder: { parent_folder: f1Row } });
    addEntity(S.c, s, "common", S.mint(), { shelf_item: { kind: "material", target: rowOf(S.c, "common", S.mat), folder: f2Row, order: 3 } });
    addEntity(S.c, s, "common", S.mint(), { shelf_item: { kind: "definition", target: rowOf(S.c, "common", S.geo), order: 0 } });
  });
  return { ...S, xr, link, f1, f2 };
}

/** headSample + 场景一个很长、不好压的名字（名字不进头，公共块就大了）。 */
function longNamed(): ReturnType<typeof headSample> {
  const S = headSample();
  let x = 12345;
  const junk = Array.from({ length: 60000 }, () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return String.fromCharCode(0x4e00 + ((x >>> 0) % 0x5000)); }).join("");
  step(S.c, "long name", (s) => { const n = S.c.table("common", "name"); for (let r = 0; r < n.end; r++) if (n.alive(r) && n.col("entity")[r] === rowOf(S.c, "common", S.scene)) n.set(s, "text", r, junk); });
  return S;
}

/** 整份打开、装上公共块，照表算出头该是什么（先后照文件里的行）。 */
async function expectedHead(bytes: Uint8Array): Promise<Omit<Head, "bytesRead" | "reads" | "fallbacks">> {
  const c = await opened(bytes);
  const t = (n: string) => c.table("common", n);
  const ent = t("entity");
  const g = (r: number) => ent.guid(r);
  const live = (n: string): number[] => { const x = t(n), out: number[] = []; for (let r = 0; r < x.end; r++) if (x.alive(r)) out.push(r); return out; };
  const own: { guid: string; kind: "definition" | "material" | "texture" }[] = [];
  for (const k of ["definition", "material", "texture"] as const) for (const r of live(k)) own.push({ guid: g(t(k).col("entity")[r]), kind: k });
  const im = t("imports");
  const opt = (x: ReturnType<typeof t>, col: string, r: number, f: () => string | null): string | null => (x.has(col)[r] ? f() : null);
  return {
    contract: CONTRACT, own,
    imports: live("imports").map((r) => ({
      entity: g(im.col("entity")[r]), file: opt(im, "file", r, () => g(im.col("file")[r])), remoteGuid: im.guidAt("remote_guid", r), how: im.text("how", r) as "link",
      as: opt(im, "as", r, () => im.text("as", r)) as "material" | null, stamp: opt(im, "stamp", r, () => im.text("stamp", r)), seal: opt(im, "seal", r, () => im.text("seal", r)),
    })),
    externalFiles: live("external_file").map((r) => ({ guid: g(t("external_file").col("entity")[r]), path: t("external_file").text("path", r) })),
    shelf: {
      folders: live("shelf_folder").map((r) => ({ guid: g(t("shelf_folder").col("entity")[r]), parent: opt(t("shelf_folder"), "parent_folder", r, () => g(t("shelf_folder").col("parent_folder")[r])) })),
      items: live("shelf_item").map((r) => {
        const x = t("shelf_item");
        return { guid: g(x.col("entity")[r]), target: g(x.col("target")[r]), kind: x.text("kind", r), folder: opt(x, "folder", r, () => g(x.col("folder")[r])), order: x.col("order")[r] };
      }),
    },
  };
}
const strip = (h: Head) => { const { bytesRead: _b, reads: _r, fallbacks: _f, ...rest } = h; return rest; };

describe("第 3 集刀 1b：公共块的头", () => {
  it("#H1 头的数组排在公共块最前面（照 COMMON_FIRST），后面接 padding；名字、明细不在头里", async () => {
    // 头的排法钉在这里：改了契约的表、头跟着变，这一条会红——看一眼是不是想要的，再改这里
    eq(COMMON_FIRST.join(" "), "definition.entity material.entity texture.entity uv_layout.entity imports.entity imports.file imports.how.end imports.as.end imports.stamp.end imports.seal.end " +
      "external_file.entity external_file.path.end shelf_folder.entity shelf_folder.parent_folder shelf_item.entity shelf_item.kind.end shelf_item.target shelf_item.folder shelf_item.order " +
      "entity.guid entity.absent imports.file.has imports.remote_guid imports.how.bytes imports.as.bytes imports.as.has imports.stamp.bytes imports.stamp.has imports.seal.bytes imports.seal.has " +
      "external_file.path.bytes shelf_folder.parent_folder.has shelf_item.kind.bytes shelf_item.folder.has", "COMMON_FIRST");
    const S = headSample();
    const m = await unzip(await saved(S.c));
    const common = m.get(COMMON_PATH)!;
    const h = parseHeader(common, common.length);
    const order = [...h.arrays.values()].sort((a, b) => a.begin - b.begin).map((a) => a.name);
    const front = COMMON_FIRST.filter((n) => h.arrays.has(n));
    assert(front.length >= 20, `head arrays written: ${front.join(" ")}`);
    eq(order.slice(0, front.length).join(" "), front.join(" "), "the head comes first, in COMMON_FIRST order");
    const after = order[front.length];
    const frontBytes = front.reduce((n, a) => n + h.arrays.get(a)!.end - h.arrays.get(a)!.begin, 0);
    assert(frontBytes % 8 === 0 ? after !== PADDING : after === PADDING, `after the head: ${after} (head ${frontBytes} bytes)`);
    for (const n of order.slice(front.length)) assert(!COMMON_FIRST.includes(n), `${n} is a head array but sits after the head`);
    const late = order.filter((n) => /^(name|material_slot|layout_slot|guide_[a-z]+)\./.test(n));
    assert(late.length >= 3, `names and listings are written: ${late.join(" ")}`);
    for (const n of late) assert(order.indexOf(n) >= front.length, `${n} sits in the head`);
  });

  it("#H2 readHead 读出来的和整份打开看到的一样；本库存的文件不用退回去读目录", async () => {
    const S = headSample();
    const bytes = await saved(S.c);
    const got = await head(bytes);
    const want = await expectedHead(bytes);
    eq(JSON.stringify(strip(got)), JSON.stringify(want), "head = what a full open sees");
    eq(got.fallbacks, 0, "walked the local headers");
    eq(got.contract, CONTRACT, "contract");
    eq(got.imports.length, 3, "imports rows");
    eq(got.externalFiles.length, 2, "external files");
    eq(got.shelf.folders.length + got.shelf.items.length, 4, "shelf rows");
    assert(got.own.some((o) => o.guid === S.geo && o.kind === "definition") && got.own.some((o) => o.guid === S.mat && o.kind === "material") && got.own.some((o) => o.guid === S.tex && o.kind === "texture"), "own lists definitions, materials, textures");
    assert(!got.own.some((o) => o.guid === S.link), "a linked thing is not own");
    eq(got.shelf.folders.find((f) => f.guid === S.f2)!.parent, S.f1, "folder parent");
  });

  it("#H3 只读包最前面一段：公共块很大（名字长）时，读的字节远少于公共块，不碰后面的块", async () => {
    const bytes = await saved(longNamed().c);
    const src = memorySource(bytes);
    const got = await readHead(src, { codec: nodeZipCodec });
    const z = await (await import("../lib/binary-layout/index.ts")).ZipReader.open(memorySource(bytes), nodeZipCodec);
    const ce = z.info(COMMON_PATH);
    const commonEnd = ce.headerAt + 30 + COMMON_PATH.length + ce.compressedSize;
    assert(ce.compressedSize > 100_000, `common is big (${ce.compressedSize} bytes compressed)`);
    assert(got.bytesRead < ce.compressedSize / 8, `read ${got.bytesRead} bytes for a ${ce.compressedSize}-byte common block`);
    for (const [o, l] of src.reads) assert(o + l <= commonEnd, `read ${o}+${l} goes past the common block (ends at ${commonEnd})`);
    eq(got.bytesRead, src.reads.reduce((n, [, l]) => n + l, 0), "bytesRead counts every read");
    eq(got.reads, src.reads.length, "reads");
    eq(JSON.stringify(strip(got)), JSON.stringify(await expectedHead(bytes)), "still the same head");
  });

  it("#H4 第一个条目不是清单 = 退回去读文件末尾的目录，读出来一样（fallbacks = 1）", async () => {
    const bytes = await saved(headSample().c);
    const m = await unzip(bytes);
    const swapped = new Map([[COMMON_PATH, m.get(COMMON_PATH)!], ...[...m].filter(([p]) => p !== COMMON_PATH)]);
    const re = await zipOf(swapped);
    const got = await head(re);
    eq(got.fallbacks, 1, "fell back to the directory");
    eq(JSON.stringify(strip(got)), JSON.stringify(strip(await head(bytes))), "same head");
    // 第二个不是公共块，也退
    const thumbFirst = new Map([[MANIFEST_PATH, m.get(MANIFEST_PATH)!], ["thumbnail.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], ...[...m].filter(([p]) => p !== MANIFEST_PATH)]);
    eq((await head(await zipOf(thumbFirst))).fallbacks, 1, "second entry is not the common block");
    // 不是 zip / 没有清单：读不懂，明说
    await throwsAsync(() => head(new Uint8Array(100)), /not a project file/, "not a zip");
    await throwsAsync(async () => head(await zipOf(new Map([[COMMON_PATH, m.get(COMMON_PATH)!]]))), /no manifest\.json/, "no manifest");
  });

  it("#H5 头里的值不认识、契约号不对 = 读不懂（FileFormatError），不猜、不跳过", async () => {
    const bytes = await saved(headSample().c);
    const lonk = await rezip(bytes, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (t) => {
      const b = t.get("imports.how.bytes")!;
      const txt = new TextDecoder().decode(b.data as Uint8Array).replace("link", "lonk");
      t.set("imports.how.bytes", { dtype: "U8", shape: [b.shape[0]], data: new TextEncoder().encode(txt) } as Tensor);
    })));
    await throwsAsync(() => head(lonk), /imports\.how row \d+ is "lonk", not one of link \/ embed \/ append/, "unknown how");
    const old = await rezip(bytes, (m) => {
      const j = JSON.parse(new TextDecoder().decode(m.get(MANIFEST_PATH)!));
      j.contract = CONTRACT - 1;
      m.set(MANIFEST_PATH, new TextEncoder().encode(JSON.stringify(j)));
    });
    await throwsAsync(() => head(old), new RegExp(`contract ${CONTRACT - 1}`), "old contract");
    const outOfRange = await rezip(bytes, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (t) => {
      const e = t.get("material.entity")!;
      t.set("material.entity", { ...e, data: Int32Array.from(e.data as Int32Array, () => 99999) } as Tensor);
    })));
    await throwsAsync(() => head(outOfRange), /material\.entity row 0 points at entity row 99999/, "kind column out of range");
  });

  it("#H6 老的排法（头的数组没排在前面）照样读得出来，只是要多解", async () => {
    const bytes = await saved(longNamed().c);   // 名字长：老的排法里名字的字节排在货架的数组前面
    const reordered = await rezip(bytes, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, () => {})));   // 官方库的排法，没有 first
    const c = (await unzip(reordered)).get(COMMON_PATH)!;
    const h = parseHeader(c, c.length);
    const firstName = [...h.arrays.values()].sort((a, b) => a.begin - b.begin)[0].name;
    assert(firstName !== COMMON_FIRST[0], `the rewritten block does not start with the head (${firstName})`);
    const a = await head(bytes), b = await head(reordered);
    eq(JSON.stringify(strip(b)), JSON.stringify(strip(a)), "same head");
    assert(b.bytesRead > a.bytesRead * 4, `old order reads ${b.bytesRead}, new ${a.bytesRead}`);
  });
});

// ───────────── 写出来的先后 ─────────────

/**
 * 同一份内容的两种做法：a 照顺序加；b 倒着加、中间加了又删、属性表的行另起一步换个顺序加、明细的行换顺序。
 * GUID 一样（guidSeq 定的），所以内容一样。
 */
async function built(way: "a" | "b"): Promise<{ c: ProjectFile; bytes: Uint8Array; scene: string; d1: string; d2: string }> {
  const c = ProjectFile.create(opts({ mintGuid: guidSeq(31) }));
  let scene = "", d1 = "", d2 = "";
  step(c, "base", (s) => { scene = c.addScene(s); d1 = c.addDefinition(s, { kind: "empty", livesIn: scene }); d2 = c.addDefinition(s, { kind: "empty", livesIn: scene }); });
  const G = guidSeq(500);
  const mats = [G(), G(), G(), G()], pg = [G(), G(), G(), G(), G(), G()], extra = G(), extraPart = G();
  const b = way === "b";
  step(c, "materials", (s) => {
    for (const i of b ? [3, 1, 2, 0] : [0, 1, 2, 3]) {
      if (b && i === 2) addEntity(c, s, "common", extra, { material: { color: [0, 0, 0] } });
      addEntity(c, s, "common", mats[i], { material: { color: [i / 4, 0.5, 0.5] }, name: { text: `材质 ${i}` } });
    }
  });
  if (b) step(c, "drop extra", (s) => c.deleteEntity(s, "common", rowOf(c, "common", extra)));
  const d1Row = rowOf(c, "common", d1);
  step(c, "slots and guides", (s) => {
    for (const k of b ? [2, 0, 1] : [0, 1, 2]) c.table("common", "material_slot").addRow(s, { entity: d1Row, code: k, material: rowOf(c, "common", mats[k]) });
    const P = [[1000, 0, 0], [0, 2000, 0], [1000, 0, 0], [0, 0, -5]];
    for (const k of b ? [3, 2, 1, 0] : [0, 1, 2, 3]) c.table("common", "guide_point").addRow(s, { entity: d1Row, point: P[k] });
  });
  const IN_OF: readonly (readonly [string, string])[] = [[scene, d1], [scene, d2], [d1, d2], [scene, d1], [d1, d2], [scene, d2]];
  const PB = partsBlock(scene);
  if (!b) step(c, "parts", (s) => { for (let i = 0; i < 6; i++) addPart(c, s, IN_OF[i][0], IN_OF[i][1], { position: { xyz: [i * 1000, 0, 0] }, ...(i % 2 ? { name: { text: `部件 ${i}` } } : {}) }, {}, { guid: pg[i] }); });
  else {
    step(c, "parts", (s) => {
      addPart(c, s, d1, d2, {}, {}, { guid: extraPart });
      for (let i = 5; i >= 0; i--) addPart(c, s, IN_OF[i][0], IN_OF[i][1], {}, {}, { guid: pg[i] });
    });
    step(c, "drop extra part", (s) => c.deleteEntity(s, PB, rowOf(c, PB, extraPart)));
    step(c, "positions", (s) => { for (const i of [2, 0, 5, 1, 4, 3]) c.table(PB, "position").addRow(s, { entity: rowOf(c, PB, pg[i]), xyz: [i * 1000, 0, 0] }); });
    step(c, "names", (s) => { for (const i of [5, 1, 3]) c.table(PB, "name").addRow(s, { entity: rowOf(c, PB, pg[i]), text: `部件 ${i}` }); });
  }
  eq(c.check().length, 0, `${way}: ${JSON.stringify(c.check())}`);
  return { c, bytes: await saved(c), scene, d1, d2 };
}

/** 一块 .safetensors 里一个数组（没有 = null）。 */
function arr(block: Uint8Array, name: string): Tensor | null {
  const h = parseHeader(block, block.length);
  return h.arrays.has(name) ? tensorAt(block, h, name) : null;
}
const hex = (d: Uint8Array, r: number): string => Array.from(d.subarray(r * 16, r * 16 + 16), (x) => x.toString(16).padStart(2, "0")).join("");

describe("第 3 集刀 1b：存盘时按归谁排", () => {
  it("#O1 同样的内容不管怎么改出来的，存出来的字节一样；内容不一样就不一样", async () => {
    const a = await built("a"), b = await built("b");
    if (!sameBytes(a.bytes, b.bytes)) {
      const ma = await unzip(a.bytes), mb = await unzip(b.bytes);
      const diff = [...ma.keys()].filter((p) => !mb.has(p) || !sameBytes(ma.get(p)!, mb.get(p)!));
      assert(false, `different bytes in: ${diff.join(", ")}`);
    }
    // 内存里的行没挪：b 存盘前后每一行的 GUID 一样
    const ent = b.c.table("common", "entity");
    const before: string[] = [];
    for (let r = 0; r < ent.end; r++) before.push(ent.alive(r) ? ent.guid(r) : "-");
    await saved(b.c);
    const after: string[] = [];
    for (let r = 0; r < ent.end; r++) after.push(ent.alive(r) ? ent.guid(r) : "-");
    eq(after.join(","), before.join(","), "rows in memory did not move");
    // 改一个颜色：字节就不一样
    const c2 = await opened(a.bytes);
    step(c2, "tint", (s) => { const m = c2.table("common", "material"); for (let r = 0; r < m.end; r++) if (m.alive(r)) { m.set(s, "color", r, [0.9, 0.9, 0.9]); break; } });
    assert(!sameBytes(await saved(c2), a.bytes), "different content, different bytes");
  });

  it("#O2 部件按在哪个定义里分到一起；明细按归谁、槽按代号、参考点照值", async () => {
    const { bytes, scene } = await built("b");
    const m = await unzip(bytes);
    const pb = m.get(defaultBlockPath("parts", scene))!;
    assert(pb, "parts block");
    const guid = arr(pb, "entity.guid")!.data as Uint8Array, absent = arr(pb, "entity.absent")?.data as Uint8Array | undefined;
    const pe = arr(pb, "part.entity")!.data as Int32Array, pin = arr(pb, "part.in")!.data as Int32Array;
    const rows = guid.length / 16;
    const groupOf = new Map<number, string>();
    for (let k = 0; k < pe.length; k++) groupOf.set(pe[k], hex(guid, pin[k]));
    const key = (r: number): readonly [string, string] => [groupOf.get(r) ?? "", hex(guid, r)];   // 不是部件的行组是空的，排最前
    for (let r = 1; r < rows; r++) {
      const [ga, ia] = key(r - 1), [gb, ib] = key(r);
      assert(ga < gb || (ga === gb && ia < ib), `entity rows ${r - 1}, ${r} out of order: ${ga}|${ia} / ${gb}|${ib}`);
    }
    for (let r = 0; r < rows; r++) if (!groupOf.has(r)) assert(absent?.[r] === 1, `row ${r}: only placeholders sit in the empty group`);
    for (let k = 1; k < pe.length; k++) assert(pe[k - 1] < pe[k], "part rows follow their entity rows");
    const common = m.get(COMMON_PATH)!;
    const se = arr(common, "material_slot.entity")!.data as Int32Array, sc = arr(common, "material_slot.code")!.data as Int32Array;
    for (let k = 1; k < se.length; k++) assert(se[k - 1] < se[k] || (se[k - 1] === se[k] && sc[k - 1] < sc[k]), `slot rows ${k - 1}, ${k}: owner then code`);
    eq(Array.from(sc).join(","), "0,1,2", "codes in order");
    const gp = arr(common, "guide_point.point")!.data as Int32Array;
    const pts = Array.from({ length: gp.length / 3 }, (_, i) => Array.from(gp.subarray(i * 3, i * 3 + 3)).join(" "));
    eq(pts.join(" | "), "0 0 -5 | 0 2000 0 | 1000 0 0 | 1000 0 0", "guide points by value");
  });

  it("#O3 改了又改回来再存：公共块逐字节一样，戳一样；连存两次一样", async () => {
    const { bytes } = await built("a");
    const c = await opened(bytes);
    let row = -1, was: number[] = [];
    step(c, "tint", (s) => { const m = c.table("common", "material"); for (let r = 0; r < m.end; r++) if (m.alive(r)) { row = r; const col = m.col("color"); was = [col[r * 3], col[r * 3 + 1], col[r * 3 + 2]]; m.set(s, "color", r, [0.9, 0.1, 0.1]); break; } });
    step(c, "untint", (s) => c.table("common", "material").set(s, "color", row, was));
    const again = await saved(c);
    const x = (await unzip(bytes)).get(COMMON_PATH)!, y = (await unzip(again)).get(COMMON_PATH)!;
    eq(stampOfBytes(y), stampOfBytes(x), "same stamp for the common block");
    assert(sameBytes(again, bytes), "whole file the same");
    assert(sameBytes(await saved(c), again), "saving twice gives the same bytes");
  });
});
