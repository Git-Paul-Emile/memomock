/**
 * Mise à jour automatique du Kanban (MVP, partie 4). L'encadreur ne valide rien manuellement :
 * l'analyse fixe directement l'état de chaque livrable.
 *
 * Transitions retenues (le MVP les laisse « à formaliser ») :
 *  - À déposer → Déposé : un dépôt couvre le livrable (dépôt partiel de ce livrable, ou dépôt
 *    complet pour tous les livrables) ;
 *  - Déposé → À revoir : l'analyse relève au moins une règle non respectée sur ce livrable ;
 *  - Déposé → Conforme : aucune règle évaluée n'est enfreinte sur ce livrable (les règles « non
 *    évaluées » ne bloquent pas, mais restent affichées) ;
 *  - dépôt complet où la partie est introuvable → À déposer.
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
  analyseId: string | null
): EtatLivrable {
  return {
    id: idEtat(etudiantId, livrableId),
    etudiantId,
    livrableId,
    etat,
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
    const enErreur = analyse.resultats.some(
      (r) => r.livrableId === livrableId && r.statut === "non_respectee"
    );
    return nouvelEtat(
      depot.etudiantId,
      livrableId,
      enErreur ? "a_revoir" : "conforme",
      depot.id,
      analyse.id
    );
  });
}

export interface CarteKanban {
  livrable: LivrableProfil;
  etat: EtatKanban;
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
      depotId: e?.depotId ?? null,
      analyseId: e?.analyseId ?? null,
      updatedAt: e?.updatedAt ?? null,
    };
  });
}

/** Avancement : livrables obligatoires conformes / livrables obligatoires. */
export function progression(profil: ProfilPedagogique, etats: EtatLivrable[]) {
  const cartes = cartesKanban(profil, etats).filter((c) => c.livrable.obligatoire);
  const compte = (etat: EtatKanban) => cartes.filter((c) => c.etat === etat).length;
  return {
    total: cartes.length,
    conformes: compte("conforme"),
    aRevoir: compte("a_revoir"),
    deposes: compte("depose"),
    aDeposer: compte("a_deposer"),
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
