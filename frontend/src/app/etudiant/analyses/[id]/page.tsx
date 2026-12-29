"use client";

import { use } from "react";
import { useSearchParams } from "next/navigation";

import { DetailAnalyse } from "@/components/suivi/detail-analyse";
import { useEtudiant } from "@/context/auth-context";

export default function AnalyseEtudiantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const etudiant = useEtudiant();
  const livrable = useSearchParams().get("livrable");
  return (
    <DetailAnalyse
      analyseId={id}
      // Un étudiant ne consulte que ses propres analyses.
      etudiantAutorise={(etudiantId) => etudiantId === etudiant.id}
      livrableActif={livrable}
      lienTexte={(depotId) => `/etudiant/textes/${depotId}`}
      retour={{ href: "/etudiant/suivi", libelle: "Retour à mon suivi" }}
    />
  );
}
