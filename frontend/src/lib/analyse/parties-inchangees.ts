/**
 * Parties d'un document complet dont le texte n'a pas changé depuis leur dernière évaluation :
 * leurs résultats sont repris, sans nouvelle lecture par l'IA. Fonctions pures.
 */

import { nettoyerTitrePartie } from "@/lib/regles/plan";
import type { ResultatRegle } from "@/types";

import { nettoyerTitre } from "./segmentation";

/** Dernière version évaluée d'un livrable. */
export interface VersionEvaluee {
  texte: string;
  resultats: ResultatRegle[];
  // Faux si le thème ou le titre du chapitre a changé depuis : le sujet est à juger de nouveau.
  memeSujet: boolean;
}

/**
 * Texte débarrassé de ce qui change quand on réunit des fichiers sans toucher au contenu : titre
 * de la partie, numéros de titres, espaces et lignes vides.
 */
export function texteComparable(texte: string): string {
  const lignes = texte
    .split("\n")
    .map((l) => (l.startsWith("## ") ? nettoyerTitrePartie(nettoyerTitre(l)) : l))
    .map((l) => l.replace(/\s+/g, " ").trim());
  const premiere = texte.split("\n").findIndex((l) => l.trim() !== "");
  const titreEnTete = premiere !== -1 && texte.split("\n")[premiere].startsWith("## ");
  return lignes
    .slice(titreEnTete ? premiere + 1 : 0)
    .filter(Boolean)
    .join("\n");
}

/** Résultats à reprendre pour ce texte ; vide si la partie est nouvelle ou modifiée. */
export function resultatsAReprendre(
  version: VersionEvaluee | undefined,
  texte: string
): ResultatRegle[] {
  if (!version) return [];
  const actuel = texteComparable(texte);
  return actuel !== "" && actuel === texteComparable(version.texte) ? version.resultats : [];
}

/** Résultats repris pour une règle, ou null si elle n'avait pas été entièrement évaluée. */
export function reprendre(resultats: ResultatRegle[], regleId: string): ResultatRegle[] | null {
  const liste = resultats.filter((r) => r.regleId === regleId);
  const incomplete = liste.some((r) => r.enAttenteIa || r.confirmation === "non_confirmee");
  return liste.length === 0 || incomplete ? null : liste.map((r) => ({ ...r, repris: true }));
}
