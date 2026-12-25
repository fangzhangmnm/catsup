// GPT-6（小版本、变体未知）· Codex · 2026-12-25
// 第 30 刀。手工给每步做完的表，验现役规矩。没有调用尚未施工的第 31 刀。
// 在 CatsUp 下 node experiments/20261225-brep-merge/tables.mjs
import assert from "node:assert/strict";
import { createDocument, STANDARD_TYPES, STANDARD_REGISTRATIONS } from "../../src/document-model/document/index.ts";
import {
  GeometryTypes, geometryTypeRegistration, builtinColumnOf, MESH_GEOMETRY_TYPE, EMPTY_GEOMETRY_TYPE, PLANAR_BREP_GEOMETRY_TYPE as brep,
} from "../../src/document-model/geometry-type/index.ts";

const asset = "00000000-0000-4000-8000-000000000001";
const add = (domain, ...rows) => (w, pass) => {
  for (const row of rows) w.table(asset, domain).addRows(pass, 1, row);
};
const del = (domain, ...ids) => (w, pass) => w.table(asset, domain).removeRows(pass, ids);
const set = (domain, key, i, ...value) => (w, pass) => w.table(asset, domain).set(pass, key, [i], value);
const edge = (a, b) => add("edge", { point: [a,b] });

// 对照办法同 test/planar-brep-geometry-type.test.ts。每一例独立，拒绝必须发生在最后一步。
function check(name, steps, rejection) {
  const verdicts = [];
  const comparing = { ...brep, check(r, g, a, before) {
    const touched = brep.check(r, g, a, before);
    if (!a) return touched;
    const all = brep.check(r, g, null);
    verdicts.push([touched, all]);
    return touched ?? all;
  }};
  const types = new GeometryTypes().register(MESH_GEOMETRY_TYPE).register(comparing).register(EMPTY_GEOMETRY_TYPE);
  const registrations = STANDARD_REGISTRATIONS.map(r => r.name === "geometry-type" ? geometryTypeRegistration(types) : r);
  registrations.push({ name: "scenario", commands(reg) {
    reg.define({ name: "step", run(w, pass, { i }) {
      for (const op of steps[i]) op(w, pass);
      return null;
    }});
  }});
  let n = 0;
  const doc = createDocument({ types: STANDARD_TYPES, registrations, sources: { mintEtag: () => "v" + ++n, now: () => "now" } });
  doc.runGesture([{ name: "document.asset.add", args: { asset, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  verdicts.length = 0;
  const run = () => doc.runGesture(steps.map((_, i) => ({ name: "step", args: { i } })));
  if (rejection) assert.throws(run, rejection, name);
  else run();
  assert.equal(verdicts.length, steps.length, name);
  for (const [a,b] of verdicts) assert.equal(a === null, b === null, name);
}

const plane = [0,0,0, 1000,0,0, 0,1000,0];
function loop(start, xy) {
  const ids = xy.map((_, i) => start + i);
  const next = i => ids[(i + 1) % ids.length];
  return [
    add("point", ...xy.map(([x,y]) => ({ position: [x,y,0] }))),
    ...ids.map((id,i) => edge(id, next(i))),
    add("corner", ...ids.map((id,i) => ({ point: [id], edge: [id], next: [next(i)] }))),
    start ? add("hole", { face: [0], corner: [start] }) : add("face", { corner: [0], plane }),
  ];
}
const outer = loop(0, [[0,0],[1000,0],[1000,1000],[0,1000]]);
const pent = [
  loop(0, [[0,0],[1000,0],[1500,800],[1000,1500],[0,1500]]),
  [set("point","position",0,1500,800,0), set("point","position",1,1500,800,0)],
  [edge(2,4)],
  [set("corner","point",0,2), set("corner","edge",0,1), set("corner","edge",4,5)],
  [del("edge",0,4)], [del("point",0)],
];
check("C C D E", [...pent, [set("corner","next",0,2), del("corner",1)]], /not 2 and 2/);
check("C D E", [...pent,
  [set("face","corner",0,2), set("corner","next",4,2), del("corner",0,1)],
  [del("edge",1)], [del("point",1)],
]);

const hole = loop(4, [[300,200],[300,600],[700,600],[700,200]]);
const little = loop(8, [[760,200],[760,600],[900,600],[900,200]]);
const change = [set("corner","next",7,5), set("corner","edge",7,8), del("corner",4)];
check("dangling first", [[...outer,...hole],[edge(5,7)],change], /hole.corner/);
check("same hole", [[...outer,...hole],[edge(5,7)],[...change,set("hole","corner",0,5)],[del("edge",4,7)],[del("point",4)]]);
for (const [more, into, prev, e] of [[[],0,3,8],[little,8,11,12]]) {
  const start = [[...outer,...hole,...more],[edge(into,5),edge(7,into)]];
  const move = [set("corner","point",4,into), set("corner","edge",4,e), set("corner","edge",7,e+1)];
  check("two rings", [...start, move], /two of its rings/);
  check("spliced", [...start, [...move, set("corner","next",7,into),set("corner","next",prev,4),del("hole",0)],
    [del("edge",4,7)],[del("point",4)]]);
}

const wire = outer.slice(0,-2);
check("join B", [wire,[set("edge","point",0,0,2),del("edge",1),del("point",1)]]);
check("join C", [wire,[set("edge","point",2,1,3),del("edge",1),del("point",2)]]);
check("both", [wire,[set("edge","point",0,0,3),del("edge",1,2),del("point",1,2)]], /two edge rows/);

const notes = (w, pass) => w.addTable(pass, asset, "notes", 1, [{
  spec: { name: "link", type: "index", of: "corner", tuple_size: 2, default_value: [-1,-1] }, data: [0,3],
}]);
const quad = [[...outer, notes],[edge(1,3)]];
const triangle = [set("face","corner",0,1),set("corner","next",3,1),set("corner","edge",3,4),del("corner",0)];
check("dangling link", [...quad,triangle], /notes.link/);
check("relink one part", [...quad,[...triangle,set("notes","link",0,-1,3)],
  [del("edge",0,3)],[del("point",0)],[set("notes","link",0,1,3)]]);

const selected = [...outer, (w, pass) => {
  w.table(asset,"point").addColumn(pass,builtinColumnOf(brep,"point","selected"),[1,0,0,0]);
  w.table(asset,"active").set(pass,"point",[0],[0]);
}];
const unselect = [set("point","selected",0,0)];
check("active unselected", [selected,unselect], /not selected/);
check("clear active first", [selected,[set("active","point",0,-1)],unselect]);
console.log("table examples passed");
