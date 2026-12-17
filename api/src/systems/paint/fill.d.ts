export declare const FILL_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.fill", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "The faces to fill (element indices of the stored mesh).";
    };
    readonly color: {
        readonly schema: {
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }];
        };
        readonly optional: true;
        readonly doc: "sRGB, each from 0 to 1. Not given only together with erase: true.";
    };
    readonly erase: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof FILL_COMMANDS> {
    }
}
