/** path = 从 index.html 所在的文件夹起算，例如 "vendor/7z-wasm/7zz.wasm"。 */
export declare function getBytes(path: string, sha256: string): Promise<Uint8Array>;
/** 载一个旁边的经典脚本。 */
export declare function loadScript(src: string): Promise<void>;
