"use client";

import * as React from "react";

/** Demande confirmation avant de fermer l'onglet tant que `actif` (analyse en cours). */
export function useAvertissementFermeture(actif: boolean) {
  React.useEffect(() => {
    if (!actif) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [actif]);
}
