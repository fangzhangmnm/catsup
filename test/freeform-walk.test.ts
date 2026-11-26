// test/freeform-walk.test.ts —— 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（常驻，公共乱走那一样）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。只经 document 的口。底座每一下查的三样照旧（照片、规矩、撤到头再重做），
// 这里多查一样（规矩 ⑥）：没有手势开着时，每样有几何的东西 lib/mesh 都认得出。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, type Document, type Registration } from "../lib/document/index.ts";
import { meshTablesOf, readMesh } from "../lib/mesh/index.ts";
import { FREEFORM_REGISTRATION } from "../src/freeform/commands.ts";
import { walkDocument, type WalkAction } from "./document-walk-kit.ts";
import { meshCall } from "./freeform-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM_REGISTRATION] }, { conventions: {}, writtenBy: "freeform-walk.test" });
}
const unreadable: string[] = [];
let faces = 0;
const READABLE: WalkAction = Object.freeze({ name: "meshReadable", run: (d: Document) => {
  if (d.gestureOpen) return;
  for (const g of d.reader.guids()) {
    if (!d.reader.table(g, "point")) continue;
    const m = readMesh(meshTablesOf(d.reader, g));
    if (m.kind === "unreadable") unreadable.push(`${g}: ${m.detail}`);
    faces = Math.max(faces, d.reader.table(g, "face")?.end ?? 0);
  }
} });

describe("第三十刀：mesh.* 进公共随机走", () => {
  it("8 组 × 150 下全绿；没有手势开着时有几何的东西都认得出；真长出过面", () => {
    const r = walkDocument({ make: maker, seeds: [1, 2, 3, 4, 5, 6, 7, 8], steps: 150, actions: new Array<WalkAction>(6).fill(READABLE), calls: meshCall });
    eq(r.steps, 1200, "8 × 150");
    eq(unreadable.join("\n"), "", "认不出的");
    assert(faces > 0, `长出过面：${J(r.done)}`);
  });
});
