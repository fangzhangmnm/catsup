import { type EnvRecipeId } from "../../paintshop/index.ts";
export declare const ENV_W = 1024, ENV_H = 512, ENV_MAX_LOD: number;
export declare class EnvSky {
    /** 共享 uniform：环境图、最大 mip 级、球谐（有没有算出来）。 */
    readonly uniforms: {
        uEnv: {
            value: any;
        };
        uEnvMaxLod: {
            value: number;
        };
        uSH: {
            value: any[];
        };
        uHasSH: {
            value: boolean;
        };
    };
    private rt;
    private key;
    private readonly scene;
    private readonly cam;
    private readonly mat;
    private recipe;
    /** 上次烘用了多少毫秒。 */
    lastMs: number;
    constructor();
    /** 配方或太阳（实验室坐标，单位向量）变了才重烘；真烘了返回 true（血槽位按它记次数 / 毫秒）。 */
    ensure(renderer: any, recipe: EnvRecipeId, sunLab: readonly [number, number, number]): boolean;
    bytes(): number;
    /** 只放显存（环境图）；对象留着，下次 ensure 重烘（换走写实 / 铸铜闲置一阵后由 render3 调）。 */
    release(): void;
    dispose(): void;
}
/**
 * 像素天（配方 pixel = true）：只当背景画的等距柱状天空盒，RGBA8、最近邻、没有 mip。
 * 多大按屏幕的像素密度算（2026-12-15，user「就是天空盒，和之前一样，只是算的时候我提醒你一下别算错了」「也许还是1:1」）：
 * 画面中心一个屏幕像素 = 一格 → 每弧度格数 t = (相机整个竖直视野里有几个屏幕像素 ÷ 2) ÷ tan(竖直视野角 ÷ 2)，宽 = 2πt、高 = πt（取 16 的倍数，宽最多 4096）。
 * 柔的天（SOFT_SKY.accepts；2026-12-16）也走这里：显卡烘、双线性取样、比屏幕的像素密一倍；图案多大照 fovY（相机的竖直视场角；视口 = 屏，所以就是屏里看到的）定，不照像素密度。
 * 屏幕像素数由叫的人给（固定屏：画布高 ÷ 一个屏幕像素几个设备像素——全屏、换窗口大小都会变，变了重烘，所以像素始终 1:1）。
 */
export declare class PixelSky {
    readonly texture: {
        value: any;
    };
    private rt;
    private key;
    private readonly scene;
    private readonly cam;
    private readonly mat;
    private recipe;
    private data;
    private soft;
    lastMs: number;
    constructor();
    /** 每弧度格数 → 天空盒的宽高。 */
    static size(texelsPerRadian: number): readonly [number, number];
    private bakeSoft;
    private disposeSoft;
    /** 配方、太阳、大小变了才重烘；真烘了返回 true。fovY 只有柔的天看。 */
    ensure(renderer: any, recipe: EnvRecipeId, sunLab: readonly [number, number, number], texelsPerRadian: number, fovY: number): boolean;
    bytes(): number;
    release(): void;
    dispose(): void;
}
