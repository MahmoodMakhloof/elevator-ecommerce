/**
 * Media generation pipeline for the customer-site redesign (Wave 0, Task 11).
 *
 * Run from the repo root:
 *   npx tsx scripts/media/generate.ts --only id,id [--n 2]     generate candidates for these shots
 *   npx tsx scripts/media/generate.ts --all [--n 2]            generate candidates for EVERY shot (paid)
 *   npx tsx scripts/media/generate.ts --video                  generate the hero video + encodes
 *   npx tsx scripts/media/generate.ts --pick id=n,id=n         convert chosen candidates to webp
 *   npx tsx scripts/media/generate.ts --placeholder id=other-n  stand-in from another shot's candidate
 *
 * --pick and --placeholder only convert local files and need no API key.
 * Paid runs must be explicit: with no mode flag the script refuses to run, and a
 * flag given without its value (`--only`, `--pick`, `--placeholder`, `--n`) is an
 * error, never a silent fall-through to a full run.
 *
 * Needs OPENAI_API_KEY in the environment (load it only into this command's env;
 * never commit it). Optional: MEDIA_IMAGE_MODEL (default gpt-image-2, the model
 * the current photo set was made with),
 * MEDIA_IMAGE_QUALITY (default high), MEDIA_VIDEO_MODEL (default sora-2),
 * MEDIA_VIDEO_SIZE (default 1280x720).
 *
 * Candidates land in scripts/media/_candidates/ (git-ignored, outside public/ so
 * unpicked candidates are never served; build contact sheets from there),
 * together with usage.jsonl — one line per API call (model, size, quality, n,
 * usage) so the cost of every run can be audited.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { SHOTS, STYLE, VIDEO_PROMPT, type Aspect } from './brief'

const ROOT = process.cwd()
const PUBLIC_MEDIA = path.join(ROOT, 'frontend-client/public/media')
const CANDIDATES = path.join(ROOT, 'scripts/media/_candidates')
const USAGE_LOG = path.join(CANDIDATES, 'usage.jsonl')
const API = 'https://api.openai.com/v1'

const SIZE: Record<Aspect, string> = {
  '16:9': '1536x1024',
  '4:3': '1536x1024',
  '3:4': '1024x1536',
  '1:1': '1024x1024',
}

/** Value of `--name value`: undefined when the flag is absent; throws when it has no value. */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  if (i === -1) return undefined
  const v = process.argv[i + 1]
  if (!v || v.startsWith('--') || !v.trim()) throw new Error(`--${name} needs a value`)
  return v.trim()
}

function positiveInt(name: string, fallback: number): number {
  const raw = arg(name)
  if (raw === undefined) return fallback
  if (!/^[1-9]\d*$/.test(raw)) throw new Error(`--${name} must be a positive integer (got "${raw}")`)
  return Number(raw)
}

function apiKey(): string {
  const key = process.env.OPENAI_API_KEY
  if (!key) {
    console.error('OPENAI_API_KEY is not set. Load it into this command\'s environment, e.g.\n  set -a; . .superpowers/secrets/openai.env; set +a; npx tsx scripts/media/generate.ts ...')
    process.exit(1)
  }
  return key
}

function logUsage(entry: Record<string, unknown>) {
  mkdirSync(CANDIDATES, { recursive: true })
  appendFileSync(USAGE_LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** fetch with 429 back-off: wait 20 s and retry, max 3 retries. Never logs headers. */
async function call(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, init)
    if (res.status !== 429 || attempt >= 3) return res
    // An exhausted balance is also a 429, but retrying cannot help: abort the whole run.
    const body = await res.clone().text().catch(() => '')
    if (/insufficient_quota|credit_balance_exhausted/.test(body)) {
      logUsage({ kind: 'abort', path: url.replace(API, ''), error: 'insufficient_quota' })
      throw new Error('OpenAI credit balance exhausted (insufficient_quota). Add credits, then re-run with --only <remaining ids>.')
    }
    console.warn(`  429 rate-limited, retrying in 20 s (${attempt + 1}/3)`)
    await sleep(20_000)
  }
}

async function failText(res: Response): Promise<string> {
  const body = await res.text().catch(() => '')
  return `HTTP ${res.status}: ${body.slice(0, 600)}`
}

// ---------------------------------------------------------------- stills

async function generateStills(only: string[] | null, n: number) {
  const key = apiKey()
  const model = process.env.MEDIA_IMAGE_MODEL ?? 'gpt-image-2'
  const quality = process.env.MEDIA_IMAGE_QUALITY ?? 'high'
  const shots = only ? SHOTS.filter((s) => only.includes(s.id)) : SHOTS
  const unknown = only?.filter((id) => !SHOTS.some((s) => s.id === id)) ?? []
  if (unknown.length) throw new Error(`Unknown shot id(s): ${unknown.join(', ')}`)
  mkdirSync(CANDIDATES, { recursive: true })

  const failed: string[] = []
  for (const shot of shots) {
    const size = SIZE[shot.aspect]
    console.log(`→ ${shot.id} (${shot.aspect}, ${size}, ${model}, ${quality}, n=${n})`)
    const started = Date.now()
    const res = await call(`${API}/images/generations`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: `${STYLE} ${shot.prompt}`, n, quality, size }),
    })
    if (!res.ok) {
      const msg = await failText(res)
      console.error(`  ✗ ${shot.id}: ${msg}`)
      logUsage({ kind: 'image', id: shot.id, model, size, quality, n, ok: false, error: msg })
      failed.push(shot.id)
      continue
    }
    const json = (await res.json()) as { data: { b64_json?: string }[]; usage?: unknown }
    json.data.forEach((d, i) => {
      if (!d.b64_json) return
      const file = path.join(CANDIDATES, `${shot.id}-${i + 1}.png`)
      writeFileSync(file, Buffer.from(d.b64_json, 'base64'))
      console.log(`  ✓ ${path.relative(ROOT, file)}`)
    })
    logUsage({ kind: 'image', id: shot.id, model, size, quality, n, ok: true, images: json.data.length, usage: json.usage, ms: Date.now() - started })
  }
  if (failed.length) {
    console.error(`Failed shots: ${failed.join(', ')}`)
    process.exitCode = 1
  }
}

// ---------------------------------------------------------------- video

function ffmpeg(args: string[]) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { stdio: 'inherit' })
}

function videoHeight(file: string): number {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height', '-of', 'csv=p=0', file]).toString().trim()
  return Number(out)
}

const LIMIT = { mobile: 1.2 * 1024 * 1024, desktop: 3 * 1024 * 1024 }

/** Encode one rendition; raise crf by 2 until it fits the byte budget (max 5 tries). */
function encode(src: string, out: string, height: number, codec: 'h264' | 'vp9', crf: number, limit: number) {
  for (let i = 0; i < 5; i++, crf += 2) {
    const v = codec === 'h264'
      ? ['-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-movflags', '+faststart']
      : ['-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0']
    ffmpeg(['-y', '-i', src, '-an', '-vf', `scale=-2:${height}`, ...v, out])
    const size = statSync(out).size
    console.log(`  ${path.basename(out)}: ${(size / 1024 / 1024).toFixed(2)} MB (crf ${crf}, ${height}p, limit ${(limit / 1024 / 1024).toFixed(1)} MB)`)
    if (size <= limit) return
  }
  console.warn(`  ! ${path.basename(out)} still over budget after 5 encodes`)
}

export function encodeHero(src = path.join(CANDIDATES, 'hero.mp4'), outDir = CANDIDATES) {
  const h = videoHeight(src)
  // Never upscale: a 720p source gets the "1080" pair at source height with lower crf.
  const desktopH = Math.min(1080, h)
  const upscaleAvoided = h < 1080
  encode(src, path.join(outDir, 'hero-720.mp4'), Math.min(720, h), 'h264', 28, LIMIT.mobile)
  encode(src, path.join(outDir, 'hero-720.webm'), Math.min(720, h), 'vp9', 38, LIMIT.mobile)
  encode(src, path.join(outDir, 'hero-1080.mp4'), desktopH, 'h264', upscaleAvoided ? 23 : 26, LIMIT.desktop)
  encode(src, path.join(outDir, 'hero-1080.webm'), desktopH, 'vp9', upscaleAvoided ? 30 : 34, LIMIT.desktop)
  ffmpeg(['-y', '-i', src, '-frames:v', '1', path.join(outDir, 'hero-frame.png')])
  console.log(`  hero-frame.png extracted`)
}

async function generateVideo() {
  const key = apiKey()
  const model = process.env.MEDIA_VIDEO_MODEL ?? 'sora-2'
  const size = process.env.MEDIA_VIDEO_SIZE ?? '1280x720'
  const seconds = '8'
  mkdirSync(CANDIDATES, { recursive: true })
  console.log(`→ video (${model}, ${size}, ${seconds}s)`)
  const res = await call(`${API}/videos`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt: VIDEO_PROMPT, size, seconds }),
  })
  if (!res.ok) {
    const msg = await failText(res)
    logUsage({ kind: 'video', model, size, seconds, ok: false, error: msg })
    throw new Error(`Video create failed: ${msg}`)
  }
  let job = (await res.json()) as { id: string; status: string; progress?: number; error?: unknown }
  logUsage({ kind: 'video', model, size, seconds, ok: true, id: job.id, status: job.status })
  while (job.status !== 'completed') {
    if (job.status === 'failed') throw new Error(`Video ${job.id} failed: ${JSON.stringify(job.error)}`)
    await sleep(10_000)
    const poll = await call(`${API}/videos/${job.id}`, { headers: { Authorization: `Bearer ${key}` } })
    if (!poll.ok) throw new Error(`Video poll failed: ${await failText(poll)}`)
    job = await poll.json()
    console.log(`  ${job.status}${job.progress != null ? ` ${job.progress}%` : ''}`)
  }
  const content = await call(`${API}/videos/${job.id}/content`, { headers: { Authorization: `Bearer ${key}` } })
  if (!content.ok) throw new Error(`Video download failed: ${await failText(content)}`)
  const out = path.join(CANDIDATES, 'hero.mp4')
  writeFileSync(out, Buffer.from(await content.arrayBuffer()))
  logUsage({ kind: 'video-done', model, size, seconds, id: job.id, bytes: statSync(out).size })
  console.log(`  ✓ ${path.relative(ROOT, out)}`)
  encodeHero(out)
}

// ---------------------------------------------------------------- pick

async function pick(spec: string) {
  // sharp is installed in frontend-client; resolve it from there.
  const sharp = createRequire(path.join(ROOT, 'frontend-client/package.json'))('sharp') as typeof import('sharp')
  for (const pair of spec.split(',').filter(Boolean)) {
    const [id, n] = pair.split('=')
    const shot = SHOTS.find((s) => s.id === id)
    if (!shot || !n) throw new Error(`Bad pick "${pair}" (expected id=n)`)
    const src = path.join(CANDIDATES, `${id}-${n}.png`)
    if (!existsSync(src)) throw new Error(`Missing candidate ${src}`)
    let img = sharp(src)
    if (shot.aspect === '16:9') img = sharp(await img.resize({ width: 1536, height: 864, fit: 'cover' }).toBuffer())
    const out = path.join(PUBLIC_MEDIA, `${id}.webp`)
    await img.resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out)
    console.log(`  ✓ ${path.relative(ROOT, out)}`)
  }
  const frame = path.join(CANDIDATES, 'hero-frame.png')
  if (spec.split(',').some((p) => p.startsWith('hero=')) && existsSync(frame)) {
    await sharp(frame).resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(PUBLIC_MEDIA, 'hero-poster.webp'))
    console.log('  ✓ hero-poster.webp (from first video frame)')
  }
}

/**
 * `--placeholder target=source-n,...` fills a shot that has no candidate of its own with an
 * unpicked candidate of another shot (same style), centre-cropped to the TARGET shot's aspect.
 * Same encode as --pick. Record every placeholder in public/media/CREDITS.md.
 */
async function placeholder(spec: string) {
  const sharp = createRequire(path.join(ROOT, 'frontend-client/package.json'))('sharp') as typeof import('sharp')
  for (const pair of spec.split(',').filter(Boolean)) {
    const [id, source] = pair.split('=')
    const shot = SHOTS.find((s) => s.id === id)
    if (!shot || !source) throw new Error(`Bad placeholder "${pair}" (expected id=source-n)`)
    const src = path.join(CANDIDATES, `${source}.png`)
    if (!existsSync(src)) throw new Error(`Missing candidate ${src}`)
    const { width = 0, height = 0 } = await sharp(src).metadata()
    const [aw, ah] = shot.aspect.split(':').map(Number)
    const w = Math.min(width, Math.round((height * aw) / ah))
    const h = Math.min(height, Math.round((width * ah) / aw))
    const cropped = await sharp(src).resize({ width: w, height: h, fit: 'cover', position: 'centre' }).toBuffer()
    const out = path.join(PUBLIC_MEDIA, `${id}.webp`)
    await sharp(cropped).resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 }).toFile(out)
    console.log(`  ✓ ${path.relative(ROOT, out)} ← ${source} (${w}x${h}, ${shot.aspect})`)
  }
}

// ---------------------------------------------------------------- main

async function main() {
  const pickSpec = arg('pick')
  if (pickSpec !== undefined) return pick(pickSpec)
  const placeholderSpec = arg('placeholder')
  if (placeholderSpec !== undefined) return placeholder(placeholderSpec)
  if (process.argv.includes('--encode-only')) return encodeHero()
  if (process.argv.includes('--video')) return generateVideo()
  const only = arg('only')
  const all = process.argv.includes('--all')
  const n = positiveInt('n', 2)
  if (only !== undefined && all) throw new Error('Use either --only id,id or --all, not both')
  if (only === undefined && !all) {
    throw new Error('Refusing to generate: pass --only id,id (or --all for every shot), or --pick / --placeholder / --video / --encode-only')
  }
  const ids = only?.split(',').map((s) => s.trim()).filter(Boolean)
  if (ids && ids.length === 0) throw new Error('--only needs at least one shot id')
  await generateStills(ids ?? null, n)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
