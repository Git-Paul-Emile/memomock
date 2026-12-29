/**
 * Mémoire d'un étudiant : son thème et, en plan libre, les chapitres qu'il a choisis. En plan
 * imposé, les chapitres viennent du profil et ne sont pas recopiés.
 */

import { apiDelete, apiFind, apiPatch, apiPost } from "@/lib/api";
import { etatDocumentDepasse } from "@/lib/analyse/kanban";
import { erreursParties, nettoyerTitrePartie, nombreDeParties } from "@/lib/regles/plan";
import { avecChapitres, livrablesSuivis } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  type EtatLivrable,
  type Memoire,
  type PageGarde,
  type PartiePlan,
  type ProfilPedagogique,
} from "@/types";

export const THEME_MAX = 300;

export type SaisieMemoire = Pick<Memoire, "theme" | "parties">;

export async function chargerMemoire(etudiantId: string): Promise<Memoire | null> {
  return (await apiFind<Memoire>("memoires", { etudiantId }))[0] ?? null;
}

/** Chapitres du mémoire, dans l'ordre. Vide tant que l'étudiant ne les a pas définis. */
export function chapitresDuMemoire(
  profil: Pick<ProfilPedagogique, "plan">,
  memoire: Pick<Memoire, "parties"> | null | undefined
): PartiePlan[] {
  if (!profil.plan) return [];
  return profil.plan.type === "impose" ? profil.plan.parties : (memoire?.parties ?? []);
}

/** Profil de la classe adapté à un étudiant : ses chapitres remplacent le corps du texte. */
export const profilDuMemoire = (
  profil: ProfilPedagogique,
  memoire: Pick<Memoire, "parties"> | null | undefined
) => avecChapitres(profil, chapitresDuMemoire(profil, memoire));

/** Ce qui empêche encore de déposer (vide = l'étudiant peut déposer). */
export function erreursMemoire(
  profil: Pick<ProfilPedagogique, "plan" | "livrables">,
  saisie: SaisieMemoire | null | undefined
): string[] {
  const erreurs: string[] = [];
  const theme = saisie?.theme.trim() ?? "";
  if (!theme) erreurs.push("Indiquez le thème de votre mémoire.");
  if (theme.length > THEME_MAX) erreurs.push(`Thème : ${THEME_MAX} caractères au maximum.`);
  const { plan } = profil;
  if (plan?.type !== "libre") return erreurs;
  const parties = saisie?.parties ?? [];
  if (parties.length < plan.min || parties.length > plan.max) {
    erreurs.push(
      `Plan : ${nombreDeParties(plan)} attendu${plan.max > 1 ? "s" : ""}, ${parties.length} défini${parties.length > 1 ? "s" : ""}.`
    );
  }
  const pages = profil.livrables.filter((l) => !l.chapitre);
  return [...erreurs, ...erreursParties(parties, pages)];
}

/** Informations de la page de garde ; elles n'ont pas d'effet sur le plan ni sur les états. */
export const enregistrerPageGarde = (etudiantId: string, pageGarde: PageGarde) =>
  apiPatch<Memoire>("memoires", etudiantId, {
    pageGarde,
    updatedAt: new Date().toISOString(),
  });

export class MemoireError extends Error {}

/**
 * Enregistre le thème et le plan. Les états du Kanban qui ne correspondent plus à un livrable
 * (chapitre retiré) sont supprimés ; les versions déposées restent dans l'historique.
 */
export async function enregistrerMemoire(
  etudiantId: string,
  profil: ProfilPedagogique,
  saisie: SaisieMemoire
): Promise<void> {
  const propre: SaisieMemoire = {
    theme: saisie.theme.trim().replace(/\s+/g, " "),
    parties:
      profil.plan?.type === "libre"
        ? saisie.parties.map((p) => ({ id: p.id, titre: nettoyerTitrePartie(p.titre) }))
        : [],
  };
  const [erreur] = erreursMemoire(profil, propre);
  if (erreur) throw new MemoireError(erreur);

  const maintenant = new Date().toISOString();
  // Même identifiant que l'étudiant : deux onglets ne peuvent pas créer deux mémoires.
  const precedent = await chargerMemoire(etudiantId);
  if (precedent) {
    await apiPatch<Memoire>("memoires", etudiantId, { ...propre, updatedAt: maintenant });
  } else {
    await apiPost<Memoire>("memoires", {
      id: etudiantId,
      etudiantId,
      ...propre,
      createdAt: maintenant,
      updatedAt: maintenant,
    });
  }

  const suivis = new Set(livrablesSuivis(profilDuMemoire(profil, propre)).map((l) => l.id));
  const etats = await apiFind<EtatLivrable>("etats-livrables", { etudiantId });
  for (const e of etats) if (!suivis.has(e.livrableId)) await apiDelete("etats-livrables", e.id);

  // Le document complet a été contrôlé avec l'ancien thème et l'ancien plan.
  const document = etats.find((e) => e.livrableId === LIVRABLE_DOCUMENT);
  const change =
    precedent?.theme !== propre.theme ||
    JSON.stringify(precedent.parties) !== JSON.stringify(propre.parties);
  if (change && document?.depotId && document.etat === "conforme") {
    await apiPatch<EtatLivrable>("etats-livrables", document.id, {
      ...etatDocumentDepasse(etudiantId, document.depotId),
    });
  }
}
