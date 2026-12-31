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
//   · 上一个大版本存的、有「读旧 major」的代码的（列的默认值工单第 2 刀，2026-12-17 Claude Opus 5.5）：打开之前问人一次（ask.convert，一次打开合成一个框）。
//     同意 = 转了再开：只在内存里转，不算改过，存的时候才照现在的样子写（锁着照旧不写）。不同意 = 这一份不打开，文件一个字节不动。
//     硬盘上的文件、图库里的一份、崩溃影子恢复、回到文件的样子、换成云端的那一版都走 openBytes 里的这一处。
//     没有人可问（开机回到上次那一份；没递 ask.convert 的宿主，比如 Node.js 里）= 不打开，说一句。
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
//   · 接线的一摊（2026-12-09 Claude Opus 5.5；持久化整理页第五节乙、第七节、第八节）：
//     回到文件的样子（上岸表第 154 件）：重读硬盘上的那个文件 / 图库里存着的那一份，内存里改的丢掉；先问人（回、先导出一份副本再回、取消），不能反悔。
//       锁着、解着都给；硬盘上的文件回去之后锁的样子不变（同一个句柄）。还没有家的没有文件可回。
//     修改锁库的一半（上岸表第 138 件）：图库里的作品锁着没有由同步库答（LibraryLocks，lockByDefault）；「接着改」「存一版再改」「锁上」「存一版」
//       只在人点的那一下叫同步库的口。锁着时一个字节都不写（家的 save 那一道照旧）；同步库那一层自己也拒写（LockedError），是第二片奶酪。
//     加密（上岸表第 139 件）：sealed = 开着的这一份是加密的。图库里的一份由同步库加密（存的时候交明文，同步库照文件现在的样子包壳，手上没口令 = 同步库拒写）；
//       硬盘上的文件、下载、导出一份副本、崩溃影子的那一帧由这里经 d.seal 包成加密的容器——在哪里都只存密文。崩溃影子手上没口令 = 不拍、说一次。
//       导出一份副本：加密的 = 先问要加密的副本（默认）还是明文的副本。加密的文件不存进图库（图库的加密由同步库做：先解除、存进去、在图库里再加密）。
//       口令怎么问、记不记住、验证器在 app 壳（src/app/password-sheet.ts 一带）；这个文件不认识口令。
//     开机回到上次开着的那一份：开着的换成图库里的一份 = 告诉同步库那一侧记下身份（d.library.remember），换成别的 = 记 null；只记图库里的，新建的空文档不记。
//       开机挂上图库之后 reopenLast 照记下的打开（开着的还是那一份一笔没动的新文档才开；加密的、手上没口令 = 不问人，说一句）。
// 「文档」在这里是一个窄的样子（LifecycleDocument：文件那一侧要的三样 + 一步开着没有）；怎么建由总接线递（build）。这个文件不 import document（document 只由总接线装配）。
import { DirectoryClient, DocumentFile, OpenRefusedError, inspectPackage, newDocumentFile, packageBytes, packageSource, type BlobFactories, type Build, type CarriedEntry, type CarriedItem, type ContainerTenant, type Conversion, type FileSide, type Json, type Notice, type PackageDoor, type Problem, type TenantValues, type Thumbnail, type ZipCodec } from "./document-file.ts";
import type { ApiCall } from "../api/index.ts";
import { formatVersion } from "../../backward-compatibility/index.ts";
import { createHome, type Home, type HomePorts, type LibraryPorts, type SaveOutcome } from "./home.ts";
import type { Picked } from "./ports.ts";
import { createEditLock, type LibraryLockState, type LockState } from "./edit-lock.ts";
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
  /** 这一份文档里有没有带着的东西（装上的那一刻、每次看过带着的单子之后各数一次；有 = 大纲窗「资源」页里出「读不了的数据」那一组）。 */
  readonly carried: boolean;
  /** 有没有文件可以回（回到文件的样子）：硬盘上的文件、图库里的一份 = 有；还没有家 = 没有。 */
  readonly revertable: boolean;
  /** 加密：off = 这一页没有加密；sealed = 开着的这一份是加密的；plain = 不是。 */
  readonly crypt: "off" | "sealed" | "plain";
  /** 图库里的一份、同步库管锁：能「存一版」「存一版再改」。 */
  readonly versions: boolean;
}

/** 带着的单子上给人看的一行（文件协议收尾工单第 5 刀）：label = 在哪；note = 是什么、多大、点一下会怎样；blocked = 这一行点不了的原因。 */
/** 「读不了的数据」里的一行（大纲窗那一页照它画）：label = 在哪；note = 是什么、多大、点了会怎样；blocked = 这一版清不了的原因（清不了 = 不是 null）；
 *  cleared = 清掉了、还没存（再点一下 = 放回去）。 */
export interface CarriedRow { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null; readonly cleared: boolean }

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

/** 图库里的作品的锁、存一版（上岸表第 138 件）：同步库那一侧的口。解锁的口只许文档的生命周期在人点的那一下叫。 */
export interface LibraryLocks extends LibraryLockState {
  unlock(identifier: string): Promise<void>;
  lock(identifier: string): Promise<void>;
  /** 存一版：同夹复制一份、生来锁着。交回新那一版的身份；没成 = null（原因由那一侧说）。 */
  saveVersion(identifier: string): Promise<string | null>;
  /** 先存一版，成了才解锁。 */
  saveVersionThenUnlock(identifier: string): Promise<boolean>;
  /** 解锁变了（解、锁、过期、改名）叫 changed（只接一个）。 */
  watch(changed: () => void): void;
}
/** 图库里的作品的加密（上岸表第 139 件）：同步库做，先本机后云端。 */
export interface LibraryCrypt {
  encrypted(identifier: string): Promise<boolean>;
  /** 明文 → 加密。offline = 要在线做；locked = 手上没口令。 */
  encrypt(identifier: string): Promise<"done" | "deferred" | "offline" | "locked">;
  decrypt(identifier: string): Promise<"done" | "offline" | "locked">;
}
/** 加密的容器（上岸表第 139 件）：包、解、问口令。这个文件不认识口令；口令只在 app 壳的内存里。 */
export interface SealPorts {
  /** 这份字节是不是加密的容器。 */
  isContainer(bytes: Uint8Array): Promise<boolean>;
  /** 解开一个加密的容器：先用手上的口令，不对就问人。null = 人取消了。 */
  open(bytes: Uint8Array, fileName: string): Promise<Uint8Array | null>;
  /** 用手上的口令包成加密的容器，不问人。手上没有口令 = null。 */
  pack(plain: Uint8Array, fileName: string): Promise<Uint8Array | null>;
  /** 手上没有口令时问人要（设过图库口令 = 校验）。false = 人取消了。 */
  ensure(): Promise<boolean>;
  /** 手上有没有这一份的口令（不问人；name = 文件名或者图库里的身份）。 */
  has(name: string): boolean;
  /** 要加密一份：手上有口令 = 用它；没有 = 问人（没设过就设一个新的）。null = 人取消了；done(用上了没有)：新设的口令一份都没用上 = 撤掉。 */
  begin(): Promise<{ done(used: boolean): void } | null>;
}

/** 同步库那一侧递给文档的生命周期的口：家要的那几样（LibraryPorts），加上读、快进、叫出冲突面、开图库页。 */
export interface LibraryDeps extends LibraryPorts {
  /** 读图库里的一份（同步库在本机的那一份；本机没有就向云端要；加密的 = 解开的明文，手上没口令先问人）。拿不到 = null；打不开的原因说得出 = 抛一句人话。
   *  quiet = 不问人（开机回到上次那一份）：加密的、手上没口令 = 抛。 */
  read(identifier: string, o?: { readonly quiet?: boolean }): Promise<Uint8Array | null>;
  /** 锁、存一版（上岸表第 138 件）。不给 = 图库里的作品不归锁管。 */
  readonly locks?: LibraryLocks;
  /** 加密（上岸表第 139 件）。不给 = 图库里的作品不能加密。 */
  readonly crypt?: LibraryCrypt;
  /** 开机回到上次开着的那一份：开着的换成图库里的哪一份（null = 换成了别的）。不给 = 不记。 */
  remember?(identifier: string | null): void;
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
  readonly englishUI?: boolean;
  readonly codec: ZipCodec;
  /** 怎么照一批读好的内容建一份文档。每建一份叫一次（每份文档自己的戳的来源）。 */
  build(): Build<Document>;
  /** 内容的字节怎么建回 blob：格式名 → 工厂（绘制工单第 4 刀，2026-12-09；原样递给把元婴和文件库接起来的 DocumentFile）。不给、没登记的格式 = 一段字节。
   *  产品里总接线递画的那一种（ora → 画的包装），这一家不认识。 */
  readonly blobs?: BlobFactories;
  /** 新文件的「约定」和「谁写的」。 */
  readonly manifest: { readonly conventions: Json; readonly writtenBy: string };
  /** 新建：往一份空的文档里放开局的东西（一个编辑器场景、一个根、根里一个方块），交回一开始站在哪一层。放的这一步不进撤销历史。 */
  seed(doc: Document): { readonly activePath: readonly string[] };
  /** 在这一份文档上跑一串命令 = 一步、进撤销（带着的单子上清掉元婴里的东西用）。被拒 = 抛，什么都没变。
   *  叫命令只经 APIRegistry 这一个门（部件引擎工单第 2 刀）：这个文件不认识它，由总接线递。 */
  runStep(doc: Document, commands: readonly ApiCall[], label: string): void;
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
    /** 文件是上一个大版本存的，打开要转换：says = 要转的每一种，一种一段话。true = 转换并打开。不给 = 没有人可问：不打开。 */
    convert?(fileName: string, says: readonly string[]): Promise<boolean>;
    /** 整份拒开：说为什么（why = 给人的一段话，problems = 每一条）。 */
    refused(fileName: string, why: string, problems: readonly Problem[]): Promise<void>;
    /** 改名：问新的名字（now = 现在不带后缀的名字）。null = 取消。 */
    rename(now: string): Promise<string | null>;
    /** 回到文件的样子：问人（changed = 内存里改过）。revert = 回；exportFirst = 先导出一份副本再回；null = 取消。不给 = 直接回。 */
    revert?(fileName: string, changed: boolean): Promise<"revert" | "exportFirst" | null>;
    /** 加密的文档导出一份副本：加密的（默认）还是明文的。null = 取消。不给 = 加密的。 */
    exportForm?(fileName: string): Promise<"sealed" | "plain" | null>;
    /** 解除加密：问人（inLibrary = 图库里的，本机和云端都会变回明文）。不给 = 照做。 */
    decrypt?(fileName: string, inLibrary: boolean): Promise<boolean>;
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
  /** 等到拍缩略图要用的东西齐了（画解开了）。导出一份副本之前等它；存不等（关页那一下的存等不了）。不给 = 不用等。不会 rejected。2026-12-30 Claude Code。 */
  thumbnailReady?(): Promise<void>;
  /** 加密的容器（上岸表第 139 件）。不给 = 这一页没有加密。 */
  readonly seal?: SealPorts;
}

export interface DocumentLifecycle {
  state(): DocumentState;
  /** 开一本账：take() = 上次取过以后 state 变过没有（改过没存那一格跟着文档变的不算，读的人自己听文档）。 */
  cursor(): { take(): boolean; close(): void };
  /** 只有界面才有的动作：doc.gallery（图库页；读不了的数据 2026-12-10 搬进大纲窗，走 carriedRows / carriedToggle）。别的 doc.* 在 API 里（./api.ts 的 doc 模块），不经这里。不认识的 = 抛。 */
  act(id: string): void;
  /** 「接着改」：解开开着的这一份（硬盘上的文件；图库里的作品经同步库）。只许在人的手势里叫（doc.unlock 这个动作）。 */
  unlock(): Promise<void>;
  /** 「存一版再改」：图库里锁着的作品先存一版，成了才解锁。只许在人的手势里叫。 */
  unlockWithVersion(): Promise<void>;
  /** 「存一版」：图库里的作品复制一份（同夹、生来锁着）。 */
  saveVersion(): Promise<void>;
  /** 回到文件的样子（上岸表第 154 件）：问过人之后重读硬盘上的文件 / 图库里存着的那一份。 */
  revert(): Promise<void>;
  /** 加密保护（上岸表第 139 件）。 */
  encrypt(): Promise<void>;
  /** 解除加密。 */
  decrypt(): Promise<void>;
  /** 开机：图库挂上之后，照上次记下的打开图库里的那一份（开着的还是一笔没动的新文档才开；不问人）。 */
  reopenLast(identifier: string): Promise<void>;
  /** 图库那一头给一份加了密、解了密（卡片菜单）：开着的是它 = 跟着改。 */
  libraryCrypt(identifier: string, sealed: boolean): void;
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
  /** 改名。给了 name = 照它改、不问人；没给 = 问人（取消 = 不改）。 */
  rename(name?: string): Promise<void>;
  /** 读不了的数据（2026-12-10 从 ☰ 的面板搬进大纲窗的一页）：这一份里程序没读、原样带着的每一样，一样一行。没开着文档 = 空。 */
  carriedRows(): readonly CarriedRow[];
  /** 清掉这一行（清掉了还没存的 = 放回去）。只许在人的手势里叫。 */
  carriedToggle(id: string): Promise<void>;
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

/** 只有界面才有的两个动作（act 收的）。 */
export const INTERFACE_ACTIONS = ["doc.gallery"] as const;
/** 加密的文档不进图库（图库的加密由同步库做）。 */
const SEALED_NOT_INTO_GALLERY = "加密的文件不存进图库：图库里的加密由图库自己做。要进图库 = 先解除加密、存进图库，再在图库里加密；要留着加密的 = 导出一份副本";
/** 图库里的一份：文档多久没再写才自动存（毫秒；和老程序、画画的无地标准同一个数）。 */
export const LIBRARY_AUTOSAVE_IDLE_MS = 30_000;

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 整份拒开时给人的一段话：为什么打不开。refused = 起头的那一格（容器、内核的号对不上、读不出来、坏了）；没有 = 别的原因。 */
export function explainRefusal(problems: readonly Problem[], refused: PackageDoor<FileSide>["cannotOpen"] = null, englishUI = false): string {
  if (englishUI) {
    if (refused?.kind === "newer-major") return "This project requires a newer version of CatsUp.";
    if (refused?.kind === "older-major" || problems.some(p => p.reason.startsWith(OLD_PROGRAM_REASON))) return "This project uses an unsupported older format. Your file is unchanged.";
    if (problems.some(p => p.reason.startsWith("not a readable package"))) return "This file is not a readable .catsup package.";
    return "CatsUp could not read required project data. Your file is unchanged.";
  }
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
const bytesSaid = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** 单子上的一行是什么。 */
const itemSaid = (x: CarriedItem): string =>
  x.kind === "not-read-asset" ? `整样没读：${x.why ? CARRIED_WHY[x.why] : "版本不对"}`
  : x.kind === "not-read-property" ? `这个 property 没读：${x.why ? CARRIED_WHY[x.why] : "版本不对"}`
  : x.kind === "column-type" ? `这一列的列种类「${x.detail}」这个程序不认识，当成普通的数读、原样写回`
  : x.kind === "column-keys" ? `attributes 块里这一列的声明里有这个程序不认识或者读不了的键（${x.detail}）`
  : x.kind === "field" ? "不认识的字段" : CARRIED_WHY[x.why!];
const itemPlace = (x: CarriedItem): string => placeSaid([...x.where, x.kind === "column-type" || x.kind === "column-keys" ? `列 ${x.name}` : x.name]);
function carriedRow(x: CarriedItem): CarriedRow {
  const head = `${itemSaid(x)} · ${bytesSaid(x.bytes)}`;
  if (x.clean === null) return { id: x.id, label: itemPlace(x), note: head, blocked: "列还在用，声明里的这几个键这一版清不了；存的时候原样写回", cleared: false };
  return { id: x.id, label: itemPlace(x), blocked: null, cleared: !!x.cleared, note: x.cleared ? `${head} · 清掉了、还没存，存之前能放回去`
    : x.clean === "on-save" ? `${head} · 清掉 = 存的时候才从文件里拿掉，存之前能放回去`
    : x.kind === "column-type" ? `${head} · 清掉 = 删掉这一列（一步，能撤销）` : `${head} · 清掉 = 一步，能撤销` };
}
/** 带着的一样，给人看的一句：在哪：为什么。 */
const carriedSaid = (e: CarriedEntry): string => `${placeSaid([...e.where, e.name])}：${CARRIED_WHY[e.why]}，没读、原样写回`;
/** 文件比程序新（minor）的一句。 */
const newerSaid = (n: Notice): string => `${placeSaid(n.where) || "zip 容器"}：是更新的一版存的（${n.file ? formatVersion(n.file) : "?"}，这个程序是 ${n.program ? formatVersion(n.program) : "?"}），读了看得懂的`;
/** 要转的旧 major，一种一段话：哪一种从哪一版到哪一版、改什么（登记转换的那一方写的）。好几样东西要做同一种 = 合成一段、写明几处。 */
export function conversionsSaid(conversions: readonly Conversion[]): string[] {
  const kinds = new Map<string, { n: number; c: Conversion; from: Set<string> }>();
  for (const c of conversions) {
    const key = JSON.stringify([c.who, c.said]), k = kinds.get(key) ?? { n: 0, c, from: new Set<string>() };
    k.n++; k.from.add(formatVersion(c.from)); kinds.set(key, k);
  }
  return [...kinds.values()].map(({ n, c, from }) => `${c.who}（${[...from].join("、")} → ${formatVersion(c.to)}${n > 1 ? `，${n} 处` : ""}）：${c.said}`);
}
/** 列进门时说的事（元婴交的代号 → 一句话）。同一张表的同一列在好几样东西上都有 = 合成一句、写明几样。 */
const MERGE_SAID: Readonly<Record<string, string>> = { all: "都有才算", any: "有一个就算", first: "取第一个", same: "一样才留" };
const GROWN_SAID: Readonly<Record<string, string>> = { default_value: "填默认值", neighbour: "跟旁边" };
const INTERPOLATION_SAID: Readonly<Record<string, string>> = { linear: "按各占多少混", nearest: "取占得最多的" };
const DIFFER_SAID: Readonly<Record<string, string>> = { say: "说一声", quiet: "不说" };
/** 修改器的清单里没算的条目为什么没算（修改器系统交的代号 → 一句话；修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）。 */
const MODIFIER_NOT_RUN_SAID: Readonly<Record<string, string>> = { unreadable: "条目读不懂", typeNotKnown: "这个程序没有这一种修改器", versionNotRead: "参数是这个程序读不了的版本写的",
  scopeNotThisProgram: "作用域和这个程序的这一种不一样", geometryTypeNotEaten: "这种几何类型它不管", paramsNotRight: "参数不对" };
function columnNotesSaid(notes: readonly { readonly code: string; readonly [k: string]: string | number }[]): string[] {
  const groups = new Map<string, { n: number; text: string }>();
  let noDefault = 0;   // 没写 default_value 的列：之前存的文件里每一列都是，整份合成一句（列的默认值工单第 1 刀，2026-12-17）
  for (const x of notes) {
    if (x.code === "defaultValueDefaulted") { noDefault++; continue; }
    // 修改器的清单里没算的条目：带着、不算，别的照算（和列的事走同一条进门的路，话分开说）
    if (x.code === "modifierNotRun") {
      const text = `修改器${x.type ? `「${x.type}」` : ""}没算（${MODIFIER_NOT_RUN_SAID[String(x.why)] ?? x.why}），文件里原样留着`, g = groups.get(text);
      if (g) g.n++; else groups.set(text, { n: 1, text });
      continue;
    }
    const col = `${x.domain}.${x.column}`;
    const text = x.code === "truthColumnRestored" ? "文件里没有这一列，照别的列恢复了，存的时候写进文件"
      : x.code === "inheritDefaulted" ? `没写继承规则，照默认补上了（并成一行${MERGE_SAID[String(x.merge)] ?? x.merge}、凭空长出来${GROWN_SAID[String(x.grown)] ?? x.grown}、值不一样${DIFFER_SAID[String(x.differ)] ?? x.differ}、夹在几个之间${INTERPOLATION_SAID[String(x.interpolation)] ?? x.interpolation}），存的时候写进文件`
      : x.code === "interpolationDefaulted" ? `继承规则里没写夹在几个之间怎么取，照默认补上了（${INTERPOLATION_SAID[String(x.interpolation)] ?? x.interpolation}），存的时候写进文件`
      : x.code === "inheritNotRecognized" ? "继承规则这个程序不认识，文件里原样留着"
      : x.code === "defaultValueNotRecognized" ? "default_value 这个程序不认识，照类型补的那一份办，文件里原样留着"
      : x.code === "columnTypeNotKnown" ? `列种类「${x.type}」这个程序不认识，当成普通的数读、原样写回`
      : x.code === "columnKeysCarried" ? `attributes 块里这一列的声明里有这个程序不认识或者读不了的键（${x.keys}），没读、原样写回`
      : x.code;
    const key = `${col}\u0000${text}`, g = groups.get(key);
    if (g) g.n++; else groups.set(key, { n: 1, text: `列 ${col}：${text}` });
  }
  const said = [...groups.values()].map((g) => (g.n <= 1 ? g.text : g.text.startsWith("修改器") ? `${g.n} 处${g.text}` : `${g.n} 样东西的${g.text}`));
  if (noDefault) said.push(`${noDefault} 列没写 default_value（一格凭空来时填什么），照类型补上了（行号列 −1，别的 0），存的时候写进文件`);
  return said;
}
/** 作品外面坏了的一样（工作台的一个模块、一个配置组）的一句。 */
const damagedSaid = (p: Problem): string => `${p.at}：读不懂（${p.reason}），没读、照默认，存的时候换成这一版的`;

export function openDocumentLifecycle<Document extends LifecycleDocument>(d: LifecycleDeps<Document>): DocumentLifecycle {
  const englishUI = d.englishUI;
  const uiText = (zh: string, en: string): string => englishUI ? en : zh;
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
  /** 加密：开着的这一份是加密的；加密、解除之后还没存（硬盘上的文件、还没有家的 = 存的时候才变）。崩溃影子没口令说过没有。 */
  let sealed = false, sealDirty = false, shadowSealSaid = false;
  const seal = d.seal ?? null;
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
      const target = home.home.kind;
      return {
        bytes: async () => { const plain = await packageBytes(snap, d.codec); return target !== "library" && sealed ? sealPack(plain) : plain; },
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
    onSaved() { everSaved = true; restored = false; sealDirty = false; shadow?.saved(); bump(); },
    onHome(prev, next) {
      if (prev.kind === "library" || next.kind === "library") { pushed = null; if (cur) followShadow(); }
      lib?.remember?.(next.kind === "library" ? next.identifier : null);   // 开机回到上次那一份：只记图库里的
      bump();
    },
    onName: bump,
  });
  /** 修改锁：这一份锁着吗，只问它。图库里的作品由同步库答。 */
  const lock = createEditLock({ home: () => home.home, ...(lib?.locks ? { library: lib.locks } : {}) });
  lib?.locks?.watch(() => bump());
  /** 内存里和文件不一样（不管锁）：回到文件的样子问人时说。 */
  function changedInMemory(): boolean { return (cur?.dirty ?? false) || restored || dirsChanged() || sealDirty; }
  /** 改过没存。锁着的时候一律没有（见文件头）。 */
  function unsaved(): boolean { return changedInMemory() && lock.state() !== "locked"; }
  let sealedSaid = false;
  /** 图库里加密的一份、手上没口令：自动保存不做（同步库会拒写），说一次；改动留在内存里，人按存的时候问口令。 */
  function sealedWithoutPassword(identifier: string): boolean {
    if (!sealed || !seal || seal.has(identifier)) return false;
    if (!sealedSaid) { sealedSaid = true; say(`${home.fileName()} 是加密的，手上没有口令：改动不自动存。按「保存」输口令`); }
    return true;
  }
  /** 包成加密的容器：手上没口令先问人；人不给 = 抛（不写明文）。 */
  async function sealPack(plain: Uint8Array): Promise<Uint8Array> {
    if (!seal) throw new Error("document-lifecycle: the document is sealed but this page has no seal ports");
    let c = await seal.pack(plain, home.fileName());
    if (c === null && (await seal.ensure())) c = await seal.pack(plain, home.fileName());
    if (c === null) throw new Error("这一份是加密的，手上没有口令：没写（不写明文）");
    return c;
  }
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
    bytes: async () => {
      const plain = await packageBytes(need().copy({ tenants: carried() }), d.codec);
      if (!sealed) return plain;
      const c = seal ? await seal.pack(plain, home.fileName()) : null;   // 不问人：手上没口令 = 这一拍不拍（不留明文）
      if (c === null && !shadowSealSaid) { shadowSealSaid = true; say(`${home.fileName()} 是加密的，手上没有口令：崩溃影子不拍（不留明文）。要留住改动请及时存`); }
      return c;
    },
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
    const file = newDocumentFile({ build: d.build(), tenants, ...(d.blobs ? { blobs: d.blobs } : {}) }, d.manifest);
    const { activePath } = d.seed(file.document);
    const cp = file.document.checkpoint;
    cp.confirm(cp.pin());   // 新建之后一笔没动 = 没改过
    return { file, activePath };
  }
  /** 没读的：一句话里列前几条，每一条另外进控制台。 */
  const unreadSaid = (unread: readonly string[]): string => `有 ${unread.length} 处没读（${unread.slice(0, 2).join("；")}${unread.length > 2 ? "……" : ""}）`;
  const logUnread = (unread: readonly string[]): void => { for (const u of unread) console.info(`not read: ${u}`); };
  /** 换成这一份：收掉装着的、换家、装上。装不上 = 换成一份新文档再抛（页面上不留空）。交回读工作台时没读的。 */
  function install(file: DocumentFile<Document>, h: Home, name: string, how: "fresh" | "opened" | "restored", start: ShowStart, registered: ReadonlyMap<string, unknown> | null = null, o: { readonly keepLock?: boolean; readonly sealed?: boolean } = {}): readonly string[] {
    d.hide();
    if (!o.keepLock) lock.reset();   // 换了一份：上一份的解锁到此为止（回到文件的样子 = 同一个文件，锁的样子不变）
    sealed = !!o.sealed; sealDirty = false; shadowSealSaid = false;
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
    say(englishUI ? `Could not open ${name}` : `没打开 ${name}`);
    await d.ask.refused(name, explainRefusal(problems, refused, englishUI), problems);
    return { k: "refused", name, problems };
  }
  /** how = "restored"：p 是崩溃影子的一帧（没有句柄），装上之后算改过没存。 */
  async function openBytes(p: Picked, how: "opened" | "restored" = "opened", library: string | null = null, asked = false, o: { readonly keepLock?: boolean; readonly quiet?: boolean } = {}): Promise<OpenOutcome> {
    if (!asked && !(await home.leave(`打开「${p.name}」`))) return { k: "cancelled" };
    if (looksOldProgram(p.bytes)) return refuse(p.name, [{ at: p.name, reason: `${OLD_PROGRAM_REASON} (a glb container, not a zip package)` }]);
    // 加密的容器（硬盘上的、崩溃影子的那一帧）：先解开（手上的口令不对就问人）；图库里的由同步库解开、交来的是明文，问同步库它是不是加密的
    let isSealed = false;
    if (library !== null) isSealed = (await lib?.crypt?.encrypted(library).catch(() => false)) ?? false;
    else if (seal && (await seal.isContainer(p.bytes))) {
      const plain = await seal.open(p.bytes, p.name);
      if (plain === null) { say(`没打开 ${p.name}：它是加密的，没有口令`); return { k: "cancelled" }; }
      p = { ...p, bytes: plain }; isSealed = true;
    }
    let door: Awaited<ReturnType<typeof inspectPackage<Document>>>;
    const inspect = async (consented: boolean): Promise<typeof door> => inspectPackage(await packageSource(p.bytes, d.codec), { build: d.build(), tenants, ...(d.blobs ? { blobs: d.blobs } : {}) }, { consented });
    const notPackage = (e: unknown): Promise<OpenOutcome> => refuse(p.name, [{ at: p.name, reason: `not a readable package: ${messageOf(e)}` }]);
    try { door = await inspect(false); } catch (e) { return notPackage(e); }
    if (door.needsConsent.length) {
      if (o.quiet || !d.ask.convert) { say(`没打开 ${p.name}：它是上一个大版本存的，打开要先转换，得有人点头${o.quiet ? "；从图库里点开它会问" : ""}`); return { k: "cancelled" }; }
      if (!(await d.ask.convert(p.name, conversionsSaid(door.needsConsent)))) { say(`没打开 ${p.name}：没有转换，文件没动`); return { k: "cancelled" }; }
      try { door = await inspect(true); } catch (e) { return notPackage(e); }
    }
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
    const unread = [...outside, ...install(file, library !== null ? { kind: "library", identifier: library } : p.handle ? { kind: "file", handle: p.handle, mtime: p.mtime } : { kind: "none" }, bare(p.name.replace(/\.zip$/i, "")), how, { workbench: door.tenants.get(d.workbenchTenant.client.who) }, door.tenants, { ...o, sealed: isSealed })];
    say(`${how === "restored" ? "恢复了" : uiText("打开了", "Opened")} ${p.name}${isSealed ? "（加密的）" : ""}${how === "restored" ? "：还没有家、还没存" : ""}${library !== null ? "：图库里的，改了停一会儿会自己存" : ""}${lock.state() === "locked" ? "：锁着，在这里改了不会存回文件；点「接着改」之后才存得回去" : ""}${drop.length ? `：丢掉了 ${drop.length} 处读不懂的（下次存的时候才从文件里拿掉）` : ""}${door.converted.length ? "：转换成了这一版的格式（文件还是原来的样子，下次存的时候才写成新的）" : ""}${unread.length ? `；${unreadSaid(unread)}${door.carried.length ? "；没读的存的时候原样写回，大纲「资源」页的「读不了的数据」那一页看得到、清得掉" : ""}` : ""}${columns.length ? `；${columns.slice(0, 2).join("；")}${columns.length > 2 ? `……（共 ${columns.length} 条，都在控制台）` : ""}` : ""}`);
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
  async function openLibraryBytes(identifier: string, fileName: string, o: { readonly quiet?: boolean } = {}): Promise<OpenOutcome> {
    let bytes: Uint8Array | null;
    try { bytes = await lib!.read(identifier, o.quiet ? { quiet: true } : {}); }
    catch (e) { say((englishUI ? `Could not open ${fileName}: ${messageOf(e)}` : `没打开 ${fileName}：${messageOf(e)}`)); return { k: "cancelled" }; }
    if (!bytes) { say(`没打开 ${fileName}：这台设备上没有这一份，云端现在也拿不到`); return { k: "cancelled" }; }
    return openBytes({ name: fileName, bytes, handle: null, mtime: null }, "opened", identifier, true, o);
  }
  /** 图库里本机的那一份已经换成了云端的，却没打开（转换没点头、打不开）：手上还是换之前的那一份。如实说。 */
  const keptOld = (name: string): void => say(`${name}：这台设备的图库里已经是云端的那一版，但是没打开它；手上这一份还是之前的，存的时候会盖掉云端那一版`);
  /** 导出一份副本；交回交出去了没有（人取消了 = false）。加密的先问要加密的还是明文的。 */
  async function exportInner(): Promise<boolean> {
    await d.thumbnailReady?.();   // 刚打开就导出：画还在解开，这时拍的封面没有贴图
    const f = need();
    if (f.document.gestureOpen) { say(uiText("手上的这一步做完再导出", "Finish the current step before exporting")); return false; }
    let bytes = await packageBytes(f.copy({ tenants: carried(), thumbnail: shot() }), d.codec), name = `${bare(home.fileName())}-${d.stamp()}${d.suffix}`;
    let form: "sealed" | "plain" | null = null;
    if (sealed) {
      form = d.ask.exportForm ? await d.ask.exportForm(home.fileName()) : "sealed";
      if (form === null) return false;
      if (form === "sealed") { bytes = await sealPack(bytes); name += ".zip"; }
    }
    const said = await d.deliver(bytes, name);
    if (said === null) return false;
    say(form === "sealed" ? `${said}（加密的：要口令才打得开，7-Zip 输口令也能开）` : form === "plain" ? `${said}（明文的：谁拿到都能看）` : said);
    return true;
  }
  /** 存完之后：记下传上去没有、说一句；撞上云端、人选了「云端覆盖本地」= 整份重读。silent = 自动保存：存成了不出声。 */
  async function reloadTaken(name: string): Promise<void> {
    const h = home.home;
    if (h.kind !== "library") return;
    const out = await openLibraryBytes(h.identifier, name);
    if (out.k === "opened") say(`${name}：换成了云端的那一版（这台的那一份在图库的备份箱里）`); else keptOld(name);
  }
  function afterStore(r: SaveOutcome, silent = false): SaveOutcome {
    if (r.k === "stored") { pushed = r.pushed; if (!silent || r.born) say(sayOfSave(r)); else bump(); }
    else if (r.k === "tookCloud") { void exclusiveAfter(() => reloadTaken(r.name)); }
    else say(sayOfSave(r));
    return r;
  }
  /** 手上这一件做完之后接着做一件（busy 还占着的那一拍之后）。 */
  function exclusiveAfter(fn: () => Promise<void>): Promise<void> {
    return Promise.resolve().then(async () => { while (busy) await new Promise((r) => setTimeout(r, 0)); await quiet(uiText("重读", "Reload"), fn); });
  }
  const sayOfSave = (r: SaveOutcome): string => {
    switch (r.k) {
      case "blank": return uiText("新的文档，一笔没动：没什么可存", "Make a change before saving");
      case "stored": return `${r.born ? "存进图库了" : uiText("存好了", "Saved")}：${r.name}${r.pushed ? "，传上去了" : `，在这台设备的图库里，还没传上去${r.why && r.why !== "not-attempted" ? `（${r.why}）` : ""}`}`;
      case "tookCloud": return `${r.name}：换成了云端的那一版（这台的那一份在图库的备份箱里）`;
      case "written": return (englishUI ? `Saved: ${r.name}${unwritten.length ? `；有 ${unwritten.length} 处没写进去：那一格里是版本不对拒读的内容，原样留着（${unwritten.slice(0, 2).join("；")}${unwritten.length > 2 ? "……" : ""}）` : ""}` : `存好了：${r.name}${unwritten.length ? `；有 ${unwritten.length} 处没写进去：那一格里是版本不对拒读的内容，原样留着（${unwritten.slice(0, 2).join("；")}${unwritten.length > 2 ? "……" : ""}）` : ""}`);
      case "downloaded": return englishUI ? `Saved a copy of ${r.name}` : `存成了 ${r.name}（下载或者分享出去的那一份）`;
      case "locked": return "锁着，没存：一个字节都没写。点「接着改」之后才存得回这个文件；导出一份副本随时可以";
      case "declined": return "没存：文件在外面被改过，没有覆盖";
      case "cancelled": return uiText("没存", "Not saved");
    }
  };

  const self: DocumentLifecycle = {
    state: () => ({ name: home.fileName(), home: home.home.kind, library: !lib ? "off" : lib.attached() ? "attached" : "none", pushed: home.home.kind === "library" ? pushed : null, dirty: unsaved(), blank: blank(), note, lock: lock.state(), lockFlash, carried: anyCarried,
      revertable: home.home.kind !== "none", crypt: !seal ? "off" : sealed ? "sealed" : "plain", versions: home.home.kind === "library" && !!lib?.locks?.byDefault() }),
    cursor() {
      let seen = version, open = true;
      return { take() { if (!open || seen === version) return false; seen = version; return true; }, close() { open = false; } };
    },
    act(id) {
      if (id === "doc.gallery") self.gallery();
      else throw new Error(`document-lifecycle: no interface action "${id}"`);
    },
    start() { if (cur) throw new Error("document-lifecycle: already started"); installFresh(null); },
    async newDocument() {
      await exclusive(uiText("新建", "New"), async () => {
        if (!(await home.leave("新建一份文档"))) return;
        installFresh(uiText("新的文档", "New project"));
      });
    },
    async open() {
      // 先选文件（人的手势还在），再问要不要丢掉没存的。选文件的那一段不占着「同一时间只做一件」：
      //   有的浏览器人取消了选文件什么都不说，占着的话后面的动作会一直被挡住。
      if (busy) { say("打开：上一件事还没做完"); return null; }
      let p: Picked | null;
      try { p = await d.file.pickOpen(); }
      catch (e) { say((englishUI ? `Could not open: ${messageOf(e)}` : `打开没做成：${messageOf(e)}`)); report(uiText("打开", "Open"), e); return null; }
      return p ? exclusive(uiText("打开", "Open"), () => openBytes(p!)) : { k: "cancelled" as const };
    },
    openPicked: (p) => exclusive(uiText("打开", "Open"), () => openBytes(p)),
    save: () => exclusive<SaveOutcome | null>(uiText("保存", "Save"), async () => {
      if (need().document.gestureOpen) { say(uiText("手上的这一步做完再存", "Finish the current step before saving")); return null; }
      if (sealed && home.home.kind === "none" && lib?.attached()) { say(SEALED_NOT_INTO_GALLERY); return null; }
      if (home.home.kind === "library" && sealed && seal && !seal.has(home.home.identifier) && !(await seal.ensure())) { say("没存：这一份是加密的，没有口令（不写明文）"); return null; }
      const r = await home.save();
      if (r.k === "locked") lockFlash++;
      return afterStore(r);
    }),
    gallery() { if (!lib) { say("这一页没有图库"); return; } lib.show(); },
    intoGallery: () => exclusive<SaveOutcome | null>("存进图库", async () => {
      if (!lib || !lib.attached()) { say("还没有图库：先在图库页登录网盘，或者选一个本地文件夹当图库"); lib?.show(); return null; }
      if (need().document.gestureOpen) { say(uiText("手上的这一步做完再存", "Finish the current step before saving")); return null; }
      if (home.home.kind === "library") { say("这一份已经在图库里"); return null; }
      if (sealed) { say(SEALED_NOT_INTO_GALLERY); return null; }
      return afterStore(await home.intoLibrary(lib.folder()));
    }),
    openFromLibrary: (identifier) => exclusive(uiText("打开", "Open"), async () => {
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
        if (h.pendingFolder == null || !lib.attached() || !unsaved() || restored || sealed) return;   // 加密的不自动存进图库
        if (clock() < autoHoldUntil) return;
        autoHoldUntil = clock() + LIBRARY_AUTOSAVE_IDLE_MS;   // 没成 = 隔这么久再试，不一秒说一次
        await quiet("存进图库", async () => { afterStore(await home.intoLibrary(h.pendingFolder!, { implicit: true })); });
      } else if (h.kind === "library") {
        if (!unsaved() || clock() - lastWriteAt < LIBRARY_AUTOSAVE_IDLE_MS || clock() < autoHoldUntil) return;
        if (sealedWithoutPassword(h.identifier)) return;
        autoHoldUntil = clock() + LIBRARY_AUTOSAVE_IDLE_MS;
        await quiet("自动保存", async () => { afterStore(await home.save({ implicit: true }), true); });
      }
    },
    async libraryFlush() {
      if (!lib || busy || !cur || cur.document.gestureOpen || home.home.kind !== "library" || !unsaved() || sealedWithoutPassword(home.home.identifier)) return;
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
      home.release();   // 换家的那一下告诉同步库那一侧：开机不再回到它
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
        if (out.k === "opened") say(`${home.fileName()}：换成了云端更新的一版`); else keptOld(home.fileName());
      });
    },
    async libraryResolve() {
      await exclusive("处理", async () => {
        const h = home.home;
        if (!lib || h.kind !== "library") { say("开着的这一份不在图库里"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再处理"); return; }
        if (unsaved()) { const r = await home.save({ implicit: true, push: false }); if (r.k !== "stored") { say(`没处理：手上的改动没落进本机（${sayOfSave(r)}）`); return; } }   // 先把手上的落进本机：面里比的是本机那一份
        const r = await lib.resolve(h.identifier);
        if (r.tookCloud) { const out = await openLibraryBytes(h.identifier, home.fileName()); if (out.k === "opened") say(r.said); else keptOld(home.fileName()); }
        else { say(r.said); }
        pushed = null; bump();
      });
    },
    async unlock() {
      if (busy) { say("接着改：上一件事还没做完"); return; }
      const h = home.home;
      if (h.kind === "library") {   // 图库里的作品：同步库记这一枚解锁（这台设备、一天，一直在改就一直往后推）
        if (lock.state() !== "locked" || !lib?.locks) { say(lock.state() === "unlocked" ? "已经解着" : "这一份不归修改锁管"); return; }
        await exclusive("接着改", async () => { await lib.locks!.unlock(h.identifier); });
        if (lock.state() !== "unlocked") return;
        say(`解开了：改了会自己存进图库${unsaved() ? "；锁着时改过的停一会儿就存" : ""}。一天不动自己锁回去；☰ 里「锁上（先不改了）」随时锁回去`);
        return;
      }
      if (!lock.unlock()) { say(lock.state() === "unlocked" ? "已经解着" : "这一份不归修改锁管"); return; }
      bump();
      say(`解开了：存得回 ${home.fileName()} 了${unsaved() ? "；锁着时改过的还没存" : ""}。☰ 里「锁上（先不改了）」随时锁回去`);
    },
    async unlockWithVersion() {
      await exclusive("存一版再改", async () => {
        const h = home.home;
        if (h.kind !== "library" || !lib?.locks || lock.state() !== "locked") { say("只有图库里锁着的作品能「存一版再改」"); return; }
        if (!(await lib.locks.saveVersionThenUnlock(h.identifier))) { say("没解开：那一版没存成"); return; }
        bump();
        say(`存了一版、解开了：${home.fileName()} 改了会自己存进图库，存下的那一版在图库里这一份的「+」下面`);
      });
    },
    async saveVersion() {
      await exclusive("存一版", async () => {
        const h = home.home;
        if (h.kind !== "library" || !lib?.locks) { say("只有图库里的作品能存一版"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再存一版"); return; }
        if (unsaved()) { const r = await home.save({ implicit: true, push: false }); if (r.k !== "stored") { say(`没存一版：手上的改动没落进本机（${sayOfSave(r)}）`); return; } }   // 存的是存下来的样子：手上的先落
        const v = await lib.locks.saveVersion(h.identifier);
        if (v !== null) say(`存了一版：${lib.stemOf(v)}（锁着，在图库里这一份的「+」下面）`);
      });
    },
    async lockUp() {
      await exclusive(uiText("锁上", "Lock"), async () => {
        if (lock.state() !== "unlocked") { say(lock.state() === "locked" ? "已经锁着" : "还没有家的文档不归修改锁管：先存成一个文件"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再锁"); return; }
        if (unsaved()) {   // 锁上之前先存好：存成了才锁
          const r = await home.save();
          if (r.k !== "written" && r.k !== "stored") { say(`没锁上：改动没存回去（${sayOfSave(r)}）`); return; }
        }
        const h = home.home;
        if (h.kind === "library") await lib!.locks!.lock(h.identifier); else lock.lock();
        bump();
        say(h.kind === "library" ? "锁上了：在这里改了不会存进图库；点「接着改」再存得进去" : "锁上了：在这里改了不会存回文件；点「接着改」再存得回去");
      });
    },
    async revert() {
      await exclusive("回到文件的样子", async () => {
        const h = home.home;
        if (h.kind === "none") { say("这一份还没有文件可以回：先存成一个文件，或者存进图库"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再回"); return; }
        const pick = d.ask.revert ? await d.ask.revert(home.fileName(), changedInMemory()) : "revert";
        if (pick === null) return;
        if (pick === "exportFirst" && !(await exportInner())) { say("没回：副本没交出去，开着的这一份没动"); return; }
        if (home.home !== h) return;
        let out: OpenOutcome;
        if (h.kind === "file") {
          const file = await h.handle.getFile();
          out = await openBytes({ name: h.handle.name, bytes: new Uint8Array(await file.arrayBuffer()), handle: h.handle, mtime: file.lastModified || null }, "opened", null, true, { keepLock: true });
        } else out = await openLibraryBytes(h.identifier, home.fileName());
        if (out.k === "opened") say(`回到了文件的样子：${out.name}${pick === "exportFirst" ? "（之前的样子导出了一份副本）" : ""}`);
      });
    },
    async encrypt() {
      await exclusive("加密保护", async () => {
        if (!seal) { say("这一页没有加密"); return; }
        if (sealed) { say("这一份已经是加密的"); return; }
        const h = home.home;
        if (h.kind === "none" && lib?.attached()) { say("先存进图库（改一笔就会自己存进去），再在图库里加密"); return; }
        if (need().document.gestureOpen) { say("手上的这一步做完再加密"); return; }
        if (h.kind === "library" && !lib?.crypt) { say("这个图库不能加密"); return; }
        const pw = await seal.begin();
        if (!pw) { say("没加密：没有口令"); return; }
        let used = false;
        try {
          if (h.kind === "library") {
            if (unsaved()) { const r = await home.save({ implicit: true, push: false }); if (r.k !== "stored") { say(`没加密：手上的改动没落进本机（${sayOfSave(r)}）`); return; } }   // 同步库加密的是存下来的那一份
            const r = await lib!.crypt!.encrypt(h.identifier);
            if (r === "offline") { say("没加密：加密要在线做（云端那一份也要一起换），联网、登录之后再试"); return; }
            if (r === "locked") { say("没加密：手上没有口令"); return; }
            used = true; sealed = true;
            say(r === "deferred" ? `加密了 ${home.fileName()}：本机这一份只存密文，云端那一份稍后换` : `加密了 ${home.fileName()}：本机和云端都只存密文`);
          } else {
            used = true; sealed = true; sealDirty = true;
            say(h.kind === "file" ? `加密了：${lock.state() === "locked" ? "解开、" : ""}存的时候整份文件写成加密的` : "加密了：存的、导出的都是加密的");
          }
        } finally { pw.done(used); bump(); }
      });
    },
    async decrypt() {
      await exclusive("解除加密", async () => {
        if (!seal || !sealed) { say("这一份没有加密"); return; }
        const h = home.home;
        if (need().document.gestureOpen) { say("手上的这一步做完再解除"); return; }
        if (d.ask.decrypt && !(await d.ask.decrypt(home.fileName(), h.kind === "library"))) return;
        if (h.kind === "library") {
          if (!lib?.crypt) { say("这个图库不能解除加密"); return; }
          if (unsaved()) { const r = await home.save({ implicit: true, push: false }); if (r.k !== "stored") { say(`没解除：手上的改动没落进本机（${sayOfSave(r)}）`); return; } }
          let r = await lib.crypt.decrypt(h.identifier);
          if (r === "locked" && (await seal.ensure())) r = await lib.crypt.decrypt(h.identifier);
          if (r === "offline") { say("没解除：解除加密要在线做，联网、登录之后再试"); return; }
          if (r === "locked") { say("没解除：没有口令"); return; }
          sealed = false;
          say(`解除了加密：${home.fileName()} 本机和云端都变回明文`);
        } else {
          sealed = false; sealDirty = true;
          say("解除了加密：下次存的时候写成明文");
        }
        bump();
      });
    },
    libraryCrypt(identifier, v) {
      const h = home.home;
      if (h.kind !== "library" || h.identifier !== identifier || sealed === v) return;
      sealed = v; sealedSaid = false; bump();
    },
    async reopenLast(identifier) {
      if (!lib || !lib.attached() || busy || !cur || !blank() || home.home.kind !== "none") return;
      await exclusive("回到上次开着的那一份", async () => {
        if (!(await lib.occupied(identifier).catch(() => true))) { lib.remember?.(null); return; }   // 不在了（进了回收站、改了名）：不再记
        const out = await openLibraryBytes(identifier, lib.stemOf(identifier) + d.suffix, { quiet: true });
        if (out.k === "opened") say(`回到上次开着的 ${out.name}${lock.state() === "locked" ? "：锁着，点「接着改」才存得进去" : ""}`);
      });
    },
    carriedRows() { return cur ? cur.carried().map(carriedRow) : []; },
    async carriedToggle(id) {
      await exclusive("清掉读不了的数据", async () => {
        const f = need();
        if (f.document.gestureOpen) { say("手上的这一步做完再清"); return; }
        try {
          const x = f.carried().find((i) => i.id === id);
          if (!x || x.clean === null) return;
          const at = itemPlace(x);
          if (x.clean === "on-save") {
            if (x.cleared) { f.restoreCarried(id); say(`放回去了：${at}`); }
            else { f.clearCarried(id); say(`清掉了 ${at}：${lock.state() === "locked" ? "锁着，不会存回文件" : "存的时候才从文件里拿掉"}；存之前在大纲「资源」页的「读不了的数据」里放得回去`); }
          } else {
            // 元婴里的：照平常跑成一步。被拒（规矩不过、被门挡了）= 什么都没变，说一句
            try { d.runStep(f.document, x.clean, x.kind === "column-type" ? "删掉列种类不认识的列" : "清掉不认识或者读不了的数据"); say(`${x.kind === "column-type" ? "删掉了" : "清掉了"} ${at}（撤销 = 原样回来）`); }
            catch (e) { say(`没清掉 ${at}：${messageOf(e)}`); }
          }
        } finally { anyCarried = f.carried().length > 0; bump(); }
      });
    },
    async exportCopy() { await exclusive(uiText("导出一份副本", "Export a copy"), async () => { await exportInner(); }); },
    async rename(name) {
      await exclusive(uiText("改名", "Rename"), async () => {
        if (home.home.kind === "file") { say(`硬盘上的文件在这里改不了名字，去文件管理器里改：${home.fileName()}`); return; }
        const inLibrary = home.home.kind === "library";
        const raw = name !== undefined ? name : await d.ask.rename(bare(home.fileName()));
        if (raw === null) return;
        const r = await home.rename(raw);
        say(r.k === "renamed" ? (inLibrary ? `改名了：${r.name}${d.suffix}${r.oldKept ? "；云端旧名字的那一份留着没动" : ""}` : (englishUI ? `Next save: ${r.name}${d.suffix}` : `下次存的名字：${r.name}${d.suffix}`))
          : r.k === "taken" ? "没改名：图库里已经有这个名字" : r.k === "cancelled" ? "没改名" : "名字没变");
      });
    },
    shadowTick: () => shadow?.tick() ?? Promise.resolve(),
    shadowFlush: () => shadow?.flush() ?? Promise.resolve(),
    leftovers: () => shadow?.leftovers() ?? Promise.resolve([]),
    async recover(l) {
      const s = shadow;
      if (!s) return null;
      const r = await exclusive<OpenOutcome>(uiText("恢复", "Restore"), async () => {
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
