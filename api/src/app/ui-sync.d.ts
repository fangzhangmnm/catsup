export interface UiPart {
    sync(): void;
    close(): void;
}
export declare function startUiLoop(parts: readonly UiPart[], draw: () => void): {
    stop(): void;
};
