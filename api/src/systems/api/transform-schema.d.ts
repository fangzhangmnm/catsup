import type { InferSchema } from "./parameter-schema.ts";
export declare const VEC3_SCHEMA: Readonly<{
    readonly kind: "tuple";
    readonly of: readonly [{
        readonly kind: "number";
    }, {
        readonly kind: "number";
    }, {
        readonly kind: "number";
    }];
}>;
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。
 *  scale_axes_rotation = 缩放沿哪三根轴（部件引擎工单第 6 刀，2026-12-05）：主人的三根轴照这个旋转转过去之后的那三根。不给 = 主人自己的三根轴。没给 scale 时不看。 */
export declare const TRANSFORM_SCHEMA: {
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
export type Vec3Arg = InferSchema<typeof VEC3_SCHEMA>;
export type TransformArg = InferSchema<typeof TRANSFORM_SCHEMA>;
/** 一份摆放（路线的每一段；part.set_transform 的参数，2026-12-07）：不给的那一样 = 不挪 / 不转 / 不缩。 */
export declare const PLACEMENT_SCHEMA: {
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
export declare const ROUTE_SCHEMA: {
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
export type PlacementArg = InferSchema<typeof PLACEMENT_SCHEMA>;
export type RouteArg = InferSchema<typeof ROUTE_SCHEMA>;
