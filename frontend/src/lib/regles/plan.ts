/**
 * Plan du corps du texte défini dans un profil : libre (chaque étudiant choisit ses parties, dans
 * les limites fixées) ou imposé (mêmes parties pour toute la classe). Fonctions pures.
 */

import type { LivrableProfil, PartiePlan, PlanCorps } from "@/types";

export const PARTIES_MAX = 15;
export const TITRE_PARTIE_MAX = 150;

/**
 * Saisie en cours : les nombres restent du texte (champ vide possible), et les deux types de plan
 * coexistent pour ne rien perdre en passant de l'un à l'autre.
 */
export interface SaisiePlan {
  type: PlanCorps["type"];
  min: string;
  max: string;
  parties: PartiePlan[];
}

const SAISIE_PAR_DEFAUT: SaisiePlan = { type: "libre", min: "2", max: "5", parties: [] };

export function saisieDepuisPlan(plan?: PlanCorps | null): SaisiePlan {
  if (!plan) return SAISIE_PAR_DEFAUT;
  return plan.type === "libre"
    ? { ...SAISIE_PAR_DEFAUT, min: String(plan.min), max: String(plan.max) }
    : { ...SAISIE_PAR_DEFAUT, type: "impose", parties: plan.parties };
}

/**
 * Retire le numéro saisi devant un titre (« Chapitre 2 : », « II. ») : il vient de l'ordre des
 * parties et deviendrait faux après un déplacement. Un titre réduit à son numéro est conservé.
 */
export function nettoyerTitrePartie(titre: string): string {
  const propre = titre.replace(/\s+/g, " ").trim();
  const sansNumero = propre.replace(
    /^(?:(?:chapitre|partie)\s+(?:\d+|[ivx]+)\s*[:.)\-–—]|(?:\d{1,2}|[IVX]+)\s*[.)\-–—:]\s)\s*/i,
    ""
  );
  return sansNumero || propre;
}

export function planDepuisSaisie(saisie: SaisiePlan): PlanCorps {
  // Number("") vaut 0 : un champ vide est donc refusé par `validerPlan`.
  return saisie.type === "libre"
    ? { type: "libre", min: Number(saisie.min), max: Number(saisie.max) }
    : {
        type: "impose",
        parties: saisie.parties.map((p) => ({ ...p, titre: nettoyerTitrePartie(p.titre) })),
      };
}

const cle = (titre: string) =>
  nettoyerTitrePartie(titre)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Titres du document qui ne peuvent pas désigner une partie du corps, même hors du profil.
const TITRES_RESERVES = ["Introduction", "Développement", "Corps du texte", "Conclusion"];

const nombreValide = (n: number) => Number.isInteger(n) && n >= 1 && n <= PARTIES_MAX;

/** Erreurs bloquantes d'un plan (vide = plan valide). */
export function validerPlan(plan: PlanCorps, livrables: Pick<LivrableProfil, "nom">[]): string[] {
  if (plan.type === "libre") {
    if (!nombreValide(plan.min) || !nombreValide(plan.max)) {
      return [
        `Plan du corps : le minimum et le maximum sont des nombres entiers, de 1 à ${PARTIES_MAX}.`,
      ];
    }
    return plan.min > plan.max ? ["Plan du corps : le minimum dépasse le maximum."] : [];
  }

  return plan.parties.length === 0
    ? ["Plan du corps : ajoutez au moins un chapitre."]
    : erreursParties(plan.parties, livrables);
}

/** Erreurs dans une liste de parties : titres vides, en double ou réservés, nombre excessif. */
export function erreursParties(
  parties: PartiePlan[],
  livrables: Pick<LivrableProfil, "nom">[]
): string[] {
  const erreurs: string[] = [];
  if (parties.length > PARTIES_MAX) {
    erreurs.push(`Plan du corps : ${PARTIES_MAX} chapitres au maximum.`);
  }
  const reserves = new Set([...TITRES_RESERVES, ...livrables.map((l) => l.nom)].map(cle));
  const vus = new Map<string, number>();
  parties.forEach((partie, i) => {
    const numero = i + 1;
    const titre = cle(partie.titre);
    if (!titre) {
      erreurs.push(`Plan du corps : donnez un titre au chapitre ${numero}, ou retirez-le.`);
      return;
    }
    if (partie.titre.length > TITRE_PARTIE_MAX) {
      erreurs.push(
        `Plan du corps : le titre du chapitre ${numero} dépasse ${TITRE_PARTIE_MAX} caractères.`
      );
    }
    if (reserves.has(titre)) {
      erreurs.push(
        `Plan du corps : « ${partie.titre} » (chapitre ${numero}) désigne déjà une page du document.`
      );
    }
    const premiere = vus.get(titre);
    if (premiere) {
      erreurs.push(`Plan du corps : les chapitres ${premiere} et ${numero} ont le même titre.`);
    } else {
      vus.set(titre, numero);
    }
  });
  return erreurs;
}

export const pluriel = (n: number) => `${n} chapitre${n > 1 ? "s" : ""}`;

/** Nombre de parties attendu, en clair (« 3 chapitres », « 2 à 5 chapitres »). */
export function nombreDeParties(plan: PlanCorps): string {
  if (plan.type === "impose") return pluriel(plan.parties.length);
  return plan.min === plan.max ? pluriel(plan.min) : `${plan.min} à ${pluriel(plan.max)}`;
}

export const decrirePlan = (plan: PlanCorps) =>
  `Plan ${plan.type === "libre" ? "libre" : "imposé"} : ${nombreDeParties(plan)}`;
