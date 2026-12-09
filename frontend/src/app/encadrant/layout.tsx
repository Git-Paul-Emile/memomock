"use client";

import { AppShell } from "@/components/layout/app-shell";
import { RouteGuard } from "@/components/layout/route-guard";
import { useAuth } from "@/context/auth-context";
import { NAV_ENCADRANT_PRINCIPAL, NAV_ENCADRANT_SECONDAIRE } from "@/lib/constants";

function Coque({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const principal = user?.role === "encadrant" && user.principal;
  return (
    <AppShell
      items={principal ? NAV_ENCADRANT_PRINCIPAL : NAV_ENCADRANT_SECONDAIRE}
      libelleEspace={principal ? "Encadreur principal" : "Encadreur"}
    >
      {children}
    </AppShell>
  );
}

export default function EncadrantLayout({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard allow={["encadrant"]}>
      <Coque>{children}</Coque>
    </RouteGuard>
  );
}
