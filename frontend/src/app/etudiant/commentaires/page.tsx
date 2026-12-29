"use client";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { SuiviCommentaires } from "@/components/suivi/suivi-commentaires";
import { useEtudiant } from "@/context/auth-context";
import { useSuiviEtudiant } from "@/hooks/use-donnees";

export default function CommentairesPage() {
  const etudiant = useEtudiant();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  return (
    <div>
      <PageHeader
        title="Commentaires"
        description="Les remarques de votre encadreur. Corrigez le passage puis déposez une nouvelle version, ou répondez pour expliquer votre choix."
      />
      <SuiviCommentaires
        suivi={data}
        encadrant={false}
        lienTexte={(id) => `/etudiant/textes/${id}`}
      />
    </div>
  );
}
