// src/model-exchange/formats/fbx.ts —— FBX（Unity 用的）。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// 写二进制 7.4。上下级、同一个网格摆几份、多边形都留着；贴图嵌在文件里。单位和轴写在 GlobalSettings，节点上不带为了换轴、换单位垫的旋转和缩放。
import { type ExchangeFile, type ExchangeFormat, type Written, imageExtension, plainFileName } from "../format.ts";
import { decompose, eulerXyzOf } from "../matrix.ts";
import { type ExchangeMesh, type ExchangeScene } from "../scene.ts";
import { readFbx } from "./fbx-read.ts";
import { C, D, type FbxNode, type FbxValue, I, L, R, S, doubles, ints, node, writeFbxNodes } from "./fbx-nodes.ts";

const FILE_ID = Uint8Array.of(0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1), CREATED = "1970-01-01 10:00:00:000";
const p = (name: string, type: string, label: string, flags: string, ...v: FbxValue[]): FbxNode => node("P", [S(name), S(type), S(label), S(flags), ...v]);
const props = (...list: FbxNode[]): FbxNode => node("Properties70", [], list);
const named = (name: string, kind: string): FbxValue => S(`${name}\u0000\u0001${kind}`);
const triple = (v: readonly number[]): FbxValue[] => v.map(D);

/** 一张面最后那个角取反，是 FBX 记「这一张面到此为止」的办法。 */
function geometry(id: bigint, mesh: ExchangeMesh, slots: ReadonlyMap<number, number>): FbxNode {
  const ends = new Set(mesh.faceStart.slice(1)), nF = mesh.faceStart.length - 1;
  const children = [
    node("GeometryVersion", [I(124)]),
    node("Vertices", [doubles(mesh.position)]),
    node("PolygonVertexIndex", [ints(Array.from(mesh.cornerPoint, (x, c) => (ends.has(c + 1) ? ~x : x)))]),
  ];
  const layers: string[] = [];
  if (mesh.normal) {
    children.push(node("LayerElementNormal", [I(0)], [node("Version", [I(101)]), node("Name", [S("")]), node("MappingInformationType", [S("ByPolygonVertex")]), node("ReferenceInformationType", [S("Direct")]), node("Normals", [doubles(mesh.normal)])]));
    layers.push("LayerElementNormal");
  }
  if (mesh.uv) {
    const at = new Map<string, number>(), uv: number[] = [], index: number[] = [];
    for (let c = 0; c < mesh.cornerPoint.length; c++) {
      const u = Number.isNaN(mesh.uv[2 * c]!) ? 0 : mesh.uv[2 * c]!, v = Number.isNaN(mesh.uv[2 * c + 1]!) ? 0 : mesh.uv[2 * c + 1]!, key = `${u} ${v}`;
      let i = at.get(key);
      if (i === undefined) { i = at.size; at.set(key, i); uv.push(u, v); }
      index.push(i);
    }
    children.push(node("LayerElementUV", [I(0)], [node("Version", [I(101)]), node("Name", [S("UVMap")]), node("MappingInformationType", [S("ByPolygonVertex")]), node("ReferenceInformationType", [S("IndexToDirect")]), node("UV", [doubles(uv)]), node("UVIndex", [ints(index)])]));
    layers.push("LayerElementUV");
  }
  const one = slots.size === 1;
  children.push(node("LayerElementMaterial", [I(0)], [node("Version", [I(101)]), node("Name", [S("")]), node("MappingInformationType", [S(one ? "AllSame" : "ByPolygon")]), node("ReferenceInformationType", [S("IndexToDirect")]),
    node("Materials", [ints(one ? [0] : Array.from({ length: nF }, (_, f) => slots.get(mesh.faceMaterial[f]!)!))])]));
  layers.push("LayerElementMaterial");
  children.push(node("Layer", [I(0)], [node("Version", [I(100)]), ...layers.map((type) => node("LayerElement", [], [node("Type", [S(type)]), node("TypedIndex", [I(0)])]))]));
  return node("Geometry", [L(id), named(mesh.name, "Geometry"), S("Mesh")], children);
}

async function write(scene: ExchangeScene, baseName: string, tools: { readonly writtenBy: string }): Promise<Written> {
  const objects: FbxNode[] = [], links: FbxNode[] = [], count = new Map<string, number>();
  let last = 1000000n;
  const make = (kind: string, build: (id: bigint) => FbxNode): bigint => { const id = ++last; objects.push(build(id)); count.set(kind, (count.get(kind) ?? 0) + 1); return id; };
  const link = (child: bigint, parent: bigint, prop?: string): void => { links.push(node("C", [S(prop === undefined ? "OO" : "OP"), L(child), L(parent), ...(prop === undefined ? [] : [S(prop)])])); };

  // 哪张面用第几个材质，FBX 记在网格上，材质挂在节点上：两边照同一张「材质 → 第几格」
  const slotsOf = scene.meshes.map((m) => new Map([...new Set(m.faceMaterial)].map((x, i) => [x, i] as const)));
  const geometries = scene.meshes.map((m, i) => (m.faceStart.length > 1 ? make("Geometry", (id) => geometry(id, m, slotsOf[i]!)) : null));
  const images = scene.images.map((im, i) => {
    const file = `${plainFileName(im.name, "texture")}-${i + 1}.${imageExtension(im.mimeType)}`;
    const video = make("Video", (id) => node("Video", [L(id), named(im.name, "Video"), S("Clip")], [node("Type", [S("Clip")]), props(p("Path", "KString", "XRefUrl", "", S(file))), node("UseMipMap", [I(0)]), node("Filename", [S(file)]), node("RelativeFilename", [S(file)]), node("Content", [R(im.bytes)])]));
    return { file, video };
  });
  const material = (name: string, image: number | null): bigint => {
    const id = make("Material", (m) => node("Material", [L(m), named(name, "Material"), S("")], [node("Version", [I(102)]), node("ShadingModel", [S("lambert")]), node("MultiLayer", [I(0)]),
      props(p("DiffuseColor", "Color", "", "A", D(1), D(1), D(1)), p("DiffuseFactor", "Number", "", "A", D(1)), p("AmbientColor", "Color", "", "A", D(0), D(0), D(0)), p("EmissiveColor", "Color", "", "A", D(0), D(0), D(0)))]));
    if (image !== null) {
      const { file, video } = images[image]!;
      const tex = make("Texture", (t) => node("Texture", [L(t), named(scene.images[image]!.name, "Texture"), S("")], [node("Type", [S("TextureVideoClip")]), node("Version", [I(202)]), node("TextureName", [named(scene.images[image]!.name, "Texture")]),
        props(p("UseMaterial", "bool", "", "", I(1)), p("UVSet", "KString", "", "", S("UVMap")), p("WrapModeU", "enum", "", "", I(1)), p("WrapModeV", "enum", "", "", I(1))),
        node("Media", [named(scene.images[image]!.name, "Video")]), node("FileName", [S(file)]), node("RelativeFilename", [S(file)]), node("ModelUVTranslation", [D(0), D(0)]), node("ModelUVScaling", [D(1), D(1)]), node("Texture_Alpha_Source", [S("None")]), node("Cropping", [I(0), I(0), I(0), I(0)])]));
      link(tex, id, "DiffuseColor"); link(video, tex);
    }
    return id;
  };
  const materials = scene.materials.map((m) => material(m.name, m.image));
  let blank: bigint | null = null;

  const models: bigint[] = [];
  scene.nodes.forEach((n, i) => {
    const t = decompose(n.matrix);
    if (!t) throw new Error(`fbx: the matrix of node ${i} has skew`);
    const g = n.mesh === null ? null : geometries[n.mesh]!;
    const id = make("Model", (m) => node("Model", [L(m), named(n.name, "Model"), S(g === null ? "Null" : "Mesh")], [node("Version", [I(232)]),
      props(p("InheritType", "enum", "", "", I(1)), p("DefaultAttributeIndex", "int", "Integer", "", I(0)), p("Lcl Translation", "Lcl Translation", "", "A", ...triple(t.translation)), p("Lcl Rotation", "Lcl Rotation", "", "A", ...triple(eulerXyzOf(t.rotation))), p("Lcl Scaling", "Lcl Scaling", "", "A", ...triple(t.scale))),
      node("Shading", [C(true)]), node("Culling", [S("CullingOff")])]));
    models.push(id);
    link(id, n.parent < 0 ? 0n : models[n.parent]!);
    if (g === null) return;
    link(g, id);
    for (const m of slotsOf[n.mesh!]!.keys()) link(m >= 0 ? materials[m]! : (blank ??= material("Blank", null)), id);
  });

  const definitions = [["GlobalSettings", 1] as const, ...count];
  const top = [
    node("FBXHeaderExtension", [], [node("FBXHeaderVersion", [I(1003)]), node("FBXVersion", [I(7400)]), node("EncryptionType", [I(0)]),
      node("CreationTimeStamp", [], [["Version", 1000], ["Year", 1970], ["Month", 1], ["Day", 1], ["Hour", 10], ["Minute", 0], ["Second", 0], ["Millisecond", 0]].map(([k, v]) => node(k as string, [I(v as number)]))), node("Creator", [S(tools.writtenBy)])]),
    node("FileId", [R(FILE_ID)]), node("CreationTime", [S(CREATED)]), node("Creator", [S(tools.writtenBy)]),
    node("GlobalSettings", [], [node("Version", [I(1000)]), props(
      p("UpAxis", "int", "Integer", "", I(1)), p("UpAxisSign", "int", "Integer", "", I(1)), p("FrontAxis", "int", "Integer", "", I(2)), p("FrontAxisSign", "int", "Integer", "", I(1)), p("CoordAxis", "int", "Integer", "", I(0)), p("CoordAxisSign", "int", "Integer", "", I(1)),
      p("OriginalUpAxis", "int", "Integer", "", I(-1)), p("OriginalUpAxisSign", "int", "Integer", "", I(1)),
      p("UnitScaleFactor", "double", "Number", "", D(100)), p("OriginalUnitScaleFactor", "double", "Number", "", D(100)))]),   // 一个单位 = 100 厘米
    node("Documents", [], [node("Count", [I(1)]), node("Document", [L(999999n), S(baseName), S("Scene")], [props(p("SourceObject", "object", "", "")), node("RootNode", [L(0n)])])]),
    node("References"),
    node("Definitions", [], [node("Version", [I(100)]), node("Count", [I(definitions.reduce((n, [, k]) => n + k, 0))]), ...definitions.map(([kind, k]) => node("ObjectType", [S(kind)], [node("Count", [I(k)])]))]),
    node("Objects", [], objects), node("Connections", [], links), node("Takes", [], [node("Current", [S("")])]),
  ];
  const file: ExchangeFile = { name: `${baseName}.fbx`, bytes: writeFbxNodes(top) };
  return { files: [file], notes: [] };
}

export const FBX: ExchangeFormat = Object.freeze<ExchangeFormat>({
  id: "fbx", extension: "fbx", mimeType: "application/octet-stream",
  convention: Object.freeze({ up: "+y", front: "+z", hand: "right", metersPerUnit: 1, v: "up" } as const),
  write,
  read: readFbx,
});
