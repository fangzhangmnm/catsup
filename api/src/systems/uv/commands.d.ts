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
        readonly optional: true;
        readonly doc: "per_face: each face becomes one chart. manual: the UV system neither unwraps nor packs this UV map; the UVs are edited by hand. Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity.";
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
        readonly optional: true;
        readonly doc: "per_face: each face becomes one chart. manual: the UV system neither unwraps nor packs this UV map; the UVs are edited by hand. Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity.";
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
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof UV_COMMANDS> {
    }
}
