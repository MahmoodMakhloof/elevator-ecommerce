/**
 * Perforated ceiling designs, all original to Montra.
 *
 * Each pattern is a set of closed shapes (the cut-outs) inside a unit square
 * panel, as SVG path data using only M/L/C/Z so any consumer (the swatch SVG,
 * the 3D alpha mask drawn with Path2D, a future DXF export) can read it. Paths
 * are drawn with the even-odd rule, which is how rings and nested frames get
 * their holes. The outer 12% stays solid: that is where the panel is screwed
 * to the car roof.
 */

export interface CeilingPattern {
  id: string;
  name: string;
  nameAr: string;
  /** Closed shapes inside [0,1]², drawn with fill-rule="evenodd". */
  path: () => string;
}

type P = [number, number];

const LO = 0.14;
const HI = 0.86;
const SPAN = HI - LO;
const C: P = [0.5, 0.5];

const f = (n: number) => (Math.round(n * 10000) / 10000).toString();
const pt = ([x, y]: P) => `${f(x)} ${f(y)}`;

function poly(points: P[]): string {
  return `M${points.map(pt).join("L")}Z`;
}

function rect(x: number, y: number, w: number, h: number): string {
  return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
}

/** A circle as four cubic arcs (error < 0.03%). */
function circle([cx, cy]: P, r: number): string {
  const k = 0.5522847498 * r;
  return (
    `M${pt([cx + r, cy])}` +
    `C${pt([cx + r, cy + k])} ${pt([cx + k, cy + r])} ${pt([cx, cy + r])}` +
    `C${pt([cx - k, cy + r])} ${pt([cx - r, cy + k])} ${pt([cx - r, cy])}` +
    `C${pt([cx - r, cy - k])} ${pt([cx - k, cy - r])} ${pt([cx, cy - r])}` +
    `C${pt([cx + k, cy - r])} ${pt([cx + r, cy - k])} ${pt([cx + r, cy])}Z`
  );
}

function rotate([x, y]: P, [cx, cy]: P, a: number): P {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

/** A pointed leaf (vesica) from `a` to `b`, `width` across its middle. */
function leaf(a: P, b: P, width: number): string {
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * width;
  const ny = (dx / len) * width;
  const c1: P = [mx + nx, my + ny];
  const c2: P = [mx - nx, my - ny];
  return `M${pt(a)}C${pt(c1)} ${pt(c1)} ${pt(b)}C${pt(c2)} ${pt(c2)} ${pt(a)}Z`;
}

function star(center: P, points: number, rOut: number, rIn: number, rot = 0): string {
  const out: P[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? rIn : rOut;
    const a = rot + (Math.PI * i) / points - Math.PI / 2;
    out.push([center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)]);
  }
  return poly(out);
}

function regular(center: P, sides: number, r: number, rot = 0): string {
  const out: P[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (2 * Math.PI * i) / sides;
    out.push([center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)]);
  }
  return poly(out);
}

/** Cell centres of an n×n grid spanning the perforated field. */
function grid(n: number): { c: P; s: number; i: number; j: number }[] {
  const s = SPAN / n;
  const out = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) out.push({ c: [LO + s * (i + 0.5), LO + s * (j + 0.5)] as P, s, i, j });
  return out;
}

const join = (parts: string[]) => parts.join("");

export const CEILING_PATTERNS: CeilingPattern[] = [
  {
    id: "GRID_SQUARES",
    name: "Square grid",
    nameAr: "شبكة مربعات",
    path: () => join(grid(9).map(({ c, s }) => rect(c[0] - s * 0.3, c[1] - s * 0.3, s * 0.6, s * 0.6))),
  },
  {
    id: "GRID_MIXED",
    name: "Mixed squares",
    nameAr: "مربعات متنوعة",
    path: () =>
      join(
        grid(6).map(({ c, s, i, j }) => {
          const k = (i + j) % 2 ? 0.22 : 0.36;
          return rect(c[0] - s * k, c[1] - s * k, s * k * 2, s * k * 2);
        }),
      ),
  },
  {
    id: "SLOTS_H",
    name: "Horizontal slots",
    nameAr: "فتحات أفقية",
    path: () => join(Array.from({ length: 11 }, (_, j) => rect(LO + 0.03, LO + (SPAN / 11) * (j + 0.3), SPAN - 0.06, (SPAN / 11) * 0.4))),
  },
  {
    id: "SLOTS_SPLIT",
    name: "Split slots",
    nameAr: "فتحات مقسومة",
    path: () =>
      join(
        Array.from({ length: 9 }, (_, j) => {
          const y = LO + (SPAN / 9) * (j + 0.3);
          const h = (SPAN / 9) * 0.4;
          return rect(LO + 0.02, y, SPAN * 0.42, h) + rect(0.5 + 0.04, y, SPAN * 0.42, h);
        }),
      ),
  },
  {
    id: "FRAMES",
    name: "Nested frames",
    nameAr: "إطارات متداخلة",
    path: () =>
      join(
        [0.34, 0.25, 0.16, 0.07].map((r) => {
          const w = 0.022;
          return rect(0.5 - r, 0.5 - r, r * 2, r * 2) + rect(0.5 - r + w, 0.5 - r + w, (r - w) * 2, (r - w) * 2);
        }),
      ),
  },
  {
    id: "CHEVRONS",
    name: "Chevrons",
    nameAr: "شيفرون",
    path: () =>
      join(
        Array.from({ length: 7 }, (_, j) => {
          const y = LO + 0.04 + j * (SPAN - 0.1) / 6.5;
          const t = 0.03;
          return poly([[LO + 0.02, y], [0.5, y + 0.08], [HI - 0.02, y], [HI - 0.02, y + t], [0.5, y + 0.08 + t], [LO + 0.02, y + t]]);
        }),
      ),
  },
  {
    id: "DIAMONDS",
    name: "Diamond lattice",
    nameAr: "شبكة معيّنات",
    path: () => join(grid(7).map(({ c, s }) => regular(c, 4, s * 0.4, 0))),
  },
  {
    id: "DOTS",
    name: "Round perforations",
    nameAr: "ثقوب دائرية",
    path: () => join(grid(10).map(({ c, s }) => circle(c, s * 0.28))),
  },
  {
    id: "DOTS_RADIAL",
    name: "Radial dots",
    nameAr: "نقاط متدرجة",
    path: () =>
      join(
        grid(11).map(({ c, s }) => {
          const d = Math.hypot(c[0] - 0.5, c[1] - 0.5) / 0.52;
          return circle(c, s * (0.42 - 0.3 * Math.min(1, d)));
        }),
      ),
  },
  {
    id: "RINGS",
    name: "Concentric rings",
    nameAr: "حلقات متحدة المركز",
    path: () => join([0.34, 0.26, 0.18, 0.1].map((r) => circle(C, r) + circle(C, r - 0.025)) ),
  },
  {
    id: "ROSETTE_6",
    name: "Six-petal rosette",
    nameAr: "وردة سداسية",
    path: () =>
      join([
        ...Array.from({ length: 6 }, (_, k) => {
          const a = (Math.PI / 3) * k;
          return leaf(rotate([0.5, 0.5 - 0.06], C, a), rotate([0.5, 0.5 - 0.34], C, a), 0.075);
        }),
        circle(C, 0.035),
        circle(C, 0.36) + circle(C, 0.345),
      ]),
  },
  {
    id: "ROSETTE_8",
    name: "Eight-petal rosette",
    nameAr: "وردة ثمانية",
    path: () =>
      join([
        ...Array.from({ length: 8 }, (_, k) => {
          const a = (Math.PI / 4) * k;
          return leaf(rotate([0.5, 0.5 - 0.1], C, a), rotate([0.5, 0.5 - 0.34], C, a), 0.05);
        }),
        star(C, 8, 0.085, 0.05),
      ]),
  },
  {
    id: "STAR_8",
    name: "Eight-point star",
    nameAr: "نجمة ثمانية",
    path: () =>
      join([
        star(C, 8, 0.3, 0.2) + star(C, 8, 0.26, 0.17),
        star(C, 8, 0.12, 0.08),
        ...[[LO + 0.06, LO + 0.06], [HI - 0.06, LO + 0.06], [LO + 0.06, HI - 0.06], [HI - 0.06, HI - 0.06]].map((p) => star(p as P, 8, 0.05, 0.034)),
      ]),
  },
  {
    id: "ISLAMIC_GRID",
    name: "Islamic star grid",
    nameAr: "نجوم إسلامية",
    path: () => join(grid(4).map(({ c, s }) => star(c, 8, s * 0.42, s * 0.28) + star(c, 8, s * 0.18, s * 0.12))),
  },
  {
    id: "HEXAGONS",
    name: "Honeycomb",
    nameAr: "خلية نحل",
    path: () => {
      const out: string[] = [];
      const r = 0.045;
      const dx = r * Math.sqrt(3);
      const dy = r * 1.5;
      for (let j = 0; ; j++) {
        const y = LO + r + j * dy;
        if (y + r > HI) break;
        for (let i = 0; ; i++) {
          const x = LO + dx / 2 + i * dx + (j % 2 ? dx / 2 : 0);
          if (x + dx / 2 > HI) break;
          out.push(regular([x, y], 6, r * 0.78, Math.PI / 6));
        }
      }
      return join(out);
    },
  },
  {
    id: "RADIAL_SLOTS",
    name: "Radial slots",
    nameAr: "فتحات شعاعية",
    path: () =>
      join(
        Array.from({ length: 24 }, (_, k) => {
          const a = (2 * Math.PI * k) / 24;
          const w = 0.012;
          return poly([
            rotate([0.5 - w, 0.5 - 0.12], C, a),
            rotate([0.5 + w, 0.5 - 0.12], C, a),
            rotate([0.5 + w, 0.5 - 0.35], C, a),
            rotate([0.5 - w, 0.5 - 0.35], C, a),
          ]);
        }),
      ),
  },
  {
    id: "SUNBURST",
    name: "Sunburst",
    nameAr: "أشعة الشمس",
    path: () =>
      join([
        ...Array.from({ length: 16 }, (_, k) => {
          const a = (2 * Math.PI * k) / 16;
          return poly([rotate([0.5, 0.5 - 0.1], C, a - 0.07), rotate([0.5, 0.5 - 0.36], C, a), rotate([0.5, 0.5 - 0.1], C, a + 0.07)]);
        }),
        circle(C, 0.06),
      ]),
  },
  {
    id: "CROSSES",
    name: "Crosses",
    nameAr: "صلبان هندسية",
    path: () =>
      join(
        grid(6).map(({ c, s }) => {
          const a = s * 0.36;
          const t = s * 0.11;
          return poly([
            [c[0] - t, c[1] - a], [c[0] + t, c[1] - a], [c[0] + t, c[1] - t], [c[0] + a, c[1] - t],
            [c[0] + a, c[1] + t], [c[0] + t, c[1] + t], [c[0] + t, c[1] + a], [c[0] - t, c[1] + a],
            [c[0] - t, c[1] + t], [c[0] - a, c[1] + t], [c[0] - a, c[1] - t], [c[0] - t, c[1] - t],
          ]);
        }),
      ),
  },
  {
    id: "WAVES",
    name: "Waves",
    nameAr: "أمواج",
    path: () =>
      join(
        Array.from({ length: 8 }, (_, j) => {
          const y = LO + 0.05 + j * ((SPAN - 0.1) / 7);
          const t = 0.018;
          const a = 0.03;
          const x0 = LO + 0.02;
          const x1 = HI - 0.02;
          const q = (x1 - x0) / 4;
          const top = `M${pt([x0, y])}C${pt([x0 + q, y - a])} ${pt([x0 + q, y - a])} ${pt([x0 + 2 * q, y])}C${pt([x0 + 3 * q, y + a])} ${pt([x0 + 3 * q, y + a])} ${pt([x1, y])}`;
          const bottom = `L${pt([x1, y + t])}C${pt([x0 + 3 * q, y + a + t])} ${pt([x0 + 3 * q, y + a + t])} ${pt([x0 + 2 * q, y + t])}C${pt([x0 + q, y - a + t])} ${pt([x0 + q, y - a + t])} ${pt([x0, y + t])}Z`;
          return top + bottom;
        }),
      ),
  },
  {
    id: "LEAVES",
    name: "Leaves",
    nameAr: "أوراق",
    path: () =>
      join(
        grid(5).map(({ c, s, i, j }) => {
          const a = ((i + j) % 2 ? 1 : -1) * (Math.PI / 4);
          return leaf(rotate([c[0], c[1] - s * 0.4], c, a), rotate([c[0], c[1] + s * 0.4], c, a), s * 0.17);
        }),
      ),
  },
  {
    id: "BRICKS",
    name: "Brick slots",
    nameAr: "فتحات طوبية",
    path: () => {
      const out: string[] = [];
      const rows = 9;
      const h = SPAN / rows;
      for (let j = 0; j < rows; j++) {
        const cols = j % 2 ? 3 : 4;
        const w = (SPAN - 0.02) / cols;
        const off = j % 2 ? (SPAN - 0.02 - w * cols) / 2 : 0;
        for (let i = 0; i < cols; i++) out.push(rect(LO + 0.01 + off + w * i + 0.012, LO + h * j + h * 0.28, w - 0.024, h * 0.44));
      }
      return join(out);
    },
  },
  {
    id: "NESTED_DIAMONDS",
    name: "Nested diamonds",
    nameAr: "معيّنات متداخلة",
    path: () => join([0.36, 0.27, 0.18, 0.09].map((r) => regular(C, 4, r, 0) + regular(C, 4, r - 0.03, 0))),
  },
  {
    id: "QUATREFOIL",
    name: "Quatrefoil",
    nameAr: "زهرة رباعية",
    path: () =>
      join(
        grid(4).map(({ c, s }) => {
          const r = s * 0.2;
          const o = s * 0.17;
          // Four overlapping lobes; even-odd leaves a small open centre.
          return circle([c[0] - o, c[1]], r) + circle([c[0] + o, c[1]], r) + circle([c[0], c[1] - o], r) + circle([c[0], c[1] + o], r);
        }),
      ),
  },
  {
    id: "SEED_OF_LIFE",
    name: "Seed of life",
    nameAr: "زهرة الحياة",
    path: () => join([circle(C, 0.12), ...Array.from({ length: 6 }, (_, k) => circle(rotate([0.5, 0.38], C, (Math.PI / 3) * k), 0.12)), circle(C, 0.3) + circle(C, 0.285)]),
  },
];

export function ceilingPatternById(id: string | null | undefined): CeilingPattern | undefined {
  return CEILING_PATTERNS.find((p) => p.id === id);
}

/** Standalone SVG of a pattern for swatches: holes light, panel dark (or the reverse). */
export function ceilingPatternSvg(id: string, opts: { panel?: string; hole?: string; size?: number } = {}): string {
  const pattern = ceilingPatternById(id);
  const size = opts.size ?? 128;
  const panel = opts.panel ?? "#c9ced3";
  const hole = opts.hole ?? "#fff8e6";
  const d = pattern ? pattern.path() : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="${size}" height="${size}">` +
    `<rect width="1" height="1" fill="${panel}"/>` +
    `<path d="${d}" fill="${hole}" fill-rule="evenodd"/></svg>`
  );
}
