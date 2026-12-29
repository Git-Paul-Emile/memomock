"use client";

import * as React from "react";
import Link from "next/link";
import { MapPin, MessageSquareText } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionsCommentaire } from "@/hooks/use-actions-commentaire";
import type { SuiviEtudiant } from "@/hooks/use-donnees";
import {
  LIBELLES_STATUT_COMMENTAIRE,
  historique,
  type EvenementLivrable,
} from "@/lib/commentaires";
import { nomLivrable } from "@/lib/regles/profil";
import { formatDateTime } from "@/lib/utils";
import { LIVRABLE_DOCUMENT, type StatutCommentaire } from "@/types";

import { FilCommentaire } from "./fil-commentaire";

const TOUS = "tous";
const ORDRE: StatutCommentaire[] = ["ouvert", "repondu", "clos"];

const LIBELLES_EVENEMENT: Record<EvenementLivrable["type"], string> = {
  depot: "Dépôt",
  commentaire: "Commentaire de l'encadreur",
  reponse: "Réponse de l'étudiant",
  cloture: "Commentaire clos par l'encadreur",
  reouverture: "Commentaire rouvert par l'encadreur",
};

/** Tous les commentaires d'un mémoire, puis l'histoire des versions et des échanges. */
export function SuiviCommentaires({
  suivi,
  encadrant,
  lienTexte,
}: {
  suivi: SuiviEtudiant;
  encadrant: boolean;
  lienTexte: (depotId: string) => string;
}) {
  const { dialogue, ...actions } = useActionsCommentaire();
  const [statut, setStatut] = React.useState<string>(TOUS);
  const [livrable, setLivrable] = React.useState<string>(TOUS);
  const { profil, commentaires, depots } = suivi;

  if (depots.length === 0) {
    return (
      <EmptyState
        icon={MessageSquareText}
        title="Aucun commentaire"
        description="Les commentaires apparaîtront ici après un premier dépôt."
      />
    );
  }

  const nom = (id: string) => nomLivrable(profil, id);
  const connus = new Set([
    ...commentaires.map((c) => c.livrableId),
    ...depots.map((d) => d.livrableId ?? LIVRABLE_DOCUMENT),
  ]);
  const rang = (id: string) => {
    const i = profil?.livrables.find((l) => l.id === id)?.ordre;
    return i ?? Number.MAX_SAFE_INTEGER;
  };
  const livrables = [...connus].sort((a, b) => rang(a) - rang(b));
  const visibles = commentaires
    .filter((c) => statut === TOUS || c.statut === statut)
    .filter((c) => livrable === TOUS || c.livrableId === livrable)
    .sort(
      (a, b) =>
        ORDRE.indexOf(a.statut) - ORDRE.indexOf(b.statut) || b.createdAt.localeCompare(a.createdAt)
    );
  const evenements = historique(livrable === TOUS ? null : livrable, depots, commentaires);
  const existe = new Set(depots.map((d) => d.id));

  return (
    <div className="space-y-6">
      {dialogue}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Select value={livrable} onValueChange={setLivrable}>
          <SelectTrigger className="sm:w-72" aria-label="Filtrer par livrable">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Tous les livrables</SelectItem>
            {livrables.map((id) => (
              <SelectItem key={id} value={id}>
                {nom(id)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statut} onValueChange={setStatut}>
          <SelectTrigger className="sm:w-56" aria-label="Filtrer par statut">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TOUS}>Tous les statuts</SelectItem>
            {ORDRE.map((s) => (
              <SelectItem key={s} value={s}>
                {LIBELLES_STATUT_COMMENTAIRE[s]} (
                {commentaires.filter((c) => c.statut === s).length})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visibles.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          {commentaires.length === 0
            ? "Aucun commentaire de l'encadreur pour le moment."
            : "Aucun commentaire ne correspond aux filtres."}
        </p>
      ) : (
        <ul className="space-y-3" aria-label="Commentaires">
          {visibles.map((c) => {
            // La version commentée a pu être purgée : on ouvre alors la dernière.
            const depotId = [c.position?.depotId, c.depotId].find((id) => id && existe.has(id));
            return (
              <li key={c.id} className="rounded-md border bg-card p-4">
                <FilCommentaire
                  commentaire={c}
                  titre={nom(c.livrableId)}
                  encadrant={encadrant}
                  actions={actions}
                  large
                >
                  {depotId && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link
                        href={`${lienTexte(depotId)}?livrable=${encodeURIComponent(c.livrableId)}#passage-${c.id}`}
                      >
                        <MapPin className="size-4" />
                        Voir dans le texte
                      </Link>
                    </Button>
                  )}
                </FilCommentaire>
              </li>
            );
          })}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Historique{livrable !== TOUS && ` : ${nom(livrable)}`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 border-l pl-4 text-sm">
            {evenements.map((e, i) => (
              <li key={i}>
                <p>
                  <span className="font-medium">{LIBELLES_EVENEMENT[e.type]}</span>
                  {e.version && ` · version ${e.version}`}
                  {(livrable === TOUS || e.livrableId !== livrable) &&
                    ` · ${e.type === "depot" && e.livrableId === LIVRABLE_DOCUMENT ? "Document complet" : nom(e.livrableId)}`}
                </p>
                {e.texte && (
                  <p className="line-clamp-2 break-words text-muted-foreground">{e.texte}</p>
                )}
                <p className="text-xs text-muted-foreground">{formatDateTime(e.date)}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
