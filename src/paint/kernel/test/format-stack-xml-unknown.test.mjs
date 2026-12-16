// stack.xml 上这一版不读的属性 / 子元素：读 → 写之后还在，而且在原来的元素上 / 原来的父元素里（ORA 4 工单第 1 刀，2026-12-15，Claude Fable 5.2）。
//   2026-10-21 到 2026-12-15 这里钉的是「丢」（那时没有袋子，靠 session-state「较新 app 写的画 → 覆盖前确认」那一层兜）。
//   <stack> 里面既不是 <layer> 也不是 <stack> 的元素占着图层栈里的一个位置（读不了的节点，工单第 2 刀）：测试在 test/format-ora-unreadable.test.mjs。
import { describe, it, assert, eq } from "./runner.mjs";
import { installDomParserShim } from "./xml-shim.mjs";
import "./kernel-shim.mjs";   // 内核测试：zip.js 由它挂
installDomParserShim();
const { buildStackXml, parseStackXml } = await import("../src/backend/ora-stack-xml.ts");
const { encodeDocToOra, decodeOraToPainting, paintingDataToEncodeDoc } = await import("../src/backend/ora.ts");
const { zipReadEntry, zipUnpack, zipPack } = await import("../src/backend/zip.ts");
const { WeebPaintBackend } = await import("../src/backend/weebpaint-backend.ts");

const FUTURE = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="4" h="4" xres="72" yres="72" xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns" weebpaint:format="3" weebpaint:format-minor="1" weebpaint:format-patch="0" weebpaint:wrote-with="v9.9.9-future" weebpaint:future-image-flag="yes">
  <stack name="root" weebpaint:future-stack-flag="1">
    <layer name="L" src="data/layer1.png" x="0" y="0" opacity="1" visibility="visible" composite-op="svg:src-over" weebpaint:guid="11111111-1111-4111-8111-111111111111" weebpaint:active="true" weebpaint:future-layer-flag="glow"><weebpaint:future-child a="b"/></layer>
  </stack>
  <weebpaint:future-sibling/>
</image>`;

/** 读出来的节点 → 写的那一头要的节点（像素的位置照读到的）。id 是内存里的句柄，照先后发（toOraDoc 每次从 1 起）；文件里的身份是 guid。 */
let _id = 0;
const toOraNode = (p) => p.isGroup
  ? { id: ++_id, guid: p.guid, name: p.name, visible: p.visible, opacity: p.opacity, mode: p.mode, clippingMask: p.clippingMask, isGroup: true, carried: p.carried, unknownCompositeOp: p.unknownCompositeOp, children: p.children.map(toOraNode) }
  : { id: ++_id, guid: p.guid, name: p.name, visible: p.visible, opacity: p.opacity, mode: p.mode, clippingMask: p.clippingMask, isGroup: false, bboxX: p.x, bboxY: p.y, lockAlpha: p.lockAlpha, carried: p.carried, unknownCompositeOp: p.unknownCompositeOp };
const toOraDoc = (p) => (_id = 0, {
  width: p.w, height: p.h, activeId: null, referenceLayerId: null, layers: p.nodes.map(toOraNode),
  ...(p.xres !== null ? { xres: p.xres } : {}), ...(p.yres !== null ? { yres: p.yres } : {}), stackXmlCarried: p.stackXmlCarried,
});
/** 开标签（从 "<名字" 到它后面第一个 ">"）。 */
const openTag = (xml, name) => { const i = xml.indexOf(`<${name}`); assert(i >= 0, `没有 <${name}`); return xml.slice(i, xml.indexOf(">", i) + 1); };

describe("stack.xml · 这一版不读的属性 / 子元素读 → 写：还在，位置对", () => {
  it("属性在原来的元素上；子元素在原来的父元素里", () => {
    const p = parseStackXml(FUTURE);
    eq(p.formatStamp.minor, 1); eq(p.wroteWith, "v9.9.9-future");
    eq(p.nodes.length, 1); eq(p.nodes[0].name, "L"); eq(p.nodes[0].guid, "11111111-1111-4111-8111-111111111111");
    const out = buildStackXml({ ...toOraDoc(p), activeId: 1 }, "v-test");
    assert(openTag(out, "image").includes('weebpaint:future-image-flag="yes"'), "<image> 上的属性还在 <image> 上");
    assert(openTag(out, "stack").includes('weebpaint:future-stack-flag="1"') && openTag(out, "stack").includes('name="root"'), "根 <stack> 上的属性还在根 <stack> 上");
    const layerOpen = openTag(out, "layer");
    assert(layerOpen.includes('weebpaint:future-layer-flag="glow"'), "<layer> 上的属性还在 <layer> 上");
    assert(layerOpen.includes('weebpaint:guid="11111111-1111-4111-8111-111111111111"') && layerOpen.includes('weebpaint:active="true"'), "已知属性照写");
    // future-child 还在那个 <layer> 里面
    const lay = out.slice(out.indexOf("<layer"), out.indexOf("</layer>"));
    assert(out.includes("</layer>") && lay.includes('<weebpaint:future-child a="b"/>'), "future-child 还在 <layer> 里面");
    // future-sibling 还在 <image> 下面、根 <stack> 之后
    const afterRoot = out.slice(out.lastIndexOf("</stack>"));
    assert(afterRoot.includes("<weebpaint:future-sibling/>") && afterRoot.indexOf("<weebpaint:future-sibling/>") < afterRoot.indexOf("</image>"), "future-sibling 还在 <image> 下面、根 <stack> 之后");
    // 写出来的再读、再写：一个字不变
    eq(buildStackXml({ ...toOraDoc(parseStackXml(out)), activeId: 1 }, "v-test"), out);
    // 认识的属性不进袋子（进了 = 写的时候同一个属性出现两次）
    for (const n of ["name", "src", "x", "y", "opacity", "visibility", "composite-op", "weebpaint:id", "weebpaint:guid", "weebpaint:active"]) assert(!p.nodes[0].carried.attrs.some(([k]) => k === n), `${n} 不该在袋子里`);
    eq(layerOpen.split("weebpaint:guid=").length, 2); eq(openTag(out, "image").split(" w=").length, 2);
  });

  it("<image> 下面、根 <stack> 之前的子元素写回根 <stack> 之前；里面的文字和嵌套原样", () => {
    const src = `<image w="4" h="4" xmlns:k="urn:k"><k:meta note="a &amp; b"><k:inner>x &lt; y</k:inner>tail</k:meta><stack><layer src="data/a.png"/></stack><k:after/></image>`;
    const out = buildStackXml(toOraDoc(parseStackXml(src)), "v");
    const meta = '<k:meta note="a &amp; b"><k:inner>x &lt; y</k:inner>tail</k:meta>';
    assert(out.includes(meta) && out.indexOf(meta) < out.indexOf("<stack"), "k:meta 在根 <stack> 之前");
    assert(out.indexOf("<k:after/>") > out.lastIndexOf("</stack>"), "k:after 在根 <stack> 之后");
    assert(openTag(out, "image").includes('xmlns:k="urn:k"'), "<image> 上的前缀声明带着");
    eq(buildStackXml(toOraDoc(parseStackXml(out)), "v"), out);
  });

  it("欠的几样：不认识的混合模式、xres / yres、组的 x / y、没名字的图层", () => {
    const src = `<image w="8" h="8" xres="300" yres="300.5">
  <stack>
    <stack name="G" x="10" y="-3" opacity="1" visibility="visible" composite-op="svg:src-over" isolation="isolate">
      <stack x="1" y="1"><layer name="deep" src="data/d.png" x="5" y="6"/></stack>
      <layer src="data/n.png" x="2" y="3" composite-op="svg:color"/>
    </stack>
    <layer name="top" src="data/t.png" x="7" y="7" composite-op="svg:multiply"/>
  </stack>
</image>`;
    const p = parseStackXml(src);
    eq(p.xres, "300"); eq(p.yres, "300.5");
    const [top, g] = p.nodes;   // 读出来是 bottom-first：XML 里写在后面的 top 在最下面
    eq(top.mode, "multiply"); eq(top.unknownCompositeOp, undefined); eq(top.x, 7); eq(top.y, 7);
    // 组的 x / y 加到组里每个图层的位置上（嵌套的组一路加）
    const [noname, inner] = g.children;
    eq(noname.x, 12); eq(noname.y, 0);
    eq(inner.children[0].x, 16); eq(inner.children[0].y, 4);
    // 没名字 = 空
    eq(noname.name, ""); eq(inner.name, "");
    // 不认识的混合模式：合成当正常，原文留着
    eq(noname.mode, "source-over"); eq(noname.unknownCompositeOp, "svg:color");

    const out = buildStackXml(toOraDoc(p), "v");
    assert(openTag(out, "image").includes('xres="300"') && openTag(out, "image").includes('yres="300.5"'), "xres / yres 原样写回");
    assert(out.includes('composite-op="svg:color"'), "不认识的混合模式原文写回");
    const lines = out.split("\n");
    const nn = lines.find((l) => l.includes('src="data/layer-0.png"') || l.includes('composite-op="svg:color"'));
    assert(!/\sname=/.test(nn), "没名字的图层不写 name");
    assert(nn.includes('x="12"') && nn.includes('y="0"'), "图层的位置是加过组的位移的");
    const gl = lines.find((l) => l.includes('name="G"'));
    assert(!/\s[xy]="/.test(gl), "组不写 x / y");
    // 再读一遍：逐条一样
    const p2 = parseStackXml(out);
    eq(p2.xres, "300"); eq(p2.yres, "300.5");
    const strip = (n) => n.isGroup ? { name: n.name, mode: n.mode, u: n.unknownCompositeOp, children: n.children.map(strip) } : { name: n.name, mode: n.mode, u: n.unknownCompositeOp, x: n.x, y: n.y };
    eq(JSON.stringify(p2.nodes.map(strip)), JSON.stringify(p.nodes.map(strip)));
  });

  it("文件里没有 xres / yres = 不写；没有带着的（新建的画）= 根 <stack> 写 name=\"root\"", () => {
    const leaf = { id: 1, name: "L", visible: true, opacity: 1, mode: "source-over", clippingMask: false, isGroup: false, bboxX: 0, bboxY: 0, lockAlpha: false };
    const bare = buildStackXml({ width: 4, height: 4, activeId: 1, referenceLayerId: null, layers: [leaf] }, "v");
    assert(!bare.includes("xres") && !bare.includes("yres"), "没给 xres / yres 就不写");
    assert(bare.includes('<stack name="root">'), "新建的画的根 <stack>");
    const p = parseStackXml(`<image w="4" h="4"><stack><layer name="L" src="data/layer1.png"/></stack></image>`);
    eq(p.xres, null); eq(p.yres, null);
    const out = buildStackXml(toOraDoc(p), "v");
    assert(!out.includes("xres") && !out.includes("yres"), "读进来没有的不补 72");
    assert(out.includes("  <stack>\n"), "文件里根 <stack> 没有属性就不加");
  });

  it("人换了混合模式之后写新的；袋子里有这一版认识的名字 = 抛", () => {
    const base = { id: 1, name: "L", visible: true, opacity: 1, clippingMask: false, isGroup: false, bboxX: 0, bboxY: 0, lockAlpha: false };
    const kept = buildStackXml({ width: 4, height: 4, layers: [{ ...base, mode: "source-over", unknownCompositeOp: "svg:hue" }] }, "v");
    assert(kept.includes('composite-op="svg:hue"'));
    const changed = buildStackXml({ width: 4, height: 4, layers: [{ ...base, mode: "screen" }] }, "v");
    assert(changed.includes('composite-op="svg:screen"'));
    let threw = false;
    try { buildStackXml({ width: 4, height: 4, layers: [{ ...base, mode: "source-over", carried: { attrs: [["opacity", "0.5"]], children: [] } }] }, "v"); } catch { threw = true; }
    assert(threw, "袋子里有 opacity 应该抛");
  });

  it("图层组上声明的前缀：组里的节点用到了，声明补进那个节点自己的袋子（挪出组之后还读得回）", () => {
    const src = `<image w="4" h="4"><stack><stack name="G" xmlns:q="urn:q"><layer name="a" src="data/a.png" q:tag="1"><q:extra/></layer></stack></stack></image>`;
    const a = parseStackXml(src).nodes[0].children[0];
    assert(a.carried.attrs.some(([k, v]) => k === "xmlns:q" && v === "urn:q"), "xmlns:q 进了图层自己的袋子");
    assert(a.carried.attrs.some(([k]) => k === "q:tag") && a.carried.children[0] === "<q:extra/>");
  });

  it("值里的引号、尖括号、换行写回去再读是同一个值", () => {
    const v = 'a"b<c>&d\ne\tf';
    const leaf = { id: 1, name: "L", visible: true, opacity: 1, mode: "source-over", clippingMask: false, isGroup: false, bboxX: 0, bboxY: 0, lockAlpha: false, carried: { attrs: [["data-x", v]], children: [] } };
    const out = buildStackXml({ width: 4, height: 4, layers: [leaf] }, "v");
    eq(parseStackXml(out).nodes[0].carried.attrs.find(([k]) => k === "data-x")[1], v);
  });
});

describe("整份 .ora · 打开 → 改 → 存：stack.xml 里这一版不读的都还在", () => {
  const txt = (u) => new TextDecoder().decode(u);
  const toBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
  it("无头后端打开一份带不认识的属性 / 子元素 / 混合模式 / xres=300 / 没名字图层的画，加一层再存", async () => {
    const leaf = (id, name) => ({ id, guid: id === 1 ? "11111111-1111-4111-8111-111111111111" : "22222222-2222-4222-8222-222222222222", name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: null });
    const base = await toBytes(await encodeDocToOra(paintingDataToEncodeDoc({ width: 8, height: 8, activeId: 1, nodes: [leaf(1, "a"), leaf(2, "b")] }), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "test" }));
    const files = await zipUnpack(new Blob([base]));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="8" h="8" xres="300" yres="300" xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns" xmlns:fut="urn:fut" weebpaint:format="3" fut:doc="d">
  <fut:head k="v"/>
  <stack name="root" fut:root="r">
    <layer src="data/22222222-2222-4222-8222-222222222222.png" x="0" y="0" composite-op="svg:color" weebpaint:guid="22222222-2222-4222-8222-222222222222" fut:l="2"><fut:inside n="1">t</fut:inside></layer>
    <layer name="a" src="data/11111111-1111-4111-8111-111111111111.png" x="0" y="0" composite-op="svg:src-over" weebpaint:guid="11111111-1111-4111-8111-111111111111" weebpaint:active="true"/>
  </stack>
  <fut:tail/>
</image>`;
    const src = await toBytes(await zipPack(Object.entries(files).map(([path, d]) => ({ path, data: path === "stack.xml" ? xml : d }))));
    const dec = await decodeOraToPainting(new Blob([src]));
    eq(JSON.stringify(dec._unknownCompositeOps), JSON.stringify(["svg:color"]), "解码报出这一版不认识的混合模式（壳拿它说一句）");
    const { backend: be } = await WeebPaintBackend.open(src, { appVersion: "v0.0.0-test" });
    be.layerAdd("新的");
    const out = txt(await zipReadEntry(new Blob([await be.encodeOra({ whenNoMergedImage: "write-transparent-placeholder" })]), "stack.xml"));
    be.dispose();
    const img = openTag(out, "image");
    assert(img.includes('xres="300"') && img.includes('yres="300"') && img.includes('fut:doc="d"') && img.includes('xmlns:fut="urn:fut"'), `<image>：${img}`);
    assert(out.indexOf('<fut:head k="v"/>') > 0 && out.indexOf('<fut:head k="v"/>') < out.indexOf("<stack"), "fut:head 在根 <stack> 之前");
    assert(openTag(out, "stack").includes('fut:root="r"'), "根 <stack> 的属性");
    assert(out.indexOf("<fut:tail/>") > out.lastIndexOf("</stack>"), "fut:tail 在根 <stack> 之后");
    const l2 = out.split("\n").findIndex((l) => l.includes('weebpaint:guid="22222222-2222-4222-8222-222222222222"'));
    const lines = out.split("\n");
    assert(lines[l2].includes('composite-op="svg:color"') && lines[l2].includes('fut:l="2"') && !/\sname=/.test(lines[l2]), `那一层：${lines[l2]}`);
    assert(lines[l2 + 1].includes('<fut:inside n="1">t</fut:inside>') && lines[l2 + 2].includes("</layer>"), "fut:inside 还在那个 <layer> 里面");
    assert(out.includes('name="新的"'), "新加的一层也在");
  });
});
