/** 命令说的一句话：代号 + 这个代号自己带的几栏（need、kind……）。 */
export interface Said {
    readonly code: string;
}
/**
 * 跑完一步之后提示行说什么。
 * ran = 这一步有没有跑命令（一条都没有 = 当作没变）；done = 做成了说的那一句（不给 = label）；unchanged = 「选区没有变」那一种的另一个说法。
 */
export declare function sayAfterCommands(label: string, comments: readonly Said[], o?: {
    readonly ran?: boolean;
    readonly done?: string;
    readonly unchanged?: string;
}): string;
