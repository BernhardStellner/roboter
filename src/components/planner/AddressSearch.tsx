"use client";
import { apiFetch } from "@/lib/local-api";
import { useEffect, useRef, useState } from "react";
import type { LonLat } from "@/lib/geo/projection";

interface Hit {
  label: string;
  position: LonLat;
  precise: boolean;
}

export default function AddressSearch({ onSelect, initial }: { onSelect: (h: Hit) => void; initial?: string }) {
  const [q, setQ] = useState(initial ?? "");
  const [hits, setHits] = useState<Hit[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ctrl = useRef<AbortController | null>(null);
  const skipNext = useRef(false);

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    if (q.trim().length < 3) {
      setHits([]);
      setStatus("idle");
      return;
    }
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      ctrl.current = new AbortController();
      setStatus("loading");
      try {
        const res = await apiFetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.current.signal });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        setHits(json.data);
        setStatus(json.data.length ? "idle" : "empty");
        setOpen(true);
        setActive(0);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setStatus("error");
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const choose = (h: Hit) => {
    skipNext.current = true;
    setQ(h.label);
    setOpen(false);
    onSelect(h);
  };

  return (
    <div className="relative">
      <label htmlFor="addr" className="mb-1 block text-sm font-semibold">
        Adresse des Gartens
      </label>
      <input
        id="addr"
        value={q}
        autoComplete="street-address"
        placeholder="z. B. Hauptplatz 1, 3830 Waidhofen"
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !hits.length) return;
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, hits.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter") {
            e.preventDefault();
            choose(hits[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        role="combobox"
        aria-expanded={open}
        aria-controls="addr-list"
        className="w-full rounded-xl border border-black/15 px-4 py-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
      {status === "loading" && <p className="mt-1 text-xs text-anthracite-light">Suche …</p>}
      {status === "empty" && <p className="mt-1 text-xs text-anthracite-light">Keine Adresse gefunden. Sie können auch direkt auf der Karte suchen.</p>}
      {status === "error" && <p className="mt-1 text-xs text-brand">Adresssuche gerade nicht erreichbar. Bitte Karte verschieben und Grundstück direkt antippen.</p>}
      {open && hits.length > 0 && (
        <ul id="addr-list" role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-black/10 bg-white shadow-xl">
          {hits.map((h, i) => (
            <li
              key={`${h.label}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(h);
              }}
              className={`cursor-pointer px-4 py-3 text-sm ${i === active ? "bg-lawn-light" : ""}`}
            >
              {h.label}
              {!h.precise && <span className="ml-2 text-xs text-anthracite-light">(ungefähr)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
