/**
 * Où s'applique chaque option de règle : sur quel livrable et sur quel extrait du texte.
 *
 * - Option de portée « document » : sur tout le document (carte « Ensemble du document ») ; pour
 *   un dépôt partiel, sur la partie déposée, sauf les règles qui n'ont de sens que pour un
 *   document complet (volume, cohérence globale...).
 * - Option de portée « partie » avec une cible (ex. problématique → introduction) : sur la
 *   page cible.
 * - Autres options de portée « partie » : sur chaque page rédigée concernée (les pages créées
 *   par l'encadreur reçoivent les options de langue).
 *
 * Options créées par l'encadreur : sur la page choisie, sur chaque page rédigée, ou sur
 * l'ensemble du document (dépôt complet uniquement, car elles portent sur sa cohérence).
 *
 * Si la partie visée n'est pas un livrable du profil, le résultat est rattaché à la carte
 * « Ensemble du document » : il reste visible sans créer de livrable non demandé.
 */

import { LIVRABLE_DOCUMENT, type OptionRegle, type SectionDetectee, type TypeDepot } from "@/types";

export const REGLES_DOCUMENT_COMPLET = new Set([
  "PRE-VOLUME",
  "RIG-PLAN",
  "RIG-COHERENCE",
  "CIT-CORRESPONDANCE",
]);

const PARTIES_REDIGEES = ["STR-INTRO", "STR-DEVELOPPEMENT", "STR-CONCLUSION"];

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
  // Pages créées par l'encadreur (rédigées).
  pagesPersonnalisees: Set<string>;
}

/** Les pages créées par l'encadreur reçoivent les options de langue et ses propres options. */
const surPagesCreees = (option: OptionRegle) =>
  option.regle === "langue" || Boolean(option.personnelle);

function partiesDe(option: OptionRegle, ctx: ContexteCibles): string[] {
  return [
    ...(option.personnelle ? PARTIES_OPTION_CREEE : (PARTIES_PAR_REGLE[option.id] ?? [])),
    ...(surPagesCreees(option) ? ctx.pagesPersonnalisees : []),
  ];
}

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
      return regle.personnelle || REGLES_DOCUMENT_COMPLET.has(regle.id)
        ? []
        : [{ ...tout, livrableId: depose, partieId: depose }];
    }
    if (regle.cible)
      return regle.cible === depose ? [{ ...tout, livrableId: depose, partieId: depose }] : [];
    return partiesDe(regle, ctx).includes(depose)
      ? [{ ...tout, livrableId: depose, partieId: depose }]
      : [];
  }

  if (regle.portee === "document")
    return [{ ...tout, livrableId: LIVRABLE_DOCUMENT, partieId: LIVRABLE_DOCUMENT }];
  if (regle.cible) {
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
  return partiesDe(regle, ctx).flatMap((id) => {
    const s = section(ctx, id);
    return s ? [{ livrableId: rattacher(id, ctx), partieId: id, debut: s.debut, fin: s.fin }] : [];
  });
}
