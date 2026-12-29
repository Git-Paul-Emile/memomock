"use client";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { ActiviteEtudiant } from "@/components/suivi/activite-etudiant";
import { useEtudiant } from "@/context/auth-context";
import { useSuiviEtudiant } from "@/hooks/use-donnees";

export default function ActivitePage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  return (
    <div>
      <PageHeader
        title="Mon activité"
        description="Vos dépôts dans le temps, ce qui a changé entre vos versions et les corrections traitées."
      />
      <ActiviteEtudiant suivi={data} encadrant={false} />
    </div>
  );
}
