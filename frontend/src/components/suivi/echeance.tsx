import { CalendarClock, TriangleAlert } from "lucide-react";

import type { CarteKanban } from "@/lib/analyse/kanban";
import { delai, estEnRetard, formatJour } from "@/lib/calendrier";

/** Date limite d'un livrable. Le délai n'est donné que tant qu'il reste à déposer. */
export function Echeance({ carte, date }: { carte: CarteKanban; date: string | null }) {
  if (!date || carte.etat === "conforme") return null;
  if (estEnRetard(carte, date)) {
    return (
      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
        En retard : attendu le {formatJour(date)}
      </p>
    );
  }
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
      Date limite : {formatJour(date)}
      {carte.etat === "a_deposer" && ` (${delai(date)})`}
    </p>
  );
}
