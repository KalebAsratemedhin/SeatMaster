"use client";

import { Loader2 } from "lucide-react";
import { BOARD_RESIZE_HANDLES } from "./constants";
import type { BoardSize } from "./types";
import type { CardScene } from "@/lib/invitationScene";
import { SceneBackdrop } from "@/components/events/invitation-scene";

type StudioStageProps = {
  /** The guest-page backdrop, shown behind the card so the host sees it in place. */
  scene: CardScene | null;
  stageRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  boardSize: BoardSize;
  zoom: number;
  ready: boolean;
  initError: string | null;
  /** Floats at the top centre: card size, or the selection's toolbar. */
  topBar: React.ReactNode;
  /** Floats at the bottom centre: history and zoom. */
  bottomBar: React.ReactNode;
  onClearSelection: () => void;
  onResizeHandlePointerDown: (
    handle: (typeof BOARD_RESIZE_HANDLES)[number]["id"]
  ) => (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeHandlePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeHandlePointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
};

export function StudioStage({
  scene,
  stageRef,
  canvasRef,
  boardSize,
  zoom,
  ready,
  initError,
  topBar,
  bottomBar,
  onClearSelection,
  onResizeHandlePointerDown,
  onResizeHandlePointerMove,
  onResizeHandlePointerUp,
}: StudioStageProps) {
  const clearOnBackdrop = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClearSelection();
  };

  return (
    <div className="relative min-w-0 flex-1">
      {scene && <SceneBackdrop scene={scene} />}
      <div
        ref={stageRef}
        className={`absolute inset-0 overflow-auto ${
          scene ? "" : "bg-[#efebe6] bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,41,0.09)_1px,transparent_0)] [background-size:18px_18px] dark:bg-slate-950"
        }`}
        onMouseDown={clearOnBackdrop}
      >
        <div
          className="flex min-h-full min-w-full items-start justify-center px-4 pb-24 pt-20 sm:px-10"
          onMouseDown={clearOnBackdrop}
        >
          <div
            className="group/board relative bg-white shadow-[0_2px_4px_rgba(15,23,41,0.08),0_30px_60px_-20px_rgba(15,23,41,0.45)]"
            style={{ width: boardSize.width * zoom, height: boardSize.height * zoom }}
          >
            <canvas ref={canvasRef} />
            {BOARD_RESIZE_HANDLES.map((h) => (
              <div
                key={h.id}
                role="presentation"
                title="Drag to resize the card"
                className={`absolute z-20 size-2.5 rounded-[3px] border border-slate-400 bg-white opacity-0 shadow-sm transition-opacity group-hover/board:opacity-100 ${h.className}`}
                style={{ cursor: h.cursor }}
                onPointerDown={onResizeHandlePointerDown(h.id)}
                onPointerMove={onResizeHandlePointerMove}
                onPointerUp={onResizeHandlePointerUp}
                onPointerCancel={onResizeHandlePointerUp}
              />
            ))}
          </div>
        </div>
      </div>

      {!ready && !initError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#efebe6]/80 dark:bg-slate-950/80">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      )}
      {initError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <p className="text-sm text-destructive">{initError}</p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-3">
        <div className="pointer-events-auto max-w-full">{topBar}</div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
        <div className="pointer-events-auto">{bottomBar}</div>
      </div>
    </div>
  );
}
