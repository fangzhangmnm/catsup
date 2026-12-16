// 一幅画的背景：数据、合成、读写（ORA 4 工单第 4 刀，2026-12-15，Claude Fable 5.2）。
//   背景 = 一个颜色、一个眼睛，文件一级的（stack.xml 的 <image> 上），不是图层。
//   显示而且有颜色 = 交出去的整幅画（合成图、缩略图、导出图、只合成不上屏的那张、吸管）最底下垫这个颜色，结果不透明；否则和以前逐字节一样。
//   文件里两个属性都没有（老画、别的程序存过的画）= 不显示、没有颜色：不猜、不补白。
// 内核自己的测试：只 import 内核和测试工具，不读仓里的文件。合成走软件显卡（SoftGl2Port）；真显卡那一条在 test/gl-smoke/harness.ts。
import { describe, it, assert, eq } from "./runner.mjs";
import { installDomParserShim } from "./xml-shim.mjs";
import "./kernel-shim.mjs";   // 内核测试：zip.js 由它挂
installDomParserShim();
const { buildStackXml, parseStackXml } = await import("../src/backend/ora-stack-xml.ts");
const { encodeDocToOra, decodeOraToPainting, paintingDataToEncodeDoc } = await import("../src/backend/ora.ts");
const { zipUnpack } = await import("../src/backend/zip.ts");
const { encodePngFromBytes, decodePngToBytes } = await import("../src/backend/png-codec.ts");
const { WeebPaintBackend, NEW_PAINTING_BACKGROUND } = await import("../src/backend/weebpaint-backend.ts");
const { SoftGl2Port } = await import("../src/backend/soft-gl2-port.ts");
const { GlRoom, poolCapacityForBudget } = await import("../src/backend/gl/gl-room.ts");
const { RasterService } = await import("../src/backend/gl/raster-service.ts");
const { GLBoard } = await import("../src/shell/gl-board.ts");
const { LayerPixels } = await import("../src/backend/tiles/tile-layer.ts");
const { encodeDocToPsd } = await import("../src/backend/psd.ts");
const { getDocCompositorBytes, setDocCompositorBytes } = await import("../src/backend/doc-render.ts");
const { NO_BACKGROUND, shownBackgroundColor, backgroundRgba, isBackgroundColor } = await import("../src/common/painting-background.ts");

const txt = (u) => new TextDecoder().decode(u);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
const W = 8, H = 6;
/** 整幅半透明的红：straight RGBA (255, 0, 0, 128)。 */
const halfRed = () => { const px = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { px[i * 4] = 255; px[i * 4 + 3] = 128; } return px; };

/** 软件显卡的合成注入（MCP server 同款）：background 给了 "#rrggbb" 就垫。raster 另外交出来，拿它算「以前的样子」。 */
function mkInject(extra = {}) {
  const port = new SoftGl2Port();
  const raster = new RasterService(new GlRoom(port, poolCapacityForBudget(64 * 1024 * 1024)));
  const inject = { appVersion: "v0.0.0-test", gl: port, compositorBytes: (n, w, h, bg) => raster.compositeToBytes(n, w, h, [], [], bg ? backgroundRgba(bg) : undefined), ...extra };
  return { inject, raster };
}
async function openHalfRed(extra) {
  const { inject, raster } = mkInject(extra);
  const { backend } = await WeebPaintBackend.open(await encodePngFromBytes(halfRed(), W, H), inject);
  return { be: backend, raster, inject };
}
const stackOf = async (oraBytes) => txt((await zipUnpack(new Blob([oraBytes])))["stack.xml"]);
const imageTag = (xml) => /<image [^>]*>/.exec(xml)[0];

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · 形状和三个纯函数", () => {
  it("颜色只认 \"#rrggbb\"（大小写都行）；显示而且有颜色才垫", () => {
    assert(isBackgroundColor("#ffffff") && isBackgroundColor("#A0b1C2"));
    for (const bad of ["#fff", "ffffff", "#ffffff80", "white", "", null, undefined, 0xffffff]) assert(!isBackgroundColor(bad), `不认 ${String(bad)}`);
    eq(shownBackgroundColor({ color: "#102030", visible: true }), "#102030");
    eq(shownBackgroundColor({ color: "#102030", visible: false }), null, "眼睛关着 = 不垫");
    eq(shownBackgroundColor({ visible: true }), null, "显示、没有颜色 = 当不显示");
    eq(shownBackgroundColor(NO_BACKGROUND), null);
    eq(shownBackgroundColor(undefined), null);
    eq(JSON.stringify(backgroundRgba("#ff8000")), JSON.stringify([1, 128 / 255, 0, 1]));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · stack.xml 读写（<image> 上的两个属性）", () => {
  const doc = (background) => ({ width: 4, height: 4, layers: [], ...(background ? { background } : {}) });
  const XML = (attrs) => `<image w="4" h="4" xmlns:weebpaint="urn:w"${attrs}><stack name="root"/></image>`;

  it("有：两个都明写，读回来一样；再写一遍一个字不变", () => {
    const bg = { color: "#12abEF", visible: true };
    const xml = buildStackXml(doc(bg), "t");
    assert(imageTag(xml).includes(` weebpaint:background-color="#12abEF" weebpaint:background-visibility="visible"`), imageTag(xml));
    const p = parseStackXml(xml);
    eq(JSON.stringify(p.background), JSON.stringify(bg), "颜色的大小写照写的人，不改");
    eq(buildStackXml({ ...doc(p.background), stackXmlCarried: p.stackXmlCarried }, "t"), xml);
    assert(!JSON.stringify(p.stackXmlCarried).includes("background"), "这两个属性是这一版认识的，不进袋子");
  });

  it("没有：两个属性都没有 = 不显示、没有颜色（不猜、不补白）", () => {
    const p = parseStackXml(XML(""));
    eq(JSON.stringify(p.background), JSON.stringify({ visible: false }));
    eq(shownBackgroundColor(p.background), null);
  });

  it("写：调用方没给背景 = 两个都不写；给了不显示、没有颜色 = 只明写 visibility=\"hidden\"", () => {
    assert(!buildStackXml(doc(null), "t").includes("background"), "没给 = 不写");
    const tag = imageTag(buildStackXml(doc(NO_BACKGROUND), "t"));
    assert(tag.includes(` weebpaint:background-visibility="hidden"`) && !tag.includes("background-color"), tag);
    const hiddenBlue = imageTag(buildStackXml(doc({ color: "#0000ff", visible: false }), "t"));
    assert(hiddenBlue.includes(`weebpaint:background-color="#0000ff" weebpaint:background-visibility="hidden"`), "眼睛关着颜色照写");
  });

  it("只有一个：只有颜色 = 不显示；只有 visibility=\"visible\" = 显示但没有颜色（合成时当不显示）", () => {
    const onlyColor = parseStackXml(XML(` weebpaint:background-color="#336699"`)).background;
    eq(JSON.stringify(onlyColor), JSON.stringify({ color: "#336699", visible: false }));
    const onlyVis = parseStackXml(XML(` weebpaint:background-visibility="visible"`)).background;
    eq(JSON.stringify(onlyVis), JSON.stringify({ visible: true }));
    eq(shownBackgroundColor(onlyVis), null);
    // 存的时候 visibility 明写；没有的颜色不写
    const t1 = imageTag(buildStackXml(doc(onlyColor), "t")), t2 = imageTag(buildStackXml(doc(onlyVis), "t"));
    assert(t1.includes(`background-color="#336699"`) && t1.includes(`background-visibility="hidden"`), t1);
    assert(!t2.includes("background-color") && t2.includes(`background-visibility="visible"`), t2);
  });

  it("这一版读不了的值：原文收着、原样写回，合成时当没有颜色 / 不显示", () => {
    const p = parseStackXml(XML(` weebpaint:background-color="rgb(1 2 3)" weebpaint:background-visibility="dimmed"`));
    eq(JSON.stringify(p.background), JSON.stringify({ visible: false, unreadColor: "rgb(1 2 3)", unreadVisibility: "dimmed" }));
    eq(shownBackgroundColor(p.background), null);
    const tag = imageTag(buildStackXml(doc(p.background), "t"));
    assert(tag.includes(`weebpaint:background-color="rgb(1 2 3)" weebpaint:background-visibility="dimmed"`), tag);
    // 读得了的那一个照读：颜色读不了、visibility 读得了
    const q = parseStackXml(XML(` weebpaint:background-color="#12" weebpaint:background-visibility="visible"`)).background;
    eq(JSON.stringify(q), JSON.stringify({ visible: true, unreadColor: "#12" }));
    eq(shownBackgroundColor(q), null, "显示着、颜色读不了 = 没有颜色可垫");
  });

  it("改名前的前缀写的同名属性这一版不读：进 <image> 的袋子带着", () => {
    const p = parseStackXml(`<image w="4" h="4" xmlns:webpaint="urn:old" webpaint:background-color="#ff0000"><stack name="root"/></image>`);
    eq(JSON.stringify(p.background), JSON.stringify({ visible: false }));
    assert(p.stackXmlCarried.image.attrs.some(([k, v]) => k === "webpaint:background-color" && v === "#ff0000"));
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · 无头后端：数据、两个操作、撤销", () => {
  it("新建的画（blank、从一张图新建）= 背景显示、白色；干净、栈空", async () => {
    const be = WeebPaintBackend.blank({ width: 16, height: 16 }, mkInject().inject);
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#ffffff", visible: true }));
    eq(JSON.stringify(be.background()), JSON.stringify(NEW_PAINTING_BACKGROUND));
    eq(be.isDirty(), false); eq(be.canUndo(), false);
    be.dispose();
    const { be: be2 } = await openHalfRed();
    eq(JSON.stringify(be2.background()), JSON.stringify(NEW_PAINTING_BACKGROUND));
    be2.dispose();
  });

  it("改颜色、开关眼睛各一步撤销；没变不占步；不是 \"#rrggbb\" 被拒", () => {
    const be = WeebPaintBackend.blank({ width: 16, height: 16 }, mkInject().inject);
    eq(be.backgroundSetColor("#ffffff").msg, "unchanged"); eq(be.backgroundSetVisible(true).msg, "unchanged");
    eq(be.canUndo(), false, "没变 = 不占撤销的步"); eq(be.isDirty(), false);
    eq(be.backgroundSetColor("blue").msg, "bad-color"); eq(be.backgroundSetColor("#12345").msg, "bad-color");
    eq(be.canUndo(), false);

    assert(be.backgroundSetColor("#3366cc").ok);
    eq(be.background().color, "#3366cc"); eq(be.isDirty(), true);
    assert(be.backgroundSetVisible(false).ok);
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#3366cc", visible: false }));
    assert(be.undo(), "第一次撤销 = 眼睛回来");
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#3366cc", visible: true }));
    assert(be.undo(), "第二次撤销 = 颜色回来");
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#ffffff", visible: true }));
    eq(be.canUndo(), false, "正好两步"); eq(be.isDirty(), false, "撤销回存档点 = 干净");
    assert(be.redo() && be.redo());
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#3366cc", visible: false }));
    be.dispose();
  });

  it("两个操作各自的标签：backgroundColor、backgroundVisible（写门照标签问；被拒 = 没改）", () => {
    const asked = [];
    let refuse = null;
    const be = WeebPaintBackend.blank({ width: 16, height: 16 }, mkInject({ hooks: { writeGate: (label) => { asked.push(label); return label === refuse ? "locked" : null; } } }).inject);
    asked.length = 0;
    assert(be.backgroundSetColor("#010203").ok); assert(be.backgroundSetVisible(false).ok);
    eq(JSON.stringify(asked), JSON.stringify(["backgroundColor", "backgroundVisible"]));
    refuse = "backgroundColor";
    let refused = null;
    try { be.backgroundSetColor("#040506"); } catch (e) { refused = e; }
    assert(refused && refused.name === "WriteRefusedError", "写门拒了改颜色：抛 WriteRefusedError（和别的被拒的操作一样，壳把它翻成锁闪一下）");
    eq(be.background().color, "#010203");
    assert(be.backgroundSetVisible(true).ok, "同一时候眼睛的标签没被拒");
    be.dispose();
  });

  it("图层的操作不碰背景；背景的操作不碰图层", () => {
    const be = WeebPaintBackend.blank({ width: 16, height: 16 }, mkInject().inject);
    assert(be.backgroundSetColor("#aabbcc").ok);
    const before = JSON.stringify(be.layerTree());
    const id = be.layerAdd("x").id; be.layerSetProp(id, "opacity", 0.5); be.layerRemove(id);
    eq(JSON.stringify(be.background()), JSON.stringify({ color: "#aabbcc", visible: true }));
    assert(be.undo() && be.undo() && be.undo());
    eq(JSON.stringify(be.layerTree()), before);
    eq(be.background().color, "#aabbcc", "撤销图层的三步，背景没动");
    be.dispose();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · 合成（软件显卡那一份）", () => {
  it("一层半透明的红 + 背景白色显示 = 不透明的粉；关掉眼睛 = 和不垫背景的合成逐字节一样", async () => {
    const { be, raster } = await openHalfRed();
    const shown = await decodePngToBytes(await be.exportImage("png"));
    eq(shown.w, W); eq(shown.h, H);
    for (let i = 0; i < W * H; i++) {
      const [r, g, b, a] = shown.data.subarray(i * 4, i * 4 + 4);
      assert(a === 255 && r === 255 && near(g, 127) && near(b, 127), `像素 ${i} = (${r}, ${g}, ${b}, ${a})，应当是不透明的粉 (255, 127, 127, 255)`);
    }
    assert(be.backgroundSetVisible(false).ok);
    const hidden = await decodePngToBytes(await be.exportImage("png"));
    const asBefore = raster.compositeToBytes(be.view.layers, W, H);   // 以前的合成：不垫任何东西
    assert(same(hidden.data, asBefore.data), "眼睛关着 = 和以前逐字节一样");
    assert(same(hidden.data, halfRed()), "也就是那一层自己的像素");
    be.dispose();
  });

  it("背景色照着混合模式算：正片叠底的图层垫在蓝色上", async () => {
    const { be } = await openHalfRed();
    be.layerSetProp(be.docInfo().activeId, "mode", "multiply");
    assert(be.backgroundSetColor("#0000ff").ok);
    const px = (await decodePngToBytes(await be.exportImage("png"))).data;
    // 红 × 蓝 = 黑，按 alpha 128 / 255 和蓝色混：(0, 0, ≈127, 255)
    assert(px[3] === 255 && near(px[0], 0) && near(px[1], 0) && near(px[2], 127), `(${px[0]}, ${px[1]}, ${px[2]}, ${px[3]})`);
    be.dispose();
  });

  it("向下合并不带背景：合出来的图层还是半透明的", async () => {
    const { be: b2 } = await openHalfRed();
    const t2 = b2.layerAdd("top").id;
    assert(b2.history.withPoint("test:put", {}, () => b2.wp2.layerTiles.replaceLayer(t2, new Uint8ClampedArray([0, 255, 0, 255]), { x: 0, y: 0, w: 1, h: 1 })).ok);
    assert(b2.layerMergeDown(t2).ok, "向下合并");
    const id = b2.docInfo().activeId;
    const got = b2.wp2.layerTiles.getRegion(id, 0, 0, W, H);
    eq(got[3], 255, "左上角是上面那层的不透明绿");
    eq(got[7], 128, "别处还是半透明的红：背景（白色、显示着）没有被合进图层");
    eq(got[4], 255); eq(got[5], 0);
    b2.dispose();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · ORA：存了再开还在；合成图和缩略图带不带背景色", () => {
  it("显示、蓝色：stack.xml 两个属性都在；mergedimage.png 和缩略图不透明、垫着蓝；开回来背景一样、再存逐字节一样", async () => {
    const { be, inject } = await openHalfRed();
    assert(be.backgroundSetColor("#0000ff").ok);
    const ora1 = await be.encodeOra();
    assert(imageTag(await stackOf(ora1)).includes(`weebpaint:background-color="#0000ff" weebpaint:background-visibility="visible"`));
    const files = await zipUnpack(new Blob([ora1]));
    for (const name of ["mergedimage.png", "Thumbnails/thumbnail.png"]) {
      const img = await decodePngToBytes(files[name]);
      for (let i = 0; i < img.w * img.h; i++) {
        const [r, g, b, a] = img.data.subarray(i * 4, i * 4 + 4);
        assert(a === 255 && near(r, 128) && g === 0 && near(b, 127), `${name} 像素 ${i} = (${r}, ${g}, ${b}, ${a})，应当是 (128, 0, 127, 255)`);
      }
    }
    const { backend: be2 } = await WeebPaintBackend.open(ora1, mkInject().inject);
    eq(JSON.stringify(be2.background()), JSON.stringify({ color: "#0000ff", visible: true }));
    eq(be2.isDirty(), false); eq(be2.canUndo(), false);
    assert(same(await be2.encodeOra(), ora1), "存 → 开 → 存逐字节一样");
    assert(same(await be2.exportImage("png"), await be.exportImage("png")), "两代的导出图逐字节一样");
    be.dispose(); be2.dispose();
    void inject;
  });

  it("眼睛关着：颜色照存；mergedimage.png 保留 alpha（和以前一样）；开回来还是关着、颜色还在", async () => {
    const { be } = await openHalfRed();
    assert(be.backgroundSetColor("#00ff00").ok); assert(be.backgroundSetVisible(false).ok);
    const ora = await be.encodeOra();
    assert(imageTag(await stackOf(ora)).includes(`weebpaint:background-color="#00ff00" weebpaint:background-visibility="hidden"`));
    const merged = await decodePngToBytes((await zipUnpack(new Blob([ora])))["mergedimage.png"]);
    assert(same(merged.data, halfRed()), "合成图 = 那一层自己的像素，alpha 128");
    const { backend: be2 } = await WeebPaintBackend.open(ora, mkInject().inject);
    eq(JSON.stringify(be2.background()), JSON.stringify({ color: "#00ff00", visible: false }));
    be.dispose(); be2.dispose();
  });

  it("文件里没有背景的画（老画、别的程序存过的画）：读出来不显示、没有颜色；导出图保留 alpha；存出来明写 hidden、不写颜色", async () => {
    const data = { width: W, height: H, activeId: 1, nodes: [{ id: 1, name: "a", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: { rect: { x: 0, y: 0, w: W, h: H }, bytes: halfRed() } }] };
    const old = new Uint8Array(await (await encodeDocToOra(paintingDataToEncodeDoc(data), { whenNoMergedImage: "write-transparent-placeholder", wroteWith: "old" })).arrayBuffer());
    assert(!(await stackOf(old)).includes("background"), "夹具：stack.xml 里没有背景的两个属性");
    const dec = await decodeOraToPainting(new Blob([old]));
    eq(JSON.stringify(dec.data.background), JSON.stringify({ visible: false }));
    eq(JSON.stringify(dec._unreadBackground), "{}");
    const { backend: be } = await WeebPaintBackend.open(old, mkInject().inject);
    eq(JSON.stringify(be.background()), JSON.stringify({ visible: false }));
    assert(same((await decodePngToBytes(await be.exportImage("png"))).data, halfRed()), "导出图和以前一样：半透明的红");
    const tag = imageTag(await stackOf(await be.encodeOra()));
    assert(tag.includes(`weebpaint:background-visibility="hidden"`) && !tag.includes("background-color"), tag);
    // 第一次打开眼睛、还没有颜色：显示但没有颜色可垫 = 导出图还是保留 alpha（给颜色是界面的事，第 6 刀）
    assert(be.backgroundSetVisible(true).ok);
    assert(same((await decodePngToBytes(await be.exportImage("png"))).data, halfRed()));
    be.dispose();
  });

  it("这一版读不了的值：存了再开原文还在；人改了颜色 / 动了眼睛之后写新的", async () => {
    const { be } = await openHalfRed();
    const files = await zipUnpack(new Blob([await be.encodeOra()]));
    const { zipPack } = await import("../src/backend/zip.ts");
    const xml = txt(files["stack.xml"]).replace(`weebpaint:background-color="#ffffff" weebpaint:background-visibility="visible"`, `weebpaint:background-color="oklch(0.7 0.1 20)" weebpaint:background-visibility="print-only"`);
    assert(xml.includes("oklch"), "夹具：换成了这一版读不了的两个值");
    const future = new Uint8Array(await (await zipPack(Object.entries(files).map(([path, d]) => ({ path, data: path === "stack.xml" ? xml : d })))).arrayBuffer());
    const dec = await decodeOraToPainting(new Blob([future]));
    eq(JSON.stringify(dec._unreadBackground), JSON.stringify({ color: "oklch(0.7 0.1 20)", visibility: "print-only" }));
    const { backend: b2 } = await WeebPaintBackend.open(future, mkInject().inject);
    eq(JSON.stringify(b2.background()), JSON.stringify({ visible: false, unreadColor: "oklch(0.7 0.1 20)", unreadVisibility: "print-only" }));
    assert(same((await decodePngToBytes(await b2.exportImage("png"))).data, halfRed()), "合成时当不显示");
    assert(imageTag(await stackOf(await b2.encodeOra())).includes(`weebpaint:background-color="oklch(0.7 0.1 20)" weebpaint:background-visibility="print-only"`), "原文原样写回");
    assert(b2.backgroundSetColor("#112233").ok);
    eq(JSON.stringify(b2.background()), JSON.stringify({ color: "#112233", visible: false, unreadVisibility: "print-only" }), "改了颜色：颜色的原文没了，visibility 的原文还在");
    assert(b2.backgroundSetVisible(true).ok);
    eq(JSON.stringify(b2.background()), JSON.stringify({ color: "#112233", visible: true }));
    assert(b2.undo() && b2.undo());
    eq(JSON.stringify(b2.background()), JSON.stringify({ visible: false, unreadColor: "oklch(0.7 0.1 20)", unreadVisibility: "print-only" }), "撤销两步：原文回来");
    be.dispose(); b2.dispose();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · 画板（GLBoard）：只合成不上屏的那张图、吸管", () => {
  const leafNode = () => { const p = new LayerPixels(W, H); p.putRegion(0, 0, W, H, halfRed()); return { isGroup: false, id: 1, opacity: 1, mode: "source-over", clippingMask: false, visible: true, pixels: p }; };
  const theLeaf = leafNode();   // 一张图层用到底，最后清掉（图块的句柄要还）
  const read = (port, f) => port.readPixels(f, 0, 0, W, H);

  it("画自己的背景显示着 = 垫它，宿主传的底不起作用；不显示 = 轮到宿主传的底；都没有 = 保留 alpha", () => {
    const port = new SoftGl2Port(), board = new GLBoard(port, 64);
    const doc = (background) => ({ layers: [theLeaf], width: W, height: H, ...(background ? { background } : {}) });
    const blue = read(port, board.composite(doc({ color: "#0000ff", visible: true }), "#ffffff"));
    assert(blue[3] === 255 && near(blue[0], 128) && blue[1] === 0 && near(blue[2], 127), `垫的是画自己的蓝 (${blue[0]}, ${blue[1]}, ${blue[2]}, ${blue[3]})`);
    const hostWhite = read(port, board.composite(doc({ color: "#0000ff", visible: false }), "#ffffff"));
    assert(hostWhite[3] === 255 && hostWhite[0] === 255 && near(hostWhite[1], 127) && near(hostWhite[2], 127), `眼睛关着 = 宿主传的白 (${hostWhite[0]}, ${hostWhite[1]}, ${hostWhite[2]}, ${hostWhite[3]})`);
    const none = read(port, board.composite(doc(null), null));
    assert(none[3] === 128, `都没有 = 保留 alpha（预乘读回 alpha ${none[3]}）`);
    const same1 = read(port, board.composite(doc({ color: "#0000ff", visible: false }), null));
    assert(same(none, same1), "眼睛关着、宿主也没传底 = 和没有背景逐字节一样");
    // 吸管
    const pick = board.pickColor(doc({ color: "#0000ff", visible: true }), "#ffffff", 1, 1);
    assert(pick[3] === 255 && near(pick[0], 128) && near(pick[2], 127), "背景显示着 = 吸到垫着背景色的颜色");
    const pick2 = board.pickColor(doc({ color: "#0000ff", visible: false }), "#ffffff", 1, 1);
    assert(pick2[0] === 255 && near(pick2[1], 127), "不显示 = 照以前（宿主传的底）");
    // 字节合成面：给了颜色才垫
    const bytes = board.compositeToBytes(doc(null).layers, W, H, [], [], "#0000ff");
    assert(bytes.data[3] === 255 && near(bytes.data[2], 127));
    assert(same(board.compositeToBytes(doc(null).layers, W, H).data, halfRed()), "不给 = 和以前逐字节一样");
    board.dispose();
    theLeaf.pixels.clear();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("背景 · PSD 导出", () => {
  const withSoftCompositor = async (raster, fn) => {
    const prev = getDocCompositorBytes();
    setDocCompositorBytes((n, w, h, bg) => raster.compositeToBytes(n, w, h, [], [], bg ? backgroundRgba(bg) : undefined));
    try { return await fn(); } finally { setDocCompositorBytes(prev); }
  };
  // 图层数：文件头 26 字节 + 颜色模式数据长度 4 + 图像资源长度 4 + 图层和蒙版信息长度 4 + 图层信息长度 4 = 第 42 字节起的 int16
  const layerCount = (psd) => new DataView(psd.buffer, psd.byteOffset).getInt16(42);
  const psdOf = async (be) => new Uint8Array(await (await encodeDocToPsd(be.view)).arrayBuffer());

  it("背景显示着 = 最底下多一张填满背景色的图层「Background」；关着 = 不多", async () => {
    const { be, raster } = await openHalfRed();
    await withSoftCompositor(raster, async () => {
      const shown = await psdOf(be);
      eq(layerCount(shown), 2, "一层 + 背景那一张");
      const ascii = String.fromCharCode(...shown);
      const iBg = ascii.indexOf("\x0aBackground"), iL = ascii.indexOf("\x07Layer 1");
      assert(iBg > 0 && iL > iBg, "Background 的记录在前面 = 在最底下");
      assert(be.backgroundSetVisible(false).ok);
      const hidden = await psdOf(be);
      eq(layerCount(hidden), 1);
      assert(!String.fromCharCode(...hidden).includes("Background"));
    });
    be.dispose();
  });
});
