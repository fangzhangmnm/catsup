// 视线查询原型：先验「精确判定」本身对不对——拿产品的相机的投影另算一遍（点 distTo、边 distToSeg、面 = 裁过近平面的圈做点在多边形内）。Claude Opus 5.6 · 2026-12-21
import { FullScan } from "./exact.ts";
import { scene, SCENES } from "./scenes.ts";
import { RADIUS_PX, VP, crowded, queries, skimming } from "./view.ts";

let bad = 0, near = 0, total = 0, byRim = 0;
for (const name of SCENES) {
  const m = scene(name, 1500), scan = new FullScan(m), P = (i: number) => ({ x: m.P[3 * i], y: m.P[3 * i + 1], z: m.P[3 * i + 2] });
  for (const q of [...queries(m, 60, 5), ...crowded(m, 6, 6), ...skimming(m, 40, 7)]) {
    const h = scan.run(q), hp = new Set(h.points.subarray(0, h.np)), he = new Set(h.edges.subarray(0, h.ne)), hf = new Set(h.faces.subarray(0, h.nf)), c = q.cam;
    const say = (what: string, i: number, d: number, got: boolean): void => { total++; const want = d <= RADIUS_PX; if (want === got) return; if (Math.abs(d - RADIUS_PX) < 1e-6) near++; else { bad++; if (bad < 20) console.log("DIFF", name, q.kind, what, i, d, got); } };
    const e = c.eye(), f = c.forward(), front = (i: number): boolean => !q.persp || (P(i).x - e.x) * f.x + (P(i).y - e.y) * f.y + (P(i).z - e.z) * f.z >= c.nearClamp();
    for (let i = 0; i < m.np; i++) say("point", i, front(i) ? c.distTo(q.x, q.y, P(i), VP) : Infinity, hp.has(i));
    const ed = new Float64Array(m.ne);
    for (let i = 0; i < m.ne; i++) { ed[i] = c.distToSeg(q.x, q.y, P(m.E[2 * i]), P(m.E[2 * i + 1]), VP).d; say("edge", i, ed[i], he.has(i)); }
    const fd = new Float64Array(m.nf).fill(Infinity);
    for (let i = 0; i < m.ne; i++) for (let k = m.edgeFaceStart[i]; k < m.edgeFaceStart[i + 1]; k++) fd[m.edgeFace[k]] = Math.min(fd[m.edgeFace[k]], ed[i]);
    for (let i = 0; i < m.nf; i++) {
      let inside = false, d = fd[i];   // 每一圈裁过近平面再投影；裁出来的那一段（在近平面上）也算边
      for (let l = m.faceLoop[i]; l < m.faceLoop[i + 1]; l++) {
        const r = c.projectRing(Array.from(m.loop.subarray(m.loopStart[l], m.loopStart[l + 1]), P), VP);
        for (let a = 0, b = r.length - 1; a < r.length; b = a++) if (r[a].y > q.y !== r[b].y > q.y && q.x < ((r[b].x - r[a].x) * (q.y - r[a].y)) / (r[b].y - r[a].y) + r[a].x) inside = !inside;
        if (l === m.faceLoop[i] && m.faceLoop[i + 1] - l === 1) for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
          const dx = r[b].x - r[a].x, dy = r[b].y - r[a].y, t = Math.max(0, Math.min(1, ((q.x - r[a].x) * dx + (q.y - r[a].y) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(r[a].x + t * dx - q.x, r[a].y + t * dy - q.y));
        }
      }
      if (inside) d = 0; if (d <= RADIUS_PX && fd[i] > RADIUS_PX && !inside) byRim++;
      if (m.faceLoop[i + 1] - m.faceLoop[i] === 1 || inside || fd[i] <= RADIUS_PX) say("face", i, d, hf.has(i));
    }
  }
}
console.log({ total, bad, near, byRim });
