// scripts/names-out-the-door.mts —— 出过门的名字的登记：往里追加（升补丁号时 bump.sh 叫）、出「整理那一页」。
// created 2026-12-04 by Claude Fable 5.2（文件协议收尾工单第 3 刀）。规矩和登记的样子 = src/backward-compatibility/out-the-door.ts。
//
//   node scripts/names-out-the-door.mts              对着登记查一遍；都过了，把现在声明的名字追加进登记，说加了什么。有不过的 = 不写、退出码 1。
//   node scripts/names-out-the-door.mts --report [git 的一个版本，默认 HEAD]
//                                                    整理那一页：从那个版本的登记到现在，新加的名字和客户；每个客户现在有多少字段、多少租客。
//
// 这个脚本是「产品的客户的树长什么样」在 node 里的那一份（总接线 src/app/boot.ts 碰 DOM，node 里装不起来）：
//   容器 → 三维内核（照产品的登记单建一份空文档，拿它的定义表）、工作台（WORKBENCH_KEYS）、注册的目录（参考窗）。
// 总接线里登记单、注册的目录变了，下面 PRODUCT 那两行要跟着改；productNames() 开头对着 boot.ts 的原文查，对不上 = 抛。
// 跟着 major 走的声明现在一种：每种几何类型的真相列（哪张表、哪一列、种类、宽、指着哪张表；写了恢复的口的 = 可以没有）。
import { DirectoryClient } from "../src/catsup-file/index.ts";
import { containerOf } from "../src/catsup-file/read.ts";
import { declaredNames, frozenProblems, namesUsedAgain, namesWithoutDestination, recordNames, NAME_CHANGES, type DeclaredNames, type FrozenDeclaration, type NamesOutTheDoor } from "../src/backward-compatibility/index.ts";
import { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, createDocument } from "../src/document-model/document/index.ts";
import { isGuid } from "../src/document-model/asset-workpiece/index.ts";
import { standardGeometryTypes } from "../src/document-model/geometry-type/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { EDITOR_SCENE_REGISTRATION } from "../lib/editor-scene/index.ts";
import { MESH_DISPLAY_REGISTRATION } from "../src/derived-data/display-geometry/from-mesh.ts";
import { MODIFIERS_REGISTRATION } from "../src/systems/modifiers/index.ts";
import { PAINT_REGISTRATION } from "../src/systems/paint/index.ts";
import { AUTO_UV_REGISTRATION } from "../src/systems/auto-uv/index.ts";
import { WORKBENCH_KEYS } from "../src/user-space/workbench/keys.ts";
import { WORKBENCH_PLACE, workbenchClient } from "../src/user-space/workbench/files.ts";

export const REGISTRY = "src/backward-compatibility/names-out-the-door.json";

const node = {
  fs: (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; writeFileSync(p: string, s: string): void; existsSync(p: string): boolean },
  cp: (await import("node:child_process" as string)) as { execFileSync(cmd: string, args: string[], o: { encoding: "utf8" }): string },
};

// 总接线里的那两行（原文），和这里照着装的那一份
const PRODUCT = {
  registrations: "registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registrationWith(modifierClipPlanes), EDITOR_SCENE_REGISTRATION, MESH_DISPLAY_REGISTRATION, MODIFIERS_REGISTRATION, PAINT_REGISTRATION, AUTO_UV_REGISTRATION, PAINTING_REGISTRATION]",   // PAINTING_REGISTRATION（绘制工单第 11 刀）只交「格式名 → 这种内容怎么新建」，没有出过门的名字，下面那一份里不用带
  directories: "directories: [referenceDirectory]",
};
const registrations = [...STANDARD_REGISTRATIONS, FREEFORM.registration, EDITOR_SCENE_REGISTRATION, MESH_DISPLAY_REGISTRATION, MODIFIERS_REGISTRATION, PAINT_REGISTRATION, AUTO_UV_REGISTRATION];

/** 产品现在声明的名字、跟着 major 走的声明。 */
export function productNames(): { readonly declared: DeclaredNames; readonly frozen: readonly FrozenDeclaration[] } {
  const boot = node.fs.readFileSync("src/app/boot.ts", "utf8"), host = node.fs.readFileSync("src/app/reference-window-host.ts", "utf8");
  for (const line of Object.values(PRODUCT)) if (!boot.includes(line)) throw new Error(`names-out-the-door: src/app/boot.ts no longer says "${line}" — the client tree here (scripts/names-out-the-door.mts) has to follow it`);
  const reference = /REFERENCE_CLIENT = Object\.freeze\(\{ who: "([^"]+)" \}\)/.exec(host)?.[1];
  if (reference === undefined) throw new Error("names-out-the-door: cannot find the name of the reference window client in src/app/reference-window-host.ts");

  let n = 0;
  const definitions = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => "now" }, registrations, unstamped: STANDARD_UNSTAMPED }).definitions;
  const container = containerOf({ isGuid, properties: definitions.properties, geometryTypes: definitions.geometryTypes, tenants: [
    { place: WORKBENCH_PLACE, client: workbenchClient(WORKBENCH_KEYS) },
    { place: "registered/", client: new DirectoryClient(reference) },   // 占哪里不进登记，写一个合法的目录就行
  ] });

  const types = standardGeometryTypes(), frozen: FrozenDeclaration[] = [];
  const registered = types.names().sort().join(", "), defined = Object.keys(definitions.geometryTypes).sort().join(", ");
  if (registered !== defined) throw new Error(`names-out-the-door: the document knows the geometry types ${defined}, the standard register has ${registered} — the truth columns of the others are not looked at here`);
  for (const name of types.names()) {
    const entry = types.get(name)!;
    frozen.push({ key: `truth columns of geometry type ${name}`, major: entry.version.major, items: entry.truthColumns.map((c) => ({ text: `${c.domain}.${c.column}: ${c.type} x${c.tuple_size}${c.of !== undefined ? ` -> ${c.of}` : ""}`, optional: c.restore !== undefined })) });
  }
  return { declared: declaredNames(container), frozen };
}

const EMPTY: NamesOutTheDoor = { clients: {}, by_major: {} };
const parse = (text: string): NamesOutTheDoor => { const j = JSON.parse(text) as Partial<NamesOutTheDoor>; return { clients: j.clients ?? {}, by_major: j.by_major ?? {} }; };
/** 仓里的那一份登记。 */
export function recordedNames(): NamesOutTheDoor { return node.fs.existsSync(REGISTRY) ? parse(node.fs.readFileSync(REGISTRY, "utf8")) : EMPTY; }

/** 登记写成文件的样子：一个客户两行，名字的单子不折行。 */
function page(r: NamesOutTheDoor): string {
  const list = (xs: readonly string[]) => `[${xs.map((x) => JSON.stringify(x)).join(", ")}]`;
  const clients = Object.entries(r.clients).map(([who, c]) => `    ${JSON.stringify(who)}: {\n      "fields": ${list(c.fields)},\n      "tenants": ${list(c.tenants)}\n    }`);
  const byMajor = Object.entries(r.by_major).map(([key, majors]) => `    ${JSON.stringify(key)}: {\n${Object.entries(majors).map(([m, items]) => `      ${JSON.stringify(m)}: ${list(items)}`).join(",\n")}\n    }`);
  return `{\n  "comment": "Generated by scripts/names-out-the-door.mts (bump.sh runs it). Append-only: names that have gone out the door in files. Do not edit by hand; see src/backward-compatibility/out-the-door.ts.",\n  "clients": {\n${clients.join(",\n")}\n  },\n  "by_major": {\n${byMajor.join(",\n")}\n  }\n}\n`;
}

/** 对着登记查：不过的每一处一句。空 = 都过。 */
export function problems(recorded: NamesOutTheDoor = recordedNames(), now = productNames()): string[] {
  return [...namesWithoutDestination(recorded, now.declared, NAME_CHANGES), ...namesUsedAgain(now.declared, NAME_CHANGES), ...frozenProblems(recorded, now.frozen)];
}

const proc = (globalThis as { process?: { argv: string[]; exitCode?: number } }).process;
if (proc?.argv[1]) {
  const { pathToFileURL } = (await import("node:url" as string)) as { pathToFileURL(p: string): URL };
  if (import.meta.url === pathToFileURL(proc.argv[1]).href) {
    const now = productNames(), at = proc.argv.indexOf("--report");
    if (at >= 0) {
      const ref = proc.argv[at + 1] ?? "HEAD";
      let then = EMPTY;
      try { then = parse(node.cp.execFileSync("git", ["show", `${ref}:${REGISTRY}`], { encoding: "utf8" })); } catch { /* 那个版本还没有登记：从空的算 */ }
      const { added } = recordNames(then, { ...recordedNames().clients, ...now.declared }, now.frozen);
      console.log(`[names-out-the-door] since ${ref}: ${added.length} new`);
      for (const a of added) console.log(`  + ${a}`);
      console.log("[names-out-the-door] declared now:");
      for (const [who, c] of Object.entries(now.declared)) console.log(`  ${who}: ${c.fields.length} fields, ${c.tenants.length} tenants`);
    } else {
      const recorded = recordedNames(), bad = problems(recorded, now);
      if (bad.length) {
        console.error(`[names-out-the-door] ${bad.length} problem(s); nothing recorded. A name that went out the door needs a row in src/backward-compatibility/name-changes.ts (renamed / moved / retired):`);
        for (const b of bad) console.error(`  ${b}`);
        proc.exitCode = 1;
      } else {
        const { next, added } = recordNames(recorded, now.declared, now.frozen);
        if (added.length || !node.fs.existsSync(REGISTRY)) node.fs.writeFileSync(REGISTRY, page(next));
        console.log(`[names-out-the-door] ${REGISTRY}: ${added.length} new`);
        for (const a of added) console.log(`  + ${a}`);
      }
    }
  }
}
