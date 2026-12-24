// test/catsup-file-door.test.ts —— 文件库的进门：手写的包来回逐字节一样、不开 / 带着 / 丢掉就能开的一张表、丢（大刀第五刀第 8 节第 1、10、11 条）。
// rewritten 2026-12-03 / 12-04 by Claude Fable 5.2（上岸表第 165、171 件）：包是文件协议大局图的样子。
//   版本不对的（号这个程序不认识、号读不出来）和不认识的：拒读，原样带着、原样写回；作品里的住进元婴（占着 GUID / property 名）。
//   坏了的（号对得上、内容读不懂）和过不了元婴规矩的：丢掉就能开，问人。每一格的期望照大局图第二组那张表。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。只经公开的面（src/catsup-file/index.ts）。
// 期望照施工单第五刀第 4、5 节写；样本在 catsup-file-kit.ts 里照定义新编。
import { describe, it, eq, assert } from "./runner.mjs";
import { formatObject, memoryFiles } from "../src/catsup-file/index.ts";
import { OpenRefusedError, inspect, type FileOptions } from "./catsup-file-kit.ts";
import { isNotReadAsset, notReadOf, type AssetDoc, type Rule } from "../src/document-model/asset-workpiece/index.ts";
import { doCall } from "./gesture-kit.ts";
import { RawBytes } from "../src/document-model/undo/index.ts";
import { PNG, T, boxEntries, boxPack, dec, enc, gid, holePack, housePack, mapDiff, materialPack, openClean, opts, oraPack, pack, st } from "./catsup-file-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { OPTS as PAINT_OPTS } from "./undo-painting-kit.ts";

/** 手写一份只有一个 F32 数组的 safetensors（字节库不写 F32）：8 字节的头长 + 头 + 4 字节。 */
const f32 = () => {
  const h = enc('{"pt.p":{"dtype":"F32","shape":[1],"data_offsets":[0,4]}}'), out = new Uint8Array(8 + h.length + 4);
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 8); return out;
};
const rejects = async (f: () => unknown, re: RegExp, what: string): Promise<unknown> => {
  let e: unknown = null; try { await f(); } catch (x) { e = x; }
  assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e;
};
const cols = (r: ReturnType<typeof openClean> extends Promise<infer F> ? F : never, g: string, kind: string) => {
  const t = r.workpiece.reader.table(g, kind)!;
  return t.columns().map((c) => `${c.name}:${c.type}${c.type === "index" ? `>${c.of}` : ""}${c.tuple_size === undefined ? "" : `x${c.tuple_size}`}=${Array.from(t.column(c.name)).join(",")}`).join(" ");
};

describe("第五刀第 1 条：手写的包——打开、读的面、整份钉出来逐字节一样", () => {
  const roundTrip = async (name: string, files: Map<string, Uint8Array>, o: FileOptions = opts()) => {
    const f = await openClean(files, o);
    eq(f.dirty, false, `${name}：刚打开不脏`);
    const s = f.freeze();
    const d = mapDiff(await s.files(), files);
    assert(d === null, `${name}：整份钉出来和手写的逐字节一样：${d}`);
    f.discard(s);
    return f;
  };

  it("盒子：类型、戳、property 的先后、列的种类宽度和数（二维宽 1 照旧是二维）、说明", async () => {
    const f = await roundTrip("盒子", boxPack()), r = f.workpiece.reader, g = gid(1);
    const d = (r.find(g, []) as AssetDoc | undefined)!;
    eq(Object.keys(d).join(","), "_type,_etag,_timestamp,name,geometry_type,size");
    eq(JSON.stringify([d.name, d.geometry_type, d.size]), '[{"value":"box"},{"value":"mesh"},{"value":[1,1,1]}]', "property 的值是字典；文件里的号不进内存");
    eq(`${d._type} ${d._etag} ${d._timestamp}`, "definitions e-box 2026-11-22T10:00:00Z");
    eq(r.domains(g).slice().sort().join(","), "fc,pt");
    eq(cols(f, g, "pt"), "p:generic_floatx3=0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1 w:generic_floatx1=1,1,1,1,0.5,0.5,0.5,0.5");
    eq(cols(f, g, "fc"), "v:index>ptx4=0,3,2,1,4,5,6,7,0,1,5,4,1,2,6,5,2,3,7,6,3,0,4,7", "文件头的 attributes 里声明是 index 的列 = 行号列");
    eq(JSON.stringify(r.tableNotes(g)), '{"about":"a unit box"}', "说明原样；attributes 不进说明");
    eq(JSON.stringify(f.conventions), '{"unit":"m","up":"+z"}'); eq(f.writtenBy, "hand");
  });
  it("带洞的面：一维的列、三列行号", async () => {
    const f = await roundTrip("带洞的面", holePack()), g = gid(2);
    eq(cols(f, g, "fc"), "hole:index>rg=1 smooth:bool=0");
    eq(cols(f, g, "lp"), "v:index>pt=0,1,2,3,4,5,6,7"); eq(cols(f, g, "rg"), "start:index>lp=0,4");
  });
  it("房子：放不进一行的 JSON、引用、没有定义的 property、层和原点", async () => {
    const f = await roundTrip("房子", housePack()), r = f.workpiece.reader;
    eq([...r.guids()].sort().join(","), [3, 4, 5, 7, 8].map(gid).join(","));
    eq(JSON.stringify(((r.find(gid(5), []) as AssetDoc | undefined) as Record<string, unknown>).note), '{"value":"a property nobody defined"}');
    eq((r.find(gid(7), []) as AssetDoc | undefined)!._type, "layers"); eq((r.find(gid(8), []) as AssetDoc | undefined)!._type, "import_origins");
  });
  it("带 PNG 贴图的材质：没写戳的读进来是 null；中文的键和值；blob 的字节和格式名", async () => {
    const f = await roundTrip("材质", materialPack()), r = f.workpiece.reader, g = gid(11);
    eq(`${(r.find(g, []) as AssetDoc | undefined)!._etag} ${(r.find(g, []) as AssetDoc | undefined)!._timestamp}`, "null null");
    eq(JSON.stringify(((r.find(g, []) as AssetDoc | undefined) as Record<string, unknown>)["中文的键"]), '{"value":"中文的值"}');
    const b = r.blob(g)!;
    eq(b.format, "png"); assert(b instanceof RawBytes, "没登记的格式 = RawBytes");
    eq(Array.from(await b.toBytes()).join(","), Array.from(PNG).join(","));
  });
  it("带 ora 的画的贴图：缺省（RawBytes）和拿画的包装当工厂（不摊开）各跑一遍", async () => {
    const blank = Painting.blank(8, 8, PAINT_OPTS), ora = await blank.toBytes();
    blank.release?.();
    const f1 = await roundTrip("ora 缺省", oraPack(ora));
    assert(f1.workpiece.reader.blob(gid(12)) instanceof RawBytes, "缺省 = RawBytes");
    const made: Painting[] = [];
    const f2 = await roundTrip("ora 工厂", oraPack(ora), opts({ blobs: { ora: (b) => { const p = new Painting(b, PAINT_OPTS); made.push(p); return p; } } }));
    eq(made.length, 1); assert(f2.workpiece.reader.blob(gid(12)) === made[0], "放进去的是工厂建的那个");
    eq(made[0].format, "ora");
  });
});

describe("进门的一张表：不开、版本不对拒读带着、坏了的丢掉就能开（每一格造一个包）", () => {
  const G = gid(1), DEF = `workpiece/definitions/${G}/`, MAIN = `${DEF}properties.json`, GEO = `${DEF}geometry.safetensors`;
  type Entries = Record<string, Uint8Array | string>;
  /** 改没过 pack 的样子（一样东西的 property、几何、多放的文件）。 */
  const made = (f: (e: Entries) => void) => { const e = boxEntries(); f(e); return pack(e); };
  /** 改 pack 好的包里的一个 JSON 文件（清单、内核的头、一样东西的主 JSON）。 */
  const json = (path: string, f: (j: any) => any, from: Map<string, Uint8Array> = boxPack()) => { const j = JSON.parse(dec(from.get(path)!)); const k = f(j) ?? j; from.set(path, enc(formatObject(Object.entries(k)))); return from; };
  const raw = (path: string, bytes: Uint8Array | string | null) => { const m = boxPack(); if (bytes === null) m.delete(path); else m.set(path, typeof bytes === "string" ? enc(bytes) : bytes); return m; };
  const nullRule: Rule = { name: "whole-file", check: () => [{ rule: "whole-file", guid: null, detail: "the whole file is wrong" }] };

  // ── 整份不开：容器、内核的号对不上、读不出来、坏了 ──
  const cannot: [string, Map<string, Uint8Array>, RegExp][] = [
    ["没有 manifest.json", raw("manifest.json", null), /catsup_container: unreadable-content \(no manifest\.json\)/],
    ["manifest 不是 JSON", raw("manifest.json", "{"), /catsup_container: unreadable-content/],
    ["以前的整数契约号（20）", raw("manifest.json", '{"contract":20,"written_by":"x","conventions":{}}'), /catsup_container: unreadable-version/],
    ["容器的号比这一版新一个 major", json("manifest.json", (j) => { j.container = "4.0.0"; }), /catsup_container: newer-major/],
    ["容器的号比这一版老一个 major", json("manifest.json", (j) => { j.container = "1.9.0"; }), /catsup_container: older-major/],
    ["清单坏了：tenants 不是一张清单", json("manifest.json", (j) => { j.tenants = {}; }), /catsup_container: unreadable-content \(manifest\.json: tenants is not a list\)/],
    ["清单坏了：一行里多一栏（房东的格子里不写租客的号）", json("manifest.json", (j) => { j.tenants[0].version = "21.0.0"; }), /tenants\[0\] is not \{ place, who \}/],
    ["清单里没有内核那一行", json("manifest.json", (j) => { j.tenants = []; }), /no tenant catsup_kernel/],
    ["内核的号（在内核自己的头里）比这一版新一个 major", json("workpiece/kernel.json", (j) => { j.kernel = "23.0.0"; }), /catsup_kernel at workpiece\/: newer-major/],
    ["内核的号比这一版老一个 major", json("workpiece/kernel.json", (j) => { j.kernel = "21.0.0"; }), /catsup_kernel at workpiece\/: older-major/],
    ["内核的头里没有读得出来的号", json("workpiece/kernel.json", (j) => { j.kernel = 21; }), /catsup_kernel at workpiece\/: unreadable-version/],
    ["没有内核的头", raw("workpiece/kernel.json", null), /catsup_kernel at workpiece\/: unreadable-content \(no workpiece\/kernel\.json\)/],
    ["内核的头坏了：缺 written_by", json("workpiece/kernel.json", (j) => { delete j.written_by; }), /written_by is missing or not a string/],
    ["内核的头坏了：conventions 不是对象", json("workpiece/kernel.json", (j) => { j.conventions = []; }), /conventions is missing or not an object/],
  ];
  for (const [name, files, re] of cannot) it(`不开：${name}`, async () => {
    const d = await inspect(memoryFiles(files), opts());
    assert(d.blocking.length === 1 && re.test(d.blocking[0].reason), JSON.stringify(d.blocking));
    eq(d.droppable.length, 0);
    await rejects(() => d.open(), /refused to open/, "打不开");
  });
  it("不开：一个 GUID 两个文件夹；规矩报的 guid 是 null", async () => {
    const two = await inspect(memoryFiles(made((e) => { e[`workpiece/layers/${G}/layer.json`] = "{}"; })), opts());
    assert(two.blocking.length === 1 && /more than one folder/.test(two.blocking[0].reason), JSON.stringify(two.blocking));
    const whole = await inspect(memoryFiles(boxPack()), opts({ rules: [nullRule] }));
    assert(whole.blocking.length === 1 && /^whole-file: the whole file is wrong$/.test(whole.blocking[0].reason), JSON.stringify(whole.blocking));
  });

  // ── 版本不对拒读的、不认识的：开得了，单子上有它，存出来这些字节原样在 ──
  /** [名字, 包, 单子上那一行的「在哪 + 名字」, 为什么, 盒子这样东西在内存里是什么样（read = 读得到；not-read = 整样拒读、占着 GUID）, 存出来和原来逐字节一样吗] */
  const M2 = `workpiece/materials/${gid(2)}/`, T2 = `workpiece/images/${gid(2)}/`, UP = G.replace(/1$/, "A");
  const carried: [string, Map<string, Uint8Array>, string, string, "read" | "not-read", boolean][] = [
    ["清单里不认识的键", json("manifest.json", (j) => ({ container: j.container, extra: { a: 1 }, tenants: j.tenants })), "extra", "unknown-field", "read", true],
    ["内核的头里不认识的键", json("workpiece/kernel.json", (j) => { j.extra = 1; }), "workpiece/extra", "unknown-field", "read", true],
    ["容器外面没人认领的路径", made((e) => { e["extras/readme.txt"] = "hi"; }), "extras/readme.txt", "unknown-tenant", "read", true],
    ["清单里一行是不认识的客户", (() => { const m = made((e) => { e["plugin/a.bin"] = "a"; }); return json("manifest.json", (j) => { j.tenants.unshift({ place: "plugin/", who: "some-plugin" }); }, m); })(), "plugin/", "unknown-tenant", "read", true],
    ["workpiece/ 里面的路径少一段", made((e) => { e["workpiece/readme.txt"] = "hi"; }), "workpiece/readme.txt", "unknown-tenant", "read", true],
    ["一样东西的文件夹里多一层", made((e) => { e[`${DEF}sub/x.json`] = "{}"; }), `${DEF}f:sub/x.json`, "unknown-tenant", "read", true],
    ["不认识的 asset 类型：占着它的 GUID", made((e) => { e[`workpiece/stuff/${gid(2)}/stuff.json`] = "{}"; }), `workpiece/stuff/${gid(2)}/`, "unknown-tenant", "read", true],
    ["GUID 不是小写的", made((e) => { e[`workpiece/layers/${UP}/layer.json`] = "{}"; }), `workpiece/layers/${UP}/layer.json`, "unknown-tenant", "read", true],
    ["文件夹里没有主 JSON：号读不出来", made((e) => { e[`${M2}other.txt`] = "x"; }), M2, "unreadable-content", "read", true],
    ["主 JSON 不是 UTF-8：号读不出来", raw(MAIN, Uint8Array.of(0xff, 0xfe)), DEF, "unreadable-content", "not-read", true],
    ["主 JSON 不是 JSON：号读不出来", raw(MAIN, "{x"), DEF, "unreadable-content", "not-read", true],
    ["主 JSON 不是对象：号读不出来", raw(MAIN, "[]"), DEF, "unreadable-content", "not-read", true],
    ["主 JSON 最上面没有 _version：号读不出来", json(MAIN, (j) => { delete j._version; }), DEF, "unreadable-version", "not-read", true],
    ["主 JSON 最上面的 _version 读不成三个数", json(MAIN, (j) => { j._version = 1; }), DEF, "unreadable-version", "not-read", true],
    ["这样东西的类型的号比这一版新一个 major", json(MAIN, (j) => { j._version = "2.0.0"; }), DEF, "newer-major", "not-read", true],
    ["这样东西的类型的号比这一版老一个 major", json(MAIN, (j) => { j._version = "0.9.0"; }), DEF, "older-major", "not-read", true],
    ["一个 property 的号（在它的值里）比这一版新一个 major：只拒读这一个 property", json(MAIN, (j) => { j.name._version = "2.0.0"; }), `${DEF}name`, "newer-major", "read", false],
    ["有定义的 property 的值里没有号：不知道是哪一版，拒读这一个", json(MAIN, (j) => { delete j.name._version; }), `${DEF}name`, "unreadable-version", "read", false],
    ["有定义的 property 的号读不成三个数：拒读这一个", json(MAIN, (j) => { j.name._version = "one"; }), `${DEF}name`, "unreadable-version", "read", false],
    ["几何类型的号（在 geometry_type 的值里）比这一版新一个 major：这样东西整样拒读", json(MAIN, (j) => { j.geometry_type._geometry_version = "2.0.0"; }), DEF, "needs-not-read-tenant", "not-read", true],
    ["不认识的几何类型：几何带着，这样东西照开", json(MAIN, (j) => { j.geometry_type.value = "nurbs"; }), `${DEF}f:geometry.safetensors`, "unknown-tenant", "read", true],
    ["主 JSON 最上面不认识的下划线键：不是 property，带着", json(MAIN, (j) => { const { _version, _etag, _timestamp, ...rest } = j; return { _version, _etag, _timestamp, _future: { a: 1 }, ...rest }; }), `${DEF}_future`, "unknown-field", "read", true],
    ["不能带几何的类型有几何文件", made((e) => { e[`${M2}material.json`] = "{}"; e[`${M2}geometry.safetensors`] = st({ "pt.a": T("F64", [1], [1]) }); }), `${M2}f:geometry.safetensors`, "unknown-tenant", "read", true],
    ["不能带内容的类型有内容文件", made((e) => { e[`${M2}material.json`] = "{}"; e[`${M2}image.png`] = PNG; }), `${M2}f:image.png`, "unknown-tenant", "read", true],
    ["两个内容文件（第二个起带着）", made((e) => { e[`${T2}image.json`] = "{}"; e[`${T2}image.ora`] = "o"; e[`${T2}image.png`] = PNG; }), `${T2}f:image.png`, "unknown-tenant", "read", true],
    ["这种类型没有的文件", made((e) => { e[`${DEF}notes.txt`] = "x"; }), `${DEF}f:notes.txt`, "unknown-tenant", "read", true],
  ];
  for (const [name, files, at, why, box, identical] of carried) it(`带着：${name}`, async () => {
    const d = await inspect(memoryFiles(files), opts());
    eq(d.blocking.length + d.droppable.length, 0, `不挡打开、不用人选：${JSON.stringify([d.blocking, d.droppable])}`);
    const hit = d.carried.filter((c) => [...c.where, c.name].join("") === at && c.why === why);
    assert(hit.length === 1, `单子上有 ${at}（${why}）：${JSON.stringify(d.carried.map((c) => [[...c.where, c.name].join(""), c.why]))}`);
    const f = d.open(), r = f.workpiece.reader;
    eq(f.dirty, false, "带着东西不算改过");
    eq(r.has(G), true, "盒子占着它的 GUID");
    eq(isNotReadAsset(r, G) ? "not-read" : "read", box, "盒子这样东西读不读得到");
    const s = f.freeze(), out = await s.files(); f.confirm(s);
    if (identical) { const diff = mapDiff(out, files); assert(diff === null, `存出来和原来逐字节一样：${diff}`); }
    const again = await inspect(memoryFiles(out), opts());
    eq(JSON.stringify(again.carried.map((c) => [c.where, c.name, c.why, c.bytes])), JSON.stringify(d.carried.map((c) => [c.where, c.name, c.why, c.bytes])), "存了再开，带着的还是那些、一样大");
  });

  // ── 元婴里的版本不对拒读的东西：占着身份、读不了写不了、抄删撤销跟着走 ──
  it("拒读的 property：不在读得到的 property 里；往这个名字上写当场拒；抄的时候跟着；值（连同里面的号）原样写回", async () => {
    const files = json(MAIN, (j) => { j.name = { _version: "2.3.0", future: ["shape"] }; });
    const f = (await inspect(memoryFiles(files), opts())).open(), r = f.workpiece.reader;
    eq(Object.keys(r.find(G, []) as AssetDoc).join(","), "_type,_etag,_timestamp,_not_read,geometry_type,size", "拒读的不在读得到的 property 里");
    eq(Object.keys(notReadOf(r, G)!.properties!).join(","), "name", "它占着 name 这个名字");
    await rejects(() => doCall(f.workpiece.gestures, { name: "setProp", args: { guid: G, name: "name", value: { value: "mine" } } as never }), /held by content this program does not read/, "往被占着的名字上写");
    await rejects(() => doCall(f.workpiece.gestures, { name: "document.asset.set_property_values", args: { asset: G, at: [], ids: ["_not_read"], values: [null] } as never }), /reserved/, "保留的键写不到");
    doCall(f.workpiece.gestures, { name: "setProp", args: { guid: G, name: "size", value: { value: [2, 2, 2] } } as never });   // 别的 property 照常写
    doCall(f.workpiece.gestures, { name: "document.asset.copy", args: { from: G, new_asset: gid(77) } as never });
    eq(Object.keys(notReadOf(r, gid(77))!.properties!).join(","), "name", "抄的那一份也带着");
    const s = f.freeze(), out = await s.files(); f.confirm(s);
    for (const g of [G, gid(77)]) {
      const j = JSON.parse(dec(out.get(`workpiece/definitions/${g}/properties.json`)!));
      eq(JSON.stringify(j.name), '{"_version":"2.3.0","future":["shape"]}', "值原样，它的号在里面、也原样"); eq(JSON.stringify(j.size), '{"value":[2,2,2]}');
    }
    eq(s.skipped().length, 0, "没有让开的格子：写不进去的状态做不出来");
  });
  it("整样拒读的东西：占着 GUID；写不了；删、撤销、抄整个跟着走；存的时候原样写回", async () => {
    const files = json(MAIN, (j) => { j._version = "2.0.0"; });
    const f = (await inspect(memoryFiles(files), opts())).open(), aw = f.workpiece, r = aw.reader;
    eq(Object.keys(r.find(G, []) as AssetDoc).join(","), "_type,_etag,_timestamp,_not_read", "只有类型的名字和保留的键");
    eq(r.domains(G).length, 0, "没有表");
    for (const [name, args] of [["setProp", { guid: G, name: "x", value: { value: 1 } }], ["addGeo", { guid: G, kind: "k", rows: 1, cols: [{ name: "v", type: "generic_float" }] }], ["document.asset.set_geometry_metadata", { asset: G, key: "a", value: "1" }]] as const)
      await rejects(() => doCall(aw.gestures, { name, args: args as never }), /content this program does not read/, `${name}：写不了`);
    doCall(aw.gestures, { name: "document.asset.copy", args: { from: G, new_asset: gid(78) } as never });
    eq(isNotReadAsset(r, gid(78)), true, "抄出来的也是整样拒读的");
    doCall(aw.gestures, { name: "remove", args: { guid: G } as never });
    eq(r.has(G), false, "删得掉");
    aw.history.undo();
    eq(isNotReadAsset(r, G), true, "撤销回来还是它");
    const s = f.freeze(), out = await s.files(); f.confirm(s);
    eq(dec(out.get(MAIN)!), dec(files.get(MAIN)!), "主 JSON 一个字节不动");
    eq(Array.from(out.get(GEO)!).join(), Array.from(files.get(GEO)!).join(), "几何一个字节不动");
    eq(dec(out.get(`workpiece/definitions/${gid(78)}/properties.json`)!), dec(files.get(MAIN)!), "抄的那一份写出来是同样的字节");
  });
  it("文件比程序新一个 minor：读看得懂的，说一句；没有定义的 property 没有号——它的值里有没有 _version 是写它的人自己的事，原样来回", async () => {
    const files = json(MAIN, (j) => { j.name._version = "1.4.0"; j.size = { _version: "3.1.0", ...j.size }; });
    const d = await inspect(memoryFiles(files), opts());
    eq(d.carried.length, 0); eq(d.notices.map((n) => `${n.who} ${n.kind}`).join(","), "name newer-minor");
    const f = d.open(), doc = f.workpiece.reader.find(G, []) as Record<string, unknown>;
    eq(JSON.stringify(doc.size), '{"_version":"3.1.0","value":[1,1,1]}', "没有定义的 property 的值原样进内存");
    eq(JSON.stringify(doc.name), '{"value":"box"}', "有定义的 property 的号不进内存");
    const s = f.freeze(), out = await s.files(); f.confirm(s);
    const j = JSON.parse(dec(out.get(MAIN)!));
    eq(j.size._version, "3.1.0", "别人写在没有定义的 property 的值里的原样"); eq(j.name._version, "1.0.0", "有定义的写这一版最低需要的号");
    const plain = JSON.parse(dec((await (await openClean(boxPack())).freeze().files()).get(MAIN)!));
    eq(JSON.stringify(plain.size), '{"value":[1,1,1]}', "没有定义的 property 没有号");
    eq(JSON.stringify(plain.geometry_type), '{"_version":"1.0.0","_geometry_version":"1.0.0","value":"mesh"}', "几何类型的号住在 geometry_type 的值里");
    eq(Object.keys(plain).join(","), "_version,_etag,_timestamp,name,geometry_type,size", "没有小表：这样东西的类型的号在最上面");
  });
  it("没说几何类型的几何（unknown_type）没有号：照声明读，存了再开一样；读不懂 = 这样东西整样拒读、带着", async () => {
    const untyped = () => made((e) => { e[MAIN] = `{ "_etag": "e-box", "_timestamp": "2026-11-22T10:00:00Z", "name": { "value": "box" } }`; });
    const f = await openClean(untyped());
    eq(f.workpiece.reader.domains(G).slice().sort().join(","), "fc,pt", "表照样读进来");
    const out = await f.freeze().files();
    eq(dec(out.get(MAIN)!), `{ "_version": "1.0.0", "_etag": "e-box", "_timestamp": "2026-11-22T10:00:00Z", "name": { "_version": "1.0.0", "value": "box" } }`, "没有哪一种 = 不写几何的号");
    const bad = untyped(); bad.set(GEO, Uint8Array.of(1, 2, 3));
    const d = await inspect(memoryFiles(bad), opts());
    eq(d.blocking.length + d.droppable.length, 0, "不知道是什么的不算坏了");
    eq(isNotReadAsset(d.open().workpiece.reader, G), true, "整样拒读，占着它的 GUID");
  });

  // ── 坏了的（号对得上、内容读不懂）和过不了规矩的：丢掉就能开，问人 ──
  const badGeo = (bytes: Uint8Array): Map<string, Uint8Array> => raw(GEO, bytes);
  const broken: [string, Map<string, Uint8Array>, RegExp, FileOptions?][] = [
    ["_etag 不是字符串", json(MAIN, (j) => { j._etag = 1; }), /_etag is not a string/],
    ["主 JSON 里有 _type", json(MAIN, (j) => { j._type = "definitions"; }), /has a _type key/],
    ["一个 property 的值不是字典", json(MAIN, (j) => { j.size = [1, 1, 1]; }), /the value of property size is not an object/],
    ["有几何的号却没有几何文件", (() => { const m = boxPack(); m.delete(GEO); return m; })(), /geometry_type has _geometry_version but this folder has no geometry\.safetensors/],
    ["有几何的号却没说是哪种几何类型", json(MAIN, (j) => { delete j.geometry_type.value; }), /geometry_type has _geometry_version but names no geometry type/],
    ["几何本身坏", badGeo(Uint8Array.of(1, 2, 3)), /geometry: /],
    ["几何里的数组是 F32", badGeo(f32()), /geometry: .*F32/],
    ["有一个数组没有声明点到", badGeo(st({ p: T("F64", [1], [1]) })), /geometry: array "p" is not named by any declaration/],
    ["bool 宽 2", badGeo(st({ "pt.b": T("BOOL", [1, 2], [1, 0]) })), /geometry: .*tuple_size 2 is not 1\.\.1 for bool/],
    ["同一种的列不一样长", badGeo(st({ "pt.a": T("F64", [2], [1, 2]), "pt.b": T("F64", [3], [1, 2, 3]) })), /geometry: /],
    ["宽度超过上限", badGeo(st({ "pt.a": T("F64", [1, 65], new Array(65).fill(0)) })), /geometry: /],
    ["文件头的 attributes 不是 JSON", badGeo(st({ "pt.a": T("I32", [1], [0]) }, { attributes: "{" })), /geometry: the header key attributes is not JSON/],
    ["声明点到的列不在", badGeo(st({ "pt.a": T("I32", [1], [0]) }, {}, { "pt.b": "pt" })), /geometry: .*column pt\.b names array/],
    ["行号列不是 I32", badGeo(st({ "pt.a": T("F64", [1], [0]) }, {}, { "pt.a": "pt" })), /geometry: .*not I32/],
    ["of 说的那种这份几何里没有", badGeo(st({ "pt.a": T("I32", [1], [0]) }, {}, { "pt.a": "zz" })), /geometry: .*"zz" is not a domain in this geometry/],
    ["规矩：号指着越界的行", badGeo(st({ "pt.p": T("F64", [2], [0, 1]), "fc.v": T("I32", [1], [5]) }, {}, { "fc.v": "pt" })), /^index: fc\.v row 0: 5 is not a live row of pt$/],
  ];
  for (const [name, files, re, o] of broken) it(`丢掉就能开：${name}`, async () => {
    const d = await inspect(memoryFiles(files), o ?? opts());
    const hit = d.droppable.filter((p) => p.at === DEF && re.test(p.reason));
    assert(hit.length === 1 && d.droppable.length === 1 && d.blocking.length === 0, `落在丢掉就能开的、at = ${DEF}：${JSON.stringify(d)}`);
    eq(d.carried.length, 0, "坏了的不带着");
    await rejects(() => d.open([]), /refused to open/, "没解决 = 打不开");
    const f = d.open([DEF]);
    eq(f.workpiece.reader.has(G), false, "丢了 = 不在内存里"); eq(f.dirty, true, "丢过 = 不干净");
    const s = f.freeze(), out = await s.files(); f.confirm(s);
    eq([...out.keys()].filter((p) => p.startsWith(DEF)).length, 0, "存出来没有它");
  });
  it("说明里和某一列同名、长得像声明的只是说明；那一列照 attributes 里写的读成普通整数列，指着越界的号也开得了", async () => {
    const files = raw(GEO, st({ "pt.p": T("F64", [2], [0, 1]), "fc.v": T("I32", [1], [5]) }, { "fc.v": '{"index_of":"pt"}' }));
    const d = await inspect(memoryFiles(files), opts());
    eq(d.blocking.length + d.droppable.length, 0, JSON.stringify(d));
    const f = d.open(), t = f.workpiece.reader.table(gid(1), "fc")!;
    eq(JSON.stringify(t.columns()), '[{"name":"v","type":"generic_int","default_value":[0]}]');
    eq(f.workpiece.reader.tableNotes(gid(1))!["fc.v"], '{"index_of":"pt"}');
  });
  it("好的包没有问题；读盘本身失败 = inspect rejected", async () => {
    const d = await inspect(memoryFiles(boxPack()), opts());
    eq(d.blocking.length + d.droppable.length + d.carried.length + d.notices.length, 0);
    const broken = { paths: () => ["manifest.json"], read: () => Promise.reject(new Error("disk gone")) };
    await rejects(() => inspect(broken, opts()), /disk gone/, "读不出来");
  });
  it("一个 Door 只能成功打开一次", async () => {
    const d = await inspect(memoryFiles(boxPack()), opts());
    d.open();
    await rejects(() => d.open(), /already opened/, "第二次");
  });
});

describe("第五刀第 11 条：丢（过不了规矩的那几样东西，人选了丢掉）", () => {
  const G = gid(1), DEF = `workpiece/definitions/${G}/`;
  const withBad = () => { const e = boxEntries(); e[`workpiece/definitions/${gid(9)}/properties.json`] = '{ "name": { "value": "bad" } }'; e[`workpiece/definitions/${gid(9)}/geometry.safetensors`] = st({ "pt.p": T("F64", [2], [0, 1]), "fc.v": T("I32", [1], [5]) }, {}, { "fc.v": "pt" }); return pack(e); };
  const BAD = `workpiece/definitions/${gid(9)}/`;
  it("少写一条、多写一条 = 抛，带全部没解决的问题", async () => {
    const d = await inspect(memoryFiles(withBad()), opts());
    eq(d.droppable.map((p) => p.at).join(" | "), BAD);
    const e1 = await rejects(() => d.open([]), /refused to open/, "少写一条") as InstanceType<typeof OpenRefusedError>;
    eq(e1.problems.map((p) => p.at).join(","), BAD);
    const e2 = await rejects(() => d.open([BAD, "workpiece/nope/"]), /in drop but not a droppable problem/, "多写一条") as InstanceType<typeof OpenRefusedError>;
    eq(e2.problems.map((p) => p.at).join(","), "workpiece/nope/");
  });
  it("丢掉的不在内存里、dirty 是 true；存出来没有它；再进门没有问题、打开是干净的", async () => {
    const d = await inspect(memoryFiles(withBad()), opts());
    const f = d.open([BAD]);
    eq(f.workpiece.reader.has(gid(9)), false, "丢掉的那样东西不在");
    eq(f.dirty, true, "丢过 = 不干净");
    eq(f.differences().map((x) => `${x.how} ${x.at}`).join(" | "), `dropped ${BAD}`);
    const s = f.freeze(), next = new Map(await s.files());
    f.confirm(s);
    eq(f.dirty, false, "回话之后干净");
    const again = await openClean(next);
    eq(again.dirty, false);
    const diff = mapDiff(next, boxPack());
    assert(diff === null, `丢完的包就是那个好的盒子：${diff}`);
    void DEF;
  });
});
