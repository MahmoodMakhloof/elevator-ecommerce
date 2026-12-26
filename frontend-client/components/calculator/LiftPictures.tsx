import { LIFT_PERSONS, type LiftCapacity, type LiftDoors, type LiftMachine } from "@/lib/calculator/price";
import { LandingDoor, MachineSketch } from "./LiftDrawing";

/** Usual inside sizes of each cabin in metres: the door's side, then the depth. */
export const CABIN_SIZE: Record<LiftCapacity, [string, string]> = { "320": ["1", "1"], "450": ["1", "1.25"], "630": ["1.1", "1.4"], "1000": ["1.1", "2.1"] };

/** The cabin from above with its passengers standing in it; every picture is on one scale. */
export function CabinPlan({ capacity }: { capacity: LiftCapacity }) {
  const [side, depth] = CABIN_SIZE[capacity].map((m) => Number(m) * 25);
  const people = LIFT_PERSONS[capacity];
  const rows = people > 8 ? 3 : 2;
  const y = (34 - side) / 2;
  return (
    <svg viewBox="0 0 58 34" className="h-9 w-16" aria-hidden>
      <rect x={3} y={y} width={depth} height={side} rx={1} className="fill-muted stroke-foreground/60" strokeWidth={1.2} />
      <path d={`M3 ${y + side * 0.2}V${y + side * 0.8}`} className="stroke-primary" strokeWidth={2.6} />
      {Array.from({ length: rows }, (_, r) => {
        const n = Math.floor(people / rows) + (r < people % rows ? 1 : 0);
        return Array.from({ length: n }, (_, i) => (
          <circle key={`${r}-${i}`} cx={3 + (depth * (i + 0.5)) / n} cy={y + (side * (r + 0.5)) / rows} r={2.9} className="fill-primary/70" />
        ));
      })}
    </svg>
  );
}

const plate = "size-14 rounded-md bg-ink";

export const DoorPicture = ({ doors, open }: { doors: LiftDoors; open: boolean }) => (
  <svg viewBox="0 0 48 48" className={plate} aria-hidden>
    <rect x={12} y={6} width={24} height={38} className="fill-electric" />
    <g transform="translate(12 6)">
      <LandingDoor doors={doors} w={24} h={38} open={open} />
    </g>
    <path d="M10 44V4H38V44M4 44H44" className="stroke-ink-foreground/60" fill="none" strokeWidth={1.2} />
  </svg>
);

export const MachinePicture = ({ machine }: { machine: LiftMachine }) => (
  <svg viewBox={machine === "GEARED" ? "-13 -24 46 46" : "-23 -24 46 46"} className={plate} aria-hidden>
    <path d="M0 -6V22" className="stroke-ink-foreground/70" strokeWidth={0.8} />
    <MachineSketch machine={machine} />
  </svg>
);
