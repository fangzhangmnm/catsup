// 冻住的读文件代码（src/format/legacy/）的守卫（筑基第一步刀 0；created 2026-11-14 by Claude Opus 5.5；施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 第四节）。
// ① src/format/legacy/ 下每个文件的 sha256 = FROZEN.json 里记的，不多不少（拦手改：冻住的就是冻住的，现行的读法在 src/format/ 往前改）。
// ② 冻住的那份只 import 它自己（出 format 的东西在 legacy/borrowed.ts 里有本地拷贝），不跟着现行代码变。
// ③ src/ 里只有 src/format/from-legacy.ts 碰它；④ src/ 里没人 import from-legacy.ts（app 不调：筑基收口时由人自己点的转换来调，那时改这一条）。
// ⑤ 刀 0 才成立的对拍：冻结样本经冻住的读法、经现行的读法读出来，再用现行的写法写出去，逐字节一样（= 「起步时等于现在的读法」；读时现铸的 GUID 按先后对上）。
//    刀 2 起现行的读法不再认老文件，这一条改成只看冻住的读法那一路读得出来、写出去现行读得回来。
import { describe, it, eq, assert } from "./runner.mjs";
import { decodeGlb, readCatsup, writeCatsup } from "../src/format/index.ts";
import { readLegacyCatsup } from "../src/format/from-legacy.ts";
import { listCorpusDirs, listFixtures, readFixture } from "./fixtures/format/fixtures.mjs";
interface Dirent { name: string; isDirectory(): boolean }
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL, o: { withFileTypes: true }): Dirent[]; readFileSync(u: URL, enc?: "utf8"): string & Uint8Array };
const crypto = (await import("node:crypto" as string)) as { createHash(alg: string): { update(b: Uint8Array): { digest(enc: "hex"): string } } };

const SRC = new URL("../src/", import.meta.url);
const LEGACY = new URL("format/legacy/", SRC);
const DOOR = "format/from-legacy.ts";
function* walk(dir: URL, base: URL): Generator<string> {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const u = new URL(d.isDirectory() ? `${d.name}/` : d.name, dir);
    if (d.isDirectory()) yield* walk(u, base); else yield u.href.slice(base.href.length);
  }
}
const frozen = JSON.parse(fs.readFileSync(new URL("FROZEN.json", LEGACY), "utf8")) as { source: { commit: string }; files: Record<string, string> };
/** 一个文件里的相对 import / export from / 动态 import，解析成绝对网址。 */
function importsOf(rel: string, base: URL): { spec: string; target: string }[] {
  const text = fs.readFileSync(new URL(rel, base), "utf8"), out: { spec: string; target: string }[] = [];
  for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) out.push({ spec: m[1], target: m[1].startsWith(".") ? new URL(m[1], new URL(rel, base)).href : m[1] });
  return out;
}

/** 写出来的一份 + 读时的记录 → 一段可比的字：GUID 按第一次出现的先后换成序号（老文件没写身份的，读的时候现铸、每读一次都不一样；两边是同一份代码，铸的先后一样）。 */
const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
function canon(bytes: Uint8Array, notes: unknown): string {
  const { json, bin } = decodeGlb(bytes) as { json: unknown; bin: Uint8Array | null }, seen = new Map<string, number>();
  const text = JSON.stringify({ json, notes: notes ?? null }).replace(GUID, (g) => { if (!seen.has(g)) seen.set(g, seen.size); return `#${seen.get(g)}`; });
  return `${text}|${bin ? Array.from(bin).join(",") : ""}`;
}

describe("冻住的读文件代码（src/format/legacy/）", () => {
  it("① 每个文件的 sha256 和 FROZEN.json 一致，不多不少（手改了 = 红；现行的读法在 src/format/ 改）", () => {
    const onDisk = [...walk(LEGACY, LEGACY)].filter((f) => f !== "FROZEN.json").sort();
    const extra = onDisk.filter((f) => !(f in frozen.files)), missing = Object.keys(frozen.files).filter((f) => !onDisk.includes(f));
    eq(extra.join(", "), "", "清单里没有的文件");
    eq(missing.join(", "), "", "清单里有、盘上没有的文件");
    const changed = onDisk.filter((f) => crypto.createHash("sha256").update(fs.readFileSync(new URL(f, LEGACY))).digest("hex") !== frozen.files[f]);
    eq(changed.join(", "), "", `被改过的冻结文件（冻自 ${frozen.source.commit.slice(0, 8)}）`);
  });
  it("② 冻住的那份只 import 它自己", () => {
    const bad: string[] = [];
    for (const rel of walk(LEGACY, LEGACY)) {
      if (!/\.ts$/.test(rel)) continue;
      for (const { spec, target } of importsOf(rel, LEGACY)) if (!target.startsWith(LEGACY.href)) bad.push(`legacy/${rel} -> ${spec}`);
    }
    assert(bad.length === 0, `冻住的那份 import 了外面的东西（要么抄进 legacy/borrowed.ts，要么不该冻它）：\n  ${bad.join("\n  ")}`);
  });
  it(`③ src/ 里只有 ${DOOR} 碰冻住的那份；④ src/ 里没人 import ${DOOR}（app 不调）`, () => {
    const touch: string[] = [], callers: string[] = [];
    for (const rel of walk(SRC, SRC)) {
      if (rel.startsWith("format/legacy/") || rel.startsWith("paint/kernel/") || !/\.(m?[jt]s)$/.test(rel)) continue;
      for (const { spec, target } of importsOf(rel, SRC)) {
        if (target.startsWith(LEGACY.href) && rel !== DOOR) touch.push(`src/${rel} -> ${spec}`);
        if (target === new URL(DOOR, SRC).href) callers.push(`src/${rel} -> ${spec}`);
      }
    }
    assert(touch.length === 0, `冻住的那份只经 ${DOOR} 进出：\n  ${touch.join("\n  ")}`);
    assert(callers.length === 0, `app 不调旧文件的转换（收口时由人点的那个转换来调）：\n  ${callers.join("\n  ")}`);
  });
  it("⑤ 刀 0：每份冻结样本，冻住的读法和现行的读法读出来一样（再用现行的写法写出去逐字节相同、读时的记录一样；读时现铸的身份按先后对上）", () => {
    let n = 0;
    const differ: string[] = [];
    for (const v of listCorpusDirs()) for (const f of listFixtures(v)) {
      const bytes = readFixture(v, f), a = readLegacyCatsup(bytes), b = readCatsup(bytes);
      const same = canon(writeCatsup(a), a.readNotes) === canon(writeCatsup(b), b.readNotes);
      if (!same) differ.push(`v${v}/${f}`);
      n++;
    }
    assert(n > 400, `冻结样本应有 400 多份，实得 ${n}`);
    eq(differ.join(", "), "", "冻住的读法和现行的读法不一样的样本");
  });
});
