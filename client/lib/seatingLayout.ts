/**
 * Seating floor geometry, in fixed "plan units".
 *
 * The floor is drawn as an SVG with a fixed viewBox, so the host's editor and the
 * guest's seat picker show the exact same arrangement at any screen width — the
 * whole plan scales together instead of tables keeping pixel sizes while their
 * percentage positions squeeze together.
 *
 * Stored positions (position_x / position_y, 0–100) are percentages of the floor
 * area below the stage strip: x of PLAN_W, y of FLOOR_H. That matches how layouts
 * were saved before, so existing arrangements keep their shape.
 */

export const PLAN_W = 800;
/** Strip at the top that holds the stage. */
export const FLOOR_TOP = 50;
/** Floor area tables are placed on (below the stage strip). */
export const FLOOR_H = 470;
export const PLAN_H = FLOOR_TOP + FLOOR_H;

export const SEAT_R = 9;
/** Centre-to-centre distance between neighbouring seats. */
const SEAT_PITCH = 24;
/** Clear space kept between table footprints. */
const TABLE_CLEARANCE = 8;

export type Point = { x: number; y: number };

export type TableGeometry =
  | { kind: "round"; w: number; h: number; tableR: number; seats: Point[] }
  | { kind: "rectangular"; w: number; h: number; tableW: number; tableH: number; seats: Point[] }
  | { kind: "grid"; w: number; h: number; headerH: number; seats: Point[] };

/** Footprint and seat centres (relative to the table centre) for one table. */
export function tableGeometry(
  shape: string,
  seatCount: number,
  rows?: number | null,
  columns?: number | null
): TableGeometry {
  const s = (shape ?? "").toLowerCase();
  const n = Math.max(seatCount, 1);

  if (s === "grid") {
    const cols = Math.max(1, columns ?? Math.ceil(Math.sqrt(n)));
    const r = Math.max(1, rows ?? Math.ceil(n / cols));
    const pad = 8;
    const headerH = 22;
    const w = cols * SEAT_PITCH + pad * 2;
    const h = r * SEAT_PITCH + pad * 2 + headerH;
    const seats = Array.from({ length: seatCount }, (_, i) => ({
      x: -w / 2 + pad + SEAT_PITCH / 2 + (i % cols) * SEAT_PITCH,
      y: -h / 2 + headerH + pad + SEAT_PITCH / 2 + Math.floor(i / cols) * SEAT_PITCH,
    }));
    return { kind: "grid", w, h, headerH, seats };
  }

  if (s === "rectangular") {
    // Banquet style: seats along both long sides.
    const top = Math.ceil(n / 2);
    const bottom = n - top;
    const tableW = Math.max(64, top * SEAT_PITCH + 16);
    const tableH = 34;
    const offset = tableH / 2 + SEAT_R + 5;
    const row = (count: number, y: number) =>
      Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * SEAT_PITCH, y }));
    const seats = [...row(top, -offset), ...row(bottom, offset)].slice(0, seatCount);
    return {
      kind: "rectangular",
      w: tableW + 4,
      h: (offset + SEAT_R) * 2 + 4,
      tableW,
      tableH,
      seats,
    };
  }

  // Round: seats orbit the table, starting at the top, clockwise.
  const orbit = Math.max(46, (n * SEAT_PITCH) / (2 * Math.PI));
  const tableR = orbit - 17;
  const seats = Array.from({ length: seatCount }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: orbit * Math.cos(a), y: orbit * Math.sin(a) };
  });
  const size = (orbit + SEAT_R) * 2 + 4;
  return { kind: "round", w: size, h: size, tableR, seats };
}

/** Stored percentage position → plan units (table centre). */
export function pctToPlan(xPct: number, yPct: number): Point {
  return { x: (xPct / 100) * PLAN_W, y: FLOOR_TOP + (yPct / 100) * FLOOR_H };
}

/** Plan units (table centre) → stored percentage position. */
export function planToPct(p: Point): Point {
  return { x: (p.x / PLAN_W) * 100, y: ((p.y - FLOOR_TOP) / FLOOR_H) * 100 };
}

/** Keep a table of size w×h fully on the floor. */
export function clampToFloor(p: Point, w: number, h: number): Point {
  const clampAxis = (v: number, min: number, max: number) =>
    min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v));
  return {
    x: clampAxis(p.x, w / 2, PLAN_W - w / 2),
    y: clampAxis(p.y, FLOOR_TOP + h / 2, PLAN_H - h / 2),
  };
}

export type TableFootprint = { x: number; y: number; w: number; h: number };

/** True when two table footprints (plan units, centred) are closer than the clearance. */
export function footprintsOverlap(a: TableFootprint, b: TableFootprint): boolean {
  const gapX = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
  const gapY = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
  return gapX < TABLE_CLEARANCE && gapY < TABLE_CLEARANCE;
}
