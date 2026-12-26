"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Minus, MoveVertical, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIFT_PERSONS, stopsOf, type LiftCapacity, type LiftDoors, type LiftMachine } from "@/lib/calculator/price";
import { floorsOf, type LiftBuilding } from "@/lib/calculator/wish";
import { arFloors, floorsWord, stopsAr } from "@/lib/calculator/words";
import { cn } from "@/lib/utils";

/* The drawing's own units; the picture scales with its box. */
const W = 320;
const H = 260;
const GROUND = 238;
/** Room over the tallest building for the machine and the hand that pulls the roof. */
const TOP = 46;
const WALL = { x: 94, w: 132 };
const SHAFT = { x: 143, w: 34 };
const CAR = { x: 147, w: 22 };
const ROPE = CAR.x + CAR.w / 2;
const storey = (floors: number) => Math.min(27, (GROUND - TOP) / stopsOf(floors));
/** As tall as a door is drawn, and the car behind it. */
const doorway = (h: number) => Math.max(3, Math.min(h - 4, 22));

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const at = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });
const leaf = "[transform-box:fill-box] transition-transform duration-300 ease-out motion-reduce:transition-none";

/** A landing door: a hinged leaf with a glass strip, or two panels that part. `open` shows the car behind it. */
export function LandingDoor({ doors, w, h, open }: { doors: LiftDoors; w: number; h: number; open: boolean }) {
  const line = "stroke-ink-foreground/60 fill-ink/70";
  if (doors === "SEMI_AUTOMATIC")
    return (
      <g className={cn(leaf, "origin-left")} style={{ transform: open ? "scaleX(0.16)" : undefined }}>
        <rect width={w} height={h} className={line} strokeWidth={0.8} />
        {h > 9 ? (
          <>
            <rect x={w * 0.4} y={h * 0.2} width={w * 0.2} height={h * 0.42} className="fill-ink-foreground/50" />
            <rect x={w * 0.8} y={h * 0.48} width={w * 0.07} height={h * 0.18} className="fill-ink-foreground/80" />
          </>
        ) : null}
      </g>
    );
  return (
    <>
      {[0, 1].map((side) => (
        <g key={side} className={cn(leaf, side ? "origin-right" : "origin-left")} style={{ transform: open ? "scaleX(0.14)" : undefined }}>
          <rect x={(side * w) / 2} width={w / 2} height={h} className={line} strokeWidth={0.8} />
        </g>
      ))}
    </>
  );
}

/** The machine over the shaft, drawn around the rope at 0,0: a motor behind a gearbox, or one flat disc. */
export function MachineSketch({ machine }: { machine: LiftMachine }) {
  const steel = "fill-ink-foreground/25 stroke-ink-foreground/70";
  return machine === "GEARED" ? (
    <g strokeWidth={0.8}>
      <rect x={13} y={-14} width={14} height={9} rx={1.5} className={steel} />
      {[16.5, 20, 23.5].map((x) => (
        <path key={x} d={`M${x} -13v7`} className="stroke-ink-foreground/50" />
      ))}
      <rect x={4} y={-16} width={9} height={13} rx={1} className={steel} />
      <circle cy={-9} r={6} className="fill-ink stroke-ink-foreground" />
      <circle cy={-9} r={1.6} className="fill-ink-foreground" />
      <path d="M-8 -1.5H28" className="stroke-ink-foreground/60" />
    </g>
  ) : (
    <g strokeWidth={0.8}>
      <circle cy={-10} r={8.5} className={steel} />
      <circle cy={-10} r={5.6} className="fill-ink stroke-ink-foreground" />
      <circle cy={-10} r={2} className="fill-ink-foreground" />
      <path d="M-9 -1.5H9" className="stroke-ink-foreground/60" />
    </g>
  );
}

/** One storey's front, from its floor line up (y 0 is its ceiling). */
function Storey({ building, ground, h }: { building: LiftBuilding; ground: boolean; h: number }) {
  const glass = "fill-ink-foreground/20";
  const sides = [WALL.x + 5, SHAFT.x + SHAFT.w + 5];
  const w = 39;
  let front: React.ReactNode;
  if (h < 11) front = sides.map((x) => <rect key={x} x={x + 3} y={h * 0.25} width={w - 6} height={h * 0.45} className={glass} />);
  else if (ground)
    front = (
      <>
        <rect x={sides[0] + (building === "RESIDENTIAL" || building === "VILLA" ? 12 : 0)} y={h * 0.26} width={building === "RESIDENTIAL" || building === "VILLA" ? 14 : w} height={h * 0.74} className={glass} />
        <rect x={sides[1]} y={h * 0.34} width={w} height={h * (building === "VILLA" ? 0.36 : 0.66)} className={glass} />
      </>
    );
  else if (building === "RESIDENTIAL")
    front = sides.map((x, i) => (
      <g key={x}>
        <rect x={x + 3} y={h * 0.22} width={13} height={h * 0.42} className={glass} />
        <rect x={x + 23} y={h * 0.22} width={13} height={h * 0.42} className={glass} />
        {/* The balcony, on the outer window. */}
        <rect x={i ? x + 21 : x + 1} y={h * 0.56} width={17} height={h * 0.24} className="fill-ink stroke-ink-foreground/40" strokeWidth={0.7} />
      </g>
    ));
  else if (building === "VILLA")
    front = sides.map((x) => (
      <g key={x}>
        <rect x={x + 5} y={h * 0.22} width={29} height={h * 0.5} className={glass} />
        <path d={`M${x + 19.5} ${h * 0.22}v${h * 0.5}`} className="stroke-ink" strokeWidth={1.2} />
      </g>
    ));
  else
    front = sides.map((x) => (
      <g key={x}>
        <rect x={x} y={h * 0.2} width={w} height={h * 0.52} className={glass} />
        <path d={`M${x + 13} ${h * 0.2}v${h * 0.52}M${x + 26} ${h * 0.2}v${h * 0.52}`} className="stroke-ink" strokeWidth={1.2} />
      </g>
    ));
  return (
    <>
      <rect x={WALL.x} width={WALL.w} height={h} className="fill-ink-foreground/5 stroke-ink-foreground/25" strokeWidth={0.8} />
      {front}
    </>
  );
}

/**
 * The visitor's building, drawn as he describes it. Its roof is pulled up or down to change the floors (the buttons and
 * the arrow keys do the same), and pressing a floor brings the car to it. The doors, the machine and the cabin's size
 * are the ones he chose.
 */
export function LiftDrawing({
  building,
  floors,
  capacity,
  doors,
  machine,
  onFloors,
  note,
}: {
  building: LiftBuilding;
  floors: number;
  /** null: a lift already there, which nothing is chosen for. */
  capacity: LiftCapacity | null;
  doors: LiftDoors;
  machine: LiftMachine;
  onFloors: (floors: number) => void;
  /** Under the count: what one floor more costs. */
  note?: React.ReactNode;
}) {
  const clip = useId();
  const svg = useRef<SVGSVGElement>(null);
  const { min, max } = floorsOf(building);
  const h = storey(floors);
  const roof = GROUND - stopsOf(floors) * h;
  const floorLine = (i: number) => GROUND - i * h;
  const door = doorway(h);

  // The car: where it stands, how long it takes to get there, and whether it has arrived.
  const [car, setCar] = useState({ at: floors, ms: 0, open: true });
  const stands = useRef(floors);
  const timers = useRef<number[]>([]);
  const ride = (to: number) => {
    timers.current.forEach(window.clearTimeout);
    const from = stands.current;
    stands.current = to;
    if (calm()) return setCar({ at: to, ms: 0, open: true });
    // The doors close, the car goes, the doors open there.
    const ms = Math.min(1300, 260 + 90 * Math.abs(to - from));
    setCar((c) => ({ ...c, open: false }));
    timers.current = [
      window.setTimeout(() => setCar({ at: to, ms, open: false }), 200),
      window.setTimeout(() => setCar({ at: to, ms, open: true }), 200 + ms),
    ];
  };
  const built = useRef(floors);
  useEffect(() => {
    if (built.current === floors) return;
    built.current = floors;
    ride(floors);
  }, [floors]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);

  // The hand on the roof.
  const [pulled, setPulled] = useState(false);
  const hand = useRef<{ y: number; floors: number } | null>(null);
  const set = (n: number) => {
    setPulled(true);
    onFloors(Math.min(max, Math.max(min, n)));
  };
  const pull = (y: number) => {
    const held = hand.current;
    const box = svg.current?.getBoundingClientRect();
    if (!held || !box) return;
    // The roof stays under the finger: a floor is as far as it is drawn, and never too fine to stop at.
    for (;;) {
      const step = Math.max(9, storey(held.floors) * (box.height / H));
      const way = Math.sign(held.y - y);
      if (Math.abs(held.y - y) < step || held.floors + way < min || held.floors + way > max) break;
      held.floors += way;
      held.y -= way * step;
    }
    if (held.floors !== floors) set(held.floors);
  };
  const keys: Record<string, number> = { ArrowUp: floors + 1, ArrowDown: floors - 1, PageUp: floors + 5, PageDown: floors - 5, Home: min, End: max };

  return (
    <div className="relative mx-auto max-w-md">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" aria-hidden>
        <clipPath id={clip}>
          <rect x={SHAFT.x} y={roof} width={SHAFT.w} height={GROUND + 8 - roof} />
        </clipPath>

        {/* The ground, and the pit under it. */}
        <path d={`M14 ${GROUND}H306`} className="stroke-ink-foreground/40" strokeWidth={1} />
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d={`M${20 + i * 12} ${GROUND + 1}l-5 6`} className="stroke-ink-foreground/20" strokeWidth={0.8} />
        ))}

        {Array.from({ length: stopsOf(floors) }, (_, i) => (
          <g key={i} className="transition-transform duration-300 ease-out motion-reduce:transition-none" style={at(0, floorLine(i) - h)}>
            <g className="lift-storey">
              <Storey building={building} ground={i === 0} h={h} />
            </g>
          </g>
        ))}

        <rect x={SHAFT.x} y={roof} width={SHAFT.w} height={GROUND + 8 - roof} className="fill-ink stroke-ink-foreground/40" strokeWidth={0.8} />
        <g clipPath={`url(#${clip})`}>
          {[SHAFT.x + 2, CAR.x + CAR.w + 2].map((x) => (
            <path key={x} d={`M${x} 0V${H}`} className="stroke-ink-foreground/25" strokeWidth={0.8} />
          ))}
          {/* The counterweight goes the other way. */}
          <g style={{ ...at(0, floorLine(floors - car.at)), transition: `transform ${car.ms}ms cubic-bezier(.45,.05,.35,1)` }}>
            <path d={`M174.2 ${-door}V-400`} className="stroke-ink-foreground/50" strokeWidth={0.7} />
            <rect x={172.4} y={-door} width={3.6} height={door} className="fill-ink-foreground/60" />
          </g>
          <g style={{ ...at(CAR.x, floorLine(car.at)), transition: `transform ${car.ms}ms cubic-bezier(.45,.05,.35,1)` }}>
            <path d={`M${CAR.w / 2} ${-door}V-400`} className="stroke-ink-foreground/80" strokeWidth={1} />
            <rect y={-door} width={CAR.w} height={door} className="fill-electric" />
            {door > 13 && capacity ? (
              <text x={CAR.w / 2} y={-door / 2 + 4} textAnchor="middle" className="fill-electric-foreground text-xs font-bold">
                {LIFT_PERSONS[capacity]}
              </text>
            ) : null}
          </g>
        </g>
        {Array.from({ length: stopsOf(floors) }, (_, i) => (
          <g key={i} className="transition-transform duration-300 ease-out motion-reduce:transition-none" style={at(CAR.x, floorLine(i) - door)}>
            <LandingDoor doors={doors} w={CAR.w} h={door} open={car.open && car.at === i} />
          </g>
        ))}

        {/* The roof: its machine room, and the sign that it can be pulled. */}
        <g className="transition-transform duration-300 ease-out motion-reduce:transition-none" style={at(0, roof)}>
          <path d={`M${WALL.x - 4} 0H${WALL.x + WALL.w + 4}`} className="stroke-ink-foreground" strokeWidth={2} />
          <path d="M146 0V-22H192V0" className="fill-ink-foreground/5 stroke-ink-foreground/40" strokeWidth={0.8} />
          <g key={machine} className="calc-reveal">
            <g style={at(ROPE, 0)}>
              <MachineSketch machine={machine} />
            </g>
          </g>
          {building === "HOSPITAL" ? <path d="M209 -17v12M203 -11h12" className="stroke-ink-foreground/80" strokeWidth={3.4} /> : null}
        </g>

        {/* What is counted and priced is the stops, one more than the floors. */}
        <g className="stroke-ink-foreground/40" strokeWidth={0.8}>
          <path d={`M238 ${roof + h}H248M243 ${roof + h}V${GROUND}`} />
        </g>
        <text x={253} y={(roof + h + GROUND) / 2 + 4} textAnchor="end" style={{ direction: "rtl" }} className="fill-ink-foreground/80 text-xs font-medium">
          {stopsAr(stopsOf(floors))}
        </text>

        {Array.from({ length: stopsOf(floors) }, (_, i) => (
          <rect key={i} x={WALL.x} y={floorLine(i) - h} width={WALL.w} height={h} fill="transparent" className="cursor-pointer" onClick={() => ride(i)} />
        ))}
      </svg>

      <div
        role="slider"
        tabIndex={0}
        aria-label="عدد الأدوار فوق الأرضي"
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={floors}
        aria-valuetext={`${arFloors(floors)}، ${stopsAr(stopsOf(floors))} بالأرضي`}
        onKeyDown={(e) => {
          if (!(e.key in keys)) return;
          e.preventDefault();
          set(keys[e.key]);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          hand.current = { y: e.clientY, floors };
        }}
        onPointerMove={(e) => pull(e.clientY)}
        onPointerUp={() => (hand.current = null)}
        onPointerCancel={() => (hand.current = null)}
        className="focus-ring absolute h-11 cursor-ns-resize touch-none rounded-md transition-[top] duration-300 ease-out motion-reduce:transition-none"
        style={{ top: `calc(${(roof / H) * 100}% - 2.25rem)`, left: `${(WALL.x / W) * 100}%`, width: `${(WALL.w / W) * 100}%` }}
      >
        <span className={cn("absolute left-1 top-0 flex size-8 items-center justify-center rounded-full bg-electric text-electric-foreground", !pulled && "lift-pull")}>
          <MoveVertical className="size-4" />
        </span>
      </div>

      <div className="absolute inset-y-0 left-0 flex w-[27%] flex-col items-center justify-center gap-2 text-center">
        <Button type="button" variant="outline" size="icon" aria-label="دور زيادة" disabled={floors >= max} onClick={() => set(floors + 1)} className="border-ink-foreground/30 bg-transparent text-ink-foreground hover:bg-ink-foreground/10">
          <Plus className="size-4" />
        </Button>
        <p className="leading-none">
          <b key={floors} className="calc-tick block text-3xl font-bold tabular-nums">
            {floors}
          </b>
          <span className="mt-1 block text-xs text-ink-foreground/80">{floorsWord(floors)}</span>
        </p>
        <Button type="button" variant="outline" size="icon" aria-label="دور أقل" disabled={floors <= min} onClick={() => set(floors - 1)} className="border-ink-foreground/30 bg-transparent text-ink-foreground hover:bg-ink-foreground/10">
          <Minus className="size-4" />
        </Button>
        {note}
      </div>
    </div>
  );
}
