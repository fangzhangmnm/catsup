// src/systems/model-exchange/from-document.ts —— 文档 → 枢纽的场景（src/model-exchange）。模型进出工单第 2 刀。created 2026-12-29 by Claude Code。
// 读的都是现成的派生数据：最后那一份 attribute（修改器跑完的）、照它切的三角形、角的法向、画了哪张图。所以画出来是什么样，交出去就是什么样；
//   有几种几何类型、每一种怎么读，这里不知道（那是总接线的 src/app/geometry-readings.ts）。
// 只读，不写文档，不进撤销。哪种格式、坐标怎么换也不知道，那在枢纽里。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { effectiveProperty } from "../../document-model/expansion/index.ts";
import { TRANSFORM, composeChild, placementOf } from "../../document-model/expansion/placement.ts";
import { I34 } from "../../document-model/expansion/flags.ts";
import { derivedAttributesOf, displayGeometriesOf, finalTriMeshOf, texelOwnersOf } from "../../derived-data/of-document.ts";
import { cornerNormalsOf, hiddenFacesOf } from "../../derived-data/display-geometry/corner-normals.ts";
import type { OccurrenceId, Occurrences } from "../../derived-data/occurrences/index.ts";
import { type DerivedTriMesh, faceHasCanvasPlace } from "../../derived-data/tri-mesh/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { type ExchangeImage, type ExchangeMaterial, type ExchangeMesh, type ExchangeNode, type ExchangeNote, type ExchangeScene, type FormatTools, Notes, openArchive } from "../../model-exchange/index.ts";
import { COLOR_SEMANTIC, paintImageForOthers } from "../paint/index.ts";

export interface FromDocumentOptions {
  /** 藏着的部件、藏着的面也带上。 */
  readonly hidden: boolean;
  /** 一样东西叫什么（没起名的给什么由叫的人定）。 */
  nameOf(asset: Guid): string;
  readonly codec: FormatTools["codec"];
}

/** 从文档上只用这几样。 */
export type ExportedDocument = Parameters<typeof derivedAttributesOf>[0] & { readonly reader: AssetReader; occurrences(root: Guid): Occurrences };

/** root 往下能看到的，变成枢纽的场景。notes = 没带的（线、散的点；读不出来的图）；hidden = 因为藏着没带的部件和面有几个。几何读不懂 = 抛，不交一份缺东西的。 */
export async function sceneFromDocument(doc: ExportedDocument, root: Guid, o: FromDocumentOptions): Promise<{ readonly scene: ExchangeScene; readonly notes: readonly ExchangeNote[]; readonly hidden: number }> {
  let hidden = 0;
  const r = doc.reader, notes = new Notes(), nodes: ExchangeNode[] = [], meshes: ExchangeMesh[] = [], materials: ExchangeMaterial[] = [], images: ExchangeImage[] = [];

  const forOthers = async (image: Guid, asset: Guid, uv: string): ReturnType<typeof paintImageForOthers> => {
    const owners = texelOwnersOf(doc).of(asset, uv);
    if (owners === null || typeof owners === "string") throw new Error(`sceneFromDocument: which texels of ${image} are in a chart can't be told: ${owners}`);
    const { owner, nobody, width, height } = owners;
    return paintImageForOthers(r, image, (x, y) => x < width && y < height && owner[y * width + x] !== nobody);
  };
  const pictureAt = new Map<Guid, Promise<{ material: number; width: number; height: number } | null>>();
  // 一张图只归一个定义的一行 image_mapping，所以哪些格在 chart 里照头一个问到它的定义答就够了
  const pictureOf = (image: Guid, asset: Guid, uv: string): Promise<{ material: number; width: number; height: number } | null> => {
    let p = pictureAt.get(image);
    if (!p) pictureAt.set(image, (p = (async () => {
      const name = o.nameOf(image), got = await forOthers(image, asset, uv).catch(() => null), png = got && await openArchive(got.ora, o.codec).get("mergedimage.png")?.();
      if (!got || !png) { notes.add("unsupportedImages", 1, name); return null; }
      const at = images.push({ name, bytes: png, mimeType: "image/png", nearest: true }) - 1;   // 三维一律取最近的 texel
      return { material: materials.push({ name, image: at, cutout: got.holes }) - 1, width: got.width, height: got.height };
    })()));
    return p;
  };

  const meshAt = new Map<Guid, number | null>();   // 同一个定义摆几份 = 同一个网格；null = 没有面
  const meshOf = async (asset: Guid): Promise<number | null> => {
    const tm = finalTriMeshOf(doc, asset);
    if (tm === null) return null;
    if (typeof tm === "string") throw new Error(`sceneFromDocument: the geometry of ${asset} can't be read: ${tm}`);
    const tables = derivedAttributesOf(doc).get(asset).final, display = displayGeometriesOf(doc).get(asset), row = display && typeof display !== "string" ? display.imageMapping.find((x) => x.name === COLOR_SEMANTIC && x.image !== null) : undefined;
    const uv = row && tables.columns("corner").some((c) => c.name === row.uv) ? tables.column("corner", row.uv) : null;
    const made = facesOf(o.nameOf(asset), tables, tm, o.hidden, uv, notes);
    hidden += made?.hidden ?? 0;
    if (!made?.mesh) return null;
    const picture = uv && made.placed ? await pictureOf(row!.image!, asset, row!.uv) : null, mesh = made.mesh;
    if (picture) for (let i = 0; i < mesh.uv!.length; i += 2) { mesh.uv![i] = mesh.uv![i]! / picture.width; mesh.uv![i + 1] = mesh.uv![i + 1]! / picture.height; }   // 画布上的 px → 整张图是 0 到 1
    return meshes.push({ ...mesh, uv: picture ? mesh.uv : null, faceMaterial: mesh.faceMaterial.map((x) => (x === 0 && picture ? picture.material : -1)) }) - 1;
  };

  // 先照实例化物体的表记下摆了什么（读几何要等，中途不回来问表），再一样一样读几何
  const placed: { asset: Guid; parent: number; matrix: number[] }[] = [], R = new Float64Array(9), S = new Float64Array(3), T = new Float64Array(3), all = doc.occurrences(root);
  const visit = (id: OccurrenceId, owner: Guid | null, parent: number): void => {
    if (all.missing(id) || all.looped(id)) return;
    if (all.hidden(id) && !o.hidden) { hidden++; return; }
    const asset = all.asset(id), m = new Float64Array(12);
    placementOf(undefined, effectiveProperty(r, owner, all.part(id), asset, TRANSFORM), R, S, T);
    composeChild(I34, 0, m, 0, R, 0, S, T, 0);
    const at = placed.push({ asset, parent, matrix: Array.from(m) }) - 1;
    for (const c of all.children(id)) visit(c, asset, at);
  };
  visit(all.root, null, -1);
  const mesh: (number | null)[] = [];
  for (const p of placed) { if (!meshAt.has(p.asset)) meshAt.set(p.asset, await meshOf(p.asset)); mesh.push(meshAt.get(p.asset)!); }

  const wanted = placed.map((_, i) => mesh[i] !== null);   // 自己和下面都没有面的，不带
  for (let i = placed.length - 1; i > 0; i--) if (wanted[i] && placed[i]!.parent >= 0) wanted[placed[i]!.parent] = true;
  const plainRoot = mesh[0] === null && placed.length > 0 && placed[0]!.matrix.every((v, k) => v === I34[k]);   // 根自己没有几何、没挪过 = 就是这份文件，不另占一层
  const number: number[] = [];
  placed.forEach((p, i) => {
    if (!wanted[i] || (i === 0 && plainRoot)) { number.push(-1); return; }
    number.push(nodes.push({ name: o.nameOf(p.asset), parent: p.parent < 0 ? -1 : number[p.parent]!, matrix: p.matrix, mesh: mesh[i]! }) - 1);
  });
  return { scene: { nodes, meshes, materials, images }, notes: notes.list(), hidden };
}

/** 一份几何的面。faceMaterial 先写 0 = 在画布上有位置、−1 = 没有；uv 还是 px。一张要带的面都没有 = mesh 是 null；hidden = 藏着没带的有几张。有洞的面照切好的三角形交（枢纽的面没有洞）。 */
function facesOf(name: string, tables: AttributeTables, tm: DerivedTriMesh, hidden: boolean, uv: ArrayLike<number> | null, notes: Notes): { mesh: ExchangeMesh | null; placed: boolean; hidden: number } {
  const normals = cornerNormalsOf(tables, tm), isHidden = hiddenFacesOf(tables, tm), n = new Float64Array(3);
  const pointAt = new Int32Array(tm.pointRows).fill(-1), position: number[] = [], start = [0], corner: number[] = [], normal: number[] = [], uvs: number[] = [], material: number[] = [];
  let placed = false, left = 0;
  const put = (positions: readonly number[], onCanvas: boolean): void => {   // positions = 环上位置
    for (const k of positions) {
      const p = tm.ringPoint[k];
      if (pointAt[p] < 0) { pointAt[p] = position.length / 3; position.push(tm.position[3 * p], tm.position[3 * p + 1], tm.position[3 * p + 2]); }
      corner.push(pointAt[p]);
      normals.fan(k, n); normal.push(n[0], n[1], n[2]);
      if (uv) { const c = 2 * tm.ringCorner[k]; uvs.push(onCanvas ? uv[c] : NaN, onCanvas ? uv[c + 1] : NaN); }
    }
    start.push(corner.length); material.push(onCanvas ? 0 : -1);
  };
  for (let f = 0; f < tm.faceRows; f++) {
    const a = tm.ringStart[f], b = tm.ringStart[f + 1];
    if (a === b) continue;
    if (!hidden && isHidden(f)) { left++; continue; }
    if (!tm.triCount[f]) { notes.add("zeroAreaFaces"); continue; }
    const onCanvas = !!uv && faceHasCanvasPlace(tm, uv, f);
    if (onCanvas) placed = true;
    if (!tm.firstHole || tm.firstHole[f] === tm.firstHole[f + 1]) put(Array.from({ length: b - a }, (_, i) => a + i), onCanvas);
    else for (let t = tm.triStart[f]; t < tm.triStart[f] + tm.triCount[f]; t++) put([0, 1, 2].map((i) => a + tm.tri[3 * t + i]), onCanvas);
  }
  for (let e = 0, nE = tables.rows("edge"); e < nE; e++) if (tables.alive("edge", e) && normals.fCount(e) === 0) notes.add("linesAndLoosePoints");
  if (!material.length) return { mesh: null, placed, hidden: left };
  return { placed, hidden: left, mesh: { name, position: Float64Array.from(position), faceStart: Uint32Array.from(start), cornerPoint: Uint32Array.from(corner), normal: Float32Array.from(normal), uv: uv ? Float64Array.from(uvs) : null, faceMaterial: Int32Array.from(material) } };
}
