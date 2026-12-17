// test/painting-token-guard.test.ts —— 画的底座里，画画的写令牌不活过开它的那个函数；撤销的账只有内核的子步那一份。created 2026-12-16 by Claude Opus 5.5（绘制返工工单第 8 刀；user 12-16：「12最好能上守卫」）
// 为什么：令牌留着 = 三维拿着画画的令牌跨命令，绕过画画自己的系统；账再记一份 = 两份会对不上（工单第二十一节 21.1 第 1、2、5 条）。
// 扫 src/paint-blob/ 的源码（剥掉注释）。跑起来的那一半在 undo.test.ts「令牌不活过一次改法」。
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(u: URL): string[]; readFileSync(u: URL, enc: string): string };
const DIR = new URL("../src/paint-blob/", import.meta.url);
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".ts")).map((f) => ({ f, src: strip(fs.readFileSync(new URL(f, DIR), "utf8")) }));
const all = (re: RegExp): string[] => files.flatMap(({ f, src }) => [...src.matchAll(re)].map((m) => `${f}: ${m[0].trim()}`));

describe("画的底座：写令牌不留着，撤销的账不另记", () => {
  it("画的底座不开令牌、不认识令牌：改法都经 _ask 叫装配根，令牌由它开、由它关（第 30 刀，2026-12-17；之前许开一处）", () => {
    eq(all(/\bWriteToken\b|\.begin\(/g).join("\n"), "");
  });
  it("画画的真相、视图、历史、图层操作不自己建：都从装配根拿，装配根只在三处建（第 19 刀，2026-12-17；从字节开 = 第 24 刀，照拿着的图块建 = 第 25 刀）", () => {
    eq(all(/\bnew (?:PaintingWorkpiece|PaintingView|History|LayersFace)\b/g).join("\n"), "");
    eq(all(/\bWeebPaintBackend\.(?!encodeFrozen\b|mergedImageOf\b)\w+\(/g).join("\n"), "painting.ts: WeebPaintBackend.fromData(\npainting.ts: WeebPaintBackend.fromFrozen(\npainting.ts: WeebPaintBackend.open(");   // 新的空画一处、照拿着的图块建一处、从字节开一处
  });
  it("画的底座不建画画的画板、不装档口：合成、落层叫装配根的方法，一张画在显卡上只有一套图块（第 21 刀，2026-12-17）", () => {
    eq(all(/\b(?:GLBoard|GlRoom|RenderTree|RasterService|StrokeSession)\b/g).join("\n"), "");
  });
  it("没有一处直接写画画的图层树、图块、背景：改法叫装配根的方法，或者叫插件、递装配根（第 18 刀起只许减，第 16 刀减到零，2026-12-17）", () => {
    const WRITES = /\b(?:addLayer|addLayerTop|addGroup|duplicateNode|removeLayer|removeUnreadable|removeGroupAndFillEmpty|moveLayer|moveIntoGroup|moveOutOfGroup|explodeGroupInPlace|collapseGroupToLeaf|explodeLeaf|mergeDown|setLayerProp|setTreeProp|setActive|loadRoot|replaceLayer|clearLayer|resizeAllLeaves|setColor|setVisible|applyRegionDiff|putTile|putRegion)\(/g;
    eq(all(WRITES).join("\n"), "");
  });
  it("存和开叫装配根的 open、frozen、encodeFrozen：画的底座不碰 ORA 的编解码、不自己从真相拷数据（第 24 刀，2026-12-17）", () => {
    eq(all(/\b(?:encodeDocToOra|decodeOraToPainting|paintingDataToEncodeDoc|exportData|exportShared)\b/g).join("\n"), "");
  });
  it("不直接碰 HostedSteps 的账（封、翻、丢都经内核的子步）", () => {
    eq(all(/\bnew HostedSteps\b|\.steps\.(?:flip|drop|push|joinTail|directionOf)\(/g).join("\n"), "");
  });
});
