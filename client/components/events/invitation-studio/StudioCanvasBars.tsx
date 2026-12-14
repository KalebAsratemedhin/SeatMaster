"use client";

import { useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  ChevronDown,
  Copy,
  Group,
  Lock,
  LockOpen,
  Minus,
  MoreHorizontal,
  Plus,
  Redo2,
  RectangleVertical,
  Trash2,
  Undo2,
  Ungroup,
  Crop,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isObjectLocked } from "@/lib/fabricInvitationActions";
import { BOARD_MAX_HEIGHT, BOARD_MAX_WIDTH, BOARD_MIN_HEIGHT, BOARD_MIN_WIDTH } from "./constants";
import { ColorButton, FontPicker, ToolbarButton, ToolbarDivider, hexOr } from "./studioControls";
import { CARD_SIZES, cardSizeLabel, isTextObject } from "./studioText";
import type { BoardSize, FabricObject, SelectionActions } from "./types";

const bar =
  "flex h-11 items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-1.5 shadow-[0_8px_24px_-10px_rgba(15,23,41,0.3)] dark:border-slate-700 dark:bg-slate-900";

/* ------------------------------------------------------------- card size */

export function SizePicker({
  boardSize,
  onApply,
}: {
  boardSize: BoardSize;
  onApply: (width: number, height: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [w, setW] = useState(String(boardSize.width));
  const [h, setH] = useState(String(boardSize.height));

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setW(String(boardSize.width));
          setH(String(boardSize.height));
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-[var(--brand-navy)] shadow-sm hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <RectangleVertical className="size-3.5 text-slate-500" />
          {cardSizeLabel(boardSize.width, boardSize.height)}
          <ChevronDown className="size-3.5 text-slate-400" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-64 p-1.5">
        {CARD_SIZES.map((s) => {
          const on = s.width === boardSize.width && s.height === boardSize.height;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                onApply(s.width, s.height);
                setOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <span className="flex size-7 items-center justify-center">
                <span
                  className="block border border-slate-400 bg-white dark:bg-slate-800"
                  style={{ width: (s.width / Math.max(s.width, s.height)) * 22, height: (s.height / Math.max(s.width, s.height)) * 22 }}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-[var(--brand-navy)] dark:text-white">{s.label}</span>
                <span className="block text-xs text-slate-500">
                  {s.hint} · {s.width} × {s.height}
                </span>
              </span>
              {on && <Check className="size-4 text-[var(--brand-amber)]" />}
            </button>
          );
        })}
        <form
          className="mt-1 border-t border-slate-200 px-2.5 pb-1.5 pt-2.5 dark:border-slate-700"
          onSubmit={(e) => {
            e.preventDefault();
            onApply(Number(w) || boardSize.width, Number(h) || boardSize.height);
            setOpen(false);
          }}
        >
          <p className="text-xs font-semibold text-slate-500">Custom size (px)</p>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              type="number"
              aria-label="Width"
              min={BOARD_MIN_WIDTH}
              max={BOARD_MAX_WIDTH}
              value={w}
              onChange={(e) => setW(e.target.value)}
              className="h-8 w-full min-w-0 rounded-lg border border-slate-200 px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <span className="text-slate-400">×</span>
            <input
              type="number"
              aria-label="Height"
              min={BOARD_MIN_HEIGHT}
              max={BOARD_MAX_HEIGHT}
              value={h}
              onChange={(e) => setH(e.target.value)}
              className="h-8 w-full min-w-0 rounded-lg border border-slate-200 px-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button type="submit" className="h-8 shrink-0 rounded-lg bg-[var(--brand-navy)] px-3 text-xs font-semibold text-white dark:bg-white dark:text-slate-900">
              Apply
            </button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------- zoom bar */

export function ZoomBar({
  zoom,
  onZoom,
  onFit,
  onUndo,
  onRedo,
}: {
  zoom: number;
  onZoom: (next: number) => void;
  onFit: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <div className={`${bar} h-10`}>
      <ToolbarButton label="Undo (⌘Z)" onClick={onUndo}>
        <Undo2 className="size-4" />
      </ToolbarButton>
      <ToolbarButton label="Redo (⌘⇧Z)" onClick={onRedo}>
        <Redo2 className="size-4" />
      </ToolbarButton>
      <ToolbarDivider />
      <ToolbarButton label="Zoom out" onClick={() => onZoom(zoom - 0.05)}>
        <Minus className="size-4" />
      </ToolbarButton>
      <span className="w-12 text-center text-[13px] font-semibold tabular-nums text-[var(--brand-navy)] dark:text-white">
        {Math.round(zoom * 100)}%
      </span>
      <ToolbarButton label="Zoom in" onClick={() => onZoom(zoom + 0.05)}>
        <Plus className="size-4" />
      </ToolbarButton>
      <ToolbarDivider />
      <button
        type="button"
        onClick={onFit}
        className="h-8 rounded-lg px-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        Fit
      </button>
    </div>
  );
}

/* ------------------------------------------------------------- selection */

const ALIGN_CYCLE = ["left", "center", "right", "justify"] as const;
const ALIGN_ICON = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };

/** Quick edits for the current selection, floating above the card. */
export function SelectionToolbar({
  selected,
  palette,
  actions,
}: {
  selected: FabricObject;
  palette: string[];
  actions: SelectionActions;
}) {
  const { patch, commit } = actions;
  const text = isTextObject(selected);
  const multi = selected.type === "activeselection" || selected.type === "activeSelection";
  const shape = ["rect", "ellipse", "triangle", "path", "line", "circle", "polygon"].includes(selected.type);
  const locked = isObjectLocked(selected);

  const align = (ALIGN_CYCLE as readonly string[]).includes(selected.textAlign) ? (selected.textAlign as (typeof ALIGN_CYCLE)[number]) : "left";
  const AlignIcon = ALIGN_ICON[align];
  const fontSize = Math.round(Number(selected.fontSize) || 24);
  const bold = Number(selected.fontWeight) >= 600 || selected.fontWeight === "bold";

  const set = (p: Record<string, unknown>) => {
    patch(p);
    commit();
  };

  return (
    <div className={`${bar} max-w-full overflow-x-auto`}>
      {text && (
        <>
          <FontPicker
            value={String(selected.fontFamily || "DM Sans")}
            onChange={(family) => set({ fontFamily: family })}
            className="w-40 sm:w-44"
          />
          <div className="ml-1 flex h-8 items-center rounded-lg border border-slate-200 dark:border-slate-700">
            <button type="button" aria-label="Smaller text" className="h-full px-2 text-slate-500 hover:text-[var(--brand-navy)]" onClick={() => set({ fontSize: Math.max(6, fontSize - 2) })}>
              <Minus className="size-3.5" />
            </button>
            <span className="w-9 border-x border-slate-200 text-center text-[13px] font-semibold leading-[30px] tabular-nums dark:border-slate-700">{fontSize}</span>
            <button type="button" aria-label="Larger text" className="h-full px-2 text-slate-500 hover:text-[var(--brand-navy)]" onClick={() => set({ fontSize: fontSize + 2 })}>
              <Plus className="size-3.5" />
            </button>
          </div>
          <ToolbarDivider />
          <ColorButton label="Text colour" value={hexOr(selected.fill, "#0f172a")} palette={palette} onChange={(c) => patch({ fill: c })} onCommit={commit} />
          <ToolbarButton label="Bold" active={bold} onClick={() => set({ fontWeight: bold ? "400" : "700" })}>
            <span className="text-[15px] font-bold">B</span>
          </ToolbarButton>
          <ToolbarButton label="Italic" active={selected.fontStyle === "italic"} onClick={() => set({ fontStyle: selected.fontStyle === "italic" ? "normal" : "italic" })}>
            <span className="font-serif text-[16px] italic">I</span>
          </ToolbarButton>
          <ToolbarButton
            label={`Align ${align}`}
            onClick={() => set({ textAlign: ALIGN_CYCLE[(ALIGN_CYCLE.indexOf(align) + 1) % ALIGN_CYCLE.length] })}
          >
            <AlignIcon className="size-4" />
          </ToolbarButton>
          <ToolbarDivider />
        </>
      )}

      {shape && (
        <>
          <ColorButton label="Fill" value={hexOr(selected.fill, "#e2e8f0")} palette={palette} onChange={(c) => patch({ fill: c })} onCommit={commit} />
          <ColorButton label="Outline" ring value={hexOr(selected.stroke, "#94a3b8")} palette={palette} onChange={(c) => patch({ stroke: c })} onCommit={commit} />
          <ToolbarDivider />
        </>
      )}

      {selected.type === "image" && (
        <>
          <button type="button" onClick={actions.crop} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
            <Crop className="size-4" />
            Crop
          </button>
          <ToolbarDivider />
        </>
      )}

      {multi && (
        <>
          <button type="button" onClick={actions.group} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
            <Group className="size-4" />
            Group
          </button>
          <ToolbarDivider />
        </>
      )}

      <ToolbarButton label="Duplicate (⌘D)" onClick={actions.duplicate}>
        <Copy className="size-4" />
      </ToolbarButton>
      <ToolbarButton label="Delete" onClick={actions.remove} className="hover:!text-red-600">
        <Trash2 className="size-4" />
      </ToolbarButton>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="More" title="More" className="flex size-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            <MoreHorizontal className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={actions.bringFront}>
            <ArrowUpToLine className="size-4" />
            Bring to front
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={actions.sendBack}>
            <ArrowDownToLine className="size-4" />
            Send to back
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={actions.toggleLock}>
            {locked ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
            {locked ? "Unlock" : "Lock"}
          </DropdownMenuItem>
          {selected.type === "group" && (
            <DropdownMenuItem onSelect={actions.ungroup}>
              <Ungroup className="size-4" />
              Ungroup
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
