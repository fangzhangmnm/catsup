// src/derived-data/of-document.ts —— 一份文档上「几何怎么读」的三样派生数据怎么开：三角形的缓存、吸附对象、交给显示的三角形和线。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 96 件）。原来这三样由自由建模的注册单在文档建好时开（src/freeform/index.ts 的 derived 钩子），
//   所以没有编辑引擎的文档画不出、吸不到、点不中。user 11-29：「不都是derived data吗，注册单是什么」「所有的derived data都放在derived data的文件夹里面」——
//   它们是派生数据，不经任何注册单：照摆放表（./placements 的 placementsOf）的样子，第一次有人问这份文档要才开，同一份文档只有一份，登在派生数据的名单上，跟文档同寿命。
// 这里是唯一写着「有哪几种几何、每一种各用哪份做法」的地方（按 geometry_type）。现在只有一种：mesh（多边形网格）。加一种几何 = 这里加一行 + 三个目录里各一份做法。
// src = 文档（读的面、订阅变动、名单）。名单上的名字：DerivedTriMesh:mesh、SnapTarget、DisplayGeometry。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 103 件）：加几何的外框（geometryBoundsOf，名单上 GeometryBounds）：读交给显示的三角形和线，不认识几何的种类；放在这里是因为它和显示的那一份同开同寿命。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 111 件）：第 106 件的接法（四样各自听部件图的细账）拿掉了。加 releaseGeometryDerivedData：把一个问法转给这份文档上
//   已经开着的、键是几何的那四样（三角形的缓存、吸附对象、交给显示的三角形和线、几何的外框），各叫一次「照问法放」；没开的不为此去开。叫它的是财政部。
import type { AssetReader, DocumentChangeSubscription } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "./base.ts";
import { openDerivedTriMeshes, type DerivedTriMeshes } from "./tri-mesh/index.ts";
import { MESH_TRI_MESH } from "./tri-mesh/from-mesh.ts";
import { openSnapTargets, type SnapTargets } from "./snap-target/index.ts";
import { MESH_SNAP_TARGET, MESH_SNAP_TARGET_TOUCHED } from "./snap-target/from-mesh.ts";
import { DisplayGeometries } from "./display-geometry/index.ts";
import { MESH_DISPLAY_GEOMETRY, MESH_DISPLAY_GEOMETRY_KEYS, MESH_DISPLAY_GEOMETRY_TOUCHED } from "./display-geometry/from-mesh.ts";
import { GeometryBounds } from "./geometry-bounds/index.ts";

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription;
  readonly derived: DerivedDataList };
interface Open { meshTris?: DerivedTriMeshes; snap?: SnapTargets; display?: DisplayGeometries; bounds?: GeometryBounds }
const OPEN = new WeakMap<object, Open>();
function openOf(src: Src, who: string): Open {
  if (!src || !src.reader || typeof src.subscribeChanges !== "function" || !src.derived) throw new Error(`${who}: src is the document (reader, subscribeChanges, derived)`);
  let o = OPEN.get(src.derived);
  if (!o) OPEN.set(src.derived, (o = {}));
  return o;
}
/** 多边形网格的三角形缓存（吸附对象和显示读的是同一份）。 */
const meshTris = (src: Src, o: Open): DerivedTriMeshes => (o.meshTris ??= openDerivedTriMeshes(src, "mesh", MESH_TRI_MESH));

/** 这份文档的吸附对象（吸附、拾取读）。 */
export function snapTargetsOf(src: Src): SnapTargets {
  const o = openOf(src, "snapTargetsOf");
  return (o.snap ??= openSnapTargets(src, { mesh: { tris: meshTris(src, o), from: MESH_SNAP_TARGET, touched: MESH_SNAP_TARGET_TOUCHED } }));
}
/** 这份文档交给显示的三角形和线（显示入口读；拾取经显示入口读）。 */
export function displayGeometriesOf(src: Src): DisplayGeometries {
  const o = openOf(src, "displayGeometriesOf");
  return (o.display ??= new DisplayGeometries(src, { mesh: { tris: meshTris(src, o), from: MESH_DISPLAY_GEOMETRY, touched: MESH_DISPLAY_GEOMETRY_TOUCHED, keys: MESH_DISPLAY_GEOMETRY_KEYS } }));
}
/** 这份文档每份几何自己的外框（选中的标记读）。 */
export function geometryBoundsOf(src: Src): GeometryBounds {
  const o = openOf(src, "geometryBoundsOf");
  return (o.bounds ??= new GeometryBounds(src, displayGeometriesOf(src)));
}
/** 照问法放（上岸表第 111 件）：这份文档上已经开着的、键是几何的那几样派生数据，各把留着的每一份问一次 keep(几何)，答 false 的放掉。
 *  没开的不为此去开；这份文档一样都没开过 = 什么都不做。先放下游、再放上游（哪个先都对，这样下游不用为马上要放的那一份记一次脏）。 */
export function releaseGeometryDerivedData(src: { readonly derived: object }, keep: (geometry: string) => boolean): void {
  if (!src || !src.derived) throw new Error("releaseGeometryDerivedData: src is the document (derived)");
  if (typeof keep !== "function") throw new Error("releaseGeometryDerivedData: keep is a function (geometry) => boolean");
  const o = OPEN.get(src.derived);
  if (!o) return;
  o.bounds?.releaseUnless(keep); o.display?.releaseUnless(keep); o.snap?.releaseUnless(keep); o.meshTris?.releaseUnless(keep);
}
