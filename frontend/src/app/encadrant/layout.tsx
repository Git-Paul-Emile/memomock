"use client";

import { AppShell } from "@/components/layout/app-shell";
import { RouteGuard } from "@/components/layout/route-guard";
import { NAV_ENCADRANT } from "@/lib/constants";

export default function EncadrantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allow={["encadrant"]}>
      <AppShell items={NAV_ENCADRANT} libelleEspace="Espace encadreur">
        {children}
      </AppShell>
    </RouteGuard>
  );
}
