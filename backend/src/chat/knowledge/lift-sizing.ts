/**
 * «كام حصان؟»: a rough size for a traction lift from what a customer knows —
 * floors and passengers (owner request 2026-12-19). Pure and deterministic so the
 * assistant never invents the numbers; every result says it is an estimate that
 * the technician or the supplier confirms.
 *
 *   rated load   = passengers × 75 kg (EN 81-20), up to the next standard load
 *   speed        = by floors: ≤ 4 → 0.63 m/s, ≤ 12 → 1.0, ≤ 20 → 1.6, more → 2.5
 *   motor power  ≈ unbalanced load × g × speed ÷ efficiency
 *                  (counterweight at 50 % of the rated load; geared η ≈ 0.55,
 *                  gearless η ≈ 0.8), up to the next standard motor size in hp
 */
export const STANDARD_LOADS_KG = [320, 450, 630, 800, 1000, 1275, 1600, 2000] as const;
export const STANDARD_HP = [3, 4, 5.5, 7.5, 10, 12.5, 15, 20, 25, 30, 40, 50] as const;
const KG_PER_PERSON = 75;
const HP_PER_KW = 1 / 0.7457;

export interface LiftSizeInput {
  floors?: number;
  passengers?: number;
  loadKg?: number;
  drive?: 'geared' | 'gearless';
}

export interface LiftSizeEstimate {
  ok: true;
  floors: number | null;
  passengers: number;
  loadKg: number;
  speedMs: number;
  drive: 'geared' | 'gearless';
  motorKw: number;
  motorHp: number;
  note: string;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function speedForFloors(floors: number | null): number {
  if (!floors) return 1.0;
  if (floors <= 4) return 0.63;
  if (floors <= 12) return 1.0;
  if (floors <= 20) return 1.6;
  return 2.5;
}

export function estimateLiftSize(input: LiftSizeInput): LiftSizeEstimate | { ok: false; needs: string[] } {
  const floors = num(input.floors);
  const passengers = num(input.passengers);
  const load = num(input.loadKg);
  if (!passengers && !load) return { ok: false, needs: ['passengers'] };
  const raw = load ?? passengers! * KG_PER_PERSON;
  const loadKg = STANDARD_LOADS_KG.find((l) => l >= raw) ?? Math.ceil(raw / 100) * 100;
  const drive = input.drive === 'gearless' ? 'gearless' : 'geared';
  const eff = drive === 'gearless' ? 0.8 : 0.55;
  const speedMs = speedForFloors(floors);
  const motorKw = Math.round(((0.5 * loadKg * 9.81 * speedMs) / (1000 * eff)) * 10) / 10;
  const hp = motorKw * HP_PER_KW;
  const motorHp = STANDARD_HP.find((h) => h >= hp) ?? Math.ceil(hp);
  return {
    ok: true,
    floors: floors ? Math.round(floors) : null,
    passengers: passengers ? Math.round(passengers) : Math.floor(loadKg / KG_PER_PERSON),
    loadKg,
    speedMs,
    drive,
    motorKw,
    motorHp,
    note: 'تقدير تقريبي للاختيار من الكتالوج؛ الفني أو المورد يأكد المقاس من لوحة الماكينة وحالة البئر.',
  };
}
