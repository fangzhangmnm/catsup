// test/workpiece.test.ts —— 刀一（工件）：施工单 ai-docs/20261119-workpiece-knife1-workorder.md 第三节的四条验收。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）。依据 = 定义第四稿（ai-docs/20261119-two-kinds-of-data-definition.md）第三、四节，例子一、例子三。
import { describe, it, eq, assert } from "./runner.mjs";
import { writeSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import { LockedError } from "../lib/undo-tables/index.ts";
import { RuleRefusedError, readWorkpiece, writeWorkpiece, type Workpiece } from "../lib/workpiece/index.ts";

const enc = new TextEncoder();
const J = (v: unknown): Uint8Array => enc.encode(JSON.stringify(v, null, 2) + "\n");
const W = "workpiece/";
const f64 = (shape: number[], xs: ArrayLike<number>): Tensor => ({ dtype: "F64", shape, data: Float64Array.from(xs) });
const i32 = (shape: number[], xs: ArrayLike<number>): Tensor => ({ dtype: "I32", shape, data: Int32Array.from(xs) });
const u8 = (shape: number[], xs: ArrayLike<number>): Tensor => ({ dtype: "U8", shape, data: Uint8Array.from(xs) });
const sameBytes = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
function sameFiles(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null {
  for (const k of a.keys()) if (!b.has(k)) return `missing ${k}`;
  for (const k of b.keys()) if (!a.has(k)) return `extra ${k}`;
  for (const [k, v] of a) if (!sameBytes(v, b.get(k))) return `differs ${k}`;
  return null;
}

function chairGeometry(points = 4): Uint8Array {
  const pos: number[] = [];
  for (let i = 0; i < points; i++) pos.push(i % 2, Math.floor(i / 2) % 2, i * 0.001);
  return writeSafetensors(new Map<string, Tensor>([
    ["point.position", f64([points, 3], pos)],
    ["edge.point", i32([4, 2], [0, 1, 1, 2, 2, 3, 3, 0])],
    ["face.corner_end", i32([1], [4])],
    ["corner.point", i32([4], [0, 1, 2, 3])],
    ["face.material_slot", i32([1], [0])],
    ["face.material_slot.has", u8([1], [1])],
    ["corner.uv", f64([4, 2], [0, 0, 1, 0, 1, 1, 0, 1])],
  ]), {
    geometry: JSON.stringify({ kind: "freeform" }),
    "point.position": JSON.stringify({ unit: "m" }),
    "edge.point": JSON.stringify({ index_of: "point" }),
    "corner.point": JSON.stringify({ index_of: "point" }),
  });
}
/** 例子一：房子是场景，两把椅子；椅子用木头，木头用木纹；右边那把转 90 度、换红漆。 */
function example1(points = 4): Map<string, Uint8Array> {
  return new Map<string, Uint8Array>([
    ["manifest.json", J({ contract: 7, written_by: "CatsUp 2.0.0", conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" } })],
    [`${W}definitions/HOUSE/properties.json`, J({ etag: "k3f9", timestamp: "2026-11-19T21:30:05Z", name: "房子", scene: {}, parts: [
      { guid: "LEFT", of: { ref: "CHAIR" }, override: { transform: { position: [1.2, 0, 0] }, name: "主人的椅子" } },
      { guid: "RIGHT", of: { ref: "CHAIR" }, override: { transform: { position: [-1.2, 0, 0], rotation: { axis: [0, 0, 1], angle: 90 } }, material_slots: [{ code: 0, material: { ref: "RED" } }] } }] })],
    [`${W}definitions/CHAIR/properties.json`, J({ etag: "x81b", timestamp: "2026-11-12T08:00:00Z", name: "椅子", material_slots: [{ code: 0, material: { ref: "WOOD" } }], 价格: { 元: 199 } })],
    [`${W}definitions/CHAIR/geometry.safetensors`, chairGeometry(points)],
    [`${W}materials/WOOD/material.json`, J({ etag: "p0q2", timestamp: "2026-11-12T08:00:00Z", name: "木头", color: [0.6, 0.4, 0.2], color_texture: { ref: "GRAIN" } })],
    [`${W}materials/RED/material.json`, J({ etag: "r3d0", timestamp: "2026-11-12T08:00:00Z", name: "红漆", color: [0.8, 0.1, 0.1] })],
    [`${W}textures/GRAIN/texture.json`, J({ etag: "m7d4", timestamp: "2026-11-12T08:00:00Z", name: "木纹", size: [0.5, 0.5], uv: "corner.uv" })],
    [`${W}textures/GRAIN/image.ora`, Uint8Array.from([80, 75, 3, 4, 1, 2, 3, 4, 5])],
    ["thumbnail.jpg", Uint8Array.from([255, 216, 255, 9])],
  ]);
}
let k = 0;
const cmd = (name: string, args?: unknown) => { k++; return { name, args, etag: `e${k}`, at: `2026-11-19T22:${String(k % 60).padStart(2, "0")}:00Z` }; };
const at = () => ({ at: `2026-11-20T00:${String(++k % 60).padStart(2, "0")}:00Z` });
const BY = "CatsUp test";

/** 内容加戳（不带时刻：撤销、重做的时刻是那一下的）。 */
function canon(wp: Workpiece): string {
  const as = [...wp.json.assets.values()].sort((a, b) => (a.guid < b.guid ? -1 : 1)).map((a) => [a.guid, a.type, a.etag, [...a.props]]);
  const bs = [...wp.doc.blocks.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map((b) => !b.bytes
    ? [b.id, [...b.tables.values()].map((t) => [t.name, t.end, t.columns.map((c) => [c.name, Array.prototype.slice.call(t.col(c.name), 0, t.end * (c.width ?? 1))])])]
    : [b.id, b.kind, Array.from(b.bytes!)]);
  return JSON.stringify([as, bs]);
}

describe("刀一（工件）：文件和工件之间一对纯函数", () => {
  it("验收 1：例子一读进来再存出去，一个字节不变（带着 base，和不带 base 照内存写也一样）", () => {
    const f = example1();
    const wp = readWorkpiece(f);
    eq(wp.problems().length, 0, "no problems");
    eq(sameFiles(writeWorkpiece(wp, f, BY), f), null, "with base");
    eq(wp.isDirty(), false);
    // 不带 base：JSON 照内存写（写法和手写的一样时一样）、几何从表写回
    eq(sameFiles(writeWorkpiece(wp, null, BY), f), null, "from memory");
    eq(wp.asset("CHAIR")!.props.get("价格") !== undefined, true, "unknown property kept as JSON");
  });

  it("验收 2：例子三——JSON 不合法；同一个 GUID 两个文件夹；定义放在 materials 下面", () => {
    const f = example1();
    f.set(`${W}materials/BAD/material.json`, enc.encode("{ not json"));
    f.set(`${W}materials/TWIN/material.json`, J({ etag: "t1", name: "甲" }));
    f.set(`${W}textures/TWIN/texture.json`, J({ etag: "t2", name: "乙" }));
    f.set(`${W}materials/DEF/properties.json`, J({ etag: "d1", name: "放错的定义" }));
    f.set(`${W}gizmos/X/thing.bin`, Uint8Array.from([1]));
    const wp = readWorkpiece(f);
    const ps = wp.problems();
    const kinds = ps.map((p) => `${p.kind}:${p.guid ?? p.path}`).sort();
    eq(JSON.stringify(kinds), JSON.stringify(["quarantined:TWIN", "quarantined:TWIN", "unknown:workpiece/gizmos/X/thing.bin", "unreadable:BAD", "unreadable:DEF"]));
    eq(wp.asset("BAD"), undefined, "bad JSON is not an asset");
    eq(wp.asset("TWIN"), undefined, "both twins out of lookup");
    eq(sameFiles(writeWorkpiece(wp, f, BY), f), null, "file opens and saves byte for byte");
    // 人删掉一个，另一个当场恢复正常
    const s = wp.begin(cmd("removeRaw"));
    s.removeRaw(`${W}textures/TWIN/`);
    s.commit();
    eq(wp.asset("TWIN")?.type, "materials", "the other twin is back");
    eq(wp.asset("TWIN")?.etag, "t1", "its etag is the one in the file (content did not change)");
    eq(wp.isDirty(), true, "a folder went away");
    eq(wp.problems().filter((p) => p.guid === "TWIN").length, 0);
    const out = writeWorkpiece(wp, f, BY);
    eq(out.has(`${W}textures/TWIN/texture.json`), false);
    wp.undo(at());
    eq(wp.asset("TWIN"), undefined, "undo: twins again");
    eq(wp.problems().filter((p) => p.kind === "quarantined").length, 2);
  });

  it("验收 2：删、存、撤销、再存——它回来了，文件夹写回去", () => {
    const f = example1();
    const wp = readWorkpiece(f);
    const s = wp.begin(cmd("remove"));
    s.removeAsset("GRAIN");
    s.commit();
    const f1 = writeWorkpiece(wp, f, BY); wp.markSaved();
    eq(f1.has(`${W}textures/GRAIN/image.ora`), false);
    wp.undo(at());
    eq(wp.isDirty(), true);
    const f2 = writeWorkpiece(wp, f1, BY);
    assert(sameBytes(f2.get(`${W}textures/GRAIN/image.ora`), f.get(`${W}textures/GRAIN/image.ora`)), "image bytes back");
    const back = readWorkpiece(f2).asset("GRAIN")!;
    eq(back.etag, "m7d4", "etag back to the old one");
    eq(JSON.stringify([...back.props]), JSON.stringify([...readWorkpiece(f).asset("GRAIN")!.props]));
  });

  it("验收 2：改、存、撤销、再存——内容回到原样，戳回到原来那个，时刻是撤销的那一刻", () => {
    const f = example1();
    const wp = readWorkpiece(f);
    const c = cmd("rename");
    const s = wp.begin(c);
    s.setProp("WOOD", "name", "松木");
    s.commit();
    eq(wp.asset("WOOD")!.etag, c.etag); eq(wp.asset("WOOD")!.timestamp, c.at);
    const f1 = writeWorkpiece(wp, f, BY); wp.markSaved();
    eq(readWorkpiece(f1).asset("WOOD")!.props.get("name"), "松木");
    eq(sameBytes(f1.get(`${W}materials/RED/material.json`), f.get(`${W}materials/RED/material.json`)), true, "untouched asset byte for byte");
    const u = at();
    wp.undo(u);
    const f2 = writeWorkpiece(wp, f1, BY);
    const w2 = readWorkpiece(f2).asset("WOOD")!;
    eq(w2.props.get("name"), "木头"); eq(w2.etag, "p0q2"); eq(w2.timestamp, u.at);
  });

  it("验收 2：改、撤销、存——什么都不写，文件一个字节不变", () => {
    const f = example1();
    const wp = readWorkpiece(f);
    const s = wp.begin(cmd("rename"));
    s.setProp("WOOD", "name", "松木");
    s.setGeometry("CHAIR", "point", "position", [0], [9, 9, 9]);
    s.commit();
    wp.undo(at());
    eq(wp.isDirty(), false);
    eq(sameFiles(writeWorkpiece(wp, f, BY), f), null);
  });

  it("验收 2：锁着的时候去改——被拒，什么都没动", () => {
    const f = example1();
    const wp = readWorkpiece(f);
    const before = canon(wp);
    wp.setLocked(true);
    const s = wp.begin(cmd("rename"));
    let threw: unknown = null;
    try { s.setProp("WOOD", "name", "松木"); } catch (e) { threw = e; }
    assert(threw instanceof LockedError, "LockedError");
    try { s.setGeometry("CHAIR", "point", "position", [0], [9, 9, 9]); threw = null; } catch (e) { threw = e; }
    assert(threw instanceof LockedError, "LockedError on geometry");
    s.cancel();
    eq(canon(wp), before);
    wp.setLocked(false);
    // 锁着时碰了工件的步不能撤销
    const s2 = wp.begin(cmd("rename")); s2.setProp("WOOD", "name", "松木"); s2.commit();
    wp.setLocked(true);
    let t2: unknown = null;
    try { wp.undo(at()); } catch (e) { t2 = e; }
    assert(t2 instanceof LockedError, "undo refused while locked");
    eq(wp.asset("WOOD")!.props.get("name"), "松木");
  });

  it("规矩：几何的编号指着不存在的点 = 拒，只剩取消；replica 不许写", () => {
    const f = example1();
    f.set(`${W}imports/FAR/import.json`, J({ etag: "i1", origin: { ref: "ORIG" } }));
    f.set(`${W}imports/FAR/properties.json`, J({ name: "外来的" }));
    const wp = readWorkpiece(f);
    const s = wp.begin(cmd("bad index"));
    s.setGeometry("CHAIR", "corner", "point", [0], [99]);
    let e: unknown = null;
    try { s.commit(); } catch (x) { e = x; }
    assert(e instanceof RuleRefusedError, "refused");
    let e2: unknown = null;
    try { s.setProp("WOOD", "name", "x"); } catch (x) { e2 = x; }
    assert(e2 instanceof Error, "only cancel after refusal");
    s.cancel();
    eq(wp.geometry("CHAIR")!.tables!.get("corner")!.col("point")[0], 0, "nothing written");
    const r = wp.begin(cmd("write replica"));
    r.setProp("FAR", "origin", null);
    let e3: unknown = null;
    try { r.commit(); } catch (x) { e3 = x; }
    assert(e3 instanceof RuleRefusedError, "replica refused");
    r.cancel();
    const d = wp.begin(cmd("drop replica")); d.removeAsset("FAR"); d.commit();
    eq(wp.asset("FAR"), undefined, "removing a whole replica is a step like any other");
  });

  it("验收 3：随机一百步（改 property、改几何、加 asset、删 asset），每步之后撤销、重做、存盘、重开都对得上", () => {
    let seed = 12345;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed % n; };
    let base = example1();
    let wp = readWorkpiece(base, { devChecks: true });
    let made = 0;
    for (let i = 0; i < 100; i++) {
      const before = canon(wp);
      const s = wp.begin(cmd(`random ${i}`));
      const live = [...wp.json.assets.keys()].filter((g) => wp.asset(g)!.type !== "imports");
      const op = rnd(4);
      if (op === 0 && live.length) s.setProp(live[rnd(live.length)], ["name", "color", "自定义"][rnd(3)], rnd(3) === 0 ? undefined : { v: rnd(1000) });
      else if (op === 1 && wp.geometry("CHAIR") && !wp.geometry("CHAIR")!.bytes) s.setGeometry("CHAIR", "point", "position", [rnd(4)], [rnd(10), rnd(10), rnd(10)]);
      else if (op === 2 || !live.length) s.addAsset(["materials", "layers", "definitions"][rnd(3)], `NEW${++made}`, { name: `新${made}` });
      else s.removeAsset(live[rnd(live.length)]);
      const pos = wp.doc.timeline.position, depth = wp.doc.timeline.depth;
      s.commit();
      const after = canon(wp);
      if (wp.doc.timeline.position !== pos || wp.doc.timeline.depth !== depth) {
        wp.undo(at()); eq(canon(wp), before, `undo ${i}`);
        wp.redo(at()); eq(canon(wp), after, `redo ${i}`);
      } else eq(after, before, `a step that changed nothing leaves nothing ${i}`);
      const saved = writeWorkpiece(wp, base, BY); wp.markSaved();
      const re = readWorkpiece(saved, { devChecks: true });
      eq(canon(re), after, `reopen ${i}`);
      eq(sameFiles(writeWorkpiece(re, saved, BY), saved), null, `reopen + save byte for byte ${i}`);
      base = saved;
      if (i % 25 === 24) wp = re;   // 隔一阵换成重开的那一份接着做（undo history 是空的）
    }
  });

  it("验收 4：大的几何里改几个点，撤销记录只跟着碰到的点走", () => {
    const f = example1(200_000);
    const wp = readWorkpiece(f);
    const u0 = wp.doc.timeline.usageBytes();
    const s = wp.begin(cmd("nudge"));
    s.setGeometry("CHAIR", "point", "position", [10, 20, 30], [1, 1, 1, 2, 2, 2, 3, 3, 3]);
    s.commit();
    const used = wp.doc.timeline.usageBytes() - u0;
    assert(used > 0 && used < 4096, `record ${used} bytes for 3 points out of 200000 (${200_000 * 24} bytes of positions)`);
  });
});
