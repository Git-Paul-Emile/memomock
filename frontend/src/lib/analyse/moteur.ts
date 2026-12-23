/**
 * Moteur d'analyse d'un dépôt (sous-système 2 du MVP).
 *
 * Entrées : le texte et la mise en forme du dépôt, et le profil pédagogique de la classe.
 * Sortie : résultats structurés par option de règle et par livrable. Le moteur n'invente aucune
 * règle et ne met pas à jour le Kanban lui-même : c'est le rôle du suivi (lib/depots.ts +
 * kanban.ts).
 *
 * Déroulé :
 *  1. découpage du document en pages (dépôt complet) ;
 *  2. présence et contenu attendu de chaque page sélectionnée (livrable) ;
 *  3. options « automatique » : vérifications locales déterministes ;
 *  4. options « ia » : un seul appel à Gemini avec les pages concernées ; à défaut, contrôle de
 *     repli prudent (verifierSansIa) et options « non évaluées ».
 */

import type { ConstatAConfirmer, ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { PAGES_PAR_DEFAUT } from "@/lib/pages/bibliotheque";
import { consigneRegle, critereRegle } from "@/lib/regles/consignes";
import { livrablesSuivis, nomLivrable, reglesDuProfil } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  REGLE_PAGE,
  type Analyse,
  type Depot,
  type ProfilPedagogique,
  type ResultatRegle,
  type SectionDetectee,
} from "@/types";

import { ciblesDeRegle, type Cible } from "./cibles";
import { segmenter } from "./segmentation";
import { localiser } from "./surlignage";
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

// Toutes les pages de la bibliothèque sont repérées, même hors profil : les options qui visent
// une page (ex. problématique → introduction) en ont besoin.
const MODELES_PAGES = PAGES_PAR_DEFAUT.map((p) => p.modele as string);

/**
 * Règles mesurées exactement (valeurs lues dans le fichier) : pas de faux positif possible
 * hors tolérance, donc pas de confirmation par l'IA. Les autres règles automatiques reposent sur
 * des motifs textuels et leurs erreurs sont soumises à l'IA.
 */
const REGLES_MESUREES = new Set([
  "PRE-FORMAT",
  "PRE-POLICE",
  "PRE-POLICE-TITRES",
  "PRE-INTERLIGNE",
  "PRE-ALIGNEMENT",
  "PRE-MARGES",
  "PRE-ESPACEMENT",
  "PRE-RETRAIT",
  "PRE-PAGINATION",
  "PRE-VOLUME",
]);
const CONSTATS_MAX = 80;
const CONTEXTE_CARACTERES = 400;

/** Une erreur textuelle peut être confirmée par l'IA si elle est localisée par un extrait. */
function aConfirmer(r: ResultatRegle): boolean {
  return (
    r.source === "locale" &&
    r.statut === "non_respectee" &&
    Boolean(r.extrait) &&
    !REGLES_MESUREES.has(r.regleId) &&
    !r.regleId.startsWith("RIG-") // repli sans IA : jamais soumis (l'IA évalue alors la règle)
  );
}

function contexteDe(texte: string, extrait: string): string {
  const position = localiser(texte, extrait);
  if (!position) return extrait;
  const debut = Math.max(0, position.debut - CONTEXTE_CARACTERES);
  const fin = Math.min(texte.length, position.fin + CONTEXTE_CARACTERES);
  return texte.slice(debut, fin);
}

/**
 * Applique les verdicts de l'IA aux erreurs automatiques : confirmées, écartées (faux
 * positifs) ou, sans verdict, signalées comme non confirmées. Quand toutes les erreurs d'une
 * règle sur un livrable sont écartées, la règle devient respectée, avec la justification.
 */
export function appliquerVerdicts(
  resultats: ResultatRegle[],
  constats: Map<number, string>,
  verdicts: ReponseAnalyse["verdicts"] | null
): ResultatRegle[] {
  const parId = new Map((verdicts ?? []).map((v) => [v.constatId, v]));
  const ecartes = new Map<string, string[]>();
  const conserves: ResultatRegle[] = [];
  resultats.forEach((r, index) => {
    if (!aConfirmer(r)) return void conserves.push(r);
    const verdict = parId.get(constats.get(index) ?? "");
    if (verdict && !verdict.confirme) {
      const cle = `${r.regleId}|${r.livrableId}`;
      ecartes.set(cle, [...(ecartes.get(cle) ?? []), verdict.justification ?? r.erreur ?? ""]);
      return;
    }
    conserves.push({ ...r, confirmation: verdict?.confirme ? "confirmee_ia" : "non_confirmee" });
  });
  for (const [cle, justifications] of ecartes) {
    const [regleId, livrableId] = cle.split("|");
    if (conserves.some((r) => r.regleId === regleId && r.livrableId === livrableId)) continue;
    conserves.push({
      regleId,
      livrableId,
      statut: "respectee",
      explication: `Détection automatique écartée par l'IA : ${justifications.filter(Boolean).join(" ")}`,
      source: "gemini",
    });
  }
  return conserves;
}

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
  const personnalisees = profil.livrables
    .filter((l) => !l.modele)
    .map((l) => ({ id: l.id, titre: l.nom }));
  const sections: SectionDetectee[] = complet
    ? segmenter(texte, [...MODELES_PAGES, ...personnalisees.map((p) => p.id)], personnalisees)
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
  const ctx = {
    texte,
    type: depot.type,
    livrableDepose: depot.livrableId,
    sections,
    livrablesProfil,
    pagesPersonnalisees: new Set(personnalisees.map((p) => p.id)),
  };

  const resultats: ResultatRegle[] = [];

  // Pages (livrables) : présence dans un document complet, puis contenu attendu.
  for (const livrable of profil.livrables) {
    if (!complet && livrable.id !== depot.livrableId) continue;
    const section = sections.find((x) => x.livrableId === livrable.id && x.trouvee);
    if (!section) {
      if (livrable.obligatoire) {
        resultats.push({
          regleId: REGLE_PAGE,
          livrableId: livrable.id,
          statut: "non_respectee",
          erreur: `Page « ${livrable.nom} » introuvable dans le document.`,
          emplacement: "Document complet",
          explication: `Aucun titre correspondant à « ${livrable.nom} » n'a été repéré. ${livrable.description}`,
          recommandation: `Ajoutez cette page avec un titre explicite (« ${livrable.nom} »), ou déposez-la séparément.`,
          source: "locale",
        });
      }
      continue;
    }
    const verdict: Verdict = livrable.modele
      ? verifierRegle({
          regleId: livrable.modele,
          parametres: {},
          extraitCible: texte.slice(section.debut, section.fin),
          texteComplet: texte,
          sections,
          miseEnForme: depot.miseEnForme,
          niveau: profil.niveau,
          complet,
        })
      : { statut: "respectee", explication: "Page présente dans le document." };
    resultats.push(...versResultats(REGLE_PAGE, livrable.id, verdict, "locale"));
  }

  const reglesIa: {
    regleId: string;
    libelle: string;
    critere: string;
    consigne: string;
    cibles: Cible[];
  }[] = [];

  const options = reglesDuProfil(profil);
  const parOption = new Map(options.map((o) => [o.regle.id, o]));

  for (const { regle, parametres } of options) {
    const cibles = ciblesDeRegle(regle, ctx);
    if (regle.verification === "automatique") {
      for (const cible of cibles) {
        const verdict = verifierRegle({
          regleId: regle.id,
          parametres,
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
        critere: critereRegle(regle, parametres, profil.niveau),
        consigne: consigneRegle(regle, parametres, profil.niveau),
        cibles,
      });
    }
  }

  let source: ResultatMoteur["source"] = "locale";
  let modele: string | null = null;

  // Erreurs automatiques à faire confirmer par l'IA (une requête unique avec les règles « ia »).
  const constats = new Map<number, string>();
  const constatsAConfirmer: ConstatAConfirmer[] = [];
  resultats.forEach((r, index) => {
    if (!aConfirmer(r) || constatsAConfirmer.length >= CONSTATS_MAX) return;
    const regle = parOption.get(r.regleId)?.regle;
    const id = `c${constatsAConfirmer.length + 1}`;
    constats.set(index, id);
    constatsAConfirmer.push({
      id,
      regle: (regle ? `${regle.libelle} — ${regle.critere}` : r.regleId).slice(0, 900),
      erreur: r.erreur ?? "",
      extrait: r.extrait ?? null,
      contexte: contexteDe(texte, r.extrait!),
    });
  });

  let reponse: ReponseAnalyse | null = null;
  if (reglesIa.length > 0 || constatsAConfirmer.length > 0) {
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
        consigne: r.consigne,
        parties: [...new Set(r.cibles.map((c) => c.partieId))],
      })),
      constats: constatsAConfirmer,
    };

    // Toute défaillance de l'IA (exception, réponse vide) ramène aux contrôles locaux.
    reponse =
      (await Promise.resolve()
        .then(() => appelIa(requete))
        .catch(() => null)) ?? null;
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

  return {
    sections,
    // Les noms sont conservés avec le résultat : ils restent lisibles si l'encadreur modifie ou
    // supprime ensuite l'option.
    resultats: appliquerVerdicts(resultats, constats, reponse?.verdicts ?? null).map((r) => {
      const option = parOption.get(r.regleId);
      return option ? { ...r, libelle: option.regle.libelle, regle: option.nomRegle } : r;
    }),
    source,
    modele,
  };
}
