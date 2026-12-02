import type { ObstacleKind, PointKind } from "./types";

/** Anzeige-Katalog der zeichenbaren Objekte. Reihenfolge = Reihenfolge in der Werkzeugleiste. */
export const OBSTACLE_CATALOG: { kind: ObstacleKind; label: string; color: string; defaultShape: Shape }[] = [
  { kind: "haus", label: "Haus", color: "#6b6f76", defaultShape: "rectangle" },
  { kind: "garage", label: "Garage", color: "#7d8188", defaultShape: "rectangle" },
  { kind: "gartenhaus", label: "Gartenhaus", color: "#8d6e63", defaultShape: "rectangle" },
  { kind: "terrasse", label: "Terrasse", color: "#a1887f", defaultShape: "rectangle" },
  { kind: "pool", label: "Pool", color: "#29b6f6", defaultShape: "rectangle" },
  { kind: "teich", label: "Teich", color: "#0288d1", defaultShape: "freehand" },
  { kind: "blumenbeet", label: "Blumenbeet", color: "#ec407a", defaultShape: "freehand" },
  { kind: "gemuesebeet", label: "Gemüsebeet", color: "#9ccc65", defaultShape: "rectangle" },
  { kind: "baum", label: "Baum", color: "#1b5e20", defaultShape: "circle" },
  { kind: "hecke", label: "Hecke", color: "#33691e", defaultShape: "polygon" },
  { kind: "spielgeraet", label: "Spielgerät", color: "#ffa726", defaultShape: "rectangle" },
  { kind: "nicht_maehen", label: "Nicht mähen", color: "#bdbdbd", defaultShape: "polygon" },
  { kind: "sonstiges", label: "Sonstiges Hindernis", color: "#90a4ae", defaultShape: "polygon" },
];

export const POINT_CATALOG: { kind: PointKind; label: string; color: string }[] = [
  { kind: "ladestation", label: "Ladestation", color: "#ef7e1a" },
  { kind: "stromanschluss", label: "Stromanschluss", color: "#fbc02d" },
  { kind: "rtk_antenne", label: "Mögliche RTK-Antenne", color: "#5e35b1" },
];

/** Gut unterscheidbare Zonenfarben (Grüntöne + Kontraste) */
export const ZONE_COLORS = ["#43a047", "#7cb342", "#00897b", "#c0ca33", "#2e7d32", "#26a69a", "#9e9d24", "#558b2f"];

export type Shape = "polygon" | "rectangle" | "circle" | "freehand";

export const SHAPE_LABELS: Record<Shape, string> = {
  polygon: "Vieleck",
  rectangle: "Rechteck",
  circle: "Kreis",
  freehand: "Freihand",
};

export function obstacleMeta(kind: ObstacleKind) {
  return OBSTACLE_CATALOG.find((o) => o.kind === kind)!;
}
export function pointMeta(kind: PointKind) {
  return POINT_CATALOG.find((o) => o.kind === kind)!;
}
