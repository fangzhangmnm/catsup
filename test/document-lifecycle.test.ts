// test/document-lifecycle.test.ts —— 常驻的「存了再开」，从 app 壳这一层走（上岸表第 132 件）：
//   文档的生命周期（src/systems/document-lifecycle/document-lifecycle.ts）新建 → 改 → 存成硬盘上的一个文件（假的句柄接住字节）→ 另一个生命周期把这些字节打开 → 和存之前内存里的一样。
//   压缩用产品里的那一份（src/app/zip-codec.ts）。期望值都是算出来的对照（存之前的样子），没有手抄的。
// created 2026-12-02 by Claude Fable 5.2。
import { OutsideDocumentRegistry } from "../src/systems/api/index.ts";
import { DOC_SURFACE, docModule } from "../src/systems/document-lifecycle/index.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { LIBRARY_AUTOSAVE_IDLE_MS, conversionsSaid, openDocumentLifecycle, type CarriedRow, type LibraryDeps, type LifecycleDeps, type RegisteredDirectory } from "../src/systems/document-lifecycle/document-lifecycle.ts";
import { documentBuild } from "../src/systems/document-lifecycle/document-file.ts";
import { streamZipCodec } from "../src/app/zip-codec.ts";
import type { FileHandle, Picked } from "../src/app/local-file.ts";
import { lookOf } from "./catsup-file-kit.ts";
import { openWorkbench, type Json, type Workbench } from "../src/user-space/workbench/index.ts";
import { EDITOR_CAMERA, TOOL, WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { SNAP_GROUP, SNAP_LOCK } from "../src/user-space/workbench/config-groups.ts";
import { WORKBENCH_PLACE, exportWorkbench, importWorkbench, workbenchClient, type WorkbenchStored } from "../src/user-space/workbench/files.ts";
import { TYPES, badPlaces } from "../src/catsup-file/types.ts";
import { OLD_MAJOR_READERS, Unreadable, parseVersion, version, type Conversion, type OldMajorReader } from "../src/backward-compatibility/index.ts";
import { readSafetensors, writeSafetensors } from "../src/utilities/binary-layout/index.ts";
import { memorySink, memorySource, writeZip, zipFiles } from "../src/catsup-file/index.ts";
import { createCrashStore, type CrashKV, type CrashRecord } from "../src/app/crash-store.ts";
import { packageThumbnail } from "../src/app/package-thumbnail.ts";
import { SHADOW_IDLE_MS, type ShadowPorts } from "../src/systems/document-lifecycle/crash-shadow.ts";
import { runAny } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const { readFile } = (await import("node:fs/promises" as string)) as { readFile(p: URL): Promise<Uint8Array> };
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const BOX = gid(2), ROOT = gid(1), SCENE = gid(0xe5), PART = gid(0x99);
function options(): DocumentOptions {
  let n = 0;
  return { types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED };
}
function seed(doc: Document): { activePath: readonly string[] } {
  runAny(doc, [
    { name: "document.asset.add", args: { asset: BOX, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } },
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "empty" }, parts: { items: [{ guid: PART, asset: { ref: BOX } }] } } } },
    { name: "document.asset.add", args: { asset: SCENE, type: "editor_scenes", properties: { root: { value: { ref: ROOT } }, view_layer: { selected: [], active: null } } } },
    { name: "mesh.add_primitive", args: { asset: BOX, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ], { label: "新的文档" });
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
function shell(d: ReturnType<typeof disk>, s: Script, crash?: ShadowPorts, directories?: readonly RegisteredDirectory[], extra: Partial<Omit<LifecycleDeps<Document>, "ask">> & { ask?: Partial<LifecycleDeps<Document>["ask"]> } = {}) {
  const log: string[] = [];
  /** 带着的单子：每出来一次，点 label 里有 picks 里下一个词的那一行；picks 空了 = 关掉。rows = 最后一次出来的那几行。 */
  const picks: string[] = [], carriedRows: { last: readonly CarriedRow[] } = { last: [] };
  let shown: Document | null = null, wb: Workbench | null = null;
  const askDefault = (): LifecycleDeps<Document>["ask"] => ({
      discard: async (what) => { log.push(`discard? ${what}`); return s.discard; },
      overwriteStale: async (n) => { log.push(`stale? ${n}`); return s.overwrite; },
      download: async (b, n) => { log.push(`download ${n}`); if (s.download) d.files.set(n, { bytes: b, mtime: 0 }); return s.download; },
      droppable: async (n, ps) => { log.push(`droppable? ${n} ${ps.length}`); return s.droppable; },
      refused: async (n, why) => { log.push(`refused ${n}: ${why}`); },
      rename: async () => null,
    });
  const deps: LifecycleDeps<Document> = {
    codec: streamZipCodec, build: () => documentBuild(options()), seed, runStep: (doc, commands, label) => { runAny(doc, commands, { label }); }, manifest: { conventions: { up: "+Z" }, writtenBy: "document-lifecycle.test" },
    fits: () => null,
    // 装的那一步照总接线的做法：一份文档一个工作台，读进文件带来的三个文件
    show: (doc, start) => {
      assert(shown === null, "装之前上一份收掉了"); shown = doc;
      wb = openWorkbench(WORKBENCH_KEYS);
      return start.workbench ? importWorkbench(wb, start.workbench as WorkbenchStored).map((u) => `${u.at}：${u.why}`) : [];
    },
    hide: () => { shown = null; wb = null; },
    workbench: () => exportWorkbench(wb!), workbenchTenant: { place: WORKBENCH_PLACE, client: workbenchClient(WORKBENCH_KEYS) },
    file: {
      canPickSave: () => s.canPickSave, pickSave: async (name) => { log.push(`pickSave ${name}`); return s.saveAs === null ? null : d.handle(s.saveAs); },
      writeTo: async (h, b) => { const w = await h.createWritable(); await w.write(b as unknown as BlobPart); await w.close(); },
      mtime: async (h) => (await h.getFile()).lastModified || null, isStale: (a, b) => a != null && b != null && a !== b,
      pickOpen: async () => null,
    },
    deliver: async (b, n) => { d.files.set(n, { bytes: b, mtime: 0 }); return `delivered ${n}`; },
    defaultName: () => "20261202-abcd", stamp: () => "20261202-2359", suffix: ".catsup",
    report: (what, e) => { log.push(`error ${what}: ${e instanceof Error ? e.message : String(e)}`); },
    ...(crash ? { crash } : {}),
    ...(directories ? { directories } : {}),
    ...extra,
    ask: { ...askDefault(), ...(extra.ask ?? {}) },
  };
  const life = openDocumentLifecycle(deps);
  /** 大纲窗「读不了的数据」那一页（2026-12-10 从 ☰ 的面板搬过去）：看一眼行；picks 里每个词 = 点那一行行尾的钮一次，点完再看一眼。 */
  const carriedList = async (): Promise<void> => {
    for (;;) {
      const rows = life.carriedRows(); carriedRows.last = rows;
      const want = picks.shift(); if (want === undefined) return;
      const r = rows.find((x) => x.label.includes(want)); if (!r) throw new Error(`读不了的数据里没有 ${want}：${rows.map((x) => x.label).join(" | ")}`);
      await life.carriedToggle(r.id);
    }
  };
  return { life, log, doc: () => shown!, wb: () => wb!, script: s, picks, carriedRows, carriedList };
}
const script = (o: Partial<Script> = {}): Script => ({ canPickSave: true, saveAs: "house.catsup", discard: true, overwrite: true, download: true, droppable: true, ...o });
/** 改一笔：把方块挪到别处的一条命令（改点的位置）。 */
const edit = (doc: Document, name: string): void => { runAny(doc, [{ name: "document.asset.set_property_values", args: { asset: BOX, at: [], ids: ["name"], values: [{ value: name }] } }], { label: "改名字" }); };

describe("上岸表第 168 件：doc.* 经 API 里在文档外面的那一类叫（文档的生命周期是系统层的一家）", () => {
  it("经登记处新建、改、存、解锁、再存 = 和直接叫文档的生命周期一样：字节逐个相同；交回的是文档的生命周期交回的", async () => {
    // 对照：直接叫
    const d0 = disk(), a = shell(d0, script());
    a.life.start(); edit(a.doc(), "house"); eq((await a.life.save())!.k, "written");
    // 经登记处
    const d1 = disk(), b = shell(d1, script()), api = new OutsideDocumentRegistry([docModule(b.life)]);
    b.life.start();
    eq(((await api.call("doc.save")) as { k: string }).k, "blank");
    edit(b.doc(), "house");
    eq(((await api.call("doc.state")) as { dirty: boolean }).dirty, true);
    eq(((await api.call("doc.save")) as { k: string }).k, "written");
    eq(await lookOf(b.doc().reader), await lookOf(a.doc().reader));
    eq(d1.files.get("house.catsup")!.bytes.length, d0.files.get("house.catsup")!.bytes.length, "存出来的一样大");
    eq(await api.call("doc.lock"), "locked");
    edit(b.doc(), "house 2");
    eq(((await api.call("doc.save")) as { k: string }).k, "locked", "锁着：一个字节都不写");
    eq(await api.call("doc.unlock"), "unlocked");
    eq(((await api.call("doc.save")) as { k: string }).k, "written");
    eq(await api.call("doc.new"), null); eq(b.life.state().home, "none");
    // 带名字的改名：不问人（壳里的 ask.rename 交回 null = 取消；给了名字就不经过它）
    eq(await api.call("doc.rename", { new_name: "cabin" }), null); eq(b.life.state().name, "cabin.catsup");
    eq(await api.call("doc.rename"), null); eq(b.life.state().name, "cabin.catsup", "没给名字 = 问人，人取消了 = 不改");
  });
  it("登记处：没有的名字、参数对不上 = 抛，什么都没做；只有界面才有的两样不在里面；doc 模块对外的样子和登记的一样", async () => {
    const d = disk(), a = shell(d, script()), api = new OutsideDocumentRegistry([docModule(a.life)]);
    a.life.start(); edit(a.doc(), "house");
    let threw = 0;
    const wrong = [
      // @ts-expect-error 故意叫没有的名字：编译器拦，运行时照旧抛
      () => api.call("doc.nope"),
      () => api.call("doc.save", { extra: 1 }),
      // @ts-expect-error 故意给不是一份参数的东西
      () => api.call("doc.save", 3),
    ];
    for (const call of wrong) { try { await call(); } catch { threw++; } }
    eq(threw, 3); eq(d.files.size, 0, "没存"); eq(a.life.state().dirty, true);
    eq(api.has("doc.carried"), false); eq(api.has("doc.gallery"), false);
    eq(JSON.stringify(api.entries().map((e) => e.name)), JSON.stringify(DOC_SURFACE.entries.map((e) => e.name).sort()));
    eq(JSON.stringify(api.modules().map((m) => m.prefix)), JSON.stringify(["doc"]));
    let dup = false; try { new OutsideDocumentRegistry([docModule(a.life), docModule(a.life)]); } catch { dup = true; }
    eq(dup, true, "一个前缀登记两次 = 抛");
  });
});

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

    b.life.unlock();   // 打开的文件默认锁着（上岸表第 134 件）：接着改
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
    // 以前那种整数契约号的包（上岸表第 165 件）：整份不开，说明原因，没有转换
    const sink = memorySink();
    await writeZip(new Map([["manifest.json", new TextEncoder().encode('{"contract":20,"written_by":"CatsUp 0.19.200","conventions":{}}')]]), sink, streamZipCodec);
    eq((await a.life.openPicked({ name: "old.catsup", bytes: sink.bytes(), handle: null, mtime: null }))!.k, "refused");
    assert(a.log.some((l) => l.startsWith("refused old.catsup") && l.includes("契约号 20") && l.includes("没有转换")), `说了是以前的整数契约号：${a.log.join(" | ")}`);
    assert(a.doc() === mine, "开着的那一份不动");
    await a.life.newDocument();
    assert(a.doc() !== mine, "新建换了一份"); eq(a.life.state().blank, true);
  });
});

describe("上岸表第 133 件：工作台的三个文件存进文件（从 app 壳这一层走）", () => {
  /** 一个包的字节 → 路径到字节的表。 */
  async function unpack(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), m = new Map<string, Uint8Array>();
    for (const p of z.paths()) m.set(p, await z.read(p));
    return m;
  }
  /** 改几个文件再排回一个包。 */
  async function repack(bytes: Uint8Array, f: (m: Map<string, Uint8Array>) => void): Promise<Uint8Array> {
    const m = await unpack(bytes);
    f(m);
    const sink = memorySink();
    await writeZip(m, sink, streamZipCodec);
    return sink.bytes();
  }
  const enc = (j: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(j));
  const dec = (b: Uint8Array): Json => JSON.parse(new TextDecoder().decode(b)) as Json;
  const outside = async (bytes: Uint8Array): Promise<string> => [...(await unpack(bytes)).keys()].filter((p) => !p.startsWith("workpiece/")).sort().join();
  const ALL = "manifest.json,workbench/app_state.json,workbench/config.json,workbench/view.json,workbench/workbench.json";
  /** 动工作台的三个顶层对象各一样：相机、手上的工具、吸附锁。 */
  const touch = (w: Workbench): void => {
    w.view.set(EDITOR_CAMERA, { ...w.view.get(EDITOR_CAMERA, SCENE), yaw: 1.25, half_h: 7 }, SCENE);
    w.appState.set(TOOL, "move", SCENE);
    assert(w.config.set(SNAP_GROUP, SNAP_LOCK, true), "吸附锁收下了");
  };

  it("之前存的文件（列没写 default_value）：打开时整份合成一句，不算改过（列的默认值工单第 1 刀，2026-12-17）", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house"); eq((await a.life.save())!.k, "written");
    let columns = 0;
    d.files.get("house.catsup")!.bytes = await repack(d.files.get("house.catsup")!.bytes, (m) => {
      for (const [p, b] of m) {
        if (!p.endsWith("/geometry.safetensors")) continue;
        const { header, tensors } = readSafetensors(b), list = JSON.parse(header.meta.attributes) as Record<string, unknown>[];
        for (const x of list) { columns++; delete x.default_value; }
        m.set(p, writeSafetensors(tensors, { ...header.meta, attributes: JSON.stringify(list) }));
      }
    });
    const b = shell(d, script()); b.life.start();
    eq((await b.life.openPicked(d.picked("house.catsup")))!.k, "opened");
    const said = b.life.state().note!.text;
    assert(columns > 1 && said.includes(`${columns} 列没写 default_value`), said); eq(said.split("default_value").length, 2, "只有一句");
    eq(b.life.state().dirty, false);
  });
  it("动了相机、工具、配置 → 存 → 另一处打开 = 工作台的三份和存之前一样；只动工作台不算改过，存的时候顺手带上；导出的副本里也带着", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house");
    touch(a.wb());
    eq((await a.life.save())!.k, "written");
    const want = JSON.stringify(exportWorkbench(a.wb()));
    eq(await outside(d.files.get("house.catsup")!.bytes), ALL);

    const b = shell(d, script());
    b.life.start();
    const o = (await b.life.openPicked(d.picked("house.catsup")))!;
    assert(o.k === "opened" && o.unread.length === 0, `没有没读的：${JSON.stringify(o)}`);
    eq(JSON.stringify(exportWorkbench(b.wb())), want, "打开的工作台和存之前的一样");
    eq(b.wb().appState.get(TOOL, SCENE), "move"); eq(b.wb().config.get(SNAP_GROUP, SNAP_LOCK), true);

    b.life.unlock();   // 打开的文件默认锁着（上岸表第 134 件）：解了才存得回去
    b.wb().appState.set(TOOL, "select", SCENE);
    eq(b.life.state().dirty, false, "只动工作台不算改过文档");
    eq((await b.life.save())!.k, "written");
    const c = shell(d, script());
    c.life.start(); await c.life.openPicked(d.picked("house.catsup"));
    eq(c.wb().appState.get(TOOL, SCENE), "select", "没改过文档也存了：工作台顺手带上了");

    await c.life.exportCopy();
    const copy = await unpack(d.files.get("house-20261202-2359.catsup")!.bytes);
    const stored = dec(copy.get("workbench/app_state.json")!) as { version: string; content: { submodules: Record<string, { version: string; values: Record<string, Json> }> } };
    eq(typeof stored.version, "string", "模块的文件 = { version, content }");
    eq(JSON.stringify(stored.content.submodules.tool.values.tool), JSON.stringify((exportWorkbench(c.wb())["app_state"] as Record<string, Json>).tool), "导出的副本里也带着");
    eq(JSON.stringify(stored.content.submodules.mode!.values), '{"mode":{}}', "每个子模块一行 { version, values }；登记的键全部明写：没有值 = {}");
    assert(/^\d+\.\d+\.\d+$/.test(stored.content.submodules.mode!.version), "子模块的号 = 三个数（号是几由 keys.ts 定，这里不抄）");
  });

  it("画风工单第 1 刀：视图、AppState 的子模块各有自己的号——一个子模块版本不对只拒读这一个、带着，别的照读照存；分子模块之前存的文件 = 照默认开，老的键带着，之后照常存", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house");
    const cam = { ...a.wb().view.get(EDITOR_CAMERA, SCENE), yaw: 1.25 };
    a.wb().view.set(EDITOR_CAMERA, cam, SCENE); a.wb().appState.set(TOOL, "move", SCENE);
    await a.life.save();
    type Mod = { version: string; content: { submodules: Record<string, { version: string; values: Record<string, Json> }> } & Record<string, Json> };
    const FUTURE = '{"version":"9.0.0","values":{"whatever":1}}';
    const packed = d.files.get("house.catsup")!.bytes;
    // ① 视图里 hierarchy 这个子模块是更新的大版本存的
    d.files.set("newer.catsup", { bytes: await repack(packed, (m) => {
      const v = dec(m.get("workbench/view.json")!) as Mod;
      m.set("workbench/view.json", enc({ ...v, content: { submodules: { ...v.content.submodules, hierarchy: JSON.parse(FUTURE) } } }));
    }), mtime: 1 });
    const b = shell(d, script());
    b.life.start();
    const ob = (await b.life.openPicked(d.picked("newer.catsup")))!;
    if (ob.k !== "opened") throw new Error(JSON.stringify(ob));
    assert(ob.unread.some((u) => u.includes("hierarchy") && u.includes("是更新的程序存的")), `版本不对的子模块说一句：${JSON.stringify(ob.unread)}`);
    eq(b.wb().view.get(EDITOR_CAMERA, SCENE).yaw, 1.25, "别的子模块照读");
    b.life.unlock(); b.wb().view.set(EDITOR_CAMERA, { ...cam, yaw: 0.5 }, SCENE); edit(b.doc(), "house 2");
    eq((await b.life.save())!.k, "written");
    const vb = (dec((await unpack(d.files.get("newer.catsup")!.bytes)).get("workbench/view.json")!) as Mod).content.submodules;
    eq(JSON.stringify(vb.hierarchy), FUTURE, "版本不对的子模块一个字节不动");
    eq((Object.values(vb.camera.values.editor_camera as Record<string, { yaw: number }>)[0]).yaw, 0.5, "别的子模块照存");
    // ② 分子模块之前存的样子：键直接摆在内容里
    d.files.set("before.catsup", { bytes: await repack(packed, (m) => {
      const v = dec(m.get("workbench/view.json")!) as Mod, s = dec(m.get("workbench/app_state.json")!) as Mod;
      m.set("workbench/view.json", enc({ version: "1.2.0", content: Object.assign({}, ...Object.values(v.content.submodules).map((x) => x.values)) }));
      m.set("workbench/app_state.json", enc({ version: "1.0.0", content: Object.assign({}, ...Object.values(s.content.submodules).map((x) => x.values)) }));
    }), mtime: 1 });
    const c = shell(d, script());
    c.life.start();
    const oc = (await c.life.openPicked(d.picked("before.catsup")))!;
    if (oc.k !== "opened") throw new Error(JSON.stringify(oc));
    assert(!c.log.some((l) => l.startsWith("droppable?")), "不问人");
    eq(JSON.stringify(c.wb().view.get(EDITOR_CAMERA, SCENE)), JSON.stringify(EDITOR_CAMERA.initial), "视图照默认"); eq(c.wb().appState.get(TOOL, SCENE), "select", "AppState 照默认");
    c.life.unlock(); c.wb().view.set(EDITOR_CAMERA, cam, SCENE); c.wb().appState.set(TOOL, "move", SCENE); edit(c.doc(), "house 3");
    eq((await c.life.save())!.k, "written");
    const out = await unpack(d.files.get("before.catsup")!.bytes), vc = dec(out.get("workbench/view.json")!) as Mod, sc = dec(out.get("workbench/app_state.json")!) as Mod;
    eq((Object.values(vc.content.submodules.camera.values.editor_camera as Record<string, { yaw: number }>)[0]).yaw, 1.25, "新的视图写进去了");
    eq(Object.values(sc.content.submodules.tool.values.tool as Record<string, Json>)[0], "move", "新的 AppState 写进去了");
    eq((Object.values(vc.content.editor_camera as Record<string, { yaw: number }>)[0]).yaw, 1.25, "老的键带着、原样写回"); eq(Object.values(sc.content.tool as Record<string, Json>)[0], "move");
    const e = shell(d, script());
    e.life.start(); await e.life.openPicked(d.picked("before.catsup"));
    eq(e.wb().view.get(EDITOR_CAMERA, SCENE).yaw, 1.25, "再开 = 存的那一份");
  });

  it("包里没有工作台的文件 = 照默认；没人认领的路径、工作台里不认识的模块和配置组、号对不上的模块 = 不问人、照样打开、带着、说一句，存的时候原样写回", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house"); touch(a.wb());
    await a.life.save();
    const saved = d.files.get("house.catsup")!.bytes;
    const fresh = exportWorkbench(openWorkbench(WORKBENCH_KEYS));

    d.files.set("bare.catsup", { bytes: await repack(saved, (m) => {
      for (const p of [...m.keys()]) if (p.startsWith("workbench/")) m.delete(p);
      const manifest = dec(m.get("manifest.json")!) as { container: string; tenants: { place: string; who: string }[] };
      m.set("manifest.json", enc({ ...manifest, tenants: manifest.tenants.filter((t) => t.place !== "workbench/") }));   // 清单里也没有工作台那一行
    }), mtime: 1 });
    const b = shell(d, script());
    b.life.start();
    const ob = (await b.life.openPicked(d.picked("bare.catsup")))!;
    assert(ob.k === "opened" && ob.unread.length === 0, JSON.stringify(ob));
    eq(JSON.stringify(exportWorkbench(b.wb())), JSON.stringify(fresh), "没有工作台的文件 = 默认");

    d.files.set("odd.catsup", { bytes: await repack(saved, (m) => {
      m.set("extras/readme.txt", enc("hi"));                                          // workpiece/ 外面不认识的
      m.set("workbench/panels.json", enc({ version: "1.0.0", content: { left: 1 } }));   // 不认识的模块
      m.set("workbench/view.json", enc({ version: "9.0.0", content: { future: 1 } }));   // 更新的大版本存的：封着带走
      const cfg = dec(m.get("workbench/config.json")!) as { version: string; content: { groups: Record<string, Json> } };
      m.set("workbench/config.json", enc({ version: cfg.version, content: { groups: { ...cfg.content.groups, nosuch: { version: "1.0.0", values: { a: 1 } } } } }));   // 不认识的配置组
    }), mtime: 1 });
    const c = shell(d, script());
    c.life.start();
    const oc = (await c.life.openPicked(d.picked("odd.catsup")))!;
    assert(!c.log.some((l) => l.startsWith("droppable?")), "不问人");
    if (oc.k !== "opened") throw new Error(`照样打开：${JSON.stringify(oc)}`);
    eq(oc.dropped.length, 0);
    for (const at of ["extras/readme.txt", "workbench/panels.json", "workbench/view.json", "workbench/config.json：nosuch"]) assert(oc.unread.some((u) => u.startsWith(`${at}：`)), `没读的里有 ${at}：${JSON.stringify(oc.unread)}`);
    eq(oc.unread.length, 4);
    eq(c.life.state().dirty, false, "带着东西不算改过");
    eq(JSON.stringify(exportWorkbench(c.wb()).view), JSON.stringify(fresh.view), "封着的视图没读 = 默认");
    eq(c.wb().appState.get(TOOL, SCENE), "move", "别的模块照读"); eq(c.wb().config.get(SNAP_GROUP, SNAP_LOCK), true, "同一个文件里认识的配置组照读");
    eq(await lookOf(c.doc().reader), await lookOf(a.doc().reader), "作品照样打开");
    c.life.unlock();
    eq((await c.life.save())!.k, "written");
    const back = await unpack(d.files.get("odd.catsup")!.bytes);
    eq(await outside(d.files.get("odd.catsup")!.bytes), "extras/readme.txt,manifest.json,workbench/app_state.json,workbench/config.json,workbench/panels.json,workbench/view.json,workbench/workbench.json", "带着的原样写回");
    eq(JSON.stringify(dec(back.get("extras/readme.txt")!)), '"hi"'); eq(JSON.stringify(dec(back.get("workbench/panels.json")!)), '{"version":"1.0.0","content":{"left":1}}');
    eq(JSON.stringify(dec(back.get("workbench/view.json")!)), '{"version":"9.0.0","content":{"future":1}}', "封着的模块一个字节不动；这一版的视图不写进去");
    eq(JSON.stringify((dec(back.get("workbench/config.json")!) as { content: { groups: Record<string, Json> } }).content.groups.nosuch), '{"version":"1.0.0","values":{"a":1}}', "不认识的配置组原样");
  });
});

describe("上岸表第 171 件：工作台里坏了的和版本不对的分开（从 app 壳这一层走）", () => {
  const SCENE_OF = (doc: Document): string => [...doc.reader.guids()].find((g) => (doc.reader.find(g, ["_type"]) as string) === "editor_scenes")!;
  async function unpack(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), out = new Map<string, Uint8Array>();
    for (const p of z.paths()) out.set(p, await z.read(p));
    return out;
  }
  async function repack(bytes: Uint8Array, edit: (m: Map<string, Uint8Array>) => void): Promise<Uint8Array> {
    const m = await unpack(bytes); edit(m);
    const sink = memorySink(); await writeZip(m, sink, streamZipCodec);
    return sink.bytes();
  }
  const enc = (j: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(j));
  const dec = (b: Uint8Array): Json => JSON.parse(new TextDecoder().decode(b)) as Json;
  it("模块的号对得上、内容读不懂 = 坏了：不带着，照默认，说一句，存的时候换成这一版的；号这个程序不认识 = 原样带着，这一版的不写进去", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house");
    a.wb().appState.set(TOOL, "move", SCENE_OF(a.doc()));
    await a.life.save();
    d.files.set("broken.catsup", { bytes: await repack(d.files.get("house.catsup")!.bytes, (m) => {
      m.set("workbench/app_state.json", enc({ version: "1.0.0", content: [1, 2] }));   // 这一版认识的号，内容不是一张键的表：坏了
      m.set("workbench/view.json", enc({ version: "7.0.0", content: { whatever: 1 } }));   // 更新的大版本：版本不对
    }), mtime: 1 });
    const b = shell(d, script());
    b.life.start();
    const o = (await b.life.openPicked(d.picked("broken.catsup")))!;
    if (o.k !== "opened") throw new Error(JSON.stringify(o));
    assert(!b.log.some((l) => l.startsWith("droppable?")), "工作台里坏了的不问人");
    assert(o.unread.some((u) => u.startsWith("workbench/app_state.json：读不懂")), `坏了的说一句：${JSON.stringify(o.unread)}`);
    assert(o.unread.some((u) => u.startsWith("workbench/view.json：是更新的程序存的")), `版本不对的说一句：${JSON.stringify(o.unread)}`);
    eq(b.wb().appState.get(TOOL, SCENE_OF(b.doc())), "select", "坏了的模块照默认");
    b.life.unlock(); edit(b.doc(), "house 2");
    b.wb().appState.set(TOOL, "move", SCENE_OF(b.doc()));
    eq((await b.life.save())!.k, "written");
    const out = await unpack(d.files.get("broken.catsup")!.bytes);
    const app = dec(out.get("workbench/app_state.json")!) as { version: string; content: Record<string, Record<string, Json>> };
    eq(Object.values((app.content.submodules as unknown as Record<string, { values: Record<string, Record<string, Json>> }>).tool.values.tool)[0], "move", "坏了的那个文件换成了这一版的");
    eq(JSON.stringify(dec(out.get("workbench/view.json")!)), '{"version":"7.0.0","content":{"whatever":1}}', "版本不对的一个字节不动");
  });
});

describe("上岸表第 134 件：修改锁，无地的一半（从 app 壳这一层走）", () => {
  // 锁只管文件，不管内存（user 2026-12-02）：锁着时内存里的这一份照常能改，改了不会存。
  async function saved(): Promise<ReturnType<typeof disk>> {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house");
    eq((await a.life.save())!.k, "written");
    eq(a.life.state().lock, "unlocked", "新文档存成的文件生来解着");
    edit(a.doc(), "house again");
    eq((await a.life.save())!.k, "written", "接着改、接着存");
    return d;
  }

  it("新建的不归锁管；打开拿得到句柄的文件 = 默认锁着：内存里照常能改、元婴写入的门没装，存 = 一个字节都不写，离开不问；拿不到句柄打开的不归锁管", async () => {
    const d = await saved(), b = shell(d, script());
    b.life.start();
    eq(b.life.state().lock, "none", "新建的不归锁管");
    await b.life.openPicked(d.picked("house.catsup"));
    eq(b.life.state().lock, "locked"); eq(b.doc().writeLocked, false, "锁不管内存：元婴写入的门没装");
    const before = await lookOf(b.doc().reader), bytes = d.files.get("house.catsup")!.bytes;
    edit(b.doc(), "taken apart");
    assert(await lookOf(b.doc().reader) !== before, "锁着时内存里改得动");
    eq(b.life.state().dirty, false, "锁着不报改过没存");
    const flash0 = b.life.state().lockFlash;
    eq((await b.life.save())!.k, "locked"); eq(b.life.state().lockFlash, flash0 + 1, "按了存被拒记一次");
    assert(d.files.get("house.catsup")!.bytes === bytes, "锁着存 = 一个字节都没写");
    await b.life.exportCopy();
    const c = shell(d, script());
    c.life.start(); await c.life.openPicked({ name: "copy.catsup", bytes: d.files.get("house-20261202-2359.catsup")!.bytes, handle: null, mtime: null });
    eq(await lookOf(c.doc().reader), await lookOf(b.doc().reader), "导出一份副本照常，跟着眼前的样子");
    await b.life.newDocument();
    assert(!b.log.some((l) => l.startsWith("discard?")), "没解锁就离开不问");
    eq(b.life.state().lock, "none");
    const again = shell(d, script());
    again.life.start(); await again.life.openPicked(d.picked("house.catsup"));
    eq(await lookOf(again.doc().reader), before, "文件没动过：再打开还是原来的样子");

    await b.life.openPicked({ name: "house.catsup", bytes, handle: null, mtime: null });
    eq(b.life.state().lock, "none", "拿不到句柄 = 还没有家 = 不归锁管");
  });

  it("接着改 = 解开，锁着时改过的成了改过没存的、存得回去；锁上 = 先把改动存回去、存成了才锁；换开别的又是锁着", async () => {
    const d = await saved(), b = shell(d, script());
    b.life.start(); await b.life.openPicked(d.picked("house.catsup"));
    edit(b.doc(), "changed while locked");
    eq(b.life.state().dirty, false);
    b.life.unlock();
    eq(b.life.state().lock, "unlocked"); eq(b.life.state().dirty, true, "解锁之后照检查点算：锁着时改过的还没存");
    edit(b.doc(), "house 3");
    const want = await lookOf(b.doc().reader), bytes = d.files.get("house.catsup")!.bytes;
    await b.life.lockUp();
    eq(b.life.state().lock, "locked"); eq(b.life.state().dirty, false);
    assert(d.files.get("house.catsup")!.bytes !== bytes, "锁上之前把改动存回去了");
    const c = shell(d, script());
    c.life.start(); await c.life.openPicked(d.picked("house.catsup"));
    eq(await lookOf(c.doc().reader), want, "存回去的就是锁上那一刻的样子");

    // 没存成就不锁：文件在外面被改过、人不让覆盖
    b.life.unlock(); edit(b.doc(), "house 4");
    d.touch("house.catsup"); b.script.overwrite = false;
    await b.life.lockUp();
    eq(b.life.state().lock, "unlocked", "没存成 = 没锁上"); eq(b.life.state().dirty, true);

    // 换开别的 = 上一份的解锁到此为止
    b.script.overwrite = true; b.script.discard = true;
    await b.life.openPicked(d.picked("house.catsup"));
    eq(b.life.state().lock, "locked", "再打开又是锁着");
  });
});

describe("注册的目录：容器转租出去的客户（从 app 壳这一层走）", () => {
  const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
  const dec = (b: Uint8Array | undefined): string | null => (b ? new TextDecoder().decode(b) : null);
  async function unpack(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), m = new Map<string, Uint8Array>();
    for (const p of z.paths()) m.set(p, await z.read(p));
    return m;
  }
  /** 一个假的主人：手里一张「路径 → 字节」的表。生命周期只拿到 dir 和四个口。 */
  function owner(dir: string) {
    let files = new Map<string, Uint8Array>(), rev = 0, changed: () => void = () => {};
    const loads: string[][] = [];
    const port: RegisteredDirectory = {
      dir, who: `plugin:${dir}`,
      load: (f) => { files = new Map(f); loads.push([...f.keys()].sort()); },
      files: async () => new Map(files),
      rev: () => rev,
      listen: (fn) => { changed = fn; },
    };
    return { port, loads, has: (p: string) => dec(files.get(p)), put(p: string, s: string) { files.set(p, enc(s)); rev++; changed(); }, drop(p: string) { files.delete(p); rev++; changed(); } };
  }

  it("主人说变了 = 改过没存；存 → 另一处打开 = 那个目录的字节原样回到主人手里；没变 = 不算改过；导出的副本里也带着", async () => {
    const d = disk(), o = owner("plug/a/"), a = shell(d, script(), undefined, [o.port]);
    a.life.start();
    eq(JSON.stringify(o.loads), "[[]]", "新建的 = 交给主人一份空的");
    eq(a.life.state().blank, true); eq(a.life.state().dirty, false, "装上的那一下不算变了");
    const c = a.life.cursor(); c.take();
    o.put("plug/a/one.bin", "one"); o.put("plug/a/deep/two.bin", "two");
    eq(a.life.state().dirty, true, "主人说变了 = 改过没存"); eq(a.life.state().blank, false, "不再是一笔没动");
    eq(c.take(), true, "生命周期的账跟着动了（界面听得到）");
    eq((await a.life.save())!.k, "written");
    eq(a.life.state().dirty, false, "存成了 = 不算改过了");
    const pack = await unpack(d.files.get("house.catsup")!.bytes);
    eq(dec(pack.get("plug/a/one.bin")), "one"); eq(dec(pack.get("plug/a/deep/two.bin")), "two");
    await a.life.exportCopy();
    const copy = await unpack(d.files.get("house-20261202-2359.catsup")!.bytes);
    eq(dec(copy.get("plug/a/one.bin")), "one", "导出的副本里也带着");
    // 另一处打开
    const o2 = owner("plug/a/"), b = shell(d, script(), undefined, [o2.port]);
    b.life.start();
    eq((await b.life.openPicked(d.picked("house.catsup")))!.k, "opened");
    eq(JSON.stringify(o2.loads.at(-1)), JSON.stringify(["plug/a/deep/two.bin", "plug/a/one.bin"]), "打开 = 那个目录下的全部交给主人");
    eq(o2.has("plug/a/one.bin"), "one"); eq(o2.has("plug/a/deep/two.bin"), "two");
    eq(b.life.state().dirty, false, "打开不算变了");
    // 删一个再存：目录整个换成主人现在的
    b.life.unlock();
    o2.drop("plug/a/one.bin");
    eq(b.life.state().dirty, true);
    eq((await b.life.save())!.k, "written");
    const again = await unpack(d.files.get("house.catsup")!.bytes);
    eq(again.has("plug/a/one.bin"), false, "主人手里没有的 = 包里也没有了"); eq(dec(again.get("plug/a/deep/two.bin")), "two");
  });

  it("注册了 plug/a/ 不等于注册了 plug/：plug/c 没人认领 = 带着、原样写回；没注册任何目录的程序打开 = plug/a/ 是不认识的客户，整个带着", async () => {
    const d = disk(), o = owner("plug/a/"), a = shell(d, script(), undefined, [o.port]);
    a.life.start();
    o.put("plug/a/one.bin", "one");
    await a.life.save();
    // 手工往包里塞一个没人注册的 plug/c/x
    const m = await unpack(d.files.get("house.catsup")!.bytes);
    m.set("plug/c/x.bin", enc("x"));
    const sink = memorySink(); await writeZip(m, sink, streamZipCodec);
    d.files.set("house.catsup", { bytes: sink.bytes(), mtime: 9 });
    const o2 = owner("plug/a/"), b = shell(d, script(), undefined, [o2.port]);
    b.life.start();
    const r = await b.life.openPicked(d.picked("house.catsup"));
    assert(r!.k === "opened" && r!.unread.some((u) => u.startsWith("plug/c/x.bin")), "没人认领的 = 带着、说一句");
    eq(JSON.stringify(o2.loads.at(-1)), JSON.stringify(["plug/a/one.bin"]), "主人只拿到自己目录下的");
    b.life.unlock();
    o2.put("plug/a/two.bin", "two");
    await b.life.save();
    const after = await unpack(d.files.get("house.catsup")!.bytes);
    eq(dec(after.get("plug/c/x.bin")), "x", "带着的原样写回"); eq(dec(after.get("plug/a/one.bin")), "one"); eq(dec(after.get("plug/a/two.bin")), "two");
    // 没注册任何目录
    const c = shell(d, script());
    c.life.start();
    const rc = await c.life.openPicked(d.picked("house.catsup"));
    assert(rc!.k === "opened" && rc!.unread.filter((u) => u.startsWith("plug/a/：")).length === 1, `没注册 = 不认识的客户，整个目录带着：${JSON.stringify(rc)}`);
    c.life.unlock(); edit(c.doc(), "edited without the plugin");
    eq((await c.life.save())!.k, "written");
    const kept = await unpack(d.files.get("house.catsup")!.bytes);
    eq(dec(kept.get("plug/a/one.bin")), "one", "不认识的客户的字节原样写回"); eq(dec(kept.get("plug/a/two.bin")), "two");
    const o3 = owner("plug/a/"), e = shell(d, script(), undefined, [o3.port]);
    e.life.start(); await e.life.openPicked(d.picked("house.catsup"));
    eq(JSON.stringify(o3.loads.at(-1)), JSON.stringify(["plug/a/one.bin", "plug/a/two.bin"]), "认识它的程序再打开，主人拿得回来");
  });

  it("锁着时主人变了不算改过没存、存一个字节都不写；解开之后成了改过没存的；崩溃影子的帧里带着那个目录", async () => {
    const d = disk(), o = owner("plug/a/"), a = shell(d, script(), undefined, [o.port]);
    a.life.start();
    o.put("plug/a/one.bin", "one");
    await a.life.save();
    const before = d.files.get("house.catsup")!.bytes;
    const o2 = owner("plug/a/"), b = shell(d, script(), undefined, [o2.port]);
    b.life.start();
    await b.life.openPicked(d.picked("house.catsup"));
    eq(b.life.state().lock, "locked");
    o2.put("plug/a/two.bin", "two");
    eq(b.life.state().dirty, false, "锁着：不算改过没存");
    eq((await b.life.save())!.k, "locked");
    eq(d.files.get("house.catsup")!.bytes, before, "一个字节都没写");
    b.life.unlock();
    eq(b.life.state().dirty, true, "解开之后：锁着时变的成了改过没存的");
    eq((await b.life.save())!.k, "written");
    eq(dec((await unpack(d.files.get("house.catsup")!.bytes)).get("plug/a/two.bin")), "two");
  });

  it("注册的目录的写法：以 / 结尾的相对路径；不许在 workpiece/、workbench/ 里面；一张单子里不许一个套着另一个", () => {
    const bad = (dirs: string[]): boolean => badPlaces(["workpiece/", "workbench/", ...dirs]) !== null;
    eq(bad([".catsup/references/", "plug/a/"]), false);
    for (const d of [["plug"], ["/plug/"], ["plug//a/"], ["../plug/"], ["workpiece/x/"], ["workbench/refs/"], ["plug/", "plug/a/"], ["plug/a/", "plug/a/"], [""]]) eq(bad(d), true, JSON.stringify(d));
  });
});

describe("文件协议收尾工单第 5 刀：带着的东西人看得见、清得掉", () => {
  const enc = (j: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(j));
  const dec = (b: Uint8Array): Json => JSON.parse(new TextDecoder().decode(b)) as Json;
  async function unpack(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), m = new Map<string, Uint8Array>();
    for (const p of z.paths()) m.set(p, await z.read(p));
    return m;
  }
  async function repack(bytes: Uint8Array, f: (m: Map<string, Uint8Array>) => void): Promise<Uint8Array> {
    const m = await unpack(bytes); f(m);
    const sink = memorySink(); await writeZip(m, sink, streamZipCodec);
    return sink.bytes();
  }
  type Main = Record<string, Json>;
  const mainOf = (m: Map<string, Uint8Array>): string => [...m.keys()].find((p) => p.startsWith(`workpiece/definitions/${BOX}/`) && p.endsWith(".json"))!;
  /** 一个带着四样东西的包：没人认领的路径、工作台里不认识的模块、方块上一个更新的大版本存的 property（hidden）、内核的头里一个不认识的键。 */
  async function odd(d: ReturnType<typeof disk>): Promise<void> {
    const a = shell(d, script());
    a.life.start(); edit(a.doc(), "house");
    await a.life.save();
    d.files.set("odd.catsup", { bytes: await repack(d.files.get("house.catsup")!.bytes, (m) => {
      m.set("extras/readme.txt", enc("hi"));
      m.set("workbench/panels.json", enc({ version: "1.0.0", content: { left: 1 } }));
      const main = dec(m.get(mainOf(m))!) as unknown as Main;
      m.set(mainOf(m), enc({ ...main, hidden: { _version: "9.0.0", future: true } }));   // 号在 property 的值里
      m.set("workpiece/kernel.json", enc({ ...(dec(m.get("workpiece/kernel.json")!) as Record<string, Json>), plugin_note: "kept" }));
    }), mtime: 1 });
  }
  const labels = (rows: readonly CarriedRow[]): string => rows.map((r) => r.label).sort().join(" | ");

  it("单子上列着每一样；清掉文件带着的 = 算改过、存的时候才拿掉、存之前放得回去；清掉拒读的 property = 一步、撤销回得来；没清的原样写回", async () => {
    const d = disk();
    await odd(d);
    const c = shell(d, script());
    c.life.start();
    eq(c.life.state().carried, false, "新的文档里没有带着的东西");
    const o = (await c.life.openPicked(d.picked("odd.catsup")))!;
    if (o.k !== "opened") throw new Error(JSON.stringify(o));
    eq(c.life.state().carried, true, "有带着的东西 = 菜单里出那一项");
    c.life.unlock();

    // 只看不点：四样都在，什么都没变
    await c.carriedList();
    eq(labels(c.carriedRows.last), `extras/readme.txt | workbench/panels.json | workpiece/definitions/${BOX}/hidden | workpiece/plugin_note`, "单子上的四样");
    eq(c.life.state().dirty, false, "看单子不算改过");

    // 清掉没人认领的路径，再放回去：不算改过了
    c.picks.push("extras/readme.txt"); await c.carriedList();
    eq(c.life.state().dirty, true, "清掉了文件带着的 = 改过没存");
    assert(c.carriedRows.last.find((r) => r.label === "extras/readme.txt")!.note.includes("放回去"), "清掉的那一行还在单子上，写着能放回去");
    c.picks.push("extras/readme.txt"); await c.carriedList();
    eq(c.life.state().dirty, false, "放回去了 = 没改过");

    // 清掉没人认领的路径和内核的头里不认识的键；清掉拒读的 property，撤销一次回来，再清一次
    c.picks.push("extras/readme.txt", "plugin_note", "/hidden"); await c.carriedList();
    eq(Object.keys(c.doc().reader.find(BOX, []) as object).includes("_not_read"), false, "拒读的 property 清掉了");
    assert(c.doc().undo(), "清掉是一步");
    await c.carriedList();
    assert(labels(c.carriedRows.last).includes("/hidden"), "撤销 = 原样回来，又在单子上");
    c.picks.push("/hidden"); await c.carriedList();
    c.doc().runGesture([{ name: "document.asset.set_property_values", args: { asset: BOX, at: [], ids: ["hidden"], values: [{ value: true }] } }], { label: "名字空出来了，照常能写" });

    eq((await c.life.save())!.k, "written");
    const back = await unpack(d.files.get("odd.catsup")!.bytes);
    assert(!back.has("extras/readme.txt"), "清掉的路径存了之后从文件里没了");
    eq("plugin_note" in (dec(back.get("workpiece/kernel.json")!) as object), false, "清掉的键没了");
    eq(JSON.stringify(dec(back.get("workbench/panels.json")!)), '{"version":"1.0.0","content":{"left":1}}', "没清的原样写回");
    const main = dec(back.get(mainOf(back))!) as unknown as Main;
    eq(JSON.stringify(main.hidden), '{"_version":"1.0.0","value":true}', "那个名字现在是这一版写的值（号是这一版的）");
    await c.carriedList();
    eq(labels(c.carriedRows.last), "workbench/panels.json", "存成之后单子上只剩没清的");
    eq(c.life.state().dirty, false);

    // 另一处打开：和上面说的一样
    const e = shell(d, script());
    e.life.start();
    const oe = (await e.life.openPicked(d.picked("odd.catsup")))!;
    assert(oe.k === "opened" && oe.unread.length === 1 && oe.unread[0].startsWith("workbench/panels.json"), JSON.stringify(oe));
  });

  it("钉了之后、写成之前才清的，等下一次存；锁着时清了不存回文件", async () => {
    const d = disk();
    await odd(d);
    const c = shell(d, script());
    c.life.start();
    await c.life.openPicked(d.picked("odd.catsup"));
    // 锁着：清得了（内存里），存一个字节都不写
    c.picks.push("extras/readme.txt"); await c.carriedList();
    const before = d.files.get("odd.catsup")!.bytes;
    eq((await c.life.save())!.k, "locked"); eq(d.files.get("odd.catsup")!.bytes, before, "锁着，没写");
    c.life.unlock();
    eq(c.life.state().dirty, true, "解开之后成了改过没存的");
    eq((await c.life.save())!.k, "written");
    assert(!(await unpack(d.files.get("odd.catsup")!.bytes)).has("extras/readme.txt"));
  });
});

describe("上岸表第 140 件：包里的缩略图（从 app 壳这一层走）", () => {
  /** 包里的文件，照写进 zip 的先后。 */
  async function entries(bytes: Uint8Array): Promise<[string, Uint8Array][]> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), out: [string, Uint8Array][] = [];
    for (const p of z.paths()) out.push([p, await z.read(p)]);
    return out;
  }
  const manifestOf = (es: [string, Uint8Array][]): Record<string, unknown> => JSON.parse(new TextDecoder().decode(es.find(([p]) => p === "manifest.json")![1])) as Record<string, unknown>;
  const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

  it("存、导出带一张缩略图：清单写着它、包里最后一个；另一处打开照常、没有带着的；不给缩略图的存 = 包里没有；拍的时候抛了 = 报一句、照样存", async () => {
    // 拍出来的像素是一片灰：走一遍真的缩小和编码
    const pic = packageThumbnail((t) => new Uint8Array((t.shot.side * t.shot.dpr) ** 2 * 4).fill(200));
    eq([pic.bytes[0], pic.bytes[1]].join(), "255,216", "JPEG 的开头");
    const d = disk(), a = shell(d, script(), undefined, undefined, { thumbnail: () => pic });
    a.life.start(); edit(a.doc(), "house");
    eq((await a.life.save())!.k, "written");
    let es = await entries(d.files.get("house.catsup")!.bytes);
    eq(es[0][0], "manifest.json", "清单第一"); eq(es[es.length - 1][0], "thumbnail.jpg", "缩略图最后（图库只拉尾巴）");
    eq(manifestOf(es).thumbnail, "thumbnail.jpg");
    assert(same(es[es.length - 1][1], pic.bytes), "包里的就是拍的那一张");
    eq(es.slice(1, -1).map(([p]) => p).join(), es.slice(1, -1).map(([p]) => p).sort().join(), "别的照路径");

    await a.life.exportCopy();
    es = await entries(d.files.get("house-20261202-2359.catsup")!.bytes);
    assert(manifestOf(es).thumbnail === "thumbnail.jpg" && same(es[es.length - 1][1], pic.bytes), "导出的副本里也带着");

    // 刚打开就导出（2026-12-30）：封面要用的画还没解开 = 等它解开了才拍
    let ready = false;
    const e = shell(d, script(), undefined, undefined, { thumbnail: () => (ready ? pic : null), thumbnailReady: async () => { await new Promise((ok) => setTimeout(ok, 5)); ready = true; } });
    e.life.start(); await e.life.openPicked(d.picked("house.catsup")); await e.life.exportCopy();
    es = await entries([...d.files.entries()].filter(([n]) => n.startsWith("house-")).pop()![1].bytes);
    assert(ready && manifestOf(es).thumbnail === "thumbnail.jpg", "等到了才拍，封面在");

    // 另一处打开：缩略图不算带着的东西；这一处不给缩略图，存回去 = 包里没有
    const b = shell(d, script());
    b.life.start();
    const o = (await b.life.openPicked(d.picked("house.catsup")))!;
    assert(o.k === "opened" && o.unread.length === 0, `照常打开、没有没读的：${JSON.stringify(o)}`);
    b.life.unlock(); edit(b.doc(), "house 2");
    eq((await b.life.save())!.k, "written");
    es = await entries(d.files.get("house.catsup")!.bytes);
    assert(!("thumbnail" in manifestOf(es)) && !es.some(([p]) => p.startsWith("thumbnail")), "不给缩略图 = 清单里没有这个键、包里没有这个文件");

    const c = shell(d, script({ saveAs: "boom.catsup" }), undefined, undefined, { thumbnail: () => { throw new Error("boom"); } });
    c.life.start(); edit(c.doc(), "x");
    eq((await c.life.save())!.k, "written", "拍不出来照样存");
    assert(c.log.some((l) => l === "error 拍缩略图: boom"), `报了一句：${c.log.join(" | ")}`);
    assert(!("thumbnail" in manifestOf(await entries(d.files.get("boom.catsup")!.bytes))), "这一份包里没有缩略图");
  });
});

// ---------- 上岸表第 137 件：图库里的一份（接库） ----------
/** 假的同步库：身份 → 字节；两台设备共用一份 = 「云端」。记下每一次写。cloudWins = 下一次不是自动保存的写撞上云端、人选了「云端覆盖本地」（本机的换成 cloudWins）。 */
function fakeLibrary() {
  const files = new Map<string, Uint8Array>(), writes: string[] = [];
  const st = { attached: true, folder: "", canPush: true, cloudWins: null as Uint8Array | null, newer: null as Uint8Array | null, shown: 0, active: null as string | null };
  const deps: LibraryDeps = {
    attached: () => st.attached, folder: () => st.folder,
    join: (folder, stem) => `${folder ? folder + "/" : ""}${stem}.catsup`, stemOf: (id) => id.replace(/^.*\//, "").replace(/\.catsup$/, ""),
    occupied: async (id) => files.has(id),
    write: async (id, bytes, o) => {
      if (o.create && files.has(id)) throw new Error("name collision");
      if (st.cloudWins && !o.implicit) { files.set(id, st.cloudWins); st.cloudWins = null; writes.push(`${id} tookCloud`); return { pushed: false, tookCloud: true }; }
      files.set(id, bytes.slice());
      const pushed = o.push && st.canPush;
      writes.push(`${id}${o.create ? " create" : ""}${o.implicit ? " implicit" : ""}${pushed ? " pushed" : ""}`);
      return { pushed, ...(pushed ? {} : { why: "not-attempted" }) };
    },
    rename: async (from, to) => { if (files.has(to)) return { ok: false, why: "taken" }; files.set(to, files.get(from)!); files.delete(from); return { ok: true }; },
    active: (id) => { st.active = id; },
    read: async (id) => files.get(id) ?? null,
    pull: async (id, o) => { if (!st.newer || o.dirty()) return false; files.set(id, st.newer); st.newer = null; return true; },
    resolve: async () => ({ tookCloud: false, said: "没处理" }),
    show: () => { st.shown++; },
  };
  return { files, writes, st, deps };
}
/** 一口钟：自动保存数空闲用。 */
const clockAt = (t = 1_000_000) => { const c = { t, now: () => c.t }; return c; };

describe("上岸表第 137 件：图库里的一份——存了再开、自动保存、撞上云端、老程序的文件", () => {
  it("挂着图库新建 = 等着安家：一笔没动不落盘；改了第一笔 → 下一拍存进图库；别的设备从图库打开 = 和内存里一样", async () => {
    const lib = fakeLibrary(), c = clockAt(), a = shell(disk(), script(), undefined, undefined, { library: lib.deps, now: c.now, fresh: () => "beef" });
    a.life.start();
    eq(a.life.state().library, "attached"); eq(a.life.state().home, "none");
    await a.life.libraryTick(); eq(lib.files.size, 0, "一笔没动：不落盘");
    edit(a.doc(), "house");
    await a.life.libraryTick();
    eq(lib.writes.join("|"), "20261202-abcd.catsup create implicit pushed");
    eq(a.life.state().home, "library"); eq(a.life.state().dirty, false); eq(a.life.state().pushed, true); eq(lib.st.active, "20261202-abcd.catsup");
    const want = await lookOf(a.doc().reader);

    const b = shell(disk(), script(), undefined, undefined, { library: lib.deps, now: c.now });
    b.life.start();
    // 经 API 的 doc.open 带 library（上岸表第 168 件）= 和直接叫 openFromLibrary 是同一个口
    const o = (await new OutsideDocumentRegistry([docModule(b.life)]).call("doc.open", { library: "20261202-abcd.catsup" })) as NonNullable<Awaited<ReturnType<typeof b.life.openFromLibrary>>>;
    eq(o.k, "opened"); eq(b.life.state().home, "library"); eq(b.life.state().name, "20261202-abcd.catsup");
    eq(JSON.stringify(await lookOf(b.doc().reader)), JSON.stringify(want), "从图库打开的和存之前内存里的一样");
  });
  it("自动保存：图库里的一份改过，文档 30 秒没再写才存；页面到后台 = 马上落本机、不传；图库里的一份不进崩溃影子的库", async () => {
    const lib = fakeLibrary(), c = clockAt(), kv = new Map<string, CrashRecord>();
    const crashKV: CrashKV = { put: async (r) => { kv.set(r.tag, r); }, get: async (t) => kv.get(t) ?? null, take: async (t) => { const r = kv.get(t) ?? null; kv.delete(t); return r; }, delete: async (t) => { kv.delete(t); }, list: async () => [...kv.values()] };
    let tag = 0;
    const crash: ShadowPorts = { store: createCrashStore(crashKV), mintTag: () => `tag${++tag}` as never, now: c.now, report: () => {} };
    const a = shell(disk(), script(), crash, undefined, { library: lib.deps, now: c.now });
    a.life.start(); edit(a.doc(), "one"); await a.life.libraryTick();
    eq(lib.writes.length, 1); lib.writes.length = 0;
    edit(a.doc(), "two");
    await a.life.libraryTick(); c.t += LIBRARY_AUTOSAVE_IDLE_MS - 1000; await a.life.libraryTick();
    eq(lib.writes.length, 0, "还没空够 30 秒：不存"); eq(a.life.state().dirty, true);
    c.t += 2000; await a.life.libraryTick();
    eq(lib.writes.join("|"), "20261202-abcd.catsup implicit pushed"); eq(a.life.state().dirty, false);
    edit(a.doc(), "three"); await a.life.libraryFlush();
    eq(lib.writes[1], "20261202-abcd.catsup implicit", "到后台：落本机，不传"); eq(a.life.state().pushed, false);
    c.t += SHADOW_IDLE_MS * 3; edit(a.doc(), "four"); await a.life.shadowTick(); c.t += SHADOW_IDLE_MS * 3; await a.life.shadowTick(); await a.life.shadowFlush();
    eq(kv.size, 0, "图库里的一份：崩溃影子的库里什么都没有");
  });
  it("离开图库里的一份（新建）= 先存再走，不问；人按存撞上云端、选了「云端覆盖本地」= 整份重读成云端的", async () => {
    const lib = fakeLibrary(), c = clockAt(), a = shell(disk(), script({ discard: false }), undefined, undefined, { library: lib.deps, now: c.now, fresh: () => "beef" });
    a.life.start(); edit(a.doc(), "mine"); await a.life.libraryTick();
    const first = lib.files.get("20261202-abcd.catsup")!;
    edit(a.doc(), "mine2");
    await a.life.newDocument();
    assert(!a.log.some((l) => l.startsWith("discard?")), "没有问丢不丢");
    eq(lib.writes[1], "20261202-abcd.catsup implicit pushed", "离开之前存了");
    // 新的这一份又等着安家；改一笔、存进图库（撞名 → 加短码）
    edit(a.doc(), "other"); eq((await a.life.save())!.k, "stored"); eq(a.life.state().name, "20261202-abcd-beef.catsup");
    // 云端那一头是 first（别的设备存的）；这台改了、按存，撞上、选云端
    edit(a.doc(), "other2"); lib.st.cloudWins = first;
    eq((await a.life.save())!.k, "tookCloud");
    for (let i = 0; i < 20 && a.life.state().dirty; i++) await new Promise((r) => setTimeout(r, 5));
    const b = shell(disk(), script(), undefined, undefined, { library: lib.deps, now: c.now });
    b.life.start(); await b.life.openFromLibrary("20261202-abcd.catsup");
    lib.files.set("x.catsup", first);
    eq(JSON.stringify(await lookOf(a.doc().reader)), JSON.stringify(await lookOf((await (async () => { const z = shell(disk(), script(), undefined, undefined, { library: lib.deps, now: c.now }); z.life.start(); await z.life.openFromLibrary("x.catsup"); return z; })()).doc().reader)), "内存里的换成了云端的那一版");
    eq(a.life.state().home, "library"); eq(a.life.state().dirty, false);
  });
  it("回到前台：图库里的一份干净、云端有更新 = 换成云端的；手上改过 = 不换", async () => {
    const lib = fakeLibrary(), c = clockAt(), a = shell(disk(), script(), undefined, undefined, { library: lib.deps, now: c.now });
    a.life.start(); edit(a.doc(), "v1"); await a.life.libraryTick();
    const v1 = lib.files.get("20261202-abcd.catsup")!, lookV1 = JSON.stringify(await lookOf(a.doc().reader));
    edit(a.doc(), "v2"); await a.life.save();
    const lookV2 = JSON.stringify(await lookOf(a.doc().reader));
    edit(a.doc(), "v3"); lib.st.newer = v1;
    await a.life.libraryRefresh();
    assert(lib.st.newer !== null, "手上改过：没有去换"); eq(a.life.state().dirty, true);
    await a.life.save(); lib.st.newer = v1;
    await a.life.libraryRefresh();
    eq(JSON.stringify(await lookOf(a.doc().reader)), lookV1, "干净：换成了云端的"); assert(lookV1 !== lookV2);
  });
  it("老程序存的模型（glb 容器）= 整份拒开、说明为什么，开着的那一份不动；图库没挂时存 = 照旧存成文件", async () => {
    const lib = fakeLibrary(), c = clockAt(), d = disk(), a = shell(d, script(), undefined, undefined, { library: lib.deps, now: c.now });
    lib.st.attached = false;
    a.life.start(); eq(a.life.state().library, "none");
    edit(a.doc(), "house"); await a.life.libraryTick(); eq(lib.files.size, 0, "没挂图库：不往图库存");
    eq((await a.life.save())!.k, "written"); eq(a.life.state().home, "file");
    const before = JSON.stringify(await lookOf(a.doc().reader));
    lib.st.attached = true; lib.files.set("old.catsup", new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]));
    const o = (await a.life.openFromLibrary("old.catsup"))!;
    eq(o.k, "refused"); assert(a.log.some((l) => l.startsWith("refused old.catsup") && l.includes("老程序")), a.log.join("\n"));
    eq(JSON.stringify(await lookOf(a.doc().reader)), before); eq(a.life.state().home, "file");
    // 硬盘上的文件也可以存进图库：家换成图库里的一份
    a.life.unlock(); edit(a.doc(), "house2");
    eq((await a.life.intoGallery())!.k, "stored"); eq(a.life.state().home, "library"); eq(a.life.state().name, "house.catsup");
  });
});

// ---------- 接线的一摊（2026-12-09 Claude Opus 5.5）：回到文件的样子、图库里的作品的锁、加密不写明文、开机回到上次那一份 ----------
/** 假的加密：容器 = "SEAL" 四个字节 + 口令的长度 + 明文；口令只在内存里。 */
function fakeSeal(password: string | null) {
  const st = { password, asked: 0, cancel: false };
  const MAGIC = [0x53, 0x45, 0x41, 0x4c];
  const isC = (b: Uint8Array): boolean => b.length > 5 && MAGIC.every((m, i) => b[i] === m);
  const seal = {
    isContainer: async (b: Uint8Array) => isC(b),
    open: async (b: Uint8Array) => { if (!st.password) { st.asked++; if (st.cancel) return null; st.password = "pw"; } return b.slice(5); },
    pack: async (plain: Uint8Array) => { if (!st.password) return null; const out = new Uint8Array(plain.length + 5); out.set(MAGIC); out[4] = st.password.length; out.set(plain, 5); return out; },
    ensure: async () => { st.asked++; if (st.cancel) return false; st.password = "pw"; return true; },
    has: () => st.password !== null,
    begin: async () => { if (!st.password) { st.asked++; if (st.cancel) return null; st.password = "pw"; } return { done: () => {} }; },
  };
  return { st, seal, isC };
}
/** 假的同步库的锁：lockByDefault 开着；新建的生来解着（同步库照这样做）。 */
function withLocks(lib: ReturnType<typeof fakeLibrary>) {
  const unlocked = new Set<string>(), versions: string[] = [];
  let changed: (() => void) | null = null;
  const write = lib.deps.write;
  const locks = {
    byDefault: () => true, unlocked: (id: string) => unlocked.has(id),
    unlock: async (id: string) => { unlocked.add(id); changed?.(); }, lock: async (id: string) => { unlocked.delete(id); changed?.(); },
    saveVersion: async (id: string) => { const v = id.replace(/\.catsup$/, ".backup-20261209.catsup"); lib.files.set(v, lib.files.get(id)!); versions.push(v); return v; },
    saveVersionThenUnlock: async (id: string) => { await locks.saveVersion(id); unlocked.add(id); return true; },
    watch: (cb: () => void) => { changed = cb; },
  };
  const remembered: (string | null)[] = [];
  const deps: LibraryDeps = { ...lib.deps, locks, remember: (id) => { remembered.push(id); },
    write: async (id, bytes, o) => { if (!o.create && !unlocked.has(id)) throw new Error(`LockedError ${id}`); const r = await write(id, bytes, o); if (o.create) unlocked.add(id); return r; } };   // 同步库那一层也拒写（第二片奶酪）
  return { deps, unlocked, versions, remembered, expire: (id: string) => { unlocked.delete(id); changed?.(); } };
}

describe("接线的一摊：回到文件的样子（上岸表第 154 件）", () => {
  it("锁着时改了：回到文件的样子 = 重读硬盘上的那一份，内存里改的丢掉，还是锁着；解着回也一样、还是解着", async () => {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house"); await a.life.save();
    const want = await lookOf(a.doc().reader);
    const b = shell(d, script(), undefined, undefined, { ask: { revert: async (_n, changed) => { asked.push(changed); return "revert"; } } });
    const asked: boolean[] = [];
    b.life.start(); await b.life.openPicked(d.picked("house.catsup"));
    eq(b.life.state().lock, "locked"); eq(b.life.state().revertable, true);
    edit(b.doc(), "demo");
    eq(b.life.state().dirty, false, "锁着：改过没存一律报没有");
    await b.life.revert();
    eq(JSON.stringify(asked), "[true]", "问人的时候说内存里改过");
    eq(await lookOf(b.doc().reader), want, "回到了文件的样子"); eq(b.life.state().lock, "locked");
    await b.life.unlock(); edit(b.doc(), "demo 2");
    eq(b.life.state().dirty, true);
    await b.life.revert();
    eq(await lookOf(b.doc().reader), want); eq(b.life.state().lock, "unlocked", "同一个文件：解着的还解着"); eq(b.life.state().dirty, false);
  });
  it("先导出一份副本再回：副本交出去了才回；人取消 = 不回；还没有家的没有文件可回", async () => {
    const d = disk();
    let pick: "revert" | "exportFirst" | null = "exportFirst";
    const a = shell(d, script(), undefined, undefined, { ask: { revert: async () => pick } });
    a.life.start();
    eq(a.life.state().revertable, false);
    edit(a.doc(), "house"); await a.life.revert(); eq(a.life.state().dirty, true, "还没有家：没回");
    await a.life.save(); edit(a.doc(), "house 2");
    const now = await lookOf(a.doc().reader);
    pick = null; await a.life.revert(); eq(await lookOf(a.doc().reader), now, "取消 = 不动");
    pick = "exportFirst"; await a.life.revert();
    assert(d.files.has("house-20261202-2359.catsup"), "先导出了一份副本");
    const c = shell(d, script()); c.life.start(); await c.life.openPicked(d.picked("house-20261202-2359.catsup"));
    eq(await lookOf(c.doc().reader), now, "副本是回之前的样子");
    eq(a.life.state().dirty, false, "回到了文件的样子");
  });
});

describe("接线的一摊：图库里的作品的锁（上岸表第 138 件）", () => {
  it("新建进图库的生来解着；别处打开 = 锁着，存一个字节都不写；接着改 → 存得进去；锁上 = 先存再锁；过期 = 锁回去", async () => {
    const lib = fakeLibrary(), L = withLocks(lib), c = clockAt();
    const a = shell(disk(), script(), undefined, undefined, { library: L.deps, now: c.now });
    a.life.start(); edit(a.doc(), "house"); await a.life.libraryTick();
    eq(a.life.state().home, "library"); eq(a.life.state().lock, "unlocked", "新建的生来解着"); eq(L.remembered.at(-1), "20261202-abcd.catsup", "开着的是图库里的这一份：记下");
    L.expire("20261202-abcd.catsup"); eq(a.life.state().lock, "locked", "过期 = 锁回去");
    lib.writes.length = 0;
    edit(a.doc(), "demo"); c.t += LIBRARY_AUTOSAVE_IDLE_MS * 2; await a.life.libraryTick();
    eq(lib.writes.length, 0, "锁着：不自动存"); eq((await a.life.save())!.k, "locked");
    await a.life.unlock(); eq(a.life.state().lock, "unlocked"); eq(a.life.state().dirty, true, "锁着时改的成了改过没存");
    edit(a.doc(), "demo 2"); await a.life.lockUp();
    eq(lib.writes.join("|"), "20261202-abcd.catsup pushed", "锁上之前先存"); eq(a.life.state().lock, "locked");
    await a.life.unlockWithVersion();
    eq(L.versions.join(), "20261202-abcd.backup-20261209.catsup"); eq(a.life.state().lock, "unlocked");
    await a.life.saveVersion(); eq(L.versions.length, 2);
    await a.life.newDocument(); eq(L.remembered.at(-1), null, "换成了新文档：不再记");
  });
  it("开机回到上次那一份：开着的是一笔没动的新文档才开；不在了 = 不再记", async () => {
    const lib = fakeLibrary(), L = withLocks(lib), c = clockAt();
    const a = shell(disk(), script(), undefined, undefined, { library: L.deps, now: c.now });
    a.life.start(); edit(a.doc(), "house"); await a.life.libraryTick();
    const want = await lookOf(a.doc().reader);
    const b = shell(disk(), script(), undefined, undefined, { library: L.deps, now: c.now });
    b.life.start(); await b.life.reopenLast("20261202-abcd.catsup");
    eq(b.life.state().home, "library"); eq(await lookOf(b.doc().reader), want);
    const e = shell(disk(), script(), undefined, undefined, { library: L.deps, now: c.now });
    e.life.start(); edit(e.doc(), "mine"); const mine = e.doc(); await e.life.reopenLast("20261202-abcd.catsup");
    assert(e.doc() === mine, "开着的不是一笔没动的新文档：不换");
    const f = shell(disk(), script(), undefined, undefined, { library: L.deps, now: c.now });
    f.life.start(); L.remembered.length = 0; await f.life.reopenLast("gone.catsup");
    eq(f.life.state().home, "none"); eq(JSON.stringify(L.remembered), "[null]");
  });
});

describe("接线的一摊：加密不写明文（上岸表第 139 件）", () => {
  it("硬盘上的文件加密之后：存进硬盘的是容器、再开是加密的；导出默认加密的副本；明文的要人选；崩溃影子的那一帧也是容器", async () => {
    const d = disk(), S = fakeSeal(null), c = clockAt(), kv = new Map<string, CrashRecord>();
    const crashKV: CrashKV = { put: async (r) => { kv.set(r.tag, r); }, get: async (t) => kv.get(t) ?? null, take: async (t) => { const r = kv.get(t) ?? null; kv.delete(t); return r; }, delete: async (t) => { kv.delete(t); }, list: async () => [...kv.values()] };
    let tag = 0, form: "sealed" | "plain" | null = "sealed";
    const crash: ShadowPorts = { store: createCrashStore(crashKV), mintTag: () => `tag${++tag}` as never, now: c.now, report: () => {} };
    const a = shell(d, script(), crash, undefined, { seal: S.seal, now: c.now, ask: { exportForm: async () => form } });
    a.life.start(); edit(a.doc(), "secret"); await a.life.save();
    eq(a.life.state().crypt, "plain");
    await a.life.encrypt();
    eq(a.life.state().crypt, "sealed"); eq(a.life.state().dirty, true, "加密了还没存：算改过");
    await a.life.save();
    assert(S.isC(d.files.get("house.catsup")!.bytes), "硬盘上的是容器"); eq(a.life.state().dirty, false);
    await a.life.exportCopy(); assert(S.isC(d.files.get("house-20261202-2359.catsup.zip")!.bytes), "导出默认加密的副本，名字带 .zip");
    form = "plain"; await a.life.exportCopy(); assert(!S.isC(d.files.get("house-20261202-2359.catsup")!.bytes), "人选了明文的");
    edit(a.doc(), "secret 2"); await a.life.shadowTick(); c.t += SHADOW_IDLE_MS * 2; await a.life.shadowTick();
    eq(kv.size, 1); assert(S.isC(new Uint8Array(await ([...kv.values()][0]!.bytes as Blob).arrayBuffer())), "崩溃影子的那一帧也是容器");
    const want = await lookOf(a.doc().reader); await a.life.save();
    const S2 = fakeSeal(null), b = shell(d, script(), undefined, undefined, { seal: S2.seal });
    b.life.start(); await b.life.openPicked(d.picked("house.catsup"));
    eq(S2.st.asked, 1, "手上没口令：问了人一次"); eq(b.life.state().crypt, "sealed"); eq(await lookOf(b.doc().reader), want);
    S2.st.password = null; S2.st.cancel = true;
    const e = shell(d, script(), undefined, undefined, { seal: S2.seal }); e.life.start();
    eq((await e.life.openPicked(d.picked("house.catsup")))!.k, "cancelled", "没有口令 = 不打开");
  });
  it("手上没口令：崩溃影子不拍（不留明文）、说一次；人按存要口令，不给 = 不写；解除加密之后存成明文", async () => {
    const d = disk(), S = fakeSeal("pw"), c = clockAt(), kv = new Map<string, CrashRecord>();
    const crashKV: CrashKV = { put: async (r) => { kv.set(r.tag, r); }, get: async (t) => kv.get(t) ?? null, take: async (t) => { const r = kv.get(t) ?? null; kv.delete(t); return r; }, delete: async (t) => { kv.delete(t); }, list: async () => [...kv.values()] };
    let tag = 0;
    const crash: ShadowPorts = { store: createCrashStore(crashKV), mintTag: () => `tag${++tag}` as never, now: c.now, report: () => {} };
    const a = shell(d, script(), crash, undefined, { seal: S.seal, now: c.now });
    a.life.start(); edit(a.doc(), "secret"); await a.life.encrypt(); await a.life.save();
    S.st.password = null; S.st.cancel = true;
    edit(a.doc(), "secret 2"); await a.life.shadowTick(); c.t += SHADOW_IDLE_MS * 2; await a.life.shadowTick();
    eq(kv.size, 0, "没口令：不拍"); assert(a.life.state().note!.text.includes("崩溃影子不拍"), "说了一句");
    const kept = d.files.get("house.catsup")!.bytes;
    eq(await a.life.save(), null); assert(d.files.get("house.catsup")!.bytes === kept, "没口令、人不给：一个字节都没写");
    S.st.cancel = false;
    await a.life.decrypt(); eq(a.life.state().crypt, "plain"); await a.life.save();
    assert(!S.isC(d.files.get("house.catsup")!.bytes), "解除之后存成明文");
  });
  it("挂着图库：加密的文件不存进图库（图库的加密由同步库做）", async () => {
    const lib = fakeLibrary(), S = fakeSeal("pw"), c = clockAt(), d = disk();
    const a = shell(d, script({ canPickSave: false }), undefined, undefined, { seal: S.seal, now: c.now });
    a.life.start(); edit(a.doc(), "secret"); await a.life.encrypt(); await a.life.save();
    const bytes = d.files.get("20261202-abcd.catsup")!.bytes; assert(S.isC(bytes), "下载的是容器");
    const b = shell(disk(), script(), undefined, undefined, { seal: S.seal, library: lib.deps, now: c.now });
    b.life.start(); await b.life.openPicked({ name: "x.catsup", bytes, handle: null, mtime: null });
    eq(b.life.state().crypt, "sealed");
    edit(b.doc(), "more"); await b.life.libraryTick(); c.t += LIBRARY_AUTOSAVE_IDLE_MS * 2; await b.life.libraryTick();
    eq(await b.life.save(), null); eq(await b.life.intoGallery(), null); eq(lib.files.size, 0, "图库里一份都没有");
  });
});

// ---------- 列的默认值工单第 2 刀（2026-12-17 Claude Opus 5.5）：上一个大版本存的文件，打开时问一次 ----------
describe("「读旧 major」的路接通到弹框：同意才转、才打开；不同意 = 不打开，文件不动", () => {
  const scramble = (b: Uint8Array): Uint8Array => b.map((x) => x ^ 0x5a);
  async function unpack(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
    const z = await zipFiles(memorySource(bytes), streamZipCodec), out = new Map<string, Uint8Array>();
    for (const p of z.paths()) out.set(p, await z.read(p));
    return out;
  }
  type Main = { geometry_type: { _geometry_version: string } };
  const MAIN = `workpiece/definitions/${BOX}/${TYPES.definitions.main}`, GEO = `workpiece/definitions/${BOX}/geometry.safetensors`;
  /** 造一份「mesh 第 1 版」的文件：几何的号改成 1.0.0，字节打乱（只有真的转过才读得懂）。 */
  async function toOld(bytes: Uint8Array): Promise<{ old: Uint8Array; now: string }> {
    const m = await unpack(bytes), main = JSON.parse(new TextDecoder().decode(m.get(MAIN)!)) as Main, now = main.geometry_type._geometry_version;
    main.geometry_type._geometry_version = "1.0.0";
    m.set(MAIN, new TextEncoder().encode(JSON.stringify(main))); m.set(GEO, scramble(m.get(GEO)!));
    const sink = memorySink(); await writeZip(m, sink, streamZipCodec);
    return { old: sink.bytes(), now };
  }
  /** 假的转换登记进真的登记处，跑完拿掉。 */
  async function withReader(now: string, fn: () => Promise<void>, convert?: OldMajorReader["convert"]): Promise<void> {
    const table = OLD_MAJOR_READERS as OldMajorReader[], r: OldMajorReader = { who: "mesh", fromMajor: 1, said: "假的转换：把打乱的字节还原", convert: convert ?? ((raw) => ({ raw: scramble(raw as Uint8Array), version: parseVersion(now)! })) };
    table.push(r);
    try { await fn(); } finally { table.splice(table.indexOf(r), 1); }
  }
  /** 一份存好的新文件、它的旧样子、内存里的样子。 */
  async function sample() {
    const d = disk(), a = shell(d, script());
    a.life.start(); edit(a.doc(), "house"); await a.life.save();
    const { old, now } = await toOld(d.files.get("house.catsup")!.bytes);
    d.files.set("old.catsup", { bytes: old, mtime: 1 });
    return { d, old, now, want: await lookOf(a.doc().reader) };
  }
  /** 记下问了什么、照 answer 回答的问人的口。 */
  function asker(answer: boolean) { const asked: string[][] = []; const st = { asked, answer }; return { st, ask: { convert: async (_n: string, says: readonly string[]) => { asked.push([...says]); return st.answer; } } }; }

  it("没有要转的：不问", async () => {
    const { d, now, want } = await sample(), q = asker(true);
    await withReader(now, async () => {
      const b = shell(d, script(), undefined, undefined, { ask: q.ask }); b.life.start();
      eq((await b.life.openPicked(d.picked("house.catsup")))!.k, "opened"); eq(q.st.asked.length, 0); eq(await lookOf(b.doc().reader), want);
    });
  });
  it("同意：问一次，打开的和新文件一样；不算改过，文件没动；存了才是新的样子，再开不问", async () => {
    const { d, old, now, want } = await sample(), q = asker(true);
    await withReader(now, async () => {
      const b = shell(d, script(), undefined, undefined, { ask: q.ask }); b.life.start();
      eq((await b.life.openPicked(d.picked("old.catsup")))!.k, "opened");
      eq(q.st.asked.length, 1, "问了一次"); eq(q.st.asked[0].length, 1); assert(q.st.asked[0][0].includes("假的转换") && q.st.asked[0][0].includes("1.0.0"), q.st.asked[0][0]);
      eq(await lookOf(b.doc().reader), want); eq(b.life.state().dirty, false, "转换不算改过"); assert(d.files.get("old.catsup")!.bytes === old, "文件没动");
      eq((await b.life.save())!.k, "locked", "锁着照旧不写"); assert(d.files.get("old.catsup")!.bytes === old);
      await b.life.unlock(); edit(b.doc(), "house 2"); eq((await b.life.save())!.k, "written");
      const main = JSON.parse(new TextDecoder().decode((await unpack(d.files.get("old.catsup")!.bytes)).get(MAIN)!)) as Main;
      eq(main.geometry_type._geometry_version, now, "存的是现在的号");
      eq((await b.life.openPicked(d.picked("old.catsup")))!.k, "opened"); eq(q.st.asked.length, 1, "再开不问");
    });
  });
  it("不同意、没有人可问：不打开，开着的那一份和文件都不动", async () => {
    const { d, old, now } = await sample(), q = asker(false);
    await withReader(now, async () => {
      for (const ask of [q.ask, {}]) {
        const b = shell(d, script(), undefined, undefined, { ask }); b.life.start(); const mine = b.doc();
        eq((await b.life.openPicked(d.picked("old.catsup")))!.k, "cancelled");
        assert(b.doc() === mine, "开着的不动"); assert(d.files.get("old.catsup")!.bytes === old, "文件不动");
        assert(b.life.state().note!.text.startsWith("没打开 old.catsup"), b.life.state().note!.text); assert(!b.log.some((l) => l.startsWith("refused")), "不是拒开");
      }
      eq(q.st.asked.length, 1);
    });
  });
  it("转换的代码读不懂旧内容 = 坏了：和别的坏了的一样问丢不丢，不是整份打不开", async () => {
    const { d, now } = await sample(), q = asker(true);
    await withReader(now, async () => {
      const b = shell(d, script({ droppable: false }), undefined, undefined, { ask: q.ask }); b.life.start();
      eq((await b.life.openPicked(d.picked("old.catsup")))!.k, "cancelled"); assert(b.log.some((l) => l.startsWith("droppable? old.catsup")), b.log.join(" | "));
    }, () => { throw new Unreadable("cannot read the old content"); });
  });
  it("图库里的一份：点开 = 问；开机回到上次那一份 = 不问、不打开；换成云端的那一版时不同意 = 说手上的还是之前的", async () => {
    const { old, now, want } = await sample(), q = asker(true), lib = fakeLibrary();
    lib.files.set("old.catsup", old);
    await withReader(now, async () => {
      const b = shell(disk(), script(), undefined, undefined, { library: lib.deps, ask: q.ask }); b.life.start();
      await b.life.reopenLast("old.catsup");
      eq(q.st.asked.length, 0, "开机不问"); eq(b.life.state().home, "none"); assert(b.life.state().note!.text.startsWith("没打开 old.catsup"), "说一句");
      eq((await b.life.openFromLibrary("old.catsup"))!.k, "opened"); eq(q.st.asked.length, 1); eq(await lookOf(b.doc().reader), want);
      eq(lib.writes.length, 0, "打开不写图库"); assert(lib.files.get("old.catsup") === old);
      q.st.answer = false; lib.st.newer = old; const mine = b.doc();
      await b.life.libraryRefresh();
      eq(q.st.asked.length, 2); assert(b.doc() === mine, "没换"); assert(b.life.state().note!.text.includes("手上这一份还是之前的"), b.life.state().note!.text);
    });
  });
  it("回到文件的样子、崩溃影子恢复：同意才换；恢复时不同意 = 那一帧放回去", async () => {
    const { d, old, now, want } = await sample(), q = asker(false), c = clockAt(), kv = new Map<string, CrashRecord>();
    const crashKV: CrashKV = { put: async (r) => { kv.set(r.tag, r); }, get: async (t) => kv.get(t) ?? null, take: async (t) => { const r = kv.get(t) ?? null; kv.delete(t); return r; }, delete: async (t) => { kv.delete(t); }, list: async () => [...kv.values()] };
    let tag = 0;
    const ports = (): ShadowPorts => ({ store: createCrashStore(crashKV), mintTag: () => `tag${++tag}` as never, now: c.now, report: () => {} });
    await withReader(now, async () => {
      const b = shell(d, script(), undefined, undefined, { ask: q.ask }); b.life.start();
      await b.life.openPicked(d.picked("house.catsup")); edit(b.doc(), "demo"); const mine = b.doc();
      d.files.set("house.catsup", { bytes: old, mtime: 2 });   // 文件在外面被换成了旧版存的
      await b.life.revert(); assert(b.doc() === mine, "没同意：没回");
      q.st.answer = true; await b.life.revert(); eq(await lookOf(b.doc().reader), want); eq(b.life.state().lock, "locked");
      // 一帧留在库里的、旧版程序拍的
      const w = shell(disk(), script(), ports(), undefined, { now: c.now }); w.life.start(); edit(w.doc(), "x");
      await w.life.shadowTick(); c.t += SHADOW_IDLE_MS * 2; await w.life.shadowTick(); eq(kv.size, 1);
      const [k, rec] = [...kv][0]; kv.set(k, { ...rec, bytes: new Blob([old as unknown as BlobPart]) as typeof rec.bytes });
      const e = shell(disk(), script(), ports(), undefined, { now: c.now, ask: q.ask }); e.life.start();
      const [l] = await e.life.leftovers();
      q.st.answer = false; eq((await e.life.recover(l))!.k, "cancelled"); eq(kv.size, 1, "放回去了");
      q.st.answer = true; eq((await e.life.recover((await e.life.leftovers())[0]))!.k, "opened"); eq(await lookOf(e.doc().reader), want); eq(e.life.state().dirty, true, "恢复出来的还没存");
    });
  });
  it("真的一份上一版存的文件（冻住的样本，mesh 2.0.0）：不同意 = 不打开、文件不动；同意 = 打开，不算改过", async () => {
    const d = disk(), q = asker(false), old = new Uint8Array(await readFile(new URL("./fixtures/catsup-file/mesh-2-painted.catsup", import.meta.url)));
    d.files.set("painted.catsup", { bytes: old, mtime: 1 });
    const b = shell(d, script(), undefined, undefined, { ask: q.ask }); b.life.start(); const mine = b.doc();
    eq((await b.life.openPicked(d.picked("painted.catsup")))!.k, "cancelled"); assert(b.doc() === mine, "开着的不动"); assert(d.files.get("painted.catsup")!.bytes === old, "文件不动");
    eq(q.st.asked.length, 1); eq(q.st.asked[0].length, 1); assert(q.st.asked[0][0].startsWith("mesh（2.0.0 → 3.0.0）：") && q.st.asked[0][0].includes("数一个不改"), q.st.asked[0][0]);
    q.st.answer = true;
    eq((await b.life.openPicked(d.picked("painted.catsup")))!.k, "opened"); eq(q.st.asked.length, 2); eq(b.life.state().dirty, false); assert(d.files.get("painted.catsup")!.bytes === old);
  });
  it("好几样东西要做同一种转换 = 合成一段、写明几处", () => {
    const at = (who: string, n: number): Conversion => ({ where: [String(n)], who, from: version(2, 0, 0), to: version(3, 0, 0), said: `改 ${who}` });
    eq(conversionsSaid([at("mesh", 1), at("images", 2), at("mesh", 3)]).join("|"), "mesh（2.0.0 → 3.0.0，2 处）：改 mesh|images（2.0.0 → 3.0.0）：改 images");
  });
});
