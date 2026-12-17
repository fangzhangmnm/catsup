// test/paint-5-uv-layout.test.ts —— 绘制工单第 5 刀的验收：铺法的小库（pack）、UV 系统的命令（第 5 刀时是 uv.layout、uv.snap；第 15 刀拆成 uv.unwrap、uv.pack、uv.unwrap_pack，末尾一组是第 15 刀的验收）。
// created 2026-12-09 by Claude Fable 5.2。开发时用的测试；对照都是算出来的：
//   · 铺出来的块互相不叠、和占着的不叠、隔着间隔、都在 x ≥ 0、y ≥ 0 的那一角里；每个多边形只平移了整数格。
//   · 一张面铺完，它的任意两个角在画布上的距离 = 这两个角的点在空间里的距离 × 密度（摊平不拉伸）。
//   · uv.unwrap_pack：没点名的面一格不差；uv.pack：有位置的面形状不变、只平移整数格。
//   · 撤销一步 = 这一列和铺之前逐格一样。
import { describe, it, eq, assert } from "./runner.mjs";
const throws = (fn: () => unknown, re: RegExp): void => { let msg: string | null = null; try { fn(); } catch (e) { msg = String((e as Error).message); } assert(msg !== null && re.test(msg), `该抛 ${re}，实得 ${msg}`); };
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry, type ApiCall, type ApiCommandMap } from "../src/systems/api/registry.ts";
import { DEFAULT_PACK_MARGIN } from "../src/systems/auto-uv/index.ts";
import { pack } from "../src/utilities/uv-packing/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";

const ROOT = gid(1), COL = "UVMap", GAP = 1;
const UV_SPEC = { name: COL, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] };

/** 包围盒往外取整。 */
function box(p: ArrayLike<number>): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  return [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)];
}
/** 一批块里有没有两块叠着、挨得比间隔近；有 = 说是哪两块。 */
function crowded(polys: readonly ArrayLike<number>[], gap: number): string {
  const B = polys.map(box);
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j];
    if (a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap) return `${i} [${a}] × ${j} [${b}]`;
  }
  return "";
}
function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

describe("铺法的小库 pack", () => {
  it("随机的多边形：只平移整数格；互相不叠、和占着的不叠、隔着间隔；都在 x ≥ 0、y ≥ 0", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(seed), poly = (ox: number, oy: number): Float64Array => { const n = 3 + Math.floor(r() * 4), p = new Float64Array(2 * n), w = 0.5 + r() * 30, h = 0.5 + r() * 30; for (let i = 0; i < n; i++) { p[2 * i] = ox + r() * w; p[2 * i + 1] = oy + r() * h; } return p; };
      const gap = Math.floor(r() * 3);
      // 占着的：先让它自己铺一批（保证互相不叠），再留下其中一部分
      const occupied = seed % 4 === 0 ? [] : pack([], Array.from({ length: Math.floor(r() * 25) }, () => poly(r() * 100 - 50, r() * 100 - 50)), { gap }).filter(() => r() < 0.7);
      const toPlace = Array.from({ length: 1 + Math.floor(r() * 40) }, () => poly(r() * 200 - 100, r() * 200 - 100));
      const out = pack(occupied, toPlace, { gap });
      eq(out.length, toPlace.length, `seed ${seed}: 一个进一个出`);
      out.forEach((p, i) => {
        const dx = p[0] - toPlace[i][0], dy = p[1] - toPlace[i][1];
        assert(Math.abs(dx - Math.round(dx)) < 1e-9 && Math.abs(dy - Math.round(dy)) < 1e-9, `seed ${seed} #${i}: 平移的是整数格 (${dx}, ${dy})`);   // 带小数的坐标加上整数再减回来有尾巴
        for (let k = 0; k < p.length; k += 2) assert(Math.abs(p[k] - toPlace[i][k] - dx) < 1e-9 && Math.abs(p[k + 1] - toPlace[i][k + 1] - dy) < 1e-9, `seed ${seed} #${i}: 形状没动`);
        const b = box(p);
        assert(b[0] >= 0 && b[1] >= 0, `seed ${seed} #${i}: 在那一角里 [${b}]`);
      });
      eq(crowded([...occupied, ...out], gap), "", `seed ${seed}: 不叠、隔着 ${gap}`);
    }
  });
  it("一样的东西进，一样的东西出；大致是个正方形", () => {
    const sq = (n: number) => Array.from({ length: n }, () => Float64Array.from([0, 0, 16, 0, 16, 16, 0, 16]));
    eq(JSON.stringify(pack([], sq(30), { gap: 1 }).map((p) => Array.from(p))), JSON.stringify(pack([], sq(30), { gap: 1 }).map((p) => Array.from(p))));
    const out = pack([], sq(100), { gap: 1 });
    let w = 0, h = 0;
    for (const p of out) { const b = box(p); w = Math.max(w, b[2]); h = Math.max(h, b[3]); }
    assert(w <= 17 * 11 && h <= 17 * 11, `100 块 16 见方的铺在 ${w} × ${h} 里（不超过 11 × 11 块）`);
  });
  it("拒：间隔不是不为负的整数；要铺的里面有空的、有 NaN 的", () => {
    throws(() => pack([], [], { gap: -1 }), /gap/);
    throws(() => pack([], [], { gap: 0.5 }), /gap/);
    throws(() => pack([], [new Float64Array(0)], { gap: 0 }), /toPlace\[0\]/);
    throws(() => pack([], [Float64Array.from([0, 0, NaN, 1, 1, 1])], { gap: 0 }), /toPlace\[0\]/);
    eq(pack([Float64Array.from([0, 0, NaN, 1, 1, 1])], [Float64Array.from([0, 0, 2, 0, 2, 2])], { gap: 0 }).length, 1, "占着的里面有 NaN 的 = 不占地方");
  });
});

// ---- 命令
interface Scene { readonly d: Document; readonly api: APIRegistry }
/** 根 = 一个 mesh 的方块（size 米），角上一列 UVMap，全部写成 NaN（没有位置）。 */
function scene(size: readonly [number, number, number] = [1, 1, 1]): Scene {
  const d = productDocument(), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [...size] } },
    { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: UV_SPEC } },
  ]);
  const n = d.reader.table(ROOT, "corner")!.end;
  // NaN 直接对着文档写（API 的参数的 schema只收有限的数；容器对 default_value 里有 null 的列放开 NaN）
  d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: n }, (_, i) => i), values: new Float64Array(2 * n).fill(NaN) } }], { label: "no place" });
  return { d, api };
}
/** 每张活着的面：角的行号（照圈）、点的位置（米）、UV。 */
function facesOf(d: Document, g: Guid = ROOT): Map<number, { corners: number[]; xyz: number[][]; uv: number[][] }> {
  const F = d.reader.table(g, "face")!, C = d.reader.table(g, "corner")!, Pt = d.reader.table(g, "point")!;
  const fc = F.column("corner"), cn = C.column("next"), cp = C.column("point"), pos = Pt.column("position"), uv = C.column(COL);
  const per = 1e6;   // 点的位置的单位是 1e-6 米（方块的边长是给的 size，下面「占的块 16 × 16」核的就是这个数）
  const out = new Map<number, { corners: number[]; xyz: number[][]; uv: number[][] }>();
  for (let f = 0; f < F.end; f++) {
    if (!F.alive(f) || fc[f] === -1) continue;
    const corners: number[] = [];
    for (let c0 = fc[f], cur = c0; ; ) { corners.push(cur); cur = cn[cur]; if (cur === c0) break; }
    out.set(f, { corners, xyz: corners.map((c) => [pos[3 * cp[c]] / per, pos[3 * cp[c] + 1] / per, pos[3 * cp[c] + 2] / per]), uv: corners.map((c) => [uv[2 * c], uv[2 * c + 1]]) });
  }
  return out;
}
const placed = (f: { uv: number[][] }): boolean => f.uv.every(([u, v]) => Number.isFinite(u) && Number.isFinite(v));
const flatUv = (f: { uv: number[][] }): number[] => f.uv.flat();
/** 这张面在画布上是不是它在空间里的样子照 density 放大的（任意两个角的距离都对得上）。 */
function isometric(f: { xyz: number[][]; uv: number[][] }, density: number): boolean {
  for (let i = 0; i < f.xyz.length; i++) for (let j = i + 1; j < f.xyz.length; j++) {
    const a = Math.hypot(f.xyz[i][0] - f.xyz[j][0], f.xyz[i][1] - f.xyz[j][1], f.xyz[i][2] - f.xyz[j][2]) * density, b = Math.hypot(f.uv[i][0] - f.uv[j][0], f.uv[i][1] - f.uv[j][1]);
    if (Math.abs(a - b) > 1e-6 * Math.max(1, a)) return false;
  }
  return true;
}
/** 鞋带公式的带号面积。从面的外面看，一圈角是逆时针的；画布上 v 往下，画不是镜着的 = 画布上看这一圈也是逆时针的 = 这个数是负的（y 往下的坐标里，逆时针的一圈鞋带公式得负数）。 */
function signedArea(uv: number[][]): number { let s = 0; for (let i = 0; i < uv.length; i++) { const j = (i + 1) % uv.length; s += uv[i][0] * uv[j][1] - uv[j][0] * uv[i][1]; } return s / 2; }
const said = (api: APIRegistry): string => api.lastComments().map((c) => c.code).join(" ");
const column = (d: Document): string => { const t = d.reader.table(ROOT, "corner")!, c = t.column(COL); return JSON.stringify(Array.from({ length: 2 * t.end }, (_, i) => (c[i] !== c[i] ? null : c[i]))); };

describe("uv.layout", () => {
  it("方块（1 米见方，一米 16 格）：六张面各占一块 16 × 16，角都在整数上，不叠；摊平不拉伸；从外面看不是镜着的", () => {
    const { d, api } = scene();
    eq(said(api), "");
    const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]) as [{ placed: number[] }];
    const F = facesOf(d);
    eq(JSON.stringify([...out.placed].sort((a, b) => a - b)), JSON.stringify([...F.keys()]), "交回的 = 写了位置的面");
    eq(F.size, 6);
    for (const [f, face] of F) {
      assert(placed(face), `面 ${f} 有位置`);
      assert(flatUv(face).every(Number.isInteger), `面 ${f} 的角在整数上：${flatUv(face)}`);
      const b = box(flatUv(face));
      eq(`${b[2] - b[0]} × ${b[3] - b[1]}`, "16 × 16", `面 ${f} 占的块`);
      assert(isometric(face, 16), `面 ${f} 没拉伸`);
      assert(signedArea(face.uv) < 0, `面 ${f} 不是镜着的`);
    }
    eq(crowded([...F.values()].map(flatUv), GAP), "", "块和块不叠、隔一格");
    // 撤销一步 = 和铺之前一样
    const after = column(d);
    assert(api.undo(), "撤得了");
    assert(JSON.parse(column(d)).every((x: unknown) => x === null), "撤销之后整列又是 NaN");
    assert(api.redo(), "重做得了");
    eq(column(d), after, "重做 = 铺完的样子");
  });
  it("不是整格数的面：允许小数，块的包围盒往外取整；长方体的面各照自己的长宽", () => {
    const { d, api } = scene([1, 0.5, 0.33]);
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 10 } }]);
    const F = facesOf(d);
    for (const [f, face] of F) assert(placed(face) && isometric(face, 10), `面 ${f} 没拉伸`);
    eq(crowded([...F.values()].map(flatUv), GAP), "");
    assert([...F.values()].some((face) => !flatUv(face).every(Number.isInteger)), "有的角落在小数上（3.3 格）");
    const sizes = [...F.values()].map((face) => { const u = face.uv.map((p) => p[0]), v = face.uv.map((p) => p[1]); return [Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)].map((x) => +x.toFixed(6)).join("×"); }).sort();
    eq(JSON.stringify(sizes), JSON.stringify(["10×3.3", "10×3.3", "10×5", "10×5", "5×3.3", "5×3.3"]), "最长的边横着");
  });
  it("这一列在 uv_policy 里没有条目、没给方法 = 不做，说 uvPolicyNotAssigned；列一格没动（第 10 刀）", () => {
    const { d, api } = scene(), before = column(d);
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "uvPolicyNotAssigned"); eq(column(d), before);
  });
  it("uv.unwrap_pack（增量）：倒角长出来的面没有位置；不给密度再铺 = 只写新面，老面一格不差，新面躲开老面、密度照条目里记着的", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.25 } }]);
    const mid = facesOf(d), old = new Map([...mid].filter(([, f]) => placed(f)).map(([k, f]) => [k, JSON.stringify(f.uv)]));
    const grown = [...mid].filter(([, f]) => !placed(f)).map(([k]) => k);
    assert(grown.length >= 1 && old.size >= 4, `长出来 ${grown.length} 张没有位置的面，${old.size} 张老面还有位置`);
    const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]) as [{ placed: number[] }];
    eq(JSON.stringify([...out.placed].sort((a, b) => a - b)), JSON.stringify(grown), "只写了没有位置的面");
    const F = facesOf(d);
    for (const [k, was] of old) eq(JSON.stringify(F.get(k)!.uv), was, `老面 ${k} 一格不差`);
    for (const k of grown) assert(placed(F.get(k)!) && isometric(F.get(k)!, 16), `新面 ${k} 照老面的密度（16）摊平`);
    eq(crowded([...F.values()].map(flatUv), GAP), "", "新面躲开老面");
    // 再叫一次：没有没位置的面了 = 什么都不写
    const again = column(d);
    const [none] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]) as [{ placed: number[] }];
    eq(none.placed.length, 0); eq(column(d), again);
  });
  it("点名的面（uv.unwrap_pack）：只有点名的重新摊、换地方，别的一格不差；点名的原来占着的地方不算占着", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    const was = facesOf(d), keys = [...was.keys()], pick = [keys[1], keys[4]];
    const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from(pick), method: "per_face", texel_density: 8 } }]) as [{ placed: number[] }];
    eq(JSON.stringify(out.placed), JSON.stringify(pick));
    const F = facesOf(d);
    for (const k of keys) if (pick.includes(k)) assert(isometric(F.get(k)!, 8), `点名的面 ${k} 照新给的密度`); else eq(JSON.stringify(F.get(k)!.uv), JSON.stringify(was.get(k)!.uv), `没点名的面 ${k} 一格不差`);
    eq(crowded([...F.values()].map(flatUv), GAP), "");
  });
  it("uv.unwrap_pack 再 uv.pack（原来的 move）：有位置的面也挪，形状不变、只平移整数格；没有位置的面一起铺上", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    // 把一张面挪到很远、带小数的地方，再倒角长出没有位置的面
    const k0 = [...facesOf(d).keys()][2], f0 = facesOf(d).get(k0)!;
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from(f0.corners), values: Float64Array.from(f0.uv.flatMap(([u, v]) => [u + 500.25, v + 300.5])) } }], { label: "far" });
    api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.25 } }]);
    const was = facesOf(d);
    // 倒角之后面的号会变：挪远的那张照 uv 认（不照倒角之前的号；margin 换成 2 时号正好对不上，第 31 刀）
    const farFace = [...was].find(([, f]) => f.uv.length > 0 && f.uv.every(([u]) => u > 400))?.[0];
    assert(farFace !== undefined, "倒角之后还认得出挪远的那张面");
    // 第 15 刀：原来的 existing: "move" = 先 uv.unwrap_pack 没有位置的，再 uv.pack 不点名（全部重新找地方）
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]);
    const [out] = api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]) as [{ moved: number[] }];
    const F = facesOf(d);
    assert(out.moved.includes(farFace!), "挪到很远的那张面挪了");
    for (const [k, face] of F) {
      assert(placed(face), `面 ${k} 有位置`);
      const w = was.get(k)!;
      if (!placed(w)) continue;
      const dx = face.uv[0][0] - w.uv[0][0], dy = face.uv[0][1] - w.uv[0][1];
      assert(Math.abs(dx - Math.round(dx)) < 1e-9 && Math.abs(dy - Math.round(dy)) < 1e-9, `面 ${k} 平移的是整数格 (${dx}, ${dy})`);
      assert(face.uv.every(([u, v], i) => Math.abs(u - w.uv[i][0] - dx) < 1e-9 && Math.abs(v - w.uv[i][1] - dy) < 1e-9), `面 ${k} 形状没变`);
    }
    eq(crowded([...F.values()].map(flatUv), GAP), "");
    const far = box(flatUv(F.get(farFace!)!));
    assert(far[2] < 200 && far[3] < 200, `挪到很远的那张面回来了 [${far}]`);
  });
  it("uv.pack 照样重排有位置的面；在画布上挤成一条线的面算没有 uv，uv.unwrap_pack 照条目里记着的密度给它", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    // 两张面挪开、其中一张在画布上挤成一条线（有位置、没有面积）
    const keys = [...facesOf(d).keys()], a = facesOf(d).get(keys[0])!, b = facesOf(d).get(keys[3])!;
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from([...a.corners, ...b.corners]), values: Float64Array.from([...a.uv.flatMap(([u, v]) => [u + 300, v + 7]), ...b.uv.flatMap(([u]) => [u, 900])]) } }], { label: "moved" });
    const was = facesOf(d);
    const [laid] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]) as [{ placed: number[] }];
    eq(said(api), "", "没给密度：照样做"); eq(JSON.stringify(laid.placed), JSON.stringify([keys[3]]), "只给挤成一条线的那张");
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "");
    const F = facesOf(d);
    for (const [k, face] of F) {
      if (k === keys[3]) { assert(isometric(face, 16), "挤成一条线的那张重新摊了，密度照别的面（16）"); continue; }
      const w = was.get(k)!, dx = face.uv[0][0] - w.uv[0][0], dy = face.uv[0][1] - w.uv[0][1]; assert(face.uv.every(([u, v], i) => u - w.uv[i][0] === dx && v - w.uv[i][1] === dy), `面 ${k} 形状没变`);
    }
    eq(crowded([...F.values()].map(flatUv), GAP), "");
    let w = 0, h = 0;
    for (const f of F.values()) { const bb = box(flatUv(f)); w = Math.max(w, bb[2]); h = Math.max(h, bb[3]); }
    assert(w < 100 && h < 100, `挪开的回来了：${w} × ${h}`);
    // 再 pack 一次：照样做、不用密度
    const again = facesOf(d);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "");
    for (const [k, face] of facesOf(d)) assert(isometric(face, 16) && face.uv.length === again.get(k)!.uv.length, `面 ${k}`);
  });
  it("甲：画布上没有面积的面（没写「凭空 = NaN」的列刚加出来全是 0、被写成挤在一点上的）读成没有位置——给了密度就整份铺上；它们不占地方（第 8 刀：判法在小库 place-on-canvas）", () => {
    const d = productDocument(), api = new APIRegistry(d, PRODUCT_API_MODULES);
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
      { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: UV_SPEC } },
    ]);
    // 第 8 刀：default_value 是 null 的列一加出来每一格就是 NaN（元婴照声明填）
    { const c = d.reader.table(ROOT, "corner")!.column(COL); assert(c.length > 0 && Array.from(c).every((x) => Number.isNaN(x)), "刚加的列全是 NaN"); }
    // 第二层：把每个角写成 0（命令的参数收 0、不收 NaN）——挤在 (0, 0) 的面照样读成没有位置
    { const n = d.reader.table(ROOT, "corner")!.end; api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from({ length: n }, (_, i) => i), values: new Float64Array(2 * n) } }]); }
    assert(Array.from(d.reader.table(ROOT, "corner")!.column(COL)).every((x) => x === 0), "对照：这一列现在全是 0");
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "uvPolicyNotAssigned", "这一列没有条目");
    // 只点名两张：别的四张还挤在 (0, 0)，不占地方（点名的可以落在 (0, 0) 那一块上）
    const keys = [...facesOf(d).keys()];
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16, faces: Int32Array.from([keys[0], keys[1]]) } }]);
    assert(box(flatUv(facesOf(d).get(keys[0])!))[0] === 0 || box(flatUv(facesOf(d).get(keys[1])!))[0] === 0, "点名的落在最左边：挤在 (0, 0) 的面没有占着那里");
    const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]) as [{ placed: number[] }];
    eq(JSON.stringify([...out.placed].sort((a, b) => a - b)), JSON.stringify(keys.slice(2)), "剩下的四张是默认要铺的；密度照已经铺的两张");
    const F = facesOf(d);
    for (const [k, face] of F) assert(isometric(face, 16), `面 ${k}`);
    eq(crowded([...F.values()].map(flatUv), GAP), "");
  });
  it("乙：挤出的侧面、内插的那一圈在这一列上是 NaN（没有位置）；grown 是 neighbour 的列照抄老角", () => {
    const ops: ApiCall[] = [{ name: "mesh.extrude_faces", args: { asset: ROOT, faces: [1], along: 0.25 } }, { name: "mesh.inset_faces", args: { asset: ROOT, faces: [1], distance: 0.15, correct_face_attributes: false } }];
    for (const op of ops) {   // 内插默认开着 correctFaceAttributes（第 12 刀）：那一圈有值；这一条核的是关着的样子
      const { d, api } = scene();
      api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
      // 另一列：一样的小数、一样夹在几个之间，挨着长出来 = 抄旁边；每个角的值 = 它在 UVMap 上的值
      api.runGesture([{ name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "twin", type: "generic_float", tuple_size: 2, inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "linear" } } } }]);
      const C0 = d.reader.table(ROOT, "corner")!, n0 = C0.end, uv0 = C0.column(COL);
      api.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: "twin", indices: Int32Array.from({ length: n0 }, (_, i) => i), values: Float64Array.from({ length: 2 * n0 }, (_, i) => uv0[i]) } }]);
      const before = facesOf(d).size;
      api.runGesture([op]);
      eq(said(api), "", op.name);
      // 长出来的四张（侧面 / 那一圈）：没有位置。别的（老面、挤出的顶、内插里面那张）都有位置。行号会被重新用，所以照有没有位置分，再数个数。
      const F = facesOf(d), grown = [...F].filter(([, face]) => !placed(face));
      eq(F.size, before + 4, `${op.name}: 多了四张面`);
      eq(grown.length, 4, `${op.name}: 正好四张没有位置`);
      const twin = d.reader.table(ROOT, "corner")!.column("twin");
      for (const [k, face] of grown) {
        assert(face.uv.every(([u, v]) => u !== u && v !== v), `${op.name}: 长出来的面 ${k} 的每个角都是 NaN`);
        assert(face.corners.every((c) => Number.isFinite(twin[2 * c]) && Number.isFinite(twin[2 * c + 1])), `${op.name}: 另一列在面 ${k} 上照旧照抄（有数）`);
        assert(new Set(face.corners.map((c) => `${twin[2 * c]},${twin[2 * c + 1]}`)).size <= 2, `${op.name}: 另一列在面 ${k} 上抄的是一条边两头的值`);
      }
      // 接着不给密度铺：长出来的四张铺上，密度照老面
      const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]) as [{ placed: number[] }];
      eq(JSON.stringify([...out.placed].sort((a, b) => a - b)), JSON.stringify(grown.map(([k]) => k)), `${op.name}: 只铺长出来的`);
      for (const [k] of grown) assert(isometric(facesOf(d).get(k)!, 16), `${op.name}: 面 ${k} 照 16 摊平`);
    }
  });
  it("拒（一格不写，说一句）：东西不在、不是 mesh、列不在、列不是两个小数、面不在、面给了两次、密度不是正数", () => {
    const { d, api } = scene(), before = column(d), E = gid(9);
    api.runGesture([
      { name: "document.asset.add", args: { asset: E, type: "definitions", properties: { name: { value: "empty" }, geometry_type: { value: "empty" } } } },
      { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "one", type: "generic_float", tuple_size: 1, default_value: [0], inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "linear" } } } },
      { name: "document.asset.add_attribute", args: { asset: ROOT, domain: "corner", spec: { name: "ints", type: "generic_int", tuple_size: 2, default_value: [0, 0], inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "nearest" } } } },
    ]);
    eq(said(api), "", "对照：两列加上了");
    const M = { method: "per_face", margin: 1 };   // 这一组查的是 UV 系统的原子自己把的关（第 26 刀：参数明写）
    const tries: [ApiCommandMap["uv.unwrap_pack"], string][] = [
      [{ ...M, asset: gid(8), uv_map: COL, texel_density: 16 }, "assetNotFound"],
      [{ ...M, asset: E, uv_map: COL, texel_density: 16 }, "uvNotForGeometry"],
      [{ ...M, asset: ROOT, uv_map: "nope", texel_density: 16 }, "uvColumnNotRight"],
      [{ ...M, asset: ROOT, uv_map: "one", texel_density: 16 }, "uvColumnNotRight"],
      [{ ...M, asset: ROOT, uv_map: "ints", texel_density: 16 }, "uvColumnNotRight"],
      [{ ...M, asset: ROOT, uv_map: COL, texel_density: 16, faces: Int32Array.from([999]) }, "faceNotFound"],
      [{ ...M, asset: ROOT, uv_map: COL, texel_density: 16, faces: Int32Array.from([0, 0]) }, "faceGivenTwice"],
      [{ ...M, asset: ROOT, uv_map: COL, texel_density: 0 }, "densityNotRight"],
      [{ ...M, asset: ROOT, uv_map: COL, texel_density: -3 }, "densityNotRight"],
    ];
    for (const [args, code] of tries) { api.runGesture([{ name: "uv.unwrap_pack", args }]); eq(said(api), code, JSON.stringify(args)); eq(column(d), before, `${code}: 一格没写`); }
  });
  it("面积是零的面不铺、说 facesWithoutArea，别的照铺", () => {
    const { d, api } = scene();
    // 把一张面的四个点挤到一条线上：这张面没有面积（挨着它的面变成三角形，还有面积）
    const F0 = facesOf(d), [k0, f0] = [...F0][0], Pt = d.reader.table(ROOT, "point")!, cp = d.reader.table(ROOT, "corner")!.column("point");
    const pts = f0.corners.map((c) => cp[c]), a = pts[0], pos = Pt.column("position");
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "point", attribute: "position", indices: Int32Array.from(pts), values: Float64Array.from(pts.flatMap((_, i) => [pos[3 * a] + 0 * i, pos[3 * a + 1], pos[3 * a + 2] + 100000 * i])) } }], { label: "squash" });
    const [out] = api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]) as [{ placed: number[] }];
    eq(said(api), "facesWithoutArea");
    assert(!out.placed.includes(k0), "没有面积的那张不在交回的里面");
    const F = facesOf(d);
    assert(!placed(F.get(k0)!), "它还是没有位置");
    assert([...F].filter(([k]) => k !== k0).some(([, f]) => placed(f)), "别的铺上了");
  });
});

describe("uv.snap", () => {
  it("有位置的面的每个角取整到最近的格点；没有位置的面不动；已经在格点上的不写", () => {
    const { d, api } = scene([1, 0.5, 0.33]);
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 10 } }]);
    api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.1 } }]);
    const was = facesOf(d);
    const [out] = api.runGesture([{ name: "uv.snap", args: { asset: ROOT, uv_map: COL } }]) as [{ snapped: number[] }];
    const F = facesOf(d);
    for (const [k, face] of F) {
      const w = was.get(k)!;
      if (!placed(w)) { assert(!placed(face), `没有位置的面 ${k} 还是没有位置`); assert(!out.snapped.includes(k)); continue; }
      eq(JSON.stringify(face.uv), JSON.stringify(w.uv.map(([u, v]) => [Math.round(u), Math.round(v)])), `面 ${k} 取整了`);
      eq(out.snapped.includes(k), JSON.stringify(face.uv) !== JSON.stringify(w.uv), `面 ${k} 在不在交回的里面 = 它动没动`);
    }
    assert(out.snapped.length > 0, "真取整过");
    const after = column(d);
    const [again] = api.runGesture([{ name: "uv.snap", args: { asset: ROOT, uv_map: COL } }]) as [{ snapped: number[] }];
    eq(again.snapped.length, 0, "再叫一次没有要动的"); eq(column(d), after);
  });
  it("点名的面：只动点名的", () => {
    const { d, api } = scene([1, 0.5, 0.33]);
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 10 } }]);
    const was = facesOf(d), frac = [...was].filter(([, f]) => !flatUv(f).every(Number.isInteger)).map(([k]) => k);
    assert(frac.length >= 2, "对照：有两张以上带小数的面");
    api.runGesture([{ name: "uv.snap", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from([frac[0]]) } }]);
    const F = facesOf(d);
    assert(flatUv(F.get(frac[0])!).every(Number.isInteger), "点名的取整了");
    eq(JSON.stringify(F.get(frac[1])!.uv), JSON.stringify(was.get(frac[1])!.uv), "没点名的没动");
  });
});

// 绘制工单第 15 刀（2026-12-12，Claude Fable 5.2）：uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack。对照都是算出来的：
//   · uv.unwrap 单独做：点名的面照密度摊平（不拉伸）、包围盒的左上角在 (0, 0)；没点名的面逐个数一样。
//   · uv.pack：点名的面每个角的位移是同一个整数对（形状不变）；没点名的面逐个数一样；pack 完不叠、隔着 margin。
//   · uv.unwrap 再 uv.pack 同一批面 = uv.unwrap_pack 那一批面（两条路逐个数一样）。
const exact = (f: { uv: number[][] }): string => JSON.stringify(f.uv.map(([u, v]) => [Object.is(u, -0) ? "-0" : u, v]));
/** 一个方块铺好（per_face，一米 16 格），再倒角长出没有 uv 的面。 */
function grownScene(): Scene & { grown: number[] } {
  const sc = scene();
  sc.api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
  sc.api.runGesture([{ name: "mesh.bevel_edges", args: { asset: ROOT, edges: [0], width: 0.25 } }]);
  return { ...sc, grown: [...facesOf(sc.d)].filter(([, f]) => !placed(f)).map(([k]) => k) };
}
describe("绘制工单第 15 刀：uv.unwrap、uv.pack、uv.unwrap_pack", () => {
  it("uv.unwrap 单独做：只写没有 uv 的面，形状照密度、左上角在 (0, 0)、不找位置；没点名的面逐个数一样", () => {
    const { d, api, grown } = grownScene(), was = facesOf(d);
    assert(grown.length >= 1, "倒角长出了没有 uv 的面");
    const [out] = api.runGesture([{ name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]) as [{ unwrapped: number[] }];
    eq(said(api), ""); eq(JSON.stringify([...out.unwrapped].sort((a, b) => a - b)), JSON.stringify(grown));
    const F = facesOf(d);
    for (const [k, f] of F) {
      if (!grown.includes(k)) { eq(exact(f), exact(was.get(k)!), `没点名的面 ${k} 逐个数一样`); continue; }
      assert(isometric(f, 16), `面 ${k} 照密度 16 摊平`);
      const b = box(flatUv(f)); eq(`${b[0]},${b[1]}`, "0,0", `面 ${k} 左上角在 (0, 0)`);
    }
  });
  it("uv.pack 点名：每个点名的面只平移整数个 texel、形状不变；没点名的面逐个数一样；不叠、隔着 margin", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 10 } }]);
    // 两张面挪到带小数的远处
    const keys = [...facesOf(d).keys()], a = facesOf(d).get(keys[1])!, b = facesOf(d).get(keys[4])!;
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: ROOT, domain: "corner", attribute: COL, indices: Int32Array.from([...a.corners, ...b.corners]), values: Float64Array.from([...a.uv.flatMap(([u, v]) => [u + 400.3, v + 0.7]), ...b.uv.flatMap(([u, v]) => [u + 900.5, v + 250.25])]) } }], { label: "far" });
    const was = facesOf(d), pick = [keys[1], keys[4]];
    const [out] = api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from(pick) } }]) as [{ moved: number[]; shifts: number[] }];
    eq(said(api), ""); eq(JSON.stringify(out.moved), JSON.stringify(pick));
    const F = facesOf(d);
    for (const [k, f] of F) {
      const w = was.get(k)!;
      if (!pick.includes(k)) { eq(exact(f), exact(w), `没点名的面 ${k} 逐个数一样`); continue; }
      const dx = f.uv[0][0] - w.uv[0][0], dy = f.uv[0][1] - w.uv[0][1];
      assert(Number.isInteger(dx) && Number.isInteger(dy), `面 ${k} 位移是整数 (${dx}, ${dy})`);
      eq(JSON.stringify(out.shifts.slice(2 * pick.indexOf(k), 2 * pick.indexOf(k) + 2)), JSON.stringify([dx, dy]), `面 ${k} 交回的位移`);
      assert(f.uv.every(([u, v], i) => u - w.uv[i][0] === dx && v - w.uv[i][1] === dy), `面 ${k} 形状不变（每个角同一个位移）`);
      const bb = box(flatUv(f)); assert(bb[2] < 200 && bb[3] < 200, `面 ${k} 回来了 [${bb}]`);
    }
    eq(crowded([...F.values()].map(flatUv), GAP), "");
  });
  it("uv.pack 不点名：全部重新找地方，每张面位移是整数；margin 照 uv_policy 里写着的", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    api.runGesture([{ name: "document.asset.set_property_values", args: { asset: ROOT, at: ["uv_policy", "items", COL, "pack"], ids: ["margin"], values: [5] } }]);
    const was = facesOf(d);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "");
    const F = facesOf(d);
    for (const [k, f] of F) { const w = was.get(k)!, dx = f.uv[0][0] - w.uv[0][0], dy = f.uv[0][1] - w.uv[0][1]; assert(Number.isInteger(dx) && Number.isInteger(dy) && f.uv.every(([u, v], i) => u - w.uv[i][0] === dx && v - w.uv[i][1] === dy), `面 ${k}`); }
    eq(crowded([...F.values()].map(flatUv), 5), "", "隔着 5");
  });
  it("uv.unwrap 再 uv.pack 同一批面（参数明写）= auto_uv.unwrap_pack 照条目做的那一批面（逐个数一样）；两个原子不读也不写 uv_policy（第 26 刀）", () => {
    const one = grownScene(), two = grownScene();
    one.api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]);
    const policy = JSON.stringify((two.d.reader.find(ROOT, []) as Record<string, unknown>).uv_policy);
    two.api.runGesture([{ name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    two.api.runGesture([{ name: "uv.pack", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from(two.grown), method: "per_face", margin: DEFAULT_PACK_MARGIN } }]);
    eq(said(two.api), "");
    eq(JSON.stringify((two.d.reader.find(ROOT, []) as Record<string, unknown>).uv_policy), policy, "原子不写 uv_policy");
    eq(column(two.d), column(one.d));
  });
  it("uv_policy：条目新建时 pack.margin 明写成默认值（DEFAULT_PACK_MARGIN）；auto_uv.pack 不建条目；UV 系统的原子带着方法和密度也不建条目", () => {
    const { d, api } = scene();
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]);
    eq(said(api), "uvPolicyNotAssigned");
    eq(JSON.stringify((d.reader.find(ROOT, []) as Record<string, unknown>).uv_policy ?? null), "null");
    api.runGesture([{ name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    eq(JSON.stringify((d.reader.find(ROOT, []) as Record<string, unknown>).uv_policy ?? null), "null", "uv.unwrap 不建条目");
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 16 } }]);
    eq(JSON.stringify((d.reader.find(ROOT, []) as Record<string, unknown>).uv_policy), JSON.stringify({ items: { [COL]: { unwrap: { method: "per_face", texel_density: 16 }, pack: { margin: DEFAULT_PACK_MARGIN } } } }));
  });
  it("拒（一格不写，说一句）：点名的面没有 uv、条目里没有 margin、方法是 manual、没有密度；原子的方法、密度、margin 不对", () => {
    const { d, api, grown } = grownScene(), before = column(d);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL, faces: Int32Array.from([grown[0]]) } }]); eq(said(api), "faceHasNoUvs"); eq(column(d), before);
    api.runGesture([{ name: "document.asset.set_property_values", args: { asset: ROOT, at: ["uv_policy", "items"], ids: [COL], values: [{ unwrap: { method: "per_face" } }] } }]);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]); eq(said(api), "noMargin"); eq(column(d), before);
    api.runGesture([{ name: "auto_uv.unwrap_pack", args: { asset: ROOT, uv_map: COL } }]); eq(said(api), "noDensity"); eq(column(d), before);
    api.runGesture([{ name: "uv.unwrap", args: { asset: ROOT, uv_map: COL, method: "manual", texel_density: 16 } }]); eq(said(api), "methodNotRight"); eq(column(d), before);
    api.runGesture([{ name: "uv.unwrap_pack", args: { asset: ROOT, uv_map: COL, method: "per_face", texel_density: 0, margin: 1 } }]); eq(said(api), "densityNotRight"); eq(column(d), before);
    api.runGesture([{ name: "uv.pack", args: { asset: ROOT, uv_map: COL, method: "per_face", margin: 0.5 } }]); eq(said(api), "marginNotRight"); eq(column(d), before);
    api.runGesture([{ name: "document.asset.set_property_values", args: { asset: ROOT, at: ["uv_policy", "items"], ids: [COL], values: [{ unwrap: { method: "manual" }, pack: { margin: 1 } }] } }]);
    api.runGesture([{ name: "auto_uv.pack", args: { asset: ROOT, uv_map: COL } }]); eq(said(api), "uvPolicyManual"); eq(column(d), before);
  });
});
