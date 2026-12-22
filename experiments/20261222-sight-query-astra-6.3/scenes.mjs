// GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21
// 面按四角环序存。mask 的低四位管角点，接着四位管从该角出发的边。面本身必交。
import assert from 'node:assert/strict'

export function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export function scene(n) {
  return { n, xyz: new Float64Array(n * 12), mask: new Uint8Array(n).fill(255) }
}

// 从整张长方体表皮起步，沿竖向把顶面抬成双坡屋顶。山墙平面不变，屋脊恰在分格线上。
export function house(n) {
  const grid = { 10000: [48,40,35], 50000: [96,92,86], 100000: [146,137,106] }[n]
  const m = scene(n), seen = new Set(), edges = new Set()
  const p = [0,0,0], ids = [0,0,0,0], stride = (grid[0]+1)*(grid[1]+1)*(grid[2]+1)
  let i = 0
  for (let a = 0; a < 3; a++) {
    const b = (a+1)%3, c = (a+2)%3
    for (p[a] of [0, grid[a]]) {
      for (let v = 0; v < grid[c]; v++) for (let u = 0; u < grid[b]; u++, i++) {
        let mask = 0
        for (let j = 0; j < 4; j++) {
          p[b] = u + (j === 1 || j === 2 ? 1 : 0)
          p[c] = v + (j >= 2 ? 1 : 0)
          const id = p[0]+(grid[0]+1)*(p[1]+(grid[1]+1)*p[2])
          ids[j] = id
          if (!seen.has(id)) {
            seen.add(id)
            mask |= 1 << j
          }
          const x = 2*p[0]/grid[0]-1, t = i*12+j*3
          m.xyz[t] = x
          m.xyz[t+1] = 1.6*p[1]/grid[1]-.8
          m.xyz[t+2] = -.8 + (1.35 + .48*(1-Math.abs(x)))*p[2]/grid[2]
        }
        for (let j = 0; j < 4; j++) {
          const x = ids[j], y = ids[(j+1)%4], id = Math.min(x,y)*stride+Math.max(x,y)
          if (!edges.has(id)) {
            edges.add(id)
            mask |= 16 << j
          }
        }
        m.mask[i] = mask
      }
    }
  }
  assert.equal(i, n)
  assert.equal(seen.size, n+2)
  assert.equal(edges.size, 2*n)
  return m
}

// u, v 是两条半边。故意轮换环的起点和方向，不给索引预对齐的端点。
function quad(m, i, x,y,z, ux,uy,uz, vx,vy,vz) {
  for (let j = 0; j < 4; j++) {
    const k = (i + (i & 4 ? -j : j)) & 3
    const a = k === 1 || k === 2 ? 1 : -1, b = k < 2 ? -1 : 1
    const t = 12*i+3*j
    m.xyz[t] = x+a*ux+b*vx
    m.xyz[t+1] = y+a*uy+b*vy
    m.xyz[t+2] = z+a*uz+b*vz
  }
}

export function blinds(n) {
  const m = scene(n), c = Math.cos(.63), s = Math.sin(.63)
  for (let i = 0; i < n; i++) {
    const h = 2*(i+.5)/n-1
    quad(m, i, -s*h,c*h,.14*h, c,s,.22, -s*.65/n,c*.65/n,.55/n)
  }
  return m
}

export function mixed(n) {
  const m = scene(n), r = random(123456)
  for (let i = 0; i < n; i++) {
    const a = r()*2*Math.PI, c = Math.cos(a), s = Math.sin(a)
    const z = 2*r()-1, f = Math.sqrt(1-z*z), b = r()*2*Math.PI
    const l = (i%8 ? .025 : .32)*(.3+.7*r()), w = .003+.012*r()
    const u = Math.cos(b)*w, v = Math.sin(b)*w
    quad(m, i, 2*r()-1,2*r()-1,2*r()-1, c*f*l,s*f*l,z*l,
      -s*u-c*z*v, c*u-s*z*v, f*v)
  }
  return m
}

// 投到以光标为原点的像素坐标 (X/W,Y/W)。三行仿射式，W 对正交恒为 1。
export function camera(yaw, pitch, distance, focal, ortho, x, y, radius) {
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch)
  const f = ortho ? focal/distance : focal
  const w = ortho ? [0,0,0,1] : [b*c,-a*c,d,distance]
  const row = (u,v,t,h) => [f*u-h*w[0], f*v-h*w[1], f*t-h*w[2], -h*w[3]]
  return { x: row(a,b,0,x), y: row(-b*d,a*d,c,y), w, radius }
}

export function queries(m, crowded, count) {
  const r = random(71351)
  return Array.from({ length: count }, (_,i) => {
    const yaw = (i*.381966+r()*.035)*2*Math.PI, pitch = r()*2.4-1.2
    const dist = crowded ? 400 : 4+r()*1.6, ortho = i%4 === 0
    const view = (x,y) => camera(yaw,pitch,dist,1300,ortho,x,y,12)
    let x = (r()-.5)*680, y = (r()-.5)*560
    if (crowded) {
      x *= .01
      y *= .01
    } else if (i%2 === 0) {
      const t = Math.floor(r()*m.n)*12, p = m.xyz, q = view(0,0)
      const at = a => a[0]*p[t]+a[1]*p[t+1]+a[2]*p[t+2]+a[3]
      x = at(q.x)/at(q.w)+r()*14-7
      y = at(q.y)/at(q.w)+r()*14-7
    }
    return view(x,y)
  })
}
