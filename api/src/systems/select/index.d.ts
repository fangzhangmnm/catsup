import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../api/index.ts";
import { type ActiveSelection } from "../../document-model/geometry-type/index.ts";
import type { PickHit } from "../pick/index.ts";
type Vec3 = PickHit["at"];
export type SelectMode = "replace" | "toggle";
/** 画的时候要的选区（交给 src/workpiece-view selectionMarks）：读不出这个编辑器场景 = null。
 *  parts = selected 里这一层的直接部件。别的层的选区留在数据里、不标，回到那一层照原样：画着的和命令动的是同一批
 *  （2026-12-07 Claude Fable 5.2；user：「不清，只是不看。保留，回来的时候还是一样」。原来别的层选着的部件也标，命令却不管它们）。
 *  换层不写选区：每一层各记各的（部件的在 view_layer.selected，图元的在那个定义的 selected 列）。
 *  这一层走不通（active_path 断了）= 图元的行都是空的。 */
export declare function selectionView(reader: AssetReader, scene: Guid, layerPath: readonly string[]): {
    parts: readonly (readonly string[])[];
    layerPath: readonly string[];
    face: number[];
    edge: number[];
    point: number[];
    active: ActiveSelection | null;
} | null;
export declare function clickCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], hit: PickHit | null, mode: SelectMode): readonly ApiCall[];
/** 点在已经选着的这一层自己的图元上、不按修饰键 → 要跑的命令：选区不变，点中的那一个成为 Active Selection（上岸表第 126 件，user 2026-12-02「同意」；
 *  Blender 的 EDBM_select_pick 里点中已经选着的也成为 Active）。点中这一层已经选着的直接部件 = 它成为 view_layer.active（UX 表第 42 件）。已经是它、没选着 = 空。 */
export declare function activeCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], hit: PickHit): readonly ApiCall[];
/** 全选 / 全不选 / 反选 → 要跑的命令（2026-11-29 Claude Opus 5.5；键表 select.all / select.none / select.invert：Ctrl+A、Alt+A、Ctrl+I，自由建模里 A）。
 *  范围 = 这一层：这一层自己的点 / 边 / 面三张表里活着的行，加上这一层的直接部件（view_layer.selected）；别的层的选区一律不碰。
 *  canSelect(路径) = 那一个摆放选不选得中（调的人照摆放表 src/derived-data/placements 答：画着并且能选）；这一层自己选不中 = 它的图元不选，选不中的直接部件不选。
 *  全不选、反选清掉选着的不看 canSelect（清不受锁的拦）。 */
export declare function wholeLayerCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], op: "all" | "none" | "invert", canSelect: (path: readonly string[]) => boolean): readonly ApiCall[];
/** 选当前层级下所有同一定义（这一层里和 part 摆同一个定义的直接部件）→ 要跑的命令（UX 表第 69 件；名字 user 12-06 定；user 2026-12-02「对parts，双击是选同一个定义的本编辑层的全部parts」；2026-12-06 Claude Opus 5.5）。
 *  范围 = 这一层的直接部件，别的层的选区、这一层的图元一律不碰。canSelect(路径) = 那一个部件选不选得中（叫的人照吸附的世界或者摆放表答；藏着的、锁定了选择的不选）。
 *  mode：replace = 这一层选着的直接部件换成这几个；add = 加上；remove = 去掉。active：replace / add = part（选得中才是），remove = 原来的 active 被去掉就清空。
 *  part 不是这一层的直接部件、这一层的清单读不出 = 空（什么都不变）。 */
export declare function sameAssetCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string, mode: "replace" | "add" | "remove", canSelect: (path: readonly string[]) => boolean): readonly ApiCall[];
/** 框选 / 套索 → 要跑的命令（2026-11-28 Claude Opus 5.5，上岸表第 15 件）。rows = 框进来的这一层自己的点 / 边 / 面（行号）。
 *  replace：先清这一层的（三张表里选着的、selected 里这一层的直接部件），再选框进来的；add：框进来的加上；subtract：框进来的去掉。别的层的选区一律不碰。 */
export declare function areaCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], rows: {
    readonly point: readonly number[];
    readonly edge: readonly number[];
    readonly face: readonly number[];
}, mode: "replace" | "add" | "subtract" | "xor"): readonly ApiCall[];
/** 这一层的 Selection：这一层摆的那个定义、选着的直接部件（guid，照主人的部件清单的先后）、选着的点 / 边 / 面的行号（照 selected 列原样，不换维度）。 */
export interface LayerSelection {
    readonly owner: Guid;
    readonly parts: readonly string[];
    readonly point: readonly number[];
    readonly edge: readonly number[];
    readonly face: readonly number[];
    /** view_layer.active 是这一层选着的直接部件 = 它的 guid；不是 = null。 */
    readonly activePart: string | null;
}
/** 读不出这个编辑器场景、这一层走不通 = null。 */
export declare function selectionAt(reader: AssetReader, scene: Guid, layerPath: readonly string[]): LayerSelection | null;
/** 这个编辑器场景的根（层的路径从它数起）。读不出这个编辑器场景 = 抛（叫之前先用 selectionAt 确认过）。 */
export declare function rootOf(reader: AssetReader, scene: Guid): Guid;
/** 从 Selection 里拿掉这一层的这几个直接部件 → 要跑的命令（没有一个选着 = 空）。active 是其中一个 = 清空。 */
export declare function dropPartsCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], guids: readonly string[]): readonly ApiCall[];
/** 给 layerPath 那一层的这几个直接部件写藏起、锁、锁定选择里的一格（写这几份自己的覆盖；owner = 那一层的定义）→ 要跑的命令。
 *  写成藏起、锁定选择 = 它们选不中了，先从 Selection 里拿掉（锁只是不能改，选着照旧）。
 *  这一件事只有这一份（2026-12-07 Claude Opus 5.5，UX 表第 102 件）：层级窗口行尾的眼睛和两格锁、H / Shift+H / Alt+H、selection.hide、以后的物件设置窗口都叫它，不各写一遍。
 *  flag = 那个 property 的名字（文件模型交出来的常量）。 */
export declare function partFlagCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], owner: Guid, guids: readonly string[], flag: string, on: boolean): readonly ApiCall[];
/** 同上，几层的部件一起写（大纲窗里按住划过几行）：从 Selection 拿掉只写一次。groups = 一层一格，同一层的不许分成两格。 */
export declare function partGroupsFlagCalls(reader: AssetReader, scene: Guid, groups: readonly {
    readonly layerPath: readonly string[];
    readonly owner: Guid;
    readonly guids: readonly string[];
}[], flag: string, on: boolean): readonly ApiCall[];
/** 把这一层选着的直接部件换成另外几个 → 要跑的命令。别的层的选区不碰。active：给了 guid = 它（要在 guids 里）；null = 原来的 active 是这一层的直接部件就清空，不是就不动。 */
export declare function replacePartsCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], guids: readonly string[], active: string | null): readonly ApiCall[];
/** 一个部件换了地方（路径从 from 变成 to：换了主人，或者上面哪一层换了主人）→ 要跑的命令：Selection 里从 from 开头的路径都换成从 to 开头（它自己和它里面选着的），
 *  active 同样。没有一条要换 = 空。（层级窗口里拖一行换主人，2026-12-06 Claude Fable 5.2。）在换主人之前、之后跑都行：这里只换路径，不问路径走不走得通。 */
export declare function movedPartCalls(reader: AssetReader, scene: Guid, from: readonly string[], to: readonly string[]): readonly ApiCall[];
/** 顶替父物体（2026-12-17 Claude Opus 5.5；顶替父物体工单第 1 刀）→ Selection 要跑的命令：layerPath 这一层的直接部件 part 和它的父物体换了位置之后，选着的、Active 的还指着原来的东西。
 *  父物体是 layerPath 最后那一份部件：[…, 父, part, 余] → […, part, 余]，[…, 父, 余] → […, part, 父, 余]。只换这一条路上的；没有一条要换 = 空。在换之前算。 */
export declare function replacedParentCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string): readonly ApiCall[];
/** 换根 → 要跑的命令：编辑器场景的 root 改指到 root，Selection 里的路照 rewrite 重写（交回空的路 = 指着新的根自己，不是部件，拿掉）。在换之前算：rewrite 只换路径，不问走不走得通。
 *  写编辑器场景的 root 只有这一处（顶替父物体工单）。 */
export declare function changeRootCalls(reader: AssetReader, scene: Guid, root: Guid, rewrite: (path: readonly string[]) => readonly string[]): readonly ApiCall[];
/** 点了这一层的一个直接部件（不经拾取：层级窗口里点一行）→ 要跑的命令。和画布上点中这个部件是同一条规矩（clickCalls 里「点中的是这一层的直接部件」那一支）。
 *  能不能选（锁定了选择）由叫的人先问过。（2026-12-06 Claude Fable 5.2。） */
export declare function partClickCalls(reader: AssetReader, scene: Guid, layerPath: readonly string[], part: string, mode: SelectMode, where: {
    readonly at: Vec3;
    readonly asset: Guid;
}): readonly ApiCall[];
/** 「点中的是 path 那一份部件」（不是画布上拾取来的：清单里点、右键一行）。2026-12-07 从 partClickCalls 里提出来，清单的右键也用（UX 表第 102 件）。
 *  where = 那一份部件的原点在世界里的位置、它摆的定义（叫的人从 occurrence 的表读）：没在画布上点，就当点在它的原点上——右键菜单里要「点下去的那一点」的项
 *  （修改器「加对称」留哪一半、新建子物体放哪）拿到的是真的点。domain、row 是占位（不对着哪一个图元；路径比这一层长 = 不是这一层自己的图元，用到它们的地方先看 path）。
 *  2026-12-14（Claude Opus 5.5）：以前 at 写 null、asset 写空字符串再强转成 PickHit，修改器那几项用了 at，大纲窗里右键一行就抛（user 报的 reading 'x'）。 */
export declare function partHit(path: readonly string[], where: {
    readonly at: Vec3;
    readonly asset: Guid;
}, locks: {
    readonly locked: boolean;
    readonly selectLocked: boolean;
}): PickHit;
export {};
