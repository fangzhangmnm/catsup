// test/edit-lock.test.ts —— 修改锁（无地的一半，上岸表第 134 件）：「这一份锁着吗」的那一处，和两条守卫（解锁只有一个入口；锁不管内存）。
//   从文档的生命周期走的（打开默认锁着、接着改、锁上、锁着不存）在 test/document-lifecycle.test.ts。
// created 2026-12-02 by Claude Fable 5.2。
import { describe, it, eq, assert } from "./runner.mjs";
import { createEditLock } from "../src/systems/document-lifecycle/edit-lock.ts";
import type { Home } from "../src/systems/document-lifecycle/home.ts";

describe("修改锁：这一份锁着吗", () => {
  it("还没有家 = 不管；硬盘上的文件 = 默认锁着，解锁跟着这一次打开的这个句柄，换了句柄又是锁着", () => {
    const a = { name: "a.catsup" } as never, b = { name: "a.catsup" } as never;   // 同名的两个句柄 = 两次打开
    let home: Home = { kind: "none" };
    const lock = createEditLock({ home: () => home });
    eq(lock.state(), "none"); eq(lock.unlock(), false, "还没有家：没有可解的");
    home = { kind: "file", handle: a, mtime: 1 };
    eq(lock.state(), "locked");
    eq(lock.unlock(), true); eq(lock.state(), "unlocked"); eq(lock.unlock(), false, "已经解着");
    home = { kind: "file", handle: a, mtime: 2 };   // 存回去之后家换了一个对象、句柄还是那一个
    eq(lock.state(), "unlocked");
    home = { kind: "file", handle: b, mtime: 1 };
    eq(lock.state(), "locked", "同名的另一次打开不算解着");
    lock.keepUnlocked(b); eq(lock.state(), "unlocked", "新文档存成的文件生来解着");
    lock.lock(); eq(lock.state(), "locked");
    lock.unlock(); lock.reset(); eq(lock.state(), "locked", "换了一份 = 上一份的解锁到此为止");
  });
});

const { readFileSync, readdirSync, statSync } = await import("node:fs" as string) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const join = (a: string, b: string): string => `${a}/${b}`;
describe("修改锁：守卫", () => {
  /** 新程序的源文件（老程序的目录不进编译，不看）。 */
  const OLD = new Set(["editor", "kernel", "mesh", "scene", "format", "paint", "player"]);
  const files = (dir: string, out: string[] = []): string[] => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) { if (!(dir === "src" && OLD.has(n))) files(p, out); }
      else if (n.endsWith(".ts") && n !== "main.ts" && n !== "session.ts") out.push(p);
    }
    return out;
  };
  const all = files("src").map((p) => ({ p: p.replace(/\\/g, "/"), text: readFileSync(p, "utf8") }));
  const whoHas = (re: RegExp): string[] => all.filter((f) => re.test(f.text.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""))).map((f) => f.p).sort();

  it("解锁只有一个入口：修改锁的 unlock 只有文档的生命周期叫，生命周期的 unlock 只挂在 API 的 doc.unlock 这一条上", () => {
    eq(whoHas(/\block\.unlock\(/).join(), "src/systems/document-lifecycle/document-lifecycle.ts");
    const life = readFileSync("src/systems/document-lifecycle/document-lifecycle.ts", "utf8");
    eq((life.match(/self\.unlock\(\)/g) ?? []).length, 0, "生命周期自己不叫 self.unlock()");
    // 上岸表第 168 件：doc.* 进了 API（src/systems/document-lifecycle/api.ts 的 doc 模块），叫生命周期的 unlock 的只有 doc.unlock 那一条
    eq(whoHas(/\b(?:lifecycle|life|l)\.unlock\(/).join(), "src/systems/document-lifecycle/api.ts", "别处没有直接叫生命周期的 unlock 的");
    const api = readFileSync("src/systems/document-lifecycle/api.ts", "utf8");
    eq((api.match(/\bl\.unlock\(\)/g) ?? []).length, 1); assert(/name: "doc\.unlock"[^\n]*l\.unlock\(\)/.test(api), "那一条是 doc.unlock");
  });
  it("锁只管文件，不管内存：新程序里没有一处为它装元婴写入的门", () => {
    eq(whoHas(/\.setWriteLock\(/).filter((p) => !p.startsWith("src/document-model/")).join(), "");
  });
});
