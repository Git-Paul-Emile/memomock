"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import type { SuiviEtudiant } from "@/hooks/use-donnees";

/**
 * Première connexion : conduit l'étudiant à la saisie de son thème et de son plan. Vrai pendant la
 * redirection : l'écran appelant n'a alors rien à afficher.
 */
export function usePreparationMemoire(suivi: SuiviEtudiant | undefined): boolean {
  const router = useRouter();
  const aPreparer = Boolean(suivi?.profilClasse && !suivi.memoire && suivi.depots.length === 0);
  React.useEffect(() => {
    if (aPreparer) router.replace("/etudiant/memoire/plan");
  }, [aPreparer, router]);
  return aPreparer;
}
