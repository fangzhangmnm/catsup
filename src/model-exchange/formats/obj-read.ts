// src/model-exchange/formats/obj-read.ts —— 读 OBJ 和它的 .mtl。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
import type { ExchangeFile, Parsed } from "../format.ts";
import { type FaceCorner, MeshBuilder } from "../mesh-builder.ts";
import { ExchangeError, type ExchangeImage, type ExchangeMaterial, type ExchangeMesh, IDENTITY, Notes } from "../scene.ts";

const MIME: Readonly<Record<string, string>> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", bmp: "image/bmp", gif: "image/gif" };
/** 图照扩展名认；浏览器解不开的（tga、dds、exr……）= null。 */
export function imageMimeType(file: string): string | null { return MIME[/\.([^.]+)$/.exec(file)?.[1]?.toLowerCase() ?? ""] ?? null; }
export const lastPart = (path: string): string => path.replace(/\\/g, "/").split("/").pop()!;
/** 一起交进来的文件里找一个：只比最后那一截名字，不分大小写。文件里写着的路径是别人机器上的，不能照着找。 */
export function companion(files: readonly ExchangeFile[], path: string): ExchangeFile | undefined { const name = lastPart(path).toLowerCase(); return files.find((f) => lastPart(f.name).toLowerCase() === name); }

const lines = (b: Uint8Array): string[] => new TextDecoder().decode(b).replace(/\\\r?\n/g, " ").split(/\r\n|\n|\r/);
const words = (s: string): string[] => s.trim().split(/\s+/);

export async function readObj(files: readonly ExchangeFile[]): Promise<Omit<Parsed, "convention" | "unitWritten">> {
  const notes = new Notes(), images: ExchangeImage[] = [], imageAt = new Map<string, number>(), materials: ExchangeMaterial[] = [], materialAt = new Map<string, number>();
  const readMtl = (file: ExchangeFile): void => {
    let m: { name: string; image: number | null; cutout: boolean } | null = null;
    for (const line of lines(file.bytes)) {
      const [word, ...rest] = words(line), arg = line.trim().slice(word!.length).trim();
      if (word === "newmtl") { m = { name: arg, image: null, cutout: false }; if (!materialAt.has(arg)) materialAt.set(arg, materials.push(m) - 1); continue; }
      if (!m) continue;
      if (word === "Kd") { if (rest.slice(0, 3).some((x) => Number(x) !== 1)) notes.add("materialColors"); }
      else if (word === "map_Kd") {   // 前面可能有 -s、-o 这类选项：图的名字在最后
        const found = companion(files, arg) ?? companion(files, rest[rest.length - 1] ?? ""), name = found ? found.name : arg, mimeType = imageMimeType(name);
        if (!found) notes.add("missingImages", 1, lastPart(arg));
        else if (!mimeType) notes.add("unsupportedImages", 1, lastPart(name));
        else { if (!imageAt.has(name)) imageAt.set(name, images.push({ name: lastPart(name).replace(/\.[^.]+$/, ""), bytes: found.bytes, mimeType, nearest: false }) - 1); m.image = imageAt.get(name)!; }
      } else if (word === "map_d") { if (m) m.cutout = true; }
      else if (/^(map_|bump|norm|disp|refl)/.test(word!)) notes.add("otherTextures");
    }
  };

  const V: number[] = [], VT: number[] = [], VN: number[] = [], text = lines(files[0]!.bytes);
  const byGroup = !text.some((l) => /^\s*o\s/.test(l));   // 有 o 照 o 分物体；没有的（Maya、ZBrush 写的）照 g 分
  const meshes: ExchangeMesh[] = [];
  let name = files[0]!.name.replace(/\.[^.]+$/, ""), b: MeshBuilder | null = null, pointAt = new Map<number, number>(), material = -1;
  const finish = (): void => { if (b && b.faces) { const m = b.done(); if (!m) throw new ExchangeError("damagedFile", "obj: a position is not a number"); meshes.push(m); } b = null; pointAt = new Map(); };
  const index = (s: string | undefined, count: number): number => { const n = Number(s); return !s ? -1 : n < 0 ? count + n : n - 1; };
  for (const line of text) {
    const w = words(line);
    switch (w[0]) {
      case "v": V.push(Number(w[1]), Number(w[2]), Number(w[3])); break;
      case "vt": VT.push(Number(w[1]), Number(w[2] ?? 0)); break;
      case "vn": VN.push(Number(w[1]), Number(w[2]), Number(w[3])); break;
      case "o": case "g": if ((w[0] === "g") === byGroup) { finish(); name = w.slice(1).join(" ") || name; } break;
      case "usemtl": { const m = line.trim().slice(6).trim(); if (!materialAt.has(m)) materialAt.set(m, materials.push({ name: m, image: null, cutout: false }) - 1); material = materialAt.get(m)!; break; }
      case "mtllib": { const arg = line.trim().slice(6).trim(), whole = companion(files, arg); for (const f of whole ? [whole] : w.slice(1).map((x) => companion(files, x))) if (f) readMtl(f); else notes.add("missingImages", 1, lastPart(arg)); break; }
      case "f": {
        const mesh: MeshBuilder = (b ??= new MeshBuilder(name, notes));
        mesh.face(w.slice(1).map((x): FaceCorner => {
          const [vs, ts, ns] = x.split("/"), v = index(vs, V.length / 3), t = index(ts, VT.length / 2), n = index(ns, VN.length / 3);
          let point = pointAt.get(v);
          if (point === undefined && v >= 0 && 3 * v < V.length) { point = mesh.point(V[3 * v]!, V[3 * v + 1]!, V[3 * v + 2]!); pointAt.set(v, point); }
          return { point: point ?? -1, normal: n >= 0 && 3 * n < VN.length ? [VN[3 * n]!, VN[3 * n + 1]!, VN[3 * n + 2]!] : null, uv: t >= 0 && 2 * t < VT.length ? [VT[2 * t]!, VT[2 * t + 1]!] : null };
        }), material);
        break;
      }
      case "l": case "p": notes.add("linesAndLoosePoints"); break;
      case "curv": case "curv2": case "surf": notes.add("curvesAndPatches"); break;
    }
  }
  finish();
  return { scene: { nodes: meshes.map((m, i) => ({ name: m.name, parent: -1, matrix: IDENTITY, mesh: i })), meshes, materials, images }, notes: notes.list() };
}
