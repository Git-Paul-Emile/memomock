"use client";

import Link from "next/link";
import { MessageSquareText, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cartesDeColonne, cartesKanban, peutDeposer, precisionCarte } from "@/lib/analyse/kanban";
import { echeanceDe } from "@/lib/calendrier";
import { VARIANTE_ETAT } from "@/lib/constants";
import { cn, formatDateTime } from "@/lib/utils";
import {
  LIBELLES_ETAT_KANBAN,
  type Analyse,
  type Classe,
  type Depot,
  type EtatKanban,
  type EtatLivrable,
  type ProfilPedagogique,
} from "@/types";

import { Echeance } from "./echeance";

const COLONNES: EtatKanban[] = ["a_deposer", "depose", "a_revoir", "conforme"];

const DESCRIPTIONS: Record<EtatKanban, string> = {
  a_deposer:
    "Tous les livrables attendus. Grisés : déjà déposés, leur état est dans une autre colonne.",
  depose: "Document transmis, analyse en cours ou vérification incomplète.",
  a_revoir: "L'analyse ou l'encadreur a relevé des éléments à corriger.",
  conforme: "Toutes les règles ont été évaluées et sont respectées.",
};

/**
 * Tableau Kanban des livrables d'un étudiant (lecture seule : les états sont fixés par l'IA).
 * `lienAnalyse` construit le lien vers le détail de l'analyse d'un livrable.
 */
export function KanbanLivrables({
  profil,
  etats,
  analyses,
  depots,
  echeances,
  lienAnalyse,
  lienTexte,
  lienDepot,
}: {
  profil: ProfilPedagogique;
  etats: EtatLivrable[];
  analyses: Analyse[];
  depots: Depot[];
  echeances: Classe["echeances"];
  lienAnalyse: (analyseId: string, livrableId: string) => string;
  lienTexte: (depotId: string, livrableId: string) => string;
  // Étudiant seulement : déposer directement depuis une carte.
  lienDepot?: (livrableId: string) => string;
}) {
  const cartes = cartesKanban(profil, etats);
  const analysesParId = new Map(analyses.map((a) => [a.id, a]));
  const depotsParId = new Map(depots.map((d) => [d.id, d]));

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLONNES.map((colonne) => {
        const contenu = cartesDeColonne(cartes, colonne);
        const nombre = contenu.filter((c) => !c.copie).length;
        return (
          <section
            key={colonne}
            aria-labelledby={`colonne-${colonne}`}
            className="rounded-lg bg-muted/50 p-3"
          >
            <header className="mb-3">
              <div className="flex items-center justify-between gap-2">
                <h3 id={`colonne-${colonne}`} className="text-sm font-semibold">
                  {LIBELLES_ETAT_KANBAN[colonne]}
                </h3>
                <Badge variant={VARIANTE_ETAT[colonne]}>{nombre}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{DESCRIPTIONS[colonne]}</p>
            </header>
            <ul className="space-y-2">
              {contenu.length === 0 && (
                <li className="py-4 text-center text-xs text-muted-foreground">Aucun livrable</li>
              )}
              {contenu.map(({ carte, copie }) => {
                const depot = depotsParId.get(carte.depotId ?? "");
                const precision = precisionCarte(
                  carte,
                  depot,
                  analysesParId.get(carte.analyseId ?? "")
                );
                const corps = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">
                        {carte.livrable.chapitre && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            Chapitre {carte.livrable.chapitre}
                          </span>
                        )}
                        {carte.livrable.nom}
                      </span>
                      {!carte.livrable.obligatoire && (
                        <Badge variant="outline" className="shrink-0">
                          Facultatif
                        </Badge>
                      )}
                    </div>
                    {copie && (
                      <p className="mt-1 text-xs">
                        Déposé ·{" "}
                        {carte.etat === "depose" ? precision : LIBELLES_ETAT_KANBAN[carte.etat]}
                      </p>
                    )}
                    {precision && !copie && (
                      <p
                        className={cn(
                          "mt-1 text-xs",
                          carte.etat === "depose" ? "font-medium" : "text-muted-foreground"
                        )}
                      >
                        {precision}
                      </p>
                    )}
                    {!copie && (
                      <Echeance carte={carte} date={echeanceDe(echeances, carte.livrable)} />
                    )}
                    {carte.updatedAt && !copie && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Mis à jour le {formatDateTime(carte.updatedAt)}
                      </p>
                    )}
                  </>
                );
                const classes = cn(
                  "block rounded-md p-3",
                  copie && "border border-dashed bg-muted/60 text-muted-foreground"
                );
                const deposer = lienDepot && peutDeposer(carte, depot);
                // L'encadreur peut lire tout texte déposé ; l'étudiant y va s'il est commenté.
                const lire =
                  depot && carte.etat !== "a_deposer" && (!lienDepot || carte.commentaires > 0);
                if (copie) {
                  return (
                    <li key={carte.livrable.id} aria-label={`${carte.livrable.nom} (déjà déposé)`}>
                      <div className={classes}>{corps}</div>
                    </li>
                  );
                }
                return (
                  <li key={carte.livrable.id} className="rounded-md border bg-card">
                    {carte.analyseId ? (
                      <Link
                        href={lienAnalyse(carte.analyseId, carte.livrable.id)}
                        className={cn(
                          classes,
                          "transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                        )}
                      >
                        {corps}
                      </Link>
                    ) : (
                      <div className={classes}>{corps}</div>
                    )}
                    {(lire || deposer) && (
                      <div className="flex flex-wrap gap-2 px-3 pb-3">
                        {lire && (
                          <Button size="sm" variant="outline" asChild>
                            <Link
                              href={lienTexte(depot.id, carte.livrable.id)}
                              aria-label={`${lienDepot ? "Voir les commentaires de" : "Lire et commenter"} ${carte.livrable.nom}`}
                            >
                              <MessageSquareText className="size-4" />
                              {lienDepot ? "Commentaires" : "Lire et commenter"}
                            </Link>
                          </Button>
                        )}
                        {deposer && (
                          <Button size="sm" variant="outline" asChild>
                            <Link
                              href={lienDepot(carte.livrable.id)}
                              aria-label={`Déposer ${carte.livrable.nom}`}
                            >
                              <Upload className="size-4" />
                              {carte.etat === "a_deposer" ? "Déposer" : "Nouvelle version"}
                            </Link>
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
