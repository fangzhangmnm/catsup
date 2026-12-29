export declare const AUTO_UV_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"auto_uv.unwrap_pack", {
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
        readonly doc: "The faces that need UVs (element indices). Default: every face that has no UVs in this UV map.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "manual: auto uv does not touch this UV map; the UVs are edited by hand. Any other word: the UV system's unwrap method (per_face: each face becomes one chart). Given = used and remembered in the UV map's uv_policy entry (unwrap.method). Default: the method in the entry.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Units of this UV map per meter of surface for the faces unwrapped (texels per meter in a px UV map). Given = used and remembered in the UV map's uv_policy entry (unwrap.texel_density). Default: the texel_density in the entry; if there is none, the command does nothing and says noDensity.";
    };
    readonly times: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Multiplies the density for this call only; it is not remembered. Default: 1.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.pack", {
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
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.receive", {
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
        readonly doc: "The faces that came in (element indices).";
    };
    readonly from: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "The definition the faces came from. When this UV map has no uv_policy entry here and has one there, that entry is copied here first (the UV map came along with the faces, so its policy comes along too). An entry that is already here is never changed.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.delete_uvs", {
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
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.delete_policy", {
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
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.set_texel_density_scale", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_maps: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "The UV maps (corner attributes) whose density follows the scale.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "The faces (element indices).";
    };
    readonly times: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Multiplies the scale each face has now. A positive number.";
    };
    readonly texel_density_scale: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "The scale every face given gets. A positive number; 1 = the same density as the rest.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"auto_uv.faces_arrived", {
    readonly from: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition the faces came from.";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition they are in now.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "number";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The faces in dest (element indices).";
    };
    readonly moved: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly doc: "true = the faces are gone from the source (separate); false = the source still has them. Not used.";
    };
    readonly options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "Not used.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof AUTO_UV_COMMANDS> {
    }
}
