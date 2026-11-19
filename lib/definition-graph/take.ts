// lib/definition-graph/take.ts —— 拿进来（链接、嵌入）、更新、重新指定、帮我找、谁在用它（项目里别的文件）（定稿第三稿 3.5、3.8；施工单第四十一节第 3 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// · 写的只有世界里能改的那一份（World.editable）；别的文件只读。拒绝是返回值，先查完再写。
// · 默认拿法：那份文件在我所在的最外面一层项目之内 = 链接；伸到外面（或者我不在任何项目里）= 嵌入。
// · 是不是同一个按来历认：同一份文件（同一个地址）、同一个 GUID、同一种拿法 = 用已有的那一份，不比内容。
// · 嵌入 = 从那份文件切一片：它和它用到的东西（定义的部件摆着的、材质槽指着的、材质指着的贴图……）全带进来，每样换一个这边的 GUID、各记各的来历；
//   部件自己的 GUID 也换新的（同一样东西从两份文件嵌两次不撞）。切片要那份文件存过（读的是存着的字节）；用到的东西里有它自己拿来的（alien）= 拒（这一刀不做）。
// · 追加、换拿法、提出去、项目的口岸（放成一份新文件）、粘贴和马后炮：这一刀没做（施工记录写着）。
import { ALIEN_AS, BLOCK_TABLES, COMMON_BLOCK, EMBED_TABLES, ProjectFile, blockId, defaultBlockPath, encodeTablesBlock, stampOfBytes, type EmbedContent, type EmbedItem } from "../file-format/index.ts";
import { Doc, type Block, type Step, type Table, type TableDecl } from "../undo-tables/index.ts";
import type { FileActions, Outcome, Refusal } from "./actions.ts";
import { MODEL_SUFFIX, childOf, folderOf, resolveAddress, writeAddress } from "./address.ts";
import { hooked, rawCells } from "./rows.ts";
import type { HomePath, Where } from "./types.ts";
import type { World } from "./world.ts";

export type How = "link" | "embed";
export interface Taken {
  /** 这边的 GUID（部件摆它、材质槽指它都用这个）。 */
  readonly guid: string;
  readonly how: How;
  /** 来历一样的已经有了，用的是那一份。 */
  readonly reused: boolean;
}
/** prepare 交回的计划（take 照它写）。 */
export interface TakePlan {
  readonly file: HomePath;
  /** 计划时那份文件的写计数（写之前核对没变）。 */
  readonly writes: number;
  readonly how: How;
  readonly written: string;
  readonly root: string;
  readonly as: string;
  /** 来历一样的已经有了：这边的 GUID。 */
  readonly reuse: string | null;
  readonly embed: Sliced | null;
}
/**
 * 一份文件里自己的一个定义，照行读出来（追加读那边的、提出去读这边的）。内容 = 挂在它名下的全部行（定义第 3 条）：
 * definition / name / part_block 各有专门的写法；别的（材质槽、UV 槽、对称、参考线、人的表……）照行带，引用栏换成 GUID（refs）。
 * 不带的只有那份文件自己的安排：场景那一行、住在哪、货架、来历（SKIP_OWN）；部件上的层那一行（契约第十一节第 18 条）。edited by Claude Opus 5.5 2026-11-19
 */
interface OwnRow { readonly table: string; readonly cells: Record<string, unknown>; readonly refs: Readonly<Record<string, string>> }
interface OwnDef { readonly kind: string; readonly name: string | undefined; readonly geometry: Uint8Array | undefined; readonly rows: readonly OwnRow[]; readonly parts: readonly { readonly guid: string; readonly of: string; readonly rows: PastePart["rows"] }[] }
const SKIP_OWN: ReadonlySet<string> = new Set(["definition", "name", "part_block", "lives_in", "scene", "imports", "shelf_item", "shelf_folder"]);
/** 一行照抄：引用栏拿出来换成 GUID（指着自己的那一栏 entity 不算）。 */
function ownRow(B: Block, table: string, row: number): OwnRow {
  const T = B.tables.get(table)!, cells = rawCells(T, row), refs: Record<string, string> = {};
  for (const c of T.columns) if (c.ref !== undefined && c.name !== "entity" && c.name in cells) { refs[c.name] = B.tables.get(c.ref)!.guid(cells[c.name] as number); delete cells[c.name]; }
  return { table, cells, refs };
}
async function readOwn(f: ProjectFile, guid: string): Promise<Outcome<OwnDef>> {
  const C = f.doc.block(COMMON_BLOCK);
  if (!C) return no("not-loaded", "the common block is not loaded");
  const e = C.tables.get("entity")!.rowOf(guid);
  if (e < 0) return no("unknown-guid", `${guid} has no row`);
  let kind = "", name: string | undefined, geo: string | null = null;
  const own: OwnRow[] = [];
  for (const h of hooked(C, e)) {
    const cells = rawCells(C.tables.get(h.table)!, h.row);
    if (h.table === "definition") { kind = String(cells.kind); geo = cells.file == null ? null : String(cells.file); }
    else if (h.table === "name") name = String(cells.text);
    else if (!SKIP_OWN.has(h.table)) own.push(ownRow(C, h.table, h.row));
  }
  const bid = blockId("parts", guid), B = f.doc.block(bid);
  if (!B) return no("not-loaded", `block ${bid} is not loaded`, );
  const PE = B.tables.get("entity")!, PT = B.tables.get("part")!, parts: OwnDef["parts"][number][] = [];
  for (let r = 0; r < PT.count; r++) {
    if (PE.guid(PT.col("in")[r]) !== guid) continue;
    const pe = PT.col("entity")[r], pg = PE.guid(pe), rows: { table: string; cells: Record<string, unknown> }[] = [];
    for (const h of hooked(B, pe)) {
      if (h.table === "part" || h.table === "in_layer") continue;
      const x = ownRow(B, h.table, h.row);
      if (Object.keys(x.refs).length) return no("contract", `part ${pg} carries ${h.table}, which points at other things; rows on parts that point elsewhere are not carried yet`);
      rows.push({ table: h.table, cells: x.cells });
    }
    parts.push({ guid: pg, of: PE.guid(PT.col("of")[r]), rows });
  }
  let geometry: Uint8Array | undefined;
  if (geo !== null) geometry = f.doc.block(blockId("geometry", guid))?.bytes ?? await f.savedWholeBlock(geo);
  return { ok: true, value: { kind, name, geometry, rows: own, parts } };
}
/** prepareAppend 交回的计划。 */
export interface AppendPlan { readonly file: HomePath; readonly writes: number; readonly guid: string; readonly how: How; readonly written: string; readonly kind: string; readonly name: string | undefined; readonly geometry: Uint8Array | undefined; readonly rest: EmbedContent | null; readonly links: readonly PasteLink[]; readonly parts: readonly PastePart[]; readonly rows: readonly OwnRow[] }
/** prepareExtract 交回的计划：新文件的身份和字节 + 这边换成链接要的。 */
export interface ExtractPlan { readonly path: HomePath; readonly bytes: Uint8Array; readonly file: HomePath; readonly writes: number; readonly guid: string; readonly written: string }
/** 部件那一块一定有的表（程序的摆放表）；别的表要那一块自己声明着才写得进去。 */
const PASTE_ROWS: ReadonlySet<string> = new Set(["position", "rotation", "scale", "hidden", "locked"]);
export interface PastePart { readonly guid: string; readonly of: string; readonly rows: readonly { readonly table: string; readonly cells: Record<string, unknown> }[] }
interface PasteLink { readonly guid: string; readonly remote: string; readonly as: string }
/** preparePaste 交回的计划：parts 里的 of 已经是这边的 GUID。 */
export interface PastePlan { readonly file: HomePath; readonly writes: number; readonly into: string; readonly how: How; readonly written: string; readonly links: readonly PasteLink[]; readonly embed: Sliced | null; readonly parts: readonly PastePart[] }
/** preparePort 交回的计划：path 上放 bytes（项目里的新文件），放成了照 link 链接它。 */
export interface PortPlan { readonly path: HomePath; readonly bytes: Uint8Array | null; readonly link: TakePlan }
/** prepareSwitch 交回的计划。content = 换完之后从那份文件嵌着的整份（嵌入 → 链接后一样都不剩 = null）。 */
export interface SwitchPlan { readonly file: HomePath; readonly writes: number; readonly guid: string; readonly to: How; readonly externalFile: string; readonly remote: string; readonly as: string; readonly content: EmbedContent | null }
export interface Sliced { readonly content: EmbedContent; readonly local: ReadonlyMap<string, string> }
/** 这份文件里一样拿来的东西的来历。 */
export interface Origin { readonly guid: string; readonly how: string; readonly as: string | null; readonly remote: string; readonly written: string | null; readonly file: HomePath | null; readonly externalFile: string | null }

const no = (code: Refusal["code"], message: string): Outcome<never> => ({ ok: false, refusal: { code, message } });
const AS: ReadonlySet<string> = new Set(ALIEN_AS);

export class Take {
  private readonly _w: World;
  private readonly _mint: () => string;
  /** mint = 新 GUID 从哪来（这一层不碰随机数；app 给 crypto 的，测试给确定的）。 */
  constructor(world: World, mint: () => string) { this._w = world; this._mint = mint; }

  // ───────────── 问 ─────────────

  /** 默认拿法（定稿 3.5）：from 在能改的那份所在的最外面一层项目之内 = link；否则 embed。 */
  defaultHow(from: HomePath): How {
    const me = this._w.editable;
    const b = me === null ? null : this._w.file(me)?.base ?? null;
    if (!b || b.kind !== "project-root") return "embed";
    const outer = b.roots[b.roots.length - 1];
    return outer === "" || from.startsWith(`${outer}/`) ? "link" : "embed";
  }
  /** 能改的那份里一样东西的来历（不是拿来的 = null）。 */
  origin(guid: string): Origin | null {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    return f && me !== null ? originIn(this._w, f, me, guid) : null;
  }

  // ───────────── 拿进来 ─────────────

  /**
   * 拿进来的第一步（异步，什么都不写）：查完、要嵌入就从那份文件切好一片、读好字节，交回一个计划。how 不给 = 默认拿法。
   * 拒：没有能改的（not-editable）；那份没读到（pending / unreadable）；那份文件里没有它（unknown-guid）；不是能拿的种类、从自己拿（wrong-kind）；
   * 嵌入时那份有没存的改动（unsaved）、用到的东西里有拿来的（embedded）、部件在层上（contract）。
   */
  async prepare(a: { readonly from: Where; readonly how?: How }): Promise<Outcome<TakePlan>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    if (a.from.file === me) return no("wrong-kind", `${a.from.guid} is in the editable file itself; taking is from another file`);
    const src = this._source(a.from.file);
    if (!src.ok) return src;
    const k = src.value.resolve(a.from.guid);
    if (k === null) return no("unknown-guid", `${a.from.file} has no ${a.from.guid}`);
    const as = k.startsWith("alien:") ? k.slice(6) : k;
    if (!AS.has(as)) return no("wrong-kind", `${a.from.guid} in ${a.from.file} is a ${k}; only ${[...AS].join(", ")} are taken`);
    const how = a.how ?? this.defaultHow(a.from.file);
    const written = writeAddress(this._w.file(me)!.base!, a.from.file);
    const at = { file: me, writes: f.doc.writeCount };
    const have = this._find(f, written, a.from.guid, how);
    if (have) return { ok: true, value: { ...at, how, written, root: a.from.guid, reuse: have, as, embed: null } };
    if (how === "link") return { ok: true, value: { ...at, how, written, root: a.from.guid, reuse: null, as, embed: null } };
    // 嵌入：这份文件以前从那边嵌过的连同这一样一起重新切（replaceEmbed 是整份换），以前的这边 GUID 不变
    const ext = findExternalFile(f, written);
    const keep = ext === null ? new Map<string, string>() : embeddedFrom(f, ext);
    const sl = await slice(src.value, [...keep.keys(), a.from.guid], keep, this._mint);
    if (!sl.ok) return sl;
    return { ok: true, value: { ...at, how, written, root: a.from.guid, reuse: null, as, embed: sl.value } };
  }
  /** 拿进来的第二步（一步里写）：照计划写。计划之后这份文件又改过、换了能改的那份 = 拒 contract（重新 prepare）。 */
  take(step: Step, plan: TakePlan): Outcome<Taken> {
    const f = this._w.editable === plan.file ? this._w.projectFile(plan.file) : null;
    if (!f) return no("not-editable", `${plan.file} is no longer the editable file`);
    if (f.doc.writeCount !== plan.writes) return no("contract", "the editable file changed after this was prepared; prepare again");
    if (plan.reuse !== null) return { ok: true, value: { guid: plan.reuse, how: plan.how, reused: true } };
    try {
      const ext = this._externalFile(step, f, plan.written);
      if (plan.how === "link") {
        const g = this._mint();
        addImport(step, f, g, { file: ext, remote: plan.root, how: "link", as: plan.as });
        return { ok: true, value: { guid: g, how: "link", reused: false } };
      }
      f.replaceEmbed(step, ext, plan.embed!.content);
      return { ok: true, value: { guid: plan.embed!.local.get(plan.root)!, how: "embed", reused: false } };
    } catch (e) { return no("contract", (e as Error).message); }
  }

  /**
   * 更新的第一步（异步，不写）：嵌入的照来历回那份文件重新切一遍，这边的 GUID 不变。链接的不用更新（value = null）。
   * 拒：不是拿来的（unknown-guid）；那份没读到（pending / unreadable）；那边没有这样东西了（unknown-guid；「留着、标着那边没有了」这一刀没做）。
   */
  async prepareUpdate(guid: string): Promise<Outcome<TakePlan | null>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const o = originIn(this._w, f, me, guid);
    if (!o) return no("unknown-guid", `${guid} is not taken from another file`);
    if (o.how !== "embed") return { ok: true, value: null };
    if (o.file === null || o.externalFile === null || o.written === null) return no("unreadable", `the origin of ${guid} does not resolve to a file in the home`);
    const src = this._source(o.file);
    if (!src.ok) return src;
    const keep = embeddedFrom(f, o.externalFile);
    const gone = [...keep.keys()].filter((r) => src.value.resolve(r) === null);
    if (gone.length) return no("unknown-guid", `${o.file} no longer has ${gone.join(", ")}`);
    const sl = await slice(src.value, [...keep.keys()], keep, this._mint);
    if (!sl.ok) return sl;
    return { ok: true, value: { file: me, writes: f.doc.writeCount, how: "embed", written: o.written, root: o.remote, reuse: null, as: o.as ?? "definition", embed: sl.value } };
  }

  /**
   * 换拿法的第一步（异步，不写；定稿 3.5「马后炮」：拿进来、粘贴之后改主意也走这里）：链接 ↔ 嵌入，这边的 GUID 不变，摆着它的部件不动。
   * 已经是 to = value null（不用换）。拒：不是拿来的（unknown-guid）；那份没读到（pending / unreadable）；那边没有了（unknown-guid）；
   * 嵌入 → 链接时，从那份嵌着的别的东西还用着它（in-use：先换那一样）；链接 → 嵌入时，这份文件 common 里还有别的行指着它（in-use：这一刀只换部件摆着的）；
   * 那边已经以别的 GUID 嵌着同一样（guid-taken）。追加（append）这一刀没做。
   */
  async prepareSwitch(guid: string, to: How): Promise<Outcome<SwitchPlan | null>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const o = originIn(this._w, f, me, guid);
    if (!o) return no("unknown-guid", `${guid} is not taken from another file`);
    if (o.how === to) return { ok: true, value: null };
    if (o.how !== "link" && o.how !== "embed") return no("wrong-kind", `${guid} is taken as ${o.how}; only link and embed switch in this knife`);
    if (o.file === null || o.externalFile === null) return no("unreadable", `the origin of ${guid} does not resolve to a file in the home`);
    const src = this._source(o.file);
    if (!src.ok) return src;
    if (src.value.resolve(o.remote) === null) return no("unknown-guid", `${o.file} no longer has ${o.remote}`);
    const keep = new Map(embeddedFrom(f, o.externalFile));
    const at = { file: me, writes: f.doc.writeCount, guid, to, externalFile: o.externalFile, remote: o.remote, as: o.as ?? "definition" };
    if (to === "link") {
      keep.delete(o.remote);
      if (!keep.size) return { ok: true, value: { ...at, content: null } };
      const sl = await slice(src.value, [...keep.keys()], keep, this._mint);
      if (!sl.ok) return sl;
      if (sl.value.local.has(o.remote)) return no("in-use", `something else embedded from ${o.file} uses ${guid}; switch that first`);
      return { ok: true, value: { ...at, content: sl.value.content } };
    }
    const E = f.table(COMMON_BLOCK, "entity"), e = E.rowOf(guid);
    const others = e < 0 ? [] : E.referrers(e).filter((g) => !(g.table === "imports" && g.column === "entity"));
    if (others.some((g) => g.rows.length)) return no("in-use", `rows in this file's common point at ${guid} (${others.map((g) => `${g.table}.${g.column}`).join(", ")}); only what parts place switches in this knife`);
    const twin = keep.get(o.remote);
    if (twin !== undefined) return no("guid-taken", `${o.remote} from ${o.file} is already embedded here as ${twin}`);
    keep.set(o.remote, guid);
    const sl = await slice(src.value, [...keep.keys()], keep, this._mint);
    if (!sl.ok) return sl;
    return { ok: true, value: { ...at, content: sl.value.content } };
  }
  /** 换拿法的第二步（一步里写）。计划之后这份文件又改过 = 拒 contract（重新 prepareSwitch）。 */
  switchHow(step: Step, plan: SwitchPlan): Outcome<void> {
    const f = this._w.editable === plan.file ? this._w.projectFile(plan.file) : null;
    if (!f) return no("not-editable", `${plan.file} is no longer the editable file`);
    if (f.doc.writeCount !== plan.writes) return no("contract", "the editable file changed after this was prepared; prepare again");
    try {
      const E = f.table(COMMON_BLOCK, "entity"), I = f.table(COMMON_BLOCK, "imports");
      if (plan.to === "link") {
        f.replaceEmbed(step, plan.externalFile, plan.content, { release: [plan.guid] });
        let e = E.rowOf(plan.guid);
        if (e < 0) e = E.addRow(step, { guid: plan.guid, absent: 0 });
        else E.set(step, "absent", e, 0);
        I.addRow(step, { entity: e, file: E.rowOf(plan.externalFile), remote_guid: plan.remote, how: "link", as: plan.as });
      } else {
        const r = importRow(f, plan.guid)!;
        I.deleteRow(step, r);
        E.deleteRow(step, E.rowOf(plan.guid));
        f.replaceEmbed(step, plan.externalFile, plan.content);
      }
    } catch (e) { return no("contract", (e as Error).message); }
    return { ok: true, value: undefined };
  }

  /**
   * 粘贴的第一步（定稿 3.5「拿和粘贴的时候不弹窗：照默认做完，马后炮里能换拿法」；异步，什么都不写）：
   * 别的文件里的几个部件（那份文件里部件的 GUID）摆进这边的定义 into；部件用到的定义照默认拿法拿进来（来历一样的用已有那一份），
   * 部件的位置、转、缩放、藏、锁照抄，部件的 GUID 新铸。
   * 拒：没有能改的；从自己粘（wrong-kind：一份文件之内是复制）；那份没读到；那份里没有这个部件（unknown-guid）；部件在层上（contract：层不跨文件带）；
   * 要嵌入的那一份切片拒的（同 prepare）。into 不对、绕圈：第二步里 addPart 拒。
   */
  async preparePaste(a: { readonly from: HomePath; readonly parts: readonly string[]; readonly into: string }): Promise<Outcome<PastePlan>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    if (a.from === me) return no("wrong-kind", "pasting from the editable file itself is copying, not taking");
    const src = this._source(a.from);
    if (!src.ok) return src;
    const how = this.defaultHow(a.from), written = writeAddress(this._w.file(me)!.base!, a.from);
    const parts: PastePart[] = [], ofs: string[] = [];
    for (const pg of a.parts) {
      let hit: { block: Block; row: number } | null = null;
      for (const b of src.value.blocks()) {
        if (b.kind !== "parts") continue;
        const B = src.value.doc.block(b.id);
        const r = B ? B.tables.get("entity")!.rowOf(pg) : -1;
        if (B && r >= 0) { hit = { block: B, row: r }; break; }
      }
      if (!hit) return no("unknown-guid", `${a.from} has no part ${pg} (or its parts are not loaded)`);
      const PE = hit.block.tables.get("entity")!, PT = hit.block.tables.get("part")!;
      let of: string | null = null;
      const rows: { table: string; cells: Record<string, unknown> }[] = [];
      for (const h of hooked(hit.block, hit.row)) {
        if (h.table === "part") { of = PE.guid(PT.col("of")[h.row]); continue; }
        if (h.table === "in_layer") continue;   // 层不跨文件、不拒（契约第十一节第 18 条；edited by Claude Opus 5.5 2026-11-19）
        const x = ownRow(hit.block, h.table, h.row);
        if (Object.keys(x.refs).length) return no("contract", `part ${pg} carries ${h.table}, which points at other things; rows on parts that point elsewhere are not carried yet`);
        if (!f.doc.block(blockId("parts", f.homeOf(a.into) ?? a.into))?.tables.has(h.table) && !PASTE_ROWS.has(h.table)) return no("contract", `part ${pg} carries ${h.table}, which the parts block here does not declare; declaring a table in a step is not in the data layer`);
        rows.push({ table: h.table, cells: x.cells });
      }
      if (of === null) return no("unknown-guid", `${pg} in ${a.from} is not a part`);
      if (!ofs.includes(of)) ofs.push(of);
      parts.push({ guid: this._mint(), of, rows });
    }
    // 用到的定义：链接的各自一行（已有就用已有的）；嵌入的和以前从那份嵌过的一起切一次（replaceEmbed 整份换）
    const local = new Map<string, string>(), links: PasteLink[] = [];
    let embed: Sliced | null = null;
    if (how === "link") {
      for (const of of ofs) {
        const k = src.value.resolve(of);
        if (k === null) return no("unknown-guid", `${a.from} has no ${of}`);
        const as = k.startsWith("alien:") ? k.slice(6) : k;
        const have = this._find(f, written, of, "link");
        const g = have ?? this._mint();
        local.set(of, g);
        if (!have) links.push({ guid: g, remote: of, as });
      }
    } else {
      const ext = findExternalFile(f, written);
      const keep = ext === null ? new Map<string, string>() : embeddedFrom(f, ext);
      const sl = await slice(src.value, [...new Set([...keep.keys(), ...ofs])], keep, this._mint);
      if (!sl.ok) return sl;
      embed = sl.value;
      for (const of of ofs) local.set(of, sl.value.local.get(of)!);
    }
    return { ok: true, value: { file: me, writes: f.doc.writeCount, into: a.into, how, written, links, embed, parts: parts.map((p) => ({ ...p, of: local.get(p.of)! })) } };
  }
  /**
   * 粘贴的第二步（一步里写）。计划之后这份又改过 = 拒 contract（重新 preparePaste）。
   * 先写来历和口岸，再一个个摆部件；addPart 拒（into 不对、绕圈……）= 原样交回，这一步已经写了一半，调的人取消这一步。数据层抛的原样抛。
   */
  paste(step: Step, plan: PastePlan): Outcome<{ readonly parts: readonly string[] }> {
    const f = this._w.editable === plan.file ? this._w.projectFile(plan.file) : null, A = this._w.actions();
    if (!f || !A) return no("not-editable", `${plan.file} is no longer the editable file`);
    if (f.doc.writeCount !== plan.writes) return no("contract", "the editable file changed after this was prepared; prepare again");
    if (plan.links.length || plan.embed) {
      const ext = this._externalFile(step, f, plan.written);
      for (const l of plan.links) addImport(step, f, l.guid, { file: ext, remote: l.remote, how: "link", as: l.as });
      if (plan.embed) f.replaceEmbed(step, ext, plan.embed.content);
    }
    return this._placeParts(step, f, A, plan.into, plan.parts);
  }

  /**
   * 追加的第一步（定稿 3.7「变成这份文件自己的」；异步，什么都不写）：这份文件拿来的一个定义（链接的、嵌入的），照那边的行抄进来变成自己的，GUID 不动。
   * 抄：种类、名字、几何、它的部件（部件 GUID 新铸，位置等照抄）；部件摆的东西照原来的拿法——嵌入的还在口岸里（口岸照剩下的重切），链接的用已有那一行或新加一行。
   * 拒：不是拿来的定义（wrong-kind）；那份没读到 / 没存（同 prepare）；那边的它也是拿来的（embedded）；那边它身上有别的（场景、住在别人块里、镜像、槽……= wrong-kind）；
   * 部件在层上（contract）；口岸里别的东西用着它（in-use：它得留在口岸里）。
   */
  async prepareAppend(a: { readonly guid: string }): Promise<Outcome<AppendPlan>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const o = this.origin(a.guid);
    if (!o || o.as !== "definition") return no("wrong-kind", `${a.guid} is not a definition taken into this file`);
    if (o.file === null) return no("not-loaded", `the file ${a.guid} is taken from is not known (${o.written})`);
    const src = this._source(o.file);
    if (!src.ok) return src;
    if (src.value.doc.isDirty()) return no("unsaved", "the file to take from has changes that are not saved; appending reads its saved rows");
    if (src.value.resolve(o.remote) !== "definition") return no("embedded", `${o.remote} in ${o.file} is not that file's own; append from where it lives`);
    const d = await readOwn(src.value, o.remote);
    if (!d.ok) return d;
    const parts: PastePart[] = [], links: PasteLink[] = [], refsLocal = new Map<string, string>();
    let rest: EmbedContent | null = null;
    if (o.how === "embed") {
      const ext = findExternalFile(f, o.written!)!, keep = embeddedFrom(f, ext);
      const others = [...keep.keys()].filter((g) => g !== o.remote);
      if (others.length) {
        const sl = await slice(src.value, others, keep, this._mint);
        if (!sl.ok) return sl;
        if (sl.value.local.has(o.remote)) return no("in-use", `other things embedded from ${o.file} use ${a.guid}; it stays embedded with them`);
        rest = sl.value.content;
      }
      for (const p of d.value.parts) {
        const local = keep.get(p.of);
        if (local === undefined) return no("contract", `${p.of} is not embedded next to ${a.guid}`);
        parts.push({ guid: p.guid, of: local, rows: p.rows });
      }
      for (const x of d.value.rows) for (const [c, g] of Object.entries(x.refs)) {
        const local = keep.get(g);
        if (local === undefined) return no("contract", `${a.guid} carries ${x.table}.${c} → ${g}, which is not embedded next to it`);
        refsLocal.set(g, local);
      }
    } else {
      const made = new Map<string, string>();
      for (const p of d.value.parts) {
        let local = this._find(f, o.written!, p.of, "link") ?? made.get(p.of) ?? null;
        if (local === null) {
          const k = src.value.resolve(p.of);
          if (k === null) return no("unknown-guid", `${o.file} has no ${p.of}`);
          local = this._mint(); made.set(p.of, local);
          links.push({ guid: local, remote: p.of, as: k.startsWith("alien:") ? k.slice(6) : k });
        }
        parts.push({ guid: p.guid, of: local, rows: p.rows });
      }
      // 内容里指着的别的东西（材质槽 → 材质……）：这边已经有来历一样的就用它，没有就照这份的拿法（链接）拿进来（定义第 1 条：别的东西各自的拿法不动）
      for (const x of d.value.rows) for (const g of Object.values(x.refs)) {
        let local = this._find(f, o.written!, g, "link") ?? made.get(g) ?? null;
        if (local === null) {
          const k = src.value.resolve(g);
          if (k === null) return no("unknown-guid", `${o.file} has no ${g}`);
          local = this._mint(); made.set(g, local);
          links.push({ guid: local, remote: g, as: k.startsWith("alien:") ? k.slice(6) : k });
        }
        refsLocal.set(g, local);
      }
    }
    const C = f.doc.block(COMMON_BLOCK)!;
    for (const x of d.value.rows) if (!C.tables.has(x.table)) return no("contract", `${a.guid} carries ${x.table}, which this file does not declare; declaring a table in a step is not in the data layer`);
    const rows = d.value.rows.map((x) => ({ table: x.table, cells: x.cells, refs: Object.fromEntries(Object.entries(x.refs).map(([c, g]) => [c, refsLocal.get(g)!])) }));
    return { ok: true, value: { file: me, writes: f.doc.writeCount, guid: a.guid, how: o.how === "embed" ? "embed" : "link", written: o.written!, kind: d.value.kind, name: d.value.name, geometry: d.value.geometry, rest, links, parts, rows } };
  }
  /**
   * 追加的第二步（一步里写；不包 try / catch：数据层抛的原样抛）：数据层 ownTaken 换身份，再加链接行、摆部件。
   * 计划之后这份又改过 = 拒 contract。addPart 拒 = 原样交回（这一步写了一半，调的人取消这一步）。
   */
  append(step: Step, plan: AppendPlan): Outcome<{ readonly parts: readonly string[] }> {
    const f = this._w.editable === plan.file ? this._w.projectFile(plan.file) : null, A = this._w.actions();
    if (!f || !A) return no("not-editable", `${plan.file} is no longer the editable file`);
    if (f.doc.writeCount !== plan.writes) return no("contract", "the editable file changed after this was prepared; prepare again");
    f.ownTaken(step, plan.guid, { kind: plan.kind, geometry: plan.geometry, name: plan.name }, plan.how === "embed" ? plan.rest : undefined);
    if (plan.links.length) {
      const ext = this._externalFile(step, f, plan.written);
      for (const l of plan.links) addImport(step, f, l.guid, { file: ext, remote: l.remote, how: "link", as: l.as });
    }
    writeOwnRows(step, f, plan.guid, plan.rows);
    return this._placeParts(step, f, A, plan.guid, plan.parts);
  }

  /**
   * 提出去的第一步（定稿 3.8；异步，什么都不写）：这份文件自己的一个定义搬进项目里一份新文件（这份文件所在的文件夹，名字 = 它的 GUID），这边变成链接它，GUID 和摆着它的部件不动。
   * 新文件里：它自己（同一个 GUID，种类、名字、几何、部件照抄、部件 GUID 不变）；它摆的东西——这份文件自己的 = 链接回这份文件，这份文件链接来的 = 链接到同一份，嵌入的 = 拒 embedded。
   * 拒：不在项目里（no-project）；不是这份文件自己的定义 / 身上有别的（wrong-kind）；块没装（not-loaded）；新文件那个名字已经有了（guid-taken）。
   */
  async prepareExtract(a: { readonly guid: string }): Promise<Outcome<ExtractPlan>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const b = this._w.file(me)!.base!;
    if (b.kind !== "project-root") return no("no-project", `${me} is not in a project; extracting writes a new project file`);
    if (f.resolve(a.guid) !== "definition" || this.origin(a.guid)) return no("wrong-kind", `${a.guid} is not a definition of this file's own`);
    // 场景那一行是这份文件自己的安排、不随东西走（定义第 3 条），可它也不能挂在链接上（只挂在定义上）：换完的样子算不出来 = 拒。edited by Claude Opus 5.5 2026-11-19
    { const C = f.doc.block(COMMON_BLOCK); if (C && hooked(C, C.tables.get("entity")!.rowOf(a.guid)).some((h) => h.table === "scene")) return no("wrong-kind", `${a.guid} is an entry (scene) of this file; the entry stays here and cannot hang on a link`); }
    const d = await readOwn(f, a.guid);
    if (!d.ok) return d;
    const folder = folderOf(me), path = childOf(folder, `${a.guid}${MODEL_SUFFIX}`);
    if ((await this._w.listFolder(folder)).files.includes(path)) return no("guid-taken", `${path} is already in the home`);
    const nb = { file: path, base: b.base, kind: "project-root" as const, roots: b.roots, complete: true };
    const deps: { local: string; written: string; remote: string; as: string }[] = [], made = new Map<string, string>();
    // 它用到的：部件摆着的、内容里的行指着的（材质槽 → 材质……）。这份自己的 = 链接回这份；链接来的 = 链接到同一份；嵌入的 = 拒
    const used = [...d.value.parts.map((p) => p.of), ...d.value.rows.flatMap((x) => Object.values(x.refs))];
    for (const g of used) {
      if (made.has(g)) continue;
      const k = f.resolve(g), o = this.origin(g);
      if (k === null) return no("unknown-guid", `${me} has no ${g}`);
      if (o && o.how !== "link") return no("embedded", `${a.guid} uses ${g}, which is embedded here; embedded things do not travel by link`);
      if (o && o.file === null) return no("not-loaded", `the file ${g} is linked from is not known (${o.written})`);
      const local = this._mint(); made.set(g, local);
      deps.push(o ? { local, written: writeAddress(nb, o.file!), remote: o.remote, as: o.as ?? "definition" } : { local, written: writeAddress(nb, me), remote: g, as: k });
    }
    const nf = this._w.newFile();
    { const NC = nf.doc.block(COMMON_BLOCK)!; for (const x of d.value.rows) if (!NC.tables.has(x.table)) return no("contract", `${a.guid} carries ${x.table}, which a new file does not declare; declaring a table in a step is not in the data layer`); }
    const s = nf.doc.begin({ name: "extract" });
    for (const x of deps) addImport(s, nf, x.local, { file: this._externalFile(s, nf, x.written), remote: x.remote, how: "link", as: x.as });
    nf.addDefinition(s, { guid: a.guid, kind: d.value.kind, geometry: d.value.geometry, name: d.value.name });
    writeOwnRows(s, nf, a.guid, d.value.rows.map((x) => ({ ...x, refs: Object.fromEntries(Object.entries(x.refs).map(([c, g]) => [c, made.get(g)!])) })));
    for (const p of d.value.parts) {
      const r = nf.addPart(s, a.guid, made.get(p.of)!, p.guid), P = nf.doc.block(r.block)!;
      for (const x of p.rows) P.tables.get(x.table)!.addRow(s, { entity: r.row, ...x.cells });
    }
    s.commit();
    const out: Uint8Array[] = [];
    await nf.save({ sink: { write: async (c: Uint8Array) => { out.push(c.slice()); } }, workbench: new Map() });
    const bytes = new Uint8Array(out.reduce((n, c) => n + c.length, 0));
    let at = 0; for (const c of out) { bytes.set(c, at); at += c.length; }
    return { ok: true, value: { path, bytes, file: me, writes: f.doc.writeCount, guid: a.guid, written: writeAddress(b, path) } };
  }
  /** 提出去的第二步：放进家（同 placePort）。 */
  placeExtract(plan: ExtractPlan): Promise<Outcome<void>> { return this.placePort(plan); }
  /** 提出去的第三步（一步里写；不包 try / catch）：数据层 linkOwn 换身份。计划之后这份又改过 = 拒 contract。 */
  extract(step: Step, plan: ExtractPlan): Outcome<void> {
    const f = this._w.editable === plan.file ? this._w.projectFile(plan.file) : null;
    if (!f) return no("not-editable", `${plan.file} is no longer the editable file`);
    if (f.doc.writeCount !== plan.writes) return no("contract", "the editable file changed after this was prepared; prepare again");
    f.linkOwn(step, plan.guid, { externalFile: this._externalFile(step, f, plan.written), remote: plan.guid });
    return { ok: true, value: undefined };
  }

  private _placeParts(step: Step, f: ProjectFile, A: FileActions, into: string, parts: readonly PastePart[]): Outcome<{ readonly parts: readonly string[] }> {
    for (const p of parts) {
      const r = A.addPart(step, { guid: p.guid, in: into, of: p.of });
      if (!r.ok) return r;
      const P = f.doc.block(blockId("parts", f.homeOf(into)!))!, e = P.tables.get("entity")!.rowOf(p.guid);
      for (const x of p.rows) P.tables.get(x.table)!.addRow(step, { entity: e, ...x.cells });
    }
    return { ok: true, value: { parts: parts.map((p) => p.guid) } };
  }

  /**
   * 文件夹项目的口岸第一步（定稿 3.6；异步，什么都不写）：项目外面的一样东西切好，编成项目根下 imports/ 里一份新文件的字节
   * （普通工程文件：只有一个口岸，嵌着它、记着来历），再备好这边链接它的计划。新文件的名字 = 那边的 GUID + .catsup。
   * 拒：没有能改的（not-editable）；能改的那份不在项目里（no-project：单文件项目用 prepare 嵌进自己）；那份在项目里（wrong-kind：项目里的用链接）；
   * 那个路径上已经有文件（guid-taken：项目里找来历一样的那一份链接过去，这一刀没做）；那份没读到、没有它、切片拒的（同 prepare）。
   */
  async preparePort(a: { readonly from: Where }): Promise<Outcome<PortPlan>> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const b = this._w.file(me)!.base!;
    if (b.kind !== "project-root") return no("no-project", `${me} is not in a project; embed into the file itself instead`);
    const outer = b.roots[b.roots.length - 1];
    if (outer === "" || a.from.file.startsWith(`${outer}/`)) return no("wrong-kind", `${a.from.file} is inside the project; link it instead`);
    const src = this._source(a.from.file);
    if (!src.ok) return src;
    const k = src.value.resolve(a.from.guid);
    if (k === null) return no("unknown-guid", `${a.from.file} has no ${a.from.guid}`);
    if (!AS.has(k)) return no(k.startsWith("alien:") ? "embedded" : "wrong-kind", `${a.from.guid} in ${a.from.file} is a ${k}; the port carries only what that file has itself`);
    // 定稿 3.6：项目里已经有来历一样的（某份文件嵌着那份里的这一样）就链接那一份，不再放第二份。认它靠头里的来历，不靠它在哪个文件夹。
    // 扫得不全（有的没读到 / 列得不全）又没找到 = 说不准有没有：拒，不放第二份。edited by Claude Opus 5.5 2026-11-19
    const scan = await this._w.projectFiles(me);
    await this._w.fetch(scan.files);
    let unread = !scan.complete;
    for (const p of scan.files) {
      if (p === me) continue;
      const pf = this._w.projectFile(p);
      if (!pf) { unread = true; continue; }
      const E = pf.table(COMMON_BLOCK, "imports"), CE = pf.table(COMMON_BLOCK, "entity");
      for (let r = 0; r < E.end; r++) {
        if (!E.alive(r) || E.text("how", r) !== "embed" || E.guidAt("remote_guid", r) !== a.from.guid) continue;
        const g = CE.guid(E.col("entity")[r]), o = originIn(this._w, pf, p, g);
        if (o && o.file === a.from.file) {
          const reuse = this._find(f, writeAddress(b, p), g, "link");
          return { ok: true, value: { path: p, bytes: null, link: { file: me, writes: f.doc.writeCount, how: "link", written: writeAddress(b, p), root: g, reuse, as: k, embed: null } } };
        }
      }
    }
    if (unread) return no("not-loaded", `not every file of the project was read; cannot tell whether ${a.from.guid} from ${a.from.file} is already in it`);
    const folder = childOf(outer, "imports"), path = childOf(folder, `${a.from.guid}${MODEL_SUFFIX}`);
    const there = await this._w.listFolder(folder);
    if (there.files.includes(path)) return no("guid-taken", `${path} is already in the home and does not carry ${a.from.guid} from ${a.from.file}`);
    const sl = await slice(src.value, [a.from.guid], new Map(), this._mint);
    if (!sl.ok) return sl;
    // 新文件在内存里编好：它的地址从项目根算起（它就在根下的 imports/ 里）
    const nf = this._w.newFile();
    const s = nf.doc.begin({ name: "port" });
    const ext = this._externalFile(s, nf, writeAddress({ file: path, base: outer, kind: "project-root", roots: [outer], complete: true }, a.from.file));
    nf.replaceEmbed(s, ext, sl.value.content);
    // 摆在它自己的货架上（定稿 3.6）
    nf.table(COMMON_BLOCK, "shelf_item").addRow(s, { entity: nf.table(COMMON_BLOCK, "entity").addRow(s, { guid: this._mint(), absent: 0 }), kind: k, target: nf.table(COMMON_BLOCK, "entity").rowOf(sl.value.local.get(a.from.guid)!), order: 0 });
    s.commit();
    const parts: Uint8Array[] = [];
    await nf.save({ sink: { write: (c: Uint8Array) => { parts.push(c.slice()); return Promise.resolve(); } }, workbench: new Map() });
    const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { bytes.set(p, at); at += p.length; }
    const link: TakePlan = { file: me, writes: f.doc.writeCount, how: "link", written: writeAddress(b, path), root: sl.value.local.get(a.from.guid)!, reuse: null, as: k, embed: null };
    return { ok: true, value: { path, bytes, link } };
  }
  /**
   * 口岸第二步：把新文件放进家（家的 put）。家不放 = 拒 not-placed（detail = 家回的为什么）；家抛的原样抛。
   * 放成了再在一步里 take(step, plan.link)：这边链接它。只写新文件和手上这一份，别的文件一个字节不动。
   */
  async placePort(plan: { readonly path: HomePath; readonly bytes: Uint8Array | null }): Promise<Outcome<void>> {
    if (plan.bytes === null) return { ok: true, value: undefined };   // 项目里已经有那一份：不放
    const r = await this._w.place(plan.path, plan.bytes);
    if (!r.ok) return { ok: false, refusal: { code: "not-placed", message: `the home did not take ${plan.path} (${r.why}${r.detail ? `: ${r.detail}` : ""})`, detail: r } };
    return { ok: true, value: undefined };
  }

  /**
   * 重新指定（定稿 3.8）：改一样拿来的东西指着的文件、或者那边的 GUID。链接的两样都能改；嵌入的只改那边的 GUID
   * （换文件 = 口岸跟着换，这一刀没做 = 拒 embedded）。
   */
  retarget(step: Step, a: { readonly guid: string; readonly file?: HomePath; readonly remote?: string }): Outcome<void> {
    const me = this._w.editable, f = me === null ? null : this._w.projectFile(me);
    if (me === null || !f) return no("not-editable", "there is no editable file in this world");
    const o = originIn(this._w, f, me, a.guid);
    if (!o) return no("unknown-guid", `${a.guid} is not taken from another file`);
    if (a.file !== undefined && o.how === "embed") return no("embedded", `${a.guid} is embedded; pointing it at another file is not done in this knife (only its remote GUID)`);
    try {
      const I = f.table(COMMON_BLOCK, "imports"), r = importRow(f, a.guid)!;
      if (a.remote !== undefined) I.set(step, "remote_guid", r, a.remote);
      if (a.file !== undefined) {
        const ext = this._externalFile(step, f, writeAddress(this._w.file(me)!.base!, a.file));
        I.set(step, "file", r, f.table(COMMON_BLOCK, "entity").rowOf(ext));
      }
    } catch (e) { return no("contract", (e as Error).message); }
    return { ok: true, value: undefined };
  }

  // ───────────── 扫项目里别的文件 ─────────────

  /**
   * 帮我找（定稿 3.8）：项目里（不在项目里 = 只有自己）哪几份文件里自己有这个 GUID（不是拿来的那种）。几份都有就都列，不替人挑；
   * 不按名字给候选。unread = 没读到的那几份。
   */
  async find(guid: string): Promise<{ readonly found: readonly HomePath[]; readonly unread: readonly HomePath[]; readonly complete: boolean }> {
    const me = this._w.editable ?? this._w.root;
    const { files, complete } = await this._w.projectFiles(me);
    await this._w.fetch(files);
    const found: HomePath[] = [], unread: HomePath[] = [];
    for (const p of files) {
      const f = this._w.projectFile(p);
      if (!f) { unread.push(p); continue; }
      const k = f.resolve(guid);
      if (k !== null && !k.startsWith("alien:")) found.push(p);
    }
    return { found, unread, complete };
  }
  /**
   * 谁在用它（项目里别的文件那一半，定稿 3.8）：项目里哪几份文件拿了 at（链接或嵌入，来历指着 at.file 里的 at.guid）。
   * 这份文件之内谁在用 = FileActions.usersOf。unread = 没读到的那几份。
   */
  async usersInProject(at: Where): Promise<{ readonly files: readonly HomePath[]; readonly unread: readonly HomePath[]; readonly complete: boolean }> {
    const { files, complete } = await this._w.projectFiles(at.file);
    await this._w.fetch(files);
    const out: HomePath[] = [], unread: HomePath[] = [];
    for (const p of files) {
      if (p === at.file) continue;
      const f = this._w.projectFile(p);
      if (!f) { unread.push(p); continue; }
      const I = f.table(COMMON_BLOCK, "imports"), E = f.table(COMMON_BLOCK, "entity");
      for (let r = 0; r < I.end; r++) {
        if (!I.alive(r)) continue;
        const o = originIn(this._w, f, p, E.guid(I.col("entity")[r]));
        if (o && o.file === at.file && o.remote === at.guid) { out.push(p); break; }
      }
    }
    return { files: out, unread, complete };
  }

  // ───────────── 内部 ─────────────

  private _source(p: HomePath): Outcome<ProjectFile> {
    const i = this._w.file(p);
    if (!i || i.state === "pending") return no("pending", `${p} has not arrived yet; fetch it first`);
    const f = this._w.projectFile(p);
    if (!f) return no("unreadable", `${p} is ${i.state}${i.why ? ` (${i.why})` : ""}`);
    return { ok: true, value: f };
  }
  /** 这份文件里来历一样的那一样（地址照字比、同一个 GUID、同一种拿法）。 */
  private _find(f: ProjectFile, written: string, remote: string, how: How): string | null {
    const I = f.table(COMMON_BLOCK, "imports"), E = f.table(COMMON_BLOCK, "entity");
    for (let r = 0; r < I.end; r++) {
      if (!I.alive(r) || I.text("how", r) !== how || I.guidAt("remote_guid", r) !== remote || I.has("file")[r] !== 1) continue;
      if (pathOf(f, E.guid(I.col("file")[r])) === written) return E.guid(I.col("entity")[r]);
    }
    return null;
  }
  /** 写着这个地址的外面的文件那一行（没有就加一行）；返回它的 GUID。 */
  private _externalFile(step: Step, f: ProjectFile, written: string): string {
    const have = findExternalFile(f, written);
    if (have !== null) return have;
    const X = f.table(COMMON_BLOCK, "external_file"), E = f.table(COMMON_BLOCK, "entity");
    const g = this._mint();
    const e = E.addRow(step, { guid: g, absent: 0 });
    X.addRow(step, { entity: e, path: written });
    return g;
  }
}

// ───────────── 来历行 ─────────────

/** 照行写进 common：挂在 guid 名下，引用栏照 GUID 找这边的行（prepare 已经查过都在）。 */
function writeOwnRows(step: Step, f: ProjectFile, guid: string, rows: readonly OwnRow[]): void {
  const C = f.doc.block(COMMON_BLOCK)!, CE = C.tables.get("entity")!, e = CE.rowOf(guid);
  for (const x of rows) {
    const refs: Record<string, number> = {};
    for (const [c, g] of Object.entries(x.refs)) refs[c] = CE.rowOf(g);
    C.tables.get(x.table)!.addRow(step, { ...x.cells, ...refs, entity: e });
  }
}
function findExternalFile(f: ProjectFile, written: string): string | null {
  const X = f.table(COMMON_BLOCK, "external_file"), E = f.table(COMMON_BLOCK, "entity");
  for (let r = 0; r < X.end; r++) if (X.alive(r) && X.text("path", r) === written) return E.guid(X.col("entity")[r]);
  return null;
}
function importRow(f: ProjectFile, guid: string): number | null {
  const E = f.table(COMMON_BLOCK, "entity"), e = E.rowOf(guid);
  if (e < 0) return null;
  const rs = E.referrersIn(e, "imports", "entity");
  return rs.length ? rs[0] : null;
}
function pathOf(f: ProjectFile, ext: string): string | null {
  const E = f.table(COMMON_BLOCK, "entity"), e = E.rowOf(ext);
  const xs = e < 0 ? [] : E.referrersIn(e, "external_file", "entity");
  return xs.length ? f.table(COMMON_BLOCK, "external_file").text("path", xs[0]) : null;
}
function originIn(w: World, f: ProjectFile, at: HomePath, guid: string): Origin | null {
  const r = importRow(f, guid);
  if (r === null) return null;
  const I = f.table(COMMON_BLOCK, "imports"), E = f.table(COMMON_BLOCK, "entity");
  const ext = I.has("file")[r] === 1 ? E.guid(I.col("file")[r]) : null;
  const written = ext === null ? null : pathOf(f, ext);
  const base = w.file(at)?.base ?? null;
  const ra = written !== null && base ? resolveAddress(base, written) : null;
  return { guid, how: I.text("how", r), as: I.has("as")[r] === 1 ? I.text("as", r) : null, remote: I.guidAt("remote_guid", r), written, file: ra?.ok ? ra.target : null, externalFile: ext };
}
function addImport(step: Step, f: ProjectFile, guid: string, a: { readonly file: string; readonly remote: string; readonly how: How; readonly as: string }): void {
  const E = f.table(COMMON_BLOCK, "entity");
  const e = E.addRow(step, { guid, absent: 0 });
  f.table(COMMON_BLOCK, "imports").addRow(step, { entity: e, file: E.rowOf(a.file), remote_guid: a.remote, how: a.how, as: a.as });
}
/** 这份文件从外面那份文件（ext）嵌进来的：那边的 GUID → 这边的 GUID。 */
function embeddedFrom(f: ProjectFile, ext: string): Map<string, string> {
  const out = new Map<string, string>();
  const E = f.table(COMMON_BLOCK, "entity"), I = f.table(COMMON_BLOCK, "imports"), x = E.rowOf(ext);
  if (x < 0) return out;
  for (const r of E.referrersIn(x, "imports", "file")) if (I.alive(r) && I.text("how", r) === "embed") out.set(I.guidAt("remote_guid", r), E.guid(I.col("entity")[r]));
  return out;
}

// ───────────── 切一片（嵌入的内容）─────────────

/** 嵌入的东西的定义、材质、贴图、UV 这几样在口岸块里不写的表（换成口岸自己的写法）。 */
// 不随东西走的：那份文件自己的安排（场景那一行、住在哪、货架、来历）——定义第 3 条；edited by Claude Opus 5.5 2026-11-19
const NOT_IN_PORT: ReadonlySet<string> = new Set(["lives_in", "part_block", "scene", "shelf", "shelf_item", "shelf_folder", "imports", "external_file", "embed_block"]);
const PORT_OK: ReadonlySet<string> = new Set<string>(EMBED_TABLES);

/**
 * 从 src 把 roots 和它们用到的东西切出来，编成口岸块 + 它带的块（replaceEmbed 吃的样子）。keep = 以前嵌过的（那边 GUID → 这边 GUID），不变；别的新铸。
 * 用到的东西：common 里挂在它名下的行指着的（材质槽 → 材质、材质 → 贴图……）；定义的部件摆着的。层不带（部件在层上 = 拒）。
 */
async function slice(src: ProjectFile, roots: readonly string[], keep: ReadonlyMap<string, string>, mint: () => string): Promise<Outcome<Sliced>> {
  if (src.doc.isDirty()) return no("unsaved", "the file to take from has changes that are not saved; embedding reads its saved bytes");
  const C = src.doc.block(COMMON_BLOCK);
  if (!C) return no("not-loaded", "the common block of the file to take from is not loaded");
  const CE = C.tables.get("entity")!;
  const order: string[] = [], kinds = new Map<string, string>(), seen = new Set<string>(), queue = [...roots];
  const partsOf = new Map<string, { block: Block | null; rows: number[] }>();
  while (queue.length) {
    const g = queue.shift()!;
    if (seen.has(g)) continue;
    seen.add(g);
    const k = src.resolve(g);
    if (k === null) return no("unknown-guid", `the file to take from has no ${g}`);
    if (k.startsWith("alien:")) return no("embedded", `${g} is itself taken from another file; embedding what it uses is not done in this knife`);
    if (!AS.has(k)) return no("wrong-kind", `${g} is a ${k}; what is embedded uses only ${[...AS].join(", ")}`);
    order.push(g); kinds.set(g, k);
    for (const { table, row } of hooked(C, CE.rowOf(g))) {
      if (NOT_IN_PORT.has(table)) continue;
      // 口岸块只装契约名单上的表（schema EMBED_TABLES）；别的（场景的 scene 那一行……）不悄悄丢，整件拒
      if (!PORT_OK.has(table)) return no("wrong-kind", `${g} carries ${table}; an embed block carries only ${EMBED_TABLES.join(", ")} (link it instead)`);
      const T = C.tables.get(table)!;
      for (const c of T.columns) if (c.ref !== undefined && c.name !== "entity" && !(c.optional && T.has(c.name)[row] !== 1)) queue.push(C.tables.get(c.ref)!.guid(T.col(c.name)[row]));
    }
    if (k === "definition") {
      const home = src.homeOf(g);
      if (home === null) continue;
      const P = src.doc.block(blockId("parts", home));
      if (!P) return no("not-loaded", `the parts of ${g} are not loaded`);
      const PE = P.tables.get("entity")!, PT = P.tables.get("part")!, pin = PT.col("in"), pof = PT.col("of"), pe = PT.col("entity");
      const rows: number[] = [];
      for (let r = 0; r < PT.end; r++) {
        if (!PT.alive(r) || PE.guid(pin[r]) !== g) continue;
        rows.push(r);
        for (const h of hooked(P, pe[r])) {
          if (h.table === "in_layer") continue;   // 层是那份文件自己的分类（契约第十一节第 18 条：跨文件只认「这东西是什么」那一类栏）：不带、不拒
          const T = P.tables.get(h.table)!;
          for (const c of T.columns) if (c.ref !== undefined && c.name !== "entity" && !(c.optional && T.has(c.name)[h.row] !== 1)) {
            const x = T.col(c.name)[h.row];
            if (x !== pe[r] && !(h.table === "part" && c.name === "in")) queue.push(P.tables.get(c.ref)!.guid(x));
          }
        }
      }
      if (rows.length) partsOf.set(g, { block: P, rows });
    }
  }
  const local = new Map<string, string>();
  for (const g of order) local.set(g, keep.get(g) ?? mint());
  const L = (g: string): string => local.get(g)!;

  // 口岸块：每样一行占位（absent），挂在它名下的行照抄（引用换成这边的、带文件的栏换成 imports/ 下的路径）
  const files = new Map<string, Uint8Array>();
  const pending: { path: string; from: string }[] = [];
  const port = buildBlock("embed", "embed:new", (t, s, ref) => {
    for (const g of order) {
      ref(L(g));
      for (const { table, row } of hooked(C, CE.rowOf(g))) {
        if (NOT_IN_PORT.has(table)) continue;
        const T = C.tables.get(table)!;
        const cells = rawCells(T, row, (r) => ref(L(CE.guid(r))));
        if ("file" in cells && typeof cells.file === "string") {
          const ext = cells.file.slice(cells.file.lastIndexOf(".") + 1);
          const p = defaultBlockPath(table === "texture" ? "texture" : "geometry", L(g), ext, "imports");
          pending.push({ path: p, from: cells.file });
          cells.file = p;
        }
        t(table).addRow(s, { entity: ref(L(g)), ...cells });
      }
      // 每个定义都说部件住哪（契约：没有部件的也带一块空的部件块）
      const parts = partsOf.get(g) ?? (kinds.get(g) === "definition" ? { block: null, rows: [] } : null);
      if (parts) {
        const p = defaultBlockPath("parts", L(g), "safetensors", "imports");
        t("part_block").addRow(s, { entity: ref(L(g)), file: p });
        files.set(p, partsBlockBytes(parts.block, parts.rows, L));
      }
    }
  });
  // 几何、贴图：读那份文件存着的字节原样带（几何里不写 GUID：材质槽是表里的行，第十八节）
  for (const x of pending) {
    try { files.set(x.path, await src.savedWholeBlock(x.from)); }
    catch (e) { return no("unreadable", `cannot read ${x.from} from the file to take from: ${(e as Error).message}`); }
  }
  const items = order.map((g): EmbedItem => ({ guid: L(g), remoteGuid: g, as: kinds.get(g)!, stamp: stampOfBytes(port), seal: stampOfBytes(port) }));
  return { ok: true, value: { local, content: { items, block: port, files } } };
}

/**
 * 一个定义的部件（那一块里 in = 它的那几行）抄成一块新的部件块：in / of 换成这边的；部件的 GUID 照那边的（定义第 2 条：部件不在来历表里，
 * 换拿法、重切都不换身份）。层那一行不带（同上）。edited by Claude Opus 5.5 2026-11-19
 */
function partsBlockBytes(P: Block | null, rows: readonly number[], L: (g: string) => string): Uint8Array {
  return buildBlock("parts", "parts:new", (t, s, ref) => {
    if (!P) return;
    const PE = P.tables.get("entity")!, PT = P.tables.get("part")!;
    for (const r of rows) {
      const e = PT.col("entity")[r];
      const me = ref(PE.guid(e));
      t("entity").set(s, "absent", me, 0);
      for (const h of hooked(P, e)) {
        if (h.table === "in_layer") continue;
        const T = P.tables.get(h.table)!;
        const cells = rawCells(T, h.row, (x) => (x === e ? me : ref(L(PE.guid(x)))));
        t(h.table).addRow(s, { ...cells, entity: me });
      }
    }
  });
}
/** 一块表的字节：fill 往里写；ref(g) = 那个 GUID 的行（没有就加一行占位）。 */
function buildBlock(kind: string, id: string, fill: (t: (n: string) => Table, s: Step, ref: (g: string) => number) => void): Uint8Array {
  const d = new Doc({ devChecks: false });
  const s = d.begin({ name: "slice" });
  const p = d.addBlock(s, id, kind, BLOCK_TABLES as readonly TableDecl[]);
  const t = (n: string): Table => p.tables.get(n)!;
  const rows = new Map<string, number>();
  const ref = (g: string): number => { let r = rows.get(g); if (r === undefined) { r = t("entity").addRow(s, { guid: g, absent: 1 }); rows.set(g, r); } return r; };
  fill(t, s, ref);
  s.commit();
  return encodeTablesBlock(p, { what: id });
}
