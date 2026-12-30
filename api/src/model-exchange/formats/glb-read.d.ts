import type { ExchangeFile, Parsed } from "../format.ts";
export declare function readGlb(files: readonly ExchangeFile[]): Promise<Omit<Parsed, "convention" | "unitWritten">>;
