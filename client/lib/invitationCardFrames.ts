/**
 * Decorative card frames: transparent-centred SVGs (500×700) in /public, laid over the card
 * background and stretched to the artboard. They load as vector objects so they stay sharp.
 */

export type CardFrame = {
  id: string;
  label: string;
  /** What it suits, shown under the thumbnail. */
  occasion: string;
  src: string;
  /** Background that suits the frame, used when a design starts from it. */
  backdrop: string;
  /** Text colour that reads well with the frame. */
  ink: string;
  accent: string;
};

export const FRAME_NAME_PREFIX = "frame:";

/** Every frame SVG is drawn on this canvas. */
export const FRAME_VIEWBOX = { width: 500, height: 700 } as const;

export const CARD_FRAMES: CardFrame[] = [
  {
    id: "classic-gold",
    label: "Classic gold",
    occasion: "Weddings, galas",
    src: "/card_frame.svg",
    backdrop: "#fbf8f1",
    ink: "#3b3226",
    accent: "#a97c2f",
  },
  {
    id: "rose-garden",
    label: "Rose garden",
    occasion: "Weddings, showers",
    src: "/frames/rose-garden.svg",
    backdrop: "#fdf8f5",
    ink: "#5b3a3f",
    accent: "#c96f7a",
  },
  {
    id: "confetti",
    label: "Confetti",
    occasion: "Birthdays, parties",
    src: "/frames/confetti.svg",
    backdrop: "#fffdf7",
    ink: "#1f2a44",
    accent: "#f25f5c",
  },
  {
    id: "geometric",
    label: "Geometric",
    occasion: "Corporate, conferences",
    src: "/frames/geometric.svg",
    backdrop: "#ffffff",
    ink: "#1d3557",
    accent: "#2a9d8f",
  },
  {
    id: "art-deco",
    label: "Art deco",
    occasion: "Dinners, anniversaries",
    src: "/frames/art-deco.svg",
    backdrop: "#1b1a17",
    ink: "#f3ead8",
    accent: "#c9a46a",
  },
  {
    id: "string-lights",
    label: "String lights",
    occasion: "Holidays, evening parties",
    src: "/frames/string-lights.svg",
    backdrop: "#1f2433",
    ink: "#fdf3dc",
    accent: "#ffcf5c",
  },
];

export const DEFAULT_FRAME_ID = "classic-gold";

export function findFrame(id: string | null | undefined): CardFrame | undefined {
  return CARD_FRAMES.find((f) => f.id === id);
}
