// test/paint-10-uv-layout-property.test.ts —— 绘制工单第 10 刀的验收：定义上的 property（一个 UV map 一个条目），UV 系统照它办、给了的记进去。
// 2026-12-12（第 15 刀）：property uv_layout → uv_policy（条目 = unwrap.method、unwrap.texel_density、pack.margin），uv.layout → uv.unwrap_pack；条目新建时 pack.margin 明写成 1。
// created 2026-12-10 by Claude Fable 5.2。开发时用的测试；对照都是算出来的：
//   · 给了方法和密度 = 条目里就是给的；撤销一步 = property 和这一列都回到之前。
//   · 之后不给 = 照条目里记着的（新面摊平不拉伸的比例 = 记着的密度）。
//   · 没有条目、manual、读不懂、不认识的方法、没有密度 = 一格不写（这一列和 property 逐字一样），说一句。
//   · 存了再开：条目一字不差。
import type { Json } from "../src/document-model/undo/index.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { STANDARD_REGISTRATIONS } from "../src/document-model/document/standard.ts";
import { APIRegistry } from "../src/systems/api/registry.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { DEFAULT_PACK_MARGIN, UV_POLICY, AUTO_UV_REGISTRATION } from "../src/systems/auto-uv/index.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { savedFiles, inspectDocument } from "./document-file-kit.ts";

const ROOT = gid(1), COL = "UVMap";
const UV_SPEC = { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] };

/** 根 = 一个 1 米见方的方块，角上一列 UVMap（加出来就是 NaN：没有位置）。 */
function scene(): { d: Document; api: APIRegistry } {
  const d = productDocument(), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: UV_SPEC } },
  ]);
  return { d, api };
}
const layout = (api: APIRegistry, more: Record<string, unknown> = {}): number[] => {
  const out = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, ...more } }]) as [{ placed: number[] } | undefined];
  return out[0]?.placed ?? [];
};
const said = (api: APIRegistry): string => api.lastComments().map((c) => c.code).join(" ");
const column = (d: Document): string => { const t = d.reader.table(ROOT, "corner")!, c = t.column(COL); return JSON.stringify(Array.from({ length: 2 * t.end }, (_, i) => (c[i] !== c[i] ? null : c[i]))); };
const property = (d: Document, g: Guid = ROOT): string => JSON.stringify((d.reader.find(g, []) as Record<string, unknown>)[UV_POLICY] ?? null);
const entry = (d: Document): unknown => ((d.reader.find(ROOT, []) as Record<string, { items?: Record<string, unknown> }>)[UV_POLICY]?.items ?? {})[COL];
/** 每张活着的面：点的位置（米）、UV，照圈。 */
function facesOf(d: Document): Map<number, { xyz: number[][]; uv: number[][] }> {
  const F = d.reader.table(ROOT, "face")!, C = d.reader.table(ROOT, "corner")!, Pt = d.reader.table(ROOT, "point")!;
  const fc = F.column("corner"), cn = C.column("next"), cp = C.column("point"), pos = Pt.column("position"), uv = C.column(COL), per = 1e6;
  const out = new Map<number, { xyz: number[][]; uv: number[][] }>();
  for (let f = 0; f < F.end; f++) {
    if (!F.alive(f) || fc[f] === -1) continue;
    const cs: number[] = [];
    for (let c0 = fc[f], cur = c0; ; ) { cs.push(cur); cur = cn[cur]; if (cur === c0) break; }
    out.set(f, { xyz: cs.map((c) => [pos[3 * cp[c]] / per, pos[3 * cp[c] + 1] / per, pos[3 * cp[c] + 2] / per]), uv: cs.map((c) => [uv[2 * c], uv[2 * c + 1]]) });
  }
  return out;
}
const placed = (f: { uv: number[][] }): boolean => f.uv.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v));
/** 这张面在画布上的大小 ÷ 在空间里的大小（头两个角之间）。 */
const scaleOf = (f: { xyz: number[][]; uv: number[][] }): number => Math.hypot(f.uv[0][0] - f.uv[1][0], f.uv[0][1] - f.uv[1][1]) / Math.hypot(f.xyz[0][0] - f.xyz[1][0], f.xyz[0][1] - f.xyz[1][1], f.xyz[0][2] - f.xyz[1][2]);
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

describe("绘制工单第 10 刀（第 15 刀改成 uv_policy）：uv_policy", () => {
  it("没有条目 = 没有指派：不给方法不做，说 uvPolicyNotAssigned；只给密度也一样", () => {
    const { d, api } = scene(), col = column(d);
    eq(layout(api).length, 0); eq(said(api), "uvPolicyNotAssigned");
    eq(layout(api, { texel_density: 16 }).length, 0); eq(said(api), "uvPolicyNotAssigned");
    eq(column(d), col); eq(property(d), "null", "property 没被写出来");
  });

  it("给了方法和密度 = 照做、写进条目，同一步；撤销 = 条目和这一列都回去；之后不给 = 照记着的", () => {
    const { d, api } = scene(), col0 = column(d);
    eq(layout(api, { method: "per_face", texel_density: 16 }).length, 6); eq(said(api), "");
    eq(JSON.stringify(entry(d)), JSON.stringify({ unwrap: { method: "per_face", texel_density: 16 }, pack: { margin: DEFAULT_PACK_MARGIN } }));
    assert(api.undo(), "撤得了");
    eq(property(d), "null", "撤销之后条目没有了"); eq(column(d), col0, "这一列回到没有位置");
    assert(api.redo(), "重做得了");
    eq(JSON.stringify(entry(d)), JSON.stringify({ unwrap: { method: "per_face", texel_density: 16 }, pack: { margin: DEFAULT_PACK_MARGIN } }));
    // 长出没有位置的面，不给方法和密度再叫
    api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.25 } }]);
    const grown = [...facesOf(d)].filter(([, f]) => !placed(f)).map(([k]) => k), was = property(d);
    assert(grown.length >= 1, "倒角长出了没有位置的面");
    eq(JSON.stringify(layout(api).sort((a, b) => a - b)), JSON.stringify(grown)); eq(said(api), "");
    for (const k of grown) assert(near(scaleOf(facesOf(d).get(k)!), 16), `新面 ${k} 照记着的密度 16`);
    eq(property(d), was, "没给 = 条目不写");
  });

  it("中途改密度：给了新的 = 记下新的；已经有位置的面不动；之后的面照新的", () => {
    const { d, api } = scene();
    layout(api, { method: "per_face", texel_density: 16 });
    const before = new Map([...facesOf(d)].map(([k, f]) => [k, JSON.stringify(f.uv)]));
    eq(layout(api, { texel_density: 32 }).length, 0, "没有没位置的面：一张不铺"); eq(said(api), "");
    eq(JSON.stringify(entry(d)), JSON.stringify({ unwrap: { method: "per_face", texel_density: 32 }, pack: { margin: DEFAULT_PACK_MARGIN } }), "只给密度 = 只换密度那一格");
    for (const [k, f] of facesOf(d)) eq(JSON.stringify(f.uv), before.get(k), `面 ${k} 一格不差`);
    const [first] = [...facesOf(d).keys()];
    eq(JSON.stringify(layout(api, { faces: Int32Array.from([first]) })), JSON.stringify([first]));
    assert(near(scaleOf(facesOf(d).get(first)!), 32), "点名重铺的面照新的密度");
    for (const [k, f] of facesOf(d)) if (k !== first) eq(JSON.stringify(f.uv), before.get(k), `面 ${k} 一格不差`);
  });

  it("manual：给了 = 记下、一张不铺；之后不给 = 不做，说 uvPolicyManual；再给 per_face 和密度 = 照做、条目换成 per_face", () => {
    const { d, api } = scene(), col = column(d);
    eq(layout(api, { method: "manual" }).length, 0); eq(said(api), "");
    eq(JSON.stringify(entry(d)), JSON.stringify({ unwrap: { method: "manual" }, pack: { margin: DEFAULT_PACK_MARGIN } })); eq(column(d), col);
    eq(layout(api).length, 0); eq(said(api), "uvPolicyManual"); eq(column(d), col);
    eq(layout(api, { faces: Int32Array.from([0]) }).length, 0); eq(said(api), "uvPolicyManual", "点名了面也不做");
    const was = property(d);
    eq(layout(api, { method: "per_face" }).length, 0); eq(said(api), "noDensity", "条目里没有密度，也没给"); eq(property(d), was, "没做成 = 条目不写");
    eq(layout(api, { method: "per_face", texel_density: 8 }).length, 6); eq(said(api), "");
    eq(JSON.stringify(entry(d)), JSON.stringify({ unwrap: { method: "per_face", texel_density: 8 }, pack: { margin: DEFAULT_PACK_MARGIN } }));
  });

  it("读不懂的条目、不认识的方法：一格不写、说一句、条目原样；不认识的键留在原处", () => {
    const { d, api } = scene(), col = column(d);
    const put = (value: Json): void => { api.runGesture([{ name: "document.asset.set_property_values", args: { asset: ROOT, at: [], ids: [UV_POLICY], values: [value] } }]); };
    for (const [value, code] of [
      [{ items: { [COL]: { unwrap: { method: "spiral", texel_density: 16 }, pack: { margin: 1 } } } }, "uvPolicyMethodNotKnown"],
      [{ items: { [COL]: { unwrap: { method: 3 } } } }, "uvPolicyUnreadable"],
      [{ items: { [COL]: { unwrap: { method: "per_face", texel_density: -1 }, pack: { margin: 1 } } } }, "uvPolicyUnreadable"],
      [{ items: { [COL]: { unwrap: { method: "per_face", texel_density: 16 }, pack: { margin: 0.5 } } } }, "uvPolicyUnreadable"],
      [{ items: { [COL]: { unwrap: "per_face" } } }, "uvPolicyUnreadable"],
      [{ items: { [COL]: "per_face" } }, "uvPolicyUnreadable"],
      [{ items: [] }, "uvPolicyUnreadable"],
      [{ items: { [COL]: { unwrap: { texel_density: 16 } } } }, "uvPolicyNotAssigned"],
      [{ items: { [COL]: { unwrap: { method: "per_face", texel_density: 16 } } } }, "noMargin"],
    ] as const) {
      put(value);
      const was = property(d);
      eq(layout(api).length, 0); eq(said(api), code, JSON.stringify(value)); eq(column(d), col); eq(property(d), was, `${code}: 条目原样`);
    }
    // 读不懂的条目，给了方法和密度也不写（不替人修）
    put({ items: { [COL]: "per_face" } });
    eq(layout(api, { method: "per_face", texel_density: 16 }).length, 0); eq(said(api), "uvPolicyUnreadable"); eq(column(d), col);
    // 不认识的方法，给了方法 = 照给的，那个词被换掉；别的列的条目、不认识的键不动
    put({ items: { [COL]: { unwrap: { method: "spiral", texel_density: 16, plugin_note: "keep me" }, pack: { margin: 2, x: 0 }, extra: 1 }, Other: { unwrap: { method: "manual" }, x: 1 } } });
    eq(layout(api, { method: "per_face" }).length, 6); eq(said(api), "");
    eq(property(d), JSON.stringify({ items: { [COL]: { unwrap: { method: "per_face", texel_density: 16, plugin_note: "keep me" }, pack: { margin: 2, x: 0 }, extra: 1 }, Other: { unwrap: { method: "manual" }, x: 1 } } }));
  });

  it("拒：方法给的不是 per_face / manual", () => {
    const { d, api } = scene(), col = column(d);
    eq(layout(api, { method: "sideways", texel_density: 16 }).length, 0); eq(said(api), "methodNotRight"); eq(column(d), col); eq(property(d), "null");
  });

  it("存了再开：条目一字不差，规矩都过", async () => {
    const { d, api } = scene();
    layout(api, { method: "per_face", texel_density: 16 });
    const was = property(d), col = column(d);
    let minted = 0;
    const door = await inspectDocument(memoryFiles(await savedFiles(d)), { sources: { mintEtag: () => `r${++minted}`, now: () => "t" }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registrationWith(modifierClipPlanes), MODIFIERS_REGISTRATION, AUTO_UV_REGISTRATION] as never });
    eq(JSON.stringify([door.blocking, door.droppable]), "[[],[]]", "不挡、不问丢不丢");
    const d2 = door.open();
    eq(property(d2), was); eq(column(d2), col); eq(d2.checkRules().length, 0, "规矩都过");
  });
});
