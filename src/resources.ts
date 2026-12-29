// src/resources.ts —— 资源读口：index.html 旁边的一个文件的字节，核过哈希才交出去。家族规则书 = 家族根 ai-docs/20261103-three-shapes-rulebook.md 第 1 节第 7 条、第 3.5 节；同家族别的仓同名（写歌仓 src/resources.ts，那一份多分片和下载进度，这里还用不上）。
// created 2026-12-28 by Claude Code（首发工单第 2 刀）。
//   官网、itch = fetch；备用版（双击打开，fetch 读不了旁边的文件）= 插 <script src="<路径>.data.js">，里面一行
//     (self.__pwaData ??= {})["<路径>"] = "<base64>";      取完就删那个键。这个文件由 scripts/pack-local.mjs 打。
//   哈希由叫的人给，钉在源码里。文件不在、哈希不对 = 抛，不替补。
import { deployment } from "./deployment.ts";

type DataBag = Record<string, string | undefined>;

/** path = 从 index.html 所在的文件夹起算，例如 "vendor/7z-wasm/7zz.wasm"。 */
export async function getBytes(path: string, sha256: string): Promise<Uint8Array> {
  const bytes = deployment() === "local" ? fromBase64(await dataScript(path)) : await fetched(path);
  const got = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (got !== sha256) throw new Error(`${path} 和程序里钉的哈希对不上（文件坏了，或者被改过）`);
  return bytes;
}

async function fetched(path: string): Promise<Uint8Array> {
  let r: Response;
  try { r = await fetch(`./${path}`); } catch (e) { throw new Error(`${path} 没下载下来（没有网，这台设备上也没有存过它）`, { cause: e }); }
  if (!r.ok) throw new Error(`${path} 没下载下来（HTTP ${r.status}）`);
  return new Uint8Array(await r.arrayBuffer());
}

/** 载一个旁边的经典脚本。 */
export function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `./${src}`;
    s.onload = () => { s.remove(); resolve(); };
    s.onerror = () => { s.remove(); reject(new Error(`${src} 没载进来（文件不在，或者没有网）`)); };
    document.head.append(s);
  });
}

async function dataScript(path: string): Promise<string> {
  await loadScript(`${path}.data.js`);
  const bag = (globalThis as unknown as { __pwaData?: DataBag }).__pwaData, v = bag?.[path];
  if (bag) delete bag[path];
  if (typeof v !== "string") throw new Error(`${path}.data.js 里没有 ${path}`);
  return v;
}

function fromBase64(s: string): Uint8Array {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
