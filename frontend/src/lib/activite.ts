import * as React from "react";

/**
 * Suivi global des opérations en cours (appels API, appels IA, lecture de fichiers).
 *
 * Tous les appels réseau passent par `lib/api.ts` et `lib/ia/client.ts`, qui enregistrent ici
 * chaque opération : `BarreActivite` (montée une fois dans `Providers`) affiche alors une barre
 * de progression en haut de l'écran, et une pastille libellée pour les traitements longs
 * (analyse IA, lecture d'un fichier). Aucun écran n'a donc à gérer lui-même ce retour visuel.
 */
export interface Operation {
  id: number;
  /** Libellé affiché à l'utilisateur ; absent pour les simples échanges de données. */
  libelle?: string;
}

const AUCUNE: Operation[] = [];
let operations: Operation[] = AUCUNE;
let prochainId = 1;
const abonnes = new Set<() => void>();

function publier(suivantes: Operation[]) {
  operations = suivantes.length === 0 ? AUCUNE : suivantes;
  abonnes.forEach((abonne) => abonne());
}

/** Enregistre `promesse` comme opération en cours jusqu'à sa résolution (succès ou échec). */
export function suivreOperation<T>(promesse: Promise<T>, libelle?: string): Promise<T> {
  if (typeof window === "undefined") return promesse;
  const id = prochainId++;
  publier([...operations, { id, libelle }]);
  const terminer = () => publier(operations.filter((o) => o.id !== id));
  promesse.then(terminer, terminer);
  return promesse;
}

function sAbonner(abonne: () => void) {
  abonnes.add(abonne);
  return () => {
    abonnes.delete(abonne);
  };
}

export function useOperationsEnCours(): Operation[] {
  return React.useSyncExternalStore(
    sAbonner,
    () => operations,
    () => AUCUNE
  );
}
