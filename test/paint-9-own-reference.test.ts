// test/paint-9-own-reference.test.ts —— 绘制工单第 9 刀的验收：归属的引用 { "own": GUID }。
// created 2026-12-10 by Claude Fable 5.2。开发时用的测试；对照都是算出来的（和从头查比、和撤销之前比、和笨办法数的比）。
//   · 规矩 one-owner：第二个归属的引用指着同一样东西 = 那一条命令被拒、文档不变；普通的引用不限；每一步之后「落定时查的」和「从头查的」一样。
//   · 底层的抄一样去抄带着归属的引用的东西 = 被规矩拒；抄一组没带全 = 不做、说缺哪几样；带全 = 新的一份归属新的一份，字节各是各的。
//   · 做成唯一：不给归属的那几样的新 GUID = 不做；照部件引擎的 makeUniqueCall 拼的调用 = 成，在新的那张图上写字节，原来那张不变；撤销回到之前。
//   · 依赖图：ownedBy、ownClosure 和笨办法数的一样；归属的引用保活（孤儿里没有它指着的东西）；改指之后写法不变。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { eachRefIn, isOwn, isRef, orphans } from "../src/document-model/dependency/index.ts";
import { RangedBytes, RawBytes } from "../src/document-model/undo/index.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { makeUniqueCall } from "../src/systems/parts/index.ts";
import { PAINT_REGISTRATION, readImageMapping } from "../src/systems/paint/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";

const ROOT = gid(1) as Guid, DEF = gid(2) as Guid, IMAGE = gid(3) as Guid, OTHER = gid(4) as Guid, SCENE = gid(5) as Guid;
const P1 = gid(11), P2 = gid(12);
const BYTES = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
const mapping = (image: unknown) => ({ items: { color: { image, uv: "UVMap" } } });
const setProp = (guid: Guid, name: string, value: unknown) => ({ name: "document.asset.set_property_values", args: { asset: guid, at: [], ids: [name], values: [value] } });
const J = (v: unknown) => JSON.stringify(v);

/** 根摆着同一个定义两份；定义的 image_mapping 归属一张带着字节的图；另有一个没人摆的定义 OTHER。 */
function scene(): { d: Document; api: APIRegistry } {
  const d = productDocument(), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "document.asset.add", args: { asset: DEF, type: "definitions", properties: { name: { value: "def" }, geometry_type: { value: "empty" } } } },
    { name: "document.asset.add", args: { asset: OTHER, type: "definitions", properties: { name: { value: "other" }, geometry_type: { value: "empty" } } } },
    { name: "document.asset.add", args: { asset: IMAGE, type: "images", properties: { name: { value: "color" } } } },
    { name: "document.asset.set_blob", args: { asset: IMAGE, format: "bin", bytes: BYTES } },
    { name: "document.part.add", args: { owner: ROOT, entry: { guid: P1, asset: DEF } } },
    { name: "document.part.add", args: { owner: ROOT, entry: { guid: P2, asset: DEF } } },
    setProp(DEF, "image_mapping", mapping({ own: IMAGE })),
  ] as never);
  return { d, api };
}
/** 笨办法：把每样东西的 JSON 翻一遍，数归属的引用。 */
function ownersByScan(d: Document): Map<Guid, Guid[]> {
  const m = new Map<Guid, Guid[]>();
  for (const g of [...d.reader.guids()].sort()) eachRefIn(d.reader.find(g, []) as AssetDoc | undefined, (t, owned) => { if (owned) m.set(t, [...(m.get(t) ?? []), g]); });
  return m;
}
function sameAsScan(d: Document, what: string): void {
  const scan = ownersByScan(d);
  for (const g of d.reader.guids()) {
    const want = new Map<Guid, number>();
    for (const o of scan.get(g) ?? []) want.set(o, (want.get(o) ?? 0) + 1);
    eq(J(d.dependency.ownedBy(g).map((x) => [x.guid, x.count])), J([...want].sort((a, b) => (a[0] < b[0] ? -1 : 1))), `${what}：ownedBy(${g}) 和笨办法数的一样`);
  }
  eq(J(d.checkRules()), "[]", `${what}：规矩从头查没有问题`);
}
const bytesOf = (d: Document, g: Guid): number[] => { const b = d.reader.blob(g); return b instanceof RangedBytes ? [...b.read(0, b.length)] : b instanceof RawBytes ? [...b.bytes] : []; };
/** 整份文档的样子（头里的戳不算：撤销不把戳拨回去）。 */
const state = (d: Document) => J([...d.reader.guids()].sort().map((g) => { const { _etag, _timestamp, ...rest } = d.reader.find(g, []) as Record<string, unknown>; void _etag; void _timestamp; return [g, rest, bytesOf(d, g)]; }));
/** 最后一下手势里说的话（没做的那一条说的那一句在里面）。 */
const said = (api: APIRegistry): string => api.lastComments().map((c) => JSON.stringify(c)).join(" ");
function refused(f: () => unknown): string { try { f(); } catch (e) { return String((e as Error).message ?? e); } return ""; }

describe("绘制工单第 9 刀：归属的引用", () => {
  it("写法：恰好一个键 own；和 ref 是两种；读 image_mapping 只认 own", () => {
    assert(isOwn({ own: "x" }) && !isRef({ own: "x" }) && isRef({ ref: "x" }) && !isOwn({ ref: "x" }), "两种写法各认各的");
    assert(!isOwn({ own: "x", more: 1 }) && !isOwn({ own: 3 }) && !isOwn({ own: "x", ref: "x" }), "多一个键、值不是字符串 = 不是");
    eq(J(readImageMapping(mapping({ own: "g" }))), J([{ name: "color", uv: "UVMap", image: "g" }]), "own 读得出");
    eq(J(readImageMapping(mapping({ ref: "g" }))), "[]", "ref 写的那一行读不懂、不交");
  });

  it("规矩 one-owner：第二个归属的引用被拒、文档不变；普通的引用不限；归属的引用保活", () => {
    const { d, api } = scene();
    sameAsScan(d, "开头");
    eq(J(d.dependency.ownClosure(DEF)), J([IMAGE]), "定义归属的全部 = 那张图");
    eq(J(orphans(d.reader, [SCENE])), J([OTHER]), "图被归属的引用指着，不是孤儿");
    const before = J([...d.reader.guids()].sort().map((g) => d.reader.find(g, [])));
    const why = refused(() => api.runGesture([setProp(OTHER, "image_mapping", mapping({ own: IMAGE }))] as never));
    assert(/one-owner/.test(why), `第二个定义归属同一张图 = 被规矩拒（${why}）`);
    eq(J([...d.reader.guids()].sort().map((g) => d.reader.find(g, []))), before, "被拒之后文档不变");
    assert(/one-owner/.test(refused(() => api.runGesture([setProp(DEF, "more", { a: { own: IMAGE } })] as never))), "同一样东西里写第二个也算");
    api.runGesture([setProp(OTHER, "uses", { value: { ref: IMAGE } })] as never);
    sameAsScan(d, "另一个定义用普通的引用指着图");
    // 改归属：先从一边拿掉，再写到另一边
    api.runGesture([{ name: "document.asset.delete_property_values", args: { asset: DEF, at: [], ids: ["image_mapping"] } }, setProp(OTHER, "image_mapping", mapping({ own: IMAGE }))] as never);
    eq(J(d.dependency.ownedBy(IMAGE).map((x) => x.guid)), J([OTHER]), "归属换到了另一个定义");
    sameAsScan(d, "改归属之后");
    d.undo();
    eq(J(d.dependency.ownedBy(IMAGE).map((x) => x.guid)), J([DEF]), "撤销回来");
    // 改指：写法不变
    const I2 = gid(6) as Guid;
    api.runGesture([{ name: "document.asset.add", args: { asset: I2, type: "images" } }, { name: "document.asset.remap_users", args: { map: { [IMAGE]: I2 }, within: [DEF] } }] as never);
    eq(J(readImageMapping((d.reader.find(DEF, []) as Record<string, unknown>).image_mapping)), J([{ name: "color", uv: "UVMap", image: I2 }]), "改指之后还是归属的引用");
    sameAsScan(d, "改指之后");
  });

  it("抄：底层的抄一样被规矩拒；抄一组没带全 = 说缺哪几样；带全 = 新的归属新的", () => {
    const { d, api } = scene(), D2 = gid(7) as Guid, I2 = gid(8) as Guid;
    assert(/one-owner/.test(refused(() => api.runGesture([{ name: "document.asset.copy", args: { from: DEF, new_asset: D2 } }] as never))), "底层的抄一样：抄出来图有两个主人 = 拒");
    assert(!d.reader.has(D2), "什么都没抄");
    api.runGesture([{ name: "document.asset.shallow_copy", args: { pairs: [[DEF, D2]] } }] as never);
    const why = said(api);
    assert(/ownedNotCopied/.test(why) && why.includes(IMAGE), `抄一组没带上图 = 不做、说缺哪一样（${why}）`);
    assert(!d.reader.has(D2), "什么都没抄");
    api.runGesture([{ name: "document.asset.copy", args: { from: IMAGE, new_asset: gid(9) } }] as never);   // 单抄一张图不碍事：抄出来的没有主人
    api.runGesture([{ name: "document.asset.shallow_copy", args: { pairs: [[DEF, D2], [IMAGE, I2]] } }] as never);
    eq(J(readImageMapping((d.reader.find(D2, []) as Record<string, unknown>).image_mapping)), J([{ name: "color", uv: "UVMap", image: I2 }]), "新的定义归属新的图");
    eq(J(readImageMapping((d.reader.find(DEF, []) as Record<string, unknown>).image_mapping)), J([{ name: "color", uv: "UVMap", image: IMAGE }]), "原来的不动");
    eq(J(bytesOf(d, I2)), J([...BYTES]), "字节跟着抄了");
    sameAsScan(d, "抄一组之后");
  });

  it("做成唯一：不给归属的新 GUID = 不做；照 makeUniqueCall 拼的 = 成，新图上写字节原图不变，撤销回到之前", () => {
    const { d, api } = scene(), D2 = gid(7) as Guid;
    api.runGesture([{ name: "part.make_unique", args: { owner: ROOT, parts: [P2], new_asset: D2 } }] as never);
    const why = said(api);
    assert(/ownedNotCopied/.test(why) && why.includes(IMAGE), `不给 = 不做、说缺哪一样（${why}）`);
    assert(!d.reader.has(D2), "什么都没做");
    const before = state(d);
    let n = 0x900;
    const call = makeUniqueCall(d.dependency, ROOT, [P2], DEF, () => gid(++n) as Guid);
    eq(Object.keys(call.args.owned ?? {}).join(), IMAGE, "要给新 GUID 的 = 那张图");
    api.runGesture([call] as never);
    const newDef = call.args.new_asset, newImage = call.args.owned![IMAGE];
    eq(J(readImageMapping((d.reader.find(newDef, []) as Record<string, unknown>).image_mapping)), J([{ name: "color", uv: "UVMap", image: newImage }]), "新的定义归属新的图");
    eq(J(d.dependency.ownedBy(IMAGE).map((x) => x.guid)), J([DEF]), "原来的图还是原来的定义的");
    api.runGesture([{ name: "document.asset.set_blob_range", args: { asset: newImage, offset: 0, bytes: [99, 98] } }] as never);
    eq(J(bytesOf(d, IMAGE)), J([...BYTES]), "在新的图上写，原来的图一个字节不变");
    eq(J(bytesOf(d, newImage).slice(0, 3)), J([99, 98, 3]), "新的图变了");
    sameAsScan(d, "做成唯一之后");
    d.undo(); d.undo();
    eq(state(d), before, "撤销两步 = 回到做成唯一之前");
    // 没有归属的东西的定义：照旧只给一个 GUID
    const plain = makeUniqueCall(d.dependency, ROOT, [P1], OTHER, () => gid(++n) as Guid);
    eq(plain.args.owned, undefined, "没画过的定义不用给");
  });
});
