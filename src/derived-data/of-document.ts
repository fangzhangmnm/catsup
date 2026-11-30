// src/derived-data/of-document.ts —— 一份文档上「几何怎么读」的三样派生数据怎么开：三角形的缓存、吸附对象、交给显示的三角形和线。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 96 件）。原来这三样由自由建模的注册单在文档建好时开（src/freeform/index.ts 的 derived 钩子），
//   所以没有编辑引擎的文档画不出、吸不到、点不中。user 11-29：「不都是derived data吗，注册单是什么」「所有的derived data都放在derived data的文件夹里面」——
//   它们是派生数据，不经任何注册单：照摆放表（./placements 的 placementsOf）的样子，第一次有人问这份文档要才开，同一份文档只有一份，登在派生数据的名单上，跟文档同寿命。
// 这里是唯一写着「有哪几种几何、每一种各用哪份做法」的地方（按 geometry_type）。现在只有一种：mesh（多边形网格）。加一种几何 = 这里加一行 + 三个目录里各一份做法。
// src = 文档（读的面、订阅变动、名单）。名单上的名字：DerivedTriMesh:mesh、SnapTarget、DisplayGeometry。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 103 件）：加几何的外框（geometryBoundsOf，名单上 GeometryBounds）：读交给显示的三角形和线，不认识几何的种类；放在这里是因为它和显示的那一份同开同寿命。
// edited 2026-11-29 by Claude Opus 5.5（上岸表第 106 件）：四样都接上部件图的细账（orphansOf），孤儿几何放掉；src 的名单要带 get（拿部件图）。
import type { AssetReader, DocumentChangeSubscription } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "./base.ts";
import { openDerivedTriMeshes, type DerivedTriMeshes } from "./tri-mesh/index.ts";
import { MESH_TRI_MESH } from "./tri-mesh/from-mesh.ts";
import { openSnapTargets, type SnapTargets } from "./snap-target/index.ts";
import { MESH_SNAP_TARGET, MESH_SNAP_TARGET_TOUCHED } from "./snap-target/from-mesh.ts";
import { DisplayGeometries } from "./display-geometry/index.ts";
import { MESH_DISPLAY_GEOMETRY, MESH_DISPLAY_GEOMETRY_KEYS, MESH_DISPLAY_GEOMETRY_TOUCHED } from "./display-geometry/from-mesh.ts";
import { GeometryBounds } from "./geometry-bounds/index.ts";
import type { PlacementTurns } from "./orphans.ts";

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription;
  readonly derived: DerivedDataList & { get(name: string): unknown } };
interface Open { meshTris?: DerivedTriMeshes; snap?: SnapTargets; display?: DisplayGeometries; bounds?: GeometryBounds; orphans?: PlacementTurns }
const OPEN = new WeakMap<object, Open>();
function openOf(src: Src, who: string): Open {
  if (!src || !src.reader || typeof src.subscribeChanges !== "function" || !src.derived || typeof src.derived.get !== "function") throw new Error(`${who}: src is the document (reader, subscribeChanges, derived with get)`);
  let o = OPEN.get(src.derived);
  if (!o) OPEN.set(src.derived, (o = {}));
  return o;
}
/** 哪几份几何「有没有部件摆着」翻转了 = 部件图的细账（上岸表第 106 件；经文档上已有的「照名字拿注册单交回的东西」拿部件图，元婴的 API 不加口——Opus 定的实验性做法）。
 *  四样「一份几何留一份」的派生数据共用这一个输入（各自订阅、各自一本账）。部件图交的细账形状在 ./orphans.ts。 */
function orphansOf(src: Src, o: Open): PlacementTurns {
  if (o.orphans) return o.orphans;
  const parts = src.derived.get("parts") as { readonly details?: PlacementTurns } | undefined;
  if (!parts || !parts.details || typeof parts.details.subscribe !== "function") throw new Error("of-document: document.derived.get(\"parts\") is the part graph (it has details)");
  return (o.orphans = parts.details);
}
/** 多边形网格的三角形缓存（吸附对象和显示读的是同一份）。 */
const meshTris = (src: Src, o: Open): DerivedTriMeshes => (o.meshTris ??= openDerivedTriMeshes(src, "mesh", MESH_TRI_MESH, orphansOf(src, o)));

/** 这份文档的吸附对象（吸附、拾取读）。 */
export function snapTargetsOf(src: Src): SnapTargets {
  const o = openOf(src, "snapTargetsOf");
  return (o.snap ??= openSnapTargets(src, { mesh: { tris: meshTris(src, o), from: MESH_SNAP_TARGET, touched: MESH_SNAP_TARGET_TOUCHED } }, orphansOf(src, o)));
}
/** 这份文档交给显示的三角形和线（显示入口读；拾取经显示入口读）。 */
export function displayGeometriesOf(src: Src): DisplayGeometries {
  const o = openOf(src, "displayGeometriesOf");
  return (o.display ??= new DisplayGeometries(src, { mesh: { tris: meshTris(src, o), from: MESH_DISPLAY_GEOMETRY, touched: MESH_DISPLAY_GEOMETRY_TOUCHED, keys: MESH_DISPLAY_GEOMETRY_KEYS } }, orphansOf(src, o)));
}
/** 这份文档每份几何自己的外框（选中的标记读）。 */
export function geometryBoundsOf(src: Src): GeometryBounds {
  const o = openOf(src, "geometryBoundsOf");
  return (o.bounds ??= new GeometryBounds(src, displayGeometriesOf(src), orphansOf(src, o)));
}
