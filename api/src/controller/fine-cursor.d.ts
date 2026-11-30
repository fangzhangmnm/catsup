export declare const FINE_FACTOR = 0.1, FINE_ANGLE_FACTOR: number;
export interface FineCursor {
    at(p: {
        readonly x: number;
        readonly y: number;
        readonly mods: {
            readonly shift: boolean;
        };
    }): {
        x: number;
        y: number;
    };
}
export declare function fineCursor(start: {
    readonly x: number;
    readonly y: number;
}, factor?: number): FineCursor;
