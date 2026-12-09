"use client";

/**
 * Chargement des données d'écran, regroupé par usage (un étudiant suivi, l'espace d'un
 * encadreur). Les règles de visibilité (lib/acces.ts) sont appliquées ici, une seule fois.
 */

import { useQueryClient } from "@tanstack/react-query";

import { useApiResource } from "@/hooks/use-api-resource";
import { etudiantDansPerimetre, perimetreEncadrant } from "@/lib/acces";
import { apiFind, apiGet } from "@/lib/api";
import type {
  Affectation,
  Analyse,
  Classe,
  Depot,
  Encadrant,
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
  affectations: Affectation[]; // affectations des classes visibles (tous encadreurs)
  profils: ProfilPedagogique[];
  etudiants: Etudiant[]; // étudiants visibles par cet encadreur
  etats: EtatLivrable[];
  depots: Depot[];
  encadrants: Encadrant[]; // encadreurs supplémentaires créés par le principal
}

async function parLots<T>(ids: string[], charger: (lot: string[]) => Promise<T[]>): Promise<T[]> {
  const resultats: T[] = [];
  for (let i = 0; i < ids.length; i += 80) resultats.push(...(await charger(ids.slice(i, i + 80))));
  return resultats;
}

export async function chargerEspaceEncadrant(
  encadrant: Pick<Encadrant, "id" | "principal">
): Promise<EspaceEncadrant> {
  const [classesPropres, mesAffectations] = await Promise.all([
    encadrant.principal
      ? apiFind<Classe>("classes", { encadrantPrincipalId: encadrant.id })
      : Promise.resolve([]),
    apiFind<Affectation>("affectations", { encadrantId: encadrant.id }),
  ]);
  const idsAffectees = [...new Set(mesAffectations.map((a) => a.classeId))].filter(
    (id) => !classesPropres.some((c) => c.id === id)
  );
  const classes = [...classesPropres, ...(await apiFind<Classe>("classes", { id: idsAffectees }))];
  const classeIds = classes.map((c) => c.id);
  const perimetre = perimetreEncadrant(encadrant, classes, mesAffectations);

  const [groupes, affectations, tousEtudiants, profilsPropres, encadrants] = await Promise.all([
    apiFind<Groupe>("groupes", { classeId: classeIds, _sort: "ordre" }),
    apiFind<Affectation>("affectations", { classeId: classeIds }),
    apiFind<Etudiant>("users", { role: "etudiant", classeId: classeIds, _sort: "nom" }),
    encadrant.principal
      ? apiFind<ProfilPedagogique>("profils", { encadrantId: encadrant.id })
      : Promise.resolve([]),
    encadrant.principal
      ? apiFind<Encadrant>("users", { role: "encadrant", creeParId: encadrant.id })
      : Promise.resolve([]),
  ]);
  const idsProfilsManquants = [
    ...new Set(classes.map((c) => c.profilId).filter((id): id is string => Boolean(id))),
  ].filter((id) => !profilsPropres.some((p) => p.id === id));
  const profils = [
    ...profilsPropres,
    ...(await apiFind<ProfilPedagogique>("profils", { id: idsProfilsManquants })),
  ];

  const etudiants = tousEtudiants.filter((e) => etudiantDansPerimetre(e, perimetre));
  const ids = etudiants.map((e) => e.id);
  const [etats, depots] = await Promise.all([
    parLots(ids, (lot) => apiFind<EtatLivrable>("etats-livrables", { etudiantId: lot })),
    parLots(ids, (lot) => apiFind<Depot>("depots", { etudiantId: lot })),
  ]);
  return { classes, groupes, affectations, profils, etudiants, etats, depots, encadrants };
}

export function useEspaceEncadrant(encadrant: UtilisateurConnecte) {
  const principal = encadrant.role === "encadrant" && encadrant.principal;
  return useApiResource(["espace-encadrant", encadrant.id], () =>
    chargerEspaceEncadrant({ id: encadrant.id, principal })
  );
}

/** Invalide les données mises en cache après une modification. */
export function useInvalidation() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}
