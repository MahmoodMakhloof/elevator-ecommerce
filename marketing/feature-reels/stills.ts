/**
 * Renders a few stills of a reel stage for review (no video):
 *   npx tsx stills.ts <stage.html> <workDir> <out.png> t1 t2 …
 * The stills are tiled into one contact sheet.
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const [stage, workDir, out, ...times] = process.argv.slice(2);
async function main() {
  const stagePath = path.resolve(stage);
  const clipsDir = path.join(workDir, "clips");
  const clips: Record<string, { count: number }> = {};
  for (const name of fs.readdirSync(clipsDir)) {
    const n = fs.readdirSync(path.join(clipsDir, name)).filter((f) => f.endsWith(".jpg")).length;
    if (n) clips[name] = { count: n };
  }
  const link = path.join(path.dirname(stagePath), "clips");
  fs.rmSync(link, { recursive: true, force: true });
  fs.symlinkSync(path.resolve(clipsDir), link, "dir");
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined, args: ["--allow-file-access-from-files"] });
  const page = await (await browser.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  await page.addInitScript((c) => ((window as any).CLIPS = c), clips);
  await page.goto("file://" + stagePath);
  await page.evaluate(() => document.fonts.ready);
  const tmp = fs.mkdtempSync(path.join(path.dirname(out), "stills-"));
  const files: string[] = [];
  for (const t of times) {
    await page.evaluate((tt) => (window as any).renderAt(tt), Number(t));
    const f = path.join(tmp, `s${String(files.length).padStart(2, "0")}.png`);
    await page.screenshot({ path: f });
    files.push(f);
  }
  await browser.close();
  execFileSync("python3", ["-c", `
import sys
from PIL import Image, ImageDraw
fs=sys.argv[2:]; out=sys.argv[1]
w,h=360,640; cols=min(6,len(fs)); rows=(len(fs)+cols-1)//cols
s=Image.new('RGB',(w*cols,h*rows),'white')
for i,f in enumerate(fs): s.paste(Image.open(f).convert('RGB').resize((w,h)),((i%cols)*w,(i//cols)*h))
s.save(out)`, out, ...files]);
  console.log("OUT", out);
}
main().catch((e) => { console.error(e); process.exit(1); });
