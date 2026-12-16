// minccino/providers/three/placement-overlay.ts —— 「照一份摆放画」的两种辅助几何（OverlayPlacementEdges / OverlayPlacementPoints）的 three 画法。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 4 刀；以前是 render3.ts 里的 syncPoints、syncSoftEdges，和借内容的线节点画的编辑线）。
//
// 每一项一个节点，挂在那份摆放的 root 下（位置的换算 = 摆放的矩阵）；材质照这一项给的画法参数按需建、参数一样的共用。
// 不碰内容自己的线节点：内容的线画不画、用什么材质只看画风（render3.ts 的 dress）；这里只多画一遍。
// 这一帧没给的项 = 节点拿掉、自己建的几何放掉。那份摆放不在、那份几何没有边 / 点 = 当没有。
// 这里没有任何颜色值、像素数，也不认识交来的是什么（编辑线、软边淡线、选中的点……都只是「照这份摆放的边 / 点画一遍」）。
//
// 边现在会画的组合（别的组合 = 抛，等有人用的时候在这里加，不在别处另写一条路）：
//   · edges all + widthPx "edge"：走内容的线那一路——共用内容那份线几何（不另占显存），内容的线是粗线它就是粗线、是 1 像素线它就是 1 像素线；
//     材质 = 和内容的线同一套 shader、整组一色。颜色的写法也和内容的线一样（setHex：走小图的画风里比给的颜色暗，内容的线那一路的老毛病，账在绘制工单第 87 刀）。
//   · edges smooth + widthPx < 2：1 像素线，自己的一份几何（只有软边那几条，从上游再要一遍顶点数组；旗减掉「软边」那一位 = 每条都画）。
// 点：全部（共用内容那份点几何）或者某几行（属性共享、自己的索引）。
import * as THREE from "three";
import { contourLineMaterial } from "./contour-line-material.ts";
import { pointMaterial } from "./overlay-marks.ts";
import { type AuxLayers, type AuxPass, auxPassOf, setMatColor } from "./overlay-lines.ts";
import { LINE_ORDER } from "./line-visibility.ts";
import { LineSegments2 } from "../../../vendor/three/addons/lines/LineSegments2.js";
import { LINE_FLAG, type PoolGeometry } from "../../contract/scene-source.ts";
import type { OverlayOfPlacement, OverlayPlacementEdges, OverlayPlacementPoints, PlacementRef } from "../../overlay/index.ts";

/** 照摆放画的边排在内容的线之后（没写 layer 的时候）。内容的线上按段换材质的标记（选中的边）再排在它之后（render3.ts 的 MARK_LINE_ORDER）。 */
export const PLACEMENT_LINE_ORDER = LINE_ORDER + 0.1;

/** 一份摆放现在在显卡上的那一份（render3 交）：root = 这个摆放的节点；lines / points = 这份几何的线、点（没有 = null）；cells = 点那张表的几行 → 点几何里的第几格。 */
export interface PlacementOnGpu {
  readonly root: any;
  readonly lines: { readonly geo: any; readonly count: number; readonly instanced: boolean } | null;
  readonly points: { readonly geo: any } | null;
  cells(rows: readonly number[]): number[];
}
/** 这个文件向 render3 要的三样。 */
export interface PlacementHost {
  placement(ref: PlacementRef): PlacementOnGpu | null;
  /** 这份几何的线段属性（顶点数组传上显卡就放了，向上游再要一遍）；和显卡上那一份对不上 = null。 */
  lineAttributes(pool: string): PoolGeometry["lines"]["attributes"] | null;
  /** 新建一份粗的边线材质：和内容的粗线同一套轮廓线 shader、不要顶点色（线宽由 edgeWidth 每帧给）。 */
  thickEdgeMaterial(): any;
}

interface Entry { obj: any; root: any; kind: string; /** 自己建的几何（要放掉的）；共用内容的 = null。 */ own: any | null; /** 自己的索引、属性是源几何的（点的若干行）。 */ shared: boolean; src: any; key: string; pass: AuxPass }

export class PlacementOverlayDrawer {
  private objs = new Map<string, Entry>();
  private thickMats = new Map<string, any>();
  private pixelMats = new Map<string, any>();
  private hairMats = new Map<string, any>();
  private ptMats = new Map<string, any>();
  private edgeLinewidth = 1;
  constructor(private readonly host: PlacementHost, private readonly layers: AuxLayers) {}

  /** 这一帧有没有画在这一层的（没有就不画那一遍）。 */
  has(pass: AuxPass): boolean { for (const e of this.objs.values()) if (e.pass === pass && e.obj.visible) return true; return false; }
  /** 这一帧有没有画着的线（有 = 画线之前要先有面的平面那张图）。 */
  anyLines(): boolean { for (const e of this.objs.values()) if (e.kind !== "points" && e.obj.visible) return true; return false; }
  /** 探针：这个 id 这一帧画着没有 / 画在这一层的 id。 */
  isVisible(id: string): boolean { return !!this.objs.get(id)?.obj.visible; }
  idsIn(pass: AuxPass): string[] { return [...this.objs].filter(([, e]) => e.pass === pass && e.obj.visible).map(([id]) => id); }
  /** widthPx "edge" 的粗线每帧跟线稿粗细走（render3 的 syncLineScale、小图那一遍的换算各叫一次）。 */
  edgeWidth(linewidth: number): void { this.edgeLinewidth = linewidth; for (const m of this.thickMats.values()) m.linewidth = linewidth; }
  /** widthPx "edge" 的 1 像素线的材质：像素描边那一遍要给它们打「这是墨线」的记号（render3 的 inkMark），和内容的 1 像素线一样。 */
  inkMaterials(): any[] { return [...this.pixelMats.values()]; }

  private edgeMaterial(it: OverlayPlacementEdges, thick: boolean): any {
    const k = `${it.color}|${it.alpha ?? 1}`, by = thick ? this.thickMats : this.pixelMats;
    let m = by.get(k);
    if (!m) {
      m = thick ? this.host.thickEdgeMaterial() : contourLineMaterial({ color: 0xffffff });
      if (thick) m.linewidth = this.edgeLinewidth;
      if (it.alpha !== undefined && it.alpha < 1) { m.transparent = true; m.opacity = it.alpha; m.depthWrite = false; }
      by.set(k, m);
    }
    m.color.setHex(it.color);   // 和内容的线同一种写法（文件头）
    return m;
  }
  private hairMaterial(it: OverlayPlacementEdges, srgbOut: boolean): any {
    const k = `${it.color}|${it.alpha ?? 1}`;
    let m = this.hairMats.get(k);
    if (!m) { m = contourLineMaterial({ transparent: true, depthWrite: false }); this.hairMats.set(k, m); }
    setMatColor(m, it.color, srgbOut); m.opacity = it.alpha ?? 1;
    return m;
  }
  private drop(e: Entry): void {
    e.obj.parent?.remove(e.obj);
    if (e.own) { if (e.shared) e.own.deleteAttribute("position"); e.own.dispose(); }   // 共享的属性是源几何的，不跟着释放
  }
  /** 这一项的节点：没有、换了一种、那份摆放的 root 换了 = 重建。 */
  private entry(it: OverlayOfPlacement, kind: string, on: PlacementOnGpu, make: () => any): Entry {
    let e = this.objs.get(it.id);
    if (e && (e.kind !== kind || e.root !== on.root || e.obj.parent !== on.root)) { this.drop(e); e = undefined; }
    if (!e) {
      const obj = make(); obj.frustumCulled = false; obj.visible = false;
      on.root.add(obj);
      e = { obj, root: on.root, kind, own: null, shared: false, src: null, key: "\u0000", pass: "main" };
      this.objs.set(it.id, e);
    }
    e.pass = auxPassOf(it); e.obj.layers.set(this.layers[e.pass]);
    return e;
  }

  /** @param styled 主分辨率画进小图（风格那条路）：颜色按小图的约定写
   *  @param mainScale 主分辨率的一格 = 几个画布像素（不走小图 = 1）；dpr = 设备像素比 */
  sync(items: readonly OverlayOfPlacement[], styled: boolean, mainScale: number, dpr: number): void {
    const seen = new Set<string>();
    for (const it of items) {
      const on = this.host.placement(it.placement);
      if (!on) continue;
      if (it.kind === "placement_edges" ? this.syncEdges(it, on, styled) : this.syncPoints(it, on, mainScale, dpr)) seen.add(it.id);
    }
    for (const [id, e] of [...this.objs]) if (!seen.has(id)) { this.drop(e); this.objs.delete(id); }
  }

  private syncEdges(it: OverlayPlacementEdges, on: PlacementOnGpu, styled: boolean): boolean {
    const L = on.lines;
    if (!L || !(L.count > 0)) return false;
    const order = Math.max(it.layer ?? 0, PLACEMENT_LINE_ORDER);
    if (it.edges === "all" && it.widthPx === "edge") {
      const thick = L.instanced;
      const e = this.entry(it, thick ? "thick" : "pixel", on, () => (thick ? new LineSegments2(L.geo, this.edgeMaterial(it, true)) : new THREE.LineSegments(L.geo, this.edgeMaterial(it, false))));
      e.obj.geometry = L.geo; e.obj.material = this.edgeMaterial(it, thick); e.obj.renderOrder = order; e.obj.visible = true;
      return true;
    }
    if (it.edges === "smooth" && it.widthPx !== "edge" && it.widthPx < 2) {
      const e = this.entry(it, "hair", on, () => new THREE.LineSegments(new THREE.BufferGeometry(), this.hairMaterial(it, false)));
      if (e.src !== L.geo) {   // 那份几何重拿过（或者第一次）：软边那几条重建
        const A = this.host.lineAttributes(it.placement.pool);
        const P: number[] = [], O: number[] = [], W1: number[] = [], W2: number[] = [], F: number[] = [];
        if (A) {
          const a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, fl = A.flag.array;
          for (let s = 0; s < L.count; s++) {
            if (!(fl[s] & LINE_FLAG.SMOOTH)) continue;
            for (let q = 0; q < 3; q++) P.push(a[3 * s + q]); for (let q = 0; q < 3; q++) P.push(b[3 * s + q]);
            for (let q = 0; q < 3; q++) O.push(b[3 * s + q]); for (let q = 0; q < 3; q++) O.push(a[3 * s + q]);
            for (let k = 0; k < 2; k++) for (let q = 0; q < 3; q++) { W1.push(w1[3 * s + q]); W2.push(w2[3 * s + q]); }
            F.push(fl[s] & LINE_FLAG.FACES, fl[s] & LINE_FLAG.FACES);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); geo.setAttribute("aOther", new THREE.BufferAttribute(new Float32Array(O), 3));
        geo.setAttribute("aW1", new THREE.BufferAttribute(new Float32Array(W1), 3)); geo.setAttribute("aW2", new THREE.BufferAttribute(new Float32Array(W2), 3));
        geo.setAttribute("aFlag", new THREE.BufferAttribute(new Float32Array(F), 1));
        geo.setDrawRange(0, P.length / 3); geo.boundingSphere = L.geo.boundingSphere;
        e.obj.geometry.dispose(); e.obj.geometry = geo; e.own = geo; e.shared = false; e.src = L.geo;
      }
      e.obj.material = this.hairMaterial(it, styled && e.pass !== "native"); e.obj.renderOrder = order;
      e.obj.visible = e.obj.geometry.drawRange.count > 0;
      return true;
    }
    throw new Error(`照一份摆放的边画：edges ${it.edges} + widthPx ${it.widthPx} 这个组合还没有画法（src/minccino/providers/three/placement-overlay.ts 文件头）`);
  }

  private syncPoints(it: OverlayPlacementPoints, on: PlacementOnGpu, mainScale: number, dpr: number): boolean {
    const P = on.points;
    if (!P) return false;
    const e = this.entry(it, "points", on, () => new THREE.Points(P.geo, undefined));
    const mk = `${it.sizePx}|${it.shape}|${it.pull}|${it.color}|${it.depth}|${it.alpha ?? 1}|${e.pass}`;
    let mat = this.ptMats.get(mk); if (!mat) { mat = pointMaterial(it); this.ptMats.set(mk, mat); }
    mat.uniforms.uSize.value = Math.max(1, it.sizePx * dpr / (e.pass === "native" ? 1 : mainScale));   // 主分辨率的点在小图里按小图像素（和自带坐标的点一样）
    const key = it.rows ? [...new Set(Array.from(it.rows))].sort((a, b) => a - b).join(",") : "*";
    if (e.src !== P.geo || e.key !== key) {
      if (e.own) { e.own.deleteAttribute("position"); e.own.dispose(); e.own = null; }
      if (!it.rows) e.obj.geometry = P.geo;
      else {
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", P.geo.attributes.position);   // 属性共享，不拷
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(on.cells(key ? key.split(",").map(Number) : [])), 1)); geo.boundingSphere = P.geo.boundingSphere;
        e.obj.geometry = geo; e.own = geo; e.shared = true;
      }
      e.src = P.geo; e.key = key;
    }
    e.obj.material = mat; e.obj.renderOrder = it.layer ?? 0; e.obj.visible = true;
    return true;
  }
}
