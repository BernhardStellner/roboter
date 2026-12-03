"use client";
import type { AreaResult } from "@/lib/geo/area";
import { OBSTACLE_CATALOG, POINT_CATALOG, SHAPE_LABELS, ZONE_COLORS, obstacleMeta, pointMeta, type Shape } from "@/lib/geo/catalog";
import { lineLengthM, newId, offsetPoint, offsetPolygon, polygonDims, removeById, resizePolygon, rotatePolygon, scalePolygon } from "@/lib/geo/edit";
import type { PolygonCoords } from "@/lib/geo/types";
import { useEffect, useState } from "react";
import type { GardenPlan, ObstacleKind, PointKind } from "@/lib/geo/types";
import type { DrawTarget, Measurement } from "./useDrawEditor";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 });

type Props = {
  plan: GardenPlan;
  areas: AreaResult;
  updatePlan: (fn: (p: GardenPlan) => GardenPlan) => void;
  editor: {
    selectedId: string | null;
    select: (id: string) => void;
    deselect: () => void;
    target: DrawTarget | null;
    shape: Shape;
    setShape: (s: Shape) => void;
    startDrawing: (t: DrawTarget, s?: Shape) => void;
    cancelDrawing: () => void;
    measurements: Measurement[];
    clearMeasurements: () => void;
    invalidMsg: string | null;
  };
};

export function hint(t: DrawTarget, shape: Shape): string {
  if (t.type === "corridor") return "Mittellinie des Durchgangs zeichnen: Punkte antippen, zum Beenden den letzten Punkt noch einmal antippen.";
  if (t.type === "measure") return "Strecke messen: Punkte antippen, zum Beenden den letzten Punkt noch einmal antippen.";
  if (t.type === "point") return "Position auf der Karte antippen.";
  return {
    polygon: "Eckpunkte nacheinander antippen. Zum Abschließen den ersten Punkt erneut antippen. Ecken rasten an Grundstücksgrenzen und Hindernissen ein.",
    rectangle: "Erste Ecke antippen, dann die gegenüberliegende Ecke.",
    circle: "Mittelpunkt antippen, dann den Rand antippen.",
    freehand: "Startpunkt antippen, Umriss nachfahren und zum Beenden erneut antippen.",
  }[shape];
}

export function targetLabel(t: DrawTarget): string {
  if (t.type === "zone") return "Mähfläche";
  if (t.type === "obstacle") return obstacleMeta(t.kind).label;
  if (t.type === "point") return pointMeta(t.kind).label;
  if (t.type === "corridor") return "Durchgang";
  return "Messen";
}

export default function AreasPanel({ plan, areas, updatePlan, editor }: Props) {
  const { selectedId, target } = editor;
  const zone = plan.zones.find((z) => z.id === selectedId);
  const obstacle = plan.obstacles.find((o) => o.id === selectedId);
  const corridor = plan.corridors.find((c) => c.id === selectedId);
  const point = plan.points.find((p) => p.id === selectedId);
  const parcel = plan.parcels.find((p) => p.id === selectedId);

  /** Geometrie des ausgewählten Polygons ändern (Zone, Hindernis oder Grundstück) */
  const transform = (fn: (p: PolygonCoords) => PolygonCoords) => {
    if (!selectedId) return;
    updatePlan((p) => ({
      ...p,
      zones: p.zones.map((x) => (x.id === selectedId ? { ...x, polygon: fn(x.polygon) } : x)),
      obstacles: p.obstacles.map((x) => (x.id === selectedId ? { ...x, polygon: fn(x.polygon) } : x)),
    }));
  };
  const selPoly = zone?.polygon ?? obstacle?.polygon;

  const del = (id: string) => {
    updatePlan((p) => removeById(p, id));
    editor.deselect();
  };

  const copy = () => {
    const id = newId();
    if (zone)
      updatePlan((p) => ({
        ...p,
        zones: [...p.zones, { ...zone, id, name: `${zone.name} (Kopie)`, color: ZONE_COLORS[p.zones.length % ZONE_COLORS.length], polygon: offsetPolygon(zone.polygon, 3, -3) }],
      }));
    else if (obstacle) updatePlan((p) => ({ ...p, obstacles: [...p.obstacles, { ...obstacle, id, source: "user", confirmed: true, polygon: offsetPolygon(obstacle.polygon, 3, -3) }] }));
    else if (point) updatePlan((p) => ({ ...p, points: [...p.points, { ...point, id, position: offsetPoint(point.position, 2, -2) }] }));
    else return;
    setTimeout(() => editor.select(id), 0);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Flächen einzeichnen</h2>

      {/* Kennzahlen */}
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-lawn-light p-3">
          <dt className="text-xs text-anthracite-light">Mähfläche netto</dt>
          <dd className="text-2xl font-bold">{fmt0.format(areas.netMowingM2)} m²</dd>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <dt className="text-xs text-anthracite-light">Begrenzungskabel ca.</dt>
          <dd className="text-2xl font-bold">{areas.netMowingM2 > 0 ? `${fmt0.format(areas.boundaryWireEstimateM)} m` : "–"}</dd>
        </div>
        <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-anthracite-light">
          <span>Zonen brutto {fmt0.format(areas.grossMowingM2)} m²</span>
          <span>Hindernisse −{fmt0.format(areas.obstacleWithinZonesM2)} m²</span>
          <span>Umfang {fmt0.format(areas.perimeterM)} m</span>
          {areas.corridorLengthM > 0 && <span>Durchgänge {fmt1.format(areas.corridorLengthM)} m</span>}
          {areas.parcelM2 != null && <span>Grundstück {fmt0.format(areas.parcelM2)} m²</span>}
        </div>
      </dl>
      {areas.warnings.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-yellow-50 p-3 text-xs">
          {areas.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      {/* Aktives Werkzeug */}
      {target && (
        <div className="rounded-2xl border-2 border-accent bg-accent/5 p-4 text-sm">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{targetLabel(target)} zeichnen</p>
            <button onClick={editor.cancelDrawing} className="rounded-lg border border-black/15 bg-white px-3 py-1 text-xs font-semibold">
              Abbrechen
            </button>
          </div>
          {(target.type === "zone" || target.type === "obstacle") && (
            <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Form">
              {(Object.keys(SHAPE_LABELS) as Shape[]).map((s) => (
                <button
                  key={s}
                  onClick={() => editor.setShape(s)}
                  aria-pressed={editor.shape === s}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${editor.shape === s ? "bg-anthracite text-white" : "bg-white"}`}
                >
                  {SHAPE_LABELS[s]}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-anthracite-light">{hint(target, editor.shape)}</p>
        </div>
      )}
      {editor.invalidMsg && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{editor.invalidMsg}</p>}

      {/* Ausgewähltes Objekt */}
      {!target && selectedId && (zone || obstacle || corridor || point || parcel) && (
        <section className="rounded-2xl border border-black/10 p-4 text-sm">
          {zone && (
            <div className="space-y-3">
              <label className="block">
                <span className="text-xs text-anthracite-light">Name der Mähzone</span>
                <input
                  value={zone.name}
                  onChange={(e) => updatePlan((p) => ({ ...p, zones: p.zones.map((z) => (z.id === zone.id ? { ...z, name: e.target.value } : z)) }))}
                  className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
                />
              </label>
              <div className="flex gap-1.5" role="group" aria-label="Farbe">
                {ZONE_COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={`Farbe ${c}`}
                    onClick={() => updatePlan((p) => ({ ...p, zones: p.zones.map((z) => (z.id === zone.id ? { ...z, color: c } : z)) }))}
                    className={`h-7 w-7 rounded-full ${zone.color === c ? "ring-2 ring-anthracite ring-offset-2" : ""}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <p className="text-xs text-anthracite-light">
                Netto {fmt0.format(areas.zones.find((z) => z.zoneId === zone.id)?.netM2 ?? 0)} m² · brutto {fmt0.format(areas.zones.find((z) => z.zoneId === zone.id)?.grossM2 ?? 0)} m²
              </p>
            </div>
          )}
          {obstacle && (
            <div className="space-y-2">
              <label className="block">
                <span className="text-xs text-anthracite-light">Art des Hindernisses</span>
                <select
                  value={obstacle.kind}
                  onChange={(e) => updatePlan((p) => ({ ...p, obstacles: p.obstacles.map((o) => (o.id === obstacle.id ? { ...o, kind: e.target.value as ObstacleKind } : o)) }))}
                  className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2"
                >
                  {OBSTACLE_CATALOG.map((o) => (
                    <option key={o.kind} value={o.kind}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              {obstacle.source === "suggestion_cadastre" && <p className="text-xs text-anthracite-light">Automatisch erkannt: {obstacle.label}</p>}
            </div>
          )}
          {corridor && (
            <div className="space-y-2">
              <p className="font-semibold">Durchgang · {fmt1.format(lineLengthM(corridor.line))} m lang</p>
              <label className="block">
                <span className="text-xs text-anthracite-light">Lichte Breite (falls bekannt), m</span>
                <input
                  type="number"
                  min={0.3}
                  max={20}
                  step={0.1}
                  value={corridor.widthM ?? ""}
                  onChange={(e) =>
                    updatePlan((p) => ({
                      ...p,
                      corridors: p.corridors.map((c) => (c.id === corridor.id ? { ...c, widthM: e.target.value === "" ? undefined : Number(e.target.value) } : c)),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
                />
              </label>
            </div>
          )}
          {point && (
            <label className="block">
              <span className="text-xs text-anthracite-light">Punkt</span>
              <select
                value={point.kind}
                onChange={(e) => updatePlan((p) => ({ ...p, points: p.points.map((x) => (x.id === point.id ? { ...x, kind: e.target.value as PointKind } : x)) }))}
                className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2"
              >
                {POINT_CATALOG.map((o) => (
                  <option key={o.kind} value={o.kind}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {parcel && (
            <p>
              <span className="font-semibold">{parcel.label}</span>
              <br />
              <span className="text-xs text-anthracite-light">Eckpunkte ziehen, um die Grenze zu korrigieren. Die Katastergrenze ist nur ungefähr.</span>
            </p>
          )}
          {selPoly && <ShapeTools poly={selPoly} onChange={transform} />}
          <div className="mt-3 flex gap-2">
            {(zone || obstacle || point) && (
              <button onClick={copy} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-semibold">
                Kopieren
              </button>
            )}
            {!parcel && (
              <button onClick={() => del(selectedId)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700">
                Löschen
              </button>
            )}
            <button onClick={editor.deselect} className="ml-auto rounded-lg px-3 py-1.5 text-xs font-semibold">
              Fertig
            </button>
          </div>
        </section>
      )}

      {/* Werkzeuge */}
      {!target && (
        <div className="space-y-4">
          {plan.parcels.length > 0 && plan.zones.length === 0 && (
            <button
              onClick={() =>
                updatePlan((p) => ({
                  ...p,
                  zones: p.parcels.map((pc, i) => ({ id: newId(), name: i === 0 ? "Hauptfläche" : `Zone ${i + 1}`, color: ZONE_COLORS[i % ZONE_COLORS.length], polygon: [pc.polygon[0]] })),
                }))
              }
              className="w-full rounded-2xl border-2 border-lawn px-4 py-3 text-left font-semibold text-lawn"
            >
              Ganzes Grundstück als Mähfläche übernehmen
              <span className="block text-xs font-normal text-anthracite-light">Danach Haus, Terrasse und Beete als Hindernisse einzeichnen</span>
            </button>
          )}
          <button
            onClick={() => editor.startDrawing({ type: "zone" }, "polygon")}
            className="w-full rounded-2xl bg-lawn px-4 py-3 text-left font-semibold text-white"
          >
            + Mähfläche einzeichnen
            <span className="block text-xs font-normal text-white/85">Rasenfläche, die der Roboter mähen soll</span>
          </button>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-anthracite-light">Hindernisse und Bereiche, die nicht gemäht werden</p>
            <div className="grid grid-cols-3 gap-1.5">
              {OBSTACLE_CATALOG.map((o) => (
                <button
                  key={o.kind}
                  onClick={() => editor.startDrawing({ type: "obstacle", kind: o.kind }, o.defaultShape)}
                  className="flex items-center gap-1.5 rounded-lg border border-black/10 px-2 py-2 text-left text-xs font-medium hover:border-black/30"
                >
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: o.color }} />
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-anthracite-light">Weitere Angaben</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button onClick={() => editor.startDrawing({ type: "corridor" })} className="rounded-lg border border-black/10 px-2 py-2 text-left text-xs font-medium">
                Durchgang zwischen Flächen
              </button>
              {POINT_CATALOG.map((o) => (
                <button key={o.kind} onClick={() => editor.startDrawing({ type: "point", kind: o.kind })} className="flex items-center gap-1.5 rounded-lg border border-black/10 px-2 py-2 text-left text-xs font-medium">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: o.color }} />
                  {o.label}
                </button>
              ))}
              <button onClick={() => editor.startDrawing({ type: "measure" })} className="rounded-lg border border-black/10 px-2 py-2 text-left text-xs font-medium">
                Strecke messen
              </button>
            </div>
          </div>
        </div>
      )}

      {editor.measurements.length > 0 && (
        <section className="rounded-xl bg-surface p-3 text-xs">
          <div className="flex justify-between">
            <p className="font-semibold">Messungen</p>
            <button onClick={editor.clearMeasurements} className="underline">
              Alle entfernen
            </button>
          </div>
          <ul className="mt-1">
            {editor.measurements.map((m, i) => (
              <li key={m.id}>
                Strecke {i + 1}: {fmt1.format(m.lengthM)} m
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Objektliste */}
      {(plan.zones.length > 0 || plan.obstacles.length > 0 || plan.points.length > 0 || plan.corridors.length > 0) && (
        <section className="text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-anthracite-light">Ihr Plan</p>
          <ul className="divide-y divide-black/5 rounded-xl border border-black/10">
            {plan.zones.map((z) => (
              <ListRow key={z.id} active={z.id === selectedId} color={z.color} onClick={() => editor.select(z.id)} label={z.name} value={`${fmt0.format(areas.zones.find((x) => x.zoneId === z.id)?.netM2 ?? 0)} m²`} />
            ))}
            {plan.obstacles.map((o) => (
              <ListRow key={o.id} active={o.id === selectedId} color={obstacleMeta(o.kind).color} onClick={() => editor.select(o.id)} label={o.label ?? obstacleMeta(o.kind).label} value={o.source === "suggestion_cadastre" ? "Vorschlag" : ""} />
            ))}
            {plan.corridors.map((c) => (
              <ListRow key={c.id} active={c.id === selectedId} color="#ff7043" onClick={() => editor.select(c.id)} label="Durchgang" value={`${fmt1.format(lineLengthM(c.line))} m`} />
            ))}
            {plan.points.map((p) => (
              <ListRow key={p.id} active={p.id === selectedId} color={pointMeta(p.kind).color} onClick={() => editor.select(p.id)} label={pointMeta(p.kind).label} value="" round />
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs text-anthracite-light">Tipp: Objekt antippen zum Bearbeiten. Eckpunkte lassen sich ziehen, Punkte auf den Kanten fügen neue Ecken ein.</p>
    </div>
  );
}

function ListRow(p: { active: boolean; color: string; label: string; value: string; onClick: () => void; round?: boolean }) {
  return (
    <li>
      <button onClick={p.onClick} className={`flex w-full items-center gap-2 px-3 py-2 text-left ${p.active ? "bg-accent/10" : ""}`}>
        <span className={`h-3 w-3 shrink-0 ${p.round ? "rounded-full" : "rounded-sm"}`} style={{ background: p.color }} />
        <span className="flex-1">{p.label}</span>
        <span className="text-xs text-anthracite-light">{p.value}</span>
      </button>
    </li>
  );
}

/** Drehen, Größe ändern und Maße eingeben für das ausgewählte Polygon */
function ShapeTools({ poly, onChange }: { poly: PolygonCoords; onChange: (fn: (p: PolygonCoords) => PolygonCoords) => void }) {
  const d = polygonDims(poly);
  const [len, setLen] = useState(d.lengthM.toFixed(1));
  const [wid, setWid] = useState(d.widthM.toFixed(1));
  useEffect(() => {
    setLen(d.lengthM.toFixed(1));
    setWid(d.widthM.toFixed(1));
  }, [d.lengthM, d.widthM]);
  const apply = () => {
    const l = Number(len.replace(",", ".")), w = Number(wid.replace(",", "."));
    if (l > 0.2 && w > 0.2 && l < 500 && w < 500) onChange((p) => resizePolygon(p, l, w));
  };
  const btn = "rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-xs font-semibold active:bg-black/5";
  return (
    <div className="mt-3 space-y-2 border-t border-black/5 pt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-14 text-xs text-anthracite-light">Drehen</span>
        <button className={btn} onClick={() => onChange((p) => rotatePolygon(p, 15))} aria-label="15 Grad nach links drehen">↺ 15°</button>
        <button className={btn} onClick={() => onChange((p) => rotatePolygon(p, 5))} aria-label="5 Grad nach links drehen">↺ 5°</button>
        <button className={btn} onClick={() => onChange((p) => rotatePolygon(p, -5))} aria-label="5 Grad nach rechts drehen">↻ 5°</button>
        <button className={btn} onClick={() => onChange((p) => rotatePolygon(p, -15))} aria-label="15 Grad nach rechts drehen">↻ 15°</button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-14 text-xs text-anthracite-light">Größe</span>
        <button className={btn} onClick={() => onChange((p) => scalePolygon(p, 0.9))}>− 10 %</button>
        <button className={btn} onClick={() => onChange((p) => scalePolygon(p, 1.1))}>+ 10 %</button>
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <span className="w-14 text-xs text-anthracite-light">Maße</span>
        <input aria-label="Länge in Metern" inputMode="decimal" value={len} onChange={(e) => setLen(e.target.value)} onBlur={apply} className="w-16 rounded-lg border border-black/15 px-2 py-1.5 text-xs" />
        <span className="text-xs">×</span>
        <input aria-label="Breite in Metern" inputMode="decimal" value={wid} onChange={(e) => setWid(e.target.value)} onBlur={apply} className="w-16 rounded-lg border border-black/15 px-2 py-1.5 text-xs" />
        <span className="text-xs">m</span>
      </form>
    </div>
  );
}
