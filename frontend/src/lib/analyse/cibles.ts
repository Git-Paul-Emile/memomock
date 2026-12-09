/**
 * Où s'applique chaque règle : sur quel livrable et sur quel extrait du texte.
 *
 * - Règle de structure : sur la partie qu'elle définit.
 * - Règle de portée « document » : sur tout le document (carte « Ensemble du document ») ; pour
 *   un dépôt partiel, sur la partie déposée, sauf les règles qui n'ont de sens que pour un
 *   document complet (volume, cohérence globale...).
 * - Règle de portée « partie » avec une cible (ex. problématique → introduction) : sur la
 *   partie cible.
 * - Autres règles de portée « partie » : sur chaque partie rédigée concernée.
 *
 * Si la partie visée n'est pas un livrable du profil, le résultat est rattaché à la carte
 * « Ensemble du document » : il reste visible sans créer de livrable non demandé.
 */

import {
  LIVRABLE_DOCUMENT,
  type RegleBibliotheque,
  type SectionDetectee,
  type TypeDepot,
} from "@/types";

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
}

function rattacher(livrableId: string, ctx: ContexteCibles): string {
  return ctx.livrablesProfil.has(livrableId) ? livrableId : LIVRABLE_DOCUMENT;
}

function section(ctx: ContexteCibles, livrableId: string): SectionDetectee | undefined {
  return ctx.sections.find((s) => s.livrableId === livrableId && s.trouvee);
}

export function ciblesDeRegle(regle: RegleBibliotheque, ctx: ContexteCibles): Cible[] {
  const tout = { debut: 0, fin: ctx.texte.length };

  if (ctx.type === "partiel") {
    const depose = ctx.livrableDepose;
    if (!depose) return [];
    if (regle.categorie === "structure")
      return regle.id === depose ? [{ ...tout, livrableId: depose, partieId: depose }] : [];
    if (regle.portee === "document") {
      return REGLES_DOCUMENT_COMPLET.has(regle.id)
        ? []
        : [{ ...tout, livrableId: depose, partieId: depose }];
    }
    if (regle.cible)
      return regle.cible === depose ? [{ ...tout, livrableId: depose, partieId: depose }] : [];
    return (PARTIES_PAR_REGLE[regle.id] ?? []).includes(depose)
      ? [{ ...tout, livrableId: depose, partieId: depose }]
      : [];
  }

  if (regle.categorie === "structure") {
    const s = section(ctx, regle.id);
    return s ? [{ livrableId: regle.id, partieId: regle.id, debut: s.debut, fin: s.fin }] : [];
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
  return (PARTIES_PAR_REGLE[regle.id] ?? []).flatMap((id) => {
    const s = section(ctx, id);
    return s ? [{ livrableId: rattacher(id, ctx), partieId: id, debut: s.debut, fin: s.fin }] : [];
  });
}
