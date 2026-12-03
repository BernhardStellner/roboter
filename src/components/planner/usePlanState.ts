"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LonLat } from "@/lib/geo/projection";
import type { GardenPlan } from "@/lib/geo/types";
import type { Suggestion } from "@/lib/geo/suggestions";
import type { SlopeStats } from "@/lib/terrain/slope";
import type { PaintState } from "./usePaintEditor";
import type { TravelCostResult } from "@/lib/pricing/travel";

export interface TerrainResult {
  stats: SlopeStats;
  quality: "hoch" | "eingeschraenkt" | "unzureichend";
  dataDate?: string;
  /** worauf sich die Kennzahlen beziehen */
  basis?: "lawn" | "parcel";
  attribution?: { text: string; url?: string; license?: string };
}

export interface AnalysisState {
  /** für welche Grundstücksauswahl die Analyse gilt */
  forKey: string;
  suggestions: Suggestion[];
  terrain: TerrainResult | null;
  landUseError?: boolean;
  /** true = Erkennung über Höhenmodell und Luftbild */
  detection?: boolean;
  /** Steigungsklassen je m² (base64, 255 = außerhalb) mit Eckkoordinaten – für Karte und PDF */
  heatmap?: { w: number; h: number; corners: [number, number][]; classes: string } | null;
  terrainError?: boolean;
}

/** Steigungsanalyse der fertigen Mähfläche (Schritt „Analyse“) */
export interface SlopeAnalysis {
  /** für welchen Planstand (Zonen + Hindernisse) die Analyse gilt */
  forKey: string;
  terrain: TerrainResult;
  edge: { p95Percent: number; maxPlausiblePercent: number; sampleCount: number };
  steepSpots: { position: [number, number]; percent: number }[];
  heatmap: { w: number; h: number; corners: [number, number][]; classes: string } | null;
}

export type SlopeLevel = "flat" | "hilly" | "steep" | "verysteep";

export const MANUFACTURERS = ["Husqvarna", "Segway Navimow", "Kress", "Gardena"] as const;

export interface PlanState {
  version: 1;
  /** Ablauf: 0 Standort, 1 Flächen, 2 Analyse, 3 Hersteller, 4 Empfehlung, 5 Anfrage */
  flow: 2;
  step: number;
  /** im Schritt „Flächen“: erst erkannte Flächen prüfen, dann bearbeiten */
  areasPhase: "check" | "edit";
  slope: SlopeAnalysis | null;
  /** Einschätzung des Kunden, ersetzt die erkannte Steigung (gilt nur für denselben Planstand) */
  slopeOverride: { forKey: string; level: SlopeLevel } | null;
  /** gemalte Flächen (Grün = mähen, Grau = nicht mähen), Grundlage für Zonen und Hindernisse */
  paint: PaintState | null;
  address: { label: string; position: LonLat } | null;
  /** leere Liste + noPreference=true → "Keine Präferenz" */
  manufacturers: string[];
  noPreference: boolean;
  /** Begrenzungskabel bevorzugt, kabellos bevorzugt oder egal */
  wirePreference: "wire" | "wireless" | "any";
  /** vom Kunden gewähltes Modell (Standard: Empfehlung) */
  selectedProductId: string | null;
  /** Anfahrt vom Firmenstandort (Straßenentfernung) */
  travel: { forPos: string; result: TravelCostResult } | null;
  plan: GardenPlan;
  /** Kunde hat bestätigt, dass die gewählten Grundstücke stimmen */
  parcelsConfirmed: boolean;
  /** keine Katasterdaten nutzbar → vollständig manuelle Planung */
  manualMode: boolean;
  /** Ergebnis der automatischen Analyse (nur Vorschläge, nichts davon ist bestätigt) */
  analysis: AnalysisState | null;
}

const STORAGE_KEY = "roth-planer:v1";

export const EMPTY_STATE: PlanState = {
  version: 1,
  flow: 2,
  step: 0,
  areasPhase: "check",
  slope: null,
  slopeOverride: null,
  paint: null,
  address: null,
  manufacturers: [],
  noPreference: true,
  wirePreference: "any",
  selectedProductId: null,
  travel: null,
  plan: { parcels: [], zones: [], obstacles: [], corridors: [], points: [] },
  parcelsConfirmed: false,
  manualMode: false,
  analysis: null,
};

function load(): PlanState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const s = JSON.parse(raw);
    if (s?.version !== 1) return EMPTY_STATE;
    // ältere Planungen mit anderer Schrittreihenfolge: Daten behalten, beim Standort beginnen
    return s.flow === 2 ? { ...EMPTY_STATE, ...s } : { ...EMPTY_STATE, ...s, flow: 2, step: 0, areasPhase: "check", slope: null };
  } catch {
    return EMPTY_STATE;
  }
}

/**
 * Planungszustand mit Rückgängig/Wiederherstellen und automatischer
 * Zwischenspeicherung im Browser (localStorage, nur auf diesem Gerät).
 */
export function usePlanState() {
  const [state, setState] = useState<PlanState>(EMPTY_STATE);
  const past = useRef<PlanState[]>([]);
  const future = useRef<PlanState[]>([]);
  const [, force] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setState(load());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* Speicher voll oder deaktiviert – Planung funktioniert weiter, nur ohne Zwischenspeicher */
    }
  }, [state, loaded]);

  /** Änderung mit Undo-Eintrag */
  const update = useCallback((fn: (s: PlanState) => PlanState) => {
    setState((s) => {
      const next = fn(s);
      if (next === s) return s;
      past.current.push(s);
      if (past.current.length > 100) past.current.shift();
      future.current = [];
      return next;
    });
    force((n) => n + 1);
  }, []);

  /** Änderung ohne Undo-Eintrag (z. B. Schrittwechsel) */
  const set = useCallback((fn: (s: PlanState) => PlanState) => setState(fn), []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    setState((s) => {
      future.current.push(s);
      return prev;
    });
    force((n) => n + 1);
  }, []);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    setState((s) => {
      past.current.push(s);
      return next;
    });
    force((n) => n + 1);
  }, []);

  const reset = useCallback(() => {
    past.current = [];
    future.current = [];
    setState(EMPTY_STATE);
  }, []);

  return { state, update, set, undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0, loaded };
}
