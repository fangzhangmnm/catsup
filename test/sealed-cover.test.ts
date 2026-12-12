// 图库卡片上加密件的封面（2026-12-11 Claude Opus 5.5；user：「是加密的模型」「但是这种情况其他几家家族都能看到图的啊」「开worktree做，做好合」）。
// 真同步库 + 假云盘 + 家族真的加密库（封面那一格是真加密；只有整份内容那一层 7z 换成替身——7z-wasm 要浏览器装，和封面无关），照三维的接缝 src/app/library-store.ts 的登记（.catsup = zip）和封面口（crypt.makePeek = 包里的缩略图）：
//   加密之后外壳末尾那一格是这张缩略图的密文；记着口令 = 卡片那条路（getPeek → decryptPeek，src/app/library.ts 的 sealedPeek）解出同一张图；没口令 = 解不出（图库包画锁）。
import { describe, it, eq, assert } from "./runner.mjs";
import { createStore } from "@internal/store";
import { createMockLocal, createMockProvider } from "@internal/store/testing";
import { createEncryption } from "@internal/encryption";
import { zipPack, zipUnpack } from "../src/crypto/zip.ts";
import { DOC_KINDS, peekOfPackage } from "../src/app/library-store.ts";
import { GALLERY_SEALED_PEEK_BYTES } from "../src/config.ts";
import { memorySink, writeZip } from "../src/catsup-file/index.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";

const fs = (await import("node:fs" as string)) as { readFileSync(p: URL, enc: string): string };
const vm = (await import("node:vm" as string)) as { runInThisContext(code: string): unknown };
// 加密外壳的明文 zip 用 vendored 的 zip.js（网页里是 index.html 的 classic script；这里照样挂到 globalThis.zip 上）
if (!(globalThis as { zip?: unknown }).zip) vm.runInThisContext(fs.readFileSync(new URL("../vendor/zip-js/zip-full.min.js", import.meta.url), "utf8"));
const enc8 = (s: string): Uint8Array => new TextEncoder().encode(s);
const THUMB = Uint8Array.from({ length: 3000 }, (_, i) => (i < 2 ? [255, 216][i] : (i * 7) % 256));
/** 一个新程序的包：清单（指着根上的缩略图）+ 一份内容 + 缩略图在最后。thumb = null = 没有缩略图。 */
async function pack(thumb: Uint8Array | null): Promise<Blob> {
  const files = new Map<string, Uint8Array>([["manifest.json", enc8(JSON.stringify({ container: "3.0.0", tenants: {}, ...(thumb ? { thumbnail: "thumbnail.jpg" } : {}) }))], ["workpiece/main.json", enc8("{}")]]);
  if (thumb) files.set("thumbnail.jpg", thumb);
  const sink = memorySink();
  await writeZip(files as never, sink, streamZipCodec);
  return new Blob([sink.bytes() as BlobPart]);
}
const kvRaw = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, String(v)); }, remove: (k: string) => { m.delete(k); }, keys: () => [...m.keys()] }; };
const UI = { busy: <T,>(_l: string, fn: () => Promise<T>) => fn(), resolveConflict: async () => "cancel" as const, reportError: () => {} };
/** 整份内容那一层的替身：口令 + 原样（这条测试不解整份）。 */
const FAKE_7Z = {
  pack7z: async (entries: { path: string; data: Uint8Array | string }[], password: string): Promise<Uint8Array> => enc8(JSON.stringify({ password, entries: entries.map((e) => e.path) })),
  unpack7z: async (): Promise<Record<string, Uint8Array>> => { throw new Error("sealed-cover test: the whole payload is not unpacked here"); },
};
const encryption = () => createEncryption({ codec: { zipPack, zipUnpack, ...FAKE_7Z } as never, reportError: () => {} });
function library(password: () => string | null) {
  return createStore({ docKinds: DOC_KINDS, reconcilePolicy: "app-driven", persistence: "none", ui: UI, validateAdopt: () => true, skipMigration: true,
    encryption: encryption(), crypt: { getPassword: password, makePeek: peekOfPackage }, appId: "catsup-test", provider: createMockProvider(),
    signedIn: () => false, isOnline: () => false, local: createMockLocal(), kv: kvRaw() } as never);
}
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

describe("图库卡片：加密件的封面（接缝的登记 + 封面口）", () => {
  it("封面口：包里的那张缩略图；没有缩略图、不是 zip 包 = null", async () => {
    assert(same((await peekOfPackage(await pack(THUMB)))!, THUMB));
    eq(await peekOfPackage(await pack(null)), null);
    eq(await peekOfPackage(new Blob(["glTF...."])), null);
  });
  it(".catsup 登记成 zip 包（放开取封面的口），老的 .glb、.catsupproject 照旧 raw；身份不变", () => {
    eq(DOC_KINDS.map((k) => `${k.kind}${k.suffix}:${k.container}`).join(" "), "glb.catsup:zip glb.glb:raw glb.catsupproject:raw");
  });
  it("加密之后：记着口令 = 卡片那条路解出同一张缩略图；没口令 = 解不出；加密前的明文包不受影响", async () => {
    let pw: string | null = "pw";
    const lib = library(() => pw);
    const f = lib.file("夹/房子.catsup", { mode: "new" });
    await f.save(await pack(THUMB), { tryPush: false });
    eq((await f.encrypt()).status, "swapped", "加密成了");
    assert(await f.isEncrypted());
    const z = lib.zip("夹/房子.catsup", { mode: "existing" });
    const peek = await z.getPeek({ bytesLength: GALLERY_SEALED_PEEK_BYTES, zipEntry: "thumbnail.jpg", source: "local" });
    assert(!!peek, "外壳末尾有一格封面");
    assert(!same(new Uint8Array(await peek!.arrayBuffer()), THUMB), "取出来的是密文");
    const plain = await z.decryptPeek(peek!);
    assert(!!plain && same(new Uint8Array(await plain.arrayBuffer()), THUMB), "解出来就是包里那张");
    pw = null;
    eq(await z.decryptPeek(peek!), null, "没口令 = 解不出（图库包画锁，不弹框）");
  });
  it("没有缩略图的包加密之后：封面那一格空着，卡片照旧画锁", async () => {
    const lib = library(() => "pw");
    const f = lib.file("空.catsup", { mode: "new" });
    await f.save(await pack(null), { tryPush: false });
    eq((await f.encrypt()).status, "swapped");
    const z = lib.zip("空.catsup", { mode: "existing" });
    const peek = await z.getPeek({ bytesLength: GALLERY_SEALED_PEEK_BYTES, zipEntry: "thumbnail.jpg", source: "local" });
    const plain = peek ? await z.decryptPeek(peek) : null;
    assert(!plain || plain.size === 0, "没有图");
  });
  it("接线守卫：建库那一处交了封面口；图库卡片的两个解封面的口接着同步库（不是写死的空）", () => {
    const strip = (t: string): string => t.replace(/\/\/.*$/gm, "");
    const store = strip(fs.readFileSync(new URL("../src/app/library-store.ts", import.meta.url), "utf8"));
    assert(/crypt:\s*\{\s*getPassword,\s*makePeek:\s*peekOfPackage\s*\}/.test(store), "buildStore 的 crypt 交 makePeek");
    const lib = strip(fs.readFileSync(new URL("../src/app/library.ts", import.meta.url), "utf8"));
    assert(!/localPeekThumb:\s*async\s*\(\)\s*=>\s*null/.test(lib) && !/decryptCloudPeekThumb:\s*async\s*\(\)\s*=>\s*null/.test(lib), "两个口不是空的");
    assert(/localPeekThumb:[^\n]*decryptPeek/.test(lib) && /decryptCloudPeekThumb:[^\n]*decryptPeek/.test(lib), "两个口都经同步库的 decryptPeek");
    assert(/if \(await f\.isEncrypted\(\)\) return sealedPeek\(/.test(lib), "卡片的 fetch：加密件交密文封面");
  });
  it("已经加密的再存一次（重新保存旧的加密件）：外壳里换成这一次的缩略图，卡片解得出", async () => {
    const lib = library(() => "pw");
    const f = lib.file("旧.catsup", { mode: "new" });
    await f.save(await pack(null), { tryPush: false });
    eq((await f.encrypt()).status, "swapped");
    await f.save(await pack(THUMB), { tryPush: false });
    assert(await f.isEncrypted(), "存完还是加密的");
    const z = lib.zip("旧.catsup", { mode: "existing" });
    const peek = await z.getPeek({ bytesLength: GALLERY_SEALED_PEEK_BYTES, zipEntry: "thumbnail.jpg", source: "local" });
    const plain = peek ? await z.decryptPeek(peek) : null;
    assert(!!plain && same(new Uint8Array(await plain.arrayBuffer()), THUMB), "解出来就是这一次存的那张");
  });
});
