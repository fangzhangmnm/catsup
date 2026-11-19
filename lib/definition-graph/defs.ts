// lib/definition-graph/defs.ts —— 定义表：GUID → 定义号，每个定义的种类、能不能往下展、格链的头（提案 9.2「定义表」）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// · 自己的定义 = common 里 definition 表的行（行号最小的那一行算数；挂在占位行上的不算自己的）。它的部件住在哪一块照 rules.ts homeAt 的规矩：
//   自己带 part_block、没有 lives_in = 住自己那一块；只有 lives_in = 住它指着的那个定义那一块（那一个得自己带 part_block、没有 lives_in）；别的 = 说不清。
//   这里整栏扫着算，不逐个问 homeOf（三千个定义逐个问约 5 ms，整栏扫一遍零点几毫秒）；规矩和 homeAt 一样，对拍测试里拿 ProjectFile.homeOf 对过。
// · 别的 GUID（部件摆着、却不是自己的定义的）：从别处来的（common 里有来历行、当定义用）= alien；别的 = broken。都只摆一个占位的物体。
// · common 里有两行写着同一个 GUID（坏文件，或一步当中暂时的）：和 lib/file-format 的 FileLookup 一样，整块 common 按 GUID 问不了，
//   所有定义都记成断了（ProjectFile.homeOf 这时对谁都答 null）；两条路答得一样。edited by Claude Opus 5.5 2026-11-18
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
  private _byGuid = new Map<string, number>();
  private _common: Block;
  private _ent: Table;
  private _imp: Int32Array = new Int32Array(0);
  /** common 里身份重了时的原因（和 file-format 的 commonBroken 同一句的意思）；没重 = null。build 时定。 */
  private _dup: string | null = null;

  constructor(common: Block) {
    this._common = common;
    const ent = tableOf(common, "entity");
    if (!ent) throw new Error("common has no entity table");
    this._ent = ent;
  }

  indexOf(guid: string): number { return this._byGuid.get(guid) ?? -1; }

  /** 整份建：自己的定义每个一号（照 common 里 entity 的行的先后）。部件那一块装没装、在层池里是第几块，由 blockIndex 答（没装 = -1）。 */
  build(blockIndex: (id: string) => number): void {
    const c = this._common, E = this._ent, n = E.end;
    const absent = E.col("absent");
    const def = firstRows(tableOf(c, "definition"), n);
    const pb = firstRows(tableOf(c, "part_block"), n);
    const lives = firstRows(tableOf(c, "lives_in"), n, "block");
    this._imp = firstRows(tableOf(c, "imports"), n);
    const D = tableOf(c, "definition");
    const dups = E.duplicateGuids();
    this._dup = dups.length ? `common has ${dups.length} GUID${dups.length > 1 ? "s" : ""} written on more than one entity row (${dups.slice(0, 3).map((x) => x.guid).join(", ")}${dups.length > 3 ? ", …" : ""}), so no definition's parts can be told apart` : null;
    for (let e = 0; e < n; e++) {
      if (def[e] < 0 || !E.alive(e) || absent[e] !== 0) continue;
      const g = E.guid(e);
      if (this._byGuid.has(g)) continue;   // 同一个 GUID 的第二行：第一行那里已经记成断了
      const d = this._add(g);
      if (this._dup !== null) { this._broken(d, this._dup); continue; }
      const k = KIND_OF[D!.text("kind", def[e])];
      if (k === undefined) { this._broken(d, `definition ${g} has kind ${JSON.stringify(D!.text("kind", def[e]))}, not one of empty / mesh / brep`); continue; }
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
      if (home < 0) { this._broken(d, `definition ${g} ${why}, so where its parts live cannot be told`); continue; }
      const id = blockId("parts", E.guid(home));
      this.homeBlock[d] = id;
      const b = blockIndex(id);
      if (b < 0) { this.state[d] = UNLOADED; this.why[d] = { state: "unloaded", block: id }; }
      else this.home[d] = b;
    }
  }

  /** 部件摆着的 GUID → 定义号（自己的定义早有了；别的现在才看是从别处来的还是断了，记下来）。 */
  ensure(guid: string): number {
    const d = this._byGuid.get(guid);
    if (d !== undefined) return d;
    const x = this._add(guid);
    this.kind[x] = KIND_NONE;
    if (this._dup !== null) { this._broken(x, this._dup); return x; }
    const r = this._ent.rowOf(guid);
    if (r < 0) { this._broken(x, `${guid} is not in this file`); return x; }
    const ir = r < this._imp.length ? this._imp[r] : -1, imp = tableOf(this._common, "imports");
    const how = ir >= 0 && imp ? imp.text("how", ir) : "";
    // 和 rules.ts alienKindOfImport 一样：链接、嵌入才算从别处来的；as 写着 definition 才当定义
    if ((how === "link" || how === "embed") && imp!.has("as")[ir] === 1 && imp!.text("as", ir) === "definition") {
      this.state[x] = ALIEN;
      this.why[x] = { state: "alien", how, why: `${guid} is taken from another file (${how}); following it into that file is cut 4` };
      return x;
    }
    this._broken(x, this._ent.col("absent")[r] !== 0 ? `${guid} is a placeholder row in common, not a definition` : `${guid} is not a definition`);
    return x;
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
  private _grow(need: number): void {
    let cap = this.kind.length;
    while (cap < need) cap *= 2;
    const g8 = (a: Uint8Array): Uint8Array => { const b = new Uint8Array(cap); b.set(a); return b; };
    const g32 = (a: Int32Array): Int32Array => { const b = new Int32Array(cap); b.set(a); return b; };
    this.kind = g8(this.kind); this.state = g8(this.state);
    this.home = g32(this.home); this.slotHead = g32(this.slotHead); this.slotCount = g32(this.slotCount);
  }
}
