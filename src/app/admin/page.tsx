import type { Metadata } from "next";
import AdminGate from "@/components/admin/AdminGate";

export const metadata: Metadata = { title: "Admin – ROTH Mähroboter-Planer", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminGate />;
}
