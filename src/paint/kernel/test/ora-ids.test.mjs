// .ora 里图层的 id（2026-11-12 CatsUp 统筹批）：读的时候 weebpaint:id 不是安全范围的非负整数 = 当没有、自动编号；写的时候没有可用 id = 不写这个属性、经 warn 报一句、
//   像素文件名换成不会撞的 data/layer-<第几个>.png；「选中」「参考」只认可用 id（以前 activeId === node.id 两边都是 undefined 也算）。
// 起因：CatsUp v0.19.60 及以前的存盘器给「开始画了一笔没画」的画编空白分层字节时那一层没有 id → 写成 weebpaint:id="undefined"、src="data/layerundefined.png"
//   → 以前读回来 id 和选中都是 NaN → 画板的当前图层是 NaN、一笔都画不上。样本 = 用 v0.14.88 的内核（v0.19.60 用的那份）+ v0.19.60 存盘器里原样的数据编的真字节。
// 2026-12-15（ORA 4 工单第 3 刀，Claude Fable 5.2）：文件里的身份改成 GUID——weebpaint:id 退役（不读、不写），上面那几条对 id 的做法原样搬到 weebpaint:guid 上；
//   内存里的整数 id 照读的先后发、不进文件。CatsUp 的那份样本照旧读得开、画得上。
// 内核自己的测试：只 import 内核和测试工具。created 2026-11-12 by Claude Opus 5.5
import { describe, it, assert, eq } from "./runner.mjs";
import "./kernel-shim.mjs";   // 内核测试：zip.js 由它挂（不能用 zip-node.mjs：那个文件连着内核以外的 src）
import { installDomParserShim } from "./xml-shim.mjs";

installDomParserShim();
const { encodeDocToOra, decodeOraToPainting, paintingDataToEncodeDoc } = await import("../src/backend/ora.ts");
const { parseStackXml, buildStackXml, usableLayerId } = await import("../src/backend/ora-stack-xml.ts");
const { isGuid } = await import("../src/common/guid.ts");
const { zipReadEntry, zipUnpack, zipPack } = await import("../src/backend/zip.ts");
const { WeebPaintBackend } = await import("../src/backend/weebpaint-backend.ts");
const { headlessInject } = await import("../src/backend/headless-inject.ts");

/** CatsUp v0.19.60 写的「开始画了一笔没画就存」的空白画（64 × 64，一层，没有 id）。生成：画画仓 v0.14.88（3c3fe37）的 encodeDocToOra(paintingDataToEncodeDoc(
 *  { width: 64, height: 64, nodes: [{ name: "Layer 1", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null }] }))，
 *  数据 = CatsUp 6064f7f7 src/paint/save.ts 第 164 行原样。stack.xml 里是 weebpaint:id="undefined"、src="data/layerundefined.png"。 */
const CATSUP_V0_19_60_BLANK = Uint8Array.from(Buffer.from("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", "base64"));
const txt = (u) => new TextDecoder().decode(u);
const stackOf = async (bytes) => txt(await zipReadEntry(new Blob([bytes]), "stack.xml"));
const decode = async (bytes) => { const d = await decodeOraToPainting(new Blob([bytes])); return d.data ?? d; };
const leaves = (ns, out = []) => { for (const n of ns) { if ("children" in n) leaves(n.children, out); else out.push(n); } return out; };
const toBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());

describe(".ora 里图层的 id（CatsUp 统筹 11-12）", () => {
  it("样本（CatsUp v0.19.60 真代码写的空白画）：stack.xml 里确实是 id=\"undefined\"；读回来那一层的 id 是正常的数、选中指着它", async () => {
    const xml = await stackOf(CATSUP_V0_19_60_BLANK);
    assert(xml.includes('weebpaint:id="undefined"') && xml.includes("data/layerundefined.png"), "样本是那份坏的");
    const d = await decode(CATSUP_V0_19_60_BLANK), L = leaves(d.nodes);
    eq(L.length, 1);
    assert(usableLayerId(L[0].id), `那一层的 id 是可用的数（${L[0].id}）`);
    eq(d.activeId, L[0].id, "选中指着它");
  });
  it("样本：打开后在当前图层落一笔，像素变了（以前当前图层是 NaN，一笔都画不上）", async () => {
    const { backend: be } = await WeebPaintBackend.open(CATSUP_V0_19_60_BLANK, headlessInject({ appVersion: "v0.0.0-test" }));
    const id = be.docInfo().activeId;
    assert(usableLayerId(id), `当前图层是正常的数（${id}）`);
    const sid = be.strokeBegin(id, { size: 8, color: "#e04020", opacity: 1, mode: "brush" });
    be.strokeAppend(sid, new Float32Array([10, 10, 0.8, 0, 50, 40, 0.8, 16])); be.strokeEnd(sid);
    const px = be.wp2.layerTiles.getRegion(id, 0, 0, 64, 64);
    let a = 0; for (let i = 3; i < px.length; i += 4) a += px[i];
    assert(a > 0, "画上了");
    be.dispose();
  });
  it("读：weebpaint:id 退役（ORA 4 工单第 3 刀）——写的是什么都不读、不带着；内存里的 id 照读的先后从 1 发", async () => {
    const xml = (v) => `<?xml version="1.0"?><image w="4" h="4" xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns"><stack name="root">${v === null ? '<layer name="L" src="data/a.png" x="0" y="0" />' : `<layer name="L" src="data/a.png" x="0" y="0" weebpaint:id="${v}" />`}</stack></image>`;
    for (const v of ["undefined", "NaN", "-1", "1.5", "12abc", "", "7", "0", "99999999999999999999", null]) {
      const n = parseStackXml(xml(v)).nodes[0];
      assert(!("id" in n), `「${v}」：读出来的节点上没有 id`);
      assert(!n.carried, `「${v}」：不进袋子`);
      assert(isGuid(n.guid), `「${v}」：发了 GUID`);
    }
    // 整份文件：老画里的 id 是 5 和 9，读进来是 1 和 2
    const W = 4, H = 4, leaf = (name) => ({ name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null });
    const good = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc({ width: W, height: H, nodes: [leaf("甲"), leaf("乙")] }), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test" }));
    const files = await zipUnpack(new Blob([good]));
    const old = txt(files["stack.xml"]).replace('name="甲"', 'name="甲" weebpaint:id="5"').replace('name="乙"', 'name="乙" weebpaint:id="9" weebpaint:active="true"');
    const d = await decode(await toBytes(await zipPack(Object.entries(files).map(([path, data]) => ({ path, data: path === "stack.xml" ? old : data })))));
    eq(JSON.stringify(leaves(d.nodes).map((n) => [n.name, n.id])), JSON.stringify([["甲", 1], ["乙", 2]]));
    eq(d.activeId, 2, "选中跟着节点（标记写在节点自己身上）");
  });
  it("写：没有 GUID 的节点不写 weebpaint:guid、像素文件名不撞（几层都没有也各是各的）、经 warn 报一句；「选中」「参考」不认 undefined === undefined；读回来每层的像素都对、GUID 各不相同", async () => {
    const W = 8, H = 8, px = (r) => { const u = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { u[4 * i] = r; u[4 * i + 3] = 255; } return u; };
    const G = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const leaf = (guid, name, r) => ({ ...(guid === "absent" ? {} : { guid }), name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: px(r) } });
    const data = { width: W, height: H, nodes: [leaf("absent", "甲", 10), leaf("NaN", "乙", 20), leaf(G, "丙", 30), { name: "组", visible: true, opacity: 1, mode: "pass-through", clippingMask: false, children: [leaf(undefined, "丁", 40)] }] };
    const warns = [];
    const bytes = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc(data), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test", warn: (m) => warns.push(m) }));
    const xml = await stackOf(bytes);
    assert(!/undefined|NaN/.test(xml), "stack.xml 里没有 undefined / NaN");
    assert(!xml.includes("weebpaint:id="), "weebpaint:id 不写");
    assert(!xml.includes('weebpaint:active="true"') && !xml.includes('weebpaint:reference="true"'), "没有 activeId / referenceLayerId 时谁都不是选中 / 参考");
    assert(xml.includes(`src="data/${G}.png"`) && xml.includes(`weebpaint:guid="${G}"`), "有 GUID 的：像素文件照它起名");
    eq(warns.length, 4, `四个节点没有能写的 GUID（三片叶 + 一个组），各报一句：${warns.join(" | ")}`);
    const dec = await decodeOraToPainting(new Blob([bytes])), d = dec.data, L = leaves(d.nodes), all = [];
    const walk = (ns) => { for (const n of ns) { all.push(n.guid); if ("children" in n) walk(n.children); } }; walk(d.nodes);
    assert(all.every(isGuid) && new Set(all).size === all.length, `读回来每个节点的 GUID 各不相同（${all.join(",")}）`);
    eq(L.find((n) => n.name === "丙").guid, G, "有 GUID 的那层还是它");
    eq(JSON.stringify(dec._guidsIssued), JSON.stringify({ missing: 4, duplicate: 0 }));
    for (const [name, r] of [["甲", 10], ["乙", 20], ["丙", 30], ["丁", 40]]) { const n = L.find((x) => x.name === name); eq(n.pixels.bytes[0], r, `「${name}」的像素是它自己的（文件名没撞）`); }
    assert(usableLayerId(d.activeId) && L.map((n) => n.id).includes(d.activeId), "选中落在某一片叶上");
  });
  it("读：文件里两个节点同一个 GUID（两片叶 / 一个组和一片叶）→ 后出现的那个发新的、报数；每片叶的像素是它自己的", async () => {
    const W = 4, H = 4, px = (r) => { const u = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { u[4 * i] = r; u[4 * i + 3] = 255; } return u; };
    const g = (c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
    const leaf = (id, guid, name, r) => ({ id, guid, name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: px(r) } });
    const data = { width: W, height: H, activeId: 2, nodes: [leaf(1, g("a"), "甲", 10), leaf(2, g("b"), "乙", 20), { id: 7, guid: g("c"), name: "组", visible: true, opacity: 1, mode: "pass-through", clippingMask: false, children: [leaf(8, g("d"), "丁", 40)] }] };
    const good = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc(data), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test" }));
    const files = await zipUnpack(new Blob([good]));
    // 改 stack.xml：乙的 GUID 改成甲的，丁的改成组的；像素文件名不动（还是各自的 src）
    const xml = txt(files["stack.xml"]).replace(`weebpaint:guid="${g("b")}"`, `weebpaint:guid="${g("a")}"`).replace(`weebpaint:guid="${g("d")}"`, `weebpaint:guid="${g("c")}"`);
    assert((xml.match(new RegExp(`weebpaint:guid="${g("a")}"`, "g")) ?? []).length === 2 && (xml.match(new RegExp(`weebpaint:guid="${g("c")}"`, "g")) ?? []).length === 2, "造出来两对重复的 GUID");
    const bad = await toBytes(await zipPack(Object.entries(files).map(([path, d]) => ({ path, data: path === "stack.xml" ? xml : d }))));
    const dec = await decodeOraToPainting(new Blob([bad])), d = dec.data, L = leaves(d.nodes), all = [];
    const walk = (ns) => { for (const n of ns) { all.push(n.guid); if ("children" in n) walk(n.children); } }; walk(d.nodes);
    assert(all.every(isGuid) && new Set(all).size === all.length, `每个节点（组也算）的 GUID 各不相同（${all.join(",")}）`);
    eq(L.find((x) => x.name === "甲").guid, g("a"), "前面的那个留着"); eq(d.nodes[2].guid, g("c"), "组先于它的子节点：组留着");
    eq(JSON.stringify(dec._guidsIssued), JSON.stringify({ missing: 0, duplicate: 2 }), "报数：重复换掉的 2 个（壳照它说一句）");
    for (const [name, r] of [["甲", 10], ["乙", 20], ["丁", 40]]) eq(L.find((x) => x.name === name).pixels.bytes[0], r, `「${name}」的像素是它自己的`);
    eq(L.find((x) => x.name === "乙").id, d.activeId, "选中跟着节点（乙原来的 active 标记）");
  });
  it("写：两片叶同一个 GUID → 后出现的那个不写 GUID、像素各存一份、报一句；读回来各自的像素是各自的", async () => {
    const W = 4, H = 4, px = (r) => { const u = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { u[4 * i] = r; u[4 * i + 3] = 255; } return u; };
    const GA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", GC = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const leaf = (id, guid, name, r) => ({ id, guid, name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: px(r) } });
    const data = { width: W, height: H, activeId: 3, nodes: [leaf(3, GA, "甲", 10), leaf(3, GA, "乙", 20), { id: 5, guid: GC, name: "组", visible: true, opacity: 1, mode: "pass-through", clippingMask: false, children: [leaf(5, GC, "丁", 40)] }] };
    const warns = [];
    const bytes = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc(data), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test", warn: (m) => warns.push(m) }));
    const files = await zipUnpack(new Blob([bytes])), names = Object.keys(files).filter((n) => n.startsWith("data/"));
    eq(names.length, 3, `三片叶各存一个像素文件（${names.join(",")}）`);
    eq(warns.length, 2, `重复的两个各报一句：${warns.join(" | ")}`);
    assert(warns.every((w) => /duplicate GUID/.test(w)), "报的是重复");
    const xml = txt(files["stack.xml"]);
    eq((xml.match(/weebpaint:active="true"/g) ?? []).length, 1, "选中只认第一个（内存里的 id 重复的那个不算）");
    const d = await decode(bytes), L = leaves(d.nodes);
    for (const [name, r] of [["甲", 10], ["乙", 20], ["丁", 40]]) eq(L.find((x) => x.name === name).pixels.bytes[0], r, `「${name}」的像素是它自己的`);
    eq(L.find((x) => x.name === "甲").guid, GA, "第一个照旧");
  });
  it("写：叶在 stack.xml 的路径表里查不到（两边的走法对不上）= 抛、说是哪一层，不写一个没名字的像素条目", async () => {
    const W = 4, H = 4, leafA = { isGroup: false, id: 1, name: "甲", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, bboxX: 0, bboxY: 0, bboxW: 0, bboxH: 0, getImageData: () => null };
    // 造一份「叶列表和层树不是同一批对象」的文档：layers 里是甲，但 encodeDocToOra 走叶时拿到的是一个层树里没有的对象（模拟两边走法对不上）
    let n = 0;
    const doc = { width: W, height: H, activeId: 1, referenceLayerId: null, get layers() { n++; return n === 1 ? [leafA] : [{ ...leafA, name: "层树里没有的那一片" }]; } };
    let err = null; try { await encodeDocToOra(doc, { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test" }); } catch (e) { err = e; }
    assert(err instanceof Error && /no pixel path/.test(err.message) && /层树里没有的那一片|甲/.test(err.message), `抛、说是哪一层（${String(err)}）`);
  });
  it("画画软件自己的路：存出来的每一层、每个组都带 weebpaint:guid、不带 weebpaint:id；存 → 开 → 存，GUID 不变、stack.xml 一个字不变", async () => {
    const be = WeebPaintBackend.blank({ width: 16, height: 16 }, { appVersion: "v0.0.0-test" });
    be.layerAdd("二"); be.layerAdd("三");
    const bytes = await be.encodeOra({ whenNoMergedImage: "write-transparent-placeholder" });
    const xml = await stackOf(bytes), els = [...xml.matchAll(/<(layer|stack)\b[^>]*>/g)].map((m) => m[0]).filter((t) => !t.includes('name="root"'));
    assert(els.length >= 3, `有几层（${els.length}）`);
    for (const t of els) assert(/weebpaint:guid="[0-9a-f-]{36}"/.test(t) && !/weebpaint:id=/.test(t), `每一个都带 GUID、不带 id：${t.slice(0, 120)}`);
    const guids = be.layerTree().map((n) => n.guid);
    const files = await zipUnpack(new Blob([bytes]));
    eq(JSON.stringify(Object.keys(files).filter((n) => n.startsWith("data/")).sort()), JSON.stringify(guids.map((g) => `data/${g}.png`).sort()), "像素文件 = data/<guid>.png");
    be.dispose();
    const { backend: be2 } = await WeebPaintBackend.open(bytes, { appVersion: "v0.0.0-test" });
    eq(JSON.stringify(be2.layerTree().map((n) => n.guid)), JSON.stringify(guids), "再开：GUID 不变");
    for (const g of guids) eq(be2.nodeIdByGuid(g), be2.layerTree().find((n) => n.guid === g).id, "按 GUID 找得到节点");
    eq(be2.nodeIdByGuid("ffffffff-ffff-4fff-8fff-ffffffffffff"), null, "没有的 GUID = null");
    eq(await stackOf(await be2.encodeOra({ whenNoMergedImage: "write-transparent-placeholder" })), xml, "再存：stack.xml 一个字不变");
    be2.dispose();
  });
});
