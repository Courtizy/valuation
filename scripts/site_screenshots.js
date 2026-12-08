// Screenshots for the Overview page, taken from the built site so they show the real app.
// Usage: load the published data and build the site
//   scripts/site_data.sh load && SITE_MARKET_DATA=real python scripts/export_site.py
// serve it (cd site && python -m http.server 8800), then: node scripts/site_screenshots.js [http://localhost:8800]
// Needs Playwright with Chromium, and Python with Pillow to write WebP. Writes site/img/*.webp.
const { chromium, devices } = require("playwright");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:8800";
const OUT = path.join(__dirname, "..", "site", "img");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "val-shots-"));
const TICKER = "AAPL";

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme: "dark" });
  await ctx.addInitScript((t) => { localStorage.setItem("ticker", t); localStorage.setItem("mode", "live"); localStorage.setItem("units", "B"); }, TICKER);
  const page = await ctx.newPage();
  const open = async (p, hash) => {
    await p.goto(`${BASE}/${hash}`, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
  };
  // Clip from the top of `sel` down to the bottom of `until` (default: all of `sel`).
  const shot = async (p, name, sel, until) => {
    await p.addStyleTag({ content: ".results-side { position: static !important; }" });
    await p.waitForTimeout(200);
    const box = await p.evaluate(([sel, until]) => {
      const el = document.querySelector(sel), r = el.getBoundingClientRect();
      const ends = (until ? [...document.querySelectorAll(until)] : [el]).map((n) => n.getBoundingClientRect().bottom);
      return { x: r.x, y: r.y + window.scrollY, width: r.width, bottom: Math.max(...ends) + window.scrollY };
    }, [sel, until || null]);
    const png = path.join(TMP, `${name}.png`);
    await p.screenshot({ path: png, fullPage: true, clip: { x: box.x, y: box.y, width: box.width, height: Math.ceil(box.bottom - box.y + 18) } });
    return png;
  };

  const shots = [];
  await open(page, "#valuation");
  shots.push(await shot(page, "answer", "body", "#val-head"));
  shots.push(await shot(page, "field", "#val-sheet"));
  shots.push(await shot(page, "moves", ".val-moves"));
  shots.push(await shot(page, "dcf", "#val-dcf > .card", "#val-dcf > .card > .grid-2"));
  // Company Detail on Sysco, the first study's company
  await open(page, "#company");
  await page.selectOption("#company", "SYY"); await page.waitForLoadState("networkidle"); await page.waitForTimeout(1500);
  shots.push(await shot(page, "company", "#panel-company", "#panel-company > .grid-2"));
  await open(page, "#run");
  shots.push(await shot(page, "run", "#panel-run > .card"));

  const phone = await browser.newContext({ ...devices["iPhone 13"], colorScheme: "dark" });
  await phone.addInitScript((t) => { localStorage.setItem("ticker", t); localStorage.setItem("mode", "live"); }, TICKER);
  const pp = await phone.newPage();
  await open(pp, "#valuation");
  const png1 = path.join(TMP, "phone-answer.png"); await pp.screenshot({ path: png1 }); shots.push(png1);
  await pp.evaluate(() => document.querySelector("#val-ff").scrollIntoView()); await pp.waitForTimeout(400);
  const png2 = path.join(TMP, "phone-field.png"); await pp.screenshot({ path: png2 }); shots.push(png2);
  await open(pp, "#company");
  await pp.selectOption("#company", "SYY"); await pp.waitForLoadState("networkidle"); await pp.waitForTimeout(1500);
  await pp.evaluate(() => document.querySelector("#tiles").scrollIntoView()); await pp.waitForTimeout(400);
  const png3 = path.join(TMP, "phone-company.png"); await pp.screenshot({ path: png3 }); shots.push(png3);
  await browser.close();

  // PNG -> WebP (about a quarter of the size), phones at 390 px wide x 2
  const py = `
import sys
from pathlib import Path
from PIL import Image
out = Path(sys.argv[1])
for f in sys.argv[2:]:
    im = Image.open(f).convert("RGB")
    if Path(f).stem.startswith("phone-") and im.width > 780:
        im = im.resize((780, round(im.height * 780 / im.width)), Image.LANCZOS)
    im.save(out / (Path(f).stem + ".webp"), "WEBP", quality=82, method=6)
    print(Path(f).stem, im.size)
`;
  console.log(execFileSync("python3", ["-c", py, OUT, ...shots]).toString());
})();
