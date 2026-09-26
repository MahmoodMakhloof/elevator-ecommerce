/**
 * What each kind of lift allows. The studio reads these from
 * GET /cabin/elevator-types, and the quote/design endpoints enforce them, so the
 * limits live in exactly one place. Sizes follow ISO 4190-1 nominal cars.
 */
export type ElevatorType = 'PASSENGER' | 'BED' | 'FREIGHT' | 'HOME';
export type DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING';
export const DOOR_OPENINGS: DoorOpening[] = ['CENTER', 'SIDE_2', 'SIDE_3', 'VERTICAL_BIPARTING', 'SWING'];

export interface ElevatorTypeProfile {
  code: ElevatorType;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  limits: {
    minWidthMm: number; maxWidthMm: number;
    minDepthMm: number; maxDepthMm: number;
    minHeightMm: number; maxHeightMm: number;
    maxDoors: number;
    minDoorWidthMm: number; maxDoorWidthMm: number;
    minDoorHeightMm: number; maxDoorHeightMm: number;
  };
  defaults: {
    widthMm: number; depthMm: number; heightMm: number;
    doorWidthMm: number; doorHeightMm: number;
    opening: DoorOpening; ratedLoadKg: number;
  };
  openings: DoorOpening[];
  loadSteps: number[];
  sizePresets: Array<{ code: string; name: string; nameAr: string; widthMm: number; depthMm: number; heightMm: number; ratedLoadKg: number }>;
  ordersEnabled: boolean;
}

/** Headroom a door leaf needs under the cabin ceiling (frame + header). */
export const DOOR_HEADROOM_MM = 100;

export const ELEVATOR_TYPES: ElevatorTypeProfile[] = [
  {
    code: 'PASSENGER',
    name: 'Passenger lift', nameAr: 'مصعد ركاب',
    description: 'Residential and commercial buildings', descriptionAr: 'المباني السكنية والتجارية',
    limits: { minWidthMm: 800, maxWidthMm: 2500, minDepthMm: 800, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 4, minDoorWidthMm: 700, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1100, depthMm: 1400, heightMm: 2300, doorWidthMm: 800, doorHeightMm: 2100, opening: 'CENTER', ratedLoadKg: 630 },
    openings: ['CENTER', 'SIDE_2', 'SIDE_3'],
    loadSteps: [320, 450, 630, 800, 1000, 1275, 1600, 2000],
    sizePresets: [
      { code: 'P630', name: '8 persons', nameAr: '٨ أشخاص', widthMm: 1100, depthMm: 1400, heightMm: 2300, ratedLoadKg: 630 },
      { code: 'P800', name: '10 persons', nameAr: '١٠ أشخاص', widthMm: 1350, depthMm: 1400, heightMm: 2300, ratedLoadKg: 800 },
      { code: 'P1000', name: '13 persons', nameAr: '١٣ شخصًا', widthMm: 1600, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1000 },
      { code: 'P1275', name: '17 persons', nameAr: '١٧ شخصًا', widthMm: 2000, depthMm: 1400, heightMm: 2400, ratedLoadKg: 1275 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'BED',
    name: 'Hospital / bed lift', nameAr: 'مصعد مستشفى / أسرّة',
    description: 'Deep cars for stretchers and hospital beds', descriptionAr: 'كابينة عميقة للنقالات وأسرّة المستشفيات',
    limits: { minWidthMm: 1000, maxWidthMm: 2000, minDepthMm: 2000, maxDepthMm: 3000, minHeightMm: 2100, maxHeightMm: 3000, maxDoors: 2, minDoorWidthMm: 900, maxDoorWidthMm: 1400, minDoorHeightMm: 2000, maxDoorHeightMm: 2700 },
    defaults: { widthMm: 1200, depthMm: 2300, heightMm: 2300, doorWidthMm: 1100, doorHeightMm: 2100, opening: 'SIDE_2', ratedLoadKg: 1275 },
    openings: ['SIDE_2', 'SIDE_3', 'CENTER'],
    loadSteps: [1275, 1600, 2000, 2500],
    sizePresets: [
      { code: 'B1275', name: 'Standard bed', nameAr: 'سرير قياسي', widthMm: 1200, depthMm: 2300, heightMm: 2300, ratedLoadKg: 1275 },
      { code: 'B1600', name: 'Bed + attendants', nameAr: 'سرير + مرافقين', widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: 'B2000', name: 'ICU bed', nameAr: 'سرير عناية مركزة', widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'FREIGHT',
    name: 'Freight / goods lift', nameAr: 'مصعد بضائع',
    description: 'Heavy-duty cars for goods, pallets and trolleys', descriptionAr: 'كابينة شديدة التحمل للبضائع والطبليات والعربات',
    limits: { minWidthMm: 1100, maxWidthMm: 4000, minDepthMm: 1400, maxDepthMm: 6000, minHeightMm: 2100, maxHeightMm: 3500, maxDoors: 2, minDoorWidthMm: 1000, maxDoorWidthMm: 3000, minDoorHeightMm: 2000, maxDoorHeightMm: 3200 },
    defaults: { widthMm: 1500, depthMm: 2700, heightMm: 2300, doorWidthMm: 1400, doorHeightMm: 2100, opening: 'SIDE_2', ratedLoadKg: 2000 },
    openings: ['SIDE_2', 'CENTER', 'VERTICAL_BIPARTING'],
    loadSteps: [1000, 1600, 2000, 2500, 3000, 4000, 5000],
    sizePresets: [
      { code: 'F1600', name: 'Light goods', nameAr: 'بضائع خفيفة', widthMm: 1400, depthMm: 2400, heightMm: 2300, ratedLoadKg: 1600 },
      { code: 'F2000', name: 'Pallet', nameAr: 'طبليات', widthMm: 1500, depthMm: 2700, heightMm: 2300, ratedLoadKg: 2000 },
      { code: 'F3000', name: 'Heavy goods', nameAr: 'بضائع ثقيلة', widthMm: 2000, depthMm: 3000, heightMm: 2500, ratedLoadKg: 3000 },
    ],
    ordersEnabled: true,
  },
  {
    code: 'HOME',
    name: 'Home lift', nameAr: 'مصعد منزلي',
    description: 'Compact lifts for villas and private homes', descriptionAr: 'مصاعد مدمجة للفيلات والمنازل الخاصة',
    limits: { minWidthMm: 700, maxWidthMm: 1400, minDepthMm: 700, maxDepthMm: 1600, minHeightMm: 2000, maxHeightMm: 2400, maxDoors: 3, minDoorWidthMm: 650, maxDoorWidthMm: 900, minDoorHeightMm: 1900, maxDoorHeightMm: 2200 },
    defaults: { widthMm: 1000, depthMm: 1250, heightMm: 2200, doorWidthMm: 800, doorHeightMm: 2000, opening: 'SWING', ratedLoadKg: 320 },
    openings: ['SWING', 'SIDE_2'],
    loadSteps: [150, 250, 320, 400],
    sizePresets: [
      { code: 'H250', name: '3 persons', nameAr: '٣ أشخاص', widthMm: 900, depthMm: 1100, heightMm: 2200, ratedLoadKg: 250 },
      { code: 'H320', name: '4 persons', nameAr: '٤ أشخاص', widthMm: 1000, depthMm: 1250, heightMm: 2200, ratedLoadKg: 320 },
      { code: 'H400', name: '5 persons', nameAr: '٥ أشخاص', widthMm: 1100, depthMm: 1400, heightMm: 2200, ratedLoadKg: 400 },
    ],
    ordersEnabled: true,
  },
];

export function profileFor(type?: string | null): ElevatorTypeProfile {
  return ELEVATOR_TYPES.find((t) => t.code === type) ?? ELEVATOR_TYPES[0];
}

export interface TypedDesignInput {
  elevatorType?: string | null;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Array<{ wall: string; offsetMm: number; widthMm: number; heightMm?: number; opening?: string }>;
}

/**
 * Why a design cannot be built as this type of lift, or null. Names the field
 * and the allowed range, because the message is shown to the customer verbatim.
 */
export function designProblem(input: TypedDesignInput): string | null {
  const p = profileFor(input.elevatorType);
  const l = p.limits;
  const range = (label: string, v: number, lo: number, hi: number) =>
    v < lo || v > hi ? `${p.name}: cabin ${label} must be between ${lo} and ${hi} mm (got ${v})` : null;
  const dims =
    range('width', input.widthMm, l.minWidthMm, l.maxWidthMm) ??
    range('depth', input.depthMm, l.minDepthMm, l.maxDepthMm) ??
    range('height', input.heightMm, l.minHeightMm, l.maxHeightMm);
  if (dims) return dims;
  const doors = input.doorPlacements ?? [];
  if (doors.length > l.maxDoors) return `${p.name}: at most ${l.maxDoors} doors (got ${doors.length})`;
  for (const d of doors) {
    if (d.widthMm < l.minDoorWidthMm || d.widthMm > l.maxDoorWidthMm)
      return `${p.name}: door width must be between ${l.minDoorWidthMm} and ${l.maxDoorWidthMm} mm (got ${d.widthMm})`;
    if (d.heightMm != null) {
      const maxH = Math.min(l.maxDoorHeightMm, input.heightMm - DOOR_HEADROOM_MM);
      if (d.heightMm < l.minDoorHeightMm || d.heightMm > maxH)
        return `${p.name}: door height must be between ${l.minDoorHeightMm} and ${maxH} mm (got ${d.heightMm})`;
    }
    if (d.opening && !p.openings.includes(d.opening as DoorOpening))
      return `${p.name}: door opening ${d.opening} is not available (choose ${p.openings.join(', ')})`;
  }
  return null;
}
