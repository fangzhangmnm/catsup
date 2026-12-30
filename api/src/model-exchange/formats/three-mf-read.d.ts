import type { ExchangeFile, FormatTools, Parsed } from "../format.ts";
export declare function readThreeMf(files: readonly ExchangeFile[], tools: FormatTools): Promise<Omit<Parsed, "convention"> & {
    readonly metersPerUnit: number;
}>;
