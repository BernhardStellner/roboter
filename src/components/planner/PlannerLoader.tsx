"use client";
import dynamic from "next/dynamic";

// MapLibre benötigt window – nur im Browser laden
const Planner = dynamic(() => import("./Planner"), {
  ssr: false,
  loading: () => <div className="flex h-dvh items-center justify-center text-anthracite-light">Karte wird geladen …</div>,
});

export default function PlannerLoader() {
  return <Planner />;
}
