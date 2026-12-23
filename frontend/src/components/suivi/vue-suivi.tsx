"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { progression } from "@/lib/analyse/kanban";
import { LIBELLES_NIVEAU } from "@/types";
import type { SuiviEtudiant } from "@/hooks/use-donnees";

import { ConsignesProfil } from "./consignes-profil";
import { KanbanLivrables } from "./kanban";

/** En-tête d'avancement + Kanban : partagé par l'espace étudiant et le suivi encadreur. */
export function VueSuivi({
  suivi,
  lienAnalyse,
}: {
  suivi: SuiviEtudiant & { profil: NonNullable<SuiviEtudiant["profil"]> };
  lienAnalyse: (analyseId: string, livrableId: string) => string;
}) {
  const { profil, etats, analyses } = suivi;
  const p = progression(profil, etats);
  const pourcentage = p.total > 0 ? Math.round((p.conformes / p.total) * 100) : 0;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Avancement</CardTitle>
          <CardDescription>
            Profil « {profil.nom} » · {LIBELLES_NIVEAU[profil.niveau]} · {profil.filiere}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <Progress
              value={pourcentage}
              className="flex-1"
              aria-label="Livrables obligatoires conformes"
            />
            <span className="text-sm font-medium tabular-nums">
              {p.conformes}/{p.total}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {p.conformes} livrable{p.conformes > 1 ? "s" : ""} obligatoire
            {p.conformes > 1 ? "s" : ""} conforme
            {p.conformes > 1 ? "s" : ""} · {p.aRevoir} à revoir · {p.deposes} en analyse ·{" "}
            {p.aDeposer} à déposer
          </p>
        </CardContent>
      </Card>
      <KanbanLivrables
        profil={profil}
        etats={etats}
        analyses={analyses}
        lienAnalyse={lienAnalyse}
      />
      <ConsignesProfil profil={profil} />
    </div>
  );
}
