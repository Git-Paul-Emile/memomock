import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

/** Indicateur de chargement centré (attente d'une page, d'une session, d'un contenu). */
export function Chargement({
  libelle = "Chargement…",
  className,
}: {
  libelle?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground",
        className
      )}
    >
      <Loader2 className="size-5 animate-spin text-primary" />
      {libelle}
    </div>
  );
}
