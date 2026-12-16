// 没人认领的 entry 带着；读不了的图层只拒读这一层（ORA 4 工单第 2 刀，2026-12-15，Claude Fable 5.2）。
//   读不了的节点 = <layer> 的 src 指的文件开头不是 PNG 的签名，或者 <stack> 里面既不是 <layer> 也不是 <stack> 的元素。
//   它占着图层栈里的一个位置：整个元素原样写回，指着的文件原样带着；不参与合成、不能当当前图层、不能改、不能复制、自己不挪；能删、能撤销。
//   zip 里这一版不认识、也没有被哪个读了的图层指着的文件，不管在哪个目录，原路径原样带着，缩略图还是最后一个。
import { describe, it, assert, eq } from "./runner.mjs";
import { installDomParserShim } from "./xml-shim.mjs";
import "./kernel-shim.mjs";   // 内核测试：zip.js 由它挂
installDomParserShim();
const { buildStackXml, parseStackXml, layerWritePlan } = await import("../src/backend/ora-stack-xml.ts");
const { isGuid } = await import("../src/common/guid.ts");
const { encodeDocToOra, decodeOraToPainting, paintingDataToEncodeDoc } = await import("../src/backend/ora.ts");
const { zipUnpack, zipPack } = await import("../src/backend/zip.ts");
const { WeebPaintBackend } = await import("../src/backend/weebpaint-backend.ts");

const txt = (u) => new TextDecoder().decode(u);
const utf8 = (s) => new TextEncoder().encode(s);
const toBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const names = async (bytes) => Object.keys(await zipUnpack(new Blob([bytes])));
const leaf = (id, name, pixels = null) => ({ id, name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels });
const red = { rect: { x: 0, y: 0, w: 1, h: 1 }, bytes: new Uint8ClampedArray([255, 0, 0, 255]) };

const SVG = utf8(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><text>hi</text></svg>`);
const BIN = new Uint8Array([1, 2, 3, 250, 251, 252]);
const FUTURE_EL = `<weebpaint:future-layer name="f" kind="glow"><weebpaint:inner n="1">t</weebpaint:inner></weebpaint:future-layer>`;
// 第 3 刀：读不了的 <layer> 是图层，它的 GUID 写在带着的元素上；夹具里给它一个，存了再开整个元素一个字不变。
const G_SVG = "77777777-7777-4777-8777-777777777777";
const SVG_EL = `<layer name="文字" src="data/x.svg" x="2" y="3" opacity="0.5000" visibility="visible" composite-op="svg:src-over" weebpaint:guid="${G_SVG}"/>`;
/** 这一版读得了的图层、图层组的 id（内存里的句柄，照读的先后发；测试里按名字找）。 */
const idOf = (be, name) => { const f = (ns) => { for (const n of ns) { if (n.name === name) return n.id; if (n.children) { const r = f(n.children); if (r != null) return r; } } return null; }; const id = f(be.layerTree()); assert(id != null, `没有叫 ${name} 的节点`); return id; };

/** 夹具：两张读得了的图层（a 在下、b 在上），中间夹一个 src 是 SVG 的图层和一个不认识的元素；zip 里多一个 extra/unknown.bin 和旧轨 webpaint/state.json。
 *  a、b 是老画的写法（weebpaint:id、data/layer<id>.png、没有 GUID）。 */
async function fixture() {
  const base = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc({ width: 8, height: 8, activeId: 1, nodes: [leaf(1, "a", red), leaf(2, "b")] }), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test" }));
  const files = await zipUnpack(new Blob([base]));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="8" h="8" xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns" weebpaint:format="3">
  <stack name="root">
    <layer name="b" src="data/layer2.png" x="0" y="0" weebpaint:id="2"/>
    ${FUTURE_EL}
    ${SVG_EL}
    <layer name="a" src="data/layer1.png" x="0" y="0" weebpaint:id="1" weebpaint:active="true"/>
  </stack>
</image>`;
  const entries = [];
  const oldName = { "data/layer-0.png": "data/layer1.png", "data/layer-1.png": "data/layer2.png" };   // 没给 GUID 的图层编出来叫 layer-<第几个>；改成老画的名字
  for (const [path, d] of Object.entries(files)) {
    if (path === "Thumbnails/thumbnail.png") continue;
    entries.push({ path: oldName[path] ?? path, data: path === "stack.xml" ? xml : d });
  }
  entries.push({ path: "data/x.svg", data: SVG }, { path: "extra/unknown.bin", data: BIN }, { path: "webpaint/state.json", data: utf8(`{"old":1}`) });
  entries.push({ path: "Thumbnails/thumbnail.png", data: files["Thumbnails/thumbnail.png"] });
  return toBytes(await zipPack(entries));
}
/** 记下每次交给合成的节点的无头后端。 */
async function openRecording(src) {
  const seen = [];
  const compositorBytes = (nodes, w, h) => { seen.push(nodes.map((n) => n.id)); return { data: new Uint8ClampedArray(w * h * 4), w, h }; };
  const { backend, sidecar } = await WeebPaintBackend.open(src, { appVersion: "v0.0.0-test", compositorBytes });
  return { be: backend, sidecar, seen };
}

describe("stack.xml · 读不了的节点：占着位置，整个元素原样写回", () => {
  const SRC = `<image w="4" h="4" xmlns:weebpaint="urn:w"><stack name="root"><layer name="top" src="data/t.png" weebpaint:id="3"/>${FUTURE_EL}<layer name="svg" src="data/x.svg" weebpaint:guid="${G_SVG}"/><layer name="bottom" src="data/b.png" weebpaint:id="1"/></stack></image>`;
  const toOra = (p) => "unreadable" in p ? { guid: p.guid, unreadable: { xml: p.xml, why: p.why, tag: p.tag, name: p.name, files: [] } }
    : p.isGroup ? { guid: p.guid, name: p.name, visible: p.visible, opacity: p.opacity, mode: p.mode, clippingMask: p.clippingMask, isGroup: true, carried: p.carried, children: p.children.map(toOra) }
    : { guid: p.guid, name: p.name, visible: p.visible, opacity: p.opacity, mode: p.mode, clippingMask: p.clippingMask, isGroup: false, bboxX: p.x, bboxY: p.y, lockAlpha: p.lockAlpha, carried: p.carried };
  const doc = (p) => ({ width: p.w, height: p.h, layers: p.nodes.map(toOra), stackXmlCarried: p.stackXmlCarried });

  it("两种读不了的节点都成为节点，位置在原处（从下往上：bottom、svg、future、top）", () => {
    const p = parseStackXml(SRC, { layerSourceReadable: (src) => !src.endsWith(".svg") });
    eq(p.nodes.length, 4);
    eq(p.nodes[0].name, "bottom"); eq(p.nodes[3].name, "top");
    assert("unreadable" in p.nodes[1] && p.nodes[1].why === "layer-source-not-png" && p.nodes[1].src === "data/x.svg" && p.nodes[1].guid === G_SVG && p.nodes[1].name === "svg");
    assert("unreadable" in p.nodes[2] && p.nodes[2].why === "unknown-element" && p.nodes[2].src === null && isGuid(p.nodes[2].guid) && p.nodes[2].tag === "weebpaint:future-layer");
    eq(p.nodes[2].xml, FUTURE_EL, "不认识的元素：属性、里面的元素和文字都在");
  });
  it("不给 layerSourceReadable = <layer> 都当读得了；不认识的元素照样是读不了的节点", () => {
    const p = parseStackXml(SRC);
    eq(p.nodes.filter((n) => "unreadable" in n).length, 1);
  });
  it("写回去：在原来的两个图层之间、先后不变；再读再写一个字不变", () => {
    const opts = { layerSourceReadable: (src) => !src.endsWith(".svg") };
    const out = buildStackXml(doc(parseStackXml(SRC, opts)), "v");
    const at = (s) => { const i = out.indexOf(s); assert(i >= 0, `没有 ${s}`); return i; };
    assert(at('name="top"') < at("<weebpaint:future-layer") && at("<weebpaint:future-layer") < at('src="data/x.svg"') && at('src="data/x.svg"') < at('name="bottom"'), out);
    assert(out.includes(FUTURE_EL));
    eq(buildStackXml(doc(parseStackXml(out, opts)), "v"), out);
  });
  it("组里的：组上声明的前缀补到元素自己身上；组的 x / y 加到读不了的 <layer> 上", () => {
    const src = `<image w="4" h="4"><stack><stack name="G" x="10" y="20" xmlns:q="urn:q"><q:thing a="1"/><layer src="data/x.svg" x="1" y="2" q:t="1"/></stack></stack></image>`;
    const g = parseStackXml(src, { layerSourceReadable: () => false }).nodes[0];
    eq(g.children.length, 2);
    const [lay, thing] = g.children;
    assert(lay.xml.includes('x="11"') && lay.xml.includes('y="22"') && lay.xml.includes('xmlns:q="urn:q"'), lay.xml);
    eq(thing.xml, `<q:thing a="1" xmlns:q="urn:q"/>`);
  });
  it("像素文件的名字绕开被占着的路径（读不了的节点指着的、调用方说被占着的）", () => {
    const GA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", GB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const a = { id: 5, guid: GA, name: "a", visible: true, isGroup: false }, b = { id: 6, guid: GB, name: "b", visible: true, isGroup: false };
    const u = { unreadable: { xml: "<layer/>", why: "layer-source-not-png", tag: "layer", name: "", files: [{ path: `data/${GA}.png`, bytes: BIN }] } };
    const plan = layerWritePlan({ layers: [a, u, b] }, new Set([`data/${GB}.png`, "data/layer-0.png"]));
    eq(plan.paths.get(a), "data/layer-1.png"); eq(plan.paths.get(b), "data/layer-2.png");
    assert(plan.guids.get(a) === GA && plan.guids.get(b) === GB, "GUID 照写，只是文件名不照 GUID");
  });
  it("GUID（第 3 刀）：读不了的 <layer> 没有 GUID = 发一个、写到带着的元素上，再读还是它；不认识的元素一个字不改，它自己的 GUID 先占", () => {
    const GX = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const src = `<image w="4" h="4" xmlns:weebpaint="urn:w"><stack name="root"><layer name="top" src="data/t.png" weebpaint:guid="${GX}"/><weebpaint:future-layer name="f" weebpaint:guid="${GX}"/><weebpaint:future-layer name="g"/><layer name="svg" src="data/x.svg"/></stack></image>`;
    const opts = { layerSourceReadable: (x) => !x.endsWith(".svg") };
    const p = parseStackXml(src, opts);
    const [svg, g, f, top] = p.nodes;
    assert(isGuid(svg.guid) && svg.xml.includes(`weebpaint:guid="${svg.guid}"`), `读不了的 <layer>：发的 GUID 在元素上（${svg.xml}）`);
    eq(f.guid, GX, "不认识的元素自己的 GUID 先占"); eq(f.xml, `<weebpaint:future-layer name="f" weebpaint:guid="${GX}"/>`);
    assert(isGuid(top.guid) && top.guid !== GX, "和它重复的图层让开（发新的）");
    assert(isGuid(g.guid) && g.xml === `<weebpaint:future-layer name="g"/>`, "没有 GUID 的不认识的元素：内存里发一个，元素不改");
    eq(JSON.stringify(p.guidsIssued), JSON.stringify({ missing: 1, duplicate: 1 }), "报数：svg 那一层没有、top 重复；不认识的元素不记数");
    const out = buildStackXml(doc(p), "v");
    const p2 = parseStackXml(out, opts);
    eq(p2.nodes[0].guid, svg.guid); eq(p2.nodes[3].guid, top.guid); eq(p2.nodes[2].guid, GX);
    eq(JSON.stringify(p2.guidsIssued), JSON.stringify({ missing: 0, duplicate: 0 }));
    eq(buildStackXml(doc(p2), "v"), out, "再读再写一个字不变");
  });
});

describe("整份 .ora · 读不了的图层只拒读这一层；没人认领的 entry 带着", () => {
  it("解码：别的图层照常读；读不了的两个成为节点；没人认领的 entry 不管在哪个目录都收着", async () => {
    const dec = await decodeOraToPainting(new Blob([await fixture()]));
    eq(dec.data.nodes.length, 4);
    eq(dec.data.nodes[0].name, "a"); eq(dec.data.nodes[3].name, "b");
    assert(dec.data.nodes[0].pixels && dec.data.nodes[0].pixels.bytes[0] === 255, "a 的像素读到了");
    const [svg, fut] = [dec.data.nodes[1], dec.data.nodes[2]];
    eq(svg.unreadable.why, "layer-source-not-png"); eq(svg.guid, G_SVG); eq(svg.unreadable.files.length, 1);
    eq(svg.unreadable.xml, SVG_EL, "读不了的 <layer> 有 GUID 的：元素一个字不变");
    assert(isGuid(fut.guid) && [dec.data.nodes[0].guid, svg.guid, fut.guid, dec.data.nodes[3].guid].every((g, i, all) => isGuid(g) && all.indexOf(g) === i), "四个节点的 GUID 各不相同");
    eq(svg.unreadable.files[0].path, "data/x.svg"); assert(same(svg.unreadable.files[0].bytes, SVG));
    eq(fut.unreadable.why, "unknown-element"); eq(fut.unreadable.files.length, 0); eq(fut.unreadable.xml, FUTURE_EL);
    eq(dec.data.activeId, 1, "当前图层不会是读不了的节点");
    eq(JSON.stringify(dec._unreadableNodes.map((n) => [n.why, n.tag, n.name])), JSON.stringify([["layer-source-not-png", "layer", "文字"], ["unknown-element", "weebpaint:future-layer", "f"]]));
    eq(JSON.stringify([...dec._extraEntries.keys()].sort()), JSON.stringify(["extra/unknown.bin", "webpaint/state.json"]), "data/x.svg 跟着节点走，不在没人认领的里面");
  });
  it("PNG 签名对、后面解不开 = 坏了：照旧报错，不带着", async () => {
    const files = await zipUnpack(new Blob([await fixture()]));
    files["data/layer2.png"] = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    // 只跑内核测试时 PNG 解码抛；全套里别的测试装过壳的解码回退（模拟的浏览器里它不回来），所以这里只认「没有被当成读不了的图层读成功」。
    const decoding = decodeOraToPainting(new Blob([await toBytes(await zipPack(Object.entries(files).map(([path, data]) => ({ path, data }))))])).then(() => "resolved", () => "threw");
    const r = await Promise.race([decoding, new Promise((res) => setTimeout(() => res("still decoding"), 300))]);
    assert(r !== "resolved", r);
  });
  it("src 指的文件不在 zip 里：照旧报错", async () => {
    const files = await zipUnpack(new Blob([await fixture()]));
    delete files["data/x.svg"];
    let msg = "";
    try { await decodeOraToPainting(new Blob([await toBytes(await zipPack(Object.entries(files).map(([path, data]) => ({ path, data }))))])); } catch (e) { msg = String(e.message); }
    assert(msg.includes("data/x.svg"), msg);
  });
  it("根上只有读不了的节点：补一张空图层在最上面，当前图层是它", async () => {
    const files = await zipUnpack(new Blob([await fixture()]));
    files["stack.xml"] = utf8(`<image w="8" h="8"><stack>${FUTURE_EL}</stack></image>`);
    const dec = await decodeOraToPainting(new Blob([await toBytes(await zipPack(Object.entries(files).map(([path, data]) => ({ path, data }))))]));
    eq(dec.data.nodes.length, 2); assert("unreadable" in dec.data.nodes[0] && !("unreadable" in dec.data.nodes[1]));
    eq(dec.data.activeId, dec.data.nodes[1].id);
  });

  it("打开 → 加一层 → 存：三样的字节一样、位置一样；缩略图还是最后一个；合成里没有那两层", async () => {
    const src = await fixture();
    const { be, sidecar, seen } = await openRecording(src);
    eq(JSON.stringify(sidecar.extraEntries.map((e) => e.path).sort()), JSON.stringify(["extra/unknown.bin", "webpaint/state.json"]));
    eq(JSON.stringify(be.layerTree().map((n) => n.name)), JSON.stringify(["a", "b"]), "layerTree() 只有这一版读得了的");
    const un = be.unreadableNodes();
    eq(JSON.stringify(un.map((u) => [u.id, u.parentId, u.index, u.why, u.fileBytes])), JSON.stringify([[un[0].id, null, 1, "layer-source-not-png", SVG.length], [un[1].id, null, 2, "unknown-element", 0]]));
    eq(un[0].guid, G_SVG); eq(be.nodeIdByGuid(G_SVG), un[0].id, "按 GUID 找得到读不了的节点");
    assert(be.layerAdd("新的").ok);
    const out = await be.encodeOra({ extraEntries: sidecar.extraEntries });
    eq(JSON.stringify(seen[seen.length - 1].slice().sort()), JSON.stringify([idOf(be, "a"), idOf(be, "b"), be.docInfo().activeId].sort()), "交给合成的只有读得了的图层");
    const files = await zipUnpack(new Blob([out]));
    assert(same(files["data/x.svg"], SVG) && same(files["extra/unknown.bin"], BIN) && txt(files["webpaint/state.json"]) === `{"old":1}`);
    const order = await names(out);
    eq(order[order.length - 1], "Thumbnails/thumbnail.png");
    eq(order.filter((p) => p === "data/x.svg").length, 1);
    const xml = txt(files["stack.xml"]);
    const at = (s) => { const i = xml.indexOf(s); assert(i >= 0, `没有 ${s}：${xml}`); return i; };
    assert(xml.includes(FUTURE_EL) && xml.includes(SVG_EL), xml);
    assert(at('name="b"') < at("<weebpaint:future-layer") && at("<weebpaint:future-layer") < at('src="data/x.svg"') && at('src="data/x.svg"') < at('name="a"'), "两个读不了的节点还在 a 和 b 之间，先后不变");
    // 再开再存：读不了的两样和没人认领的 entry 还是一样
    const again = await openRecording(out);
    const out2 = await again.be.encodeOra({ extraEntries: again.sidecar.extraEntries });
    const files2 = await zipUnpack(new Blob([out2]));
    eq(txt(files2["stack.xml"]), xml);
    assert(same(files2["data/x.svg"], SVG) && same(files2["extra/unknown.bin"], BIN));
    be.dispose(); again.be.dispose();
  });

  it("读不了的节点：不能当当前图层、不能改属性、不能复制、自己不挪；这些都不占撤销的步", async () => {
    const { be } = await openRecording(await fixture());
    const [svg, fut] = be.unreadableNodes();
    for (const u of [svg, fut]) {
      eq(be.layerSetActive(u.id), false);
      eq(be.layerSetProp(u.id, "opacity", 0.3).ok, false);
      eq(be.layerSetProp(u.id, "visible", false).ok, false);
      eq(be.layerDuplicate(u.id).ok, false);
      eq(be.layerMove(u.id, 1).ok, false); eq(be.layerMove(u.id, -1).ok, false);
      eq(be.layerRemove(u.id).ok, false, "删图层的口不删它（它不是图层）");
    }
    eq(be.docInfo().activeId, 1); eq(be.canUndo(), false); eq(be.isDirty(), false);
    eq(be.layerMergeDown(idOf(be, "b")).ok, false, "b 的正下方是读不了的节点：不能向下合并");
    be.dispose();
  });

  it("别的图层可以挪到它上面或下面；它的位置跟着图层栈", async () => {
    const { be } = await openRecording(await fixture());
    assert(be.layerMove(1, 1).ok, "a 越过 svg 那一层");
    eq(JSON.stringify(be.unreadableNodes().map((u) => u.index)), JSON.stringify([0, 2]));
    const xml = txt((await zipUnpack(new Blob([await be.encodeOra({})])))["stack.xml"]);
    assert(xml.indexOf("<weebpaint:future-layer") < xml.indexOf('name="a"') && xml.indexOf('name="a"') < xml.indexOf('src="data/x.svg"'), xml);
    be.dispose();
  });

  it("删：一步；文件里那个元素和它指着的文件都没了；撤销回来字节一样", async () => {
    const { be } = await openRecording(await fixture());
    const [svg] = be.unreadableNodes();
    assert(be.unreadableRemove(svg.id).ok);
    eq(be.unreadableNodes().length, 1); eq(be.isDirty(), true);
    const gone = await zipUnpack(new Blob([await be.encodeOra({})]));
    assert(!("data/x.svg" in gone) && !txt(gone["stack.xml"]).includes("data/x.svg") && txt(gone["stack.xml"]).includes(FUTURE_EL));
    assert(be.undo());
    const back = await zipUnpack(new Blob([await be.encodeOra({})]));
    assert(same(back["data/x.svg"], SVG) && txt(back["stack.xml"]).includes(SVG_EL));
    eq(be.unreadableRemove(1).ok, false, "不是读不了的节点 → 不删");
    be.dispose();
  });

  it("组：复制组不带读不了的节点；解组把它提出来；烤成一张图层把它放在新图层上面；删组一起删、撤销回来", async () => {
    const files = await zipUnpack(new Blob([await fixture()]));
    files["stack.xml"] = utf8(`<image w="8" h="8" xmlns:weebpaint="urn:w"><stack><stack name="G" weebpaint:id="9">${FUTURE_EL}<layer name="a" src="data/layer1.png" weebpaint:id="1"/></stack><layer name="b" src="data/layer2.png" weebpaint:id="2"/></stack></image>`);
    const src = await toBytes(await zipPack(Object.entries(files).map(([path, data]) => ({ path, data }))));
    const countFuture = async (be) => txt((await zipUnpack(new Blob([await be.encodeOra({})])))["stack.xml"]).split("<weebpaint:future-layer").length - 1;
    {
      const { be } = await openRecording(src);
      eq(be.unreadableNodes()[0].parentId, idOf(be, "G"));
      assert(be.layerDuplicate(idOf(be, "G")).ok);
      eq(await countFuture(be), 1, "副本里没有第二份");
      be.dispose();
    }
    {
      const { backend } = await WeebPaintBackend.open(src, { appVersion: "t", compositorBytes: (n, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), w, h }) });
      const wp = backend.wp2, tree = wp.layerTree, G = idOf(backend, "G");
      const run = (label, fn) => { const tk = wp.begin(label); const r = fn(); tk.commit(); return r; };
      assert(run("collapse", () => tree.collapseGroupToLeaf(G, null)));
      const v = tree.view().nodes;
      eq(v.length, 3); assert("pixelsRef" in v[1] && v[1].name === "G" && "unreadable" in v[2], "新图层在组原来的位置，读不了的节点在它上面");
      assert(backend.undo());
      assert(run("ungroup", () => tree.explodeGroupInPlace(G)));
      eq(tree.view().nodes.filter((n) => "unreadable" in n).length, 1);
      assert(backend.undo());
      assert(run("delete", () => tree.removeGroupAndFillEmpty(G)));
      eq(await countFuture(backend), 0);
      assert(backend.undo());
      eq(await countFuture(backend), 1);
      backend.dispose();
    }
  });

  it("没人认领的 entry 交回去时撞上写端自己写的名字 = 抛", async () => {
    const doc = paintingDataToEncodeDoc({ width: 4, height: 4, activeId: 1, nodes: [leaf(1, "a")] });
    for (const path of ["stack.xml", "mimetype", "Thumbnails/thumbnail.png", ".weebpaint/workbench/editor-state.json", ".weebpaint/timelapse/timelapse.json", ".weebpaint/references/r0.png"]) {
      let threw = false;
      try { await encodeDocToOra(doc, { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "t", extraEntries: new Map([[path, BIN]]) }); } catch { threw = true; }
      assert(threw, path);
    }
    // 和图层的像素文件同名：不抛，像素文件改用别的名字，两份都在
    const GA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const doc2 = paintingDataToEncodeDoc({ width: 4, height: 4, activeId: 1, nodes: [{ ...leaf(1, "a"), guid: GA }] });
    const out = await toBytes(await encodeDocToOra(doc2, { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "t", extraEntries: new Map([[`data/${GA}.png`, BIN]]) }));
    const files = await zipUnpack(new Blob([out]));
    assert(same(files[`data/${GA}.png`], BIN) && "data/layer-0.png" in files && txt(files["stack.xml"]).includes('src="data/layer-0.png"') && txt(files["stack.xml"]).includes(`weebpaint:guid="${GA}"`));
    const dec = await decodeOraToPainting(new Blob([out]));
    eq(dec.data.nodes.length, 1); eq(dec.data.nodes[0].guid, GA); eq([...dec._extraEntries.keys()].join(), `data/${GA}.png`);
  });

  it("读不了的图层指着这一版自己会写的文件（desk、录像的 json、参考目录里的）：存得上，那个路径只有一份，是这一版写的那一份；再开还是读不了的节点", async () => {
    const DESK = ".weebpaint/workbench/editor-state.json", TL = ".weebpaint/timelapse/timelapse.json", REF = ".weebpaint/references/manifest.json";
    for (const path of [DESK, TL, REF]) {
      const u = { xml: `<layer name="u" src="${path}"/>`, why: "layer-source-not-png", tag: "layer", name: "u", files: [{ path, bytes: BIN }] };
      const doc = paintingDataToEncodeDoc({ width: 4, height: 4, activeId: 1, nodes: [leaf(1, "a"), { id: 2, guid: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", unreadable: u }] });
      const mine = utf8(`{"version":1}`);
      const out = await toBytes(await encodeDocToOra(doc, {
        whenNoMergedImage: "write-transparent-placeholder", wroteWith: "t",
        ...(path === DESK ? { desk: mine } : {}),
        ...(path === TL ? { timelapse: { json: `{"version":1}`, mp4: new Uint8Array(0) } } : {}),
        ...(path === REF ? { referenceFiles: new Map([[REF, mine]]) } : {}),
      }));
      const list = await names(out);
      eq(list.filter((n) => n === path).length, 1, path);
      eq(list[list.length - 1], "Thumbnails/thumbnail.png");
      assert(same((await zipUnpack(new Blob([out])))[path], mine), `${path}: 这一版写的那一份`);
      const dec = await decodeOraToPainting(new Blob([out]));
      eq(dec._unreadableNodes.length, 1, path);
    }
    // 这一次不写那个文件（没有 desk）：读不了的图层带着的那一份照旧写回
    const u = { xml: `<layer name="u" src="${DESK}"/>`, why: "layer-source-not-png", tag: "layer", name: "u", files: [{ path: DESK, bytes: BIN }] };
    const doc = paintingDataToEncodeDoc({ width: 4, height: 4, activeId: 1, nodes: [leaf(1, "a"), { id: 2, guid: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", unreadable: u }] });
    const out = await toBytes(await encodeDocToOra(doc, { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "t" }));
    assert(same((await zipUnpack(new Blob([out])))[DESK], BIN));
  });
});
