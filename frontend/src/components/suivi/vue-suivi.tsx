"use client";

import type { SuiviEtudiant } from "@/hooks/use-donnees";

import { Avancement } from "./avancement";
import { ConsignesProfil } from "./consignes-profil";
import { KanbanLivrables } from "./kanban";

/** En-tête d'avancement + Kanban : partagé par l'espace étudiant et le suivi encadreur. */
export function VueSuivi({
  suivi,
  lienAnalyse,
  lienDepot,
}: {
  suivi: SuiviEtudiant & { profil: NonNullable<SuiviEtudiant["profil"]> };
  lienAnalyse: (analyseId: string, livrableId: string) => string;
  lienDepot?: (livrableId: string) => string;
}) {
  const { profil, profilClasse, etats, analyses, depots } = suivi;
  return (
    <div className="space-y-6">
      {/* Sans dépôt possible, c'est l'encadreur qui consulte. */}
      <Avancement suivi={suivi} avecPlan={!lienDepot} />
      <KanbanLivrables
        profil={profil}
        etats={etats}
        analyses={analyses}
        depots={depots}
        echeances={suivi.classe.echeances}
        lienAnalyse={lienAnalyse}
        lienDepot={lienDepot}
      />
      <ConsignesProfil profil={profilClasse ?? profil} />
    </div>
  );
}
