"use client";

import { History } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { HistoriqueVersions } from "@/components/suivi/historique-versions";
import { useEtudiant } from "@/context/auth-context";
import { useSuiviEtudiant } from "@/hooks/use-donnees";

export default function VersionsPage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error, refetch } = useSuiviEtudiant(etudiant.id);

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;

  return (
    <div>
      <PageHeader
        title="Versions et analyses"
        description="Historique de vos dépôts et de leurs analyses."
      />
      {data.depots.length === 0 ? (
        <EmptyState
          icon={History}
          title="Aucun dépôt pour le moment"
          description="Vos versions apparaîtront ici après votre premier dépôt."
        />
      ) : (
        <HistoriqueVersions
          depots={data.depots}
          analyses={data.analyses}
          etats={data.etats}
          profil={data.profil}
          lienAnalyse={(id) => `/etudiant/analyses/${id}`}
          lienTexte={(id) => `/etudiant/textes/${id}`}
          peutRelancer
          onChange={refetch}
        />
      )}
    </div>
  );
}
