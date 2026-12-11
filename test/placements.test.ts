// test/placements.test.ts —— 摆放表（src/derived-data/placements）和它的下游吸附的世界（src/derived-data/snap-world）：上岸表第 79 件。
// created 2026-11-29 by Claude Fable 5.2。写死的小场景：画不画、能不能选的规矩（物体和层的 edit.select_locked、层的眼睛）、两种问法、
//   新冒出来的几何报给显示、锁定选择的照样在世界里（吸得到、挡得住）只是选的那一步拒。名单上每一行「留着的 = 从头算的」由 devChecks 每一步自动比。
import { describe, it, eq } from "./runner.mjs";
import type { Call } from "../src/document-model/undo/index.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";
import { DRAWN, SELECTABLE, placementsOf } from "../src/derived-data/placements/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { clickCalls } from "../src/systems/select/index.ts";
import { gid, pid, SCENE } from "./document-walk-kit.ts";

const ROOT = gid(1), GROUP = gid(2), LAYER = gid(4), BOX = gid(5), BOX2 = gid(6);
const def = (g: string, properties: Record<string, unknown>): Call => ({ name: "document.asset.add", args: { asset: g, type: "definitions", properties } as never });
const part = (p: number, asset: string, more: Record<string, unknown> = {}) => ({ guid: pid(p), asset: { ref: asset }, ...more });
const partProp = (owner: string, p: number, name: string, value: unknown): Call => ({ name: "document.part.set_property", args: { owner, parts: [pid(p)], property: name, value } as never });
const assetProp = (g: string, name: string, value: unknown): Call => ({ name: "document.asset.set_property_values", args: { asset: g, at: [], ids: [name], values: [value] } as never });
const box = (g: string): Call => ({ name: "mesh.add_primitive", args: { asset: g, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } as never });

/** 根 1 摆：方块 5（pid 1，原点）、一组 2（pid 2，x = 5）；组 2 里摆方块 5（pid 3）。层 = 4（只是一样东西，部件的 layer 指着它）。 */
function scene(): Document {
  let n = 0;
  const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true });
  d.runGesture([def(LAYER, { name: { value: "layer" } }), def(BOX, { name: { value: "box" }, geometry_type: { value: "mesh" } }), def(BOX2, { name: { value: "box2" }, geometry_type: { value: "mesh" } }),
    def(GROUP, { parts: { items: [part(3, BOX)] } }), def(ROOT, { parts: { items: [part(1, BOX), part(2, GROUP)] } }),
    box(BOX), box(BOX2), partProp(ROOT, 2, "transform", { position: [5, 0, 0] }),
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
  ] as never, { label: "scene" });
  return d;
}
const run = (d: Document, ...cs: Call[]): void => { d.runGesture(cs as never, { label: "step" }); };
const P = (...ps: number[]): string => ps.map(pid).join("/");
/** 全场：路 → 掩码。 */
const masks = (d: Document): Record<string, number> => { const p = placementsOf(d, ROOT), s = p.scene(); return Object.fromEntries(s.rows.map((id, k) => [p.table.path(id).join("/"), s.mask[k]])); };
const rowsOf = (d: Document, g: string): string[] => { const p = placementsOf(d, ROOT); return p.ofAsset(g).rows.map((id) => p.table.path(id).join("/")); };
const BOTH = DRAWN | SELECTABLE;

describe("上岸表第 79 件：摆放表（哪几行画、能不能选）和吸附的世界", () => {
  it("全场照从根往下的先后，每行一个掩码；按几何问 = 这份几何画的那几行；同一个根拿到的是同一份", () => {
    const d = scene();
    eq(JSON.stringify(masks(d)), JSON.stringify({ "": BOTH, [P(1)]: BOTH, [P(2)]: BOTH, [P(2, 3)]: BOTH }));
    eq(rowsOf(d, BOX).sort().join(" "), [P(1), P(2, 3)].sort().join(" "));
    eq(rowsOf(d, BOX2).length, 0, "没摆的几何 = 零行");
    eq(placementsOf(d, ROOT) === placementsOf(d, ROOT), true);
  });
  it("藏着的一枝：行都在、都不画；按几何问不交它们；吸附的世界里没有它们", () => {
    const d = scene(), snap = openSnapCache(d, "Snap");
    eq(snap.world(ROOT, []).count, 2);
    run(d, partProp(ROOT, 2, "hidden", { value: true }));
    eq(JSON.stringify(masks(d)), JSON.stringify({ "": BOTH, [P(1)]: BOTH, [P(2)]: SELECTABLE, [P(2, 3)]: SELECTABLE }));
    eq(rowsOf(d, BOX).join(" "), P(1));
    const w = snap.world(ROOT, []);
    eq(w.count, 1); eq(w.path(0).join("/"), P(1));
    snap.close();
  });
  it("锁定选择（物体的 select_locked，一路传下来）：照样画、照样在吸附的世界里，世界带着记号；选的那一步拒", () => {
    const d = scene(), snap = openSnapCache(d, "Snap");
    run(d, partProp(ROOT, 2, "select_locked", { value: true }));
    eq(JSON.stringify(masks(d)), JSON.stringify({ "": BOTH, [P(1)]: BOTH, [P(2)]: DRAWN, [P(2, 3)]: DRAWN }), "上一级锁了选择，下面跟着");
    eq(rowsOf(d, BOX).length, 2, "照样画");
    const w = snap.world(ROOT, []), k = w.find([pid(2), pid(3)]), k1 = w.find([pid(1)]);
    eq(w.count, 2, "照样吸得到、挡得住");
    eq(w.selectLocked(k), true); eq(w.selectLocked(k1), false); eq(w.locked(k), false, "「不能改」是另一回事");
    const hit = (path: string[], selectLocked: boolean) => ({ path, asset: BOX, domain: "face" as const, row: 0, at: { x: 0, y: 0, z: 0 }, locked: false, selectLocked });
    const selected = (cs: readonly Call[]): string => JSON.stringify(cs.filter((c) => c.name !== "document.asset.set_attribute_values"));
    eq(/\[".*"\]/.test(selected(clickCalls(d.reader, SCENE, [], hit([pid(1)], false), "replace"))), true, "没锁的：选得中那个部件");
    eq(selected(clickCalls(d.reader, SCENE, [], hit([pid(2), pid(3)], true), "replace")), "[]", "锁定选择的：这一下什么都没选中");
    eq(selected(clickCalls(d.reader, SCENE, [], hit([pid(2), pid(3)], true), "toggle")), "[]");
    snap.close();
  });
  it("层的锁定选择（层那样东西自己的 select_locked，同一个 property 名）：这一层的行和它下面的都不能选；解了就能选", () => {
    const d = scene();
    run(d, partProp(ROOT, 2, "layer", { value: { ref: LAYER } }));
    eq(masks(d)[P(2, 3)], BOTH);
    run(d, assetProp(LAYER, "select_locked", { value: true }));
    eq(JSON.stringify(masks(d)), JSON.stringify({ "": BOTH, [P(1)]: BOTH, [P(2)]: DRAWN, [P(2, 3)]: DRAWN }));
    run(d, assetProp(LAYER, "select_locked", { value: false }));
    eq(masks(d)[P(2, 3)], BOTH);
  });
  it("层的眼睛（壳更新的参数）：关着的层不画——显示、吸附、拾取读的是同一条规矩；显示的账交摆着的每一份形状", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), src = new AssetSceneSource(d, ROOT), cur = src.cursor();
    run(d, partProp(ROOT, 2, "layer", { value: { ref: LAYER } }));
    cur.take(); cur.take();
    eq(src.placements(BOX).count, 2); eq(snap.world(ROOT, []).count, 2);
    placementsOf(d, ROOT).eyes.set((l) => l !== LAYER);
    eq(JSON.stringify(cur.take()), JSON.stringify({ geometry: [], placements: [BOX], textures: [] }), "眼睛换了 = 摆着的每一份形状的位置表都重拿");
    eq(src.placements(BOX).count, 1); eq(src.placementOf([pid(2), pid(3)]), null);
    eq(snap.world(ROOT, []).count, 1, "画出来的才吸得到、点得中");
    placementsOf(d, ROOT).eyes.set(() => true);
    eq(src.placements(BOX).count, 2); eq(snap.world(ROOT, []).count, 2);
    cur.close(); snap.close();
  });
  it("只挪一份：显示的账只交那份几何；新冒出来的几何（从来没人问过）也交", () => {
    const d = scene(), src = new AssetSceneSource(d, ROOT), cur = src.cursor();
    cur.take(); src.placements(BOX);
    run(d, partProp(ROOT, 1, "transform", { position: [0, 2, 0] }));
    eq(JSON.stringify(cur.take()), JSON.stringify({ geometry: [], placements: [BOX], textures: [] }));
    eq(JSON.stringify(cur.take()), JSON.stringify({ geometry: [], placements: [], textures: [] }), "没写 = 两个空的");
    run(d, assetProp(GROUP, "parts", { items: [part(3, BOX), part(4, BOX2)] }));
    eq(JSON.stringify(cur.take()), JSON.stringify({ geometry: [], placements: [BOX2], textures: [] }), "方块 2 第一次摆进来");
    eq(src.placements(BOX2).count, 1);
    cur.close();
  });
  it("吸附的世界：没动 = 同一个对象；进出一层只重算层级档和帧，摆放表那一份不动", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), p = placementsOf(d, ROOT);
    const s0 = p.scene(), w0 = snap.world(ROOT, []);
    eq(snap.world(ROOT, []) === w0, true);
    const w1 = snap.world(ROOT, [pid(2)]);
    eq(w1 === w0, false); eq(p.scene() === s0, true, "进一层：摆放表没动");
    eq(w1.tier(w1.find([pid(2), pid(3)])), 1, "直接的孩子 = 近亲"); eq(w1.tier(w1.find([pid(1)])), 1, "兄弟 = 近亲");
    eq(w1.frame.origin.x, 5, "进了那一层 = 那一层的帧");
    snap.close();
  });
  it("上岸表第 94 件：几何被删了 = 按它留着的派生数据放掉（三角形的缓存、吸附对象、摆放表里按几何留的那一份）；撤销回来 = 再问到重算", () => {
    const d = scene(), snap = openSnapCache(d, "Snap"), src = new AssetSceneSource(d, ROOT);
    /** 名单上这一样现在留着哪几份（照片里的格子名）。 */
    const kept = (name: string): string[] => Object.keys(d.derived.photos().find((p) => p.name === name)!.snapshot as Record<string, unknown>);
    snap.world(ROOT, []); src.placements(BOX);   // 问一遍：三样都留着方块 5 那一份
    eq(kept("DerivedTriMesh:mesh").includes(BOX), true); eq(kept("SnapTarget").includes(BOX), true); eq(kept(`Placements:${ROOT}`).includes(BOX), true);
    run(d, { name: "document.asset.delete", args: { assets: [BOX] } as never });
    eq(kept("DerivedTriMesh:mesh").includes(BOX), false, "三角形的缓存放了"); eq(kept("SnapTarget").includes(BOX), false, "吸附对象放了");
    eq(kept(`Placements:${ROOT}`).includes(BOX), false, "摆放表里按几何留的那一份放了");
    eq(rowsOf(d, BOX).length, 0, "不在了的几何：没有画的行");
    eq(kept(`Placements:${ROOT}`).includes(BOX), false, "问一份不在了的几何不留东西");
    d.undo();
    eq(rowsOf(d, BOX).join(" "), [P(1), P(2, 3)].join(" "), "撤销回来：再问到重算");
    eq(snap.world(ROOT, []).count, 2);
    snap.close(); src.dispose();
  });
});

// 2026-12-07（Claude Opus 5.5，UX 表第 102 件）：给部件写藏起、锁、锁定选择只有「选」的 partFlagCalls 一份；藏起、锁定选择 = 选不中了，顺手从 Selection 拿掉，锁照旧选着。
describe("partFlagCalls：给这一层的直接部件写藏起、锁、锁定选择", () => {
  it("藏起、锁定选择从 Selection 拿掉，锁不拿；写的是这几份自己的覆盖；关掉不碰 Selection", async () => {
    const { partFlagCalls } = await import("../src/systems/select/index.ts");
    const { HIDDEN, LOCKED, SELECT_LOCKED, effectiveProperty, hiddenOf, lockedOf, selectLockedOf } = await import("../src/document-model/expansion/index.ts");
    const { readEditorScene } = await import("../lib/editor-scene/index.ts");
    const sel = (d: Document): string => readEditorScene(d.reader, SCENE)!.selected.map((p) => p.join("/")).sort().join(" ");
    for (const [flag, read, drops] of [[HIDDEN, hiddenOf, true], [SELECT_LOCKED, selectLockedOf, true], [LOCKED, lockedOf, false]] as const) {
      const d = scene();
      run(d, { name: "document.asset.set_property_values", args: { asset: SCENE, at: [], ids: ["view_layer"], values: [{ selected: [[pid(1)], [pid(2)]], active: [pid(1)] }] } as never });
      eq(sel(d), [P(1), P(2)].sort().join(" "), "先选着两个");
      run(d, ...partFlagCalls(d.reader, SCENE, [], ROOT, [pid(1)], flag, true));
      eq(read(effectiveProperty(d.reader, ROOT, pid(1), BOX, flag)), true, `${flag} 写上了`);
      eq(read(effectiveProperty(d.reader, ROOT, pid(2), GROUP, flag)), false, `${flag} 只写这一份`);
      eq(sel(d), drops ? P(2) : [P(1), P(2)].sort().join(" "), drops ? `${flag}：从 Selection 拿掉了` : `${flag}：选着照旧`);
      const off = partFlagCalls(d.reader, SCENE, [], ROOT, [pid(2)], flag, false);
      eq(off.length, 1, `${flag} 关掉 = 只写 property，不碰 Selection`);
    }
  });
});
