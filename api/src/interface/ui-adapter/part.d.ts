export interface AdapterPart {
    sync(): void;
    close(): void;
}
