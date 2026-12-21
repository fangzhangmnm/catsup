// Codex (GPT-6) · 2026-12-21 · CatsUp c30ca18dc, BRep 第四刀的独立测量。
// 仓根运行 node experiments/20261221-brep-reading-cost/run.mjs（Node 24）。
// 只造内存里的网格。直接叫三个做法，不开文档、修改器、屏幕索引或 GPU。
// direct / shared 的读者只取法向及角、点行号校验值。snap / display 另量整份构建。
import { MESH_TRI_MESH as cut } from "../../src/derived-data/tri-mesh/from-mesh.ts";
import { MESH_SNAP_TARGET as snap } from "../../src/derived-data/snap-target/from-mesh.ts";
import { MESH_DISPLAY_GEOMETRY as display } from "../../src/derived-data/display-geometry/from-mesh.ts";
import { POINT_POSITION_UNIT } from "../../src/utilities/units/index.ts";
import { ringTriangles } from "../../src/utilities/geometry/index.ts";
import { pointPositionPerMeter } from "../../lib/mesh/index.ts";

function grid(n, scattered) {
  const w = n + 1, faces = n * n, points = w * w, edges = 2 * w * n, corners = 4 * faces;
  const position = new Float64Array(3 * points), ends = new Int32Array(2 * edges);
  const first = new Int32Array(faces), cp = new Int32Array(corners);
  const next = new Int32Array(corners), edge = new Int32Array(corners);
  for (let p = 0; p < points; p++) {
    position[3 * p] = (p % w) * 10000;
    position[3 * p + 1] = Math.floor(p / w) * 10000;
  }
  // 7919 和这两组样本的角数互素。打散只换角行号，面的顺序和角的绕向不变。
  const row = k => scattered ? (k * 7919) % corners : k;
  for (let f = 0; f < faces; f++) {
    const p = Math.floor(f / n) * w + f % n;
    const ps = [p, p + 1, p + w + 1, p + w], es = [f, n * w + p + 1, f + n, n * w + p];
    first[f] = row(4 * f);
    for (let k = 0; k < 4; k++) {
      const i = row(4 * f + k), e = es[k], j = (k + 1) % 4;
      cp[i] = ps[k]; next[i] = row(4 * f + j); edge[i] = e;
      ends[2 * e] = ps[k]; ends[2 * e + 1] = ps[j];
    }
  }
  const data = { point: { position }, edge: { point: ends }, corner: { point: cp, edge, next }, face: { corner: first } };
  const rows = { point: points, edge: edges, corner: corners, face: faces };
  const tables = {
    domains: () => Object.keys(rows), rows: d => rows[d], alive: (d, i) => i >= 0 && i < rows[d],
    column: (d, k) => data[d][k],
    columns: d => Object.keys(data[d]).map(name => ({
      name, tuple_size: data[d][name].length / rows[d], ...(d === "point" ? { unit: POINT_POSITION_UNIT } : {}),
    })),
  };
  return { tables, position, first, cp, next, faces, points };
}

// 本次三个做法都交独立定长数组。只数结果的有效数组字节，不含临时数组、JS 对象和分配余量。
function bytes(o, seen = new Set()) {
  if (!o || typeof o !== "object" || seen.has(o)) return 0;
  seen.add(o);
  if (ArrayBuffer.isView(o)) return o.byteLength;
  return Object.values(o).reduce((s, v) => s + bytes(v, seen), 0);
}

function probe(n, scattered, downstream) {
  const { tables, position, first, cp, next, faces, points } = grid(n, scattered);
  const per = pointPositionPerMeter(tables), { mesh, state } = cut.build(tables);
  const buf = new Int32Array(6), corners = new Int32Array(4);
  const v = new Float64Array(12), normal = new Float64Array(3);

  // 强基线。四边面流式读，不留可重复查询的角表、位置、三角形或补算状态。
  function direct() {
    let sum = 0;
    for (let f = 0; f < faces; f++) {
      let c = first[f], m = 0;
      do {
        const p = cp[c], k = 3 * m;
        corners[m++] = c;
        for (let a = 0; a < 3; a++) v[k + a] = position[3 * p + a] / per;
        c = next[c];
      } while (c !== first[f]);
      const t = ringTriangles(v, m, buf, normal);
      sum += normal[2];
      for (let i = 0; i < 3 * t; i++) { const j = corners[buf[i]]; sum += j + cp[j]; }
    }
    return sum;
  }

  function read(m, indirect) {
    let sum = 0;
    for (let f = 0; f < faces; f++) {
      sum += m.normal[3 * f + 2];
      for (let i = 3 * m.triStart[f], end = i + 3 * m.triCount[f]; i < end; i++) {
        const k = m.ringStart[f] + m.tri[i], c = m.ringCorner[k];
        sum += c + (indirect ? cp[c] : m.ringPoint[k]);
      }
    }
    return sum;
  }

  const z = 3 * (Math.floor(n / 2) * (n + 1) + Math.floor(n / 2)) + 2;
  function move() {
    position[z] = position[z] === 0 ? 100 : 0;
    if (!cut.patch(tables, mesh, state)) throw Error("Cannot patch");
    return mesh.position[z];
  }
  const verify = () => {
    const sum = direct();
    if (sum !== read(mesh, false) || sum !== read(mesh, true)) throw Error("Checksum mismatch");
  };
  verify();
  move(); verify(); move(); // 点 → 面已建，补算量的是往后的拖动
  const makeSnap = () => snap(tables, mesh);
  const makeDisplay = () => display(tables, mesh, {}, []);
  const sizes = { mesh: bytes(mesh), raw: bytes(state.raw), reverse: bytes(state.faces),
    snap: bytes(makeSnap()), display: bytes(makeDisplay()) };

  const cases = [
    ["direct2", () => direct() + direct()],
    ["build", () => cut.build(tables).mesh.triCount[12]],
    ["shared2", () => { const m = cut.build(tables).mesh; return read(m, false) + read(m, false); }],
    ["reuse2", () => read(mesh, false) + read(mesh, false)],
    ["indirect2", () => read(mesh, true) + read(mesh, true)],
    ["patch", move, 8],
  ];
  if (downstream) cases.push(["snap", () => makeSnap().tris.count], ["display", () => makeDisplay().tris.count]);
  const samples = Object.fromEntries(cases.map(([k]) => [k, []]));
  let digest = 0;
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < cases.length; j++) {
      const [key, fn, repetitions = 1] = cases[(i + j) % cases.length];
      const t = performance.now();
      for (let k = 0; k < repetitions; k++) digest += fn();
      if (i >= 5) samples[key].push((performance.now() - t) / repetitions);
    }
  }
  const ms = Object.fromEntries(Object.entries(samples).map(([k, a]) => [k, +a.sort((x, y) => x - y)[7].toFixed(4)]));
  console.log(JSON.stringify({ node: process.version, n, scattered, faces, points, sizes, ms, digest }));
}
probe(100, false, true);
probe(316, false, true);
probe(316, true, false);
