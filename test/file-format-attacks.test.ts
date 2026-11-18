// 数据层 lib/file-format：攻击清单文件那一组（第 2 集刀 3 第一段；施工单 ai-docs/20261117-episode2-base-workorder.md
// 第八节 25–32、附 37 / 43 / 47 / 48、第十六节 55–73，第十八节、第十九节改过的 29 / 30 / 42；第二十节 74–77 = 第二段甲）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段甲起存盘也跑契约的自检（第二十节第 4 条）：要一份「读的时候该拒」的坏文件，用 withRawTrees 绕过存盘把那一块直接编码塞进去。
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的 ProjectFile（来源 = memorySource、去处 = memorySink）；路径在 workpiece/ 下；
// 存盘不记「存过了」（回执 + markSaved，第 62 条改字）；桌面条目照来源欠着，adopt 之后才换（第 76 条）；读的路也查规矩，毛病进 issues()（第二十八节）；
// 新加第 78–82、84、87、88、90–94、96、97 条（83 在 file-format-guard.test.ts；89、95 和改字的 22、35 在 lib/undo-tables 那一层）。
// 第三十三节（edited by Claude Opus 5.5 2026-11-17）：存盘不去看没改过的块——27 改字、74 翻过来，新加 98–101。
// 随机的那一段不在这里：node test/file-format-random.ts（单独一段，不算标准测试）。
import { describe, it, eq, assert } from "./runner.mjs";
import {
  AdoptMismatchError, BlockFormatError, BlockMissingError, COMMON_PATH, ContractError, FileFormatError, MANIFEST_PATH, NAMES_FIRST, NOT_LOADED, NotLoadedError, THUMBNAIL_PATH,
  ProjectFile, defaultBlockPath, encodeTablesBlock, stampOfBytes, type ContractIssue, type FileEvent,
  type BlockId,
} from "../lib/file-format/index.ts";
import { SourceReadError, ZipReader, memorySink, memorySource, parseHeader, readSafetensors, type ByteSink, type ByteSource, type Tensor } from "../lib/binary-layout/index.ts";
import { LockedError, WORKBENCH_KIND, type Step, type TableDecl } from "../lib/undo-tables/index.ts";
import {
  addEntity, addObject, alignmentProblems, canon, editSafetensors, entrySpans, guidSeq, handBack, makeGeometryBlock, nodeZipCodec, openBytes, opts, rawEntries,
  rezip, rowOf, sameBytes, sample, saveBytes, saved, unzip,
  geoBlock, texBlock, treeBlock,
} from "./file-format/kit.ts";

// ───────────── 小工具 ─────────────

const open = (bytes: Uint8Array, dev = true): Promise<ProjectFile> => openBytes(bytes, { dev });
const TP = (id: string): string => defaultBlockPath("tree", id);
const GP = (id: string): string => defaultBlockPath("geometry", id);
async function throws(fn: () => unknown, what: RegExp | ((e: unknown) => boolean), msg: string): Promise<unknown> {
  try { await fn(); } catch (e) {
    const ok = typeof what === "function" ? what(e) : what.test(e instanceof Error ? e.message : String(e));
    assert(ok, `${msg}: threw the wrong thing: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    return e;
  }
  throw new Error(`${msg}: did not throw`);
}
/** 一步：fn 里改，落定。 */
function step(c: ProjectFile, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
/** 删一个实体：先删它在这一块里的组件行，再删它。 */
function dropEntity(c: ProjectFile, s: Step, block: BlockId, guid: string): void {
  const row = rowOf(c, block, guid);
  for (const t of c.doc.block(block)!.tables.values()) {
    if (t.name === "entity") continue;
    const e = t.col("entity");
    for (let r = 0; r < t.end; r++) if (t.alive(r) && e[r] === row) t.deleteRow(s, r);
  }
  c.table(block, "entity").deleteRow(s, row);
}
/** 内容回到原样、记号换了：加一行、下一步删掉（撤销会把记号也放回去，存盘就照抄了，测不到重新编码）。 */
async function touch(c: ProjectFile, block: BlockId, mint: () => string): Promise<void> {
  await c.load(block);
  const t = c.table(block, "entity");
  let r = -1;
  step(c, "touch", (s) => { r = t.addRow(s, { guid: mint(), absent: 1 }); });
  step(c, "untouch", (s) => { t.deleteRow(s, r); });
}
const codes = (issues: readonly ContractIssue[]): string => [...new Set(issues.map((i) => i.code))].sort().join(",");
const issueOn = (issues: readonly ContractIssue[], code: string, entity?: string): boolean => issues.some((i) => i.code === code && (entity === undefined || i.entity === entity));
const names = async (c: ProjectFile, id: BlockId): Promise<string[]> => (await c.directory(id)).arrays.map((a) => a.name);
const DESK = new Map([["workbench/desk.json", new TextEncoder().encode('{"settings":{"unit_system":"mm"}}\n')]]);
const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
async function entryInfo(bytes: Uint8Array, path: string) { return (await ZipReader.open(memorySource(bytes), nodeZipCodec)).info(path); }
const manifestEdit = (bytes: Uint8Array, f: (j: Record<string, unknown> & { conventions: Record<string, unknown> }) => void): Promise<Uint8Array> =>
  rezip(bytes, (m) => { const j = JSON.parse(dec(m.get(MANIFEST_PATH)!)); f(j); m.set(MANIFEST_PATH, enc(JSON.stringify(j))); });

/** 坏文件：good = 坏之前存好的；把 c 里这几棵树现在的样子直接编码塞进去（不经存盘的自检）。别的块不能变过。 */
function withRawTrees(good: Uint8Array, c: ProjectFile, trees: readonly string[]): Promise<Uint8Array> {
  return rezip(good, (m) => { for (const id of trees) m.set(TP(id), encodeTablesBlock(c.doc.block(treeBlock(id))!, { what: `tree ${id}` })); });
}

/** 样本存一次：带一份桌面状态。 */
async function base() { const S = sample(); const bytes = await saved(S.c, DESK); return { ...S, bytes }; }

/** 一个物件很多、几何很大、还有一张 3 MiB 存着不压的图的文件（按范围读、按段抄用）。 */
/** 现造的大文件（#77、#78、#81、#87、#101 共用一份：只读它的字节和 GUID，不改它）。 */
let bigOnce: ReturnType<typeof buildBig> | null = null;
const bigFile = (): ReturnType<typeof buildBig> => (bigOnce ??= buildBig());
async function buildBig() {
  const S = sample();
  let big = "", pic = "";
  const noise = new Uint8Array(3 << 20);
  for (let i = 0, x = 12345; i < noise.length; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; noise[i] = x >>> 24; }
  step(S.c, "big", (s) => {
    big = S.c.addGeometry(s, "mesh", makeGeometryBlock(20000, [S.mat], 7));
    pic = S.c.addTexture(s, { value: "color", content: "paint", media_type: "image/png", ext: "png", bytes: noise });
    for (let i = 0; i < 3000; i++) addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, rotation: { axis: [0, 0, 1], angle: 1 + (i % 179) }, scale: { xyz: [1 + (i % 3), 2, 2] }, name: { text: `物体 ${i}` } }, { "use_geometry.geometry": i % 2 ? S.geo : big, "in_layer.layer": S.layer });
    for (let i = 0; i < 6; i++) addObject(S.c, s, S.scene2, S.mint(), S.scene2, { position: { xyz: [i, 0, 0] } }, { "place_tree.tree": S.scene });
  });
  return { ...S, big, pic, bytes: await saved(S.c, DESK) };
}

/** 能在一个范围上出错的来源。failIn = [从, 到)，读到和它相交的那一段 = 拒。 */
function switchable(bytes: Uint8Array): ByteSource & { failIn: readonly [number, number] | null; readonly reads: readonly (readonly [number, number])[] } {
  const inner = memorySource(bytes);
  const s = {
    failIn: null as readonly [number, number] | null,
    reads: inner.reads,
    size: inner.size,
    read(o: number, l: number): Promise<Uint8Array> {
      const f = s.failIn;
      if (f && o < f[1] && o + l > f[0]) return Promise.reject(new Error("the disk went away"));
      return inner.read(o, l);
    },
  };
  return s;
}
const overlaps = (r: readonly [number, number], span: readonly [number, number]): boolean => r[0] < span[1] && r[0] + r[1] > span[0];

describe("数据层 lib/file-format · 攻击清单 · 文件", () => {
  it("#25 带着空位、互相指的行号存盘 → 读回来行号排紧了，引用都对", async () => {
    const S = sample();
    step(S.c, "gaps", (s) => {
      dropEntity(S.c, s, treeBlock(S.scene), S.objs[2]);
      const nm = S.c.table("common", "name");
      for (let r = 0; r < nm.end; r++) if (nm.alive(r) && nm.text("text", r) === "层 1") nm.deleteRow(s, r);
    });
    const before = await canon(S.c);
    const c2 = await open(await saved(S.c));
    eq(await canon(c2), before);
    for (const id of ["common", treeBlock(S.scene), treeBlock(S.scene2)]) for (const t of c2.doc.block(id)!.tables.values()) eq(t.end, t.count, `${id}.${t.name} packed`);
    const par = c2.table(treeBlock(S.scene), "parent"), e = par.col("entity"), p = par.col("parent");
    let seen = false;
    for (let r = 0; r < par.end; r++) if (c2.table(treeBlock(S.scene), "entity").guid(e[r]) === S.objs[1]) { eq(c2.table(treeBlock(S.scene), "entity").guid(p[r]), S.objs[0]); seen = true; }
    assert(seen, "child found");
  });

  it("#26 零行的表不写进文件；读回来是空的", async () => {
    const { bytes, scene2 } = await base();
    const c = await open(bytes);
    for (const n of await names(c, "common")) assert(!/^(mirror|smooth_default|shelf_folder|shelf_item|uv_layout|parent|position)\./.test(n), `common has ${n}`);
    for (const n of await names(c, treeBlock(scene2))) assert(!/^(hidden|scale|rotation|use_geometry|in_layer)\./.test(n), `scene2 has ${n}`);
    await c.loadAll();
    for (const t of ["mirror", "smooth_default", "shelf_item", "uv_layout"]) eq(c.table("common", t).count, 0, t);
    eq(c.table(treeBlock(scene2), "hidden").count, 0);
  });

  it("#27（第三十七节翻）人的数组、不认识的说明、不认识的文件、清单里不认识的键 → 列进名单；存盘一律原样带着，改过的块也带", async () => {
    const { bytes, scene, mint } = await base();
    const tp = TP(scene);
    const odd = await rezip(bytes, (m) => {
      m.set("extra/notes.txt", enc("hi"));
      m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; }));
      m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (t) => { t.set("weather.rain", { dtype: "I32", shape: [1], data: new Int32Array([3]) }); }));
      m.set(MANIFEST_PATH, enc(dec(m.get(MANIFEST_PATH)!).replace(/\}\s*$/, `,\n  "mood": {"sky": "sunny", "n": [1, 2.50]}\n}\n`)));   // 原来的字：2.50 不许变成 2.5
    });
    const c = await open(odd);
    const l0 = c.custom();
    const has = (kind: string, name: string, block?: string | null) => c.custom().items.some((i) => i.kind === kind && i.name === name && (block === undefined || i.block === block));
    assert(has("entry", "extra/notes.txt", null) && has("manifest-key", "mood", null) && has("other-array", "weather.rain", "common"), JSON.stringify(l0.items));
    assert(/weather\.entity/.test(l0.items.find((i) => i.name === "weather.rain")!.note), "the note says why it is not a person's table");
    assert(!has("other-array", "future.thing") && l0.unread >= 1, `the tree is not read yet: unread ${l0.unread}`);
    await c.loadAll();
    assert(has("other-array", "future.thing", treeBlock(scene)) && has("metadata", "future.key", treeBlock(scene)) && c.custom().unread === 0, JSON.stringify(c.custom()));
    eq(await canon(c, { program: true }), await canon(await open(bytes), { program: true }));
    // 装了、什么都没改就存：块原样抄；条目、清单的键原样带着（清单的值是原来的字）
    const plain = await saved(c);
    const out0 = await unzip(plain), raw0 = await rawEntries(plain), rawOdd = await rawEntries(odd);
    assert(sameBytes(out0.get("extra/notes.txt")!, enc("hi")) && sameBytes(raw0.get("extra/notes.txt")!, rawOdd.get("extra/notes.txt")!), "unknown file copied as it was");
    assert(dec(out0.get(MANIFEST_PATH)!).includes(`"mood": {"sky": "sunny", "n": [1, 2.50]}`), dec(out0.get(MANIFEST_PATH)!));
    for (const p of [tp, COMMON_PATH]) assert(sameBytes(raw0.get(p)!, rawOdd.get(p)!), `${p} untouched → copied as it is`);
    // 改到那两块再存：照样带着
    step(c, "edit both", (s) => { addObject(c, s, scene, mint(), scene, { name: { text: "新的" } }); addEntity(c, s, "common", mint(), { layer: { visible: 1 } }); });
    const r = await saveBytes(c);
    assert(r.stats.encoded.includes(treeBlock(scene)) && r.stats.encoded.includes("common"), JSON.stringify(r.stats));
    const out = await unzip(r.bytes);
    assert(sameBytes(out.get("extra/notes.txt")!, enc("hi")), "unknown file still there");
    const tt = readSafetensors(out.get(tp)!), ct = readSafetensors(out.get(COMMON_PATH)!);
    eq(Array.from(tt.tensors.get("future.thing")!.data as Float64Array).join(","), "1,2", "the person's array rides along");
    eq(tt.header.meta["future.key"], "x", "unknown meta rides along");
    eq(Array.from(ct.tensors.get("weather.rain")!.data as Int32Array).join(","), "3", "the person's common array rides along");
    assert(dec(out.get(MANIFEST_PATH)!).includes('"mood"'), "unknown manifest key rides along");
    eq(await canon(await open(r.bytes), { program: true }), await canon(c, { program: true }));
    // 人点了「这一次不写」：清单的键、条目才没有；点了一个没有的 = 拒存
    await throws(() => saveBytes(c, { drop: ["file:nope.txt"] }), /names nothing the file carries/, "drop must name something");
    const r2 = await saveBytes(c, { drop: ["file:extra/notes.txt", "manifest:mood"] });
    const out2 = await unzip(r2.bytes);
    assert(!out2.has("extra/notes.txt") && !dec(out2.get(MANIFEST_PATH)!).includes("mood"), "dropped on request");
    assert(readSafetensors(out2.get(tp)!).tensors.has("future.thing"), "dropping file-level things leaves the blocks alone");
  });

  it("#28 契约的号比自己新 → 明说打不开", async () => {
    const { bytes } = await base();
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.contract = 4; })), /contract 4, newer than this program/, "newer contract");
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.contract = 2; })), /contract 2; this program reads contract 3 only/, "older contract");
    await throws(async () => open(await rezip(bytes, (m) => m.delete(MANIFEST_PATH))), /no manifest\.json/, "no manifest");
  });

  it("#29（十八节改）断掉的引用 → 读得进来，标成断的；存、再读，还是断的，GUID 没变", async () => {
    const S = sample();
    const ghost = "deadbeef-0000-4000-8000-000000000001";
    step(S.c, "ghost", (s) => { addObject(S.c, s, S.scene, S.mint(), S.scene, {}, { "use_geometry.geometry": ghost }); });
    eq(S.c.resolve(ghost), null);
    const c2 = await open(await saved(S.c));
    eq(c2.resolve(ghost), null);
    await c2.load(treeBlock(S.scene));
    assert(rowOf(c2, treeBlock(S.scene), ghost) >= 0, "absent row kept");
    eq(c2.check().length, 0, "a broken reference is not a contract problem");
    eq(c2.issues().length, 0, "nor a problem found on reading");
    const c3 = await open(await saved(c2));
    eq(await canon(c3), await canon(S.c));
    assert((await canon(c3)).includes(`absent:${ghost}`), "still broken, same GUID");
  });

  it("#30（十九节改）整份换掉一份几何再存 → 别的块的字节和上次一模一样，而且是抄的", async () => {
    const { bytes, geo } = await base();
    const c = await open(bytes);
    await c.load(geoBlock(geo));
    const orig = c.bytesOf(geoBlock(geo)).slice();
    step(c, "replace", (s) => c.replaceGeometry(s, geo, makeGeometryBlock(9, [], 7)));
    const r = await saveBytes(c);
    eq(r.stats.encoded.join(","), geoBlock(geo));
    eq(r.stats.copied.length, c.blocks().length - 1, `copied: ${r.stats.copied}`);
    const a = await rawEntries(bytes), b = await rawEntries(r.bytes);
    for (const [p, raw] of a) if (p !== GP(geo)) assert(b.has(p) && sameBytes(raw, b.get(p)!), `${p} unchanged`);
    assert(!sameBytes(a.get(GP(geo))!, b.get(GP(geo))!), "the geometry changed");
    assert(!!c.doc.timeline.undo(), "undo");
    assert(sameBytes(c.bytesOf(geoBlock(geo)), orig), "undo gives back the old geometry byte for byte");
    assert(sameBytes(await saved(c), bytes), "and the file is the old file again");
  });

  it("#30b 结构不对的几何的块换不进来、加不进来（纯函数的自检，什么都没动）", async () => {
    const { bytes, geo } = await base();
    const c = await open(bytes);
    await c.load(geoBlock(geo)); await c.load("common");
    const bad = editSafetensors(makeGeometryBlock(4), (t) => { const e = t.get("edge.point")!; (e.data as Int32Array)[3] = 999; });
    const depth = c.doc.timeline.depth;
    const s = c.doc.begin({ name: "bad" });
    await throws(() => c.replaceGeometry(s, geo, bad), (e) => e instanceof ContractError && /edge\.point/.test(e.message), "replace with a broken package");
    await throws(() => c.addGeometry(s, "mesh", bad), (e) => e instanceof ContractError, "add a broken package");
    s.cancel();
    eq(c.doc.timeline.depth, depth);
    assert(sameBytes(await saved(c, DESK), bytes), "nothing changed");
  });

  it("#31 读回再存逐字节一样：空名字、中文和表情符号、全是零的 GUID", async () => {
    const S = sample();
    step(S.c, "names", (s) => {
      addEntity(S.c, s, "common", "00000000-0000-0000-0000-000000000000", { layer: { visible: 0 }, name: { text: "" } });
      addEntity(S.c, s, "common", S.mint(), { layer: { visible: 1 }, name: { text: "中文名字 🐱‍👤 émoji\u0000尾" } });
    });
    const b1 = await saved(S.c);
    const c2 = await open(b1);
    await touch(c2, "common", guidSeq(9));
    for (const id of [S.scene, S.scene2]) await touch(c2, treeBlock(id), guidSeq(10));
    const r = await saveBytes(c2);
    assert(r.stats.encoded.includes("common") && r.stats.encoded.includes(treeBlock(S.scene)), `re-encoded: ${r.stats.encoded}`);
    assert(sameBytes(r.bytes, b1), "same bytes after a real re-encode");
    eq(await canon(await open(r.bytes)), await canon(S.c));
  });

  it("#32 数的边角：负零、32 位整数的最大最小值存得进读得回；NaN 进不来；摆放超出 32 位 = 明说存不了", async () => {
    const S = sample(opts({ devChecks: false }));
    step(S.c, "edges", (s) => {
      addEntity(S.c, s, "common", S.mint(), { material: { color: [-0, 0.5, 1] } });
      addEntity(S.c, s, "common", S.mint(), { uv_layout: { width: 2147483647, height: -2147483648, cells_per_meter: -0, fit: "x", freed: [2147483647, -2147483648, 0] } });
      addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [2147483647, -2147483648, 0] } });
    });
    const c2 = await open(await saved(S.c));
    eq(await canon(c2), await canon(S.c));
    const t = c2.table("common", "material");
    let negZero = false;
    for (let r = 0; r < t.end; r++) if (Object.is(t.col("color")[r * 3], -0)) negZero = true;
    assert(negZero, "-0 survives in an f64 column");
    const c3 = await open(await saved(S.c));
    await c3.load("common");
    await throws(() => { const s = c3.doc.begin({ name: "nan" }); try { addEntity(c3, s, "common", S.mint(), { material: { color: [NaN, 0, 0] } }); s.commit(); } finally { if (c3.doc.openStep) c3.doc.openStep.cancel(); } }, /nan|NaN|not a number/i, "NaN");
    step(S.c, "big", (s) => { addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [0, 2147483648, 0] } }); });
    await throws(() => saved(S.c), /position.*xyz.*row|xyz.*row/, "out of the 32-bit range");
    eq(S.c.doc.isDirty(), true, "a refused save leaves the file dirty");
  });

  it("#37 同样的内容走两条历史 → 各自 表 → 字节 → 表 逐格相等，各自再存一次字节不变", async () => {
    const g = ["11111111-0000-4000-8000-000000000001", "11111111-0000-4000-8000-000000000002", "11111111-0000-4000-8000-000000000003"];
    const build = (order: number[], detour: boolean): ProjectFile => {
      const c = ProjectFile.create(opts({ mintGuid: guidSeq(77) }));
      step(c, "a", (s) => { for (const i of order) addEntity(c, s, "common", g[i], { layer: { visible: i % 2 }, name: { text: `L${i}` } }); });
      if (detour) {
        step(c, "b", (s) => { addEntity(c, s, "common", "22222222-0000-4000-8000-000000000009", { layer: { visible: 1 } }); });
        step(c, "c", (s) => dropEntity(c, s, "common", "22222222-0000-4000-8000-000000000009"));
      }
      return c;
    };
    const A = build([0, 1, 2], false), B = build([2, 0, 1], true);
    eq(await canon(A), await canon(B));
    for (const c of [A, B]) {
      const b1 = await saved(c);
      const c2 = await open(b1);
      eq(await canon(c2), await canon(c));
      await touch(c2, "common", guidSeq(5));
      assert(sameBytes(await saved(c2), b1), "re-save gives the same bytes");
    }
  });

  it("#42（十八节改）占位的实体带着组件 → 契约的自检报出来；读这样的文件 = 读得到、毛病进 issues()、不能装成能改的", async () => {
    const S = sample(opts({ devChecks: false }));
    const ghost = "deadbeef-0000-4000-8000-0000000000aa";
    const good = await saved(S.c);
    step(S.c, "bad", (s) => { const e = S.c.refRow(s, treeBlock(S.scene), ghost); S.c.table(treeBlock(S.scene), "name").addRow(s, { entity: e, text: "boo" }); });
    assert(issueOn(S.c.check(), "absent-with-components", ghost), codes(S.c.check()));
    const se = (await throws(() => saved(S.c), (x) => x instanceof ContractError, "save refuses")) as ContractError;
    assert(issueOn(se.issues, "absent-with-components", ghost) && se.message.includes(`block ${treeBlock(S.scene)}`) && /nothing was written/.test(se.message), se.message);
    assert(S.c.doc.isDirty(), "a refused save does not mark saved");
    assert(!!S.c.doc.timeline.undo(), "undo");
    assert(sameBytes(await saved(S.c), good), "after undo the save equals the one before");
    assert(!!S.c.doc.timeline.redo(), "redo");
    const c2 = await open(await withRawTrees(good, S.c, [S.scene]));
    const e = (await throws(() => c2.load(treeBlock(S.scene)), (x) => x instanceof ContractError, "load")) as ContractError;
    assert(issueOn(e.issues, "absent-with-components", ghost) && e.message.includes(S.scene), e.message);
    assert(!c2.isLoaded(treeBlock(S.scene)), "nothing loaded");
    assert(issueOn(c2.issues(), "absent-with-components", ghost), `issues(): ${codes(c2.issues())}`);
  });

  it("#43 一类数组只缺其中几个、说明里也没有 omitted → common 缺 = 打不开；树缺 = 读的时候记成毛病、装不进来", async () => {
    const { bytes, scene } = await base();
    const noColor = await rezip(bytes, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (t) => { t.delete("material.color"); })));
    await throws(() => open(noColor), (e) => e instanceof FileFormatError && /material\.color/.test(e.message), "common missing material.color");
    const tp = TP(scene);
    const noParent = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.delete("parent.parent"); })));
    const c = await open(noParent);
    await throws(() => c.load(treeBlock(scene)), (e) => e instanceof ContractError && /parent\.parent/.test(e.message) && issueOn(e.issues, "block-format"), "tree missing parent.parent");
    assert(c.issues().some((i) => i.code === "block-format" && i.block === treeBlock(scene)), JSON.stringify(c.issues()));
  });

  it("#47 省掉的列：每一行都是说明里写的值；说明里的值和登记的缺省不一样，以文件为准", async () => {
    const S = sample();
    step(S.c, "dark", (s) => { const t = S.c.table("common", "layer"); for (let r = 0; r < t.end; r++) if (t.alive(r)) t.set(s, "visible", r, 0); });
    const b = await saved(S.c);
    const meta = readSafetensors((await unzip(b)).get(COMMON_PATH)!).header.meta;
    eq(meta["omitted.layer.visible"], '{"dtype":"BOOL","row_shape":[],"value":"0"}');
    const lit = await rezip(b, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (_t, mm) => { mm["omitted.layer.visible"] = '{"dtype":"BOOL","row_shape":[],"value":"1"}'; })));
    const c = await open(lit);
    const tk = (await c.take("common", ["layer.visible"])).get("layer.visible")!;
    assert(tk.data.length > 0 && [...tk.data].every((x) => x === 1), `take: ${[...tk.data]}`);
    await c.load("common");
    const t = c.table("common", "layer");
    for (let r = 0; r < t.end; r++) eq(t.col("visible")[r], 1);
  });

  it("#48 换一张画是一步 → 撤销后逐字节是原来的；没换过的画存盘时直接抄", async () => {
    const { bytes, tex, geo } = await base();
    const c = await open(bytes);
    await c.load(texBlock(tex)); await c.load(geoBlock(geo));
    const orig = c.bytesOf(texBlock(tex)).slice();
    step(c, "repaint", (s) => c.replaceTexture(s, tex, new Uint8Array([137, 80, 78, 71, 9, 9, 9])));
    assert(!sameBytes(c.bytesOf(texBlock(tex)), orig), "replaced");
    assert(c.doc.isDirty(), "dirty");
    assert(!!c.doc.timeline.undo(), "undo");
    assert(sameBytes(c.bytesOf(texBlock(tex)), orig), "undo restores the bytes");
    const r = await saveBytes(c);
    assert(r.stats.copied.includes(texBlock(tex)) && r.stats.copied.includes(geoBlock(geo)), `copied: ${r.stats.copied}`);
    eq(r.stats.encoded.length, 0);
    assert(sameBytes(r.bytes, bytes), "same file");
  });

  it("#55 树里没有父亲的物体、父亲走到别的场景 / 几何、绕成圈 → 读的时候记成毛病、装不进来，说是哪一块", async () => {
    const cases: [string, (S: ReturnType<typeof sample>, s: Step, g: string) => void, string][] = [
      ["no-parent", (S, s, g) => { addEntity(S.c, s, treeBlock(S.scene), g, { name: { text: "orphan" } }); }, "no-parent"],
      ["other scene", (S, s, g) => { const e = addEntity(S.c, s, treeBlock(S.scene), g); S.c.table(treeBlock(S.scene), "parent").addRow(s, { entity: e, parent: S.c.refRow(s, treeBlock(S.scene), S.scene2) }); }, "parent-target"],
      ["a geometry", (S, s, g) => { const e = addEntity(S.c, s, treeBlock(S.scene), g); S.c.table(treeBlock(S.scene), "parent").addRow(s, { entity: e, parent: S.c.refRow(s, treeBlock(S.scene), S.geo) }); }, "parent-target"],
      ["circle", (S, s, g) => {
        const a = addEntity(S.c, s, treeBlock(S.scene), g), b = addEntity(S.c, s, treeBlock(S.scene), S.mint());
        S.c.table(treeBlock(S.scene), "parent").addRow(s, { entity: a, parent: b });
        S.c.table(treeBlock(S.scene), "parent").addRow(s, { entity: b, parent: a });
      }, "parent-cycle"],
    ];
    for (const [what, make, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      const g = S.mint();
      const good = await saved(S.c);
      step(S.c, what, (s) => make(S, s, g));
      await throws(() => saved(S.c), (x) => x instanceof ContractError && x.issues.some((i) => i.code === code && i.block === treeBlock(S.scene)), `${what}: save refuses`);
      const c = await open(await withRawTrees(good, S.c, [S.scene]));
      await c.load(treeBlock(S.scene2));
      const e = (await throws(() => c.load(treeBlock(S.scene)), (x) => x instanceof ContractError, what)) as ContractError;
      assert(issueOn(e.issues, code, code === "parent-cycle" ? undefined : g) && e.message.includes(`block ${treeBlock(S.scene)}`), `${what}: ${e.message}`);
    }
  });

  it("#56 本块里没人指着的占位行 → 存的时候不写；读回来别的引用都对", async () => {
    const S = sample();
    const before = S.c.table(treeBlock(S.scene), "entity").count;
    step(S.c, "loose", (s) => { S.c.refRow(s, treeBlock(S.scene), "abababab-0000-4000-8000-000000000001"); });
    const c2 = await open(await saved(S.c));
    eq((await c2.directory(treeBlock(S.scene))).arrays.find((a) => a.name === "entity.guid")!.shape[0], before);
    eq(await canon(c2), await canon(S.c));
  });

  it("#57 引用指着另一棵树里面的东西（不是根）→ 当成断的引用，不报错、不丢 GUID", async () => {
    const S = sample();
    step(S.c, "cross", (s) => { addObject(S.c, s, S.scene2, S.mint(), S.scene2, {}, { "use_geometry.geometry": S.objs[0] }); });
    eq(S.c.resolve(S.objs[0]), null);
    const c2 = await open(await saved(S.c));
    await c2.loadAll();
    eq(c2.check().length, 0);
    assert((await canon(c2)).includes(`absent:${S.objs[0]}`), "GUID kept");
  });

  it("#58 路径是数据：文件改名 + scene.file 跟着改 → 逐格一样；只改名 → 那一棵读不到、明说，别的照常", async () => {
    const { bytes, scene, scene2, geo } = await base();
    const renamed = "workpiece/trees/main-renamed.safetensors";
    const c = await open(bytes);
    await c.load("common");
    step(c, "rename", (s) => { const t = c.table("common", "scene"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === scene) t.set(s, "file", r, renamed); });
    const moved = await saved(c);
    const z = await unzip(moved);
    assert(z.has(renamed) && !z.has(TP(scene)), "moved in the package");
    const cm = await open(moved);
    const a = JSON.parse(await canon(cm)) as Record<string, unknown>, b = JSON.parse(await canon(await open(bytes))) as Record<string, unknown>;
    eq(JSON.stringify(a[`tree ${scene} @${renamed}`]), JSON.stringify(b[`tree ${scene} @${TP(scene)}`]));
    // 路径要在 workpiece/ 下面（第二十七节第 5 条）
    const c4 = await open(bytes, false);   // 开发模式的自检在落定那一下就拦了，这里要看的是存盘那一道
    await c4.load("common");
    step(c4, "out of the workpiece", (s) => { const t = c4.table("common", "scene"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c4.table("common", "entity").guid(e[r]) === scene) t.set(s, "file", r, "workbench/stolen.safetensors"); });
    await throws(() => saved(c4), /workbench\/stolen\.safetensors/, "a block outside workpiece/ is refused");
    // 只在工程文件里改条目的名字
    const only = await rezip(bytes, (m) => { const d = m.get(TP(scene))!; m.delete(TP(scene)); m.set("workpiece/trees/elsewhere.safetensors", d); });
    const co = await open(only);
    const e = (await throws(() => co.load(treeBlock(scene)), (x) => x instanceof BlockMissingError, "missing")) as BlockMissingError;
    assert(e.block === treeBlock(scene) && e.path === TP(scene) && e.message.includes(scene), e.message);
    await co.load(treeBlock(scene2)); await co.load(geoBlock(geo)); await co.load("common");
    assert(co.custom().items.some((i) => i.kind === "entry" && i.name === "workpiece/trees/elsewhere.safetensors"), "the stray file is listed as an entry this program does not know");
    await throws(() => saveBytes(co), (x) => x instanceof BlockMissingError, "cannot save a file whose block is missing");
  });

  it("#59 只装一部分来改：没装的块逐字节不变；再全部装进来，和「全部装进来再做同样的改动」逐格相等", async () => {
    const { bytes, scene, objs } = await base();
    const edit = (c: ProjectFile) => step(c, "nudge", (s) => {
      const t = c.table(treeBlock(scene), "position"), e = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table(treeBlock(scene), "entity").guid(e[r]) === objs[0]) t.set(s, "xyz", r, [7, 8, 9]);
    });
    const part = await open(bytes); await part.load(treeBlock(scene)); edit(part);
    const r = await saveBytes(part);
    eq(r.stats.encoded.join(","), treeBlock(scene));
    const a = await rawEntries(bytes), b = await rawEntries(r.bytes);
    for (const [p, raw] of a) if (p !== TP(scene)) assert(sameBytes(raw, b.get(p)!), `${p} untouched`);
    const full = await open(bytes); await full.loadAll(); edit(full);
    eq(await canon(await open(r.bytes)), await canon(full));
    assert(sameBytes(await saved(full), r.bytes), "and the same bytes");
  });

  it("#60 角色不许混：每一种都报、说是哪个实体", async () => {
    type Mk = (S: ReturnType<typeof sample>, s: Step) => string;
    const cases: [string, Mk, string][] = [
      ["资源带了父亲", (S, s) => { const e = rowOf(S.c, "common", S.geo); S.c.table("common", "parent").addRow(s, { entity: e, parent: e }); return S.geo; }, "resource-with-placement"],
      ["两种资源", (S, s) => { S.c.table("common", "layer").addRow(s, { entity: rowOf(S.c, "common", S.mat), visible: 1 }); return S.mat; }, "two-resources"],
      ["又用几何又摆树", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "use_geometry.geometry": S.geo, "place_tree.tree": S.scene2 }); return g; }, "geometry-and-tree"],
      ["use_geometry 指着层", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "use_geometry.geometry": S.layer }); return g; }, "target-kind"],
      ["place_tree 指着几何", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "place_tree.tree": S.geo }); return g; }, "target-kind"],
      ["场景带了位置", (S, s) => { S.c.table("common", "position").addRow(s, { entity: rowOf(S.c, "common", S.scene), xyz: [0, 0, 0] }); return S.scene; }, "resource-with-placement"],
      ["场景带了几何", (S, s) => { S.c.table("common", "geometry").addRow(s, { entity: rowOf(S.c, "common", S.scene), kind: "mesh", coplanar_tolerance: null, draw_frame: null, file: "workpiece/geometry/x.safetensors" }); return S.scene; }, "two-resources"],
      ["对称不在几何上", (S, s) => { S.c.table("common", "mirror").addRow(s, { entity: rowOf(S.c, "common", S.mat), mode: "edit", axis: "x" }); return S.mat; }, "on-geometry-only"],
      ["一个实体两行同一种组件", (S, s) => { S.c.table("common", "name").addRow(s, { entity: rowOf(S.c, "common", S.mat), text: "又一个" }); return S.mat; }, "duplicate-component"],
      ["树里住着资源", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, { layer: { visible: 1 } }); return g; }, "resource-outside-common"],
    ];
    for (const [what, make, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      let who = "";
      step(S.c, what, (s) => { who = make(S, s); });
      const iss = S.c.check();
      assert(issueOn(iss, code, who), `${what}: want ${code} on ${who}, got ${JSON.stringify(iss)}`);
    }
    // 树摆树绕成圈（跨两块）：check 看装着的 + 读过名单的树
    const S = sample(opts({ devChecks: false }));
    step(S.c, "loop", (s) => { addObject(S.c, s, S.scene, S.mint(), S.scene, {}, { "place_tree.tree": S.scene2 }); });
    assert(issueOn(S.c.check(), "tree-cycle"), codes(S.c.check()));
    const c2 = await open(await saved(S.c), false);
    eq(c2.check().length, 0, "nothing loaded or scanned: nothing to see yet");
    await c2.scanUses();
    assert(issueOn(c2.check(), "tree-cycle"), `after scanUses: ${codes(c2.check())}`);
    // 摆自己那棵树 = 读的时候就记成毛病
    const S3 = sample(opts({ devChecks: false }));
    const g3 = S3.mint();
    const good3 = await saved(S3.c);
    step(S3.c, "self", (s) => { addObject(S3.c, s, S3.scene, g3, S3.scene, {}, { "place_tree.tree": S3.scene }); });
    await throws(() => saved(S3.c), (x) => x instanceof ContractError && issueOn(x.issues, "tree-cycle", g3), "save refuses self placement");
    const c3 = await open(await withRawTrees(good3, S3.c, [S3.scene]));
    const e = (await throws(() => c3.load(treeBlock(S3.scene)), (x) => x instanceof ContractError, "self placement")) as ContractError;
    assert(issueOn(e.issues, "tree-cycle", g3), e.message);
  });

  it("#61 摆放只有一种写法：每一种都报", () => {
    const cases: [string, Record<string, Record<string, number[] | number>>, string][] = [
      ["角度 0", { rotation: { axis: [0, 0, 1], angle: 0 } }, "rotation-angle"],
      ["角度负", { rotation: { axis: [0, 0, 1], angle: -30 } }, "rotation-angle"],
      ["角度超过 180", { rotation: { axis: [0, 0, 1], angle: 181 } }, "rotation-angle"],
      ["轴最大的不是 1", { rotation: { axis: [0, 0.5, 0.2], angle: 30 } }, "rotation-axis"],
      ["180 度第一个不为零的是负的", { rotation: { axis: [0, -1, 0.5], angle: 180 } }, "rotation-180-sign"],
      ["缩放有 0", { scale: { xyz: [1, 0, 1] } }, "scale-zero"],
      ["缩放第二个负", { scale: { xyz: [1, -2, 1] } }, "scale-negative"],
      ["缩放第三个负", { scale: { xyz: [1, 2, -1] } }, "scale-negative"],
      ["位置不是整格", { position: { xyz: [0.5, 0, 0] } }, "position-not-integer"],
    ];
    for (const [what, comps, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      const g = S.mint();
      step(S.c, what, (s) => { addObject(S.c, s, S.scene, g, S.scene, comps); });
      assert(issueOn(S.c.check(), code, g), `${what}: ${JSON.stringify(S.c.check())}`);
    }
    const S = sample();
    step(S.c, "ok", (s) => {
      addObject(S.c, s, S.scene, S.mint(), S.scene, { rotation: { axis: [0, 1, -0.5], angle: 180 } });
      addObject(S.c, s, S.scene, S.mint(), S.scene, { rotation: { axis: [0.3, -1, 0], angle: 12 }, scale: { xyz: [-1, 1, 1] } });
    });
    eq(S.c.check().length, 0);
  });

  it("#62（第二段乙改字）存一次：表逐格不变、记号不动、撤销栈没多步、「改过了」也不变；markSaved(回执) 之后才没改过", async () => {
    const S = sample();
    const c0 = await canon(S.c), tok = S.c.doc.token, d = S.c.doc.timeline.depth;
    assert(S.c.doc.isDirty(), "dirty before");
    const r = await saveBytes(S.c, { workbench: DESK });
    eq(await canon(S.c), c0); eq(S.c.doc.token, tok); eq(S.c.doc.timeline.depth, d);
    eq(S.c.doc.isDirty(), true, "a save alone does not mark saved");
    eq(r.receipt.token, tok, "the receipt carries the token the save encoded");
    S.c.markSaved(r.receipt);
    eq(S.c.doc.isDirty(), false);
    // 别的文件的回执、自己拼的回执 = 不认
    const other = sample();
    const ro = await saveBytes(other.c);
    await throws(() => S.c.markSaved(ro.receipt), /not from a save of this file/, "a receipt of another file");
    await throws(() => S.c.markSaved({ ...r.receipt }), /not from a save of this file/, "a hand-made receipt");
    // 一步开着 = 不存
    const s = S.c.doc.begin({ name: "open" });
    await throws(() => saved(S.c), /step is open/, "save with an open step");
    s.cancel();
  });

  it("#63 装载之后什么都不改再存 → 和原文件逐字节一样；同一份内容存两次 → 字节一样", async () => {
    const { bytes, c } = await base();
    const z = await open(bytes);
    assert(sameBytes(await saved(z), bytes), "nothing loaded");
    await z.loadAll();
    const r = await saveBytes(z);
    assert(sameBytes(r.bytes, bytes), "everything loaded");
    eq(r.stats.encoded.length, 0);
    assert(sameBytes(await saved(c, DESK), bytes), "the same file saved twice");
    eq((await open(bytes)).workbenchEntries().join(","), "workbench/desk.json");
  });

  it("#64 清单里的约定和程序里的不一样 → 明说打不开", async () => {
    const { bytes } = await base();
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.conventions.coordinates = "right-handed, +Y up"; })), /coordinates: the file says/, "Y up");
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.conventions.gravity = "down"; })), /gravity: a convention this program does not know/, "unknown convention");
    await throws(async () => open(await manifestEdit(bytes, (j) => { delete j.conventions.angle; })), /angle: missing in the file/, "missing convention");
  });

  it("#65 里面没有物体的场景 → 块文件照样有、没有数组；读回来是空的场景", async () => {
    const c = ProjectFile.create(opts());
    let g = "";
    step(c, "empty", (s) => { g = c.addScene(s, { name: "空" }); });
    const b = await saved(c);
    assert((await unzip(b)).has(TP(g)), "file there");
    const c2 = await open(b);
    eq((await c2.directory(treeBlock(g))).arrays.length, 0);
    await c2.load(treeBlock(g));
    for (const t of c2.doc.block(treeBlock(g))!.tables.values()) eq(t.count, 0, t.name);
  });

  it("#66 装载一块不进撤销栈：前后撤销栈一样、「改过了」不变；装载之后撤销以前的步照样对", async () => {
    const { bytes, scene, layer } = await base();
    const c = await open(bytes);
    await c.load("common");
    const before = await canonOf(c, ["common"]);
    step(c, "rename layer", (s) => { const t = c.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新名字"); });
    const d = c.doc.timeline.depth, dirty = c.doc.isDirty(), tok = c.doc.token;
    await c.load(treeBlock(scene));
    eq(c.doc.timeline.depth, d); eq(c.doc.isDirty(), dirty); eq(c.doc.token, tok);
    assert(!!c.doc.timeline.undo(), "undo");
    eq(await canonOf(c, ["common"]), before);
    assert(c.isLoaded(treeBlock(scene)), "the loaded block stays");
    assert(!!c.doc.timeline.redo(), "redo");
  });

  it("#67 没装不等于没有：问没装进来的表、整块字节 → 回答「没装」", async () => {
    const { bytes, scene, geo } = await base();
    const c = await open(bytes);
    await throws(() => c.table(treeBlock(scene), "parent"), (e) => e instanceof NotLoadedError, "table");
    await throws(() => c.table("common", "name"), (e) => e instanceof NotLoadedError, "common table");
    await throws(() => c.bytesOf(geoBlock(geo)), (e) => e instanceof NotLoadedError, "bytes");
    eq(c.blocks().filter((b) => b.loaded).length, 0);
  });

  it("#68 只读地取几列 = 整块装进来之后读到的；点了不存在的数组名 → 明说没有", async () => {
    const { bytes, scene, geo } = await base();
    const c = await open(bytes);
    const want = ["entity.guid", "entity.absent", "position.xyz", "parent.parent", "name.text.bytes", "name.text.end"];
    const gwant = ["point.position", "face.corner_end", "material_slot.guid"];
    const cold = await c.take(treeBlock(scene), want), gcold = await c.take(geoBlock(geo), gwant);
    await c.load(treeBlock(scene)); await c.load(geoBlock(geo));
    const warm = await c.take(treeBlock(scene), want), gwarm = await c.take(geoBlock(geo), gwant);
    for (const n of want) eq(JSON.stringify([...warm.get(n)!.data]), JSON.stringify([...cold.get(n)!.data]), n);
    for (const n of gwant) eq(JSON.stringify([...gwarm.get(n)!.data]), JSON.stringify([...gcold.get(n)!.data]), n);
    const pos = c.table(treeBlock(scene), "position"), tx = cold.get("position.xyz")!.data;
    let k = 0;
    for (let r = 0; r < pos.end; r++) if (pos.alive(r)) for (let j = 0; j < 3; j++) eq(tx[k++], pos.col("xyz")[r * 3 + j]);
    await throws(() => c.take(treeBlock(scene), ["position.xyzw"]), /has no array position\.xyzw/, "unknown name");
    await throws(async () => (await open(bytes)).take(geoBlock(geo), ["face.nothing"]), /has no array face\.nothing/, "unknown name in a geometry");
  });

  it("#69 只读取出来的东西不能拿来改：对没装的块写 → 当场报错，文件和别的块都没动", async () => {
    const { bytes, geo, tex, scene } = await base();
    const c = await open(bytes);
    const s = c.doc.begin({ name: "try" });
    await throws(() => c.replaceGeometry(s, geo, makeGeometryBlock(2)), (e) => e instanceof NotLoadedError, "replaceGeometry");
    await throws(() => c.replaceTexture(s, tex, new Uint8Array([1])), (e) => e instanceof NotLoadedError, "replaceTexture");
    await throws(() => c.refRow(s, treeBlock(scene), geo), (e) => e instanceof NotLoadedError, "refRow");
    await throws(() => c.addScene(s), (e) => e instanceof NotLoadedError, "addScene needs common");
    s.cancel();
    const t = (await c.take(treeBlock(scene), ["position.xyz"])).get("position.xyz")!;
    const was = t.data[0];
    t.data[0] = was + 99;   // 在取出来的数组上乱写
    eq((await c.take(treeBlock(scene), ["position.xyz"])).get("position.xyz")!.data[0], was, "a scribble on a taken array does not reach the file");
    assert(sameBytes(await saved(c), bytes), "file unchanged");
  });

  it("#70 目录不读数据：只解开头（也不查规矩）", async () => {
    const S = sample();
    step(S.c, "many", (s) => { for (let i = 0; i < 3000; i++) addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, name: { text: `物体 ${i}` } }); });
    const b = await saved(S.c);
    const c = await open(b);
    const size = (await entryInfo(b, TP(S.scene))).size;
    const s0 = c.readStats();
    const dir = await c.directory(treeBlock(S.scene));
    const s1 = c.readStats();
    assert(dir.arrays.length > 5, "has arrays");
    const inflated = s1.inflated - s0.inflated;
    assert(inflated < size / 10, `directory inflated ${inflated} of ${size}`);
    eq(s1.checkInflated, 0, "directory() does not trigger the check");
  });

  it("#71 一份几何被没装的树用着 → 名单读之前「不知道」，读完有那棵树；整块装进来回答不变", async () => {
    const { bytes, geo, scene, mat } = await base();
    const c = await open(bytes);
    eq(c.usersOf(geo).complete, false);
    await c.scanUses();
    const u1 = c.usersOf(geo);
    eq(u1.complete, true);
    assert(u1.users.includes(treeBlock(scene)), JSON.stringify(u1));
    await c.load(treeBlock(scene));
    eq(JSON.stringify(c.usersOf(geo)), JSON.stringify(u1));
    assert(c.usersOf(mat).users.includes(geoBlock(geo)), JSON.stringify(c.usersOf(mat)));
  });

  it("#72 读一遍名单得到的「谁用了谁」= 全部装进来之后数出来的", async () => {
    const { bytes } = await base();
    const a = await open(bytes); await a.scanUses();
    const b = await open(bytes); await b.loadAll();
    for (const blk of a.blocks()) {
      const la = a.linksOf(blk.id), lb = b.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      eq(JSON.stringify([...la!.places].sort()), JSON.stringify([...lb!.places].sort()), `${blk.id} places`);
    }
  });

  it("#73 最上面一层好几个物体（模型、太阳、管理器，后两个没有位置）→ 读回逐格一样，父亲都是场景", async () => {
    const c = ProjectFile.create(opts());
    let sc = "";
    const g = ["33333333-0000-4000-8000-000000000001", "33333333-0000-4000-8000-000000000002", "33333333-0000-4000-8000-000000000003"];
    step(c, "top", (s) => {
      const geo = c.addGeometry(s, "mesh", makeGeometryBlock(2));
      sc = c.addScene(s);
      addObject(c, s, sc, g[0], sc, { position: { xyz: [1, 2, 3] }, name: { text: "模型" } }, { "use_geometry.geometry": geo });
      addObject(c, s, sc, g[1], sc, { name: { text: "太阳" } });
      addObject(c, s, sc, g[2], sc, { name: { text: "管理器" } });
    });
    const c2 = await open(await saved(c));
    eq(await canon(c2), await canon(c));
    const par = c2.table(treeBlock(sc), "parent"), ent = c2.table(treeBlock(sc), "entity");
    for (let r = 0; r < par.end; r++) if (par.alive(r)) eq(ent.guid(par.col("parent")[r]), sc);
    eq(c2.table(treeBlock(sc), "position").count, 1);
  });

  it("删资源：先知道没人用（名单不全 = 不删；有人用 = 不删），删了能撤销", async () => {
    const { bytes, geo, geo2, scene } = await base();
    const c = await open(bytes);
    await c.load("common");
    const s = c.doc.begin({ name: "rm" });
    await throws(() => c.removeResource(s, geo), /scanUses/, "incomplete");
    await c.scanUses();
    await throws(() => c.removeResource(s, geo), new RegExp(`still used by ${treeBlock(scene)}`), "used");
    s.cancel();
    await c.load(treeBlock(scene));
    step(c, "unuse", (s2) => { const t = c.table(treeBlock(scene), "use_geometry"), g = c.table(treeBlock(scene), "entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && g.guid(t.col("geometry")[r]) === geo2) t.deleteRow(s2, r); });
    await c.load(geoBlock(geo2));
    step(c, "rm", (s3) => c.removeResource(s3, geo2));
    assert(!c.blocks().some((b) => b.id === geoBlock(geo2)) && !c.isLoaded(geoBlock(geo2)), "gone");
    assert(!(await unzip(await saved(c))).has(GP(geo2)), "not written");
    assert(!!c.doc.timeline.undo(), "undo");
    assert(c.blocks().some((b) => b.id === geoBlock(geo2)) && c.isLoaded(geoBlock(geo2)), "back");
  });

  // ───────────── 第二段甲：第二十节 74–77 ─────────────

  it("#74（第三十三、三十七节）没装的块里有人的数组 → 存了之后这一块逐字节不变；没读过它，名单里就没有它，只算「还没看」", async () => {
    const { bytes, scene } = await base();
    const tp = TP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    const r1 = await saveBytes(c);
    assert(!c.isLoaded(treeBlock(scene)), "the tree stays unloaded");
    assert(r1.stats.copied.includes(treeBlock(scene)) && !r1.stats.encoded.includes(treeBlock(scene)), `copied, not re-encoded: ${JSON.stringify(r1.stats)}`);
    const now = await rawEntries(r1.bytes), odd0 = await rawEntries(odd);
    for (const [p, raw] of odd0) assert(sameBytes(now.get(p)!, raw), `${p} unchanged`);
    const h = readSafetensors((await unzip(r1.bytes)).get(tp)!).header;
    assert(h.arrays.has("future.thing") && h.meta["future.key"] === "x", "the unknown array and metadata ride along");
    const l1 = c.custom();
    assert(!l1.items.some((i) => i.block === treeBlock(scene)) && l1.unread >= 1, `the save did not look at the tree: ${JSON.stringify(l1)}`);
    // 读到它的时候才点名；再存照样原样抄
    await c.take(treeBlock(scene), ["entity.guid"]);
    const l2 = c.custom().items.filter((i) => i.block === treeBlock(scene)).map((i) => `${i.kind}:${i.name}`).join(",");
    eq(l2, "other-array:future.thing,metadata:future.key", "named once read");
    const r2 = await saveBytes(c);
    assert(sameBytes(r2.bytes, r1.bytes), "second save identical");
  });

  it("#75 素材架的条目放在文件夹里（shelf_item.folder 指着 shelf_folder）→ 自检不报（种子 824139259 第 1 个案子）", async () => {
    const S = sample();
    const f = S.mint(), it1 = S.mint(), f2 = S.mint();
    step(S.c, "shelf", (s) => {
      addEntity(S.c, s, "common", f, { shelf_folder: { parent_folder: null }, name: { text: "木头" } });
      addEntity(S.c, s, "common", f2, { shelf_folder: { parent_folder: rowOf(S.c, "common", f) }, name: { text: "橡木" } });
      addEntity(S.c, s, "common", it1, { shelf_item: { kind: "geometry", target: rowOf(S.c, "common", S.geo), folder: rowOf(S.c, "common", f2), order: 3 } });
    });
    eq(codes(S.c.check()), "", "no issue for an item in a folder");
    const c2 = await open(await saved(S.c));
    eq(codes(c2.issues()), "", "nothing found on opening");
    await c2.load("common");
    eq(codes(c2.check()), "", "and after reading back");
    eq(await canon(c2), await canon(S.c));
  });

  it("#76 打开时有 workbench/ 下的文件，存的时候上层没交回来、也没说删 → 拒存，点名；明着说删 → 存出来的没有它；adopt 之前照来源欠着", async () => {
    const { bytes } = await base();
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), png = new Uint8Array([137, 80, 78, 71, 1]);
    const b = await rezip(bytes, (m) => { m.set("thumbnail.jpg", jpg); m.set("workbench/refs/a.png", png); });
    const c = await open(b);
    eq([...c.workbenchEntries()].sort().join(","), "thumbnail.jpg,workbench/desk.json,workbench/refs/a.png");
    const desk = await c.readEntry("workbench/desk.json");
    const e = (await throws(() => saveBytes(c, { workbench: new Map([["workbench/desk.json", desk]]) }), (x) => x instanceof FileFormatError, "unanswered desk files")) as Error;
    assert(e.message.includes('"workbench/refs/a.png"') && e.message.includes('"thumbnail.jpg"') && !e.message.includes("desk.json") && /nothing was written/.test(e.message), e.message);
    await throws(() => saveBytes(c, { workbench: new Map() }), /workbench\/desk\.json/, "an empty hand-back is not a deletion");
    await throws(() => saveBytes(c, { workbench: new Map([["workpiece/x.json", desk]]) }), /workbench only takes/, "workbench takes no workpiece path");
    const out = await saveBytes(c, { workbench: new Map<string, Uint8Array | null>([["workbench/desk.json", desk], ["workbench/refs/a.png", null], ["thumbnail.jpg", null]]) });
    const z = await unzip(out.bytes);
    assert(z.has("workbench/desk.json") && !z.has("workbench/refs/a.png") && !z.has("thumbnail.jpg"), [...z.keys()].join(","));
    // 来源没换 = 还欠着（存盘不改来源）
    eq([...c.workbenchEntries()].sort().join(","), "thumbnail.jpg,workbench/desk.json,workbench/refs/a.png");
    await throws(() => saveBytes(c, { workbench: new Map([["workbench/desk.json", desk]]) }), /refs\/a\.png/, "still owed until adopt");
    // 接着用新文件：交回来的就是现在有的
    await c.adopt(out.receipt, memorySource(out.bytes));
    eq(c.workbenchEntries().join(","), "workbench/desk.json");
    assert(sameBytes((await saveBytes(c)).bytes, out.bytes), "save again with what is left");
    // 新加一个桌面文件：写进去；adopt 之后也要交代
    const out2 = await saveBytes(c, { workbench: new Map([["workbench/desk.json", desk], ["workbench/panel.json", enc("{}")]]) });
    assert((await unzip(out2.bytes)).has("workbench/panel.json"), "new desk file written");
    await c.adopt(out2.receipt, memorySource(out2.bytes));
    await throws(() => saveBytes(c, { workbench: new Map([["workbench/desk.json", desk]]) }), /workbench\/panel\.json/, "now owed too");
  });

  it("#77 取名单只解开头：读的字节数远小于整块；取出来的和整块装进来数出来的一样", async () => {
    const S = await bigFile();
    const b = S.bytes;
    const z = await unzip(b);
    const tp = TP(S.scene);
    const th = readSafetensors(z.get(tp)!).header;
    const byStart = [...th.arrays.values()].sort((x, y) => x.begin - y.begin).map((a) => a.name);
    const nf = NAMES_FIRST.filter((n) => th.arrays.has(n));
    eq(byStart.slice(0, nf.length).join(","), nf.join(","), "tree: names first");
    const gp = GP(S.big);
    const gh = parseHeader(z.get(gp)!, z.get(gp)!.length);
    eq([...gh.arrays.values()].sort((x, y) => x.begin - y.begin)[0].name, "material_slot.guid", "geometry: guid arrays first");
    const c = await open(b);
    const scannedSize = c.blocks().filter((x) => x.kind === "tree" || x.kind === "geometry").reduce((n, x) => n + z.get(x.path)!.length, 0);
    const r = await c.scanUses();
    const share = r.inflated / scannedSize;
    assert(share < 0.25, `scan inflated ${r.inflated} of ${scannedSize} bytes (${(share * 100).toFixed(1)}%)`);
    eq(c.readStats().checkInflated, 0, "scanUses() does not trigger the check");
    const full = await open(b); await full.loadAll();
    for (const blk of c.blocks()) {
      const la = c.linksOf(blk.id), lb = full.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      eq(JSON.stringify([...la!.places].sort()), JSON.stringify([...lb!.places].sort()), `${blk.id} places`);
    }
    console.log(`    #77 名单：读 ${r.compressedRead} 压过的字节、解开 ${r.inflated}，这几块解开一共 ${scannedSize}（${(share * 100).toFixed(1)}%）`);
  });

  it("#86 有一块查不过 → 普通的存盘拒、原来的字节没动；另存一份时明说「有毛病也照样写」→ 写得出去，结果里点了那几条毛病的名", async () => {
    const S = sample(opts({ devChecks: false }));
    const first = await saveBytes(S.c);
    eq(first.issues.length, 0, "a clean save has no issues");
    const orig = first.bytes.slice();
    const c = await open(first.bytes, false);
    await c.load(treeBlock(S.scene));
    const g = S.mint();
    step(c, "orphan", (s) => { addEntity(c, s, treeBlock(S.scene), g, { name: { text: "没有父亲" } }); });
    await throws(() => saveBytes(c), (x) => x instanceof ContractError && issueOn(x.issues, "no-parent", g), "plain save refuses");
    assert(sameBytes(first.bytes, orig), "the original bytes are untouched");
    assert(c.doc.isDirty(), "still unsaved");
    await throws(() => saveBytes(c, { writeAnyway: true }), /only for saving a copy/, "writeAnyway over the file is refused");
    const r = await saveBytes(c, { asCopy: true, writeAnyway: true });
    assert(r.receipt.asCopy, "the receipt says copy");
    assert(issueOn(r.issues, "no-parent", g) && r.issues.every((i) => i.block === treeBlock(S.scene)), `issues: ${JSON.stringify(r.issues)}`);
    const back = await open(r.bytes);
    const e = (await throws(() => back.load(treeBlock(S.scene)), (x) => x instanceof ContractError, "the copy's tree is refused on load")) as ContractError;
    assert(issueOn(e.issues, "no-parent", g), e.message);
    await throws(() => saveBytes(c), (x) => x instanceof ContractError && issueOn(x.issues, "no-parent", g), "plain save still refuses after writeAnyway");
    // 没装的块里有不认识的数组、而且查不过（第三十三节翻过来，原来这里要拒）：人没碰过它 → 存回原件照样成，它原样抄过去、不查
    const tp = TP(S.scene);
    const bad = await rezip(await withRawTrees(orig, c, [S.scene]), (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.set("future.thing", { dtype: "U8", shape: [1], data: new Uint8Array([1]) }); })));
    const c2 = await open(bad, false);
    const r2 = await saveBytes(c2);
    eq(r2.issues.length, 0, "not checked");
    assert(r2.stats.copied.includes(treeBlock(S.scene)), JSON.stringify(r2.stats));
    assert(sameBytes((await rawEntries(r2.bytes)).get(tp)!, (await rawEntries(bad)).get(tp)!), "copied as it is, unknown array and all");
  });

  // ───────────── 第二段乙：第二十二节 78–84，提案第十三节 87–95，第二十七节 96，第二十八节 97 ─────────────

  it("#78 只给一个按范围读的来源打开一份大文件 → 读到的只有文件末尾的目录、清单、common", async () => {
    const { bytes } = await bigFile();
    const src = memorySource(bytes);
    const f = await ProjectFile.open(src, opts());
    const spans = await entrySpans(bytes);
    const cdAt = Math.max(...[...spans.values()].map((s) => s[1]));
    const allowed = [spans.get(MANIFEST_PATH)!, spans.get(COMMON_PATH)!, [cdAt, bytes.length] as const];
    const stray = src.reads.filter((r) => !allowed.some((a) => r[0] >= a[0] && r[0] + r[1] <= a[1]));
    eq(JSON.stringify(stray), "[]", "every read is inside the directory, the manifest or common");
    const total = src.reads.reduce((n, r) => n + r[1], 0);
    assert(total < bytes.length / 50, `read ${total} of ${bytes.length}`);
    eq(f.blocks().length, 8, "the block list is there (common, two trees, three geometries, two textures)");
    console.log(`    #78 打开：读了 ${src.reads.length} 段、${total} 字节（整份 ${bytes.length}）`);
  });

  it("#79 同一块同时被要两次 → 来源只读一次，两边拿到同一份", async () => {
    const { bytes, scene } = await base();
    const span = (await entrySpans(bytes)).get(TP(scene))!;
    const hits = (src: { reads: readonly (readonly [number, number])[] }) => src.reads.filter((r) => overlaps(r, span)).length;
    // 装两次
    const s1 = memorySource(bytes);
    const f = await ProjectFile.open(s1, opts()); f.unlock();
    const [a, b] = await Promise.all([f.load(treeBlock(scene)), f.load(treeBlock(scene))]);
    assert(a === b, "the same block");
    eq(hits(s1), 1, "loading twice at once reads the tree once");
    // 只读地取两次 + 装一次，同时
    const s2 = memorySource(bytes);
    const g = await ProjectFile.open(s2, opts()); g.unlock();
    const [t1, t2, p] = await Promise.all([g.take(treeBlock(scene), ["position.xyz"]), g.take(treeBlock(scene), ["position.xyz", "entity.guid"]), g.load(treeBlock(scene))]);
    eq(hits(s2), 1, "two takes and a load at once read the tree once");
    eq(JSON.stringify([...t1.get("position.xyz")!.data]), JSON.stringify([...t2.get("position.xyz")!.data]));
    eq(t1.get("position.xyz")!.token, t2.get("position.xyz")!.token);
    assert(p === g.doc.block(treeBlock(scene)), "loaded");
    eq(g.readStats().checkInflated, (await entryInfo(bytes, TP(scene))).size, "checked once");
  });

  it("#80 装到一半来源出错 → 明说是哪一块没读到；别的块照常；再要一次能成", async () => {
    const { bytes, scene, scene2, geo } = await base();
    const span = (await entrySpans(bytes)).get(TP(scene))!;
    const src = switchable(bytes);
    const f = await ProjectFile.open(src, opts()); f.unlock();
    src.failIn = span;
    const e = (await throws(() => f.load(treeBlock(scene)), (x) => x instanceof SourceReadError, "load")) as SourceReadError;
    assert(e.path === TP(scene) && e.message.includes(scene) && /the disk went away/.test(e.message), e.message);
    assert(!f.isLoaded(treeBlock(scene)), "nothing loaded");
    await throws(() => f.take(treeBlock(scene), ["entity.guid"]), (x) => x instanceof SourceReadError, "take fails the same way");
    await f.load(treeBlock(scene2)); await f.load(geoBlock(geo)); await f.load("common");
    eq(f.issues().length, 0, "a read error is not a contract problem");
    src.failIn = null;
    await f.load(treeBlock(scene));
    assert(f.isLoaded(treeBlock(scene)), "loads on the next try");
    eq(await canon(f), await canon(await open(bytes)));
  });

  it("#81 存盘 → 没变的块从来源按范围抄；去处收到的每一段都不大；抄的不解开", async () => {
    const { bytes, pic } = await bigFile();
    const src = memorySource(bytes);
    const f = await ProjectFile.open(src, opts()); f.unlock();
    const workbench = await handBack(f);
    const n0 = src.reads.length, s0 = f.readStats();
    const sink = memorySink();
    const r = await f.save({ sink, workbench });
    const out = sink.bytes();
    assert(sameBytes(out, bytes), "same file");
    eq(r.stats.encoded.length, 0);
    eq(r.stats.copied.length, f.blocks().length);
    const maxWrite = Math.max(...sink.writes), maxRead = Math.max(...src.reads.slice(n0).map((x) => x[1]));
    assert(maxWrite <= 1 << 20, `largest write ${maxWrite}`);
    assert(maxRead <= (1 << 20) + 256, `largest read ${maxRead}`);
    assert(maxWrite < bytes.length / 3, `largest write ${maxWrite} of ${bytes.length}`);
    const s1 = f.readStats();
    const picSize = (await entryInfo(bytes, defaultBlockPath("texture", pic, "png"))).compressedSize;
    assert(s1.rawCopied - s0.rawCopied >= picSize, `raw copied ${s1.rawCopied - s0.rawCopied}`);
    assert(s1.inflated - s0.inflated < 64 << 10, `inflated during save ${s1.inflated - s0.inflated} (headers only)`);
    console.log(`    #81 存 ${bytes.length} 字节：最大一段写 ${maxWrite}、最大一段读 ${maxRead}；原样抄 ${s1.rawCopied - s0.rawCopied}、解开 ${s1.inflated - s0.inflated}`);
  });

  it("#82 锁着：装成能改的、存盘、撤销到碰工件的步 → 拒；看目录、只读地取、只碰工作台的步、另存一份 → 照常；解锁之后都能做", async () => {
    const { bytes, scene, layer } = await base();
    const f = await ProjectFile.open(memorySource(bytes), opts());
    assert(f.locked, "opens locked");
    await throws(() => f.load(treeBlock(scene)), (x) => x instanceof LockedError, "load");
    await throws(() => f.load("common"), (x) => x instanceof LockedError, "load common");
    await throws(() => saveBytes(f), (x) => x instanceof LockedError, "save");
    eq((await f.directory(treeBlock(scene))).block, treeBlock(scene));
    eq((await f.take(treeBlock(scene), ["entity.guid"])).get("entity.guid")!.shape[1], 16);
    assert(sameBytes((await saveBytes(f, { asCopy: true })).bytes, bytes), "a copy while locked");
    // 只碰工作台的步
    const SEL: TableDecl = { name: "selection", guid: false, columns: [{ name: "point", type: "i32" }] };
    const tok = f.doc.token;
    step(f, "selection", (s) => { f.doc.addBlock(s, "wb", WORKBENCH_KIND, [SEL]); });
    step(f, "select", (s) => { f.doc.block("wb")!.tables.get("selection")!.addRow(s, { point: 3 }); });
    eq(f.doc.token, tok, "workbench steps leave the workpiece token alone");
    eq(f.doc.isDirty(), false);
    assert(!!f.doc.timeline.undo(), "undo a workbench step while locked");
    // 解锁：都能做
    f.unlock();
    await f.load("common"); await f.load(treeBlock(scene));
    step(f, "rename", (s) => { const t = f.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "改了"); });
    const r = await saveBytes(f);
    eq(r.stats.encoded.join(","), "common");
    // 再锁：撤销到碰了工件的那一步被拒、游标不动
    f.lock();
    const pos = f.doc.timeline.position;
    await throws(() => f.doc.timeline.undo(), (x) => x instanceof LockedError, "undo a workpiece step while locked");
    eq(f.doc.timeline.position, pos, "the cursor did not move");
    await throws(() => step(f, "write", (s) => { f.table("common", "name").set(s, "text", 0, "x"); }), (x) => x instanceof LockedError, "write while locked");
    if (f.doc.openStep) f.doc.openStep.cancel();
    assert(f.isLoaded(treeBlock(scene)), "locking does not unload");
    f.unlock();
    assert(!!f.doc.timeline.undo(), "undo after unlocking");
    // 读到一半又锁上（问题 10）：读完那一下拒、什么都没装；解锁再装 = 行
    const g = await ProjectFile.open(memorySource(bytes), opts()); g.unlock();
    const pending = g.load(treeBlock(scene));
    g.lock();
    await throws(() => pending, (x) => x instanceof LockedError && /locked while it was being read/.test(x.message), "a load that finishes after lock()");
    assert(!g.isLoaded(treeBlock(scene)), "nothing was loaded");
    g.unlock(); await g.load(treeBlock(scene));
    assert(g.isLoaded(treeBlock(scene)), "loads after unlocking");
  });

  it("#84 一格 1 毫米、64 位的文件 → 读得进来，世界里的位置算得对；存回去格子不变", async () => {
    const { bytes, scene, objs } = await base();
    const tp = TP(scene);
    const BIG = 3_000_000_000_000n;   // 3e12 mm = 3e9 m：32 位放不下
    const mm = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => {
      const old = t.get("position.xyz")!;
      const v = BigInt64Array.from(old.data as Int32Array, (x) => BigInt(x));
      v[0] = BIG; v[1] = -2n;
      t.set("position.xyz", { dtype: "I64", shape: old.shape, data: v });
      meta["unit.position.xyz"] = "1e-3 m";
    })));
    const f = await open(mm);
    const cold = (await f.take(treeBlock(scene), ["position.xyz"])).get("position.xyz")!;
    eq(cold.dtype, "I64"); assert(cold.data instanceof Float64Array, "I64 comes back as f64");
    eq(cold.data[0], 3e12); eq(cold.data[1], -2);
    eq(f.issues().length, 0, `no problems: ${JSON.stringify(f.issues())}`);
    await f.load(treeBlock(scene));
    const t = f.table(treeBlock(scene), "position");
    const grid = t.grid("xyz")!;
    eq(JSON.stringify(grid), JSON.stringify({ unit: "1e-3 m", step: 0.001, bits: 64 }));
    const row = (() => { const e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table(treeBlock(scene), "entity").guid(e[r]) === objs[0]) return r; return -1; })();
    eq(t.col("xyz")[row * 3] * grid.step, 3e9, "world x in metres");
    eq(t.col("xyz")[row * 3 + 1] * grid.step, -0.002, "world y in metres");
    // 存：没动 = 原样抄；动过 = 重新编码，还是 I64、还是 1 毫米
    assert(sameBytes((await rawEntries(await saved(f))).get(tp)!, (await rawEntries(mm)).get(tp)!), "copied as is");
    await touch(f, treeBlock(scene), guidSeq(11));
    const r = await saveBytes(f);
    assert(r.stats.encoded.includes(treeBlock(scene)), "re-encoded");
    const back = readSafetensors((await unzip(r.bytes)).get(tp)!);
    const pt = back.tensors.get("position.xyz")!;
    eq(pt.dtype, "I64"); eq(back.header.meta["unit.position.xyz"], "1e-3 m");
    eq((pt.data as BigInt64Array)[0], BIG);
    eq(await canon(await open(r.bytes)), await canon(await open(mm)));
    eq((await alignmentProblems(r.bytes)).join("；"), "");
  });

  it("#87 存出来的每个数组的起点是它每个数的字节数的整数倍；padding 全零、用不着就不写", async () => {
    const small = await base();
    eq((await alignmentProblems(small.bytes)).join("；"), "", "the sample");
    const big = await bigFile();
    eq((await alignmentProblems(big.bytes)).join("；"), "", "the big file");
    // 用得着的时候才有 padding
    let withPad = 0, without = 0;
    for (const [p, b] of await unzip(big.bytes)) if (p.endsWith(".safetensors")) { if (readSafetensors(b).tensors.has("padding")) withPad++; else without++; }
    assert(withPad > 0, "some blocks need padding");
    console.log(`    #87 带 padding 的块 ${withPad} 个、不带的 ${without} 个`);
  });

  it("#88 存盘期间又做了一步 → markSaved(回执) 之后还是改过了；撤销回编码那一刻 → 没改过", async () => {
    const { bytes, layer } = await base();
    const f = await open(bytes);
    await f.load("common");
    const rename = (to: string) => step(f, `rename ${to}`, (s) => { const t = f.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, to); });
    rename("一");
    const workbench = await handBack(f);
    const sink = memorySink();
    const going = f.save({ sink, workbench });
    rename("二");   // 存盘期间接着做（第二十七节第 9 条）
    const r = await going;
    f.markSaved(r.receipt);
    eq(f.doc.isDirty(), true, "the step made during the save is not saved");
    assert(!!f.doc.timeline.undo(), "undo");
    eq(f.doc.isDirty(), false, "back at the moment the save encoded");
    assert(sameBytes((await saveBytes(f)).bytes, sink.bytes()), "the save wrote the moment it was called");
  });

  it("#90 只读取的记号 = 装进来之后同一列的记号；整块字节的块，字节一样记号就一样", async () => {
    const { bytes, scene, geo, mat } = await base();
    const f = await open(bytes);
    const want = ["entity.guid", "position.xyz", "parent.parent"];
    const cold = await f.take(treeBlock(scene), want), gcold = await f.take(geoBlock(geo), ["point.position"]);
    await f.load(treeBlock(scene)); await f.load(geoBlock(geo));
    const warm = await f.take(treeBlock(scene), want), gwarm = await f.take(geoBlock(geo), ["point.position"]);
    for (const n of want) eq(warm.get(n)!.token, cold.get(n)!.token, n);
    eq(gwarm.get("point.position")!.token, gcold.get("point.position")!.token);
    eq(gcold.get("point.position")!.token, stampOfBytes(makeGeometryBlock(6, [mat])), "same bytes, same token");
    eq(f.doc.block(geoBlock(geo))!.token, gcold.get("point.position")!.token, "the loaded block's token");
    // 会记账的读：peek 只给装着的数的列（0 拷贝、只到 table.end），记号和 take 的一样；文字 / GUID 的列拒（问题 14）
    const seen: string[] = [];
    const rd = f.reads((r) => seen.push(`${r.array}@${r.token}`));
    const pk = rd.peek(treeBlock(scene), "position.xyz");
    assert(pk !== NOT_LOADED, "loaded → peek answers");
    if (pk !== NOT_LOADED) {
      const t = f.table(treeBlock(scene), "position");
      eq(pk.data.length, t.end * 3, "only up to table.end");
      eq(pk.token, cold.get("position.xyz")!.token, "peek token = take token");
      for (let i = 0; i < pk.data.length; i++) eq(pk.data[i], t.col("xyz")[i], `value ${i}`);
    }
    await throws(() => rd.peek(treeBlock(scene), "entity.guid"), /not a numeric array/, "guid column → take()");
    await throws(() => rd.peek(treeBlock(scene), "name.text.bytes"), /not a numeric array/, "text column → take()");
    eq(seen.length, 1, "only the successful peek is recorded");
    const cold2 = await open(bytes);
    eq(cold2.reads(() => undefined).peek(treeBlock(scene), "position.xyz"), NOT_LOADED, "not loaded → NOT_LOADED");
    // 改一格：那一列换了，别的列不变；撤销：回来
    step(f, "move", (s) => { const t = f.table(treeBlock(scene), "position"); for (let r = 0; r < t.end; r++) if (t.alive(r)) { t.set(s, "xyz", r, [1, 1, 1]); break; } });
    const moved = await f.take(treeBlock(scene), want);
    assert(moved.get("position.xyz")!.token !== cold.get("position.xyz")!.token, "the changed column has a new token");
    eq(moved.get("parent.parent")!.token, cold.get("parent.parent")!.token, "an untouched column keeps its token");
    assert(!!f.doc.timeline.undo(), "undo");
    eq((await f.take(treeBlock(scene), want)).get("position.xyz")!.token, cold.get("position.xyz")!.token, "undo gives the token back");
  });

  it("#91 adopt 对不上的来源 → 拒、旧来源照用；对得上 → 下次存盘没变的块从新来源抄", async () => {
    const { bytes, layer, scene } = await base();
    const old = memorySource(bytes);
    const f = await ProjectFile.open(old, opts()); f.unlock();
    await f.load("common");
    step(f, "rename", (s) => { const t = f.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新"); });
    const r = await saveBytes(f);
    // 对不上：拿旧文件、少一个条目、换掉一块
    const events: FileEvent[] = [];
    f.onEvent((e) => events.push(e));
    await throws(() => f.adopt(r.receipt, memorySource(bytes)), (x) => x instanceof AdoptMismatchError, "the old file");
    await throws(async () => f.adopt(r.receipt, memorySource(await rezip(r.bytes, (m) => m.delete("workbench/desk.json")))), (x) => x instanceof AdoptMismatchError, "an entry missing");
    const mis = (await throws(async () => { const z = await rezip(r.bytes, (m) => m.set(TP(scene), new Uint8Array([1, 2, 3]))); await f.adopt(r.receipt, memorySource(z)); }, (x) => x instanceof AdoptMismatchError, "a block changed")) as AdoptMismatchError;
    assert(mis.path === TP(scene), mis.message);
    eq(events.filter((e) => e.why === "source").length, 0, "nothing adopted");
    const n0 = old.reads.length;
    await f.load(treeBlock(scene));   // 旧来源照用
    assert(old.reads.length > n0, "still reading the old source");
    // 对得上
    const fresh = memorySource(r.bytes);
    await f.adopt(r.receipt, fresh);
    eq(events.filter((e) => e.why === "source").length, 1, "one source event");
    const o1 = old.reads.length, f1 = fresh.reads.length;
    const r2 = await saveBytes(f);
    eq(r2.stats.encoded.length, 0, "nothing re-encoded: the edited common is in the new source");
    eq(old.reads.length, o1, "the old source is not read any more");
    assert(fresh.reads.length > f1, "copied from the new source");
    assert(sameBytes(r2.bytes, r.bytes), "same bytes");
    f.markSaved(r2.receipt);
    eq(f.doc.isDirty(), false);
  });

  it("#92 打开时有 derived/…，存盘没交回 → 新文件里没有、不拒；交回 → 逐字节一样", async () => {
    const { bytes } = await base();
    const lod = new Uint8Array(4096).map((_, i) => (i * 37) & 255);
    const b = await rezip(bytes, (m) => { m.set("derived/lod/coarse.bin", lod); });
    const f = await open(b);
    eq(f.derivedEntries().join(","), "derived/lod/coarse.bin");
    const dropped = await saveBytes(f);
    assert(!(await unzip(dropped.bytes)).has("derived/lod/coarse.bin"), "not handed back = not written");
    const kept = await saveBytes(f, { derived: new Map([["derived/lod/coarse.bin", await f.readEntry("derived/lod/coarse.bin")]]) });
    assert(sameBytes((await rawEntries(kept.bytes)).get("derived/lod/coarse.bin")!, (await rawEntries(b)).get("derived/lod/coarse.bin")!), "the entry byte for byte");
    assert(sameBytes(kept.bytes, b), "and the whole file");
    await throws(() => saveBytes(f, { derived: new Map([["workbench/x", lod]]) }), /derived only takes/, "derived takes only derived/");
  });

  it("#93 同时调两次 save → 第二次抛，第一次照常写完", async () => {
    const { bytes } = await base();
    const f = await open(bytes);
    const workbench = await handBack(f);
    const s1 = memorySink(), s2 = memorySink();
    const p1 = f.save({ sink: s1, workbench });
    await throws(() => f.save({ sink: s2, workbench }), /one save at a time/, "second save");
    await p1;
    assert(sameBytes(s1.bytes(), bytes), "the first one wrote the file");
    eq(s2.writes.length, 0, "the second wrote nothing");
    assert(sameBytes((await saveBytes(f)).bytes, bytes), "and saving works again afterwards");
  });

  it("#94 I64 的位置格数超过 2^53 → 读得到别的数组、毛病进 issues() 点名哪一行；装不进来；取那一列 = 抛、点名", async () => {
    const { bytes, scene, scene2 } = await base();
    const tp = TP(scene);
    const huge = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => {
      const old = t.get("position.xyz")!;
      const v = BigInt64Array.from(old.data as Int32Array, (x) => BigInt(x));
      v[3] = 2n ** 53n + 2n;   // 第 1 行的 x
      t.set("position.xyz", { dtype: "I64", shape: old.shape, data: v });
      meta["unit.position.xyz"] = "1e-6 m";
    })));
    const f = await open(huge);
    eq((await f.take(treeBlock(scene), ["entity.guid"])).get("entity.guid")!.shape[1], 16, "other arrays read fine");
    const iss = f.issues().filter((i) => i.block === treeBlock(scene));
    assert(iss.length === 1 && iss[0].code === "block-format" && /position\.xyz row 1 is 9007199254740994/.test(iss[0].detail), JSON.stringify(f.issues()));
    await throws(() => f.take(treeBlock(scene), ["position.xyz"]), (x) => x instanceof BlockFormatError && /position\.xyz row 1/.test(x.message), "take the column");
    const e = (await throws(() => f.load(treeBlock(scene)), (x) => x instanceof ContractError, "load")) as ContractError;
    assert(e.message.includes(`block ${treeBlock(scene)}`) && /row 1/.test(e.message), e.message);
    await f.load(treeBlock(scene2));
  });

  it("#96 存到一半来源或去处出错 → 没有回执、「改过了」不变、再存一次能成", async () => {
    const { bytes, scene, layer } = await base();
    const src = switchable(bytes);
    const f = await ProjectFile.open(src, opts()); f.unlock();
    await f.load("common");
    step(f, "rename", (s) => { const t = f.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新"); });
    const workbench = await handBack(f);
    const tok = f.doc.token;
    // 来源出错（抄没装的那棵树的时候）
    src.failIn = (await entrySpans(bytes)).get(TP(scene))!;
    await throws(() => f.save({ sink: memorySink(), workbench }), (x) => x instanceof SourceReadError && x.message.includes(scene), "source fails mid-save");
    eq(f.doc.isDirty(), true); eq(f.doc.token, tok);
    src.failIn = null;
    // 去处出错（第 3 段写不进去）
    let n = 0;
    const flaky: ByteSink = { write: () => (++n === 3 ? Promise.reject(new Error("disk full")) : Promise.resolve()) };
    await throws(() => f.save({ sink: flaky, workbench }), /disk full/, "sink fails mid-save");
    eq(f.doc.isDirty(), true); eq(f.doc.token, tok);
    // 去处在最后一段（zip 末尾的目录）出错
    let total = 0;
    await f.save({ sink: { write: () => { total++; return Promise.resolve(); } }, workbench, asCopy: true });
    let m = 0;
    const lastFails: ByteSink = { write: () => (++m === total ? Promise.reject(new Error("disk full at the end")) : Promise.resolve()) };
    await throws(() => f.save({ sink: lastFails, workbench }), /disk full at the end/, "sink fails on the last write");
    eq(m, total, "it got to the last write");
    eq(f.doc.isDirty(), true); eq(f.doc.token, tok);
    // 再存一次：照常
    const r = await saveBytes(f, { workbench });
    const ref = await open(bytes); await ref.load("common");
    step(ref, "rename", (s) => { const t = ref.table("common", "name"), e = t.col("entity"); for (let q = 0; q < t.end; q++) if (t.alive(q) && ref.table("common", "entity").guid(e[q]) === layer) t.set(s, "text", q, "新"); });
    assert(sameBytes(r.bytes, (await saveBytes(ref)).bytes), "the retry writes what a clean save writes");
    f.markSaved(r.receipt);
    eq(f.doc.isDirty(), false);
  });

  it("#97 一份不合规矩的文件（一个物体又用几何又摆树）→ 锁着打开、读得到、issues() 点名；解锁装它 = 拒；别的块照常装；另存一份 = 行", async () => {
    const S = sample(opts({ devChecks: false }));
    const good = await saved(S.c, DESK);
    const g = S.mint();
    step(S.c, "both", (s) => { addObject(S.c, s, S.scene2, g, S.scene2, {}, { "use_geometry.geometry": S.geo, "place_tree.tree": S.scene }); });
    const bad = await withRawTrees(good, S.c, [S.scene2]);
    const f = await ProjectFile.open(memorySource(bad), opts());
    assert(f.locked, "opens locked");
    eq(f.issues().length, 0, "common is clean; the tree is not read yet");
    const events: FileEvent[] = [];
    f.onEvent((e) => events.push(e));
    await f.directory(treeBlock(S.scene2)); await f.scanUses();
    eq(f.issues().length, 0, "directory() and scanUses() do not check");
    const got = (await f.take(treeBlock(S.scene2), ["entity.guid"])).get("entity.guid")!;
    assert(got.shape[0] >= 2, "the block reads fine");
    assert(issueOn(f.issues(), "geometry-and-tree", g), JSON.stringify(f.issues()));
    eq(events.filter((e) => e.why === "issues").length, 1, "one event");
    const extra = f.readStats().checkInflated;
    eq(extra, (await entryInfo(bad, TP(S.scene2))).size, "the check read the tree once, whole");
    await f.take(treeBlock(S.scene2), ["entity.guid"]);
    eq(f.readStats().checkInflated, extra, "checked once");
    f.unlock();
    const e = (await throws(() => f.load(treeBlock(S.scene2)), (x) => x instanceof ContractError, "load the bad tree")) as ContractError;
    assert(issueOn(e.issues, "geometry-and-tree", g) && e.message.includes(S.scene2), e.message);
    await f.load(treeBlock(S.scene)); await f.load(geoBlock(S.geo)); await f.load("common");
    const copy = await saveBytes(f, { asCopy: true });
    assert(sameBytes(copy.bytes, bad), "a copy of the file as it is");
    const again = await open(copy.bytes);
    await again.take(treeBlock(S.scene2), ["entity.guid"]);
    assert(issueOn(again.issues(), "geometry-and-tree", g), "the copy says the same");
    console.log(`    #97 查规矩多读的：那棵树整块 ${extra} 字节（只一次）`);
  });

  it("#97 之二（施工自加，第二十八节「common 打开时查」）common 不合规矩 → 一打开 issues() 就点名；装 common = 拒；别的块照常装；另存 = 原样", async () => {
    const S = sample(opts({ devChecks: false }));
    const g = S.mint();
    step(S.c, "two", (s) => { addEntity(S.c, s, "common", g, { layer: { visible: 1 }, material: { color: [1, 1, 1] } }); });
    const bad = (await saveBytes(S.c, { asCopy: true, writeAnyway: true })).bytes;
    const f = await ProjectFile.open(memorySource(bad), opts());
    assert(issueOn(f.issues(), "two-resources", g) && f.issues().every((i) => i.block === "common"), JSON.stringify(f.issues()));
    eq((await f.take("common", ["entity.guid"])).get("entity.guid")!.shape[1], 16, "reads fine");
    f.unlock();
    const e = (await throws(() => f.load("common"), (x) => x instanceof ContractError, "load common")) as ContractError;
    assert(issueOn(e.issues, "two-resources", g), e.message);
    await f.load(treeBlock(S.scene));
    assert(sameBytes((await saveBytes(f, { asCopy: true })).bytes, bad), "a copy of the file as it is");
  });

  it("resolve（施工自加，守 commonIndex）：common 里占位的行不算住在 common；锁着和装进来以后查到的一样；common 改一步、撤销，查到的种类跟着变", async () => {
    const S = sample(opts({ devChecks: false }));
    const shelf = S.mint(), stranger = S.mint();
    step(S.c, "shelf", (s) => { addEntity(S.c, s, "common", shelf, { shelf_item: { kind: "object", target: S.c.refRow(s, "common", S.objs[0]), order: 0 } }); });
    const bytes = await saved(S.c, DESK);
    const f = await ProjectFile.open(memorySource(bytes), opts());
    const kinds = (): string => JSON.stringify([S.objs[0], S.layer, S.geo, S.tex, shelf, stranger].map((x) => f.resolve(x)));
    const want = JSON.stringify([null, "layer", "geometry", "texture", "other", null]);
    eq(kinds(), want, "locked (the reader's index)");
    f.unlock(); await f.load("common");
    eq(kinds(), want, "after loading common (built from the loaded block)");
    const l2 = S.mint();
    step(f, "layer", (s) => { addEntity(f, s, "common", l2, { layer: { visible: 1 } }); });
    eq(f.resolve(l2), "layer", "a new layer resolves after the step");
    assert(!!f.doc.timeline.undo(), "undo");
    eq(f.resolve(l2), null, "gone again after undo");
  });

  // ───────────── 第三十三节：存盘不去看没改过的块 98–101 ─────────────

  it("#98 没装的块里既有不认识的东西又有毛病 → 存回原件成功，这一块逐字节不变，stats.copied 里有它", async () => {
    const S = sample(opts({ devChecks: false }));
    const good = await saved(S.c, DESK);
    const g = S.mint();
    step(S.c, "both", (s) => { addObject(S.c, s, S.scene2, g, S.scene2, {}, { "use_geometry.geometry": S.geo, "place_tree.tree": S.scene }); });
    const tp2 = TP(S.scene2);
    const bad = await rezip(await withRawTrees(good, S.c, [S.scene2]), (m) => m.set(tp2, editSafetensors(m.get(tp2)!, (t, meta) => { t.set("future.thing", { dtype: "I32", shape: [1], data: new Int32Array([7]) }); meta["future.key"] = "y"; })));
    const f = await open(bad);
    // 人改的是别的块
    await f.load(treeBlock(S.scene));
    step(f, "elsewhere", (s) => { addObject(f, s, S.scene, S.mint(), S.scene, { name: { text: "别处" } }); });
    const r1 = await saveBytes(f);
    assert(r1.stats.copied.includes(treeBlock(S.scene2)) && r1.stats.encoded.includes(treeBlock(S.scene)), JSON.stringify(r1.stats));
    eq(r1.issues.length, 0, "nothing checked, nothing listed");
    assert(sameBytes((await rawEntries(r1.bytes)).get(tp2)!, (await rawEntries(bad)).get(tp2)!), "the bad tree is copied byte for byte");
    // 读过它（毛病点了名）也一样：没装 = 没改过
    await f.take(treeBlock(S.scene2), ["entity.guid"]);
    assert(issueOn(f.issues(), "geometry-and-tree", g), JSON.stringify(f.issues()));
    const r2 = await saveBytes(f);
    assert(r2.stats.copied.includes(treeBlock(S.scene2)), JSON.stringify(r2.stats));
    assert(sameBytes((await rawEntries(r2.bytes)).get(tp2)!, (await rawEntries(bad)).get(tp2)!), "still copied after reading it");
  });

  it("#99 装了没改的块里有不认识的数组 → 存了之后这一块逐字节不变（改了又撤销回去也一样）", async () => {
    const { bytes, scene, mint } = await base();
    const tp = TP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    await c.load(treeBlock(scene)); await c.load("common");
    assert(c.custom().items.some((i) => i.block === treeBlock(scene) && i.name === "future.thing"), "named when it was read");
    step(c, "common only", (s) => { addEntity(c, s, "common", mint(), { layer: { visible: 0 } }); });
    const want = (await rawEntries(odd)).get(tp)!;
    const r1 = await saveBytes(c);
    assert(r1.stats.copied.includes(treeBlock(scene)) && !r1.stats.encoded.includes(treeBlock(scene)), JSON.stringify(r1.stats));
    assert(sameBytes((await rawEntries(r1.bytes)).get(tp)!, want), "loaded, untouched → copied as it is");
    step(c, "tree", (s) => { addObject(c, s, scene, mint(), scene, { name: { text: "一下" } }); });
    assert(!!c.doc.timeline.undo(), "undo");
    const r2 = await saveBytes(c);
    assert(r2.stats.copied.includes(treeBlock(scene)), `undone back to the loaded token → copied: ${JSON.stringify(r2.stats)}`);
    assert(sameBytes((await rawEntries(r2.bytes)).get(tp)!, want), "still the same bytes");
  });

  it("#100（第三十七节翻）装了、改了的块里有人的数组 → 存了之后那个数组原样还在", async () => {
    const { bytes, scene, mint } = await base();
    const tp = TP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    await touch(c, treeBlock(scene), mint);
    const r = await saveBytes(c);
    assert(r.stats.encoded.includes(treeBlock(scene)), JSON.stringify(r.stats));
    const st = readSafetensors((await unzip(r.bytes)).get(tp)!);
    eq(Array.from(st.tensors.get("future.thing")!.data as Float64Array).join(","), "1,2", "the person's array carried");
    eq(st.header.meta["future.key"], "x", "unknown metadata carried");
    eq(await canon(await open(r.bytes), { program: true }), await canon(await open(bytes), { program: true }));
    eq(await canon(await open(r.bytes)), await canon(await open(odd)), "and with the person's things, the same as the file it came from");
  });

  it("#101 守卫：只改一小块再存 → 这一次存盘解开的字节是零，也没去读任何没改过的块的头", async () => {
    const F = await bigFile();
    const tp = TP(F.scene);
    // 没装的大树里带着不认识的东西：以前的存盘会去看它的头
    const odd = await rezip(F.bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.set("future.thing", { dtype: "I32", shape: [1], data: new Int32Array([1]) }); })));
    const c = await open(odd);
    await c.load(treeBlock(F.scene2));
    step(c, "small", (s) => { addObject(c, s, F.scene2, F.mint(), F.scene2, { name: { text: "小" } }); });
    const workbench = await handBack(c);   // 桌面条目交回是上层读的（34 字节的 desk.json），不算这次存盘
    const s0 = c.readStats();
    const r = await saveBytes(c, { workbench });
    const s1 = c.readStats();
    eq(s1.inflated - s0.inflated, 0, "inflated");
    eq(s1.compressedRead - s0.compressedRead, 0, "compressed bytes read (head peeks show up here)");
    eq(s1.directoryBytes - s0.directoryBytes, 0, "header bytes");
    eq(s1.checkInflated - s0.checkInflated, 0, "rule checks");
    assert(s1.rawCopied - s0.rawCopied > 3 << 20, `copied as raw ranges: ${s1.rawCopied - s0.rawCopied}`);
    eq(r.stats.encoded.join(","), treeBlock(F.scene2), "only the changed block is encoded");
    console.log(`    #101 只改一小块再存：解开 0、读头 0、按段原样抄 ${s1.rawCopied - s0.rawCopied} 字节`);
  });

  it("第三十五节：每类条目的压法——清单、表的块、几何的块、桌面的 JSON、派生的数据 → 压；图片、ora、缩略图 → 存着；不认识的条目照原来的", async () => {
    const S = sample();
    let ora = "", bin = "";
    step(S.c, "more textures", (s) => {
      ora = S.c.addTexture(s, { value: "color", content: "paint", media_type: "image/openraster", ext: "ora", bytes: enc("PK-ish layers") });
      bin = S.c.addTexture(s, { value: "data", content: "baked", media_type: "application/octet-stream", ext: "bin", bytes: new Uint8Array(64) });
    });
    const first = await saveBytes(S.c, { workbench: new Map([["workbench/desk.json", enc('{"settings":{}}')], [THUMBNAIL_PATH, new Uint8Array([0xff, 0xd8, 0xff, 1, 2])]]), derived: new Map([["derived/cache.bin", new Uint8Array(32)], ["derived/look.png", new Uint8Array([137, 80, 78, 71])]]) });
    const odd = await rezip(first.bytes, (m) => { m.set("extra/a.txt", enc("deflated by the source")); m.set("extra/b.png", new Uint8Array([137, 80, 78, 71, 9])); });
    const c = await open(odd);
    await c.loadAll();
    step(c, "touch", (s) => { addEntity(c, s, "common", S.mint(), { layer: { visible: 1 } }); });   // 改过的块重新编码，别的照抄：两条路都走到
    const r = await saveBytes(c, { derived: new Map([["derived/cache.bin", new Uint8Array(32)], ["derived/look.png", new Uint8Array([137, 80, 78, 71])]]) });
    const z = await ZipReader.open(memorySource(r.bytes), nodeZipCodec);
    const method = (p: string) => z.info(p).method;
    const want: [string, 0 | 8][] = [
      [MANIFEST_PATH, 8], [COMMON_PATH, 8], [TP(S.scene), 8], [GP(S.geo), 8],
      [defaultBlockPath("texture", S.tex, "png"), 0], [defaultBlockPath("texture", ora, "ora"), 0], [defaultBlockPath("texture", bin, "bin"), 8],
      ["workbench/desk.json", 8], [THUMBNAIL_PATH, 0], ["derived/cache.bin", 8], ["derived/look.png", 0],
      ["extra/a.txt", 8], ["extra/b.png", 0],
    ];
    eq(want.map(([p]) => `${p} ${method(p)}`).join("\n"), want.map(([p, m]) => `${p} ${m}`).join("\n"));
    assert(r.stats.encoded.includes("common") && r.stats.copied.includes(treeBlock(S.scene)), JSON.stringify(r.stats));
  });
});

/** 只展开装着的这几块（canon 会把别的块也装进来，#66 要的是装载前后比）。行号不算内容：每张表的行按内容排。 */
async function canonOf(c: ProjectFile, ids: readonly string[]): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const id of ids) {
    const p = c.doc.block(id);
    if (!p || p.bytes) throw new Error(`canonOf: ${id} is not a loaded table block`);
    const tables: Record<string, string[]> = {};
    for (const t of p.tables.values()) {
      const rows: string[] = [];
      for (let r = 0; r < t.end; r++) {
        if (!t.alive(r)) continue;
        rows.push(JSON.stringify(t.columns.map((cd) => {
          if (cd.optional && t.has(cd.name)[r] === 0) return null;
          if (cd.type === "text") return t.text(cd.name, r);
          if (cd.type === "guid") return t.guidAt(cd.name, r);
          if (cd.type === "ints") return t.ints(cd.name, r);
          const w = cd.width ?? 1, col = t.col(cd.name), v: number[] = [];
          for (let j = 0; j < w; j++) v.push(col[r * w + j]);
          return v;
        })));
      }
      tables[t.name] = rows.sort();
    }
    out[id] = tables;
  }
  return JSON.stringify(out);
}
