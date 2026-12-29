// src/model-exchange/formats/obj.ts —— OBJ（带贴图时多一个 .mtl 和图）。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// OBJ 没有上下级，也没有「同一个网格摆几份」：每一份摆出来的写成一个 o，点已经在世界里。多边形原样留着。单位没地方写，照米。
import { type ExchangeFile, type ExchangeFormat, type Written, decimal, imageExtension, plainFileName, utf8 } from "../format.ts";
import { type ExchangeScene, placedMeshes } from "../scene.ts";
import { readObj } from "./obj-read.ts";

/** 同样的一行只写一次；交回它是第几个（OBJ 从 1 数，整个文件连着数）。 */
class Lines {
  private readonly _at = new Map<string, number>();
  private readonly _word: string;
  private readonly _out: string[];
  constructor(word: string, out: string[]) { this._word = word; this._out = out; }
  put(text: string): number {
    let i = this._at.get(text);
    if (i === undefined) { i = this._at.size + 1; this._at.set(text, i); this._out.push(`${this._word} ${text}`); }
    return i;
  }
}
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();

async function write(scene: ExchangeScene, baseName: string, tools: { readonly writtenBy: string }): Promise<Written> {
  const plain = plainFileName(baseName, "model"), textured = scene.materials.some((m) => m.image !== null);
  const materialName = scene.materials.map((m, i) => plainFileName(m.name, "material") + (scene.materials.findIndex((o) => plainFileName(o.name, "material") === plainFileName(m.name, "material")) === i ? "" : `_${i + 1}`));
  const imageName = scene.images.map((im, i) => `${plain}-${i + 1}.${imageExtension(im.mimeType)}`);
  const out: string[] = [`# ${oneLine(tools.writtenBy)}`, "# 1 unit = 1 meter, +Y up"];
  if (textured) out.push(`mtllib ${plain}.mtl`);
  const uvs = new Lines("vt", out), normals = new Lines("vn", out);
  let base = 1;
  for (const mesh of placedMeshes(scene)) {
    out.push(`o ${oneLine(mesh.name) || "object"}`);
    for (let i = 0; i < mesh.position.length; i += 3) out.push(`v ${[0, 1, 2].map((d) => decimal(mesh.position[i + d]!, 7)).join(" ")}`);
    let material: number | null = null;
    for (let f = 0; f + 1 < mesh.faceStart.length; f++) {
      const words: string[] = [], m = mesh.faceMaterial[f]!, uv = m >= 0 && scene.materials[m]!.image !== null ? mesh.uv : null;
      for (let c = mesh.faceStart[f]!; c < mesh.faceStart[f + 1]!; c++) {
        const p = base + mesh.cornerPoint[c]!;
        const t = uv && !Number.isNaN(uv[2 * c]!) ? String(uvs.put(`${decimal(uv[2 * c]!, 7)} ${decimal(uv[2 * c + 1]!, 7)}`)) : "";
        const n = mesh.normal ? String(normals.put([0, 1, 2].map((d) => decimal(mesh.normal![3 * c + d]!, 5)).join(" "))) : "";
        words.push(n ? `${p}/${t}/${n}` : t ? `${p}/${t}` : String(p));
      }
      if (textured && m !== material) { out.push(`usemtl ${m < 0 ? "blank" : materialName[m]}`); material = m; }
      out.push(`f ${words.join(" ")}`);
    }
    base += mesh.position.length / 3;
  }
  const files: ExchangeFile[] = [{ name: `${textured ? plain : baseName}.obj`, bytes: utf8(out.join("\n") + "\n") }];
  if (textured) {
    const white = ["Ka 0 0 0", "Kd 1 1 1", "Ks 0 0 0", "d 1", "illum 1"], mtl = ["newmtl blank", ...white];
    scene.materials.forEach((m, i) => {
      mtl.push("", `newmtl ${materialName[i]}`, ...white);
      if (m.image !== null) mtl.push(`map_Kd ${imageName[m.image]}`);   // 不写 map_d：有的软件拿它读亮度、有的读 alpha，写了反而各看各的
    });
    files.push({ name: `${plain}.mtl`, bytes: utf8(mtl.join("\n") + "\n") }, ...scene.images.map((im, i) => ({ name: imageName[i]!, bytes: im.bytes })));
  }
  return { files, notes: [] };
}

export const OBJ: ExchangeFormat = Object.freeze<ExchangeFormat>({
  id: "obj", extension: "obj", mimeType: "model/obj",
  convention: Object.freeze({ up: "+y", front: "+z", hand: "right", metersPerUnit: 1, v: "up" } as const),
  write,
  read: async (files) => ({ ...await readObj(files), convention: OBJ.convention, unitWritten: false }),
});
