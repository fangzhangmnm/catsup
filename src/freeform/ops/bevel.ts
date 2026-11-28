// src/freeform/ops/bevel.ts —— 倒角：倒边（Ctrl+B）、倒点（Ctrl+Shift+B）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件）。user 11-28 没回倒角做多大之前，照我提的「选项一」做：照 Blender 的做法写最常用的那一块，做不了的说一句、不悄悄做错。
//
// 和 Blender（source/blender/bmesh/tools/bmesh_bevel.cc）一样的骨架：
//   · 只倒两边都是面、两头都是围满一圈面的点（BevVert 要能排出一圈）；不行的边跳过、说一句。
//   · 每个被倒的边的端点（BevVert）绕一圈排好角；每个角换成新的点（BoundVert）：两边都倒 = 面里离两条边都是宽度的那一点（offset_meet）；
//     只倒一边 = 沿不倒的那条边滑到离倒的那条宽度的地方（offset_on_edge_between / 滑点）；滑点用「分边」做，不倒的那条边上的值跟着留下来。
//   · 碰到的面重建（bev_rebuild_polygon：照着原面建一张新的、删掉原面）。
//   · 每条倒的边长一条倒角带（bevel_build_edge_polygons），段数 > 1 = 截面是圆的（有理二次曲线，90° 时是正圆弧）。
//   · 宽度 = 「偏移」那种量法（新边到原来那条边的距离，量在面里；Blender 的 Offset，菜单默认）。
// 和 Blender 不一样（报 user，user 11-28 选项一说了先这样）：
//   · 角上的洞（几条倒角带在一个点上围出来的）补一张面；Blender 在三条以上倒边、段数 > 1 时补的是一片按段数细分的圆顶（build_vmesh 的 adj / tri_corner），这里没有。
//   · 宽度太宽：这里按「滑点、交点最多走到所在那条边的 49%」夹住，夹了说一句；Blender 的 clamp_overlap 量法不一样（更细）。
//   · 截面形状只有一种（Blender 的 profile = 0.5），没有自定义截面、没有 miter、没有「按百分比 / 深度 / 宽度」那几种量法。
//   · 一条倒边的末端、点上不止三条边、段数 1 时洞并进倒角带（Blender 在这里也是一张面，形状相同）。
// 算法里不写任何列名：圆角中间的那几条纵向边交回去（smoothEdges），写成「平滑」是命令那一层（胶水）的事。
import type { EditMesh, FaceHow } from "../kernel/edit-mesh.ts";

type V3 = [number, number, number];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: readonly number[], s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: readonly number[]): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: readonly number[]): V3 => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

export interface BevelResult {
  /** 新长出来的面（倒角带 + 角上的补片），照建的先后。 */
  readonly faces: readonly number[];
  /** 圆角中间的纵向边（段数 > 1 时；胶水写成平滑）。 */
  readonly smoothEdges: readonly number[];
  /** 实际用的宽度（米）；被夹过 = 比要的小。 */
  readonly width: number;
  readonly clamped: boolean;
  /** 没倒的边 / 点（不是两边都是面、端点四周没围满一圈面）。 */
  readonly skipped: number;
}

/** 一个点在一张面上的角：环里 x → v → y，ea = (x, v)、eb = (v, y)。 */
interface FanCorner { readonly f: number; readonly ea: number; readonly eb: number }

/** v 四周照环绕的先后排好的角（下一张面 = 隔着 eb 的那张）；有一条边不是两张面、绕向不一致、蝴蝶结（一个点上两圈）= null。 */
function fanOf(A: EditMesh, v: number): FanCorner[] | null {
  const es = A.edgesOfPoint(v), cs = A.cornersOfPoint(v);
  if (!es.length || !cs.length) return null;
  for (const e of es) { const [a, b] = A.edgePoints(e); if (A.facesOnPair(a, b).length !== 2) return null; }
  const c0 = Math.min(...cs), out: FanCorner[] = [], seen = new Set<number>();
  let c = c0;
  while (!seen.has(c)) {
    seen.add(c);
    const pc = A.prevCorner(c), nc = A.nextCorner(c);
    out.push({ f: A.cornerFace(c), ea: A.cornerEdge(pc), eb: A.cornerEdge(c) });
    const across = A.cornersAcross(c);
    if (across.length !== 1 || A.cornerPoint(across[0]) !== A.cornerPoint(nc)) return null;   // 隔壁那张面在这条边上走同一个方向 = 绕向不一致
    c = A.nextCorner(across[0]);
    if (A.cornerPoint(c) !== v) return null;
  }
  return c === c0 && out.length === es.length && out.length === cs.length ? out : null;
}

/** 有理二次曲线：a → b，控制点 c；权重 = sin(∠acb / 2)（直角 = 正圆弧；共线 = 直线）。 */
function profilePoint(a: readonly number[], c: readonly number[], b: readonly number[], t: number): V3 {
  const ca = sub(a, c), cb = sub(b, c), la = len(ca), lb = len(cb);
  let w = 0;
  if (la > 1e-12 && lb > 1e-12) w = Math.sin(Math.acos(Math.max(-1, Math.min(1, dot(ca, cb) / (la * lb)))) / 2);
  const p = (1 - t) * (1 - t), q = 2 * w * t * (1 - t), r = t * t, d = p + q + r;
  return mul(add(add(mul(a, p), mul(c, q)), mul(b, r)), 1 / d);
}
function newell(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
  return unit(n);
}
/** 环里首尾相接的重复点去掉。 */
function dedupeRing(r: readonly number[]): number[] {
  const out: number[] = [];
  for (const x of r) if (out[out.length - 1] !== x) out.push(x);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}
/** 洞的一圈：去掉连着的重复和来回的尖刺（a b a → a）；剩下不到三个 = 没有洞。 */
function reduceCycle(c0: readonly number[]): number[] {
  let c = dedupeRing(c0);
  for (let changed = true; changed && c.length >= 3;) {
    changed = false;
    for (let i = 0; i < c.length; i++) {
      const n = c.length;
      if (c[(i - 1 + n) % n] === c[(i + 1) % n]) {
        const a = i, b = (i + 1) % n;
        if (a > b) { c.splice(a, 1); c.splice(b, 1); } else { c.splice(b, 1); c.splice(a, 1); }
        c = dedupeRing(c); changed = true; break;
      }
    }
  }
  return c.length >= 3 ? c : [];
}
/** 有没有一张活着的面在 p → q 上走这个方向。 */
function hasDirected(A: EditMesh, p: number, q: number): boolean {
  for (const f of A.facesOnPair(p, q)) { const r = A.ringPoints(f), i = r.indexOf(p); if (i >= 0 && r[(i + 1) % r.length] === q) return true; }
  return false;
}
/** 补片要和四周的面反着走：碰到第一条已经有面同向走过的边 = 整个倒过来。 */
function orientPatch(A: EditMesh, ring: number[]): number[] {
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    if (hasDirected(A, p, q)) return [...ring].reverse();
    if (hasDirected(A, q, p)) return ring;
  }
  return ring;
}

/**
 * 沿边滑（滑点 / 倒点的切点）：每个请求 = 在边 e 上、离 v 那一头 d 米处切一刀。一条边两头都要切 = 先切 v 小的那头、再在剩下那一截上切另一头。
 * 用「分边」：原来那条边的值两半都留着。交回 "v|e" → 新点；和 v 到新点那一小截边（之后没人用就删）。
 */
function slideAlong(A: EditMesh, reqs: ReadonlyMap<number, readonly { readonly v: number; readonly d: number }[]>): { at: Map<string, number>; stubs: number[] } {
  const at = new Map<string, number>(), stubs: number[] = [];
  for (const e of [...reqs.keys()].sort((a, b) => a - b)) {
    const rs = [...reqs.get(e)!].sort((a, b) => a.v - b.v);
    let near: number | null = null;   // 上一刀切出来的点（这条边剩下那一截的一头）
    for (const { v, d } of rs) {
      const cur: number = near === null ? e : A.edgeRowsOfPair(near, v)[0];   // 第二刀：剩下那一截 = 上一刀的点到这一头
      const [c0, c1] = A.edgePoints(cur), L = len(sub(A.pointAt(c1), A.pointAt(c0)));
      const t = c0 === v ? d / L : 1 - d / L;
      const s: number = A.splitEdges([{ edge: cur, t }])[0];
      at.set(`${v}|${e}`, s);
      near = s;
    }
  }
  for (const [k, s] of at) { const v = Number(k.split("|")[0]), r = A.edgeRowsOfPair(v, s); if (r.length) stubs.push(r[0]); }
  return { at, stubs };
}

/** 重建碰到的面（bev_rebuild_polygon）：照着原面建新的一圈、删掉原面；一圈没变的不动。新的一圈不成样子（不到三个点、点重复）= 抛（命令那一层整条撤）。 */
function rebuild(A: EditMesh, rings: ReadonlyMap<number, number[]>): void {
  const fs: number[] = [], rs: number[][] = [];
  for (const [f, r] of [...rings].sort((a, b) => a[0] - b[0])) {
    if (r.length < 3 || new Set(r).size !== r.length) throw new Error(`bevel: face ${f} would become invalid`);
    const cur = A.ringPoints(f);
    if (cur.length === r.length && cur.every((p, i) => p === r[i])) continue;
    fs.push(f); rs.push(r);
  }
  if (!fs.length) return;
  A.buildFaces(rs, fs.map((f): FaceHow => ({ from: f })));
  A.deleteFaces(fs);
}

/** 倒边（Blender bmo_bevel，affect = edges）。width（米）、segments 1–64。边不是活的、给了两遍 = 命令那一层查。 */
export function bevelEdges(A: EditMesh, edges: readonly number[], width: number, segments = 1): BevelResult {
  const s = Math.max(1, Math.min(64, Math.round(segments)));
  const B = new Set(edges.filter((e) => { const [a, b] = A.edgePoints(e); return A.facesOnPair(a, b).length === 2; }));
  const fans = new Map<number, FanCorner[]>(), bad = new Set<number>();
  for (let again = true; again;) {   // 端点排不出一圈 = 这个点上的倒边都不倒（拿掉以后别的点可能又不用倒了，再过一遍）
    again = false;
    for (const e of [...B].sort((a, b) => a - b)) for (const v of A.edgePoints(e)) {
      if (fans.has(v) || bad.has(v)) continue;
      const fan = fanOf(A, v);
      if (fan) fans.set(v, fan); else { bad.add(v); for (const e2 of A.edgesOfPoint(v)) if (B.delete(e2)) again = true; }
    }
  }
  for (const v of [...fans.keys()]) if (!A.edgesOfPoint(v).some((e) => B.has(e))) fans.delete(v);
  const skipped = edges.length - B.size;
  const none = (clamped: boolean): BevelResult => ({ faces: [], smoothEdges: [], width: 0, clamped, skipped });
  if (!B.size || !(width > 0)) return none(false);

  const P = (v: number) => A.pointAt(v);
  const other = (e: number, v: number): number => { const [a, b] = A.edgePoints(e); return a === v ? b : a; };
  const dirOf = (v: number, e: number): V3 => unit(sub(P(other(e, v)), P(v)));
  const lenOf = (e: number): number => { const [a, b] = A.edgePoints(e); return len(sub(P(a), P(b))); };
  const isB = (e: number): boolean => B.has(e);

  // 每个滑点走多远（× 宽度）、每个交点的方向和距离（× 宽度）；一路收「最宽能到多少」
  let limit = width;
  const cap = (allowed: number, factor: number): void => { if (factor > 1e-9) limit = Math.min(limit, allowed / factor); };
  const slideF = new Map<string, number[]>(), meet = new Map<string, { dir: V3; f: number }>();
  for (const [v, fan] of fans) for (const c of fan) {
    const ua = dirOf(v, c.ea), ub = dirOf(v, c.eb), ba = isB(c.ea), bb = isB(c.eb);
    if (ba && bb) {
      const inward = unit(cross(newell(A, c.f), mul(ua, -1)));
      let bis = add(ua, ub);
      bis = len(bis) < 1e-9 ? inward : unit(bis);
      if (dot(bis, inward) < 0) bis = mul(bis, -1);   // 凹角：往面里那一侧
      const half = Math.acos(Math.max(-1, Math.min(1, dot(ua, ub)))) / 2, sh = Math.max(Math.sin(half), 1e-6);
      meet.set(`${v}|${c.f}`, { dir: bis, f: 1 / sh });
      cap(0.49 * Math.min(lenOf(c.ea), lenOf(c.eb)), Math.abs(Math.cos(half)) / sh);
    } else if (ba !== bb) {
      const eB = ba ? c.ea : c.eb, eN = ba ? c.eb : c.ea, uB = ba ? ua : ub, uN = ba ? ub : ua, sn = len(cross(uB, uN));
      if (sn < 0.05) continue;   // 不倒的边和倒的那条几乎在一条线上：滑不出宽度，这一侧不滑（倒角带在这里收成一点）
      const key = `${v}|${eN}`;
      (slideF.get(key) ?? slideF.set(key, []).get(key)!).push(1 / sn);
      cap(0.49 * lenOf(eB), dot(uB, uN) / sn);
    }
  }
  const slideFactor = new Map<string, number>();
  for (const [key, fs] of slideF) { const f = fs.reduce((a, b) => a + b, 0) / fs.length; slideFactor.set(key, f); cap(0.49 * lenOf(Number(key.split("|")[1])), f); }
  const w = Math.max(0, limit), clamped = w < width - 1e-12;
  if (!(w > 1e-12)) return none(true);

  // 改之前记下：碰到的面原来的一圈、每条倒边两侧哪张面在它上面走 a → b
  const vs = [...fans.keys()].sort((a, b) => a - b);
  const touched = new Set<number>(); for (const v of vs) for (const c of fans.get(v)!) touched.add(c.f);
  const before = new Map([...touched].map((f) => [f, A.ringPoints(f)] as const));
  const strips = [...B].sort((x, y) => x - y).map((e) => {
    const [a, b] = A.edgePoints(e), [fa, fb] = A.facesOnPair(a, b), r = before.get(fa)!, i = r.indexOf(a);
    const f1 = r[(i + 1) % r.length] === b ? fa : fb;
    return { e, a, b, f1, f2: f1 === fa ? fb : fa };
  });
  const kAt = new Map(vs.map((v) => [v, A.edgesOfPoint(v).filter(isB).length] as const));
  const centre = new Map(vs.map((v) => [v, P(v)] as const));

  // 新点：滑点（分边）、交点（凭空加）
  const reqs = new Map<number, { v: number; d: number }[]>();
  for (const [key, f] of slideFactor) { const [v, e] = key.split("|").map(Number); (reqs.get(e) ?? reqs.set(e, []).get(e)!).push({ v, d: w * f }); }
  const { at: slideV, stubs } = slideAlong(A, reqs);
  const meetKeys = [...meet.keys()].sort(), meetAt: number[] = [];
  for (const k of meetKeys) { const [v] = k.split("|").map(Number), m = meet.get(k)!, p = add(centre.get(v)!, mul(m.dir, w * m.f)); meetAt.push(p[0], p[1], p[2]); }
  const meetRows = meetKeys.length ? A.addPoints(meetAt) : [];
  const meetV = new Map(meetKeys.map((k, i) => [k, meetRows[i]] as const));
  const sv = (v: number, e: number): number => slideV.get(`${v}|${e}`) ?? v;
  const profiles = new Map<string, number[]>();
  /** v 处从 a 到 b 的截面点（含两头）；中间的点照 (v, 两头) 共用。 */
  const profile = (v: number, a: number, b: number): number[] => {
    if (s === 1 || a === b) return a === b ? [a] : [a, b];
    const lo = Math.min(a, b), hi = Math.max(a, b), key = `${v}|${lo}|${hi}`;
    let mids = profiles.get(key);
    if (!mids) {
      const pa = P(lo), pb = P(hi), c = centre.get(v)!, at: number[] = [];
      for (let j = 1; j < s; j++) at.push(...profilePoint(pa, c, pb, j / s));
      mids = A.addPoints(at); profiles.set(key, mids);
    }
    return [a, ...(a === lo ? mids : [...mids].reverse()), b];
  };

  // 每个角换成什么
  const R = new Map<string, number[]>();
  for (const v of vs) {
    const fan = fans.get(v)!;
    for (const c of fan) {
      const ba = isB(c.ea), bb = isB(c.eb);
      const r = ba && bb ? [meetV.get(`${v}|${c.f}`)!] : ba ? [sv(v, c.eb)] : bb ? [sv(v, c.ea)]
        : kAt.get(v) === 1 && fan.length === 3 ? profile(v, sv(v, c.ea), sv(v, c.eb))   // 点上三条边、一条倒边的末端：圆角截面落在这张端面上
          : [sv(v, c.ea), sv(v, c.eb)];
      R.set(`${v}|${c.f}`, r.filter((x, i) => i === 0 || r[i - 1] !== x));
    }
  }
  const cornerR = (v: number, f: number): number[] => R.get(`${v}|${f}`)!;
  // 截面的中间点要先建好（重建面时角上的一圈里可能就有它们）
  for (const { a, b, f1, f2 } of strips) { profile(a, cornerR(a, f1).at(-1)!, cornerR(a, f2)[0]); profile(b, cornerR(b, f1)[0], cornerR(b, f2).at(-1)!); }

  // 重建碰到的面
  const rings = new Map<number, number[]>();
  for (const [f, r] of before) rings.set(f, dedupeRing(r.flatMap((u) => (fans.has(u) ? cornerR(u, f) : [u]))));
  rebuild(A, rings);

  // 倒角带（照着挨着它的面 f1 的「跟旁边」的列）
  const out: number[] = [], smoothEdges: number[] = [], stripOf = new Map<number, number>();
  for (const { e, a, b, f1, f2 } of strips) {
    const ra1 = cornerR(a, f1), rb1 = cornerR(b, f1), rb2 = cornerR(b, f2), ra2 = cornerR(a, f2);
    const pa = profile(a, ra1.at(-1)!, ra2[0]), pb = profile(b, rb1[0], rb2.at(-1)!);
    const n = Math.max(pa.length, pb.length) - 1, quads: number[][] = [];
    for (let j = 0; j < n; j++) {
      const A0 = pa[Math.min(j, pa.length - 1)], A1 = pa[Math.min(j + 1, pa.length - 1)], B0 = pb[Math.min(j, pb.length - 1)], B1 = pb[Math.min(j + 1, pb.length - 1)];
      const ring = dedupeRing([B0, A0, A1, B1]);
      if (ring.length >= 3 && new Set(ring).size === ring.length) quads.push(ring);
    }
    const built = quads.length ? A.buildFaces(quads, quads.map(() => ({ near: f1 }))).faces : [];
    out.push(...built);
    if (built.length) stripOf.set(e, built[0]);
    if (s > 1) for (let j = 1; j < s && j < pa.length - 1 && j < pb.length - 1; j++) { const r = A.edgeRowsOfPair(pa[j], pb[j]); if (r.length) smoothEdges.push(r[0]); }
  }

  // 角上的洞
  for (const v of vs) {
    const fan = fans.get(v)!, cyc: number[] = [];
    fan.forEach((c, i) => {
      const r = cornerR(v, c.f), next = fan[(i + 1) % fan.length];
      cyc.push(...r);
      if (isB(c.eb)) cyc.push(...profile(v, r.at(-1)!, cornerR(v, next.f)[0]).slice(1, -1));
    });
    const hole = reduceCycle(cyc);
    if (!hole.length) continue;
    if (new Set(hole).size !== hole.length) throw new Error(`bevel: the corner at point ${v} is too tangled to patch`);
    const ring = orientPatch(A, hole), bEdges = fan.map((c) => c.ea).filter(isB);
    if (bEdges.length === 1 && s === 1) {   // 一条倒边的末端（点上四条边以上）：洞并进那条倒角带
      const strip = stripOf.get(bEdges[0]), merged = strip !== undefined && A.faceAlive(strip) ? mergeRing(A.ringPoints(strip), ring) : null;
      if (strip !== undefined && merged) {
        const f = A.buildFaces([merged], [{ near: fan[0].f }]).faces[0];
        A.deleteFaces([strip]);
        out[out.indexOf(strip)] = f;
        continue;
      }
    }
    out.push(A.buildFaces([ring], [{ near: fan[0].f }]).faces[0]);
  }

  // 原来的点、倒掉的边、滑点到原来的点那一小截：没人用了就删
  A.dropUnused(vs, [...B, ...stubs]);
  return { faces: out, smoothEdges, width: w, clamped, skipped };
}

/** 补片并进倒角带：倒角带走 q → p、补片走 p → q 的那条边去掉，两圈拼成一圈；找不到这样一条边、拼出来点重复 = null。 */
function mergeRing(strip: readonly number[], ring: readonly number[]): number[] | null {
  const n = strip.length;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], j = strip.indexOf(q);
    if (j < 0 || strip[(j + 1) % n] !== p) continue;
    const rot = [...ring.slice(i), ...ring.slice(0, i)];
    const fromP = [...strip.slice((j + 1) % n), ...strip.slice(0, (j + 1) % n)];
    const merged = [...fromP, ...rot.slice(2)];
    return new Set(merged).size === merged.length ? merged : null;
  }
  return null;
}

/** 倒点（Blender bmo_bevel，affect = vertices）：选的点在连着的每条边上离它 width 处切一刀，角换成一张补片。四周没围满一圈面的点跳过。 */
export function bevelVerts(A: EditMesh, points: readonly number[], width: number): BevelResult {
  const fans = new Map<number, FanCorner[]>();
  for (const v of [...points].sort((a, b) => a - b)) { const f = fanOf(A, v); if (f) fans.set(v, f); }
  const skipped = points.length - fans.size;
  if (!fans.size || !(width > 0)) return { faces: [], smoothEdges: [], width: 0, clamped: false, skipped };
  const other = (e: number, v: number): number => { const [a, b] = A.edgePoints(e); return a === v ? b : a; };
  let w = width;
  for (const v of fans.keys()) for (const e of A.edgesOfPoint(v)) { const [a, b] = A.edgePoints(e), L = len(sub(A.pointAt(a), A.pointAt(b))); w = Math.min(w, (fans.has(other(e, v)) ? 0.49 : 0.98) * L); }
  const clamped = w < width - 1e-12;
  const vs = [...fans.keys()];
  const touched = new Set<number>(); for (const v of vs) for (const c of fans.get(v)!) touched.add(c.f);
  const before = new Map([...touched].map((f) => [f, A.ringPoints(f)] as const));
  const reqs = new Map<number, { v: number; d: number }[]>();
  for (const v of vs) for (const e of A.edgesOfPoint(v)) (reqs.get(e) ?? reqs.set(e, []).get(e)!).push({ v, d: w });
  const { at: cut, stubs } = slideAlong(A, reqs);
  const corner = (v: number, f: number): number[] => { const c = fans.get(v)!.find((x) => x.f === f)!; return [cut.get(`${v}|${c.ea}`)!, cut.get(`${v}|${c.eb}`)!]; };
  const rings = new Map<number, number[]>();
  for (const [f, r] of before) rings.set(f, dedupeRing(r.flatMap((u) => (fans.has(u) ? corner(u, f) : [u]))));
  rebuild(A, rings);
  const out: number[] = [];
  for (const v of vs) {
    const fan = fans.get(v)!, cyc = dedupeRing(fan.flatMap((c) => corner(v, c.f)));
    if (cyc.length >= 3) out.push(A.buildFaces([orientPatch(A, cyc)], [{ near: fan[0].f }]).faces[0]);
  }
  A.dropUnused(vs, stubs);
  return { faces: out, smoothEdges: [], width: w, clamped, skipped };
}
