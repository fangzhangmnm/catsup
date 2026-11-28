export interface ToolFace {
    readonly icon: string;
    readonly label: string;
}
export declare const TOOL_FACES: Readonly<Record<string, ToolFace>>;
/** 表里没有的工具：图标用图标库的缺图占位、名字用 id（照共享图标库的规矩：先写名字，缺的用占位顶）。 */
export declare const toolFace: (id: string) => ToolFace;
