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
//   · 工作台（上岸表第 133、165 件）：容器转租给它的一个客户（d.workbenchTenant）。存、导出的时候向装着的那一份要它的值（d.workbench()），顺手带进包；
//     改了视图、AppState、配置不算改过文档。打开时把包里读到的值原样递给装的那一步（show 的 start.workbench）。这个文件不看里面。
//   · 带着的东西（上岸表第 165、171 件）：包里版本不对拒读的、这个程序不认识的，打开时说一句、每一条进控制台，存的时候原样写回；不挡打开、不算改过。
//     坏了的（号对得上、内容读不懂）不带着：作品里的和过不了规矩的一样问人丢不丢；工作台里的说一句，存的时候换成这一版的。
//     这个文件里没有版本的判断（号对不对得上只在 src/backward-compatibility/）；它只把交回来的结果说成话。
//     包里 workpiece/ 外面没读的、工作台里没读的 = 不弹框，说一句（user 2026-12-02 夜）；每一条另外进控制台。
//   · 做不成要说出来：出错 = 说一句为什么，并且照样进控制台。
//   · 修改锁，无地的一半（上岸表第 134 件，2026-12-02）：锁着没有只问 src/app/edit-lock.ts；这里管四样——
//     打开的文件拿得到句柄 = 默认锁着；「接着改」（doc.unlock）= 解开，只在人点的那一下；「锁上（先不改了）」（doc.lock）= 有没存的改动先存回去，存成了才锁；
//     锁着时存 = 一个字节都不写（家的 save 那一道），工作台的三个文件也不写；导出一份副本照常（跟着眼前的样子）。
//     **锁只管文件，不管内存**（user 12-02：以后有脚本动画，照地方开口走不通；锁着的文件可以打开、拆开来演示、拷东西走）：锁着时内存里的这一份照常能改，改了不会存；
//     元婴写入的门不为这把锁装。锁着的时候「改过没存」一律报没有（新建、打开别的、关页都不问，崩溃影子也不拍）：没解锁就离开 = 文件没动过，锁着时改的丢掉；
//     解锁之后照检查点算——锁着时改过的那些成了改过没存的，下次存带上。回到文件的样子（revert = 重读硬盘上的文件）还没做（上岸表第 154 件）。
//   · 崩溃影子（上岸表第 135 件，2026-12-02）：什么时候拍、什么时候删的规矩在 src/app/crash-shadow.ts，这里只做三样——
//     每装上一份文档告诉它一声（follow：上一份的帧删掉）；存成了告诉它一声；把开机时上次留下来的帧恢复成一份文档（recover）。
//     恢复出来的 = 一份新的、还没有家的、改过没存的文档（没存之前一直算改过没存）。恢复不成（人不让离开、整份拒开）= 那一帧放回去。
//     d.crash 不给 = 没有崩溃影子，别的照常（崩溃影子是附加层）。
//   · 注册的目录（契约 20，2026-12-03；user：「可以注册，以后不同的插件也可以注册」「也是注册的时候注入。管这个的模块不认识注册的模块」）：
//     包里由注册的人管的目录，容器转租给它（d.directories：目录的路径、是谁、号 + 四个口）。这个文件不认识注册的是谁、不看字节：
//     换了一份文档 = 把那个目录下读到的文件交给它（load；新建的 = 空的）；存、导出、崩溃影子拍的时候向它要现在的文件（files）；
//     它每变一次换一个数（rev），这里记着上次存的那一刻的数——不一样 = 改过没存（和文档写过一样：关页问、崩溃影子拍、锁着时不算）。不进撤销。
//   · 包里的缩略图（上岸表第 140 件，2026-12-09）：存、导出一份副本的那一下向页面要一张（d.thumbnail），和文档同一下钉进包；崩溃影子拍的那一份不带。
//     这个文件不认识图：拍不出来（没给、交回 null）= 这一份包里没有缩略图；拍的时候抛了 = 进报错的入口，照样存（缩略图是派生的，不挡存）。
//   · 图库里的一份（上岸表第 137 件「接库」，2026-12-09 Claude Fable 5.2）：家多一种（src/app/home.ts），同步库那一侧的口由 d.library 递进来（这个文件不认识同步库）。
//     打开：图库页点一份 → openFromLibrary（读同步库在本机的那一份；拿不到 = 说一句）。老程序存的模型（glb 容器）= 整份拒开、说明为什么，文件原样留在图库里。
//     自动保存（建模 = 心跳，家族规则书第 15 条：自动保存就是同意传）：libraryTick 一秒叫一次——图库里的一份改过没存、文档 30 秒没再写 = 存进同步库（本机先落，能传顺手传）；
//       页面到后台（libraryFlush）= 马上落本机、不传。撞上云端的新版本：自动保存不弹面（同步库的界面包说一句、留给人点「处理…」），人按的存由同步库弹面三选一；
//       选了「云端覆盖本地」（tookCloud）= 本机那一份已经是云端的，这里整份重读（不问，内存里那一份是陈旧的；人在面里已经选了）。
//     等着安家（挂着图库时新建的）：改了第一笔，下一次 libraryTick 就存进图库现在开着的夹；一笔没动的不落盘。
//     图库里的一份不进崩溃影子的库：同步库在本机的那一份就是影子（照画画）。还没有家的、硬盘上的文件照旧。
//     离开图库里的一份（新建、打开别的）= 先存再走，不问。回到前台、登录落地时 libraryRefresh：这一份干净、云端有更新 = 换成云端的。
// 「文档」在这里是一个窄的样子（LifecycleDocument：文件那一侧要的三样 + 一步开着没有）；怎么建由总接线递（build）。这个文件不 import document（document 只由总接线装配）。
import { DirectoryClient, DocumentFile, OpenRefusedError, inspectPackage, newDocumentFile, packageBytes, packageSource, type Build, type CarriedEntry, type CarriedItem, type ContainerTenant, type FileSide, type Json, type Notice, type PackageDoor, type Problem, type TenantValues, type Thumbnail, type ZipCodec } from "./document-file.ts";
import { formatVersion } from "../backward-compatibility/index.ts";
import { createHome, type Home, type HomePorts, type LibraryPorts, type SaveOutcome } from "./home.ts";
import type { Picked } from "./local-file.ts";
import { createEditLock, type LockState } from "./edit-lock.ts";
import { createCrashShadow, type Leftover, type ShadowPorts, type ShadowSubject } from "./crash-shadow.ts";

export type { Leftover };

export type OpenOutcome =
  | { readonly k: "opened"; readonly name: string; readonly dropped: readonly string[]; /** 没读的每一条：带着的东西（版本不对拒读的、不认识的，存的时候原样写回）、工作台里值不合法的。 */ readonly unread: readonly string[] }
  | { readonly k: "refused"; readonly name: string; readonly problems: readonly Problem[] }   // 契约号不对、老程序的文件、读不懂
  | { readonly k: "cancelled" };

/** 给交互内核的：这一刻文档的状态。 */
export interface DocumentState {
  /** 带后缀的文件名。 */
  readonly name: string;
  readonly home: "file" | "none" | "library";
  /** 图库：off = 这一页没有图库的口；none = 有口、还没挂（没登录网盘、没选文件夹）；attached = 挂着。 */
  readonly library: "off" | "none" | "attached";
  /** 家在图库里时，最近一次存有没有传上去；别的家、还没存过 = null。 */
  readonly pushed: boolean | null;
  /** 改过没存。 */
  readonly dirty: boolean;
  /** 新建之后一笔没动。 */
  readonly blank: boolean;
  /** 刚才那一件事的结果（n 每说一句换一个数）；还没说过 = null。 */
  readonly note: { readonly n: number; readonly text: string } | null;
  /** 修改锁：none = 不归锁管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
  readonly lock: LockState;
  /** 锁着时人按了存、被拒的次数（每拒一次加一；界面看到变大了让门闪一下）。 */
  readonly lockFlash: number;
  /** 这一份文档里有没有带着的东西（装上的那一刻、每次看过带着的单子之后各数一次；有 = ☰ 里出「带着的东西…」）。 */
  readonly carried: boolean;
}

/** 带着的单子上给人看的一行（文件协议收尾工单第 5 刀）：label = 在哪；note = 是什么、多大、点一下会怎样；blocked = 这一行点不了的原因。 */
export interface CarriedRow { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null }

/** 生命周期向「文档」要的：文件那一侧的三样，加上「一步开着没有」和「开一本文档写过没有的账」（崩溃影子用：take() 不是 null = 上次取过之后写过）。Document 满足它。 */
export type LifecycleDocument = FileSide & {
  readonly gestureOpen: boolean;
  subscribeChanges(want: { readonly json: true; readonly tables: true; readonly blob: true }): { take(): unknown; close(): void };
};

/** 注册的目录的文件：包里的整条路径 → 字节。 */
export type RegisteredFiles = ReadonlyMap<string, Uint8Array>;
/** 一个注册的目录：包里由注册的人管的一个目录，容器把它转租给注册的人（上岸表第 165 件：容器的清单里一行 = 占哪里、是谁、号）。
 *  文档的生命周期和文件库只拿到这几样，不认识注册的是谁、不看字节；格式和号由注册的人自己管。 */
export interface RegisteredDirectory {
  /** 包里的目录，以 "/" 结尾（"plugin/data/"）。 */
  readonly dir: string;
  /** 是谁：容器的清单里这一行写的名字。这个目录里的格式和号归注册的人自己管（清单里不写号，这里不判断）。 */
  readonly who: string;
  /** 换了一份文档：这个目录下读到的文件（整条路径 → 字节；新建的、文件里没有 = 空的）。这一下不算变了。 */
  load(files: RegisteredFiles): void;
  /** 现在这个目录的全部文件（存、导出、崩溃影子拍的时候要）。叫的那一刻的样子。 */
  files(): Promise<RegisteredFiles>;
  /** 每变一次换一个数（load 不算）。和上次存的那一刻的数不一样 = 改过没存。 */
  rev(): number;
  /** 变了的时候叫 changed（只接一个）。 */
  listen(changed: () => void): void;
}

/** 同步库那一侧递给文档的生命周期的口：家要的那几样（LibraryPorts），加上读、快进、叫出冲突面、开图库页。 */
export interface LibraryDeps extends LibraryPorts {
  /** 读图库里的一份（同步库在本机的那一份；本机没有就向云端要）。拿不到 = null；打不开的原因说得出 = 抛一句人话。 */
  read(identifier: string): Promise<Uint8Array | null>;
  /** 干净快进：本机这一份没有没传的改动、云端有更新 = 换成云端的。true = 换了（叫的人整份重读）。
   *  dirty = 内存里有没有没存的改动（同步库只知道存过的字节）：等云端的那一会儿落了笔 = 不许换。 */
  pull(identifier: string, o: { dirty(): boolean }): Promise<boolean>;
  /** 这一份没同步好，人要处理：同步库弹它的面三选一。tookCloud = 人选了「云端覆盖本地」而且换成了；别的 = 交回要说的一句。 */
  resolve(identifier: string): Promise<{ readonly tookCloud: boolean; readonly said: string }>;
  /** 开图库页（没挂图库 = 页上让人选一个家）。 */
  show(): void;
}

export interface ShowStart { readonly activePath?: readonly string[]; /** 包里读到的工作台的值（工作台的客户读出来的；这个文件不看里面）。 */ readonly workbench?: unknown }

export interface LifecycleDeps<Document extends LifecycleDocument> {
  readonly codec: ZipCodec;
  /** 怎么照一批读好的内容建一份文档。每建一份叫一次（每份文档自己的戳的来源）。 */
  build(): Build<Document>;
  /** 新文件的「约定」和「谁写的」。 */
  readonly manifest: { readonly conventions: Json; readonly writtenBy: string };
  /** 新建：往一份空的文档里放开局的东西（一个编辑器场景、一个根、根里一个方块），交回一开始站在哪一层。放的这一步不进撤销历史。 */
  seed(doc: Document): { readonly activePath: readonly string[] };
  /** 在这一份文档上跑一串命令 = 一步、进撤销（带着的单子上清掉元婴里的东西用）。被拒 = 抛，什么都没变。
   *  叫命令只经 APIRegistry 这一个门（部件引擎工单第 2 刀）：这个文件不认识它，由总接线递。 */
  runStep(doc: Document, commands: readonly { readonly name: string; readonly args?: unknown }[], label: string): void;
  /** 这一份能不能装到页面上。不能 = 一句为什么（英文，同别的 Problem）。 */
  fits(doc: Document): string | null;
  /** 把一份文档装到页面上；收掉装着的那一份（没装着 = 什么都不做）。
   *  start.workbench = 包里读到的工作台的值（新建的、文件里没有的 = 不给）。交回读工作台时没读的每一条（哪里：为什么）。 */
  show(doc: Document, start: ShowStart): readonly string[];
  hide(): void;
  /** 装着的那一份的工作台的值：存、导出的时候顺手带上（交给 workbenchTenant 的客户去写）。 */
  workbench(): unknown;
  /** 工作台在容器里占哪个目录、是哪个客户。这个文件不看里面。 */
  readonly workbenchTenant: ContainerTenant;
  readonly file: HomePorts["file"] & { pickOpen(): Promise<Picked | null> };
  readonly ask: HomePorts["ask"] & {
    /** 包里有丢掉就能开的：列给人看。true = 丢掉这些、打开。 */
    droppable(fileName: string, problems: readonly Problem[]): Promise<boolean>;
    /** 整份拒开：说为什么（why = 给人的一段话，problems = 每一条）。 */
    refused(fileName: string, why: string, problems: readonly Problem[]): Promise<void>;
    /** 改名：问新的名字（now = 现在不带后缀的名字）。null = 取消。 */
    rename(now: string): Promise<string | null>;
    /** 带着的单子：列给人看（more = 没列出来的还有几样）。交回人点的那一行的 id；null = 关了。 */
    carried(fileName: string, rows: readonly CarriedRow[], more: number): Promise<string | null>;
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
  /** 同步库的口（上岸表第 137 件）。不给 = 这一页没有图库。 */
  readonly library?: LibraryDeps;
  /** 此刻（毫秒；自动保存数空闲用）。不给 = Date.now。 */
  now?(): number;
  /** 撞名时加在名字后面的短码。 */
  fresh?(): string;
  /** 崩溃影子的口（库、行李牌、时刻；上岸表第 135 件）。不给 = 没有崩溃影子。 */
  readonly crash?: ShadowPorts;
  /** 注册的目录。不给 = 没有。 */
  readonly directories?: readonly RegisteredDirectory[];
  /** 装着的那一份现在的缩略图（存、导出的那一下叫，同步）。不给、交回 null = 包里不放缩略图。 */
  thumbnail?(): Thumbnail | null;
}

export interface DocumentLifecycle {
  state(): DocumentState;
  /** 开一本账：take() = 上次取过以后 state 变过没有（改过没存那一格跟着文档变的不算，读的人自己听文档）。 */
  cursor(): { take(): boolean; close(): void };
  /** 交互内核交回来的动作：doc.new / doc.open / doc.save / doc.exportCopy / doc.rename / doc.carried / doc.unlock / doc.lock。不认识的 = 抛。 */
  act(id: string): void;
  /** 「接着改」：解开开着的这个硬盘上的文件。只许在人的手势里叫（doc.unlock 这个动作）。 */
  unlock(): void;
  /** 「锁上（先不改了）」：有没存的改动先存回去，存成了才锁。 */
  lockUp(): Promise<void>;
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
  /** 带着的单子：列出这一份里程序没读、原样带着的每一样；人点一行 = 清掉（或者把清掉还没存的放回去），点完再列，直到人关掉。 */
  carriedList(): Promise<void>;
  /** 开图库页。 */
  gallery(): void;
  /** 把手上这一份（还没有家的、硬盘上的文件）存进图库现在开着的夹。 */
  intoGallery(): Promise<SaveOutcome | null>;
  /** 打开图库里的一份。 */
  openFromLibrary(identifier: string): Promise<OpenOutcome | null>;
  /** 图库的自动保存：隔一会儿叫一次（一秒）；页面要到后台了叫 libraryFlush（马上落本机、不传）。 */
  libraryTick(): Promise<void>;
  libraryFlush(): Promise<void>;
  /** 图库刚挂上（开机、登录落地）：开着的是一份还没有家、一笔没动的新文档 = 让它等着安家。 */
  libraryAttached(): void;
  /** 图库那一头把一份挪了、改了名 / 把一份送进了回收站、退出了登录（identifier = null：不管是哪一份都放下）。开着的不是它 = 什么都不做。 */
  libraryMoved(from: string, to: string): void;
  libraryGone(identifier: string | null): void;
  /** 回到前台、登录落地：开着的是图库里的一份、没有没存的改动、云端有更新 = 换成云端的。 */
  libraryRefresh(): Promise<void>;
  /** 开着的这一份没同步好，人点了「处理…」：同步库弹面三选一。 */
  libraryResolve(): Promise<void>;
  /** 崩溃影子：隔一会儿叫一次（一秒）；页面要到后台了叫 shadowFlush。拍不拍、删不删由 src/app/crash-shadow.ts 定。 */
  shadowTick(): Promise<void>;
  shadowFlush(): Promise<void>;
  /** 开机：上次没存就关了、崩了留下来的帧，新的在前。 */
  leftovers(): Promise<readonly Leftover[]>;
  /** 恢复一帧：成了 = 一份新的、还没有家的、改过没存的文档。没成（人不让离开、整份拒开、出错）= 那一帧放回去。那一帧不在了 = cancelled。 */
  recover(l: Leftover): Promise<OpenOutcome | null>;
  /** 人明说丢掉一帧。 */
  forget(l: Leftover): Promise<void>;
}

export const DOCUMENT_ACTIONS = ["doc.new", "doc.open", "doc.save", "doc.exportCopy", "doc.rename", "doc.carried", "doc.unlock", "doc.lock", "doc.gallery", "doc.intoGallery"] as const;
/** 图库里的一份：文档多久没再写才自动存（毫秒；和老程序、画画的无地标准同一个数）。 */
export const LIBRARY_AUTOSAVE_IDLE_MS = 30_000;

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 整份拒开时给人的一段话：为什么打不开。refused = 起头的那一格（容器、内核的号对不上、读不出来、坏了）；没有 = 别的原因。 */
export function explainRefusal(problems: readonly Problem[], refused: PackageDoor<FileSide>["cannotOpen"] = null): string {
  if (refused !== null) {
    const now = refused.program ? formatVersion(refused.program) : "?", who = refused.where.length === 0 ? "zip 容器" : `${placeSaid(refused.where)}（${refused.who}）`;
    if (refused.where.length === 0 && refused.kind === "unreadable-version") {
      return refused.oldContract !== null
        ? `这个文件是用以前那种整数的契约号存的（契约号 ${refused.oldContract}）。这个程序只读 zip 容器 ${now} 起的文件，以前的整数契约号不认，没有转换，打不开。`
        : `这个文件的清单里没有读得出来的容器的号。这个程序只读 zip 容器 ${now} 起的 .catsup 文件；老程序存的 .catsup 不转换、打不开。`;
    }
    if (refused.kind === "newer-major") return `这个文件是更新的程序存的：${who} 的号是 ${refused.file ? formatVersion(refused.file) : "?"}，这个程序认到 ${now}。要用更新的程序打开。`;
    if (refused.kind === "older-major") return `这个文件是更早的程序存的：${who} 的号是 ${refused.file ? formatVersion(refused.file) : "?"}，这个程序读 ${now}，没有读那一版的转换工具，打不开。`;
    return `这个文件里 ${who} 的内容读不懂${refused.detail !== undefined ? `（${refused.detail}）` : ""}，没有它整份打不开。不替人修。`;
  }
  if (problems.some((p) => p.reason.startsWith(OLD_PROGRAM_REASON))) return "这是老程序（v0.19.114 以前）存的模型，格式和现在的不一样。这个程序不转换、打不开；文件原样留着，没有动。";
  if (problems.some((p) => p.reason.startsWith("not a readable package"))) return "这个文件不是一个读得出来的 .catsup 包。";
  return "这个文件里有这个程序读不懂、又不能丢掉的东西。";
}

const OLD_PROGRAM_REASON = "written by the old program";
/** 老程序存的模型是 glb 容器：开头四个字节 "glTF"。 */
const looksOldProgram = (b: Uint8Array): boolean => b.length >= 4 && b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46;
/** 一路进来经过的每一格连成一句：目录（以 "/" 结尾）直接接上，别的格子后面隔一个冒号。 */
const placeSaid = (parts: readonly string[]): string => parts.reduce((acc, p, i) => acc + p + (p.endsWith("/") || i === parts.length - 1 ? "" : "："), "");
const CARRIED_WHY: Readonly<Record<CarriedEntry["why"], string>> = {
  "unknown-tenant": "这个程序不认识", "unknown-field": "不认识的字段", "older-major": "是更早的大版本存的", "newer-major": "是更新的程序存的",
  "unreadable-version": "它的号读不出来", "unreadable-content": "连它的号都读不出来", "conversion-declined": "没有转换", "needs-not-read-tenant": "它离不了的东西版本不对",
};
/** 带着的单子一次最多列几行。 */
const CARRIED_ROWS = 30;
const bytesSaid = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** 单子上的一行是什么。 */
const itemSaid = (x: CarriedItem): string =>
  x.kind === "not-read-asset" ? `整样没读：${x.why ? CARRIED_WHY[x.why] : "版本不对"}`
  : x.kind === "not-read-property" ? `这个 property 没读：${x.why ? CARRIED_WHY[x.why] : "版本不对"}`
  : x.kind === "column-type" ? `这一列的种类「${x.detail}」这个程序不认识，当成普通的数带着`
  : x.kind === "column-keys" ? `这一列的声明里有这个程序不认识的键（${x.detail}）`
  : x.kind === "field" ? "不认识的字段" : CARRIED_WHY[x.why!];
const itemPlace = (x: CarriedItem): string => placeSaid([...x.where, x.kind === "column-type" || x.kind === "column-keys" ? `列 ${x.name}` : x.name]);
function carriedRow(x: CarriedItem): CarriedRow {
  const head = `${itemSaid(x)} · ${bytesSaid(x.bytes)}`;
  if (x.clean === null) return { id: x.id, label: itemPlace(x), note: "", blocked: `${head} · 列还在用，声明里的这几个键这一版清不了；存的时候原样写回` };
  return { id: x.id, label: itemPlace(x), blocked: null, note: x.cleared ? `${head} · 清掉了、还没存 · 点一下 = 放回去`
    : x.clean === "on-save" ? `${head} · 点一下 = 清掉（存的时候才从文件里拿掉，存之前能放回去）`
    : x.kind === "column-type" ? `${head} · 点一下 = 删掉这一列（一步，能撤销）` : `${head} · 点一下 = 清掉（一步，能撤销）` };
}
/** 带着的一样，给人看的一句：在哪：为什么。 */
const carriedSaid = (e: CarriedEntry): string => `${placeSaid([...e.where, e.name])}：${CARRIED_WHY[e.why]}，带着没读`;
/** 文件比程序新（minor）的一句。 */
const newerSaid = (n: Notice): string => `${placeSaid(n.where) || "zip 容器"}：是更新的一版存的（${n.file ? formatVersion(n.file) : "?"}，这个程序是 ${n.program ? formatVersion(n.program) : "?"}），读了看得懂的`;
/** 作品外面坏了的一样（工作台的一个模块、一个配置组）的一句。 */
/** 列进门时说的事（元婴交的代号 → 一句话）。同一张表的同一列在好几样东西上都有 = 合成一句、写明几样。 */
const MERGE_SAID: Readonly<Record<string, string>> = { all: "都有才算", any: "有一个就算", first: "取第一个", same: "一样才留" };
const GROWN_SAID: Readonly<Record<string, string>> = { empty: "填默认值", neighbour: "跟旁边" };
const DIFFER_SAID: Readonly<Record<string, string>> = { say: "说一声", quiet: "不说" };
/** 修改器的清单里没算的条目为什么没算（修改器系统交的代号 → 一句话；修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）。 */
const MODIFIER_NOT_RUN_SAID: Readonly<Record<string, string>> = { unreadable: "条目读不懂", typeNotKnown: "这个程序没有这一种修改器", versionNotRead: "参数是这个程序读不了的版本写的",
  scopeNotThisProgram: "作用域和这个程序的这一种不一样", geometryTypeNotEaten: "这种几何类型它不管", paramsNotRight: "参数不对" };
function columnNotesSaid(notes: readonly { readonly code: string; readonly [k: string]: string | number }[]): string[] {
  const groups = new Map<string, { n: number; text: string }>();
  for (const x of notes) {
    // 修改器的清单里没算的条目：带着、不算，别的照算（和列的事走同一条进门的路，话分开说）
    if (x.code === "modifierNotRun") {
      const text = `修改器${x.type ? `「${x.type}」` : ""}没算（${MODIFIER_NOT_RUN_SAID[String(x.why)] ?? x.why}），文件里原样留着`, g = groups.get(text);
      if (g) g.n++; else groups.set(text, { n: 1, text });
      continue;
    }
    const col = `${x.domain}.${x.column}`;
    const text = x.code === "truthColumnRestored" ? "文件里没有这一列，照别的列恢复了，存的时候写进文件"
      : x.code === "inheritDefaulted" ? `没写继承规则，照默认补上了（并成一行${MERGE_SAID[String(x.merge)] ?? x.merge}、凭空长出来${GROWN_SAID[String(x.grown)] ?? x.grown}、值不一样${DIFFER_SAID[String(x.differ)] ?? x.differ}），存的时候写进文件`
      : x.code === "inheritNotRecognized" ? "继承规则这个程序不认识，文件里原样留着"
      : x.code === "columnTypeNotKnown" ? `列的种类「${x.type}」这个程序不认识，当成普通的数带着`
      : x.code === "columnKeysCarried" ? `声明里有这个程序不认识的键（${x.keys}），带着没读`
      : x.code;
    const key = `${col}\u0000${text}`, g = groups.get(key);
    if (g) g.n++; else groups.set(key, { n: 1, text: `列 ${col}：${text}` });
  }
  return [...groups.values()].map((g) => (g.n <= 1 ? g.text : g.text.startsWith("修改器") ? `${g.n} 处${g.text}` : `${g.n} 样东西的${g.text}`));
}
const damagedSaid = (p: Problem): string => `${p.at}：读不懂（${p.reason}），没读、照默认，存的时候换成这一版的`;

export function openDocumentLifecycle<Document extends LifecycleDocument>(d: LifecycleDeps<Document>): DocumentLifecycle {
  /** 上一次存成的那一下，没写进文件的格子（那一格里带着版本不对拒读的东西）。 */
  let unwritten: readonly string[] = [];
  /** 开着的那一份。start() 之前 = null。 */
  let cur: DocumentFile<Document> | null = null;
  /** 这一份存过没有（打开的 = 存过）。新建之后一笔没动 = 没存过、而且没改过。 */
  let everSaved = false;
  /** 这一份是从崩溃影子恢复出来的、还没存过：算改过没存。 */
  let restored = false;
  let busy = false, version = 0, noteN = 0, lockFlash = 0;
  /** 同步库的口；家在图库里时最近一次存传上去没有；自动保存数空闲用的「文档上次写的时刻」和它的账。 */
  const lib = d.library ?? null, clock = (): number => (d.now ? d.now() : Date.now());
  let pushed: boolean | null = null, lastWriteAt = 0, autoHoldUntil = 0;
  let autoWrites: { take(): unknown; close(): void } | null = null;
  /** 这一份里有没有带着的东西：装上时、每次看过单子之后数一次。 */
  let anyCarried = false;
  let note: DocumentState["note"] = null;
  const bump = (): void => { version++; };
  const say = (text: string): void => { note = { n: ++noteN, text }; bump(); };
  const report = (what: string, e: unknown): void => { if (d.report) d.report(what, e); else console.error(`${what} failed:`, e); };
  const need = (): DocumentFile<Document> => { if (!cur) throw new Error("document-lifecycle: no document is open (call start() first)"); return cur; };
  const bare = (fileName: string): string => (fileName.toLowerCase().endsWith(d.suffix) ? fileName.slice(0, -d.suffix.length) : fileName);

  /** 注册的目录：savedRev = 上次存成（或者装上）那一刻每个目录的数；shotRev = 崩溃影子上次问「写过没有」那一刻的。 */
  const dirs = d.directories ?? [];
  let savedRev = dirs.map((r) => r.rev()), shotRev = savedRev.slice();
  const dirsChanged = (): boolean => dirs.some((r, i) => r.rev() !== savedRev[i]);
  /** 容器除了三维内核之外转租给谁：工作台、每个注册的目录。 */
  const tenants: readonly ContainerTenant[] = [d.workbenchTenant, ...dirs.map((r) => ({ place: r.dir, client: new DirectoryClient(r.who) }))];
  /** 路径在「包里的整条路径」和「相对那个目录」之间来回。 */
  const within = (r: RegisteredDirectory, files: RegisteredFiles): RegisteredFiles => new Map([...files].map(([p, b]) => {
    if (!p.startsWith(r.dir)) throw new Error(`document-lifecycle: ${JSON.stringify(p)} is not a file under registered directory ${r.dir}`);
    return [p.slice(r.dir.length), b];
  }));
  const whole = (r: RegisteredDirectory, files: RegisteredFiles): RegisteredFiles => new Map([...files].map(([p, b]) => [r.dir + p, b]));
  /** 顺手带上的：工作台的值、注册的目录现在的文件。 */
  const carried = (): TenantValues => ({ [d.workbenchTenant.client.who]: d.workbench(), ...Object.fromEntries(dirs.map((r) => [r.who, r.files().then((f) => within(r, f))])) });
  /** 这一下的缩略图。拍的时候抛了 = 报出去、这一份不放（文件头）。 */
  const shot = (): Thumbnail | null => {
    try { return d.thumbnail?.() ?? null; } catch (e) { report("拍缩略图", e); return null; }
  };
  /** 换了一份文档：每个注册的目录拿到自己那一份（没有、没读 = 空的），从这一刻起算变没变。 */
  const loadDirs = (read: ReadonlyMap<string, unknown> | null): void => {
    for (const r of dirs) { const f = read?.get(r.who) as RegisteredFiles | undefined; r.load(f ? whole(r, f) : new Map()); }
    savedRev = dirs.map((r) => r.rev()); shotRev = savedRev.slice();
  };
  for (const r of dirs) r.listen(() => bump());

  const home = createHome({ home: { kind: "none" }, name: d.defaultName() }, {
    file: d.file, suffix: d.suffix, ask: d.ask,
    ...(lib ? { library: lib } : {}), ...(d.fresh ? { fresh: d.fresh } : {}),
    pin() {
      const f = need(), revs = dirs.map((r) => r.rev()), snap = f.freeze({ tenants: carried(), thumbnail: shot() });
      return {
        bytes: () => packageBytes(snap, d.codec),
        confirm: () => {
          f.confirm(snap); savedRev = revs;
          // 文档里有一格带着版本不对拒读的东西、这一版又往那一格写了：带着的原样留着，这一版写的没进文件。说出来（工作台、注册的目录里拒读的模块不算：那是整个模块照默认）。
          // 整样拒读的东西、拒读的 property 住在元婴里，写不进去，走不到这里；走得到的只有文件夹里这种类型没有的文件、不认识的几何类型的几何。
          const outside = new Set([d.workbenchTenant.place, ...dirs.map((r) => r.dir)]);
          unwritten = snap.skipped().filter((x) => x.where.length > 0 && !outside.has(x.where[0])).map((x) => placeSaid([...x.where, x.place]));
          for (const u of unwritten) console.warn(`not written (the place holds content this program does not read): ${u}`);
        },
        discard: () => f.discard(snap),
      };
    },
    dirty: () => unsaved(),
    blank: () => blank(),
    locked: () => lock.state() === "locked",
    onFileBorn: (h) => lock.keepUnlocked(h),
    onSaved() { everSaved = true; restored = false; shadow?.saved(); bump(); },
    onHome(prev, next) { if (prev.kind === "library" || next.kind === "library") { pushed = null; if (cur) followShadow(); } bump(); },
    onName: bump,
  });
  /** 修改锁：这一份锁着吗，只问它。 */
  const lock = createEditLock({ home: () => home.home });
  /** 改过没存。锁着的时候一律没有（见文件头）。 */
  function unsaved(): boolean { return ((cur?.dirty ?? false) || restored || dirsChanged()) && lock.state() !== "locked"; }
  /** 新建之后一笔没动。 */
  function blank(): boolean { return !!cur && !cur.dirty && !everSaved && !dirsChanged(); }

  /** 崩溃影子。 */
  const shadow = d.crash ? createCrashShadow(d.crash) : null;
  /** 开着的那一份「文档写过没有」的账。 */
  let writes: { take(): unknown; close(): void } | null = null;
  const subject: ShadowSubject = {
    unsaved,
    written: () => {
      const doc = writes !== null && writes.take() !== null, now = dirs.map((r) => r.rev()), dir = now.some((n, i) => n !== shotRev[i]);
      shotRev = now;
      return doc || dir;
    },
    ready: () => !busy && !!cur && !cur.document.gestureOpen,
    bytes: () => packageBytes(need().copy({ tenants: carried() }), d.codec),
    name: () => home.fileName(),
    home: () => (home.home.kind === "file" ? "file" : "none"),
  };
  /** 开着的换了一份：账换成这一份的，告诉崩溃影子（上一份的帧删掉）。 */
  function followShadow(): void {
    writes?.close(); autoWrites?.close();
    writes = cur ? cur.document.subscribeChanges({ json: true, tables: true, blob: true }) : null;
    autoWrites = cur && lib ? cur.document.subscribeChanges({ json: true, tables: true, blob: true }) : null;
    lastWriteAt = clock();
    // 图库里的一份不进崩溃影子的库：同步库在本机的那一份就是影子
    shadow?.follow(cur && home.home.kind !== "library" ? subject : null, { unshot: restored });
  }
  /** 新文档的家：挂着图库 = 等着安家进图库现在开着的夹；没挂 = 还没有家。 */
  const freshHome = (): Home => (lib?.attached() ? { kind: "none", pendingFolder: lib.folder() } : { kind: "none" });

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
    const file = newDocumentFile({ build: d.build(), tenants }, d.manifest);
    const { activePath } = d.seed(file.document);
    const cp = file.document.checkpoint;
    cp.confirm(cp.pin());   // 新建之后一笔没动 = 没改过
    return { file, activePath };
  }
  /** 没读的：一句话里列前几条，每一条另外进控制台。 */
  const unreadSaid = (unread: readonly string[]): string => `有 ${unread.length} 处没读（${unread.slice(0, 2).join("；")}${unread.length > 2 ? "……" : ""}）`;
  const logUnread = (unread: readonly string[]): void => { for (const u of unread) console.info(`not read: ${u}`); };
  /** 换成这一份：收掉装着的、换家、装上。装不上 = 换成一份新文档再抛（页面上不留空）。交回读工作台时没读的。 */
  function install(file: DocumentFile<Document>, h: Home, name: string, how: "fresh" | "opened" | "restored", start: ShowStart, registered: ReadonlyMap<string, unknown> | null = null): readonly string[] {
    d.hide();
    lock.reset();   // 换了一份：上一份的解锁到此为止
    home.load(h, name);
    cur = file; everSaved = how !== "fresh"; restored = how === "restored"; pushed = null; autoHoldUntil = 0;
    loadDirs(registered);
    let unread: readonly string[];
    try { unread = d.show(file.document, start); }
    catch (e) {
      d.hide();
      const f = freshFile();
      home.load({ kind: "none" }, d.defaultName());
      cur = f.file; everSaved = false; restored = false; anyCarried = false;
      loadDirs(null);
      d.show(f.file.document, { activePath: f.activePath });
      followShadow();
      throw e;
    }
    followShadow();
    anyCarried = file.carried().length > 0;
    bump();
    logUnread(unread);
    return unread;
  }
  /** 一份新文档装上。what = 这一下要说的；工作台里有没读的（本机存着的配置）跟在后面说。 */
  function installFresh(what: string | null): void {
    const f = freshFile(), unread = install(f.file, freshHome(), d.defaultName(), "fresh", { activePath: f.activePath });
    if (unread.length) say(`${what ?? "本机存着的配置"}：${unreadSaid(unread)}`);
    else if (what !== null) say(what);
  }

  async function refuse(name: string, problems: readonly Problem[], refused: PackageDoor<FileSide>["cannotOpen"] = null): Promise<OpenOutcome> {
    say(`没打开 ${name}`);
    await d.ask.refused(name, explainRefusal(problems, refused), problems);
    return { k: "refused", name, problems };
  }
  /** how = "restored"：p 是崩溃影子的一帧（没有句柄），装上之后算改过没存。 */
  async function openBytes(p: Picked, how: "opened" | "restored" = "opened", library: string | null = null, asked = false): Promise<OpenOutcome> {
    if (!asked && !(await home.leave(`打开「${p.name}」`))) return { k: "cancelled" };
    if (looksOldProgram(p.bytes)) return refuse(p.name, [{ at: p.name, reason: `${OLD_PROGRAM_REASON} (a glb container, not a zip package)` }]);
    let door: Awaited<ReturnType<typeof inspectPackage<Document>>>;
    try { door = await inspectPackage(await packageSource(p.bytes, d.codec), { build: d.build(), tenants }); }
    catch (e) { return refuse(p.name, [{ at: p.name, reason: `not a readable package: ${messageOf(e)}` }]); }
    if (door.blocking.length) return refuse(p.name, door.blocking, door.cannotOpen);
    const drop = [...new Set(door.droppable.map((x) => x.at))];
    if (drop.length && !(await d.ask.droppable(p.name, door.droppable))) return { k: "cancelled" };
    let file: DocumentFile<Document>;
    try { file = door.open(drop); }
    catch (e) { if (e instanceof OpenRefusedError) return refuse(p.name, e.problems); throw e; }
    const why = d.fits(file.document);
    if (why !== null) return refuse(p.name, [{ at: "workpiece/", reason: why }]);
    const outside = [...door.notices.filter((n) => n.kind === "newer-minor").map(newerSaid), ...door.carried.map(carriedSaid), ...door.damagedElsewhere.map(damagedSaid)];
    // 列进门时元婴说的事（照默认补上的继承规则、带着的不认识的种类和键）：不算「没读」，另说一句；每一条进控制台
    const columns = columnNotesSaid(door.columnNotes);
    for (const c of columns) console.info(`column at the door: ${c}`);
    logUnread(outside);
    const unread = [...outside, ...install(file, library !== null ? { kind: "library", identifier: library } : p.handle ? { kind: "file", handle: p.handle, mtime: p.mtime } : { kind: "none" }, bare(p.name), how, { workbench: door.tenants.get(d.workbenchTenant.client.who) }, door.tenants)];
    say(`${how === "restored" ? "恢复了" : "打开了"} ${p.name}${how === "restored" ? "：还没有家、还没存" : ""}${library !== null ? "：图库里的，改了停一会儿会自己存" : ""}${lock.state() === "locked" ? "：锁着，在这里改了不会存回文件；点「接着改」之后才存得回去" : ""}${drop.length ? `：丢掉了 ${drop.length} 处读不懂的（下次存的时候才从文件里拿掉）` : ""}${unread.length ? `；${unreadSaid(unread)}${door.carried.length ? "；带着的存的时候原样写回，☰ 里「带着的东西…」看得到、清得掉" : ""}` : ""}${columns.length ? `；${columns.slice(0, 2).join("；")}${columns.length > 2 ? `……（共 ${columns.length} 条，都在控制台）` : ""}` : ""}`);
    return { k: "opened", name: p.name, dropped: drop, unread };
  }

  /** 不出声的一件（自动保存、核对云端）：和别的事排队，别的事在做 = 这一拍跳过；出错 = 说一句、报出去。 */
  async function quiet(what: string, fn: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try { await fn(); }
    catch (e) { say(`${what}没做成：${messageOf(e)}`); report(what, e); }
    finally { busy = false; bump(); }
  }
  /** 读图库里的一份、装上（叫的人已经问过能不能离开）。拿不到 = 说一句，开着的不动。 */
  async function openLibraryBytes(identifier: string, fileName: string): Promise<OpenOutcome> {
    let bytes: Uint8Array | null;
    try { bytes = await lib!.read(identifier); }
    catch (e) { say(`没打开 ${fileName}：${messageOf(e)}`); return { k: "cancelled" }; }
    if (!bytes) { say(`没打开 ${fileName}：这台设备上没有这一份，云端现在也拿不到`); return { k: "cancelled" }; }
    return openBytes({ name: fileName, bytes, handle: null, mtime: null }, "opened", identifier, true);
  }
  /** 存完之后：记下传上去没有、说一句；撞上云端、人选了「云端覆盖本地」= 整份重读。silent = 自动保存：存成了不出声。 */
  async function reloadTaken(name: string): Promise<void> {
    const h = home.home;
    if (h.kind !== "library") return;
    const out = await openLibraryBytes(h.identifier, name);
    if (out.k === "opened") say(`${name}：换成了云端的那一版（这台的那一份在图库的备份箱里）`);
  }
  function afterStore(r: SaveOutcome, silent = false): SaveOutcome {
    if (r.k === "stored") { pushed = r.pushed; if (!silent || r.born) say(sayOfSave(r)); else bump(); }
    else if (r.k === "tookCloud") { void exclusiveAfter(() => reloadTaken(r.name)); }
    else say(sayOfSave(r));
    return r;
  }
  /** 手上这一件做完之后接着做一件（busy 还占着的那一拍之后）。 */
  function exclusiveAfter(fn: () => Promise<void>): Promise<void> {
    return Promise.resolve().then(async () => { while (busy) await new Promise((r) => setTimeout(r, 0)); await quiet("重读", fn); });
  }
  const sayOfSave = (r: SaveOutcome): string => {
    switch (r.k) {
      case "blank": return "新的文档，一笔没动：没什么可存";
      case "stored": return `${r.born ? "存进图库了" : "存好了"}：${r.name}${r.pushed ? "，传上去了" : `，在这台设备的图库里，还没传上去${r.why && r.why !== "not-attempted" ? `（${r.why}）` : ""}`}`;
      case "tookCloud": return `${r.name}：换成了云端的那一版（这台的那一份在图库的备份箱里）`;
      case "written": return `存好了：${r.name}${unwritten.length ? `；有 ${unwritten.length} 处没写进去：那一格里是版本不对拒读的内容，原样留着（${unwritten.slice(0, 2).join("；")}${unwritten.length > 2 ? "……" : ""}）` : ""}`;
      case "downloaded": return `存成了 ${r.name}（下载或者分享出去的那一份）`;
      case "locked": return "锁着，没存：一个字节都没写。点「接着改」之后才存得回这个文件；导出一份副本随时可以";
      case "declined": return "没存：文件在外面被改过，没有覆盖";
      case "cancelled": return "没存";
    }
  };

  const self: DocumentLifecycle = {
    state: () => ({ name: home.fileName(), home: home.home.kind, library: !lib ? "off" : lib.attached() ? "attached" : "none", pushed: home.home.kind === "library" ? pushed : null, dirty: unsaved(), blank: blank(), note, lock: lock.state(), lockFlash, carried: anyCarried }),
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
      else if (id === "doc.carried") void self.carriedList();
      else if (id === "doc.unlock") self.unlock();
      else if (id === "doc.lock") void self.lockUp();
      else if (id === "doc.gallery") self.gallery();
      else if (id === "doc.intoGallery") void self.intoGallery();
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
      if (r.k === "locked") lockFlash++;
      return afterStore(r);
    }),
    gallery() { if (!lib) { say("这一页没有图库"); return; } lib.show(); },
    intoGallery: () => exclusive<SaveOutcome | null>("存进图库", async () => {
      if (!lib || !lib.attached()) { say("还没有图库：先在图库页登录网盘，或者选一个本地文件夹当图库"); lib?.show(); return null; }
      if (need().document.gestureOpen) { say("手上的这一步做完再存"); return null; }
      if (home.home.kind === "library") { say("这一份已经在图库里"); return null; }
      return afterStore(await home.intoLibrary(lib.folder()));
    }),
    openFromLibrary: (identifier) => exclusive("打开", async () => {
      if (!lib) { say("这一页没有图库"); return { k: "cancelled" as const }; }
      const fileName = lib.stemOf(identifier) + d.suffix;
      if (!(await home.leave(`打开「${fileName}」`))) return { k: "cancelled" as const };
      return openLibraryBytes(identifier, fileName);
    }),
    async libraryTick() {
      if (!lib || busy || !cur || cur.document.gestureOpen) return;
      if (autoWrites !== null && autoWrites.take() !== null) lastWriteAt = clock();
      const h = home.home;
      if (h.kind === "none") {
        // 等着安家的：改了第一笔就存进图库（空白的不落盘）
        if (h.pendingFolder == null || !lib.attached() || !unsaved() || restored) return;
        if (clock() < autoHoldUntil) return;
        autoHoldUntil = clock() + LIBRARY_AUTOSAVE_IDLE_MS;   // 没成 = 隔这么久再试，不一秒说一次
        await quiet("存进图库", async () => { afterStore(await home.intoLibrary(h.pendingFolder!, { implicit: true })); });
      } else if (h.kind === "library") {
        if (!unsaved() || clock() - lastWriteAt < LIBRARY_AUTOSAVE_IDLE_MS || clock() < autoHoldUntil) return;
        autoHoldUntil = clock() + LIBRARY_AUTOSAVE_IDLE_MS;
        await quiet("自动保存", async () => { afterStore(await home.save({ implicit: true }), true); });
      }
    },
    async libraryFlush() {
      if (!lib || busy || !cur || cur.document.gestureOpen || home.home.kind !== "library" || !unsaved()) return;
      await quiet("自动保存", async () => { afterStore(await home.save({ implicit: true, push: false }), true); });
    },
    libraryAttached() {
      if (lib && lib.attached() && cur && home.home.kind === "none" && !everSaved && !restored && home.home.pendingFolder == null) home.load({ kind: "none", pendingFolder: lib.folder() }, bare(home.fileName()));
      bump();
    },
    libraryMoved(from, to) { home.moved(from, to); },
    libraryGone(identifier) {
      const h = home.home;
      if (h.kind !== "library" || (identifier !== null && h.identifier !== identifier)) { bump(); return; }
      home.release();
      restored = true;   // 图库里的那一份不在了：手上这一份只在内存里，算改过没存（关页会问、崩溃影子会拍）
      followShadow();
      say(`${home.fileName()} 不在图库里了（进了回收站，或者退出了登录）：手上这一份还在，现在还没有家`);
    },
    async libraryRefresh() {
      const h = home.home;
      if (!lib || busy || !cur || h.kind !== "library" || unsaved() || cur.document.gestureOpen) return;
      await quiet("核对云端", async () => {
        if (!(await lib.pull(h.identifier, { dirty: () => home.home !== h || unsaved() }))) return;
        if (home.home !== h) return;
        if (unsaved()) { say(`${home.fileName()}：云端更新的一版拉到这台设备了，手上这一份是在旧的一版上改的、没有换；存的时候会盖掉云端那一版`); return; }   // 换字节的那一瞬间落了笔（窗口很窄）：如实说
        const out = await openLibraryBytes(h.identifier, home.fileName());
        if (out.k === "opened") say(`${home.fileName()}：换成了云端更新的一版`);
      });
    },
    async libraryResolve() {
      await exclusive("处理", async () => {
        const h = home.home;
        if (!lib || h.kind !== "library") { say("开着的这一份不在图库里"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再处理"); return; }
        if (unsaved()) { const r = await home.save({ implicit: true, push: false }); if (r.k !== "stored") { say(`没处理：手上的改动没落进本机（${sayOfSave(r)}）`); return; } }   // 先把手上的落进本机：面里比的是本机那一份
        const r = await lib.resolve(h.identifier);
        if (r.tookCloud) { await openLibraryBytes(h.identifier, home.fileName()); say(r.said); }
        else { say(r.said); }
        pushed = null; bump();
      });
    },
    unlock() {
      if (busy) { say("接着改：上一件事还没做完"); return; }
      if (!lock.unlock()) { say(lock.state() === "unlocked" ? "已经解着" : "这一份不归修改锁管"); return; }
      bump();
      say(`解开了：存得回 ${home.fileName()} 了${unsaved() ? "；锁着时改过的还没存" : ""}。☰ 里「锁上（先不改了）」随时锁回去`);
    },
    async lockUp() {
      await exclusive("锁上", async () => {
        if (lock.state() !== "unlocked") { say(lock.state() === "locked" ? "已经锁着" : "还没有家的文档不归修改锁管：先存成一个文件"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再锁"); return; }
        if (unsaved()) {   // 锁上之前先存好：存成了才锁
          const r = await home.save();
          if (r.k !== "written" && r.k !== "stored") { say(`没锁上：改动没存回去（${sayOfSave(r)}）`); return; }
        }
        lock.lock();
        bump();
        say("锁上了：在这里改了不会存回文件；点「接着改」再存得回去");
      });
    },
    async carriedList() {
      await exclusive("带着的东西", async () => {
        const f = need();
        if (f.document.gestureOpen) { say("手上的这一步做完再看带着的东西"); return; }
        try {
          for (;;) {
            const items = f.carried();
            if (items.length === 0) { say("这一份里没有带着的东西"); return; }
            const id = await d.ask.carried(home.fileName(), items.slice(0, CARRIED_ROWS).map(carriedRow), Math.max(0, items.length - CARRIED_ROWS));
            if (id === null) return;
            const x = items.find((i) => i.id === id);
            if (!x || x.clean === null) continue;
            const at = itemPlace(x);
            if (x.clean === "on-save") {
              if (x.cleared) { f.restoreCarried(id); say(`放回去了：${at}`); }
              else { f.clearCarried(id); say(`清掉了 ${at}：${lock.state() === "locked" ? "锁着，不会存回文件" : "存的时候才从文件里拿掉"}；存之前在「带着的东西…」里放得回去`); }
            } else {
              // 元婴里的：照平常跑成一步。被拒（规矩不过、被门挡了）= 什么都没变，说一句
              try { d.runStep(f.document, x.clean, x.kind === "column-type" ? "删掉不认识的种类的列" : "清掉带着的东西"); say(`${x.kind === "column-type" ? "删掉了" : "清掉了"} ${at}（撤销 = 原样回来）`); }
              catch (e) { say(`没清掉 ${at}：${messageOf(e)}`); }
            }
          }
        } finally { anyCarried = f.carried().length > 0; bump(); }
      });
    },
    async exportCopy() {
      await exclusive("导出一份副本", async () => {
        const f = need();
        if (f.document.gestureOpen) { say("手上的这一步做完再导出"); return; }
        const bytes = await packageBytes(f.copy({ tenants: carried(), thumbnail: shot() }), d.codec);
        const said = await d.deliver(bytes, `${bare(home.fileName())}-${d.stamp()}${d.suffix}`);
        if (said !== null) say(said);
      });
    },
    async rename() {
      await exclusive("改名", async () => {
        if (home.home.kind === "file") { say(`硬盘上的文件在这里改不了名字，去文件管理器里改：${home.fileName()}`); return; }
        const inLibrary = home.home.kind === "library";
        const raw = await d.ask.rename(bare(home.fileName()));
        if (raw === null) return;
        const r = await home.rename(raw);
        say(r.k === "renamed" ? (inLibrary ? `改名了：${r.name}${d.suffix}${r.oldKept ? "；云端旧名字的那一份留着没动" : ""}` : `下次存的名字：${r.name}${d.suffix}`)
          : r.k === "taken" ? "没改名：图库里已经有这个名字" : r.k === "cancelled" ? "没改名" : "名字没变");
      });
    },
    shadowTick: () => shadow?.tick() ?? Promise.resolve(),
    shadowFlush: () => shadow?.flush() ?? Promise.resolve(),
    leftovers: () => shadow?.leftovers() ?? Promise.resolve([]),
    async recover(l) {
      const s = shadow;
      if (!s) return null;
      const r = await exclusive<OpenOutcome>("恢复", async () => {
        const bytes = await s.take(l);
        if (!bytes) { say(`没恢复 ${l.name}：留着的那一份不在了（别的窗口恢复了，或者丢掉了）`); return { k: "cancelled" }; }
        let out: OpenOutcome;
        try { out = await openBytes({ name: l.name, bytes, handle: null, mtime: null }, "restored"); }
        catch (e) { await s.putBack(l, bytes); throw e; }
        if (out.k !== "opened") await s.putBack(l, bytes);
        return out;
      });
      if (r?.k === "opened") await s.flush();   // 取走的那一帧已经不在库里：恢复出来的这一份马上拍一帧
      return r;
    },
    async forget(l) {
      try { await shadow?.discard(l); }
      catch (e) { say(`没丢掉 ${l.name}：${messageOf(e)}`); report("丢掉留着的那一份", e); }
    },
  };
  return self;
}
