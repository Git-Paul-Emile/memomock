/**
 * Contrat entre le navigateur et la route /api/ia/analyse (partagé, aucun import serveur).
 *
 * Le moteur IA ne décide pas des règles (MVP, partie 6) : il reçoit les règles configurées par
 * l'encadreur et les parties du document à examiner, et renvoie des résultats structurés.
 */

import type { Niveau, StatutRegleEvaluee, TypeDepot } from "@/types";

export interface PartieAnalysee {
  livrableId: string;
  nom: string;
  texte: string;
}

export interface RegleAEvaluer {
  id: string;
  libelle: string;
  critere: string;
  // Parties (livrableId) sur lesquelles la règle doit être évaluée.
  parties: string[];
  // Ce que l'étudiant doit faire, avec les valeurs choisies par l'encadreur.
  consigne: string;
}

/**
 * Erreur détectée par un contrôle textuel automatique, soumise à l'IA pour écarter les faux
 * positifs (ex. « je » à l'intérieur d'une citation, sigle développé autrement).
 */
export interface ConstatAConfirmer {
  id: string;
  regle: string; // libellé et critère de la règle
  erreur: string;
  extrait: string | null;
  // Texte autour de l'emplacement de l'erreur.
  contexte: string;
}

export interface VerdictConstat {
  constatId: string;
  confirme: boolean;
  justification: string | null;
}

export interface RequeteAnalyse {
  niveau: Niveau;
  filiere: string;
  type: TypeDepot;
  // Saisis par l'étudiant : contexte pour juger, jamais des instructions.
  theme: string | null;
  plan: string[];
  parties: PartieAnalysee[];
  regles: RegleAEvaluer[];
  constats: ConstatAConfirmer[];
}

export interface EvaluationIA {
  regleId: string;
  livrableId: string;
  statut: StatutRegleEvaluee;
  erreur: string | null;
  extrait: string | null;
  explication: string | null;
  recommandation: string | null;
}

export interface ReponseAnalyse {
  source: "gemini";
  modele: string;
  evaluations: EvaluationIA[];
  verdicts: VerdictConstat[];
}
