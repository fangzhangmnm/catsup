// 两个小探针（BRep 工单第 2 刀）：① 面积门槛：边长多大的正方形老内核才长面；② 端点附近那一块：点离边 3 µm、沿边离端点 1 µm、离端点 3.16 µm，并不并、切不切。
// 用法：node experiments/20261218-brep-old-kernel-measure/probe-thresholds.mts
import { Kernel } from "../../src/kernel/kernel.ts";
const um = 1e-6;
for (const side of [10, 20, 30, 31, 32, 40, 100]) {
  const k = new Kernel(); const s = side * um;
  k.addEdges([[{ x: 0, y: 0 }, { x: s, y: 0 }], [{ x: s, y: 0 }, { x: s, y: s }], [{ x: s, y: s }, { x: 0, y: s }], [{ x: 0, y: s }, { x: 0, y: 0 }]]);
  const b = k.toBrep();
  console.log(`正方形 ${side} µm：点 ${b.vertices.length} 边 ${b.edges.length} 面 ${b.faces.length}`);
}
{
  const k = new Kernel();
  k.addEdges([[{ x: 0, y: 0 }, { x: 5 * um, y: 0 }]]);                 // A(0,0)–B(5,0)
  k.addEdges([[{ x: 1 * um, y: 3 * um }, { x: 1 * um, y: 1 }]]);       // P(1,3)–远处
  const b = k.toBrep();
  console.log(`端点附近：点 ${b.vertices.length} 边 ${b.edges.length}（4 点 2 边 = 没并也没切）`, b.vertices.map((v) => `(${(v.x / um).toFixed(0)},${(v.y / um).toFixed(0)})`).join(" "));
}
{
  const k = new Kernel();
  k.addEdges([[{ x: 0, y: 0 }, { x: 1, y: 0 }]]);                      // 1 m 长的边
  k.addEdges([[{ x: 1 * um, y: 3 * um }, { x: 1 * um, y: 1 }]]);       // 同样的 P，边很长
  const b = k.toBrep();
  console.log(`端点附近、长边：点 ${b.vertices.length} 边 ${b.edges.length}`);
}
