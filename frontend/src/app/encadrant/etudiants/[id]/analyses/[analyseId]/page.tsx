"use client";

import { use } from "react";
import { useSearchParams } from "next/navigation";

import { Chargement } from "@/components/shared/chargement";
import { DetailAnalyse } from "@/components/suivi/detail-analyse";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant } from "@/hooks/use-donnees";

export default function AnalyseEncadrantPage({
  params,
}: {
  params: Promise<{ id: string; analyseId: string }>;
}) {
  const { id, analyseId } = use(params);
  const encadrant = useEncadrant();
  const livrable = useSearchParams().get("livrable");
  const { data, isLoading } = useEspaceEncadrant(encadrant);
  if (isLoading || !data) return <Chargement />;
  const visibles = new Set(data.etudiants.map((e) => e.id));
  return (
    <DetailAnalyse
      analyseId={analyseId}
      etudiantAutorise={(etudiantId) => etudiantId === id && visibles.has(etudiantId)}
      livrableActif={livrable}
      lienTexte={(depotId) => `/encadrant/etudiants/${id}/textes/${depotId}`}
      retour={{ href: `/encadrant/etudiants/${id}`, libelle: "Retour au suivi de l'étudiant" }}
    />
  );
}
