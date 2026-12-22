// GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21
import assert from 'node:assert/strict'
import os from 'node:os'
import { writeFileSync } from 'node:fs'
import { blinds, house, mixed, queries } from './scenes.mjs'
import { Hits, scan, query } from './query.mjs'
import { build } from './tree.mjs'
import { checker, groupOracle, selfTest } from './checks.mjs'

const signed = 'GPT-6.3 Astra（型号据本次用户说明）· Codex · 2026-12-21'
const stamp = new Date().toISOString()
const count = 64, warm = 8, builds = 5
const sizes = [10000,50000,100000]
const names = ['全扫','轴盒','双端']
const modes = [['全交',0,false],['最近32',32,false],['合团',0,true],['合团再取32',32,true]]
const now = () => process.hrtime.bigint()
function median(arr) {
  const s = arr.slice().sort((a,b) => a-b), j = s.length>>1
  return (s[j]+s[s.length-1-j])/2
}
const max = arr => Math.max(...arr)
const pair = (arr,fmt=String) => fmt(median(arr))+' / '+fmt(max(arr))
const ms = ns => (ns/1e6).toFixed(4)
const mib = b => (b/1048576).toFixed(2)
const raw = ['# '+signed,'scene\tn\tmode\tview\tmethod\tns\tnodes\texactFaces\tgroups\thits']
const report = ['# 建树与逐次查询测量','', '> '+signed,
  '', stamp+' 开始，'+os.cpus()[0].model+'，'+process.platform+'/'+process.arch+'，Node '+process.version+
  '，nice '+os.getPriority()+'。每场景换 '+count+' 次视角，方法轮换先后，各先热身 '+warm+' 次。[逐次记录](samples.tsv)。','',
  '## 建树','',
  '全扫建树为 0 ms、0 MiB。建树时间为 '+builds+' 次的中位数 / 最大值。内存按常驻索引的类型数组字节计，另列建树暂用面心。拥挤直接复用房子的树。','',
  '| 场景 | 面数 | 结构 | 建树 ms | 常驻 MiB | 暂用 MiB | 节点 | 五次 ms |',
  '|---|---:|---|---:|---:|---:|---:|---|']
const rows = [], overlaps = []
let comparisons = 0

function construct(m,scene) {
  const trees = [], times = [[],[]]
  for (let i = 0; i < builds; i++) for (let j = 0; j < 2; j++) {
    const k = (i+j)%2
    const start = now()
    trees[k] = build(m,k === 1)
    times[k].push(Number(now()-start))
  }
  const [a,b] = trees
  assert.deepEqual(a.order,b.order)
  assert.deepEqual(a.right,b.right)
  trees.forEach((t,j) => report.push('| '+[scene,m.n,names[j+1],pair(times[j],ms),
    mib(t.bytes),mib(t.scratchBytes),t.right.length,times[j].map(ms).join(', ')].join(' | ')+' |'))
  return trees
}

function measure(m,scene,trees,crowded) {
  const check = checker(m.n), oracle = crowded && groupOracle(m,trees[0])
  const views = queries(m,crowded,count+warm)
  const output = names.map(() => new Hits(m.n*9))
  const exact32 = [], common = [], nearest = [], original = []
  for (const [mode,k,collapse] of crowded ? modes : modes.slice(0,1)) {
    const stats = names.map(() => ({ ns:[], nodes:[], tested:[], hits:[], groups:[] }))
    for (let iter = -warm; iter < count; iter++) {
      const q = views[iter < 0 ? count+iter : iter]
      const tags = collapse ? oracle(q) : null
      for (let j = 0; j < 3; j++) {
        const method = (iter+warm+j)%3, h = output[method]
        const start = now()
        if (!method) scan(m,q,k,tags,h)
        else query(trees[method-1],m,q,k,collapse,h)
        const ns = Number(now()-start)
        if (iter < 0) continue
        const s = stats[method]
        s.ns.push(ns); s.nodes.push(h.visited); s.tested.push(h.tested)
        s.hits.push(h.n); s.groups.push(h.groups)
        raw.push([scene,m.n,mode,iter,names[method],ns,h.visited,h.tested,h.groups,h.n].join('\t'))
      }
      const ref = output[0]
      assert.equal(ref.tested,m.n)
      if (crowded && !collapse && !k) assert.equal(ref.n,4*m.n+2)
      if (k) assert.equal(ref.n,32)
      for (let j = 1; j <= 2; j++) {
        check(ref,output[j],[scene,m.n,mode,iter,names[j]].join('/'))
        if (iter >= 0) comparisons++
      }
      if (iter >= 0 && k) {
        if (!collapse) {
          exact32.push(new Set(ref.id.subarray(0,32)))
          original.push(Math.sqrt(ref.d2[0]))
        } else {
          common.push(ref.id.subarray(0,32).filter(id => exact32[iter].has(id)).length)
          nearest.push(Math.sqrt(ref.d2[0])-original[iter])
        }
      }
    }
    stats.forEach((s,j) => {
      const base = stats[0].ns
      const fraction = (x,y) => (100*x/y).toFixed(3)+'%'
      rows.push('| '+[scene,m.n,mode,names[j],pair(s.ns,ms),
        fraction(median(s.ns),median(base))+' / '+fraction(max(s.ns),max(base)),
        pair(s.nodes),pair(s.tested),pair(s.hits),pair(s.groups)].join(' | ')+' |')
    })
    console.error(scene,m.n,mode,'ms',stats.map(s=>ms(median(s.ns))).join(' / '))
  }
  if (crowded) overlaps.push('| '+[m.n,Math.min(...common),median(common),max(common),
    pair(nearest,x=>x.toFixed(4))].join(' | ')+' |')
}

function main() {
  selfTest()
  if (process.argv.includes('--test')) return
  assert.equal(os.getPriority(),19,'请先检查 ps，再用 nice -n 19 运行')
  assert(process.execArgv.includes('--single-threaded'))
  const warmup = mixed(10000)
  for (let j = 0; j < 4; j++) build(warmup,j%2 === 0)
  for (const n of sizes) {
    for (const [scene,create] of [['房子',house],['百叶窗',blinds],['杂向',mixed]]) {
      const m = create(n), trees = construct(m,scene)
      measure(m,scene,trees,false)
      if (create === house) measure(m,'拥挤',trees,true)
    }
  }
  assert.equal(comparisons,count*7*3*2)
  report.push('','## 查询','','每格为中位数 / 本批最大值，比例分别除以同一行场景、规模、规则的全扫中位数 / 全扫最大值。两边的最大值可能来自不同查询。'+
    '节点含被剔除的，精算面数含团代表，候选为交回的点、边、面总数。团数指生成的团代表数，取 K 前计。全扫免费得到分组标签。'+
    '正式样本共对拍 '+comparisons+' 次，候选编号和距离全部相同。','',
    '| 场景 | 面数 | 规则 | 方法 | 查询 ms | 占全扫 | 节点 | 精算面数 | 候选 | 团数 |',
    '|---|---:|---|---|---:|---:|---:|---:|---:|---:|',...rows,
    '','## 两种 32 个的含义','','比较同视角合团前后的最近 32 个，按原始编号求交集。最短屏距增加量单位为像素。','',
    '| 面数 | 交集最少 | 交集中位 | 交集最多 | 最短屏距增加中位 / 最大 |','|---:|---:|---:|---:|---:|',...overlaps)
  for (const [file,lines] of [['results.md',report],['samples.tsv',raw]]) {
    writeFileSync(new URL(file,import.meta.url),lines.join('\n')+'\n')
  }
}
main()
