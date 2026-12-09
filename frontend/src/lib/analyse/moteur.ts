/**
 * Moteur d'analyse d'un dépôt (sous-système 2 du MVP).
 *
 * Entrées : le texte et la mise en forme du dépôt, et le profil pédagogique de la classe.
 * Sortie : résultats structurés par règle et par livrable. Le moteur n'invente aucune règle et
 * ne met pas à jour le Kanban lui-même : c'est le rôle du suivi (lib/depots.ts + kanban.ts).
 *
 * Déroulé :
 *  1. découpage du document en parties (dépôt complet) ;
 *  2. règles « automatique » : vérifications locales déterministes ;
 *  3. règles « ia » : un seul appel à Gemini avec les parties concernées ; à défaut, contrôle de
 *     repli prudent (verifierSansIa) et règles « non évaluées ».
 */

import type { ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { REGLES } from "@/lib/regles/bibliotheque";
import { livrablesSuivis, nomLivrable, reglesDuProfil } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type Depot,
  type ProfilPedagogique,
  type ResultatRegle,
  type SectionDetectee,
} from "@/types";

import { ciblesDeRegle, type Cible } from "./cibles";
import { segmenter } from "./segmentation";
import { verifierRegle, verifierSansIa, type Verdict } from "./verifications";

// Budget de texte transmis à l'IA (aligné sur la limite de la route serveur).
const BUDGET_IA = 140_000;
const EXTRAIT_DOCUMENT_MAX = 15_000;

export interface EntreeAnalyse {
  depot: Pick<Depot, "type" | "livrableId" | "miseEnForme">;
  texte: string;
  profil: ProfilPedagogique;
}

export type AppelIa = (requete: RequeteAnalyse) => Promise<ReponseAnalyse | null>;

export type ResultatMoteur = Pick<Analyse, "sections" | "resultats" | "source" | "modele">;

const IDS_STRUCTURE = REGLES.filter((r) => r.categorie === "structure").map((r) => r.id);

function versResultats(
  regleId: string,
  livrableId: string,
  verdict: Verdict,
  source: ResultatRegle["source"]
): ResultatRegle[] {
  if (verdict.statut !== "non_respectee") {
    return [
      {
        regleId,
        livrableId,
        statut: verdict.statut,
        explication: verdict.explication ?? null,
        source,
      },
    ];
  }
  return verdict.constats.map((c) => ({
    regleId,
    livrableId,
    statut: "non_respectee" as const,
    erreur: c.erreur,
    extrait: c.extrait ?? null,
    emplacement: c.emplacement ?? null,
    explication: c.explication,
    recommandation: c.recommandation,
    source,
  }));
}

/** Texte condensé « document » pour les règles globales confiées à l'IA (plan, cohérence). */
function texteDocumentCondense(texte: string, sections: SectionDetectee[]): string {
  const titres = texte
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3))
    .join("\n");
  const partie = (id: string) => {
    const s = sections.find((x) => x.livrableId === id && x.trouvee);
    return s ? texte.slice(s.debut, s.fin).slice(0, EXTRAIT_DOCUMENT_MAX) : "(absente)";
  };
  return `TITRES DU DOCUMENT :\n${titres || "(aucun titre détecté)"}\n\nINTRODUCTION :\n${partie("STR-INTRO")}\n\nCONCLUSION :\n${partie("STR-CONCLUSION")}`;
}

export async function analyserDepot(
  entree: EntreeAnalyse,
  appelIa: AppelIa
): Promise<ResultatMoteur> {
  const { depot, texte, profil } = entree;
  const complet = depot.type === "complet";
  const sections: SectionDetectee[] = complet
    ? segmenter(texte, IDS_STRUCTURE)
    : [
        {
          livrableId: depot.livrableId ?? "",
          trouvee: true,
          debut: 0,
          fin: texte.length,
          titre: null,
        },
      ];

  const livrablesProfil = new Set(livrablesSuivis(profil).map((l) => l.id));
  const obligatoires = new Set(profil.livrables.filter((l) => l.obligatoire).map((l) => l.id));
  const ctx = {
    texte,
    type: depot.type,
    livrableDepose: depot.livrableId,
    sections,
    livrablesProfil,
  };

  const resultats: ResultatRegle[] = [];
  const reglesIa: {
    regleId: string;
    libelle: string;
    critere: string;
    option: string | null;
    cibles: Cible[];
  }[] = [];

  for (const { regle, option } of reglesDuProfil(profil)) {
    const cibles = ciblesDeRegle(regle, ctx);

    if (regle.categorie === "structure" && complet && cibles.length === 0) {
      if (obligatoires.has(regle.id)) {
        resultats.push({
          regleId: regle.id,
          livrableId: regle.id,
          statut: "non_respectee",
          erreur: `Partie « ${regle.libelle} » introuvable dans le document.`,
          emplacement: "Document complet",
          explication: `Aucun titre correspondant à « ${regle.libelle} » n'a été repéré. ${regle.critere}`,
          recommandation: `Ajoutez cette partie avec un titre explicite (« ${regle.libelle} »), ou déposez-la séparément.`,
          source: "locale",
        });
      }
      continue;
    }

    if (regle.verification === "automatique") {
      for (const cible of cibles) {
        const verdict = verifierRegle({
          regleId: regle.id,
          option,
          extraitCible: texte.slice(cible.debut, cible.fin),
          texteComplet: texte,
          sections,
          miseEnForme: depot.miseEnForme,
          niveau: profil.niveau,
          complet,
        });
        resultats.push(...versResultats(regle.id, cible.livrableId, verdict, "locale"));
      }
    } else if (cibles.length > 0) {
      reglesIa.push({
        regleId: regle.id,
        libelle: regle.libelle,
        critere: regle.critere,
        option,
        cibles,
      });
    }
  }

  let source: ResultatMoteur["source"] = "locale";
  let modele: string | null = null;

  if (reglesIa.length > 0) {
    // Parties à transmettre (une seule fois chacune), réduites proportionnellement au budget.
    const textes = new Map<string, string>();
    for (const { cibles } of reglesIa) {
      for (const c of cibles) {
        if (textes.has(c.partieId)) continue;
        textes.set(
          c.partieId,
          c.partieId === LIVRABLE_DOCUMENT && complet
            ? texteDocumentCondense(texte, sections)
            : texte.slice(c.debut, c.fin)
        );
      }
    }
    const total = [...textes.values()].reduce((n, t) => n + t.length, 0);
    const ratio = total > BUDGET_IA ? BUDGET_IA / total : 1;
    const requete: RequeteAnalyse = {
      niveau: profil.niveau,
      filiere: profil.filiere,
      type: depot.type,
      parties: [...textes.entries()].map(([livrableId, t]) => ({
        livrableId,
        nom: nomLivrable(profil, livrableId),
        texte: t.slice(0, Math.floor(t.length * ratio)),
      })),
      regles: reglesIa.map((r) => ({
        id: r.regleId,
        libelle: r.libelle,
        critere: r.critere,
        option: r.option,
        parties: [...new Set(r.cibles.map((c) => c.partieId))],
      })),
    };

    const reponse = await appelIa(requete).catch(() => null);
    if (reponse) {
      source = "gemini";
      modele = reponse.modele;
    }

    for (const r of reglesIa) {
      for (const cible of r.cibles) {
        if (reponse) {
          const evaluations = reponse.evaluations.filter(
            (e) => e.regleId === r.regleId && e.livrableId === cible.partieId
          );
          if (evaluations.length === 0) {
            resultats.push({
              regleId: r.regleId,
              livrableId: cible.livrableId,
              statut: "non_evaluee",
              explication: "L'IA n'a pas renvoyé d'évaluation pour cette règle.",
              source: "gemini",
            });
          }
          for (const ev of evaluations) {
            resultats.push({
              regleId: r.regleId,
              livrableId: cible.livrableId,
              statut: ev.statut,
              erreur: ev.erreur,
              extrait: ev.extrait,
              explication: ev.explication,
              recommandation: ev.recommandation,
              source: "gemini",
            });
          }
        } else {
          const verdict = verifierSansIa(r.regleId, texte.slice(cible.debut, cible.fin));
          resultats.push(...versResultats(r.regleId, cible.livrableId, verdict, "locale"));
        }
      }
    }
  }

  return { sections, resultats, source, modele };
}
