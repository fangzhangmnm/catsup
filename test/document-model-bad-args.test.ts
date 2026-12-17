// test/document-model-bad-args.test.ts —— 红线：样子不对的参数直接打元婴（不经 APIRegistry），元婴要么拒、要么说一句、要么照它自己的规矩写对。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀）。user 2026-12-05：「我觉得元婴的正确性是对api系统无知的。api的正确性翻译元婴的panic」。
// 参数的 schema的检查搬到 APIRegistry 之后，元婴的命令的程序不能靠「上面有人先查过」。这里照 API 登记的参数的 schema造一份对的参数，把其中一处换成垃圾
//   （样子确实不对的才算），直接对着文档叫，然后看：抛了 = 文档一格没变；没抛也没说话、文档却变了 = 元婴把样子不对的东西写进去了。
// 写进去了的只许是下面 ALLOWED 那几种——元婴自己的定义本来就收、API 比它严的（元婴的引用 = 值是字符串的 ref，不要求是 GUID 的样子；部件的身份 = 非空的字符串；表的说明可以是空的）。
// 第一次跑查出来、当时补在元婴里的五处：字节不是 0 到 255 的整数（setBlob / setBlobRange）；摆的不是引用、覆盖不是字典、覆盖里夹着数的数组（document.part.add）；
//   摆的不是字符串（document.part.set_asset）；property 的名字不是字符串（document.part.set_property / revertProperty）。
import { handOf } from "./step-hand.ts";
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { DOCUMENT_MODEL_API, compileParams, type ApiCommandSpec, type ApiModule, type Param, type ParameterSchema } from "../src/systems/api/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../src/document-model/document/index.ts";
import { defaultOpening, look, gid, pid } from "./document-walk-kit.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";

/** 元婴自己的定义收、API 比它严的：命令的名字 + API 说哪里不对。 */
const ALLOWED: readonly (readonly [string, RegExp])[] = [
  ["document.asset.set_geometry_metadata", /^value "" is not a non-empty string$/],
  ["document.part.add", /^entry\.(guid|asset) "[^"]*" is not a lowercase 8-4-4-4-12 GUID$/],
  ["document.part.set_asset", /^asset "[^"]*" is not a lowercase 8-4-4-4-12 GUID$/],
];
const show = (v: unknown) => JSON.stringify(v, (_k, x) => (ArrayBuffer.isView(x) ? `<${(x as object).constructor.name} ${Array.from(x as unknown as ArrayLike<number>)}>` : typeof x === "number" && !Number.isFinite(x) ? String(x) : x));

function attack(seed: number, rounds: number) {
  const rnd = seededRandom(seed);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const GARBAGE: unknown[] = [null, 0, -1, 1.5, NaN, Infinity, 2 ** 40, "", "x", "point", true, false, [], [1, "a"], {}, { ref: gid(1) }, { a: { b: [null] } }, [[]], new Float64Array([1.5, NaN]), new Int32Array([-1, 7]), new Uint8Array([1]), new Float32Array([0.5, NaN]), new Uint16Array([1, 65535]), new Int8Array([-1, 2]), new Uint32Array([4294967295, 0]), { texels: new Int32Array([0, 0]) }, gid(1), gid(99), "name", ["name"], [{ by: "guid", is: 3 }]];
  function make(): Document { let n = 0; const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS });
    d.runGesture(defaultOpening());
    d.runGesture([{ name: "document.asset.add_attribute", args: { asset: gid(3), domain: "s", spec: { name: "f", type: "generic_float", tuple_size: 2 } } }, { name: "document.asset.add_elements", args: { asset: gid(3), domain: "s", count: 3 } }, { name: "document.asset.set_blob", args: { asset: gid(7), format: "walk-bytes", bytes: [1, 2, 3, 4] } }, { name: "document.asset.set_geometry_metadata", args: { asset: gid(3), key: "k", value: "v" } }]);
    return d; }
  const WORDS = ["point", "s", "f", "name", "parts", "k", "definitions", "layers", "walk-bytes", "guid", "transform", "hidden", "generic_float", "items"];
  function valid(s: ParameterSchema): unknown {
    switch (s.kind) {
      case "guid": return rnd() < 0.8 ? gid(1 + Math.floor(rnd() * 7)) : gid(40 + Math.floor(rnd() * 5));
      case "string": return rnd() < 0.5 ? pick(WORDS) : pick([pid(1), pid(2), pid(9)]);
      case "number": return Math.floor(rnd() * 4);
      case "boolean": return rnd() < 0.5;
      case "json": return pick([null, 1, "x", { value: 1 }, { value: { ref: gid(2) } }, [1]]);
      case "buffers": { const o: Record<string, unknown> = {}; const n = Math.floor(rnd() * 3); for (let i = 0; i < n; i++) o[pick(WORDS)] = pick([new Float64Array([0.5]), new Float32Array([1]), new Int32Array([0, 1]), new Uint8Array(2), new Uint16Array([7]), new Int16Array([-7]), new Uint32Array([9]), new Int8Array(1), new Uint8ClampedArray(3)]); return o; }
      case "numbers": return Array.from({ length: s.allowEmpty && rnd() < 0.2 ? 0 : 1 + Math.floor(rnd() * 3) }, () => Math.floor(rnd() * 3));
      case "list": return Array.from({ length: s.allowEmpty && rnd() < 0.2 ? 0 : 1 + Math.floor(rnd() * 2) }, () => valid(s.of)).filter((v, i, a) => !s.unique || a.findIndex((x) => JSON.stringify(x) === JSON.stringify(v)) === i);
      case "map": { const o: any = {}; const n = s.allowEmpty && rnd() < 0.2 ? 0 : 1 + Math.floor(rnd() * 2); for (let i = 0; i < n; i++) o[s.keys === "guid" ? gid(1 + Math.floor(rnd() * 7)) : pick(WORDS)] = valid(s.of); return o; }
      case "tuple": return s.of.map(valid);
      case "record": return fields(s.fields);
      case "union": return valid(pick(s.of));
    }
  }
  function fields(ps: { readonly [k: string]: Param }): unknown { const o: Record<string, unknown> = {}; for (const k of Object.keys(ps)) if (!ps[k].optional || rnd() < 0.5) o[k] = valid(ps[k].schema); return o; }
  /** 把一处换成垃圾（走进一层字典 / 清单的概率各一半）。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function spoil(v: any): unknown {
    if (v !== null && typeof v === "object" && !ArrayBuffer.isView(v) && rnd() < 0.6) {
      const ks = Object.keys(v); if (ks.length) { const k = pick(ks), c: any = Array.isArray(v) ? [...v] : { ...v }; c[k] = spoil(v[k]); return c; }
    }
    return pick(GARBAGE);
  }
  const show = (v: unknown) => JSON.stringify(v, (_k, x) => (ArrayBuffer.isView(x) ? `<${x.constructor.name} ${Array.from(x as any)}>` : typeof x === "number" && !Number.isFinite(x) ? String(x) : x));
  
  const bad: string[] = []; let tried = 0, threw = 0, said = 0, wrote = 0;
  const cmds = DOCUMENT_MODEL_API.flatMap((m: ApiModule): readonly ApiCommandSpec[] => m.commands);
  for (let round = 0; round < rounds; round++) for (const c of cmds) {
    const { mismatch } = compileParams(c.params, c.name);
    let args = fields(c.params) as Record<string, unknown>;
    const k = pick(Object.keys(args).length ? Object.keys(args) : ["x"]);
    args = { ...args, [k]: spoil(args[k]) };
    const why = mismatch(args);
    if (why === null || /unknown (arg|key)/.test(why)) continue;   // 样子其实对的、只是多了不认识的键的：不算
    const d = make(), before = look(d); tried++;
    handOf(d).beginGesture("bad-args");
    let thrown = false;
    // @ts-expect-error 故意把垃圾直接交给元婴（这个测试要看的就是元婴自己拒不拒）
    try { handOf(d).appendCommand(c.name, args); } catch { thrown = true; }
    const comments = thrown ? [] : d.lastComments();
    if (d.gestureOpen) { try { handOf(d).commitGesture(); } catch { thrown = true; if (d.gestureOpen) handOf(d).cancelGesture(); } }
    const after = look(d);
    if (thrown) { threw++; if (after !== before) bad.push(`${c.name} threw but the document changed: ${show(args)}`); continue; }
    if (d.checkRules().length) bad.push(`${c.name} left the rules broken: ${show(args)}`);
    if (comments.length) { said++; if (after !== before && comments.some((x) => x.code === "badArgs")) bad.push(`${c.name} said badArgs but the document changed: ${show(args)}`); continue; }
    if (after === before) continue;   // 没拒没说也没变（空的清单这一类）：没有东西写坏
    wrote++;
    if (!ALLOWED.some(([n, re]) => n === c.name && re.test(why))) bad.push(`${c.name} wrote args of the wrong shape (${why}): ${show(args)}`);
  }
  return { bad, tried, threw, said, wrote };
}

describe("红线：样子不对的参数直接打元婴（文件模型 API 的每一条）", () => {
  it("4 组种子 × 40 轮：抛了 = 一格没变；没有一条把样子不对的东西写进去（元婴自己收、API 比它严的那三种除外）；规矩都过", () => {
    let tried = 0, threw = 0, said = 0;
    for (const seed of walkSeeds([7, 11, 23, 101], 1)) {
      const r = attack(seed, 40);
      eq(r.bad.slice(0, 5).join("\n"), "", `种子 ${seed}`);
      tried += r.tried; threw += r.threw; said += r.said;
    }
    covered(tried > 3000 && threw > 1000 && said > 100, `真打过：${tried} 次，抛 ${threw}，说了一句 ${said}`);
  });
});
