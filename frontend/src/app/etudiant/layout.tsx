"use client";

import { AppShell } from "@/components/layout/app-shell";
import { RouteGuard } from "@/components/layout/route-guard";
import { NAV_ETUDIANT } from "@/lib/constants";

export default function EtudiantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allow={["etudiant"]}>
      <AppShell items={NAV_ETUDIANT} libelleEspace="Espace étudiant">
        {children}
      </AppShell>
    </RouteGuard>
  );
}
