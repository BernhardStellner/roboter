"use client";
import type { CanvasSource, Map as MLMap } from "maplibre-gl";
import { useCallback, useEffect, useRef } from "react";
import type { LonLat } from "@/lib/geo/projection";
import { decodeRLE, gridCorners, gridProjection, metersPerPixel, MOW, NO_MOW, NONE, stampLine, type PaintGrid, type PaintGridMeta } from "@/lib/paint/mask";

export type PaintTool = "mow" | "nomow" | "erase" | "pan";
export interface PaintState extends PaintGridMeta {
  rle: string;
}

const COLORS: Record<number, [number, number, number, number]> = {
  [MOW]: [76, 175, 80, 150],
  [NO_MOW]: [120, 120, 120, 190],
};

type Opts = {
  map: MLMap | null;
  mapReady: boolean;
  active: boolean;
  paint: PaintState | null;
  tool: PaintTool;
  /** Stiftdicke in Bildschirmpixeln */
  sizePx: number;
  /** nach jedem Strich: neues Raster */
  onStroke: (g: PaintGrid) => void;
};

/**
 * Malen auf der Karte: Zeiger- und Touch-Eingaben werden als Striche in ein Raster geschrieben
 * und als Bild über dem Luftbild angezeigt. Zwei Finger zoomen und verschieben weiterhin die Karte.
 */
export function usePaintEditor({ map, mapReady, active, paint, tool, sizePx, onStroke }: Opts) {
  const grid = useRef<PaintGrid | null>(null);
  const lastRle = useRef<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const toolRef = useRef(tool);
  const sizeRef = useRef(sizePx);
  const strokeRef = useRef(onStroke);
  toolRef.current = tool;
  sizeRef.current = sizePx;
  strokeRef.current = onStroke;

  const redraw = useCallback((rect?: [number, number, number, number]) => {
    const g = grid.current, cv = canvas.current;
    if (!g || !cv) return;
    const ctx = cv.getContext("2d")!;
    const [c0, r0, c1, r1] = rect ?? [0, 0, g.w - 1, g.h - 1];
    const w = c1 - c0 + 1, h = r1 - r0 + 1;
    const img = ctx.createImageData(w, h);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const v = g.data[(r + r0) * g.w + c + c0];
        if (v !== NONE) img.data.set(COLORS[v], (r * w + c) * 4);
      }
    }
    ctx.putImageData(img, c0, r0);
  }, []);

  const repaintMap = useCallback(() => {
    const src = map?.getSource("paint") as CanvasSource | undefined;
    if (!src) return;
    src.play();
    requestAnimationFrame(() => requestAnimationFrame(() => src.pause()));
  }, [map]);

  // Raster aus dem Zustand übernehmen (Start, Rückgängig, Vorschlag)
  useEffect(() => {
    if (!paint) {
      grid.current = null;
      lastRle.current = null;
      return;
    }
    if (paint.rle === lastRle.current && grid.current && grid.current.w === paint.w && grid.current.h === paint.h) return;
    const { rle, ...meta } = paint;
    grid.current = { ...meta, data: decodeRLE(rle, meta.w * meta.h) };
    lastRle.current = rle;
    if (!canvas.current || canvas.current.width !== meta.w || canvas.current.height !== meta.h) {
      canvas.current = document.createElement("canvas");
      canvas.current.width = meta.w;
      canvas.current.height = meta.h;
    } else canvas.current.getContext("2d")!.clearRect(0, 0, meta.w, meta.h);
    redraw();
    repaintMap();
  }, [paint, redraw, repaintMap]);

  /** vom Aufrufer nach dem Kodieren gesetzt, damit derselbe Stand nicht neu dekodiert wird */
  const markEncoded = useCallback((rle: string) => {
    lastRle.current = rle;
  }, []);

  // Bildquelle auf der Karte
  const metaKey = paint ? `${paint.origin.join(",")}:${paint.w}x${paint.h}:${paint.res}` : "";
  useEffect(() => {
    const m = map;
    if (!m || !mapReady) return;
    const remove = () => {
      if (m.getLayer("paint")) m.removeLayer("paint");
      if (m.getSource("paint")) m.removeSource("paint");
    };
    remove();
    if (!active || !paint || !canvas.current) return;
    m.addSource("paint", { type: "canvas", canvas: canvas.current, coordinates: gridCorners(paint), animate: false });
    m.addLayer({ id: "paint", type: "raster", source: "paint", paint: { "raster-resampling": "nearest", "raster-fade-duration": 0, "raster-opacity": 1 } }, "parcels-line");
    repaintMap();
    return remove;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, mapReady, active, metaKey]);

  // Eingaben
  useEffect(() => {
    const m = map;
    if (!m || !mapReady || !active) return;
    const el = m.getCanvasContainer();
    const pointers = new Set<number>();
    let last: LonLat | null = null;
    let dirty: [number, number, number, number] | null = null;
    let painting = false;

    const setPan = () => {
      if (toolRef.current === "pan") m.dragPan.enable();
      else m.dragPan.disable();
    };
    setPan();
    const iv = setInterval(setPan, 300);

    const at = (e: PointerEvent): LonLat => {
      const r = el.getBoundingClientRect();
      const p = m.unproject([e.clientX - r.left, e.clientY - r.top]);
      return [p.lng, p.lat];
    };
    const draw = (to: LonLat) => {
      const g = grid.current;
      if (!g) return;
      const { toGrid } = gridProjection(g);
      const radiusM = (sizeRef.current / 2) * metersPerPixel(to[1], m.getZoom());
      const value = toolRef.current === "mow" ? MOW : toolRef.current === "nomow" ? NO_MOW : NONE;
      const rect = stampLine(g, toGrid(last ?? to), toGrid(to), radiusM, value);
      last = to;
      if (!rect) return;
      redraw(rect);
      dirty = dirty ? [Math.min(dirty[0], rect[0]), Math.min(dirty[1], rect[1]), Math.max(dirty[2], rect[2]), Math.max(dirty[3], rect[3])] : rect;
    };
    const finish = () => {
      if (!painting) return;
      painting = false;
      last = null;
      (m.getSource("paint") as CanvasSource | undefined)?.pause();
      if (dirty && grid.current) strokeRef.current(grid.current);
      dirty = null;
    };
    const down = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      if (toolRef.current === "pan" || !grid.current) return;
      if (pointers.size > 1) {
        // zweiter Finger: Karte zoomen statt malen
        finish();
        return;
      }
      if (e.button !== 0 && e.pointerType === "mouse") return;
      painting = true;
      (m.getSource("paint") as CanvasSource | undefined)?.play();
      draw(at(e));
    };
    const move = (e: PointerEvent) => {
      if (!painting || pointers.size > 1) return;
      draw(at(e));
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      finish();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.style.cursor = "crosshair";
    return () => {
      clearInterval(iv);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.style.cursor = "";
      m.dragPan.enable();
    };
  }, [map, mapReady, active, redraw]);

  useEffect(() => {
    if (map && mapReady && active) map.getCanvasContainer().style.cursor = tool === "pan" ? "grab" : "crosshair";
  }, [tool, map, mapReady, active]);

  return { markEncoded, grid };
}
