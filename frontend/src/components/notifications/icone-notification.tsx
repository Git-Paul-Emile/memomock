import {
  CircleCheck,
  ClockAlert,
  FileUp,
  Info,
  PencilLine,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { Notification, PublicUser, TypeNotification } from "@/types";

/** Icône et couleur propres à chaque type de notification (liste complète et menu de l'en-tête). */
const APPARENCE: Record<TypeNotification, { icone: LucideIcon; classe: string }> = {
  soumission: { icone: FileUp, classe: "bg-primary/10 text-primary" },
  analyse: { icone: ScanSearch, classe: "bg-primary/10 text-primary" },
  correction: { icone: PencilLine, classe: "bg-warning/15 text-warning" },
  validation: { icone: CircleCheck, classe: "bg-success/15 text-success" },
  retard: { icone: ClockAlert, classe: "bg-destructive/10 text-destructive" },
  systeme: { icone: Info, classe: "bg-muted text-muted-foreground" },
};

export function IconeNotification({ type }: { type: TypeNotification }) {
  const { icone: Icone, classe } = APPARENCE[type] ?? APPARENCE.systeme;
  return (
    <div
      className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", classe)}
    >
      <Icone className="size-4" />
    </div>
  );
}

/** Écran vers lequel mène une notification liée à un document, selon le rôle du lecteur. */
export function lienNotification(
  notification: Notification,
  user: Pick<PublicUser, "role"> | null | undefined
): string | undefined {
  if (!notification.lienDocumentId || !user) return undefined;
  if (user.role === "etudiant") return `/etudiant/documents/${notification.lienDocumentId}/analyse`;
  if (user.role === "encadrant")
    return `/encadrant/documents/${notification.lienDocumentId}/relecture`;
  return undefined;
}
