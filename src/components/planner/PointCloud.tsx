"use client";
import type { Map as MLMap } from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { LonLat } from "@/lib/geo/projection";

type Props = {
  map: MLMap | null;
  /** Polygone (Ringe in lon/lat), über denen die Punktwolke läuft */
  polygons: LonLat[][][];
  active: boolean;
};

/**
 * Animierte Punktwolke über dem Grundstück, solange eine Analyse läuft
 * (flimmernde Punkte mit wandernder Lichtkante, nur im Browser gezeichnet).
 */
export default function PointCloud({ map, polygons, active }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const polyRef = useRef(polygons);
  polyRef.current = polygons;

  useEffect(() => {
    const c = canvas.current;
    if (!active || !map || !c) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const ctx = c.getContext("2d")!;
    // feste Zufallspunkte im Einheitsquadrat, je Punkt eigene Phase und Drift
    const N = 5200;
    const pts = Array.from({ length: N }, () => ({ u: Math.random(), v: Math.random(), ph: Math.random() * Math.PI * 2, sp: 1.5 + Math.random() * 3, r: 0.7 + Math.random() * 1.4 }));
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const dpr = window.devicePixelRatio || 1;
      const { clientWidth: w, clientHeight: h } = c;
      if (c.width !== w * dpr || c.height !== h * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const rings = polyRef.current.map((poly) => poly[0].map((p) => map.project(p as [number, number])));
      if (!rings.length) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const xs = rings.flat().map((p) => p.x), ys = rings.flat().map((p) => p.y);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0;
      ctx.save();
      ctx.beginPath();
      for (const r of rings) {
        r.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
      }
      ctx.clip("evenodd");
      // leichter Schleier, damit die Punkte gut sichtbar sind
      ctx.fillStyle = "rgba(0,60,62,0.28)";
      ctx.fillRect(x0, y0, bw, bh);
      // wandernde Lichtkante (diagonal)
      const band = ((t * 0.45) % 1.6) - 0.3;
      for (const p of pts) {
        const dx = Math.sin(t * 0.7 + p.ph) * 0.004, dy = Math.cos(t * 0.6 + p.ph) * 0.004;
        const u = p.u + dx, v = p.v + dy;
        const near = Math.max(0, 1 - Math.abs((u + v) / 2 - band) * 6);
        const tw = 0.35 + 0.35 * Math.sin(t * p.sp + p.ph);
        const a = Math.min(1, tw + near * 0.9);
        ctx.fillStyle = near > 0.2 ? `rgba(255,${Math.round(200 + 55 * near)},${Math.round(150 + 105 * near)},${a})` : `rgba(180,255,240,${a})`;
        ctx.beginPath();
        ctx.arc(x0 + u * bw, y0 + v * bh, p.r * (1 + near * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Umriss
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      for (const r of rings) {
        ctx.beginPath();
        r.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.stroke();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, c.width, c.height);
    };
  }, [active, map]);

  return <canvas ref={canvas} aria-hidden className={`pointer-events-none absolute inset-0 z-[5] h-full w-full transition-opacity duration-500 ${active ? "opacity-100" : "opacity-0"}`} />;
}
