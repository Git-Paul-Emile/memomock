"use client";

/**
 * Chargement des données d'écran, regroupé par usage (un étudiant suivi, l'espace d'un
 * encadreur). Les règles de visibilité sont appliquées ici, une seule fois.
 */

import { useQueryClient } from "@tanstack/react-query";

import { useApiResource } from "@/hooks/use-api-resource";
import { avecStatutReel } from "@/lib/analyse/activite-analyse";
import { cartesKanban, progression } from "@/lib/analyse/kanban";
import { apiFind, apiFindParLots, apiGet } from "@/lib/api";
import { pointCalendrier } from "@/lib/calendrier";
import {
  chargerCommentaires,
  chargerCommentairesParLots,
  etatsAvecCommentaires,
} from "@/lib/commentaires";
import { chargerMemoire, erreursMemoire, profilDuMemoire } from "@/lib/memoire";
import type {
  Analyse,
  Classe,
  Commentaire,
  Depot,
  EtatLivrable,
  Etudiant,
  Groupe,
  Memoire,
  ProfilPedagogique,
  UtilisateurConnecte,
} from "@/types";

export interface SuiviEtudiant {
  etudiant: Etudiant;
  classe: Classe;
  groupe: Groupe | null;
  // Profil adapté à l'étudiant : ses chapitres remplacent le corps du texte.
  profil: ProfilPedagogique | null;
  // Profil tel que l'encadreur l'a défini pour la classe.
  profilClasse: ProfilPedagogique | null;
  memoire: Memoire | null;
  // Un livrable avec un commentaire à traiter y est « À revoir ».
  etats: EtatLivrable[];
  commentaires: Commentaire[];
  depots: Depot[]; // du plus récent au plus ancien
  analyses: Analyse[];
}

export async function chargerSuiviEtudiant(etudiantId: string): Promise<SuiviEtudiant> {
  const etudiant = await apiGet<Etudiant>("users", etudiantId);
  const [classe, groupe, etatsIa, depots, analyses, commentaires, memoire] = await Promise.all([
    apiGet<Classe>("classes", etudiant.classeId),
    etudiant.groupeId
      ? apiGet<Groupe>("groupes", etudiant.groupeId).catch(() => null)
      : Promise.resolve(null),
    apiFind<EtatLivrable>("etats-livrables", { etudiantId }),
    apiFind<Depot>("depots", { etudiantId, _sort: "numero", _order: "desc" }).then((liste) =>
      liste.map((d) => avecStatutReel(d))
    ),
    apiFind<Analyse>("analyses", { etudiantId }),
    chargerCommentaires(etudiantId),
    chargerMemoire(etudiantId),
  ]);
  const profilClasse = classe.profilId
    ? await apiGet<ProfilPedagogique>("profils", classe.profilId).catch(() => null)
    : null;
  const profil = profilClasse && profilDuMemoire(profilClasse, memoire);
  const etats = etatsAvecCommentaires(etatsIa, commentaires);
  return {
    etudiant,
    classe,
    groupe,
    profil,
    profilClasse,
    memoire,
    etats,
    commentaires,
    depots,
    analyses,
  };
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
  memoires: Memoire[];
  commentaires: Commentaire[];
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
  const [etatsIa, depots, memoires, commentaires] = await Promise.all([
    apiFindParLots<EtatLivrable>("etats-livrables", "etudiantId", ids),
    apiFindParLots<Depot>("depots", "etudiantId", ids),
    apiFindParLots<Memoire>("memoires", "etudiantId", ids),
    chargerCommentairesParLots(ids),
  ]);
  const etats = etatsAvecCommentaires(etatsIa, commentaires);
  return { classes, groupes, profils, etudiants, etats, depots, memoires, commentaires };
}

/** Thème et avancement d'un étudiant, selon son plan ; null si sa classe n'a pas de profil. */
export function situationEtudiant(espace: EspaceEncadrant, etudiant: Etudiant) {
  const classe = espace.classes.find((c) => c.id === etudiant.classeId);
  const profil = espace.profils.find((p) => p.id === classe?.profilId);
  if (!profil) return null;
  const memoire = espace.memoires.find((m) => m.etudiantId === etudiant.id) ?? null;
  const profilEtudiant = profilDuMemoire(profil, memoire);
  const etats = espace.etats.filter((e) => e.etudiantId === etudiant.id);
  return {
    theme: memoire?.theme ?? null,
    // Thème absent, ou plan hors des limites du profil : l'étudiant ne peut pas déposer.
    aCompleter: erreursMemoire(profil, memoire).length > 0,
    // Réponses de l'étudiant que l'encadreur n'a pas encore examinées.
    reponses: espace.commentaires.filter(
      (c) => c.etudiantId === etudiant.id && c.statut === "repondu"
    ).length,
    // Nombre de livrables obligatoires non déposés à leur date limite.
    retards: pointCalendrier(cartesKanban(profilEtudiant, etats), classe?.echeances).retards.length,
    ...progression(profilEtudiant, etats),
  };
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
