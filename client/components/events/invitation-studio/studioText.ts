import { format, parseISO, subDays } from "date-fns";
import type { EventResponse } from "@/lib/api/eventsApi";
import { formatEventTimeRange } from "@/lib/eventDateTime";
import { CARD_ARTBOARD } from "@/lib/invitationCardDocument";
import type { FabricCanvas, FabricObject } from "./types";

/* ------------------------------------------------------------ linked text */

export type EventField = "name" | "date" | "time" | "venue" | "message" | "rsvp";

export const EVENT_FIELDS: { id: EventField; label: string }[] = [
  { id: "name", label: "Event name" },
  { id: "date", label: "Date" },
  { id: "time", label: "Time" },
  { id: "venue", label: "Venue" },
  { id: "message", label: "Message" },
  { id: "rsvp", label: "RSVP line" },
];

/** Linked text objects carry `name: "event:<field>"`; it is saved with the card. */
const LINK_PREFIX = "event:";

export function linkName(field: EventField) {
  return `${LINK_PREFIX}${field}`;
}

export function linkedField(obj: FabricObject | null | undefined): EventField | null {
  const name = obj?.name;
  if (typeof name !== "string" || !name.startsWith(LINK_PREFIX)) return null;
  const field = name.slice(LINK_PREFIX.length) as EventField;
  return EVENT_FIELDS.some((f) => f.id === field) ? field : null;
}

export function eventFieldLabel(field: EventField) {
  return EVENT_FIELDS.find((f) => f.id === field)?.label ?? field;
}

export function eventFieldText(event: EventResponse, field: EventField): string {
  const d = event.event_date ? parseISO(event.event_date) : null;
  const valid = d && !Number.isNaN(d.getTime());
  switch (field) {
    case "name":
      return event.name || "Your event";
    case "date":
      return valid ? format(d, "EEEE, d MMMM yyyy") : "Date to be announced";
    case "time":
      return formatEventTimeRange(event.start_time, event.end_time) || "Time to be announced";
    case "venue":
      return event.location || "Venue to be announced";
    case "message":
      return event.message || "We would love for you to join us.";
    case "rsvp":
      return valid ? `KINDLY REPLY BY ${format(subDays(d, 7), "d MMMM").toUpperCase()}` : "KINDLY REPLY";
  }
}

/** Bring linked text in line with the event's current details. Returns true if anything changed. */
export function refreshLinkedText(canvas: FabricCanvas, event: EventResponse): boolean {
  let changed = false;
  canvas.getObjects().forEach((o: FabricObject) => {
    const field = linkedField(o);
    if (!field) return;
    const next = eventFieldText(event, field);
    if (o.text !== next) {
      o.set({ text: next });
      changed = true;
    }
  });
  return changed;
}

/* ------------------------------------------------------------ text styles */

export type TextRole = "heading" | "subheading" | "body";

type TextStyle = {
  fontFamily: string;
  fontSize: number;
  fontWeight?: string;
  fontStyle?: "normal" | "italic";
  charSpacing?: number;
  lineHeight?: number;
  /** Box width as a share of the card width. */
  widthShare: number;
};

export const ROLE_STYLE: Record<TextRole, TextStyle> = {
  heading: { fontFamily: "Playfair Display", fontSize: 88, fontWeight: "500", widthShare: 0.8, lineHeight: 1.05 },
  subheading: { fontFamily: "DM Sans", fontSize: 44, fontWeight: "600", widthShare: 0.7 },
  body: { fontFamily: "DM Sans", fontSize: 30, fontWeight: "400", widthShare: 0.7, lineHeight: 1.35 },
};

export const FIELD_STYLE: Record<EventField, TextStyle> = {
  name: { fontFamily: "Cormorant Garamond", fontSize: 96, fontWeight: "500", fontStyle: "italic", widthShare: 0.78, lineHeight: 1 },
  date: { fontFamily: "Cormorant Garamond", fontSize: 48, fontWeight: "600", widthShare: 0.8 },
  time: { fontFamily: "Montserrat", fontSize: 24, fontWeight: "500", charSpacing: 220, widthShare: 0.8 },
  venue: { fontFamily: "Cormorant Garamond", fontSize: 38, fontWeight: "500", widthShare: 0.7, lineHeight: 1.3 },
  message: { fontFamily: "Cormorant Garamond", fontSize: 32, fontStyle: "italic", widthShare: 0.66, lineHeight: 1.4 },
  rsvp: { fontFamily: "Montserrat", fontSize: 20, fontWeight: "500", charSpacing: 300, widthShare: 0.8 },
};

export type FontPairing = {
  id: string;
  name: string;
  heading: { fontFamily: string; fontStyle?: "normal" | "italic"; fontWeight?: string };
  body: { fontFamily: string; fontWeight?: string };
};

export const FONT_PAIRINGS: FontPairing[] = [
  { id: "evening", name: "Evening", heading: { fontFamily: "Cormorant Garamond", fontStyle: "italic", fontWeight: "600" }, body: { fontFamily: "Montserrat", fontWeight: "500" } },
  { id: "garden", name: "Garden", heading: { fontFamily: "Great Vibes" }, body: { fontFamily: "DM Sans" } },
  { id: "classic", name: "Classic", heading: { fontFamily: "Playfair Display", fontStyle: "italic" }, body: { fontFamily: "DM Sans" } },
  { id: "modern", name: "Modern", heading: { fontFamily: "DM Sans", fontWeight: "700" }, body: { fontFamily: "DM Sans" } },
  { id: "royal", name: "Royal", heading: { fontFamily: "Cinzel", fontWeight: "600" }, body: { fontFamily: "Lora" } },
  { id: "playful", name: "Playful", heading: { fontFamily: "Pacifico" }, body: { fontFamily: "Quicksand", fontWeight: "500" } },
];

/* ------------------------------------------------------------ helpers */

export function isTextObject(obj: FabricObject | null | undefined) {
  return Boolean(obj && (obj.type === "textbox" || obj.type === "i-text" || obj.type === "text"));
}

/** Pick light or dark text for a background colour. */
export function contrastText(bg: string) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(bg);
  if (!m) return "#0f172a";
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.5 ? "#f5ecdc" : "#0f172a";
}

/** Distinct hex colours already used on the card (background first). */
export function cardPalette(canvas: FabricCanvas | null, bg: string, max = 8): string[] {
  const seen = new Set<string>();
  const add = (c: unknown) => {
    if (typeof c !== "string") return;
    const hex = c.trim().toLowerCase();
    if (/^#([\da-f]{3}|[\da-f]{6})$/.test(hex)) seen.add(hex);
  };
  add(bg);
  canvas?.getObjects().forEach((o: FabricObject) => {
    add(o.fill);
    add(o.stroke);
  });
  return [...seen].slice(0, max);
}

/* ------------------------------------------------------------ card sizes */

export const CARD_SIZES = [
  { id: "portrait", label: "Portrait card", hint: "5 × 7", width: CARD_ARTBOARD.width, height: CARD_ARTBOARD.height },
  { id: "square", label: "Square", hint: "Social post", width: 1080, height: 1080 },
  { id: "story", label: "Story", hint: "Phone screen", width: 1080, height: 1920 },
  { id: "landscape", label: "Landscape card", hint: "7 × 5", width: 1528, height: 1080 },
] as const;

export function cardSizeLabel(w: number, h: number) {
  return CARD_SIZES.find((s) => s.width === w && s.height === h)?.label ?? `Custom ${w} × ${h}`;
}
