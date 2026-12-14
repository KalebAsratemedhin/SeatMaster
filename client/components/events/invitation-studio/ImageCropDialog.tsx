"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ImageCropRect } from "@/lib/fabricInvitationActions";

type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Size = { width: number; height: number };

type AspectPreset = { id: string; label: string; ratio: number | "original" | null };

const PRESETS: AspectPreset[] = [
  { id: "free", label: "Free", ratio: null },
  { id: "original", label: "Original", ratio: "original" },
  { id: "1:1", label: "Square", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
];

/** Smallest crop side, in screen pixels, so the box never gets too small to grab. */
const MIN_BOX_PX = 32;
const STAGE_PAD = 24;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/** Largest box of `ratio` that fits in the image, centered on (cx, cy) as far as possible. */
function fitAspect(ratio: number, src: Size, cx: number, cy: number): ImageCropRect {
  let width = src.width;
  let height = width / ratio;
  if (height > src.height) {
    height = src.height;
    width = height * ratio;
  }
  return {
    x: clamp(cx - width / 2, 0, src.width - width),
    y: clamp(cy - height / 2, 0, src.height - height),
    width,
    height,
  };
}

/** Resize from `start` by a drag of (dx, dy) source pixels on `handle`, kept inside the image. */
function resizeCrop(
  start: ImageCropRect,
  handle: Handle,
  dx: number,
  dy: number,
  ratio: number | null,
  src: Size,
  minSide: number
): ImageCropRect {
  const right = start.x + start.width;
  const bottom = start.y + start.height;
  const hasW = handle.includes("w");
  const hasE = handle.includes("e");
  const hasN = handle.includes("n");
  const hasS = handle.includes("s");

  if (ratio == null) {
    let l = start.x;
    let t = start.y;
    let r = right;
    let b = bottom;
    if (hasW) l = clamp(l + dx, 0, r - minSide);
    if (hasE) r = clamp(r + dx, l + minSide, src.width);
    if (hasN) t = clamp(t + dy, 0, b - minSide);
    if (hasS) b = clamp(b + dy, t + minSide, src.height);
    return { x: l, y: t, width: r - l, height: b - t };
  }

  const minW = Math.max(minSide, minSide * ratio);

  // Corner: the opposite corner stays put; follow whichever way the pointer moved more.
  if ((hasW || hasE) && (hasN || hasS)) {
    const ax = hasW ? right : start.x;
    const ay = hasN ? bottom : start.y;
    const px = (hasW ? start.x : right) + dx;
    const py = (hasN ? start.y : bottom) + dy;
    const maxW = Math.min(hasW ? ax : src.width - ax, (hasN ? ay : src.height - ay) * ratio);
    const width = clamp(Math.max(Math.abs(px - ax), Math.abs(py - ay) * ratio), minW, maxW);
    const height = width / ratio;
    return { x: hasW ? ax - width : ax, y: hasN ? ay - height : ay, width, height };
  }

  // Side: the opposite side stays put and the box grows evenly across the other axis.
  if (hasW || hasE) {
    const ax = hasW ? right : start.x;
    const cy = start.y + start.height / 2;
    const px = (hasW ? start.x : right) + dx;
    const maxW = Math.min(hasW ? ax : src.width - ax, 2 * Math.min(cy, src.height - cy) * ratio);
    const width = clamp(Math.abs(px - ax), minW, maxW);
    const height = width / ratio;
    return { x: hasW ? ax - width : ax, y: cy - height / 2, width, height };
  }
  const ay = hasN ? bottom : start.y;
  const cx = start.x + start.width / 2;
  const py = (hasN ? start.y : bottom) + dy;
  const maxH = Math.min(hasN ? ay : src.height - ay, (2 * Math.min(cx, src.width - cx)) / ratio);
  const height = clamp(Math.abs(py - ay), minW / ratio, maxH);
  const width = height * ratio;
  return { x: cx - width / 2, y: hasN ? ay - height : ay, width, height };
}

const HANDLE_CURSOR: Record<Handle, string> = {
  n: "cursor-ns-resize",
  s: "cursor-ns-resize",
  e: "cursor-ew-resize",
  w: "cursor-ew-resize",
  ne: "cursor-nesw-resize",
  sw: "cursor-nesw-resize",
  nw: "cursor-nwse-resize",
  se: "cursor-nwse-resize",
};

/** Where each handle's 28px hit area sits on the box. */
const HANDLE_POS: Record<Handle, string> = {
  nw: "-left-3.5 -top-3.5",
  ne: "-right-3.5 -top-3.5",
  sw: "-left-3.5 -bottom-3.5",
  se: "-right-3.5 -bottom-3.5",
  n: "left-1/2 -top-3.5 -translate-x-1/2",
  s: "left-1/2 -bottom-3.5 -translate-x-1/2",
  w: "-left-3.5 top-1/2 -translate-y-1/2",
  e: "-right-3.5 top-1/2 -translate-y-1/2",
};

/** The visible mark: an L for corners, a short bar for sides. */
function HandleMark({ handle }: { handle: Handle }) {
  const edge = "absolute bg-white shadow-[0_0_2px_rgba(0,0,0,0.6)]";
  if (handle.length === 2) {
    const v = handle[0] === "n" ? "top-[11px]" : "bottom-[11px]";
    const h = handle[1] === "w" ? "left-[11px]" : "right-[11px]";
    return (
      <>
        <span className={`${edge} ${v} ${h} h-[3px] w-4`} />
        <span className={`${edge} ${v} ${h} h-4 w-[3px]`} />
      </>
    );
  }
  const horizontal = handle === "n" || handle === "s";
  const pos =
    handle === "n" ? "top-[11px] left-1/2 -translate-x-1/2" :
    handle === "s" ? "bottom-[11px] left-1/2 -translate-x-1/2" :
    handle === "w" ? "left-[11px] top-1/2 -translate-y-1/2" :
    "right-[11px] top-1/2 -translate-y-1/2";
  return <span className={`${edge} ${pos} rounded-full ${horizontal ? "h-[3px] w-5" : "h-5 w-[3px]"}`} />;
}

type ImageCropDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The photo, uncropped. */
  src: string;
  sourceSize: Size;
  initialCrop: ImageCropRect;
  /** Set for the full-card photo: the crop must keep the card's shape. */
  lockedAspect?: number | null;
  onApply: (crop: ImageCropRect) => void;
};

export function ImageCropDialog(props: ImageCropDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0 sm:rounded-2xl" showClose={false}>
        {/* Remount per opening so the box starts from the photo's current crop. */}
        {props.open && <CropEditor {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function CropEditor({ onOpenChange, src, sourceSize, initialCrop, lockedAspect, onApply }: ImageCropDialogProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 });
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [crop, setCrop] = useState<ImageCropRect>(() =>
    lockedAspect && Math.abs(initialCrop.width / initialCrop.height - lockedAspect) > 0.01
      ? fitAspect(
          lockedAspect,
          sourceSize,
          initialCrop.x + initialCrop.width / 2,
          initialCrop.y + initialCrop.height / 2
        )
      : initialCrop
  );
  const [presetId, setPresetId] = useState<string>(lockedAspect ? "locked" : "free");
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    mode: "move" | Handle;
    pointerId: number;
    startX: number;
    startY: number;
    start: ImageCropRect;
  } | null>(null);

  const ratio = useMemo<number | null>(() => {
    if (lockedAspect) return lockedAspect;
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset || preset.ratio == null) return null;
    return preset.ratio === "original" ? sourceSize.width / sourceSize.height : preset.ratio;
  }, [lockedAspect, presetId, sourceSize.width, sourceSize.height]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStage({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the whole photo in the stage.
  const scale = Math.max(
    1e-6,
    Math.min(
      (stage.width - STAGE_PAD * 2) / sourceSize.width,
      (stage.height - STAGE_PAD * 2) / sourceSize.height
    )
  );
  const imgW = sourceSize.width * scale;
  const imgH = sourceSize.height * scale;
  const offX = (stage.width - imgW) / 2;
  const offY = (stage.height - imgH) / 2;
  const minSide = Math.min(MIN_BOX_PX / scale, sourceSize.width, sourceSize.height);

  const choosePreset = (preset: AspectPreset) => {
    setPresetId(preset.id);
    if (preset.ratio == null) return;
    const r = preset.ratio === "original" ? sourceSize.width / sourceSize.height : preset.ratio;
    setCrop((c) => fitAspect(r, sourceSize, c.x + c.width / 2, c.y + c.height / 2));
  };

  const reset = () => {
    setCrop(
      ratio
        ? fitAspect(ratio, sourceSize, sourceSize.width / 2, sourceSize.height / 2)
        : { x: 0, y: 0, width: sourceSize.width, height: sourceSize.height }
    );
  };

  const onPointerDown = (mode: "move" | Handle) => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    boxRef.current?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, start: crop };
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = (e.clientX - d.startX) / scale;
    const dy = (e.clientY - d.startY) / scale;
    if (d.mode === "move") {
      setCrop({
        ...d.start,
        x: clamp(d.start.x + dx, 0, sourceSize.width - d.start.width),
        y: clamp(d.start.y + dy, 0, sourceSize.height - d.start.height),
      });
    } else {
      setCrop(resizeCrop(d.start, d.mode, dx, dy, ratio, sourceSize, minSide));
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const apply = useCallback(() => {
    onApply({
      x: Math.round(crop.x),
      y: Math.round(crop.y),
      width: Math.max(1, Math.round(crop.width)),
      height: Math.max(1, Math.round(crop.height)),
    });
    onOpenChange(false);
  }, [crop, onApply, onOpenChange]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 10 : 1) / scale;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (e.key === "Enter") {
      e.preventDefault();
      apply();
      return;
    }
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    setCrop((c) => ({
      ...c,
      x: clamp(c.x + m[0], 0, sourceSize.width - c.width),
      y: clamp(c.y + m[1], 0, sourceSize.height - c.height),
    }));
  };

  // Focus the box once the photo shows, so arrow keys and Enter work straight away.
  useEffect(() => {
    boxRef.current?.focus({ preventScroll: true });
  }, [loaded]);

  const box = {
    left: offX + crop.x * scale,
    top: offY + crop.y * scale,
    width: crop.width * scale,
    height: crop.height * scale,
  };
  const isFull =
    crop.x < 0.5 &&
    crop.y < 0.5 &&
    Math.abs(crop.width - sourceSize.width) < 0.5 &&
    Math.abs(crop.height - sourceSize.height) < 0.5;
  const ready = loaded && stage.width > 0;
  const chip =
    "h-8 rounded-full px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

  return (
    <>
      <DialogHeader className="border-b border-border px-5 py-4">
        <DialogTitle>Crop photo</DialogTitle>
        <DialogDescription>
          Drag the box to move it, or drag its corners and edges to resize. Arrow keys nudge it.
        </DialogDescription>
      </DialogHeader>

      <div
        ref={stageRef}
        className="relative h-[min(60vh,520px)] touch-none select-none overflow-hidden bg-slate-950"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- needs the raw pixels at an exact size */}
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className="pointer-events-none absolute max-w-none"
          style={{ left: offX, top: offY, width: imgW, height: imgH, opacity: ready ? 1 : 0 }}
        />

        {failed && (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-slate-300">
            Couldn&rsquo;t load this photo. Close and try again.
          </p>
        )}

        {ready && (
          <div
            ref={boxRef}
            role="group"
            aria-label={`Crop area, ${Math.round(crop.width)} by ${Math.round(crop.height)} pixels`}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown("move")}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute cursor-move outline-none ring-white/70 focus-visible:ring-2"
            style={{
              ...box,
              // Dims everything outside the box.
              boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.62)",
            }}
          >
            <div className="pointer-events-none absolute inset-0 border border-white/90" />
            {/* Rule-of-thirds grid, brighter while dragging. */}
            <div className={`pointer-events-none absolute inset-0 transition-opacity ${dragging ? "opacity-100" : "opacity-40"}`}>
              <span className="absolute inset-y-0 left-1/3 w-px bg-white/70" />
              <span className="absolute inset-y-0 left-2/3 w-px bg-white/70" />
              <span className="absolute inset-x-0 top-1/3 h-px bg-white/70" />
              <span className="absolute inset-x-0 top-2/3 h-px bg-white/70" />
            </div>
            {(Object.keys(HANDLE_POS) as Handle[]).map((h) => (
              <span
                key={h}
                aria-hidden
                onPointerDown={onPointerDown(h)}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className={`absolute size-7 ${HANDLE_POS[h]} ${HANDLE_CURSOR[h]}`}
              >
                <HandleMark handle={h} />
              </span>
            ))}
            {dragging && (
              <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white">
                {Math.round(crop.width)} × {Math.round(crop.height)}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-slate-900 px-4 py-2.5">
        {lockedAspect ? (
          <p className="text-[13px] text-slate-300">This photo fills the card, so the crop keeps the card&rsquo;s shape.</p>
        ) : (
          PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={presetId === p.id}
              onClick={() => choosePreset(p)}
              className={`${chip} ${presetId === p.id ? "bg-white text-slate-900" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}
            >
              {p.label}
            </button>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-5 py-3">
        <button
          type="button"
          onClick={reset}
          disabled={isFull}
          className="flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RotateCcw className="size-4" />
          Reset
        </button>
        <span className="text-xs tabular-nums text-muted-foreground">
          {Math.round(crop.width)} × {Math.round(crop.height)} px
        </span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 rounded-[10px] border border-slate-200 px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={apply}
            disabled={!ready}
            className="h-9 rounded-[10px] bg-[var(--brand-navy)] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            Apply crop
          </button>
        </div>
      </div>
    </>
  );
}
