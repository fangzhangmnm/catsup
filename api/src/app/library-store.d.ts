import { requestStoragePersistence } from "@internal/store";
import type { Store, DocKind, StoreUI } from "@internal/store";
export declare const DOC_KINDS: readonly DocKind[];
/** 加密件的封面：明文的包 → 包里那张缩略图的字节（没有、不是 zip 包 = null = 外壳里那一格空着）。 */
export declare function peekOfPackage(plain: Blob): Promise<Uint8Array | null>;
export declare const auth: import("@internal/store").OneDriveAuth;
/** 问云端一次、真走一趟网（闸门「离线继续」期间静默再试用）：名字不存在 = 云端答了，也算通；不通 = 抛。不经同步库：选了离线时同步库不出网。 */
export declare function cloudReachable(): Promise<void>;
/** 开头的字节像不像一份模型：zip 包或者 glb 容器。 */
export declare function looksLikeModel(head: Uint8Array): boolean;
interface FolderEntryLike {
    label?: string;
    dbId: string;
    handle?: unknown;
}
/** 同步库的界面包（src/app/library-store-ui.ts）：建库之前递一次。这个文件不 import 它（界面包要用这里的东西）。 */
export declare function setStoreUi(ui: StoreUI): void;
/** 现在挂着哪一种家：没有 / 网盘 / 本地文件夹。 */
export declare function libraryKind(): "none" | "cloud" | "folder";
export declare function library(): Store | null;
export declare function requireLibrary(): Store;
export declare function folderLabel(): string | null;
export declare function folderOnline(): boolean;
export declare function setFolderOnline(v: boolean): void;
/** 缩略图这类按家分的东西用：同名的模型在两个家是两份。 */
export declare function libraryId(): string;
/** 这个家现在传得上去吗：文件夹 = 有权限；网盘 = 登录了、有网、人没选离线。 */
export declare function canPushNow(): boolean;
/** 开着的是图库里的哪一份（云端那一份没了时，同步库的收敛不碰它）。 */
export declare function setActiveIdentifier(identifier: string | null): void;
/** 图库口令的验证器接上了没有（没挂图库 = 立刻）。问口令、第一次加密之前先等它（不然会把真的验证器当成没设过）。 */
export declare function verifierReady(): Promise<void>;
/** 挂上网盘这一个家（已经挂着网盘 = 原样交回）。挂着文件夹时不许叫：换家走刷新。 */
export declare function attachCloud(): Store;
/** 开机挂上文件夹这一个家（online = 权限在不在）。 */
export declare function attachFolder(entry: FolderEntryLike, online: boolean): Store;
/** 放掉同步库的实例（还原出厂之前）。之后只能刷新。 */
export declare function disposeLibrary(): Promise<void>;
export { requestStoragePersistence };
export { LockedError, StarredError } from "@internal/store";
export { wipeAppNamespace, scanAppNamespace } from "@internal/store";
export type { Store };
export type { StoreUI, StoreTextKey, StoreTextParams, ResolveChoice, Item, SyncState } from "@internal/store";
