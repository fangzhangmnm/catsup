import type { AssetWriter, Guid } from "../document-model/asset-workpiece/index.ts";
import { type CommandRegistry } from "../document-model/command-registry/index.ts";
import { type ApiCommandSpec, type ApiModule, type CommandNamesOf, type Params } from "../systems/api/index.ts";
import type { WritePass } from "../document-model/undo/index.ts";
import { type ClipPlane } from "./kernel/edit-mesh-on-asset.ts";
type Args = Readonly<Record<string, unknown>>;
/** 一条命令交回的：这一次新长出来的行。 */
interface AddedRows {
    readonly points: readonly number[];
    readonly edges: readonly number[];
    readonly faces: readonly number[];
}
/** 「这样东西挪点时夹在哪几个坐标面上」从哪来（2026-12-08；夹住 = ./kernel/edit-mesh-on-asset.ts 的 ClipPlane）。
 *  总接线在登记自由建模时递（freeformRegistration）；自由建模不知道是谁交的、为什么是这几个面。没递 = 哪里都不夹。 */
export type ClipSource = (reader: AssetWriter, asset: Guid) => readonly ClipPlane[];
declare const ROWS_SCHEMA: {
    readonly kind: "numbers";
    readonly allowEmpty: true;
};
/** 一条自由建模命令的声明（给 API 加类型的工单第 2 刀，2026-12-12）：名字、说明、参数表带着字面量类型（ApiCommandSpec<N, P>），
 *  再加跑在元婴的登记里的程序（program）和照参数的 schema 查参数的那一道（mismatch）。
 *  这一家是 adapter（部件引擎工单第 2 刀，2026-12-05）：命令是系统层的东西，程序却登记在元婴的登记里、拿着元婴的写入口。元婴不查参数的 schema，
 *  所以每条的程序开头自己照参数的 schema 查一遍（不对 = 说一句 badArgs、不跑）：不经 APIRegistry 直接对着文档叫的人（测试、公共随机乱走）得到的回答一样。消灭 adapter 时这一道一起没。 */
interface FreeformCommandSpec<N extends string, P extends Params> extends ApiCommandSpec<N, P> {
    readonly program: FreeformProgram;
    mismatch(args: unknown): string | null;
}
type FreeformProgram = (w: AssetWriter, p: WritePass, a: Args, cmd: string) => AddedRows;
/** 自由建模的全部命令（mesh.*），顺序就是印在命令清单上的顺序。 */
export declare const FREEFORM_COMMANDS: readonly [FreeformCommandSpec<"mesh.add_primitive", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly kind: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: `One of ${string}.`;
    };
    readonly frame: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly o: {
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
                };
                readonly x: {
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
                };
                readonly y: {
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
                };
                readonly z: {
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
                };
            };
        };
        readonly doc: "Where it goes: origin o and the three axes x, y, z, in meters.";
    };
    readonly size: {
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
        readonly doc: "Box: width, depth, height; cylinder / cone: radius, radius, height; sphere: radius x3; plane / square loop: width, depth, 0; circle loop: x radius, y radius, 0.";
    };
    readonly segments: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Segments around for round kinds (3 to 1024; default 16).";
    };
}>, FreeformCommandSpec<"mesh.transform_points", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly matrix: {
        readonly schema: {
            readonly kind: "numbers";
        };
        readonly doc: "12 numbers: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz], translation in meters.";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false)." | "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).";
    };
}>, FreeformCommandSpec<"mesh.transform", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly transform: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly translation: {
                    readonly schema: Readonly<{
                        readonly kind: "tuple";
                        readonly of: readonly [{
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }];
                    }>;
                    readonly optional: true;
                    readonly doc: "Move by this (in the owner's coordinates).";
                };
                readonly rotation: {
                    readonly schema: {
                        readonly kind: "record";
                        readonly fields: {
                            readonly axis: {
                                readonly schema: Readonly<{
                                    readonly kind: "tuple";
                                    readonly of: readonly [{
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }];
                                }>;
                                readonly doc: "Not zero; need not be unit length.";
                            };
                            readonly angle: {
                                readonly schema: {
                                    readonly kind: "number";
                                };
                                readonly doc: "Degrees, counterclockwise looking down the axis.";
                            };
                        };
                    };
                    readonly optional: true;
                };
                readonly scale: {
                    readonly schema: Readonly<{
                        readonly kind: "tuple";
                        readonly of: readonly [{
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }];
                    }>;
                    readonly optional: true;
                    readonly doc: "Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).";
                };
                readonly scale_axes_rotation: {
                    readonly schema: {
                        readonly kind: "record";
                        readonly fields: {
                            readonly axis: {
                                readonly schema: Readonly<{
                                    readonly kind: "tuple";
                                    readonly of: readonly [{
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }];
                                }>;
                                readonly doc: "Not zero; need not be unit length.";
                            };
                            readonly angle: {
                                readonly schema: {
                                    readonly kind: "number";
                                };
                                readonly doc: "Degrees, counterclockwise looking down the axis.";
                            };
                        };
                    };
                    readonly optional: true;
                    readonly doc: "The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.";
                };
            };
        };
        readonly doc: "What to do, in this geometry's own space (meters, degrees); a key left out is not done.";
    };
    readonly pivot: {
        readonly schema: Readonly<{
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }];
        }>;
        readonly optional: true;
        readonly doc: "The center for the scale and the rotation, in this geometry's own space, meters (default: the origin).";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false)." | "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).";
    };
}>, FreeformCommandSpec<"mesh.transform_all", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly transform: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly translation: {
                    readonly schema: Readonly<{
                        readonly kind: "tuple";
                        readonly of: readonly [{
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }];
                    }>;
                    readonly optional: true;
                    readonly doc: "Move by this (in the owner's coordinates).";
                };
                readonly rotation: {
                    readonly schema: {
                        readonly kind: "record";
                        readonly fields: {
                            readonly axis: {
                                readonly schema: Readonly<{
                                    readonly kind: "tuple";
                                    readonly of: readonly [{
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }];
                                }>;
                                readonly doc: "Not zero; need not be unit length.";
                            };
                            readonly angle: {
                                readonly schema: {
                                    readonly kind: "number";
                                };
                                readonly doc: "Degrees, counterclockwise looking down the axis.";
                            };
                        };
                    };
                    readonly optional: true;
                };
                readonly scale: {
                    readonly schema: Readonly<{
                        readonly kind: "tuple";
                        readonly of: readonly [{
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }];
                    }>;
                    readonly optional: true;
                    readonly doc: "Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives).";
                };
                readonly scale_axes_rotation: {
                    readonly schema: {
                        readonly kind: "record";
                        readonly fields: {
                            readonly axis: {
                                readonly schema: Readonly<{
                                    readonly kind: "tuple";
                                    readonly of: readonly [{
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }, {
                                        readonly kind: "number";
                                    }];
                                }>;
                                readonly doc: "Not zero; need not be unit length.";
                            };
                            readonly angle: {
                                readonly schema: {
                                    readonly kind: "number";
                                };
                                readonly doc: "Degrees, counterclockwise looking down the axis.";
                            };
                        };
                    };
                    readonly optional: true;
                    readonly doc: "The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale.";
                };
            };
        };
        readonly doc: "What to do, in this geometry's own space (meters, degrees); a key left out is not done.";
    };
    readonly pivot: {
        readonly schema: Readonly<{
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }];
        }>;
        readonly optional: true;
        readonly doc: "The center for the scale and the rotation, in this geometry's own space, meters (default: the origin).";
    };
}>, FreeformCommandSpec<"mesh.replace_all", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly tables: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly doc: "The whole geometry, as tables (AttributeTablesJson): index attributes already point at elements of these tables.";
    };
}>, FreeformCommandSpec<"mesh.move_points", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly new_positions: {
        readonly schema: {
            readonly kind: "numbers";
            readonly allowEmpty: true;
        };
        readonly doc: "x y z for each point, in the same order as points, meters.";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false)." | "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).";
    };
}>, FreeformCommandSpec<"mesh.shrink_fatten", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly distance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "How far each point moves along its normal, meters; > 0 = fatten (outward), < 0 = shrink.";
    };
    readonly even: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Offset Even: scale each point by its shell factor so the thickness stays even (default false, as in Blender).";
    };
}>, FreeformCommandSpec<"mesh.select_loop", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edge: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked edge (start edge).";
    };
    readonly point: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked point: select the points of the loop through its edge nearest the ray.";
    };
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked face: select the face loop across its edge nearest the ray.";
    };
    readonly ray: {
        readonly schema: {
            readonly kind: "numbers";
        };
        readonly optional: true;
        readonly doc: "With point or face: the cursor ray in this geometry's own space, [ox, oy, oz, dx, dy, dz] (meters).";
    };
    readonly ring: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Edge ring instead of edge loop (Blender's Ctrl+Alt click; ignored for face, as in Blender). Default false.";
    };
    readonly mode: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "replace (default): clear this geometry's selection first, then select; toggle: deselect when the start edge is already selected, else add (Blender's Shift+Alt click); add: always add, never take out (Shift double-click); remove: always take the loop out (Ctrl double-click).";
    };
}>, FreeformCommandSpec<"mesh.select_linked", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly point: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked point.";
    };
    readonly edge: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked edge.";
    };
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked face.";
    };
    readonly deselect: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Take the linked part out of the selection instead of adding it (default false).";
    };
}>, FreeformCommandSpec<"mesh.select_around", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly point: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked point.";
    };
    readonly edge: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked edge.";
    };
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the clicked face.";
    };
    readonly deselect: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Take them out of the selection instead of adding (default false).";
    };
}>, FreeformCommandSpec<"mesh.select_more", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly face_step: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Blender's Face Step: step across faces sharing a point (default true); false = across edges.";
    };
}>, FreeformCommandSpec<"mesh.select_less", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly face_step: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Blender's Face Step: step across faces sharing a point (default true); false = across edges.";
    };
}>, FreeformCommandSpec<"mesh.select_shortest_path", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "point, edge or face.";
    };
    readonly from: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the element the path starts at. Left out = the Active Selection (Blender's active element); no Active Selection of that kind = says so and changes nothing.";
    };
    readonly to: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Index of the element the path ends at (the clicked one).";
    };
    readonly face_step: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Blender's Face Stepping: also step across faces (points: to points of the face not beside it; edges: across faces instead of along points, giving edge rings; faces: across shared points). Default false.";
    };
    readonly topology_distance: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Blender's Topology Distance: count steps instead of measuring length. Default false.";
    };
    readonly fill: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Blender's Fill Region: select every element between the two ends (default false).";
    };
    readonly skip: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Checker along the path: how many to leave out in each repeat (0 or more; default 0 = none left out). Not used with fill.";
    };
    readonly nth: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Checker along the path: how many to take in each repeat (1 or more; default 1).";
    };
    readonly offset: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Checker along the path: shift of the repeat (whole number; default 0).";
    };
}>, FreeformCommandSpec<"mesh.select_similar", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: `One of ${string}. Lengths and areas in meters; edge_length compares squared lengths, as Blender does.`;
    };
    readonly compare: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "equal (default), greater or less (Blender's Compare; not used by the yes/no types, and edge_face_angle always uses equal, as in Blender).";
    };
    readonly threshold: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Blender's Threshold (0 to 100000; default 0.01, Blender's tool setting default). Angles: threshold × pi radians.";
    };
}>, FreeformCommandSpec<"mesh.select_non_manifold", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly extend: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Keep the current selection (default true); false = clear points, edges and faces first.";
    };
    readonly wire: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Wire edges (no faces). Default true.";
    };
    readonly boundary: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Boundary edges (one face). Default true.";
    };
    readonly multi_face: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Edges with more than two faces. Default true.";
    };
    readonly non_contiguous: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Edges between two faces with opposite windings. Default true.";
    };
    readonly points: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Points that are loose, on wire or many-face edges, or where faces around them do not form one fan. Default true.";
    };
}>, FreeformCommandSpec<"mesh.select_nth", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly point: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the start point.";
    };
    readonly edge: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the start edge.";
    };
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Index of the start face.";
    };
    readonly skip: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many to deselect in each repeat (1 or more; default 1). Blender's Deselected.";
    };
    readonly nth: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many to keep in each repeat (1 or more; default 1). Blender's Selected.";
    };
    readonly offset: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Shift of the repeat (whole number; default 0).";
    };
}>, FreeformCommandSpec<"mesh.select_sharp_edges", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly sharpness: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Radians (0.01 degrees to pi; default 30 degrees, as in Blender).";
    };
}>, FreeformCommandSpec<"mesh.select_random", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "point, edge or face.";
    };
    readonly ratio: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Share of the elements, 0 to 1 (default 0.5).";
    };
    readonly seed: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Whole number 0 or more (default 0).";
    };
    readonly deselect: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Deselect them instead (Blender's Action: Deselect; default false).";
    };
}>, FreeformCommandSpec<"mesh.select_mirror", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly axes: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Letters from x, y, z (default x).";
    };
    readonly extend: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Keep the current selection and add the mirror (default false = the mirror replaces it).";
    };
}>, FreeformCommandSpec<"mesh.extrude_region", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly offset: {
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
        readonly doc: "How far the extruded part moves, meters (default [0, 0, 0] = leave it in place).";
    };
    readonly along: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Instead of offset: each new point moves this far along its own normal direction (faces: as Blender's Extrude Along Normals, the angle-weighted normal of the given faces at that point; edges: of the faces beside them; points: of the faces around), meters.";
    };
    readonly even: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "With along and faces: Offset Even of Blender's Shrink/Fatten, scale each point by its shell factor so the thickness stays even (default false, as in Blender).";
    };
    readonly normal_flip: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Flip the normals of the new side faces (Blender's Flip Normals; default false).";
    };
    readonly dissolve_ortho: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Extrude Manifold: side faces perpendicular to the extrusion join the face next to them (Blender's Dissolve Orthogonal Edges; default false).";
    };
    readonly steps: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Extrude this many times, each time from the part the previous time made, each time moved by offset / along (Blender's Extrude Repeat; whole number 1 to 1000, default 1).";
    };
}>, FreeformCommandSpec<"mesh.extrude_faces", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly along: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each face moves along its own normal, meters (default 0 = leave it in place).";
    };
    readonly steps: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Extrude this many times, each time from the faces the previous time made, each time moved by along (as Blender's Extrude Repeat; whole number 1 to 1000, default 1).";
    };
}>, FreeformCommandSpec<"mesh.duplicate", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "The definition whose mesh gets the copies (default: the same geometry).";
    };
    readonly route: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly up: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.";
                };
                readonly down: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers entered on the way down to dest's layer, outermost first.";
                };
            };
        };
        readonly optional: true;
        readonly doc: "Only with dest: the way from this geometry's layer to dest's layer (default: both have the same coordinates).";
    };
}>, FreeformCommandSpec<"mesh.duplicate_all", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose mesh gets the copies.";
    };
    readonly route: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly up: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.";
                };
                readonly down: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers entered on the way down to dest's layer, outermost first.";
                };
            };
        };
        readonly optional: true;
        readonly doc: "The way from this geometry's layer to dest's layer (default: both have the same coordinates).";
    };
}>, FreeformCommandSpec<"mesh.separate", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose mesh gets what is separated (not this one).";
    };
    readonly route: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly up: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner.";
                };
                readonly down: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "record";
                            readonly fields: {
                                readonly position: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                                readonly rotation: {
                                    readonly schema: {
                                        readonly kind: "record";
                                        readonly fields: {
                                            readonly axis: {
                                                readonly schema: Readonly<{
                                                    readonly kind: "tuple";
                                                    readonly of: readonly [{
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }, {
                                                        readonly kind: "number";
                                                    }];
                                                }>;
                                                readonly doc: "Not zero; need not be unit length.";
                                            };
                                            readonly angle: {
                                                readonly schema: {
                                                    readonly kind: "number";
                                                };
                                                readonly doc: "Degrees.";
                                            };
                                        };
                                    };
                                    readonly optional: true;
                                };
                                readonly scale: {
                                    readonly schema: Readonly<{
                                        readonly kind: "tuple";
                                        readonly of: readonly [{
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }, {
                                            readonly kind: "number";
                                        }];
                                    }>;
                                    readonly optional: true;
                                };
                            };
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "The placements of the layers entered on the way down to dest's layer, outermost first.";
                };
            };
        };
        readonly optional: true;
        readonly doc: "The way from this geometry's layer to dest's layer (default: both have the same coordinates).";
    };
}>, FreeformCommandSpec<"mesh.duplicate_move", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly value: {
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
        readonly doc: "How far the copies move, meters, in this geometry's own space (Blender's translate value; default [0, 0, 0] = leave them in place).";
    };
}>, FreeformCommandSpec<"mesh.knife", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "json";
            };
        };
        readonly doc: "Knife points: {point: index} on a point; {edge: index, t} on an edge, t from the edge's first point (between 0 and 1); {face: index, at: [x, y, z]} inside a face, meters.";
    };
    readonly edges: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "json";
            };
        };
        readonly doc: "Knife edges {a, b, face}: a, b = indexes into points; face = index of the face this piece of the cut lies in (both ends must be on it).";
    };
}>, FreeformCommandSpec<"mesh.bridge_edge_loops", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "How several loops connect: single (default; one after another, Blender's Open Loop) | closed (last back to first, three loops or more) | pairs (two by two).";
    };
    readonly merge: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Merge each pair of loops into one instead of making faces (default false; loops need the same number of points).";
    };
    readonly merge_factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "With merge: where the merged loop goes, 0 = first loop, 1 = second (default 0.5).";
    };
    readonly twist: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "For closed loops: shift which points connect by this many (-1000 to 1000; default 0).";
    };
    readonly cuts: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Cut the bridge this many times (0 to 1000; default 0). Blender's number_cuts.";
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Where the cuts go: path (default; along a curve between the loop centers, Blend Path) | surface (each bridge edge curves with the surfaces at its ends, Blend Surface) | linear.";
    };
    readonly smoothness: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How much the cuts curve (0 to 1000; default 1).";
    };
    readonly profile_shape: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Shape of the size change along the bridge: smooth (default) | sphere | root | inverse_square | sharp | linear.";
    };
    readonly profile_factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How much the cut loops shrink (< 0) or grow (> 0) in the middle (-1000 to 1000; default 0).";
    };
}>, FreeformCommandSpec<"mesh.loft", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly cuts: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Rows added between each two loops (0 to 1000; default 4).";
    };
    readonly closed: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Connect the last loop back to the first (three loops or more; default false).";
    };
    readonly degree: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Degree across the loops (1 to 7; default 3; lowered when there are too few loops: two loops = 1, straight).";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "How the surface parameters between loops are spaced: chord (default; by distance) | centripetal (square root of distance; fewer wiggles at sharp turns).";
    };
    readonly sections: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "numbers";
                readonly of: "i32";
            };
        };
        readonly optional: true;
        readonly doc: "Give the sections directly instead of edges / faces: an ordered list of sections, each an ordered list of point indices (all the same length). Point i of section k connects to point i of section k + 1; nothing is reordered, flipped or rotated, and the face direction follows the given order. Needs sections_closed.";
    };
    readonly sections_closed: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "With sections: each section is closed (its last point joins its first).";
    };
}>, FreeformCommandSpec<"mesh.loop_cut", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edge: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Index of the edge the loop starts from.";
    };
    readonly cuts: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many loops (1 to 64; default 1). Blender's number_cuts.";
    };
    readonly smoothness: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Bulge the new loops out along the normals (-1000 to 1000; default 0). Blender's smoothness.";
    };
    readonly falloff: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Smoothness falloff: inverse_square (default) | smooth | sphere | root | sharp | linear.";
    };
    readonly factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Edge slide after the cut (-1 to 1; default 0 = in the middle); positive = towards the start edge's second point.";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false)." | "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).";
    };
}>, FreeformCommandSpec<"mesh.delete_elements", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly only: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Delete just these and leave everything else behind (default false). Faces: Blender's Only Faces (their edges and points stay). Edges: Blender's Only Edges & Faces (the faces along them go, their points stay). Points cannot be given with it.";
    };
}>, FreeformCommandSpec<"mesh.delete_loose", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
}>, FreeformCommandSpec<"mesh.dissolve", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly use_points: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Also dissolve points left with exactly two edges. Edges: default true; faces: default false. Blender's use_verts.";
    };
    readonly face_split: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Points and edges: first split the corners off the surrounding faces, so those faces are not joined into one (default false). Blender's use_face_split.";
    };
    readonly boundary_tear: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Points only: on an open border, remove the corner instead of joining across it (default false). Blender's use_boundary_tear.";
    };
    readonly angle_threshold: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Edges only: with use_points, do not dissolve a point where its two edges turn by more than this, radians (0 to pi; default pi = no limit). Blender's angle_threshold.";
    };
}>, FreeformCommandSpec<"mesh.dissolve_limited", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly angle_limit: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Max angle, radians (0 to pi; default 5 degrees; more than 90 degrees counts as 90, as in Blender). Blender's angle_limit.";
    };
    readonly dissolve_boundaries: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Remove every given point that has exactly two edges, whatever the angle (default false). Blender's use_dissolve_boundaries.";
    };
    readonly delimit: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "What stops faces from joining: a list of \"normal\" (faces wound opposite ways), \"material\", \"uv_seam\", \"sharp\". Default [\"normal\"], as in Blender.";
    };
}>, FreeformCommandSpec<"mesh.dissolve_degenerate", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly distance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Shorter than this counts as zero, meters (more than 0; default 0.0001, as in Blender). Blender's threshold.";
    };
}>, FreeformCommandSpec<"mesh.inset_faces", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly distance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Inset thickness, meters (0 or more). Blender's thickness.";
    };
    readonly individual: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Each face on its own instead of one region (default false, as in Blender).";
    };
    readonly depth: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Raise the inset along the normals, meters (default 0).";
    };
    readonly even: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Offset even: keep the inset width the same at corners (default true).";
    };
    readonly relative: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Offset relative: scale by the lengths of nearby edges (default false).";
    };
    readonly boundary: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Region only: inset open borders too (default true).";
    };
    readonly edge_rail: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Region only: slide along the edge two adjacent faces share (default false).";
    };
    readonly outset: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Region only: outset rather than inset, i.e. inset every face that is not given (hidden ones left out) with no open borders; depth still raises the given faces (Blender's Outset; default false).";
    };
    readonly select_outer: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Select the new ring of faces instead of the given faces (Blender's Select Outer; default false).";
    };
    readonly clamp_overlap: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Stop at the smallest inner ring (just before an inner edge shrinks to nothing and the ring folds over) instead of overshooting; individual = each face stops on its own (default false, as in Blender, whose Inset has no clamp; name from Bevel's clamp_overlap). Comments inset.clamped with the width used.";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default false)." | "Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default true).";
    };
}>, FreeformCommandSpec<"mesh.bevel_edges", {
    readonly offset_type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "How width is measured, as Blender's Width Type: offset (default) | width | depth | percent | absolute.";
    };
    readonly segments: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Segments across the bevel (1 to 1000; default 1).";
    };
    readonly profile: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Profile shape 0 to 1 (default 0.5 = round; 1 = square; below 0.25 = concave).";
    };
    readonly custom_profile: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "Custom profile: [[x, y], ...] polyline from (1, 0) to (0, 1), sampled evenly by length; replaces the superellipse.";
    };
    readonly clamp_overlap: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Clamp the width so the bevel does not overlap (default false, as in Blender).";
    };
    readonly loop_slide: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Prefer sliding along edges over even widths (default true).";
    };
    readonly mark_seam: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Extend seams across the bevel (default false).";
    };
    readonly mark_sharp: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Extend sharp edges across the bevel (default false).";
    };
    readonly miter_outer: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Outer miter: sharp (default) | patch | arc.";
    };
    readonly miter_inner: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Inner miter: sharp (default) | arc.";
    };
    readonly spread: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Inner arc miter spread, meters (default 0.1).";
    };
    readonly vmesh_method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Corner fill: adj (grid fill, default) | cutoff.";
    };
    readonly material_slot: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Material slot for the new faces; -1 (default) = take it from the faces next to them.";
    };
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly width: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Bevel amount (more than 0): meters, or percent when offset_type is percent.";
    };
}>, FreeformCommandSpec<"mesh.bevel_points", {
    readonly offset_type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "How width is measured, as Blender's Width Type: offset (default) | width | depth | percent | absolute.";
    };
    readonly segments: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Segments across the bevel (1 to 1000; default 1).";
    };
    readonly profile: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Profile shape 0 to 1 (default 0.5 = round; 1 = square; below 0.25 = concave).";
    };
    readonly custom_profile: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "Custom profile: [[x, y], ...] polyline from (1, 0) to (0, 1), sampled evenly by length; replaces the superellipse.";
    };
    readonly clamp_overlap: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Clamp the width so the bevel does not overlap (default false, as in Blender).";
    };
    readonly loop_slide: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Prefer sliding along edges over even widths (default true).";
    };
    readonly mark_seam: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Extend seams across the bevel (default false).";
    };
    readonly mark_sharp: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Extend sharp edges across the bevel (default false).";
    };
    readonly miter_outer: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Outer miter: sharp (default) | patch | arc.";
    };
    readonly miter_inner: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Inner miter: sharp (default) | arc.";
    };
    readonly spread: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Inner arc miter spread, meters (default 0.1).";
    };
    readonly vmesh_method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Corner fill: adj (grid fill, default) | cutoff.";
    };
    readonly material_slot: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Material slot for the new faces; -1 (default) = take it from the faces next to them.";
    };
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly width: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "Bevel amount (more than 0): meters, or percent when offset_type is percent.";
    };
}>, FreeformCommandSpec<"mesh.merge", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly group: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "\"all\", \"connected\" or \"by_distance\".";
    };
    readonly target: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "Where the merged point goes, for group all: \"center\" (default), \"first\" or \"last\" (of the points as given), or [x, y, z] in meters. group connected always merges at each group's center; group by_distance keeps the surviving point where it was.";
    };
    readonly distance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "For group by_distance: merge distance, meters (0 or more; default 0.0001, as in Blender).";
    };
    readonly unselected: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "For group by_distance: also merge the given points onto points that are not given; those stay where they are and are never merged away (default false). Blender's use_unselected. With it one point is enough.";
    };
    readonly only_unselected: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "For group by_distance: the given points merge only onto points that are not given, never with each other (weld onto the rest of the mesh; default false). Nothing within the distance = nothing is done.";
    };
}>, FreeformCommandSpec<"mesh.make_edge_face", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
}>, FreeformCommandSpec<"mesh.set_edge_marks", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly mark: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: string;
    };
    readonly on: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly doc: "Set (true) or clear (false).";
    };
}>, FreeformCommandSpec<"mesh.flatten", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly plane: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "\"best_fit\" (default), \"normal\", or a normal [x, y, z] (S X 0 = [1, 0, 0]; the view direction for LoopTools' View).";
    };
    readonly origin: {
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
        readonly doc: "A point the result goes through, meters (default: each piece's center).";
    };
    readonly groups: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"connected\" (default; each piece joined by the given edges is done on its own, as LoopTools does) or \"together\" (all the given points as one, as S X 0 in Blender).";
    };
    readonly influence: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.";
    };
}>, FreeformCommandSpec<"mesh.straighten", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly line: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "\"best_fit\" (default), \"ends\" (through the two ends of each open chain; the ends stay), or a direction [x, y, z].";
    };
    readonly origin: {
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
        readonly doc: "A point the result goes through, meters (default: each piece's center).";
    };
    readonly groups: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"connected\" (default; each piece joined by the given edges is done on its own, as LoopTools does) or \"together\" (all the given points as one, as S X 0 in Blender).";
    };
    readonly influence: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.";
    };
}>, FreeformCommandSpec<"mesh.make_circle", {
    readonly fit: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"best\" (default; least-squares circle) or \"inside\" (points only move toward the center).";
    };
    readonly radius: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Radius in meters (default: the fitted one).";
    };
    readonly regular: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Same distance between all points along the circle (default true).";
    };
    readonly angle: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Turn the circle by this many radians (default 0).";
    };
    readonly influence: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly optional: true;
        readonly doc: string;
    };
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
}>, FreeformCommandSpec<"mesh.to_sphere", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 = as they are, 1 = on the sphere (default 1).";
    };
    readonly center: {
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
        readonly doc: "The center in meters (default: the points' median point).";
    };
}>, FreeformCommandSpec<"mesh.space_evenly", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"cubic\" (default) or \"linear\" (points stay on the edges as they are).";
    };
    readonly influence: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.";
    };
}>, FreeformCommandSpec<"mesh.curve", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"cubic\" (default) or \"linear\".";
    };
    readonly regular: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Space the moved points evenly (default true).";
    };
    readonly boundaries: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Only change the part of each loop between its first and last given point (default false).";
    };
    readonly restriction: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"none\" (default), \"extrude\" (points only move out along their normal) or \"indent\" (only in).";
    };
    readonly influence: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction.";
    };
}>, FreeformCommandSpec<"mesh.relax", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly edges: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "\"cubic\" (default) or \"linear\".";
    };
    readonly iterations: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many times, 1 to 100 (default 1; LoopTools offers 1, 3, 5, 10, 25).";
    };
    readonly regular: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Also even out the spacing (default true).";
    };
}>, FreeformCommandSpec<"mesh.smooth_points", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far toward the average, -10 to 10 (default 0.5, as Blender's menu gives it).";
    };
    readonly repeat: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many times, 1 to 1000 (default 1).";
    };
    readonly axes: {
        readonly schema: {
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "boolean";
            }, {
                readonly kind: "boolean";
            }, {
                readonly kind: "boolean";
            }];
        };
        readonly optional: true;
        readonly doc: "Which of x, y, z may change (default all three).";
    };
}>, FreeformCommandSpec<"mesh.smooth_laplacian", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly repeat: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How many times, 1 to 1000 (default 1).";
    };
    readonly lambda_factor: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Strength inside, 1e-7 to 1000 (default 1).";
    };
    readonly lambda_border: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Strength on borders, 1e-7 to 1000 (default 0.00005).";
    };
    readonly axes: {
        readonly schema: {
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "boolean";
            }, {
                readonly kind: "boolean";
            }, {
                readonly kind: "boolean";
            }];
        };
        readonly optional: true;
        readonly doc: "Which of x, y, z may change (default all three).";
    };
    readonly preserve_volume: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Scale the points about the origin afterwards so the whole mesh keeps its volume (default true).";
    };
}>, FreeformCommandSpec<"mesh.randomize", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly points: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
    readonly offset: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Distance in meters, -10 to 10 (default 0.1, as Blender's menu gives it).";
    };
    readonly uniform: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 1 (default 0): the least share of offset each point moves.";
    };
    readonly normal: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 1 (default 0): how much the directions follow the point normals.";
    };
    readonly seed: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Whole number 0 to 10000 (default 0).";
    };
}>, FreeformCommandSpec<"mesh.bisect", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly axis: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "x | y | z: the plane is where this coordinate is 0.";
    };
    readonly clear: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "positive | negative: also delete the faces, edges and points on that side of the plane. Left out: only cut.";
    };
}>, FreeformCommandSpec<"mesh.flip_faces", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose freeform geometry this changes.";
    };
    readonly faces: {
        readonly schema: typeof ROWS_SCHEMA;
        readonly doc: string;
    };
}>];
declare module "../systems/api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof FREEFORM_COMMANDS> {
    }
}
/** 命令（mesh.*）登记进一本登记册（元婴的登记）。clip = 「这样东西挪点时夹在哪几个坐标面上」从哪来（ClipSource；没递 = 哪里都不夹）。 */
export declare function registerFreeformCommands(reg: CommandRegistry<AssetWriter>, clip?: ClipSource | null): void;
/** 自由建模的登记：只登命令（mesh.*），不交规矩、不建表。形状就是 src/document-model/document 的 Registration（新的线里别的库不许 import src/document-model/document，这里照形状写）。 */
export declare const FREEFORM_REGISTRATION: {
    readonly name: "freeform";
    commands(reg: CommandRegistry<AssetWriter>): void;
};
/** 同一张登记，带上「夹在哪几个坐标面上」从哪来（ClipSource）。 */
export declare const freeformRegistration: (clip: ClipSource) => {
    readonly name: "freeform";
    commands(reg: CommandRegistry<AssetWriter>): void;
};
export declare const FREEFORM_API_MODULE: ApiModule<CommandNamesOf<typeof FREEFORM_COMMANDS>>;
export {};
