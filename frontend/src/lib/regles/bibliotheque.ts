/**
 * Bibliothèque des règles pédagogiques standard (MVP, partie 2).
 *
 * Données de référence de la plateforme, en lecture seule : l'encadreur sélectionne des règles
 * mais n'en crée pas (MVP). Elles vivent dans le code (et non dans data.json) pour être typées,
 * versionnées avec le moteur qui les applique, et non modifiables depuis l'interface.
 *
 * Valeurs retenues pour les règles de mise en page (usages académiques francophones courants) :
 * A4, Times New Roman ou Arial 12 pt, interligne 1,5, texte justifié, marges 2,5 cm et reliure
 * 1 cm, retrait de première ligne 1,25 cm. Elles sont affichées dans la description de chaque
 * règle pour que l'encadreur sache exactement ce qui sera contrôlé.
 */

import type { CategorieRegle, Niveau, RegleBibliotheque } from "@/types";

export const NORMES_BIBLIOGRAPHIQUES = ["APA 7", "ISO 690", "Vancouver", "IEEE"] as const;

/** Volume attendu (pages) selon le niveau - règle PRE-VOLUME. */
export const VOLUME_PAGES: Record<Niveau, { min: number; max: number }> = {
  licence: { min: 40, max: 70 },
  master: { min: 60, max: 120 },
  doctorat: { min: 150, max: 400 },
};

export const REGLES: readonly RegleBibliotheque[] = [
  // --- A. Structure du document : chaque règle sélectionnée devient un livrable ------------
  {
    id: "STR-PAGE-GARDE",
    categorie: "structure",
    libelle: "Page de garde",
    description: "Le document s'ouvre sur une page de garde identifiant le travail.",
    critere:
      "Présence d'une page de garde mentionnant le titre, l'auteur, l'établissement, l'encadreur et l'année académique.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-DEDICACES",
    categorie: "structure",
    libelle: "Dédicaces et remerciements",
    description: "Pages de dédicaces et de remerciements placées avant le résumé.",
    critere: "Présence d'une section « Dédicace(s) » et/ou « Remerciements ».",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: false,
  },
  {
    id: "STR-RESUME",
    categorie: "structure",
    libelle: "Résumé et abstract",
    description: "Résumé en français suivi de sa traduction en anglais (abstract).",
    critere: "Présence d'un résumé en français et d'un abstract en anglais.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-MOTS-CLES",
    categorie: "structure",
    libelle: "Mots-clés",
    description: "Liste de mots-clés (et keywords) accompagnant le résumé.",
    critere: "Entre 3 et 8 mots-clés, séparés par des virgules ou des points-virgules.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-SOMMAIRE",
    categorie: "structure",
    libelle: "Sommaire et table des matières",
    description: "Sommaire en début de document et/ou table des matières détaillée.",
    critere: "Présence d'une section « Sommaire » ou « Table des matières ».",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-LISTES",
    categorie: "structure",
    libelle: "Listes des figures, tableaux, sigles et abréviations",
    description: "Listes récapitulatives des illustrations et des sigles utilisés.",
    critere: "Présence d'une liste des figures, des tableaux ou des sigles et abréviations.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: false,
  },
  {
    id: "STR-INTRO",
    categorie: "structure",
    libelle: "Introduction générale",
    description: "Introduction générale présentant le contexte, la problématique et le plan.",
    critere: "Présence d'une section « Introduction générale » ou « Introduction ».",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-DEVELOPPEMENT",
    categorie: "structure",
    libelle: "Développement en parties et chapitres",
    description: "Corps du travail organisé en parties et/ou chapitres.",
    critere: "Au moins deux chapitres ou parties identifiés par un titre.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-CONCLUSION",
    categorie: "structure",
    libelle: "Conclusion générale",
    description: "Conclusion générale reprenant les résultats et ouvrant des perspectives.",
    critere: "Présence d'une section « Conclusion générale » ou « Conclusion ».",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-BIBLIO",
    categorie: "structure",
    libelle: "Bibliographie",
    description: "Liste des références citées dans le document.",
    critere: "Présence d'une section « Bibliographie » ou « Références » comportant des entrées.",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: true,
  },
  {
    id: "STR-ANNEXES",
    categorie: "structure",
    libelle: "Annexes",
    description: "Documents complémentaires placés en fin de travail.",
    critere: "Présence d'une section « Annexe(s) ».",
    portee: "partie",
    verification: "automatique",
    livrableObligatoireParDefaut: false,
  },

  // --- B. Présentation et mise en page ----------------------------------------------------
  {
    id: "PRE-FORMAT",
    categorie: "presentation",
    libelle: "Format de page (A4)",
    description: "Pages au format A4 (21 × 29,7 cm).",
    critere: "Dimensions de page de 210 × 297 mm (tolérance 3 mm).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-POLICE",
    categorie: "presentation",
    libelle: "Police et taille des caractères",
    description: "Corps du texte en Times New Roman ou Arial, taille 12 pt.",
    critere: "Police dominante Times New Roman ou Arial ; taille dominante 12 pt.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-INTERLIGNE",
    categorie: "presentation",
    libelle: "Interligne",
    description: "Interligne de 1,5 pour le corps du texte.",
    critere: "Interligne dominant de 1,5 (tolérance 0,1).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-ALIGNEMENT",
    categorie: "presentation",
    libelle: "Alignement du texte",
    description: "Texte justifié.",
    critere: "Au moins 80 % des paragraphes du corps du texte sont justifiés.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-MARGES",
    categorie: "presentation",
    libelle: "Marges et marge de reliure",
    description: "Marges de 2,5 cm et marge de reliure de 1 cm (à gauche).",
    critere:
      "Marges haute, basse et droite de 2,5 cm ; marge gauche de 2,5 cm plus 1 cm de reliure (tolérance 0,3 cm).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-ESPACEMENT",
    categorie: "presentation",
    libelle: "Espacement des paragraphes",
    description: "Espacement après paragraphe régulier, compris entre 0 et 12 pt.",
    critere: "Espacement après paragraphe dominant entre 0 et 12 pt.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-RETRAIT",
    categorie: "presentation",
    libelle: "Retrait de première ligne",
    description: "Retrait de première ligne (environ 1,25 cm) pour les paragraphes du corps.",
    critere: "Au moins 60 % des paragraphes du corps ont un retrait de première ligne.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-PAGINATION",
    categorie: "presentation",
    libelle: "Pagination",
    description: "Pages numérotées.",
    critere: "Présence d'une numérotation automatique des pages (champ PAGE en pied ou en-tête).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-TITRES",
    categorie: "presentation",
    libelle: "Hiérarchie et numérotation des titres",
    description: "Titres hiérarchisés (styles de titre) et numérotés de façon cohérente.",
    critere:
      "Les titres utilisent des styles de titre et les chapitres ou sections sont numérotés (1., 1.1, I., Chapitre 1...).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-CITATIONS-LONGUES",
    categorie: "presentation",
    libelle: "Présentation des citations longues",
    description:
      "Une citation de plus de 40 mots est présentée en retrait, sans guillemets, en interligne simple.",
    critere: "Les citations longues sont isolées du texte et présentées en bloc.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "PRE-FIGURES",
    categorie: "presentation",
    libelle: "Numérotation et présentation des tableaux et figures",
    description: "Tableaux et figures numérotés en continu et titrés (« Figure 1 : ... »).",
    critere:
      "Numérotation continue, sans doublon ni saut, des légendes « Figure n » et « Tableau n ».",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "PRE-VOLUME",
    categorie: "presentation",
    libelle: "Volume minimal et maximal du document",
    description:
      "Nombre de pages attendu selon le niveau : Licence 40 à 70, Master 60 à 120, Doctorat 150 à 400.",
    critere: "Nombre de pages compris dans la fourchette du niveau du profil.",
    portee: "document",
    verification: "automatique",
  },

  // --- C. Rigueur scientifique et méthodologie ---------------------------------------------
  {
    id: "RIG-PROBLEMATIQUE",
    categorie: "rigueur",
    libelle: "Clarté et pertinence de la problématique",
    description: "La problématique est formulée explicitement et découle du contexte.",
    critere: "Une problématique claire est énoncée dans l'introduction.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-QUESTIONS",
    categorie: "rigueur",
    libelle: "Cohérence des questions de recherche",
    description: "Les questions de recherche découlent de la problématique.",
    critere: "Des questions de recherche sont posées et sont cohérentes avec la problématique.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-HYPOTHESES",
    categorie: "rigueur",
    libelle: "Présence et pertinence des hypothèses",
    description: "Des hypothèses répondent aux questions de recherche.",
    critere: "Des hypothèses sont formulées et répondent aux questions de recherche.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-OBJECTIFS",
    categorie: "rigueur",
    libelle: "Cohérence des objectifs",
    description: "Les objectifs (général et spécifiques) sont annoncés et cohérents.",
    critere: "Des objectifs sont annoncés et sont cohérents avec la problématique.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-PLAN",
    categorie: "rigueur",
    libelle: "Logique du plan",
    description: "Le plan annoncé est suivi et l'enchaînement des parties est logique.",
    critere:
      "Le plan annoncé en introduction correspond au développement et progresse logiquement.",
    portee: "document",
    verification: "ia",
  },
  {
    id: "RIG-EQUILIBRE",
    categorie: "rigueur",
    libelle: "Équilibre des chapitres",
    description: "Les chapitres ont des volumes comparables.",
    critere: "Le plus long chapitre ne dépasse pas trois fois le plus court.",
    portee: "partie",
    verification: "automatique",
    cible: "STR-DEVELOPPEMENT",
  },
  {
    id: "RIG-COHERENCE",
    categorie: "rigueur",
    libelle: "Cohérence globale du travail",
    description: "Problématique, objectifs, résultats et conclusion se répondent.",
    critere: "La conclusion répond à la problématique et aux objectifs posés en introduction.",
    portee: "document",
    verification: "ia",
  },

  // --- D. Langue et style rédactionnel -----------------------------------------------------
  {
    id: "LAN-NOUS",
    categorie: "langue",
    libelle: "Usage du « nous » de modestie",
    description:
      "L'auteur s'exprime avec le « nous » de modestie, pas à la première personne du singulier.",
    critere: "Absence de « je », « j' », « mon », « ma », « mes » hors dédicaces et remerciements.",
    portee: "partie",
    verification: "automatique",
  },
  {
    id: "LAN-IMPERSONNEL",
    categorie: "langue",
    libelle: "Utilisation de tournures impersonnelles",
    description:
      "Les tournures impersonnelles sont privilégiées pour présenter faits et résultats.",
    critere: "Les constats et résultats sont formulés de manière impersonnelle.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-TON",
    categorie: "langue",
    libelle: "Ton objectif et neutre",
    description: "Absence de jugements de valeur, d'exagérations et de familiarités.",
    critere: "Pas de termes subjectifs ou familiers, pas d'exclamations.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-ORTHOGRAPHE",
    categorie: "langue",
    libelle: "Orthographe",
    description: "Le texte ne comporte pas de fautes d'orthographe.",
    critere: "Absence de fautes d'orthographe d'usage et d'accord.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-GRAMMAIRE",
    categorie: "langue",
    libelle: "Grammaire",
    description: "Accords et constructions grammaticales corrects.",
    critere: "Absence d'erreurs grammaticales.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-SYNTAXE",
    categorie: "langue",
    libelle: "Syntaxe",
    description: "Phrases complètes, correctement construites et lisibles.",
    critere: "Absence de phrases incomplètes, mal construites ou excessivement longues.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-TEMPS",
    categorie: "langue",
    libelle: "Cohérence des temps verbaux",
    description: "Les temps verbaux restent cohérents au sein d'une même partie.",
    critere: "Pas d'alternance injustifiée de temps verbaux.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-SIGLES",
    categorie: "langue",
    libelle: "Définition des sigles et abréviations",
    description:
      "Chaque sigle est développé à sa première occurrence ou figure dans la liste des sigles.",
    critere: "Tout sigle est défini (développé entre parenthèses ou dans la liste des sigles).",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "LAN-TYPO",
    categorie: "langue",
    libelle: "Typographie française",
    description: "Espaces avant « : ; ! ? », guillemets français, pas de doubles espaces.",
    critere: "Espace (insécable de préférence) avant les signes doubles ; pas d'espace double.",
    portee: "partie",
    verification: "automatique",
  },

  // --- E. Citations, références et intégrité académique -----------------------------------
  {
    id: "CIT-REFERENCEMENT",
    categorie: "citations",
    libelle: "Référencement des idées et données empruntées",
    description: "Toute idée, donnée ou statistique empruntée est accompagnée de sa source.",
    critere: "Les données chiffrées et idées empruntées sont référencées.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "CIT-DIRECTES",
    categorie: "citations",
    libelle: "Présentation des citations directes",
    description: "Une citation directe est placée entre guillemets et suivie de sa référence.",
    critere: "Chaque passage entre guillemets de plus de cinq mots est suivi d'une référence.",
    portee: "partie",
    verification: "automatique",
  },
  {
    id: "CIT-PARAPHRASES",
    categorie: "citations",
    libelle: "Référencement des paraphrases",
    description: "Une idée reformulée reste attribuée à son auteur.",
    critere: "Les reformulations d'auteurs sont accompagnées d'une référence.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "CIT-CORRESPONDANCE",
    categorie: "citations",
    libelle: "Correspondance entre citations et bibliographie",
    description: "Chaque auteur cité dans le texte figure dans la bibliographie.",
    critere: "Les références du texte (Auteur, année) ou [n] se retrouvent dans la bibliographie.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "CIT-NORME",
    categorie: "citations",
    libelle: "Choix d'une norme bibliographique",
    description: "La bibliographie suit une norme unique choisie par l'encadreur.",
    critere: "Au moins 70 % des entrées de la bibliographie respectent la norme choisie.",
    portee: "partie",
    verification: "automatique",
    cible: "STR-BIBLIO",
    options: [...NORMES_BIBLIOGRAPHIQUES],
  },
  {
    id: "CIT-INFOS-BIBLIO",
    categorie: "citations",
    libelle: "Vérification des informations bibliographiques",
    description: "Chaque entrée comporte au minimum un auteur, un titre et une année.",
    critere: "Chaque entrée de la bibliographie comporte une année de publication.",
    portee: "partie",
    verification: "automatique",
    cible: "STR-BIBLIO",
  },
  {
    id: "CIT-SOURCES-FIGURES",
    categorie: "citations",
    libelle: "Sources des tableaux, figures et images",
    description: "Chaque tableau, figure ou image indique sa source.",
    critere: "Chaque légende « Figure n » ou « Tableau n » est suivie d'une mention « Source : ».",
    portee: "document",
    verification: "automatique",
  },
];

const PAR_ID = new Map(REGLES.map((r) => [r.id, r]));

export function regleParId(id: string): RegleBibliotheque | undefined {
  return PAR_ID.get(id);
}

export const ORDRE_CATEGORIES: CategorieRegle[] = [
  "structure",
  "presentation",
  "rigueur",
  "langue",
  "citations",
];

export function reglesParCategorie(): Record<CategorieRegle, RegleBibliotheque[]> {
  const groupes = Object.fromEntries(ORDRE_CATEGORIES.map((c) => [c, [] as RegleBibliotheque[]]));
  for (const regle of REGLES) groupes[regle.categorie].push(regle);
  return groupes as Record<CategorieRegle, RegleBibliotheque[]>;
}
