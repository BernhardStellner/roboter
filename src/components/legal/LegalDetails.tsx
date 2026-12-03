"use client";
import { useEffect, useState } from "react";
import { DEFAULT_LEGAL, LEGAL_FIELDS, type LegalInfo } from "@/lib/config/legal";
import { loadSiteData } from "@/lib/site-data";

/** Im Admin gepflegte Impressumsangaben; fehlende werden deutlich markiert statt erfunden */
export default function LegalDetails() {
  const [l, setL] = useState<LegalInfo>(DEFAULT_LEGAL);
  useEffect(() => {
    loadSiteData()
      .then((d) => setL(d.settings.legal ?? DEFAULT_LEGAL))
      .catch(() => {});
  }, []);
  return (
    <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
      {LEGAL_FIELDS.map((f) => (
        <div key={f.key} className="contents">
          <dt className="font-semibold">{f.label}</dt>
          <dd>{l[f.key]?.trim() ? l[f.key] : <span className="rounded bg-red-100 px-1 text-red-700">bitte ergänzen (Admin → Impressum)</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
