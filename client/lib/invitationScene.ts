/**
 * The card's backdrop: what guests see behind the envelope and the card on their invitation
 * page, all the way down. Saved inside the card document (`scene`), so it needs no extra API.
 */
export type CardScene = {
  /** Uploaded photo URL; null for a plain colour. */
  image: string | null;
  /** Colour behind the photo, or the whole backdrop when there is no photo. */
  color: string;
  /** Darkening over the photo, 0–0.7, so the card and text stand out. */
  dim: number;
};

export const DEFAULT_SCENE: CardScene = { image: null, color: "#f6f3ee", dim: 0.25 };

export const SCENE_COLORS = ["#f6f3ee", "#efe6da", "#e8eef3", "#f3e6e8", "#e7efe4", "#1f2433", "#1b1a17", "#3b2a2f"];

export function parseScene(value: unknown): CardScene | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<CardScene>;
  return {
    image: typeof v.image === "string" && v.image ? v.image : null,
    color: typeof v.color === "string" && v.color ? v.color : DEFAULT_SCENE.color,
    dim: typeof v.dim === "number" ? Math.min(0.7, Math.max(0, v.dim)) : DEFAULT_SCENE.dim,
  };
}

/** A scene that changes nothing from the plain page isn't worth drawing. */
export function isDefaultScene(scene: CardScene | null | undefined) {
  return !scene || (!scene.image && scene.color.toLowerCase() === DEFAULT_SCENE.color);
}

/** Whether text placed straight on the backdrop should be light. */
export function sceneIsDark(scene: CardScene | null | undefined) {
  if (!scene) return false;
  if (scene.image) return scene.dim >= 0.35;
  const hex = scene.color.replace("#", "");
  if (hex.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5;
}
