"use client";

import { useRef, useState } from "react";
import {
  CalendarDays,
  Circle,
  Clock,
  ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  LayoutTemplate,
  MapPin,
  MessageSquare,
  Minus,
  PaintBucket,
  Palette,
  Wallpaper,
  Pencil,
  Shapes,
  Spline,
  Square,
  SquareCheck,
  Triangle,
  Type,
  Upload,
  X,
} from "lucide-react";
import { VIRTUAL_TEMPLATES, type VirtualTemplateId } from "@/lib/invitationCardDocument";
import { CARD_FRAMES } from "@/lib/invitationCardFrames";
import { SCENE_COLORS, type CardScene } from "@/lib/invitationScene";
import { SliderField } from "./studioControls";
import { INVITATION_FONTS } from "@/lib/invitationCardFonts";
import {
  INVITATION_STICKERS,
  STICKER_ATTRIBUTION,
  STICKER_CATEGORIES,
  STICKER_PACK_FILTERS,
  stickerPreviewSrc,
  type StickerItem,
} from "@/lib/invitationCardStickers";
import {
  INVITATION_PATTERNS,
  PATTERN_ATTRIBUTION,
  PATTERN_CATEGORIES,
  patternDataUrl,
  type PatternItem,
} from "@/lib/invitationCardPatterns";
import { InvitationTemplatePreview } from "@/components/events/invitation-template-preview";
import { SwatchRow } from "./studioControls";
import { EVENT_FIELDS, FONT_PAIRINGS, type EventField, type FontPairing, type TextRole } from "./studioText";
import { BrushControls, FilterChips, GradientPairButtons } from "./studioUi";
import type { LibraryPanel, Tool } from "./types";

const NAV: { id: LibraryPanel; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "designs", label: "Designs", icon: LayoutTemplate },
  { id: "text", label: "Text", icon: Type },
  { id: "elements", label: "Elements", icon: Shapes },
  { id: "photos", label: "Photos", icon: ImageIcon },
  { id: "background", label: "Background", icon: Palette },
  { id: "scene", label: "Backdrop", icon: Wallpaper },
];

const FIELD_ICON: Record<EventField, React.ComponentType<{ className?: string }>> = {
  name: Type,
  date: CalendarDays,
  time: Clock,
  venue: MapPin,
  message: MessageSquare,
  rsvp: SquareCheck,
};

const SHAPES: { id: Tool; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "rect", label: "Rectangle", icon: Square },
  { id: "ellipse", label: "Circle", icon: Circle },
  { id: "triangle", label: "Triangle", icon: Triangle },
  { id: "line", label: "Line", icon: Minus },
  { id: "curve", label: "Curve", icon: Spline },
  { id: "draw", label: "Draw", icon: Pencil },
];

const BG_COLORS = ["#ffffff", "#fbf8f2", "#f3e6cf", "#fce7f3", "#e0f2fe", "#dcfce7", "#121a2b", "#1c1917", "#7c2d12", "#14532d"];

/* ------------------------------------------------------------------ rail */

export function StudioLibraryRail({
  panel,
  libraryOpen,
  onOpenLibrary,
}: {
  panel: LibraryPanel;
  libraryOpen: boolean;
  onOpenLibrary: (panel: LibraryPanel) => void;
}) {
  return (
    <nav
      aria-label="Studio panels"
      className="flex w-[68px] shrink-0 flex-col gap-1 border-r border-slate-200 bg-white px-1.5 py-2.5 sm:w-[76px] sm:px-2 dark:border-slate-800 dark:bg-slate-900"
    >
      {NAV.map(({ id, label, icon: Icon }) => {
        const active = libraryOpen && panel === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onOpenLibrary(id)}
            aria-pressed={active}
            className={`flex flex-col items-center gap-1 rounded-xl px-0.5 pb-2 pt-2.5 text-[11px] transition-colors ${
              active
                ? "bg-primary/[0.08] font-semibold text-primary"
                : "font-medium text-slate-600 hover:bg-slate-100 hover:text-[var(--brand-navy)] dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className="size-5" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ panel */

export type StudioLibraryPanelProps = {
  panel: LibraryPanel;
  tool: Tool;
  hasTextSelected: boolean;
  stickerCat: string;
  stickerPack: string;
  patternCat: string;
  brushColor: string;
  brushWidth: number;
  bgSolid: string;
  bgGradFrom: string;
  bgGradTo: string;
  palette: string[];
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onToolClick: (t: Tool) => void;
  onAddText: (role: TextRole) => void;
  onAddEventText: (field: EventField) => void;
  onAddAllEventText: () => void;
  onApplyPairing: (pairing: FontPairing) => void;
  onApplyFont: (family: string) => void;
  onStickerCat: (id: string) => void;
  onStickerPack: (id: string) => void;
  onPatternCat: (id: string) => void;
  onBrushColor: (c: string) => void;
  onBrushWidth: (w: number) => void;
  onUploadFile: (file: File | undefined) => void;
  onPhotoAsCard: () => void;
  onAddSticker: (s: StickerItem) => void;
  onApplyPattern: (pattern: PatternItem, mode: "background" | "underlay" | "fill") => void;
  onApplyTemplate: (id: VirtualTemplateId) => void;
  /** The frame on the card now, or null. */
  frameId: string | null;
  onApplyFrame: (frameId: string | null) => void;
  scene: CardScene;
  sceneUploading: boolean;
  onSceneChange: (patch: Partial<CardScene>) => void;
  onSceneUpload: (file: File | undefined) => void;
  onBgSolid: (color: string) => void;
  onBgSolidCommit: () => void;
  onBgGradFrom: (c: string) => void;
  onBgGradTo: (c: string) => void;
  onBgGradient: (kind: "linear" | "radial") => void;
};

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const linkBtn = "text-xs font-semibold text-[var(--brand-amber)] hover:underline underline-offset-4";
const tile =
  "rounded-xl border border-slate-200 bg-[#fbfaf8] transition-colors hover:border-[var(--brand-amber)]/40 hover:bg-primary/[0.04] dark:border-slate-700 dark:bg-slate-800/60";

export function StudioLibraryPanel(props: StudioLibraryPanelProps) {
  const { panel, onClose, fileInputRef, onUploadFile } = props;
  const title = NAV.find((n) => n.id === panel)?.label;

  return (
    <aside className="absolute inset-y-0 left-[68px] z-30 flex w-[min(calc(100%-68px),300px)] shrink-0 flex-col border-r border-slate-200 bg-white shadow-xl sm:left-[76px] lg:static lg:z-auto lg:w-[300px] lg:shadow-none dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between px-[18px] pb-1 pt-4">
        <h2 className="text-[15px] font-semibold text-[var(--brand-navy)] dark:text-white">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
        >
          <X className="size-4" />
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void onUploadFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <div className="flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        {panel === "designs" && <DesignsPanel {...props} />}
        {panel === "text" && <TextPanel {...props} />}
        {panel === "elements" && <ElementsPanel {...props} />}
        {panel === "photos" && <PhotosPanel {...props} />}
        {panel === "background" && <BackgroundPanel {...props} />}
        {panel === "scene" && <ScenePanel {...props} />}
      </div>
    </aside>
  );
}

/* ---------------------------------------------------------------- designs */

function DesignsPanel({ onApplyTemplate, onPhotoAsCard, frameId, onApplyFrame }: StudioLibraryPanelProps) {
  return (
    <>
      <p className="text-[13px] leading-relaxed text-slate-500">Start from a design. It replaces what&apos;s on the card; Undo brings it back.</p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {VIRTUAL_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onApplyTemplate(t.id)}
            className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-[var(--brand-amber)]/50 dark:border-slate-700 dark:bg-slate-800"
          >
            <InvitationTemplatePreview template={t} />
            <div className="px-2.5 py-2">
              <p className="text-xs font-semibold text-[var(--brand-navy)] dark:text-white">{t.label}</p>
              <p className="line-clamp-1 text-[11px] text-slate-500">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
      <Section title="Frames">
        <p className="-mt-1 mb-2.5 text-xs leading-relaxed text-slate-500">Add or swap the border. Your text and background stay.</p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onApplyFrame(null)}
            aria-pressed={frameId === null}
            className={`flex aspect-[5/7] items-center justify-center rounded-lg border text-[11px] font-medium transition-colors ${
              frameId === null ? "border-[var(--brand-navy)] text-[var(--brand-navy)] ring-1 ring-[var(--brand-navy)]" : "border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
            }`}
          >
            No frame
          </button>
          {CARD_FRAMES.map((fr) => (
            <button
              key={fr.id}
              type="button"
              onClick={() => onApplyFrame(fr.id)}
              aria-pressed={frameId === fr.id}
              title={`${fr.label} · ${fr.occasion}`}
              className={`overflow-hidden rounded-lg border transition-colors ${
                frameId === fr.id ? "border-[var(--brand-navy)] ring-1 ring-[var(--brand-navy)]" : "border-slate-200 hover:border-[var(--brand-amber)]/60 dark:border-slate-700"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fr.src} alt={fr.label} className="aspect-[5/7] w-full" style={{ backgroundColor: fr.backdrop }} />
            </button>
          ))}
        </div>
      </Section>
      <button type="button" onClick={onPhotoAsCard} className={`${tile} mt-3 flex w-full items-center gap-3 px-3.5 py-3 text-left`}>
        <ImagePlus className="size-5 shrink-0 text-[var(--brand-amber)]" />
        <span>
          <span className="block text-sm font-medium text-[var(--brand-navy)] dark:text-white">Use your own photo</span>
          <span className="block text-xs text-slate-500">Fills the whole card</span>
        </span>
      </button>
    </>
  );
}

/* ---------------------------------------------------------------- text */

function TextPanel({
  hasTextSelected,
  onAddText,
  onAddEventText,
  onAddAllEventText,
  onApplyPairing,
  onApplyFont,
}: StudioLibraryPanelProps) {
  const [allFonts, setAllFonts] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => onAddText("heading")} className={`${tile} px-3.5 py-2.5 text-left`}>
          <span className="font-['Playfair_Display',serif] text-2xl leading-tight text-[var(--brand-navy)] dark:text-white">Add a heading</span>
        </button>
        <button type="button" onClick={() => onAddText("subheading")} className={`${tile} px-3.5 py-2.5 text-left`}>
          <span className="text-base font-semibold text-[var(--brand-navy)] dark:text-white">Add a subheading</span>
        </button>
        <button type="button" onClick={() => onAddText("body")} className={`${tile} px-3.5 py-2.5 text-left`}>
          <span className="text-[13px] text-slate-600 dark:text-slate-300">Add a line of body text</span>
        </button>
      </div>

      <div className="mt-6">
        <Section
          title="From your event"
          action={
            <button type="button" className={linkBtn} onClick={onAddAllEventText}>
              Insert all
            </button>
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {EVENT_FIELDS.map((f) => {
              const Icon = FIELD_ICON[f.id];
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onAddEventText(f.id)}
                  className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-dashed border-[#d6b89d] bg-[#fffaf3] px-3 text-[12.5px] font-medium text-[#7c2d12] transition-colors hover:border-solid hover:bg-[var(--brand-amber-light)] dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <Icon className="size-3.5 text-[var(--brand-amber)]" />
                  {f.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-slate-500">
            Linked text updates when you change the event&apos;s details. Typing over it unlinks it.
          </p>
        </Section>
      </div>

      <div className="mt-6">
        <Section
          title={hasTextSelected ? "Font pairings · applies to selection" : "Font pairings"}
          action={
            <button type="button" className={linkBtn} onClick={() => setAllFonts((v) => !v)}>
              {allFonts ? "Show pairings" : "All fonts"}
            </button>
          }
        >
          {allFonts ? (
            <div className="flex flex-col gap-1">
              {INVITATION_FONTS.map((f) => (
                <button
                  key={f.family}
                  type="button"
                  onClick={() => onApplyFont(f.family)}
                  className="rounded-lg px-2.5 py-1.5 text-left text-[19px] leading-snug text-[var(--brand-navy)] hover:bg-slate-100 dark:text-white dark:hover:bg-slate-800"
                  style={{ fontFamily: `"${f.family}", serif` }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {FONT_PAIRINGS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPairing(p)}
                  className="flex h-[78px] flex-col justify-center rounded-xl border border-slate-200 px-3 text-left transition-colors hover:border-[var(--brand-amber)]/50 hover:bg-primary/[0.04] dark:border-slate-700"
                >
                  <span
                    className="truncate text-xl leading-tight text-[var(--brand-navy)] dark:text-white"
                    style={{ fontFamily: `"${p.heading.fontFamily}", serif`, fontStyle: p.heading.fontStyle, fontWeight: p.heading.fontWeight ? Number(p.heading.fontWeight) : undefined }}
                  >
                    {p.name}
                  </span>
                  <span className="mt-1 truncate text-[11px] text-slate-500">
                    {p.heading.fontFamily === p.body.fontFamily ? p.body.fontFamily : `with ${p.body.fontFamily}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- elements */

function ElementsPanel({
  tool,
  stickerCat,
  stickerPack,
  brushColor,
  brushWidth,
  onToolClick,
  onStickerCat,
  onStickerPack,
  onBrushColor,
  onBrushWidth,
  onAddSticker,
}: StudioLibraryPanelProps) {
  const stickers = INVITATION_STICKERS.filter(
    (s) => (stickerCat === "all" || s.category === stickerCat) && (stickerPack === "all" || s.pack === stickerPack)
  );
  return (
    <>
      <Section title="Shapes & lines">
        <div className="grid grid-cols-3 gap-2">
          {SHAPES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onToolClick(id === "draw" && tool === "draw" ? "select" : id)}
              aria-pressed={tool === id}
              className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[11px] font-medium transition-colors ${
                tool === id
                  ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-slate-200 text-slate-600 hover:border-[var(--brand-amber)]/40 hover:bg-primary/[0.04] dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              <Icon className="size-5" />
              {id === "draw" && tool === "draw" ? "Stop" : label}
            </button>
          ))}
        </div>
        {tool === "draw" && (
          <BrushControls brushColor={brushColor} brushWidth={brushWidth} onColorChange={onBrushColor} onWidthChange={onBrushWidth} />
        )}
      </Section>

      <Section title="Stickers">
        <FilterChips items={STICKER_PACK_FILTERS} value={stickerPack} onChange={onStickerPack} />
        <FilterChips
          items={STICKER_CATEGORIES}
          value={stickerCat}
          onChange={onStickerCat}
          activeClassName="bg-[var(--brand-navy)] text-white dark:bg-white dark:text-slate-900"
        />
        <div className="grid grid-cols-3 gap-2">
          {stickers.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.label}
              onClick={() => void onAddSticker(s)}
              className="aspect-square rounded-xl border border-slate-200 bg-[#fbfaf8] p-2 transition-colors hover:border-[var(--brand-amber)]/50 dark:border-slate-700 dark:bg-slate-800/50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={stickerPreviewSrc(s)} alt={s.label} className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-snug text-slate-400">{STICKER_ATTRIBUTION.short}.</p>
      </Section>
    </>
  );
}

/* ---------------------------------------------------------------- photos */

function PhotosPanel({ fileInputRef, onPhotoAsCard }: StudioLibraryPanelProps) {
  return (
    <>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center transition-colors hover:border-[var(--brand-amber)]/60 hover:bg-primary/[0.04] dark:border-slate-600"
      >
        <Upload className="size-6 text-[var(--brand-amber)]" />
        <span className="text-sm font-semibold text-[var(--brand-navy)] dark:text-white">Upload a photo</span>
        <span className="text-xs text-slate-500">JPG, PNG or WebP. Added on top of your design.</span>
      </button>
      <button type="button" onClick={onPhotoAsCard} className={`${tile} mt-3 flex w-full items-center gap-3 px-3.5 py-3 text-left`}>
        <ImagePlus className="size-5 shrink-0 text-[var(--brand-amber)]" />
        <span>
          <span className="block text-sm font-medium text-[var(--brand-navy)] dark:text-white">Use a photo as the whole card</span>
          <span className="block text-xs text-slate-500">Replaces the current design</span>
        </span>
      </button>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Select a photo on the card to crop it or add a filter in the panel on the right.
      </p>
    </>
  );
}

/* ---------------------------------------------------------------- background */

/* ---------------------------------------------------------------- backdrop */

function ScenePanel({ scene, sceneUploading, onSceneChange, onSceneUpload }: StudioLibraryPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <p className="text-[13px] leading-relaxed text-slate-500">
        What guests see behind the envelope and the card on their invitation page, all the way down.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          onSceneUpload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <Section title="Photo">
        {scene.image ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="relative aspect-[4/3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={scene.image} alt="Backdrop photo" className="absolute inset-0 size-full object-cover" />
              <div className="absolute inset-0 bg-black" style={{ opacity: scene.dim }} />
              {sceneUploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/60">
                  <Loader2 className="size-5 animate-spin text-[var(--brand-navy)]" />
                </div>
              )}
            </div>
            <div className="flex divide-x divide-slate-200 border-t border-slate-200 text-xs font-semibold dark:divide-slate-700 dark:border-slate-700">
              <button type="button" onClick={() => inputRef.current?.click()} disabled={sceneUploading} className="flex-1 py-2.5 text-[var(--brand-navy)] hover:bg-slate-50 dark:text-white dark:hover:bg-slate-800">
                Replace
              </button>
              <button type="button" onClick={() => onSceneChange({ image: null })} disabled={sceneUploading} className="flex-1 py-2.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950">
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={sceneUploading}
            className={`${tile} flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 border-dashed text-center`}
          >
            {sceneUploading ? (
              <Loader2 className="size-6 animate-spin text-[var(--brand-amber)]" />
            ) : (
              <ImagePlus className="size-6 text-[var(--brand-amber)]" />
            )}
            <span className="text-sm font-medium text-[var(--brand-navy)] dark:text-white">{sceneUploading ? "Uploading…" : "Upload a photo"}</span>
            <span className="px-6 text-xs text-slate-500">The venue, the couple, a texture. Wide photos work best.</span>
          </button>
        )}
      </Section>

      {scene.image && (
        <Section title="Darken photo">
          <SliderField
            label="So the card stands out"
            value={Math.round(scene.dim * 100)}
            min={0}
            max={70}
            step={5}
            display={`${Math.round(scene.dim * 100)}%`}
            onChange={(v) => onSceneChange({ dim: v / 100 })}
            onCommit={() => {}}
          />
        </Section>
      )}

      <Section title={scene.image ? "Colour while the photo loads" : "Colour"}>
        <div className="flex flex-wrap gap-2">
          {SCENE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSceneChange({ color: c })}
              aria-label={`Backdrop colour ${c}`}
              aria-pressed={scene.color.toLowerCase() === c}
              className={`size-8 rounded-full border transition-transform hover:scale-105 ${
                scene.color.toLowerCase() === c ? "ring-2 ring-[var(--brand-navy)] ring-offset-2" : "border-slate-200"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
          <label className="relative flex size-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 hover:border-slate-400" title="Custom colour">
            <Plus className="size-3.5" />
            <input type="color" value={scene.color} onChange={(e) => onSceneChange({ color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
        </div>
      </Section>
    </>
  );
}

function BackgroundPanel({
  bgSolid,
  bgGradFrom,
  bgGradTo,
  palette,
  patternCat,
  onPatternCat,
  onApplyPattern,
  onBgSolid,
  onBgSolidCommit,
  onBgGradFrom,
  onBgGradTo,
  onBgGradient,
}: StudioLibraryPanelProps) {
  const colors = [...new Set([...palette, ...BG_COLORS])].slice(0, 13);
  const patterns = patternCat === "all" ? INVITATION_PATTERNS : INVITATION_PATTERNS.filter((p) => p.category === patternCat);
  return (
    <>
      <Section title="Colour">
        <SwatchRow
          palette={colors}
          value={bgSolid}
          onPick={(c) => {
            onBgSolid(c);
            onBgSolidCommit();
          }}
          onCustom={onBgSolid}
          onCustomCommit={onBgSolidCommit}
        />
      </Section>

      <Section title="Gradient">
        <div className="space-y-2">
          <GradientPairButtons
            from={bgGradFrom}
            to={bgGradTo}
            onFromChange={onBgGradFrom}
            onToChange={onBgGradTo}
            onLinear={() => onBgGradient("linear")}
            onRadial={() => onBgGradient("radial")}
          />
        </div>
      </Section>

      <Section title="Patterns">
        <FilterChips items={PATTERN_CATEGORIES} value={patternCat} onChange={onPatternCat} />
        <div className="grid grid-cols-2 gap-2">
          {patterns.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                title={`Use ${p.label} as the background`}
                onClick={() => void onApplyPattern(p, "background")}
                className="block aspect-[4/3] w-full"
                style={{ backgroundColor: p.backdrop, backgroundImage: `url("${patternDataUrl(p)}")`, backgroundRepeat: "repeat" }}
              />
              <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-2 py-1.5 dark:border-slate-700">
                <p className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">{p.label}</p>
                <button
                  type="button"
                  title="Fill the selected shape with this pattern"
                  aria-label={`Fill the selected shape with ${p.label}`}
                  onClick={() => void onApplyPattern(p, "fill")}
                  className="flex size-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-[var(--brand-amber-light)] hover:text-[var(--brand-amber)]"
                >
                  <PaintBucket className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-snug text-slate-400">{PATTERN_ATTRIBUTION}</p>
      </Section>
    </>
  );
}
