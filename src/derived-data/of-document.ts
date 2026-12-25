// src/derived-data/of-document.ts —— 一份文档上「几何怎么读」的三样派生数据怎么开：三角形的缓存、吸附对象、交给显示的三角形和线。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 96 件）。原来这三样由自由建模的注册单在文档建好时开（src/freeform/index.ts 的 derived 钩子），
//   所以没有编辑引擎的文档画不出、吸不到、点不中。user 11-29：「不都是derived data吗，注册单是什么」「所有的derived data都放在derived data的文件夹里面」——
//   它们是派生数据，不经任何注册单：照摆放表（./placements 的 placementsOf）的样子，第一次有人问这份文档要才开，同一份文档只有一份，登在派生数据的名单上，跟文档同寿命。
// 「有哪几种几何类型、每一种各用哪份读法」不写在这里：由总接线在建文档时递（configureGeometryReading；产品的那张表 = src/app/geometry-readings.ts）。
//   加一种几何类型 = 三个目录里各一份做法 + 总接线的表里加一行。这个文件不认识任何一种几何类型。
// src = 文档（读的面、订阅变动、名单）。名单上的名字：DerivedAttributes、DerivedTriMesh:<几何类型>、SnapTarget、DisplayGeometry、TexelOwners。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 103 件）：加几何的外框（geometryBoundsOf，名单上 GeometryBounds）：读交给显示的三角形和线，不认识几何的种类；放在这里是因为它和显示的那一份同开同寿命。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：第 106 件的接法（四样各自听部件图的细账）拿掉了。加 releaseGeometryDerivedData：把一个问法转给这份文档上
//   已经开着的、键是几何的那四样（三角形的缓存、吸附对象、交给显示的三角形和线、几何的外框），各叫一次「照问法放」；没开的不为此去开。叫它的是财政部。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀；user 12-06：写死的那一处「会在修改器纪元的一开始进行整改」）：
//   ① 写死的 { mesh: … } 改成登记：configureGeometryReading(文档, 几何类型 → 读法)，一份文档递一次；没递就来问 = 抛。登记读法的是总接线，不是自由建模：
//      没有编辑引擎的文档照样画得出、吸得到（11-29 拿掉旧登记的原因照旧守着）。表不经元婴（元婴的登记单上不加东西）。
//   ② 多开一样 derived attributes（./derived-attributes）：三角形的缓存、吸附对象、交给显示的三角形和线读的表和表的账都从它来。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 2 刀）：configureGeometryReading 多收一样——清单从哪来（StepSource，修改器系统交一个），原样递给 derived attributes。
//   三角形的缓存一种几何开两份：读最后那一份的（显示用）、读回得到存着的那一份的（吸附对象用）；两份表是同一个对象的定义只切一次。
// edited 2026-12-08 by Claude Fable 5.2（修改器工单第 6 刀）：交给显示的三角形和线两个缓存都拿——三角形读最后那一份的，线和点读回得到存着的那一份的（两份表不一样的定义才分开用）。
// edited 2026-12-09 by Claude Fable 5.2（绘制工单第 6 刀）：多开一样「每一格归谁」（./texel-owners，名单上 TexelOwners；键 = 定义 + 列名，读照最后那一份切的三角形和 derived attributes 的最后那一份表）；
//   一种几何类型的读法多一格可以不给的 texels（角上的一列怎么取、账上写过的算不算）。多一个问法 finalTriMeshOf：一样东西照最后那一份切的三角形（derived query「最后那一份上的落点」读）。
// edited 2026-12-23 by Claude Code（BRep 工单第 33 刀）：多开一样点边的空间索引（./spatial-index，名单上 SpatialIndex；直接听元婴存着的表，不经 derived attributes）。
// edited 2026-12-25 by Claude Code（BRep 工单第 34 刀）：多开一样面包围盒（./face-boxes，名单上 FaceBoxes；同样直接听存着的表）。
import type { AssetReader, AssetTouched, DocumentChangeSubscription, Guid } from "../document-model/asset-workpiece/index.ts";
import { geometryTypeName } from "../document-model/geometry-type/index.ts";
import type { DerivedDataList } from "./base.ts";
import { DerivedAttributes, type StepSource } from "./derived-attributes/index.ts";
import { openDerivedTriMeshes, type DerivedTriMesh, type DerivedTriMeshes, type TriMeshKind } from "./tri-mesh/index.ts";
import { TexelOwners, texelOwnersKeyAsset, type TexelOwnersKind } from "./texel-owners/index.ts";
import { openSnapTargets, type SnapTargetFrom, type SnapTargetKind, type SnapTargets } from "./snap-target/index.ts";
import { DisplayGeometries, type DisplayGeometryFrom, type DisplayGeometryKind, type DisplayImageMapping } from "./display-geometry/index.ts";
import { GeometryBounds } from "./geometry-bounds/index.ts";
import { SpatialIndexes } from "./spatial-index/index.ts";
import { FaceBoxes } from "./face-boxes/index.ts";

/** 一种几何类型的读法 = 三份做法：怎么切三角形、怎么做吸附对象、怎么做交给显示的三角形和线。三份吃的都是 derived attributes 交的表。
 *  touched：表的账上写过的这些地方，这份做法自己读的有没有被写到（true = 得重算；可以多报，不许漏）。keys：显示的做法点名要读的 property。 */
export interface GeometryReading {
  readonly tris: TriMeshKind<any>;   // eslint-disable-line @typescript-eslint/no-explicit-any -- 部门补的时候自己留的东西，这里不看
  readonly snap: { readonly from: SnapTargetFrom; touched(a: AssetTouched): boolean };
  readonly display: { readonly from: DisplayGeometryFrom; touched(a: AssetTouched): boolean; readonly keys: ReadonlySet<string>; /** 定义上「哪个语义 → 哪张图、照哪一列 UV」怎么读（绘制工单第 4 刀）；不给 = 这种几何不带图。 */ readonly imageMapping?: DisplayImageMapping };
  /** 「每一格归谁」的做法（绘制工单第 6 刀）：角上的一列怎么取、账上写过的这些地方这一列的格子还对不对。不给 = 这种几何没有「每一格归谁」。 */
  readonly texels?: TexelOwnersKind;
}

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly rows?: boolean }): DocumentChangeSubscription;
  readonly derived: DerivedDataList };
interface Open { readonly readings: Readonly<Record<string, GeometryReading>>; readonly steps: readonly StepSource[]; attributes?: DerivedAttributes; tris?: Readonly<Record<string, DerivedTriMeshes>>;
  traceableTris?: Readonly<Record<string, DerivedTriMeshes>>;
  snap?: SnapTargets; display?: DisplayGeometries; bounds?: GeometryBounds; texels?: TexelOwners; near?: SpatialIndexes; faceBoxes?: FaceBoxes }
const OPEN = new WeakMap<object, Open>();
const isSrc = (src: Src): boolean => !!src && !!src.reader && typeof src.subscribeChanges === "function" && !!src.derived;

/** 总接线在建文档时递：这份文档上每种几何类型用哪份读法；steps = 一样东西的清单从哪来（没有 = 都原样递过去）。一份文档递一次（第二次 = 抛）；递了不开任何东西，第一次有人问才开。 */
export function configureGeometryReading(src: Src, readings: Readonly<Record<string, GeometryReading>>, steps: readonly StepSource[] = []): void {
  if (!isSrc(src)) throw new Error("configureGeometryReading: src is the document (reader, subscribeChanges, derived)");
  if (!readings || typeof readings !== "object") throw new Error("configureGeometryReading: readings is { geometry type: { tris, snap, display } }");
  for (const [type, r] of Object.entries(readings)) {
    if (!r || typeof r.tris?.build !== "function" || typeof r.tris.touched !== "function" || typeof r.tris.patch !== "function") throw new Error(`configureGeometryReading: ${type}: tris is { build, touched, patch }`);
    if (typeof r.snap?.from !== "function" || typeof r.snap.touched !== "function") throw new Error(`configureGeometryReading: ${type}: snap is { from, touched }`);
    if (typeof r.display?.from !== "function" || typeof r.display.touched !== "function" || !(r.display.keys instanceof Set)) throw new Error(`configureGeometryReading: ${type}: display is { from, touched, keys }`);
    if (r.texels !== undefined && (typeof r.texels?.column !== "function" || typeof r.texels.touched !== "function")) throw new Error(`configureGeometryReading: ${type}: texels is { column, touched }`);
  }
  if (OPEN.has(src.derived)) throw new Error("configureGeometryReading: this document already has its geometry readings");
  if (!Array.isArray(steps)) throw new Error("configureGeometryReading: steps is a list of { keys, stepsOf }");
  OPEN.set(src.derived, { readings: Object.freeze({ ...readings }), steps: Object.freeze(steps.slice()) });
}
function openOf(src: Src, who: string): Open {
  if (!isSrc(src)) throw new Error(`${who}: src is the document (reader, subscribeChanges, derived)`);
  const o = OPEN.get(src.derived);
  if (!o) throw new Error(`${who}: this document has no geometry readings yet (whoever builds the document calls configureGeometryReading once)`);
  return o;
}
/** 这份文档的 derived attributes（一个定义一份：存着的 attribute → 别人看到的 attribute）。 */
export function derivedAttributesOf(src: Src): DerivedAttributes {
  const o = openOf(src, "derivedAttributesOf");
  return (o.attributes ??= new DerivedAttributes(src, o.steps));
}
/** 每种几何类型照「最后那一份」切的三角形缓存（显示的三角形读）。 */
function trisOf(src: Src, o: Open): Readonly<Record<string, DerivedTriMeshes>> {
  if (o.tris) return o.tris;
  const attributes = derivedAttributesOf(src), tris: Record<string, DerivedTriMeshes> = {};
  for (const [type, r] of Object.entries(o.readings)) tris[type] = openDerivedTriMeshes(src, attributes, type, r.tris);
  return (o.tris = Object.freeze(tris));
}
/** 每种几何类型照「回得到存着的那一份」切的三角形缓存（吸附对象、显示的线和点读；两份表是同一个对象的定义交的就是上面那一份）。 */
function traceableTrisOf(src: Src, o: Open): Readonly<Record<string, DerivedTriMeshes>> {
  if (o.traceableTris) return o.traceableTris;
  const attributes = derivedAttributesOf(src), final = trisOf(src, o), tris: Record<string, DerivedTriMeshes> = {};
  for (const [type, r] of Object.entries(o.readings)) tris[type] = openDerivedTriMeshes(src, attributes, type, r.tris, "traceable", final[type]);
  return (o.traceableTris = Object.freeze(tris));
}

/** 这份文档的吸附对象（吸附、拾取读）。 */
export function snapTargetsOf(src: Src): SnapTargets {
  const o = openOf(src, "snapTargetsOf");
  if (o.snap) return o.snap;
  const tris = traceableTrisOf(src, o), kinds: Record<string, SnapTargetKind> = {};
  for (const [type, r] of Object.entries(o.readings)) kinds[type] = { tris: tris[type], from: r.snap.from, touched: r.snap.touched };
  return (o.snap = openSnapTargets(src, derivedAttributesOf(src), kinds));
}
/** 这份文档交给显示的三角形和线（显示入口读；拾取经显示入口读）。 */
export function displayGeometriesOf(src: Src): DisplayGeometries {
  const o = openOf(src, "displayGeometriesOf");
  if (o.display) return o.display;
  const tris = trisOf(src, o), traceable = traceableTrisOf(src, o), kinds: Record<string, DisplayGeometryKind> = {};
  for (const [type, r] of Object.entries(o.readings)) kinds[type] = { tris: tris[type], traceableTris: traceable[type], from: r.display.from, touched: r.display.touched, keys: r.display.keys, ...(r.display.imageMapping ? { imageMapping: r.display.imageMapping } : {}) };
  return (o.display = new DisplayGeometries(src, derivedAttributesOf(src), kinds));
}
/** 这份文档每份几何自己的外框（选中的标记读）。 */
export function geometryBoundsOf(src: Src): GeometryBounds {
  const o = openOf(src, "geometryBoundsOf");
  return (o.bounds ??= new GeometryBounds(src, displayGeometriesOf(src)));
}
/** 这份文档点边的空间索引（planar-brep 的结算机读）。 */
export function spatialIndexOf(src: Src): SpatialIndexes {
  const o = openOf(src, "spatialIndexOf");
  return (o.near ??= new SpatialIndexes(src));
}
/** 这份文档的面包围盒（planar-brep 的结算机按包含找面时读）。 */
export function faceBoxesOf(src: Src): FaceBoxes {
  const o = openOf(src, "faceBoxesOf");
  return (o.faceBoxes ??= new FaceBoxes(src));
}
/** 这份文档的「每一格归谁」（绘制系统读：一个定义的一列一份）。 */
export function texelOwnersOf(src: Src): TexelOwners {
  const o = openOf(src, "texelOwnersOf");
  if (o.texels) return o.texels;
  const tris = trisOf(src, o), kinds: Record<string, { tris: DerivedTriMeshes; kind: TexelOwnersKind }> = {};
  for (const [type, r] of Object.entries(o.readings)) if (r.texels) kinds[type] = { tris: tris[type], kind: r.texels };
  return (o.texels = new TexelOwners(src, derivedAttributesOf(src), kinds));
}
/** 这样东西照「最后那一份」切的三角形（和显示的三角形同一份）。读不懂 = 原因那一句；不在、不是登记了的种类 = null。拿到就用，不留着。 */
export function finalTriMeshOf(src: Src, asset: Guid): DerivedTriMesh | string | null {
  const o = openOf(src, "finalTriMeshOf");
  const type = src.reader.has(asset) ? geometryTypeName(src.reader, asset) : null;
  return type !== null && Object.hasOwn(o.readings, type) ? trisOf(src, o)[type].get(asset) : null;
}
/** 照问法放（上岸表第 111 件）：这份文档上已经开着的、键是几何的那几样派生数据，各把留着的每一份问一次 keep(几何)，答 false 的放掉。
 *  没开的不为此去开；这份文档一样都没开过 = 什么都不做。先放下游、再放上游（哪个先都对，这样下游不用为马上要放的那一份记一次脏）。 */
export function releaseGeometryDerivedData(src: { readonly derived: object }, keep: (geometry: string) => boolean): void {
  if (!src || !src.derived) throw new Error("releaseGeometryDerivedData: src is the document (derived)");
  if (typeof keep !== "function") throw new Error("releaseGeometryDerivedData: keep is a function (geometry) => boolean");
  const o = OPEN.get(src.derived);
  if (!o) return;
  o.near?.releaseUnless(keep); o.faceBoxes?.releaseUnless(keep);
  o.texels?.releaseUnless((key) => keep(texelOwnersKeyAsset(key)));
  o.bounds?.releaseUnless(keep); o.display?.releaseUnless(keep); o.snap?.releaseUnless(keep);
  if (o.traceableTris) for (const t of Object.values(o.traceableTris)) t.releaseUnless(keep);
  if (o.tris) for (const t of Object.values(o.tris)) t.releaseUnless(keep);
  o.attributes?.releaseUnless(keep);
}
