import { CARD_ARTBOARD } from "@/lib/invitationCardDocument";
import {
  patternDataUrl,
  type PatternItem,
} from "@/lib/invitationCardPatterns";
import { stickerSrc, type StickerItem } from "@/lib/invitationCardStickers";
import { FRAME_NAME_PREFIX, type CardFrame } from "@/lib/invitationCardFrames";

/** eslint-disable @typescript-eslint/no-explicit-any — Fabric instances are dynamic-imported */

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load pattern: ${src.slice(0, 64)}`));
    img.src = src;
  });
}

/**
 * Pattern tiles are tiny SVGs; `createPattern` rasterizes them at their intrinsic
 * size, so any view rendered above 1× (retina, guest full view) upscales a bitmap
 * and blurs. Rasterize at PATTERN_RES× and scale back down via patternTransform.
 */
const PATTERN_RES = 4;

function rasterizePatternImage(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const c = document.createElement("canvas");
  c.width = Math.round(w * PATTERN_RES);
  c.height = Math.round(h * PATTERN_RES);
  c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

async function createSharpPattern(dataUrl: string) {
  const { Pattern } = await import("fabric");
  const img = await loadHtmlImage(dataUrl);
  return new Pattern({
    source: rasterizePatternImage(img),
    repeat: "repeat",
    patternTransform: [1 / PATTERN_RES, 0, 0, 1 / PATTERN_RES, 0, 0],
  });
}

function isLowResSvgPattern(fill: any): boolean {
  if (!fill || fill.type !== "pattern" || fill.patternTransform) return false;
  const src = fill.source?.src;
  return typeof src === "string" && src.startsWith("data:image/svg");
}

/**
 * Upgrade patterns from older saves (raw SVG tile sources) to high-res tiles and
 * disable object caching on pattern-filled objects (full-bleed caches exceed
 * Fabric's size cap and get downscaled). Call after loadFromJSON.
 */
export async function sharpenCanvasPatterns(canvas: any): Promise<void> {
  if (!canvas) return;
  if (isLowResSvgPattern(canvas.backgroundColor)) {
    try {
      canvas.backgroundColor = await createSharpPattern(canvas.backgroundColor.source.src);
    } catch {
      /* keep original */
    }
  }
  const visit = async (objects: any[]) => {
    for (const obj of objects) {
      if (obj?.fill?.type === "pattern") {
        if (isLowResSvgPattern(obj.fill)) {
          try {
            obj.set("fill", await createSharpPattern(obj.fill.source.src));
          } catch {
            /* keep original */
          }
        }
        obj.set({ objectCaching: false, dirty: true });
      }
      if (typeof obj?.getObjects === "function") await visit(obj.getObjects());
    }
  };
  await visit(canvas.getObjects?.() ?? []);
}

/** Apply a repeating pattern as the canvas background (with solid backdrop). */
export async function applyPatternToCanvasBackground(
  canvas: any,
  pattern: PatternItem,
  opts?: { color?: string; opacity?: number; backdrop?: string }
) {
  const backdrop = opts?.backdrop ?? pattern.backdrop;
  const dataUrl = patternDataUrl(pattern, opts?.color, opts?.opacity);
  canvas.backgroundColor = await createSharpPattern(dataUrl);
  canvas.__patternBackdrop = backdrop;
  canvas.requestRenderAll();
}

/** Apply pattern as fill on the active object (or a full-bleed underlay rect). */
export async function applyPatternFill(
  target: any,
  pattern: PatternItem,
  opts?: { color?: string; opacity?: number }
) {
  const dataUrl = patternDataUrl(pattern, opts?.color, opts?.opacity);
  target.set({ fill: await createSharpPattern(dataUrl), objectCaching: false });
  target.setCoords?.();
}

/** Full-bleed patterned underlay (locked) behind existing objects. */
export async function addPatternUnderlay(
  canvas: any,
  pattern: PatternItem,
  opts?: { color?: string; opacity?: number; backdrop?: string }
) {
  const { Rect } = await import("fabric");
  const dataUrl = patternDataUrl(pattern, opts?.color, opts?.opacity);
  const fill = await createSharpPattern(dataUrl);
  const underlay = new Rect({
    left: 0,
    top: 0,
    width: CARD_ARTBOARD.width,
    height: CARD_ARTBOARD.height,
    fill,
    objectCaching: false,
    selectable: false,
    evented: false,
    name: `pattern:${pattern.id}`,
  });
  const bg = new Rect({
    left: 0,
    top: 0,
    width: CARD_ARTBOARD.width,
    height: CARD_ARTBOARD.height,
    fill: opts?.backdrop ?? pattern.backdrop,
    selectable: false,
    evented: false,
    name: `pattern-backdrop:${pattern.id}`,
  });
  canvas.insertAt(0, bg);
  canvas.insertAt(1, underlay);
  canvas.backgroundColor = opts?.backdrop ?? pattern.backdrop;
  canvas.requestRenderAll();
  return underlay;
}

export async function createStickerObject(sticker: StickerItem) {
  const { loadSVGFromURL, util, Group, FabricImage } = await import("fabric");
  const url = stickerSrc(sticker);

  let obj: any;
  try {
    const parsed = await loadSVGFromURL(url);
    const objects = (parsed.objects || []).filter(Boolean) as object[];
    if (objects.length === 0) {
      throw new Error("SVG produced no objects");
    }
    if (typeof util.groupSVGElements === "function") {
      obj = util.groupSVGElements(objects as any[], parsed.options);
    } else if (objects.length === 1) {
      obj = objects[0];
    } else {
      obj = new Group(objects as any[], {
        ...parsed.options,
      });
    }
  } catch {
    obj = await FabricImage.fromURL(url, { crossOrigin: "anonymous" });
  }

  obj.set({
    name: `sticker:${sticker.id}`,
    left: CARD_ARTBOARD.width / 2,
    top: CARD_ARTBOARD.height / 2,
    originX: "center",
    originY: "center",
  });

  const maxSide = Math.max(obj.width || 1, obj.height || 1);
  if (maxSide > 0) {
    obj.scale(160 / maxSide);
  }
  obj.setCoords?.();
  return obj;
}

/** The frame on the card, if any. */
export function findFrameObject(canvas: any): any | null {
  return canvas.getObjects().find((o: any) => typeof o.name === "string" && o.name.startsWith(FRAME_NAME_PREFIX)) ?? null;
}

/**
 * Put a frame over the card background (replacing any frame already there), stretched to the
 * artboard. Pass null to remove the frame. It sits just above background patterns, is locked,
 * and only its drawn parts can be clicked, so the card underneath stays easy to work with.
 */
export async function applyFrame(canvas: any, frame: CardFrame | null, width: number, height: number) {
  canvas
    .getObjects()
    .filter((o: any) => typeof o.name === "string" && o.name.startsWith(FRAME_NAME_PREFIX))
    .forEach((o: any) => canvas.remove(o));
  if (!frame) {
    canvas.requestRenderAll();
    return null;
  }

  const { loadSVGFromURL, util } = await import("fabric");
  const parsed = await loadSVGFromURL(frame.src);
  const objects = (parsed.objects || []).filter(Boolean) as any[];
  if (objects.length === 0) throw new Error("Frame SVG produced no objects");
  const group = util.groupSVGElements(objects, parsed.options) as any;

  const vbW = Number(parsed.options?.width) || 500;
  const vbH = Number(parsed.options?.height) || 700;
  const sx = width / vbW;
  const sy = height / vbH;
  // The group's box is the drawing's bounds in SVG units; map it onto the artboard.
  group.set({
    originX: "left",
    originY: "top",
    left: (group.left ?? 0) * sx,
    top: (group.top ?? 0) * sy,
    scaleX: sx,
    scaleY: sy,
    name: `${FRAME_NAME_PREFIX}${frame.id}`,
    perPixelTargetFind: true,
  });
  setObjectLocked(group, true);
  group.setCoords();

  const backdrops = canvas.getObjects().filter((o: any) => typeof o.name === "string" && o.name.startsWith(BACKDROP_PREFIX)).length;
  canvas.insertAt(backdrops, group);
  canvas.requestRenderAll();
  return group;
}

export function cloneObjectJson(obj: any): Record<string, unknown> {
  return obj.toObject(["name"]) as Record<string, unknown>;
}

export async function objectFromJson(json: Record<string, unknown>) {
  const { util } = await import("fabric");
  const enliven = util.enlivenObjects as (
    objects: unknown[]
  ) => Promise<any[]>;
  const [obj] = await enliven([json]);
  return obj;
}

export function applyShadow(
  obj: any,
  opts: { enabled: boolean; blur: number; offsetX: number; offsetY: number; color: string }
) {
  if (!opts.enabled) {
    obj.set("shadow", null);
    return;
  }
  obj.set("shadow", {
    color: opts.color,
    blur: opts.blur,
    offsetX: opts.offsetX,
    offsetY: opts.offsetY,
  });
}

/** The card's size: the canvas element is the board scaled by the zoom. */
function boardSizeOf(canvas: any): { width: number; height: number } {
  const zoom = canvas?.getZoom?.() || 1;
  return {
    width: (canvas?.getWidth?.() ?? canvas?.width ?? CARD_ARTBOARD.width * zoom) / zoom,
    height: (canvas?.getHeight?.() ?? canvas?.height ?? CARD_ARTBOARD.height * zoom) / zoom,
  };
}

export function alignObjects(
  canvas: any,
  mode: "left" | "center" | "right" | "top" | "middle" | "bottom"
) {
  const active = canvas.getActiveObject();
  if (!active) return;

  const targets =
    active.type === "activeselection" || active.type === "activeSelection"
      ? active.getObjects()
      : [active];

  if (targets.length === 1) {
    const o = targets[0];
    const bound = o.getBoundingRect();
    switch (mode) {
      case "left":
        o.set({ left: o.left - bound.left });
        break;
      case "center":
        o.set({ left: o.left + (CARD_ARTBOARD.width / 2 - (bound.left + bound.width / 2)) });
        break;
      case "right":
        o.set({ left: o.left + (CARD_ARTBOARD.width - (bound.left + bound.width)) });
        break;
      case "top":
        o.set({ top: o.top - bound.top });
        break;
      case "middle":
        o.set({ top: o.top + (CARD_ARTBOARD.height / 2 - (bound.top + bound.height / 2)) });
        break;
      case "bottom":
        o.set({ top: o.top + (CARD_ARTBOARD.height - (bound.top + bound.height)) });
        break;
    }
    o.setCoords();
    canvas.requestRenderAll();
    return;
  }

  const bounds = targets.map((o: any) => o.getBoundingRect());
  const minL = Math.min(...bounds.map((b: any) => b.left));
  const maxR = Math.max(...bounds.map((b: any) => b.left + b.width));
  const minT = Math.min(...bounds.map((b: any) => b.top));
  const maxB = Math.max(...bounds.map((b: any) => b.top + b.height));
  const midX = (minL + maxR) / 2;
  const midY = (minT + maxB) / 2;

  targets.forEach((o: any, i: number) => {
    const b = bounds[i];
    switch (mode) {
      case "left":
        o.set({ left: o.left + (minL - b.left) });
        break;
      case "center":
        o.set({ left: o.left + (midX - (b.left + b.width / 2)) });
        break;
      case "right":
        o.set({ left: o.left + (maxR - (b.left + b.width)) });
        break;
      case "top":
        o.set({ top: o.top + (minT - b.top) });
        break;
      case "middle":
        o.set({ top: o.top + (midY - (b.top + b.height / 2)) });
        break;
      case "bottom":
        o.set({ top: o.top + (maxB - (b.top + b.height)) });
        break;
    }
    o.setCoords();
  });
  canvas.requestRenderAll();
}

export function distributeObjects(canvas: any, axis: "horizontal" | "vertical") {
  const active = canvas.getActiveObject();
  if (!active || (active.type !== "activeselection" && active.type !== "activeSelection")) {
    return;
  }
  const targets = active.getObjects().slice() as any[];
  if (targets.length < 3) return;

  if (axis === "horizontal") {
    targets.sort((a, b) => a.getBoundingRect().left - b.getBoundingRect().left);
    const first = targets[0].getBoundingRect();
    const last = targets[targets.length - 1].getBoundingRect();
    const span = last.left + last.width - first.left;
    const totalW = targets.reduce((s, o) => s + o.getBoundingRect().width, 0);
    const gap = (span - totalW) / (targets.length - 1);
    let cursor = first.left;
    targets.forEach((o) => {
      const b = o.getBoundingRect();
      o.set({ left: o.left + (cursor - b.left) });
      o.setCoords();
      cursor += b.width + gap;
    });
  } else {
    targets.sort((a, b) => a.getBoundingRect().top - b.getBoundingRect().top);
    const first = targets[0].getBoundingRect();
    const last = targets[targets.length - 1].getBoundingRect();
    const span = last.top + last.height - first.top;
    const totalH = targets.reduce((s, o) => s + o.getBoundingRect().height, 0);
    const gap = (span - totalH) / (targets.length - 1);
    let cursor = first.top;
    targets.forEach((o) => {
      const b = o.getBoundingRect();
      o.set({ top: o.top + (cursor - b.top) });
      o.setCoords();
      cursor += b.height + gap;
    });
  }
  canvas.requestRenderAll();
}

/** Snap distance in screen pixels, so it feels the same at any zoom. */
const SNAP_PX = 6;
/** Once snapped, the pointer has to move this much further (screen px) to break free. */
const SNAP_RELEASE_PX = 10;

type SnapGuide = { x1: number; y1: number; x2: number; y2: number };

/** Clear dashed snap guides painted on the canvas overlay. */
export function clearSnapGuides(canvas: any) {
  if (!canvas) return;
  canvas._snapGuideLines = null;
  canvas._snapHold = null;
  canvas.requestRenderAll();
}

/**
 * Pick where one axis should snap: the nearest of the board's start edge, center
 * and end edge. The center wins ties, and a target that is already held keeps
 * winning until the object moves past the release distance, so it can't flip
 * between targets (or in and out of snap) as the pointer moves.
 */
function pickSnap(
  start: number,
  size: number,
  board: number,
  held: string | undefined,
  snapDist: number,
  releaseDist: number
): { key: string; delta: number; at: number } | null {
  const candidates = [
    { key: "center", delta: board / 2 - (start + size / 2), at: board / 2 },
    { key: "start", delta: -start, at: 0 },
    { key: "end", delta: board - (start + size), at: board },
  ];
  const current = held ? candidates.find((c) => c.key === held) : undefined;
  if (current && Math.abs(current.delta) <= releaseDist) return current;
  let best: (typeof candidates)[number] | null = null;
  for (const c of candidates) {
    if (Math.abs(c.delta) > snapDist) continue;
    if (!best || Math.abs(c.delta) < Math.abs(best.delta) - 1e-6) best = c;
  }
  return best;
}

/**
 * Snap a dragged object to the board's edges and center, and draw guide lines.
 * Call clearSnapGuides on object:modified / mouse:up.
 */
export function snapMovingObject(canvas: any, obj: any) {
  if (!obj || !canvas) return;
  const zoom = canvas.getZoom?.() || 1;
  // The board is the canvas at zoom 1 (the canvas element is sized board × zoom).
  const { width: w, height: h } = boardSizeOf(canvas);
  const snapDist = SNAP_PX / zoom;
  const releaseDist = SNAP_RELEASE_PX / zoom;

  // Fabric has just moved the object under the pointer but only refreshes its corner
  // coords after this event. Without this, the bounds would be the last (snapped)
  // position: every other move would see "already snapped", skip the snap, and leave
  // the object at the raw position, so it flickered between the two near a guide.
  obj.setCoords();
  const b = obj.getBoundingRect();
  const hold = (canvas._snapHold ?? {}) as { target?: unknown; x?: string; y?: string };
  const sameObject = hold.target === obj;
  const sx = pickSnap(b.left, b.width, w, sameObject ? hold.x : undefined, snapDist, releaseDist);
  const sy = pickSnap(b.top, b.height, h, sameObject ? hold.y : undefined, snapDist, releaseDist);
  canvas._snapHold = { target: obj, x: sx?.key, y: sy?.key };

  if (sx || sy) {
    obj.set({ left: obj.left + (sx?.delta ?? 0), top: obj.top + (sy?.delta ?? 0) });
    obj.setCoords();
  }

  const guides: SnapGuide[] = [];
  if (sx) guides.push({ x1: sx.at, y1: 0, x2: sx.at, y2: h });
  if (sy) guides.push({ x1: 0, y1: sy.at, x2: w, y2: sy.at });
  canvas._snapGuideLines = guides;

  if (!canvas._snapGuideHooked) {
    canvas._snapGuideHooked = true;
    canvas.on("after:render", () => {
      const lines = canvas._snapGuideLines as SnapGuide[] | null;
      if (!lines?.length) return;
      const ctx = canvas.getContext();
      if (!ctx) return;
      const vpt = canvas.viewportTransform as number[];
      const z = canvas.getZoom?.() || 1;
      ctx.save();
      // Draw in board coordinates, like the objects themselves.
      ctx.transform(vpt[0], vpt[1], vpt[2], vpt[3], vpt[4], vpt[5]);
      ctx.strokeStyle = "#ec4899";
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([4 / z, 4 / z]);
      lines.forEach((l) => {
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
      });
      ctx.restore();
    });
  }
}

export async function applyImageFilter(
  img: any,
  kind: "none" | "grayscale" | "sepia" | "brightness" | "contrast",
  amount = 0.2
) {
  const { filters } = await import("fabric");
  img.filters = [];
  if (kind === "grayscale") img.filters.push(new filters.Grayscale());
  if (kind === "sepia") img.filters.push(new filters.Sepia());
  if (kind === "brightness") img.filters.push(new filters.Brightness({ brightness: amount }));
  if (kind === "contrast") img.filters.push(new filters.Contrast({ contrast: amount }));
  img.applyFilters();
}

export const STROKE_DASH_PRESETS: Record<string, number[] | null> = {
  solid: null,
  dashed: [12, 8],
  dotted: [2, 6],
  long: [24, 10],
};

export function applyStrokeDash(obj: any, preset: keyof typeof STROKE_DASH_PRESETS) {
  const dash = STROKE_DASH_PRESETS[preset];
  obj.set("strokeDashArray", dash);
}

export function setBrushStyle(
  canvas: any,
  opts: { color?: string; width?: number }
) {
  const brush = canvas?.freeDrawingBrush;
  if (!brush) return;
  if (opts.color != null) brush.color = opts.color;
  if (opts.width != null) brush.width = opts.width;
}

export async function createLinearGradient(opts: {
  colorStops: { offset: number; color: string }[];
  coords?: { x1: number; y1: number; x2: number; y2: number };
}) {
  const { Gradient } = await import("fabric");
  return new Gradient({
    type: "linear",
    gradientUnits: "percentage",
    coords: opts.coords ?? { x1: 0, y1: 0, x2: 0, y2: 1 },
    colorStops: opts.colorStops,
  });
}

export async function createRadialGradient(opts: {
  colorStops: { offset: number; color: string }[];
}) {
  const { Gradient } = await import("fabric");
  return new Gradient({
    type: "radial",
    gradientUnits: "percentage",
    coords: { x1: 0.5, y1: 0.5, x2: 0.5, y2: 0.5, r1: 0, r2: 0.7 },
    colorStops: opts.colorStops,
  });
}

export async function applyObjectGradientFill(
  obj: any,
  kind: "linear" | "radial",
  from: string,
  to: string
) {
  const stops = [
    { offset: 0, color: from },
    { offset: 1, color: to },
  ];
  const fill =
    kind === "radial"
      ? await createRadialGradient({ colorStops: stops })
      : await createLinearGradient({ colorStops: stops });
  obj.set("fill", fill);
}

const BACKDROP_PREFIX = "pattern-backdrop:";

function findBackdropRects(canvas: any): any[] {
  return ((canvas?.getObjects?.() ?? []) as any[]).filter(
    (o) => typeof o?.name === "string" && o.name.startsWith(BACKDROP_PREFIX)
  );
}

/** Normalize any CSS color to #rrggbb for `<input type="color">`; null if not a plain color. */
function toHexColor(color: unknown): string | null {
  if (typeof color !== "string" || !color.trim()) return null;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#000000";
  ctx.fillStyle = color;
  const v = ctx.fillStyle;
  if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) return v;
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(String(v));
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The colors the sidebar Background controls should show for the current canvas.
 * Pattern templates paint their color on a full-bleed backdrop rect, which wins
 * over canvas.backgroundColor visually, so prefer it.
 */
export function readCanvasBackgroundColors(canvas: any): {
  solid: string | null;
  gradient: { from: string; to: string } | null;
} {
  if (!canvas) return { solid: null, gradient: null };
  const backdrop = findBackdropRects(canvas)[0];
  const backdropHex = toHexColor(backdrop?.fill);
  if (backdropHex) return { solid: backdropHex, gradient: null };

  const bg = canvas.backgroundColor;
  if (typeof bg === "string") return { solid: toHexColor(bg), gradient: null };
  if (bg?.type === "pattern") {
    return { solid: toHexColor(canvas.__patternBackdrop), gradient: null };
  }
  const stops = Array.isArray(bg?.colorStops) ? bg.colorStops : null;
  if (stops && stops.length > 0) {
    const sorted = [...stops].sort((a: any, b: any) => (a.offset ?? 0) - (b.offset ?? 0));
    const from = toHexColor(sorted[0]?.color);
    const to = toHexColor(sorted[sorted.length - 1]?.color);
    return { solid: from, gradient: from && to ? { from, to } : null };
  }
  return { solid: null, gradient: null };
}

export async function setCanvasBackgroundSolid(canvas: any, color: string) {
  canvas.backgroundColor = color;
  // Pattern templates cover the canvas with a backdrop rect — recolor it too, or the change is invisible.
  findBackdropRects(canvas).forEach((r) => r.set("fill", color));
  canvas.requestRenderAll();
}

export async function setCanvasBackgroundGradient(
  canvas: any,
  from: string,
  to: string,
  kind: "linear" | "radial" = "linear"
) {
  const stops = [
    { offset: 0, color: from },
    { offset: 1, color: to },
  ];
  const make = () =>
    kind === "radial"
      ? createRadialGradient({ colorStops: stops })
      : createLinearGradient({ colorStops: stops });
  canvas.backgroundColor = await make();
  for (const r of findBackdropRects(canvas)) r.set("fill", await make());
  canvas.requestRenderAll();
}

export function flipObject(obj: any, axis: "x" | "y") {
  if (axis === "x") obj.set("flipX", !obj.flipX);
  else obj.set("flipY", !obj.flipY);
  obj.setCoords();
}

export function rotateObjectBy(obj: any, degrees: number) {
  obj.set("angle", ((obj.angle || 0) + degrees) % 360);
  obj.setCoords();
}

export function setObjectLocked(obj: any, locked: boolean) {
  obj.set({
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
    hasControls: !locked,
    __locked: locked,
  });
}

export function isObjectLocked(obj: any): boolean {
  if (obj?.__locked != null) return Boolean(obj.__locked);
  return Boolean(obj?.lockMovementX && obj?.lockMovementY && obj?.hasControls === false);
}

export function bringToFront(canvas: any, obj: any) {
  canvas.bringObjectToFront(obj);
  canvas.requestRenderAll();
}

export function sendToBack(canvas: any, obj: any) {
  canvas.sendObjectToBack(obj);
  canvas.requestRenderAll();
}

/** A crop in the image's own pixels (before scaling on the card). */
export type ImageCropRect = { x: number; y: number; width: number; height: number };

/** Full pixel size of the photo, ignoring any crop. */
export function getImageSourceSize(img: any): { width: number; height: number } {
  const size = img?.getOriginalSize?.() ?? {};
  return {
    width: Math.max(1, Math.round(size.width || img?.width || 1)),
    height: Math.max(1, Math.round(size.height || img?.height || 1)),
  };
}

/** The part of the photo currently shown, in source pixels. */
export function getImageCrop(img: any): ImageCropRect {
  const src = getImageSourceSize(img);
  const x = clampNumber(img?.cropX || 0, 0, src.width - 1);
  const y = clampNumber(img?.cropY || 0, 0, src.height - 1);
  return {
    x,
    y,
    width: clampNumber(img?.width || src.width, 1, src.width - x),
    height: clampNumber(img?.height || src.height, 1, src.height - y),
  };
}

export function isImageCropped(img: any): boolean {
  const src = getImageSourceSize(img);
  const c = getImageCrop(img);
  return c.x > 0.5 || c.y > 0.5 || Math.abs(c.width - src.width) > 0.5 || Math.abs(c.height - src.height) > 0.5;
}

/** Full-bleed card photo: cropping picks which part of the photo fills the card. */
export function isCardPhoto(obj: any): boolean {
  return typeof obj?.name === "string" && obj.name.startsWith("card-photo:");
}

function clampNumber(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

/**
 * Crop without touching the photo's pixels (Fabric's cropX/cropY/width/height),
 * so it can be reopened and changed later. The kept part stays exactly where it
 * was on the card; a full-bleed card photo is rescaled to cover the card again.
 */
export function applyImageCropRect(
  img: any,
  crop: ImageCropRect,
  board?: { width: number; height: number }
) {
  const src = getImageSourceSize(img);
  const x = clampNumber(crop.x, 0, src.width - 1);
  const y = clampNumber(crop.y, 0, src.height - 1);
  const next = {
    x,
    y,
    width: clampNumber(crop.width, 1, src.width - x),
    height: clampNumber(crop.height, 1, src.height - y),
  };
  const prev = getImageCrop(img);

  // Move the object's center by how far the crop's center moved, in card space.
  const dxSrc = next.x + next.width / 2 - (prev.x + prev.width / 2);
  const dySrc = next.y + next.height / 2 - (prev.y + prev.height / 2);
  const sx = (img.scaleX || 1) * (img.flipX ? -1 : 1);
  const sy = (img.scaleY || 1) * (img.flipY ? -1 : 1);
  const rad = ((img.angle || 0) * Math.PI) / 180;
  const lx = dxSrc * sx;
  const ly = dySrc * sy;
  const center = img.getCenterPoint();
  const nextCenter = {
    x: center.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: center.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  };

  // The old crop was a clipPath rect; the new one replaces it.
  if (img.clipPath && !img.clipPath.absolutePositioned) img.set("clipPath", undefined);
  img.set({ cropX: next.x, cropY: next.y, width: next.width, height: next.height });

  if (board && isCardPhoto(img)) {
    const scale = Math.max(board.width / next.width, board.height / next.height);
    img.set({ scaleX: scale, scaleY: scale });
    img.setPositionByOrigin({ x: board.width / 2, y: board.height / 2 }, "center", "center");
  } else {
    img.setPositionByOrigin(nextCenter, "center", "center");
  }
  img.setCoords();
  img.dirty = true;
}

export function clearImageCrop(img: any, board?: { width: number; height: number }) {
  const src = getImageSourceSize(img);
  applyImageCropRect(img, { x: 0, y: 0, width: src.width, height: src.height }, board);
}

/** Place a mid-size image from a permanent URL (never blob: — those break after save). */
export async function loadImageFromUrl(url: string, name = "upload") {
  const { FabricImage } = await import("fabric");
  const img = await FabricImage.fromURL(url, { crossOrigin: "anonymous" });
  img.scaleToWidth(Math.min(480, CARD_ARTBOARD.width * 0.6));
  img.set({
    left: CARD_ARTBOARD.width / 2,
    top: CARD_ARTBOARD.height / 2,
    originX: "center",
    originY: "center",
    name: `upload:${name}`,
  });
  return img;
}

/**
 * Full-bleed invitation photo from a permanent URL (issue #12).
 * Covers the board, sits at the back, locked so it behaves as the card itself.
 */
export async function loadFullBleedCardImage(
  url: string,
  board: { width: number; height: number } = CARD_ARTBOARD,
  name = "card-photo"
) {
  const { FabricImage } = await import("fabric");
  const img = await FabricImage.fromURL(url, { crossOrigin: "anonymous" });
  const iw = Math.max(1, img.width || 1);
  const ih = Math.max(1, img.height || 1);
  const scale = Math.max(board.width / iw, board.height / ih);
  img.set({
    left: board.width / 2,
    top: board.height / 2,
    originX: "center",
    originY: "center",
    scaleX: scale,
    scaleY: scale,
    name: `card-photo:${name}`,
    selectable: true,
    evented: true,
    lockMovementX: true,
    lockMovementY: true,
    lockRotation: true,
    lockScalingX: true,
    lockScalingY: true,
    hasControls: false,
  });
  setObjectLocked(img, true);
  return img;
}

function isEphemeralImageSrc(src: unknown): src is string {
  return typeof src === "string" && (src.startsWith("blob:") || src.startsWith("data:"));
}

/**
 * Upload any canvas image still using blob:/data: srcs so the saved document stays loadable
 * on the invite page and after refresh.
 */
export async function persistEphemeralFabricImages(
  canvas: any,
  upload: (blob: Blob, fileName: string) => Promise<string>
): Promise<number> {
  if (!canvas) return 0;
  const objects = (canvas.getObjects?.() ?? []) as any[];
  let fixed = 0;
  for (const obj of objects) {
    if (obj?.type !== "image") continue;
    const src = obj.getSrc?.() ?? obj.src ?? obj._element?.src;
    if (!isEphemeralImageSrc(src)) continue;
    try {
      // setSrc resets the size to the new image's, which would drop a crop.
      const keep = { width: obj.width, height: obj.height, cropX: obj.cropX, cropY: obj.cropY };
      const res = await fetch(src);
      const blob = await res.blob();
      const ext =
        blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png";
      const permanent = await upload(blob, `invitation-asset.${ext}`);
      if (typeof obj.setSrc === "function") {
        await obj.setSrc(permanent, { crossOrigin: "anonymous" });
      } else {
        obj.set({ src: permanent });
      }
      obj.set(keep);
      obj.setCoords?.();
      fixed += 1;
    } catch (err) {
      console.error("Failed to persist fabric image", err);
    }
  }
  if (fixed > 0) canvas.requestRenderAll?.();
  return fixed;
}

/** True when a saved fabric document still points at session-only image URLs. */
export function fabricDocumentHasEphemeralImages(fabric: unknown): boolean {
  // Only blob: URLs die with the session. data: URLs (pattern tiles, inline images)
  // are self-contained and rehydrate fine — treating them as ephemeral forced every
  // template card onto the raster preview instead of a sharp live render.
  const hasBlobImage = (objects: unknown): boolean =>
    Array.isArray(objects) &&
    objects.some((o) => {
      if (!o || typeof o !== "object") return false;
      const obj = o as { type?: string; src?: unknown; objects?: unknown };
      if (
        typeof obj.type === "string" &&
        obj.type.toLowerCase() === "image" &&
        typeof obj.src === "string" &&
        obj.src.startsWith("blob:")
      ) {
        return true;
      }
      return hasBlobImage(obj.objects);
    });
  if (!fabric || typeof fabric !== "object") return false;
  return hasBlobImage((fabric as { objects?: unknown }).objects);
}

export type LayerItem = {
  key: string;
  /** Index in canvas.getObjects() (0 = back). */
  index: number;
  label: string;
  type: string;
  locked: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  object: any;
};

export function getLayerItems(canvas: any): LayerItem[] {
  if (!canvas) return [];
  const objects = canvas.getObjects() as any[];
  return objects
    .map((o, index) => ({
      key: `${index}-${o.type}-${o.name ?? ""}`,
      index,
      label: layerLabel(o, index),
      type: String(o.type || "object"),
      locked: isObjectLocked(o),
      object: o,
    }))
    .reverse();
}

export function layerLabel(obj: any, index: number): string {
  if (obj.name && !String(obj.name).startsWith("event:")) {
    if (String(obj.name).startsWith("sticker:")) return String(obj.name).replace("sticker:", "Sticker ");
    if (String(obj.name).startsWith("upload:")) return String(obj.name).replace("upload:", "");
    if (String(obj.name).startsWith(FRAME_NAME_PREFIX)) return "Frame";
    return String(obj.name);
  }
  if (obj.type === "textbox" || obj.type === "i-text" || obj.type === "text") {
    const t = String(obj.text || "Text").slice(0, 24);
    return t || "Text";
  }
  const type = String(obj.type || "Object");
  return `${type.charAt(0).toUpperCase()}${type.slice(1)} ${index + 1}`;
}

export function selectLayerObject(canvas: any, obj: any) {
  if (!canvas || !obj) return;
  canvas.setActiveObject(obj);
  canvas.requestRenderAll();
}

export function moveLayer(canvas: any, obj: any, direction: "up" | "down") {
  if (!canvas || !obj) return;
  if (direction === "up") canvas.bringObjectForward(obj);
  else canvas.sendObjectBackwards(obj);
  canvas.requestRenderAll();
}
