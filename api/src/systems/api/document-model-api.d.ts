import { type ApiModule } from "./registry.ts";
declare const DOCUMENT_ASSET_COMMANDS: readonly [ApiCommandSpec<"document.asset.add", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new asset's guid (not in this file yet).";
    };
    readonly type: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The asset type (one of the registered types).";
    };
    readonly properties: {
        readonly schema: {
            readonly kind: "map";
            readonly keys: "string";
            readonly of: {
                readonly kind: "json";
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Its properties (default: none).";
    };
}>, ApiCommandSpec<"document.asset.add_attribute", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset.";
    };
    readonly spec: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly name: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                };
                readonly type: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                    readonly doc: "bool, enum, index, float_with_unit, int_with_unit, generic_float or generic_int; or unknown for a type this program does not know (then give store, and the type word in unknown_fields.type).";
                };
                readonly store: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                    readonly optional: true;
                    readonly doc: "For type unknown: how each number is stored: f64, i32, u8 or bool.";
                };
                readonly tuple_size: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                    readonly optional: true;
                    readonly doc: "Numbers per element (default 1).";
                };
                readonly of: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                    readonly optional: true;
                    readonly doc: "For type index: the kind of element the numbers point at.";
                };
                readonly unit: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                    readonly optional: true;
                    readonly doc: "For type float_with_unit / int_with_unit: the unit, one of the registered units (a dimensionless number says \"1\").";
                };
                readonly names: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "string";
                        };
                        readonly unique: true;
                    };
                    readonly optional: true;
                    readonly doc: "For type enum: the name of each value (value i is names[i]).";
                };
                readonly inheritance: {
                    readonly schema: {
                        readonly kind: "record";
                        readonly fields: {
                            readonly merge: {
                                readonly schema: {
                                    readonly kind: "string";
                                };
                                readonly doc: "When several elements merge into one: all, any, first or same.";
                            };
                            readonly grown: {
                                readonly schema: {
                                    readonly kind: "string";
                                };
                                readonly doc: "When an element grows next to another out of nothing: default_value (filled with the attribute's default_value) or neighbour (copied from the element next to it).";
                            };
                            readonly differ: {
                                readonly schema: {
                                    readonly kind: "string";
                                };
                                readonly doc: "When the merged values differ: say or quiet.";
                            };
                            readonly interpolation: {
                                readonly schema: {
                                    readonly kind: "string";
                                };
                                readonly optional: true;
                                readonly doc: "When an element lies between several: linear (mixed by weight; float_with_unit / generic_float only) or nearest (the one with the most weight). Left out = filled in from the mesh's defaults, and said.";
                            };
                        };
                    };
                    readonly optional: true;
                    readonly doc: "How its values are inherited. Left out on a mesh's point / corner / face / edge domain = filled in from the mesh's defaults (by domain and type), and the command says so.";
                };
                readonly default_value: {
                    readonly schema: {
                        readonly kind: "list";
                        readonly of: {
                            readonly kind: "json";
                        };
                    };
                    readonly optional: true;
                    readonly doc: "What an element gets when it comes from nothing and no value is given: tuple_size entries, each a number of the attribute's type (bool 0 / 1, enum the index of the name, index always -1) or null (NaN, meaning none; float_with_unit / generic_float only; an attribute with a null here may hold NaN). Left out = filled in by type (-1 for index, otherwise 0), and the command says so.";
                };
                readonly unknown_fields: {
                    readonly schema: {
                        readonly kind: "map";
                        readonly keys: "string";
                        readonly of: {
                            readonly kind: "json";
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "Keys of its declaration this program does not read; kept as they are and written back to the file.";
                };
            };
        };
        readonly doc: "The attribute.";
    };
    readonly values: {
        readonly schema: {
            readonly kind: "numbers";
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Its values for the elements already there (elements x tuple_size); left out = every element gets the attribute's default_value.";
    };
}>, ApiCommandSpec<"document.asset.add_elements", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset.";
    };
    readonly count: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "How many elements to add.";
    };
    readonly values: {
        readonly schema: {
            readonly kind: "map";
            readonly keys: "string";
            readonly of: {
                readonly kind: "numbers";
                readonly allowEmpty: true;
            };
        };
        readonly optional: true;
        readonly doc: "Attribute name to values for the new elements (count x that attribute's tuple_size); an attribute that is not given gets its default_value.";
    };
}>, ApiCommandSpec<"document.asset.copy", {
    readonly from: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to copy.";
    };
    readonly new_asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new asset's guid (not in this file yet).";
    };
}>, ApiCommandSpec<"document.asset.delete", {
    readonly assets: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly doc: "Assets in this file.";
    };
}>, ApiCommandSpec<"document.asset.delete_attribute", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset.";
    };
    readonly attribute: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The attribute name.";
    };
}>, ApiCommandSpec<"document.asset.delete_blob", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
}>, ApiCommandSpec<"document.asset.delete_elements", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset.";
    };
    readonly indices: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "Element indices in that domain.";
    };
}>, ApiCommandSpec<"document.asset.delete_geometry_metadata", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly key: {
        readonly schema: {
            readonly kind: "string";
        };
    };
}>, ApiCommandSpec<"document.asset.delete_unsupported_version_properties", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly properties: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "string";
            };
            readonly unique: true;
        };
        readonly doc: "Property names held by content this program does not read.";
    };
}>, ApiCommandSpec<"document.asset.delete_property_values", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly at: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "record";
                    readonly fields: {
                        readonly by: {
                            readonly schema: {
                                readonly kind: "string";
                            };
                        };
                        readonly is: {
                            readonly schema: {
                                readonly kind: "union";
                                readonly of: readonly [{
                                    readonly kind: "string";
                                }, {
                                    readonly kind: "number";
                                }];
                            };
                        };
                    };
                }];
            };
            readonly allowEmpty: true;
        };
        readonly doc: "Path from the top of the asset's properties to the container to write in (empty = the top).";
    };
    readonly ids: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "number";
                }];
            };
            readonly unique: true;
        };
        readonly doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list.";
    };
    readonly by: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The id field when the container is a list of items with ids.";
    };
    readonly sub: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "record";
                    readonly fields: {
                        readonly by: {
                            readonly schema: {
                                readonly kind: "string";
                            };
                        };
                        readonly is: {
                            readonly schema: {
                                readonly kind: "union";
                                readonly of: readonly [{
                                    readonly kind: "string";
                                }, {
                                    readonly kind: "number";
                                }];
                            };
                        };
                    };
                }];
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Path inside each child to the place actually written (default: the child itself).";
    };
}>, ApiCommandSpec<"document.asset.insert_property_items", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly at: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "record";
                    readonly fields: {
                        readonly by: {
                            readonly schema: {
                                readonly kind: "string";
                            };
                        };
                        readonly is: {
                            readonly schema: {
                                readonly kind: "union";
                                readonly of: readonly [{
                                    readonly kind: "string";
                                }, {
                                    readonly kind: "number";
                                }];
                            };
                        };
                    };
                }];
            };
            readonly allowEmpty: true;
        };
        readonly doc: "Path from the top of the asset's properties to the list.";
    };
    readonly by: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The id field of the list's items.";
    };
    readonly items: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "json";
            };
        };
        readonly doc: "The items to insert, in order.";
    };
    readonly before: {
        readonly schema: {
            readonly kind: "union";
            readonly of: readonly [{
                readonly kind: "string";
            }, {
                readonly kind: "number";
            }];
        };
        readonly optional: true;
        readonly doc: "Insert before the item with this id (default: at the end).";
    };
}>, ApiCommandSpec<"document.asset.remap_users", {
    readonly map: {
        readonly schema: {
            readonly kind: "map";
            readonly keys: "guid";
            readonly of: {
                readonly kind: "guid";
            };
        };
        readonly doc: "Old asset guid to new asset guid; the old one may be gone, the new one must be in this file.";
    };
    readonly within: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "Only edit these users (default: every user of an old asset).";
    };
}>, ApiCommandSpec<"document.asset.set_attribute_values", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly domain: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The kind of element (point, corner, face, edge, ...): which domain of the asset.";
    };
    readonly attribute: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The attribute name.";
    };
    readonly indices: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "Element indices in that domain.";
    };
    readonly values: {
        readonly schema: {
            readonly kind: "numbers";
            readonly allowNaN: true;
        };
        readonly doc: "indices x tuple_size numbers. NaN (no value) is accepted only in a Float64Array and only by an attribute whose default_value has a null.";
    };
}>, ApiCommandSpec<"document.asset.set_blob", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly format: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "What the bytes are.";
    };
    readonly bytes: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "u8";
            readonly allowEmpty: true;
        };
    };
}>, ApiCommandSpec<"document.asset.create_blob", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly format: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "Which kind of content (a kind must be registered for this format).";
    };
    readonly spec: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly doc: "What to make; its meaning belongs to that kind of content.";
    };
}>, ApiCommandSpec<"document.asset.edit_blob", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose content to edit.";
    };
    readonly edit: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly doc: "The edit; its meaning belongs to that kind of content. Plain JSON: the small, structured half. Large runs of numbers go in buffers.";
    };
    readonly buffers: {
        readonly schema: {
            readonly kind: "buffers";
        };
        readonly optional: true;
        readonly doc: "Large runs of numbers for the edit, as typed arrays by name (integers of 8, 16 or 32 bits, signed or unsigned, Uint8ClampedArray, Float32Array or Float64Array); handed to the content unread, read-only and for this call only. Which names, of which type and length, belongs to that kind of content. Default: none.";
    };
    readonly read: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "guid";
            };
            readonly unique: true;
        };
        readonly optional: true;
        readonly doc: "Other assets in this file whose content is handed, read-only and for this call only, to the content being edited (in this order); each must have content and none may be the asset being edited. Whether the edit uses them belongs to that kind of content. Default: none.";
    };
}>, ApiCommandSpec<"document.asset.set_blob_length", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly length: {
        readonly schema: {
            readonly kind: "number";
        };
    };
}>, ApiCommandSpec<"document.asset.set_blob_range", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly offset: {
        readonly schema: {
            readonly kind: "number";
        };
    };
    readonly bytes: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "u8";
        };
    };
}>, ApiCommandSpec<"document.asset.set_geometry_metadata", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly key: {
        readonly schema: {
            readonly kind: "string";
        };
    };
    readonly value: {
        readonly schema: {
            readonly kind: "string";
        };
    };
}>, ApiCommandSpec<"document.asset.set_property_values", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset to write.";
    };
    readonly at: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "record";
                    readonly fields: {
                        readonly by: {
                            readonly schema: {
                                readonly kind: "string";
                            };
                        };
                        readonly is: {
                            readonly schema: {
                                readonly kind: "union";
                                readonly of: readonly [{
                                    readonly kind: "string";
                                }, {
                                    readonly kind: "number";
                                }];
                            };
                        };
                    };
                }];
            };
            readonly allowEmpty: true;
        };
        readonly doc: "Path from the top of the asset's properties to the container to write in (empty = the top).";
    };
    readonly ids: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "number";
                }];
            };
            readonly unique: true;
        };
        readonly doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list.";
    };
    readonly values: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "json";
            };
        };
        readonly optional: true;
        readonly doc: "One value per child, in the same order as ids.";
    };
    readonly value: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "One value for every child.";
    };
    readonly by: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The id field when the container is a list of items with ids.";
    };
    readonly sub: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "union";
                readonly of: readonly [{
                    readonly kind: "string";
                }, {
                    readonly kind: "record";
                    readonly fields: {
                        readonly by: {
                            readonly schema: {
                                readonly kind: "string";
                            };
                        };
                        readonly is: {
                            readonly schema: {
                                readonly kind: "union";
                                readonly of: readonly [{
                                    readonly kind: "string";
                                }, {
                                    readonly kind: "number";
                                }];
                            };
                        };
                    };
                }];
            };
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Path inside each child to the place actually written (default: the child itself).";
    };
}>, ApiCommandSpec<"document.asset.shallow_copy", {
    readonly pairs: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "tuple";
                readonly of: readonly [{
                    readonly kind: "guid";
                }, {
                    readonly kind: "guid";
                }];
            };
        };
        readonly doc: "[old guid, new guid] pairs.";
    };
}>];
declare const DOCUMENT_PART_COMMANDS: readonly [ApiCommandSpec<"document.part.add", {
    readonly owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset whose parts list is edited.";
    };
    readonly entry: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly guid: {
                    readonly schema: {
                        readonly kind: "guid";
                    };
                };
                readonly asset: {
                    readonly schema: {
                        readonly kind: "guid";
                    };
                    readonly doc: "The asset this part places.";
                };
                readonly override: {
                    readonly schema: {
                        readonly kind: "map";
                        readonly keys: "string";
                        readonly of: {
                            readonly kind: "json";
                        };
                        readonly allowEmpty: true;
                    };
                    readonly optional: true;
                    readonly doc: "This part's own property values (each a dictionary of fields); each covers the property of the same name on the asset it uses.";
                };
            };
        };
    };
    readonly before: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "A part's guid (a non-empty string).";
    };
}>, ApiCommandSpec<"document.part.delete", {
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
}>, ApiCommandSpec<"document.part.reorder", {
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
        readonly doc: "A part's guid (a non-empty string).";
    };
    readonly before: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "A part's guid (a non-empty string).";
    };
}>, ApiCommandSpec<"document.part.revert_property_override", {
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
    readonly property: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The property name.";
    };
}>, ApiCommandSpec<"document.part.set_asset", {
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
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The asset the parts will place.";
    };
}>, ApiCommandSpec<"document.part.set_owner", {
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
        readonly doc: "A part's guid (a non-empty string).";
    };
    readonly new_owner: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The new owner (not the current one).";
    };
}>, ApiCommandSpec<"document.part.set_property", {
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
    readonly property: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The property name.";
    };
    readonly values: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "json";
            };
        };
        readonly optional: true;
        readonly doc: "One value per part, in the same order.";
    };
    readonly value: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "One value for every part.";
    };
}>];
/** 文件模型 API 的模块。 */
export declare const DOCUMENT_MODEL_API: readonly [ApiModule<"document.asset.remap_users" | "document.asset.shallow_copy" | "document.asset.add" | "document.asset.set_property_values" | "document.asset.insert_property_items" | "document.asset.delete_property_values" | "document.asset.delete_unsupported_version_properties" | "document.asset.delete" | "document.asset.copy" | "document.asset.add_elements" | "document.asset.delete_elements" | "document.asset.add_attribute" | "document.asset.delete_attribute" | "document.asset.set_attribute_values" | "document.asset.set_geometry_metadata" | "document.asset.delete_geometry_metadata" | "document.asset.set_blob" | "document.asset.delete_blob" | "document.asset.set_blob_range" | "document.asset.set_blob_length" | "document.asset.create_blob" | "document.asset.edit_blob">, ApiModule<"document.part.add" | "document.part.delete" | "document.part.reorder" | "document.part.revert_property_override" | "document.part.set_asset" | "document.part.set_owner" | "document.part.set_property">, ApiModule<never>];
declare module "./registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof DOCUMENT_ASSET_COMMANDS>, CommandMapOf<typeof DOCUMENT_PART_COMMANDS> {
    }
}
export {};
