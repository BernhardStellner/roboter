"use client";
import { useEffect, useState } from "react";
import { loadSiteData } from "@/lib/site-data";

/** Standardlogo (von ROTH geliefert); ein im Admin hochgeladenes Logo ersetzt es */
export const DEFAULT_LOGO = "/brand/logo-default.png";

export function useLogoSrc(): string {
  const [src, setSrc] = useState(DEFAULT_LOGO);
  useEffect(() => {
    let alive = true;
    loadSiteData().then((d) => alive && d.settings.logo && setSrc(d.settings.logo));
    return () => {
      alive = false;
    };
  }, []);
  return src;
}

export default function BrandLogo({ className = "", width, height }: { className?: string; width?: number; height?: number }) {
  const src = useLogoSrc();
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="ROTH powered by LET'S DOIT" width={width} height={height} className={className} onError={(e) => (e.currentTarget.src = DEFAULT_LOGO)} />;
}
