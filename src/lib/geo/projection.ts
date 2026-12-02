import proj4 from "proj4";

/** [lon, lat] in WGS84 (EPSG:4326) */
export type LonLat = [number, number];
/** [x, y] in Metern in einem lokalen metrischen System */
export type XY = [number, number];

/**
 * Lokale Transversale Mercator-Projektion, zentriert auf den Planungsort.
 *
 * Für Gärten (Ausdehnung < 1 km) ist die Längen- und Flächenverzerrung
 * einer TM-Projektion mit Mittelmeridian am Objekt vernachlässigbar
 * (< 1e-8 relativ). Damit rechnen wir Flächen, Umfänge und Abstände
 * in echten Metern, unabhängig von Web-Mercator (EPSG:3857), dessen
 * Flächen in Österreich um ca. Faktor 2,3 überhöht wären.
 */
export class LocalProjection {
  private readonly converter: proj4.Converter;
  readonly origin: LonLat;

  constructor(origin: LonLat) {
    this.origin = origin;
    const def = `+proj=tmerc +lat_0=${origin[1]} +lon_0=${origin[0]} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
    this.converter = proj4("EPSG:4326", def);
  }

  toMetric(p: LonLat): XY {
    return this.converter.forward(p) as XY;
  }

  toLonLat(p: XY): LonLat {
    return this.converter.inverse(p) as LonLat;
  }

  ringToMetric(ring: LonLat[]): XY[] {
    return ring.map((p) => this.toMetric(p));
  }

  ringToLonLat(ring: XY[]): LonLat[] {
    return ring.map((p) => this.toLonLat(p));
  }
}

/** Mittelpunkt (arithmetisch) einer Menge von Koordinaten – genügt als Projektionsursprung. */
export function centerOf(points: LonLat[]): LonLat {
  if (points.length === 0) throw new Error("centerOf: keine Punkte");
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
  }
  return [x / points.length, y / points.length];
}
