// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FabricCanvas = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FabricObject = any;

export type BoardResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type LibraryPanel = "designs" | "text" | "elements" | "photos" | "background" | "scene";

export type Tool =
  | "select"
  | "text"
  | "rect"
  | "ellipse"
  | "triangle"
  | "line"
  | "curve"
  | "draw"
  | "upload";

export type BoardSize = { width: number; height: number };

/** What the floating toolbar and the Edit panel can do to the selection. */
export type SelectionActions = {
  /** Set props without re-rendering the panels (safe while dragging a slider). */
  patch: (p: Record<string, unknown>) => void;
  /** Re-read the selection into the panels and record an undo step. */
  commit: () => void;
  duplicate: () => void;
  remove: () => void;
  toggleLock: () => void;
  bringFront: () => void;
  sendBack: () => void;
  bringForward: () => void;
  sendBackward: () => void;
  group: () => void;
  ungroup: () => void;
  /** Open the crop window for the selected photo. */
  crop: () => void;
};
