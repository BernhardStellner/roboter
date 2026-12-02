import type { Metadata } from "next";
import PlannerLoader from "@/components/planner/PlannerLoader";

export const metadata: Metadata = {
  title: "Garten planen",
  robots: { index: false, follow: false },
};

export default function PlannerPage() {
  return <PlannerLoader />;
}
