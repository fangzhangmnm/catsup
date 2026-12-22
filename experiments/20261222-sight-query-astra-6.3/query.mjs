// GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21
// 距离全用平方像素。一个面独占连续九个编号，依次为四角、四边、填充面。
// 邻面共有的点和边仅由一面持有。候选集忽略顺序，取 K 时同距按编号小者优先。
export class Hits {
  constructor(capacity) {
    this.id = new Uint32Array(capacity)
    this.d2 = new Float64Array(capacity)
  }
  begin(q, k) {
    this.k = k
    this.limit = q.radius*q.radius
    this.n = this.visited = this.tested = this.groups = 0
  }
  add(id,d) {
    if (d > this.limit) return
    let j = this.n
    if (this.k) {
      while (j && (this.d2[j-1] > d || (this.d2[j-1] === d && this.id[j-1] > id))) {
        if (j < this.k) {
          this.id[j] = this.id[j-1]
          this.d2[j] = this.d2[j-1]
        }
        j--
      }
      if (j === this.k) return
    }
    this.id[j] = id
    this.d2[j] = d
    if (this.k === 0 || this.n < this.k) this.n++
    if (this.k && this.n === this.k) this.limit = this.d2[this.n-1]
  }
}

export function at(row,p,t) {
  return row[0]*p[t]+row[1]*p[t+1]+row[2]*p[t+2]+row[3]
}

function segment(x,y,u,v) {
  const dx = u-x, dy = v-y, dot = -x*dx-y*dy
  if (dot <= 0) return x*x+y*y
  const len = dx*dx+dy*dy
  if (dot >= len) return u*u+v*v
  const cross = x*v-y*u
  return cross*cross/len
}

// 透视下各角 W>0。凸面投影仍凸。退化成线或点时只取边的最短距离。
export function exact(m,i,q,h,group=0) {
  const p = m.xyz, t = 12*i, id = 9*i, mask = m.mask[i]
  const a = at(q.w,p,t), b = at(q.w,p,t+3), c = at(q.w,p,t+6), d = at(q.w,p,t+9)
  const x = at(q.x,p,t)/a, y = at(q.y,p,t)/a
  const u = at(q.x,p,t+3)/b, v = at(q.y,p,t+3)/b
  const r = at(q.x,p,t+6)/c, s = at(q.y,p,t+6)/c
  const f = at(q.x,p,t+9)/d, g = at(q.y,p,t+9)/d
  const ab = segment(x,y,u,v), bc = segment(u,v,r,s)
  const cd = segment(r,s,f,g), da = segment(f,g,x,y)
  const e0 = x*v-y*u, e1 = u*s-v*r, e2 = r*g-s*f, e3 = f*y-g*x
  const low = Math.min(e0,e1,e2,e3), high = Math.max(e0,e1,e2,e3)
  const face = (low >= 0 && high > 0 || high <= 0 && low < 0) ? 0 : Math.min(ab,bc,cd,da)
  const aa = x*x+y*y, bb = u*u+v*v, cc = r*r+s*s, dd = f*f+g*g
  h.tested++
  if (group === 1) return // 全扫在逐面计算后才应用参考分组
  if (!group) {
    if (mask & 1) h.add(id,aa)
    if (mask & 2) h.add(id+1,bb)
    if (mask & 4) h.add(id+2,cc)
    if (mask & 8) h.add(id+3,dd)
    if (mask & 16) h.add(id+4,ab)
    if (mask & 32) h.add(id+5,bc)
    if (mask & 64) h.add(id+6,cd)
    if (mask & 128) h.add(id+7,da)
  } else h.groups++
  h.add(id+8,face)
}

export function scan(m,q,k,groups,h) {
  h.begin(q,k)
  for (let i = 0; i < m.n; i++) exact(m,i,q,h,groups ? groups[i] : 0)
}

function radius(a,x,y,z) {
  return Math.abs(a[0])*x + Math.abs(a[1])*y + Math.abs(a[2])*z
}

// X,Y 是减掉光标坐标后的投影分子，先不除 W。把盒投上 X、Y 两个轴，
// 到两区间的距离平方相加，再除 Wmax²，给出屏距平方下界。
// 双端盒再沿两端中心连线的法向测一次。只在严格更远时剪枝，保留同距者。
export function lower(tree,node,q) {
  const b = tree.box, t = tree.stride*node, X = q.x, Y = q.y, W = q.w
  const a = (b[t+3]-b[t])*.5, c = (b[t+4]-b[t+1])*.5, d = (b[t+5]-b[t+2])*.5
  const x = b[t]+a, y = b[t+1]+c, z = b[t+2]+d
  const u = X[0]*x+X[1]*y+X[2]*z+X[3], v = Y[0]*x+Y[1]*y+Y[2]*z+Y[3]
  const ru = radius(X,a,c,d), rv = radius(Y,a,c,d)
  const w = W[0]*x+W[1]*y+W[2]*z+W[3]+radius(W,a,c,d)
  if (tree.stride === 6) {
    const dx = Math.max(0,Math.abs(u)-ru), dy = Math.max(0,Math.abs(v)-rv)
    return (dx*dx+dy*dy)/(w*w)
  }
  const e = (b[t+9]-b[t+6])*.5, f = (b[t+10]-b[t+7])*.5, g = (b[t+11]-b[t+8])*.5
  const l = b[t+6]+e, m = b[t+7]+f, n = b[t+8]+g
  const s = X[0]*l+X[1]*m+X[2]*n+X[3], r = Y[0]*l+Y[1]*m+Y[2]*n+Y[3]
  const rs = radius(X,e,f,g), rr = radius(Y,e,f,g)
  const maxW = Math.max(w, W[0]*l+W[1]*m+W[2]*n+W[3]+radius(W,e,f,g))
  const dx = Math.max(0,Math.min(u-ru,s-rs),Math.min(-u-ru,-s-rs))
  const dy = Math.max(0,Math.min(v-rv,r-rr),Math.min(-v-rv,-r-rr))
  const nx = v-r, ny = s-u, norm = nx*nx+ny*ny
  let distance = dx*dx+dy*dy
  if (norm > 0) {
    // 在三维盒上直接取 nx X + ny Y 的区间，不需要投八角。两端都算，避免假定浮点正交。
    const px = Math.abs(nx*X[0]+ny*Y[0]), py = Math.abs(nx*X[1]+ny*Y[1])
    const pz = Math.abs(nx*X[2]+ny*Y[2])
    const h0 = nx*u+ny*v, h1 = nx*s+ny*r
    const r0 = px*a+py*c+pz*d, r1 = px*e+py*f+pz*g
    const sep = Math.max(0, Math.min(h0-r0,h1-r1), Math.min(-h0-r0,-h1-r1))
    distance = Math.max(distance,sep*sep/norm)
  }
  return distance/(maxW*maxW)
}

// 统一按两盒合成的世界 AABB 判团。只合并整个屏幕包围矩形都在原查询圆内的节点。
function tiny(tree,node,q) {
  const b = tree.box, t = tree.stride*node, k = tree.stride === 6 ? t : t+6
  const x0 = Math.min(b[t],b[k]), y0 = Math.min(b[t+1],b[k+1]), z0 = Math.min(b[t+2],b[k+2])
  const x1 = Math.max(b[t+3],b[k+3]), y1 = Math.max(b[t+4],b[k+4]), z1 = Math.max(b[t+5],b[k+5])
  const X = q.x, Y = q.y, W = q.w
  let l = Infinity, r = -Infinity, u = Infinity, d = -Infinity
  for (let i = 0; i < 8; i++) {
    const x = i&1 ? x1 : x0, y = i&2 ? y1 : y0, z = i&4 ? z1 : z0
    const w = W[0]*x+W[1]*y+W[2]*z+W[3]
    if (w <= 0) return false
    const a = (X[0]*x+X[1]*y+X[2]*z+X[3])/w, v = (Y[0]*x+Y[1]*y+Y[2]*z+Y[3])/w
    l = Math.min(l,a); r = Math.max(r,a)
    u = Math.min(u,v); d = Math.max(d,v)
    if ((r-l)**2+(d-u)**2 >= 1) return false
  }
  return Math.max(l*l,r*r)+Math.max(u*u,d*d) <= q.radius*q.radius
}

// 在本实验坐标和相机范围内，给剪枝留 1e-7 平方像素浮点余量，精判和排序不放宽。
export function query(tree,m,q,k,collapse,h) {
  h.begin(q,k)
  const { order, right } = tree
  function visit(node,lo,hi,bound) {
    h.visited++
    if (bound > h.limit + 1e-7) return
    if (collapse && tiny(tree,node,q)) {
      exact(m,order[lo],q,h,2)
      return
    }
    const a = node+1, b = right[node]
    if (!b) {
      for (let i = lo; i < hi; i++) exact(m,order[i],q,h)
      return
    }
    const mid = (lo+hi) >> 1, la = lower(tree,a,q), lb = lower(tree,b,q)
    if (k && la > lb) {
      visit(b,mid,hi,lb)
      visit(a,lo,mid,la)
    } else {
      visit(a,lo,mid,la)
      visit(b,mid,hi,lb)
    }
  }
  visit(0,0,m.n,lower(tree,0,q))
}
