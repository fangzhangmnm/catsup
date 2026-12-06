export type Vec3 = readonly [number, number, number];
/** 3×3，行优先。 */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
export interface Placement {
    readonly p: Vec3;
    readonly R: Mat3;
    readonly S: Vec3;
}
export declare const IDENTITY: Mat3;
/** 轴（不用是单位长，不许是 0）+ 角度（度）→ 旋转。和 placement.ts 的 rotation3 同一个式子。 */
export declare function rotationOf(axis: Vec3, deg: number): Mat3;
/** 旋转 → 轴（单位长）+ 角度（度，0 到 180）。转了 0 度 = 轴 [0, 0, 1]。经四元数（Shepperd），180 度附近也稳。 */
export declare function axisAngleOf(m: Mat3): {
    axis: [number, number, number];
    angle: number;
};
export declare const mul: (A: Mat3, B: Mat3) => Mat3;
export declare const apply: (A: Mat3, v: Vec3) => Vec3;
/** 一个要折进去的变换：中心 c，先缩 k（沿主人的轴）、再转 Q、再挪 t。没给的那一样 = null（不动）。 */
export interface Fold {
    readonly center: Vec3;
    readonly scale: Vec3 | null; /** 缩放沿的三根轴（列）；null = 主人的轴。 */
    readonly scaleFrame?: Mat3 | null;
    readonly rotation: Mat3 | null;
    readonly move: Vec3 | null;
}
/** 折进一份摆放。交回新的平移、新的旋转（没给旋转 = null，原样留着）、新的缩放（没给缩放 = null，原样留着）。
 *  缩放会让这份摆放带切变（部件的某根轴被缩放拉歪了）= "shear"。 */
export declare function fold(pl: Placement, f: Fold): {
    p: [number, number, number];
    R: Mat3 | null;
    S: [number, number, number] | null;
} | "shear";
/** 定义的原点挪到它现在坐标里的 o 之后，摆着它的这一份摆放的新平移（世界里不动）：p + R·diag(S)·o。 */
export declare function originMoved(pl: Placement, o: Vec3): [number, number, number];
/** 一份摆放 x ↦ P·x 的逆，再乘一份摆放 L：交回 P⁻¹·L 拆成平移、旋转、缩放。
 *  P 没有缩放（或者缩放是 1, 1, 1）= 只转、只挪：缩放原样、旋转 = Qᵀ·R，不经开方。
 *  别的：拆列；带切变（列不正交）、P 的缩放有 0、L 的缩放有 0、拆出来的旋转是镜像 = null。 */
export declare function underParent(P: Placement, L: Placement): {
    p: [number, number, number];
    R: Mat3;
    S: [number, number, number];
} | null;
/** 一份摆放 P 乘一份摆放 L：交回 P·L 拆成平移、旋转、缩放（L 在 P 摆的那一层里 → 在 P 的主人那一层里；part.duplicate 的 dest 往上走一层用，第 9 刀）。
 *  P 没有缩放 = 只转、只挪：缩放原样、旋转 = Q·R，不经开方。别的：拆列；带切变、缩放有 0、拆出来是镜像 = null。 */
export declare function overParent(P: Placement, L: Placement): {
    p: [number, number, number];
    R: Mat3;
    S: [number, number, number];
} | null;
