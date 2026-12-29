// GPT-6（小版本、变体未知）· Codex · 2026-12-29
// node scripts/manual/build.mjs <production checkout> <composed Pages directory>
// Read published documentation only. Never embed dev work, saved projects or user settings.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const [source, dest] = process.argv.slice(2);
if (!source || !dest || resolve(source) === resolve(dest)) throw Error("Specify the release tree and a separate Pages output directory.");
const load = path => import(pathToFileURL(resolve(source, "src", path)).href);
const { SITE_URL, ISSUES_URL } = await load("config.ts");
const { APP_VERSION } = await load("version.ts");
const { HANDBOOK } = await load("app/handbook.ts");
const { escapeHtml: esc, renderMdLite } = await load("app/ui/md-lite.ts");
const { handbookKeys } = await load("app/help-sheet.ts");
const root = new URL("/", SITE_URL).href;
const repo = new URL(".", ISSUES_URL).href;
const itch = "https://fangzhangmnm.itch.io/catsup";
// Reuse the production card image, even when the artwork or its file name changes.
const index = readFileSync(join(source, "index.html"), "utf8");
const image = index.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
if (!image || !image.startsWith(root)) throw Error("Missing CatsUp sharing image");
const pages = { en: root + "manual/", zh: root + "manual/zh/" };
const stamp = "<!-- GPT-6（小版本、变体未知）· Codex · 2026-12-29 · scripts/manual/build.mjs -->";
const write = (file, html) => writeFileSync(join(dest, file), html + "\n");
mkdirSync(join(dest, "manual/zh"), { recursive: true });
for (const name of ["cat.png", "manual.css"]) copyFileSync(new URL(name, import.meta.url), join(dest, "manual", name));

for (const lang of ["en", "zh"]) {
  const zh = lang === "zh";
  const [intro, ...chapters] = HANDBOOK[lang];
  const other = zh ? "en" : "zh";
  const title = zh ? "CatsUp 使用手册 · 浏览器三维建模与贴图绘制" : "CatsUp Manual · 3D Modeling and Texture Painting in Your Browser";
  const heading = zh ? "三维建模与贴图绘制" : "3D modeling and texture painting";
  const description = esc(intro.body.split("\n")[0]);
  const imageAlt = zh ? "CatsUp 像素猫图标与小红帽模型的网格编辑画面" : "CatsUp pixel cat and the mesh editor showing a painted Little Red Riding Hood model";
  const short = zh ? "快捷键" : "Keyboard shortcuts";
  const toc = [...chapters, { id: "keys", title: short }];
  const shortcuts = handbookKeys(lang).filter(g => g.rows.length).map(group => `
    <details><summary>${esc(group.title)}</summary>
      ${group.when ? `<p>${esc(group.when)}</p>` : ""}
      <dl>${group.rows.map(r => `<div><dt><kbd>${esc(r.keys)}</kbd></dt><dd>${esc(r.does)}</dd></div>`).join("")}</dl>
    </details>`).join("");
  write(zh ? "manual/zh/index.html" : "manual/index.html", `<!doctype html>
${stamp}
<html lang="${zh ? "zh-Hans" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${pages[lang]}">
<link rel="alternate" hreflang="en" href="${pages.en}">
<link rel="alternate" hreflang="zh-Hans" href="${pages.zh}">
<link rel="alternate" hreflang="x-default" href="${pages.en}">
<link rel="icon" href="/icon-192.png">
<link rel="stylesheet" href="/manual/manual.css">
<meta property="og:type" content="article">
<meta property="og:site_name" content="CatsUp">
<meta property="og:url" content="${pages[lang]}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:locale" content="${zh ? "zh_CN" : "en_US"}">
<meta property="og:locale:alternate" content="${zh ? "en_US" : "zh_CN"}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="twitter:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image">
</head>
<body id="top">
<header><div class="bar">
  <a class="brand" href="/"><img src="/icon-192.png" alt="" width="40" height="40">CatsUp</a>
  <span>${zh ? "使用手册" : "Manual"}</span>
  <a class="language" href="${pages[other]}" lang="${other}" hreflang="${other}">${zh ? "English" : "简体中文"}</a>
  <a class="open" href="/">${zh ? "打开 CatsUp" : "Open CatsUp"} ↗</a>
</div></header>
<main>
  <div class="intro">
    <div><small>CatsUp · ${esc(APP_VERSION.split("-")[0])}</small>
      <h1>${heading}</h1>${renderMdLite(intro.body)}
    </div>
    <img src="/manual/cat.png" width="669" height="750" alt="${zh ? "在 CatsUp 网格上用变换手柄调整盒子猫的耳朵" : "Editing a painted cat’s ear with the transform gizmo in CatsUp"}">
  </div>
  <div class="layout">
    <nav><strong>${zh ? "目录" : "Contents"}</strong>
      <ol>${toc.map(c => `<li><a href="#${c.id}">${esc(c.title)}</a></li>`).join("")}</ol>
    </nav>
    <article>${chapters.map(c => `
      <section id="${c.id}"><h2><a href="#${c.id}">${esc(c.title)}</a></h2>${renderMdLite(c.body)}</section>`).join("")}
      <section id="keys"><h2><a href="#keys">${short}</a></h2>${shortcuts}</section>
    </article>
  </div>
</main>
<footer><a href="/">CatsUp</a><a href="${itch}">itch.io</a><a href="${repo}">GitHub</a><a href="#top">${zh ? "回到顶部" : "Back to top"} ↑</a></footer>
</body>
</html>`);
}
write("robots.txt", "# GPT-6（小版本、变体未知）· Codex · 2026-12-29\nUser-agent: *\nAllow: /\n\nSitemap: " + root + "sitemap.xml");
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
${stamp}
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[root, pages.en, pages.zh].map(u => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}
</urlset>`);
