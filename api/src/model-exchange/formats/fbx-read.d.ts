import type { ExchangeFile, FormatTools, Parsed } from "../format.ts";
export declare function readFbx(files: readonly ExchangeFile[], tools: FormatTools): Promise<Parsed>;
