/**
 * Dates limites des livrables, fixées par l'encadreur pour une classe (et non pour un profil, que
 * plusieurs classes peuvent partager). Une date passée n'empêche jamais de déposer. Fonctions pures.
 *
 * Une date est un jour « AAAA-MM-JJ », sans heure : le dépôt est à l'heure jusqu'à la fin de ce
 * jour, à l'heure locale de la personne.
 */

import type { CarteKanban } from "@/lib/analyse/kanban";
import { avecChapitres, livrablesSuivis } from "@/lib/regles/profil";
import { formatDate } from "@/lib/utils";
import type { Classe, LivrableProfil, ProfilPedagogique } from "@/types";

type Calendrier = Classe["echeances"];

/**
 * Clé d'un livrable dans le calendrier. Un chapitre est désigné par son numéro : en plan libre,
 * chaque étudiant a les siens, mais la date du « chapitre 2 » vaut pour tous.
 */
export const cleEcheance = (livrable: Pick<LivrableProfil, "id" | "chapitre">) =>
  livrable.chapitre ? `chapitre-${livrable.chapitre}` : livrable.id;

export interface LigneCalendrier {
  cle: string;
  nom: string;
  precision: string | null;
}

/** Livrables auxquels l'encadreur peut donner une date, dans l'ordre du document. */
export function lignesCalendrier(profil: ProfilPedagogique): LigneCalendrier[] {
  const { plan } = profil;
  const parties =
    plan?.type === "impose"
      ? plan.parties
      : Array.from({ length: plan?.max ?? 0 }, (_, i) => ({ id: `c${i}`, titre: "" }));
  return livrablesSuivis(avecChapitres(profil, parties)).map((l) => ({
    cle: cleEcheance(l),
    nom: l.chapitre ? `Chapitre ${l.chapitre}${l.nom ? ` : ${l.nom}` : ""}` : l.nom,
    precision:
      l.chapitre && plan?.type === "libre" && l.chapitre > plan.min
        ? "Si l'étudiant en a prévu autant"
        : l.obligatoire
          ? null
          : "Facultatif",
  }));
}

export const echeanceDe = (
  calendrier: Calendrier,
  livrable: Pick<LivrableProfil, "id" | "chapitre">
): string | null => calendrier?.[cleEcheance(livrable)] ?? null;

/** Jour local au format « AAAA-MM-JJ » (`toISOString` donnerait le jour à Greenwich). */
export function jourLocal(date = new Date()): string {
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** Nombre de jours de `debut` à `fin`, sans effet du changement d'heure. */
export const ecartEnJours = (debut: string, fin: string) =>
  Math.round((Date.parse(`${fin}T00:00Z`) - Date.parse(`${debut}T00:00Z`)) / 86_400_000);

/** « 12 janv. 2027 » : la date est lue comme un jour local. */
export const formatJour = (jour: string) => formatDate(new Date(`${jour}T00:00`));

/** « aujourd'hui », « demain », « dans 5 jours », « passée ». */
export function delai(jour: string, aujourdhui = jourLocal()): string {
  const n = ecartEnJours(aujourdhui, jour);
  if (n < 0) return "passée";
  return n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`;
}

/**
 * En retard : rien n'est déposé alors que la date est passée. Un livrable « À revoir » a été rendu ;
 * un livrable facultatif n'est pas exigé.
 */
export const estEnRetard = (
  carte: Pick<CarteKanban, "livrable" | "etat">,
  date: string | null,
  aujourdhui = jourLocal()
) => date !== null && date < aujourdhui && carte.etat === "a_deposer" && carte.livrable.obligatoire;

/** Livrables en retard, et prochain livrable obligatoire à déposer (le plus proche dans le temps). */
export function pointCalendrier(
  cartes: Pick<CarteKanban, "livrable" | "etat">[],
  calendrier: Calendrier,
  aujourdhui = jourLocal()
) {
  const datees = cartes.flatMap((carte) => {
    const date = echeanceDe(calendrier, carte.livrable);
    return date && carte.etat === "a_deposer" && carte.livrable.obligatoire
      ? [{ livrable: carte.livrable, date }]
      : [];
  });
  const [prochaine] = datees
    .filter((d) => d.date >= aujourdhui)
    // Tri stable : à date égale, l'ordre du document est gardé.
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    retards: datees.filter((d) => d.date < aujourdhui).map((d) => d.livrable),
    prochaine: prochaine ?? null,
  };
}

/** Dates saisies, limitées aux livrables affichés ; une date vide est retirée. */
export function calendrierDepuisSaisie(
  saisie: Record<string, string>,
  lignes: Pick<LigneCalendrier, "cle">[]
): Record<string, string> {
  return Object.fromEntries(
    lignes.flatMap(({ cle }) => (saisie[cle] ? [[cle, saisie[cle]] as const] : []))
  );
}
