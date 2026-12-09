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
  option?: string | null;
}

export interface RequeteAnalyse {
  niveau: Niveau;
  filiere: string;
  type: TypeDepot;
  parties: PartieAnalysee[];
  regles: RegleAEvaluer[];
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
}
