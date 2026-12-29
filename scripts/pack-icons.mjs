// GPT-6（小版本、变体未知）· Codex · 2026-12-29
// Usage: node scripts/pack-icons.mjs path/to/approved-icon.png
import { readFileSync, writeFileSync } from "node:fs";
import { loadPlaywright, LAUNCH } from "./deploy-fixture-kit.mjs";

const source = readFileSync(process.argv[2]);
const browser = await loadPlaywright().chromium.launch(LAUNCH);
try {
  const page = await browser.newPage();
  const sizes = [192, 512, 180];
  const icons = await page.evaluate(async ({ data, sizes }) => {
    const im = new Image();
    im.src = "data:image/png;base64," + data;
    await im.decode();
    if (im.width !== im.height || im.width < 512) throw new Error("Expected a square PNG, 512px or larger");
    return sizes.map(size => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      // Match the P cover rail across browser, desktop and iOS.
      ctx.fillStyle = "#ffd5cb";
      ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, 0, 0, size, size);
      return canvas.toDataURL().split(",")[1];
    });
  }, { data: source.toString("base64"), sizes });
  sizes.forEach((size, i) => writeFileSync(size === 180 ? "apple-touch-icon-180.png" : "icon-" + size + ".png", Buffer.from(icons[i], "base64")));
} finally {
  await browser.close();
}
