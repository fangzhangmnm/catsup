// 网页标题 = 只是「CatsUp」：index.html 写死，运行时谁都不改 document.title。
// 文档名进标题 = 浏览器历史按文档名记那个地址（user 2026-10-14「就放一个自己的名字，不解释，google也这么干的」，全家族同一标准）。
// created 2026-10-14 by Claude Opus 5.5
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(u: URL, enc: "utf8"): string; readdirSync(u: URL, o: { recursive: true }): string[] };
const at = (f: string) => new URL(`../${f}`, import.meta.url);
const read = (f: string) => fs.readFileSync(at(f), "utf8");

describe("网页标题", () => {
  it("index.html 的 <title> 只是 CatsUp", () => {
    const t = read("index.html").match(/<title>([^<]*)<\/title>/)?.[1];
    assert(t === "CatsUp", `<title> 是「${t}」`);
  });
  it("src 里没有人改 document.title", () => {
    const hits = fs.readdirSync(at("src"), { recursive: true }).filter((f) => /\.(ts|mjs|js)$/.test(f) && !f.includes("vendor") && /document\.title\s*=/.test(read(`src/${f}`)));
    assert(hits.length === 0, `这些文件在改 document.title：${hits}`);
  });
});

// GPT-6（小版本、变体未知）· Codex · 2026-12-29。宣发账 P-7。
describe("网页分享卡", () => {
  const html = read("index.html");
  const meta = (key: string) => {
    const tags = [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g)].filter(m => m[1] === key);
    assert(tags.length === 1, key + " 必须有且仅有一项");
    return tags[0]![2]!;
  };
  it("分享卡与安装描述一致，保留标签页短名", () => {
    for (const key of ["title", "description", "image", "image:alt"]) {
      assert(meta("og:" + key) === meta("twitter:" + key), key + " 不一致");
    }
    const manifest = JSON.parse(read("manifest.webmanifest"));
    assert(meta("description") === meta("og:description") && manifest.description === meta("description"));
    assert(meta("og:title").startsWith(manifest.name + ": "));
    assert(meta("twitter:card") === "summary_large_image");
  });
  it("分享地址固定在正式站，图片随 assets 部署", () => {
    const root = "https://catsup.weebpaint.com/";
    assert(meta("og:url") === root && html.includes('<link rel="canonical" href="' + root + '"'));
    const image = new URL(meta("og:image"));
    assert(image.href === root + image.pathname.slice(1) && /^\/assets\/[a-z0-9-]+\.png$/.test(image.pathname));
    assert(fs.readdirSync(at("assets"), { recursive: true }).includes(image.pathname.slice("/assets/".length)), image.href);
    assert(meta("og:image:type") === "image/png");
  });
});
