// test/frozen-workpieces.ts —— 读冻住的工件（test/fixtures/workpiece-frozen/，README 在那里）：zip → open；老样本用 src 的老读法读成老文档（放回冻住的 GUID）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第零刀第 3 条：拿转换结果当输入的四个测试改成读冻住的 zip 再 open）。
// 不叫 .test.ts：测试文件之间不互相 import，公共的放这里。
import { ZipReader, memorySource } from "../lib/binary-layout/index.ts";
import { open, type Guid, type Sources, type Workpiece } from "../lib/workpiece/index.ts";
import { readCatsup } from "../src/format/read.ts";
import { replayMints } from "../src/identity/guid.ts";
import type { CatsupDocument } from "../src/format/document.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e?: string): Uint8Array & string };

/** 冻过的两个老样本目录。 */
export const FROZEN_DIRS = ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"] as const;

export interface FrozenSample {
  /** `<目录>/<老样本文件名>`，和原来的测试一样。 */
  readonly name: string;
  /** 老读法读出来的老文档（身份和转的时候一样）。 */
  readonly doc: CatsupDocument;
  readonly wp: Workpiece;
  readonly root: Guid;
  readonly scenes: readonly Guid[];
  /** expandOld 的物体表（冻住的标准答案）。 */
  readonly objects: readonly { readonly path: string; readonly world: readonly number[]; readonly def: string }[];
}

/** 和转的时候同一种确定的戳和时刻。 */
export const frozenSources = (): Sources => { let n = 0; return { mintEtag: () => `c${++n}`, now: () => "2026-11-20T00:00:00Z" }; };

async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const z = await ZipReader.open(memorySource(bytes), nodeZipCodec), out = new Map<string, Uint8Array>();
  for (const e of z.entries()) out.set(e.path, await z.read(e.path));
  return out;
}

/** 每份冻住的样本：工件现开（devChecks 照参数），老文档现读。按目录、按名字排。 */
export async function frozenSamples(opts: { readonly devChecks?: boolean } = {}): Promise<FrozenSample[]> {
  const out: FrozenSample[] = [];
  for (const dir of FROZEN_DIRS) for (const f of fs.readdirSync(`test/fixtures/workpiece-frozen/${dir}`).filter((x) => /\.zip$/.test(x)).sort()) {
    const stem = f.replace(/\.zip$/, "");
    const a = JSON.parse(fs.readFileSync(`test/fixtures/workpiece-frozen/${dir}/${stem}.json`, "utf8")) as { mints: Guid[]; root: Guid; scenes: Guid[]; objects: FrozenSample["objects"] };
    const legacy = new Uint8Array(fs.readFileSync(`test/fixtures/format/${dir}/${stem}.glb`));
    const doc = replayMints(a.mints, () => readCatsup(legacy));
    if (doc.definitions[doc.rootIndex].guid !== a.root) throw new Error(`${dir}/${stem}: the legacy root ${doc.definitions[doc.rootIndex].guid} is not the frozen ${a.root} (mints not replayed?)`);
    const wp = open(await unzip(new Uint8Array(fs.readFileSync(`test/fixtures/workpiece-frozen/${dir}/${f}`))), [], { sources: frozenSources(), ...(opts.devChecks ? { devChecks: true } : {}) });
    out.push({ name: `${dir}/${stem}.glb`, doc, wp, root: a.root, scenes: a.scenes, objects: a.objects });
  }
  return out;
}
