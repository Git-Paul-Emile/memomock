/** Page de garde fixée par l'encadreur pour une classe : modifiable à tout moment. */

import { apiDelete, apiFind, apiFindParLots, apiPatch, apiPost } from "@/lib/api";
import type { PageGarde, PageGardeClasse } from "@/types";

export type SaisiePageGarde = Omit<PageGardeClasse, "id" | "active" | "updatedAt">;

/** Réglages de la classe, même si l'encadreur laisse pour l'instant les étudiants choisir. */
export const chargerReglage = async (classeId: string): Promise<PageGardeClasse | null> =>
  (await apiFind<PageGardeClasse>("pages-de-garde", { id: classeId }))[0] ?? null;

/** Réglages de plusieurs classes, pour en reprendre un. */
export const chargerReglages = (classeIds: string[]) =>
  apiFindParLots<PageGardeClasse>("pages-de-garde", "id", classeIds);

/** Page de garde imposée aux étudiants ; null s'ils choisissent la leur. */
export async function chargerPageGarde(classeId: string): Promise<PageGardeClasse | null> {
  const reglage = await chargerReglage(classeId);
  return reglage?.active ? reglage : null;
}

/** Ce qui se recopie d'une classe à l'autre : les réglages, sans l'identifiant ni les dates. */
export const reprendreReglage = (r: SaisiePageGarde): SaisiePageGarde => ({
  modele: r.modele,
  enTete: r.enTete,
  ministere: r.ministere,
  etablissement: r.etablissement,
  departement: r.departement,
  logoGauche: r.logoGauche,
  drapeau: r.drapeau,
  logoDroite: r.logoDroite,
  cadre: r.cadre,
  couleurCadre: r.couleurCadre,
  couleurFilets: r.couleurFilets,
});

/** Vrai si rien n'a changé, quel que soit l'ordre des champs. */
export const memeReglage = (a: SaisiePageGarde, b: SaisiePageGarde) =>
  JSON.stringify(reprendreReglage(a)) === JSON.stringify(reprendreReglage(b));

/** Enregistre les réglages et les applique à la classe. */
export async function enregistrerPageGardeClasse(classeId: string, saisie: SaisiePageGarde) {
  const donnees = { ...saisie, active: true, updatedAt: new Date().toISOString() };
  if (await chargerReglage(classeId))
    await apiPatch<PageGardeClasse>("pages-de-garde", classeId, donnees);
  else await apiPost<PageGardeClasse>("pages-de-garde", { id: classeId, ...donnees });
}

/** Les étudiants choisissent leur page de garde ; les réglages de l'encadreur sont gardés. */
export const laisserChoisir = (classeId: string) =>
  apiPatch<PageGardeClasse>("pages-de-garde", classeId, {
    active: false,
    updatedAt: new Date().toISOString(),
  });

export async function supprimerPageGarde(classeId: string): Promise<void> {
  if (await chargerReglage(classeId)) await apiDelete("pages-de-garde", classeId);
}

/** Page de garde de l'étudiant : ce que l'encadreur a fixé remplace ce qu'il avait saisi. */
export function pageGardeEffective(garde: PageGarde, classe: PageGardeClasse | null): PageGarde {
  if (!classe) return garde;
  const { modele, enTete, ministere, etablissement, departement } = classe;
  return { ...garde, modele, enTete, ministere, etablissement, departement };
}
