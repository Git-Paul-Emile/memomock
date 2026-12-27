/**
 * Pages standard fournies par défaut à chaque encadreur (MVP, partie 2.A, et MAJ : « la
 * bibliothèque des règles pédagogiques devient pages standard »).
 *
 * Elles sont copiées dans l'espace de l'encadreur à son inscription ; il peut ensuite les
 * modifier, les supprimer ou en créer d'autres. Le `modele` permet au moteur de reconnaître la
 * page dans le document et de lui appliquer ses contrôles propres.
 */

import { CATEGORIE_PAGE_PAR_DEFAUT, type ModelePage, type PageStandard } from "@/types";

export interface PageParDefaut {
  modele: ModelePage;
  titre: string;
  description: string;
  obligatoireParDefaut: boolean;
}

export const PAGES_PAR_DEFAUT: readonly PageParDefaut[] = [
  {
    modele: "STR-PAGE-GARDE",
    titre: "Page de garde",
    description:
      "Première page du document : titre du travail, nom de l'auteur, établissement, nom de l'encadreur et année académique.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-DEDICACES",
    titre: "Dédicaces et remerciements",
    description: "Pages de dédicace et de remerciements, placées avant le résumé.",
    obligatoireParDefaut: false,
  },
  {
    modele: "STR-RESUME",
    titre: "Résumé et abstract",
    description: "Résumé du travail en français, suivi de sa traduction en anglais (abstract).",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-MOTS-CLES",
    titre: "Mots-clés",
    description:
      "Entre 3 et 8 mots-clés (et leur traduction, keywords), séparés par des virgules ou des points-virgules.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-SOMMAIRE",
    titre: "Sommaire",
    description:
      "Plan résumé du document (titres principaux et pages), placé en début de document.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-TDM",
    titre: "Table des matières",
    description: "Plan détaillé de tous les titres et sous-titres avec leurs pages.",
    obligatoireParDefaut: false,
  },
  {
    modele: "STR-LISTES",
    titre: "Listes des figures, tableaux, sigles et abréviations",
    description:
      "Listes récapitulatives des illustrations et des sigles utilisés dans le document.",
    obligatoireParDefaut: false,
  },
  {
    modele: "STR-INTRO",
    titre: "Introduction générale",
    description:
      "Présente le contexte, la problématique, les hypothèses, les objectifs et le plan du travail.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-CONCLUSION",
    titre: "Conclusion générale",
    description: "Rappelle les résultats, répond à la problématique et ouvre des perspectives.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-BIBLIO",
    titre: "Bibliographie",
    description: "Liste des références citées dans le document, présentées selon une norme unique.",
    obligatoireParDefaut: true,
  },
  {
    modele: "STR-ANNEXES",
    titre: "Annexes",
    description: "Documents complémentaires placés en fin de travail.",
    obligatoireParDefaut: false,
  },
];

/**
 * Corps du texte, entre l'introduction et la conclusion. Ce n'est pas une page standard :
 * l'encadreur ne la choisit pas, elle est ajoutée à chaque profil (lib/regles/profil.ts).
 */
export const CORPS_DU_TEXTE: PageParDefaut = {
  modele: "STR-DEVELOPPEMENT",
  titre: "Développement (corps du texte)",
  description:
    "Partie centrale du document, située entre l'introduction générale et la conclusion générale (parties, chapitres, sections).",
  obligatoireParDefaut: true,
};

/** Toutes les parties que le moteur sait repérer dans un document. */
export const PARTIES_RECONNUES: readonly PageParDefaut[] = [...PAGES_PAR_DEFAUT, CORPS_DU_TEXTE];

export type CiblePage = Pick<PageStandard, "id" | "modele" | "titre">;

/** Endroits qu'une option peut viser : les pages de l'encadreur et le corps du texte. */
export function ciblesPossibles(pages: CiblePage[]): CiblePage[] {
  const { modele, titre } = CORPS_DU_TEXTE;
  return [...pages, { id: modele, modele, titre }];
}

const PAR_MODELE = new Map(PARTIES_RECONNUES.map((p) => [p.modele, p]));

/** Page de la bibliothèque, ou corps du texte, correspondant à un modèle. */
export function pageParDefaut(modele: string): PageParDefaut | undefined {
  return PAR_MODELE.get(modele as ModelePage);
}

/** Pages à créer pour un encadreur (toutes, ou seulement celles dont le modèle manque). */
export function pagesACreer(
  encadrantId: string,
  existantes: Pick<PageStandard, "modele" | "ordre">[] = []
): Omit<PageStandard, "id" | "createdAt" | "updatedAt">[] {
  const presents = new Set(existantes.map((p) => p.modele).filter(Boolean));
  const ordreMax = Math.max(-1, ...existantes.map((p) => p.ordre));
  return PAGES_PAR_DEFAUT.filter((p) => !presents.has(p.modele)).map((p, i) => ({
    encadrantId,
    categorie: CATEGORIE_PAGE_PAR_DEFAUT,
    titre: p.titre,
    description: p.description,
    modele: p.modele,
    obligatoireParDefaut: p.obligatoireParDefaut,
    // Les pages restaurées gardent l'ordre du document quand l'espace est vide.
    ordre: existantes.length === 0 ? PAGES_PAR_DEFAUT.indexOf(p) : ordreMax + 1 + i,
  }));
}

/** Catégories utilisées, la catégorie par défaut en premier (suggestions de saisie). */
export function categoriesDePages(pages: Pick<PageStandard, "categorie">[]): string[] {
  return [...new Set([CATEGORIE_PAGE_PAR_DEFAUT, ...pages.map((p) => p.categorie)])];
}

/** Pages groupées par catégorie, dans l'ordre de la première page de chaque catégorie. */
export function grouperParCategorie<T extends Pick<PageStandard, "categorie" | "ordre">>(
  pages: T[]
): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const p of [...pages].sort((a, b) => a.ordre - b.ordre)) {
    groupes.set(p.categorie, [...(groupes.get(p.categorie) ?? []), p]);
  }
  return [...groupes.entries()];
}
