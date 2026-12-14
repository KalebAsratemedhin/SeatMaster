"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import {
  useGetEventQuery,
  useGetInvitationCardQuery,
  useUpsertInvitationCardMutation,
} from "@/lib/api/eventsApi";
import { getErrorMessage } from "@/lib/api/errors";
import type { RootState } from "@/lib/store";
import {
  CARD_ARTBOARD,
  applyVirtualTemplateToCanvas,
  documentFromFabricCanvas,
  type VirtualTemplateId,
  parseCardDocument,
} from "@/lib/invitationCardDocument";
import { DEFAULT_SCENE, isDefaultScene, parseScene, type CardScene } from "@/lib/invitationScene";
import {
  alignObjects,
  applyImageCropRect,
  applyImageFilter,
  applyObjectGradientFill,
  applyPatternFill,
  applyPatternToCanvasBackground,
  applyShadow,
  applyStrokeDash,
  addPatternUnderlay,
  bringToFront,
  clearImageCrop,
  createStickerObject,
  distributeObjects,
  flipObject,
  getImageCrop,
  getImageSourceSize,
  getLayerItems,
  isCardPhoto,
  isObjectLocked,
  loadFullBleedCardImage,
  loadImageFromUrl,
  persistEphemeralFabricImages,
  moveLayer,
  objectFromJson,
  rotateObjectBy,
  selectLayerObject,
  sendToBack,
  setCanvasBackgroundGradient,
  setCanvasBackgroundSolid,
  readCanvasBackgroundColors,
  setObjectLocked,
  cloneObjectJson,
  applyFrame,
  findFrameObject,
  type ImageCropRect,
} from "@/lib/fabricInvitationActions";
import { FRAME_NAME_PREFIX, FRAME_VIEWBOX, findFrame } from "@/lib/invitationCardFrames";
import type { PatternItem } from "@/lib/invitationCardPatterns";
import type { StickerItem } from "@/lib/invitationCardStickers";
import { downloadInvitationCardPng } from "@/lib/renderInvitationCardPng";
import {
  bannerFileError,
  isAcceptedBannerFile,
  uploadBanner,
  uploadInvitationAsset,
  uploadInvitationPreview,
} from "@/lib/api/uploadApi";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2 } from "lucide-react";

const ROLE_TEXT: Record<TextRole, string> = {
  heading: "Add a heading",
  subheading: "Add a subheading",
  body: "Add a line of body text",
};
const PALETTE_FALLBACK = ["#0f172a", "#ffffff", "#b45309", "#7c2d12", "#64748b", "#e7c48a"];
const clampZoom = (z: number) => Math.min(2, Math.max(0.1, +z.toFixed(2)));
import { toast } from "sonner";
import { SelectionToolbar, SizePicker, ZoomBar } from "./StudioCanvasBars";
import { StudioHeader } from "./StudioHeader";
import { ImageCropDialog } from "./ImageCropDialog";
import { StudioInspector } from "./StudioInspector";
import { StudioLibraryPanel, StudioLibraryRail } from "./StudioLibrary";
import { StudioStage } from "./StudioStage";
import {
  EVENT_FIELDS,
  FIELD_STYLE,
  ROLE_STYLE,
  cardPalette,
  contrastText,
  eventFieldText,
  isTextObject,
  linkName,
  type EventField,
  type FontPairing,
  type TextRole,
} from "./studioText";
import type { BoardSize, FabricCanvas, FabricObject, LibraryPanel, SelectionActions, Tool } from "./types";
import { useBoardResize } from "./useBoardResize";
import { useFabricHistory } from "./useFabricHistory";
import { useFabricStudio } from "./useFabricStudio";
import { useStudioKeyboard } from "./useStudioKeyboard";

export function InvitationCardWorkspace({ eventId }: { eventId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const mode = searchParams.get("mode");
  const photoCardInputRef = useRef<HTMLInputElement | null>(null);
  const photoCardPromptedRef = useRef(false);
  const token = useSelector((s: RootState) => s.auth.token);
  const user = useSelector((s: RootState) => s.auth.user);

  const { data: event, isLoading: eventLoading, error: eventError } = useGetEventQuery(eventId, {
    skip: !eventId || !token,
  });
  const {
    data: card,
    isLoading: cardLoading,
    error: cardError,
    isError: cardIsError,
  } = useGetInvitationCardQuery(eventId, { skip: !eventId || !token });
  const [upsertCard, { isLoading: isSaving }] = useUpsertInvitationCardMutation();

  const cardMissing =
    cardIsError &&
    typeof cardError === "object" &&
    cardError &&
    "status" in cardError &&
    (cardError as { status?: number }).status === 404;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fabricRef = useRef<FabricCanvas | null>(null);
  const hydratedRef = useRef(false);
  const clipboardRef = useRef<Record<string, unknown> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState(0.4);
  const [boardSize, setBoardSize] = useState<BoardSize>({
    width: CARD_ARTBOARD.width,
    height: CARD_ARTBOARD.height,
  });
  const [selected, setSelected] = useState<FabricObject | null>(null);
  const [inspectorRev, setInspectorRev] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [stickerCat, setStickerCat] = useState<string>("all");
  const [stickerPack, setStickerPack] = useState<string>("all");
  const [panel, setPanel] = useState<LibraryPanel>("designs");
  const [libraryOpen, setLibraryOpen] = useState(true);
  /** Below lg the settings panel is an overlay, closed until asked for. */
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  /** Once the host zooms or drags the card edges, stop auto-fitting. */
  const fitLockedRef = useRef(false);
  // Unsaved-changes tracking: every history change bumps editCount.
  const [editCount, setEditCount] = useState(0);
  const [savedCount, setSavedCount] = useState(0);
  const dirty = editCount !== savedCount;
  const bgPendingRef = useRef<Promise<unknown> | null>(null);

  // Small screens: start with the side panel closed.
  useLayoutEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    setLibraryOpen(false);
  }, []);
  const [patternCat, setPatternCat] = useState<string>("all");
  const [initError, setInitError] = useState<string | null>(null);
  const [shellMounted, setShellMounted] = useState(false);
  const [brushColor, setBrushColor] = useState("#0f172a");
  const [brushWidth, setBrushWidth] = useState(3);
  const [bgSolid, setBgSolid] = useState("#ffffff");
  const [bgGradFrom, setBgGradFrom] = useState("#ffffff");
  const [bgGradTo, setBgGradTo] = useState("#fce7f3");
  const [fillGradFrom, setFillGradFrom] = useState("#fbcfe8");
  const [fillGradTo, setFillGradTo] = useState("#fda4af");
  /** The photo being cropped, with what the crop window needs, read when it opened. */
  const [cropping, setCropping] = useState<{
    target: FabricObject;
    src: string;
    sourceSize: { width: number; height: number };
    crop: ImageCropRect;
    lockedAspect: number | null;
  } | null>(null);
  const [layersTick, setLayersTick] = useState(0);
  const [pendingTemplateId, setPendingTemplateId] = useState<VirtualTemplateId | null>(null);

  const refreshLayers = useCallback(() => setLayersTick((n) => n + 1), []);
  const onStackChange = useCallback(() => {
    setLayersTick((n) => n + 1);
    setEditCount((n) => n + 1);
  }, []);
  const { pushHistory, resetHistoryFromCanvas, undo, redo, runWithoutHistory, historyRef } =
    useFabricHistory({ fabricRef, onStackChange });

  const refreshSelection = useCallback(
    (obj?: FabricObject | null, options?: { commit?: boolean }) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      canvas.requestRenderAll();
      const next = obj !== undefined ? obj : (canvas.getActiveObject() ?? null);
      setSelected(next);
      setInspectorRev((n) => n + 1);
      if (options?.commit) pushHistory();
    },
    [pushHistory]
  );

  const syncBackgroundControls = useCallback(() => {
    const { solid, gradient } = readCanvasBackgroundColors(fabricRef.current);
    if (solid) setBgSolid(solid);
    if (gradient) {
      setBgGradFrom(gradient.from);
      setBgGradTo(gradient.to);
    }
  }, []);

  const handleSelectionFromCanvas = useCallback((obj: FabricObject | null) => {
    setSelected(obj);
    setInspectorRev((n) => n + 1);
  }, []);

  useFabricStudio({
    shellMounted,
    canvasRef,
    fabricRef,
    boardSize,
    zoom,
    tool,
    brushColor,
    brushWidth,
    ready,
    setReady,
    setInitError,
    setBoardSize,
    syncBackgroundControls,
    hydratedRef,
    event,
    card,
    cardLoading,
    cardMissing,
    historyRef,
    resetHistoryFromCanvas,
    runWithoutHistory,
    pushHistory,
    onSelectionChange: handleSelectionFromCanvas,
    refreshLayers,
  });

  // Backdrop behind the card on the guest page: the saved one until the host changes it.
  const savedScene = useMemo(() => parseScene(parseCardDocument(card?.document)?.scene), [card?.document]);
  const [sceneDraft, setSceneDraft] = useState<CardScene | null>(null);
  const scene = sceneDraft ?? savedScene ?? DEFAULT_SCENE;
  const [sceneUploading, setSceneUploading] = useState(false);

  const changeScene = useCallback(
    (patch: Partial<CardScene>) => {
      setSceneDraft({ ...scene, ...patch });
      setEditCount((n) => n + 1);
    },
    [scene]
  );

  const uploadScene = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        toast.error("Choose an image file.");
        return;
      }
      setSceneUploading(true);
      try {
        const url = await uploadInvitationAsset(file, file.name || "backdrop.jpg");
        changeScene({ image: url });
      } catch {
        toast.error("Couldn’t upload the photo. Try again.");
      } finally {
        setSceneUploading(false);
      }
    },
    [changeScene]
  );

  const snapshotDocument = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return null;
    return {
      ...documentFromFabricCanvas(canvas),
      width: boardSize.width,
      height: boardSize.height,
      ...(isDefaultScene(scene) ? {} : { scene }),
    };
  }, [boardSize.width, boardSize.height, scene]);

  const handleUndo = useCallback(async () => {
    await undo();
    const canvas = fabricRef.current;
    syncBackgroundControls();
    refreshSelection(canvas?.getActiveObject() ?? null);
  }, [undo, refreshSelection, syncBackgroundControls]);

  const handleRedo = useCallback(async () => {
    await redo();
    const canvas = fabricRef.current;
    syncBackgroundControls();
    refreshSelection(canvas?.getActiveObject() ?? null);
  }, [redo, refreshSelection, syncBackgroundControls]);

  const addObjectAndSelect = useCallback(
    (obj: FabricObject) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      // Fabric caret misaligns under zoom when objectCaching is on for text.
      if (obj.type === "textbox" || obj.type === "i-text" || obj.type === "text") {
        obj.set({ objectCaching: false });
      }
      canvas.add(obj);
      canvas.setActiveObject(obj);
      refreshSelection(obj, { commit: true });
      setTool("select");
    },
    [refreshSelection]
  );

  const placeAtCenter = useCallback(
    async (factory: () => Promise<FabricObject> | FabricObject) => {
      const obj = await factory();
      obj.set({
        left: boardSize.width / 2,
        top: boardSize.height / 2,
        originX: "center",
        originY: "center",
      });
      addObjectAndSelect(obj);
    },
    [addObjectAndSelect, boardSize.height, boardSize.width]
  );

  const makeTextbox = useCallback(
    async (text: string, style: (typeof ROLE_STYLE)[TextRole], extra?: Record<string, unknown>) => {
      const fabric = await import("fabric");
      const { widthShare, ...rest } = style;
      return new fabric.Textbox(text, {
        ...rest,
        width: Math.round(boardSize.width * widthShare),
        fill: contrastText(bgSolid),
        textAlign: "center",
        objectCaching: false,
        ...extra,
      });
    },
    [bgSolid, boardSize.width]
  );

  const addText = useCallback(
    (role: TextRole) => void placeAtCenter(() => makeTextbox(ROLE_TEXT[role], ROLE_STYLE[role])),
    [makeTextbox, placeAtCenter]
  );

  const addEventText = useCallback(
    (field: EventField) => {
      if (!event) return;
      void placeAtCenter(() => makeTextbox(eventFieldText(event, field), FIELD_STYLE[field], { name: linkName(field) }));
    },
    [event, makeTextbox, placeAtCenter]
  );

  /** Stack every event detail down the card as linked text. */
  const addAllEventText = useCallback(async () => {
    const canvas = fabricRef.current;
    if (!canvas || !event) return;
    let y = boardSize.height * 0.14;
    const gaps: Record<EventField, number> = { name: 56, date: 18, time: 56, venue: 56, message: 72, rsvp: 0 };
    const added: FabricObject[] = [];
    for (const f of EVENT_FIELDS) {
      const obj = await makeTextbox(eventFieldText(event, f.id), FIELD_STYLE[f.id], { name: linkName(f.id) });
      obj.set({ left: boardSize.width / 2, top: y, originX: "center", originY: "top" });
      obj.setCoords();
      canvas.add(obj);
      added.push(obj);
      y += (obj.height || 0) + gaps[f.id];
    }
    // Leave the block selected so it can be moved, grouped or deleted in one go.
    const { ActiveSelection } = await import("fabric");
    const selection = new ActiveSelection(added, { canvas });
    canvas.setActiveObject(selection);
    refreshSelection(selection, { commit: true });
    setTool("select");
  }, [boardSize.height, boardSize.width, event, makeTextbox, refreshSelection]);

  const applyPairing = useCallback(
    async (pairing: FontPairing) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      const active = canvas.getActiveObject();
      if (isTextObject(active)) {
        const isHeading = (Number(active.fontSize) || 0) >= 40;
        active.set({ fontStyle: "normal", fontWeight: "400", ...(isHeading ? pairing.heading : pairing.body) });
        refreshSelection(active, { commit: true });
        return;
      }
      const heading = await makeTextbox("Your heading", { ...ROLE_STYLE.heading, ...pairing.heading });
      const body = await makeTextbox("A line of details", { ...ROLE_STYLE.body, ...pairing.body });
      const gap = 24;
      const top = boardSize.height / 2 - ((heading.height || 0) + gap + (body.height || 0)) / 2;
      heading.set({ left: boardSize.width / 2, top, originX: "center", originY: "top" });
      body.set({ left: boardSize.width / 2, top: top + (heading.height || 0) + gap, originX: "center", originY: "top" });
      heading.setCoords();
      body.setCoords();
      canvas.add(heading, body);
      canvas.setActiveObject(heading);
      refreshSelection(heading, { commit: true });
      setTool("select");
    },
    [boardSize.height, boardSize.width, makeTextbox, refreshSelection]
  );

  const handleToolClick = useCallback(
    async (t: Tool) => {
      setTool(t);
      if (t === "select" || t === "draw") return;

      const fabric = await import("fabric");
      if (t === "text") {
        await placeAtCenter(
          () =>
            new fabric.Textbox("Your text", {
              width: 400,
              fontSize: 36,
              fontFamily: "Playfair Display",
              fill: "#0f172a",
              textAlign: "center",
            })
        );
        return;
      }
      if (t === "rect") {
        await placeAtCenter(
          () =>
            new fabric.Rect({
              width: 240,
              height: 160,
              fill: "#e2e8f0",
              stroke: "#94a3b8",
              strokeWidth: 2,
              rx: 12,
              ry: 12,
            })
        );
        return;
      }
      if (t === "ellipse") {
        await placeAtCenter(
          () =>
            new fabric.Ellipse({
              rx: 100,
              ry: 80,
              fill: "#fbcfe8",
              stroke: "#db2777",
              strokeWidth: 2,
            })
        );
        return;
      }
      if (t === "triangle") {
        await placeAtCenter(
          () =>
            new fabric.Triangle({
              width: 180,
              height: 160,
              fill: "#bbf7d0",
              stroke: "#16a34a",
              strokeWidth: 2,
            })
        );
        return;
      }
      if (t === "line") {
        const line = new fabric.Line([0, 0, 320, 0], {
          stroke: "#64748b",
          strokeWidth: 4,
        });
        line.set({
          left: boardSize.width / 2,
          top: boardSize.height / 2,
          originX: "center",
          originY: "center",
        });
        addObjectAndSelect(line);
        return;
      }
      if (t === "curve") {
        const path = new fabric.Path("M 0 40 Q 160 -40 320 40", {
          fill: "",
          stroke: "#0f172a",
          strokeWidth: 3,
          left: boardSize.width / 2 - 160,
          top: boardSize.height / 2,
        });
        addObjectAndSelect(path);
        return;
      }
      if (t === "upload") {
        fileInputRef.current?.click();
        setTool("select");
      }
    },
    [addObjectAndSelect, boardSize.height, boardSize.width, placeAtCenter]
  );

  const handleUploadFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      const err = bannerFileError(file);
      if (err) {
        toast.error(err);
        return;
      }
      if (!isAcceptedBannerFile(file)) {
        toast.error("Please choose an image file");
        return;
      }
      try {
        toast.message("Uploading image…");
        const url = await uploadBanner(file);
        const img = await loadImageFromUrl(url, file.name);
        addObjectAndSelect(img);
      } catch {
        toast.error("Could not load uploaded image");
      }
    },
    [addObjectAndSelect]
  );

  const handlePhotoAsCard = useCallback(
    async (file: File | undefined) => {
      const canvas = fabricRef.current;
      if (!file || !canvas) {
        toast.error("Please choose an image file");
        return;
      }
      const err = bannerFileError(file);
      if (err) {
        toast.error(err);
        return;
      }
      try {
        toast.message("Uploading card photo…");
        const url = await uploadBanner(file);
        const img = await loadFullBleedCardImage(url, boardSize, file.name);
        canvas.clear();
        await setCanvasBackgroundSolid(canvas, "#ffffff");
        syncBackgroundControls();
        canvas.add(img);
        sendToBack(canvas, img);
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        refreshSelection(null, { commit: true });
        toast.success("Card photo placed — save when ready");
      } catch {
        toast.error("Could not place card photo");
      }
    },
    [boardSize, refreshSelection, syncBackgroundControls]
  );

  useEffect(() => {
    if (mode !== "photo-card" || !ready || photoCardPromptedRef.current) return;
    photoCardPromptedRef.current = true;
    // Defer so the studio shell is interactive
    const t = window.setTimeout(() => photoCardInputRef.current?.click(), 200);
    return () => window.clearTimeout(t);
  }, [mode, ready]);

  const addSticker = useCallback(
    async (sticker: StickerItem) => {
      try {
        const obj = await createStickerObject(sticker);
        addObjectAndSelect(obj);
      } catch (err) {
        console.error(err);
        toast.error(`Could not add sticker: ${sticker.label}`);
      }
    },
    [addObjectAndSelect]
  );

  const duplicateSelected = useCallback(async () => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    const json = cloneObjectJson(obj);
    const clone = await objectFromJson(json);
    clone.set({
      left: (obj.left || 0) + 24,
      top: (obj.top || 0) + 24,
    });
    addObjectAndSelect(clone);
  }, [addObjectAndSelect]);

  const copySelected = useCallback(() => {
    const obj = fabricRef.current?.getActiveObject();
    if (!obj) return;
    clipboardRef.current = cloneObjectJson(obj);
  }, []);

  const pasteClipboard = useCallback(async () => {
    if (!clipboardRef.current || !fabricRef.current) return;
    const clone = await objectFromJson(clipboardRef.current);
    clone.set({
      left: (clone.left || 0) + 24,
      top: (clone.top || 0) + 24,
    });
    addObjectAndSelect(clone);
  }, [addObjectAndSelect]);

  const groupSelected = useCallback(() => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active) return;
    if (active.type === "activeselection" || active.type === "activeSelection") {
      active.toGroup();
      refreshSelection(canvas.getActiveObject(), { commit: true });
    }
  }, [refreshSelection]);

  const ungroupSelected = useCallback(() => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject();
    if (!canvas || !active || active.type !== "group") return;
    active.toActiveSelection();
    refreshSelection(canvas.getActiveObject(), { commit: true });
  }, [refreshSelection]);

  const applyTemplate = useCallback(
    async (id: VirtualTemplateId) => {
      const canvas = fabricRef.current;
      if (!canvas || !event) return;
      await runWithoutHistory(async () => {
        await applyVirtualTemplateToCanvas(canvas, id, event);
      });
      syncBackgroundControls();
      pushHistory();
      setSelected(null);
      setTool("select");
    },
    [event, pushHistory, runWithoutHistory, syncBackgroundControls]
  );

  const requestApplyTemplate = useCallback(
    (id: VirtualTemplateId) => {
      const canvas = fabricRef.current;
      if (!canvas || !event) return;
      if (canvas.getObjects().length > 0) {
        setPendingTemplateId(id);
        return;
      }
      void applyTemplate(id);
    },
    [applyTemplate, event]
  );

  const deleteSelected = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObjects();
    if (active.length === 0) return;
    active.forEach((o: FabricObject) => canvas.remove(o));
    canvas.discardActiveObject();
    refreshSelection(null, { commit: true });
  }, [refreshSelection]);

  const bringForward = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    canvas.bringObjectForward(obj);
    refreshSelection(obj, { commit: true });
  }, [refreshSelection]);

  const sendBackward = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    canvas.sendObjectBackwards(obj);
    refreshSelection(obj, { commit: true });
  }, [refreshSelection]);

  const bringFront = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    bringToFront(canvas, obj);
    pushHistory();
  }, [pushHistory]);

  const sendBack = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    sendToBack(canvas, obj);
    pushHistory();
  }, [pushHistory]);

  const toggleLockSelected = useCallback(() => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    const next = !isObjectLocked(obj);
    setObjectLocked(obj, next);
    refreshSelection(obj, { commit: true });
  }, [refreshSelection]);

  /** Apply props without bumping inspectorRev — keeps native color/range/caret alive while dragging. */
  const patchActive = useCallback((patch: Record<string, unknown>) => {
    const canvas = fabricRef.current;
    const obj = canvas?.getActiveObject();
    if (!canvas || !obj) return;
    obj.set(patch);
    obj.setCoords();
    canvas.requestRenderAll();
  }, []);

  /** Re-read mutated Fabric props into the inspector (discrete toggles, undo, etc.). */
  const syncInspector = useCallback(() => {
    const canvas = fabricRef.current;
    refreshSelection(canvas?.getActiveObject() ?? null);
  }, [refreshSelection]);

  const clearSelection = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.discardActiveObject();
    refreshSelection(null);
  }, [refreshSelection]);

  const { applyBoardSize, onResizeHandlePointerDown, onResizeHandlePointerMove, onResizeHandlePointerUp } =
    useBoardResize({
      boardSize,
      setBoardSize,
      zoom,
      onResizeCommit: pushHistory,
    });

  const layers = useMemo(() => {
    void layersTick;
    return ready ? getLayerItems(fabricRef.current) : [];
  }, [ready, layersTick]);

  /** The frame on the card now (null when there is none). */
  const frameId = useMemo(() => {
    void layersTick;
    const obj = ready ? findFrameObject(fabricRef.current) : null;
    return obj ? String(obj.name).slice(FRAME_NAME_PREFIX.length) : null;
  }, [ready, layersTick]);

  const applyFrameToCard = useCallback(
    async (id: string | null) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      await runWithoutHistory(async () => {
        await applyFrame(canvas, findFrame(id) ?? null, boardSize.width, boardSize.height);
      });
      canvas.discardActiveObject();
      refreshSelection(null, { commit: true });
    },
    [boardSize.width, boardSize.height, refreshSelection, runWithoutHistory]
  );

  // Keep the frame stretched to the card when the card size changes.
  useEffect(() => {
    if (!ready) return;
    const canvas = fabricRef.current;
    const obj = canvas ? findFrameObject(canvas) : null;
    const frame = obj ? findFrame(String(obj.name).slice(FRAME_NAME_PREFIX.length)) : undefined;
    if (!obj || !frame) return;
    const fits =
      Math.abs(obj.scaleX - boardSize.width / FRAME_VIEWBOX.width) < 1e-3 &&
      Math.abs(obj.scaleY - boardSize.height / FRAME_VIEWBOX.height) < 1e-3;
    if (fits) return;
    const t = window.setTimeout(() => {
      void runWithoutHistory(async () => {
        await applyFrame(canvas, frame, boardSize.width, boardSize.height);
      }).then(() => pushHistory());
    }, 200);
    return () => window.clearTimeout(t);
  }, [ready, boardSize.width, boardSize.height, pushHistory, runWithoutHistory]);

  const handleSave = useCallback(async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const countAtSave = editCount;
    try {
      // Ensure no blob:/data: image srcs are persisted (invite page cannot load them).
      await persistEphemeralFabricImages(canvas, uploadInvitationAsset);
      const doc = snapshotDocument();
      if (!doc) return;

      let previewUrl: string | null = null;
      try {
        // Full artboard resolution so the preview stays sharp on retina / full-size views.
        const exportPreview = async (format: "png" | "jpeg") => {
          const dataUrl = canvas.toDataURL({
            format,
            quality: 0.92,
            multiplier: 1,
            enableRetinaScaling: false,
          }) as string;
          return (await fetch(dataUrl)).blob();
        };
        let previewBlob = await exportPreview("png");
        // Photo-heavy cards can make large PNGs; fall back to JPEG under the 10MB upload cap.
        if (previewBlob.size > 9 * 1024 * 1024) {
          previewBlob = await exportPreview("jpeg");
        }
        previewUrl = await uploadInvitationPreview(previewBlob);
      } catch {
        /* preview optional */
      }
      await upsertCard({
        eventId,
        body: {
          template_id: "canvas_v1",
          headline: null,
          host_line: null,
          body_message: null,
          accent_key: null,
          show_banner: false,
          published: true,
          document: doc,
          preview_url: previewUrl,
        },
      }).unwrap();
      setSavedCount(countAtSave);
      toast.success("Invitation saved");
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [editCount, eventId, snapshotDocument, upsertCard]);

  const handleDownload = useCallback(async () => {
    if (downloading) return;
    const doc = snapshotDocument();
    if (!doc) return;
    setDownloading(true);
    try {
      await downloadInvitationCardPng(doc, `invitation-${event?.name ?? eventId}`);
    } catch {
      toast.error("PNG download failed");
    } finally {
      setDownloading(false);
    }
  }, [downloading, event?.name, eventId, snapshotDocument]);

  const applyPattern = useCallback(
    async (pattern: PatternItem, mode: "background" | "underlay" | "fill") => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      try {
        if (mode === "background") {
          await applyPatternToCanvasBackground(canvas, pattern);
          setBgSolid(pattern.backdrop);
        } else if (mode === "underlay") {
          await addPatternUnderlay(canvas, pattern);
          setBgSolid(pattern.backdrop);
        } else {
          const obj = canvas.getActiveObject();
          if (!obj) {
            toast.error("Select a shape to fill with a pattern");
            return;
          }
          await applyPatternFill(obj, pattern);
          refreshSelection(obj);
        }
        pushHistory();
        canvas.requestRenderAll();
      } catch (err) {
        console.error(err);
        toast.error("Could not apply pattern");
      }
    },
    [pushHistory, refreshSelection]
  );

  const openLibrary = useCallback(
    (next: LibraryPanel) => {
      if (panel === next && libraryOpen) {
        setLibraryOpen(false);
        return;
      }
      setPanel(next);
      setLibraryOpen(true);
    },
    [libraryOpen, panel]
  );

  /* ---------------------------------------------------------- zoom & size */

  const fitZoom = useCallback(
    (size: BoardSize = boardSize) => {
      const el = stageRef.current;
      if (!el) return;
      const z = Math.min((el.clientWidth - 64) / size.width, (el.clientHeight - 80 - 96) / size.height);
      setZoom(clampZoom(Math.floor(z * 100) / 100));
    },
    [boardSize]
  );

  // Fit the card to the stage until the host takes over the zoom.
  useEffect(() => {
    if (!ready || fitLockedRef.current) return;
    const id = requestAnimationFrame(() => fitZoom());
    return () => cancelAnimationFrame(id);
  }, [ready, fitZoom]);

  const setZoomManually = useCallback((z: number) => {
    fitLockedRef.current = true;
    setZoom(clampZoom(z));
  }, []);

  /* ---------------------------------------------------------- background */

  const setBackground = useCallback((color: string) => {
    setBgSolid(color);
    bgPendingRef.current = setCanvasBackgroundSolid(fabricRef.current, color);
  }, []);
  const commitBackground = useCallback(() => {
    void Promise.resolve(bgPendingRef.current).then(() => pushHistory());
  }, [pushHistory]);

  const palette = useMemo(() => {
    void layersTick;
    void inspectorRev;
    const used = ready ? cardPalette(fabricRef.current, bgSolid) : [bgSolid];
    return [...new Set([...used, ...PALETTE_FALLBACK])].slice(0, 9);
  }, [ready, bgSolid, layersTick, inspectorRev]);

  const applySize = useCallback(
    (width: number, height: number) => {
      applyBoardSize(width, height);
      setEditCount((n) => n + 1);
      fitLockedRef.current = false;
      requestAnimationFrame(() => fitZoom({ width, height }));
    },
    [applyBoardSize, fitZoom]
  );

  const applyFont = useCallback(
    async (family: string) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      const active = canvas.getActiveObject();
      if (
        active &&
        (active.type === "textbox" || active.type === "i-text" || active.type === "text")
      ) {
        patchActive({ fontFamily: family });
        pushHistory();
        return;
      }
      const fabric = await import("fabric");
      await placeAtCenter(
        () =>
          new fabric.Textbox("Your text", {
            width: 420,
            fontSize: 40,
            fontFamily: family,
            fill: "#0f172a",
            textAlign: "center",
          })
      );
    },
    [patchActive, placeAtCenter, pushHistory]
  );

  useStudioKeyboard(ready, {
    undo: handleUndo,
    redo: handleRedo,
    copySelected,
    pasteClipboard,
    duplicateSelected,
    deleteSelected,
  });

  const openCrop = useCallback(
    (obj?: FabricObject | null) => {
      const target = obj ?? fabricRef.current?.getActiveObject() ?? null;
      if (!target || target.type !== "image") return;
      const src = target.getSrc?.() ?? target._originalElement?.src ?? target._element?.src;
      if (!src) {
        toast.error("Couldn’t open this photo for cropping.");
        return;
      }
      setCropping({
        target,
        src,
        sourceSize: getImageSourceSize(target),
        crop: getImageCrop(target),
        lockedAspect: isCardPhoto(target) ? boardSize.width / boardSize.height : null,
      });
    },
    [boardSize.width, boardSize.height]
  );

  const applyCrop = useCallback(
    (target: FabricObject, crop: ImageCropRect | null) => {
      const canvas = fabricRef.current;
      // The photo may have been deleted (or the design replaced) while the window was open.
      if (!canvas || !canvas.getObjects().includes(target)) return;
      if (crop) applyImageCropRect(target, crop, boardSize);
      else clearImageCrop(target, boardSize);
      refreshSelection(target, { commit: true });
    },
    [boardSize, refreshSelection]
  );

  // Double-click a photo to crop it, like most photo editors.
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!ready || !canvas) return;
    const onDblClick = (e: { target?: FabricObject }) => {
      if (e.target?.type === "image") openCrop(e.target);
    };
    canvas.on("mouse:dblclick", onDblClick);
    return () => {
      canvas.off("mouse:dblclick", onDblClick);
    };
  }, [ready, openCrop]);

  const selectionActions = useMemo<SelectionActions>(
    () => ({
      patch: patchActive,
      commit: () => {
        syncInspector();
        pushHistory();
      },
      duplicate: () => void duplicateSelected(),
      remove: deleteSelected,
      toggleLock: toggleLockSelected,
      bringFront: () => {
        bringFront();
        syncInspector();
      },
      sendBack: () => {
        sendBack();
        syncInspector();
      },
      bringForward,
      sendBackward,
      group: groupSelected,
      ungroup: ungroupSelected,
      crop: () => openCrop(),
    }),
    [
      openCrop,
      bringForward,
      bringFront,
      deleteSelected,
      duplicateSelected,
      groupSelected,
      patchActive,
      pushHistory,
      sendBack,
      sendBackward,
      syncInspector,
      toggleLockSelected,
      ungroupSelected,
    ]
  );

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!token) {
      router.replace(
        `/auth?mode=signin&redirect=${encodeURIComponent(`/events/${eventId}/invitation-card`)}`
      );
    }
  }, [token, router, eventId]);

  const isOwner = Boolean(user && event && event.owner_id === user.id);

  useLayoutEffect(() => {
    if (event && isOwner) setShellMounted(true);
  }, [event, isOwner]);

  if (!token) return null;

  if (eventLoading) {
    return (
      <div className="flex h-[70vh] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (eventError || !event) {
    return (
      <div className="p-8">
        <p className="text-destructive">Event not found.</p>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="p-8">
        <p className="text-destructive">Only the event owner can edit this card.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={`/events/${eventId}`}>Back</Link>
        </Button>
      </div>
    );
  }

  const selectedObj = selected;

  return (
    <div className="flex h-dvh flex-col bg-[#efebe6] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={photoCardInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handlePhotoAsCard(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <StudioHeader
        eventId={eventId}
        eventName={event.name}
        backHref={returnTo}
        backLabel={returnTo ? "wizard" : "event"}
        dirty={dirty}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onDownload={() => void handleDownload()}
        downloading={downloading}
        onSave={() => void handleSave()}
        isSaving={isSaving}
        ready={ready}
      />

      <div className="relative flex min-h-0 flex-1">
        <StudioLibraryRail panel={panel} libraryOpen={libraryOpen} onOpenLibrary={openLibrary} />

        {libraryOpen && (
          <StudioLibraryPanel
            panel={panel}
            tool={tool}
            hasTextSelected={isTextObject(selectedObj)}
            stickerCat={stickerCat}
            stickerPack={stickerPack}
            patternCat={patternCat}
            brushColor={brushColor}
            brushWidth={brushWidth}
            bgSolid={bgSolid}
            bgGradFrom={bgGradFrom}
            bgGradTo={bgGradTo}
            palette={palette}
            fileInputRef={fileInputRef}
            onClose={() => setLibraryOpen(false)}
            onToolClick={(t) => void handleToolClick(t)}
            onAddText={addText}
            onAddEventText={addEventText}
            onAddAllEventText={() => void addAllEventText()}
            onApplyPairing={(p) => void applyPairing(p)}
            onApplyFont={(f) => void applyFont(f)}
            onStickerCat={setStickerCat}
            onStickerPack={setStickerPack}
            onPatternCat={setPatternCat}
            onBrushColor={setBrushColor}
            onBrushWidth={setBrushWidth}
            onUploadFile={handleUploadFile}
            onPhotoAsCard={() => photoCardInputRef.current?.click()}
            onAddSticker={addSticker}
            onApplyPattern={applyPattern}
            onApplyTemplate={requestApplyTemplate}
            frameId={frameId}
            scene={scene}
            sceneUploading={sceneUploading}
            onSceneChange={changeScene}
            onSceneUpload={(f) => void uploadScene(f)}
            onApplyFrame={(id) => void applyFrameToCard(id)}
            onBgSolid={setBackground}
            onBgSolidCommit={commitBackground}
            onBgGradFrom={setBgGradFrom}
            onBgGradTo={setBgGradTo}
            onBgGradient={(kind) => {
              void setCanvasBackgroundGradient(fabricRef.current, bgGradFrom, bgGradTo, kind).then(() => pushHistory());
            }}
          />
        )}

        <StudioStage
          scene={isDefaultScene(scene) ? null : scene}
          stageRef={stageRef}
          canvasRef={canvasRef}
          boardSize={boardSize}
          zoom={zoom}
          ready={ready}
          initError={initError}
          onClearSelection={clearSelection}
          onResizeHandlePointerDown={(h) => {
            const down = onResizeHandlePointerDown(h);
            return (e) => {
              fitLockedRef.current = true;
              down(e);
            };
          }}
          onResizeHandlePointerMove={onResizeHandlePointerMove}
          onResizeHandlePointerUp={(e) => {
            onResizeHandlePointerUp(e);
            setEditCount((n) => n + 1);
          }}
          topBar={
            selectedObj && tool === "select" ? (
              <SelectionToolbar key={inspectorRev} selected={selectedObj} palette={palette} actions={selectionActions} />
            ) : (
              <SizePicker boardSize={boardSize} onApply={applySize} />
            )
          }
          bottomBar={
            <ZoomBar
              zoom={zoom}
              onZoom={setZoomManually}
              onFit={() => {
                fitLockedRef.current = false;
                fitZoom();
              }}
              onUndo={() => void handleUndo()}
              onRedo={() => void handleRedo()}
            />
          }
        />

        <StudioInspector
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          selected={selectedObj}
          inspectorRev={inspectorRev}
          palette={palette}
          actions={selectionActions}
          layers={layers}
          onSelectLayer={(object) => {
            selectLayerObject(fabricRef.current, object);
            refreshSelection(object);
          }}
          onMoveLayer={(object, dir) => {
            moveLayer(fabricRef.current, object, dir);
            pushHistory();
          }}
          onToggleLayerLock={(object) => {
            setObjectLocked(object, !isObjectLocked(object));
            fabricRef.current?.requestRenderAll();
            pushHistory();
            if (object === selectedObj) syncInspector();
          }}
          boardSize={boardSize}
          onApplySize={applySize}
          bgSolid={bgSolid}
          onBgSolid={setBackground}
          onBgSolidCommit={commitBackground}
          onOpenBackground={() => openLibrary("background")}
          fillGradFrom={fillGradFrom}
          fillGradTo={fillGradTo}
          setFillGradFrom={setFillGradFrom}
          setFillGradTo={setFillGradTo}
          onFillGradient={(kind) => {
            if (!selectedObj) return;
            void applyObjectGradientFill(selectedObj, kind, fillGradFrom, fillGradTo).then(() =>
              refreshSelection(selectedObj, { commit: true })
            );
          }}
          onFlip={(axis) => {
            if (!selectedObj) return;
            flipObject(selectedObj, axis);
            refreshSelection(selectedObj, { commit: true });
          }}
          onRotate={(deg) => {
            if (!selectedObj) return;
            rotateObjectBy(selectedObj, deg);
            refreshSelection(selectedObj, { commit: true });
          }}
          onAlign={(mode) => {
            alignObjects(fabricRef.current, mode);
            pushHistory();
          }}
          onDistribute={(axis) => {
            distributeObjects(fabricRef.current, axis);
            pushHistory();
          }}
          onShadowToggle={(enabled) => {
            if (!selectedObj) return;
            applyShadow(selectedObj, { enabled, blur: 12, offsetX: 4, offsetY: 4, color: "rgba(0,0,0,0.35)" });
            refreshSelection(selectedObj, { commit: true });
          }}
          onStrokeDash={(style) => {
            if (!selectedObj) return;
            applyStrokeDash(selectedObj, style);
            refreshSelection(selectedObj, { commit: true });
          }}
          onImageFilter={(filter) => {
            if (!selectedObj) return;
            void applyImageFilter(selectedObj, filter).then(() => refreshSelection(selectedObj, { commit: true }));
          }}
          onOpenCrop={() => openCrop(selectedObj)}
          onClearCrop={() => {
            if (selectedObj) applyCrop(selectedObj, null);
          }}
          tool={tool}
          brushColor={brushColor}
          brushWidth={brushWidth}
          setBrushColor={setBrushColor}
          setBrushWidth={setBrushWidth}
        />
      </div>

      <ImageCropDialog
        open={cropping != null}
        onOpenChange={(open) => {
          if (!open) setCropping(null);
        }}
        src={cropping?.src ?? ""}
        sourceSize={cropping?.sourceSize ?? { width: 1, height: 1 }}
        initialCrop={cropping?.crop ?? { x: 0, y: 0, width: 1, height: 1 }}
        lockedAspect={cropping?.lockedAspect}
        onApply={(crop) => {
          if (cropping) applyCrop(cropping.target, crop);
        }}
      />

      <AlertDialog
        open={pendingTemplateId != null}
        onOpenChange={(open) => {
          if (!open) setPendingTemplateId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace current design?</AlertDialogTitle>
            <AlertDialogDescription>
              This design replaces everything on the card. You can bring your current design back with Undo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const id = pendingTemplateId;
                setPendingTemplateId(null);
                if (id) void applyTemplate(id);
              }}
            >
              Replace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
