/** Page de garde préparée par l'étudiant pour son document de départ : texte, logos, décorations. */

import { apiFind, apiPatch, apiPost } from "@/lib/api";
import type { DecorGarde, PageGarde, PageGardeEtudiant } from "@/types";

export type SaisiePageGarde = PageGarde & DecorGarde;

/** Réglages seuls, sans l'identifiant ni les dates, toujours dans le même ordre. */
const reglages = (p: SaisiePageGarde): SaisiePageGarde => ({
  modele: p.modele,
  enTete: p.enTete,
  ministere: p.ministere,
  etablissement: p.etablissement,
  departement: p.departement,
  formateur: p.formateur,
  annee: p.annee,
  logoGauche: p.logoGauche,
  drapeau: p.drapeau,
  logoDroite: p.logoDroite,
  cadre: p.cadre,
  couleurCadre: p.couleurCadre,
  couleurFilets: p.couleurFilets,
});

export const memePageGarde = (a: SaisiePageGarde, b: SaisiePageGarde) =>
  JSON.stringify(reglages(a)) === JSON.stringify(reglages(b));

const trouver = async (etudiantId: string) =>
  (await apiFind<PageGardeEtudiant>("pages-de-garde", { id: etudiantId }))[0] ?? null;

/** Page de garde enregistrée ; null si l'étudiant n'en a pas encore préparé. */
export async function chargerPageGarde(etudiantId: string): Promise<SaisiePageGarde | null> {
  const page = await trouver(etudiantId);
  return page && reglages(page);
}

export async function enregistrerPageGarde(
  etudiantId: string,
  saisie: SaisiePageGarde
): Promise<void> {
  const donnees = { ...reglages(saisie), updatedAt: new Date().toISOString() };
  if (await trouver(etudiantId))
    await apiPatch<PageGardeEtudiant>("pages-de-garde", etudiantId, donnees);
  else await apiPost<PageGardeEtudiant>("pages-de-garde", { id: etudiantId, ...donnees });
}
