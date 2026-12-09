/**
 * Contrôle d'accès métier (MVP, partie 3 : rôles, accès, affectations).
 *
 * Important : dans cette version de démonstration, l'API simulée tourne dans le navigateur et ne
 * peut pas protéger les données. Ces fonctions décident de ce que l'interface affiche ; en
 * production, exactement les mêmes règles devraient être appliquées par l'API sur chaque requête
 * (un étudiant ne lit que ses propres dépôts, un encadreur que ses affectations).
 */

import type { Affectation, Classe, Encadrant, Etudiant } from "@/types";

export interface Perimetre {
  // Classes vues en entier.
  classeIds: Set<string>;
  // Groupes vus individuellement (affectation limitée à un groupe).
  groupeIds: Set<string>;
}

/**
 * Périmètre d'un encadreur : l'encadreur principal voit toutes les classes qu'il a créées ; un
 * encadreur supplémentaire voit les classes ou groupes auxquels il est affecté.
 */
export function perimetreEncadrant(
  encadrant: Pick<Encadrant, "id" | "principal">,
  classes: Pick<Classe, "id" | "encadrantPrincipalId">[],
  affectations: Pick<Affectation, "encadrantId" | "classeId" | "groupeId">[]
): Perimetre {
  const classeIds = new Set<string>();
  const groupeIds = new Set<string>();
  if (encadrant.principal) {
    for (const c of classes) if (c.encadrantPrincipalId === encadrant.id) classeIds.add(c.id);
  }
  for (const a of affectations) {
    if (a.encadrantId !== encadrant.id) continue;
    if (a.groupeId) groupeIds.add(a.groupeId);
    else classeIds.add(a.classeId);
  }
  return { classeIds, groupeIds };
}

export function etudiantDansPerimetre(
  etudiant: Pick<Etudiant, "classeId" | "groupeId">,
  perimetre: Perimetre
): boolean {
  if (perimetre.classeIds.has(etudiant.classeId)) return true;
  return etudiant.groupeId !== null && perimetre.groupeIds.has(etudiant.groupeId);
}
