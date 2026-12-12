export declare const UV_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"uv.layout", {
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
        readonly doc: "The faces to lay out (element indices). Default: every face that has no UVs in this UV map.";
    };
    readonly existing: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "keep (default): faces not given stay exactly where they are, and the given ones keep clear of them. move: every face that has UVs may move too (it keeps its shape and moves by whole texels; faces that have no UVs and are not given stay as they are).";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "per_face: each face becomes one chart. manual: the UV system lays nothing out in this UV map; the positions are edited by hand. Given = used and remembered in the UV map's uv_layout entry. Default: the method in the entry.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Units of this UV map per meter of surface for the faces laid out (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_layout entry. Default: the density in the entry; if there is none, the command does nothing and says noDensity.";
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
