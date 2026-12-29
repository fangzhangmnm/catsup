// minccino/providers/three/placement-overlay.ts —— 「照一份摆放画」的三种辅助几何（OverlayPlacementFaces / OverlayPlacementEdges / OverlayPlacementPoints）的 three 画法。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 4 刀；以前是 render3.ts 里的 syncPoints、syncSoftEdges，和借内容的线节点画的编辑线）。
//
// 每一项一个节点，挂在那份摆放的 root 下（位置的换算 = 摆放的矩阵）；材质照这一项给的画法参数按需建、参数一样的共用。
// 不碰内容自己的线节点：内容的线画不画、用什么材质只看画风（render3.ts 的 dress）；这里只多画一遍。
// 这一帧没给的项 = 节点拿掉、自己建的几何放掉。那份摆放不在、那份几何没有边 / 点 = 当没有。
// 这里没有任何颜色值、像素数，也不认识交来的是什么（编辑线、软边淡线、选中的点……都只是「照这份摆放的面 / 边 / 点画一遍」）。
//
// 边现在会画的组合（别的组合 = 抛，等有人用的时候在这里加，不在别处另写一条路）：
//   · edges all + widthPx "edge"，没点名哪几行：走内容的线那一路——共用内容那份线几何（不另占显存），内容的线是粗线它就是粗线、是 1 像素线它就是 1 像素线；
//     材质 = 和内容的线同一套 shader、整组一色。颜色的写法也和内容的线一样（setHex：走小图的画风里比给的颜色暗，内容的线那一路的老毛病，账在绘制工单第 87 刀）。
//   · edges all + widthPx "edge" + 点了名的（rows / aroundFaces；接口工单第 5 刀，2026-12-16 Claude Opus 5.5）：自己的一份几何，每条都画（软边也画），一律照外轮廓那么粗；
//     走小图的画风里是 1 像素线，别的是粗线。颜色照给的 sRGB 写，没有上面那个毛病。
//   · edges smooth + widthPx < 2：1 像素线，自己的一份几何（只有软边那几条，从上游再要一遍顶点数组；旗减掉「软边」那一位 = 每条都画）。
//   · edges content（第 6 刀）：内容的线这一帧画着的那些，原样盖一遍——共用它的几何，粗细、画哪些边和内容那份线材质共用同一组 uniform。盖一层 = 只混颜色、不动透明通道（小图里那一格记着「这是墨线」）。
// 面（接口工单第 6 刀，2026-12-16 Claude Opus 5.5）：共用内容那份面几何，点名哪几行 = 属性共享、自己的索引。
//   · 露不露 = 线露不露的那一个判断（line-visibility.ts：同一个点和面的平面比，一样深 = 盖的这一层赢）；不推面、不加深度偏移、不写深度。
//   · 垫在网格、坐标轴、线底下靠画的先后（FACE_COVER_ORDER）：three 把透明的排在所有不透明的后面画，所以这几份材质记成不透明、混色自己写明（coverBlending）。
//   · holes cover：面的平面那张图在洞里没有这张面，判断交回「露」，洞里照涂；skip：照面 shader 同一个 faceHole 丢掉。
//   · 辉光那一遍里画成黑的：盖的这一层自己不发光，只把底下的光压暗（setGlowPass）。
// 一条边不叠着画两遍：同一份摆放上，被点了名的一项画着的边，排在它下面的项不画（overlay/index.ts 的 layer）。下面的项因此要踢掉几条时：1 像素线 = 共用属性、自己的索引；粗线 = 拷一份剩下的。
// 走小图的画风里，排在后处理之后 / 原分辨率那两遍（接口工单第 9 刀，2026-12-16 Claude Opus 5.5）：面、边、点都能画，颜色一律照给的 sRGB 写（小图里那个「比给的暗」的老毛病只留在跟内容一起画的那一遍）。
//   原分辨率那一遍画在画布上，1 像素线太细：edges all 的边画成粗线、照外轮廓那么粗，软边不在里面（软边另有自己的一项）。不走小图的画风本来就画在画布上，三遍一个样子。
//   edges content 只有跟内容一起画的。
// occludedAlpha：同一份几何再挂一个节点，材质换成「深度大于才画、半透明」的那一份。边、点都有（点 2026-12-28 Claude Code 加的）。
// 点：全部（共用内容那份点几何）或者某几行（属性共享、自己的索引）。
import * as THREE from "three";
import { contourLineMaterial, gpuLineFlag } from "./contour-line-material.ts";
import { pointMaterial } from "./overlay-marks.ts";
import { type AuxLayers, type AuxPass, auxPassOf, setMatColor } from "./overlay-lines.ts";
import { LINE_ORDER, VIS_FRAG, useLineVisibility } from "./line-visibility.ts";
import { FACE_BASE_GLSL, FACE_UV_VERT_DECL, FACE_UV_VERT_MAIN, HOLE_FRAG_MAIN, type FaceBaseUniforms } from "./face-base.ts";
import { LineSegments2 } from "../../../vendor/three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "../../../vendor/three/addons/lines/LineSegmentsGeometry.js";
import { LINE_FLAG, type PoolGeometry } from "../../contract/scene-source.ts";
import type { OverlayOfPlacement, OverlayPlacementEdges, OverlayPlacementFaces, OverlayPlacementPoints, PlacementRef } from "../../overlay/index.ts";

/** 照摆放画的边排在内容的线之后（没写 layer 的时候）。 */
export const PLACEMENT_LINE_ORDER = LINE_ORDER + 0.1;
/** 盖在内容的线上的那一层：内容的线之后、照摆放画的边之前。 */
const LINE_COVER_ORDER = LINE_ORDER + 0.05;
/** 盖在面上的那一层（没写 layer 的时候）：面（0）之后、网格（GRID_ORDER）之前。 */
const FACE_COVER_ORDER = 0.2;
/** 盖一层的混色：颜色照 alpha 混，透明通道不动。记成不透明 = 和内容的面、线排在同一队里，先后照 renderOrder。 */
function coverBlending(m: any): any {
  m.transparent = false; m.depthWrite = false;
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
}
const COVER_VERT = /* glsl */`${FACE_UV_VERT_DECL}
  varying highp vec4 vTrue;
  void main() { ${FACE_UV_VERT_MAIN} gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vTrue = gl_Position; }`;
const COVER_FRAG = /* glsl */`
  uniform vec3 uColor, uDark, uLight; uniform float uAlpha; uniform bool uSkipHoles; uniform int uAgainst; uniform highp sampler2D uUnder;   // uAgainst：0 不用 / 1 每一格 / 2 隔几格一个点
  ${FACE_BASE_GLSL}
  ${VIS_FRAG}
  void main() { if (uSkipHoles) { ${HOLE_FRAG_MAIN} } 
    if (uAgainst == 2) { ivec2 q = ivec2(gl_FragCoord.xy); if ((q.x & 1) != 0 || (q.y & 1) != 0 || ((q.x + q.y) & 3) != 0) discard; }
    lineVisibility();
    if (uAgainst == 0) { gl_FragColor = vec4(uColor, uAlpha); return; }
    float y = dot(texelFetch(uUnder, ivec2(gl_FragCoord.xy), 0).rgb, vec3(0.299, 0.587, 0.114));
    gl_FragColor = vec4(y < 0.5 ? uLight : uDark, 1.0); }   // 颜色已是 sRGB，直接出（和面的 shader 一样）`;

/** 一份摆放现在在显卡上的那一份（render3 交）：root = 这个摆放的节点；lines / points = 这份几何的线、点（没有 = null）；cells = 点那张表的几行 → 点几何里的第几格；segments = 边那张表的几行 → 线几何里的第几段；triangles = 面那张表的几行 → 第几个三角形。 */
export interface PlacementOnGpu {
  readonly root: any;
  /** 这份几何的面：side = 内容这一帧画哪一侧；bind = 每画一个节点之前把这份几何的图换进面的底色那一组 uniform。没有面 / 这一帧不画 = null。 */
  readonly faces: { readonly geo: any; readonly count: number; readonly side: number; readonly bind: (...a: any[]) => void } | null;
  /** 内容自己的线这一帧用的材质；不画 = null。 */
  readonly contentLine: any | null;
  readonly lines: { readonly geo: any; readonly count: number; readonly instanced: boolean } | null;
  readonly points: { readonly geo: any } | null;
  cells(rows: readonly number[]): number[];
  segments(rows: Iterable<number>): number[];
  /** 面那张表的几行 → 面几何里的第几个三角形。 */
  triangles(rows: Iterable<number>): number[];
}
/** 这个文件向 render3 要的几样。 */
export interface PlacementHost {
  placement(ref: PlacementRef): PlacementOnGpu | null;
  /** 这份几何的线段属性（顶点数组传上显卡就放了，向上游再要一遍）；和显卡上那一份对不上 = null。 */
  lineAttributes(pool: string): PoolGeometry["lines"]["attributes"] | null;
  /** 这份几何的每张面由哪几条边围成；说不出来 = null。 */
  faceEdges(pool: string): PoolGeometry["faceEdges"] | null;
  /** 新建一份粗的边线材质：和内容的粗线同一套轮廓线 shader、不要顶点色（线宽由 edgeWidth 每帧给）。occluded = 画被挡住的那一段的。 */
  thickEdgeMaterial(occluded: boolean): any;
  /** 面的底色那一组 uniform（洞照它认）。 */
  readonly faceBase: FaceBaseUniforms;
  /** 照底下的深浅挑颜色要的三样（每帧由小图那一遍设）：画之前那张小图、这一帧最深和最浅的颜色。 */
  readonly under: { readonly uUnder: { value: any }; readonly uDark: { value: any }; readonly uLight: { value: any } };
}

interface Entry { obj: any; /** 被挡住的那一段的节点（occludedAlpha；几何和 obj 共用）。 */ back: any | null; root: any; kind: string; /** 自己建的几何（要放掉的）；共用内容的 = null。 */ own: any | null; /** 被挡住的点踢掉了几个时自己的那一份索引（属性是源几何的）；没踢 = null，和 obj 共用。 */ backOwn: { geo: any; src: any; key: string } | null; /** 自己的索引、属性是源几何的。 */ shared: boolean; src: any; key: string; pass: AuxPass }
/** 一项点了名的边：哪几段。rows、aroundFaces 还是那两个对象、那份几何没换 = 不重算；gen = 重算过就变（下面的项拿它当键）。 */
interface Named { rows: OverlayPlacementEdges["rows"]; around: OverlayPlacementEdges["aroundFaces"]; src: any; segs: readonly number[]; gen: number }
type Lines = PoolGeometry["lines"]["attributes"];

/** 第几段 → 1 像素线的几何：每条都画（旗只留面数）。 */
function hairGeometry(A: Lines, segs: readonly number[]): any {
  const n = segs.length, P = new Float32Array(6 * n), O = new Float32Array(6 * n), W1 = new Float32Array(6 * n), W2 = new Float32Array(6 * n), F = new Float32Array(2 * n);
  const a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, fl = A.flag.array;
  segs.forEach((s, i) => {
    for (let q = 0; q < 3; q++) {
      const o = 6 * i + q;
      P[o] = O[o + 3] = a[3 * s + q]!; P[o + 3] = O[o] = b[3 * s + q]!;   // 每个顶点记另一头（轮廓判断用）
      W1[o] = W1[o + 3] = w1[3 * s + q]!; W2[o] = W2[o + 3] = w2[3 * s + q]!;
    }
    F[2 * i] = F[2 * i + 1] = fl[s]! & LINE_FLAG.FACES;
  });
  const geo = new THREE.BufferGeometry();
  for (const [name, arr, size] of [["position", P, 3], ["aOther", O, 3], ["aW1", W1, 3], ["aW2", W2, 3], ["aFlag", F, 1]] as const) geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
  geo.setDrawRange(0, 2 * n);
  return geo;
}
/** 第几段 → 粗线的几何。contour = 一律照外轮廓画（旗 0 = 没有挨着的面：总画、总加粗）；不然和内容的粗线同一条规矩。 */
function thickGeometry(A: Lines, segs: readonly number[], contour: boolean): any {
  const n = segs.length, S = new Float32Array(6 * n), W1 = new Float32Array(3 * n), W2 = new Float32Array(3 * n), F = new Float32Array(n);
  const a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, fl = A.flag.array;
  segs.forEach((s, i) => {
    for (let q = 0; q < 3; q++) { S[6 * i + q] = a[3 * s + q]!; S[6 * i + 3 + q] = b[3 * s + q]!; W1[3 * i + q] = w1[3 * s + q]!; W2[3 * i + q] = w2[3 * s + q]!; }
    F[i] = contour ? 0 : gpuLineFlag(fl[s]!);
  });
  const geo = new LineSegmentsGeometry(); geo.setPositions(S);
  geo.setAttribute("instanceW1", new THREE.InstancedBufferAttribute(W1, 3)); geo.setAttribute("instanceW2", new THREE.InstancedBufferAttribute(W2, 3)); geo.setAttribute("instanceFlag", new THREE.InstancedBufferAttribute(F, 1));
  return geo;
}
const orderOf = (it: OverlayPlacementEdges): number => it.edges === "content" ? LINE_COVER_ORDER : Math.max(it.layer ?? 0, PLACEMENT_LINE_ORDER);
/** 画法的几种材质：content = 走内容的线那一路（颜色的写法也和它一样）；named = 点了名的；smooth = 软边。 */
type EdgeMat = "content" | "named" | "smooth";

export class PlacementOverlayDrawer {
  private objs = new Map<string, Entry>();
  private edgeMats = new Map<string, { readonly m: any; readonly thick: boolean; readonly ink: boolean }>();
  private named = new Map<string, Named>();
  private namedGen = 0;
  private ptMats = new Map<string, any>();
  /** 盖一层的材质（面；内容的线照它那份材质各一份）。 */
  private faceMats = new Map<string, any>();
  private lineCovers = new Map<any, Map<string, any>>();
  private covers: { readonly color: any; readonly keep: any }[] = [];
  private edgeLinewidth = 1;
  constructor(private readonly host: PlacementHost, private readonly layers: AuxLayers) {}

  /** 这一帧有没有画在这一层的（没有就不画那一遍）。 */
  has(pass: AuxPass): boolean { for (const e of this.objs.values()) if (e.pass === pass && e.obj.visible) return true; return false; }
  /** 这一帧有没有照底下的深浅挑颜色的（要先把小图拷一份）。 */
  wantsUnder(items: readonly OverlayOfPlacement[]): boolean { return items.some((it) => it.kind === "placement_faces" && !!it.against); }
  /** 辉光那一遍：盖一层的都画成黑的（文件头）。 */
  setGlowPass(on: boolean): void { for (const c of this.covers) if (on) { c.keep.copy(c.color); c.color.multiplyScalar(0); } else c.color.copy(c.keep); }
  /** 这一帧有没有画着的线、盖在面上的（有 = 画线之前要先有面的平面那张图）。 */
  anyLines(): boolean { for (const e of this.objs.values()) if (e.kind !== "points" && e.obj.visible) return true; return false; }
  /** 探针：这个 id 这一帧画着没有 / 画在这一层的 id。 */
  isVisible(id: string): boolean { return !!this.objs.get(id)?.obj.visible; }
  idsIn(pass: AuxPass): string[] { return [...this.objs].filter(([, e]) => e.pass === pass && e.obj.visible).map(([id]) => id); }
  /** widthPx "edge" 的粗线每帧跟线稿粗细走（render3 的 syncLineScale、小图那一遍的换算各叫一次）。 */
  edgeWidth(linewidth: number): void { this.edgeLinewidth = linewidth; for (const e of this.edgeMats.values()) if (e.thick) e.m.linewidth = linewidth; }
  /** widthPx "edge" 的 1 像素线的材质（不含被挡住的那一段）：像素描边那一遍要给它们打「这是墨线」的记号（render3 的 inkMark），和内容的 1 像素线一样。 */
  inkMaterials(): any[] { return [...this.edgeMats.values()].filter((e) => e.ink).map((e) => e.m); }

  /** 一份边的材质。occluded = 被挡住的那一段的；srgbOut = 画进小图，颜色写 sRGB 原值（content 不写：文件头）。 */
  private edgeMaterial(it: OverlayPlacementEdges, kind: EdgeMat, thick: boolean, occluded: boolean, srgbOut: boolean, pass: AuxPass): any {
    const alpha = occluded ? it.occludedAlpha! : it.alpha ?? 1, k = `${kind}|${thick ? 1 : 0}|${occluded ? 1 : 0}|${it.color}|${alpha}|${pass}`;
    let e = this.edgeMats.get(k);
    if (!e) {
      const m = thick ? this.host.thickEdgeMaterial(occluded) : contourLineMaterial(occluded ? { depthFunc: THREE.GreaterDepth } : {}), see = occluded || alpha < 1 || kind === "smooth";
      if (thick) m.linewidth = this.edgeLinewidth;
      if (see) { m.transparent = true; m.opacity = alpha; }
      m.depthWrite = false;
      this.edgeMats.set(k, (e = { m, thick, ink: !thick && !see }));
    }
    if (kind === "content" && pass === "main") e.m.color.setHex(it.color); else setMatColor(e.m, it.color, srgbOut);
    return e.m;
  }
  /** 自己的几何放掉；共享的属性是源几何的，先摘下来、不跟着释放。 */
  private dropOwn(e: Entry): void {
    if (!e.own) return;
    if (e.shared) for (const name of Object.keys(e.own.attributes)) e.own.deleteAttribute(name);
    e.own.dispose(); e.own = null;
  }
  private drop(e: Entry): void { e.obj.parent?.remove(e.obj); e.back?.parent?.remove(e.back); this.dropOwn(e); this.dropBackOwn(e); }
  private dropBackOwn(e: Entry): void { if (!e.backOwn) return; e.backOwn.geo.deleteAttribute("position"); e.backOwn.geo.dispose(); e.backOwn = null; }
  /** 这一项的节点：没有、换了一种、那份摆放的 root 换了 = 重建。 */
  private entry(it: OverlayOfPlacement, kind: string, on: PlacementOnGpu, make: () => any): Entry {
    let e = this.objs.get(it.id);
    if (e && (e.kind !== kind || e.root !== on.root || e.obj.parent !== on.root)) { this.drop(e); e = undefined; }
    if (!e) {
      const obj = make(); obj.frustumCulled = false; obj.visible = false;
      on.root.add(obj);
      e = { obj, back: null, backOwn: null, root: on.root, kind, own: null, shared: false, src: null, key: "\u0000", pass: "main" };
      this.objs.set(it.id, e);
    }
    e.pass = auxPassOf(it); e.obj.layers.set(this.layers[e.pass]);
    return e;
  }

  /** @param styled 主分辨率画进小图（风格那条路）：颜色按小图的约定写
   *  @param mainPx 一个手感像素 = 主分辨率的几格；nativePx = 几个设备像素 */
  sync(items: readonly OverlayOfPlacement[], styled: boolean, mainPx: number, nativePx: number): void {
    const seen = new Set<string>();
    for (const it of items) {
      const on = this.host.placement(it.placement);
      if (!on) continue;
      if (it.kind === "placement_faces" ? this.syncFaces(it, on) : it.kind === "placement_points" ? this.syncPoints(it, on, items, mainPx, nativePx) : it.edges === "content" ? this.syncLineCover(it, on, styled) : this.syncEdges(it, on, items, styled)) seen.add(it.id);
    }
    for (const id of [...this.named.keys()]) if (!seen.has(id)) this.named.delete(id);
    for (const [id, e] of [...this.objs]) if (!seen.has(id)) { this.drop(e); this.objs.delete(id); }
  }

  /** 点了名的一项画哪几段（从小到大、不重复）；没点名 = null。 */
  private namedSegments(it: OverlayPlacementEdges, on: PlacementOnGpu): Named | null {
    if (!it.rows && !it.aroundFaces) return null;
    const src = on.lines!.geo;
    let n = this.named.get(it.id);
    if (n && n.rows === it.rows && n.around === it.aroundFaces && n.src === src) return n;
    const rows = new Set<number>(it.rows ? Array.from(it.rows) : []), fe = it.aroundFaces ? this.host.faceEdges(it.placement.pool) : null;
    if (fe) for (const f of Array.from(it.aroundFaces!)) if (f >= 0 && f + 1 < fe.start.length) for (let k = fe.start[f]!; k < fe.start[f + 1]!; k++) rows.add(fe.edge[k]!);
    n = { rows: it.rows, around: it.aroundFaces, src, segs: on.segments(rows).sort((a, b) => a - b), gen: ++this.namedGen };
    this.named.set(it.id, n);
    return n;
  }

  private syncEdges(it: OverlayPlacementEdges, on: PlacementOnGpu, items: readonly OverlayOfPlacement[], styled: boolean): boolean {
    const L = on.lines;
    if (!L || !(L.count > 0)) return false;
    const mine = this.namedSegments(it, on);
    const kind: EdgeMat | null = it.edges === "all" && it.widthPx === "edge" ? (mine ? "named" : "content") : it.edges === "smooth" && !mine && it.widthPx !== "edge" && it.widthPx < 2 ? "smooth" : null;
    if (!kind) throw new Error(`照一份摆放的边画：edges ${it.edges} + widthPx ${it.widthPx}${mine ? " + 点名" : ""} 这个组合还没有画法（src/minccino/providers/three/placement-overlay.ts 文件头）`);
    // 排在上面的、点了名的项画着的边，这一项不画
    const order = orderOf(it), at = items.indexOf(it), above: Named[] = [];
    items.forEach((o, i) => {
      if (o.kind !== "placement_edges" || o === it || o.placement.pool !== it.placement.pool || o.placement.id !== it.placement.id) return;
      if (orderOf(o) > order || (orderOf(o) === order && i > at)) { const n = this.namedSegments(o, on); if (n?.segs.length) above.push(n); }
    });
    const fine = styled && auxPassOf(it) === "native" && kind !== "smooth";   // 小图的画风里画在画布上的那一遍：一律粗线
    const thick = fine || (kind === "content" ? L.instanced : kind === "named" ? L.instanced || !styled : false);
    const e = this.entry(it, thick ? "thick" : "line", on, () => (thick ? new LineSegments2(new LineSegmentsGeometry(), undefined) : new THREE.LineSegments(L.geo, undefined)));
    const key = `${kind}|${fine ? 1 : 0}|${mine?.gen ?? "*"}|${above.map((n) => n.gen).join(",")}`;
    if (e.src !== L.geo || e.key !== key) {
      this.dropOwn(e);
      if (kind === "content" && !above.length && !fine) e.obj.geometry = L.geo;
      else {
        const off = new Set<number>(); for (const n of above) for (const s of n.segs) off.add(s);
        const A = kind === "content" && !thick ? null : this.host.lineAttributes(it.placement.pool), segs: number[] = [];
        if (mine) { for (const s of mine.segs) if (!off.has(s)) segs.push(s); }
        else for (let s = 0; s < L.count; s++) if (!off.has(s) && (kind === "smooth" ? A && A.flag.array[s]! & LINE_FLAG.SMOOTH : !(fine && A && A.flag.array[s]! & LINE_FLAG.SMOOTH))) segs.push(s);
        let geo: any;
        if (kind === "content" && !thick) {   // 属性共享，不拷
          geo = new THREE.BufferGeometry(); for (const name of Object.keys(L.geo.attributes)) geo.setAttribute(name, L.geo.attributes[name]);
          const idx = new Uint32Array(2 * segs.length); segs.forEach((s, i) => { idx[2 * i] = 2 * s; idx[2 * i + 1] = 2 * s + 1; });
          geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, idx.length); e.shared = true;
        } else { geo = !A ? new THREE.BufferGeometry() : thick ? thickGeometry(A, segs, kind === "named" || fine) : hairGeometry(A, segs); e.shared = false; }
        geo.boundingSphere = L.geo.boundingSphere; geo.userData.segments = e.shared || A ? segs.length : 0;   // 上游的线段属性和显卡上那一份对不上（A = null）= 这一帧不画
        e.obj.geometry = geo; e.own = geo;
      }
      e.src = L.geo; e.key = key;
    }
    const srgb = styled && e.pass !== "native";
    e.obj.material = this.edgeMaterial(it, kind, thick, false, srgb, e.pass); e.obj.renderOrder = order;
    e.obj.visible = !e.own || e.own.userData.segments > 0;
    if (it.occludedAlpha !== undefined) {
      if (!e.back) { e.back = thick ? new LineSegments2(e.obj.geometry, undefined) : new THREE.LineSegments(e.obj.geometry, undefined); e.back.frustumCulled = false; on.root.add(e.back); }
      e.back.geometry = e.obj.geometry; e.back.material = this.edgeMaterial(it, kind, thick, true, srgb, e.pass); e.back.renderOrder = order; e.back.layers.mask = e.obj.layers.mask; e.back.visible = e.obj.visible;
    } else if (e.back) e.back.visible = false;
    return true;
  }

  private syncFaces(it: OverlayPlacementFaces, on: PlacementOnGpu): boolean {
    const F = on.faces;
    if (!F) return false;
    const e = this.entry(it, "faces", on, () => new THREE.Mesh(F.geo, undefined));
    const key = it.rows ? Array.from(it.rows).join(",") : "*";
    if (e.src !== F.geo || e.key !== key) {
      this.dropOwn(e);
      if (!it.rows) e.obj.geometry = F.geo;
      else {
        const tris = on.triangles(new Set(Array.from(it.rows))), idx = new Uint32Array(3 * tris.length); tris.forEach((t, i) => { idx[3 * i] = 3 * t; idx[3 * i + 1] = 3 * t + 1; idx[3 * i + 2] = 3 * t + 2; });
        const geo = new THREE.BufferGeometry(); for (const name of Object.keys(F.geo.attributes)) geo.setAttribute(name, F.geo.attributes[name]);   // 属性共享，不拷
        geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = F.geo.boundingSphere; e.obj.geometry = geo; e.own = geo; e.shared = true;
      }
      e.src = F.geo; e.key = key;
    }
    const alpha = it.alpha ?? 1, mk = `${it.color}|${alpha}|${it.holes}|${F.side}|${it.against ?? ""}`;
    let m = this.faceMats.get(mk);
    if (!m) {
      const color = new THREE.Vector3(((it.color >> 16) & 255) / 255, ((it.color >> 8) & 255) / 255, (it.color & 255) / 255);
      m = new THREE.ShaderMaterial({ vertexShader: COVER_VERT, fragmentShader: COVER_FRAG, uniforms: { ...this.host.faceBase, ...this.host.under, uAgainst: { value: it.against === "every" ? 1 : it.against === "dots" ? 2 : 0 }, uColor: { value: color }, uAlpha: { value: alpha }, uSkipHoles: { value: it.holes === "skip" } }, side: F.side });
      coverBlending(useLineVisibility(m));
      this.faceMats.set(mk, m); this.covers.push({ color, keep: color.clone() });
    }
    e.obj.material = m; e.obj.onBeforeRender = F.bind; e.obj.renderOrder = it.layer ?? FACE_COVER_ORDER; e.obj.visible = !e.own || e.own.index.count > 0;
    return true;
  }
  /** edges content：内容的线画着的那些，原样盖一遍。 */
  private syncLineCover(it: OverlayPlacementEdges, on: PlacementOnGpu, styled: boolean): boolean {
    const L = on.lines, src = on.contentLine;
    if (!L || !(L.count > 0) || !src) return false;
    if (it.widthPx !== "edge" || it.rows || it.aroundFaces || it.occludedAlpha !== undefined || it.stage || it.resolution === "native") throw new Error("照一份摆放的边画：edges content 只有「原样盖一遍」这一种画法（src/minccino/providers/three/placement-overlay.ts 文件头）");
    const e = this.entry(it, L.instanced ? "cover-thick" : "cover", on, () => (L.instanced ? new LineSegments2(L.geo, undefined) : new THREE.LineSegments(L.geo, undefined)));
    const alpha = it.alpha ?? 1, mk = `${it.color}|${alpha}|${styled ? 1 : 0}`;
    let by = this.lineCovers.get(src); if (!by) this.lineCovers.set(src, (by = new Map()));
    let m = by.get(mk);
    if (!m) {
      m = L.instanced ? this.host.thickEdgeMaterial(false) : contourLineMaterial();
      for (const u of ["uEdges", "profileAdd", "linewidth"]) if (src.uniforms[u]) m.uniforms[u] = src.uniforms[u];   // 同一个对象：它每帧怎么换，这一份跟着换
      m.opacity = alpha; coverBlending(m); setMatColor(m, it.color, styled);
      by.set(mk, m); this.covers.push({ color: m.color, keep: m.color.clone() });
    }
    e.obj.geometry = L.geo; e.obj.material = m; e.obj.renderOrder = orderOf(it); e.obj.visible = true;
    return true;
  }

  /** 被挡住的点画哪一份几何：排在上面的、点了名的项画着的点踢掉（半透明的不叠着画两遍）；没有要踢的 = 和没挡住的同一份。 */
  private backPoints(e: Entry, it: OverlayPlacementPoints, on: PlacementOnGpu, items: readonly OverlayOfPlacement[]): any {
    const at = items.indexOf(it), above = items.filter((o, i): o is OverlayPlacementPoints => o.kind === "placement_points" && o !== it && !!o.rows && o.occludedAlpha !== undefined && o.placement.pool === it.placement.pool && o.placement.id === it.placement.id
      && ((o.layer ?? 0) > (it.layer ?? 0) || ((o.layer ?? 0) === (it.layer ?? 0) && i > at)));
    if (!above.length) { this.dropBackOwn(e); return e.obj.geometry; }
    const src = on.points!.geo, key = `${e.key}|${above.map((o) => Array.from(o.rows!).join(",")).join(";")}`;
    if (e.backOwn && e.backOwn.src === src && e.backOwn.key === key) return e.backOwn.geo;
    this.dropBackOwn(e);
    const off = new Set(above.flatMap((o) => on.cells(Array.from(o.rows!)))), mine: ArrayLike<number> = e.obj.geometry.index?.array ?? { length: src.attributes.position.count };
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", src.attributes.position);   // 属性共享，不拷
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(Array.from(mine, (c, i) => c ?? i).filter((c) => !off.has(c))), 1)); geo.boundingSphere = src.boundingSphere;
    e.backOwn = { geo, src, key };
    return geo;
  }
  private syncPoints(it: OverlayPlacementPoints, on: PlacementOnGpu, items: readonly OverlayOfPlacement[], mainPx: number, nativePx: number): boolean {
    const P = on.points;
    if (!P) return false;
    const e = this.entry(it, "points", on, () => new THREE.Points(P.geo, undefined));
    const mk = `${it.sizePx}|${it.shape}|${it.pull}|${it.color}|${it.depth}|${it.alpha ?? 1}|${e.pass}`;
    let mat = this.ptMats.get(mk); if (!mat) { mat = pointMaterial(it); this.ptMats.set(mk, mat); }
    mat.uniforms.uSize.value = Math.max(1, it.sizePx * (e.pass === "native" ? nativePx : mainPx));   // 主分辨率的点在小图里按小图像素（和自带坐标的点一样）
    const key = it.rows ? [...new Set(Array.from(it.rows))].sort((a, b) => a - b).join(",") : "*";
    if (e.src !== P.geo || e.key !== key) {
      this.dropOwn(e);
      if (!it.rows) e.obj.geometry = P.geo;
      else {
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", P.geo.attributes.position);   // 属性共享，不拷
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(on.cells(key ? key.split(",").map(Number) : [])), 1)); geo.boundingSphere = P.geo.boundingSphere;
        e.obj.geometry = geo; e.own = geo; e.shared = true;
      }
      e.src = P.geo; e.key = key;
    }
    e.obj.material = mat; e.obj.renderOrder = it.layer ?? 0; e.obj.visible = true;
    if (it.occludedAlpha !== undefined) {
      const bk = `${mk}|occluded ${it.occludedAlpha}`;
      let back = this.ptMats.get(bk); if (!back) { back = pointMaterial(it, it.occludedAlpha); this.ptMats.set(bk, back); }
      back.uniforms.uSize.value = mat.uniforms.uSize.value;
      if (!e.back) { e.back = new THREE.Points(e.obj.geometry, undefined); e.back.frustumCulled = false; on.root.add(e.back); }
      e.back.geometry = this.backPoints(e, it, on, items); e.back.material = back; e.back.renderOrder = e.obj.renderOrder; e.back.layers.mask = e.obj.layers.mask; e.back.visible = true;
    } else if (e.back) e.back.visible = false;
    return true;
  }
}
