// test/modifier-tails.test.ts —— 修改器和对称的收尾（2026-12-09，试行）：从 API 这一层走（照产品的登记）。
// created 2026-12-09 by Claude Opus 5.5。核的是：新造的几何落到镜像面另一侧（整块翻过来 / 跨着面切开）、左手的坐标架造出来的面朝外、
//   挤出各自的面在镜像面上不长夹层面、改轴 / 改留哪一半 / 打开时重切、老的条目（没有 keep）照留正的那一半。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { addModifierCalls, setModifierCalls } from "../src/controller/modifier-options.ts";
import { modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import { MESH_DISPLAY_REGISTRATION } from "../src/derived-data/display-geometry/from-mesh.ts";
import type { Call } from "../src/document-model/undo/index.ts";

const G = "00000000-0000-4000-8000-0000000000a1", MOD = "00000000-0000-4000-8000-0000000000b1";
const box = (center: readonly number[], frame?: { x: number[]; y: number[]; z: number[] }): Call => ({ name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [...center], ...(frame ?? { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }) }, size: [2, 2, 2] } } as Call);
function fresh() {
  const doc = withGeometryReadings(productDocument([MESH_DISPLAY_REGISTRATION as never])), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture(emptyMeshCalls(G) as Call[]);
  const P = () => { const t = doc.reader.table(G, "point")!, c = t.column("position"), out: { row: number; x: number; y: number; z: number }[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) out.push({ row: r, x: c[3 * r] / 1e6, y: c[3 * r + 1] / 1e6, z: c[3 * r + 2] / 1e6 }); return out; };
  const count = (d: string) => { const t = doc.reader.table(G, d)!; let n = 0; for (let r = 0; r < t.end; r++) if (t.alive(r)) n++; return n; };
  /** 算出来的（两半）围起来的体积，带正负：面朝外 = 正。 */
  const volume = () => {
    const a = derivedAttributesOf(doc).get(G);
    if (typeof a === "string") throw new Error(a);
    const T = a.final, pos = T.column("point", "position"), cP = T.column("corner", "point"), cN = T.column("corner", "next"), fC = T.column("face", "corner");
    let v = 0;
    for (let f = 0; f < T.rows("face"); f++) {
      if (!T.alive("face", f)) continue;
      const ring: number[] = [];
      for (let c = fC[f]; ring.length < 1000; ) { ring.push(cP[c]); c = cN[c]; if (c === fC[f]) break; }
      const p = (i: number) => [pos[3 * ring[i]] / 1e6, pos[3 * ring[i] + 1] / 1e6, pos[3 * ring[i] + 2] / 1e6];
      for (let i = 1; i + 1 < ring.length; i++) { const A = p(0), B = p(i), C = p(i + 1); v += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6; }
    }
    return v;
  };
  return { doc, api, P, count, volume };
}

describe("修改器收尾：新造的几何落到镜像面另一侧", () => {
  it("整块落在不留的那一侧 = 翻到存着的那一半，面朝外，看到的位置不变", () => {
    const { api, P, count, volume } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture([box([-3, 0, 0])]);
    assert(P().every((p) => p.x > 0), `存着的点都翻到了正的一侧：${P().map((p) => p.x).join(",")}`);
    eq(count("face"), 6, "整个方块六张面");
    assert(api.lastComments().some((c) => c.code === "bornKeptSide"), "说了一句");
    assert(Math.abs(volume() - 16) < 1e-9, `两半都是朝外的整个方块：体积 ${volume()}`);
  });
  it("跨着镜像面 = 同一条命令里沿面切开、清掉另一侧", () => {
    const { api, P, count } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture([box([0.5, 0, 0])]);
    assert(P().every((p) => p.x >= 0), "存着的都在正的一侧");
    eq(count("face"), 5, "切开的半个方块");
    api.undo();
    eq(count("face"), 0, "一步撤销");
  });
  it("落在留的那一侧的不动；留负的那一半时反过来", () => {
    const a = fresh();
    a.api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    a.api.runGesture([box([3, 0, 0])]);
    assert(a.P().every((p) => p.x >= 2), "原样");
    const b = fresh();
    b.api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "negative") as unknown as Call[]);
    b.api.runGesture([box([3, 0, 0])]);
    assert(b.P().every((p) => p.x <= -2), "留负的：翻到负的一侧");
  });
  it("没有对称的东西不受影响", () => {
    const { api, P } = fresh();
    api.runGesture([box([-3, 0, 0])]);
    assert(P().every((p) => p.x < 0), "原样");
  });
});

describe("修改器收尾：左手的坐标架", () => {
  it("mesh.add_primitive 的坐标架是左手的 = 面翻过来朝外", () => {
    const { api, volume } = fresh();
    api.runGesture([box([0, 0, 0], { x: [-1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] })]);
    assert(Math.abs(volume() - 8) < 1e-9, `朝外：体积 ${volume()}`);
  });
});

describe("修改器收尾：挤出各自的面", () => {
  it("两头都在镜像面上的那条边不长侧面", () => {
    const { api, count, P, doc } = fresh();
    api.runGesture([box([0, 0, 0])]);
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    eq(count("face"), 5, "半个方块");
    // 顶面：四个点 z = 2（方块的原点在底面中心）
    const top = (() => { const t = doc.reader.table(G, "face")!, cs = doc.reader.table(G, "corner")!, fc = t.column("corner"), cp = cs.column("point"), cn = cs.column("next"), pz = new Map(P().map((p) => [p.row, p.z]));
      for (let f = 0; f < t.end; f++) { if (!t.alive(f)) continue; const ring: number[] = []; for (let c = fc[f]; ring.length < 10; ) { ring.push(cp[c]); c = cn[c]; if (c === fc[f]) break; } if (ring.every((r) => pz.get(r) === 2)) return f; } return -1; })();
    assert(top >= 0, "找到顶面");
    api.runGesture([{ name: "mesh.extrude_faces", args: { asset: G, faces: [top], along: 0.5 } }] as Call[]);
    eq(count("face"), 5 - 1 + 1 + 3, "原来的顶面删掉、复制的一张、三张侧面（镜像面上那条边不长）");
    assert(P().every((p) => p.x >= 0), "都在正的一侧");
  });
});

describe("对称时内插（2026-12-09，user 截图：镜像面上多出一张夹层面）", () => {
  // 半个方块（x ∈ [0, 1]），顶面四个点 (0, ±1, 2)、(1, ±1, 2)；顶面靠镜像面的那条边是开口边
  function halfBoxTop() {
    const f = fresh(), { api, doc, P } = f;
    api.runGesture([box([0, 0, 0])]);
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    const rings = () => { const t = doc.reader.table(G, "face")!, cs = doc.reader.table(G, "corner")!, fc = t.column("corner"), cp = cs.column("point"), cn = cs.column("next"), out: { f: number; ring: number[] }[] = [];
      for (let q = 0; q < t.end; q++) { if (!t.alive(q)) continue; const ring: number[] = []; for (let c = fc[q]; ring.length < 10; ) { ring.push(cp[c]); c = cn[c]; if (c === fc[q]) break; } out.push({ f: q, ring }); } return out; };
    const at = () => new Map(P().map((p) => [p.row, p]));
    const top = rings().find(({ ring }) => ring.every((r) => at().get(r)!.z === 2))!.f;
    const inPlane = () => rings().filter(({ ring }) => ring.every((r) => at().get(r)!.x === 0)).length;
    return { ...f, top, rings, at, inPlane };
  }
  it("区域内插：镜像面上的开口边不插（同挤出），镜像面上的点沿镜像面滑；没有躺在镜像面里的面", () => {
    const t = halfBoxTop();
    t.api.runGesture([{ name: "mesh.inset_faces", args: { asset: G, faces: [t.top], distance: 0.1 } }] as Call[]);
    eq(t.inPlane(), 0, "没有躺在镜像面里的面");
    eq(t.count("face"), 5 + 3, "长了三张（镜像面那条边不长）");
    const inner = t.rings().find((r) => r.f === t.top)!.ring.map((r) => t.at().get(r)!), xs = inner.map((p) => p.x).sort((a, b) => a - b), ys = inner.map((p) => Math.abs(p.y));
    eq(xs.map((x) => +x.toFixed(9)).join(","), "0,0,0.9,0.9", "靠镜像面的两个点留在镜像面上，另两个往里收 0.1");
    assert(ys.every((y) => Math.abs(y - 0.9) < 1e-9), `y 都收到 ±0.9：${ys.join(",")}`);
  });
  it("各自内插：每张面各自往里收，靠镜像面的那条边也收（内圈的点离开镜像面）；没有躺在镜像面里的面", () => {
    const t = halfBoxTop();
    t.api.runGesture([{ name: "mesh.inset_faces", args: { asset: G, faces: [t.top], distance: 0.1, individual: true } }] as Call[]);
    eq(t.inPlane(), 0, "没有躺在镜像面里的面");
    eq(t.count("face"), 5 + 4, "长了四张");
    const xs = t.rings().find((r) => r.f === t.top)!.ring.map((r) => +t.at().get(r)!.x.toFixed(9)).sort((a, b) => a - b);
    eq(xs.join(","), "0.1,0.1,0.9,0.9", "内圈四边都收 0.1");
  });
});

describe("修改器收尾：重切", () => {
  it("改轴 = 同一步里沿新的镜像面切开、清掉不留的那一半", () => {
    const { api, P, doc } = fresh();
    api.runGesture([box([0, 0, 0])]);
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    const it = { params: { axis: "x", keep: "positive" }, enabled: true };
    api.runGesture(setModifierCalls(G, "mirror", MOD, it, { params: { axis: "y" } }) as unknown as Call[]);
    assert(P().every((p) => p.x >= 0 && p.y >= 0), "两次切开之后只剩四分之一");
    eq(modifierClipPlanes(doc.reader, G).map((p) => p.axis).join(), "1", "镜像面换成了 y");
  });
  it("改留哪一半 = 照新的一侧再切一次（清掉原来留的那一半）", () => {
    const { api, count } = fresh();
    api.runGesture([box([0.5, 0, 0])]);
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture(setModifierCalls(G, "mirror", MOD, { params: { axis: "x", keep: "positive" }, enabled: true }, { params: { keep: "negative" } }) as unknown as Call[]);
    eq(count("face"), 0, "正的一侧整个清掉了：这是人自己换了一侧（一步能撤销）");
    api.undo();
    eq(count("face"), 5, "撤销回到半个方块");
  });
  it("关着的打开 = 再切一次；关掉、开着时改别的不切", () => {
    const { api, P } = fresh();
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    api.runGesture(setModifierCalls(G, "mirror", MOD, { params: { axis: "x", keep: "positive" }, enabled: true }, { enabled: false }) as unknown as Call[]);
    api.runGesture([box([0, 0, 0])]);   // 关着：跨着面的方块原样
    assert(P().some((p) => p.x < 0), "关着时不管");
    const calls = setModifierCalls(G, "mirror", MOD, { params: { axis: "x", keep: "positive" }, enabled: false }, { enabled: true });
    eq(calls.map((c) => c.name).join(), "mesh.bisect,modifier.set", "打开 = 先切再开");
    api.runGesture(calls as unknown as Call[]);
    assert(P().every((p) => p.x >= 0), "打开之后切掉了另一半");
  });
  it("老的条目（参数里没有 keep，号 1.0.0）照留正的那一半", () => {
    const { api, doc, P } = fresh();
    api.runGesture([{ name: "document.asset.set_property_values", args: { asset: G, at: [], ids: ["modifiers"], values: [{ items: [{ guid: MOD, type: "mirror", scope: "attributes", enabled: true, _version: "1.0.0", params: { axis: "x" } }] }] } }] as Call[]);
    eq(JSON.stringify(modifierClipPlanes(doc.reader, G)), JSON.stringify([{ axis: 0, keep: 1 }]), "夹住的面：x，留正的");
    api.runGesture([box([-3, 0, 0])]);
    assert(P().every((p) => p.x > 0), "新造的翻到正的一侧");
  });
});

describe("修改器收尾：部件的覆盖里写修改器", () => {
  it("document.part.add 带着 modifiers 的覆盖、document.part.set_property 写 modifiers / default_smooth_mode = 拒，说一句，一格没写", () => {
    const { api, doc } = fresh();
    const OWNER = "00000000-0000-4000-8000-0000000000c1", PART = "00000000-0000-4000-8000-0000000000d1", PART2 = "00000000-0000-4000-8000-0000000000d2";
    api.runGesture([{ name: "document.asset.add", args: { asset: OWNER, type: "definitions", properties: { name: { value: "owner" }, geometry_type: { value: "empty" } } } }] as Call[]);
    api.runGesture([{ name: "document.part.add", args: { owner: OWNER, entry: { guid: PART, asset: G } } }] as Call[]);
    eq((doc.reader.find(OWNER, ["parts", "items"]) as unknown[]).length, 1, "不带覆盖的照常加");
    const before = JSON.stringify(doc.reader.find(OWNER, []));
    api.runGesture([{ name: "document.part.add", args: { owner: OWNER, entry: { guid: PART2, asset: G, override: { modifiers: { items: [] } } } } }] as Call[]);
    assert(api.lastComments().some((c) => c.code === "propertyOnlyOnDefinition"), `说了一句：${api.lastComments().map((c) => c.code).join()}`);
    for (const name of ["modifiers", "default_smooth_mode"]) {
      api.runGesture([{ name: "document.part.set_property", args: { owner: OWNER, parts: [PART], property: name, value: { value: 1 } } }] as Call[]);
      assert(api.lastComments().some((c) => c.code === "propertyOnlyOnDefinition"), `${name}：说了一句`);
    }
    eq(JSON.stringify(doc.reader.find(OWNER, [])), before, "一格没写");
    api.runGesture([{ name: "document.part.set_property", args: { owner: OWNER, parts: [PART], property: "hidden", value: { value: true } } }] as Call[]);
    assert(!api.lastComments().some((c) => c.code === "propertyOnlyOnDefinition"), "别的 property 照常写");
  });
});

describe("交给显示的几何记下每一格是第几次出现（2026-12-10，选中的标记只亮一半）", () => {
  it("没有修改器 = 不交 copies；开了 mirror = 两次出现，三角形、线、点各自一半是第 0 次、一半是第 1 次（镜像面上的点、线只有第 0 次）", async () => {
    const { displayGeometriesOf } = await import("../src/derived-data/of-document.ts");
    const { doc, api } = fresh();
    api.runGesture([box([2, 0, 0])]);
    const plain = displayGeometriesOf(doc).geometry(G)!;
    eq(plain.copies, undefined, "没有修改器不交 copies"); eq(plain.tris.copy, undefined, "三角形不带 copy");
    api.runGesture(addModifierCalls(G, "mirror", MOD, { axis: "x" }, "positive") as unknown as Call[]);
    const g = displayGeometriesOf(doc).geometry(G)!;
    eq(g.copies?.length, 2, "两次出现"); eq(g.copies?.[0], null, "第 0 个 = 存着的那一次");
    const tally = (c: Int32Array | undefined) => { const n = [0, 0]; for (const x of c ?? []) n[x]++; return n; };
    const t = tally(g.tris.copy), l = tally(g.lines.copy), p = tally(g.points.copy);
    eq(t[0], t[1], "三角形两半一样多"); assert(t[0] > 0, "有三角形");
    eq(l[0], l[1], "线两半一样多（这个方块不碰镜像面）"); eq(p[0], p[1], "点两半一样多");
    // 同一个行号的两格：一格第 0 次、一格第 1 次
    const seen = new Map<number, number[]>();
    g.points.point.forEach((r, i) => { const a = seen.get(r) ?? []; a.push(g.points.copy![i]); seen.set(r, a); });
    for (const [r, a] of seen) eq(a.slice().sort().join(","), "0,1", `点 ${r} 的两次出现`);
  });
});
