import Link from "next/link";
import { Info } from "lucide-react";

import type { SuiviEtudiant } from "@/hooks/use-donnees";
import { erreursMemoire } from "@/lib/memoire";

/** Rappel affiché tant que le thème ou le plan empêche le prochain dépôt. */
export function BandeauMemoire({ suivi }: { suivi: SuiviEtudiant }) {
  if (!suivi.profilClasse || erreursMemoire(suivi.profilClasse, suivi.memoire).length === 0)
    return null;
  return (
    <div className="mb-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
      <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <p>
        Votre thème ou votre plan est à compléter avant votre prochain dépôt.{" "}
        <Link href="/etudiant/memoire/plan" className="underline">
          Compléter
        </Link>
      </p>
    </div>
  );
}
