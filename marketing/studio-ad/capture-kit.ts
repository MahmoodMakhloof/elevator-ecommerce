/**
 * Shared recording kit for the marketing videos: time is virtual (Playwright's
 * fake clock) so every clip is a smooth 30 fps JPEG sequence however slowly the
 * page renders; input goes to raw coordinates (actionable clicks wait for an
 * animation frame the fake clock holds back), with an on-screen touch ripple
 * or cursor so viewers see what was pressed.
 */
import type { Locator, Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

export const FPS = 30;
export type Rect = { x: number; y: number; width: number; height: number };

/** Records `seconds` of the page into `dir` as f00001.jpg… (the folder is replaced). */
export async function record(
  page: Page,
  dir: string,
  seconds: number,
  clip: Rect | undefined,
  each: (t: number, i: number) => Promise<void>,
) {
  const name = path.basename(dir);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const n = Math.round(seconds * FPS);
  // Raw CDP capture: Playwright's screenshot waits for an animation frame the fake clock holds back.
  const cdp = await page.context().newCDPSession(page);
  const started = Date.now();
  for (let i = 0; i < n; i++) {
    const t0 = Date.now();
    await each(i / FPS, i);
    await page.evaluate(() => (window as any).__fxStep?.());
    const t1 = Date.now();
    await page.clock.runFor(1000 / FPS);
    const t2 = Date.now();
    const shot = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 90,
      ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
    });
    fs.writeFileSync(path.join(dir, `f${String(i + 1).padStart(5, "0")}.jpg`), Buffer.from(shot.data, "base64"));
    if (process.env.AD_DEBUG) console.log(`f${i} each=${t1 - t0} run=${t2 - t1} shot=${Date.now() - t2}`);
  }
  console.log(`${name}: ${n} frames in ${((Date.now() - started) / 1000).toFixed(0)}s`);
}

/** Fires each cue once, the first frame at or after its time. */
export function cues(list: [number, () => Promise<unknown>][]) {
  const done = new Set<number>();
  return async (t: number) => {
    for (let k = 0; k < list.length; k++) if (!done.has(k) && t >= list[k][0]) {
      done.add(k);
      await list[k][1]();
    }
  };
}

export async function zoom(page: Page, at: { x: number; y: number }, deltaY: number) {
  await page.mouse.move(at.x, at.y);
  for (let k = 0; k < 6; k++) await page.mouse.wheel(0, deltaY / 6);
}

export async function settle(page: Page, ms = 1500) {
  await page.clock.runFor(ms);
}

// ─── on-screen input: touch ripples, a cursor, raw input at element centres ─
// (Playwright's actionable clicks wait for an animation frame the fake clock
// holds back, so input goes to raw coordinates instead.)

export async function fx(page: Page, kind: "touch" | "cursor") {
  await page.evaluate((kind) => {
    const w = window as any;
    const layer = document.createElement("div");
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    document.body.appendChild(layer);
    w.__ripples = [] as { el: HTMLElement; age: number }[];
    w.__tap = (x: number, y: number) => {
      const el = document.createElement("div");
      el.style.cssText = `position:absolute;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(10,132,240,.35);border:2px solid rgba(10,132,240,.9)`;
      layer.appendChild(el);
      w.__ripples.push({ el, age: 0 });
    };
    w.__fxStep = () => {
      for (const r of w.__ripples) {
        const k = r.age / 14;
        r.el.style.transform = `scale(${0.6 + k * 1.1})`;
        r.el.style.opacity = String(Math.max(0, 1 - k));
        r.age++;
      }
      w.__ripples = w.__ripples.filter((r: any) => (r.age <= 15 ? true : (r.el.remove(), false)));
    };
    if (kind === "cursor") {
      const c = document.createElement("div");
      c.innerHTML = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 10.5-6.6 1.3 3.9 7.4-2.8 1.4-3.9-7.5L4 20z" fill="#0F1B33" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      c.style.cssText = "position:absolute;left:0;top:0;filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))";
      layer.appendChild(c);
      w.__cursor = (x: number, y: number) => (c.style.transform = `translate(${x - 4}px,${y - 2}px)`);
    }
  }, kind);
}

export async function centre(page: Page, target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error(`not on screen: ${target}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function tapOn(page: Page, target: Locator) {
  // A tab half off the rail's edge scrolls in first (a no-op for anything already in view).
  await target.evaluate((e) => e.scrollIntoView({ block: "nearest", inline: "nearest" }));
  const at = await centre(page, target);
  await page.evaluate(({ x, y }) => (window as any).__tap?.(x, y), at);
  await page.touchscreen.tap(at.x, at.y);
}

/** Scrolls the panel holding `target` so it sits near the panel's top, over `secs`. */
export class PanelScroll {
  private from = 0;
  private to_ = 0;
  private n = 0;
  private i = 0;
  private handle: import("@playwright/test").JSHandle | null = null;
  constructor(private page: Page) {}
  async to(target: Locator, secs: number) {
    this.handle = await target.evaluateHandle((el) => {
      let p = el.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      return p;
    });
    const r = await this.handle.evaluate((p: any, el: any) => {
      const pr = p.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return { top: p.scrollTop, want: p.scrollTop + er.top - pr.top - 24 };
    }, await target.elementHandle());
    this.from = r.top;
    this.to_ = r.want;
    this.n = Math.max(1, Math.round(secs * FPS));
    this.i = 0;
  }
  async step() {
    if (!this.handle || this.i >= this.n) return;
    this.i++;
    const k = this.i / this.n;
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    await this.handle.evaluate((p: any, y: number) => (p.scrollTop = y), this.from + (this.to_ - this.from) * e);
  }
}

/** A one-finger drag on the 3D view (mouse-driven pointer, with the touch dot). */
export class Swipe {
  private on = false;
  private x = 0;
  private y = 0;
  constructor(private page: Page) {}
  async start(x: number, y: number) {
    this.x = x;
    this.y = y;
    await this.page.evaluate(({ x, y }) => (window as any).__tap?.(x, y), { x, y });
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    this.on = true;
  }
  async step(dx: number) {
    if (!this.on) return;
    this.x += dx;
    await this.page.mouse.move(this.x, this.y);
  }
  async end() {
    if (this.on) await this.page.mouse.up();
    this.on = false;
  }
}

/** A drawn cursor that glides to its target and moves the real mouse with it. */
export class Cursor {
  private target: { x: number; y: number };
  constructor(private page: Page, private at: { x: number; y: number }) {
    this.target = { ...at };
  }
  async toward(loc: Locator) {
    this.target = await centre(this.page, loc);
  }
  move(p: { x: number; y: number }) {
    this.target = p;
    return Promise.resolve();
  }
  async click() {
    this.at = { ...this.target };
    await this.page.mouse.move(this.at.x, this.at.y);
    await this.page.evaluate(({ x, y }) => (window as any).__tap?.(x, y), this.at);
    await this.page.mouse.down();
    await this.page.mouse.up();
  }
  async step() {
    this.at = { x: this.at.x + (this.target.x - this.at.x) * 0.22, y: this.at.y + (this.target.y - this.at.y) * 0.22 };
    await this.page.mouse.move(this.at.x, this.at.y);
    await this.page.evaluate(({ x, y }) => (window as any).__cursor?.(x, y), this.at);
  }
}
