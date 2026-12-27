/**
 * Gestion des pages standard d'un encadreur (création, modification, suppression,
 * restauration des pages par défaut).
 */

import { apiDelete, apiFind, apiPatch, apiPost } from "@/lib/api";
import type { PageStandard } from "@/types";

import { CORPS_DU_TEXTE, pagesACreer } from "./bibliotheque";

export class PageError extends Error {
  constructor(
    message: string,
    readonly champ: "titre" | "categorie" | "description" | null = null
  ) {
    super(message);
  }
}

export interface DonneesPage {
  categorie: string;
  titre: string;
  description: string;
  obligatoireParDefaut: boolean;
}

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// Une page portant l'un de ces titres ferait double emploi avec le livrable du corps du texte.
const TITRES_DU_CORPS = new Set(
  ["Développement", "Corps du texte", CORPS_DU_TEXTE.titre].map(normaliser)
);

/** Contrôles d'une page saisie (fonction pure). */
export function verifierPage(
  donnees: DonneesPage,
  autres: Pick<PageStandard, "id" | "titre">[],
  idModifie: string | null = null
): PageError | null {
  const titre = donnees.titre.trim();
  if (!titre) return new PageError("Donnez un titre à la page.", "titre");
  if (titre.length > 120) return new PageError("120 caractères maximum.", "titre");
  if (!donnees.categorie.trim()) return new PageError("Indiquez une catégorie.", "categorie");
  if (donnees.description.length > 600)
    return new PageError("600 caractères maximum.", "description");
  if (TITRES_DU_CORPS.has(normaliser(titre))) {
    return new PageError("Le corps du texte est déjà ajouté à chaque profil.", "titre");
  }
  if (autres.some((p) => p.id !== idModifie && normaliser(p.titre) === normaliser(titre))) {
    return new PageError("Une page porte déjà ce titre.", "titre");
  }
  return null;
}

export async function chargerPages(encadrantId: string): Promise<PageStandard[]> {
  const pages = await apiFind<PageStandard>("pages-standard", { encadrantId, _sort: "ordre" });
  // Les comptes créés auparavant ont encore « Développement » parmi leurs pages.
  return pages.filter((p) => p.modele !== CORPS_DU_TEXTE.modele);
}

/** Crée les pages de la bibliothèque manquantes (à l'inscription, ou « Restaurer »). */
export async function restaurerPagesParDefaut(encadrantId: string): Promise<number> {
  const existantes = await chargerPages(encadrantId);
  const nouvelles = pagesACreer(encadrantId, existantes);
  const maintenant = new Date().toISOString();
  for (const page of nouvelles) {
    await apiPost<PageStandard>("pages-standard", {
      ...page,
      createdAt: maintenant,
      updatedAt: maintenant,
    });
  }
  return nouvelles.length;
}

export async function creerPage(encadrantId: string, donnees: DonneesPage): Promise<PageStandard> {
  const existantes = await chargerPages(encadrantId);
  const erreur = verifierPage(donnees, existantes);
  if (erreur) throw erreur;
  const maintenant = new Date().toISOString();
  return apiPost<PageStandard>("pages-standard", {
    encadrantId,
    categorie: donnees.categorie.trim(),
    titre: donnees.titre.trim(),
    description: donnees.description.trim(),
    modele: null,
    obligatoireParDefaut: donnees.obligatoireParDefaut,
    ordre: Math.max(-1, ...existantes.map((p) => p.ordre)) + 1,
    createdAt: maintenant,
    updatedAt: maintenant,
  });
}

export async function modifierPage(
  page: PageStandard,
  donnees: DonneesPage
): Promise<PageStandard> {
  const existantes = await chargerPages(page.encadrantId);
  const erreur = verifierPage(donnees, existantes, page.id);
  if (erreur) throw erreur;
  return apiPatch<PageStandard>("pages-standard", page.id, {
    categorie: donnees.categorie.trim(),
    titre: donnees.titre.trim(),
    description: donnees.description.trim(),
    obligatoireParDefaut: donnees.obligatoireParDefaut,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Supprime une page. Les profils qui l'utilisent gardent leur copie du livrable : un profil
 * déjà utilisé par des dépôts n'est donc pas affecté.
 */
export function supprimerPage(page: PageStandard): Promise<void> {
  return apiDelete("pages-standard", page.id);
}
