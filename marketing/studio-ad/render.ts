/**
 * Renders a stage page frame by frame (deterministic, 30 fps) and muxes it
 * with the music into an MP4: stage.html (16:9), stage-reel.html (9:16), or
 * any other stage via AD_STAGE (a path from here; portrait when its file name
 * contains "reel"). The stage's clips/ folder is linked next to the stage.
 *
 *   npx tsx render.ts <workDir> [from=0] [to=78] [--preview]
 *
 * <workDir>/clips/<name>/f00001.jpg… are the screen recordings (see
 * capture.ts); <workDir>/music.wav the soundtrack (music.py).
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

const FPS = 30;
const here = __dirname;
const [workDir, fromArg, toArg] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const preview = process.argv.includes("--preview");
const from = Number(fromArg ?? 0);
const to = Number(toArg ?? 78);
const WORKERS = Number(process.env.AD_WORKERS || 4);
/** stage.html = 16:9 (1920×1080); stage-reel.html = 9:16 reels (1080×1920). */
const STAGE = process.env.AD_STAGE || "stage.html";
const STAGE_PATH = path.resolve(here, STAGE);
const [W, H] = path.basename(STAGE).includes("reel") ? [1080, 1920] : [1920, 1080];

async function main() {
  const clipsDir = path.join(workDir, "clips");
  const clips: Record<string, { count: number }> = {};
  if (fs.existsSync(clipsDir)) {
    for (const name of fs.readdirSync(clipsDir)) {
      const n = fs.readdirSync(path.join(clipsDir, name)).filter((f) => f.endsWith(".jpg")).length;
      if (n) clips[name] = { count: n };
    }
  }
  // The stage loads clips/ next to itself: link the work dir's clips there.
  const link = path.join(path.dirname(STAGE_PATH), "clips");
  try {
    fs.rmSync(link, { recursive: true, force: true });
  } catch {}
  fs.symlinkSync(path.resolve(clipsDir), link, "dir");

  const framesDir = path.join(workDir, preview ? "frames-preview" : "frames");
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });

  const total = Math.round((to - from) * FPS);
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined,
    args: ["--allow-file-access-from-files"],
  });
  let next = 0;
  const started = Date.now();
  async function worker() {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    // setup.json (when the work dir has one) carries real demo data, e.g. order numbers.
    const setupFile = path.join(workDir, "setup.json");
    const setup = fs.existsSync(setupFile) ? JSON.parse(fs.readFileSync(setupFile, "utf8")) : null;
    await ctx.addInitScript(
      ([c, st]) => {
        (window as any).CLIPS = c;
        (window as any).SETUP = st;
      },
      [clips, setup] as const,
    );
    const page = await ctx.newPage();
    await page.goto("file://" + STAGE_PATH);
    await page.evaluate(() => document.fonts.ready);
    for (;;) {
      const i = next++;
      if (i >= total) break;
      const t = from + i / FPS;
      await page.evaluate((tt) => (window as any).renderAt(tt), t);
      await page.screenshot({
        path: path.join(framesDir, `f${String(i + 1).padStart(5, "0")}.jpg`),
        type: "jpeg",
        quality: 92,
      });
      if (i % 150 === 0) process.stdout.write(`frame ${i}/${total} (${((Date.now() - started) / 1000).toFixed(0)}s)\n`);
    }
    await ctx.close();
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  await browser.close();

  const base =
    STAGE === "stage-reel.html" ? "montra-studio-reel" : STAGE === "stage.html" ? "montra-studio-ad" : path.basename(STAGE, ".html");
  const out = path.join(workDir, preview ? `${base}-preview.mp4` : `${base}.mp4`);
  const music = path.join(workDir, "music.wav");
  const args = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(framesDir, "f%05d.jpg")];
  if (fs.existsSync(music)) args.push("-ss", String(from), "-t", String(to - from), "-i", music);
  args.push("-c:v", "libx264", "-preset", preview ? "veryfast" : "slow", "-crf", preview ? "26" : "17", "-pix_fmt", "yuv420p");
  if (fs.existsSync(music)) args.push("-c:a", "aac", "-b:a", "256k", "-shortest");
  args.push("-movflags", "+faststart", out);
  execFileSync("ffmpeg", args, { stdio: "inherit" });
  console.log("OUT", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
