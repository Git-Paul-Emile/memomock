/**
 * Mise à jour automatique du Kanban (MVP, partie 4). L'encadreur ne valide rien manuellement :
 * l'analyse fixe directement l'état de chaque livrable.
 *
 * Transitions retenues :
 *  - À déposer → Déposé : un dépôt couvre le livrable (dépôt partiel de ce livrable, ou dépôt
 *    complet pour tous les livrables) ;
 *  - Déposé → À revoir : l'analyse relève au moins une règle non respectée sur ce livrable ;
 *  - reste « Déposé », avec la mention « Vérification incomplète » : aucune erreur relevée, mais
 *    l'IA n'a pas pu évaluer toutes les règles ;
 *  - Déposé → Conforme : tout a été évalué et aucune règle n'est enfreinte (une règle impossible à
 *    mesurer dans ce format de fichier ne bloque pas, mais reste affichée) ;
 *  - dépôt complet où la partie est introuvable → À déposer.
 * Un commentaire de l'encadreur à traiter rend le livrable « À revoir » (lib/commentaires.ts).
 * Seul le livrable concerné change d'état : une erreur dans un chapitre ne fait pas passer
 * l'introduction « À revoir ».
 */

import { livrablesSuivis } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type Depot,
  type EtatKanban,
  type EtatLivrable,
  type LivrableProfil,
  type ProfilPedagogique,
} from "@/types";

export function idEtat(etudiantId: string, livrableId: string): string {
  return `${etudiantId}__${livrableId}`;
}

/** Livrables touchés par un dépôt. */
export function livrablesDuDepot(
  profil: ProfilPedagogique,
  depot: Pick<Depot, "type" | "livrableId">
): string[] {
  if (depot.type === "partiel") return depot.livrableId ? [depot.livrableId] : [];
  return livrablesSuivis(profil).map((l) => l.id);
}

function nouvelEtat(
  etudiantId: string,
  livrableId: string,
  etat: EtatKanban,
  depotId: string | null,
  analyseId: string | null,
  incomplet = false
): EtatLivrable {
  return {
    id: idEtat(etudiantId, livrableId),
    etudiantId,
    livrableId,
    etat,
    // Toujours écrit : un PATCH conserverait sinon la valeur de l'analyse précédente.
    incomplet,
    depotId,
    analyseId,
    updatedAt: new Date().toISOString(),
  };
}

/** États « Déposé » posés dès la réception du fichier, avant l'analyse. */
export function etatsApresDepot(
  profil: ProfilPedagogique,
  depot: Pick<Depot, "id" | "etudiantId" | "type" | "livrableId">
): EtatLivrable[] {
  return livrablesDuDepot(profil, depot).map((id) =>
    nouvelEtat(depot.etudiantId, id, "depose", depot.id, null)
  );
}

/** États calculés à partir du résultat de l'analyse. */
export function etatsApresAnalyse(
  profil: ProfilPedagogique,
  depot: Pick<Depot, "id" | "etudiantId" | "type" | "livrableId">,
  analyse: Pick<Analyse, "id" | "sections" | "resultats">
): EtatLivrable[] {
  return livrablesDuDepot(profil, depot).map((livrableId) => {
    const trouvee =
      depot.type === "partiel" ||
      livrableId === LIVRABLE_DOCUMENT ||
      analyse.sections.some((s) => s.livrableId === livrableId && s.trouvee);
    if (!trouvee)
      return nouvelEtat(depot.etudiantId, livrableId, "a_deposer", depot.id, analyse.id);
    const resultats = analyse.resultats.filter((r) => r.livrableId === livrableId);
    const enErreur = resultats.some((r) => r.statut === "non_respectee");
    const incomplet = !enErreur && resultats.some((r) => r.enAttenteIa);
    return nouvelEtat(
      depot.etudiantId,
      livrableId,
      enErreur ? "a_revoir" : incomplet ? "depose" : "conforme",
      depot.id,
      analyse.id,
      incomplet
    );
  });
}

/**
 * Document complet à redéposer : une partie modifiée a été déposée seule après lui, ou le thème ou
 * le plan a changé. Sans cela, un mémoire resterait « Terminé » avec un document dépassé.
 */
export const etatDocumentDepasse = (etudiantId: string, depotId: string): EtatLivrable =>
  nouvelEtat(etudiantId, LIVRABLE_DOCUMENT, "a_deposer", depotId, null);

export interface CarteKanban {
  livrable: LivrableProfil;
  etat: EtatKanban;
  incomplet: boolean;
  // Commentaires de l'encadreur à traiter.
  commentaires: number;
  depotId: string | null;
  analyseId: string | null;
  updatedAt: string | null;
}

/** Cartes du tableau : un livrable sans état enregistré est « À déposer ». */
export function cartesKanban(profil: ProfilPedagogique, etats: EtatLivrable[]): CarteKanban[] {
  const parLivrable = new Map(etats.map((e) => [e.livrableId, e]));
  return livrablesSuivis(profil).map((livrable) => {
    const e = parLivrable.get(livrable.id);
    return {
      livrable,
      etat: e?.etat ?? "a_deposer",
      incomplet: e?.incomplet ?? false,
      commentaires: e?.commentaires ?? 0,
      depotId: e?.depotId ?? null,
      analyseId: e?.analyseId ?? null,
      updatedAt: e?.updatedAt ?? null,
    };
  });
}

/** Ce qui explique l'état d'une carte, en quelques mots ; null s'il n'y a rien à préciser. */
export function precisionCarte(
  carte: CarteKanban,
  depot: Pick<Depot, "statutAnalyse"> | undefined,
  analyse: Pick<Analyse, "resultats"> | undefined
): string | null {
  if (carte.etat === "depose") {
    if (depot?.statutAnalyse === "en_cours") return "Analyse en cours";
    return carte.incomplet ? "Vérification incomplète" : "Analyse non terminée, à relancer";
  }
  if (carte.etat === "a_revoir") {
    const erreurs =
      analyse?.resultats.filter(
        (r) => r.livrableId === carte.livrable.id && r.statut === "non_respectee"
      ).length ?? 0;
    const n = carte.commentaires;
    return (
      [
        depot?.statutAnalyse === "en_cours" && "Analyse en cours",
        erreurs > 0 && `${erreurs} point${erreurs > 1 ? "s" : ""} à corriger`,
        n > 0 && `${n} commentaire${n > 1 ? "s" : ""} de l'encadreur`,
      ]
        .filter(Boolean)
        .join(" · ") || null
    );
  }
  if (carte.livrable.id === LIVRABLE_DOCUMENT && carte.etat === "a_deposer" && carte.depotId)
    return "Votre mémoire a changé : déposez le document complet à jour";
  return carte.etat === "a_deposer" && carte.analyseId
    ? "Introuvable dans le dernier document complet"
    : null;
}

/** Proposer un dépôt depuis une carte : inutile si elle est conforme ou en cours d'analyse. */
export const peutDeposer = (
  carte: Pick<CarteKanban, "etat">,
  depot: Pick<Depot, "statutAnalyse"> | undefined
) => carte.etat !== "conforme" && depot?.statutAnalyse !== "en_cours";

/**
 * Avancement : livrables obligatoires conformes / livrables obligatoires. « Terminé » n'est jamais
 * enregistré : un nouveau dépôt qui n'est pas conforme l'annule donc aussitôt.
 */
export function progression(profil: ProfilPedagogique, etats: EtatLivrable[]) {
  const toutes = cartesKanban(profil, etats);
  const cartes = toutes.filter((c) => c.livrable.obligatoire);
  const compte = (etat: EtatKanban) => cartes.filter((c) => c.etat === etat).length;
  const total = cartes.length;
  const conformes = compte("conforme");
  const restantes = cartes.filter((c) => c.etat !== "conforme");
  return {
    total,
    conformes,
    pourcentage: total > 0 ? Math.round((conformes / total) * 100) : 0,
    aRevoir: compte("a_revoir"),
    deposes: compte("depose"),
    incomplets: cartes.filter((c) => c.incomplet).length,
    aDeposer: compte("a_deposer"),
    commentaires: toutes.reduce((n, c) => n + c.commentaires, 0),
    // Tous les livrables obligatoires et l'ensemble du document sont conformes.
    termine: total > 1 && restantes.length === 0,
    // Il ne manque que le contrôle du document complet.
    resteDocument:
      total > 1 && restantes.length === 1 && restantes[0].livrable.id === LIVRABLE_DOCUMENT,
  };
}

export interface CarteColonne {
  carte: CarteKanban;
  /**
   * Vrai pour le double grisé d'un livrable déjà déposé : la colonne « À déposer » garde en
   * permanence tous les livrables attendus (MAJ.docx) ; l'état réel est dans une autre colonne.
   */
  copie: boolean;
}

/** Cartes affichées dans une colonne du tableau. */
export function cartesDeColonne(cartes: CarteKanban[], colonne: EtatKanban): CarteColonne[] {
  if (colonne === "a_deposer") {
    return cartes.map((carte) => ({ carte, copie: carte.etat !== "a_deposer" }));
  }
  return cartes.filter((c) => c.etat === colonne).map((carte) => ({ carte, copie: false }));
}
