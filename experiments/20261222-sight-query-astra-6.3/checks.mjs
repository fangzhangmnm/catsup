// GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21
import assert from 'node:assert/strict'
import { Hits, at, scan, query, lower } from './query.mjs'
import { scene, mixed, blinds, queries, camera, random } from './scenes.mjs'
import { build } from './tree.mjs'

// 仅取共同的面序和分割位置。重扫每个范围的原始角点，独立计算世界盒与屏幕矩形。
// 全扫无需 AABB 树的盒数据、距离下界或任何剪枝。分组标签给全扫免费使用。
export function groupOracle(m,tree) {
  const { order, right } = tree, p = m.xyz
  const bounds = new Float64Array(right.length*6)
  function init(node,lo,hi) {
    const t = node*6
    bounds.fill(Infinity,t,t+3)
    bounds.fill(-Infinity,t+3,t+6)
    for (let i = lo; i < hi; i++) {
      const b = order[i]*12
      for (let j = 0; j < 12; j++) {
        const k = t+j%3
        bounds[k] = Math.min(bounds[k],p[b+j])
        bounds[k+3] = Math.max(bounds[k+3],p[b+j])
      }
    }
    if (right[node]) {
      const mid = (lo+hi) >> 1
      init(node+1,lo,mid)
      init(right[node],mid,hi)
    }
  }
  init(0,0,m.n)
  return q => {
    const tags = new Uint8Array(m.n), corner = [0,0,0]
    function label(node,lo,hi) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 3; j++) corner[j] = bounds[6*node+j+3*((i>>j)&1)]
        const w = at(q.w,corner,0)
        assert(w > 0)
        const x = at(q.x,corner,0)/w, y = at(q.y,corner,0)/w
        x0 = Math.min(x0,x); x1 = Math.max(x1,x)
        y0 = Math.min(y0,y); y1 = Math.max(y1,y)
      }
      const radius2 = Math.max(x0*x0,x1*x1)+Math.max(y0*y0,y1*y1)
      if ((x1-x0)**2+(y1-y0)**2 < 1 && radius2 <= q.radius*q.radius) {
        tags[order[lo]] = 2
        for (let i = lo+1; i < hi; i++) tags[order[i]] = 1
      } else if (right[node]) {
        const mid = (lo+hi) >> 1
        label(node+1,lo,mid)
        label(right[node],mid,hi)
      }
    }
    label(0,0,m.n)
    return tags
  }
}

// 逐编号和平方距离核对，重复也算错。标记复用，不计入查询用时。
export function checker(n) {
  const byId = new Float64Array(9*n).fill(-1)
  return (ref,h,name) => {
    assert.equal(h.n,ref.n,name)
    for (let j = 0; j < ref.n; j++) byId[ref.id[j]] = ref.d2[j]
    for (let j = 0; j < h.n; j++) {
      const id = h.id[j]
      if (byId[id] !== h.d2[j]) assert.fail(name+' id '+id+' got '+h.d2[j]+' expected '+byId[id])
      byId[id] = -1
      if (h.k) assert.equal(id,ref.id[j],name+' rank '+j)
    }
  }
}

function projected(m,q,i) {
  const t = 12*i, p = m.xyz
  return Array.from({length:4},(_,j) => {
    const a = t+3*j, w = at(q.w,p,a)
    return [at(q.x,p,a)/w,at(q.y,p,a)/w]
  })
}

// 第二套窄相测试，用最近点和水平射线奇偶计数，对照共用的叉积距离和同向判定。
function independent(m,q) {
  const all = []
  function allow(id,d) { if (d <= q.radius*q.radius) all.push([id,d]) }
  for (let i = 0; i < m.n; i++) {
    const ring = projected(m,q,i)
    let inside = false, closest = Infinity
    for (let j = 0; j < 4; j++) {
      const [a,b] = ring[j], [c,d] = ring[(j+1)%4], dx = c-a, dy = d-b
      const len = dx*dx+dy*dy
      const f = len ? Math.min(1,Math.max(0,-(a*dx+b*dy)/len)) : 0
      const dist = (a+f*dx)**2+(b+f*dy)**2
      closest = Math.min(closest,dist)
      if ((b > 0) !== (d > 0) && a-b*dx/dy > 0) inside = !inside
      if (m.mask[i] & (1 << j)) allow(9*i+j,a*a+b*b)
      if (m.mask[i] & (16 << j)) allow(9*i+4+j,dist)
    }
    allow(9*i+8,inside ? 0 : closest)
  }
  return all.sort((a,b) => a[0]-b[0])
}

function exercise(m,views) {
  const trees = [build(m,false),build(m,true)], groups = groupOracle(m,trees[0])
  assert.deepEqual(trees[0].order,trees[1].order)
  const check = checker(m.n), ref = new Hits(9*m.n), out = new Hits(9*m.n)
  for (const q of views) {
    scan(m,q,0,null,ref)
    const viaClosest = independent(m,q)
    assert.equal(viaClosest.length,ref.n)
    viaClosest.forEach(([id,d],j) => {
      assert.equal(id,ref.id[j])
      assert(Math.abs(d-ref.d2[j]) < 1e-8*Math.max(1,d))
    })
    // 对每个节点，直接拿所有后代填充面的距离核对下界，含未走到的分支。
    const wide = { ...q, radius: 1e7 }
    scan(m,wide,0,null,ref)
    const distances = new Float64Array(m.n)
    for (let i = 0; i < ref.n; i++) if (ref.id[i]%9 === 8) distances[(ref.id[i]-8)/9] = ref.d2[i]
    for (const tree of trees) {
      function verify(node,lo,hi) {
        let min = Infinity
        if (tree.right[node]) {
          const mid = (lo+hi) >> 1
          min = Math.min(verify(node+1,lo,mid),verify(tree.right[node],mid,hi))
        } else for (let j = lo; j < hi; j++) min = Math.min(min,distances[tree.order[j]])
        assert(lower(tree,node,q) <= min+1e-7)
        return min
      }
      verify(0,0,m.n)
    }
    for (const tags of [null,groups(q)]) {
      scan(m,q,0,tags,ref)
      const sorted = Array.from({length:ref.n},(_,i) => [ref.id[i],ref.d2[i]])
        .sort(([a,x],[b,y]) => x-y || a-b)
      for (const k of [0,1,32]) {
        scan(m,q,k,tags,ref)
        if (k) assert.deepEqual(Array.from(ref.id.subarray(0,ref.n)),sorted.slice(0,k).map(p=>p[0]))
        for (const tree of trees) {
          query(tree,m,q,k,!!tags,out)
          check(ref,out,'边界对拍')
        }
      }
    }
  }
}

export function selfTest() {
  // 正交正视 x,z 平面。含圆周相切、圆心仅在面内、退化投影、32 名并列。
  const front = (x,y,r) => camera(0,0,4,4,true,x,y,r)
  const tile = scene(65)
  for (let i = 0; i < tile.n; i++) tile.xyz.set([-1,0,-1, 1,0,-1, 1,0,1, -1,0,1],12*i)
  exercise(tile,[front(0,0,0),front(2,0,1),front(-4,-5,5),front(1,1,0),front(20,0,1)])
  const out = new Hits(9*tile.n)
  query(build(tile,true),tile,front(0,0,0),32,false,out)
  assert.equal(out.n,32)
  assert.equal(out.id[31],31*9+8)
  // 侧看一个沿 x 轴宽 1 的矩形，投影直径恰 1 不合并。缩到 0.99 时，跨圈边仍不合并。
  for (const size of [1,.99]) {
    for (let i = 0; i < tile.n; i++) tile.xyz.set([0,0,0, size,0,0, size,1,0, 0,1,0],12*i)
    exercise(tile,[front(0,0,1),front(0,0,.5),front(.2,1,1),front(-1,0,0)])
    query(build(tile,false),tile,front(0,0,1),0,true,out)
    assert.equal(out.n,size === 1 ? 9*tile.n : 1)
    query(build(tile,false),tile,front(0,0,.5),0,true,out)
    assert.equal(out.groups,0)
  }
  const r = random(8096)
  for (const m of [blinds(149),mixed(317)]) {
    const qs = [...queries(m,false,48), ...queries(m,true,12)]
    for (let i = 0; i < 60; i++)
      qs.push(camera(r()*6,r()*3-1.5,3.5+10*r(),1200,i%2===0,200*r()-100,200*r()-100,r()*300))
    exercise(m,qs)
  }
  console.error('通过独立距离、逐节点下界、并列、退化、相切、亚像素与随机对拍')
}
