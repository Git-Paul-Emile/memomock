/**
 * Repérage des analyses interrompues.
 *
 * L'analyse s'exécute dans le navigateur de l'étudiant : s'il ferme l'onglet, personne ne termine
 * le travail et le dépôt resterait « en cours » pour toujours, ce qui bloquerait tout nouveau
 * dépôt. Une analyse active signale donc régulièrement sa présence ; sans signe de vie pendant
 * `DELAI_INTERRUPTION_MS`, elle est considérée comme interrompue et peut être relancée.
 */

import type { Depot } from "@/types";

export const SIGNE_DE_VIE_MS = 30_000;
// Large marge : un navigateur peut espacer d'une minute les minuteries d'un onglet en arrière-plan.
export const DELAI_INTERRUPTION_MS = 3 * 60_000;

export function avecStatutReel(depot: Depot, maintenant = Date.now()): Depot {
  if (depot.statutAnalyse !== "en_cours") return depot;
  const dernierSigne = Date.parse(depot.analyseActiveLe ?? depot.createdAt);
  return maintenant - dernierSigne > DELAI_INTERRUPTION_MS
    ? { ...depot, statutAnalyse: "interrompue" }
    : depot;
}
