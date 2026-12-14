"use client";

import { useState } from "react";
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronRight,
  Circle,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Group as GroupIcon,
  ImageIcon,
  Layers,
  Link2,
  Lock,
  LockOpen,
  Pencil,
  RectangleVertical,
  RotateCcw,
  RotateCw,
  Shapes,
  Square,
  Sticker,
  Trash2,
  Triangle,
  Type,
  Ungroup,
  X,
  Crop,
} from "lucide-react";
import type { LayerItem } from "@/lib/fabricInvitationActions";
import { isImageCropped, isObjectLocked } from "@/lib/fabricInvitationActions";
import { FontPicker, SliderField, SwatchRow, hexOr } from "./studioControls";
import { CARD_SIZES, cardSizeLabel, eventFieldLabel, isTextObject, linkedField } from "./studioText";
import { BrushControls, GradientPairButtons } from "./studioUi";
import type { BoardSize, FabricObject, SelectionActions, Tool } from "./types";

type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";

export type StudioInspectorProps = {
  /** Below lg the panel is an overlay that can be closed. */
  open: boolean;
  onClose: () => void;
  selected: FabricObject | null;
  inspectorRev: number;
  palette: string[];
  actions: SelectionActions;
  layers: LayerItem[];
  onSelectLayer: (object: FabricObject) => void;
  onMoveLayer: (object: FabricObject, dir: "up" | "down") => void;
  onToggleLayerLock: (object: FabricObject) => void;
  boardSize: BoardSize;
  onApplySize: (width: number, height: number) => void;
  bgSolid: string;
  onBgSolid: (color: string) => void;
  onBgSolidCommit: () => void;
  onOpenBackground: () => void;
  fillGradFrom: string;
  fillGradTo: string;
  setFillGradFrom: (v: string) => void;
  setFillGradTo: (v: string) => void;
  onFillGradient: (kind: "linear" | "radial") => void;
  onFlip: (axis: "x" | "y") => void;
  onRotate: (deg: number) => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: "horizontal" | "vertical") => void;
  onShadowToggle: (enabled: boolean) => void;
  onStrokeDash: (style: "solid" | "dashed" | "dotted" | "long") => void;
  onImageFilter: (filter: "none" | "grayscale" | "sepia" | "brightness" | "contrast") => void;
  onOpenCrop: () => void;
  onClearCrop: () => void;
  tool: Tool;
  brushColor: string;
  brushWidth: number;
  setBrushColor: (v: string) => void;
  setBrushWidth: (v: number) => void;
};

export function StudioInspector(props: StudioInspectorProps) {
  const { open, onClose, selected, inspectorRev } = props;
  const [tab, setTab] = useState<"edit" | "layers">("edit");

  return (
    <aside
      className={`${open ? "flex" : "hidden lg:flex"} absolute inset-y-0 right-0 z-30 w-[min(100%,300px)] shrink-0 flex-col border-l border-slate-200 bg-white shadow-xl lg:static lg:z-auto lg:w-[300px] lg:shadow-none dark:border-slate-800 dark:bg-slate-900`}
    >
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <div className="flex flex-1 rounded-[10px] bg-slate-100 p-[3px] dark:bg-slate-800" role="tablist">
          {(["edit", "layers"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-lg py-1.5 text-[13px] font-semibold capitalize transition-colors ${
                tab === t
                  ? "bg-white text-[var(--brand-navy)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-slate-900 dark:text-white"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto pb-6">
        {tab === "layers" ? (
          <LayersList {...props} />
        ) : selected ? (
          // Remount on every selection/commit so drafts start from the object's current values.
          <SelectionPanel key={inspectorRev} {...props} selected={selected} />
        ) : (
          <CardPanel {...props} />
        )}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ pieces */

function Group({
  title,
  aside,
  collapsible,
  defaultOpen = true,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = !collapsible || open;
  return (
    <section className="border-t border-slate-200 px-4 py-3.5 dark:border-slate-800">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex w-full items-center justify-between text-[13px] font-semibold text-slate-700 dark:text-slate-200"
        >
          {title}
          <ChevronRight className={`size-4 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
      ) : (
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>{title}</span>
          {aside}
        </div>
      )}
      {shown && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function IconChoice({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-9 flex-1 items-center justify-center rounded-[9px] border transition-colors ${
        active
          ? "border-slate-300 bg-slate-100 text-[var(--brand-navy)] dark:border-slate-600 dark:bg-slate-800 dark:text-white"
          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

const fieldClass =
  "h-9 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-[13.5px] text-[var(--brand-navy)] focus:border-[var(--brand-amber)]/60 focus:outline-none focus:ring-2 focus:ring-ring/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

/* ------------------------------------------------------------------ describe */

const SHAPE_NAMES: Record<string, string> = {
  rect: "Rectangle",
  ellipse: "Circle",
  circle: "Circle",
  triangle: "Triangle",
  line: "Line",
  path: "Line",
  polygon: "Shape",
};

function describe(obj: FabricObject): { title: string; subtitle: string; icon: React.ReactNode } {
  if (isTextObject(obj)) {
    const size = Number(obj.fontSize) || 24;
    const field = linkedField(obj);
    return {
      title: size >= 60 ? "Heading" : size >= 36 ? "Subheading" : "Text",
      subtitle: field ? `Linked to ${eventFieldLabel(field).toLowerCase()}` : String(obj.fontFamily || ""),
      icon: <span className="font-['Cormorant_Garamond',serif] text-lg font-semibold italic">Aa</span>,
    };
  }
  if (obj.type === "image") {
    const sticker = String(obj.name || "").startsWith("sticker:");
    return { title: sticker ? "Sticker" : "Photo", subtitle: sticker ? String(obj.name).slice(8) : "Image", icon: sticker ? <Sticker className="size-4" /> : <ImageIcon className="size-4" /> };
  }
  if (obj.type === "activeselection" || obj.type === "activeSelection") {
    const n = obj.getObjects?.().length ?? 0;
    return { title: `${n} items selected`, subtitle: "Group them to move as one", icon: <Shapes className="size-4" /> };
  }
  if (obj.type === "group") return { title: "Group", subtitle: `${obj.getObjects?.().length ?? 0} items`, icon: <Shapes className="size-4" /> };
  if (obj.type === "path" && !obj.fill) return { title: "Drawing", subtitle: "Freehand line", icon: <Pencil className="size-4" /> };
  return { title: SHAPE_NAMES[obj.type] ?? "Shape", subtitle: "Shape", icon: <Square className="size-4" /> };
}

function Header({ title, subtitle, icon, aside }: { title: string; subtitle: string; icon: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-4 pt-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/[0.08] text-primary">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--brand-navy)] dark:text-white">{title}</p>
        <p className="truncate text-xs text-slate-500">{subtitle}</p>
      </div>
      {aside}
    </div>
  );
}

/* ------------------------------------------------------------------ nothing selected */

function CardPanel({
  boardSize,
  onApplySize,
  bgSolid,
  palette,
  onBgSolid,
  onBgSolidCommit,
  onOpenBackground,
  tool,
  brushColor,
  brushWidth,
  setBrushColor,
  setBrushWidth,
}: StudioInspectorProps) {
  return (
    <>
      <Header
        title="Card"
        subtitle={`${cardSizeLabel(boardSize.width, boardSize.height)} · ${boardSize.width} × ${boardSize.height}`}
        icon={<RectangleVertical className="size-4" />}
      />
      {tool === "draw" && (
        <Group title="Brush">
          <BrushControls compact brushColor={brushColor} brushWidth={brushWidth} onColorChange={setBrushColor} onWidthChange={setBrushWidth} />
        </Group>
      )}
      <Group title="Size">
        <div className="grid grid-cols-2 gap-1.5">
          {CARD_SIZES.map((s) => {
            const on = s.width === boardSize.width && s.height === boardSize.height;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onApplySize(s.width, s.height)}
                aria-pressed={on}
                className={`rounded-[10px] border px-2.5 py-2 text-left transition-colors ${
                  on
                    ? "border-[var(--brand-navy)] bg-slate-50 dark:border-white dark:bg-slate-800"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <span className="block text-[13px] font-medium text-[var(--brand-navy)] dark:text-white">{s.label}</span>
                <span className="block text-[11px] text-slate-500">{s.hint}</span>
              </button>
            );
          })}
        </div>
      </Group>
      <Group
        title="Background"
        aside={
          <button type="button" onClick={onOpenBackground} className="font-semibold text-[var(--brand-amber)] hover:underline underline-offset-4">
            Gradients &amp; patterns
          </button>
        }
      >
        <SwatchRow
          palette={palette}
          value={bgSolid}
          onPick={(c) => {
            onBgSolid(c);
            onBgSolidCommit();
          }}
          onCustom={onBgSolid}
          onCustomCommit={onBgSolidCommit}
        />
      </Group>
      <p className="border-t border-slate-200 px-4 pt-3.5 text-xs leading-relaxed text-slate-500 dark:border-slate-800">
        Click anything on the card to edit it. Shortcuts: ⌘C / ⌘V / ⌘D, Delete, ⌘Z / ⌘⇧Z.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ selection */

const WEIGHTS = [
  ["300", "Light"],
  ["400", "Regular"],
  ["500", "Medium"],
  ["600", "Semibold"],
  ["700", "Bold"],
] as const;

function SelectionPanel(props: StudioInspectorProps & { selected: FabricObject }) {
  const {
    selected,
    palette,
    actions,
    fillGradFrom,
    fillGradTo,
    setFillGradFrom,
    setFillGradTo,
    onFillGradient,
    onFlip,
    onRotate,
    onAlign,
    onDistribute,
    onShadowToggle,
    onStrokeDash,
    onImageFilter,
    onOpenCrop,
    onClearCrop,
  } = props;
  const { patch, commit } = actions;

  const text = isTextObject(selected);
  const multi = selected.type === "activeselection" || selected.type === "activeSelection";
  const image = selected.type === "image";
  // The old crop was a clip shape; count it so "Remove crop" can clear it too.
  const cropped = image && (isImageCropped(selected) || Boolean(selected.clipPath && !selected.clipPath.absolutePositioned));
  const shape = !text && !image && !multi && selected.type !== "group";
  const locked = isObjectLocked(selected);
  const field = text ? linkedField(selected) : null;
  const info = describe(selected);

  // Drafts so sliders and pickers stay smooth; the panel remounts after each commit.
  const [fill, setFill] = useState(hexOr(selected.fill, text ? "#0f172a" : "#e2e8f0"));
  const [stroke, setStroke] = useState(hexOr(selected.stroke, "#94a3b8"));
  const [strokeWidth, setStrokeWidth] = useState(Number(selected.strokeWidth) || 0);
  const [opacity, setOpacity] = useState(selected.opacity ?? 1);
  const [fontSize, setFontSize] = useState(String(Math.round(Number(selected.fontSize) || 24)));
  const [charSpacing, setCharSpacing] = useState(Number(selected.charSpacing) || 0);
  const [lineHeight, setLineHeight] = useState(Number(selected.lineHeight) || 1.16);

  const weight = String(Number(selected.fontWeight) || (selected.fontWeight === "bold" ? 700 : 400));
  const dash = !selected.strokeDashArray?.length
    ? "solid"
    : selected.strokeDashArray[0] === 2
      ? "dotted"
      : selected.strokeDashArray[0] === 24
        ? "long"
        : "dashed";

  const set = (p: Record<string, unknown>) => {
    patch(p);
    commit();
  };

  return (
    <>
      <Header
        {...info}
        aside={
          <div className="flex shrink-0">
            <button type="button" title="Duplicate" aria-label="Duplicate" onClick={actions.duplicate} className="flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[var(--brand-navy)] dark:hover:bg-slate-800">
              <Copy className="size-4" />
            </button>
            <button type="button" title="Delete" aria-label="Delete" onClick={actions.remove} className="flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
              <Trash2 className="size-4" />
            </button>
          </div>
        }
      />

      {field && (
        <div className="mx-4 mb-3.5 flex items-center gap-2 rounded-[10px] border border-dashed border-[#d6b89d] bg-[#fffaf3] px-3 py-2 text-xs text-[#7c2d12] dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <Link2 className="size-3.5 shrink-0 text-[var(--brand-amber)]" />
          <span className="flex-1">Updates when you edit the event.</span>
          <button type="button" onClick={() => set({ name: undefined })} className="font-semibold hover:underline underline-offset-2">
            Unlink
          </button>
        </div>
      )}

      {text && (
        <Group title="Typography">
          <FontPicker value={String(selected.fontFamily || "DM Sans")} onChange={(f) => set({ fontFamily: f })} className="h-9 w-full rounded-[10px]" />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Weight">
              <select value={weight} onChange={(e) => set({ fontWeight: e.target.value })} className={fieldClass}>
                {WEIGHTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Size">
              <input
                type="number"
                min={6}
                value={fontSize}
                onChange={(e) => {
                  setFontSize(e.target.value);
                  patch({ fontSize: Number(e.target.value) || 12 });
                }}
                onBlur={commit}
                className={fieldClass}
              />
            </Field>
          </div>
          <SliderField
            label="Letter spacing"
            value={charSpacing}
            min={-100}
            max={800}
            step={10}
            onChange={(v) => {
              setCharSpacing(v);
              patch({ charSpacing: v });
            }}
            onCommit={commit}
          />
          <SliderField
            label="Line height"
            value={lineHeight}
            min={0.7}
            max={2.5}
            step={0.02}
            display={lineHeight.toFixed(2)}
            onChange={(v) => {
              setLineHeight(v);
              patch({ lineHeight: v });
            }}
            onCommit={commit}
          />
          <div className="flex gap-1">
            {(
              [
                ["left", AlignLeft],
                ["center", AlignCenter],
                ["right", AlignRight],
                ["justify", AlignJustify],
              ] as const
            ).map(([a, Icon]) => (
              <IconChoice key={a} label={`Align ${a}`} active={(selected.textAlign || "left") === a} onClick={() => set({ textAlign: a })}>
                <Icon className="size-4" />
              </IconChoice>
            ))}
          </div>
          <div className="flex gap-1">
            <IconChoice label="Italic" active={selected.fontStyle === "italic"} onClick={() => set({ fontStyle: selected.fontStyle === "italic" ? "normal" : "italic" })}>
              <span className="font-serif text-[15px] italic">I</span>
            </IconChoice>
            <IconChoice label="Underline" active={Boolean(selected.underline)} onClick={() => set({ underline: !selected.underline })}>
              <span className="text-[14px] underline underline-offset-2">U</span>
            </IconChoice>
            <IconChoice label="Strikethrough" active={Boolean(selected.linethrough)} onClick={() => set({ linethrough: !selected.linethrough })}>
              <span className="text-[14px] line-through">S</span>
            </IconChoice>
          </div>
        </Group>
      )}

      {(text || shape) && (
        <Group title={text ? "Colour" : "Fill"} aside={<span className="font-medium">Card palette</span>}>
          <SwatchRow
            palette={palette}
            value={fill}
            onPick={(c) => {
              setFill(c);
              set({ fill: c });
            }}
            onCustom={(c) => {
              setFill(c);
              patch({ fill: c });
            }}
            onCustomCommit={commit}
          />
        </Group>
      )}

      {shape && (
        <Group title="Outline">
          <SwatchRow
            palette={palette}
            value={stroke}
            onPick={(c) => {
              setStroke(c);
              set({ stroke: c });
            }}
            onCustom={(c) => {
              setStroke(c);
              patch({ stroke: c });
            }}
            onCustomCommit={commit}
            size="sm"
          />
          <SliderField
            label="Width"
            value={strokeWidth}
            min={0}
            max={40}
            step={1}
            display={`${strokeWidth}px`}
            onChange={(v) => {
              setStrokeWidth(v);
              patch({ strokeWidth: v });
            }}
            onCommit={commit}
          />
          <Field label="Style">
            <select value={dash} onChange={(e) => onStrokeDash(e.target.value as "solid" | "dashed" | "dotted" | "long")} className={fieldClass}>
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
              <option value="dotted">Dotted</option>
              <option value="long">Long dash</option>
            </select>
          </Field>
        </Group>
      )}

      {image && (
        <Group title="Photo">
          <Field label="Filter">
            <select
              defaultValue="none"
              onChange={(e) => onImageFilter(e.target.value as "none" | "grayscale" | "sepia" | "brightness" | "contrast")}
              className={fieldClass}
            >
              <option value="none">None</option>
              <option value="grayscale">Black &amp; white</option>
              <option value="sepia">Sepia</option>
              <option value="brightness">Brighter</option>
              <option value="contrast">More contrast</option>
            </select>
          </Field>
          <div className="flex gap-1.5">
            <button type="button" onClick={onOpenCrop} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <Crop className="size-4" />
              Crop…
            </button>
            {cropped && (
              <button type="button" onClick={onClearCrop} className="h-9 flex-1 rounded-[10px] border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                Remove crop
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Tip: double-click a photo on the card to crop it.</p>
        </Group>
      )}

      {multi && (
        <Group title="Selection">
          <button type="button" onClick={actions.group} className="flex h-9 w-full items-center justify-center gap-2 rounded-[10px] border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            <GroupIcon className="size-4" />
            Group items
          </button>
        </Group>
      )}

      <Group title="Effects" collapsible defaultOpen={false}>
        <SliderField
          label="Opacity"
          value={opacity}
          min={0}
          max={1}
          step={0.05}
          display={`${Math.round(opacity * 100)}%`}
          onChange={(v) => {
            setOpacity(v);
            patch({ opacity: v });
          }}
          onCommit={commit}
        />
        <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
          Drop shadow
          <input type="checkbox" checked={Boolean(selected.shadow)} onChange={(e) => onShadowToggle(e.target.checked)} className="size-4 accent-[var(--brand-navy)]" />
        </label>
        {(text || shape) && (
          <div className="space-y-1.5">
            <p className="text-xs text-slate-600 dark:text-slate-300">Gradient fill</p>
            <GradientPairButtons
              from={fillGradFrom}
              to={fillGradTo}
              onFromChange={setFillGradFrom}
              onToChange={setFillGradTo}
              onLinear={() => onFillGradient("linear")}
              onRadial={() => onFillGradient("radial")}
            />
          </div>
        )}
      </Group>

      <Group title="Position & arrange" collapsible defaultOpen={false}>
        <div>
          <p className="mb-1.5 text-[11px] text-slate-500">{multi ? "Align items" : "Align on card"}</p>
          <div className="flex gap-1">
            {(
              [
                ["left", AlignStartVertical, "Left"],
                ["center", AlignCenterVertical, "Centre"],
                ["right", AlignEndVertical, "Right"],
                ["top", AlignStartHorizontal, "Top"],
                ["middle", AlignCenterHorizontal, "Middle"],
                ["bottom", AlignEndHorizontal, "Bottom"],
              ] as const
            ).map(([mode, Icon, label]) => (
              <IconChoice key={mode} label={`Align ${label.toLowerCase()}`} onClick={() => onAlign(mode)}>
                <Icon className="size-4" />
              </IconChoice>
            ))}
          </div>
        </div>
        {multi && (
          <div className="flex gap-1">
            <IconChoice label="Space evenly across" onClick={() => onDistribute("horizontal")}>
              <span className="text-xs font-medium">Space across</span>
            </IconChoice>
            <IconChoice label="Space evenly down" onClick={() => onDistribute("vertical")}>
              <span className="text-xs font-medium">Space down</span>
            </IconChoice>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-[11px] text-slate-500">Layer order</p>
          <div className="flex gap-1">
            <IconChoice label="Bring to front" onClick={actions.bringFront}>
              <ArrowUpToLine className="size-4" />
            </IconChoice>
            <IconChoice label="Bring forward" onClick={actions.bringForward}>
              <ArrowUp className="size-4" />
            </IconChoice>
            <IconChoice label="Send backward" onClick={actions.sendBackward}>
              <ArrowDown className="size-4" />
            </IconChoice>
            <IconChoice label="Send to back" onClick={actions.sendBack}>
              <ArrowDownToLine className="size-4" />
            </IconChoice>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[11px] text-slate-500">Flip &amp; rotate</p>
          <div className="flex gap-1">
            <IconChoice label="Flip horizontally" onClick={() => onFlip("x")}>
              <FlipHorizontal2 className="size-4" />
            </IconChoice>
            <IconChoice label="Flip vertically" onClick={() => onFlip("y")}>
              <FlipVertical2 className="size-4" />
            </IconChoice>
            <IconChoice label="Rotate left" onClick={() => onRotate(-90)}>
              <RotateCcw className="size-4" />
            </IconChoice>
            <IconChoice label="Rotate right" onClick={() => onRotate(90)}>
              <RotateCw className="size-4" />
            </IconChoice>
          </div>
        </div>
        <div className="flex gap-1">
          <IconChoice label={locked ? "Unlock" : "Lock in place"} active={locked} onClick={actions.toggleLock}>
            {locked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
            <span className="ml-1.5 text-xs font-medium">{locked ? "Locked" : "Lock"}</span>
          </IconChoice>
          {selected.type === "group" && (
            <IconChoice label="Ungroup" onClick={actions.ungroup}>
              <Ungroup className="size-4" />
              <span className="ml-1.5 text-xs font-medium">Ungroup</span>
            </IconChoice>
          )}
        </div>
      </Group>
    </>
  );
}

/* ------------------------------------------------------------------ layers */

function layerIcon(layer: LayerItem) {
  const t = layer.type;
  const name = String(layer.object?.name || "");
  if (t === "textbox" || t === "i-text" || t === "text") return linkedField(layer.object) ? <Link2 className="size-3.5" /> : <Type className="size-3.5" />;
  if (t === "image") return name.startsWith("sticker:") ? <Sticker className="size-3.5" /> : <ImageIcon className="size-3.5" />;
  if (t === "ellipse" || t === "circle") return <Circle className="size-3.5" />;
  if (t === "triangle") return <Triangle className="size-3.5" />;
  if (t === "path") return <Pencil className="size-3.5" />;
  if (t === "group") return <Shapes className="size-3.5" />;
  return <Square className="size-3.5" />;
}

function LayersList({ layers, selected, onSelectLayer, onMoveLayer, onToggleLayerLock }: StudioInspectorProps) {
  if (layers.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
        <Layers className="size-6 text-slate-300" />
        <p className="text-sm text-slate-500">Nothing on the card yet.</p>
      </div>
    );
  }
  return (
    <>
      <p className="px-4 pb-2 pt-4 text-xs text-slate-500">Top of the list sits in front.</p>
      <ul className="px-2">
        {layers.map((layer, i) => {
          const active = selected === layer.object;
          return (
            <li key={layer.key} className="group/layer relative">
              <button
                type="button"
                onClick={() => onSelectLayer(layer.object)}
                className={`flex w-full items-center gap-2.5 rounded-lg py-2 pl-2.5 pr-24 text-left text-[13px] transition-colors ${
                  active ? "bg-primary/[0.08] font-medium text-primary" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ${active ? "bg-white text-primary dark:bg-slate-900" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}>
                  {layerIcon(layer)}
                </span>
                <span className="truncate">{layer.label}</span>
              </button>
              <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label={layer.locked ? "Unlock layer" : "Lock layer"}
                  title={layer.locked ? "Unlock" : "Lock"}
                  onClick={() => onToggleLayerLock(layer.object)}
                  className={`flex size-6 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 ${
                    layer.locked ? "text-[var(--brand-amber)]" : "text-slate-400 opacity-0 group-hover/layer:opacity-100 focus:opacity-100"
                  }`}
                >
                  {layer.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label="Move forward"
                  title="Move forward"
                  disabled={i === 0}
                  onClick={() => onMoveLayer(layer.object, "up")}
                  className="flex size-6 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-slate-200 hover:text-slate-700 focus:opacity-100 disabled:invisible group-hover/layer:opacity-100 dark:hover:bg-slate-700"
                >
                  <ArrowUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Move backward"
                  title="Move backward"
                  disabled={i === layers.length - 1}
                  onClick={() => onMoveLayer(layer.object, "down")}
                  className="flex size-6 items-center justify-center rounded-md text-slate-400 opacity-0 hover:bg-slate-200 hover:text-slate-700 focus:opacity-100 disabled:invisible group-hover/layer:opacity-100 dark:hover:bg-slate-700"
                >
                  <ArrowDown className="size-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
