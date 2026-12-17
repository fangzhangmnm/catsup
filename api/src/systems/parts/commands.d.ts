export declare const PART_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"part.transform", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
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
        readonly doc: "What to do; a key left out is not done.";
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
        readonly doc: "The center for the scale and the rotation, in the owner's coordinates (default: the owner's origin).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.duplicate", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "The copies' guids, one per part in the same order (not in the owner's parts yet; with dest: not in dest's parts yet).";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "The asset whose parts list gets the copies (default: the owner itself).";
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
        readonly doc: "Only with dest: the way from the owner's layer to dest's layer (default: both have the same coordinates).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.set_parent", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new owner (not the current one).";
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
        readonly doc: "The way from the owner's layer to the new owner's layer (default: both have the same coordinates).";
    };
    readonly before: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "A part in the new owner's parts: the moved parts go just before it (default: last).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.create_parent", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new definition's guid (not in this file yet).";
    };
    readonly new_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The new part's guid (not in the owner's parts yet).";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The new definition's name (default: it has no name property).";
    };
    readonly placement: {
        readonly schema: {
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
        readonly optional: true;
        readonly doc: "Where the new parent is placed in the owner (default: at the owner's origin, not rotated or scaled). The moved parts' transforms are changed so they stay where they were.";
    };
    readonly geometry_type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The new definition's geometry type (default \"empty\"); written as given, like part.add_child's.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.replace_parent", {
    readonly parent: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose parts list holds the part.";
    };
    readonly part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The part that takes the parent's place (in parent's parts).";
    };
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "The asset whose parts list holds parent_part (goes with parent_part).";
    };
    readonly parent_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The part of owner that places parent.";
    };
    readonly new_parent_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Instead of owner and parent_part: the guid of the new part that places parent in the child (not in the child's parts yet).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.make_unique", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new guid for the copy.";
    };
    readonly owned: {
        readonly schema: {
            readonly kind: "map";
            readonly keys: "string";
            readonly of: {
                readonly kind: "guid";
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Old guid to new guid for each thing the asset owns (default: none).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.add_child", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly geometry_type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The new definition's geometry type, e.g. \"empty\" or \"mesh\".";
    };
    readonly new_asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new definition's guid (not in this file yet).";
    };
    readonly new_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The new part's guid (not in the owner's parts yet).";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The new definition's name (default: it has no name property).";
    };
    readonly placement: {
        readonly schema: {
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
        readonly optional: true;
        readonly doc: "Where the new part is placed in the owner (default: at the owner's origin, not rotated or scaled).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.set_origin", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition whose origin moves.";
    };
    readonly origin: {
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
        readonly doc: "The new origin, in the definition's current coordinates.";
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
        readonly doc: "The new axes: the current axes turned by this rotation (about the new origin). Default: the axes stay.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.explode", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
            readonly allowEmpty: true;
        };
        readonly doc: "The guids for the parts that come out: for each exploded part in the given order, one per part of the definition it places, in that definition's order. The wrong count = nothing is done (needPartGuids says how many).";
    };
    readonly new_child_assets: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "One per exploded part: the guid for the definition of the new child that holds the geometry when the owner can't. Needed and missing = nothing is done (needChildGuids); given and not needed = not used.";
    };
    readonly new_child_parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "One per exploded part: the guid for that new child's part in the owner (goes with new_child_assets).";
    };
    readonly weld: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Weld distance, meters (0 or more): each exploded part's geometry, once copied into the owner's own geometry, is welded onto what else is in it at that moment (the weldElements command the engine of that geometry type declares; for a mesh, mesh.merge with group by_distance and only_unselected): one part's own points are never welded together, a part welds onto what was there and onto the parts copied in before it. Geometry that goes into a new child is not welded. Says weldSkipped when the geometry type has no weld. Default: no weld.";
    };
    readonly arrival_options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.join", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly into: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The part that stays (in the owner's parts, not one of parts).";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly new_parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
            readonly allowEmpty: true;
        };
        readonly doc: "As part.explode's new_parts, for the given parts in order.";
    };
    readonly new_child_assets: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "As part.explode's new_child_assets.";
    };
    readonly new_child_parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "As part.explode's new_child_parts.";
    };
    readonly weld: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "As part.explode's weld: the merged geometry is welded onto the geometry of the asset the part that stays places, and onto the parts merged before it. Default: no weld.";
    };
    readonly arrival_options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.reset_origin", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The part, in the owner's parts.";
    };
    readonly axes: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "x / y / z: which components of the part's position become zero, in the owner's coordinates (2026-12-11; the origin tool's per-axis buttons). Default: all three.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.align_axes", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The part, in the owner's parts.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.apply_scale", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The part, in the owner's parts.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"part.set_transform", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Part guids in the owner's parts.";
    };
    readonly placement: {
        readonly schema: {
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
        readonly doc: "The values to write; a key left out is not written.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof PART_COMMANDS> {
    }
}
