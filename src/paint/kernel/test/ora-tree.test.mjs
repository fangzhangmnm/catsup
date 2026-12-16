// ORA 嵌套组序列化（batch 2 step 3）：buildStackXml ↔ parseStackXml 树往返 + id + active。
// 纯 XML 字符串往返（无 canvas / 无 PNG）。node 无 DOMParser → 极简 XML parser polyfill
// （C7 抽共享 test/xml-shim.mjs——weebpaint-backend round-trip 同用）。
// C3：fixture 从旧 PaintDoc 迁 OraDoc 鸭形直构（buildStackXml 的输入契约就是纯结构 duck——
//   生产侧 ora.ts encode 喂的也是 exportData 冻结鸭形，不再有类依赖）。
import { describe, it, assert, eq } from "./runner.mjs";

import { FakeDOMParser } from "./xml-shim.mjs";

const _prevDP = globalThis.DOMParser;
globalThis.DOMParser = FakeDOMParser;
const { buildStackXml, parseStackXml } = await import("../src/backend/ora-stack-xml.ts");
const { isGuid, countingGuidSource } = await import("../src/common/guid.ts");
globalThis.DOMParser = _prevDP;

const useStub = () => { globalThis.DOMParser = FakeDOMParser; };
const T = (name, fn) => it(name, () => { useStub(); fn(); });

// ---- OraDoc 鸭形构造（纯结构，零像素零类）----
let _nextId = 1;
const _guids = countingGuidSource(0xa000);
const mkLeaf = (over = {}) => ({
  isGroup: false, id: _nextId++, guid: _guids(), name: `图层`, visible: true, opacity: 1, mode: "source-over",
  clippingMask: false, lockAlpha: false, bboxX: 0, bboxY: 0, ...over,
});
const mkGroup = (children, over = {}) => ({
  isGroup: true, id: _nextId++, guid: _guids(), name: "组", visible: true, opacity: 1, mode: "pass-through",
  clippingMask: false, children, ...over,
});
const mkD = (layers, over = {}) => ({ width: 2048, height: 2048, activeId: null, referenceLayerId: null, layers, ...over });

// 构造：[L0, G{ L1, L1b }, L2]，active=L1，ref=L2。L0 内容 bbox=(5,7)（驱动 ORA x/y 偏移）。
function buildTreeDoc() {
  const L0 = mkLeaf({ bboxX: 5, bboxY: 7 });
  const L1 = mkLeaf({ lockAlpha: true });
  const L1b = mkLeaf({ clippingMask: true });
  const L2 = mkLeaf();
  const G = mkGroup([L1, L1b], { opacity: 0.5, mode: "multiply", name: "组A" });
  const d = mkD([L0, G, L2], { activeId: L1.id, referenceLayerId: L2.id });
  return { d, L0, L1, L1b, L2, G };
}

describe("ora-tree · 嵌套组 XML 往返", () => {
  T("结构 / GUID / 组属性 / active / clip / lockAlpha / reference 全保真", () => {
    const { d, L0, L1, L1b, L2, G } = buildTreeDoc();
    const xml = buildStackXml(d);
    const { w, h, nodes, guidsIssued } = parseStackXml(xml);
    eq(JSON.stringify(guidsIssued), JSON.stringify({ missing: 0, duplicate: 0 }), "每个节点的 GUID 都是文件里的，一个都没发新的");
    assert(!xml.includes("weebpaint:id="), "weebpaint:id 不再写（内存里的整数 id 不进文件）");
    eq(w, d.width, "w"); eq(h, d.height, "h");
    eq(nodes.length, 3, "根 3 节点（bottom-first）");

    // [0] = L0 叶
    eq(nodes[0].isGroup, false, "n0 叶");
    eq(nodes[0].guid, L0.guid, "n0 GUID");
    eq(nodes[0].src, `data/${L0.guid}.png`, "像素文件照 GUID 起名");
    eq(nodes[0].x, 5, "n0 x"); eq(nodes[0].y, 7, "n0 y");

    // [1] = 组 G
    const g = nodes[1];
    eq(g.isGroup, true, "n1 组");
    eq(g.guid, G.guid, "组 GUID");
    eq(g.name, "组A", "组名");
    assert(Math.abs(g.opacity - 0.5) < 1e-4, "组 opacity");
    eq(g.mode, "multiply", "组 mode");
    eq(g.children.length, 2, "组 2 子（bottom-first）");
    eq(g.children[0].guid, L1.guid, "子[0]=L1");
    eq(g.children[0].lockAlpha, true, "L1 lockAlpha");
    eq(g.children[0].isActive, true, "L1 active");
    eq(g.children[1].guid, L1b.guid, "子[1]=L1b");
    eq(g.children[1].clippingMask, true, "L1b clip");

    // [2] = L2 叶（reference）
    eq(nodes[2].guid, L2.guid, "n2 GUID");
    eq(nodes[2].isReference, true, "L2 reference");

    // active 唯一：只有 L1
    let activeCount = 0;
    const walk = (ns) => ns.forEach((x) => { if (x.isActive) activeCount++; if (x.isGroup) walk(x.children); });
    walk(nodes);
    eq(activeCount, 1, "active 标记唯一");
  });

  T("空组往返：<stack></stack> → children []", () => {
    const d = mkD([mkGroup([])]);
    const xml = buildStackXml(d);
    const { nodes } = parseStackXml(xml);
    eq(nodes.length, 1, "根 1 节点");
    eq(nodes[0].isGroup, true, "是组");
    eq(nodes[0].children.length, 0, "空组 children=[]");
  });
});

describe("ora-tree · 向后兼容（旧扁平 .ora）", () => {
  T("老画（没有 weebpaint:guid）/ 无 active → 每个节点发新的 GUID、active 全 false、扁平解析", () => {
    const oldXml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="800" h="600">
  <stack name="root">
    <layer name="上" src="data/layer2.png" x="0" y="0" opacity="1.0000" visibility="visible" composite-op="svg:src-over" />
    <layer name="下" src="data/layer1.png" x="3" y="4" opacity="0.8000" visibility="hidden" composite-op="svg:multiply" />
  </stack>
</image>`;
    const { w, h, nodes, guidsIssued } = parseStackXml(oldXml);
    eq(w, 800, "w"); eq(h, 600, "h");
    eq(nodes.length, 2, "2 叶扁平");
    // bottom-first：XML top="上"(layer2) → 反转后 [下, 上]
    eq(nodes[0].name, "下", "n0=下");
    assert(isGuid(nodes[0].guid) && isGuid(nodes[1].guid) && nodes[0].guid !== nodes[1].guid, "没有 GUID 的每个节点各发一个新的");
    eq(JSON.stringify(guidsIssued), JSON.stringify({ missing: 2, duplicate: 0 }), "报数：文件里没有的 2 个，重复的 0 个");
    eq(nodes[0].src, "data/layer1.png", "老画的像素文件照文件里写的 src 读");
    eq(nodes[0].visible, false, "下 hidden");
    eq(nodes[0].mode, "multiply", "下 multiply");
    eq(nodes[1].name, "上", "n1=上");
    eq(nodes[1].isActive, false, "无 active 标记");
    eq(parseStackXml(oldXml).formatVersion, 0, "无 format 戳（存量）→ 0");
  });

  T("改名双读：旧 webpaint:* 属性全保读（0.10.0 新写旧读，user 拍板）", () => {
    // 改名前（≤v0.9.x）写出的 stack.xml：xmlns/属性全是旧前缀 webpaint:
    const oldXml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="100" h="80" xmlns:webpaint="https://github.com/fangzhangmnm/webpaint/ns" webpaint:wrote-with="v0.9.35-2026-08-20">
  <stack name="root">
    <layer name="ref" src="data/layer3.png" x="0" y="0" opacity="1.0000" visibility="visible" composite-op="svg:src-over" webpaint:id="3" webpaint:reference="true" />
    <layer name="clip" src="data/layer2.png" x="1" y="2" opacity="1.0000" visibility="visible" composite-op="svg:src-over" webpaint:id="2" webpaint:clipping="true" webpaint:active="true" />
    <layer name="lock" src="data/layer1.png" x="0" y="0" opacity="1.0000" visibility="visible" composite-op="svg:src-over" webpaint:id="1" webpaint:lock-alpha="true" />
  </stack>
</image>`;
    const { nodes, wroteWith, formatVersion } = parseStackXml(oldXml);
    eq(wroteWith, "v0.9.35-2026-08-20", "旧 wrote-with 保读");
    eq(formatVersion, 0, "旧文件无 format → 0");
    // bottom-first：[lock, clip, ref]
    assert(!("id" in nodes[0]), "weebpaint:id / webpaint:id 退役：不读");
    assert(nodes.every((n) => !n.carried), "退役的 id 是这一版认识的名字：不进袋子、不带着");
    assert(!buildStackXml({ width: 100, height: 80, layers: nodes.map((n, i) => ({ ...n, isGroup: false, id: i + 1, bboxX: n.x, bboxY: n.y })) }).includes(":id="), "读了再写：文件里没有 id 了");
    eq(nodes[0].lockAlpha, true, "旧 lock-alpha 保读");
    eq(nodes[1].clippingMask, true, "旧 clipping 保读");
    eq(nodes[1].isActive, true, "旧 active 保读");
    eq(nodes[2].isReference, true, "旧 reference 保读");
  });

  T("新写端：weebpaint:* + format 戳（不再写旧前缀）", async () => {
    const { ORA_FORMAT_VERSION } = await import("../src/backend/ora-stack-xml.ts");
    const { d } = buildTreeDoc();
    const xml = buildStackXml(d, "v0.10.0-test");
    assert(!xml.includes("webpaint:"), "写端零旧前缀（拼写一致性红线）");
    assert(xml.includes(`weebpaint:format="${ORA_FORMAT_VERSION}"`), "format 戳在场");
    eq(parseStackXml(xml).formatVersion, ORA_FORMAT_VERSION, "format 往返");
  });
});

describe("ora-tree · 组隔离 ↔ ORA 标准 isolation（v278 穿透）", () => {
  T("穿透→isolation=auto；正常(隔离)→isolation=isolate；混合模式→composite-op", () => {
    const G = mkGroup([mkLeaf()]);            // 默认 pass-through（v2 组默认穿透，锚在 layer-tree-json）
    const d = mkD([mkLeaf(), G]);

    let xml = buildStackXml(d);
    assert(/isolation="auto"/.test(xml), "穿透写 isolation=auto");
    assert(/composite-op="svg:src-over"/.test(xml), "穿透 composite-op=src-over");
    eq(parseStackXml(xml).nodes[1].mode, "pass-through", "读回穿透");

    G.mode = "source-over";                   // 正常 = 隔离
    xml = buildStackXml(d);
    assert(/isolation="isolate"/.test(xml), "正常写 isolation=isolate");
    eq(parseStackXml(xml).nodes[1].mode, "source-over", "读回正常(隔离)");

    G.mode = "multiply";
    xml = buildStackXml(d);
    assert(/composite-op="svg:multiply"/.test(xml), "混合模式写 composite-op");
    eq(parseStackXml(xml).nodes[1].mode, "multiply", "读回 multiply");
  });

  T("互通：外部 ORA（无 isolation 属性）→ 按 baseline 缺省 auto = 穿透", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<image version="0.0.3" w="100" h="100">
  <stack name="root">
    <stack name="组" opacity="1.0000" visibility="visible" composite-op="svg:src-over">
      <layer name="里" src="data/layer1.png" x="0" y="0" opacity="1.0000" visibility="visible" composite-op="svg:src-over" />
    </stack>
  </stack>
</image>`;
    const { nodes } = parseStackXml(xml);
    eq(nodes.length, 1, "1 组");
    eq(nodes[0].isGroup, true, "是组");
    eq(nodes[0].mode, "pass-through", "src-over + 无 isolation → 穿透（baseline 缺省 auto）");
  });
});

describe("ora-tree · 节点的 GUID（ORA 4 工单第 3 刀）", () => {
  const G1 = "11111111-1111-4111-8111-111111111111", G2 = "22222222-2222-4222-8222-222222222222", G3 = "33333333-3333-4333-8333-333333333333";
  const layer = (name, extra = "") => `<layer name="${name}" src="data/${name}.png" x="0" y="0" opacity="1.0000" visibility="visible" composite-op="svg:src-over"${extra} />`;
  const doc = (inner) => `<?xml version="1.0" encoding="UTF-8"?>\n<image version="0.0.3" w="10" h="10" xmlns:weebpaint="https://github.com/fangzhangmnm/weebpaint/ns">\n  <stack name="root">\n${inner}\n  </stack>\n</image>`;
  const g = (v) => ` weebpaint:guid="${v}"`;

  T("文件里的 GUID 照读；存 → 开 → 存不变", () => {
    const xml = doc(`${layer("top", g(G2))}\n<stack name="组" opacity="1.0000" visibility="visible" composite-op="svg:src-over" isolation="auto"${g(G3)}>${layer("in")}</stack>\n${layer("bottom", g(G1))}`);
    const r = parseStackXml(xml, { newGuid: countingGuidSource(1) });
    eq(r.nodes[0].guid, G1); eq(r.nodes[1].guid, G3); eq(r.nodes[2].guid, G2);
    eq(r.nodes[1].children[0].guid, "00000000-0000-4000-8000-000000000001", "组里没有 GUID 的那一层发新的");
    eq(JSON.stringify(r.guidsIssued), JSON.stringify({ missing: 1, duplicate: 0 }));
    // 写出去再读：一个都不用发
    const toOra = (n, i) => "children" in n ? { ...n, id: 100 + i, children: n.children.map((c, j) => toOra(c, 10 * (i + 1) + j)) } : { ...n, id: 100 + i, bboxX: n.x, bboxY: n.y };
    const xml2 = buildStackXml({ width: 10, height: 10, layers: r.nodes.map(toOra) });
    const r2 = parseStackXml(xml2, { newGuid: () => { throw new Error("第二次读不该发新的"); } });
    eq(JSON.stringify(r2.nodes.map((n) => n.guid)), JSON.stringify(r.nodes.map((n) => n.guid)));
    eq(r2.nodes[1].children[0].guid, r.nodes[1].children[0].guid);
    eq(r2.nodes[0].src, `data/${G1}.png`, "写出来的像素文件 = data/<guid>.png");
  });

  T("和前面的节点重复的那一个发新的（前面 = 从下到上、组先于它的子节点）；报数", () => {
    const xml = doc(`${layer("top", g(G1))}\n<stack name="组" opacity="1.0000" visibility="visible" composite-op="svg:src-over" isolation="auto"${g(G1)}>${layer("in", g(G1))}</stack>\n${layer("bottom", g(G1))}`);
    const r = parseStackXml(xml, { newGuid: countingGuidSource(1) });
    eq(r.nodes[0].guid, G1, "最下面的那个留着");
    const others = [r.nodes[1].guid, r.nodes[1].children[0].guid, r.nodes[2].guid];
    assert(others.every((x) => isGuid(x) && x !== G1) && new Set(others).size === 3, "后面三个各换一个新的");
    eq(JSON.stringify(r.guidsIssued), JSON.stringify({ missing: 0, duplicate: 3 }));
  });

  T("写法不对的（大写、没有连字符、带花括号、空、别的字）= 当没有，发新的", () => {
    const bad = ["11111111-1111-4111-8111-11111111111A", "11111111111141118111111111111111", "{11111111-1111-4111-8111-111111111111}", "", "../../etc"];
    const xml = doc(bad.map((b, i) => layer(`n${i}`, g(b))).join("\n"));
    const r = parseStackXml(xml, { newGuid: countingGuidSource(1) });
    assert(r.nodes.every((n) => isGuid(n.guid) && !bad.includes(n.guid)), "每一个都发了新的");
    eq(JSON.stringify(r.guidsIssued), JSON.stringify({ missing: 5, duplicate: 0 }));
    assert(r.nodes.every((n) => !n.carried), "写法不对的 weebpaint:guid 不进袋子（这一版认识这个名字，自己写）");
  });

  T("发出来的新 GUID 撞上文件里已有的 = 再发一个", () => {
    const xml = doc(`${layer("top")}\n${layer("bottom", g("00000000-0000-4000-8000-000000000001"))}`);
    const r = parseStackXml(xml, { newGuid: countingGuidSource(1) });
    eq(r.nodes[1].guid, "00000000-0000-4000-8000-000000000002");
  });

  T("写：没有 GUID / 写法不对 / 和前面重复的节点不写 weebpaint:guid、像素文件叫 data/layer-<第几个>.png、经 warn 报一句；编码器自己不发", () => {
    const warns = [];
    const a = mkLeaf({ name: "甲" }), b = mkLeaf({ name: "乙", guid: a.guid }), c = mkLeaf({ name: "丙", guid: undefined }), e = mkLeaf({ name: "丁", guid: "NOT-A-GUID" });
    const xml = buildStackXml(mkD([a, b, c, e]), "t", (m) => warns.push(m));
    eq((xml.match(/weebpaint:guid=/g) || []).length, 1, "只有甲写了");
    eq(warns.length, 3, `三个各报一句：${warns.join(" | ")}`);
    const r = parseStackXml(xml, { newGuid: countingGuidSource(1) });
    eq(JSON.stringify(r.nodes.map((n) => n.src)), JSON.stringify([`data/${a.guid}.png`, "data/layer-0.png", "data/layer-1.png", "data/layer-2.png"]));
    eq(xml, buildStackXml(mkD([a, b, c, e]), "t"), "同一份内容两次写出来一样");
  });

  T("「选中」「参考」靠内存里的 id 对上、写在节点自己身上；两个节点同一个 id 时只有前一个算", () => {
    const a = mkLeaf({ name: "甲", id: 7 }), b = mkLeaf({ name: "乙", id: 7 });
    const r = parseStackXml(buildStackXml(mkD([a, b], { activeId: 7, referenceLayerId: 7 })));
    eq(JSON.stringify(r.nodes.map((n) => [n.isActive, n.isReference])), JSON.stringify([[true, true], [false, false]]));
  });
});
