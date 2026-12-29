"use client";

import { use } from "react";
import { useSearchParams } from "next/navigation";

import { Chargement } from "@/components/shared/chargement";
import { LectureDepot } from "@/components/suivi/lecture-depot";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant } from "@/hooks/use-donnees";

export default function TexteEncadrantPage({
  params,
}: {
  params: Promise<{ id: string; depotId: string }>;
}) {
  const { id, depotId } = use(params);
  const encadrant = useEncadrant();
  const livrable = useSearchParams().get("livrable");
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const visibles = new Set(data.etudiants.map((e) => e.id));
  return (
    <LectureDepot
      depotId={depotId}
      etudiantAutorise={(etudiantId) => etudiantId === id && visibles.has(etudiantId)}
      livrableInitial={livrable}
      encadrantId={encadrant.id}
      retour={{ href: `/encadrant/etudiants/${id}`, libelle: "Retour au suivi de l'étudiant" }}
    />
  );
}
