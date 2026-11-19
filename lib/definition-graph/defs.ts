// lib/definition-graph/defs.ts —— 定义表：GUID → 定义号，每个定义的种类、能不能往下展、格链的头（提案 9.2「定义表」）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 自己的定义 = common 里 definition 表的行（行号最小的那一行算数；挂在占位行上的不算自己的）。它的部件住在哪一块照 rules.ts homeAt 的规矩：
//   自己带 part_block、没有 lives_in = 住自己那一块；只有 lives_in = 住它指着的那个定义那一块（那一个得自己带 part_block、没有 lives_in）；别的 = 说不清。
//   这里整栏扫着算，不逐个问 homeOf（三千个定义逐个问约 5 ms，整栏扫一遍零点几毫秒）；规矩和 homeAt 一样，对拍测试里拿 ProjectFile.homeOf 对过。
// · 别的 GUID（部件摆着、却不是自己的定义的）：从别处来的（common 里有来历行、当定义用）= alien；别的 = broken。都只摆一个占位的物体。
// · common 里有两行写着同一个 GUID（坏文件，或一步当中暂时的）：和 lib/file-format 的 FileLookup 一样，整块 common 按 GUID 问不了，
//   所有定义都记成断了（ProjectFile.homeOf 这时对谁都答 null）；两条路答得一样。edited by Claude Opus 5.5 2026-11-18
// · 9.12 第 3 段：自己的、别处来的、断了的都由同一个 _eval 定；common 那几张表变了、存部件的块进出了 = refresh() 整栏重扫、每个定义重定一遍（定义号不变），
//   交回能不能往下展翻过来的那几个。edited by Claude Opus 5.5 2026-11-18
import type { Block, Table } from "../undo-tables/index.ts";
import { blockId } from "../file-format/index.ts";
import type { Placeholder } from "./types.ts";

export const OK = 0, UNLOADED = 1, ALIEN = 2, BROKEN = 3;
export const KIND_EMPTY = 0, KIND_MESH = 1, KIND_BREP = 2, KIND_NONE = 3;
const KIND_OF: Readonly<Record<string, number>> = { empty: KIND_EMPTY, mesh: KIND_MESH, brep: KIND_BREP };
export const KIND_NAMES = ["empty", "mesh", "brep"] as const;

const tableOf = (b: Block, name: string): Table | null => b.tables.get(name) ?? null;
/** 每个实体最小的那一行（没有 = -1）；值 = 那一行，或那一行的某一栏（col 给了时）。 */
function firstRows(t: Table | null, n: number, col?: string): Int32Array {
  const m = new Int32Array(n).fill(-1);
  if (!t) return m;
  const e = t.col("entity"), v = col ? t.col(col) : null;
  for (let r = 0; r < t.end; r++) {
    if (!t.alive(r)) continue;
    const x = e[r];
    if (x >= 0 && x < n && m[x] < 0) m[x] = v ? v[r] : r;
  }
  return m;
}

export class DefTable {
  count = 0;
  guid: string[] = [];
  kind = new Uint8Array(16);
  state = new Uint8Array(16);
  why: (Placeholder | null)[] = [];
  /** 住在哪一块：层池的块号；没装、说不清、别处来的 = -1。 */
  home = new Int32Array(16);
  /** 部件那一块的身份（自己的定义；说不清 = ""）。 */
  homeBlock: string[] = [];
  slotHead = new Int32Array(16);
  slotCount = new Int32Array(16);
  /** 数组按倍数长了几次（只增）。 */
  grown = 0;
  private _byGuid = new Map<string, number>();
  private _common: Block;
  private _ent: Table;
  /** common 的 entity 行 → 那几张表里行号最小的那一行（block 栏的值 / 行号）；_scan 时算。 */
  private _def: Int32Array = new Int32Array(0);
  private _pb: Int32Array = new Int32Array(0);
  private _lives: Int32Array = new Int32Array(0);
  private _imp: Int32Array = new Int32Array(0);
  /** common 里身份重了时的原因（和 file-format 的 commonBroken 同一句的意思）；没重 = null。_scan 时定。 */
  private _dup: string | null = null;
  private _blockIndex: (id: string) => number = () => -1;

  constructor(common: Block) {
    this._common = common;
    const ent = tableOf(common, "entity");
    if (!ent) throw new Error("common has no entity table");
    this._ent = ent;
  }

  indexOf(guid: string): number { return this._byGuid.get(guid) ?? -1; }

  /** 整份建：自己的定义每个一号（照 common 里 entity 的行的先后）。部件那一块装没装、在层池里是第几块，由 blockIndex 答（没装 = -1）。 */
  build(blockIndex: (id: string) => number): void {
    this._blockIndex = blockIndex;
    this._scan();
    const E = this._ent, n = E.end, absent = E.col("absent");
    for (let e = 0; e < n; e++) {
      if (this._def[e] < 0 || !E.alive(e) || absent[e] !== 0) continue;
      const g = E.guid(e);
      if (!this._byGuid.has(g)) this._eval(this._add(g));   // 同一个 GUID 的第二行：第一行那里已经记成断了
    }
  }

  /**
   * common 里那几张表变了、存部件的块进出了之后（9.12 第 3 段；提案 9.4「common」「整块进出」）：几张表整栏重扫，每个定义重新定一遍（定义号不变；
   * 新出现的自己的定义照 entity 行的先后各拿一号）。花的时间跟着 common 的行数和定义数（这种步少见）。
   * 交回能不能往下展（state 是不是 OK）翻过来的定义。种类、几何那一块的身份、占位的原因不进物体的行（definition() 现问），所以只交翻过来的。
   * created by Claude Opus 5.5 2026-11-18
   */
  refresh(): number[] {
    this._scan();
    const E = this._ent, n = E.end, absent = E.col("absent");
    for (let e = 0; e < n; e++) {
      if (this._def[e] < 0 || !E.alive(e) || absent[e] !== 0) continue;
      const g = E.guid(e);
      if (!this._byGuid.has(g)) this._add(g);
    }
    const flipped: number[] = [];
    for (let d = 0; d < this.count; d++) {
      const ok = this.state[d] === OK;
      this._eval(d);
      if (ok !== (this.state[d] === OK)) flipped.push(d);
    }
    return flipped;
  }

  /** 部件摆着的 GUID → 定义号（没见过的现在定：自己的定义、从别处来的、断了）。 */
  ensure(guid: string): number {
    const d = this._byGuid.get(guid);
    if (d !== undefined) return d;
    const x = this._add(guid);
    this._eval(x);
    return x;
  }

  /** 几张表整栏扫一遍（rules.ts homeAt 的那几张；身份重了没有）。 */
  private _scan(): void {
    const c = this._common, E = this._ent, n = E.end;
    this._def = firstRows(tableOf(c, "definition"), n);
    this._pb = firstRows(tableOf(c, "part_block"), n);
    this._lives = firstRows(tableOf(c, "lives_in"), n, "block");
    this._imp = firstRows(tableOf(c, "imports"), n);
    const dups = E.duplicateGuids();
    this._dup = dups.length ? `common has ${dups.length} GUID${dups.length > 1 ? "s" : ""} written on more than one entity row (${dups.slice(0, 3).map((x) => x.guid).join(", ")}${dups.length > 3 ? ", …" : ""}), so no definition's parts can be told apart` : null;
  }

  /** 照现在扫出来的定下一个定义（自己的、从别处来的、断了的）。 */
  private _eval(d: number): void {
    const g = this.guid[d];
    this.kind[d] = KIND_NONE; this.state[d] = OK; this.why[d] = null; this.home[d] = -1; this.homeBlock[d] = "";
    if (this._dup !== null) { this._broken(d, this._dup); return; }
    const E = this._ent, n = E.end, absent = E.col("absent"), def = this._def, pb = this._pb, lives = this._lives;
    let e: number;
    try { e = E.rowOf(g); } catch { this._broken(d, `common has more than one entity row for ${g}`); return; }   // 一步当中、还没重扫时
    if (e >= 0 && e < n && absent[e] === 0 && def[e] >= 0) {
      // 自己的定义
      const D = tableOf(this._common, "definition")!;
      const k = KIND_OF[D.text("kind", def[e])];
      if (k === undefined) { this._broken(d, `definition ${g} has kind ${JSON.stringify(D.text("kind", def[e]))}, not one of empty / mesh / brep`); return; }
      this.kind[d] = k;
      // rules.ts homeAt 的规矩（见文件头）
      let home = -1, why = "";
      if (pb[e] >= 0 && lives[e] < 0) home = e;
      else if (pb[e] >= 0) why = "has both its own parts block and a lives_in row";
      else if (lives[e] < 0) why = "has neither its own parts block nor a lives_in row";
      else {
        const t = lives[e];
        if (t !== e && t >= 0 && t < n && E.alive(t) && absent[t] === 0 && def[t] >= 0 && pb[t] >= 0 && lives[t] < 0) home = t;
        else why = "lives in something that is not a definition with its own parts block";
      }
      if (home < 0) { this._broken(d, `definition ${g} ${why}, so where its parts live cannot be told`); return; }
      const id = blockId("parts", E.guid(home));
      this.homeBlock[d] = id;
      const b = this._blockIndex(id);
      if (b < 0) { this.state[d] = UNLOADED; this.why[d] = { state: "unloaded", block: id }; }
      else this.home[d] = b;
      return;
    }
    // 别的 GUID：从别处来的、断了
    if (e < 0) { this._broken(d, `${g} is not in this file`); return; }
    const ir = e < this._imp.length ? this._imp[e] : -1, imp = tableOf(this._common, "imports");
    const how = ir >= 0 && imp ? imp.text("how", ir) : "";
    // 和 rules.ts alienKindOfImport 一样：链接、嵌入才算从别处来的；as 写着 definition 才当定义
    if ((how === "link" || how === "embed") && imp!.has("as")[ir] === 1 && imp!.text("as", ir) === "definition") {
      this.state[d] = ALIEN;
      this.why[d] = { state: "alien", how, why: `${g} is taken from another file (${how}); following it into that file is cut 4` };
      return;
    }
    this._broken(d, absent[e] !== 0 ? `${g} is a placeholder row in common, not a definition` : `${g} is not a definition`);
  }

  private _broken(d: number, why: string): void { this.state[d] = BROKEN; this.why[d] = { state: "broken", why }; this.home[d] = -1; }
  private _add(guid: string): number {
    const d = this.count++;
    if (d >= this.kind.length) this._grow(d + 1);
    this.guid[d] = guid; this.kind[d] = KIND_NONE; this.state[d] = OK; this.why[d] = null;
    this.home[d] = -1; this.homeBlock[d] = ""; this.slotHead[d] = -1; this.slotCount[d] = 0;
    this._byGuid.set(guid, d);
    return d;
  }
  /** 层池整份重建前（最后一个展开关了又开）：格链清空。 */
  resetSlots(): void { this.slotHead.fill(-1); this.slotCount.fill(0); }
  private _grow(need: number): void {
    let cap = this.kind.length;
    while (cap < need) cap *= 2;
    const g8 = (a: Uint8Array): Uint8Array => { const b = new Uint8Array(cap); b.set(a); return b; };
    const g32 = (a: Int32Array): Int32Array => { const b = new Int32Array(cap); b.set(a); return b; };
    this.kind = g8(this.kind); this.state = g8(this.state);
    this.home = g32(this.home); this.slotHead = g32(this.slotHead); this.slotCount = g32(this.slotCount);
    this.grown++;
  }
}
