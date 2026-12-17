export declare const ASSET_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"asset.delete_orphans", {
    readonly assets: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly doc: "The definitions and images to delete.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof ASSET_COMMANDS> {
    }
}
