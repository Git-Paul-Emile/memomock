"use client";

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { cartesDeColonne, cartesKanban } from "@/lib/analyse/kanban";
import { VARIANTE_ETAT } from "@/lib/constants";
import { cn, formatDateTime } from "@/lib/utils";
import {
  LIBELLES_ETAT_KANBAN,
  type Analyse,
  type EtatKanban,
  type EtatLivrable,
  type ProfilPedagogique,
} from "@/types";

const COLONNES: EtatKanban[] = ["a_deposer", "depose", "a_revoir", "conforme"];

const DESCRIPTIONS: Record<EtatKanban, string> = {
  a_deposer:
    "Tous les livrables attendus. Grisés : déjà déposés, leur état est dans une autre colonne.",
  depose: "Document transmis, analyse en cours.",
  a_revoir: "L'analyse a relevé des éléments à corriger.",
  conforme: "Respecte les règles évaluées par l'IA.",
};

const BORDURES: Record<EtatKanban, string> = {
  a_deposer: "border-l-border",
  depose: "border-l-primary",
  a_revoir: "border-l-warning",
  conforme: "border-l-success",
};

/**
 * Tableau Kanban des livrables d'un étudiant (lecture seule : les états sont fixés par l'IA).
 * `lienAnalyse` construit le lien vers le détail de l'analyse d'un livrable.
 */
export function KanbanLivrables({
  profil,
  etats,
  analyses,
  lienAnalyse,
}: {
  profil: ProfilPedagogique;
  etats: EtatLivrable[];
  analyses: Analyse[];
  lienAnalyse: (analyseId: string, livrableId: string) => string;
}) {
  const cartes = cartesKanban(profil, etats);
  const analysesParId = new Map(analyses.map((a) => [a.id, a]));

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
                const analyse = carte.analyseId ? analysesParId.get(carte.analyseId) : undefined;
                const erreurs = analyse?.resultats.filter(
                  (r) => r.livrableId === carte.livrable.id && r.statut === "non_respectee"
                ).length;
                const corps = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">{carte.livrable.nom}</span>
                      {!carte.livrable.obligatoire && (
                        <Badge variant="outline" className="shrink-0">
                          Facultatif
                        </Badge>
                      )}
                    </div>
                    {copie && (
                      <p className="mt-1 text-xs">
                        {carte.etat === "depose"
                          ? "Déposé, analyse en cours"
                          : `Déposé · ${LIBELLES_ETAT_KANBAN[carte.etat]}`}
                      </p>
                    )}
                    {colonne === "a_revoir" && erreurs !== undefined && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {erreurs} point{erreurs > 1 ? "s" : ""} à corriger
                      </p>
                    )}
                    {colonne === "a_deposer" && !copie && carte.analyseId && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Introuvable dans le dernier document complet
                      </p>
                    )}
                    {carte.updatedAt && !copie && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Mis à jour le {formatDateTime(carte.updatedAt)}
                      </p>
                    )}
                  </>
                );
                const classes = cn(
                  "block rounded-md border border-l-4 bg-card p-3",
                  BORDURES[colonne],
                  copie && "border-dashed bg-muted/60 text-muted-foreground"
                );
                if (copie) {
                  return (
                    <li key={carte.livrable.id} aria-label={`${carte.livrable.nom} (déjà déposé)`}>
                      <div className={classes}>{corps}</div>
                    </li>
                  );
                }
                return (
                  <li key={carte.livrable.id}>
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
