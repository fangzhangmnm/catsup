// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// Node 24。旧判据直接问 pickArea，新图逐格和单击最前面核对。
import assert from "node:assert/strict";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { openSnapCache } from "../../src/systems/snap/cache.ts";
import { areaCalls } from "../../src/systems/select/index.ts";
import { pickAt, pickArea } from "../../src/systems/pick/index.ts";
import { faceAreaTest } from "../../src/systems/pick/face-area.ts";
import { DEF, SCENE, newDocument, ops, wallWithWindow } from "../20261221-planar-brep-acceptance/acceptance.ts";
import { view, scene, panel, current, rect, lasso, move, kinds } from "./scenes.mjs";
import { build, query } from "./visibility.mjs";

const v = view(64,64), full = rect(50,50,750,750);
const target = panel(v,100,100,700,700,0);
const blind = panel(v,50,50,750,750,1);
const notch = lasso([[50,50],[350,50],[350,550],[450,550],[450,50],[750,50],[750,750],[50,750]]);
const row = s => build(s.world,s.cam,s.screen);
const toPair = fn => ["window","crossing"].map(rule => Number(fn(rule))).join("");
const covers = (im,area,rule) => query(im,area,rule,k=>k===0).length > 0;
function exercise(label, s, area, before, expected) {
  const im = row(s);
  const old = toPair(rule => current(s,area,rule).length);
  const got = toPair(rule => covers(im,area,rule));
  const samples = im.grid.ids.filter(id => id === 1).length;
  console.log(label, old, got, samples);
  assert.equal(old, before, label);
  assert.equal(got, expected, label);
  return im;
}
exercise("clear",scene(v,[target]),full,"11","11");
exercise("corner",scene(v,[target,panel(v,50,50,160,160,1)]),full,"11","11");
exercise("center",scene(v,[target,panel(v,300,300,500,500,1)]),full,"00","11");
const strip = exercise("one row",scene(v,[target,panel(v,50,50,750,687.5,1)]),full,"00","11");
assert.equal(strip.grid.ids.filter(id=>id===1).length,48);
exercise("blocked in box",scene(v,[target,panel(v,50,50,330,730,1)]),rect(130,130,270,270),"01","00");
exercise("fully covered",scene(v,[target,blind]),full,"00","00");
exercise("concave",scene(v,[target]),notch,"01","01");
exercise("visible only in notch",scene(v,[target,panel(v,50,50,350,750,1),
  panel(v,450,50,750,750,1),panel(v,350,550,450,750,1)]),notch,"01","00");
exercise("subpixel",scene(v,[panel(v,101,120,105,680,0)]),full,"11","00");
const fine = view(64,64,"ortho",4);
exercise("one pointer column",scene(fine,[panel(fine,101,120,103,680,0)]),full,"11","11");
exercise("partial offscreen",scene(v,[panel(v,-40,100,220,300,0)]),rect(-80,20,600,400),"01","01");
exercise("touch edge",scene(v,[target]),rect(50,130,100,400),"01","00");
const shared = scene(v,[target,target],[move(),move(1)]);
const instances = exercise("same row",shared,full,"00","00");
assert.deepEqual(query(instances,full,"window"),[[1,[0]]]);
assert.deepEqual(query(row(scene(v,[target,target])),full,"crossing"),[[0,[0]]]);
assert.equal(current(shared,full,"window",null,true).length,1);
assert.equal(current(shared,rect(100,200,150,250),"crossing",null,true).length,0);

// 一份真实的带洞文档。比较第一次建 selected 列及以后的回退。
const doc = withGeometryReadings(newDocument());
wallWithWindow(doc);
doc.runGesture([{ name:"document.asset.add", args:{ asset: SCENE, type:"editor_scenes",
  properties:{ root:{ value:{ ref: DEF } }, view_layer:{ selected:[], active:null } } } }]);
const cache = openSnapCache(doc, "knife20");
const wall = view(64,64);
Object.assign(wall.cam, { target:{x:.002,y:.002,z:0}, halfH:.003, pitch:Math.PI/2, yaw:-Math.PI/2 });
const snapshot = () => row({ ...wall, world:cache.world(DEF,[]) });
const insideHole = rect(300,300,500,500);
assert.deepEqual(query(snapshot(),insideHole,"crossing"),[[0,[1]]]);
for (let trial = 0; trial < 2; trial++) {
  const g = doc.beginGesture("框选"), mark = g.insertMark(), first = cache.world(DEF,[]), im = snapshot();
  let same = 0;
  for (let i = 0; i < 8; i++) {
    g.rollbackToMark(mark);
    const world = cache.world(DEF,[]);
    if (world === first) same++;
    const area = i%2 ? insideHole : full;
    const hit = query(im,area,"crossing");
    assert.deepEqual(hit,query(snapshot(),area,"crossing"));
    const calls = areaCalls(doc.reader, SCENE, [], {point:[],edge:[],face:hit[0][1]}, "replace");
    for (const c of calls) g.appendCommand(c.name,c.args);
    g.publishFrame();
  }
  g.commit();
  console.log("same world at mark / 8",same);
}
assert(doc.undo());
assert(doc.undo());
ops(doc,[{domain:"face",remove:[1]},{domain:"corner",remove:[8,9,10,11]}]);
assert.equal(doc.checkRules().length,0);
assert.deepEqual(query(snapshot(),insideHole,"crossing"),[]);
const sh = cache.world(DEF,[]).shape(0);
assert.equal(sh.tris.count,8);
const pane = panel(v,50,50,750,750,0); // 只借单面的拓扑
const patch = { ...pane, points: { ...pane.points, position:Float64Array.of(
  .0014,.0014,.001, .0026,.0014,.001, .0026,.0026,.001, .0014,.0026,.001) } };
exercise("in hole",scene(wall,[sh,patch]),full,"00","11");
const cover = move(0,0,.001);
exercise("blocked ring, open hole",scene(wall,[sh,sh],[move(),cover]),full,"11","00");
cache.close();

// 独立逐格单击和屏幕范围核对。随机样本避开有意共边、等深和近平面的单击差异。
let seed = 20261221, rays = 0, masks = 0;
const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 2**32;
for (const projection of ["ortho","persp"]) for (let rep = 0; rep < 12; rep++) {
  const u = view(21,16,projection,2,rep%2 ? 1.15 : undefined);
  const shapes = Array.from({length:5},(_,k) => {
    const x = (random()-.2)*u.vp.w, y = (random()-.2)*u.vp.h;
    return panel(u,x,y,x+random()*740,y+random()*690,random()*4-2,random()*4-2,k!==1);
  });
  // 从同一份定义再摆一份，镜像，仍要独立判遮挡。
  const reflect = move(.2,0,.05); reflect[5] = -1;
  const s = scene(u,[...shapes,shapes[0]],[...shapes.map(()=>move()),reflect]);
  const im = row(s), {x,y,ids} = im.grid;
  for (let j=0;j<y.length;j++) for (let i=0;i<x.length;i++) {
    const hit = pickAt(s.world,null,u.cam,u.vp,x[i],y[j],{kinds,tolerance:0});
    assert.equal(ids[j*x.length+i],hit ? 1+Number(hit.path[0]) : 0);
    rays++;
  }
  const pts = Array.from({length:8},()=>[random()*u.vp.w,random()*u.vp.h]);
  for (const area of [lasso(pts),notch,rect(-10,y[2],x[20],2000),
    lasso([[x[2],y[3]],[x[12],y[3]],[x[12],y[10]],[x[9],y[5]],[x[2],y[10]]])]) {
    const contains = faceAreaTest(area,u.vp).contains, visible = new Set();
    for (let j=0;j<y.length;j++) for (let i=0;i<x.length;i++) {
      const id = ids[j*x.length+i];
      if (id && id!==2 && contains({x:x[i],y:y[j]})) visible.add(id-1);
    }
    assert.deepEqual(query(im,area,"crossing").map(([k])=>k), [...visible].sort());
    // 第 12 刀的 X 光整面档只看范围，把它和独立判得的区域内命中取交集。
    const windows = pickArea(s.world,null,u.cam,u.vp,area,{ kinds,xray:true,faceRule:"window" })
      .map(h=>Number(h.path[0])).filter(k=>visible.has(k));
    assert.deepEqual(query(im,area,"window").map(([k])=>k),windows);
    masks++;
  }
}
console.log({rays,masks});

// 透视下两片斜面交换前后。另验越过近平面、整张在眼后、无三角形、屏外。
const p = view(64,64,"persp");
const a = panel(p,80,80,720,720,3,-2), b = panel(p,80,80,720,720,-1,2);
const slanted = row(scene(p,[a,b]));
assert.deepEqual(query(slanted,rect(90,90,180,180),"crossing"),[[0,[0]]]);
assert.deepEqual(query(slanted,rect(640,640,710,710),"crossing"),[[1,[0]]]);
const z = p.cam.eyeDist(), near = p.cam.nearClamp();
const front = panel(p,100,100,700,700,0);
for (const dx of [z-near/2,z+1]) {
  const tooClose = {...front,points:{...front.points,position:Float64Array.of(
    dx,-1,1, dx,1,1, dx,1,-1, dx,-1,-1)}};
  assert.deepEqual(query(row(scene(p,[front,tooClose])),full,"crossing"),[[0,[0]]]);
}
const clipped = panel(p,100,100,700,700,z-near/2,z-2*near);
const clippedScene = scene(p,[clipped]);
const partial = row(clippedScene);
assert.deepEqual(query(partial,full,"window"),[]);
assert.deepEqual(query(partial,rect(100,100,200,700),"crossing"),[]);
assert.deepEqual(query(partial,rect(600,100,700,700),"crossing"),[[0,[0]]]);
assert.deepEqual(query(partial,rect(-400,-400,-100,-100),"crossing"),[]);
// 有意留下第 12 刀边界判法的限制。自交套索在面内绕出一块空白，四条面边仍都在内。
const loopInside = lasso([[50,50],[750,50],[750,750],[50,750],[50,50],
  [300,300],[300,500],[500,500],[500,300],[300,300],[50,50]]);
assert.equal(faceAreaTest(loopInside,v.vp).contains({x:400,y:400}),false);
exercise("interior lasso hole",scene(v,[target]),loopInside,"11","11");
const empty = {...target,tris:{...target.tris,count:0}};
assert.deepEqual(query(row(scene(v,[empty])),full,"window"),[]);
console.log("ok");
