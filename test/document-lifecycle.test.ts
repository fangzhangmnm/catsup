// test/document-lifecycle.test.ts —— 常驻的「存了再开」，从 app 壳这一层走（上岸表第 132 件）：
//   文档的生命周期（src/app/document-lifecycle.ts）新建 → 改 → 存成硬盘上的一个文件（假的句柄接住字节）→ 另一个生命周期把这些字节打开 → 和存之前内存里的一样。
//   压缩用产品里的那一份（src/app/zip-codec.ts）。期望值都是算出来的对照（存之前的样子），没有手抄的。
// created 2026-12-02 by Claude Fable 5.2。
import { describe, it, eq, assert } from "./runner.mjs";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { openDocumentLifecycle, type LifecycleDeps } from "../src/app/document-lifecycle.ts";
import { documentBuild } from "../src/app/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import type { FileHandle, Picked } from "../src/app/local-file.ts";
import { lookOf } from "./catsup-file-kit.ts";

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const BOX = gid(2), ROOT = gid(1), SCENE = gid(0xe5), PART = gid(0x99);
function options(): DocumentOptions {
  let n = 0;
  return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED };
}
function seed(doc: Document): { activePath: readonly string[] } {
  doc.runGesture([
    { name: "asset.add", args: { guid: BOX, type: "definitions", properties: { name: "box", geometry_type: "mesh" } } },
    { name: "asset.add", args: { guid: ROOT, type: "definitions", properties: { name: "root", geometry_type: "empty", parts: [{ guid: PART, asset: { ref: BOX } }] } } },
    { name: "asset.add", args: { guid: SCENE, type: "editor_scenes", properties: { root: { ref: ROOT }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.addPrimitive", args: { guid: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ] as never, { label: "新的文档" });
  doc.clearHistory();
  return { activePath: [PART] };
}
/** 假的硬盘：一个句柄 = 一个名字 + 最后写进去的字节。 */
function disk() {
  const files = new Map<string, { bytes: Uint8Array; mtime: number }>();
  let clock = 1;
  const handle = (name: string): FileHandle => ({
    name,
    getFile: async () => ({ name, lastModified: files.get(name)?.mtime ?? 0, arrayBuffer: async () => files.get(name)!.bytes.slice().buffer }) as unknown as File,
    createWritable: async () => { let b: Uint8Array | null = null; return { write: async (d) => { b = d as unknown as Uint8Array; }, close: async () => { files.set(name, { bytes: b!, mtime: ++clock }); } }; },
  });
  const picked = (name: string): Picked => ({ name, bytes: files.get(name)!.bytes, handle: handle(name), mtime: files.get(name)!.mtime });
  return { files, handle, picked, touch: (name: string) => { files.get(name)!.mtime = ++clock; } };
}
type Script = { canPickSave: boolean; saveAs: string | null; discard: boolean; overwrite: boolean; download: boolean; droppable: boolean };
function shell(d: ReturnType<typeof disk>, s: Script) {
  const log: string[] = [];
  let shown: Document | null = null;
  const deps: LifecycleDeps<Document> = {
    codec: streamZipCodec, build: () => documentBuild(options()), seed, manifest: { conventions: { up: "+Z" }, writtenBy: "document-lifecycle.test" },
    fits: () => null,
    show: (doc) => { assert(shown === null, "装之前上一份收掉了"); shown = doc; }, hide: () => { shown = null; },
    file: {
      canPickSave: () => s.canPickSave, pickSave: async (name) => { log.push(`pickSave ${name}`); return s.saveAs === null ? null : d.handle(s.saveAs); },
      writeTo: async (h, b) => { const w = await h.createWritable(); await w.write(b as unknown as BlobPart); await w.close(); },
      mtime: async (h) => (await h.getFile()).lastModified || null, isStale: (a, b) => a != null && b != null && a !== b,
      pickOpen: async () => null,
    },
    ask: {
      discard: async (what) => { log.push(`discard? ${what}`); return s.discard; },
      overwriteStale: async (n) => { log.push(`stale? ${n}`); return s.overwrite; },
      download: async (b, n) => { log.push(`download ${n}`); if (s.download) d.files.set(n, { bytes: b, mtime: 0 }); return s.download; },
      droppable: async (n, ps) => { log.push(`droppable? ${n} ${ps.length}`); return s.droppable; },
      refused: async (n, why) => { log.push(`refused ${n}: ${why}`); },
      rename: async () => null,
    },
    deliver: async (b, n) => { d.files.set(n, { bytes: b, mtime: 0 }); return `delivered ${n}`; },
    defaultName: () => "20261202-abcd", stamp: () => "20261202-2359", suffix: ".catsup",
    report: (what, e) => { log.push(`error ${what}: ${e instanceof Error ? e.message : String(e)}`); },
  };
  const life = openDocumentLifecycle(deps);
  return { life, log, doc: () => shown!, script: s };
}
const script = (o: Partial<Script> = {}): Script => ({ canPickSave: true, saveAs: "house.catsup", discard: true, overwrite: true, download: true, droppable: true, ...o });
/** 改一笔：把方块挪到别处的一条命令（改点的位置）。 */
const edit = (doc: Document, name: string): void => { doc.runGesture([{ name: "asset.setPropertyValues", args: { guid: BOX, at: [], ids: ["name"], values: [name] } }] as never, { label: "改名字" }); };

describe("上岸表第 132 件：文档的生命周期，存了再开（从 app 壳这一层走）", () => {
  it("新建 → 一笔没动 = 没什么可存；改 → 存成硬盘上的文件 → 另一处打开 = 和内存里一样；再改再存 = 写回原文件", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start();
    eq(a.life.state().blank, true); eq(a.life.state().dirty, false); eq(a.life.state().home, "none");
    eq((await a.life.save())!.k, "blank"); eq(d.files.size, 0, "一笔没动，什么都没写");
    edit(a.doc(), "house");
    eq(a.life.state().dirty, true); eq(a.life.state().blank, false);
    const r = (await a.life.save())!;
    eq(r.k, "written"); eq(a.life.state().dirty, false); eq(a.life.state().home, "file"); eq(a.life.state().name, "house.catsup");
    const want = await lookOf(a.doc().reader);

    const b = shell(d, script());
    b.life.start();
    const o = (await b.life.openPicked(d.picked("house.catsup")))!;
    eq(o.k, "opened"); eq(await lookOf(b.doc().reader), want, "打开的和存之前内存里的一样");
    eq(b.life.state().dirty, false); eq(b.life.state().home, "file"); eq(b.life.state().blank, false);

    edit(b.doc(), "house 2");
    const before = d.files.get("house.catsup")!.bytes;
    eq((await b.life.save())!.k, "written");
    assert(d.files.get("house.catsup")!.bytes !== before, "写回了原文件");
    assert(!b.log.some((l) => l.startsWith("pickSave")), "有家的不再开保存框");
    const c = shell(d, script());
    c.life.start();
    await c.life.openPicked(d.picked("house.catsup"));
    eq(await lookOf(c.doc().reader), await lookOf(b.doc().reader), "第二次存的再打开也一样");
  });

  it("拿不到句柄：存 = 下载的面板，人点了才算存了、家还是没有；关了 = 没存、还是改过", async () => {
    const d = disk(), a = shell(d, script({ canPickSave: false, download: false }));
    a.life.start(); edit(a.doc(), "x");
    eq((await a.life.save())!.k, "cancelled"); eq(a.life.state().dirty, true); eq(d.files.size, 0);
    a.script.download = true;
    eq((await a.life.save())!.k, "downloaded"); eq(a.life.state().dirty, false); eq(a.life.state().home, "none");
    const b = shell(d, script());
    b.life.start();
    await b.life.openPicked({ name: "20261202-abcd.catsup", bytes: d.files.get("20261202-abcd.catsup")!.bytes, handle: null, mtime: null });
    eq(await lookOf(b.doc().reader), await lookOf(a.doc().reader)); eq(b.life.state().home, "none");
  });

  it("保存框取消 = 没存、不弹下载；文件在外面被改过、人不让覆盖 = 没写；导出一份副本不清改过没存", async () => {
    const d = disk(), a = shell(d, script({ saveAs: null }));
    a.life.start(); edit(a.doc(), "x");
    eq((await a.life.save())!.k, "cancelled"); eq(a.life.state().dirty, true); assert(!a.log.some((l) => l.startsWith("download")), "取消不改成下载");
    a.script.saveAs = "x.catsup";
    eq((await a.life.save())!.k, "written");
    edit(a.doc(), "y");
    await a.life.exportCopy();
    eq(a.life.state().dirty, true, "导出不清改过没存"); assert(d.files.has("x-20261202-2359.catsup"), "副本的名字带时刻");
    d.touch("x.catsup"); a.script.overwrite = false;
    const kept = d.files.get("x.catsup")!.bytes;
    eq((await a.life.save())!.k, "declined"); assert(d.files.get("x.catsup")!.bytes === kept, "没让覆盖 = 没写"); eq(a.life.state().dirty, true);
  });

  it("打不开的整份拒开、开着的那一份不动；改过没存要离开先问，人不让 = 不换", async () => {
    const d = disk(), a = shell(d, script({ discard: false }));
    a.life.start(); edit(a.doc(), "keep");
    const mine = a.doc();
    eq((await a.life.openPicked({ name: "junk.catsup", bytes: new Uint8Array([1, 2, 3]), handle: null, mtime: null }))!.k, "cancelled", "改过没存、人不让丢 = 不打开");
    await a.life.newDocument();
    assert(a.doc() === mine, "人不让丢 = 还是原来那一份");
    a.script.discard = true;
    eq((await a.life.openPicked({ name: "junk.catsup", bytes: new Uint8Array([1, 2, 3]), handle: null, mtime: null }))!.k, "refused");
    assert(a.doc() === mine, "拒开 = 开着的那一份不动"); assert(a.log.some((l) => l.startsWith("refused junk.catsup")), "说了为什么");
    await a.life.newDocument();
    assert(a.doc() !== mine, "新建换了一份"); eq(a.life.state().blank, true);
  });
});
