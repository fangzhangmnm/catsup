export declare const UV_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"uv.unwrap", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces to unwrap (element indices). Default: every face that has no UVs in this UV map.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The unwrap method. per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching. Any other word: the command does nothing and says methodNotRight.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). A positive number.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"uv.pack", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces whose charts to pack (element indices); each must have UVs in this UV map. Default: every face that has UVs.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The unwrap method that made the charts, which says what a chart is. per_face: one face is one chart. Any other word: the command does nothing and says methodNotRight.";
    };
    readonly margin: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "UV pack margin: charts keep at least this many texels between each other. A whole number, not negative.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"uv.unwrap_pack", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces to unwrap and pack (element indices). Default: every face that has no UVs in this UV map.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The unwrap method. per_face: each face is one chart, the face flattened onto its own plane, its longest edge horizontal, no stretching. Any other word: the command does nothing and says methodNotRight.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). A positive number.";
    };
    readonly margin: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "UV pack margin: charts keep at least this many texels between each other. A whole number, not negative.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"uv.snap", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces to snap (element indices). Default: every face that has UVs in this UV map.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"uv.delete_uvs", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "The faces whose UVs to delete (element indices).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"uv.scale", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute) that holds the UVs: two decimal numbers (u, v) per corner, in texels.";
    };
    readonly scale_u: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The factor for u, a positive number.";
    };
    readonly scale_v: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The factor for v, a positive number.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof UV_COMMANDS> {
    }
}
