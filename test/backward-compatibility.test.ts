// test/backward-compatibility.test.ts —— src/backward-compatibility/：三个数、判断的函数照大局图第二组那张表逐格对、
//   客户转租 / 离不了谁 / 带着不认识的东西、守卫（纯模块）。上岸表第 164 件。
// created 2026-12-03 by Claude Fable 5.2。只经公开的面（src/backward-compatibility/index.ts）；客户是这里照定义编的假客户。
import { describe, it, eq, assert } from "./runner.mjs";
import {
  Client, Unreadable, compareVersions, formatVersion, judge, listCarried, member, newestVersion, open, parseVersion, save, sizeOf, version,
  type AnyClient, type Judgement, type KeptLease, type Lease, type OldMajorReader, type Parts, type ReadParts, type Version, type Written,
} from "../src/backward-compatibility/index.ts";

const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };
const same = (a: unknown, b: unknown, what: string) => eq(JSON.stringify(a), JSON.stringify(b), what);
const v = (text: string): Version => parseVersion(text)!;
const throws = (f: () => unknown, re: RegExp, what: string) => {
  let e: unknown = null; try { f(); } catch (x) { e = x; }
  assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`);
};

describe("三个数", () => {
  it("文件里的写法：三个不带前导零的非负整数，用点隔开；别的写法都读不成", () => {
    same(parseVersion("21.0.0"), { major: 21, minor: 0, patch: 0 }, "21.0.0");
    same(parseVersion("0.10.3"), { major: 0, minor: 10, patch: 3 }, "0.10.3");
    for (const bad of [20, "20", "1.2", "1.2.3.4", "v1.2.3", "1.02.3", "1.2.-3", " 1.2.3", "1.2.3 ", "", null, undefined, { major: 1, minor: 2, patch: 3 }])
      eq(parseVersion(bad), null, `读不成：${JSON.stringify(bad)}`);
    eq(formatVersion(version(2, 0, 0)), "2.0.0", "写回去");
    throws(() => version(1, -1, 0), /non-negative/, "负数");
    throws(() => version(1.5, 0, 0), /non-negative/, "小数");
  });
  it("比较：先 major，再 minor，再 patch", () => {
    const sorted = ["0.9.9", "1.0.0", "1.0.1", "1.2.0", "1.10.0", "2.0.0"];
    for (let i = 0; i < sorted.length; i++) for (let j = 0; j < sorted.length; j++)
      eq(Math.sign(compareVersions(v(sorted[i]), v(sorted[j]))), Math.sign(i - j), `${sorted[i]} 对 ${sorted[j]}`);
    eq(formatVersion(newestVersion(v("1.0.1"), v("1.2.0"), v("1.0.9"))), "1.2.0", "几个号里最新的");
  });
});

describe("判断的函数：大局图第二组那张表，逐格", () => {
  const program = v("3.4.5");
  const plain = { essential: false, oldMajorsReadDirectly: [], oldMajorsWithReader: [] };
  const needed = { ...plain, essential: true };
  const kind = (j: Judgement) => j.kind + ("why" in j ? `:${j.why}` : "");
  const row = (file: string, client: Parameters<typeof judge>[2], want: string, what: string) => eq(kind(judge(v(file), program, client)), want, what);

  it("号一样：读，不说话", () => { row("3.4.5", plain, "read", "别的客户"); row("3.4.5", needed, "read", "离不了的"); });
  it("minor 不一样、文件比程序老：读，不说话", () => { row("3.3.9", plain, "read", "别的客户"); row("3.0.0", needed, "read", "离不了的"); });
  it("minor 不一样、文件比程序新：读看得懂的，提示一句", () => { row("3.5.0", plain, "read-with-notice", "别的客户"); row("3.99.0", needed, "read-with-notice", "离不了的"); });
  it("patch 那一位不参与", () => {
    for (const client of [plain, needed]) { row("3.4.0", client, "read", "patch 老"); row("3.4.99", client, "read", "patch 新"); }
    row("3.5.0", plain, kind(judge(v("3.5.77"), program, plain)), "minor 新，patch 换一个数，结果一样");
    row("2.0.0", plain, kind(judge(v("2.0.77"), program, plain)), "major 老，patch 换一个数，结果一样");
  });
  it("major 不一样（别的客户）、文件比程序老：声明了「老的可以直接读」= 照读；有「读旧 major」的代码 = 走它；都没有 = 封着带走", () => {
    row("2.9.9", { ...plain, oldMajorsReadDirectly: [2] }, "read", "声明了 2 可以直接读");
    row("2.9.9", { ...plain, oldMajorsWithReader: [2] }, "read-old-major", "有读 2 的代码");
    row("2.9.9", { ...plain, oldMajorsReadDirectly: [2], oldMajorsWithReader: [2] }, "read", "两样都有：照读，不用转");
    row("2.9.9", plain, "not-read:older-major", "都没有");
    row("1.0.0", { ...plain, oldMajorsReadDirectly: [2], oldMajorsWithReader: [2] }, "not-read:older-major", "声明的、有代码的是 2，文件是 1：封着");
  });
  it("major 不一样（别的客户）、文件比程序新：封着带走", () => {
    row("4.0.0", plain, "not-read:newer-major", "新一个 major");
    row("4.0.0", { ...plain, oldMajorsReadDirectly: [2, 4], oldMajorsWithReader: [4] }, "not-read:newer-major", "声明和代码只管老的");
  });
  it("major 不一样（离不了的）、文件比程序老：走转换工具；没有工具就整份不开", () => {
    row("2.0.0", { ...needed, oldMajorsWithReader: [2] }, "read-old-major", "有工具");
    row("2.0.0", needed, "cannot-open:older-major", "没有工具");
    row("2.0.0", { ...needed, oldMajorsReadDirectly: [2] }, "read", "客户自己声明了老的可以直接读");
  });
  it("major 不一样（离不了的）、文件比程序新：整份不开", () => { row("4.0.0", needed, "cannot-open:newer-major", "要更新的程序"); });
});

// ── 假客户：地方 = { fields, leases }，号在格子里写成「1.0.0」 ─────────────────
interface Raw { fields: Record<string, unknown>; leases: { place: string; who: string; version: unknown; raw: unknown }[] }
interface Val { fields: Record<string, unknown>; tenants: { place: string; who: string; value: unknown }[]; carried?: { place: string; who: string }[] }
class Fake extends Client<Raw, Val> {
  override readonly numberFrom = "landlord" as const;   // 这一组假客户的号都写在房东的格子里（成员的那一种）；号在自己内容里的客户另有一组测试
  who: string; version: Version; fields: readonly string[]; tenants: readonly AnyClient[]; cannotDoWithout: readonly string[]; oldMajorsReadDirectly: readonly number[];
  needs: Version | null = null;
  omit: string | null = null;
  constructor(who: string, ver: string, o: { fields?: string[]; tenants?: AnyClient[]; cannotDoWithout?: string[]; oldMajorsReadDirectly?: number[] } = {}) {
    super();
    this.who = who; this.version = v(ver); this.fields = o.fields ?? []; this.tenants = o.tenants ?? [];
    this.cannotDoWithout = o.cannotDoWithout ?? []; this.oldMajorsReadDirectly = o.oldMajorsReadDirectly ?? [];
  }
  part(raw: Raw): Parts { return { fields: raw.fields, leases: raw.leases.map((l) => ({ ...l, version: parseVersion(l.version) })) }; }
  join(parts: Parts): Raw { return { fields: { ...parts.fields }, leases: parts.leases.map((l) => ({ place: l.place, who: l.who, version: l.version == null ? null : formatVersion(l.version), raw: l.raw })) }; }
  read(parts: ReadParts): Val {
    const fields: Record<string, unknown> = {};
    for (const name of this.fields) fields[name] = name in parts.fields ? parts.fields[name] : `default of ${name}`;   // 没写的按现在的默认补
    return { fields, tenants: [...parts.tenants].map(([place, t]) => ({ place, ...t })), carried: [...parts.carried] };
  }
  write(value: Val): Written {
    const fields = { ...value.fields };
    if (this.omit !== null) delete fields[this.omit];
    return { fields, tenants: value.tenants, needs: this.needs ?? this.version };
  }
}
const lease = (place: string, who: string, ver: unknown, fields: Record<string, unknown> = {}, leases: Raw["leases"] = []) => ({ place, who, version: ver, raw: { fields, leases } });
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** 大局图第一组的那几条链：容器 → 内核 → 一个 asset → 一种 property（mesh → 一种列的种类）；容器 → 工作台 → 一个配置组。 */
const family = (o: { kernel?: string; kernelReads?: number[] } = {}) => {
  const column = new Fake("index-column", "1.0.0", { fields: ["of"] });
  const mesh = new Fake("mesh", "1.2.0", { fields: ["rows"], tenants: [column], cannotDoWithout: ["index-column"] });
  const transform = new Fake("transform", "2.1.0", { fields: ["matrix"] });
  const asset = new Fake("definitions", "1.0.0", { fields: ["name"], tenants: [mesh, transform] });
  const kernel = new Fake("kernel", o.kernel ?? "21.0.0", { fields: ["units", "handedness"], tenants: [asset], oldMajorsReadDirectly: o.kernelReads });
  const group = new Fake("config-group", "1.3.0", { fields: ["snap"] });
  const workbench = new Fake("workbench", "1.0.0", { fields: ["tool"], tenants: [group] });
  const container = new Fake("container", "2.0.0", { tenants: [kernel, workbench], cannotDoWithout: ["kernel"] });
  return { column, mesh, transform, asset, kernel, group, workbench, container };
};
const plainFile = (): Raw => ({ fields: {}, leases: [
  lease("workpiece/", "kernel", "21.0.0", { units: "m", handedness: "right" }, [
    lease("definitions/A/", "definitions", "1.0.0", { name: "box" }, [
      lease("mesh", "mesh", "1.2.0", { rows: 8 }, [lease("corner.vert", "index-column", "1.0.0", { of: "vert" })]),
      lease("transform", "transform", "2.1.0", { matrix: [1, 0, 0, 1] }),
    ]),
  ]),
  lease("workbench/", "workbench", "1.0.0", { tool: "knife" }, [lease("snap", "config-group", "1.3.0", { snap: true })]),
] });
const at = (raw: Raw, ...places: string[]) => { let r = raw; for (const p of places) r = r.leases.find((l) => l.place === p)!.raw as Raw; return r; };
const slot = (raw: Raw, ...places: string[]) => at(raw, ...places.slice(0, -1)).leases.find((l) => l.place === places[places.length - 1])!;
const opened = <T>(r: ReturnType<typeof open<Raw, T>>) => { if (r.kind !== "opened") throw new Error(`没开：${JSON.stringify(r)}`); return r; };

describe("客户和转租：读进来、写出去", () => {
  it("号都对得上：读，什么都不带着、什么都不说；写出去和读进来的一样", () => {
    const f = family(), file = plainFile();
    const r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }));
    same(r.notices, [], "不说话"); same(listCarried(r.carried), [], "单子是空的"); same(r.converted, [], "没有转换");
    const kernel = r.value.tenants[0].value as Val;
    same(kernel.fields, { units: "m", handedness: "right" }, "内核的字段");
    const out = save(f.container, r.value, r.carried);
    same(out.raw, file, "写出去 = 读进来"); eq(formatVersion(out.needs!), "2.0.0", "最外面的客户最低需要的号交给叫的人");
  });
  it("文件比程序老（minor）：没写的按现在的默认补，不说话；存的时候认识的字段全部明写，格子里的号 = 客户交的最低需要的号", () => {
    const f = family(), file = plainFile();
    delete at(file, "workpiece/").fields.handedness;
    slot(file, "workbench/", "snap").version = "1.1.0";
    f.group.needs = v("1.2.0");
    const r = opened(open(f.container, { version: v("2.0.0"), raw: file }));
    same(r.notices, [], "不说话");
    eq((r.value.tenants[0].value as Val).fields.handedness, "default of handedness", "默认补上");
    const out = save(f.container, r.value, r.carried).raw;
    eq(at(out, "workpiece/").fields.handedness, "default of handedness", "明写出去");
    eq(slot(out, "workbench/", "snap").version, "1.2.0", "格子里是这份内容最低需要的号，不是文件里原来的，也不是程序现在的");
  });
  it("文件比程序新（minor）：读看得懂的，看不懂的字段带着，提示一句；写回去看不懂的字段还在", () => {
    const f = family(), file = plainFile();
    slot(file, "workpiece/", "definitions/A/", "transform").version = "2.5.0";
    at(file, "workpiece/", "definitions/A/", "transform").fields.shear = [0, 1];
    const r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }));
    same(r.notices.map((n) => [n.where.join("|"), n.who, n.kind, formatVersion(n.file!), formatVersion(n.program!)]), [["workpiece/|definitions/A/|transform", "transform", "newer-minor", "2.5.0", "2.1.0"]], "提示一句");
    same(listCarried(r.carried).map((e) => [e.where.join("|"), e.kind, e.name, e.why, e.bytes]), [["workpiece/|definitions/A/|transform", "field", "shear", "unknown-field", sizeOf([0, 1])]], "单子：是什么、多大");
    same(at(save(f.container, r.value, r.carried).raw, "workpiece/", "definitions/A/", "transform").fields, { matrix: [1, 0, 0, 1], shear: [0, 1] }, "写回去还在");
  });
  it("不认识的租客、不认识的字段原样带着：不读、不提示、在单子上、写回去一个字节不动", () => {
    const f = family(), file = plainFile();
    file.fields.thumbnail = "png…";
    file.leases.push({ place: ".catsup/references/", who: "reference_window", version: "7.1.0", raw: { cards: [1, 2, 3] } }, { place: "stray.bin", who: "", version: null, raw: "字节" });
    at(file, "workpiece/", "definitions/A/").leases.push(lease("cloth", "cloth-sim", "3.1.0", { stiffness: 2 }));
    const r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }));
    same(r.notices, [], "不提示");
    same(listCarried(r.carried).map((e) => [e.where.join("|"), e.kind, e.name, e.who, e.version === null ? null : formatVersion(e.version), e.why, e.bytes]), [
      ["", "field", "thumbnail", null, null, "unknown-field", sizeOf("png…")],
      ["", "tenant", ".catsup/references/", "reference_window", "7.1.0", "unknown-tenant", sizeOf({ cards: [1, 2, 3] })],
      ["", "tenant", "stray.bin", "", null, "unknown-tenant", sizeOf("字节")],
      ["workpiece/|definitions/A/", "tenant", "cloth", "cloth-sim", "3.1.0", "unknown-tenant", sizeOf({ fields: { stiffness: 2 }, leases: [] })],
    ], "单子");
    same((r.value.tenants[0].value as Val).tenants[0].value, { fields: { name: "box" }, tenants: (((r.value.tenants[0].value as Val).tenants[0].value) as Val).tenants, carried: [{ place: "cloth", who: "cloth-sim" }] }, "房东读的时候只知道带着的那一格占哪里、是谁");
    const out = save(f.container, r.value, r.carried).raw;
    same(slot(out, ".catsup/references/"), slot(file, ".catsup/references/"), "参考窗那一格原样"); same(slot(out, "stray.bin"), slot(file, "stray.bin"), "没人认领的原样");
    same(slot(out, "workpiece/", "definitions/A/", "cloth"), slot(file, "workpiece/", "definitions/A/", "cloth"), "不认识的 property 原样"); eq(out.fields.thumbnail, "png…", "不认识的字段原样");
  });
  it("major 对不上的别的客户：只把这个客户封着带走，提示一句，别的照读；写回去这一格一个字节不动、号不动", () => {
    for (const [ver, why] of [["3.0.0", "newer-major"], ["1.9.0", "older-major"], ["not a version", "unreadable-version"]] as const) {
      const f = family(), file = plainFile();
      slot(file, "workpiece/", "definitions/A/", "transform").version = ver;
      const r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }));
      same(r.notices.map((n) => [n.who, n.kind]), [["transform", why]], `${ver}：提示一句`);
      same(listCarried(r.carried).map((e) => [e.name, e.who, e.why]), [["transform", "transform", why]], `${ver}：在单子上`);
      const asset = (r.value.tenants[0].value as Val).tenants[0].value as Val;
      same(asset.tenants.map((t) => t.place), ["mesh"], `${ver}：mesh 照读，transform 没读`);
      const out = save(f.container, r.value, r.carried).raw;
      if (why !== "unreadable-version") same(slot(out, "workpiece/", "definitions/A/", "transform"), slot(file, "workpiece/", "definitions/A/", "transform"), `${ver}：原样写回`);
      same(at(out, "workpiece/", "definitions/A/", "transform"), at(file, "workpiece/", "definitions/A/", "transform"), `${ver}：里面的东西没动`);
    }
  });
  it("离不了的被封着，自己也封着：传到不是离不了的那一层为止——封的是一个几何，不是整份文件", () => {
    const f = family(), file = plainFile();
    slot(file, "workpiece/", "definitions/A/", "mesh", "corner.vert").version = "2.0.0";
    const r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }));
    same(r.notices.map((n) => [n.where.join("|"), n.who, n.kind]), [["workpiece/|definitions/A/|mesh|corner.vert", "index-column", "newer-major"]], "只说起头的那一格");
    same(listCarried(r.carried).map((e) => [e.where.join("|"), e.name, e.why]), [["workpiece/|definitions/A/", "mesh", "needs-not-read-tenant"]], "带着的是整个 mesh");
    same(slot(save(f.container, r.value, r.carried).raw, "workpiece/", "definitions/A/", "mesh"), slot(file, "workpiece/", "definitions/A/", "mesh"), "mesh 原样写回");
  });
  it("一路传到最外面的客户 = 整份不开", () => {
    const refusal = (edit: (file: Raw) => void, root: unknown = "2.0.0") => {
      const f = family(), file = plainFile(); edit(file);
      const r = open(f.container, { version: parseVersion(root), raw: file });
      if (r.kind !== "cannot-open") throw new Error(`开了：${r.kind}`);
      return [r.cause.where.join("|"), r.cause.who, r.cause.kind].join(" ");
    };
    eq(refusal((file) => { slot(file, "workpiece/").version = "22.0.0"; }), "workpiece/ kernel newer-major", "内核比程序新");
    eq(refusal((file) => { slot(file, "workpiece/").version = "20.0.0"; }), "workpiece/ kernel older-major", "内核比程序老，没有转换工具");
    eq(refusal(() => {}, "3.0.0"), " container newer-major", "容器比程序新");
    eq(refusal(() => {}, 20), " container unreadable-version", "以前的整数不认");
    const f = family({ kernelReads: [20] }), file = plainFile();
    slot(file, "workpiece/").version = "20.3.0";
    same(opened(open(f.container, { version: v("2.0.0"), raw: file })).notices, [], "内核声明了老的 20 可以直接读：照读，不说话");
  });
});

describe("「读旧 major」的代码：弹框，同意了才转；一次打开合成一个框", () => {
  const readers: OldMajorReader[] = [
    { who: "transform", fromMajor: 1, said: "m 改叫 matrix", convert: (raw) => ({ raw: { fields: { matrix: (raw as Raw).fields.m }, leases: [] }, version: v("2.0.0") }) },
    { who: "workbench", fromMajor: 0, said: "hand 改叫 tool", convert: (raw) => ({ raw: { fields: { tool: (raw as Raw).fields.hand }, leases: [] }, version: v("1.0.0") }) },
    { who: "kernel", fromMajor: 20, said: "只换号", convert: (raw) => ({ raw, version: v("21.0.0") }) },
  ];
  const oldFile = () => {
    const file = plainFile();
    const t = slot(file, "workpiece/", "definitions/A/", "transform"); t.version = "1.4.0"; t.raw = { fields: { m: [9] }, leases: [] };
    const w = slot(file, "workbench/"); w.version = "0.2.0"; w.raw = { fields: { hand: "pen" }, leases: [] };
    return file;
  };
  it("没说同不同意：不读，交出一张单子，两处都在上面", () => {
    const r = open(family().container, { version: v("2.0.0"), raw: oldFile() }, { readers });
    if (r.kind !== "needs-consent") throw new Error(r.kind);
    same(r.conversions.map((c) => [c.where.join("|"), c.who, formatVersion(c.from), formatVersion(c.to)]), [["workpiece/|definitions/A/|transform", "transform", "1.4.0", "2.1.0"], ["workbench/", "workbench", "0.2.0", "1.0.0"]], "单子");
  });
  it("同意了：转了再读，写出去是现在的样子", () => {
    const f = family(), r = opened(open(f.container, { version: v("2.0.0"), raw: oldFile() }, { readers, conversions: "allowed" }));
    same(r.converted.map((c) => c.who), ["transform", "workbench"], "转了两处"); same(r.notices, [], "不另外提示"); same(listCarried(r.carried), [], "不带着");
    const out = save(f.container, r.value, r.carried).raw;
    same(slot(out, "workpiece/", "definitions/A/", "transform"), lease("transform", "transform", "2.1.0", { matrix: [9] }), "transform"); same(at(out, "workbench/").fields, { tool: "pen" }, "工作台");
  });
  it("没同意：要转的那几格封着带走，提示一句，写回去原样", () => {
    const f = family(), file = oldFile(), r = opened(open(f.container, { version: v("2.0.0"), raw: copy(file) }, { readers, conversions: "declined" }));
    same(r.notices.map((n) => [n.who, n.kind]), [["transform", "conversion-declined"], ["workbench", "conversion-declined"]], "提示");
    const out = save(f.container, r.value, r.carried).raw;
    same(slot(out, "workbench/"), slot(file, "workbench/"), "工作台原样"); same(slot(out, "workpiece/", "definitions/A/", "transform"), slot(file, "workpiece/", "definitions/A/", "transform"), "transform 原样");
  });
  it("离不了的客户要转：等人同意；没同意 = 整份不开。别处已经定了整份不开的，不再问", () => {
    const file = () => { const x = plainFile(); slot(x, "workpiece/").version = "20.0.0"; return x; };
    eq(open(family().container, { version: v("2.0.0"), raw: file() }, { readers }).kind, "needs-consent", "等人同意");
    eq(open(family().container, { version: v("2.0.0"), raw: file() }, { readers, conversions: "allowed" }).kind, "opened", "同意了");
    const no = open(family().container, { version: v("2.0.0"), raw: file() }, { readers, conversions: "declined" });
    eq(no.kind === "cannot-open" ? `${no.cause.who} ${no.cause.kind}` : no.kind, "kernel conversion-declined", "没同意");
    const both = oldFile(); slot(both, "workpiece/").version = "22.0.0";
    eq(open(family().container, { version: v("2.0.0"), raw: both }, { readers }).kind, "cannot-open", "内核比程序新：直接整份不开");
  });
  it("登记处现在是空的：不给 readers 时，老 major 的别的客户封着带走", () => {
    const r = opened(open(family().container, { version: v("2.0.0"), raw: oldFile() }));
    same(r.notices.map((n) => [n.who, n.kind]), [["transform", "older-major"], ["workbench", "older-major"]], "封着");
  });
});

describe("写出去：客户写错了当场抛", () => {
  const start = () => { const f = family(); return { f, r: opened(open(f.container, { version: v("2.0.0"), raw: plainFile() })) }; };
  it("少写一个声明过的字段、多写一个没声明的字段", () => {
    const a = start(); a.f.kernel.omit = "units";
    throws(() => save(a.f.container, a.r.value, a.r.carried), /"kernel" at workpiece\/ did not write its field "units"/, "少写");
    const b = start(); (b.r.value.tenants[1].value as Val).fields.extra = 1;
    throws(() => save(b.f.container, b.r.value, b.r.carried), /wrote the field "extra" without declaring it/, "多写");
  });
  it("交的最低需要的号比现在的号新、major 不一样", () => {
    for (const bad of ["1.3.0", "1.2.1", "2.0.0", "0.9.0"]) { const a = start(); a.f.mesh.needs = v(bad); throws(() => save(a.f.container, a.r.value, a.r.carried), /"mesh" .* says its content needs/, bad); }
    const ok = start(); ok.f.mesh.needs = v("1.0.7"); save(ok.f.container, ok.r.value, ok.r.carried);
  });
  it("转租给没声明的租客、同一格给两次、写进带着东西的那一格", () => {
    const a = start(); a.r.value.tenants.push({ place: "x/", who: "stranger", value: { fields: {}, tenants: [] } });
    throws(() => save(a.f.container, a.r.value, a.r.carried), /sublets to "stranger" without declaring it/, "没声明的租客");
    const b = start(); b.r.value.tenants.push(b.r.value.tenants[1]);
    throws(() => save(b.f.container, b.r.value, b.r.carried), /handed out the place "workbench\/" twice/, "同一格两次");
    const f = family(), file = plainFile(); slot(file, "workbench/").version = "9.0.0";
    const c = opened(open(f.container, { version: v("2.0.0"), raw: file }));
    // 上岸表第 165 件改的：这一格里带着东西 = 带着的留下、客户写的不进文件，记进 skipped（原来是当场抛）
    c.value.tenants.push({ place: "workbench/", who: "workbench", value: { fields: { tool: "x" }, tenants: [] } });
    const out = save(f.container, c.value, c.carried);
    same(out.skipped, [{ where: [], place: "workbench/", who: "workbench" }], "让给带着的");
    same(slot(out.raw, "workbench/"), slot(file, "workbench/"), "带着的那一格一个字节不动");
  });
});

// ── 上岸表第 171 件（2026-12-04）：号归客户自己管；坏了的和版本不对的分开；客户自己拿着没读的格子 ─────────────
// 号在自己内容里的假客户：地方 = { version: "1.0.0", fields, leases: [{ place, who, raw }] }。房东的格子里没有号。
interface OwnRaw { version?: unknown; fields?: Record<string, unknown>; leases?: { place: string; who: string; version?: string; raw: unknown }[] }
interface OwnVal { fields: Record<string, unknown>; tenants: { place: string; who: string; value: unknown }[]; kept: KeptLease[] }
class Own extends Client<OwnRaw, OwnVal> {
  who: string; version: Version; fields: readonly string[]; tenants: readonly AnyClient[]; cannotDoWithout: readonly string[];
  keepsAll = false;
  constructor(who: string, ver: string, o: { fields?: string[]; tenants?: AnyClient[]; cannotDoWithout?: string[] } = {}) {
    super(); this.who = who; this.version = v(ver); this.fields = o.fields ?? []; this.tenants = o.tenants ?? []; this.cannotDoWithout = o.cannotDoWithout ?? [];
  }
  numberOf(raw: OwnRaw): Version | null { if (typeof raw !== "object" || raw === null) throw new Unreadable("not even a header"); return parseVersion(raw.version); }
  part(raw: OwnRaw): Parts {
    if (!raw.fields || !raw.leases) throw new Unreadable("no fields");
    return { fields: raw.fields, leases: raw.leases.map((l) => (l.version === undefined ? { place: l.place, who: l.who, raw: l.raw } : { place: l.place, who: l.who, version: parseVersion(l.version), raw: l.raw })) };
  }
  join(parts: Parts, needs: Version | null): OwnRaw {
    return { version: formatVersion(needs!), fields: { ...parts.fields }, leases: parts.leases.map((l) => (l.version == null ? { place: l.place, who: l.who, raw: l.raw } : { place: l.place, who: l.who, version: formatVersion(l.version), raw: l.raw })) };
  }
  keeps(_l: Lease): boolean { return this.keepsAll; }
  read(parts: ReadParts): OwnVal { return { fields: { ...parts.fields }, tenants: [...parts.tenants].map(([place, t]) => ({ place, ...t })), kept: [...parts.kept] }; }
  write(value: OwnVal): Written { return { fields: value.fields, tenants: value.tenants, verbatim: value.kept.map(({ why: _w, detail: _d, ...l }) => l), needs: this.version }; }
}
/** 没有号的概念的假客户：一张「图」（一个字符串），自己说读不读得了。 */
class Picture extends Client<string, string> {
  readonly who = "picture"; readonly version = null; override readonly fields = ["bytes"];
  part(raw: string): Parts { return { fields: { bytes: raw }, leases: [] }; }
  join(parts: Parts): string { return parts.fields.bytes as string; }
  read(parts: ReadParts): string { if (!String(parts.fields.bytes).startsWith("PNG")) throw new Unreadable("not a picture"); return parts.fields.bytes as string; }
  write(value: string): Written { return { fields: { bytes: value }, tenants: [], needs: null }; }
}
describe("号归客户自己管；坏了的和版本不对的分开；客户自己拿着没读的格子（上岸表第 171 件）", () => {
  const house = () => {
    const kernel = new Own("kernel", "21.0.0", { fields: ["units"], tenants: [member("hidden", v("1.2.0"))] });
    const notes = new Own("notes", "1.0.0", { fields: ["text"] });
    const root = new Own("container", "2.0.0", { tenants: [kernel, notes, new Picture()], cannotDoWithout: ["kernel"] });
    return { root, kernel, notes };
  };
  const file = (): OwnRaw => ({ version: "2.0.0", fields: {}, leases: [
    { place: "k/", who: "kernel", raw: { version: "21.0.0", fields: { units: "m" }, leases: [{ place: "hidden", who: "hidden", version: "1.2.0", raw: true }] } },
    { place: "n/", who: "notes", raw: { version: "1.0.0", fields: { text: "hi" }, leases: [] } },
    { place: "thumb", who: "picture", raw: "PNG…" },
  ] });
  const ok = <T>(r: ReturnType<typeof open<OwnRaw, T>>) => { if (r.kind !== "opened") throw new Error(`没开：${JSON.stringify(r)}`); return r; };
  const lease = (raw: OwnRaw, place: string) => raw.leases!.find((l) => l.place === place)!;
  /** 格子的先后没有意思：比之前照占哪里排好。 */
  const sorted = (raw: unknown): unknown => {
    if (raw === null || typeof raw !== "object" || !Array.isArray((raw as OwnRaw).leases)) return raw;
    const r = raw as OwnRaw;
    return { ...r, leases: [...r.leases!].sort((a, b) => (a.place < b.place ? -1 : 1)).map((l) => ({ ...l, raw: sorted(l.raw) })) };
  };

  it("每个客户自己读自己的号、自己写回去；房东的格子里没有租客的号；成员的号在装着它的客户的表里；没有号的概念的不编号", () => {
    const h = house(), f = file(), r = ok(open(h.root, { raw: copy(f) }));
    same([r.notices, listCarried(r.carried), r.damaged], [[], [], []], "什么都不说、不带着、没有坏的");
    same((r.value as OwnVal).tenants.map((t) => t.who), ["kernel", "notes", "picture"], "三个租客都读了");
    same(sorted(save(h.root, r.value, r.carried).raw), sorted(f), "写出去 = 读进来");
  });
  it("租客的号这个程序不认识（它自己读出来的）、号读不出来：拒读，原样带着，原样写回；带着的单子上没有号", () => {
    for (const [ver, why] of [["2.0.0", "newer-major"], ["0.9.0", "older-major"], ["twenty", "unreadable-version"]] as const) {
      const h = house(), f = file(); (lease(f, "n/").raw as OwnRaw).version = ver;
      const r = ok(open(h.root, { raw: copy(f) }));
      same(listCarried(r.carried).map((e) => [e.name, e.who, e.why, e.version]), [["n/", "notes", why, null]], `${ver}：带着`);
      same(r.damaged, [], "不是坏了");
      same(sorted(save(h.root, r.value, r.carried).raw), sorted(f), `${ver}：原样写回`);
    }
    const h = house(), f = file(); lease(f, "n/").raw = "garbage";
    const r = ok(open(h.root, { raw: copy(f) }));
    same(listCarried(r.carried).map((e) => [e.name, e.why]), [["n/", "unreadable-content"]], "连头都读不出来 = 不知道是哪一版 = 拒读带着");
    same(r.notices.map((n) => [n.who, n.kind, n.detail]), [["notes", "unreadable-content", "not even a header"]], "说一句");
  });
  it("号对得上、内容读不懂 = 坏了：不带着、不读，交出一张单子；存的时候不放回去", () => {
    const h = house(), f = file(); delete (lease(f, "n/").raw as OwnRaw).fields;
    const r = ok(open(h.root, { raw: copy(f) }));
    same(r.damaged, [{ where: ["n/"], who: "notes", detail: "no fields" }], "坏了的单子");
    same([listCarried(r.carried), r.notices], [[], []], "不带着，也不算版本不对");
    same((r.value as OwnVal).tenants.map((t) => t.who), ["kernel", "picture"], "值里没有它");
    same((save(h.root, r.value, r.carried).raw as OwnRaw).leases!.map((l) => l.place), ["k/", "thumb"], "存出来没有它（叫的人没写这一格）");
  });
  it("没有号的概念的客户读不懂 = 不知道是什么 = 拒读带着（不算坏了）", () => {
    const h = house(), f = file(); lease(f, "thumb").raw = "JPG…";
    const r = ok(open(h.root, { raw: copy(f) }));
    same(listCarried(r.carried).map((e) => [e.name, e.why]), [["thumb", "unreadable-content"]], "带着");
    same(r.damaged, [], "不算坏了");
    same(sorted(save(h.root, r.value, r.carried).raw), sorted(f), "原样写回");
  });
  it("离不了的租客坏了、版本不对 = 整份不开；最外面的客户自己的号读不出来 = 整份不开", () => {
    const cause = (edit: (f: OwnRaw) => void) => { const f = file(); edit(f); const r = open(house().root, { raw: f }); return r.kind === "cannot-open" ? `${r.cause.who} ${r.cause.kind}` : r.kind; };
    eq(cause((f) => { delete (lease(f, "k/").raw as OwnRaw).fields; }), "container unreadable-content", "内核坏了");
    eq(cause((f) => { (lease(f, "k/").raw as OwnRaw).version = "22.0.0"; }), "kernel newer-major", "内核比程序新");
    eq(cause((f) => { f.version = 20; }), "container unreadable-version", "以前的整数");
    eq(cause((f) => { f.version = "3.0.0"; }), "container newer-major", "容器比程序新");
  });
  it("成员的号对不上：拒读；客户说自己拿着（keeps）= 原样交给客户、存的时候客户原样交回，读这一份的人手里没有", () => {
    const h = house(), f = file(); (lease(f, "k/").raw as OwnRaw).leases![0].version = "2.0.0";
    const r1 = ok(open(h.root, { raw: copy(f) }));
    same(listCarried(r1.carried).map((e) => [e.where.join("|"), e.name, e.why, e.version && formatVersion(e.version)]), [["k/", "hidden", "newer-major", "2.0.0"]], "默认：读这一份的人带着");
    h.kernel.keepsAll = true;
    const r2 = ok(open(h.root, { raw: copy(f) }));
    same(listCarried(r2.carried), [], "客户自己拿着：单子上没有");
    const kept = ((r2.value as OwnVal).tenants[0].value as OwnVal).kept;
    same(kept.map((k) => [k.place, k.who, k.why, k.raw]), [["hidden", "hidden", "newer-major", true]], "原样交给客户，带着为什么");
    same(sorted(save(h.root, r2.value, r2.carried).raw), sorted(f), "客户原样交回，写出去 = 读进来");
  });
});

describe("守卫：src/backward-compatibility 是纯模块", () => {
  const DIR = "src/backward-compatibility";
  const files = fs.readdirSync(DIR, { recursive: true }).filter((f) => f.endsWith(".ts")).map((f) => `${DIR}/${f.replaceAll("\\", "/")}`);
  it("只 import 自己文件夹里的文件；不碰 DOM、不碰文件、不碰网络", () => {
    assert(files.length >= 5, `${DIR} 里的文件：${files.join("、")}`);
    const bad: string[] = [];
    for (const f of files) {
      const text = fs.readFileSync(f, "utf8");
      for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) if (!m[1].startsWith(".") || !new URL(m[1], `file:///${f}`).pathname.startsWith(`/${DIR}/`)) bad.push(`${f} → ${m[1]}`);   // 客户的子文件夹（mesh/）里用 ../ 指回来的算自己文件夹里的
      for (const word of ["document.", "window.", "localStorage", "indexedDB", "fetch(", "node:"]) if (text.includes(word)) bad.push(`${f}: 出现了「${word}」`);
    }
    same(bad, [], "纯模块");
  });
  it("别处不出现版本的比较：比较、决定怎么读只在这个文件夹里（上岸表第 165 件）", () => {
    // 外面的客户只交自己现在的号（version(…)）、把文件里的字和三个数来回换（parseVersion / formatVersion）、叫 open / save；
    // 不叫 judge、compareVersions，不摸三个数里的任何一位。newestVersion（一行放几样东西的号：取最新的）是这个文件夹交出去的，外面可以叫。
    // 老程序的目录不进编译、不在这条线上。整数的契约号、整数的拍子（CONTRACT、beat）在新程序里不再出现。
    const OLD = ["src/editor/", "src/kernel/", "src/mesh/", "src/scene/", "src/format/", "src/paint/", "src/player/", "src/minccino/"];
    const NEW_LINE = ["src/catsup-file/", "src/user-space/workbench/", "src/systems/document-lifecycle/document-file.ts", "src/systems/document-lifecycle/document-lifecycle.ts", "src/app/document-page.ts", "src/app/boot.ts", "src/app/reference-window-host.ts", "src/systems/document-lifecycle/home.ts"];
    const bad: string[] = [];
    for (const f of fs.readdirSync("src", { recursive: true })) {
      const p = `src/${f.replaceAll("\\", "/")}`;
      if (!p.endsWith(".ts") || p.startsWith(`${DIR}/`) || OLD.some((o) => p.startsWith(o))) continue;
      const text = fs.readFileSync(p, "utf8");
      const uses = text.includes("backward-compatibility/");
      if (uses) for (const word of ["judge(", "compareVersions(", ".major", ".minor", ".patch"]) if (text.includes(word)) bad.push(`${p}: 出现了「${word}」`);
      if (uses || NEW_LINE.some((n) => p.startsWith(n))) for (const re of [/\bCONTRACT\b/, /\bbeat\b/, /\bcontract\s*[<>!=]==?/]) if (re.test(text)) bad.push(`${p}: 出现了 ${re}`);
    }
    same(bad, [], "版本的比较只在 src/backward-compatibility");
  });
});
