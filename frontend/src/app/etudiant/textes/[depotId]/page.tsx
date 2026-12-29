"use client";

import { use } from "react";
import { useSearchParams } from "next/navigation";

import { LectureDepot } from "@/components/suivi/lecture-depot";
import { useEtudiant } from "@/context/auth-context";

export default function TexteEtudiantPage({ params }: { params: Promise<{ depotId: string }> }) {
  const { depotId } = use(params);
  const etudiant = useEtudiant();
  const livrable = useSearchParams().get("livrable");
  return (
    <LectureDepot
      depotId={depotId}
      // Un étudiant ne lit que ses propres documents.
      etudiantAutorise={(etudiantId) => etudiantId === etudiant.id}
      livrableInitial={livrable}
      retour={{ href: "/etudiant/memoire", libelle: "Retour à mon mémoire" }}
    />
  );
}
