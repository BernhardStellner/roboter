import { describe, expect, it } from "vitest";
import { colorFeatures, detect } from "@/lib/detect/classify";
import { outline, rasterizePolygons, simplifyRing } from "@/lib/detect/raster";

/** Synthetisches 40 × 30 m Grundstück: Haus (10 × 8 m, 6 m hoch), Baum (Kegel, 8 m), Pool (blau), Einfahrt (grau), Rest Rasen */
function scene() {
  const w = 40, h = 30, n = w * h;
  const dtm = new Float32Array(n).fill(500);
  const dsm = new Float32Array(n).fill(500);
  const r = new Float32Array(n).fill(90), g = new Float32Array(n).fill(130), b = new Float32Array(n).fill(70); // Rasen
  const parcel = new Uint8Array(n).fill(1);
  const cad = new Uint8Array(n);
  const set = (c0: number, r0: number, c1: number, r1: number, f: (k: number) => void) => {
    for (let rr = r0; rr < r1; rr++) for (let cc = c0; cc < c1; cc++) f(rr * w + cc);
  };
  set(2, 2, 12, 10, (k) => { dsm[k] = 506; cad[k] = 1; r[k] = 150; g[k] = 80; b[k] = 70; }); // Haus, rotes Dach
  for (let rr = 0; rr < h; rr++) for (let cc = 0; cc < w; cc++) {
    const d = Math.hypot(cc - 30, rr - 20);
    if (d < 3) dsm[rr * w + cc] = 508 - d * 2; // Baum
  }
  set(15, 22, 21, 27, (k) => { r[k] = 80; g[k] = 170; b[k] = 200; }); // Pool
  set(12, 2, 17, 12, (k) => { r[k] = 150; g[k] = 150; b[k] = 150; }); // Einfahrt
  return { w, h, dtm, dsm, rgb: { r, g, b }, parcel, cadastreBuilding: cad };
}

describe("Erkennung aus Höhenmodell und Luftbild", () => {
  const res = detect(scene());
  const kinds = res.objects.map((o) => o.kind);

  it("erkennt Gebäude, Baum, Pool, befestigte Fläche und Rasen", () => {
    expect(kinds).toContain("building");
    expect(kinds).toContain("tree");
    expect(kinds).toContain("pool");
    expect(kinds).toContain("paved");
    expect(kinds).toContain("lawn");
  });

  it("Rasen schließt Gebäude, Pool und Einfahrt aus, Baumkrone bleibt mähbar", () => {
    const lawn = res.objects.filter((o) => o.kind === "lawn").reduce((s, o) => s + o.areaM2, 0);
    // 1200 − Haus 80 − Pool 30 − Einfahrt 50 = 1040 (± Randeffekte durch Glättung)
    expect(lawn).toBeGreaterThan(950);
    expect(lawn).toBeLessThan(1080);
  });

  it("Pool hat ungefähr die richtige Fläche", () => {
    expect(res.objects.find((o) => o.kind === "pool")!.areaM2).toBeCloseTo(30, -1);
  });

  it("Baum: Stamm an der höchsten Stelle", () => {
    const t = res.objects.find((o) => o.kind === "tree")!;
    expect(t.top![0]).toBeCloseTo(30.5, 0);
    expect(t.top![1]).toBeCloseTo(20.5, 0);
  });

  it("Schatten (dunkel, bläulich) ist kein Pool", () => {
    expect(colorFeatures(50, 58, 66).bright).toBeLessThan(95);
  });
});

describe("Raster-Werkzeuge", () => {
  it("Rasterisierung und Umriss eines Rechtecks", () => {
    const m = rasterizePolygons([[[[2, 2], [8, 2], [8, 6], [2, 6]]]], 10, 10);
    const cells = [...m.keys()].filter((k) => m[k]);
    expect(cells.length).toBe(24);
    const ring = simplifyRing(outline(cells, 10), 0.5);
    expect(ring.length).toBe(4);
  });
});

import { colorFeatures as cf2, greenThreshold, lawnMaskFrom } from "@/lib/detect/classify";
import { describe as d2, expect as e2, test as t2 } from "vitest";
d2("Rasen vs. Pool", () => {
  t2("türkises Poolwasser ist kein Rasen, Gras schon", () => {
    e2(cf2(100, 190, 210).grassy).toBe(false);
    e2(cf2(90, 160, 140).grassy).toBe(false);
    e2(cf2(95, 130, 70).grassy).toBe(true);
    e2(cf2(40, 60, 45).grassy).toBe(true);
  });
  t2("Schieber: mehr Empfindlichkeit = mehr Rasen, ausgeschlossene Zellen bleiben frei", () => {
    const w = 10, h = 10, n = 100;
    const exg = new Float32Array(n).map((_, i) => (i % 10) / 100); // 0 … 0,09
    const grassy = new Uint8Array(n).fill(1);
    const never = new Uint8Array(n);
    never[55] = 1;
    const low = lawnMaskFrom({ w, h, exg, grassy, never }, greenThreshold(0)).reduce((a, b) => a + b, 0);
    const high = lawnMaskFrom({ w, h, exg, grassy, never }, greenThreshold(1));
    e2(high.reduce((a, b) => a + b, 0)).toBeGreaterThan(low);
    e2(high[55]).toBe(0);
  });
});
