import type { ModifierRegistry } from "./registry.ts";
export declare function modifierCommands(registry: ModifierRegistry): readonly [import("../api/registry.ts").ApiCommandSpec<"modifier.add", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that carries the modifiers.";
    };
    readonly type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: `The kind of modifier: ${string}.`;
    };
    readonly new_modifier: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The guid of the new item (the caller mints it).";
    };
    readonly params: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "The modifier's own params (a dictionary); the ones not given take the modifier's defaults.";
    };
    readonly enabled: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Default true.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.remove", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that carries the modifiers.";
    };
    readonly modifier: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The modifier item, by its guid.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.set", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that carries the modifiers.";
    };
    readonly modifier: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The modifier item, by its guid.";
    };
    readonly params: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "The params to change (a dictionary).";
    };
    readonly enabled: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Whether the modifier is on.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.apply", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that carries the modifiers.";
    };
    readonly modifier: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The modifier item, by its guid.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.move", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that carries the modifiers.";
    };
    readonly modifier: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The modifier item, by its guid.";
    };
    readonly before: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "Put it just before this item (default: at the end).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.copy_all", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose modifiers are copied.";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition that gets the copies.";
    };
    readonly new_modifiers: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
            readonly allowEmpty: true;
        };
        readonly doc: "One new guid per item of the source's modifiers list, in its order. The wrong count = nothing is done (needModifierGuids says how many).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"modifier.faces_arrived", {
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
        readonly doc: "The faces in dest (element indices). Not used.";
    };
    readonly moved: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly doc: "Whether the faces are gone from the source. Not used.";
    };
    readonly options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "{ new_modifiers?: one new guid per item of the source's modifiers list, in its order }.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<ReturnType<typeof modifierCommands>> {
    }
}
