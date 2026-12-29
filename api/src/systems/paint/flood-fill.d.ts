export declare const FLOOD_FILL_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.flood_fill", {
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
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The face to start on (element index of the stored mesh).";
    };
    readonly texel: {
        readonly schema: {
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }];
        };
        readonly optional: true;
        readonly doc: "The texel to start from, [x, y]: whole numbers, from the top left of the image. Not given, or the face has no UVs yet = any texel of the face.";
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
    readonly tolerance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 100: how far a texel's color may be from the starting texel's and still be filled (OKLab distance; alpha counts too). Default: 20.";
    };
    readonly gap: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "A whole number of texels, 0 to 64: the flood does not pass through openings narrower than this, counted in the texels of the face the opening is on. 0 = off. Default: 0.";
    };
    readonly expand: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "A whole number of texels, 0 to 32: after the flood, grow the area by this many texels whatever their colors, diagonals included, so the half-transparent edge of a line gets covered. It grows across UV seams but not past the edges the flood stops at. It also covers a line in the same layer that is no wider than this. Default: 0.";
    };
    readonly stop_at_sharp: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Stop at sharp edges, as evaluated. Default: true.";
    };
    readonly stop_at_uv_seam: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Stop at edges marked as UV seams. Default: true.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof FLOOD_FILL_COMMANDS> {
    }
}
