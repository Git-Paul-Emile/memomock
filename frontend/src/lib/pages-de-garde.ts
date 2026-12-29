/** Page de garde fixée par l'encadreur pour une classe : modifiable à tout moment. */

import { apiDelete, apiFind, apiPatch, apiPost } from "@/lib/api";
import type { PageGarde, PageGardeClasse } from "@/types";

export type SaisiePageGarde = Omit<PageGardeClasse, "id" | "updatedAt">;

export const chargerPageGarde = async (classeId: string): Promise<PageGardeClasse | null> =>
  (await apiFind<PageGardeClasse>("pages-de-garde", { id: classeId }))[0] ?? null;

export async function enregistrerPageGardeClasse(classeId: string, saisie: SaisiePageGarde) {
  const donnees = { ...saisie, updatedAt: new Date().toISOString() };
  if (await chargerPageGarde(classeId))
    await apiPatch<PageGardeClasse>("pages-de-garde", classeId, donnees);
  else await apiPost<PageGardeClasse>("pages-de-garde", { id: classeId, ...donnees });
}

/** Les étudiants choisissent de nouveau leur page de garde. */
export async function supprimerPageGarde(classeId: string): Promise<void> {
  if (await chargerPageGarde(classeId)) await apiDelete("pages-de-garde", classeId);
}

/** Page de garde de l'étudiant : ce que l'encadreur a fixé remplace ce qu'il avait saisi. */
export function pageGardeEffective(garde: PageGarde, classe: PageGardeClasse | null): PageGarde {
  if (!classe) return garde;
  const { modele, enTete, ministere, etablissement, departement } = classe;
  return { ...garde, modele, enTete, ministere, etablissement, departement };
}
