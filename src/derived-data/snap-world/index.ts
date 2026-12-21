// src/derived-data/snap-world/index.ts —— 吸附的世界：现在这一下能吸、能点的东西有哪些（上岸表第 79 件）。摆放表（../placements）的下游，吸附和拾取共用。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；原来是 src/systems/snap/world.ts + cache.ts 里留着世界的那一半）。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 79 件；user 11-29：世界搬进派生数据「同意」，「3的思路看起来不错」）：搬进派生数据的目录、接上基类（../base.ts）。
//   移走的：吸附缓存里的两本账（工件的、实例表的）、脏标记、「上一次问的根和层」、手写的名单行、从头走一遍的那一份（snapWorldFromScratch）、自己判画不画（原来向显示借 drawn.ts，
//   而且不看层的眼睛）。画不画、能不能选现在从摆放表拿：画出来的才吸得到、点得中，层的眼睛关着的也一样不在。
// 这是什么：摆放表里「画」的、而且有吸附对象的那些行（读不懂的形状不在），照从根往下走的先后；每一行配上它的吸附对象（同一样东西几行共用一个）、
//   层级档（相对现在在的这一层）、「不能改」「锁定选择」两个记号；全场一个上下文的帧。
//   路径、矩阵、锁不留：问的时候现问实例表（活的读法）。所以世界只在两次写之间有效——过了一次写再读，读到的是此刻的值，那一行死了就抛；要留值，自己拷。
// 层级档（老的 #30，user 2026-10-24「4听你的」「同组优先就是捕获半径之类的？」）：0 = 现在在的这一层那一行；1 = 近亲（父母 / 直接的孩子 / 兄弟）；2 = 别的。按行算。
//   现在这一层在表上没有那一行（路径指着不在的部件）也照路径的意思：它父母那一行在就是 1、父母的孩子是兄弟 = 1。
// 上下文的帧：根上 = 世界帧；进了一层 = 那一层的世界矩阵的原点和三根轴（单位化）；那一层没画 = 世界帧。
// 听谁：摆放表（全场那一份动了 = 重摆：行的生死、挪动、藏、层、眼睛、锁都在里面）、吸附对象（哪一份动了 = 重摆）、现在在哪一层（壳更新的参数 activePath）。
//   只有一份（键 = null）；没有原地补，动了就从头摆（屏幕索引自己按行认没变的）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import type { OccurrenceId } from "../../document-model/expansion/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import { DRAWN, SCENE, SELECTABLE, type Placements, type ScenePlacements } from "../placements/index.ts";
import { targetBoundaryPhoto, type SnapTarget, type SnapTargets } from "../snap-target/index.ts";

export interface SnapWorld {
  readonly count: number;
  /** 第 k 份是实例表里的哪一行（只在内存里；拾取交出去的是 path）。 */
  instance(k: number): OccurrenceId;
  shape(k: number): SnapTarget;
  tier(k: number): 0 | 1 | 2;
  /** 从根下来的部件 GUID（新数组）。 */
  path(k: number): string[];
  /** 世界矩阵（3×4 行优先，拷贝）。 */
  matrix(k: number): Float64Array;
  /** 全部 count 份的矩阵照先后写进 out（至少 12 × count 长）：一次问里成批读。 */
  matricesInto(out: Float64Array): void;
  /** 一路传下来是不是锁着（不能改；拾取交出去，工具自己拒；吸附不看）。 */
  locked(k: number): boolean;
  /** 是不是锁定了选择（物体一路传下来的，或者往上哪一行的层锁了；摆放表的 SELECTABLE 那一位反过来）。拾取照常算、交出去，选的那一步拒；吸附不看。 */
  selectLocked(k: number): boolean;
  /** 路径是这一条的那一份在第几个（不在这一份世界里 = -1）。 */
  find(path: readonly string[]): number;
  readonly frame: { readonly origin: Pt3; readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 };
}

const WORLD = { origin: { x: 0, y: 0, z: 0 }, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
const unit = (x: number, y: number, z: number): Pt3 => { const l = hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; };
const frameOf = (m: ArrayLike<number>): SnapWorld["frame"] => ({ origin: { x: m[3], y: m[7], z: m[11] }, x: unit(m[0], m[4], m[8]), y: unit(m[1], m[5], m[9]), z: unit(m[2], m[6], m[10]) });
const samePath = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** 一份吸附的世界逐栏拍成普通 JSON（路径、样子的每一列、矩阵、层级档、两个锁、帧）：名单拍照用。 */
export function worldPhoto(w: SnapWorld): Json {
  const A = (a: ArrayLike<number>): number[] => Array.from(a);
  return JSON.parse(JSON.stringify({ frame: w.frame, parts: Array.from({ length: w.count }, (_, k) => {
    const s = w.shape(k);
    return { path: w.path(k), tier: w.tier(k), locked: w.locked(k), selectLocked: w.selectLocked(k), matrix: A(w.matrix(k)), asset: s.asset, tol: s.coplanarTol,
      points: [s.points.count, A(s.points.position), A(s.points.row)], segments: [s.segments.count, A(s.segments.ends), A(s.segments.row)],
      faces: [s.faces.count, A(s.faces.loopStart), A(s.faces.loop), A(s.faces.plane), A(s.faces.planar), A(s.faces.row)],
      tris: [s.tris.count, A(s.tris.corners), A(s.tris.face)],
      ...targetBoundaryPhoto(s) };
  }) }));
}

/** 一个根、一个问的人（一个视图）的吸附的世界：一样派生数据，只有一份。world() = 现在的；没动 = 同一个对象。 */
export class SnapWorlds extends DerivedData<null, SnapWorld> {
  /** 现在在哪一层（壳更新的参数）：从根下来的部件 GUID；[] = 根上。 */
  readonly activePath = new DerivedDataInputParameter<readonly string[]>([], samePath);
  readonly #placements: Placements;
  readonly #targets: SnapTargets;
  /** name = 名单上的名字。 */
  constructor(name: string, list: DerivedDataList, placements: Placements, targets: SnapTargets) {
    super(name, list);
    if (!placements || typeof placements.scene !== "function" || !targets || typeof targets.get !== "function") throw new Error(`SnapWorlds ${name}: placements is the placements of one root, targets the document's snap targets`);
    this.#placements = placements; this.#targets = targets;
    this.listen(placements, (keys, mark) => { if (keys === "all" || keys.has(SCENE)) mark(null, "rebuild"); });
    this.listen(targets, (_keys, mark) => mark(null, "rebuild"));
    this.listen(this.activePath, (_c, mark) => mark(null, "rebuild"));
  }
  /** 现在的世界。 */
  world(): SnapWorld { return this.get(null); }

  protected compute(_key: null, read: DerivedDataRead): SnapWorld {
    const t = this.#placements.table, sc = read(this.#placements, SCENE) as ScenePlacements, targets = this.#targets;
    const activePath = this.activePath.value, n = activePath.length;
    const ids: OccurrenceId[] = [], shapes: SnapTarget[] = [], tiers: (0 | 1 | 2)[] = [], free: boolean[] = [];
    const byAsset = new Map<Guid, SnapTarget | null>();   // 一次摆世界里同一样东西只问一次
    const active = t.occurrence(activePath);                                    // 根上（n = 0）= 根那一行
    const up = n > 0 ? t.occurrence(activePath.slice(0, n - 1)) : undefined;   // 父母那一行（现在这一层不在表上也照找）
    let frame: SnapWorld["frame"] = WORLD;
    const tierAt = (id: OccurrenceId): 0 | 1 | 2 => {
      if (id === active) return 0;
      if (up !== undefined && id === up) return 1;                             // 父母
      const p = t.parent(id);
      if (active !== undefined && p === active) return 1;                      // 直接的孩子
      if (up !== undefined && p === up) return 1;                              // 兄弟（父母的孩子）
      return 2;
    };
    for (let i = 0; i < sc.count; i++) {
      if (!(sc.mask[i] & DRAWN)) continue;
      const id = sc.rows[i];
      if (n > 0 && id === active) frame = frameOf(t.matrix(id));
      const asset = t.asset(id);
      let s = byAsset.get(asset);
      if (s === undefined) byAsset.set(asset, (s = read(targets, asset)));
      if (s) { ids.push(id); shapes.push(s); tiers.push(tierAt(id)); free.push((sc.mask[i] & SELECTABLE) !== 0); }
    }
    const at = new Map<OccurrenceId, number>(ids.map((id, k) => [id, k]));
    return {
      count: ids.length, frame,
      instance: (k) => ids[k], shape: (k) => shapes[k], tier: (k) => tiers[k],
      path: (k) => t.path(ids[k]), matrix: (k) => t.matrix(ids[k]), locked: (k) => t.locked(ids[k]), selectLocked: (k) => !free[k],
      matricesInto: (out) => t.matricesInto(ids, out),
      find(path) { const id = t.occurrence(path); const k = id === undefined ? undefined : at.get(id); return k === undefined ? -1 : k; },
    };
  }
  protected photo(w: SnapWorld): Json { return worldPhoto(w); }
  protected keyName(): string { return "(world)"; }
}
