import Link from "next/link";
import { FileSearch, MessageSquareText, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SuiviEtudiant } from "@/hooks/use-donnees";
import { cartesKanban, peutDeposer, precisionCarte } from "@/lib/analyse/kanban";
import { echeanceDe } from "@/lib/calendrier";
import { VARIANTE_ETAT } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { LIBELLES_ETAT_KANBAN, type ProfilPedagogique } from "@/types";

import { Echeance } from "./echeance";

/** Tout le mémoire dans l'ordre du document : état et dernière version de chaque livrable. */
export function ListeLivrables({
  suivi,
}: {
  suivi: SuiviEtudiant & { profil: ProfilPedagogique };
}) {
  const analyses = new Map(suivi.analyses.map((a) => [a.id, a]));
  const depots = new Map(suivi.depots.map((d) => [d.id, d]));
  return (
    <ol className="divide-y rounded-md border bg-card" aria-label="Livrables du mémoire">
      {cartesKanban(suivi.profil, suivi.etats).map((carte) => {
        const { livrable, etat, analyseId } = carte;
        const depot = depots.get(carte.depotId ?? "");
        const precision = precisionCarte(carte, depot, analyses.get(analyseId ?? ""));
        const cible = encodeURIComponent(livrable.id);
        return (
          <li
            key={livrable.id}
            className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
          >
            <div className="min-w-0 flex-1">
              {livrable.chapitre && (
                <p className="text-xs text-muted-foreground">Chapitre {livrable.chapitre}</p>
              )}
              <p className="text-sm font-medium">
                {livrable.nom}
                {!livrable.obligatoire && (
                  <span className="font-normal text-muted-foreground"> (facultatif)</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {depot
                  ? `Version ${depot.numero}, déposée le ${formatDate(depot.createdAt)}`
                  : "Aucune version"}
              </p>
              <Echeance carte={carte} date={echeanceDe(suivi.classe.echeances, livrable)} />
            </div>
            <div className="md:w-56">
              <Badge variant={VARIANTE_ETAT[etat]}>{LIBELLES_ETAT_KANBAN[etat]}</Badge>
              {precision && <p className="mt-1 text-xs text-muted-foreground">{precision}</p>}
            </div>
            <div className="flex flex-wrap gap-2 md:w-80 md:justify-end">
              {analyseId && (
                <Button size="sm" variant="ghost" asChild>
                  <Link
                    href={`/etudiant/analyses/${analyseId}?livrable=${cible}`}
                    aria-label={`Voir l'analyse de ${livrable.nom}`}
                  >
                    <FileSearch className="size-4" />
                    Analyse
                  </Link>
                </Button>
              )}
              {depot && carte.commentaires > 0 && (
                <Button size="sm" variant="outline" asChild>
                  <Link
                    href={`/etudiant/textes/${depot.id}?livrable=${cible}`}
                    aria-label={`Voir les commentaires de ${livrable.nom}`}
                  >
                    <MessageSquareText className="size-4" />
                    Commentaires
                  </Link>
                </Button>
              )}
              {peutDeposer(carte, depot) && (
                <Button size="sm" variant="outline" asChild>
                  <Link
                    href={`/etudiant/depot?livrable=${cible}`}
                    aria-label={`Déposer ${livrable.nom}`}
                  >
                    <Upload className="size-4" />
                    {etat === "a_deposer" ? "Déposer" : "Nouvelle version"}
                  </Link>
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
