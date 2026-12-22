// GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21
// 轴向盒与双端盒共用同一棵按面心中位数划分的树。剔除只用几何包围，不依赖面心。
const LEAF = 8
function nodes(n) {
  if (n <= LEAF) return 1
  const h = n >> 1
  return 1 + nodes(h) + nodes(n-h)
}

function partition(order, centers, axis, lo, hi, mid) {
  const value = i => centers[3*order[i]+axis]
  while (hi-lo > 1) {
    const x = value(lo), y = value((lo+hi) >> 1), z = value(hi-1)
    const pivot = Math.max(Math.min(x,y), Math.min(Math.max(x,y),z))
    let left = lo, right = hi, i = lo
    while (i < right) {
      const d = value(i) - pivot
      if (d === 0) { i++; continue }
      const j = d < 0 ? left++ : --right
      const tmp = order[i]
      order[i] = order[j]
      order[j] = tmp
      if (d < 0) i++
    }
    if (mid < left) hi = left
    else if (mid > right) lo = right
    else return
  }
}

function splitAxis(order, centers, lo, hi) {
  let axis = 0, span = -1
  for (let a = 0; a < 3; a++) {
    let l = Infinity, h = -Infinity
    for (let i = lo; i < hi; i++) {
      const v = centers[3*order[i]+a]
      l = Math.min(l,v)
      h = Math.max(h,v)
    }
    if (h-l > span) { span = h-l; axis = a }
  }
  return axis
}

// 对边中点距离较远的那对为两端，位移绝对值最大的分量朝正。选反只影响松紧。
function start(p,t) {
  let best = -1, result = 0
  for (let j = 0; j < 2; j++) {
    let len = 0, sign = 0
    for (let k = t; k < t+3; k++) {
      const d = p[k+9]+p[k+(j ? 0 : 6)]-p[k+3]-p[k+(j ? 6 : 0)]
      len += d*d
      if (Math.abs(d) > Math.abs(sign)) sign = d
    }
    if (len > best) { best = len; result = j+(sign < 0 ? 2 : 0) }
  }
  return result
}

export function build(m, pair) {
  const { n, xyz: p } = m, size = nodes(n), stride = pair ? 12 : 6
  const order = new Uint32Array(n), centers = new Float64Array(3*n)
  const box = new Float64Array(size*stride), right = new Uint32Array(size)
  for (let i = 0; i < n; i++) {
    order[i] = i
    for (let j = 0; j < 3; j++) {
      const t = i*12+j
      centers[i*3+j] = .25*(p[t]+p[t+3]+p[t+6]+p[t+9])
    }
  }
  let next = 0
  function visit(lo,hi) {
    const node = next++, t = node*stride
    if (hi-lo <= LEAF) {
      for (let j = 0; j < stride; j++) box[t+j] = j%6 < 3 ? Infinity : -Infinity
      for (let i = lo; i < hi; i++) {
        const base = 12*order[i], s = pair ? start(p,base) : 0
        for (let j = 0; j < 4; j++) {
          const u = base+3*((s+j)&3), b = t+(pair && j >= 2 ? 6 : 0)
          for (let a = 0; a < 3; a++) {
            box[b+a] = Math.min(box[b+a], p[u+a])
            box[b+3+a] = Math.max(box[b+3+a], p[u+a])
          }
        }
      }
      return
    }
    const mid = (lo+hi) >> 1
    partition(order,centers,splitAxis(order,centers,lo,hi),lo,hi,mid)
    visit(lo,mid)
    right[node] = next
    visit(mid,hi)
    const l = t+stride, r = right[node]*stride
    for (let j = 0; j < stride; j++)
      box[t+j] = j%6 < 3 ? Math.min(box[l+j],box[r+j]) : Math.max(box[l+j],box[r+j])
  }
  visit(0,n)
  return { order, box, right, stride, bytes: order.byteLength+box.byteLength+right.byteLength,
    scratchBytes: centers.byteLength }
}
