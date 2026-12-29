// test/deployment-guard.test.ts —— 部署方式只认一次；开关表逐格；浏览器里存的东西全带自家前缀。红线一类的守卫（存到别人的名字底下 = 撞别的程序的数据）。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 136 件）。家族规则书 = 家族根 ai-docs/20261103-three-shapes-rulebook.md 第 4 节第 2、3、4、13 项；样板 = 画画仓 test/deployment-guard.test.mjs。
// 查的范围 = 产品的总接线 src/app/boot.ts 牵着的全部源文件（顺着 import 找），不查老程序的文件。
import { describe, it, eq, assert } from "./runner.mjs";
import { policy } from "../src/deployment-policy.ts";
import { detectDeployment, deploymentMeta, deployment, embedded } from "../src/deployment.ts";
import { SITE_URL, ISSUES_URL, CRASH_DB_NAME } from "../src/config.ts";
import { hintLines } from "../src/app/site-hint.ts";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; existsSync(p: string): boolean };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string };

/** 剥注释（块注释；行注释只剥 // 前面是行首或者空白的，网址里的 // 不剥）。 */
const code = (p: string): string => fs.readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "")).join("\n");
/** 总接线牵着的全部源文件（three 那一份 vendor 不算）。 */
function reachable(entry: string): string[] {
  const seen = new Set<string>(), todo = [entry];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const m of fs.readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
      const t = path.normalize(path.join(path.dirname(f), m[1]!)).replace(/\\/g, "/");
      if (!t.includes("vendor/") && /\.(ts|js|mjs)$/.test(t) && fs.existsSync(t)) todo.push(t);
    }
  }
  return [...seen].sort();
}
const SRC = reachable("src/app/boot.ts");
const PREFIX = "catsup-7c1f0d2e9a4b6c58";

describe("部署方式只认一次", () => {
  it("查的范围是真的：总接线牵着部署方式的叶子文件、开关表、开局的话、本机键值、崩溃影子的库", () => {
    for (const f of ["src/deployment.ts", "src/deployment-policy.ts", "src/app/site-hint.ts", "src/app/device-kv.ts", "src/app/crash-store.ts", "src/app/document-page.ts"]) assert(SRC.includes(f), `${f} 不在总接线牵着的文件里`);
    assert(SRC.length > 100, `只找到 ${SRC.length} 个文件`);
  });
  it("除了 src/deployment.ts，别处不读 location.protocol、window.top、self === top、烤进来的部署标记", () => {
    const FORBIDDEN: [RegExp, string][] = [
      [/\blocation\.protocol\b/, "location.protocol"],
      [/\b(window|self|globalThis)\.top\b/, "window.top"],
      [/\bself\s*[!=]==?\s*(window\.)?top\b|\btop\s*[!=]==?\s*(window\.)?self\b/, "self === top"],
      [/name=\\?["']?deployment\b/, "部署标记"],
    ];
    const bad: string[] = [];
    for (const p of SRC) { if (p === "src/deployment.ts") continue; const c = code(p); for (const [re, what] of FORBIDDEN) if (re.test(c)) bad.push(`${p}：${what}`); }
    eq(bad.join("\n"), "", "部署方式在叶子文件以外被认了（改成问 deployment()、embedded()、开关表）");
  });
  it("认法：file: → 备用版（优先于标记）；标记 itch → itch；否则官网", () => {
    eq(detectDeployment("file:", null), "local"); eq(detectDeployment("file:", "itch"), "local");
    eq(detectDeployment("https:", "itch"), "itch"); eq(detectDeployment("https:", "local"), "local");
    eq(detectDeployment("https:", null), "site"); eq(detectDeployment("https:", "别的"), "site"); eq(detectDeployment(undefined, undefined), "site");
    eq(deployment(), "site"); eq(embedded(), false);   // node 里：没有 location、没有 window
  });
  it("打包脚本烤的标记 = 叶子文件认的那一串", () => {
    const packer = fs.readFileSync("scripts/pack-site.mjs", "utf8");
    assert(packer.includes('<meta name="deployment" content="${kind}" />'), "scripts/pack-site.mjs 烤的标记变了样");
    eq(deploymentMeta("itch"), '<meta name="deployment" content="itch" />'); eq(deploymentMeta("local"), '<meta name="deployment" content="local" />');
  });
});

describe("开关表", () => {
  // 家族规则书第 2 节里现在的程序用得上的两行
  const TABLE = { site: { siteHint: false, untestedWhenStorageFails: false, cloud: true, folderGallery: true, serviceWorker: true }, itch: { siteHint: true, untestedWhenStorageFails: false, cloud: false, folderGallery: false, serviceWorker: false }, local: { siteHint: true, untestedWhenStorageFails: true, cloud: false, folderGallery: true, serviceWorker: false } } as const;
  it("逐格；表是冻住的", () => {
    for (const d of ["site", "itch", "local"] as const) {
      eq(JSON.stringify(policy(d)), JSON.stringify(TABLE[d]), d);
      assert(Object.isFrozen(policy(d)), `${d} 没冻住`);
    }
  });
  it("每个开关在开关表以外至少被一个源文件读到（没有没人读的开关）", () => {
    for (const k of Object.keys(TABLE.site)) {
      const re = new RegExp(`\\.${k}\\b`);
      assert(SRC.some((p) => p !== "src/deployment-policy.ts" && re.test(code(p))), `开关 ${k} 没有人读`);
    }
  });
  it("开局的话：官网不说；itch、备用版说官网在哪；存不住的时候多一句，备用版再多「没测过」", () => {
    eq(hintLines("site", true).length, 0);
    for (const d of ["itch", "local"] as const) { const l = hintLines(d, true); eq(l.length, 1); assert(l[0]!.text.includes(new URL(SITE_URL).host), d); eq(l[0]!.go.url, SITE_URL); }
    const off = hintLines("site", false); eq(off.length, 1); eq(off[0]!.go.url, ISSUES_URL); assert(!off[0]!.text.includes("没测过"), "官网不说没测过");
    assert(hintLines("local", false)[1]!.text.includes("没测过"), "备用版存不住时说没测过");
  });
  it("官网网址、报告问题的网址只在 src/config.ts 一处", () => {
    // 画画内核的拷贝（src/paint/kernel/）不查：它在 ora 的 stack.xml 里写的 xmlns 是 XML 的命名空间的名字（一个标识，不是给人点的网址），而且这份拷贝只在画画仓改（绘制工单第 4 刀起新程序的包里带着内核，2026-12-09）。
    const bad = SRC.filter((p) => p !== "src/config.ts" && !p.startsWith("src/paint/kernel/") && (code(p).includes(new URL(SITE_URL).host) || code(p).includes("github.com/fangzhangmnm")));
    eq(bad.join("\n"), "", "网址写在了 src/config.ts 以外");
  });
});

describe("浏览器里存的东西全带自家前缀", () => {
  // 哪个文件可以碰哪一种浏览器存储。新开一种存储 = 先申请（家族规则书第 5 节），批了再进这张表。
  const ALLOWED: Record<string, readonly string[]> = {
    "localStorage": ["src/app/device-kv.ts"],
    "indexedDB": ["src/app/crash-store.ts", "src/app/reset-to-factory.ts"],   // 还原出厂只删自家前缀的四个库（家族根 CLAUDE.md 第 2½ 条；2026-12-09）
    "locks.request": ["src/app/document-page.ts"],
  };
  const NEVER: [RegExp, string][] = [[/\bsessionStorage\b/, "sessionStorage"], [/\bcaches\s*\.\s*(open|delete|keys|match|has)\b/, "Cache Storage"], [/\bnew\s+BroadcastChannel\b/, "BroadcastChannel"],
    [/\bserviceWorker\s*\.\s*register\b/, "service worker"], [/\bdocument\.cookie\b/, "cookie"], [/\bgetDirectory\s*\(/, "OPFS"]];
  const SHELL = "src/app/pwa-shell.ts";
  it("离线壳只在开关表说注册的部署方式下注册；清缓存只删自家前缀的", () => {
    const c = code(SHELL);
    assert(/if \(currentPolicy\(\)\.serviceWorker && "serviceWorker" in navigator/.test(c) && (c.match(/serviceWorker\s*\.\s*register\b/g) ?? []).length === 1, "注册 service worker 的那一处没有先问开关表");
    assert(/if \(k\.startsWith\(SHELL_CACHE_PREFIX\)\) await caches\.delete\(k\)/.test(c) && (c.match(/caches\s*\.\s*delete\b/g) ?? []).length === 1 && /const SHELL_CACHE_PREFIX = "catsup-"/.test(c), "清缓存没有先照自家前缀筛");
    assert(!/getRegistrations\s*\(/.test(c), "不许注销别的 app 的 service worker");
  });
  it("只有名单上的文件碰浏览器存储；别的存储一种都不用", () => {
    const bad: string[] = [];
    for (const p of SRC) {
      const c = code(p);
      for (const [word, files] of Object.entries(ALLOWED)) if (new RegExp(`\\b${word.replace(".", "\\s*\\.\\s*")}\\b`).test(c) && !files.includes(p)) bad.push(`${p}：${word}`);
      for (const [re, what] of NEVER) {
        if (!re.test(c)) continue;
        if (what === "Cache Storage" && (p === "src/app/reset-to-factory.ts" || p === SHELL) && !/caches\s*\.\s*(open|match|has)\b/.test(c)) continue;   // 还原出厂、强制更新只列、只删 catsup- 前缀的缓存（第 2½ 条）
        if (what === "service worker" && p === SHELL) continue;   // 离线壳：只有 PWA 容器的接线注册，注册不注册问开关表的 serviceWorker（user 2026-12-10 批）
        bad.push(`${p}：${what}`);
      }
    }
    eq(bad.join("\n"), "");
  });
  it("名字都从自家前缀起头：本机键值的键、崩溃影子的库、行李牌的锁", () => {
    assert(new RegExp(`const PREFIX = "${PREFIX}:"`).test(code("src/app/device-kv.ts")), "本机键值的前缀");
    assert(/ls\.(getItem|setItem|removeItem)\((?!k\)|k,|PREFIX \+)/.test(code("src/app/device-kv.ts").replace(/migrateLegacyUiPrefs[\s\S]*?\n}\n/, "")) === false, "本机键值里有不带前缀的键");
    assert(CRASH_DB_NAME.startsWith(`${PREFIX}.`), "崩溃影子的库名");
    assert(/indexedDB\.open\(CRASH_DB_NAME\b/.test(code("src/app/crash-store.ts")) && (code("src/app/crash-store.ts").match(/indexedDB\./g) ?? []).length === 1, "崩溃影子的库只开 CRASH_DB_NAME 这一个");
    const page = code("src/app/document-page.ts");
    assert(/lockName = \(tag: string\): string => `\$\{CRASH_DB_NAME\}:\$\{tag\}`/.test(page) && /locks\.request\(lockName\(/.test(page) && (page.match(/locks\.request\(/g) ?? []).length === 1, "行李牌的锁名");
  });
});

// 首发工单第 2 刀（2026-12-28 Claude Code）。部署清单漏过两次文件：2026-09-20 漏 vendor/，2026-12-28 查出漏 boot-guard.js；itch 包漏过 7-Zip。
describe("部署和打包的清单没有漏文件", () => {
  const html = fs.readFileSync("index.html", "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const inHtml = [...html.matchAll(/\b(?:src|href)="\.\/([^"?#]+)/g)].map((m) => m[1]!);
  const precache = [.../const STATIC_PRECACHE = \[([\s\S]*?)\n\];/.exec(fs.readFileSync("service-worker.js", "utf8"))![1]!.matchAll(/^\s*"\.\/([^"]+)"/gm)].map((m) => m[1]!);
  const icons = (JSON.parse(fs.readFileSync("manifest.webmanifest", "utf8")) as { icons: { src: string }[] }).icons.map((i) => i.src.replace(/^\.\//, ""));
  /** 程序运行时才读的旁边的文件（写在源码里的路径）。 */
  const atRuntime = SRC.flatMap((p) => [...code(p).replace(/^\s*import\b.*$/gm, "").matchAll(/["'`](?:\.\/)?((?:vendor|assets)\/[^"'`]+)["'`]/g)].map((m) => m[1]!));

  it("官网：index.html 引用的、离线壳预缓存的、图标、运行时才读的，deploy.yml 的清单都盖住，仓里都有", () => {
    const yml = fs.readFileSync(".github/workflows/deploy.yml", "utf8");
    const files = /for f in ([\s\S]*?); do/.exec(yml)![1]!.split(/[\s\\]+/).filter(Boolean), dirs = /for d in ([^;]+); do/.exec(yml)![1]!.trim().split(/\s+/);
    assert(inHtml.length >= 8 && precache.length >= 8 && atRuntime.length >= 3 && files.length >= 7, "清单没读出来（写法变了，守卫要跟着改）");
    const bad = [...new Set([...inHtml, ...precache, ...icons, ...atRuntime])].filter((f) => !files.includes(f) && !dirs.includes(f.split("/")[0]!));
    eq(bad.join("\n"), "", "deploy.yml 的 compose 漏了这些文件，官网上会 404");
    eq([...inHtml, ...precache, ...icons, ...atRuntime, ...files].filter((f) => !fs.existsSync(f)).join("\n"), "", "清单里写着、仓里没有");
  });
  it("itch 版、备用版：运行时才读的文件都在包里（网盘登录的脚本除外：这两种没有网盘）", async () => {
    const { siteFiles } = (await import("../scripts/pack-site.mjs" as string)) as { siteFiles(html: string): string[] };
    const packed = siteFiles(fs.readFileSync("index.html", "utf8"));
    for (const f of ["vendor/7z-wasm/7zz.umd.js", "vendor/7z-wasm/7zz.wasm"]) assert(atRuntime.includes(f), `源码里没找到 ${f}`);
    eq([...inHtml, ...atRuntime].filter((f) => !packed.includes(f) && f !== "vendor/msal/msal-browser.min.js").join("\n"), "", "scripts/pack-site.mjs 的 RUNTIME_FILES 漏了");
  });
  it("源码里钉的 7-Zip 的哈希 = vendor 里的那个文件", async () => {
    const { readFileSync } = (await import("node:fs" as string)) as { readFileSync(p: string): Uint8Array };
    const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", readFileSync("vendor/7z-wasm/7zz.wasm") as unknown as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");
    assert(code("src/crypto/sevenzip.ts").includes(`"${sum}"`), `现在的文件是 ${sum}`);
  });
});
