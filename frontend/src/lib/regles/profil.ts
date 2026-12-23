/**
 * Règles de gestion d'un profil pédagogique : livrables issus des pages standard sélectionnées,
 * règles appliquées et leurs options paramétrées, validation.
 */

import {
  LIVRABLE_DOCUMENT,
  type LivrableProfil,
  type OptionSelectionnee,
  type PageStandard,
  type ProfilPedagogique,
  type OptionRegle,
  type RegleProfil,
} from "@/types";

import { libelleRegleStandard, optionParId } from "./bibliotheque";
import { versOptionRegle } from "./catalogue";
import { parametresEffectifs } from "./consignes";

/** Identifiant du livrable d'une page : son modèle pour une page de la bibliothèque. */
export function idLivrable(page: Pick<PageStandard, "id" | "modele">): string {
  return page.modele ?? page.id;
}

/**
 * Livrables du profil à partir des pages sélectionnées, dans l'ordre des pages. Les
 * informations de chaque page sont recopiées ; le caractère obligatoire déjà choisi dans le
 * profil est conservé.
 */
export function construireLivrables(
  pages: PageStandard[],
  existants: LivrableProfil[] = []
): LivrableProfil[] {
  const precedents = new Map(existants.map((l) => [l.pageId, l]));
  const vus = new Set<string>();
  return [...pages]
    .sort((a, b) => a.ordre - b.ordre)
    .filter((p) => {
      // Deux pages du même modèle ne peuvent pas coexister dans un profil.
      const id = idLivrable(p);
      if (vus.has(id)) return false;
      vus.add(id);
      return true;
    })
    .map((page, ordre) => ({
      id: idLivrable(page),
      pageId: page.id,
      modele: page.modele,
      nom: page.titre,
      description: page.description,
      categorie: page.categorie,
      obligatoire: precedents.get(page.id)?.obligatoire ?? page.obligatoireParDefaut,
      ordre,
    }));
}

/** Nom d'une règle du profil : standard, ou recopié à l'enregistrement pour une règle créée. */
export function libelleRegle(regle: Pick<RegleProfil, "regleId" | "libelle">): string {
  return regle.libelle ?? libelleRegleStandard(regle.regleId) ?? "Règle personnelle";
}

/**
 * Option telle qu'elle a été enregistrée dans le profil : textes recopiés s'ils existent, sinon
 * ceux de la bibliothèque. Null si l'option n'est plus connue.
 */
export function optionEnregistree(s: OptionSelectionnee, regleId: string): OptionRegle | null {
  const standard = optionParId(s.optionId);
  if (standard) return standard.regle === regleId ? { ...standard, ...(s.textes ?? {}) } : null;
  if (!s.personnelle || !s.textes) return null;
  return versOptionRegle(s.optionId, regleId, s.textes, s.personnelle.portee, s.personnelle.cible);
}

/**
 * Options actives du profil (toutes règles confondues), résolues dans la bibliothèque, avec
 * leurs paramètres effectifs. C'est sur ces options que travaille le moteur d'analyse.
 */
export function reglesDuProfil(
  profil: Pick<ProfilPedagogique, "regles" | "niveau">
): { regle: OptionRegle; nomRegle: string; parametres: Record<string, string> }[] {
  return profil.regles.flatMap((r) =>
    r.options.flatMap((s) => {
      const option = optionEnregistree(s, r.regleId);
      return option
        ? [
            {
              regle: option,
              nomRegle: libelleRegle(r),
              parametres: parametresEffectifs(option, s.parametres, profil.niveau),
            },
          ]
        : [];
    })
  );
}

/** Vrai si le profil contient au moins une règle qui porte sur l'ensemble du document. */
export function aDesReglesDocument(profil: Pick<ProfilPedagogique, "regles" | "niveau">): boolean {
  return reglesDuProfil(profil).some(({ regle }) => regle.portee === "document");
}

/** Livrables suivis dans le Kanban (y compris la carte « Ensemble du document » si utile). */
export function livrablesSuivis(profil: ProfilPedagogique): LivrableProfil[] {
  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
  if (!aDesReglesDocument(profil)) return livrables;
  return [
    ...livrables,
    {
      id: LIVRABLE_DOCUMENT,
      pageId: LIVRABLE_DOCUMENT,
      modele: null,
      nom: "Ensemble du document",
      description:
        "Règles qui portent sur tout le document : mise en page, volume, cohérence globale.",
      categorie: "",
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
  return profil?.livrables.find((l) => l.id === livrableId)?.nom ?? livrableId;
}

/** Erreurs bloquantes avant enregistrement d'un profil (vide = profil valide). */
export function validerProfil(
  profil: Pick<ProfilPedagogique, "nom" | "filiere" | "regles" | "livrables">
): string[] {
  const erreurs: string[] = [];
  if (!profil.nom.trim()) erreurs.push("Donnez un nom au profil.");
  if (!profil.filiere.trim()) erreurs.push("Indiquez la filière.");
  if (profil.livrables.length === 0) {
    erreurs.push("Sélectionnez au moins une page standard : elles définissent les livrables.");
  }
  for (const r of profil.regles) {
    if (r.options.length === 0) {
      erreurs.push(
        `Règle « ${libelleRegle(r)} » : activez au moins une option, ou désactivez la règle.`
      );
    }
    for (const s of r.options) {
      const option = optionParId(s.optionId);
      for (const p of option?.parametres ?? []) {
        const v = s.parametres?.[p.cle];
        if (v !== undefined && v !== "" && !p.choix.some((c) => c.valeur === v)) {
          erreurs.push(`Valeur non valide pour « ${p.libelle} » (${option!.libelle}).`);
        }
      }
      if (s.optionId === "PRE-VOLUME" && s.parametres?.min && s.parametres?.max) {
        if (Number(s.parametres.min) > Number(s.parametres.max)) {
          erreurs.push("Volume du document : le minimum dépasse le maximum.");
        }
      }
    }
  }
  return erreurs;
}
