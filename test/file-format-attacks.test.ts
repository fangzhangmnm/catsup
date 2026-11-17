// 数据层 lib/file-format：攻击清单文件那一组（第 2 集刀 3 第一段；施工单 ai-docs/20261117-episode2-base-workorder.md
// 第八节 25–32、附 37 / 43 / 47 / 48、第十六节 55–73，第十八节、第十九节改过的 29 / 30 / 42；第二十节 74–77 = 第二段甲）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段甲起存盘也跑契约的自检（第二十节第 4 条）：要一份「读的时候该拒」的坏文件，用 withRawTrees 绕过存盘把那一块直接编码塞进去。
// 随机的那一段不在这里：node test/file-format-random.ts（单独一段，不算标准测试）。
import { describe, it, eq, assert } from "./runner.mjs";
import { Cartridge, ContractError, BlockMissingError, NotLoadedError, FileFormatError, encodeTablesBlock, NAMES_FIRST, type ContractIssue } from "../lib/file-format/index.ts";
import { ZipFile, readSafetensors, parseHeader, type Tensor } from "../lib/binary-layout/index.ts";
import type { Step } from "../lib/undo-tables/index.ts";
import { addEntity, addObject, canon, editSafetensors, guidSeq, meshPackage, nodeZipCodec, opts, PT, rawEntries, rezip, rowOf, sameBytes, sample } from "./file-format/kit.ts";

// ───────────── 小工具 ─────────────

const open = (bytes: Uint8Array, dev = true): Cartridge => Cartridge.open(bytes, opts({ devChecks: dev }));
const saved = (c: Cartridge, extra?: ReadonlyMap<string, Uint8Array>): Uint8Array => c.save({ passThrough: extra ?? c.passThrough() }).bytes;
function throws(fn: () => unknown, what: RegExp | ((e: unknown) => boolean), msg: string): unknown {
  try { fn(); } catch (e) {
    const ok = typeof what === "function" ? what(e) : what.test(e instanceof Error ? e.message : String(e));
    assert(ok, `${msg}: threw the wrong thing: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    return e;
  }
  throw new Error(`${msg}: did not throw`);
}
/** 一步：fn 里改，落定。 */
function step(c: Cartridge, name: string, fn: (s: Step) => void): void { const s = c.doc.begin({ name }); fn(s); s.commit(); }
/** 删一个实体：先删它在这一块里的组件行，再删它。 */
function dropEntity(c: Cartridge, s: Step, block: string, guid: string): void {
  const row = rowOf(c, block, guid);
  for (const t of c.doc.block(block)!.tables.values()) {
    if (t.name === "entity") continue;
    const e = t.col("entity");
    for (let r = 0; r < t.end; r++) if (t.alive(r) && e[r] === row) t.deleteRow(s, r);
  }
  c.table(block, "entity").deleteRow(s, row);
}
/** 让一块重新编码一次（加一行占位、撤销：内容一样、计数变了）。 */
/** 内容回到原样、记号换了：加一行、下一步删掉（撤销会把记号也放回去，存盘就照抄了，测不到重新编码）。 */
function touch(c: Cartridge, block: string, mint: () => string): void {
  c.load(block);
  const t = c.table(block, "entity");
  let r = -1;
  step(c, "touch", (s) => { r = t.addRow(s, { guid: mint(), absent: 1 }); });
  step(c, "untouch", (s) => { t.deleteRow(s, r); });
}
const codes = (issues: readonly ContractIssue[]): string => [...new Set(issues.map((i) => i.code))].sort().join(",");
const issueOn = (issues: readonly ContractIssue[], code: string, entity?: string): boolean => issues.some((i) => i.code === code && (entity === undefined || i.entity === entity));
const names = (c: Cartridge, id: string): string[] => c.directory(id).arrays.map((a) => a.name);
const DESK = new Map([["workbench/desk.json", new TextEncoder().encode('{"settings":{"unit_system":"mm"}}\n')]]);

/** 坏文件：good = 坏之前存好的；把 c 里这几棵树现在的样子直接编码塞进去（不经存盘的自检）。别的块不能变过。 */
function withRawTrees(good: Uint8Array, c: Cartridge, trees: readonly string[]): Uint8Array {
  return rezip(good, (m) => { for (const id of trees) m.set(`trees/${id}.safetensors`, encodeTablesBlock(c.doc.block(id)!, { what: `tree ${id}` })); });
}

/** 样本存一次：带一份桌面状态。 */
function base() { const S = sample(); const bytes = saved(S.c, DESK); return { ...S, bytes }; }

describe("数据层 lib/file-format · 攻击清单 · 文件", () => {
  it("#25 带着空位、互相指的行号存盘 → 读回来行号排紧了，引用都对", () => {
    const S = sample();
    step(S.c, "gaps", (s) => {
      dropEntity(S.c, s, S.scene, S.objs[2]);
      const nm = S.c.table("common", "name");
      for (let r = 0; r < nm.end; r++) if (nm.alive(r) && nm.text("text", r) === "层 1") nm.deleteRow(s, r);
    });
    const before = canon(S.c);
    const c2 = open(saved(S.c));
    eq(canon(c2), before);
    for (const id of ["common", S.scene, S.scene2]) for (const t of c2.doc.block(id)!.tables.values()) eq(t.end, t.count, `${id}.${t.name} packed`);
    // 子物体的父亲 = 读回来的那一行，那一行是坦克
    const par = c2.table(S.scene, "parent"), e = par.col("entity"), p = par.col("parent");
    let seen = false;
    for (let r = 0; r < par.end; r++) if (c2.table(S.scene, "entity").guid(e[r]) === S.objs[1]) { eq(c2.table(S.scene, "entity").guid(p[r]), S.objs[0]); seen = true; }
    assert(seen, "child found");
  });

  it("#26 零行的表不写进文件；读回来是空的", () => {
    const { bytes, scene2 } = base();
    const c = open(bytes);
    for (const n of names(c, "common")) assert(!/^(mirror|smooth_default|shelf_folder|shelf_item|uv_layout|parent|position)\./.test(n), `common has ${n}`);
    for (const n of names(c, scene2)) assert(!/^(hidden|scale|rotation|use_geometry|in_layer)\./.test(n), `scene2 has ${n}`);
    c.loadAll();
    for (const t of ["mirror", "smooth_default", "shelf_item", "uv_layout"]) eq(c.table("common", t).count, 0, t);
    eq(c.table(scene2, "hidden").count, 0);
  });

  it("#27 不认识的数组、不认识的文件 → 读的时候不理；（装进来之后）再存就没有了", () => {
    const { bytes, scene } = base();
    const tp = `trees/${scene}.safetensors`;
    const odd = rezip(bytes, (m) => {
      m.set("extra/notes.txt", new TextEncoder().encode("hi"));
      m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; }));
      m.set("common.safetensors", editSafetensors(m.get("common.safetensors")!, (t) => { t.set("weather.rain", { dtype: "I32", shape: [1], data: new Int32Array([3]) }); }));
      m.set("manifest.json", new TextEncoder().encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)), mood: "sunny" })));
    });
    const c = open(odd);
    const ign = c.ignored().join("\n");
    for (const w of ["file:extra/notes.txt", "common.safetensors:weather.rain", "manifest.json:mood"]) assert(ign.includes(w), `ignored lists ${w}: ${ign}`);
    c.loadAll();
    assert(c.ignored().join("\n").includes(`${tp}:future.thing`), "tree's unknown array listed after load");
    eq(canon(c), canon(open(bytes)));
    const out = new ZipFile(saved(c), nodeZipCodec);
    assert(!out.has("extra/notes.txt"), "unknown file gone");
    assert(!readSafetensors(out.read(tp)).tensors.has("future.thing"), "unknown array gone");
    assert(readSafetensors(out.read(tp)).header.meta["future.key"] === undefined, "unknown meta gone");
    assert(!readSafetensors(out.read("common.safetensors")).tensors.has("weather.rain"), "unknown common array gone");
    assert(!new TextDecoder().decode(out.read("manifest.json")).includes("mood"), "unknown manifest key gone");
  });

  it("#28 契约的号比自己新 → 明说打不开", () => {
    const { bytes } = base();
    const newer = rezip(bytes, (m) => { const j = JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)); j.contract = 4; m.set("manifest.json", new TextEncoder().encode(JSON.stringify(j))); });
    throws(() => open(newer), /contract 4, newer than this program/, "newer contract");
    const older = rezip(bytes, (m) => { const j = JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)); j.contract = 2; m.set("manifest.json", new TextEncoder().encode(JSON.stringify(j))); });
    throws(() => open(older), /contract 2; this program reads contract 3 only/, "older contract");
    throws(() => open(rezip(bytes, (m) => m.delete("manifest.json"))), /no manifest\.json/, "no manifest");
  });

  it("#29（十八节改）断掉的引用 → 读得进来，标成断的；存、再读，还是断的，GUID 没变", () => {
    const S = sample();
    const ghost = "deadbeef-0000-4000-8000-000000000001";
    step(S.c, "ghost", (s) => { addObject(S.c, s, S.scene, S.mint(), S.scene, {}, { "use_geometry.geometry": ghost }); });
    eq(S.c.resolve(ghost), null);
    const c2 = open(saved(S.c));
    eq(c2.resolve(ghost), null);
    c2.load(S.scene);
    assert(rowOf(c2, S.scene, ghost) >= 0, "absent row kept");
    eq(c2.check().length, 0, "a broken reference is not a contract problem");
    const c3 = open(saved(c2));
    eq(canon(c3), canon(S.c));
    assert(canon(c3).includes(`absent:${ghost}`), "still broken, same GUID");
  });

  it("#30（十九节改）整份换掉一份几何再存 → 别的块的字节和上次一模一样，而且没有重新编码", () => {
    const { bytes, geo } = base();
    const c = open(bytes);
    c.load(geo);
    const orig = c.bytesOf(geo).slice();
    step(c, "replace", (s) => c.replaceGeometry(s, geo, meshPackage(9, [], 7)));
    const r = c.save(PT(c));
    eq(r.stats.encoded.join(","), geo);
    eq(r.stats.reused.join(","), "");
    const a = rawEntries(bytes), b = rawEntries(r.bytes);
    for (const [p, raw] of a) if (p !== `geometry/${geo}.safetensors`) assert(b.has(p) && sameBytes(raw, b.get(p)!), `${p} unchanged`);
    assert(!sameBytes(a.get(`geometry/${geo}.safetensors`)!, b.get(`geometry/${geo}.safetensors`)!), "the geometry changed");
    // 换几何不碰表：撤销 / 重做走整块
    assert(!!c.doc.timeline.undo(), "undo");
    assert(sameBytes(c.bytesOf(geo), orig), "undo gives back the old geometry byte for byte");
    assert(sameBytes(saved(c), bytes), "and the file is the old file again");
  });

  it("#30b 结构不对的几何的块换不进来、加不进来（纯函数的自检，什么都没动）", () => {
    const { bytes, geo } = base();
    const c = open(bytes);
    c.load(geo); c.load("common");
    const bad = editSafetensors(meshPackage(4), (t) => { const e = t.get("edge.point")!; (e.data as Int32Array)[3] = 999; });
    const depth = c.doc.timeline.depth;
    const s = c.doc.begin({ name: "bad" });
    throws(() => c.replaceGeometry(s, geo, bad), (e) => e instanceof ContractError && /edge\.point/.test(e.message), "replace with a broken package");
    throws(() => c.addGeometry(s, "mesh", bad), (e) => e instanceof ContractError, "add a broken package");
    s.cancel();
    eq(c.doc.timeline.depth, depth);
    assert(sameBytes(saved(c, DESK), bytes), "nothing changed");
  });

  it("#31 读回再存逐字节一样：空名字、中文和表情符号、全是零的 GUID", () => {
    const S = sample();
    step(S.c, "names", (s) => {
      addEntity(S.c, s, "common", "00000000-0000-0000-0000-000000000000", { layer: { visible: 0 }, name: { text: "" } });
      addEntity(S.c, s, "common", S.mint(), { layer: { visible: 1 }, name: { text: "中文名字 🐱‍👤 émoji\u0000尾" } });
    });
    const b1 = saved(S.c);
    const c2 = open(b1);
    touch(c2, "common", guidSeq(9));
    for (const id of [S.scene, S.scene2]) touch(c2, id, guidSeq(10));
    const r = c2.save(PT(c2));
    assert(r.stats.encoded.includes("common") && r.stats.encoded.includes(S.scene), `re-encoded: ${r.stats.encoded}`);
    assert(sameBytes(r.bytes, b1), "same bytes after a real re-encode");
    eq(canon(open(r.bytes)), canon(S.c));
  });

  it("#32 数的边角：负零、32 位整数的最大最小值存得进读得回；NaN 进不来；摆放超出 32 位 = 明说存不了", () => {
    const S = sample(opts({ devChecks: false }));
    step(S.c, "edges", (s) => {
      addEntity(S.c, s, "common", S.mint(), { material: { color: [-0, 0.5, 1] } });
      addEntity(S.c, s, "common", S.mint(), { uv_layout: { width: 2147483647, height: -2147483648, cells_per_meter: -0, fit: "x", freed: [2147483647, -2147483648, 0] } });
      // 位置的负零不在这里测：内存里是 64 位小数、文件里是 32 位整数格，整数没有负零（存了读回是 +0）——报统筹定
      addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [2147483647, -2147483648, 0] } });
    });
    const c2 = open(saved(S.c));
    eq(canon(c2), canon(S.c));
    const t = c2.table("common", "material");
    let negZero = false;
    for (let r = 0; r < t.end; r++) if (Object.is(t.col("color")[r * 3], -0)) negZero = true;
    assert(negZero, "-0 survives in an f64 column");
    // NaN
    const c3 = open(saved(S.c));
    c3.load("common");
    throws(() => { const s = c3.doc.begin({ name: "nan" }); try { addEntity(c3, s, "common", S.mint(), { material: { color: [NaN, 0, 0] } }); s.commit(); } finally { if (c3.doc.openStep) c3.doc.openStep.cancel(); } }, /nan|NaN|not a number/i, "NaN");
    // 摆放：内存里是 64 位小数，文件里是 32 位整数格
    step(S.c, "big", (s) => { addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [0, 2147483648, 0] } }); });
    throws(() => saved(S.c), /position.*xyz.*row|xyz.*row/, "out of the 32-bit range");
    eq(S.c.doc.isDirty(), true, "a refused save leaves the file dirty");
  });

  it("#37 同样的内容走两条历史 → 各自 表 → 字节 → 表 逐格相等，各自再存一次字节不变", () => {
    const g = ["11111111-0000-4000-8000-000000000001", "11111111-0000-4000-8000-000000000002", "11111111-0000-4000-8000-000000000003"];
    const build = (order: number[], detour: boolean): Cartridge => {
      const c = Cartridge.create(opts({ mintGuid: guidSeq(77) }));
      step(c, "a", (s) => { for (const i of order) addEntity(c, s, "common", g[i], { layer: { visible: i % 2 }, name: { text: `L${i}` } }); });
      if (detour) {
        step(c, "b", (s) => { addEntity(c, s, "common", "22222222-0000-4000-8000-000000000009", { layer: { visible: 1 } }); });
        step(c, "c", (s) => dropEntity(c, s, "common", "22222222-0000-4000-8000-000000000009"));
      }
      return c;
    };
    const A = build([0, 1, 2], false), B = build([2, 0, 1], true);
    eq(canon(A), canon(B));
    for (const c of [A, B]) {
      const b1 = saved(c);
      const c2 = open(b1);
      eq(canon(c2), canon(c));
      touch(c2, "common", guidSeq(5));
      assert(sameBytes(saved(c2), b1), "re-save gives the same bytes");
    }
  });

  it("#42（十八节改）占位的实体带着组件 → 契约的自检报出来；读这样的文件 = 不装", () => {
    const S = sample(opts({ devChecks: false }));
    const ghost = "deadbeef-0000-4000-8000-0000000000aa";
    const good = saved(S.c);
    step(S.c, "bad", (s) => { const e = S.c.refRow(s, S.scene, ghost); S.c.table(S.scene, "name").addRow(s, { entity: e, text: "boo" }); });
    assert(issueOn(S.c.check(), "absent-with-components", ghost), codes(S.c.check()));
    // 存盘也查（第二十节第 4 条）：拒，说是哪一块、哪一条；什么都没动——撤销之后再存和坏之前逐字节一样
    const se = throws(() => saved(S.c), (x) => x instanceof ContractError, "save refuses") as ContractError;
    assert(issueOn(se.issues, "absent-with-components", ghost) && se.message.includes(`block ${S.scene}`) && /nothing was written/.test(se.message), se.message);
    assert(S.c.doc.isDirty(), "a refused save does not mark saved");
    assert(!!S.c.doc.timeline.undo(), "undo");
    assert(sameBytes(saved(S.c), good), "after undo the save equals the one before");
    assert(!!S.c.doc.timeline.redo(), "redo");
    const c2 = open(withRawTrees(good, S.c, [S.scene]));
    const e = throws(() => c2.load(S.scene), (x) => x instanceof ContractError, "load") as ContractError;
    assert(issueOn(e.issues, "absent-with-components", ghost) && e.message.includes(S.scene), e.message);
    assert(!c2.isLoaded(S.scene), "nothing loaded");
  });

  it("#43 一类数组只缺其中几个、说明里也没有 omitted → 读的时候报错", () => {
    const { bytes, scene } = base();
    const noColor = rezip(bytes, (m) => m.set("common.safetensors", editSafetensors(m.get("common.safetensors")!, (t) => { t.delete("material.color"); })));
    throws(() => open(noColor), /material\.color/, "common missing material.color");
    const tp = `trees/${scene}.safetensors`;
    const noParent = rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.delete("parent.parent"); })));
    const c = open(noParent);
    throws(() => c.load(scene), /parent\.parent/, "tree missing parent.parent");
  });

  it("#47 省掉的列：每一行都是说明里写的值；说明里的值和登记的缺省不一样，以文件为准", () => {
    const S = sample();
    step(S.c, "dark", (s) => { const t = S.c.table("common", "layer"); for (let r = 0; r < t.end; r++) if (t.alive(r)) t.set(s, "visible", r, 0); });
    const b = saved(S.c);
    const meta = readSafetensors(new ZipFile(b, nodeZipCodec).read("common.safetensors")).header.meta;
    eq(meta["omitted.layer.visible"], '{"dtype":"BOOL","row_shape":[],"value":"0"}');
    const lit = rezip(b, (m) => m.set("common.safetensors", editSafetensors(m.get("common.safetensors")!, (_t, mm) => { mm["omitted.layer.visible"] = '{"dtype":"BOOL","row_shape":[],"value":"1"}'; })));
    const c = open(lit);
    const tk = c.take("common", ["layer.visible"]).get("layer.visible") as Tensor;
    assert(tk.data.length > 0 && [...tk.data].every((x) => x === 1), `take: ${[...tk.data]}`);
    c.load("common");
    const t = c.table("common", "layer");
    for (let r = 0; r < t.end; r++) eq(t.col("visible")[r], 1);
  });

  it("#48 换一张画是一步 → 撤销后逐字节是原来的；没换过的画存盘时直接用上次的字节", () => {
    const { bytes, tex, geo } = base();
    const c = open(bytes);
    c.load(tex); c.load(geo);
    const orig = c.bytesOf(tex).slice();
    step(c, "repaint", (s) => c.replaceTexture(s, tex, new Uint8Array([137, 80, 78, 71, 9, 9, 9])));
    assert(!sameBytes(c.bytesOf(tex), orig), "replaced");
    assert(c.doc.isDirty(), "dirty");
    assert(!!c.doc.timeline.undo(), "undo");
    assert(sameBytes(c.bytesOf(tex), orig), "undo restores the bytes");
    const r = c.save(PT(c));
    assert(r.stats.reused.includes(tex) && r.stats.reused.includes(geo), `reused: ${r.stats.reused}`);
    eq(r.stats.encoded.length, 0);
    assert(sameBytes(r.bytes, bytes), "same file");
  });

  it("#55 树里没有父亲的物体、父亲走到别的场景 / 几何、绕成圈 → 读的时候报错，说是哪一块", () => {
    const cases: [string, (S: ReturnType<typeof sample>, s: Step, g: string) => void, string][] = [
      ["no-parent", (S, s, g) => { addEntity(S.c, s, S.scene, g, { name: { text: "orphan" } }); }, "no-parent"],
      ["other scene", (S, s, g) => { const e = addEntity(S.c, s, S.scene, g); S.c.table(S.scene, "parent").addRow(s, { entity: e, parent: S.c.refRow(s, S.scene, S.scene2) }); }, "parent-target"],
      ["a geometry", (S, s, g) => { const e = addEntity(S.c, s, S.scene, g); S.c.table(S.scene, "parent").addRow(s, { entity: e, parent: S.c.refRow(s, S.scene, S.geo) }); }, "parent-target"],
      ["circle", (S, s, g) => {
        const a = addEntity(S.c, s, S.scene, g), b = addEntity(S.c, s, S.scene, S.mint());
        S.c.table(S.scene, "parent").addRow(s, { entity: a, parent: b });
        S.c.table(S.scene, "parent").addRow(s, { entity: b, parent: a });
      }, "parent-cycle"],
    ];
    for (const [what, make, code] of cases) {
      const S = sample(opts({ devChecks: false }));
      const g = S.mint();
      const good = saved(S.c);
      step(S.c, what, (s) => make(S, s, g));
      throws(() => saved(S.c), (x) => x instanceof ContractError && x.issues.some((i) => i.code === code && i.block === S.scene), `${what}: save refuses`);
      const c = open(withRawTrees(good, S.c, [S.scene]));
      c.load(S.scene2);
      const e = throws(() => c.load(S.scene), (x) => x instanceof ContractError, what) as ContractError;
      // 绕成圈：圈上报哪一个都对
      assert(issueOn(e.issues, code, code === "parent-cycle" ? undefined : g) && e.message.includes(`block ${S.scene}`), `${what}: ${e.message}`);
    }
  });

  it("#56 本块里没人指着的占位行 → 存的时候不写；读回来别的引用都对", () => {
    const S = sample();
    const before = S.c.table(S.scene, "entity").count;
    step(S.c, "loose", (s) => { S.c.refRow(s, S.scene, "abababab-0000-4000-8000-000000000001"); });
    const c2 = open(saved(S.c));
    eq(c2.directory(S.scene).arrays.find((a) => a.name === "entity.guid")!.shape[0], before);
    eq(canon(c2), canon(S.c));
  });

  it("#57 引用指着另一棵树里面的东西（不是根）→ 当成断的引用，不报错、不丢 GUID", () => {
    const S = sample();
    step(S.c, "cross", (s) => { addObject(S.c, s, S.scene2, S.mint(), S.scene2, {}, { "use_geometry.geometry": S.objs[0] }); });
    eq(S.c.resolve(S.objs[0]), null);
    const c2 = open(saved(S.c));
    c2.loadAll();
    eq(c2.check().length, 0);
    assert(canon(c2).includes(`absent:${S.objs[0]}`), "GUID kept");
  });

  it("#58 路径是数据：文件改名 + scene.file 跟着改 → 逐格一样；只改名 → 那一棵读不到、明说，别的照常", () => {
    const { bytes, scene, scene2, geo } = base();
    // 改名 + 跟着改 scene.file：经数据层改 common 里那一格，存出来的工程文件里那个条目就在新名字下
    const c = open(bytes);
    c.load("common");
    step(c, "rename", (s) => { const t = c.table("common", "scene"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === scene) t.set(s, "file", r, "trees/main-renamed.safetensors"); });
    const moved = saved(c);
    const z = new ZipFile(moved, nodeZipCodec);
    assert(z.has("trees/main-renamed.safetensors") && !z.has(`trees/${scene}.safetensors`), "moved in the package");
    const cm = open(moved);
    const a = JSON.parse(canon(cm)) as Record<string, unknown>, b = JSON.parse(canon(open(bytes))) as Record<string, unknown>;
    eq(JSON.stringify(a[`tree ${scene} @trees/main-renamed.safetensors`]), JSON.stringify(b[`tree ${scene} @trees/${scene}.safetensors`]));
    // 只在工程文件里改条目的名字
    const only = rezip(bytes, (m) => { const d = m.get(`trees/${scene}.safetensors`)!; m.delete(`trees/${scene}.safetensors`); m.set("trees/elsewhere.safetensors", d); });
    const co = open(only);
    const e = throws(() => co.load(scene), (x) => x instanceof BlockMissingError, "missing") as BlockMissingError;
    assert(e.block === scene && e.path === `trees/${scene}.safetensors` && e.message.includes(scene), e.message);
    co.load(scene2); co.load(geo); co.load("common");
    assert(co.ignored().includes("file:trees/elsewhere.safetensors"), "the stray file is listed as ignored");
    throws(() => co.save(PT(co)), (x) => x instanceof BlockMissingError, "cannot save a file whose block is missing");
  });

  it("#59 只装一部分来改：没装的块逐字节不变；再全部装进来，和「全部装进来再做同样的改动」逐格相等", () => {
    const { bytes, scene, objs } = base();
    const edit = (c: Cartridge) => step(c, "nudge", (s) => {
      const t = c.table(scene, "position"), e = t.col("entity");
      for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table(scene, "entity").guid(e[r]) === objs[0]) t.set(s, "xyz", r, [7, 8, 9]);
    });
    const part = open(bytes); part.load(scene); edit(part);
    const r = part.save(PT(part));
    eq(r.stats.encoded.join(","), scene);
    const a = rawEntries(bytes), b = rawEntries(r.bytes);
    for (const [p, raw] of a) if (p !== `trees/${scene}.safetensors`) assert(sameBytes(raw, b.get(p)!), `${p} untouched`);
    const full = open(bytes); full.loadAll(); edit(full);
    eq(canon(open(r.bytes)), canon(full));
    assert(sameBytes(saved(full), r.bytes), "and the same bytes");
  });

  it("#60 角色不许混：每一种都报、说是哪个实体", () => {
    type Mk = (S: ReturnType<typeof sample>, s: Step) => string;
    const cases: [string, Mk, string][] = [
      ["资源带了父亲", (S, s) => { const e = rowOf(S.c, "common", S.geo); S.c.table("common", "parent").addRow(s, { entity: e, parent: e }); return S.geo; }, "resource-with-placement"],
      ["两种资源", (S, s) => { S.c.table("common", "layer").addRow(s, { entity: rowOf(S.c, "common", S.mat), visible: 1 }); return S.mat; }, "two-resources"],
      ["又用几何又摆树", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "use_geometry.geometry": S.geo, "place_tree.tree": S.scene2 }); return g; }, "geometry-and-tree"],
      ["use_geometry 指着层", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "use_geometry.geometry": S.layer }); return g; }, "target-kind"],
      ["place_tree 指着几何", (S, s) => { const g = S.mint(); addObject(S.c, s, S.scene, g, S.scene, {}, { "place_tree.tree": S.geo }); return g; }, "target-kind"],
      ["场景带了位置", (S, s) => { S.c.table("common", "position").addRow(s, { entity: rowOf(S.c, "common", S.scene), xyz: [0, 0, 0] }); return S.scene; }, "resource-with-placement"],
      ["场景带了几何", (S, s) => { S.c.table("common", "geometry").addRow(s, { entity: rowOf(S.c, "common", S.scene), kind: "mesh", coplanar_tolerance: null, draw_frame: null, file: "geometry/x.safetensors" }); return S.scene; }, "two-resources"],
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
    const c2 = open(saved(S.c), false);
    eq(c2.check().length, 0, "nothing loaded or scanned: nothing to see yet");
    c2.scanUses();
    assert(issueOn(c2.check(), "tree-cycle"), `after scanUses: ${codes(c2.check())}`);
    // 摆自己那棵树 = 读的时候就拦
    const S3 = sample(opts({ devChecks: false }));
    const g3 = S3.mint();
    const good3 = saved(S3.c);
    step(S3.c, "self", (s) => { addObject(S3.c, s, S3.scene, g3, S3.scene, {}, { "place_tree.tree": S3.scene }); });
    throws(() => saved(S3.c), (x) => x instanceof ContractError && issueOn(x.issues, "tree-cycle", g3), "save refuses self placement");
    const c3 = open(withRawTrees(good3, S3.c, [S3.scene]));
    const e = throws(() => c3.load(S3.scene), (x) => x instanceof ContractError, "self placement") as ContractError;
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
    // 合格的边上：180 度、第一个分量是正的；轴最大的是 -1；第一个缩放是负的
    const S = sample();
    step(S.c, "ok", (s) => {
      addObject(S.c, s, S.scene, S.mint(), S.scene, { rotation: { axis: [0, 1, -0.5], angle: 180 } });
      addObject(S.c, s, S.scene, S.mint(), S.scene, { rotation: { axis: [0.3, -1, 0], angle: 12 }, scale: { xyz: [-1, 1, 1] } });
    });
    eq(S.c.check().length, 0);
  });

  it("#62 存盘不改表：表逐格相等、记号没动、撤销栈没多步、存完不再「改过了」", () => {
    const S = sample();
    const c0 = canon(S.c), tok = S.c.doc.token, d = S.c.doc.timeline.depth;
    assert(S.c.doc.isDirty(), "dirty before");
    saved(S.c, DESK);
    eq(canon(S.c), c0); eq(S.c.doc.token, tok); eq(S.c.doc.timeline.depth, d);
    eq(S.c.doc.isDirty(), false);
    // 一步开着 = 不存
    const s = S.c.doc.begin({ name: "open" });
    throws(() => saved(S.c), /step is open/, "save with an open step");
    s.cancel();
  });

  it("#63 装载之后什么都不改再存 → 和原文件逐字节一样；同一份内容存两次 → 字节一样", () => {
    const { bytes, c } = base();
    const z = open(bytes);
    assert(sameBytes(saved(z), bytes), "nothing loaded");
    z.loadAll();
    const r = z.save(PT(z));
    assert(sameBytes(r.bytes, bytes), "everything loaded");
    eq(r.stats.encoded.length, 0);
    assert(sameBytes(saved(c, DESK), bytes), "the same cartridge saved twice");
    eq([...open(bytes).passThrough().keys()].join(","), "workbench/desk.json");
  });

  it("#64 清单里的约定和程序里的不一样 → 明说打不开", () => {
    const { bytes } = base();
    const yUp = rezip(bytes, (m) => { const j = JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)); j.conventions.coordinates = "right-handed, +Y up"; m.set("manifest.json", new TextEncoder().encode(JSON.stringify(j))); });
    throws(() => open(yUp), /coordinates: the file says/, "Y up");
    const extra = rezip(bytes, (m) => { const j = JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)); j.conventions.gravity = "down"; m.set("manifest.json", new TextEncoder().encode(JSON.stringify(j))); });
    throws(() => open(extra), /gravity: a convention this program does not know/, "unknown convention");
    const missing = rezip(bytes, (m) => { const j = JSON.parse(new TextDecoder().decode(m.get("manifest.json")!)); delete j.conventions.angle; m.set("manifest.json", new TextEncoder().encode(JSON.stringify(j))); });
    throws(() => open(missing), /angle: missing in the file/, "missing convention");
  });

  it("#65 里面没有物体的场景 → 块文件照样有、没有数组；读回来是空的场景", () => {
    const c = Cartridge.create(opts());
    let g = "";
    step(c, "empty", (s) => { g = c.addScene(s, { name: "空" }); });
    const b = saved(c);
    assert(new ZipFile(b, nodeZipCodec).has(`trees/${g}.safetensors`), "file there");
    const c2 = open(b);
    eq(c2.directory(g).arrays.length, 0);
    c2.load(g);
    for (const t of c2.doc.block(g)!.tables.values()) eq(t.count, 0, t.name);
  });

  it("#66 装载一块不进撤销栈：前后撤销栈一样、「改过了」不变；装载之后撤销以前的步照样对", () => {
    const { bytes, scene, layer } = base();
    const c = open(bytes);
    c.load("common");
    const before = canon(c);
    step(c, "rename layer", (s) => { const t = c.table("common", "name"), e = t.col("entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && c.table("common", "entity").guid(e[r]) === layer) t.set(s, "text", r, "新名字"); });
    const d = c.doc.timeline.depth, dirty = c.doc.isDirty(), tok = c.doc.token;
    c.load(scene);
    eq(c.doc.timeline.depth, d); eq(c.doc.isDirty(), dirty); eq(c.doc.token, tok);
    assert(!!c.doc.timeline.undo(), "undo");
    eq(canon(c), before);
    assert(c.isLoaded(scene), "the loaded block stays");
    assert(!!c.doc.timeline.redo(), "redo");
  });

  it("#67 没装不等于没有：问没装进来的表、整块字节 → 回答「没装」", () => {
    const { bytes, scene, geo } = base();
    const c = open(bytes);
    throws(() => c.table(scene, "parent"), (e) => e instanceof NotLoadedError, "table");
    throws(() => c.table("common", "name"), (e) => e instanceof NotLoadedError, "common table");
    throws(() => c.bytesOf(geo), (e) => e instanceof NotLoadedError, "bytes");
    eq(c.blocks().filter((b) => b.loaded).length, 0);
  });

  it("#68 只读地取几列 = 整块装进来之后读到的；点了不存在的数组名 → 明说没有", () => {
    const { bytes, scene, geo } = base();
    const c = open(bytes);
    const want = ["entity.guid", "entity.absent", "position.xyz", "parent.parent", "name.text.bytes", "name.text.end"];
    const cold = c.take(scene, want);
    const gcold = c.take(geo, ["point.position", "face.corner_end", "material_slot.guid"]);
    c.load(scene); c.load(geo);
    const warm = c.take(scene, want), gwarm = c.take(geo, ["point.position", "face.corner_end", "material_slot.guid"]);
    for (const n of want) eq(JSON.stringify([...(warm.get(n) as Tensor).data]), JSON.stringify([...(cold.get(n) as Tensor).data]), n);
    for (const n of gwarm.keys()) eq(JSON.stringify([...(gwarm.get(n) as Tensor).data]), JSON.stringify([...(gcold.get(n) as Tensor).data]), n);
    // 和表里读到的逐格一样
    const pos = c.table(scene, "position"), tx = (cold.get("position.xyz") as Tensor).data;
    let k = 0;
    for (let r = 0; r < pos.end; r++) if (pos.alive(r)) for (let j = 0; j < 3; j++) eq(tx[k++], pos.col("xyz")[r * 3 + j]);
    throws(() => c.take(scene, ["position.xyzw"]), /has no array position\.xyzw/, "unknown name");
    throws(() => open(bytes).take(geo, ["face.nothing"]), /has no array face\.nothing/, "unknown name in a geometry");
  });

  it("#69 只读取出来的东西不能拿来改：对没装的块写 → 当场报错，文件和别的块都没动", () => {
    const { bytes, geo, tex, scene } = base();
    const c = open(bytes);
    const s = c.doc.begin({ name: "try" });
    throws(() => c.replaceGeometry(s, geo, meshPackage(2)), (e) => e instanceof NotLoadedError, "replaceGeometry");
    throws(() => c.replaceTexture(s, tex, new Uint8Array([1])), (e) => e instanceof NotLoadedError, "replaceTexture");
    throws(() => c.refRow(s, scene, geo), (e) => e instanceof NotLoadedError, "refRow");
    throws(() => c.addScene(s), (e) => e instanceof NotLoadedError, "addScene needs common");
    s.cancel();
    const t = c.take(scene, ["position.xyz"]).get("position.xyz") as Tensor;
    const was = t.data[0] as number;
    (t.data as Int32Array)[0] = was + 99;   // 在取出来的数组上乱写
    eq((c.take(scene, ["position.xyz"]).get("position.xyz") as Tensor).data[0], was, "a scribble on a taken array does not reach the file");
    assert(sameBytes(saved(c), bytes), "file unchanged");
  });

  it("#70 目录不读数据：只解开头", () => {
    const S = sample();
    step(S.c, "many", (s) => { for (let i = 0; i < 3000; i++) addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, name: { text: `物体 ${i}` } }); });
    const b = saved(S.c);
    const c = open(b);
    const size = new ZipFile(b, nodeZipCodec).info(`trees/${S.scene}.safetensors`).size;
    const s0 = c.readStats();
    const dir = c.directory(S.scene);
    const s1 = c.readStats();
    assert(dir.arrays.length > 5, "has arrays");
    const inflated = s1.inflated - s0.inflated;
    assert(inflated < size / 10, `directory inflated ${inflated} of ${size}`);
  });

  it("#71 一份几何被没装的树用着 → 名单读之前「不知道」，读完有那棵树；整块装进来回答不变", () => {
    const { bytes, geo, scene, mat } = base();
    const c = open(bytes);
    const u0 = c.usersOf(geo);
    eq(u0.complete, false);
    c.scanUses();
    const u1 = c.usersOf(geo);
    eq(u1.complete, true);
    assert(u1.users.includes(scene), JSON.stringify(u1));
    c.load(scene);
    eq(JSON.stringify(c.usersOf(geo)), JSON.stringify(u1));
    // 几何指着材质（几何的块里的 material_slot.guid）
    assert(c.usersOf(mat).users.includes(geo), JSON.stringify(c.usersOf(mat)));
  });

  it("#72 读一遍名单得到的「谁用了谁」= 全部装进来之后数出来的", () => {
    const { bytes } = base();
    const a = open(bytes); a.scanUses();
    const b = open(bytes); b.loadAll();
    for (const blk of a.blocks()) {
      const la = a.linksOf(blk.id), lb = b.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      eq(JSON.stringify([...la!.places].sort()), JSON.stringify([...lb!.places].sort()), `${blk.id} places`);
    }
  });

  it("#73 最上面一层好几个物体（模型、太阳、管理器，后两个没有位置）→ 读回逐格一样，父亲都是场景", () => {
    const c = Cartridge.create(opts());
    let sc = "";
    const g = ["33333333-0000-4000-8000-000000000001", "33333333-0000-4000-8000-000000000002", "33333333-0000-4000-8000-000000000003"];
    step(c, "top", (s) => {
      const geo = c.addGeometry(s, "mesh", meshPackage(2));
      sc = c.addScene(s);
      addObject(c, s, sc, g[0], sc, { position: { xyz: [1, 2, 3] }, name: { text: "模型" } }, { "use_geometry.geometry": geo });
      addObject(c, s, sc, g[1], sc, { name: { text: "太阳" } });
      addObject(c, s, sc, g[2], sc, { name: { text: "管理器" } });
    });
    const c2 = open(saved(c));
    eq(canon(c2), canon(c));
    const par = c2.table(sc, "parent"), ent = c2.table(sc, "entity");
    for (let r = 0; r < par.end; r++) if (par.alive(r)) eq(ent.guid(par.col("parent")[r]), sc);
    eq(c2.table(sc, "position").count, 1);
  });

  it("删资源：先知道没人用（名单不全 = 不删；有人用 = 不删），删了能撤销", () => {
    const { bytes, geo, geo2, scene } = base();
    const c = open(bytes);
    c.load("common");
    const s = c.doc.begin({ name: "rm" });
    throws(() => c.removeResource(s, geo), /scanUses/, "incomplete");
    c.scanUses();
    throws(() => c.removeResource(s, geo), new RegExp(`still used by ${scene}`), "used");
    s.cancel();
    c.load(scene);
    step(c, "unuse", (s2) => { const t = c.table(scene, "use_geometry"), g = c.table(scene, "entity"); for (let r = 0; r < t.end; r++) if (t.alive(r) && g.guid(t.col("geometry")[r]) === geo2) { const e = t.col("entity")[r]; t.deleteRow(s2, r); void e; } });
    c.load(geo2);
    step(c, "rm", (s3) => c.removeResource(s3, geo2));
    assert(!c.blocks().some((b) => b.id === geo2) && !c.isLoaded(geo2), "gone");
    const after = new ZipFile(saved(c), nodeZipCodec);
    assert(!after.has(`geometry/${geo2}.safetensors`), "not written");
    assert(!!c.doc.timeline.undo(), "undo");
    assert(c.blocks().some((b) => b.id === geo2) && c.isLoaded(geo2), "back");
  });
  // ───────────── 第二段甲：第二十节 74–77 ─────────────

  it("#74 没装的块里有不认识的数组 → 存了之后那个数组没了，ignored() 里点了它的名；别的没装的块逐字节不变", () => {
    const { bytes, scene } = base();
    const tp = `trees/${scene}.safetensors`;
    const odd = rezip(bytes, (m) => m.set(tp, editSafetensors(m.get(tp)!, (t, meta) => { t.set("future.thing", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }); meta["future.key"] = "x"; })));
    const c = open(odd);
    const r1 = c.save(PT(c));
    assert(!c.isLoaded(scene), "the tree stays unloaded");
    const out = new ZipFile(r1.bytes, nodeZipCodec);
    const h = readSafetensors(out.read(tp)).header;
    assert(!h.arrays.has("future.thing") && h.meta["future.key"] === undefined, "unknown array and metadata gone");
    const ign = c.ignored().join("\n");
    assert(ign.includes(`${tp}:future.thing`) && ign.includes(`${tp}:meta:future.key`), `ignored names them: ${ign}`);
    assert(r1.stats.encoded.includes(scene), `re-encoded: ${JSON.stringify(r1.stats)}`);
    // 重新编码出来的 = 没加不认识的东西之前的那一块（规范的写法），逐字节
    const was = rawEntries(bytes), now = rawEntries(r1.bytes), odd0 = rawEntries(odd);
    assert(sameBytes(now.get(tp)!, was.get(tp)!), "cleaned tree = the tree before the unknown array was added");
    for (const [p, raw] of odd0) if (p !== tp) assert(sameBytes(now.get(p)!, raw), `${p} unchanged`);
    eq(canon(open(r1.bytes)), canon(open(bytes)));
    // 再存：用记着的那一份，头也不再看
    const d0 = c.readStats().directoryBytes;
    const r2 = c.save(PT(c));
    assert(sameBytes(r2.bytes, r1.bytes), "second save identical");
    assert(r2.stats.reused.includes(scene), `reused: ${JSON.stringify(r2.stats)}`);
    eq(c.readStats().directoryBytes, d0, "headers looked at once");
    // 头是干净的没装的块：原样抄
    assert(r2.stats.copied.length > 0, "clean unloaded blocks copied");
  });

  it("#75 素材架的条目放在文件夹里（shelf_item.folder 指着 shelf_folder）→ 自检不报（种子 824139259 第 1 个案子）", () => {
    const S = sample();
    const f = S.mint(), it1 = S.mint(), f2 = S.mint();
    step(S.c, "shelf", (s) => {
      addEntity(S.c, s, "common", f, { shelf_folder: { parent_folder: null }, name: { text: "木头" } });
      addEntity(S.c, s, "common", f2, { shelf_folder: { parent_folder: rowOf(S.c, "common", f) }, name: { text: "橡木" } });
      addEntity(S.c, s, "common", it1, { shelf_item: { kind: "geometry", target: rowOf(S.c, "common", S.geo), folder: rowOf(S.c, "common", f2), order: 3 } });
    });
    eq(codes(S.c.check()), "", "no issue for an item in a folder");
    const c2 = open(saved(S.c));
    c2.load("common");
    eq(codes(c2.check()), "", "and after reading back");
    eq(canon(c2), canon(S.c));
  });

  it("#76 打开时工程文件里有 workbench/ 下的文件，存的时候上层没交回来、也没说删 → 拒存，点名；明着说删 → 存出来的工程文件里没有它", () => {
    const { bytes } = base();
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), png = new Uint8Array([137, 80, 78, 71, 1]);
    const b = rezip(bytes, (m) => { m.set("thumbnail.jpg", jpg); m.set("workbench/refs/a.png", png); });
    const c = open(b);
    eq([...c.passThrough().keys()].sort().join(","), "thumbnail.jpg,workbench/desk.json,workbench/refs/a.png");
    const desk = c.passThrough().get("workbench/desk.json")!;
    const e = throws(() => c.save({ passThrough: new Map([["workbench/desk.json", desk]]) }), (x) => x instanceof FileFormatError, "unanswered desk files") as Error;
    assert(e.message.includes('"workbench/refs/a.png"') && e.message.includes('"thumbnail.jpg"') && !e.message.includes("desk.json") && /nothing was written/.test(e.message), e.message);
    throws(() => c.save({ passThrough: new Map() }), /workbench\/desk\.json/, "an empty hand-back is not a deletion");
    const out = c.save({ passThrough: new Map<string, Uint8Array | null>([["workbench/desk.json", desk], ["workbench/refs/a.png", null], ["thumbnail.jpg", null]]) });
    const z = new ZipFile(out.bytes, nodeZipCodec);
    assert(z.has("workbench/desk.json") && !z.has("workbench/refs/a.png") && !z.has("thumbnail.jpg"), z.entries().map((x) => x.path).join(","));
    // 删过的不再欠；交回来的就是现在有的
    eq([...c.passThrough().keys()].join(","), "workbench/desk.json");
    assert(sameBytes(c.save(PT(c)).bytes, out.bytes), "save again with what is left");
    // 新加一个桌面文件：写进去，之后也要交代
    const out2 = c.save({ passThrough: new Map([["workbench/desk.json", desk], ["workbench/panel.json", new TextEncoder().encode("{}")]]) });
    assert(new ZipFile(out2.bytes, nodeZipCodec).has("workbench/panel.json"), "new desk file written");
    throws(() => c.save({ passThrough: new Map([["workbench/desk.json", desk]]) }), /workbench\/panel\.json/, "now owed too");
  });

  it("#77 取名单只解开头：读的字节数远小于整块；取出来的和整块装进来数出来的一样", () => {
    const S = sample();
    const big = (() => { let g = ""; step(S.c, "big geometry", (s) => { g = S.c.addGeometry(s, "mesh", meshPackage(20000, [S.mat], 7)); }); return g; })();
    step(S.c, "many", (s) => {
      for (let i = 0; i < 3000; i++) addObject(S.c, s, S.scene, S.mint(), S.scene, { position: { xyz: [i * 1000, i * 7, (i * 31) % 1000] }, rotation: { axis: [0, 0, 1], angle: 1 + (i % 179) }, scale: { xyz: [1 + (i % 3), 2, 2] }, name: { text: `物体 ${i}` } }, { "use_geometry.geometry": i % 2 ? S.geo : big, "in_layer.layer": S.layer });
      // 场景二再摆几次场景一（样本里场景二本来就摆着场景一；反过来摆会绕成圈）
      for (let i = 0; i < 6; i++) addObject(S.c, s, S.scene2, S.mint(), S.scene2, { position: { xyz: [i, 0, 0] } }, { "place_tree.tree": S.scene });
    });
    const b = saved(S.c);
    const z = new ZipFile(b, nodeZipCodec);
    // 写出来的块里名单的数组在最前面
    const tp = `trees/${S.scene}.safetensors`;
    const th = readSafetensors(z.read(tp)).header;
    const byStart = [...th.arrays.values()].sort((x, y) => x.begin - y.begin).map((a) => a.name);
    eq(byStart.slice(0, NAMES_FIRST.filter((n) => th.arrays.has(n)).length).join(","), NAMES_FIRST.filter((n) => th.arrays.has(n)).join(","), "tree: names first");
    const gp = `geometry/${big}.safetensors`;
    const gh = parseHeader(z.read(gp), z.info(gp).size);
    eq([...gh.arrays.values()].sort((x, y) => x.begin - y.begin)[0].name, "material_slot.guid", "geometry: guid arrays first");
    const c = open(b);
    const scannedSize = c.blocks().filter((x) => x.kind === "tree" || x.kind === "geometry").reduce((n, x) => n + z.info(x.path).size, 0);
    const r = c.scanUses();
    const share = r.inflated / scannedSize;
    assert(share < 0.25, `scan inflated ${r.inflated} of ${scannedSize} bytes (${(share * 100).toFixed(1)}%)`);
    // 和整块装进来数出来的一样
    const full = open(b); full.loadAll();
    for (const blk of c.blocks()) {
      const la = c.linksOf(blk.id), lb = full.linksOf(blk.id);
      assert(!!la && !!lb, `${blk.id} links`);
      eq(JSON.stringify([...la!.outgoing].sort()), JSON.stringify([...lb!.outgoing].sort()), `${blk.id} outgoing`);
      eq(JSON.stringify([...la!.places].sort()), JSON.stringify([...lb!.places].sort()), `${blk.id} places`);
    }
    console.log(`    #77 名单：读 ${r.compressedRead} 压过的字节、解开 ${r.inflated}，这几块解开一共 ${scannedSize}（${(share * 100).toFixed(1)}%）`);
  });
  it("#86 有一块查不过 → 普通的存盘拒、原来的字节没动；明说「有毛病也照样写」→ 写得出去，结果里点了那几条毛病的名", () => {
    const S = sample(opts({ devChecks: false }));
    const first = S.c.save(PT(S.c));
    eq(first.issues.length, 0, "a clean save has no issues");
    const orig = first.bytes.slice();
    const c = open(first.bytes, false);
    c.load(S.scene);
    const g = S.mint();
    step(c, "orphan", (s) => { addEntity(c, s, S.scene, g, { name: { text: "没有父亲" } }); });
    throws(() => c.save(PT(c)), (x) => x instanceof ContractError && issueOn(x.issues, "no-parent", g), "plain save refuses");
    assert(sameBytes(first.bytes, orig), "the original bytes are untouched");
    assert(c.doc.isDirty(), "still unsaved");
    const r = c.save({ ...PT(c), writeAnyway: true });
    assert(issueOn(r.issues, "no-parent", g) && r.issues.every((i) => i.block === S.scene), `issues: ${JSON.stringify(r.issues)}`);
    // 写出去的就是带着毛病的那一份：读的时候那一块拒、说同一条
    const back = open(r.bytes);
    const e = throws(() => back.load(S.scene), (x) => x instanceof ContractError, "the copy's tree is refused on load") as ContractError;
    assert(issueOn(e.issues, "no-parent", g), e.message);
    // 照样写过一次，普通的存盘还是拒（查不过的那一块没进缓存，不会拿上次的字节绕过去）
    throws(() => c.save(PT(c)), (x) => x instanceof ContractError && issueOn(x.issues, "no-parent", g), "plain save still refuses after writeAnyway");
    // 没装的块里有不认识的数组、而且查不过：照样写时那几个数组也丢了、点了名
    const tp = `trees/${S.scene}.safetensors`;
    const bad = rezip(withRawTrees(orig, c, [S.scene]), (m) => m.set(tp, editSafetensors(m.get(tp)!, (t) => { t.set("future.thing", { dtype: "U8", shape: [1], data: new Uint8Array([1]) }); })));
    const c2 = open(bad, false);
    throws(() => c2.save(PT(c2)), (x) => x instanceof ContractError && issueOn(x.issues, "no-parent", g), "unloaded tree with unknown arrays is checked too");
    const r2 = c2.save({ ...PT(c2), writeAnyway: true });
    assert(issueOn(r2.issues, "no-parent", g), "listed");
    assert(c2.ignored().join("\n").includes(`${tp}:future.thing`), c2.ignored().join(","));
    assert(!readSafetensors(new ZipFile(r2.bytes, nodeZipCodec).read(tp)).tensors.has("future.thing"), "unknown array not written");
  });
});
