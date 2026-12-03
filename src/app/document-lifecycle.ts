// src/app/document-lifecycle.ts —— 文档的生命周期（无地）：新建、打开、保存、导出一份副本、改名、改过没存、开着的是哪一份。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。提案 = ai-docs/20261202-no-library-home-interface-proposal.md 第五节 5.5、第七节。
// 它拿着三样：开着的那一份（DocumentFile：文档 + 它和包的关系）、这一份的家（src/app/home.ts）、要说的一句话。
// 它不碰 DOM、不认识交互：把一份文档装到页面上 / 收掉（show / hide）、问人的对话框（ask）、浏览器的文件接口（file）、压缩（codec）都是递进来的；node 里能跑。
// 对交互内核，它是「文档的口」（state / cursor / act）：交互内核把 state 算成 display.document 那一栏，把 doc.* 这几个动作交回 act。
// 规矩：
//   · 同一时间只做一件（新建、打开、保存、导出、改名）：上一件没做完又来一件 = 说一句，不做。
//   · 存 = 回家，每次整份写。一步（手势）开着不存：说一句。
//   · 打开：读包 → 进门检查。有「不开的」= 整份拒开，说每一条为什么，开着的那一份不动；只有「丢掉就能开的」= 问人，人同意了才开（家族硬规则 #9）。
//     契约号不对的、老程序存的文件 = 整份拒开，不转换。
//   · 新建之后一笔没动 = 没什么可存、离开不问。做法：新文档里的那一个方块放好之后，把检查点挪到这一刻。
//   · 导出一份副本：家不变，不清「改过没存」。
//   · 工作台的三个文件（上岸表第 133 件）：存、导出的时候向装着的那一份要（d.workbench()），顺手带进包；改了视图、AppState、配置不算改过文档。
//     打开时把包里读到的原样递给装的那一步（show 的 start.workbench）。这个文件不看里面。
//     包里 workpiece/ 外面没读的、工作台里没读的 = 不弹框，说一句（user 2026-12-02 夜）；每一条另外进控制台。
//   · 做不成要说出来：出错 = 说一句为什么，并且照样进控制台。
// 「文档」在这里是一个窄的样子（LifecycleDocument：文件那一侧要的三样 + 一步开着没有）；怎么建由总接线递（build）。这个文件不 import document（document 只由总接线装配）。
import { DocumentFile, OpenRefusedError, inspectPackage, newDocumentFile, packageBytes, packageSource, type Build, type FileSide, type Json, type Problem, type ZipCodec } from "./document-file.ts";
import { createHome, type Home, type HomePorts, type SaveOutcome } from "./home.ts";
import type { Picked } from "./local-file.ts";

export type OpenOutcome =
  | { readonly k: "opened"; readonly name: string; readonly dropped: readonly string[]; /** 没读的每一条（包里 workpiece/ 外面的、工作台里的）。 */ readonly unread: readonly string[] }
  | { readonly k: "refused"; readonly name: string; readonly problems: readonly Problem[] }   // 契约号不对、老程序的文件、读不懂
  | { readonly k: "cancelled" };

/** 给交互内核的：这一刻文档的状态。 */
export interface DocumentState {
  /** 带后缀的文件名。 */
  readonly name: string;
  readonly home: "file" | "none";
  /** 改过没存。 */
  readonly dirty: boolean;
  /** 新建之后一笔没动。 */
  readonly blank: boolean;
  /** 刚才那一件事的结果（n 每说一句换一个数）；还没说过 = null。 */
  readonly note: { readonly n: number; readonly text: string } | null;
}

/** 生命周期向「文档」要的：文件那一侧的三样，加上「一步开着没有」。Document 满足它。 */
export type LifecycleDocument = FileSide & { readonly gestureOpen: boolean };

export interface ShowStart { readonly activePath?: readonly string[]; readonly workbench?: ReadonlyMap<string, Json> }

export interface LifecycleDeps<Document extends LifecycleDocument> {
  readonly codec: ZipCodec;
  /** 怎么照一批读好的内容建一份文档。每建一份叫一次（每份文档自己的戳的来源）。 */
  build(): Build<Document>;
  /** 新文件的「约定」和「谁写的」。 */
  readonly manifest: { readonly conventions: Json; readonly writtenBy: string };
  /** 新建：往一份空的文档里放开局的东西（一个编辑器场景、一个根、根里一个方块），交回一开始站在哪一层。放的这一步不进撤销历史。 */
  seed(doc: Document): { readonly activePath: readonly string[] };
  /** 这一份能不能装到页面上。不能 = 一句为什么（英文，同别的 Problem）。 */
  fits(doc: Document): string | null;
  /** 把一份文档装到页面上；收掉装着的那一份（没装着 = 什么都不做）。
   *  start.workbench = 包里读到的工作台的文件（模块名 → JSON；新建的没有）。交回读工作台时没读的每一条（哪里：为什么）。 */
  show(doc: Document, start: ShowStart): readonly string[];
  hide(): void;
  /** 装着的那一份的工作台的文件（模块名 → JSON）：存、导出的时候顺手带上。 */
  workbench(): Readonly<Record<string, Json>>;
  readonly file: HomePorts["file"] & { pickOpen(): Promise<Picked | null> };
  readonly ask: HomePorts["ask"] & {
    /** 包里有丢掉就能开的：列给人看。true = 丢掉这些、打开。 */
    droppable(fileName: string, problems: readonly Problem[]): Promise<boolean>;
    /** 整份拒开：说为什么（why = 给人的一段话，problems = 每一条）。 */
    refused(fileName: string, why: string, problems: readonly Problem[]): Promise<void>;
    /** 改名：问新的名字（now = 现在不带后缀的名字）。null = 取消。 */
    rename(now: string): Promise<string | null>;
  };
  /** 导出一份副本：把这份字节交给人（下载或者分享）。交回要说的一句；人取消了 = null。 */
  deliver(bytes: Uint8Array, fileName: string): Promise<string | null>;
  /** 新文档的默认名（不带后缀）。 */
  defaultName(): string;
  /** 导出的名字里的时刻。 */
  stamp(): string;
  readonly suffix: string;
  /** 报错的入口（不给 = console.error）。 */
  report?(what: string, e: unknown): void;
}

export interface DocumentLifecycle {
  state(): DocumentState;
  /** 开一本账：take() = 上次取过以后 state 变过没有（改过没存那一格跟着文档变的不算，读的人自己听文档）。 */
  cursor(): { take(): boolean; close(): void };
  /** 交互内核交回来的动作：doc.new / doc.open / doc.save / doc.exportCopy / doc.rename。不认识的 = 抛。 */
  act(id: string): void;
  /** 开机：一份新文档。 */
  start(): void;
  newDocument(): Promise<void>;
  /** 选一个文件打开。要在人的手势里叫。 */
  open(): Promise<OpenOutcome | null>;
  /** 打开拿到手的一个文件（拖进来的、双击的）。 */
  openPicked(p: Picked): Promise<OpenOutcome | null>;
  /** 存 = 回家。要在人的手势里叫。null = 没轮到做（上一件没做完、一步开着、出错）。 */
  save(): Promise<SaveOutcome | null>;
  exportCopy(): Promise<void>;
  rename(): Promise<void>;
}

export const DOCUMENT_ACTIONS = ["doc.new", "doc.open", "doc.save", "doc.exportCopy", "doc.rename"] as const;

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 整份拒开时给人的一段话：为什么打不开。 */
export function explainRefusal(problems: readonly Problem[]): string {
  const contract = problems.map((p) => /^contract (\d+) is (older|newer) than (\d+)/.exec(p.reason)).find((m) => m);
  if (contract) return `这个文件的契约号是 ${contract[1]}，这个程序只读契约号 ${contract[3]} 的文件（${contract[2] === "newer" ? "文件是更新的程序存的" : "文件是更早的程序存的"}）。契约号不一样的文件整份不开，不转换。`;
  if (problems.some((p) => p.at === "manifest.json" && p.reason === "missing")) return "包里没有 manifest.json：不是这个程序现在的格式。老程序存的 .catsup 是这种情况，老文件不转换、打不开。";
  if (problems.some((p) => p.reason.startsWith("not a readable package"))) return "这个文件不是一个读得出来的 .catsup 包。";
  return "这个文件里有这个程序读不懂、又不能丢掉的东西。";
}

export function openDocumentLifecycle<Document extends LifecycleDocument>(d: LifecycleDeps<Document>): DocumentLifecycle {
  /** 开着的那一份。start() 之前 = null。 */
  let cur: DocumentFile<Document> | null = null;
  /** 这一份存过没有（打开的 = 存过）。新建之后一笔没动 = 没存过、而且没改过。 */
  let everSaved = false;
  let busy = false, version = 0, noteN = 0;
  let note: DocumentState["note"] = null;
  const bump = (): void => { version++; };
  const say = (text: string): void => { note = { n: ++noteN, text }; bump(); };
  const report = (what: string, e: unknown): void => { if (d.report) d.report(what, e); else console.error(`${what} failed:`, e); };
  const need = (): DocumentFile<Document> => { if (!cur) throw new Error("document-lifecycle: no document is open (call start() first)"); return cur; };
  const bare = (fileName: string): string => (fileName.toLowerCase().endsWith(d.suffix) ? fileName.slice(0, -d.suffix.length) : fileName);

  const home = createHome({ home: { kind: "none" }, name: d.defaultName() }, {
    file: d.file, suffix: d.suffix, ask: d.ask,
    pin() {
      const f = need(), snap = f.freeze({ full: true, workbench: d.workbench() });
      return { bytes: () => packageBytes(snap, d.codec), confirm: () => f.confirm(snap), discard: () => f.discard(snap) };
    },
    dirty: () => cur?.dirty ?? false,
    blank: () => !!cur && !cur.dirty && !everSaved,
    onSaved() { everSaved = true; bump(); },
    onHome: bump, onName: bump,
  });

  /** 同一时间只做一件。fn 同步叫起（人的手势还在）。出错 = 说一句、报出去、交回 null。 */
  async function exclusive<T>(what: string, fn: () => Promise<T>): Promise<T | null> {
    if (busy) { say(`${what}：上一件事还没做完`); return null; }
    busy = true;
    try { return await fn(); }
    catch (e) { say(`${what}没做成：${messageOf(e)}`); report(what, e); return null; }
    finally { busy = false; bump(); }
  }

  /** 一份新文档（开局的东西放好，检查点挪到这一刻）。 */
  function freshFile(): { file: DocumentFile<Document>; activePath: readonly string[] } {
    const file = newDocumentFile({ build: d.build() }, d.manifest);
    const { activePath } = d.seed(file.document);
    const cp = file.document.checkpoint;
    cp.confirm(cp.pin());   // 新建之后一笔没动 = 没改过
    return { file, activePath };
  }
  /** 没读的：一句话里列前几条，每一条另外进控制台。 */
  const unreadSaid = (unread: readonly string[]): string => `有 ${unread.length} 处没读（${unread.slice(0, 2).join("；")}${unread.length > 2 ? "……" : ""}）`;
  const logUnread = (unread: readonly string[]): void => { for (const u of unread) console.info(`not read: ${u}`); };
  /** 换成这一份：收掉装着的、换家、装上。装不上 = 换成一份新文档再抛（页面上不留空）。交回读工作台时没读的。 */
  function install(file: DocumentFile<Document>, h: Home, name: string, saved: boolean, start: ShowStart): readonly string[] {
    d.hide();
    cur = file; everSaved = saved;
    home.load(h, name);
    let unread: readonly string[];
    try { unread = d.show(file.document, start); }
    catch (e) {
      d.hide();
      const f = freshFile();
      cur = f.file; everSaved = false;
      home.load({ kind: "none" }, d.defaultName());
      d.show(f.file.document, { activePath: f.activePath });
      throw e;
    }
    bump();
    logUnread(unread);
    return unread;
  }
  /** 一份新文档装上。what = 这一下要说的；工作台里有没读的（本机存着的配置）跟在后面说。 */
  function installFresh(what: string | null): void {
    const f = freshFile(), unread = install(f.file, { kind: "none" }, d.defaultName(), false, { activePath: f.activePath });
    if (unread.length) say(`${what ?? "本机存着的配置"}：${unreadSaid(unread)}`);
    else if (what !== null) say(what);
  }

  async function refuse(name: string, problems: readonly Problem[]): Promise<OpenOutcome> {
    say(`没打开 ${name}`);
    await d.ask.refused(name, explainRefusal(problems), problems);
    return { k: "refused", name, problems };
  }
  async function openBytes(p: Picked): Promise<OpenOutcome> {
    if (!(await home.leave(`打开「${p.name}」`))) return { k: "cancelled" };
    let door: Awaited<ReturnType<typeof inspectPackage<Document>>>;
    try { door = await inspectPackage(await packageSource(p.bytes, d.codec), { build: d.build() }); }
    catch (e) { return refuse(p.name, [{ at: p.name, reason: `not a readable package: ${messageOf(e)}` }]); }
    if (door.blocking.length) return refuse(p.name, door.blocking);
    const drop = [...new Set(door.droppable.map((x) => x.at))];
    if (drop.length && !(await d.ask.droppable(p.name, door.droppable))) return { k: "cancelled" };
    let file: DocumentFile<Document>;
    try { file = door.open(drop); }
    catch (e) { if (e instanceof OpenRefusedError) return refuse(p.name, e.problems); throw e; }
    const why = d.fits(file.document);
    if (why !== null) return refuse(p.name, [{ at: "workpiece/", reason: why }]);
    const outside = door.unread.map((u) => `${u.at}：${u.reason}`);
    logUnread(outside);
    const unread = [...outside, ...install(file, p.handle ? { kind: "file", handle: p.handle, mtime: p.mtime } : { kind: "none" }, bare(p.name), true, { workbench: door.workbench })];
    say(`打开了 ${p.name}${drop.length ? `：丢掉了 ${drop.length} 处读不懂的（下次存的时候才从文件里拿掉）` : ""}${unread.length ? `；${unreadSaid(unread)}，存的时候不写回` : ""}`);
    return { k: "opened", name: p.name, dropped: drop, unread };
  }

  const sayOfSave = (r: SaveOutcome): string => {
    switch (r.k) {
      case "blank": return "新的文档，一笔没动：没什么可存";
      case "written": return `存好了：${r.name}`;
      case "downloaded": return `存成了 ${r.name}（下载或者分享出去的那一份）`;
      case "locked": return "锁着，没存";
      case "declined": return "没存：文件在外面被改过，没有覆盖";
      case "cancelled": return "没存";
    }
  };

  const self: DocumentLifecycle = {
    state: () => ({ name: home.fileName(), home: home.home.kind, dirty: cur?.dirty ?? false, blank: !!cur && !cur.dirty && !everSaved, note }),
    cursor() {
      let seen = version, open = true;
      return { take() { if (!open || seen === version) return false; seen = version; return true; }, close() { open = false; } };
    },
    act(id) {
      if (id === "doc.new") void self.newDocument();
      else if (id === "doc.open") void self.open();
      else if (id === "doc.save") void self.save();
      else if (id === "doc.exportCopy") void self.exportCopy();
      else if (id === "doc.rename") void self.rename();
      else throw new Error(`document-lifecycle: no action "${id}"`);
    },
    start() { if (cur) throw new Error("document-lifecycle: already started"); installFresh(null); },
    async newDocument() {
      await exclusive("新建", async () => {
        if (!(await home.leave("新建一份文档"))) return;
        installFresh("新的文档");
      });
    },
    async open() {
      // 先选文件（人的手势还在），再问要不要丢掉没存的。选文件的那一段不占着「同一时间只做一件」：
      //   有的浏览器人取消了选文件什么都不说，占着的话后面的动作会一直被挡住。
      if (busy) { say("打开：上一件事还没做完"); return null; }
      let p: Picked | null;
      try { p = await d.file.pickOpen(); }
      catch (e) { say(`打开没做成：${messageOf(e)}`); report("打开", e); return null; }
      return p ? exclusive("打开", () => openBytes(p!)) : { k: "cancelled" as const };
    },
    openPicked: (p) => exclusive("打开", () => openBytes(p)),
    save: () => exclusive<SaveOutcome | null>("保存", async () => {
      if (need().document.gestureOpen) { say("手上的这一步做完再存"); return null; }
      const r = await home.save();
      say(sayOfSave(r));
      return r;
    }),
    async exportCopy() {
      await exclusive("导出一份副本", async () => {
        const f = need();
        if (f.document.gestureOpen) { say("手上的这一步做完再导出"); return; }
        const bytes = await packageBytes(f.copy({ workbench: d.workbench() }), d.codec);
        const said = await d.deliver(bytes, `${bare(home.fileName())}-${d.stamp()}${d.suffix}`);
        if (said !== null) say(said);
      });
    },
    async rename() {
      await exclusive("改名", async () => {
        if (home.home.kind === "file") { say(`硬盘上的文件在这里改不了名字，去文件管理器里改：${home.fileName()}`); return; }
        const raw = await d.ask.rename(bare(home.fileName()));
        if (raw === null) return;
        const r = home.rename(raw);
        say(r.k === "renamed" ? `下次存的名字：${r.name}${d.suffix}` : "名字没变");
      });
    },
  };
  return self;
}
