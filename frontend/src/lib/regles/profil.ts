/**
 * Règles de gestion d'un profil pédagogique : construction des livrables à partir des règles de
 * structure sélectionnées, validation, et verrouillage après le début des dépôts.
 */

import {
  LIVRABLE_DOCUMENT,
  type LivrableProfil,
  type ProfilPedagogique,
  type RegleBibliotheque,
  type RegleSelectionnee,
} from "@/types";

import { REGLES, regleParId } from "./bibliotheque";

/**
 * Livrables du profil : un par règle de structure sélectionnée, dans l'ordre de la bibliothèque
 * (qui suit l'ordre d'un mémoire). L'identifiant du livrable est celui de sa règle de structure :
 * il est stable, unique dans le profil, et relie directement un livrable à son critère.
 * Le caractère obligatoire déjà choisi par l'encadreur est conservé.
 */
export function construireLivrables(
  selection: RegleSelectionnee[],
  existants: LivrableProfil[] = []
): LivrableProfil[] {
  const ids = new Set(selection.map((s) => s.regleId));
  const precedents = new Map(existants.map((l) => [l.regleId, l]));
  return REGLES.filter((r) => r.categorie === "structure" && ids.has(r.id)).map((regle, ordre) => ({
    id: regle.id,
    regleId: regle.id,
    nom: regle.libelle,
    obligatoire:
      precedents.get(regle.id)?.obligatoire ?? regle.livrableObligatoireParDefaut ?? true,
    ordre,
  }));
}

/** Règles sélectionnées dans le profil, résolues dans la bibliothèque (ids inconnus ignorés). */
export function reglesDuProfil(
  profil: Pick<ProfilPedagogique, "regles">
): { regle: RegleBibliotheque; option: string | null }[] {
  return profil.regles.flatMap((s) => {
    const regle = regleParId(s.regleId);
    return regle ? [{ regle, option: s.option ?? null }] : [];
  });
}

/** Vrai si le profil contient au moins une règle qui porte sur l'ensemble du document. */
export function aDesReglesDocument(profil: Pick<ProfilPedagogique, "regles">): boolean {
  return reglesDuProfil(profil).some(
    ({ regle }) => regle.categorie !== "structure" && regle.portee === "document"
  );
}

/** Livrables suivis dans le Kanban (y compris la carte « Ensemble du document » si utile). */
export function livrablesSuivis(profil: ProfilPedagogique): LivrableProfil[] {
  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
  if (!aDesReglesDocument(profil)) return livrables;
  return [
    ...livrables,
    {
      id: LIVRABLE_DOCUMENT,
      regleId: LIVRABLE_DOCUMENT,
      nom: "Ensemble du document",
      obligatoire: true,
      ordre: livrables.length,
    },
  ];
}

export function nomLivrable(
  profil: ProfilPedagogique | null | undefined,
  livrableId: string
): string {
  if (livrableId === LIVRABLE_DOCUMENT) return "Ensemble du document";
  return (
    profil?.livrables.find((l) => l.id === livrableId)?.nom ??
    regleParId(livrableId)?.libelle ??
    livrableId
  );
}

/** Erreurs bloquantes avant enregistrement d'un profil (vide = profil valide). */
export function validerProfil(
  profil: Pick<ProfilPedagogique, "nom" | "filiere" | "regles">
): string[] {
  const erreurs: string[] = [];
  if (!profil.nom.trim()) erreurs.push("Donnez un nom au profil.");
  if (!profil.filiere.trim()) erreurs.push("Indiquez la filière.");
  const regles = reglesDuProfil(profil);
  if (!regles.some(({ regle }) => regle.categorie === "structure")) {
    erreurs.push("Sélectionnez au moins une règle de structure : elles définissent les livrables.");
  }
  for (const { regle, option } of regles) {
    if (regle.options && (!option || !regle.options.includes(option))) {
      erreurs.push(`Choisissez une option pour la règle « ${regle.libelle} ».`);
    }
  }
  return erreurs;
}
