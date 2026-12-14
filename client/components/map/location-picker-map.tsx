"use client";

import "@/components/map/leaflet-defaults";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Input } from "@/components/ui/input";
import { Loader2, Search } from "lucide-react";

/** Addis Ababa, Ethiopia */
const DEFAULT_CENTER: L.LatLngTuple = [9.03, 38.74];
const DEFAULT_ZOOM = 12;
const FOCUSED_ZOOM = 15;

type PlaceResult = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

type LocationPickerMapProps = {
  latitude: number;
  longitude: number;
  onLocationChange: (lat: number, lng: number, label?: string) => void;
  height?: string;
};

function LocationClickHandler({
  onLocationChange,
}: {
  onLocationChange: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click: (e) => {
      onLocationChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function FlyToTarget({ target }: { target: L.LatLngTuple | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.flyTo(target, Math.max(map.getZoom(), FOCUSED_ZOOM), { duration: 0.6 });
  }, [target, map]);
  return null;
}

function WheelZoomOnFocus() {
  const map = useMap();
  useEffect(() => {
    map.scrollWheelZoom.disable();
    const el = map.getContainer();
    const enable = () => map.scrollWheelZoom.enable();
    const disable = () => map.scrollWheelZoom.disable();
    el.addEventListener("focusin", enable);
    el.addEventListener("mousedown", enable);
    el.addEventListener("mouseleave", disable);
    el.tabIndex = 0;
    return () => {
      el.removeEventListener("focusin", enable);
      el.removeEventListener("mousedown", enable);
      el.removeEventListener("mouseleave", disable);
    };
  }, [map]);
  return null;
}

type NominatimRow = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

/** Wait after the last keystroke before searching. */
const SEARCH_DEBOUNCE_MS = 700;
/** Shortest query worth sending. */
const MIN_QUERY_LENGTH = 3;
/** Nominatim's usage policy allows at most one request per second. */
const MIN_REQUEST_GAP_MS = 1100;
/** After a failed request, stop searching for this long. */
const FAILURE_COOLDOWN_MS = 30_000;

class SearchUnavailableError extends Error {}

/** Results by normalized query, kept for the page's lifetime. */
const resultCache = new Map<string, PlaceResult[]>();
let lastRequestAt = 0;
let unavailableUntil = 0;

function cacheKey(query: string) {
  return query.toLowerCase().replace(/\s+/g, " ");
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

/**
 * One worldwide Nominatim request per search, biased toward the map's area
 * (the viewbox ranks nearby places first but does not exclude others).
 * Cached, throttled to one request per second, and paused after a failure.
 */
async function searchPlaces(
  query: string,
  near: L.LatLngTuple,
  signal: AbortSignal
): Promise<PlaceResult[]> {
  const key = cacheKey(query);
  const cached = resultCache.get(key);
  if (cached) return cached;

  if (Date.now() < unavailableUntil) throw new SearchUnavailableError();

  const gap = lastRequestAt + MIN_REQUEST_GAP_MS - Date.now();
  if (gap > 0) await wait(gap, signal);
  if (signal.aborted) throw signal.reason;
  lastRequestAt = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "10");
  url.searchParams.set(
    "viewbox",
    `${near[1] - 1.5},${near[0] + 1.2},${near[1] + 1.5},${near[0] - 1.2}`
  );
  url.searchParams.set("bounded", "0");

  let rows: NominatimRow[];
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal,
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    rows = (await res.json()) as NominatimRow[];
  } catch (err) {
    if (signal.aborted) throw err;
    unavailableUntil = Date.now() + FAILURE_COOLDOWN_MS;
    throw new SearchUnavailableError();
  }

  const results = rows
    .map((r) => {
      const lat = parseFloat(r.lat);
      const lng = parseFloat(r.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
      return {
        id: `n-${r.place_id}`,
        label: r.display_name,
        lat,
        lng,
      } satisfies PlaceResult;
    })
    .filter((x): x is PlaceResult => x != null);
  resultCache.set(key, results);
  return results;
}

export function LocationPickerMap({
  latitude,
  longitude,
  onLocationChange,
  height = "280px",
}: LocationPickerMapProps) {
  const hasPosition = latitude !== 0 || longitude !== 0;
  const position: L.LatLngTuple = useMemo(
    () => (hasPosition ? [latitude, longitude] : DEFAULT_CENTER),
    [hasPosition, latitude, longitude]
  );
  const searchNear = position;

  const [query, setQuery] = useState("");
  const [fetchedResults, setFetchedResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<L.LatLngTuple | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchNearRef = useRef(searchNear);
  useEffect(() => {
    searchNearRef.current = searchNear;
  }, [searchNear]);

  const trimmedQuery = query.trim();
  const canSearch = trimmedQuery.length >= MIN_QUERY_LENGTH;
  const results = useMemo(
    () => (canSearch ? fetchedResults : []),
    [canSearch, fetchedResults]
  );
  /** The label of the place just picked: putting it in the box must not search again. */
  const pickedLabelRef = useRef<string | null>(null);
  /** Bumped by Enter to search now instead of waiting for the debounce. */
  const [searchNow, setSearchNow] = useState(0);

  const handler = useCallback(
    (lat: number, lng: number) => {
      setOpen(false);
      onLocationChange(lat, lng);
    },
    [onLocationChange]
  );

  // Re-search only when the query changes — not when the pin moves (that was reopening the dropdown over the map).
  useEffect(() => {
    // Short queries render no dropdown (see `results`); typing resets the rest.
    if (!canSearch || trimmedQuery === pickedLabelRef.current) return;

    const controller = new AbortController();
    const cached = resultCache.has(cacheKey(trimmedQuery));
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(
      () => {
        setSearching(true);
        searchPlaces(trimmedQuery, searchNearRef.current, controller.signal)
          .then((list) => {
            setFetchedResults(list);
            setUnavailable(false);
            setOpen(true);
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            setFetchedResults([]);
            setUnavailable(err instanceof SearchUnavailableError);
            setOpen(true);
          })
          .finally(() => {
            if (!controller.signal.aborted) setSearching(false);
          });
      },
      cached || searchNow > 0 ? 0 : SEARCH_DEBOUNCE_MS
    );

    return () => {
      controller.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [canSearch, trimmedQuery, searchNow]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pickResult = (r: PlaceResult) => {
    onLocationChange(r.lat, r.lng, r.label);
    pickedLabelRef.current = r.label.trim();
    setQuery(r.label);
    setFetchedResults([]);
    setOpen(false);
    setFlyTarget([r.lat, r.lng]);
  };

  return (
    <div className="space-y-2" ref={wrapRef}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <Input
          value={query}
          onChange={(e) => {
            pickedLabelRef.current = null;
            setSearchNow(0);
            setSearching(false);
            setUnavailable(false);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (canSearch) setSearchNow((n) => n + 1);
          }}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Search places (e.g. Bole, Meskel Square)…"
          className="h-9 rounded-xl border-border bg-card pl-9 pr-9 text-foreground !shadow-none focus-visible:ring-1 focus-visible:ring-ring/40"
          autoComplete="off"
        />
        {searching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 size-4 animate-spin text-muted-foreground" />
        )}
        {open && results.length > 0 && (
          <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-sm">
            {results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors"
                  onClick={() => pickResult(r)}
                >
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        {open && canSearch && !searching && results.length === 0 && (
          <div
            role="status"
            className="absolute z-30 mt-1 w-full rounded-xl border border-border bg-popover px-3 py-2 text-sm text-muted-foreground shadow-sm"
          >
            {unavailable
              ? "Place search isn't available right now. Try again shortly, or click the map to set the location."
              : "No places found. Try a different name or click the map."}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Type at least 3 letters to search, or click the map. Scroll-zoom after clicking the map.
      </p>
      <div
        className="isolate overflow-hidden rounded-2xl border border-border"
        style={{ height, width: "100%" }}
        onMouseDown={() => setOpen(false)}
      >
        <MapContainer
          center={position}
          zoom={hasPosition ? FOCUSED_ZOOM : DEFAULT_ZOOM}
          style={{ height: "100%", width: "100%" }}
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {hasPosition && <Marker position={position} />}
          <LocationClickHandler onLocationChange={handler} />
          <FlyToTarget target={flyTarget} />
          <WheelZoomOnFocus />
        </MapContainer>
      </div>
    </div>
  );
}
