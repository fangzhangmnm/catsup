/** 饱和度怎么加：linear = 一律按比例；vibrance = 本来就鲜艳的少加。 */
export declare const SATURATION_METHODS: readonly ["linear", "vibrance"];
/** 两个色标之间怎么过渡、在哪个色彩空间里过渡（和内核同一套词）。 */
export declare const RAMP_INTERPOLATIONS: readonly ["linear", "constant", "ease"], RAMP_COLOR_SPACES: readonly ["srgb", "oklab"];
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
}>, import("../api/registry.ts").ApiCommandSpec<"paint.curves", {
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
    readonly rgb: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly red: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly green: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly blue: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.gradient_map", {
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
    readonly stops: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The brightness, 0 to 1.";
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
                        readonly doc: "sRGB, each from 0 to 1.";
                    };
                };
            };
        };
        readonly doc: "The color stops, in order of t (two may be at the same t). Before the first and after the last the color stays.";
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Between two stops: linear, constant (the color of the stop before) or ease. Default: linear.";
    };
    readonly color_space: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Where colors are mixed: srgb or oklab. Default: srgb.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof ADJUST_COMMANDS> {
    }
}
