import { CORPS_DU_TEXTE, PAGES_PAR_DEFAUT } from "@/lib/pages/bibliotheque";
import { optionParId } from "@/lib/regles/bibliotheque";
import { avecCorpsDuTexte, construireLivrables } from "@/lib/regles/profil";
import {
  CATEGORIE_PAGE_PAR_DEFAUT,
  type PageStandard,
  type ProfilPedagogique,
  type RegleProfil,
} from "@/types";

/** Texte d'un mémoire fictif, au format produit par l'extraction .docx (titres en « ## »). */
export const MEMOIRE = [
  "Université Cheikh Anta Diop de Dakar",
  "Mémoire de Master en Informatique",
  "Plateforme de suivi des mémoires",
  "Présenté par Awa Ba, sous la direction de Mme Sow",
  "Année académique 2026-2027",
  "## Dédicace",
  "À ma famille.",
  "## Résumé",
  "Ce travail propose une plateforme de suivi des travaux académiques.",
  "Mots-clés : suivi, mémoire, analyse, intelligence artificielle",
  "## Abstract",
  "This work proposes a platform for academic follow-up.",
  "## Sommaire",
  "Introduction générale\t1",
  "Chapitre 1 : État de l'art\t3",
  "Conclusion générale\t30",
  "## Liste des sigles et abréviations",
  "IA : Intelligence artificielle",
  "## Introduction générale",
  "Le suivi des mémoires reste difficile. Notre problématique est la suivante : comment assister l'encadreur ? Nous formulons l'hypothèse qu'un outil automatisé aide. L'objectif est de concevoir cet outil.",
  "## Chapitre 1 : État de l'art",
  "Selon Diallo (2019), les outils existants sont limités. Les systèmes d'IA progressent.",
  "Figure 1 : Architecture générale",
  "Source : auteur",
  "## Conclusion",
  "Ce chapitre a présenté l'existant.",
  "## Chapitre 2 : Conception",
  "Je propose une architecture en couches pour le LMS de l'université. Nous la décrivons ici en détail avec ses composants principaux et leurs interactions.",
  "Figure 3 : Modèle de données",
  "## Conclusion générale",
  "Nous avons conçu une plateforme qui répond à la problématique posée.",
  "## Bibliographie",
  "Diallo, A. (2019). Les outils de suivi académique. Éditions Savoirs.",
  "Ndour, P. Titre sans date de publication. Éditeur inconnu.",
  "## Annexes",
  "Annexe 1 : questionnaire",
].join("\n");

/**
 * Profil de test : les identifiants « STR-… » désignent des pages de la bibliothèque (livrables),
 * (« STR-DEVELOPPEMENT » ajoute le corps du texte), les autres des options de règles. `parametres` : valeurs choisies par option.
 */
export function profilDeTest(
  ids: string[],
  parametres: Record<string, Record<string, string>> = {},
  pagesPersonnalisees: { titre: string; obligatoire?: boolean }[] = []
): ProfilPedagogique {
  const modeles = new Set(ids.filter((id) => id.startsWith("STR-")));
  const pages: PageStandard[] = PAGES_PAR_DEFAUT.filter((p) => modeles.has(p.modele!)).map(
    (p, ordre) => ({
      ...p,
      id: `page-${p.modele}`,
      encadrantId: "e1",
      categorie: CATEGORIE_PAGE_PAR_DEFAUT,
      ordre,
      createdAt: "",
      updatedAt: "",
    })
  );
  pagesPersonnalisees.forEach((p, i) =>
    pages.push({
      id: `page-perso-${i}`,
      encadrantId: "e1",
      categorie: "Autres",
      titre: p.titre,
      description: "",
      modele: null,
      obligatoireParDefaut: p.obligatoire ?? true,
      ordre: 100 + i,
      createdAt: "",
      updatedAt: "",
    })
  );
  const regles: RegleProfil[] = [];
  for (const id of ids.filter((x) => !x.startsWith("STR-"))) {
    const option = optionParId(id);
    if (!option) throw new Error(`Option inconnue : ${id}`);
    let groupe = regles.find((g) => g.regleId === option.regle);
    if (!groupe) regles.push((groupe = { regleId: option.regle, options: [] }));
    groupe.options.push({
      optionId: id,
      ...(parametres[id] ? { parametres: parametres[id] } : {}),
    });
  }
  return {
    id: "p1",
    encadrantId: "e1",
    nom: "Master Info",
    niveau: "master",
    filiere: "Informatique",
    regles,
    livrables: modeles.has(CORPS_DU_TEXTE.modele)
      ? avecCorpsDuTexte(construireLivrables(pages))
      : construireLivrables(pages),
    createdAt: "",
    updatedAt: "",
  };
}
