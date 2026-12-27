/**
 * Où s'applique chaque option de règle : sur quel livrable et sur quel extrait du texte.
 *
 * - Option de portée « document » : sur tout le document (carte « Ensemble du document ») ; pour
 *   un dépôt partiel, sur la partie déposée, sauf les règles qui n'ont de sens que pour un
 *   document complet (volume, cohérence globale...).
 * - Option de portée « partie » avec une cible (ex. problématique → introduction) : sur la
 *   page cible.
 * - Autres options de portée « partie » : sur chaque page rédigée concernée (les pages créées
 *   par l'encadreur reçoivent les options de langue), ou sur les pages choisies par l'encadreur
 *   (`lieu`).
 *
 * Quand l'étudiant a défini son plan, le corps du texte est remplacé par ses chapitres : une
 * option qui vise le corps est vérifiée sur chacun, quel que soit son titre. Seul l'équilibre des
 * chapitres se juge sur l'ensemble, dans un document complet.
 *
 * Options créées par l'encadreur : sur la page choisie, sur chaque page rédigée, ou sur
 * l'ensemble du document (dépôt complet uniquement, car elles portent sur sa cohérence).
 *
 * Si la partie visée n'est pas un livrable du profil, le résultat est rattaché à la carte
 * « Ensemble du document » : il reste
 * visible sans créer de livrable non demandé.
 */

import type { CiblePage } from "@/lib/pages/bibliotheque";
import { LIVRABLE_DOCUMENT, type OptionRegle, type SectionDetectee, type TypeDepot } from "@/types";

export const REGLES_DOCUMENT_COMPLET = new Set([
  "PRE-VOLUME",
  "RIG-PLAN",
  "RIG-COHERENCE",
  "CIT-CORRESPONDANCE",
]);

const CORPS = "STR-DEVELOPPEMENT";
const PARTIES_REDIGEES = ["STR-INTRO", CORPS, "STR-CONCLUSION"];

/** Parties auxquelles s'applique une règle de portée « partie » sans cible. */
const PARTIES_PAR_REGLE: Record<string, string[]> = {
  "LAN-NOUS": [...PARTIES_REDIGEES, "STR-RESUME"],
  "LAN-TYPO": [...PARTIES_REDIGEES, "STR-DEDICACES"],
  "LAN-IMPERSONNEL": PARTIES_REDIGEES,
  "LAN-TON": [...PARTIES_REDIGEES, "STR-RESUME"],
  "LAN-ORTHOGRAPHE": [...PARTIES_REDIGEES, "STR-RESUME", "STR-DEDICACES"],
  "LAN-GRAMMAIRE": [...PARTIES_REDIGEES, "STR-RESUME", "STR-DEDICACES"],
  "LAN-SYNTAXE": [...PARTIES_REDIGEES, "STR-RESUME"],
  "LAN-TEMPS": [...PARTIES_REDIGEES, "STR-RESUME"],
  "PRE-CITATIONS-LONGUES": PARTIES_REDIGEES,
  "CIT-REFERENCEMENT": PARTIES_REDIGEES,
  "CIT-DIRECTES": PARTIES_REDIGEES,
  "CIT-PARAPHRASES": PARTIES_REDIGEES,
};

/**
 * Options de portée « document » qui ne concernent pas toutes les pages déposées seules : une page
 * de garde centrée, sans retrait ni numéro de page, est normale. Le format de page et les marges,
 * absents de cette table, valent partout.
 */
const PAGES_TEXTE_COURANT = new Set([...PARTIES_REDIGEES, "STR-RESUME"]);
const PAGES_AVEC_ILLUSTRATIONS = new Set([...PAGES_TEXTE_COURANT, "STR-ANNEXES"]);
const PAGES_NUMEROTEES = new Set([
  ...PAGES_AVEC_ILLUSTRATIONS,
  "STR-SOMMAIRE",
  "STR-TDM",
  "STR-LISTES",
  "STR-BIBLIO",
]);
const PAGES_DEPOT_PARTIEL: Record<string, Set<string>> = {
  "PRE-INTERLIGNE": PAGES_TEXTE_COURANT,
  "PRE-ALIGNEMENT": PAGES_TEXTE_COURANT,
  "PRE-ESPACEMENT": PAGES_TEXTE_COURANT,
  "PRE-RETRAIT": PAGES_TEXTE_COURANT,
  "LAN-SIGLES": PAGES_TEXTE_COURANT,
  "PRE-FIGURES": PAGES_AVEC_ILLUSTRATIONS,
  "CIT-SOURCES-FIGURES": PAGES_AVEC_ILLUSTRATIONS,
  "PRE-POLICE": PAGES_NUMEROTEES,
  "PRE-POLICE-TITRES": PAGES_NUMEROTEES,
  "PRE-TITRES": PAGES_NUMEROTEES,
  "PRE-PAGINATION": PAGES_NUMEROTEES,
};

/** Options qui comparent les chapitres entre eux : sans objet sur un seul chapitre. */
const COMPARE_CHAPITRES = new Set(["RIG-EQUILIBRE"]);

/** Parties examinées par une option créée par l'encadreur sans page précise. */
const PARTIES_OPTION_CREEE = [...PARTIES_REDIGEES, "STR-RESUME"];

export interface Cible {
  // Livrable auquel le résultat est rattaché (Kanban).
  livrableId: string;
  // Partie du document réellement examinée (id de règle de structure, ou LIVRABLE_DOCUMENT pour
  // tout le document). Diffère de `livrableId` quand la partie n'est pas un livrable du profil.
  partieId: string;
  // Partie du texte examinée.
  debut: number;
  fin: number;
}

export interface ContexteCibles {
  texte: string;
  type: TypeDepot;
  livrableDepose: string | null;
  sections: SectionDetectee[];
  livrablesProfil: Set<string>;
  // Chapitres du plan de l'étudiant, dans l'ordre ; vide si le corps est déposé d'un bloc.
  chapitres: string[];
  // Pages créées par l'encadreur (rédigées).
  pagesPersonnalisees: Set<string>;
}

/** Les pages créées par l'encadreur reçoivent les options de langue et ses propres options. */
const surPagesCreees = (option: OptionRegle) =>
  option.regle === "langue" || Boolean(option.personnelle);

/** Remplace le corps du texte par les chapitres de l'étudiant, s'il en a défini. */
const detaillerCorps = (parties: string[], ctx: ContexteCibles) =>
  ctx.chapitres.length === 0
    ? parties
    : [...new Set(parties.flatMap((id) => (id === CORPS ? ctx.chapitres : [id])))];

const partiesDe = (option: OptionRegle, ctx: ContexteCibles) =>
  detaillerCorps(partiesVisees(option, ctx), ctx);

function partiesVisees(option: OptionRegle, ctx: ContexteCibles): string[] {
  if (option.lieu) {
    const pages =
      option.lieu === "toutes"
        ? [...ctx.livrablesProfil].filter((id) => id !== LIVRABLE_DOCUMENT)
        : option.lieu;
    return pages.filter((page) => pageAutorisee(option, page));
  }
  return [...pagesHabituelles(option), ...(surPagesCreees(option) ? ctx.pagesPersonnalisees : [])];
}

/** Vrai si l'option est vérifiée sur cette page quand l'encadreur ne choisit pas de lieu. */
export const estPageHabituelle = (option: OptionRegle, page: CiblePage) =>
  page.modele ? pagesHabituelles(option).includes(page.modele) : surPagesCreees(option);

/** Pages où une option n'a pas de sens : « je » est admis dans les remerciements. */
const PAGES_EXCLUES: Record<string, string[]> = { "LAN-NOUS": ["STR-DEDICACES"] };

export const pageAutorisee = (option: Pick<OptionRegle, "id">, page: string) =>
  !PAGES_EXCLUES[option.id]?.includes(page);

/**
 * Vrai si l'encadreur peut choisir où vérifier une option standard. Les autres ont un lieu imposé
 * par leur nature : une page (norme bibliographique) ou tout le fichier (police, marges).
 */
export const lieuReglable = (option: OptionRegle) =>
  option.portee === "partie" && !option.cible && !option.personnelle;

/** Pages de la bibliothèque visées par une option de portée « partie » sans page précise. */
export const pagesHabituelles = (option: OptionRegle) =>
  option.personnelle ? PARTIES_OPTION_CREEE : (PARTIES_PAR_REGLE[option.id] ?? []);

function rattacher(livrableId: string, ctx: ContexteCibles): string {
  return ctx.livrablesProfil.has(livrableId) ? livrableId : LIVRABLE_DOCUMENT;
}

function section(ctx: ContexteCibles, livrableId: string): SectionDetectee | undefined {
  return ctx.sections.find((s) => s.livrableId === livrableId && s.trouvee);
}

export function ciblesDeRegle(regle: OptionRegle, ctx: ContexteCibles): Cible[] {
  const tout = { debut: 0, fin: ctx.texte.length };

  if (ctx.type === "partiel") {
    const depose = ctx.livrableDepose;
    if (!depose) return [];
    if (regle.portee === "document") {
      const pages = PAGES_DEPOT_PARTIEL[regle.id];
      const page = ctx.chapitres.includes(depose) ? CORPS : depose;
      const horsSujet = pages && !pages.has(page) && !ctx.pagesPersonnalisees.has(depose);
      return regle.personnelle || REGLES_DOCUMENT_COMPLET.has(regle.id) || horsSujet
        ? []
        : [{ ...tout, livrableId: depose, partieId: depose }];
    }
    if (ctx.chapitres.length > 0 && COMPARE_CHAPITRES.has(regle.id)) return [];
    const parties = regle.cible ? detaillerCorps([regle.cible], ctx) : partiesDe(regle, ctx);
    return parties.includes(depose) ? [{ ...tout, livrableId: depose, partieId: depose }] : [];
  }

  if (regle.portee === "document")
    return [{ ...tout, livrableId: LIVRABLE_DOCUMENT, partieId: LIVRABLE_DOCUMENT }];
  const compareChapitres = COMPARE_CHAPITRES.has(regle.id);
  if (regle.cible && (compareChapitres || regle.cible !== CORPS || ctx.chapitres.length === 0)) {
    const s = section(ctx, regle.cible);
    return s
      ? [
          {
            livrableId: rattacher(regle.cible, ctx),
            partieId: regle.cible,
            debut: s.debut,
            fin: s.fin,
          },
        ]
      : [];
  }
  const parties = regle.cible ? detaillerCorps([regle.cible], ctx) : partiesDe(regle, ctx);
  return parties.flatMap((id) => {
    const s = section(ctx, id);
    return s ? [{ livrableId: rattacher(id, ctx), partieId: id, debut: s.debut, fin: s.fin }] : [];
  });
}
