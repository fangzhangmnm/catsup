/** 不靠键盘的入口有哪几类（手势基座讨论第九轮 AI 列的五样 + 工具条；搜索框还没做）。 */
export type ShelfSurface = "工具栏" | "工具条" | "右键胶囊" | "胶囊「…」" | "右键菜单" | "马后炮" | "搜索" | "层级窗口" | "大纲窗" | "物件设置窗口";
export interface ShelfEntry {
    /** 命令的名字（登记册里的）。 */
    readonly command: string;
    readonly surface: ShelfSurface;
    /** 人在界面上怎么找到（「工具栏 › 挤出」「右键 › 合并 › 到中心」）。 */
    readonly path: string;
    /** 交出这条命令的源文件（仓根起的相对路径）：生成清单时核这个文件里写着命令的名字。 */
    readonly file: string;
}
/** 不上架的命令组：只给程序和指令接口（MCP）用，不算缺入口。底层命令（asset.*）照工件写的面一一对应，人不直接叫。 */
export declare const OFF_SHELF_GROUPS: readonly string[];
/** 现有界面上已经有的入口（2026-11-30 照代码盘的；工具栏的格子见 src/controller/placement.ts RAIL_GROUPED 的 freeform 那一行）。 */
export declare const SHELF_ENTRIES: readonly ShelfEntry[];
