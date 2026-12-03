"use client";
import type { AreaResult } from "@/lib/geo/area";
import type { PaintTool } from "./usePaintEditor";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });

export const PAINT_SIZES = [
  { px: 12, label: "Fein" },
  { px: 28, label: "Mittel" },
  { px: 56, label: "Dick" },
  { px: 100, label: "Sehr dick" },
];

export const PAINT_TOOLS: { tool: PaintTool; label: string; swatch: string }[] = [
  { tool: "mow", label: "Mähen", swatch: "repeating-linear-gradient(60deg,#5aa646 0 3px,#4a9238 3px 6px)" },
  { tool: "erase", label: "Radierer", swatch: "repeating-linear-gradient(45deg,#fff 0 4px,#ddd 4px 8px)" },
  { tool: "pan", label: "Verschieben", swatch: "" },
];

/** Werkzeugleiste über der Karte (auch am Handy erreichbar) */
export function PaintToolbar({
  tool,
  setTool,
  size,
  setSize,
  areaM2,
  onNext,
  sensitivity,
  onSensitivity,
}: {
  tool: PaintTool;
  setTool: (t: PaintTool) => void;
  size: number;
  setSize: (n: number) => void;
  areaM2: number;
  onNext?: () => void;
  /** Empfindlichkeit der automatischen Erkennung (0–1); nur wenn eine Erkennung vorliegt */
  sensitivity?: number;
  onSensitivity?: (v: number) => void;
}) {
  return (
    <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/95 p-2 shadow-lg">
      {onSensitivity && sensitivity != null && (
        <label className="flex w-full items-center gap-2 px-1 text-[11px] font-semibold md:text-xs">
          <span className="shrink-0">Erkennung:</span>
          <span className="shrink-0 text-anthracite-light">weniger</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(sensitivity * 100)}
            onChange={(e) => onSensitivity(Number(e.target.value) / 100)}
            aria-label="Empfindlichkeit der Rasenerkennung"
            className="h-6 min-w-0 flex-1 accent-[var(--color-lawn)]"
          />
          <span className="shrink-0 text-anthracite-light">mehr Rasen</span>
        </label>
      )}
      {onNext && (
        <div className="flex w-full items-center justify-between gap-2 px-1 md:hidden">
          <span className="text-sm leading-tight">
            Mähfläche <strong>{fmt0.format(areaM2)} m²</strong>
            <span className="block text-[11px] text-anthracite-light">Nur Grünes wird gemäht</span>
          </span>
          <button onClick={onNext} disabled={areaM2 <= 0} className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
            Weiter
          </button>
        </div>
      )}
      <div className="flex gap-1" role="radiogroup" aria-label="Stift">
        {PAINT_TOOLS.map((t) => (
          <button
            key={t.tool}
            role="radio"
            aria-checked={tool === t.tool}
            onClick={() => setTool(t.tool)}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[11px] font-semibold md:px-2.5 md:text-xs ${tool === t.tool ? "bg-anthracite text-white" : "bg-surface"}`}
          >
            {t.swatch ? <span className="inline-block h-4 w-4 rounded-full border border-black/20" style={{ background: t.swatch }} /> : <span aria-hidden>✋</span>}
            {t.label}
          </button>
        ))}
      </div>
      {tool !== "pan" && (
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Stiftdicke">
          {PAINT_SIZES.map((s) => (
            <button
              key={s.px}
              role="radio"
              aria-checked={size === s.px}
              aria-label={s.label}
              title={s.label}
              onClick={() => setSize(s.px)}
              className={`grid h-9 w-9 place-items-center rounded-xl ${size === s.px ? "bg-anthracite" : "bg-surface"}`}
            >
              <span className={`block rounded-full ${size === s.px ? "bg-white" : "bg-anthracite"}`} style={{ width: 4 + s.px / 7, height: 4 + s.px / 7 }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Props = {
  areas: AreaResult;
  busy: boolean;
  hasPaint: boolean;
  onSuggest: () => void;
  onClear: () => void;
};

/** Schritt „Flächen“: Mähfläche einzeichnen */
export default function PaintPanel({ areas, busy, hasPaint, onSuggest, onClear }: Props) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Mähfläche einzeichnen</h2>
      <p className="text-sm text-anthracite-light">
        Zeichnen Sie auf dem Luftbild <strong className="text-lawn">grün</strong> ein, was gemäht werden soll. Mit dem Radierer nehmen Sie Stellen wieder heraus, z. B. Beete, Teich oder Terrasse. Zum Verschieben der Karte „Verschieben“ wählen oder mit zwei Fingern ziehen.
      </p>
      <p className="rounded-2xl bg-surface p-3 text-xs text-anthracite-light">
        <strong className="text-anthracite">Wichtig:</strong> Alles, was nicht grün eingezeichnet ist, wird nicht gemäht. Gebäude, Pools und befestigte Flächen spart die Erkennung automatisch aus. Mit dem Schieber „Erkennung“ auf der Karte wird mehr oder weniger Rasen erkannt; danach können Sie mit „Mähen“ und „Radierer“ nacharbeiten.
      </p>
      {busy && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Grundstück wird analysiert und vorgezeichnet …</div>}
      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-2xl bg-lawn-light p-3">
          <p className="text-[11px] text-anthracite-light">Mähfläche</p>
          <p className="text-xl font-bold">{fmt0.format(areas.netMowingM2)} m²</p>
        </div>
        <div className="rounded-2xl bg-surface p-3">
          <p className="text-[11px] text-anthracite-light">Zonen</p>
          <p className="text-xl font-bold">{areas.zones.filter((z) => z.netM2 >= 1).length}</p>
        </div>
      </div>
      <p className="text-xs text-anthracite-light">
        Getrennte grüne Flächen werden als eigene Mähzonen gezählt. Die Fläche ist eine Schätzung aus Ihrer Zeichnung; wir prüfen sie vor dem Angebot.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <button onClick={onSuggest} disabled={busy} className="underline underline-offset-4 disabled:opacity-40">
          {hasPaint ? "Neu aus Luftbild vorzeichnen" : "Aus Luftbild vorzeichnen"}
        </button>
        <button onClick={onClear} disabled={busy || !hasPaint} className="text-anthracite-light underline underline-offset-4 disabled:opacity-40">
          Alles löschen
        </button>
      </div>
    </div>
  );
}
