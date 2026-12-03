// test/edit-lock.test.ts —— 修改锁（无地的一半，上岸表第 134 件）：「这一份锁着吗」的那一处，和两条守卫。
//   从文档的生命周期走的（打开默认锁着、接着改、锁上、锁着不存）在 test/document-lifecycle.test.ts。
// created 2026-12-02 by Claude Fable 5.2。
import { describe, it, eq, assert } from "./runner.mjs";
import { createEditLock } from "../src/app/edit-lock.ts";
import type { Home } from "../src/app/home.ts";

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

  it("解锁只有一个入口：修改锁的 unlock 只有文档的生命周期叫，生命周期的 unlock 只挂在 doc.unlock 这个动作上", () => {
    eq(whoHas(/\block\.unlock\(/).join(), "src/app/document-lifecycle.ts");
    const life = readFileSync("src/app/document-lifecycle.ts", "utf8");
    eq((life.match(/self\.unlock\(\)/g) ?? []).length, 1, "生命周期里只有 act 的那一支叫 self.unlock()");
    assert(/id === "doc\.unlock"\) self\.unlock\(\)/.test(life), "那一支是 doc.unlock");
    eq(whoHas(/lifecycle\.unlock\(|life\.unlock\(/).join(), "", "别处没有直接叫生命周期的 unlock 的");
  });
  it("装元婴写入的门只有总接线一处；放行的表只有总接线读", () => {
    eq(whoHas(/\.setWriteLock\(/).filter((p) => !p.startsWith("src/document-model/")).join(), "src/app/boot.ts");
    eq(whoHas(/\bLOOK_PLACES\b/).join(), "src/app/boot.ts,src/app/edit-lock-table.ts");
  });
});
