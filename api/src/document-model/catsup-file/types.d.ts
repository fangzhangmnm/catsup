export declare const CONTRACT = 14;
export interface FileType {
    readonly main: string;
    readonly geometry: boolean;
    readonly content: string | null;
}
export declare const TYPES: Readonly<Record<string, FileType>>;
export declare const hasType: (t: string) => boolean;
