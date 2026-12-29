// src/model-exchange/formats/three-mf-read.ts —— 读 3MF。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
// 几个 .model 分开放的（Bambu、Orca、Prusa 的新工程）照 component 上的 path 找过去。颜色、贴图、切片的设置不读。
import { openArchive } from "../archive.ts";
import type { ExchangeFile, FormatTools, Parsed } from "../format.ts";
import { MeshBuilder } from "../mesh-builder.ts";
import { type Matrix34, IDENTITY } from "../matrix.ts";
import { ExchangeError, type ExchangeMesh, type ExchangeNode, Notes } from "../scene.ts";
import { walkXml } from "../xml.ts";

const UNIT: Readonly<Record<string, number>> = { micron: 1e-6, millimeter: 1e-3, centimeter: 1e-2, inch: 0.0254, foot: 0.3048, meter: 1 };
const damaged = (why: string): ExchangeError => new ExchangeError("damagedFile", `3mf: ${why}`);
interface Use { readonly path: string; readonly id: string; readonly matrix: Matrix34 }
interface Thing { readonly name: string; readonly mesh: number | null; readonly uses: readonly Use[] }

/** 文件里是一行一行的列（十二个数：三列加一列平移）→ 行优先的 3×4。 */
function matrixOf(s: string | undefined): Matrix34 {
  if (s === undefined) return IDENTITY;
  const t = s.trim().split(/\s+/).map(Number);
  if (t.length !== 12 || !t.every(Number.isFinite)) throw damaged(`transform "${s}"`);
  return [0, 1, 2].flatMap((r) => [t[r]!, t[3 + r]!, t[6 + r]!, t[9 + r]!]);
}

export async function readThreeMf(files: readonly ExchangeFile[], tools: FormatTools): Promise<Omit<Parsed, "convention"> & { readonly metersPerUnit: number }> {
  const zip = openArchive(files[0]!.bytes, tools.codec), notes = new Notes(), meshes: ExchangeMesh[] = [], things = new Map<string, Thing>(), build: Use[] = [];
  const text = async (path: string): Promise<string> => { const f = zip.get(path.replace(/^\/+/, "")); if (!f) throw damaged(`${path} is not in the package`); return new TextDecoder().decode(await f()); };
  let root = "3D/3dmodel.model";
  if (zip.has("_rels/.rels")) walkXml(await text("_rels/.rels"), { open: (n, a) => { if (n === "Relationship" && a.get("Type")?.endsWith("/3dmodel")) root = a.get("Target") ?? root; }, close: () => {} });

  let metersPerUnit = UNIT["millimeter"]!, unitWritten = false;
  const key = (path: string, id: string): string => `${path.replace(/^\/+/, "")}#${id}`;
  const readPart = async (path: string): Promise<string[]> => {
    const more = new Set<string>();
    let id = "", name = "", type = "model", mesh: MeshBuilder | null = null, meshNumber: number | null = null, uses: Use[] = [], unit = 1;
    const number = (a: ReadonlyMap<string, string>, k: string): number => Number(a.get(k) ?? NaN);
    walkXml(await text(path), {
      open(n, a) {
        if (n === "model") {
          const u = UNIT[a.get("unit") ?? "millimeter"];
          if (u === undefined) throw damaged(`unit "${a.get("unit")}"`);
          if (path === root) { metersPerUnit = u; unitWritten = a.has("unit"); } unit = u / metersPerUnit;
        } else if (n === "object") { id = a.get("id") ?? ""; name = a.get("name") ?? ""; type = a.get("type") ?? "model"; meshNumber = null; uses = []; }
        else if (n === "mesh") mesh = new MeshBuilder(name, notes);
        else if (n === "vertex") mesh?.point(number(a, "x") * unit, number(a, "y") * unit, number(a, "z") * unit);
        else if (n === "triangle") mesh?.face([{ point: number(a, "v1") }, { point: number(a, "v2") }, { point: number(a, "v3") }], -1);
        else if (n === "component" || n === "item") {
          const to = a.get("path") ?? path, use = { path: to, id: a.get("objectid") ?? "", matrix: matrixOf(a.get("transform")) };
          if (to.replace(/^\/+/, "") !== path.replace(/^\/+/, "")) more.add(to);
          if (n === "item") { if (path === root) build.push(use); } else uses.push(use);
        } else if (n === "texture2d") notes.add("otherTextures");
        else if (n === "colorgroup" || n === "basematerials") notes.add("materialColors");
      },
      close(n) {
        if (n === "mesh" && mesh) { const m = mesh.done(); if (!m) throw damaged(`object ${id} has a vertex that is not a number`); meshNumber = meshes.push(m) - 1; mesh = null; }
        else if (n === "object" && (type === "model" || type === "solidsupport" || type === "surface")) things.set(key(path, id), { name, mesh: meshNumber, uses });
      },
    });
    return [...more];
  };
  const done = new Set<string>(), queue = [root];
  while (queue.length) { const p = queue.shift()!, k = p.replace(/^\/+/, ""); if (done.has(k)) continue; done.add(k); queue.push(...await readPart(p)); }

  const nodes: ExchangeNode[] = [];
  const place = (u: Use, parent: number, above: readonly string[]): void => {
    const k = key(u.path, u.id), t = things.get(k);
    if (above.includes(k)) throw damaged(`object ${u.id} contains itself`);
    if (!t) return;   // 支撑这类不是模型的
    const me = nodes.push({ name: t.name, parent, matrix: u.matrix, mesh: t.mesh }) - 1;
    for (const c of t.uses) place(c, me, [...above, k]);
  };
  for (const u of build) place(u, -1, []);
  return { scene: { nodes, meshes, materials: [], images: [] }, unitWritten, metersPerUnit, notes: notes.list() };
}
