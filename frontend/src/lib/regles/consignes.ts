/**
 * Paramètres effectifs d'une règle et consigne détaillée pour l'étudiant.
 */

import type { Niveau, OptionRegle } from "@/types";

import { VOLUME_PAGES } from "./bibliotheque";

/** Valeur par défaut d'un paramètre ; le volume dépend du niveau du profil. */
export function valeurParDefaut(regle: OptionRegle, cle: string, niveau: Niveau): string {
  if (regle.id === "PRE-VOLUME") return String(VOLUME_PAGES[niveau][cle as "min" | "max"]);
  return regle.parametres?.find((p) => p.cle === cle)?.defaut ?? "";
}

/** Valeurs retenues : celles choisies par l'encadreur, sinon les valeurs par défaut. */
export function parametresEffectifs(
  regle: OptionRegle,
  choisis: Record<string, string> | null | undefined,
  niveau: Niveau
): Record<string, string> {
  const valeurs: Record<string, string> = {};
  for (const p of regle.parametres ?? []) {
    const choisi = choisis?.[p.cle];
    valeurs[p.cle] =
      choisi !== undefined && p.choix.some((c) => c.valeur === choisi)
        ? choisi
        : valeurParDefaut(regle, p.cle, niveau);
  }
  return valeurs;
}

/** Libellé lisible d'une valeur de paramètre (« 1,5 ligne », « Justifié »...). */
export function libelleValeur(regle: OptionRegle, cle: string, valeur: string): string {
  return (
    regle.parametres?.find((p) => p.cle === cle)?.choix.find((c) => c.valeur === valeur)?.libelle ??
    valeur
  );
}

function completer(modele: string, regle: OptionRegle, valeurs: Record<string, string>): string {
  return modele.replace(/\{(\w+)\}/g, (_, cle: string) => {
    const valeur = valeurs[cle];
    if (valeur === undefined) return `{${cle}}`;
    // Les nombres s'écrivent à la française dans les phrases (1,5 et non 1.5).
    if (["police", "format", "norme", "min", "max", "seuil", "apres"].includes(cle)) {
      return cle === "format" ? valeur : valeur.replace(".", ",");
    }
    if (["taille", "haut", "bas", "gauche", "droite", "reliure", "retrait"].includes(cle))
      return valeur.replace(".", ",");
    return libelleValeur(regle, cle, valeur).toLowerCase();
  });
}

/** Consigne détaillée, avec les valeurs choisies par l'encadreur. */
export function consigneRegle(
  regle: OptionRegle,
  choisis: Record<string, string> | null | undefined,
  niveau: Niveau
): string {
  return completer(regle.consigne, regle, parametresEffectifs(regle, choisis, niveau));
}

/** Critère contrôlé, avec les valeurs choisies (transmis à l'IA et affiché). */
export function critereRegle(
  regle: OptionRegle,
  choisis: Record<string, string> | null | undefined,
  niveau: Niveau
): string {
  return completer(regle.critere, regle, parametresEffectifs(regle, choisis, niveau));
}
