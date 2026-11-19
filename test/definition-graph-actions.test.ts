// test/definition-graph-actions.test.ts —— 一份文件里的动作和属性的读法（施工单第四十一节第 1 刀；提案第十节）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-19 · foundation-1 第四十一节第 1 刀
// 每个动作一条走得通的、一条被拒的（被拒的什么都没写：writeCount 不动）；一串随机动作带撤销重做，每一步之后展开和笨办法按路径对、规矩的检查 0 条。
import { describe, it, eq, assert } from "./runner.mjs";
import { type ProjectFile } from "../lib/file-format/index.ts";
import { type Step } from "../lib/undo-tables/index.ts";
import { FileActions, Properties, type Outcome } from "../lib/definition-graph/index.ts";
import { makeGeometryBlock, partsBlock, rowOf, sample } from "./file-format/kit.ts";
import { naiveExpand } from "./definition-graph/naive.ts";
import { BIG, HOME, byPath, diff, graph, step } from "./definition-graph/compare.ts";

/** 在一步里做一个动作并落定；交回结果（被拒 = 取消那一步，查 writeCount 没动）。 */
function act<T>(c: ProjectFile, fn: (s: Step) => Outcome<T>): Outcome<T> {
  const s = c.doc.begin({ name: "act" }), w = c.doc.writeCount;
  const r = fn(s);
  if (r.ok) s.commit();
  else { eq(c.doc.writeCount, w, `refused ${r.refusal.code} wrote nothing`); s.cancel(); }
  return r;
}
const okv = <T>(r: Outcome<T>, msg: string): T => { if (!r.ok) throw new Error(`${msg}: refused ${r.refusal.code} ${r.refusal.message}`); return r.value; };
const code = <T>(r: Outcome<T>): string => (r.ok ? "ok" : r.refusal.code);
function setup() {
  const S = sample();
  return { ...S, a: new FileActions(S.c, HOME), p: new Properties(S.c, HOME) };
}
const issues = (c: ProjectFile): string => c.check().map((i) => `${i.code}: ${i.detail}`).join("\n");

describe("定义图 · 一份文件里的动作（第四十一节第 1 刀）", () => {
  it("新建定义：自成一块的空定义、住进场景那一块的网格体；GUID 撞了拒", () => {
    const S = setup(), g1 = S.mint(), g2 = S.mint();
    okv(act(S.c, (s) => S.a.newDefinition(s, { guid: g1, kind: "empty", name: "新的" })), "new empty");
    okv(act(S.c, (s) => S.a.newDefinition(s, { guid: g2, kind: "mesh", geometry: makeGeometryBlock(2), livesIn: S.scene })), "new mesh");
    eq(S.c.resolve(g1), "definition"); eq(S.c.homeOf(g2), S.scene);
    eq(code(act(S.c, (s) => S.a.newDefinition(s, { guid: S.geo, kind: "empty" }))), "guid-taken");
    eq(code(act(S.c, (s) => S.a.newDefinition(s, { guid: S.mint(), kind: "empty", livesIn: S.geo }))), "wrong-kind");
    eq(issues(S.c), "");
  });

  it("改定义的属性：名字写上、改、拿掉；摆放那几张不许写在定义上", () => {
    const S = setup();
    okv(act(S.c, (s) => S.a.setDefinitionProperty(s, { definition: S.geo2, table: "name", value: { text: "小盒" } })), "set");
    eq(S.p.definition(S.geo2, "name").value?.text, "小盒");
    okv(act(S.c, (s) => S.a.setDefinitionProperty(s, { definition: S.geo2, table: "name", value: { text: "大盒" } })), "change");
    eq(S.p.definition(S.geo2, "name").value?.text, "大盒");
    okv(act(S.c, (s) => S.a.setDefinitionProperty(s, { definition: S.geo2, table: "name", value: null })), "remove");
    eq(S.p.definition(S.geo2, "name").from, "none");
    eq(code(act(S.c, (s) => S.a.setDefinitionProperty(s, { definition: S.geo2, table: "position", value: { xyz: [0, 0, 0] } }))), "wrong-kind");
    eq(code(act(S.c, (s) => S.a.setDefinitionProperty(s, { definition: S.layer, table: "name", value: { text: "x" } }))), "wrong-kind");
    eq(issues(S.c), "");
  });

  it("抄一份定义：部件各一个新身份、挂着的行一起抄、记一行来历（追加、没有 file）；GUID 个数不对拒", () => {
    const S = setup(), n = S.a.guidsNeeded({ copy: S.scene });
    eq(n, 2, "scene has two parts");
    eq(code(act(S.c, (s) => S.a.copyDefinition(s, { from: S.scene, guid: S.mint(), partGuids: [S.mint()] }))), "guids");
    const g = S.mint(), pg = [S.mint(), S.mint()];
    okv(act(S.c, (s) => S.a.copyDefinition(s, { from: S.scene, guid: g, partGuids: pg })), "copy");
    eq(S.c.homeOf(g), g, "own block");
    const b = S.c.doc.block(partsBlock(g))!;
    eq(pg.every((x) => b.tables.get("entity")!.rowOf(x) >= 0), true, "parts copied with the given GUIDs");
    const ent = S.c.table("common", "entity"), im = S.c.table("common", "imports");
    const r = ent.referrersIn(ent.rowOf(g), "imports", "entity");
    eq(r.length, 1); eq(im.text("how", r[0]), "append"); eq(im.guidAt("remote_guid", r[0]), S.scene); eq(im.has("file")[r[0]], 0);
    // 抄出来的展开和原来的一样（同样的定义、同样的矩阵，路径换成新 GUID）
    const x = graph(S.c).expand(g, { maxObjects: BIG }), y = graph(S.c).expand(S.scene, { maxObjects: BIG });
    eq(x.live, y.live, "same number of objects");
    eq(diff(x, naiveExpand(S.c, g)).join("\n"), "");
    eq(issues(S.c), "");
  });

  it("删定义：没人用的删掉；被摆着的拒 in-use；住着别人的拒", () => {
    const S = setup(), g = S.mint();
    okv(act(S.c, (s) => S.a.newDefinition(s, { guid: g, kind: "empty" })), "new");
    okv(act(S.c, (s) => S.a.deleteDefinition(s, { definition: g })), "delete");
    eq(S.c.resolve(g), null);
    eq(code(act(S.c, (s) => S.a.deleteDefinition(s, { definition: S.geo }))), "in-use");
    eq(code(act(S.c, (s) => S.a.deleteDefinition(s, { definition: S.scene }))), "in-use");
    eq(issues(S.c), "");
  });

  it("加部件：带摆放；绕回来拒 cycle（detail 是那一圈）；摆不是定义的拒", () => {
    const S = setup(), pg = S.mint();
    okv(act(S.c, (s) => S.a.addPart(s, { guid: pg, in: S.scene2, of: S.geo2, placement: { position: [1, 2, 3], layer: S.layer, hidden: true } })), "add");
    const x = graph(S.c).expand(S.scene2, { maxObjects: BIG }), row = byPath(x).get(pg)!;
    assert(row >= 0, "new part expanded");
    const pos = S.p.read(x, row, "position");
    eq(pos.from, "part"); eq(JSON.stringify(pos.value), JSON.stringify({ xyz: [1, 2, 3] }));
    const r = act(S.c, (s) => S.a.addPart(s, { guid: S.mint(), in: S.scene, of: S.scene2 }));
    eq(code(r), "cycle");
    if (!r.ok) eq(JSON.stringify(r.refusal.detail), JSON.stringify([S.scene, S.scene2, S.scene]));
    eq(code(act(S.c, (s) => S.a.addPart(s, { guid: S.mint(), in: S.geo, of: S.geo }))), "cycle");
    eq(code(act(S.c, (s) => S.a.addPart(s, { guid: S.mint(), in: S.scene, of: S.mat }))), "wrong-kind");
    eq(issues(S.c), "");
  });

  it("改部件：挪、换摆的、拿掉旋转；找不到的拒", () => {
    const S = setup(), tank = S.parts[0];
    okv(act(S.c, (s) => S.a.setPart(s, { part: tank, set: { position: [0.5, 0, 0], rotation: null, of: S.geo2 } })), "set");
    const x = graph(S.c).expand(S.scene, { maxObjects: BIG }), row = byPath(x).get(tank)!;
    eq(S.p.read(x, row, "rotation").from, "none");
    eq(x.definition(x.def[row] as never).where.guid, S.geo2);
    eq(diff(x, naiveExpand(S.c, S.scene)).join("\n"), "");
    eq(code(act(S.c, (s) => S.a.setPart(s, { part: S.mint(), set: { position: [0, 0, 0] } }))), "unknown-guid");
    eq(issues(S.c), "");
  });

  it("删部件：连挂着的行；没人指着的占位一起删；找不到的拒", () => {
    const S = setup(), hid = S.parts[2];
    okv(act(S.c, (s) => S.a.deletePart(s, { part: hid })), "delete");
    eq(rowOf(S.c, partsBlock(S.scene), hid), -1);
    eq(code(act(S.c, (s) => S.a.deletePart(s, { part: hid }))), "unknown-guid");
    eq(issues(S.c), "");
  });

  it("变成独立的：抄一份摆的定义、部件改摆新的；外来的不能抄", () => {
    const S = setup(), tank = S.parts[0], g = S.mint();
    const need = S.a.guidsNeeded({ copy: S.geo });
    okv(act(S.c, (s) => S.a.makeIndependent(s, { part: tank, guid: g, partGuids: Array.from({ length: need }, () => S.mint()) })), "independent");
    const x = graph(S.c).expand(S.scene, { maxObjects: BIG });
    eq(x.definition(x.def[byPath(x).get(tank)!] as never).where.guid, g);
    eq(diff(x, naiveExpand(S.c, S.scene)).join("\n"), "");
    eq(code(act(S.c, (s) => S.a.makeIndependent(s, { part: S.mint(), guid: S.mint(), partGuids: [] }))), "unknown-guid");
    eq(issues(S.c), "");
  });

  it("替换：摆 geo 的全部改摆 geo2；会绕回来的整个拒", () => {
    const S = setup();
    okv(act(S.c, (s) => S.a.replaceDefinition(s, { with: S.empty, from: S.geo })), "replace");
    eq(S.a.usersOf(S.geo).parts.length, 0);
    eq(code(act(S.c, (s) => S.a.replaceDefinition(s, { with: S.scene, parts: [S.parts[2]] }))), "cycle");
    eq(issues(S.c), "");
  });

  it("挪进另一个定义：GUID 不变、换了一块；会绕回来拒", () => {
    const S = setup(), hid = S.parts[2];
    okv(act(S.c, (s) => S.a.moveInto(s, { parts: [hid], into: S.scene2 })), "move");
    eq(rowOf(S.c, partsBlock(S.scene), hid), -1, "gone from scene's block");
    assert(rowOf(S.c, partsBlock(S.scene2), hid) >= 0, "in scene2's block, same GUID");
    const x = graph(S.c).expand(S.scene2, { maxObjects: BIG });
    eq(diff(x, naiveExpand(S.c, S.scene2)).join("\n"), "");
    eq(S.p.read(x, byPath(x).get(hid)!, "hidden").from, "part", "hidden came along");
    eq(code(act(S.c, (s) => S.a.moveInto(s, { parts: [S.parts[3]], into: S.scene }))), "cycle");
    eq(issues(S.c), "");
  });

  it("清孤儿：房子摆着门、两个都点了名 = 先删房子再删门；被用着的拒", () => {
    const S = setup(), house = S.mint(), door = S.mint();
    okv(act(S.c, (s) => S.a.newDefinition(s, { guid: house, kind: "empty" })), "house");
    okv(act(S.c, (s) => S.a.newDefinition(s, { guid: door, kind: "empty" })), "door");
    okv(act(S.c, (s) => S.a.addPart(s, { guid: S.mint(), in: house, of: door })), "door in house");
    eq(code(act(S.c, (s) => S.a.purgeOrphans(s, { named: [door] }))), "in-use");
    okv(act(S.c, (s) => S.a.purgeOrphans(s, { named: [door, house] })), "purge");
    eq(S.c.resolve(house), null); eq(S.c.resolve(door), null);
    eq(code(act(S.c, (s) => S.a.purgeOrphans(s, { named: [S.geo] }))), "in-use");
    eq(issues(S.c), "");
  });

  it("强制删贴图：材质那一行一格不变、指着留下的占位；撤销全回；用同一个 GUID 新建拒", () => {
    const S = setup();
    const before = S.c.table("common", "material").col("color_texture")[0];
    const r = okv(act(S.c, (s) => S.a.forceDelete(s, { guid: S.tex })), "force");
    eq(JSON.stringify(r.users.resources), JSON.stringify([S.mat]));
    const ent = S.c.table("common", "entity"), tr = ent.rowOf(S.tex);
    assert(tr >= 0 && ent.col("absent")[tr] === 1, "left as a placeholder");
    eq(S.c.table("common", "material").col("color_texture")[0], before, "material row unchanged");
    eq(S.c.resolve(S.tex), null);
    eq(code(act(S.c, (s) => S.a.newDefinition(s, { guid: S.tex, kind: "empty" }))), "guid-taken");
    S.c.doc.timeline.undo();
    eq(S.c.resolve(S.tex), "texture", "undo brings it back");
    eq(code(act(S.c, (s) => S.a.forceDelete(s, { guid: S.mint() }))), "unknown-guid");
  });

  it("强制删材质：槽行都留着；retarget 改指新的材质，占位没人指着了删掉", () => {
    const S = setup(), m2 = S.mint();
    step(S.c, "m2", (s) => { const e = S.c.table("common", "entity").addRow(s, { guid: m2, absent: 0 }); S.c.table("common", "material").addRow(s, { entity: e, color: [1, 1, 1] }); });
    const slots = S.c.table("common", "material_slot").end;
    okv(act(S.c, (s) => S.a.forceDelete(s, { guid: S.mat })), "force material");
    eq(S.c.table("common", "material_slot").end, slots, "slot rows stay");
    okv(act(S.c, (s) => S.a.retarget(s, { from: S.mat, to: m2 })), "retarget");
    eq(S.c.table("common", "entity").rowOf(S.mat), -1, "placeholder gone");
    eq(issues(S.c), "");
    eq(code(act(S.c, (s) => S.a.retarget(s, { from: m2, to: S.layer }))), "wrong-kind");
  });

  it("谁在用它：部件列得出块和 GUID；锁着的文件一律拒 not-editable", () => {
    const S = setup();
    const u = S.a.usersOf(S.geo);
    eq(JSON.stringify(u.parts), JSON.stringify([{ block: partsBlock(S.scene), guid: S.parts[0] }]));
    eq(u.complete, true);
    S.c.doc.setLocked(true);
    eq(code(act(S.c, (s) => S.a.newDefinition(s, { guid: S.mint(), kind: "empty" }))), "not-editable");
  });
});

describe("定义图 · 属性的读法（第四十一节第 1 刀）", () => {
  it("部件的、定义的、传下来的、哪都没有；全部照声明排", () => {
    const S = setup();
    const x = graph(S.c).expand(S.scene, { maxObjects: BIG }), m = byPath(x);
    const tank = m.get(S.parts[0])!, inner = m.get(`${S.parts[0]}/${S.parts[1]}`)!;
    eq(S.p.read(x, tank, "name").from, "part"); eq(S.p.read(x, tank, "name").value?.text, "坦克");
    const lay = S.p.read(x, inner, "in_layer");
    eq(lay.from, "inherited"); eq(lay.at?.guid, S.parts[0]); eq(lay.value?.layer, S.layer, "reference read as GUID");
    eq(S.p.read(x, tank, "in_layer").from, "part");
    eq(S.p.read(x, inner, "name").from, "none");
    eq(S.p.read(x, tank, "material_slot").from, "definition");
    eq(S.p.read(x, tank, "material_slot").rows?.length, 1);
    eq(S.p.read(x, x.root, "name").value?.text, "main");
    const pos = S.p.read(x, tank, "position");
    eq(JSON.stringify(pos.value), JSON.stringify({ xyz: [1000e-6, -2000e-6, 3e-6] }), "cells read as meters");
    const names = S.p.all(x, tank).map((r) => r.table);
    eq(names.indexOf("part") < names.indexOf("position") && names.indexOf("position") < names.indexOf("name"), true, names.join(","));
  });
});

describe("定义图 · 随机动作带撤销重做（第四十一节第 1 刀）", () => {
  it("每一步之后：展开（增量的）和笨办法按路径对；规矩的检查 0 条", () => {
    let seed = 12345;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) >>> 0; return seed % n; };
    for (let round = 0; round < 6; round++) {
      const S = setup(), g = graph(S.c), xs = [g.expand(S.scene, { maxObjects: BIG }), g.expand(S.scene2, { maxObjects: BIG })];
      const roots = [S.scene, S.scene2];
      const defs = [S.scene, S.scene2, S.geo, S.geo2, S.empty];
      const parts = [...S.parts];
      let ok = 0, refused = 0, done = 0, undone = 0;   // 只撤这一轮自己做的（样本是一步一步搭起来的，撤到底会把样本撤掉）
      const pick = <T>(a: readonly T[]): T => a[rnd(a.length)];
      for (let k = 0; k < 40; k++) {
        const w = rnd(14);
        if (w === 12) { if (done > 0 && S.c.doc.timeline.undo()) { done--; undone++; } }
        else if (w === 13) { if (undone > 0 && S.c.doc.timeline.redo()) { done++; undone--; } }
        else {
          const w0 = S.c.doc.writeCount;
          const r = act(S.c, (s): Outcome<unknown> => {
            switch (w) {
              case 0: { const gg = S.mint(); const o = S.a.newDefinition(s, rnd(2) ? { guid: gg, kind: "empty" } : { guid: gg, kind: "empty", livesIn: S.scene }); if (o.ok) defs.push(gg); return o; }
              case 1: case 2: { const pg = S.mint(); const o = S.a.addPart(s, { guid: pg, in: pick(defs), of: pick(defs), placement: { position: [rnd(5), 0, rnd(3)], hidden: rnd(4) === 0 } }); if (o.ok) parts.push(pg); return o; }
              case 3: return S.a.setPart(s, { part: pick(parts), set: { position: [rnd(7), rnd(7), 0], locked: rnd(2) === 0 } });
              case 4: return S.a.setPart(s, { part: pick(parts), set: { of: pick(defs) } });
              case 5: return S.a.deletePart(s, { part: pick(parts) });
              case 6: return S.a.moveInto(s, { parts: [pick(parts)], into: pick(defs) });
              case 7: return S.a.replaceDefinition(s, { with: pick(defs), from: pick(defs) });
              case 8: { const from = pick(defs), n = S.a.guidsNeeded({ copy: from }); const gg = S.mint(); const o = S.a.copyDefinition(s, { from, guid: gg, partGuids: Array.from({ length: Math.max(0, n) }, () => S.mint()) }); if (o.ok) defs.push(gg); return o; }
              case 9: return S.a.deleteDefinition(s, { definition: pick(defs) });
              case 10: return S.a.setDefinitionProperty(s, { definition: pick(defs), table: "name", value: rnd(2) ? { text: `d${k}` } : null });
              default: { const p = pick(parts), n = S.a.guidsNeeded({ copy: S.geo }); const gg = S.mint(); const o = S.a.makeIndependent(s, { part: p, guid: gg, partGuids: Array.from({ length: Math.max(0, n + 2) }, () => S.mint()) }); if (o.ok) defs.push(gg); return o; }
            }
          });
          // 什么都没写的一步（拿掉本来没写的名字）不进撤销栈：不算
          if (r.ok) { ok++; if (S.c.doc.writeCount !== w0) { done++; undone = 0; } } else refused++;
        }
        for (let i = 0; i < xs.length; i++) {
          if (S.c.resolve(roots[i]) !== "definition") continue;
          xs[i].sync();
          eq(diff(xs[i], naiveExpand(S.c, roots[i])).slice(0, 4).join("\n"), "", `round ${round} op ${k} root ${i}`);
        }
        eq(issues(S.c), "", `round ${round} op ${k} check`);
      }
      assert(ok > 5 && refused > 0, `round ${round}: ${ok} ok, ${refused} refused`);
    }
  });
});
