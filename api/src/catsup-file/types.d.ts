export declare const CONTRACT = 20;
export interface FileType {
    readonly main: string;
    readonly geometry: boolean;
    readonly content: string | null;
}
export declare const TYPES: Readonly<Record<string, FileType>>;
export declare const hasType: (t: string) => boolean;
/** 一样东西在包里的文件夹。 */
export declare const folderOf: (type: string, guid: string) => string;
/** 注册的目录（契约 20）：包里 workpiece/、workbench/ 之外的一个目录，文件库原样带它下面的字节、不看里面。写法 = 以 "/" 结尾的相对路径（"plugin/data/"）。
 *  注册了 A/B/ 不等于注册了 A/：A/C 没人注册 = 照旧不读、不写回。一张单子里不许一个目录套着另一个。不合规矩 = 抛。 */
export declare function checkRegisteredDirectories(dirs: readonly string[], who: string): readonly string[];
