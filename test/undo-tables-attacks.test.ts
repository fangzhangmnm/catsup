// 数据层 lib/undo-tables 的表、令牌、撤销栈：攻击清单（第 2 集刀 1、刀 2；施工单 ai-docs/20261117-episode2-base-workorder.md 第八节、附、附二）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 清单是数据（test/undo-tables/attacks.ts），跑法一份（test/undo-tables/attack-runner.ts）：每一步之后自检、走完全部撤销再全部重做逐格比。
// 随机的那一段不在这里：node test/undo-tables-random.ts（单独一段，不算标准测试）。
import { describe, it, eq, assert } from "./runner.mjs";
import { ATTACKS, KNIFE1_IDS, KNIFE2_IDS, SEGB_IDS } from "./undo-tables/attacks.ts";
import { runAttack } from "./undo-tables/attack-runner.ts";

describe("lib/undo-tables · 表、令牌、撤销栈 · 攻击清单", () => {
  it("刀 1 点到的编号都有（1–16、33、36、38、40、41、44；修三处加的 49–52）", () => {
    const have = new Set(ATTACKS.map((a) => a.id));
    eq(KNIFE1_IDS.filter((id) => !have.has(id)).join(","), "");
  });
  it("刀 2 点到的编号都有（17–23、35、39、45、46；红四落成数据的 53、54）", () => {
    const have = new Set(ATTACKS.map((a) => a.id));
    eq(KNIFE2_IDS.filter((id) => !have.has(id)).join(","), "");
  });
  it("第二段乙点到的编号都有（95 修改锁）", () => {
    const have = new Set(ATTACKS.map((a) => a.id));
    eq(SEGB_IDS.filter((id) => !have.has(id)).join(","), "");
  });
  for (const c of ATTACKS) {
    it(`#${c.id} ${c.name}（${c.checks}）`, () => {
      const r = runAttack(c);
      assert(r.ok, r.failures.join("\n"));
    });
  }
});
