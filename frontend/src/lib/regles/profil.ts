/**
 * Règles de gestion d'un profil pédagogique : livrables issus des pages standard sélectionnées,
 * règles appliquées et leurs options paramétrées, validation.
 */

import {
  CATEGORIE_PAGE_PAR_DEFAUT,
  LIVRABLE_DOCUMENT,
  type LivrableProfil,
  type OptionSelectionnee,
  type PartiePlan,
  type PageStandard,
  type ProfilPedagogique,
  type OptionRegle,
  type RegleProfil,
} from "@/types";

import { CORPS_DU_TEXTE, PARTIES_RECONNUES, pageParDefaut } from "@/lib/pages/bibliotheque";

import { libelleRegleStandard, optionParId } from "./bibliotheque";
import { versOptionRegle } from "./catalogue";
import { parametresEffectifs } from "./consignes";
import { validerPlan } from "./plan";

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

/** Retire des options les pages qui ne sont plus des livrables du profil. */
export function sansPagesRetirees(regles: RegleProfil[], livrables: LivrableProfil[]) {
  const ids = new Set(livrables.map((l) => l.id));
  return regles.map((r) => ({
    ...r,
    options: r.options.map((o) =>
      Array.isArray(o.lieu) ? { ...o, lieu: o.lieu.filter((page) => ids.has(page)) } : o
    ),
  }));
}

export const estCorpsDuTexte = (livrable: Pick<LivrableProfil, "id">) =>
  livrable.id === CORPS_DU_TEXTE.modele;

/**
 * Ajoute le corps du texte aux livrables, après l'introduction (à défaut, avant la conclusion ou
 * les pages finales). Tout mémoire en a un : il est toujours obligatoire.
 */
export function avecCorpsDuTexte(livrables: LivrableProfil[]): LivrableProfil[] {
  const pages = livrables.filter((l) => !estCorpsDuTexte(l));
  const corps: LivrableProfil = {
    id: CORPS_DU_TEXTE.modele,
    pageId: CORPS_DU_TEXTE.modele,
    modele: CORPS_DU_TEXTE.modele,
    nom: CORPS_DU_TEXTE.titre,
    description: CORPS_DU_TEXTE.description,
    categorie: CATEGORIE_PAGE_PAR_DEFAUT,
    obligatoire: true,
    ordre: 0,
  };
  const introduction = pages.findIndex((l) => l.modele === "STR-INTRO");
  const fin = pages.findIndex((l) =>
    ["STR-CONCLUSION", "STR-BIBLIO", "STR-ANNEXES"].includes(l.modele ?? "")
  );
  const position = introduction !== -1 ? introduction + 1 : fin !== -1 ? fin : pages.length;
  return [...pages.slice(0, position), corps, ...pages.slice(position)].map((l, ordre) => ({
    ...l,
    ordre,
  }));
}

/**
 * Remplace le corps du texte par les chapitres d'un étudiant, dans l'ordre de son plan. Chacun
 * devient un livrable obligatoire, suivi et déposé séparément. Sans chapitre, rien ne change.
 */
export function avecChapitres(profil: ProfilPedagogique, parties: PartiePlan[]): ProfilPedagogique {
  if (parties.length === 0) return profil;
  const livrables = avecCorpsDuTexte(profil.livrables.filter((l) => !l.chapitre))
    .flatMap((l) =>
      estCorpsDuTexte(l)
        ? parties.map((p, i) => ({
            ...l,
            id: p.id,
            pageId: p.id,
            modele: null,
            nom: p.titre,
            description: "Chapitre du corps du texte, défini dans le plan du mémoire.",
            chapitre: i + 1,
          }))
        : [l]
    )
    .map((l, ordre) => ({ ...l, ordre }));
  return { ...profil, livrables };
}

/** Nom d'un livrable dans une liste : « Chapitre 2 : Résultats », ou le nom de la page. */
export const libelleLivrable = (l: Pick<LivrableProfil, "nom" | "chapitre">) =>
  l.chapitre ? `Chapitre ${l.chapitre} : ${l.nom}` : l.nom;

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
  if (standard) {
    if (standard.regle !== regleId) return null;
    return { ...standard, ...(s.textes ?? {}), ...(s.lieu ? { lieu: s.lieu } : {}) };
  }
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

/**
 * Livrables suivis dans le Kanban, avec « Ensemble du document » en dernier : l'étape finale, où
 * l'étudiant réunit ses parties. Le mémoire n'est terminé qu'une fois cette carte conforme.
 */
export function livrablesSuivis(profil: ProfilPedagogique): LivrableProfil[] {
  const livrables = [...profil.livrables].sort((a, b) => a.ordre - b.ordre);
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
  const livrable = profil?.livrables.find((l) => l.id === livrableId);
  if (livrable) return libelleLivrable(livrable);
  // Livrable qui n'est plus suivi : page de la bibliothèque, ou chapitre retiré du plan.
  const partie = PARTIES_RECONNUES.find((p) => p.modele === livrableId);
  return partie?.titre ?? "Chapitre retiré du plan";
}

/** Erreurs bloquantes avant enregistrement d'un profil (vide = profil valide). */
export function validerProfil(
  profil: Pick<ProfilPedagogique, "nom" | "filiere" | "regles" | "livrables" | "plan">
): string[] {
  const erreurs: string[] = [];
  if (!profil.nom.trim()) erreurs.push("Donnez un nom au profil.");
  if (!profil.filiere.trim()) erreurs.push("Indiquez la filière.");
  if (profil.livrables.every(estCorpsDuTexte)) {
    erreurs.push("Sélectionnez au moins une page standard : elles définissent les livrables.");
  }
  if (profil.plan) erreurs.push(...validerPlan(profil.plan, profil.livrables));
  for (const r of profil.regles) {
    if (r.options.length === 0) {
      erreurs.push(
        `Règle « ${libelleRegle(r)} » : activez au moins une option, ou désactivez la règle.`
      );
    }
    for (const s of r.options) {
      const option = optionParId(s.optionId);
      // Une page créée par l'encadreur n'est repérée dans le document que si elle est dans le
      // profil : sans elle, l'option ne serait jamais évaluée.
      const cible = s.personnelle?.cible;
      if (cible && !pageParDefaut(cible) && !profil.livrables.some((l) => l.id === cible)) {
        erreurs.push(
          `Option « ${s.textes?.libelle ?? s.optionId} » : la page qu'elle vérifie n'est pas sélectionnée. Cochez cette page ou décochez l'option.`
        );
      }
      if (Array.isArray(s.lieu)) {
        const nom = s.textes?.libelle ?? option?.libelle ?? s.optionId;
        if (s.lieu.length === 0) {
          erreurs.push(`Option « ${nom} » : choisissez au moins une page où la vérifier.`);
        } else if (s.lieu.some((page) => !profil.livrables.some((l) => l.id === page))) {
          erreurs.push(`Option « ${nom} » : une page à vérifier n'est pas sélectionnée.`);
        }
      }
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
