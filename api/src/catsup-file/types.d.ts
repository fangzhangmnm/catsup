export declare const CONTRACT = 17;
export interface FileType {
    readonly main: string;
    readonly geometry: boolean;
    readonly content: string | null;
}
export declare const TYPES: Readonly<Record<string, FileType>>;
export declare const hasType: (t: string) => boolean;
/** 一样东西在包里的文件夹。 */
export declare const folderOf: (type: string, guid: string) => string;
