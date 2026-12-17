// test/name-changes.test.ts —— 名字：出过门的名字的守卫（文件协议收尾工单第 3 刀）、改名和退役的表存了再开（第 4 刀）。
// created 2026-12-04 by Claude Fable 5.2。
//   守卫：登记（src/backward-compatibility/names-out-the-door.json）里的每个名字，要么产品还声明着，要么在改名和退役的表里有去向；
//         表里的老名字没有再被声明；真相列在同一个 major 里没变。不过 = 在 src/backward-compatibility/name-changes.ts 加一行（改名 / 搬 / 退役），或者升那个 major。
//   存了再开：拿现在的程序写出来的包，把里面的名字改成编出来的老名字，递一张「老名字 → 现在的名字」的表打开，再存：
//         存出来的和原来的包逐字节一样（对照是算出来的，不是手抄的）。经真的客户走（内核、asset 类型、工作台、配置、配置组）。
import { describe, it, eq, assert } from "./runner.mjs";
import { NAME_CHANGES, listCarried, open, save, namesUsedAgain, namesWithoutDestination, frozenProblems, recordNames, type NameChanges } from "../src/backward-compatibility/index.ts";
import { containerOf } from "../src/catsup-file/read.ts";
import { isGuid } from "../src/document-model/asset-workpiece/index.ts";
import { openWorkbench } from "../src/user-space/workbench/index.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { deviceConfigPort, exportWorkbench, workbenchClient } from "../src/user-space/workbench/files.ts";
import { KIT_DEFINITIONS, dec, enc, housePack, mapDiff, materialPack, mergePacks } from "./catsup-file-kit.ts";
import { problems, productNames, recordedNames } from "../scripts/names-out-the-door.mts";

type Files = Map<string, Uint8Array>;
type Obj = Record<string, unknown>;
const json = (files: ReadonlyMap<string, Uint8Array>, path: string): Obj => JSON.parse(dec(files.get(path)!)) as Obj;
/** JSON 文件里键的先后不算数（搬过来的键排在最后）：每个 .json 换成键排过序的写法再比。 */
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v !== null && typeof v === "object" ? Object.fromEntries(Object.keys(v as Obj).sort().map((k) => [k, sortKeys((v as Obj)[k])])) : v);
const anyOrder = (files: ReadonlyMap<string, Uint8Array>): Files => new Map([...files].map(([p, b]) => [p, p.endsWith(".json") ? enc(JSON.stringify(sortKeys(JSON.parse(dec(b))))) : b]));
/** 一个字典里把一个键换个名字，先后不动。 */
const rekey = (o: Obj, from: string, to: string): Obj => Object.fromEntries(Object.entries(o).map(([k, v]) => [k === from ? to : k, v]));

describe("出过门的名字：守卫", () => {
  it("登记里的每个名字还声明着、或者在改名和退役的表里有去向；老名字没有再被声明；真相列在同一个 major 里没变", () => {
    eq(problems().join("\n"), "", "不过的地方");
  });
  it("故意拿掉一个登记过的字段、一个租客，改一列真相列：守卫说得出是哪一个；表里给了去向就过", () => {
    const now = productNames(), recorded = recordNames(recordedNames(), now.declared, now.frozen).next;   // 照升号那一下先登记一遍：刚升了 major、还没推出去的那几种几何类型也在里面
    const kernel = now.declared["catsup_kernel"], gone = { field: kernel.fields[0], tenant: kernel.tenants[0] };
    const declared = { ...now.declared, "catsup_kernel": { fields: kernel.fields.slice(1), tenants: kernel.tenants.slice(1) } };
    // 从产品现在的表起（2026-12-11 起是空的），再故意拿掉两样
    eq(namesWithoutDestination(recorded, declared, NAME_CHANGES).join("\n"), `catsup_kernel: tenant ${gone.tenant}\ncatsup_kernel: field ${gone.field}`, "没有去向的");
    const rows: NameChanges = { ...NAME_CHANGES, "catsup_kernel": [...(NAME_CHANGES["catsup_kernel"] ?? []), { kind: "tenant", from: gone.tenant, to: "some_new_type" }, { kind: "retired", what: "field", name: gone.field }] };
    eq(namesWithoutDestination(recorded, declared, rows).join("\n"), "", "表里有去向");
    eq(namesUsedAgain(declared, rows).join("\n"), "", "老名字没被再声明");
    assert(namesUsedAgain(now.declared, rows).length === 2, "老名字、退役的名字又被声明 = 两处都报");
    const mesh = now.frozen.find((f) => f.items.length > 0)!;
    const changed = now.frozen.map((f) => (f === mesh ? { ...f, items: [{ text: `${f.items[0].text} (changed)`, optional: false }, ...f.items.slice(1)] } : f));
    eq(frozenProblems(recorded, changed).length, 2, "一列真相列变了：登记过的那一条不在了、多出来的一条老文件里没有");
    eq(frozenProblems(recorded, changed.map((f) => ({ ...f, major: f.major + 1 }))).join("\n"), "", "升了 major 就不查");
  });
});

describe("改名和退役的表：老名字的包开得回来，存出去是现在的名字", () => {
  it("内核：asset 类型的文件夹、内核的头里的字段、一个有定义的 property 改过名字", () => {
    const container = containerOf({ isGuid, properties: KIT_DEFINITIONS.properties, geometryTypes: KIT_DEFINITIONS.geometryTypes });
    const first = open(container, { raw: housePack() });
    if (first.kind !== "opened") throw new Error("样本包打得开");
    const now = save(container, first.value, first.carried).raw as Files;

    // 把现在的名字改成编出来的老名字：文件夹 definitions → defs_old，头里 written_by → author_old，property name → label_old
    const old: Files = new Map();
    for (const [path, bytes] of now) {
      if (path === "workpiece/kernel.json") { old.set(path, enc(JSON.stringify(rekey(json(now, path), "written_by", "author_old")))); continue; }
      const m = /^workpiece\/definitions\/(.+\/properties\.json)$/.exec(path);
      if (!m) { old.set(path, bytes); continue; }
      // property 的号在它的值里：改名只换那个键，号跟着值走
      old.set(`workpiece/defs_old/${m[1]}`, enc(JSON.stringify(rekey(json(now, path), "name", "label_old"))));
    }
    assert([...old.keys()].some((p) => p.startsWith("workpiece/defs_old/")) && [...old.values()].some((b) => dec(b).includes("label_old")), "老名字的包编出来了");
    const names: NameChanges = {
      "catsup_kernel": [{ kind: "tenant", from: "defs_old", to: "definitions" }, { kind: "field", from: ["author_old"], to: ["written_by"] }],
      definitions: [{ kind: "tenant", from: "label_old", to: "name" }],
    };

    const withoutTable = open(container, { raw: old });
    assert(withoutTable.kind === "cannot-open", "没有表：头里少了 written_by，内核读不成");
    const r = open(container, { raw: old }, { names });
    if (r.kind !== "opened") throw new Error(`有表：打得开（${r.kind}）`);
    eq(listCarried(r.carried).length, 0, "没有带着的东西：老名字都认出来了");
    eq(r.notices.length, 0, "不出提示");
    eq(mapDiff(save(container, r.value, r.carried).raw as Files, now), null, "存出去 = 现在的名字的那个包，逐字节");
  });

  it("一张真用过的表（2026-12-09：asset 类型 textures → images，它的主 JSON texture.json → image.json；产品的表 2026-12-11 清空了，这里自己带着这两行）：照老名字写的包开得回来，存出去是现在的名字", () => {
    const ROWS: NameChanges = { catsup_kernel: [{ kind: "tenant", from: "textures", to: "images" }], images: [{ kind: "tenant", from: "texture.json", to: "image.json" }] };
    const container = containerOf({ isGuid, properties: KIT_DEFINITIONS.properties, geometryTypes: KIT_DEFINITIONS.geometryTypes });
    const first = open(container, { raw: mergePacks(housePack(), materialPack()) });
    if (first.kind !== "opened") throw new Error("样本包打得开");
    const now = save(container, first.value, first.carried).raw as Files;
    // 把现在的名字改回老名字（老名字只在这里和表里写着）
    const old: Files = new Map();
    let moved = 0;
    for (const [path, bytes] of now) {
      const m = /^workpiece\/images\/([^/]+)\/(.+)$/.exec(path);
      if (!m) { old.set(path, bytes); continue; }
      moved++;
      old.set(`workpiece/textures/${m[1]}/${m[2] === "image.json" ? "texture.json" : m[2]}`, bytes);
    }
    assert(moved >= 2, `样本包里有图（${moved} 个文件）`);
    const r = open(container, { raw: old }, { names: ROWS });
    if (r.kind !== "opened") throw new Error(`打得开（${r.kind}）`);
    eq(listCarried(r.carried).length, 0, "没有带着的东西：老名字都认出来了");
    eq(r.notices.length + r.damaged.length, 0, "不出提示，没有坏了的");
    eq(mapDiff(save(container, r.value, r.carried).raw as Files, now), null, "存出去 = 现在的名字的那个包，逐字节");
    // 没有表：老名字的文件夹 = 不认识的 asset 类型，整样带着、原样写回
    const plain = open(container, { raw: old }, { names: {} });
    if (plain.kind !== "opened") throw new Error("没有表也打得开");
    eq(mapDiff(save(container, plain.value, plain.carried).raw as Files, old), null, "没有表：老名字的那几个文件原样写回（没有被读成图）");
  });

  it("工作台：一个模块的文件、一个配置组、AppState 的一个键改过名字，配置里一个键从一个组搬到另一个组", () => {
    const client = workbenchClient(WORKBENCH_KEYS);
    const now = save(client, exportWorkbench(openWorkbench(WORKBENCH_KEYS))).raw as Files;
    const config = json(now, "config.json"), groups = (config.content as Obj).groups as Record<string, { version: string; values: Obj }>;
    const [a, b] = Object.keys(groups).filter((g) => Object.keys(groups[g].values).length > 0);
    const key = Object.keys(groups[a].values)[0], state = json(now, "app_state.json");
    // AppState 的键住在子模块里（画风工单第 1 刀）：拿第一个子模块的第一个键
    const subs = (state.content as Obj).submodules as Record<string, { version: string; values: Obj }>, sub = Object.keys(subs)[0], stateKey = Object.keys(subs[sub].values)[0];

    // 老名字：view.json → viewport_old.json；配置组 b → b_old，里面多一个 moved_old（= 现在 a 组的 key）；AppState 的第一个键 → state_old
    const oldGroups: Obj = {};
    for (const [g, e] of Object.entries(groups)) {
      if (g === a) oldGroups[g] = { ...e, values: Object.fromEntries(Object.entries(e.values).filter(([k]) => k !== key)) };
      else if (g === b) oldGroups[`${b}_old`] = { ...e, values: { ...e.values, moved_old: groups[a].values[key] } };
      else oldGroups[g] = e;
    }
    const old: Files = new Map(now);
    old.set("config.json", enc(JSON.stringify({ ...config, content: { ...(config.content as Obj), groups: oldGroups } })));
    old.set("app_state.json", enc(JSON.stringify({ ...state, content: { ...(state.content as Obj), submodules: { ...subs, [sub]: { ...subs[sub], values: rekey(subs[sub].values, stateKey, "state_old") } } } })));
    old.set("viewport_old.json", old.get("view.json")!); old.delete("view.json");
    const names: NameChanges = {
      "catsup_workbench": [{ kind: "tenant", from: "viewport_old", to: "view" }],
      config: [{ kind: "tenant", from: `${b}_old`, to: b }, { kind: "field", from: [b, "moved_old"], to: [a, key] }],
      "app_state": [{ kind: "field", from: [sub, "state_old"], to: [sub, stateKey] }],
    };

    const r = open(client, { raw: old }, { names });
    if (r.kind !== "opened") throw new Error(`打得开（${r.kind}）`);
    eq(listCarried(r.carried).length, 0, "没有带着的东西");
    eq(r.notices.length + r.damaged.length, 0, "不出提示，没有坏了的");
    eq(mapDiff(anyOrder(save(client, r.value, r.carried).raw as Files), anyOrder(now)), null, "存出去 = 现在的名字的那一份（键的先后不算）");

    // 没有表：老名字下面的就是不认识的，带着；存的时候原样写回
    const plain = open(client, { raw: old });
    if (plain.kind !== "opened") throw new Error("没有表也打得开");
    const carried = listCarried(plain.carried).map((e) => e.name).sort().join(", ");
    eq(carried, [`${b}_old`, "state_old", "viewport_old.json"].sort().join(", "), "没有表：老名字下面的带着");

    // 新名字在文件里已经有了：不换，老名字下面的照不认识的带着
    const both: Files = new Map(old);
    both.set("view.json", now.get("view.json")!);
    const kept = open(client, { raw: both }, { names });
    if (kept.kind !== "opened") throw new Error("两处都在也打得开");
    eq(listCarried(kept.carried).map((e) => e.name).join(", "), "viewport_old.json", "两处都在：老名字的那一份带着");
    assert((save(client, kept.value, kept.carried).raw as Files).has("viewport_old.json"), "带着的原样写回");
  });
});

// 2026-12-11（改名施工，Claude Fable 5.2）：存进文件的名字一律 snake_case（用语规范 C08，user 12-10：「好，这么做，做彻底」）。
describe("出过门的名字：一律 snake_case", () => {
  it("产品现在声明的客户、字段、租客的名字里没有大写字母、没有连字符（主 JSON 的文件名带一个 .json）", () => {
    const now = productNames(), bad: string[] = [], ok = (n: string) => /^_?[a-z][a-z0-9_]*(\.json)?$/.test(n);
    for (const [who, c] of Object.entries(now.declared)) {
      if (!ok(who)) bad.push(`client ${who}`);
      for (const f of c.fields) if (!ok(f)) bad.push(`${who}: field ${f}`);
      for (const t of c.tenants) if (!ok(t)) bad.push(`${who}: tenant ${t}`);
    }
    eq(bad.join("\n"), "", "不是 snake_case 的");
  });
});

// 2026-12-11（Claude Fable 5.2；user：「不回退号，然后也不用说，因为只有我一个人的设备」）：设备上存的配置那一格，大号比这个程序老 = 照默认、不说、下次写的时候换成这一版的；
//   大号比这个程序新 = 照默认、说一句、那一格不动。
describe("设备上的配置那一格：大号老的换掉、不说；大号新的不动、说一句", () => {
  const port = (stored: unknown) => {
    let cell = stored as never, notices = 0, writes = 0;
    const p = deviceConfigPort({ read: () => cell, write: (j) => { cell = j as never; writes++; } }, WORKBENCH_KEYS.config, (n) => { notices += n.length; });
    return { p, cell: () => cell as { version?: string } | null, notices: () => notices, writes: () => writes };
  };
  it("1.0.0 的一格：读 = 照默认、不说；写 = 换成这一版的", () => {
    const x = port({ version: "1.0.0", content: {} });
    eq(x.p.read(), null); eq(x.notices(), 0, "不说");
    x.p.write({}); eq(x.writes(), 1, "写进去了");
    assert(String(x.cell()?.version).startsWith("2."), `那一格现在的号：${x.cell()?.version}`);
    const again = port(x.cell()); assert(again.p.read() !== null, "新写的那一格读得回来"); eq(again.notices(), 0);
  });
  it("99.0.0 的一格：读 = 照默认、说一句；写 = 那一格不动", () => {
    const x = port({ version: "99.0.0", content: {} });
    eq(x.p.read(), null); eq(x.notices(), 1, "说一句");
    x.p.write({}); eq(x.writes(), 0, "不往里写"); eq(x.cell()?.version, "99.0.0");
  });
});
