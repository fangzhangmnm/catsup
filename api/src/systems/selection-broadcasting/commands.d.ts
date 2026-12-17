export declare const SELECTION_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"selection.transform", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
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
        readonly doc: "The center for the scale and the rotation, in the layer's coordinates (default: the layer's origin).";
    };
    readonly correct_face_attributes: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Correct Face Attributes (as in Blender), passed to the geometry's transform command for the selected points / edges / faces: corner values declared linear follow where the moved points now lie. Parts are not affected. Default: the geometry's own default.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.duplicate", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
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
        readonly optional: true;
        readonly doc: "The guids of the copied parts: one per selected part of this layer, in the order of the owner's parts list. The wrong count = nothing is done (needPartGuids says how many).";
    };
    readonly dest_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "The path of the layer that gets the copies (part guids from the scene's root; empty = the root). Default: this layer, in place.";
    };
    readonly new_child_asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly optional: true;
        readonly doc: "Only with dest_path: the guid for the new child's definition, used when dest_path can't hold the selected elements itself. Needed and missing = nothing is done (needChildGuids).";
    };
    readonly new_child_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Only with dest_path: the guid for the new child's part in dest_path (goes with new_child_asset).";
    };
    readonly arrival_options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.delete", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.hide", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.create_parent", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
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
        readonly doc: "The new part's guid (not in the layer's parts yet). When the root gets a parent: the part that places the old root.";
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
        readonly doc: "Where the new part is placed in this layer (default: at the layer's origin, not rotated or scaled). What goes into it stays where it was in the world.";
    };
    readonly dest_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "The path of the layer that gets the new part instead of this layer (part guids from the scene's root; empty = the root); the new part stays where it is in the world (part.set_parent). With the layer's own owner as dest_path: Blender's Separate (the new part is a sibling of the object being edited). Afterwards the new part is selected in dest_path and this layer has no selected parts. Default: this layer.";
    };
    readonly before: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Only with dest_path: the part of dest_path the new part is put in front of (default: last).";
    };
    readonly arrival_options: {
        readonly doc: "Only when points / edges / faces are separated. For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs). Here: modifier: { new_modifiers } = the new definition gets copies of this layer's definition's modifiers (Blender's Separate keeps the modifiers); paint: { new_images } = the paint of the separated faces goes into new images of the new definition, and this layer's definition is repacked.";
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.explode", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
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
        readonly doc: "The guids for the parts that come out (part.explode's guids): for each selected part in the order of the owner's parts list, one per part of the definition it places. The wrong count = nothing is done (needPartGuids says how many).";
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
        readonly doc: "One per selected part (part.explode's new_child_assets): the guid for the new child that holds the geometry when this layer can't.";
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
        readonly doc: "One per selected part (goes with new_child_assets).";
    };
    readonly weld: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Weld distance, meters: passed to part.explode (its weld: the geometry that comes out into this layer is welded onto what is already here; one part's own points are not welded together). Default: no weld.";
    };
    readonly arrival_options: {
        readonly doc: "Passed to part.explode. For the commands that systems declare for faces arriving in another definition (they bring along what hangs on the faces: paint, modifiers): a dictionary keyed by the declaring module's prefix (paint, modifier); each value is handed as it is to that module's command as its options (see paint.faces_arrived, modifier.faces_arrived). A key that is not a declaring module = nothing is done (badArgs).";
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
    };
}>, import("../api/registry.ts").ApiCommandSpec<"selection.replace_parent", {
    readonly scene: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The editor scene whose view_layer holds the selection.";
    };
    readonly active_path: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The path of the layer being edited (part guids from the scene's root; empty = the root).";
    };
    readonly new_part: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The guid of the new part that places the old root in the new one. Only used when this layer is the root; needed and missing = nothing is done (needPartGuids).";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof SELECTION_COMMANDS> {
    }
}
