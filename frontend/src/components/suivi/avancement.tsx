import type * as React from "react";
import { CalendarClock, CheckCircle2, MessageSquareText, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { SuiviEtudiant } from "@/hooks/use-donnees";
import { cartesKanban, progression } from "@/lib/analyse/kanban";
import { delai, formatJour, pointCalendrier } from "@/lib/calendrier";
import { erreursMemoire } from "@/lib/memoire";
import { libelleLivrable } from "@/lib/regles/profil";
import { LIBELLES_NIVEAU, type ProfilPedagogique } from "@/types";

/** Thème et part des livrables obligatoires conformes. */
export function Avancement({
  suivi,
  action,
  avecPlan = false,
}: {
  suivi: SuiviEtudiant & { profil: ProfilPedagogique };
  action?: React.ReactNode;
  // Vue de l'encadreur : le plan de l'étudiant, et ce qui lui manque.
  avecPlan?: boolean;
}) {
  const { profil, profilClasse, memoire, etats } = suivi;
  const p = progression(profil, etats);
  const { retards, prochaine } = pointCalendrier(
    cartesKanban(profil, etats),
    suivi.classe.echeances
  );
  const chapitres = profil.livrables.filter((l) => l.chapitre).sort((a, b) => a.ordre - b.ordre);
  const aCompleter = avecPlan && erreursMemoire(profilClasse ?? profil, memoire).length > 0;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Avancement
            {p.termine && (
              <Badge variant="success">
                <CheckCircle2 />
                Mémoire terminé
              </Badge>
            )}
            {aCompleter && <Badge variant="warning">Thème ou plan à compléter</Badge>}
          </CardTitle>
          <CardDescription>
            Profil « {profil.nom} » · {LIBELLES_NIVEAU[profil.niveau]} · {profil.filiere}
          </CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent className="space-y-3">
        {(memoire || avecPlan) && (
          <p className="text-sm">
            <span className="font-medium">Thème :</span> {memoire?.theme ?? "pas encore indiqué"}
          </p>
        )}
        {avecPlan && chapitres.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Plan :</p>
            <ol className="list-inside list-decimal">
              {chapitres.map((c) => (
                <li key={c.id}>{c.nom}</li>
              ))}
            </ol>
          </div>
        )}
        <div className="flex items-center gap-3">
          <Progress
            value={p.pourcentage}
            className="flex-1"
            aria-label="Livrables obligatoires conformes"
          />
          <span className="text-sm font-medium tabular-nums">{p.pourcentage} %</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {`${p.conformes} livrable${p.conformes > 1 ? "s" : ""} obligatoire${p.conformes > 1 ? "s" : ""} conforme${p.conformes > 1 ? "s" : ""} sur ${p.total} · ${p.aRevoir} à revoir · ${p.deposes} déposé${p.deposes > 1 ? "s" : ""}${p.incomplets > 0 ? ` (vérification incomplète : ${p.incomplets})` : ""} · ${p.aDeposer} à déposer`}
        </p>
        {p.commentaires > 0 && (
          <p className="flex gap-2 text-sm">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {`${p.commentaires} commentaire${p.commentaires > 1 ? "s" : ""} de l'encadreur à traiter.`}
            </span>
          </p>
        )}
        {retards.length > 0 && (
          <p className="flex gap-2 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-medium">En retard :</span>{" "}
              {retards.map(libelleLivrable).join(", ")}.
              {!avecPlan && " Vous pouvez toujours déposer, ou passer au livrable suivant."}
            </span>
          </p>
        )}
        {prochaine && (
          <p className="flex gap-2 text-sm">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <span className="font-medium">Prochaine date limite :</span>{" "}
              {`${libelleLivrable(prochaine.livrable)}, le ${formatJour(prochaine.date)} (${delai(prochaine.date)})`}
            </span>
          </p>
        )}
        {p.termine && (
          <p className="text-sm">
            Tous les livrables obligatoires et l&apos;ensemble du document sont conformes. Un
            nouveau dépôt non conforme, ou une partie modifiée, annulerait cet état.
          </p>
        )}
        {p.resteDocument && !avecPlan && (
          <p className="text-sm">
            Dernière étape : réunissez vos parties dans un seul fichier Word et déposez le document
            complet. Les parties inchangées gardent leur évaluation.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
