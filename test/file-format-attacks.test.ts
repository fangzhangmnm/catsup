// 数据层 lib/file-format：攻击清单文件那一组（第 2 集刀 3 第一段；施工单 ai-docs/20261117-episode2-base-workorder.md
// 第八节 25–32、附 37 / 43 / 47 / 48、第十六节 55–73，第十八节、第十九节改过的 29 / 30 / 42；第二十节 74–77 = 第二段甲）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段甲起存盘也跑契约的自检（第二十节第 4 条）：要一份「读的时候该拒」的坏文件，用 withRawParts 绕过存盘把那一块直接编码塞进去。
// 第二段乙后一半（edited by Claude Opus 5.5 2026-11-17）：换成异步的 ProjectFile（来源 = memorySource、去处 = memorySink）；路径在 workpiece/ 下；
// 存盘不记「存过了」（回执 + markSaved，第 62 条改字）；桌面条目照来源欠着，adopt 之后才换（第 76 条）；读的路也查规矩，毛病进 issues()（第二十八节）；
// 新加第 78–82、84、87、88、90–94、96、97 条（83 在 file-format-guard.test.ts；89、95 和改字的 22、35 在 lib/undo-tables 那一层）。
// 第三十三节（edited by Claude Opus 5.5 2026-11-17）：存盘不去看没改过的块——27 改字、74 翻过来，新加 98–101。
// 随机的那一段不在这里：node test/file-format-random.ts（单独一段，不算标准测试）。
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿换成定义 + 部件（样本见 kit.ts Sample）。讲树、父亲链的那几条改成讲部件住对块、
// 定义一路摆回自己、定义的老家；加了第七节新的规矩（种类、lives_in、外来的、外面的文件、孤儿）。条目号不变，改过的标「刀 5 乙改」。
import { describe, it, eq, assert } from "./runner.mjs";
import {
  AdoptMismatchError, BlockFormatError, BlockMissingError, COMMON_PATH, ContractError, FileFormatError, MANIFEST_PATH, NAMES_FIRST, NOT_LOADED, NotLoadedError, THUMBNAIL_PATH,
  ProjectFile, checkGeometryBlock, defaultBlockPath, encodeGeometryBlock, encodeTablesBlock, guidBytes, stampOfBytes, type ContractIssue, type FileEvent,
  type BlockId,
} from "../lib/file-format/index.ts";
import { SourceReadError, ZipReader, memorySink, memorySource, parseHeader, readSafetensors, type ByteSink, type ByteSource, type Tensor } from "../lib/binary-layout/index.ts";
import { CommitRefusedError, LockedError, WORKBENCH_KIND, type CellValue, type Step, type Table, type TableDecl } from "../lib/undo-tables/index.ts";
import {
  addEntity, addMesh, addPart, addSlots, alignmentProblems, canon, editSafetensors, entrySpans, guidSeq, handBack, makeGeometryBlock, nodeZipCodec, openBytes, opts, rawEntries,
  rezip, rowOf, sameBytes, sample, saveBytes, saved, unzip,
  geoBlock, partsBlock, texBlock,
} from "./file-format/kit.ts";

// ───────────── 小工具 ─────────────

const open = (bytes: Uint8Array, dev = true): Promise<ProjectFile> => openBytes(bytes, { dev });
const PP = (id: string): string => defaultBlockPath("parts", id);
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

/** 坏文件：good = 坏之前存好的；把 c 里这几块部件（按所属定义）现在的样子直接编码塞进去（不经存盘的自检）。别的块不能变过。 */
function withRawParts(good: Uint8Array, c: ProjectFile, owners: readonly string[]): Promise<Uint8Array> {
  return rezip(good, (m) => { for (const id of owners) m.set(PP(id), encodeTablesBlock(c.doc.block(partsBlock(id))!, { what: `parts ${id}` })); });
}
/** 坏文件：common 也照 c 现在的样子直接编码塞进去。 */
function withRawCommon(good: Uint8Array, c: ProjectFile): Promise<Uint8Array> {
  return rezip(good, (m) => { m.set(COMMON_PATH, encodeTablesBlock(c.doc.block("common")!, { what: COMMON_PATH })); });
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
    big = addMesh(S.c, s, 20000, [S.mat], { seed: 7, livesIn: S.scene });
    pic = S.c.addTexture(s, { value: "color", content: "paint", media_type: "image/png", ext: "png", bytes: noise });
    for (let i = 0; i < 3000; i++) addPart(S.c, s, S.scene, i % 2 ? S.geo : big, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, rotation: { axis: [0, 0, 1], angle: 1 + (i % 179) }, scale: { xyz: [1 + (i % 3), 2, 2] }, name: { text: `部件 ${i}` } }, { "in_layer.layer": S.layer });
    for (let i = 0; i < 6; i++) addPart(S.c, s, S.scene2, S.scene, { position: { xyz: [i, 0, 0] } });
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
      dropEntity(S.c, s, partsBlock(S.scene), S.parts[2]);
      const nm = S.c.table("common", "name");
      for (let r = 0; r < nm.end; r++) if (nm.alive(r) && nm.text("text", r) === "层 1") nm.deleteRow(s, r);
    });
    const before = await canon(S.c);
    const c2 = await open(await saved(S.c));
    eq(await canon(c2), before);
    for (const id of ["common", partsBlock(S.scene), partsBlock(S.scene2)]) for (const t of c2.doc.block(id)!.tables.values()) eq(t.end, t.count, `${id}.${t.name} packed`);
    const pt = c2.table(partsBlock(S.scene), "part"), e = pt.col("entity"), i = pt.col("in"), o = pt.col("of"), ent = c2.table(partsBlock(S.scene), "entity");
    let seen = false;
    for (let r = 0; r < pt.end; r++) if (ent.guid(e[r]) === S.parts[1]) { eq(ent.guid(i[r]), S.geo); eq(ent.guid(o[r]), S.geo2); seen = true; }
    assert(seen, "part found");
  });

  it("#26 零行的表不写进文件；读回来是空的", async () => {
    const { bytes, scene2 } = await base();
    const c = await open(bytes);
    for (const n of await names(c, "common")) assert(!/^(mirror|smooth_default|shelf_folder|shelf_item|uv_set|part|position|imports|external_file)\./.test(n), `common has ${n}`);
    for (const n of await names(c, partsBlock(scene2))) assert(!/^(hidden|scale|rotation|in_layer|name)\./.test(n), `scene2 has ${n}`);
    await c.loadAll();
    for (const t of ["mirror", "smooth_default", "shelf_item", "uv_set"]) eq(c.table("common", t).count, 0, t);
    eq(c.table(partsBlock(scene2), "hidden").count, 0);
  });

  it("#27（第三十七节翻）人的数组、不认识的说明、不认识的文件、清单里不认识的键 → 列进名单；存盘一律原样带着，改过的块也带", async () => {
    const { bytes, scene, empty } = await base();
    const tp = PP(scene);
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
    assert(!has("other-array", "future.thing") && l0.unread >= 1, `the block of parts is not read yet: unread ${l0.unread}`);
    await c.loadAll();
    assert(has("other-array", "future.thing", partsBlock(scene)) && has("metadata", "future.key", partsBlock(scene)) && c.custom().unread === 0, JSON.stringify(c.custom()));
    eq(await canon(c, { program: true }), await canon(await open(bytes), { program: true }));
    // 装了、什么都没改就存：块原样抄；条目、清单的键原样带着（清单的值是原来的字）
    const plain = await saved(c);
    const out0 = await unzip(plain), raw0 = await rawEntries(plain), rawOdd = await rawEntries(odd);
    assert(sameBytes(out0.get("extra/notes.txt")!, enc("hi")) && sameBytes(raw0.get("extra/notes.txt")!, rawOdd.get("extra/notes.txt")!), "unknown file copied as it was");
    assert(dec(out0.get(MANIFEST_PATH)!).includes(`"mood": {"sky": "sunny", "n": [1, 2.50]}`), dec(out0.get(MANIFEST_PATH)!));
    for (const p of [tp, COMMON_PATH]) assert(sameBytes(raw0.get(p)!, rawOdd.get(p)!), `${p} untouched → copied as it is`);
    // 改到那两块再存：照样带着
    step(c, "edit both", (s) => { addPart(c, s, scene, empty, { name: { text: "新的" } }); addEntity(c, s, "common", "77777777-0000-4000-8000-000000000001", { layer: { visible: 1 } }); });
    const r = await saveBytes(c);
    assert(r.stats.encoded.includes(partsBlock(scene)) && r.stats.encoded.includes("common"), JSON.stringify(r.stats));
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
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.contract = 6; })), /contract 6, newer than this program/, "newer contract");
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.contract = 3; })), /contract 3; this program reads contract 5 only/, "older contract (the tree contract of draft 3)");
    // 第 3 集刀 1a：契约 4（foreign / copied_from 那一版）不留读的路（施工单第十七节 Q10）
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.contract = 4; })), /contract 4; this program reads contract 5 only/, "contract 4 (foreign and copied_from) is not read any more");
    await throws(async () => open(await rezip(bytes, (m) => m.delete(MANIFEST_PATH))), /no manifest\.json/, "no manifest");
  });

  it("#29（十八节改）断掉的引用 → 读得进来，标成断的；存、再读，还是断的，GUID 没变", async () => {
    const S = sample();
    const ghost = "deadbeef-0000-4000-8000-000000000001";
    step(S.c, "ghost", (s) => { addPart(S.c, s, S.scene, ghost); });
    eq(S.c.resolve(ghost), null);
    const c2 = await open(await saved(S.c));
    eq(c2.resolve(ghost), null);
    await c2.load(partsBlock(S.scene));
    assert(rowOf(c2, partsBlock(S.scene), ghost) >= 0, "absent row kept");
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
    const { bytes, geo, scene } = await base();
    const c = await open(bytes);
    await c.load(geoBlock(geo)); await c.load("common");
    const bad = editSafetensors(makeGeometryBlock(4), (t) => { const e = t.get("edge.point")!; (e.data as Int32Array)[3] = 999; });
    const depth = c.doc.timeline.depth;
    const s = c.doc.begin({ name: "bad" });
    await throws(() => c.replaceGeometry(s, geo, bad), (e) => e instanceof ContractError && /edge\.point/.test(e.message), "replace with a broken package");
    await throws(() => c.addDefinition(s, { kind: "mesh", geometry: bad, livesIn: scene }), (e) => e instanceof ContractError, "add a broken package");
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
    for (const id of [S.scene, S.scene2]) await touch(c2, partsBlock(id), guidSeq(10));
    const r = await saveBytes(c2);
    assert(r.stats.encoded.includes("common") && r.stats.encoded.includes(partsBlock(S.scene)), `re-encoded: ${r.stats.encoded}`);
    assert(sameBytes(r.bytes, b1), "same bytes after a real re-encode");
    eq(await canon(await open(r.bytes)), await canon(S.c));
  });

  it("#32 数的边角：负零、32 位整数的最大最小值存得进读得回；NaN 进不来；摆放超出 32 位 = 明说存不了", async () => {
    const S = sample(opts({ devChecks: false }));
    step(S.c, "edges", (s) => {
      addEntity(S.c, s, "common", S.mint(), { material: { color: [-0, 0.5, 1] } });
      addEntity(S.c, s, "common", S.mint(), { uv_set: { width: 2147483647, height: -2147483648, cells_per_meter: -0, fit: "x", freed: [2147483647, -2147483648, 0] } });
      addPart(S.c, s, S.scene, S.empty, { position: { xyz: [2147483647, -2147483648, 0] } });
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
    step(S.c, "big", (s) => { addPart(S.c, s, S.scene, S.empty, { position: { xyz: [0, 2147483648, 0] } }); });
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
    step(S.c, "bad", (s) => { const e = S.c.refRow(s, partsBlock(S.scene), ghost); S.c.table(partsBlock(S.scene), "name").addRow(s, { entity: e, text: "boo" }); });
    assert(issueOn(S.c.check(), "absent-with-properties", ghost), codes(S.c.check()));
    const se = (await throws(() => saved(S.c), (x) => x instanceof ContractError, "save refuses")) as ContractError;
    assert(issueOn(se.issues, "absent-with-properties", ghost) && se.message.includes(`block ${partsBlock(S.scene)}`) && /nothing was written/.test(se.message), se.message);
    assert(S.c.doc.isDirty(), "a refused save does not mark saved");
    assert(!!S.c.doc.timeline.undo(), "undo");
    assert(sameBytes(await saved(S.c), good), "after undo the save equals the one before");
    assert(!!S.c.doc.timeline.redo(), "redo");
    const c2 = await open(await withRawParts(good, S.c, [S.scene]));
    const e = (await throws(() => c2.load(partsBlock(S.scene)), (x) => x instanceof ContractError, "load")) as ContractError;
    assert(issueOn(e.issues, "absent-with-properties", ghost) && e.message.includes(S.scene), e.message);
    assert(!c2.isLoaded(partsBlock(S.scene)), "nothing loaded");
    assert(issueOn(c2.issues(), "absent-with-properties", ghost), `issues(): ${codes(c2.issues())}`);
  });

  it("#43（刀 5 乙改字）一类数组只缺其中几个、说明里也没有 omitted → common 缺 = 打不开；一块部件缺 = 读的时候记成毛病、装不进来", async () => {
    const { bytes, scene } = await base();
    const noColor = await rezip(bytes, (m) => m.set(COMMON_PATH, editSafetensors(m.get(COMMON_PATH)!, (t) => { t.delete("material.color"); })));
    await throws(() => open(noColor), (e) => e instanceof FileFormatError && /material\.color/.test(e.message), "common missing material.color");
    const tp = PP(scene);
    const noOf = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.delete("part.of"); })));
    const c = await open(noOf);
    await throws(() => c.load(partsBlock(scene)), (e) => e instanceof ContractError && /part\.of/.test(e.message) && issueOn(e.issues, "block-format"), "parts missing part.of");
    assert(c.issues().some((i) => i.code === "block-format" && i.block === partsBlock(scene)), JSON.stringify(c.issues()));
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

  it("#55（刀 5 乙改）部件块里不是部件的行、部件住错块、部件在不是定义的东西里、一块里的定义绕成圈 → 读的时候记成毛病、装不进来，说是哪一块", async () => {
    const cases: [string, (S: ReturnType<typeof sample>, s: Step, g: string) => void, string][] = [
      ["not a part", (S, s, g) => { addEntity(S.c, s, partsBlock(S.scene), g, { name: { text: "orphan" } }); }, "not-a-part"],
      ["in scene2, stored with scene", (S, s, g) => { addPart(S.c, s, S.scene2, S.empty, {}, {}, { block: partsBlock(S.scene), guid: g }); }, "part-home"],
      ["in a layer", (S, s, g) => { addPart(S.c, s, S.layer, S.empty, {}, {}, { block: partsBlock(S.scene), guid: g }); }, "target-kind"],
      ["of a layer", (S, s, g) => { addPart(S.c, s, S.scene, S.layer, {}, {}, { guid: g }); }, "target-kind"],
      ["geo2 holds geo", (S, s, g) => { addPart(S.c, s, S.geo2, S.geo, {}, {}, { guid: g }); }, "definition-cycle"],
      ["scene holds scene", (S, s, g) => { addPart(S.c, s, S.scene, S.scene, {}, {}, { guid: g }); }, "definition-cycle"],
    ];
    for (const [what, make, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      const g = S.mint();
      const good = await saved(S.c);
      step(S.c, what, (s) => make(S, s, g));
      await throws(() => saved(S.c), (x) => x instanceof ContractError && x.issues.some((i) => i.code === code && i.block === partsBlock(S.scene)), `${what}: save refuses`);
      const c = await open(await withRawParts(good, S.c, [S.scene]));
      await c.load(partsBlock(S.scene2));
      const e = (await throws(() => c.load(partsBlock(S.scene)), (x) => x instanceof ContractError, what)) as ContractError;
      assert(issueOn(e.issues, code, code === "definition-cycle" ? undefined : g) && e.message.includes(`block ${partsBlock(S.scene)}`), `${what}: ${e.message}`);   // 圈报在圈上的某个部件
    }
  });

  it("#56 本块里没人指着的占位行 → 存的时候不写；读回来别的引用都对", async () => {
    const S = sample();
    const before = S.c.table(partsBlock(S.scene), "entity").count;
    step(S.c, "loose", (s) => { S.c.refRow(s, partsBlock(S.scene), "abababab-0000-4000-8000-000000000001"); });
    const c2 = await open(await saved(S.c));
    eq((await c2.directory(partsBlock(S.scene))).arrays.find((a) => a.name === "entity.guid")!.shape[0], before);
    eq(await canon(c2), await canon(S.c));
  });

  it("#57（刀 5 乙改字）部件摆着另一块里的部件（不是定义）→ 当成断的引用，不报错、不丢 GUID", async () => {
    const S = sample();
    step(S.c, "cross", (s) => { addPart(S.c, s, S.scene2, S.parts[0]); });
    eq(S.c.resolve(S.parts[0]), null);
    const c2 = await open(await saved(S.c));
    await c2.loadAll();
    eq(c2.check().length, 0);
    assert((await canon(c2)).includes(`absent:${S.parts[0]}`), "GUID kept");
  });

  it("#58（刀 5 乙改字）路径是数据：文件改名 + part_block.file 跟着改 → 逐格一样；只改名 → 那一块读不到、明说，别的照常", async () => {
    const { bytes, scene, scene2, geo } = await base();
    const renamed = "workpiece/parts/main-renamed.safetensors";
    const c = await open(bytes);
    await c.load("common");
    step(c, "rename", (s) => { const t = c.table("common", "part_block"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === scene) t.set(s, "file", r, renamed); });
    const moved = await saved(c);
    const z = await unzip(moved);
    assert(z.has(renamed) && !z.has(PP(scene)), "moved in the package");
    const cm = await open(moved);
    const a = JSON.parse(await canon(cm)) as Record<string, unknown>, b = JSON.parse(await canon(await open(bytes))) as Record<string, unknown>;
    eq(JSON.stringify(a[`parts ${partsBlock(scene)} @${renamed}`]), JSON.stringify(b[`parts ${partsBlock(scene)} @${PP(scene)}`]));
    // 路径要在 workpiece/ 下面（第二十七节第 5 条）
    const c4 = await open(bytes, false);   // 开发模式的自检在落定那一下就拦了，这里要看的是存盘那一道
    await c4.load("common");
    step(c4, "out of the workpiece", (s) => { const t = c4.table("common", "part_block"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c4.table("common", "entity").guid(e[r]) === scene) t.set(s, "file", r, "workbench/stolen.safetensors"); });
    await throws(() => saved(c4), /workbench\/stolen\.safetensors/, "a block outside workpiece/ is refused");
    // 只在工程文件里改条目的名字
    const only = await rezip(bytes, (m) => { const d = m.get(PP(scene))!; m.delete(PP(scene)); m.set("workpiece/parts/elsewhere.safetensors", d); });
    const co = await open(only);
    const e = (await throws(() => co.load(partsBlock(scene)), (x) => x instanceof BlockMissingError, "missing")) as BlockMissingError;
    assert(e.block === partsBlock(scene) && e.path === PP(scene) && e.message.includes(scene), e.message);
    await co.load(partsBlock(scene2)); await co.load(geoBlock(geo)); await co.load("common");
    assert(co.custom().items.some((i) => i.kind === "entry" && i.name === "workpiece/parts/elsewhere.safetensors"), "the stray file is listed as an entry this program does not know");
    await throws(() => saveBytes(co), (x) => x instanceof BlockMissingError, "cannot save a file whose block is missing");
  });

  it("#59 只装一部分来改：没装的块逐字节不变；再全部装进来，和「全部装进来再做同样的改动」逐格相等", async () => {
    const { bytes, scene, parts } = await base();
    const edit = (c: ProjectFile) => step(c, "nudge", (s) => {
      const t = c.table(partsBlock(scene), "position"), e = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table(partsBlock(scene), "entity").guid(e[r]) === parts[0]) t.set(s, "xyz", r, [7, 8, 9]);
    });
    const part = await open(bytes); await part.load(partsBlock(scene)); edit(part);
    const r = await saveBytes(part);
    eq(r.stats.encoded.join(","), partsBlock(scene));
    const a = await rawEntries(bytes), b = await rawEntries(r.bytes);
    for (const [p, raw] of a) if (p !== PP(scene)) assert(sameBytes(raw, b.get(p)!), `${p} untouched`);
    const full = await open(bytes); await full.loadAll(); edit(full);
    eq(await canon(await open(r.bytes)), await canon(full));
    assert(sameBytes(await saved(full), r.bytes), "and the same bytes");
  });

  it("#60（刀 5 乙改）角色不许混、定义说清部件存在哪、种类和地址合规矩：每一种都报、说是哪个实体", async () => {
    type Mk = (S: ReturnType<typeof sample>, s: Step) => string;
    const setCol = (c: ProjectFile, s: Step, tableName: string, owner: string, col: string, v: CellValue) => {
      const t = c.table("common", tableName), e = t.col("entity"), r0 = rowOf(c, "common", owner);
      for (let r = 0; r < t.end; r++) if (t.alive(r) && e[r] === r0) { t.set(s, col, r, v); return; }
      throw new Error(`${owner} has no ${tableName}`);
    };
    const X = "eeeeeeee-0000-4000-8000-000000000001";
    const cases: [string, Mk, string][] = [
      ["定义带了位置", (S, s) => { S.c.table("common", "position").addRow(s, { entity: rowOf(S.c, "common", S.geo), xyz: [0, 0, 0] }); return S.geo; }, "resource-with-part-table"],
      ["定义带了部件行", (S, s) => { const e = rowOf(S.c, "common", S.geo); S.c.table("common", "part").addRow(s, { entity: e, in: e, of: e }); return S.geo; }, "resource-with-part-table"],
      ["材质挂在层上（刀 5 丙）", (S, s) => { S.c.table("common", "in_layer").addRow(s, { entity: rowOf(S.c, "common", S.mat), layer: rowOf(S.c, "common", S.layer) }); return S.mat; }, "resource-with-part-table"],
      ["定义锁着（刀 5 丙）", (S, s) => { S.c.table("common", "locked").addRow(s, { entity: rowOf(S.c, "common", S.geo) }); return S.geo; }, "resource-with-part-table"],
      ["外来的资源藏着（刀 5 丙）", (S, s) => { const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link", as: "texture" }, hidden: {} }); return f; }, "resource-with-part-table"],
      ["材质用的贴图是 as 为材质的外来的（刀 5 丙）", (S, s) => { const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link", as: "material" } }); setCol(S.c, s, "material", S.mat, "color_texture", rowOf(S.c, "common", f)); return S.mat; }, "target-kind"],
      ["材质槽里放着层（刀 5 丙）", (S, s) => addMesh(S.c, s, 2, [S.layer], { seed: 3, livesIn: S.scene }), "target-kind"],
      ["两种资源", (S, s) => { S.c.table("common", "layer").addRow(s, { entity: rowOf(S.c, "common", S.mat), visible: 1 }); return S.mat; }, "two-resources"],
      ["定义又是层", (S, s) => { S.c.table("common", "layer").addRow(s, { entity: rowOf(S.c, "common", S.geo), visible: 1 }); return S.geo; }, "two-resources"],
      ["定义既自成一块又住在别人那里", (S, s) => { S.c.table("common", "lives_in").addRow(s, { entity: rowOf(S.c, "common", S.scene), block: rowOf(S.c, "common", S.scene2) }); return S.scene; }, "definition-home"],
      ["定义没说部件存在哪", (S, s) => { const t = S.c.table("common", "lives_in"), e = t.col("entity"), r0 = rowOf(S.c, "common", S.empty); for (let r = 0; r < t.end; r++) if (t.alive(r) && e[r] === r0) t.deleteRow(s, r); return S.empty; }, "definition-home"],
      ["lives_in 指着住在别人那里的定义", (S, s) => { setCol(S.c, s, "lives_in", S.geo2, "block", rowOf(S.c, "common", S.geo)); return S.geo2; }, "lives-in-target"],
      ["lives_in 指着自己", (S, s) => { setCol(S.c, s, "lives_in", S.geo2, "block", rowOf(S.c, "common", S.geo2)); return S.geo2; }, "lives-in-target"],
      ["lives_in 指着层", (S, s) => { setCol(S.c, s, "lives_in", S.geo2, "block", rowOf(S.c, "common", S.layer)); return S.geo2; }, "target-kind"],
      ["part_block 不在定义上", (S, s) => { S.c.table("common", "part_block").addRow(s, { entity: rowOf(S.c, "common", S.mat), file: "workpiece/parts/m.safetensors" }); return S.mat; }, "on-definition-only"],
      ["入口记号不在定义上", (S, s) => { S.c.table("common", "scene").addRow(s, { entity: rowOf(S.c, "common", S.mat) }); return S.mat; }, "on-definition-only"],
      ["种类不认识", (S, s) => { setCol(S.c, s, "definition", S.geo2, "kind", "nurbs"); return S.geo2; }, "definition-kind"],
      ["网格体没有几何的块", (S, s) => { setCol(S.c, s, "definition", S.geo2, "file", null); return S.geo2; }, "definition-file"],
      ["空定义带了几何的块", (S, s) => { setCol(S.c, s, "definition", S.empty, "file", "workpiece/geometry/x.safetensors"); return S.empty; }, "definition-file"],
      ["对称不在定义上", (S, s) => { S.c.table("common", "mirror").addRow(s, { entity: rowOf(S.c, "common", S.mat), mode: "edit", axis: "x" }); return S.mat; }, "on-geometry-only"],
      ["对称在空定义上", (S, s) => { S.c.table("common", "mirror").addRow(s, { entity: rowOf(S.c, "common", S.empty), mode: "edit", axis: "x" }); return S.empty; }, "on-geometry-only"],
      ["一个实体两行同一种组件", (S, s) => { S.c.table("common", "name").addRow(s, { entity: rowOf(S.c, "common", S.mat), text: "又一个" }); return S.mat; }, "duplicate-property"],
      ["部件块里住着资源", (S, s) => addPart(S.c, s, S.scene, S.empty, { layer: { visible: 1 } }).guid, "resource-outside-common"],
      ["common 里有部件的表", (S, s) => { const g = S.mint(); addEntity(S.c, s, "common", g, { hidden: {} }); return g; }, "part-table-in-common"],
      ["外来的 as 不认识", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link", as: "sound" } }); return f; }, "alien-as"],
      ["外来的 link 指着材质", (S, s) => { const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { file: rowOf(S.c, "common", S.mat), remote_guid: X, how: "link", as: "material" } }); return f; }, "target-kind"],
      ["外面的文件中间有 ..（第 3 集刀 1a：只许在最前面）", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "lib/../a.catsup" } }); return x; }, "external-path"],
      ["外面的文件只有 ..", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "../.." } }); return x; }, "external-path"],
      ["外面的文件有 . 段", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "../lib/./a.catsup" } }); return x; }, "external-path"],
      ["外面的文件 .. 后面带盘符", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "../C:/a.catsup" } }); return x; }, "external-path"],
      ["外面的文件从根起", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "/lib/a.catsup" } }); return x; }, "external-path"],
      // 来历表（第 3 集刀 1a，契约第十一节第 3、8 条；施工单第十七节 Q1、Q9）
      ["来历的 how 不认识", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "borrow", as: "material" } }); return f; }, "import-how"],
      ["链接没写 as", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link" } }); return f; }, "import-columns"],
      ["链接没写 file", (S, s) => { const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { remote_guid: X, how: "link", as: "material" } }); return f; }, "import-columns"],
      ["链接写了戳", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link", as: "material", stamp: "z:00000000:1" } }); return f; }, "import-columns"],
      ["追加写了 as", (S, s) => { S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.mat), remote_guid: X, how: "append", as: "material" }); return S.mat; }, "import-columns"],
      ["追加写了封条", (S, s) => { S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.mat), remote_guid: X, how: "append", seal: "z:00000000:1" }); return S.mat; }, "import-columns"],
      ["嵌入没写戳和封条", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "embed", as: "material" } }); return f; }, "import-columns"],
      ["嵌入的口岸里没有内容（口岸块是刀 1c）", (S, s) => { const f = S.mint(); const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "embed", as: "material", stamp: "z:00000000:1", seal: "z:00000000:1" } }); return f; }, "embed-without-content"],
      ["追加的不带资源的表", (S, s) => { const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { remote_guid: X, how: "append" } }); return f; }, "import-role"],
      ["链接的这边带着内容", (S, s) => { const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.mat), file: xr, remote_guid: X, how: "link", as: "material" }); return S.mat; }, "import-role"],
      ["来历挂在部件上", (S, s) => addPart(S.c, s, S.scene, S.empty, { imports: { remote_guid: X, how: "append" } }).guid, "imports-outside-common"],
      ["材质槽里放着 as 是贴图的链接", (S, s) => { const xr = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "lib/a.catsup" } }); const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: X, how: "link", as: "texture" } }); return addMesh(S.c, s, 2, [f], { seed: 3, livesIn: S.scene }); }, "target-kind"],
      ["外面的文件带盘符", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "C:/a.catsup" } }); return x; }, "external-path"],
      ["外面的文件是网址", (S, s) => { const x = S.mint(); addEntity(S.c, s, "common", x, { external_file: { path: "https:/x.org/a.catsup" } }); return x; }, "external-path"],
    ];
    for (const [what, make, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      let who = "";
      step(S.c, what, (s) => { who = make(S, s); });
      const iss = S.c.check();
      assert(issueOn(iss, code, who), `${what}: want ${code} on ${who}, got ${JSON.stringify(iss)}`);
    }
    // 定义一路摆回自己（跨两块）：scene2 里摆着 scene，再在 scene 里摆 scene2。check 看装着的 + 读过名单的块
    const S = sample(opts({ devChecks: false }));
    step(S.c, "loop", (s) => { addPart(S.c, s, S.scene, S.scene2); });
    assert(issueOn(S.c.check(), "definition-cycle"), codes(S.c.check()));
    const c2 = await open(await saved(S.c), false);
    eq(c2.check().length, 0, "nothing loaded or scanned: nothing to see yet");
    await c2.scanUses();
    assert(issueOn(c2.check(), "definition-cycle"), `after scanUses: ${codes(c2.check())}`);
    // 合规矩的外来的、外面的文件：不报
    const S4 = sample();
    step(S4.c, "fine", (s) => {
      const xr = addEntity(S4.c, s, "common", S4.mint(), { external_file: { path: "lib/sub dir/中文.catsup" } });
      for (const as of ["definition", "material", "texture"]) addEntity(S4.c, s, "common", S4.mint(), { imports: { file: xr, remote_guid: X, how: "link", as } });
      // 刀 5 丙：材质用 as 是贴图的外来的、材质槽里放 as 是材质的外来的，都合规矩（#106 细查）
      const ft = S4.mint(); addEntity(S4.c, s, "common", ft, { imports: { file: xr, remote_guid: X, how: "link", as: "texture" } });
      const fm = S4.mint(); addEntity(S4.c, s, "common", fm, { imports: { file: xr, remote_guid: X, how: "link", as: "material" } });
      setCol(S4.c, s, "material", S4.mat, "color_texture", rowOf(S4.c, "common", ft));
      addMesh(S4.c, s, 2, [fm], { seed: 4, livesIn: S4.scene });
      // 第 3 集刀 1a：地址最前面可以有 ..；同一份文件里抄出来的（追加、没有 file）；从别处追加来的（有 file）；部件摆追加来的定义；货架摆链接来的
      for (const p of ["../lib/a.catsup", "../../共用/零件 库/螺丝.catsup", "../a.catsup"]) addEntity(S4.c, s, "common", S4.mint(), { external_file: { path: p } });
      S4.c.table("common", "imports").addRow(s, { entity: rowOf(S4.c, "common", S4.geo2), remote_guid: S4.geo, how: "append" });
      S4.c.table("common", "imports").addRow(s, { entity: rowOf(S4.c, "common", S4.mat), file: xr, remote_guid: X, how: "append" });
      addPart(S4.c, s, S4.scene, S4.geo2);
      addEntity(S4.c, s, "common", S4.mint(), { shelf_item: { kind: "material", target: rowOf(S4.c, "common", fm), order: 0 } });
    });
    eq(S4.c.check().length, 0, codes(S4.c.check()));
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
    for (const [what, tables, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      const g = S.mint();
      step(S.c, what, (s) => { addPart(S.c, s, S.scene, S.empty, tables, {}, { guid: g }); });
      assert(issueOn(S.c.check(), code, g), `${what}: ${JSON.stringify(S.c.check())}`);
    }
    const S = sample();
    step(S.c, "ok", (s) => {
      addPart(S.c, s, S.scene, S.empty, { rotation: { axis: [0, 1, -0.5], angle: 180 } });
      addPart(S.c, s, S.scene, S.empty, { rotation: { axis: [0.3, -1, 0], angle: 12 }, scale: { xyz: [-1, 1, 1] } });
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

  it("#65（刀 5 乙改字）自成一块、里面没有部件的定义 → 块文件照样有、没有数组；读回来是空的", async () => {
    const c = ProjectFile.create(opts());
    let g = "";
    step(c, "empty", (s) => { g = c.addScene(s, { name: "空" }); });
    const b = await saved(c);
    assert((await unzip(b)).has(PP(g)), "file there");
    const c2 = await open(b);
    eq((await c2.directory(partsBlock(g))).arrays.length, 0);
    await c2.load(partsBlock(g));
    for (const t of c2.doc.block(partsBlock(g))!.tables.values()) eq(t.count, 0, t.name);
  });

  it("#66 装载一块不进撤销栈：前后撤销栈一样、「改过了」不变；装载之后撤销以前的步照样对", async () => {
    const { bytes, scene, layer } = await base();
    const c = await open(bytes);
    await c.load("common");
    const before = await canonOf(c, ["common"]);
    step(c, "rename layer", (s) => { const t = c.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新名字"); });
    const d = c.doc.timeline.depth, dirty = c.doc.isDirty(), tok = c.doc.token;
    await c.load(partsBlock(scene));
    eq(c.doc.timeline.depth, d); eq(c.doc.isDirty(), dirty); eq(c.doc.token, tok);
    assert(!!c.doc.timeline.undo(), "undo");
    eq(await canonOf(c, ["common"]), before);
    assert(c.isLoaded(partsBlock(scene)), "the loaded block stays");
    assert(!!c.doc.timeline.redo(), "redo");
  });

  it("#67 没装不等于没有：问没装进来的表、整块字节 → 回答「没装」", async () => {
    const { bytes, scene, geo } = await base();
    const c = await open(bytes);
    await throws(() => c.table(partsBlock(scene), "part"), (e) => e instanceof NotLoadedError, "table");
    await throws(() => c.table("common", "name"), (e) => e instanceof NotLoadedError, "common table");
    await throws(() => c.bytesOf(geoBlock(geo)), (e) => e instanceof NotLoadedError, "bytes");
    eq(c.blocks().filter((b) => b.loaded).length, 0);
  });

  it("#68 只读地取几列 = 整块装进来之后读到的；点了不存在的数组名 → 明说没有", async () => {
    const { bytes, scene, geo } = await base();
    const c = await open(bytes);
    const want = ["entity.guid", "entity.absent", "position.xyz", "part.in", "part.of", "name.text.bytes", "name.text.end"];
    const gwant = ["point.position", "face.corner_end", "face.material_slot"];   // 几何里不再有槽的 GUID（施工单第十八节）
    const cold = await c.take(partsBlock(scene), want), gcold = await c.take(geoBlock(geo), gwant);
    await c.load(partsBlock(scene)); await c.load(geoBlock(geo));
    const warm = await c.take(partsBlock(scene), want), gwarm = await c.take(geoBlock(geo), gwant);
    for (const n of want) eq(JSON.stringify([...warm.get(n)!.data]), JSON.stringify([...cold.get(n)!.data]), n);
    for (const n of gwant) eq(JSON.stringify([...gwarm.get(n)!.data]), JSON.stringify([...gcold.get(n)!.data]), n);
    const pos = c.table(partsBlock(scene), "position"), tx = cold.get("position.xyz")!.data;
    let k = 0;
    for (let r = 0; r < pos.end; r++) if (pos.alive(r)) for (let j = 0; j < 3; j++) eq(tx[k++], pos.col("xyz")[r * 3 + j]);
    await throws(() => c.take(partsBlock(scene), ["position.xyzw"]), /has no array position\.xyzw/, "unknown name");
    await throws(async () => (await open(bytes)).take(geoBlock(geo), ["face.nothing"]), /has no array face\.nothing/, "unknown name in a geometry");
  });

  it("#69 只读取出来的东西不能拿来改：对没装的块写 → 当场报错，文件和别的块都没动", async () => {
    const { bytes, geo, tex, scene } = await base();
    const c = await open(bytes);
    const s = c.doc.begin({ name: "try" });
    await throws(() => c.replaceGeometry(s, geo, makeGeometryBlock(2)), (e) => e instanceof NotLoadedError, "replaceGeometry");
    await throws(() => c.replaceTexture(s, tex, new Uint8Array([1])), (e) => e instanceof NotLoadedError, "replaceTexture");
    await throws(() => c.refRow(s, partsBlock(scene), geo), (e) => e instanceof NotLoadedError, "refRow");
    await throws(() => c.addScene(s), (e) => e instanceof NotLoadedError, "addScene needs common");
    s.cancel();
    const t = (await c.take(partsBlock(scene), ["position.xyz"])).get("position.xyz")!;
    const was = t.data[0];
    t.data[0] = was + 99;   // 在取出来的数组上乱写
    eq((await c.take(partsBlock(scene), ["position.xyz"])).get("position.xyz")!.data[0], was, "a scribble on a taken array does not reach the file");
    assert(sameBytes(await saved(c), bytes), "file unchanged");
  });

  it("#70 目录不读数据：只解开头（也不查规矩）", async () => {
    const S = sample();
    step(S.c, "many", (s) => { for (let i = 0; i < 3000; i++) addPart(S.c, s, S.scene, S.empty, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, name: { text: `部件 ${i}` } }); });
    const b = await saved(S.c);
    const c = await open(b);
    const size = (await entryInfo(b, PP(S.scene))).size;
    const s0 = c.readStats();
    const dir = await c.directory(partsBlock(S.scene));
    const s1 = c.readStats();
    assert(dir.arrays.length > 5, "has arrays");
    const inflated = s1.inflated - s0.inflated;
    assert(inflated < size / 10, `directory inflated ${inflated} of ${size}`);
    eq(s1.checkInflated, 0, "directory() does not trigger the check");
  });

  it("#71（刀 5 乙改字）一个定义被没装的那一块里的部件摆着 → 名单读之前「不知道」，读完有那一块；整块装进来回答不变；在它里面的不算用它", async () => {
    const { bytes, geo, geo2, scene, mat } = await base();
    const c = await open(bytes);
    eq(c.usersOf(geo).complete, false);
    await c.scanUses();
    const u1 = c.usersOf(geo);
    eq(u1.complete, true);
    assert(u1.users.includes(partsBlock(scene)), JSON.stringify(u1));
    await c.load(partsBlock(scene));
    eq(JSON.stringify(c.usersOf(geo)), JSON.stringify(u1));
    // 材质槽是 common 的明细（施工单第十八节）：用着 mat 的是 common 那一块（geo 的槽那一行），几何的块不指着外面
    eq(JSON.stringify(c.usersOf(mat).users), JSON.stringify(["common"]));
    eq(c.linksOf(geoBlock(geo))?.outgoing.size ?? 0, 0, "a geometry block points at nothing");
    // geo 里摆着 geo2（行在 scene 那一块）：geo2 被 scene 那一块用着；geo 只被 parts[0] 摆着，「在它里面」的那个部件不算用 geo
    const c2 = await open(bytes); await c2.scanUses();
    eq(JSON.stringify(c2.usersOf(geo).users), JSON.stringify([partsBlock(scene)]));
    eq(JSON.stringify([...c2.linksOf(partsBlock(scene))!.places.get(geo)!]), JSON.stringify([geo2]), "geo holds geo2 (stored with scene)");
  });

  it("#72 读一遍名单得到的「谁用了谁」= 全部装进来之后数出来的", async () => {
    const { bytes } = await base();
    const a = await open(bytes); await a.scanUses();
    const b = await open(bytes); await b.loadAll();
    for (const blk of a.blocks()) {
      const la = a.linksOf(blk.id), lb = b.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      const flat = (m: ReadonlyMap<string, ReadonlySet<string>>) => JSON.stringify([...m].map(([k, s]) => [k, [...s].sort()]).sort());
      eq(flat(la!.places), flat(lb!.places), `${blk.id} places`);
      eq(flat(la!.layers), flat(lb!.layers), `${blk.id} layers`);
    }
  });

  it("#73（刀 5 乙改）一个定义里好几个部件（一个摆网格体、两个摆同一个空定义，后两个没有位置）→ 读回逐格一样，都在这个定义里", async () => {
    const c = ProjectFile.create(opts());
    let sc = "";
    const g = ["33333333-0000-4000-8000-000000000001", "33333333-0000-4000-8000-000000000002", "33333333-0000-4000-8000-000000000003"];
    step(c, "top", (s) => {
      sc = c.addScene(s);
      const geo = c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(2), livesIn: sc });
      const sun = c.addDefinition(s, { kind: "empty", name: "灯", livesIn: sc });
      addPart(c, s, sc, geo, { position: { xyz: [1, 2, 3] }, name: { text: "模型" } }, {}, { guid: g[0] });
      addPart(c, s, sc, sun, { name: { text: "太阳" } }, {}, { guid: g[1] });
      addPart(c, s, sc, sun, { name: { text: "管理器" } }, {}, { guid: g[2] });
    });
    const c2 = await open(await saved(c));
    eq(await canon(c2), await canon(c));
    const pt = c2.table(partsBlock(sc), "part"), ent = c2.table(partsBlock(sc), "entity");
    eq(pt.count, 3);
    for (let r = 0; r < pt.end; r++) if (pt.alive(r)) eq(ent.guid(pt.col("in")[r]), sc);
    eq(c2.table(partsBlock(sc), "position").count, 1);
  });

  it("删资源（刀 5 乙改）：先知道没人用（名单不全 = 不删；有人摆着 = 不删；有定义住在它那一块 = 不删）；在它里面的部件一起删；删了能撤销", async () => {
    const { bytes, geo, geo2, scene, scene2, parts } = await base();
    const c = await open(bytes);
    await c.load("common");
    const s0 = c.doc.begin({ name: "rm" });
    await throws(() => c.removeResource(s0, geo), /scanUses/, "incomplete");
    s0.cancel();
    await c.scanUses();
    let host = "";   // 没人摆着、但有定义住在它那一块的
    step(c, "host", (s1) => { host = c.addScene(s1); c.addDefinition(s1, { kind: "empty", livesIn: host }); });
    const s = c.doc.begin({ name: "rm" });
    await throws(() => c.removeResource(s, geo), new RegExp(`still used by ${partsBlock(scene)}`), "used");
    await throws(() => c.removeResource(s, host), /stores the parts of/, "tenants");
    s.cancel();
    await c.load(partsBlock(scene));
    // 拿掉摆着 geo 的 parts[0]：geo 没人用了；删 geo = 在 geo 里面的 parts[1] 一起删，geo2 跟着没人用
    step(c, "unuse", (s2) => { c.deleteEntity(s2, partsBlock(scene), rowOf(c, partsBlock(scene), parts[0])); });
    await c.load(geoBlock(geo));
    step(c, "rm geo", (s3) => c.removeResource(s3, geo));
    assert(rowOf(c, partsBlock(scene), parts[1]) < 0, "the part inside geo went with it");
    assert(!c.blocks().some((b) => b.id === geoBlock(geo)) && !c.isLoaded(geoBlock(geo)), "geometry block gone");
    eq(JSON.stringify(c.usersOf(geo2).users), "[]", "geo2 is used by nobody now");
    step(c, "rm geo2", (s4) => c.removeResource(s4, geo2));
    const out = await unzip(await saved(c));
    assert(!out.has(GP(geo)) && !out.has(GP(geo2)), "not written");
    // 自成一块的：整块删掉；它里面摆着的 scene 就少了一个人用
    step(c, "rm scene2", (s5) => c.removeResource(s5, scene2));
    assert(!c.blocks().some((b) => b.id === partsBlock(scene2)), "its own block of parts is gone");
    assert(!(await unzip(await saved(c))).has(PP(scene2)), "not written");
    eq(c.check().length, 0, codes(c.check()));
    for (let i = 0; i < 3; i++) assert(!!c.doc.timeline.undo(), `undo ${i}`);
    assert(c.blocks().some((b) => b.id === geoBlock(geo)) && c.isLoaded(geoBlock(geo)) && rowOf(c, partsBlock(scene), parts[1]) >= 0, "back");
  });

  // ───────────── 第二段甲：第二十节 74–77 ─────────────

  it("#74（第三十三、三十七节）没装的块里有人的数组 → 存了之后这一块逐字节不变；没读过它，名单里就没有它，只算「还没看」", async () => {
    const { bytes, scene } = await base();
    const tp = PP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    const r1 = await saveBytes(c);
    assert(!c.isLoaded(partsBlock(scene)), "the block of parts stays unloaded");
    assert(r1.stats.copied.includes(partsBlock(scene)) && !r1.stats.encoded.includes(partsBlock(scene)), `copied, not re-encoded: ${JSON.stringify(r1.stats)}`);
    const now = await rawEntries(r1.bytes), odd0 = await rawEntries(odd);
    for (const [p, raw] of odd0) assert(sameBytes(now.get(p)!, raw), `${p} unchanged`);
    const h = readSafetensors((await unzip(r1.bytes)).get(tp)!).header;
    assert(h.arrays.has("future.thing") && h.meta["future.key"] === "x", "the unknown array and metadata ride along");
    const l1 = c.custom();
    assert(!l1.items.some((i) => i.block === partsBlock(scene)) && l1.unread >= 1, `the save did not look at the block of parts: ${JSON.stringify(l1)}`);
    // 读到它的时候才点名；再存照样原样抄
    await c.take(partsBlock(scene), ["entity.guid"]);
    const l2 = c.custom().items.filter((i) => i.block === partsBlock(scene)).map((i) => `${i.kind}:${i.name}`).join(",");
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
    const tp = PP(S.scene);
    const th = readSafetensors(z.get(tp)!).header;
    const byStart = [...th.arrays.values()].sort((x, y) => x.begin - y.begin).map((a) => a.name);
    const nf = NAMES_FIRST.filter((n) => th.arrays.has(n));
    eq(byStart.slice(0, nf.length).join(","), nf.join(","), "parts: names first");
    const gp = GP(S.big);
    const gh = parseHeader(z.get(gp)!, z.get(gp)!.length);
    eq([...gh.arrays.keys()].filter((n) => n.endsWith(".guid")).join(), "", "geometry: no GUID arrays (施工单第十八节：几何的块不指着外面)");
    const c = await open(b);
    const scannedSize = c.blocks().filter((x) => x.kind === "parts" || x.kind === "geometry").reduce((n, x) => n + z.get(x.path)!.length, 0);
    const r = await c.scanUses();
    const share = r.inflated / scannedSize;
    assert(share < 0.25, `scan inflated ${r.inflated} of ${scannedSize} bytes (${(share * 100).toFixed(1)}%)`);
    eq(c.readStats().checkInflated, 0, "scanUses() does not trigger the check");
    const full = await open(b); await full.loadAll();
    for (const blk of c.blocks()) {
      const la = c.linksOf(blk.id), lb = full.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      const flat = (m: ReadonlyMap<string, ReadonlySet<string>>) => JSON.stringify([...m].map(([k, s]) => [k, [...s].sort()]).sort());
      eq(flat(la!.places), flat(lb!.places), `${blk.id} places`);
      eq(flat(la!.layers), flat(lb!.layers), `${blk.id} layers`);
    }
    console.log(`    #77 名单：读 ${r.compressedRead} 压过的字节、解开 ${r.inflated}，这几块解开一共 ${scannedSize}（${(share * 100).toFixed(1)}%）`);
  });

  it("#86 有一块查不过 → 普通的存盘拒、原来的字节没动；另存一份时明说「有毛病也照样写」→ 写得出去，结果里点了那几条毛病的名", async () => {
    const S = sample(opts({ devChecks: false }));
    const first = await saveBytes(S.c);
    eq(first.issues.length, 0, "a clean save has no issues");
    const orig = first.bytes.slice();
    const c = await open(first.bytes, false);
    await c.load(partsBlock(S.scene));
    const g = S.mint();
    step(c, "orphan", (s) => { addEntity(c, s, partsBlock(S.scene), g, { name: { text: "不是部件" } }); });
    await throws(() => saveBytes(c), (x) => x instanceof ContractError && issueOn(x.issues, "not-a-part", g), "plain save refuses");
    assert(sameBytes(first.bytes, orig), "the original bytes are untouched");
    assert(c.doc.isDirty(), "still unsaved");
    await throws(() => saveBytes(c, { writeAnyway: true }), /only for saving a copy/, "writeAnyway over the file is refused");
    const r = await saveBytes(c, { asCopy: true, writeAnyway: true });
    assert(r.receipt.asCopy, "the receipt says copy");
    assert(issueOn(r.issues, "not-a-part", g) && r.issues.every((i) => i.block === partsBlock(S.scene)), `issues: ${JSON.stringify(r.issues)}`);
    const back = await open(r.bytes);
    const e = (await throws(() => back.load(partsBlock(S.scene)), (x) => x instanceof ContractError, "the copy's block of parts is refused on load")) as ContractError;
    assert(issueOn(e.issues, "not-a-part", g), e.message);
    await throws(() => saveBytes(c), (x) => x instanceof ContractError && issueOn(x.issues, "not-a-part", g), "plain save still refuses after writeAnyway");
    // 没装的块里有不认识的数组、而且查不过（第三十三节翻过来，原来这里要拒）：人没碰过它 → 存回原件照样成，它原样抄过去、不查
    const tp = PP(S.scene);
    const bad = await rezip(await withRawParts(orig, c, [S.scene]), (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.set("future.thing", { dtype: "U8", shape: [1], data: new Uint8Array([1]) }); })));
    const c2 = await open(bad, false);
    const r2 = await saveBytes(c2);
    eq(r2.issues.length, 0, "not checked");
    assert(r2.stats.copied.includes(partsBlock(S.scene)), JSON.stringify(r2.stats));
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
    eq(f.blocks().length, 8, "the block list is there (common, two blocks of parts, three geometries, two textures)");
    console.log(`    #78 打开：读了 ${src.reads.length} 段、${total} 字节（整份 ${bytes.length}）`);
  });

  it("#79 同一块同时被要两次 → 来源只读一次，两边拿到同一份", async () => {
    const { bytes, scene } = await base();
    const span = (await entrySpans(bytes)).get(PP(scene))!;
    const hits = (src: { reads: readonly (readonly [number, number])[] }) => src.reads.filter((r) => overlaps(r, span)).length;
    // 装两次
    const s1 = memorySource(bytes);
    const f = await ProjectFile.open(s1, opts()); f.unlock();
    const [a, b] = await Promise.all([f.load(partsBlock(scene)), f.load(partsBlock(scene))]);
    assert(a === b, "the same block");
    eq(hits(s1), 1, "loading twice at once reads the block once");
    // 只读地取两次 + 装一次，同时
    const s2 = memorySource(bytes);
    const g = await ProjectFile.open(s2, opts()); g.unlock();
    const [t1, t2, p] = await Promise.all([g.take(partsBlock(scene), ["position.xyz"]), g.take(partsBlock(scene), ["position.xyz", "entity.guid"]), g.load(partsBlock(scene))]);
    eq(hits(s2), 1, "two takes and a load at once read the block once");
    eq(JSON.stringify([...t1.get("position.xyz")!.data]), JSON.stringify([...t2.get("position.xyz")!.data]));
    eq(t1.get("position.xyz")!.token, t2.get("position.xyz")!.token);
    assert(p === g.doc.block(partsBlock(scene)), "loaded");
    eq(g.readStats().checkInflated, (await entryInfo(bytes, PP(scene))).size, "checked once");
  });

  it("#80 装到一半来源出错 → 明说是哪一块没读到；别的块照常；再要一次能成", async () => {
    const { bytes, scene, scene2, geo } = await base();
    const span = (await entrySpans(bytes)).get(PP(scene))!;
    const src = switchable(bytes);
    const f = await ProjectFile.open(src, opts()); f.unlock();
    src.failIn = span;
    const e = (await throws(() => f.load(partsBlock(scene)), (x) => x instanceof SourceReadError, "load")) as SourceReadError;
    assert(e.path === PP(scene) && e.message.includes(scene) && /the disk went away/.test(e.message), e.message);
    assert(!f.isLoaded(partsBlock(scene)), "nothing loaded");
    await throws(() => f.take(partsBlock(scene), ["entity.guid"]), (x) => x instanceof SourceReadError, "take fails the same way");
    await f.load(partsBlock(scene2)); await f.load(geoBlock(geo)); await f.load("common");
    eq(f.issues().length, 0, "a read error is not a contract problem");
    src.failIn = null;
    await f.load(partsBlock(scene));
    assert(f.isLoaded(partsBlock(scene)), "loads on the next try");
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
    await throws(() => f.load(partsBlock(scene)), (x) => x instanceof LockedError, "load");
    await throws(() => f.load("common"), (x) => x instanceof LockedError, "load common");
    await throws(() => saveBytes(f), (x) => x instanceof LockedError, "save");
    eq((await f.directory(partsBlock(scene))).block, partsBlock(scene));
    eq((await f.take(partsBlock(scene), ["entity.guid"])).get("entity.guid")!.shape[1], 16);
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
    await f.load("common"); await f.load(partsBlock(scene));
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
    assert(f.isLoaded(partsBlock(scene)), "locking does not unload");
    f.unlock();
    assert(!!f.doc.timeline.undo(), "undo after unlocking");
    // 读到一半又锁上（问题 10）：读完那一下拒、什么都没装；解锁再装 = 行
    const g = await ProjectFile.open(memorySource(bytes), opts()); g.unlock();
    const pending = g.load(partsBlock(scene));
    g.lock();
    await throws(() => pending, (x) => x instanceof LockedError && /locked while it was being read/.test(x.message), "a load that finishes after lock()");
    assert(!g.isLoaded(partsBlock(scene)), "nothing was loaded");
    g.unlock(); await g.load(partsBlock(scene));
    assert(g.isLoaded(partsBlock(scene)), "loads after unlocking");
  });

  it("#84 一格 1 毫米、64 位的文件 → 读得进来，世界里的位置算得对；存回去格子不变", async () => {
    const { bytes, scene, parts } = await base();
    const tp = PP(scene);
    const BIG = 3_000_000_000_000n;   // 3e12 mm = 3e9 m：32 位放不下
    const mm = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => {
      const old = t.get("position.xyz")!;
      const v = BigInt64Array.from(old.data as Int32Array, (x) => BigInt(x));
      v[0] = BIG; v[1] = -2n;
      t.set("position.xyz", { dtype: "I64", shape: old.shape, data: v });
      meta["unit.position.xyz"] = "1e-3 m";
    })));
    const f = await open(mm);
    const cold = (await f.take(partsBlock(scene), ["position.xyz"])).get("position.xyz")!;
    eq(cold.dtype, "I64"); assert(cold.data instanceof Float64Array, "I64 comes back as f64");
    eq(cold.data[0], 3e12); eq(cold.data[1], -2);
    eq(f.issues().length, 0, `no problems: ${JSON.stringify(f.issues())}`);
    await f.load(partsBlock(scene));
    const t = f.table(partsBlock(scene), "position");
    const grid = t.grid("xyz")!;
    eq(JSON.stringify(grid), JSON.stringify({ unit: "1e-3 m", step: 0.001, bits: 64 }));
    const row = (() => { const e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table(partsBlock(scene), "entity").guid(e[r]) === parts[0]) return r; return -1; })();
    eq(t.col("xyz")[row * 3] * grid.step, 3e9, "world x in metres");
    eq(t.col("xyz")[row * 3 + 1] * grid.step, -0.002, "world y in metres");
    // 存：没动 = 原样抄；动过 = 重新编码，还是 I64、还是 1 毫米
    assert(sameBytes((await rawEntries(await saved(f))).get(tp)!, (await rawEntries(mm)).get(tp)!), "copied as is");
    await touch(f, partsBlock(scene), guidSeq(11));
    const r = await saveBytes(f);
    assert(r.stats.encoded.includes(partsBlock(scene)), "re-encoded");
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
    const want = ["entity.guid", "position.xyz", "part.of"];
    const cold = await f.take(partsBlock(scene), want), gcold = await f.take(geoBlock(geo), ["point.position"]);
    await f.load(partsBlock(scene)); await f.load(geoBlock(geo));
    const warm = await f.take(partsBlock(scene), want), gwarm = await f.take(geoBlock(geo), ["point.position"]);
    for (const n of want) eq(warm.get(n)!.token, cold.get(n)!.token, n);
    eq(gwarm.get("point.position")!.token, gcold.get("point.position")!.token);
    eq(gcold.get("point.position")!.token, stampOfBytes(makeGeometryBlock(6, [mat])), "same bytes, same token");
    eq(f.doc.block(geoBlock(geo))!.token, gcold.get("point.position")!.token, "the loaded block's token");
    // 会记账的读：peek 只给装着的数的列（0 拷贝、只到 table.end），记号和 take 的一样；文字 / GUID 的列拒（问题 14）
    const seen: string[] = [];
    const rd = f.reads((r) => seen.push(`${r.array}@${r.token}`));
    const pk = rd.peek(partsBlock(scene), "position.xyz");
    assert(pk !== NOT_LOADED, "loaded → peek answers");
    if (pk !== NOT_LOADED) {
      const t = f.table(partsBlock(scene), "position");
      eq(pk.data.length, t.end * 3, "only up to table.end");
      eq(pk.token, cold.get("position.xyz")!.token, "peek token = take token");
      for (let i = 0; i < pk.data.length; i++) eq(pk.data[i], t.col("xyz")[i], `value ${i}`);
    }
    await throws(() => rd.peek(partsBlock(scene), "entity.guid"), /not a numeric array/, "guid column → take()");
    await throws(() => rd.peek(partsBlock(scene), "name.text.bytes"), /not a numeric array/, "text column → take()");
    eq(seen.length, 1, "only the successful peek is recorded");
    const cold2 = await open(bytes);
    eq(cold2.reads(() => undefined).peek(partsBlock(scene), "position.xyz"), NOT_LOADED, "not loaded → NOT_LOADED");
    // 改一格：那一列换了，别的列不变；撤销：回来
    step(f, "move", (s) => { const t = f.table(partsBlock(scene), "position"); for (let r = 0; r < t.end; r++) if (t.alive(r)) { t.set(s, "xyz", r, [1, 1, 1]); break; } });
    const moved = await f.take(partsBlock(scene), want);
    assert(moved.get("position.xyz")!.token !== cold.get("position.xyz")!.token, "the changed column has a new token");
    eq(moved.get("part.of")!.token, cold.get("part.of")!.token, "an untouched column keeps its token");
    assert(!!f.doc.timeline.undo(), "undo");
    eq((await f.take(partsBlock(scene), want)).get("position.xyz")!.token, cold.get("position.xyz")!.token, "undo gives the token back");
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
    const mis = (await throws(async () => { const z = await rezip(r.bytes, (m) => m.set(PP(scene), new Uint8Array([1, 2, 3]))); await f.adopt(r.receipt, memorySource(z)); }, (x) => x instanceof AdoptMismatchError, "a block changed")) as AdoptMismatchError;
    assert(mis.path === PP(scene), mis.message);
    eq(events.filter((e) => e.why === "source").length, 0, "nothing adopted");
    const n0 = old.reads.length;
    await f.load(partsBlock(scene));   // 旧来源照用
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
    const tp = PP(scene);
    const huge = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => {
      const old = t.get("position.xyz")!;
      const v = BigInt64Array.from(old.data as Int32Array, (x) => BigInt(x));
      v[3] = 2n ** 53n + 2n;   // 第 1 行的 x
      t.set("position.xyz", { dtype: "I64", shape: old.shape, data: v });
      meta["unit.position.xyz"] = "1e-6 m";
    })));
    const f = await open(huge);
    eq((await f.take(partsBlock(scene), ["entity.guid"])).get("entity.guid")!.shape[1], 16, "other arrays read fine");
    const iss = f.issues().filter((i) => i.block === partsBlock(scene));
    assert(iss.length === 1 && iss[0].code === "block-format" && /position\.xyz row 1 is 9007199254740994/.test(iss[0].detail), JSON.stringify(f.issues()));
    await throws(() => f.take(partsBlock(scene), ["position.xyz"]), (x) => x instanceof BlockFormatError && /position\.xyz row 1/.test(x.message), "take the column");
    const e = (await throws(() => f.load(partsBlock(scene)), (x) => x instanceof ContractError, "load")) as ContractError;
    assert(e.message.includes(`block ${partsBlock(scene)}`) && /row 1/.test(e.message), e.message);
    await f.load(partsBlock(scene2));
  });

  it("#96 存到一半来源或去处出错 → 没有回执、「改过了」不变、再存一次能成", async () => {
    const { bytes, scene, layer } = await base();
    const src = switchable(bytes);
    const f = await ProjectFile.open(src, opts()); f.unlock();
    await f.load("common");
    step(f, "rename", (s) => { const t = f.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && f.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新"); });
    const workbench = await handBack(f);
    const tok = f.doc.token;
    // 来源出错（抄没装的那一块部件的时候）
    src.failIn = (await entrySpans(bytes)).get(PP(scene))!;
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

  it("#97（刀 5 乙改字）一份不合规矩的文件（一个部件在 scene 里、行却存在 scene2 那一块）→ 锁着打开、读得到、issues() 点名；解锁装它 = 拒；别的块照常装；另存一份 = 行", async () => {
    const S = sample(opts({ devChecks: false }));
    const good = await saved(S.c, DESK);
    const g = S.mint();
    step(S.c, "misplaced", (s) => { addPart(S.c, s, S.scene, S.empty, {}, {}, { block: partsBlock(S.scene2), guid: g }); });
    const bad = await withRawParts(good, S.c, [S.scene2]);
    const f = await ProjectFile.open(memorySource(bad), opts());
    assert(f.locked, "opens locked");
    eq(f.issues().length, 0, "common is clean; the block of parts is not read yet");
    const events: FileEvent[] = [];
    f.onEvent((e) => events.push(e));
    await f.directory(partsBlock(S.scene2)); await f.scanUses();
    eq(f.issues().length, 0, "directory() and scanUses() do not check");
    const got = (await f.take(partsBlock(S.scene2), ["entity.guid"])).get("entity.guid")!;
    assert(got.shape[0] >= 2, "the block reads fine");
    assert(issueOn(f.issues(), "part-home", g), JSON.stringify(f.issues()));
    eq(events.filter((e) => e.why === "issues").length, 1, "one event");
    const extra = f.readStats().checkInflated;
    eq(extra, (await entryInfo(bad, PP(S.scene2))).size, "the check read the block once, whole");
    await f.take(partsBlock(S.scene2), ["entity.guid"]);
    eq(f.readStats().checkInflated, extra, "checked once");
    f.unlock();
    const e = (await throws(() => f.load(partsBlock(S.scene2)), (x) => x instanceof ContractError, "load the bad block")) as ContractError;
    assert(issueOn(e.issues, "part-home", g) && e.message.includes(S.scene2), e.message);
    await f.load(partsBlock(S.scene)); await f.load(geoBlock(S.geo)); await f.load("common");
    const copy = await saveBytes(f, { asCopy: true });
    assert(sameBytes(copy.bytes, bad), "a copy of the file as it is");
    const again = await open(copy.bytes);
    await again.take(partsBlock(S.scene2), ["entity.guid"]);
    assert(issueOn(again.issues(), "part-home", g), "the copy says the same");
    console.log(`    #97 查规矩多读的：那一块部件整块 ${extra} 字节（只一次）`);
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
    await f.load(partsBlock(S.scene));
    assert(sameBytes((await saveBytes(f, { asCopy: true })).bytes, bad), "a copy of the file as it is");
  });

  it("resolve（施工自加，守 commonIndex）：common 里占位的行不算住在 common；锁着和装进来以后查到的一样；common 改一步、撤销，查到的种类跟着变", async () => {
    const S = sample(opts({ devChecks: false }));
    const shelf = S.mint(), stranger = S.mint();
    step(S.c, "shelf", (s) => { addEntity(S.c, s, "common", shelf, { shelf_item: { kind: "object", target: S.c.refRow(s, "common", S.parts[0]), order: 0 } }); });
    const bytes = await saved(S.c, DESK);
    const f = await ProjectFile.open(memorySource(bytes), opts());
    const kinds = (): string => JSON.stringify([S.parts[0], S.layer, S.geo, S.tex, shelf, stranger].map((x) => f.resolve(x)));
    const want = JSON.stringify([null, "layer", "definition", "texture", "other", null]);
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
    step(S.c, "misplaced", (s) => { addPart(S.c, s, S.scene, S.empty, {}, {}, { block: partsBlock(S.scene2), guid: g }); });
    const tp2 = PP(S.scene2);
    const bad = await rezip(await withRawParts(good, S.c, [S.scene2]), (m) => m.set(tp2, editSafetensors(m.get(tp2)!, (t, meta) => { t.set("future.thing", { dtype: "I32", shape: [1], data: new Int32Array([7]) }); meta["future.key"] = "y"; })));
    const f = await open(bad);
    // 人改的是别的块
    await f.load(partsBlock(S.scene));
    step(f, "elsewhere", (s) => { addPart(f, s, S.scene, S.empty, { name: { text: "别处" } }); });
    const r1 = await saveBytes(f);
    assert(r1.stats.copied.includes(partsBlock(S.scene2)) && r1.stats.encoded.includes(partsBlock(S.scene)), JSON.stringify(r1.stats));
    eq(r1.issues.length, 0, "nothing checked, nothing listed");
    assert(sameBytes((await rawEntries(r1.bytes)).get(tp2)!, (await rawEntries(bad)).get(tp2)!), "the bad block is copied byte for byte");
    // 读过它（毛病点了名）也一样：没装 = 没改过
    await f.take(partsBlock(S.scene2), ["entity.guid"]);
    assert(issueOn(f.issues(), "part-home", g), JSON.stringify(f.issues()));
    const r2 = await saveBytes(f);
    assert(r2.stats.copied.includes(partsBlock(S.scene2)), JSON.stringify(r2.stats));
    assert(sameBytes((await rawEntries(r2.bytes)).get(tp2)!, (await rawEntries(bad)).get(tp2)!), "still copied after reading it");
  });

  it("#99 装了没改的块里有不认识的数组 → 存了之后这一块逐字节不变（改了又撤销回去也一样）", async () => {
    const { bytes, scene, empty, mint } = await base();
    const tp = PP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    await c.load(partsBlock(scene)); await c.load("common");
    assert(c.custom().items.some((i) => i.block === partsBlock(scene) && i.name === "future.thing"), "named when it was read");
    step(c, "common only", (s) => { addEntity(c, s, "common", mint(), { layer: { visible: 0 } }); });
    const want = (await rawEntries(odd)).get(tp)!;
    const r1 = await saveBytes(c);
    assert(r1.stats.copied.includes(partsBlock(scene)) && !r1.stats.encoded.includes(partsBlock(scene)), JSON.stringify(r1.stats));
    assert(sameBytes((await rawEntries(r1.bytes)).get(tp)!, want), "loaded, untouched → copied as it is");
    step(c, "parts", (s) => { addPart(c, s, scene, empty, { name: { text: "一下" } }); });
    assert(!!c.doc.timeline.undo(), "undo");
    const r2 = await saveBytes(c);
    assert(r2.stats.copied.includes(partsBlock(scene)), `undone back to the loaded token → copied: ${JSON.stringify(r2.stats)}`);
    assert(sameBytes((await rawEntries(r2.bytes)).get(tp)!, want), "still the same bytes");
  });

  it("#100（第三十七节翻）装了、改了的块里有人的数组 → 存了之后那个数组原样还在", async () => {
    const { bytes, scene, mint } = await base();
    const tp = PP(scene);
    const odd = await rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = await open(odd);
    await touch(c, partsBlock(scene), mint);
    const r = await saveBytes(c);
    assert(r.stats.encoded.includes(partsBlock(scene)), JSON.stringify(r.stats));
    const st = readSafetensors((await unzip(r.bytes)).get(tp)!);
    eq(Array.from(st.tensors.get("future.thing")!.data as Float64Array).join(","), "1,2", "the person's array carried");
    eq(st.header.meta["future.key"], "x", "unknown metadata carried");
    eq(await canon(await open(r.bytes), { program: true }), await canon(await open(bytes), { program: true }));
    eq(await canon(await open(r.bytes)), await canon(await open(odd)), "and with the person's things, the same as the file it came from");
  });

  it("#101 守卫：只改一小块再存 → 这一次存盘解开的字节是零，也没去读任何没改过的块的头", async () => {
    const F = await bigFile();
    const tp = PP(F.scene);
    // 没装的大块部件里带着不认识的东西：以前的存盘会去看它的头
    const odd = await rezip(F.bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.set("future.thing", { dtype: "I32", shape: [1], data: new Int32Array([1]) }); })));
    const c = await open(odd);
    await c.load(partsBlock(F.scene2));
    step(c, "small", (s) => { addPart(c, s, F.scene2, F.empty, { name: { text: "小" } }); });
    const workbench = await handBack(c);   // 桌面条目交回是上层读的（34 字节的 desk.json），不算这次存盘
    const s0 = c.readStats();
    const r = await saveBytes(c, { workbench });
    const s1 = c.readStats();
    eq(s1.inflated - s0.inflated, 0, "inflated");
    eq(s1.compressedRead - s0.compressedRead, 0, "compressed bytes read (head peeks show up here)");
    eq(s1.directoryBytes - s0.directoryBytes, 0, "header bytes");
    eq(s1.checkInflated - s0.checkInflated, 0, "rule checks");
    assert(s1.rawCopied - s0.rawCopied > 3 << 20, `copied as raw ranges: ${s1.rawCopied - s0.rawCopied}`);
    eq(r.stats.encoded.join(","), partsBlock(F.scene2), "only the changed block is encoded");
    console.log(`    #101 只改一小块再存：解开 0、读头 0、按段原样抄 ${s1.rawCopied - s0.rawCopied} 字节`);
  });

  // ───────────── 刀 5 乙新加：契约第四稿第三、七节，施工单第四十节 102–105 ─────────────

  it("#102（刀 5 乙新加，第七节第 7 条）孤儿 = 从入口和素材架出发、顺着程序认识的引用走不到的资源；追加的来历（以前的 copied_from）不算用着；货架摆着的外来的算用着；名单不全 = 答不了；锁着读名单和装进来答的一样", async () => {
    const S = sample();
    const want: string[] = [];
    let shelved = "", shelvedAlien = "";
    step(S.c, "extras", (s) => {
      const tex2 = S.c.addTexture(s, { value: "color", content: "paint", media_type: "image/png", ext: "png", bytes: new Uint8Array([137, 80, 78, 71, 7]) });
      const mat2 = S.mint(); addEntity(S.c, s, "common", mat2, { material: { color: [1, 0, 0], color_texture: rowOf(S.c, "common", tex2) } });
      const x = S.mint(), xr = addEntity(S.c, s, "common", x, { external_file: { path: "lib/a.catsup" } });
      const f = S.mint(); addEntity(S.c, s, "common", f, { imports: { file: xr, remote_guid: "eeeeeeee-0000-4000-8000-000000000002", how: "link", as: "material" } });
      const loose = S.c.addDefinition(s, { kind: "empty", livesIn: S.scene });
      const inner = S.c.addDefinition(s, { kind: "empty", livesIn: S.scene });
      addPart(S.c, s, loose, inner);   // 只在一个孤儿里面摆着 = 也是孤儿
      shelved = S.c.addDefinition(s, { kind: "empty", livesIn: S.scene });
      addEntity(S.c, s, "common", S.mint(), { shelf_item: { kind: "object", target: rowOf(S.c, "common", shelved), order: 0 } });
      const mat3 = S.mint(); addEntity(S.c, s, "common", mat3, { material: { color: [0, 1, 0] } });
      S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.geo), remote_guid: mat3, how: "append" });   // 只是一栏 GUID，不救 mat3
      const layer2 = S.mint(); addEntity(S.c, s, "common", layer2, { layer: { visible: 1 } });
      // 第 3 集刀 1a：货架摆着的外来的（链接来的材质）= 用着；它的外面的文件也走得到
      const x2r = addEntity(S.c, s, "common", S.mint(), { external_file: { path: "../共用/b.catsup" } });
      shelvedAlien = S.mint(); addEntity(S.c, s, "common", shelvedAlien, { imports: { file: x2r, remote_guid: "eeeeeeee-0000-4000-8000-000000000003", how: "link", as: "material" } });
      addEntity(S.c, s, "common", S.mint(), { shelf_item: { kind: "material", target: rowOf(S.c, "common", shelvedAlien), order: 1 } });
      want.push(`texture ${tex2}`, `material ${mat2}`, `external_file ${x}`, `alien ${f}`, `definition ${loose}`, `definition ${inner}`, `material ${mat3}`, `layer ${layer2}`);
    });
    const list = (a: { complete: boolean; orphans: readonly { guid: string; kind: string }[] }) => { assert(a.complete, "complete"); return JSON.stringify(a.orphans.map((o) => `${o.kind} ${o.guid}`).sort()); };
    const expected = JSON.stringify(want.sort());
    eq(list(S.c.orphans()), expected, "built in memory");
    assert(!expected.includes(S.mat) && !expected.includes(S.tex) && !expected.includes(shelved) && !expected.includes(shelvedAlien), "reached through the geometry, through a material, from the shelf (an alien too)");
    const bytes = await saved(S.c);
    const c = await open(bytes);
    eq(JSON.stringify(c.orphans()), JSON.stringify({ complete: false, orphans: [] }), "nothing scanned: cannot tell");
    await c.scanUses();
    eq(list(c.orphans()), expected, "names only, common not loaded");
    await c.load("common");
    eq(list(c.orphans()), expected, "common loaded");
    await c.loadAll();
    eq(list(c.orphans()), expected, "everything loaded");
  });

  it("#103（刀 5 乙新加，第三节；第 3 集刀 1a 换成来历表）外面的文件、链接来的资源、追加的来历：存了读回逐格一样；部件可以摆外来的定义，摆外来的材质 = 报", async () => {
    const R1 = "eeeeeeee-0000-4000-8000-000000000011", R2 = "eeeeeeee-0000-4000-8000-000000000012";
    const S = sample();
    let x = "", fd = "", fm = "";
    step(S.c, "aliens", (s) => {
      x = S.mint(); const xr = addEntity(S.c, s, "common", x, { external_file: { path: "lib/零件 库/螺丝.catsup" } });
      fd = S.mint(); addEntity(S.c, s, "common", fd, { imports: { file: xr, remote_guid: R1, how: "link", as: "definition" }, name: { text: "螺丝" } });
      fm = S.mint(); addEntity(S.c, s, "common", fm, { imports: { file: xr, remote_guid: R2, how: "link", as: "material" } });
      S.c.table("common", "imports").addRow(s, { entity: rowOf(S.c, "common", S.geo2), remote_guid: R1, how: "append" });
      addPart(S.c, s, S.scene, fd, { position: { xyz: [9, 9, 9] } });
    });
    eq(S.c.check().length, 0, codes(S.c.check()));
    const c2 = await open(await saved(S.c));
    eq(await canon(c2), await canon(S.c));
    await c2.load("common");
    const ft = c2.table("common", "imports"), fe = ft.col("entity"), fh = ft.has("file"), ah = ft.has("as");
    const got = [];
    for (let r = 0; r < ft.end; r++) if (ft.alive(r)) got.push(`${c2.table("common", "entity").guid(fe[r])} ${ft.guidAt("remote_guid", r)} ${ft.text("how", r)} ${ah[r] ? ft.text("as", r) : "-"} ${fh[r] ? "file" : "-"}`);
    eq(JSON.stringify(got.sort()), JSON.stringify([`${fd} ${R1} link definition file`, `${fm} ${R2} link material file`, `${S.geo2} ${R1} append - -`].sort()));
    await c2.scanUses();
    eq(JSON.stringify(c2.orphans().orphans.map((o) => o.guid)), JSON.stringify([fm]), "the placed alien definition and its file are reached; the alien material is not");
    const B = sample(opts({ devChecks: false }));
    let g = "";
    step(B.c, "of an alien material", (s) => {
      const xr = addEntity(B.c, s, "common", B.mint(), { external_file: { path: "lib/a.catsup" } });
      const m = B.mint(); addEntity(B.c, s, "common", m, { imports: { file: xr, remote_guid: R2, how: "link", as: "material" } });
      g = addPart(B.c, s, B.scene, m).guid;
    });
    assert(issueOn(B.c.check(), "target-kind", g), codes(B.c.check()));
  });

  it("#104（刀 5 乙新加）建定义、加部件的门：种类不认识、该给几何没给 / 不该给给了、住进不自成一块的东西、部件的老家没装、在不是定义的东西里加部件 → 抛，什么都没动", async () => {
    const { bytes, scene, geo, empty, layer } = await base();
    const c = await open(bytes);
    await c.load("common");
    const depth = c.doc.timeline.depth;
    const s = c.doc.begin({ name: "gates" });
    await throws(() => c.addDefinition(s, { kind: "nurbs" as unknown as "empty" }), /not one of/, "kind");
    await throws(() => c.addDefinition(s, { kind: "mesh", livesIn: scene }), /needs its geometry/, "mesh without geometry");
    await throws(() => c.addDefinition(s, { kind: "empty", geometry: makeGeometryBlock(2), livesIn: scene }), /has no geometry/, "empty with geometry");
    await throws(() => c.addDefinition(s, { kind: "empty", livesIn: geo }), /stores parts of its own/, "live in a definition that lives elsewhere");
    await throws(() => c.addDefinition(s, { kind: "empty", livesIn: layer }), /stores parts of its own/, "live in a layer");
    await throws(() => c.addPart(s, scene, geo), (e) => e instanceof NotLoadedError, "the home block is not loaded");
    await throws(() => c.addPart(s, layer, geo), /is not a definition whose parts/, "in a layer");
    s.cancel();
    eq(c.doc.timeline.depth, depth);
    assert(sameBytes(await saved(c, DESK), bytes), "nothing changed");
    eq(c.homeOf(geo), scene); eq(c.homeOf(scene), scene); eq(c.homeOf(layer), null);
    await c.load(partsBlock(scene));
    const got: { p?: { readonly block: BlockId; readonly guid: string } } = {};
    step(c, "in geo", (s2) => { got.p = c.addPart(s2, geo, empty); });
    eq(got.p!.block, partsBlock(scene), "a part in geo goes to the block geo lives in");
    eq(c.check().length, 0, codes(c.check()));
  });

  it("#105（刀 5 乙新加，第四十节第 1 条）一个定义既有几何又自成一块 → 两块，身份 = 种类 + 谁的；存了读回还是这两块；删它两块一起走", async () => {
    const S = sample();
    let d = "", placing = "";
    step(S.c, "both", (s) => {
      d = S.c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(4), name: "车" });
      addPart(S.c, s, d, S.geo2, { position: { xyz: [0, 0, 1] } });
      placing = addPart(S.c, s, S.scene, d).guid;
    });
    const mine = (c: ProjectFile) => JSON.stringify(c.blocks().filter((b) => b.owner === d).map((b) => `${b.kind} ${b.id} ${b.path}`).sort());
    const want = JSON.stringify([`geometry ${geoBlock(d)} ${GP(d)}`, `parts ${partsBlock(d)} ${PP(d)}`]);
    eq(mine(S.c), want);
    const c2 = await open(await saved(S.c));
    eq(mine(c2), want);
    eq(await canon(c2), await canon(S.c));
    await c2.loadAll();
    step(c2, "unplace", (s) => { c2.deleteEntity(s, partsBlock(S.scene), rowOf(c2, partsBlock(S.scene), placing)); });
    step(c2, "rm", (s) => c2.removeResource(s, d));
    eq(mine(c2), "[]");
    const out = await unzip(await saved(c2));
    assert(!out.has(GP(d)) && !out.has(PP(d)), "neither block is written");
    eq(c2.check().length, 0, codes(c2.check()));
  });

  it("#106（刀 5 丙新加，第七节第 8 条）用定义、材质、贴图的三处都收 as 对得上的外来的资源；as 对不上、指着别的种类 = 种类不对；两条路（锁着读、装进来查）报的一样", async () => {
    const R = "eeeeeeee-0000-4000-8000-000000000031";
    // 合规矩：部件摆外来的定义、材质槽里放外来的材质、材质用外来的贴图（两份文件共用一张贴图就是这样）
    const S = sample();
    let fd = "", fm = "", ft = "", x = "", mat2 = "", g = "";
    step(S.c, "alien uses", (s) => {
      x = S.mint(); const xr = addEntity(S.c, s, "common", x, { external_file: { path: "lib/共用.catsup" } });
      fd = S.mint(); addEntity(S.c, s, "common", fd, { imports: { file: xr, remote_guid: R, how: "link", as: "definition" } });
      fm = S.mint(); addEntity(S.c, s, "common", fm, { imports: { file: xr, remote_guid: R, how: "link", as: "material" } });
      ft = S.mint(); addEntity(S.c, s, "common", ft, { imports: { file: xr, remote_guid: R, how: "link", as: "texture" } });
      mat2 = S.mint(); addEntity(S.c, s, "common", mat2, { material: { color: [1, 1, 1], color_texture: rowOf(S.c, "common", ft) } });
      g = addMesh(S.c, s, 4, [fm, mat2], { seed: 5, livesIn: S.scene });
      addPart(S.c, s, S.scene, fd);
      addPart(S.c, s, S.scene, g);
    });
    eq(S.c.check().length, 0, codes(S.c.check()));
    const fine = await saved(S.c);
    const lockedFine = await ProjectFile.open(memorySource(fine), opts());
    await lockedFine.take(geoBlock(g), ["face.material_slot"]);
    await lockedFine.take(partsBlock(S.scene), ["entity.guid"]);
    eq(lockedFine.issues().length, 0, `locked read: ${JSON.stringify(lockedFine.issues())}`);
    const c2 = await open(fine);
    await c2.loadAll();
    eq(c2.check().length, 0, codes(c2.check()));
    await c2.scanUses();
    eq(JSON.stringify(c2.orphans()), JSON.stringify({ complete: true, orphans: [] }), "the aliens are reached through their uses, and so is the file they come from");
    // 不合规矩：as 对不上 / 指着别的种类，每一处一条，说是谁
    const B = sample(opts({ devChecks: false }));
    let bm = "", bg = "", bl = "";
    step(B.c, "wrong kinds", (s) => {
      const xr = addEntity(B.c, s, "common", B.mint(), { external_file: { path: "lib/a.catsup" } });
      const asMat = B.mint(); addEntity(B.c, s, "common", asMat, { imports: { file: xr, remote_guid: R, how: "link", as: "material" } });
      const asTex = B.mint(); addEntity(B.c, s, "common", asTex, { imports: { file: xr, remote_guid: R, how: "link", as: "texture" } });
      bm = B.mint(); addEntity(B.c, s, "common", bm, { material: { color: [0, 0, 0], color_texture: rowOf(B.c, "common", asMat) } });   // 材质用的贴图 → as 是材质
      // 槽是 common 的明细（施工单第十八节）：材质槽 → as 是贴图、→ 层；第三格是真材质，不报；UV 槽 → 材质
      bg = B.c.addDefinition(s, { kind: "mesh", geometry: makeGeometryBlock(3, [asTex, B.layer, B.mat], 2), livesIn: B.scene });
      addSlots(B.c, s, bg, [asTex, B.layer, B.mat]);
      addSlots(B.c, s, bg, [B.mat], "uv_slot");
      bl = addPart(B.c, s, B.scene, asTex).guid;   // 部件摆 as 是贴图的
    });
    const want = (iss: readonly ContractIssue[]) => JSON.stringify(iss.filter((i) => i.code === "target-kind").map((i) => `${i.entity} ${i.detail.split(" points at ")[0]}`).sort());
    const expect = JSON.stringify([`${bm} material.color_texture`, `${bg} uv_slot.uv_set`, `${bg} material_slot.material`, `${bg} material_slot.material`, `${bl} part.of`].sort());
    eq(want(B.c.check()), expect, "in memory");
    eq(codes(B.c.check()), "target-kind", "nothing else");
    const bad = (await saveBytes(B.c, { asCopy: true, writeAnyway: true })).bytes;
    const f = await ProjectFile.open(memorySource(bad), opts());
    await f.take(partsBlock(B.scene), ["entity.guid"]);   // 槽在 common，打开就查了；部件摆着谁要读那一块
    eq(want(f.issues()), expect, "the locked reader names the same ones");
    f.unlock();
    await throws(() => f.load("common"), (e) => e instanceof ContractError && issueOn(e.issues, "target-kind", bg), "loading common with wrong slots is refused");
  });

  it("#107（刀 5 丙新加，第七节第 2 条）资源挂 in_layer / locked / hidden = 毛病，和位置一样只许挂在部件上；锁着打开一读 common 就点名", async () => {
    const S = sample(opts({ devChecks: false }));
    const who: string[] = [];
    step(S.c, "on resources", (s) => {
      S.c.table("common", "in_layer").addRow(s, { entity: rowOf(S.c, "common", S.mat), layer: rowOf(S.c, "common", S.layer) });
      S.c.table("common", "locked").addRow(s, { entity: rowOf(S.c, "common", S.geo) });
      S.c.table("common", "hidden").addRow(s, { entity: rowOf(S.c, "common", S.layer) });
      S.c.table("common", "hidden").addRow(s, { entity: rowOf(S.c, "common", S.tex) });
      who.push(S.mat, S.geo, S.layer, S.tex);
    });
    const list = (iss: readonly ContractIssue[]) => JSON.stringify(iss.map((i) => `${i.code} ${i.entity}`).sort());
    const expect = JSON.stringify(who.map((g) => `resource-with-part-table ${g}`).sort());
    eq(list(S.c.check()), expect, "in memory: each one, nothing else (not part-table-in-common)");
    const bad = (await saveBytes(S.c, { asCopy: true, writeAnyway: true })).bytes;
    const f = await ProjectFile.open(memorySource(bad), opts());
    eq(list(f.issues()), expect, "the locked reader names them on open");
    // 部件上照旧可以
    const P = sample();
    step(P.c, "on a part", (s) => { addPart(P.c, s, P.scene, P.empty, { locked: {}, hidden: {} }, { "in_layer.layer": P.layer }); });
    eq(P.c.check().length, 0, codes(P.c.check()));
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
      [MANIFEST_PATH, 8], [COMMON_PATH, 8], [PP(S.scene), 8], [GP(S.geo), 8],
      [defaultBlockPath("texture", S.tex, "png"), 0], [defaultBlockPath("texture", ora, "ora"), 0], [defaultBlockPath("texture", bin, "bin"), 8],
      ["workbench/desk.json", 8], [THUMBNAIL_PATH, 0], ["derived/cache.bin", 8], ["derived/look.png", 0],
      ["extra/a.txt", 8], ["extra/b.png", 0],
    ];
    eq(want.map(([p]) => `${p} ${method(p)}`).join("\n"), want.map(([p, m]) => `${p} ${m}`).join("\n"));
    assert(r.stats.encoded.includes("common") && r.stats.copied.includes(partsBlock(S.scene)), JSON.stringify(r.stats));
  });
});

// ───────────── 包（第 3 集刀 1，施工单第十九节第 ① ② ④ 条；edited by Claude Opus 5.5 2026-11-18）─────────────

/**
 * 两张方形的硬表面：A 用点 0–3；B 用点 4–7，shareB = true 时 B 的第一个角换成 A 的点 0（两张面共用一个点）。
 * bags = [A 的面, A 的边, B 的面, B 的边] 各属于第几个包（-1 = 不在包里）；names = 包那张表每一行的名字（undefined = 没有名字）。不给 names = 一个包的数组都不写。
 */
function brepBags(o: { shareB?: boolean; bags?: readonly [number, number, number, number]; names?: readonly (string | undefined)[]; edit?: (t: Map<string, Tensor>, meta: Record<string, string>) => void } = {}): Uint8Array {
  const sq = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
  const pos = new Int32Array(8 * 3);
  for (let i = 0; i < 8; i++) pos.set([sq[i % 4][0] + (i >= 4 ? 5000 : 0), sq[i % 4][1], 0], 3 * i);
  const B = o.shareB ? [0, 5, 6, 7] : [4, 5, 6, 7], A = [0, 1, 2, 3];
  const edges: number[] = [];
  for (const ring of [A, B]) for (let k = 0; k < 4; k++) edges.push(ring[k], ring[(k + 1) % 4]);
  const t = new Map<string, Tensor>([
    ["point.position", { dtype: "I32", shape: [8, 3], data: pos }],
    ["edge.point", { dtype: "I32", shape: [8, 2], data: Int32Array.from(edges) }],
    ["plane.normal", { dtype: "F64", shape: [1, 3], data: Float64Array.from([0, 0, 1]) }],
    ["plane.offset", { dtype: "F64", shape: [1], data: Float64Array.from([0]) }],
    ["face.plane", { dtype: "I32", shape: [2], data: Int32Array.from([0, 0]) }],
    ["face.loop_end", { dtype: "I32", shape: [2], data: Int32Array.from([1, 2]) }],
    ["loop.corner_end", { dtype: "I32", shape: [2], data: Int32Array.from([4, 8]) }],
    ["corner.point", { dtype: "I32", shape: [8], data: Int32Array.from([...A, ...B]) }],
  ]);
  const meta: Record<string, string> = { "unit.point.position": "1e-6 m", "ref.edge.point": "point", "ref.face.plane": "plane", "range.face.loop_end": "loop", "range.loop.corner_end": "corner", "ref.corner.point": "point" };
  if (o.names) {
    const [fa, ea, fb, eb] = o.bags ?? [-1, -1, -1, -1];
    const fg = [fa, fb], eg = [...Array(4).fill(ea), ...Array(4).fill(eb)];
    t.set("face.group", { dtype: "I32", shape: [2], data: Int32Array.from(fg, (g) => Math.max(g, 0)) });
    t.set("face.group.has", { dtype: "BOOL", shape: [2], data: Uint8Array.from(fg, (g) => (g >= 0 ? 1 : 0)) });
    t.set("edge.group", { dtype: "I32", shape: [8], data: Int32Array.from(eg, (g) => Math.max(g, 0)) });
    t.set("edge.group.has", { dtype: "BOOL", shape: [8], data: Uint8Array.from(eg, (g) => (g >= 0 ? 1 : 0)) });
    const enc = o.names.map((n) => new TextEncoder().encode(n ?? "")), ends: number[] = [];
    let at = 0; for (const e of enc) { at += e.length; ends.push(at); }
    const bytes = new Uint8Array(at); at = 0; for (const e of enc) { bytes.set(e, at); at += e.length; }
    t.set("group.name.bytes", { dtype: "U8", shape: [bytes.length], data: bytes });
    t.set("group.name.end", { dtype: "I32", shape: [ends.length], data: Int32Array.from(ends) });
    t.set("group.name.has", { dtype: "BOOL", shape: [ends.length], data: Uint8Array.from(o.names, (n) => (n === undefined ? 0 : 1)) });
    meta["ref.face.group"] = "group"; meta["ref.edge.group"] = "group";
  }
  o.edit?.(t, meta);
  return encodeGeometryBlock(t, meta);
}
const geoSays = (bytes: Uint8Array, kind = "brep"): string => checkGeometryBlock(bytes, kind).map((i) => `${i.array}: ${i.detail}`).join(" | ");

describe("明细（施工单第十八节）", () => {
  // added by Claude Opus 5.5 2026-11-18（第 3 集刀 1 明细）：材质槽、UV 槽、参考线 / 点 / 圆 / 球是 common 里的明细，一样东西可以很多行；几何的面上只写代号
  const slotRows = (c: ProjectFile, def: string): number[] => { const t = c.table("common", "material_slot"), e = rowOf(c, "common", def); return Array.from({ length: t.end }, (_, r) => r).filter((r) => t.alive(r) && t.col("entity")[r] === e); };

  it("#112 明细一样东西很多行合规矩，属性两行照旧是毛病；明细只许挂在定义上；参考点的坐标是 1 微米的整数格，空的定义也能有参考线", () => {
    const S = sample(opts({ devChecks: false }));
    const mat2 = S.mint();
    step(S.c, "listings", (s) => {
      addEntity(S.c, s, "common", mat2, { material: { color: [0, 1, 0] } });
      addSlots(S.c, s, S.geo2, [S.mat, mat2, S.mat]);   // 三个槽，两个指着同一个材质：合规矩（面上的代号各管各的）
      for (let i = 0; i < 3; i++) S.c.table("common", "guide_line").addRow(s, { entity: rowOf(S.c, "common", S.empty), point: [i, 0, -i], direction: [0, 0, 2] });
      S.c.table("common", "guide_point").addRow(s, { entity: rowOf(S.c, "common", S.empty), point: [1, 2, 3] });
      S.c.table("common", "guide_circle").addRow(s, { entity: rowOf(S.c, "common", S.geo), center: [0, 0, 0], normal: [0, 0, 1], radius: 0.5 });
      S.c.table("common", "guide_sphere").addRow(s, { entity: rowOf(S.c, "common", S.geo), center: [5, 5, 5], radius: 2 });
    });
    eq(S.c.check().length, 0, codes(S.c.check()));
    for (const [t, c] of [["guide_line", "point"], ["guide_point", "point"], ["guide_circle", "center"], ["guide_sphere", "center"]] as const) {
      const g = S.c.table("common", t).grid(c);
      eq(`${g?.unit} ${g?.bits}`, "1e-6 m 32", `${t}.${c} is on the 1 µm grid`);
    }
    // 挂在材质上 = 毛病（明细只许挂在定义上）
    const B = sample(opts({ devChecks: false }));
    step(B.c, "on a material", (s) => {
      B.c.table("common", "guide_point").addRow(s, { entity: rowOf(B.c, "common", B.mat), point: [0, 0, 0] });
      B.c.table("common", "material_slot").addRow(s, { entity: rowOf(B.c, "common", B.layer), code: 0, material: rowOf(B.c, "common", B.mat) });
    });
    assert(issueOn(B.c.check(), "on-definition-only", B.mat) && issueOn(B.c.check(), "on-definition-only", B.layer), codes(B.c.check()));
  });

  it("#113 同一个定义里一个代号两个槽 = 毛病；不同的定义各用各的代号 0 合规矩", () => {
    const S = sample(opts({ devChecks: false }));
    step(S.c, "two slots with code 0", (s) => { addSlots(S.c, s, S.geo2, [S.mat]); S.c.table("common", "material_slot").addRow(s, { entity: rowOf(S.c, "common", S.geo), code: 0, material: rowOf(S.c, "common", S.mat) }); });
    const iss = S.c.check();
    eq(iss.filter((i) => i.code === "slot-code-twice").map((i) => i.entity).join(), S.geo, codes(iss));
    assert(/material_slot has code 0 twice on this definition/.test(iss.find((i) => i.code === "slot-code-twice")!.detail), iss[0]?.detail ?? "");
  });

  // 第二十一节：槽和面上的代号对不上 = 落定时就拒；删了槽、几何又没装 = 先装那块几何（不读盘，用没用都拒）。存盘时照同一条再查一次。
  /** 这一步落定要被拒，报的话对得上 why；拒了只剩取消。 */
  const refused = (c: ProjectFile, name: string, fn: (s: Step) => void, why: RegExp): void => {
    const s = c.doc.begin({ name });
    try {
      fn(s);
      let err: unknown = null;
      try { s.commit(); } catch (e) { err = e; }
      assert(err instanceof CommitRefusedError && why.test(err.message), `${name}: the commit should be refused (${why}); got ${String(err)}`);
    } finally { if (c.doc.openStep) c.doc.openStep.cancel(); }
  };
  /** 存好的一份：S.geo 的面用着槽 0（S.mat），另有一个没人用的槽 1；g2 = 住在场景那一块、没被摆的网格体（槽 0）。 */
  const slotBase = async () => {
    const S = sample(opts({ devChecks: false }));
    let g2 = "";
    step(S.c, "more", (s) => {
      S.c.table("common", "material_slot").addRow(s, { entity: rowOf(S.c, "common", S.geo), code: 1, material: rowOf(S.c, "common", S.mat) });
      g2 = addMesh(S.c, s, 3, [S.mat], { seed: 9, livesIn: S.scene });
    });
    return { ...S, g2, bytes: (await saveBytes(S.c)).bytes };
  };
  const codeRow = (c: ProjectFile, def: string, code: number): number => {
    const t = c.table("common", "material_slot"), r = slotRows(c, def).find((x) => t.col("code")[x] === code);
    assert(r !== undefined, `slot ${code} of ${def} exists`);
    return r!;
  };
  const opened = async (bytes: Uint8Array): Promise<ProjectFile> => { const c = await open(bytes); c.unlock(); await c.load("common"); return c; };

  it("#114 几何没装：删它用着的槽、删它没用着的槽，落定时都拒（说明先装这块几何）；装上之后删没用着的照过", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    eq(c.isLoaded(geoBlock(B.geo)), false, "the geometry is not loaded");
    refused(c, "drop the used slot", (s) => c.table("common", "material_slot").deleteRow(s, codeRow(c, B.geo, 0)), new RegExp(`slot-removed-unloaded: material_slot 0 was removed .*load ${geoBlock(B.geo)} first`));
    refused(c, "drop the unused slot", (s) => c.table("common", "material_slot").deleteRow(s, codeRow(c, B.geo, 1)), /slot-removed-unloaded: material_slot 1 was removed/);
    await c.load(geoBlock(B.geo));
    step(c, "drop the unused slot, geometry loaded", (s) => c.table("common", "material_slot").deleteRow(s, codeRow(c, B.geo, 1)));
    eq(c.check().length, 0, JSON.stringify(c.check()));
    await saveBytes(c);
  });

  it("#115 几何装着：只删槽、面还用着 = 落定时拒（slot-code-missing）；同一步里改面、删槽 = 过，存得下、读回来对得上", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    await c.load(geoBlock(B.geo));
    refused(c, "drop the used slot", (s) => c.table("common", "material_slot").deleteRow(s, codeRow(c, B.geo, 0)), /slot-code-missing: face\.material_slot uses code 0, which is not in this definition's material_slot/);
    refused(c, "faces use a code with no slot", (s) => c.replaceGeometry(s, B.geo, makeGeometryBlock(6, ["a", "b", "c", "d"], 3)), /slot-code-missing: face\.material_slot uses code 3,/);   // 面上 0、1、3
    step(c, "faces without a material, slots gone", (s) => {
      c.replaceGeometry(s, B.geo, makeGeometryBlock(4, [], 3));
      for (const r of slotRows(c, B.geo)) c.table("common", "material_slot").deleteRow(s, r);
    });
    const back = await opened((await saveBytes(c)).bytes);
    eq(slotRows(back, B.geo).length, 0, "no slots left");
    await back.load(geoBlock(B.geo));
    eq(back.check().length, 0, JSON.stringify(back.check()));
  });

  it("#116 几何没装：加槽、换槽指着的材质、删这次打开之后才加的槽、整个定义删掉 = 都过；几何的块原样抄、一块几何都不解开", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    const mat2 = "6c1d7a52-3e0f-4b8a-9d21-5a7e4c0b9f99";
    step(c, "add a slot, repoint one", (s) => {
      addEntity(c, s, "common", mat2, { material: { color: [0, 0, 1] } });
      const t = c.table("common", "material_slot");
      t.set(s, "material", codeRow(c, B.geo, 0), rowOf(c, "common", mat2));
      t.addRow(s, { entity: rowOf(c, "common", B.geo), code: 5, material: rowOf(c, "common", B.mat) });
    });
    step(c, "drop the slot added this time", (s) => c.table("common", "material_slot").deleteRow(s, codeRow(c, B.geo, 5)));
    await c.load(partsBlock(B.scene));
    await c.scanUses();
    step(c, "delete the unplaced definition", (s) => c.removeResource(s, B.g2));
    eq(c.isLoaded(geoBlock(B.geo)), false, "the geometry was never loaded");
    const workbench = await handBack(c);   // 桌面条目是上层读的，不算这次存盘
    const s0 = c.readStats();
    const ok = await saveBytes(c, { workbench });
    eq(c.readStats().inflated - s0.inflated, 0, "nothing unloaded is opened");
    assert(ok.stats.copied.includes(geoBlock(B.geo)), `geometry copied: ${ok.stats.copied}`);
    const back = await opened(ok.bytes);
    eq(back.blocks().some((b) => b.id === geoBlock(B.g2)), false, "g2 and its geometry are gone");
    await back.load(geoBlock(B.geo));
    eq(back.check().length, 0, JSON.stringify(back.check()));
  });

  it("#117 存盘路上没有「先读盘再拍快照」：save 同步拍快照，存盘时的第二层查也同步", () => {
    const src = ProjectFile.prototype.save.toString();
    assert(!/\bawait\b/.test(src) && !/_readWhole|_readCodes|_codesToRead/.test(src), `save() must not wait before it takes the snapshot:\n${src}`);
    for (const k of ["_readCodes", "_codesToRead", "_slotIssues"]) assert(!(k in ProjectFile.prototype), `${k} is gone`);
    const planned = (ProjectFile.prototype as unknown as Record<string, () => unknown>)["_planSave"].toString();
    assert(/_slotProblemsSinceSave\(/.test(planned), "save runs the save-time slot check");
    // 存盘那一层和落定前查是同一个查法（_slotIssuesFor），只是点名不同（第 ④ 段 edited by Claude Opus 5.5 2026-11-18）
    const proto = ProjectFile.prototype as unknown as Record<string, () => unknown>;
    for (const k of ["_slotProblemsSinceSave", "_slotCommitCheck"]) assert(/_slotIssuesFor\(/.test(proto[k].toString()), `${k} checks through the same _slotIssuesFor`);
  });

  it("#118 锁着读到面上的代号找不到槽 → issues() 点名、装不进来；另存一份照样能存", async () => {
    const { bytes, geo } = await base();
    const bad = await rezip(bytes, (m) => {
      const at = [...m.keys()].find((k) => k.startsWith("workpiece/geometry/") && k.includes(geo))!;
      m.set(at, editSafetensors(m.get(at)!, (t) => { (t.get("face.material_slot")!.data as Int32Array).fill(7); (t.get("face.material_slot.has")!.data as Uint8Array).fill(1); }));
    });
    const f = await ProjectFile.open(memorySource(bad), opts());
    await f.take(geoBlock(geo), ["face.material_slot"]);
    assert(issueOn(f.issues(), "slot-code-missing", geo), JSON.stringify(f.issues()));
    f.unlock();
    await throws(() => f.load(geoBlock(geo)), (e) => e instanceof ContractError && issueOn(e.issues, "slot-code-missing", geo), "loading it is refused");
    const copy = await saveBytes(f, { asCopy: true });
    assert(copy.bytes.length > 0, "a copy can still be saved");
  });

  // 第 ④ 段（施工单第二十六节、提案 8.5 第 11 条；edited by Claude Opus 5.5 2026-11-18）：落定前查槽只看这一步碰过的定义，从变动清单里挑。
  it("#119 几何没装：一步里把槽挪给另一个定义（旧主人只在索引这一段的记录里）、改槽的代号，落定都拒；同一步改回去 = 过", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    eq(c.isLoaded(geoBlock(B.geo)), false, "the geometry is not loaded");
    const g2Row = rowOf(c, "common", B.g2);
    refused(c, "move slot 1 to another definition", (s) => c.table("common", "material_slot").set(s, "entity", codeRow(c, B.geo, 1), g2Row), /slot-removed-unloaded: material_slot 1 was removed from this definition/);
    refused(c, "renumber slot 1", (s) => c.table("common", "material_slot").set(s, "code", codeRow(c, B.geo, 1), 9), /slot-removed-unloaded: material_slot 1 was removed/);
    step(c, "move it away and back", (s) => {
      const t = c.table("common", "material_slot"), r = codeRow(c, B.geo, 1), home = t.col("entity")[r];
      t.set(s, "entity", r, g2Row);
      t.set(s, "entity", r, home);
    });
    eq(c.check().length, 0, JSON.stringify(c.check()));
  });

  it("#120 一步里只改了和槽无关的（材质的名字）：落定前查一个定义的槽都不翻、一块几何的代号都不数；存盘时照旧按块查", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    await c.load(geoBlock(B.geo));
    const proto = ProjectFile.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const counted = ["_slotsLost", "_codesOf"] as const, seen: Record<string, number> = { _slotsLost: 0, _codesOf: 0 }, orig = counted.map((k) => proto[k]);
    counted.forEach((k, i) => { proto[k] = function (this: unknown, ...a: unknown[]) { seen[k]++; return orig[i].apply(this, a); }; });
    try {
      step(c, "rename the material", (s) => { const t = c.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === B.mat) t.set(s, "text", r, "新名字"); });
      eq(seen._slotsLost + seen._codesOf, 0, `the commit check walked slots: ${JSON.stringify(seen)}`);
      await saveBytes(c);
      assert(seen._slotsLost > 0 && seen._codesOf > 0, `the save-time check still looks at every definition common touches: ${JSON.stringify(seen)}`);
    } finally { counted.forEach((k, i) => { proto[k] = orig[i]; }); }
  });

  // 补三（施工单第二十九节；edited by Claude Opus 5.5 2026-11-18）：落定前查槽的第 ③ 处（definition 那一张动过的行点主人的名）。
  // 槽的答案只看槽的那几张表；definition 那一行只决定这个定义有没有几何的块。所以这一处单独抓得到的只有：这一步只动了 definition，
  // 让一块没装的几何又有了主人，而那个定义的槽在前一步（那时没有几何、不用查）已经比来源少了。删掉 definition 的行只会让查的范围变小，单靠它造不出毛病，那一半拿掉了。
  it("#121 几何没装：一步把定义改成没有几何的（甲 = 改成空物体，乙 = 拆成光身份）连带删它的槽 = 过；下一步只动 definition 那一张、让它重新有几何 = 落定时拒", async () => {
    const B = await slotBase();
    const c = await opened(B.bytes);
    const common = (): ReadonlyMap<string, Table> => c.doc.block("common")!.tables;
    const rowsOn = (t: Table, g: string): number[] => { const e = rowOf(c, "common", g), out: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r) && t.col("entity")[r] === e) out.push(r); return out; };
    eq(c.isLoaded(geoBlock(B.geo)) || c.isLoaded(geoBlock(B.g2)), false, "neither geometry is loaded");
    // 甲：改了的行。第一步改成空物体（kind = empty、没有 file、槽全删）；第二步只把 kind、file 改回来
    const def = c.table("common", "definition"), r1 = rowsOn(def, B.geo)[0], kind1 = def.text("kind", r1), path1 = def.text("file", r1);
    step(c, "make it an empty", (s) => {
      def.set(s, "kind", r1, "empty");
      def.set(s, "file", r1, null);
      for (const r of slotRows(c, B.geo)) c.table("common", "material_slot").deleteRow(s, r);
    });
    refused(c, "give the geometry back (only definition changes)", (s) => { def.set(s, "kind", r1, kind1); def.set(s, "file", r1, path1); }, new RegExp(`slot-removed-unloaded: material_slot 0, material_slot 1 were removed .*load ${geoBlock(B.geo)} first`));
    // 乙：加的行。第一步把 g2 在 common 里的行（名字以外）全删，只剩身份；第二步只加回 definition 和 lives_in
    const keep = new Map<string, Record<string, string | number>>();
    step(c, "strip g2 to a bare identity", (s) => {
      for (const [n, t] of common()) {
        if (n === "entity" || n === "name") continue;
        for (const r of rowsOn(t, B.g2).reverse()) {
          if (n === "definition") keep.set(n, { entity: t.col("entity")[r], kind: t.text("kind", r), file: t.text("file", r) });
          else if (n === "lives_in") keep.set(n, { entity: t.col("entity")[r], block: t.col("block")[r] });
          t.deleteRow(s, r);
        }
      }
    });
    eq([...keep.keys()].sort().join(" "), "definition lives_in", "g2 was a definition living in the scene block");
    refused(c, "make it a definition again (only definition and lives_in change)", (s) => { for (const [n, row] of keep) common().get(n)!.addRow(s, row); }, new RegExp(`slot-removed-unloaded: material_slot 0 was removed .*load ${geoBlock(B.g2)} first`));
  });

  it("#122 扫过名单的块装进来 → 只读那一份里它的名单放掉（施工单第三十一节第 3 条：装着的表才是真相，留着的会变旧）；「谁在用」照装着的答", async () => {
    const S = sample(opts({ devChecks: false }));
    const c = await open(await saved(S.c));
    await c.scanUses();
    const P = partsBlock(S.scene);
    const src = (c as unknown as { _src: { _scannedLinks(id: BlockId): unknown } })._src;
    assert(src._scannedLinks(P) !== null, "the parts block was scanned");
    eq(c.usersOf(S.geo).complete, true, "complete from the scanned names");
    await c.load("common"); await c.load(P);
    eq(src._scannedLinks(P), null, "loading it drops the scanned names");
    const u = c.usersOf(S.geo);
    assert(u.complete && u.users.includes(P), `answered from the loaded table: ${JSON.stringify(u)}`);
  });
});

describe("包（硬表面）", () => {
  it("#108（第 3 集刀 1 新加）包的写法合规矩：一个包、两个包、没名字、没有包；位置一样的点分属不同的包合规矩", () => {
    eq(geoSays(brepBags()), "", "no bag arrays at all");
    eq(geoSays(brepBags({ shareB: true })), "", "no bags: sharing a point is ordinary topology");
    eq(geoSays(brepBags({ names: [undefined], bags: [0, 0, -1, -1] })), "", "A in a nameless bag, B outside");
    eq(geoSays(brepBags({ names: ["门", ""], bags: [0, 0, 1, 1] })), "", "two bags, one named, one with an empty name");
    eq(geoSays(brepBags({ names: [undefined, undefined], bags: [-1, -1, -1, -1] })), "", "two empty bags are rows nobody uses");
    // 位置一样、分属不同包的点（第 ④ 条）：B 的点 4 挪到 A 的点 0 的位置，序号不同
    eq(geoSays(brepBags({ names: [undefined], bags: [0, 0, -1, -1], edit: (t) => { const p = t.get("point.position")!.data as Int32Array; p.set([0, 0, 0], 12); } })), "", "same position, different points");
  });

  it("#109（第 3 集刀 1 新加）同一个点被两个包、或者包里和包外用到 = 毛病；包的序号要在包那张表里；没名字的那一行得是空的", () => {
    assert(/1 point\(s\) are used by two bags, or inside and outside a bag; the first: point 0 is used by bag 0 and by a face or edge outside any bag/.test(geoSays(brepBags({ shareB: true, names: [undefined], bags: [0, 0, -1, -1] }))), "in and out of a bag share a point");
    assert(/point 0 is used by bag 0 and by bag 1/.test(geoSays(brepBags({ shareB: true, names: [undefined, undefined], bags: [0, 0, 1, 1] }))), "two bags share a point");
    assert(/4 point\(s\)/.test(geoSays(brepBags({ names: [undefined], bags: [0, -1, -1, -1] }))), "a face in a bag whose edges are outside it");
    assert(/face\.group: element 1 points at row 1 of group, which has 1 rows/.test(geoSays(brepBags({ names: ["a"], bags: [0, 0, 1, 1] }))), "a bag number past the table");
    assert(/group\.name: row 0 has no value but is not empty/.test(geoSays(brepBags({ names: ["x"], bags: [0, 0, -1, -1], edit: (t) => { (t.get("group.name.has")!.data as Uint8Array)[0] = 0; } }))), "a nameless row with bytes");
    assert(/group\.name\.has: shape \[2\] is not \[rows\] of group\.name\.end \[1\]/.test(geoSays(brepBags({ names: ["x"], bags: [0, 0, -1, -1], edit: (t) => { t.set("group.name.has", { dtype: "BOOL", shape: [2], data: Uint8Array.from([1, 1]) }); } }))), "name .has with the wrong row count");
    assert(/face\.group: one bag per row/.test(geoSays(brepBags({ names: ["x"], bags: [0, 0, -1, -1], edit: (t) => { t.set("face.group", { dtype: "I32", shape: [2, 1], data: Int32Array.from([0, 0]) }); t.set("face.group.has", { dtype: "BOOL", shape: [2, 1], data: Uint8Array.from([1, 0]) }); } }))), "face.group not one per row");
    // 省掉的列照样算：所有面都在第 0 个包（omitted），边照写
    const omit = brepBags({ shareB: true, names: [undefined], bags: [0, 0, 0, -1], edit: (t, m) => { t.delete("face.group"); t.delete("face.group.has"); m["omitted.face.group"] = JSON.stringify({ dtype: "I32", row_shape: [], value: "0" }); } });
    assert(/point 0 is used by bag 0 and by a face or edge outside any bag/.test(geoSays(omit)), `an omitted face.group still counts: ${geoSays(omit)}`);
  });

  it("#110（第 3 集刀 1 新加）包的数组只有硬表面认：网格体里同样的名字是人的，不查", () => {
    eq(geoSays(brepBags({ shareB: true, names: [undefined], bags: [0, 0, -1, -1] }), "mesh"), "", "face.group in a mesh block is not the program's");
  });

  it("#111（第 3 集刀 1 新加）清单里少了「外面的文件的地址从哪算起」那条约定 → 明说打不开", async () => {
    const S = sample();
    const bytes = await saved(S.c);
    await throws(async () => open(await manifestEdit(bytes, (j) => { delete j.conventions.external_file; })), /external_file: missing in the file/, "missing external_file convention");
    await throws(async () => open(await manifestEdit(bytes, (j) => { j.conventions.external_file = "relative to the file"; })), /external_file: the file says/, "a different address rule");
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
