/** 饱和度怎么加：linear = 一律按比例；vibrance = 本来就鲜艳的少加。 */
export declare const SATURATION_METHODS: readonly ["linear", "vibrance"];
export declare const ADJUST_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.hue_saturation", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly hue: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far the hue turns, in whole degrees, -180 to 180. Default: 0 (no change).";
    };
    readonly saturation: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly brightness: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly contrast: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly saturation_method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "linear (every texel by the same factor) or vibrance (texels that are already saturated change less). Default: linear.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.color_balance", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly shadows: {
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
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
    readonly midtones: {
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
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
    readonly highlights: {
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
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof ADJUST_COMMANDS> {
    }
}
