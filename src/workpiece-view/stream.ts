// src/workpiece-view/stream.ts —— 第四刀第五段：喂渲染的那一头。工件 → 引擎的 StreamProvider（src/minccino/contract/stream.ts）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第五段）
// 直白写法：每次 pull 用走法（lib/expansion）走一遍；藏着的、层关着的答跳过；每个摆着自由建模几何的物体一个 Placement；
// 每个用到的 asset 新建一个现成的 PoolMesh，吃第四段的显示契约（displayView），整份同步一次，出块。不留上一帧的池网格、不做增量。
// 现成的池网格把颜色烤进顶点，所以一份几何的块读了它自己和它的材质（材质的底色）；调色板和现有提供者（editor/stream-provider.ts）同一套。
// 留下来的状态只有三样：工件每变一次加一的数、块版本的计数（引擎契约要它全局单调）、材质 GUID → 交给引擎的材质引用（契约要同一个材质每次给同一个对象）。
import type { Guid, Workpiece } from "../../lib/workpiece/index.ts";
import { walk } from "../../lib/expansion/index.ts";
import type { Chunk, ChunkAttr, MaterialRef, Placement, StreamFrame, StreamProvider, StreamQuery, Vec3 } from "../minccino/index.ts";
import { PALETTE, hexToLinear } from "../minccino/index.ts";
import { PoolMesh, type PoolMeshEnv } from "../editor/pool-mesh.ts";
import type { Material } from "../scene/scene.ts";
import { displayView, materialOf } from "./display-mesh.ts";

const srgb = (hex: number): readonly [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const FACE_SRGB = srgb(PALETTE.face), EDGE_FACE = hexToLinear(PALETTE.edge), EDGE_WIRE = hexToLinear(PALETTE.edgeWire), EDGE_SEAM = hexToLinear(PALETTE.edgeAccent);   // 接缝 = 标记线那个颜色（同现有提供者）

/** 层的眼睛：这一层开着吗。null = 物体没有层（一路上都没写）。 */
export type LayerEye = (layer: Guid | null) => boolean;

export class WorkpieceStreamProvider implements StreamProvider {
  private readonly wp: Workpiece;
  private readonly root: Guid;
  private readonly eye: LayerEye;
  /** 工件每落定 / 撤销 / 重做一次加一（onChanges 只做这一件事）。 */
  private changes = 0;
  /** 一步开着时 contentKey 每次都不一样。 */
  private openTicks = 0;
  /** 上一次 pull 走到过的层：contentKey 问眼睛只问这些（层的眼睛变了 = 键变）。 */
  private layersSeen: (Guid | null)[] = [];
  private seq = 0;
  private readonly refs = new Map<Guid, { readonly color: string; readonly ref: MaterialRef }>();
  private sphere: { readonly at: string; readonly s: { c: Vec3; r: number } | null } | null = null;
  /** 上一次 pull 不画的：找不到的、硬表面的、读不懂的几何（各几个物体）。 */
  missing = 0; hardsurface = 0; unreadable = 0;

  constructor(wp: Workpiece, root: Guid, eye?: LayerEye) {
    this.wp = wp; this.root = root; this.eye = eye ?? (() => true);
    wp.onChanges(() => { this.changes++; });
  }

  contentKey(): string {
    const open = this.wp.openChanges() !== null ? `:open${++this.openTicks}` : "";
    return `${this.changes}${open}|${this.layersSeen.map((l) => (this.eye(l) ? 1 : 0)).join("")}`;
  }

  private refOf(m: Material): MaterialRef {
    const key = m.color.join(","), hit = this.refs.get(m.guid);
    if (hit && hit.color === key) return hit.ref;
    const ref: MaterialRef = { color: m.color };
    this.refs.set(m.guid, { color: key, ref });
    return ref;
  }

  private env(matOf: (slot: number | undefined) => Material | null, slotsSig: string): PoolMeshEnv {
    return {
      matOf, mapOf: () => null, slotsSig,
      faceColor: (mat) => (mat ? [mat.color[0], mat.color[1], mat.color[2]] : FACE_SRGB),
      edgeColor: (loose, seam) => (seam ? EDGE_SEAM : loose ? EDGE_WIRE : EDGE_FACE),
      seams: false, thick: false, singleSided: true, backLook: "show",
    };
  }

  /** 走一遍：每个要画的物体交给 visit（asset GUID、世界矩阵、路径、先后）。层和藏照第五段第 2 条：答跳过。 */
  private each(visit: (pool: Guid, xform: Float64Array, slot: string, index: number) => void): void {
    const seen = new Set<Guid | null>();
    let index = 0;
    this.missing = this.hardsurface = this.unreadable = 0;
    walk(this.wp, this.root, (o) => {
      seen.add(o.layer);
      if (o.hidden || !this.eye(o.layer)) return "skip";
      if (o.missing) { this.missing++; return "skip"; }
      const a = this.wp.asset(o.of);
      if (a && a.geometry && a.geometry.kinds().length) {
        if (a.geometry.kinds().includes("loop")) this.hardsurface++;
        else visit(o.of, o.matrix, o.path().join("/"), index++);
      }
      return o.looped ? "skip" : "descend";
    });
    this.layersSeen = [...seen];
  }

  pull(_q: StreamQuery): StreamFrame {
    const placements: Placement[] = [], chunks: Chunk[] = [], pools = new Map<Guid, boolean>();
    this.each((pool, m, slot, index) => {
      if (!pools.has(pool)) pools.set(pool, this.chunksOf(pool, chunks));
      if (pools.get(pool)) placements.push({ pool, xform: Array.from(m) as unknown as Placement["xform"], slot, index, tier: 0, singleSided: true });
    });
    return { chunks, placements, complete: true };
  }

  /** 一个 asset 的块：现成的池网格整份同步一次。读不懂的 = 不出块（记一个数），返回 false。 */
  private chunksOf(g: Guid, out: Chunk[]): boolean {
    const a = this.wp.asset(g)!;
    const v = displayView(a.geometry, a.property("smooth_default"), a.property("material_slots"), (m) => materialOf(this.wp, m));
    if (v.kind !== "freeform") { this.unreadable++; return false; }
    const slots = a.property("material_slots");
    const mesh = new PoolMesh();
    mesh.sync(v.view, this.env(v.matOf, JSON.stringify(slots ?? null)));
    for (const grp of mesh.groups.values()) {
      if (grp.store.count === 0) continue;
      const attributes: Record<string, ChunkAttr> = {};
      for (const sp of grp.store.specs) attributes[sp.name] = { array: grp.store.arrays[sp.name], size: sp.size, normalized: sp.type !== undefined && sp.type !== "f32" };
      out.push({ id: `${g}/${grp.key}`, pool: g, version: ++this.seq, kind: "tris", attributes, count: grp.store.end, dirty: { grown: true, ranges: [] }, ...(grp.mat ? { material: this.refOf(grp.mat) } : {}), ...(grp.side ? { side: grp.side } : {}) });
    }
    const L = mesh.lines, instanced = L.specs.some((sp) => sp.name === "seg"), attributes: Record<string, ChunkAttr> = {};
    for (const sp of L.specs) attributes[sp.name] = { array: L.arrays[sp.name], size: sp.size, normalized: sp.type !== undefined && sp.type !== "f32" };
    out.push({ id: `${g}/lines`, pool: g, version: ++this.seq, kind: "lines", attributes, count: instanced ? L.count : L.end, instanced, dirty: { grown: true, ranges: [] } });
    return true;
  }

  /** 场景包围球：照现有提供者的算法（所有画出来的点的世界坐标取轴对齐的盒子，球心 = 盒子中心，半径 = 半条对角线）。工件没变就用上次算的。 */
  bounds(): { c: Vec3; r: number } | null {
    const at = `${this.changes}|${this.layersSeen.map((l) => (this.eye(l) ? 1 : 0)).join("")}`;
    if (this.wp.openChanges() === null && this.sphere && this.sphere.at === at) return this.sphere.s;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    this.each((pool, m) => {
      const geo = this.wp.asset(pool)!.geometry!, q = geo.column("point", "position"), n = geo.rows("point");
      for (let i = 0; i < n; i++) {
        const x = q[3 * i] * 1e-6, y = q[3 * i + 1] * 1e-6, z = q[3 * i + 2] * 1e-6;
        for (let r = 0; r < 3; r++) { const w = m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3]; if (w < lo[r]) lo[r] = w; if (w > hi[r]) hi[r] = w; }
      }
    });
    const s = Number.isFinite(lo[0]) ? { c: { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 }, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 } : null;
    this.sphere = { at: `${this.changes}|${this.layersSeen.map((l) => (this.eye(l) ? 1 : 0)).join("")}`, s };
    return s;
  }
}
