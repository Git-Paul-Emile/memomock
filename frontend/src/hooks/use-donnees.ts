"use client";

/**
 * Chargement des données d'écran, regroupé par usage (un étudiant suivi, l'espace d'un
 * encadreur). Les règles de visibilité (lib/acces.ts) sont appliquées ici, une seule fois.
 */

import { useQueryClient } from "@tanstack/react-query";

import { useApiResource } from "@/hooks/use-api-resource";
import { apiFind, apiGet } from "@/lib/api";
import type {
  Analyse,
  Classe,
  Depot,
  EtatLivrable,
  Etudiant,
  Groupe,
  ProfilPedagogique,
  UtilisateurConnecte,
} from "@/types";

export interface SuiviEtudiant {
  etudiant: Etudiant;
  classe: Classe;
  groupe: Groupe | null;
  profil: ProfilPedagogique | null;
  etats: EtatLivrable[];
  depots: Depot[]; // du plus récent au plus ancien
  analyses: Analyse[];
}

export async function chargerSuiviEtudiant(etudiantId: string): Promise<SuiviEtudiant> {
  const etudiant = await apiGet<Etudiant>("users", etudiantId);
  const [classe, groupe, etats, depots, analyses] = await Promise.all([
    apiGet<Classe>("classes", etudiant.classeId),
    etudiant.groupeId
      ? apiGet<Groupe>("groupes", etudiant.groupeId).catch(() => null)
      : Promise.resolve(null),
    apiFind<EtatLivrable>("etats-livrables", { etudiantId }),
    apiFind<Depot>("depots", { etudiantId, _sort: "numero", _order: "desc" }),
    apiFind<Analyse>("analyses", { etudiantId }),
  ]);
  const profil = classe.profilId
    ? await apiGet<ProfilPedagogique>("profils", classe.profilId).catch(() => null)
    : null;
  return { etudiant, classe, groupe, profil, etats, depots, analyses };
}

/** Suivi d'un étudiant ; rafraîchi toutes les 3 s tant qu'une analyse est en cours. */
export function useSuiviEtudiant(etudiantId: string | undefined) {
  return useApiResource(["suivi", etudiantId], () => chargerSuiviEtudiant(etudiantId!), {
    enabled: Boolean(etudiantId),
    refetchInterval: (data) =>
      data?.depots.some((d) => d.statutAnalyse === "en_cours") ? 3000 : false,
  });
}

export interface EspaceEncadrant {
  classes: Classe[];
  groupes: Groupe[];
  profils: ProfilPedagogique[];
  etudiants: Etudiant[];
  etats: EtatLivrable[];
  depots: Depot[];
}

async function parLots<T>(ids: string[], charger: (lot: string[]) => Promise<T[]>): Promise<T[]> {
  const resultats: T[] = [];
  for (let i = 0; i < ids.length; i += 80) resultats.push(...(await charger(ids.slice(i, i + 80))));
  return resultats;
}

/**
 * Données de l'espace d'un encadreur : ses classes, et uniquement les étudiants de ses classes
 * (un encadreur gère seul ses classes dans le MVP). En production, l'API appliquerait ce même
 * filtre à partir du jeton de session.
 */
export async function chargerEspaceEncadrant(encadrantId: string): Promise<EspaceEncadrant> {
  const [classes, profils] = await Promise.all([
    apiFind<Classe>("classes", { encadrantId, _sort: "nom" }),
    apiFind<ProfilPedagogique>("profils", { encadrantId }),
  ]);
  const classeIds = classes.map((c) => c.id);
  const [groupes, etudiants] = await Promise.all([
    apiFind<Groupe>("groupes", { classeId: classeIds, _sort: "ordre" }),
    apiFind<Etudiant>("users", { role: "etudiant", classeId: classeIds, _sort: "nom" }),
  ]);
  const ids = etudiants.map((e) => e.id);
  const [etats, depots] = await Promise.all([
    parLots(ids, (lot) => apiFind<EtatLivrable>("etats-livrables", { etudiantId: lot })),
    parLots(ids, (lot) => apiFind<Depot>("depots", { etudiantId: lot })),
  ]);
  return { classes, groupes, profils, etudiants, etats, depots };
}

export function useEspaceEncadrant(encadrant: UtilisateurConnecte) {
  return useApiResource(["espace-encadrant", encadrant.id], () =>
    chargerEspaceEncadrant(encadrant.id)
  );
}

/** Invalide les données mises en cache après une modification. */
export function useInvalidation() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}
