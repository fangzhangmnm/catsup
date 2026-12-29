/** 同一个定义里的 face 换了之后画跟上的那一条命令。 */
export declare const FACES_CHANGED_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.faces_changed", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition.";
    };
    readonly born: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
            readonly allowEmpty: true;
        };
        readonly doc: "The faces the command added (element indices); empty when it only joined faces.";
    };
    readonly joined: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly doc: "The faces made by joining faces: a list of { face, corners, positions, pieces: [{ points, positions, values: { corner attribute: numbers } }] } (JoinedFaceJson in src/systems/api/registry.ts). Positions in meters; a piece is a face as it was when the command started.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof FACES_CHANGED_COMMANDS> {
    }
}
