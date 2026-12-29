// src/model-exchange/formats/three-mf.ts —— 3MF（3D 打印）。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// 照 3MF Core Specification 1.x 写。单位写在文件里（毫米）。每一份摆出来的是一个 object，点已经在世界里、共用（切片软件靠它认出封不封口）；
//   几份合成一个总的 object，摆一次：切片软件里是一件，相对位置不散。贴图和法向打印用不上，不写。
import { memorySink, ZipWriter } from "../../utilities/binary-layout/index.ts";
import { type ExchangeFormat, type FormatTools, type Written, decimal, utf8 } from "../format.ts";
import { readThreeMf } from "./three-mf-read.ts";
import { type ExchangeMesh, type ExchangeScene, Notes, placedMeshes, trianglesOf } from "../scene.ts";

const CORE = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
const xml = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 没有正好配上一条反方向的边有几条：0 = 封着口。 */
function openEdges(tri: ArrayLike<number>, points: number): number {
  const count = new Map<number, number>();
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = tri[i + k]!, b = tri[i + (k + 1) % 3]!, key = Math.min(a, b) * points + Math.max(a, b);
    count.set(key, (count.get(key) ?? 0) + (a < b ? 1 : -1) + 4);   // 一去一回 = 8
  }
  let open = 0;
  for (const n of count.values()) if (n !== 8) open++;
  return open;
}

async function write(scene: ExchangeScene, baseName: string, tools: FormatTools): Promise<Written> {
  const notes = new Notes(), objects: string[] = [], ids: number[] = [];
  const add = (mesh: ExchangeMesh): void => {
    const t = trianglesOf(mesh); notes.add("zeroAreaFaces", t.skipped);
    if (!t.face.length) return;
    const tri = Uint32Array.from(t.corner, (c) => mesh.cornerPoint[c]!), nP = mesh.position.length / 3;
    notes.add("openEdges", openEdges(tri, nP));
    const at = new Int32Array(nP).fill(-1), vertices: string[] = [], triangles: string[] = [];   // 没有面用的点不写
    const vertex = (p: number): number => {
      if (at[p]! < 0) { const [x, y, z] = [0, 1, 2].map((d) => decimal(mesh.position[3 * p + d]!, 5)); at[p] = vertices.push(`<vertex x="${x}" y="${y}" z="${z}"/>`) - 1; }
      return at[p]!;
    };
    for (let i = 0; i < tri.length; i += 3) { const a = vertex(tri[i]!), b = vertex(tri[i + 1]!), c = vertex(tri[i + 2]!); triangles.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`); }
    ids.push(ids.length + 1);
    objects.push(`<object id="${ids.length}" type="model" name="${xml(mesh.name)}"><mesh><vertices>${vertices.join("")}</vertices><triangles>${triangles.join("")}</triangles></mesh></object>`);
  };
  for (const m of placedMeshes(scene)) add(m);
  if (scene.images.length) notes.add("texturesNotCarried", scene.images.length);
  let build = ids.length;
  if (ids.length > 1) { build = ids.length + 1; objects.push(`<object id="${build}" type="model" name="${xml(baseName)}"><components>${ids.map((i) => `<component objectid="${i}"/>`).join("")}</components></object>`); }
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="${CORE}"><metadata name="Title">${xml(baseName)}</metadata><metadata name="Application">${xml(tools.writtenBy)}</metadata>`
    + `<resources>${objects.join("")}</resources><build>${build ? `<item objectid="${build}"/>` : ""}</build></model>\n`;
  const sink = memorySink(), zip = new ZipWriter(sink, tools.codec);
  await zip.add("[Content_Types].xml", utf8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n'), false);
  await zip.add("_rels/.rels", utf8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n'), false);
  await zip.add("3D/3dmodel.model", utf8(model), false);
  await zip.finish();
  return { files: [{ name: `${baseName}.3mf`, bytes: sink.bytes() }], notes: notes.list() };
}

export const THREE_MF: ExchangeFormat = Object.freeze<ExchangeFormat>({
  id: "3mf", extension: "3mf", mimeType: "model/3mf",
  convention: Object.freeze({ up: "+z", front: "-y", hand: "right", metersPerUnit: 0.001, v: "up" } as const),
  write,
  read: async (files, tools) => { const { metersPerUnit, ...rest } = await readThreeMf(files, tools); return { ...rest, convention: { ...THREE_MF.convention, metersPerUnit } }; },
});
