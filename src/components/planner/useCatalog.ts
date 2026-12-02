"use client";
import { apiFetch } from "@/lib/local-api";
import { useEffect, useMemo, useState } from "react";
import { setInstallationConfig, type InstallationConfig } from "@/lib/pricing/installation";
import type { Product } from "@/lib/products/types";
import { RECOMMEND_RULES } from "@/lib/recommend/engine";

export interface PublicSettings {
  installation: InstallationConfig;
  reserveBasePercent: number;
}

/** Produkte und öffentliche Preisregeln (aus dem Admin) einmal laden */
export function useCatalog() {
  const [data, setData] = useState<{ products: Product[]; settings: PublicSettings | null } | null>(null);
  useEffect(() => {
    let alive = true;
    apiFetch("/api/products")
      .then((r) => r.json())
      .then((d) => {
        setInstallationConfig(d.settings?.installation);
        if (alive) setData({ products: d.products ?? [], settings: d.settings ?? null });
      })
      .catch(() => alive && setData({ products: [], settings: null }));
    return () => {
      alive = false;
    };
  }, []);
  const reserve = data?.settings?.reserveBasePercent;
  const rules = useMemo(() => (reserve != null ? { ...RECOMMEND_RULES, reserveBasePercent: Math.max(25, reserve) } : RECOMMEND_RULES), [reserve]);
  return { products: data?.products ?? null, rules };
}
