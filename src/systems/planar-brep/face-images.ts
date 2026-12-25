// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 第 0 轮落下的面和线一起切。图像的各圈可以在同一点相遇，进表前把它们接好。
import { CommandCanceled } from "../api/index.ts";
import type { Grid, PlanarBrepRead, PlanarBrepWrite } from "./base.ts";
import type { FaceChange, FaceImage, ImageCorner, Origin, Source } from "./settle-types.ts";
import { combined, type LineTrace } from "./line-trace.ts";
import { fit, surface, wedge } from "./region-plane.ts";
import { compare, T } from "./line-geometry.ts";

export function sources(origin: Origin): Source[] {
  if (origin.kind === "copy") return [origin.from];
  if (origin.kind === "merge") return origin.inputs.flatMap(sources);
  return [];
}

export function imagePlan(r: PlanarBrepRead, image: FaceImage, check: (p: Grid) => void) {
  const loops = [image.outer, ...image.holes], all = loops.flat().map((c) => c.position);
  const fail = (why: string): never => { throw new CommandCanceled({ code: "invalid_image", why }); };
  for (const ring of loops) {
    if (ring.length < 3) fail("面图像每圈至少需要三个角");
    ring.forEach(({ position }, i) => {
      check(position);
      if (!compare(position, ring[(i + 1) % ring.length].position)) fail("面图像有零长边");
    });
  }
  image.plane?.forEach(check);
  const s = (image.plane ? surface(image.plane) : fit(all)) ?? fail("面图像没有解出平面");
  for (const p of all) if (!s.on(p)) fail("面图像的点 " + p + " 超出平面 τ=" + T);
  const area = (l: readonly ImageCorner[]) => l.reduce((a, x, i) =>
    a + wedge(s.project(x.position), s.project(l[(i + 1) % l.length].position)), 0n);
  const clockwise = area(image.outer) < 0n;
  const rings: { corners: ImageCorner[]; holes: Origin[] }[] = [];
  for (const [i, ring] of loops.entries()) {
    const turn = area(ring);
    if (!turn) fail("面图像有零面积圈");
    let corners = i && (turn < 0n) === clockwise ? [...ring].reverse() : [...ring];
    const holes: Origin[] = i ? [image.holeOrigins?.[i - 1] ?? { kind: "new" }] : [];
    // 接在共同点，保留两次经过。几何上的转向留到面的一轮再排。
    const hits = new Map(corners.map((c, j) => [c.position.join(), j]));
    let first = rings.length;
    for (let j = rings.length - 1; j >= 0; j--) {
      const other = rings[j], a = other.corners.findIndex((c) => hits.has(c.position.join()));
      if (a < 0) continue;
      const b = corners.findIndex((c) => !compare(c.position, other.corners[a].position));
      corners = [...other.corners.slice(0, a), ...corners.slice(b), ...corners.slice(0, b), ...other.corners.slice(a)];
      for (const o of other.holes) holes.push(o);
      rings.splice(j, 1);
      first = j;
    }
    rings.splice(first, 0, { corners, holes });
  }
  const sides: FaceChange["sides"] = image.sides ?? sources(image.origin).map((face) => ({ face, reversed: false }));
  const prior = sides[0];
  const front = image.frontClockwise ?? (prior?.face.asset === r.asset && r.alive("face", prior.face.index)
    ? r.frontClockwise(prior.face.index) !== prior.reversed : false);
  return (w: PlanarBrepWrite, points: Map<string, number>, trace: LineTrace) => {
    const [outer, ...holes] = rings.map((ring) => ({ corners: ring.corners.map((c) => ({ point: points.get(c.position.join())! })) }));
    const out = w.setLoops([{ face: -1, plane: s.plane, frontClockwise: front, outer, holes: holes.map((loop) => ({ hole: -1, loop })) }]);
    const index = out.faces[0];
    trace.images.set(index, image);
    trace.faces.set(index, { index, sides, origin: image.origin, role: image.role });
    out.corners[0].forEach((ring, i) => ring.forEach((c, j) => trace.corners.set(c, rings[i].corners[j].corner)));
    out.holes[0].forEach((h, i) => trace.holes.set(h, combined(rings[i + 1].holes)));
  };
}
