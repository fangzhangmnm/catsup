// test/expansion.test.ts —— 大刀第十刀第 1 段：走法搬到新的线上（lib/expansion）。施工单 ai-docs/20261121-big-knife-workorder.md「第十刀」测试第 1、2、3、7 条。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀）。上一代走法的老测试改名为 expansion-previous.test.ts，测留给显示的那份。
// 只经 lib/expansion/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts（夹具 asset-workpiece-kit.ts）。样本全是这里手写的新的，不拿老文件。
// 笨办法（第 1 条）：测试里自己递归一遍——读 parts、认不认得出、盖不盖、藏 / 锁 / 层往下传、找不到、绕回来；矩阵的式子照同一个写法（逐位比要同样的运算先后）。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc, AssetReader, AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import type { Json, WritePass } from "../lib/undo/index.ts";
import { effectiveProperty, partsOf, walk, walkAll, type Answer } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";

const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;   // 部件的 guid
type Doc = { [k: string]: Json };

// ---- 笨办法 ----
const isObj = (v: unknown): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const fin3 = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));
/** 测试自己的 transform 读法：只认 position / scale（三个有限的数）、rotation（恰好 axis 三个数 + angle 一个数）；别的键、别的样子 = 整个认不出。 */
function localOf(v: Json | undefined): number[] {
  let R = [1, 0, 0, 0, 1, 0, 0, 0, 1], S = [1, 1, 1], T = [0, 0, 0];
  let ok = isObj(v);
  if (ok) {
    for (const k of Object.keys(v as object)) {
      const x = (v as Doc)[k];
      if ((k === "position" || k === "scale") && fin3(x)) continue;
      if (k === "rotation" && isObj(x) && Object.keys(x).length === 2 && fin3(x.axis) && typeof x.angle === "number" && Number.isFinite(x.angle)) continue;
      ok = false;
    }
  }
  if (ok) {
    const t = v as Doc;
    if (t.position) T = (t.position as number[]).slice();
    if (t.scale) S = (t.scale as number[]).slice();
    if (t.rotation) {
      const r = t.rotation as Doc, [a0, a1, a2] = r.axis as number[], n = Math.hypot(a0, a1, a2), u0 = a0 / n, u1 = a1 / n, u2 = a2 / n;
      const th = ((r.angle as number) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), q = 1 - c;
      R = [c + u0 * u0 * q, u0 * u1 * q - u2 * s, u0 * u2 * q + u1 * s, u1 * u0 * q + u2 * s, c + u1 * u1 * q, u1 * u2 * q - u0 * s, u2 * u0 * q - u1 * s, u2 * u1 * q + u0 * s, c + u2 * u2 * q];
    }
  }
  return [R[0] * S[0], R[1] * S[1], R[2] * S[2], T[0], R[3] * S[0], R[4] * S[1], R[5] * S[2], T[1], R[6] * S[0], R[7] * S[1], R[8] * S[2], T[2]];
}
const I34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function mul(M: number[], l: number[]): number[] {
  const o = new Array<number>(12);
  for (let i = 0; i < 12; i += 4) {
    const [x0, x1, x2, x3] = [M[i], M[i + 1], M[i + 2], M[i + 3]];
    o[i] = x0 * l[0] + x1 * l[4] + x2 * l[8] + 0; o[i + 1] = x0 * l[1] + x1 * l[5] + x2 * l[9] + 0;
    o[i + 2] = x0 * l[2] + x1 * l[6] + x2 * l[10] + 0; o[i + 3] = x0 * l[3] + x1 * l[7] + x2 * l[11] + x3;
  }
  return o;
}
/** 这样东西的部件；认不出 / 没有 = null（不往下）。 */
function bruteParts(d: Doc | undefined): Doc[] | null {
  if (!d || !has(d, "parts")) return null;
  const L = d.parts;
  if (!Array.isArray(L)) return null;
  for (const it of L) {
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.asset) || J(Object.keys(it.asset)) !== '["ref"]' || typeof it.asset.ref !== "string") return null;
    if (has(it, "override") && !isObj(it.override)) return null;
  }
  return L as Doc[];
}
const pick = (ov: Json | undefined, own: Doc | undefined, k: string): Json | undefined => (isObj(ov) && has(ov, k) ? ov[k] : own?.[k]);
type Row = ReturnType<typeof walkAll>[number];
function brute(r: AssetReader, root: Guid): Row[] {
  const out: Row[] = [];
  const go = (owner: Guid | null, item: Doc | null, asset: Guid, M0: number[], h0: boolean, l0: boolean, y0: Guid | null, anc: Guid[], path: Guid[]): void => {
    const a = (r.find(asset, []) as AssetDoc | undefined) as Doc | undefined, ov = item?.override;
    const M = mul(M0, localOf(pick(ov, a, "transform")));
    const disp = pick(ov, a, "display"), ed = pick(ov, a, "edit");
    const hidden = h0 || (isObj(disp) && disp.hidden === true), locked = l0 || (isObj(ed) && ed.locked === true);
    const own = isObj(disp) && isObj(disp.layer) && J(Object.keys(disp.layer)) === '["ref"]' && typeof disp.layer.ref === "string" ? disp.layer.ref : null;
    const layer = own ?? y0, looped = anc.includes(asset);
    out.push({ path, owner, part: item ? (item.guid as Guid) : null, asset, matrix: M, hidden, locked, layer, missing: !a, looped });
    if (looped) return;
    for (const it of bruteParts(a) ?? []) go(asset, it, (it.asset as Doc).ref as Guid, M, hidden, locked, layer, [...anc, asset], [...path, it.guid as Guid]);
  };
  go(null, null, root, I34, false, false, null, [], []);
  return out;
}
/** 两份对：路径、谁、矩阵逐位（Object.is）、旗子。 */
function same(got: Row[], want: Row[], what: string): void {
  eq(got.length, want.length, `${what}: 物体个数`);
  for (let i = 0; i < want.length; i++) {
    const g = got[i], w = want[i], tag = `${what} #${i} ${w.path.map((x) => x.slice(-3)).join("/")}`;
    eq(J([g.path, g.owner, g.part, g.asset, g.hidden, g.locked, g.layer, g.missing, g.looped]), J([w.path, w.owner, w.part, w.asset, w.hidden, w.locked, w.layer, w.missing, w.looped]), tag);
    for (let k = 0; k < 12; k++) if (!Object.is(g.matrix[k], w.matrix[k])) throw new Error(`${tag}: matrix[${k}] ${g.matrix[k]} != ${w.matrix[k]}`);
  }
}

// ---- 样本 ----
function rig() {
  const k = fresh();
  const L = (n: number, props: Doc = {}) => k.aw.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...props });
  return { k, L, r: k.aw.reader };
}
const part = (p: number, asset: Guid, override?: Doc, extra: Doc = {}): Doc => ({ guid: P(p), asset: { ref: asset }, ...(override ? { override } : {}), ...extra });
const tf = (x: number, y = 0, z = 0): Doc => ({ position: [x, y, z] });
const LAYER_A = gid(0xa1), LAYER_B = gid(0xa2);

/** 手写的一个场景：每一种情况都有一个。根 = 1。 */
function handScene() {
  const s = rig(), { L } = s;
  L(1, { transform: { position: [1, 2, 3], rotation: { axis: [0, 0, 1], angle: 30 } }, display: { layer: { ref: LAYER_A } }, parts: [
    part(1, gid(2), { transform: tf(5) }),                                                   // 一层：盖了 transform
    part(2, gid(2), { transform: { rotation: { axis: [1, 1, 0], angle: 45 }, scale: [2, 2, 2] }, display: { hidden: true } }),   // 同一样东西摆两次
    part(3, gid(3)),                                                                          // 三层往下
    part(4, gid(0xff)),                                                                       // 找不到
    part(5, gid(4), { transform: { position: [1, 2] } }),                                     // 盖的 transform 认不出 = 当没写（不退回自己的）
    part(6, gid(5)), part(7, gid(6)), part(8, gid(7)),                                        // 三种认不出的 parts
    part(9, gid(8), { edit: { locked: true }, display: { layer: { ref: LAYER_B } } }),       // 锁、层往下传
    part(10, gid(1)),                                                                         // 摆自己 = 绕回来
  ] });
  L(2, { transform: tf(0, 7), display: { hidden: false }, parts: [part(20, gid(9))] });
  L(3, { transform: { scale: [1, 3, 1] }, parts: [part(30, gid(10), { transform: tf(0, 0, 4) })] });
  L(10, { parts: [part(40, gid(11), undefined, { 别的键: 1 })] });
  L(11, { transform: { rotation: { axis: [0, 1, 0], angle: -90 } }, edit: { locked: false }, parts: [] });
  L(4, { transform: tf(9, 9, 9) });
  L(5, { parts: { not: "a list" } });
  L(6, { parts: [part(50, gid(2)), { guid: P(51), asset: { ref: gid(2), extra: 1 } }] });       // 有一项的 asset 多一个键 = 整张认不出
  L(7, { parts: [part(52, gid(2), { transform: tf(1) }), { guid: P(53), asset: { ref: gid(2) }, override: [1] }] });   // override 不是字典
  L(8, { parts: [part(60, gid(12)), part(61, gid(12), { display: { hidden: true, layer: { ref: LAYER_A } } })] });
  L(9, { display: { layer: "坏的" }, edit: { locked: "yes" } });
  L(12, { parts: [part(70, gid(13))] });
  L(13, { parts: [part(71, gid(12))] });                                                    // 12 ↔ 13 两层的圈
  return s;
}

/** 随机的一群东西（可能有圈、找不到的、认不出的、各种盖）。 */
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function randomScene(seed: number) {
  const s = rig(), R = rng(seed), n = 3 + Math.floor(R() * 5);
  const num = () => Math.round((R() * 8 - 4) * 4) / 4 + (R() < 0.2 ? R() * 1e-3 : 0);
  const someTf = (): Json => {
    const x = R();
    if (x < 0.15) return { position: [num(), num()] };                 // 认不出
    if (x < 0.25) return "坏的";
    const t: Doc = {};
    if (R() < 0.7) t.position = [num(), num(), num()];
    if (R() < 0.5) t.rotation = { axis: [num() || 1, num(), num()], angle: num() * 20 };
    if (R() < 0.4) t.scale = [num() || 1, num() || 1, num() || 1];
    return t;
  };
  const someDisp = (): Json => ({ ...(R() < 0.4 ? { hidden: R() < 0.6 } : {}), ...(R() < 0.4 ? { layer: R() < 0.8 ? { ref: gid(0xa0 + Math.floor(R() * 3)) } : { ref: 5 } } : {}) });
  let pn = 0;
  for (let i = 1; i <= n; i++) {
    const d: Doc = {};
    if (R() < 0.6) d.transform = someTf();
    if (R() < 0.4) d.display = someDisp();
    if (R() < 0.3) d.edit = { locked: R() < 0.5 };
    const kind = R();
    if (kind < 0.08) d.parts = "坏的";
    else if (kind < 0.85) {
      const L: Doc[] = [], m = Math.floor(R() * 4);
      for (let j = 0; j < m; j++) {
        const asset = R() < 0.1 ? gid(0xfe) : gid(1 + Math.floor(R() * n));
        const ov: Doc = {};
        if (R() < 0.4) ov.transform = someTf();
        if (R() < 0.3) ov.display = someDisp();
        if (R() < 0.2) ov.edit = { locked: R() < 0.5 };
        L.push(part(++pn, asset, R() < 0.7 ? ov : undefined));
      }
      if (R() < 0.05) L.push({ guid: P(++pn), asset: gid(1) });   // 一项认不出
      d.parts = L;
    }
    s.L(i, d);
  }
  return s;
}

describe("第十刀测试第 1 条：走法和笨办法对（路径、矩阵逐位、藏、锁、层、找不到、绕回来）", () => {
  it("空的、一层、三层、同一样东西摆两次、圈（自己、两层）、找不到、三种认不出的 parts、盖 transform / display / edit、盖的 transform 认不出、藏锁层往下传", () => {
    const { r } = handScene();
    const got = walkAll(r, gid(1)), want = brute(r, gid(1));
    same(got, want, "手写的");
    const at = (path: number[]) => got.find((o) => J(o.path) === J(path.map(P)))!;
    // 几样逐个钉住：笨办法和走法同时错的时候也看得出来
    eq(J(at([]).matrix), J(mul(I34, localOf({ position: [1, 2, 3], rotation: { axis: [0, 0, 1], angle: 30 } }))), "根自己的 transform 算进去");
    eq(J(at([]).matrix.slice(3, 12).filter((_, i) => i % 4 === 0)), "[1,2,3]", "根的平移");
    eq(J([at([4]).missing, at([4]).asset]), J([true, gid(0xff)]), "找不到");
    eq(J(at([5]).matrix), J(at([]).matrix), "盖的 transform 认不出 = 不动（不退回它自己的 9,9,9）");
    eq(J([6, 7, 8].map((p) => got.filter((o) => o.path[0] === P(p)).length)), "[1,1,1]", "三种认不出的 parts：都没有孩子");
    eq(J([partsOf(r, gid(5)), partsOf(r, gid(6)), partsOf(r, gid(7))]), J(["unreadable", "unreadable", "unreadable"]), "partsOf 说认不出");
    eq(J(partsOf(r, gid(4))), "[]", "没有 parts 键 = 空的");
    eq(J(partsOf(r, gid(0xff))), "[]", "东西不在 = 空的");
    eq(at([10]).looped, true, "摆自己 = 绕回来");
    eq(J(got.filter((o) => o.looped).map((o) => o.path.map((x) => x.slice(-2)).join("/"))), J(["09/3c/46/47", "09/3d/46/47", "0a"]), "两层的圈：12 → 13 → 12 绕回来");
    eq(J([at([2]).hidden, at([2, 20]).hidden, at([1]).hidden]), "[true,true,false]", "藏往下传；没藏的那一份不受影响");
    eq(J([at([9]).locked, at([9, 60]).locked, at([9]).layer, at([9, 60]).layer, at([9, 61]).layer]), J([true, true, LAYER_B, LAYER_B, LAYER_A]), "锁往下传；层自己有用自己的、没有跟上一级");
    eq(J([at([]).layer, at([1]).layer, at([2, 20]).layer, at([3, 30, 40]).locked]), J([LAYER_A, LAYER_A, LAYER_A, false]), "层从根传下来；认不出的层 = 没写");
    eq(J([at([3, 30, 40]).owner, at([3, 30, 40]).part, at([3, 30, 40]).asset, at([3]).owner, at([]).owner, at([]).part]), J([gid(10), P(40), gid(11), gid(1), null, null]), "owner = 上一级摆的那样东西；根 = null");
  });
  it("空的：只有根一个", () => {
    const { r, L } = rig();
    L(1, {});
    same(walkAll(r, gid(1)), brute(r, gid(1)), "没有 parts");
    L(2, { parts: [] });
    same(walkAll(r, gid(2)), brute(r, gid(2)), "parts 是空的");
    eq(walkAll(r, gid(0xff)).length, 1, "根找不到：也问一次");
    eq(walkAll(r, gid(0xff))[0].missing, true, "根找不到 = missing");
  });
  it("随机 600 份：和笨办法对", () => {
    let objects = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const { r } = randomScene(seed);
      const got = walkAll(r, gid(1));
      same(got, brute(r, gid(1)), `种子 ${seed}`);
      objects += got.length;
    }
    assert(objects > 1200, `一共走了 ${objects} 个物体`);
  });
  it("effectiveProperty：盖了用盖的（整个为单位），没盖用它摆的那样东西自己的；认不出的 parts / 没有这个部件 = 当没盖", () => {
    const { r } = handScene();
    eq(J(effectiveProperty(r, gid(1), P(1), gid(2), "transform")), J(tf(5)), "盖的 transform");
    eq(J(effectiveProperty(r, gid(1), P(3), gid(3), "transform")), J({ scale: [1, 3, 1] }), "没盖 = 自己的");
    eq(J(effectiveProperty(r, gid(1), P(2), gid(2), "display")), J({ hidden: true }), "display 整个替换，不往里补");
    eq(J(effectiveProperty(r, gid(7), P(52), gid(2), "transform")), J(tf(0, 7)), "owner 的 parts 认不出 = 当没盖");
    eq(J(effectiveProperty(r, gid(1), P(99), gid(2), "transform")), J(tf(0, 7)), "没有这个部件 = 当没盖");
    eq(J(effectiveProperty(r, null, null, gid(1), "display")), J({ layer: { ref: LAYER_A } }), "根");
    eq(effectiveProperty(r, gid(1), P(1), gid(2), "没有的"), undefined, "都没有 = undefined");
  });
  it("三种回答：跳过那一枝一个都不来；全停后面一个都不来；往下是深度优先、孩子照部件的先后", () => {
    const { r } = handScene();
    const seen = (f: (p: string) => Answer) => { const out: string[] = []; walk(r, gid(3), (o) => { const p = o.path().map((x) => x.slice(-2)).join("/"); out.push(p); return f(p); }); return out; };
    eq(J(seen(() => "descend")), J(["", "1e", "1e/28"]), "三层");
    eq(J(seen((p) => (p === "1e" ? "skip" : "descend"))), J(["", "1e"]), "跳过");
    eq(J(seen(() => "stop")), J([""]), "根上就停");
    const { r: r2 } = handScene(), order: string[] = [];
    walk(r2, gid(1), (o) => { order.push(o.path().map((x) => x.slice(-2)).join("/")); return o.depth === 0 || o.path()[0] === P(3) ? "descend" : "skip"; });
    eq(J(order), J(["", "01", "02", "03", "03/1e", "03/1e/28", "04", "05", "06", "07", "08", "09", "0a"]), "孩子照部件的先后");
    let n = 0;
    walk(r2, gid(1), (o) => (++n, o.path().join("") === P(3) ? "stop" : "descend"));
    eq(n, 1 + 2 * 2 + 1, "停在第三个部件：前面两个各带一个孩子");
  });
});

describe("第十刀测试第 2 条：into——一千个兄弟里只有一个通到要找的，别的只读它自己那一项、从不读它摆的那样东西", () => {
  it("包一层读的面数每样东西被问了几次", () => {
    const { r, L } = rig(), N = 1000, HIT = 617, TARGET = gid(5000), MID = gid(2000 + HIT);
    const ps: Doc[] = [];
    for (let i = 0; i < N; i++) {
      ps.push(part(i + 1, gid(2000 + i), { transform: tf(i) }));
      L(2000 + i, { transform: tf(0, i), parts: [i === HIT ? part(20000, TARGET, { transform: tf(0, 0, 1) }) : part(10000 + i, gid(4000 + i))] });
      if (i !== HIT) L(4000 + i, {});
    }
    L(1, { parts: ps });
    L(5000, { transform: tf(3) });
    const asked = new Map<string, number>();
    const note = (g: unknown) => { const k = String(g); asked.set(k, (asked.get(k) ?? 0) + 1); };
    const spy: AssetReader = {
      has: (g) => (note(g), r.has(g)), guids: () => r.guids(), find: (g, p) => (note(g), r.find(g, p)),
      domains: (g) => (note(g), r.domains(g)), table: (g, k) => (note(g), r.table(g, k)), blob: (g) => (note(g), r.blob(g)), tableNotes: (g) => (note(g), r.tableNotes(g)),
    };
    const visits: string[] = [], intoAsked: string[] = [];
    walk(spy, gid(1), (o) => { visits.push(o.asset); return "descend"; }, { into: (asset) => (intoAsked.push(asset), asset === MID || asset === TARGET) });
    eq(J(visits), J([gid(1), MID, TARGET]), "只到了根、通的那一个、要找的");
    eq(intoAsked.length, N + 1, "每个孩子问一次（根不问）");
    for (let i = 0; i < N; i++) if (i !== HIT) assert(!asked.has(gid(2000 + i)) && !asked.has(gid(4000 + i)), `兄弟 ${i} 摆的那样东西被读了`);
    eq(J([...asked.keys()].sort()), J([gid(1), MID, TARGET].sort()), "读的面只被问过这三样");
    eq(J([...asked.values()]), "[1,1,1]", "每样东西读一次");
    const got = walkAll(r, gid(1)).find((o) => o.asset === TARGET)!;
    let only: number[] = [];
    walk(r, gid(1), (o) => { if (o.asset === TARGET) only = Array.from(o.matrix); return "descend"; }, { into: (asset) => asset === MID || asset === TARGET });
    eq(J(only), J(got.matrix), "挡掉别的不改通的那一枝的矩阵");
  });
  it("into 答 false：那个孩子连同下面都不问 onObject", () => {
    const { r } = handScene(), out: string[] = [];
    walk(r, gid(1), (o) => { out.push(o.path().map((x) => x.slice(-2)).join("/")); return o.looped ? "skip" : "descend"; }, { into: (asset) => asset !== gid(3) && asset !== gid(2) });
    assert(!out.some((p) => p.startsWith("01") || p.startsWith("02") || p.startsWith("03")), "摆 2、3 的部件和它们下面都没来");
    assert(out.includes("09/3c") && out.includes("04"), "别的照走");
  });
});

describe("第十刀测试第 3 条：一步开着时走，走到的是那一刻的样子", () => {
  it("直接写的手势里改摆放、加部件、拿掉一样东西：走出来是新的；取消之后是原来的", () => {
    const { k, L, r } = rig();
    L(1, { parts: [part(1, gid(2), { transform: tf(1) })] });
    L(2, { parts: [part(2, gid(3))] });
    L(3, {});
    const before = walkAll(r, gid(1));
    same(before, brute(r, gid(1)), "开始");
    const x = k.aw.gestures.begin({ label: "t", direct: true });
    const w: AssetWriter = k.aw.writer, p: WritePass = x.pass;
    w.put(p, gid(1), ["parts"], [P(1)], [tf(5)], { by: "guid", sub: ["override", "transform"] });
    w.insert(p, gid(2), ["parts"], [part(3, gid(3), { display: { hidden: true } })], { by: "guid" });
    w.remove(p, gid(3));
    const mid = walkAll(r, gid(1));
    same(mid, brute(r, gid(1)), "一步开着");
    eq(J(mid.map((o) => [o.path.length, o.missing, o.hidden])), J([[0, false, false], [1, false, false], [2, true, false], [2, true, true]]), "新加的部件、拿掉的东西都看见了");
    eq(mid[1].matrix[3], 5, "改了的摆放");
    x.cancel();
    same(walkAll(r, gid(1)), before, "取消之后");
  });
});

describe("第十刀测试第 7 条：守卫——lib/expansion 往外只 import type 两个出口", () => {
  it("非测试文件往文件夹外只许 import type asset-workpiece、undo、命令登记册（第十八刀）的出口；不碰 lib/workpiece、lib/undo-tables、lib/commands、src/", () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync("lib/expansion").filter((x) => x.endsWith(".ts") && !x.endsWith(".test.ts"))) {
      const src = fs.readFileSync(`lib/expansion/${f}`, "utf8");
      for (const m of src.matchAll(/^\s*(import|export)\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)) {
        const spec = m[3], typeOnly = !!m[2];
        if (spec.startsWith("./")) continue;
        // 大刀第十三刀（改）：lib/expansion → lib/dependency 是线里对线里（分摆和提到读依赖图），也只许 import type 它的出口
        if ((spec === "../asset-workpiece/index.ts" || spec === "../undo/index.ts" || spec === "../dependency/index.ts") && typeOnly) continue;
        // 大刀第十六刀第 3 节：算出来的表的公共零件 lib/derived 的出口（第十四刀的 lib/dependency/derived.ts 搬到这里了）
        if (spec === "../derived/index.ts") continue;
        // 大刀第十五刀第 2 节：什么算引用、改指只在 lib/dependency/refs.ts（复制一组用这里的 repoint）
        if (spec === "../dependency/refs.ts") continue;
        // 大刀第十八刀第 2 节：部件命令经命令的登记册登记，只许 import type 它的出口
        if (spec === "../command-registry/index.ts" && typeOnly) continue;
        bad.push(`lib/expansion/${f}: ${m[0].trim()}`);
      }
      for (const m of src.matchAll(/import\(\s*["']([^"']+)["']/g)) bad.push(`lib/expansion/${f}: dynamic import ${m[1]}`);
      if (/lib\/workpiece|undo-tables|lib\/commands|\.\.\/\.\.\/src\//.test(src.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n"))) bad.push(`lib/expansion/${f}: 提到了不许碰的库`);
    }
    eq(bad.join("\n"), "");
  });
  it("读摆放只经 placement.ts：别的文件里没有 \"transform\" 这个字、不读 .transform", () => {
    const bad: string[] = [];
    for (const f of fs.readdirSync("lib/expansion").filter((x) => x.endsWith(".ts") && x !== "placement.ts")) {
      fs.readFileSync(`lib/expansion/${f}`, "utf8").split("\n").forEach((l, i) => {
        if (/^\s*(\/\/|\*|\/\*\*)/.test(l)) return;
        if (/["'`]transform["'`]|\.transform\b|\[\s*["']transform/.test(l)) bad.push(`lib/expansion/${f}:${i + 1}: ${l.trim().slice(0, 120)}`);
      });
    }
    eq(bad.join("\n"), "");
  });
});
