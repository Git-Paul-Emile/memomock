/**
 * « Mes règles » : ce que voit un encadreur, c'est-à-dire les règles standard de la bibliothèque
 * avec ses adaptations (textes, valeurs par défaut, options masquées), plus les règles et les
 * options qu'il a créées. Fonctions pures ; la lecture et l'écriture sont dans service.ts.
 */

import type {
  OptionEncadrant,
  OptionRegle,
  OptionSelectionnee,
  PageStandard,
  ReglageOption,
  RegleEncadrant,
  RegleId,
  TextesOption,
} from "@/types";

import { OPTIONS, REGLES_PRINCIPALES, libelleRegleStandard } from "./bibliotheque";

export interface OptionCatalogue extends OptionRegle {
  masquee: boolean;
  // Vrai si l'encadreur a changé les textes ou les valeurs par défaut d'une option standard.
  modifiee: boolean;
  // Valeurs par défaut choisies par l'encadreur (vide = celles de la bibliothèque).
  defauts: Record<string, string>;
  // Option créée par l'encadreur ; null pour une option standard.
  creation: OptionEncadrant | null;
}

export interface RegleCatalogue {
  id: RegleId;
  libelle: string;
  description: string;
  // Règle créée par l'encadreur ; null pour une règle standard.
  creation: RegleEncadrant | null;
  // Règle standard supprimée de sa liste / dont l'encadreur a changé les textes.
  masquee: boolean;
  modifiee: boolean;
  options: OptionCatalogue[];
}

export interface DonneesCatalogue {
  regles: RegleEncadrant[];
  options: OptionEncadrant[];
  reglages: ReglageOption[];
}

/** Option créée par l'encadreur, sous la forme attendue par le moteur d'analyse. */
export function versOptionRegle(
  id: string,
  regleId: RegleId,
  textes: TextesOption,
  portee: OptionRegle["portee"],
  cible: string | null
): OptionRegle {
  return {
    id,
    regle: regleId,
    ...textes,
    // La description écrite par l'encadreur est ce que l'étudiant doit faire et ce que l'IA juge.
    consigne: textes.description,
    critere: textes.description,
    portee,
    verification: "ia",
    ...(cible ? { cible } : {}),
    personnelle: true,
  };
}

export function construireCatalogue(donnees: DonneesCatalogue): RegleCatalogue[] {
  const reglages = new Map(donnees.reglages.map((r) => [r.optionId, r]));
  const standard = (regleId: RegleId): OptionCatalogue[] =>
    OPTIONS.filter((o) => o.regle === regleId).map((o) => {
      const reglage = reglages.get(o.id);
      const defauts = reglage?.parametres ?? {};
      return {
        ...o,
        ...(reglage?.textes ?? {}),
        masquee: reglage?.masquee ?? false,
        modifiee: Boolean(reglage?.textes) || Object.keys(defauts).length > 0,
        defauts,
        creation: null,
      };
    });
  const creees = (regleId: RegleId): OptionCatalogue[] =>
    donnees.options
      .filter((o) => o.regleId === regleId)
      .map((o) => ({
        ...versOptionRegle(
          o.id,
          regleId,
          { libelle: o.libelle, description: o.description },
          o.portee,
          o.cible
        ),
        masquee: false,
        modifiee: false,
        defauts: {},
        creation: o,
      }));
  return [
    ...REGLES_PRINCIPALES.map((r) => ({
      id: r.id,
      libelle: libelleRegleStandard(r.id)!,
      description: r.description,
      ...(reglages.get(r.id)?.textes ?? {}),
      creation: null,
      masquee: reglages.get(r.id)?.masquee ?? false,
      modifiee: Boolean(reglages.get(r.id)?.textes),
      options: [...standard(r.id), ...creees(r.id)],
    })),
    ...donnees.regles.map((r) => ({
      id: r.id,
      libelle: r.libelle,
      description: r.description,
      creation: r,
      masquee: false,
      modifiee: false,
      options: creees(r.id),
    })),
  ];
}

/** Textes à recopier dans le profil : seulement s'ils diffèrent de la bibliothèque. */
function textesACopier(option: OptionCatalogue): TextesOption | null {
  const origine = OPTIONS.find((o) => o.id === option.id);
  const { libelle, description } = option;
  const identiques = origine?.libelle === libelle && origine.description === description;
  return identiques ? null : { libelle, description };
}

/** Nom à recopier dans le profil : seulement s'il n'est pas celui d'une règle standard. */
export function nomACopier(regle: RegleCatalogue): string | undefined {
  return regle.creation || regle.modifiee ? regle.libelle : undefined;
}

/**
 * Option cochée dans un profil. À la première sélection, les valeurs par défaut de l'encadreur
 * sont recopiées ; ensuite (`actuelle`), ses choix dans le profil sont conservés et seuls les
 * textes sont remis à jour.
 */
export function selectionner(
  option: OptionCatalogue,
  actuelle?: OptionSelectionnee
): OptionSelectionnee {
  const parametres = actuelle ? actuelle.parametres : option.defauts;
  const textes = textesACopier(option);
  return {
    optionId: option.id,
    ...(parametres && Object.keys(parametres).length > 0 ? { parametres } : {}),
    ...(textes ? { textes } : {}),
    ...(option.creation
      ? { personnelle: { portee: option.portee, cible: option.creation.cible } }
      : {}),
  };
}

/** Où l'option est vérifiée, en clair. */
export function decrirePortee(
  option: Pick<OptionRegle, "portee" | "cible">,
  pages: Pick<PageStandard, "id" | "modele" | "titre">[]
): string {
  if (option.cible) {
    const page = pages.find((p) => (p.modele ?? p.id) === option.cible);
    return page ? `Page « ${page.titre} »` : "Une page précise";
  }
  return option.portee === "document" ? "Tout le document" : "Chaque page rédigée";
}
