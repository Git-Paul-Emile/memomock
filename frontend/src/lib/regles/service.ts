/**
 * Gestion de « Mes règles » : règles et options créées par l'encadreur, adaptation des options
 * standard. Les règles standard elles-mêmes restent dans le code (bibliotheque.ts) ; on ne
 * stocke que les différences, pour qu'une amélioration de la bibliothèque profite à tous.
 */

import { lieuReglable } from "@/lib/analyse/cibles";
import { apiDelete, apiFind, apiPatch, apiPost } from "@/lib/api";
import type {
  LieuVerification,
  OptionEncadrant,
  PorteeRegle,
  ReglageOption,
  RegleEncadrant,
  RegleId,
  TextesOption,
} from "@/types";

import { optionParId } from "./bibliotheque";
import { construireCatalogue, type RegleCatalogue } from "./catalogue";

export const LIBELLE_MAX = 120;
// Transmise à l'IA comme critère : reste sous la limite de la route /api/ia/analyse.
export const DESCRIPTION_MAX = 800;

export class RegleError extends Error {
  constructor(
    message: string,
    readonly champ: "libelle" | "description" | "cible" | null = null
  ) {
    super(message);
  }
}

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

function verifierLibelle(
  libelle: string,
  autres: { id: string; libelle: string }[],
  id: string | null
): RegleError | null {
  if (!libelle.trim()) return new RegleError("Donnez un nom.", "libelle");
  if (libelle.trim().length > LIBELLE_MAX)
    return new RegleError(`${LIBELLE_MAX} caractères maximum.`, "libelle");
  if (autres.some((a) => a.id !== id && normaliser(a.libelle) === normaliser(libelle)))
    return new RegleError("Ce nom est déjà utilisé.", "libelle");
  return null;
}

/** Contrôles d'une règle créée par l'encadreur (fonction pure). */
export function verifierRegleSaisie(
  donnees: { libelle: string; description: string },
  catalogue: RegleCatalogue[],
  id: string | null = null
): RegleError | null {
  const erreur = verifierLibelle(donnees.libelle, catalogue, id);
  if (erreur) return erreur;
  if (donnees.description.length > DESCRIPTION_MAX)
    return new RegleError(`${DESCRIPTION_MAX} caractères maximum.`, "description");
  return null;
}

/** Contrôles des textes d'une option, standard ou créée (fonction pure). */
export function verifierTextes(
  textes: TextesOption,
  autres: { id: string; libelle: string }[],
  id: string | null = null
): RegleError | null {
  const erreur = verifierLibelle(textes.libelle, autres, id);
  if (erreur) return erreur;
  if (!textes.description.trim()) return new RegleError("Écrivez une description.", "description");
  if (textes.description.length > DESCRIPTION_MAX)
    return new RegleError(`${DESCRIPTION_MAX} caractères maximum.`, "description");
  return null;
}

const nettoyer = (t: TextesOption): TextesOption => ({
  libelle: t.libelle.trim(),
  description: t.description.trim(),
});

export async function chargerCatalogue(encadrantId: string): Promise<RegleCatalogue[]> {
  const [regles, options, reglages] = await Promise.all([
    apiFind<RegleEncadrant>("regles-encadrant", { encadrantId, _sort: "createdAt" }),
    apiFind<OptionEncadrant>("options-encadrant", { encadrantId, _sort: "createdAt" }),
    apiFind<ReglageOption>("reglages-options", { encadrantId }),
  ]);
  return construireCatalogue({ regles, options, reglages });
}

// --- Règles et options créées par l'encadreur --------------------------------------------------

export async function enregistrerRegle(
  encadrantId: string,
  regle: RegleEncadrant | null,
  donnees: { libelle: string; description: string }
): Promise<void> {
  const erreur = verifierRegleSaisie(
    donnees,
    await chargerCatalogue(encadrantId),
    regle?.id ?? null
  );
  if (erreur) throw erreur;
  const maintenant = new Date().toISOString();
  const corps = {
    libelle: donnees.libelle.trim(),
    description: donnees.description.trim(),
    updatedAt: maintenant,
  };
  if (regle) await apiPatch("regles-encadrant", regle.id, corps);
  else await apiPost("regles-encadrant", { ...corps, encadrantId, createdAt: maintenant });
}

/** Supprime une règle créée par l'encadreur, avec ses options. */
export async function supprimerRegle(regle: RegleEncadrant): Promise<void> {
  const options = await apiFind<OptionEncadrant>("options-encadrant", { regleId: regle.id });
  for (const o of options) await apiDelete("options-encadrant", o.id);
  await apiDelete("regles-encadrant", regle.id);
}

export interface DonneesOption extends TextesOption {
  portee: PorteeRegle;
  cible: string | null;
}

export async function enregistrerOption(
  encadrantId: string,
  regleId: RegleId,
  option: OptionEncadrant | null,
  donnees: DonneesOption
): Promise<void> {
  const regle = (await chargerCatalogue(encadrantId)).find((r) => r.id === regleId);
  if (!regle) throw new RegleError("Cette règle n'existe plus.");
  const erreur = verifierTextes(donnees, regle.options, option?.id ?? null);
  if (erreur) throw erreur;
  const maintenant = new Date().toISOString();
  const corps = {
    ...nettoyer(donnees),
    portee: donnees.portee,
    cible: donnees.portee === "partie" ? donnees.cible : null,
    updatedAt: maintenant,
  };
  if (option) await apiPatch("options-encadrant", option.id, corps);
  else
    await apiPost("options-encadrant", { ...corps, encadrantId, regleId, createdAt: maintenant });
}

export function supprimerOption(option: OptionEncadrant): Promise<void> {
  return apiDelete("options-encadrant", option.id);
}

// --- Adaptation des options standard ------------------------------------------------------------

async function regler(
  encadrantId: string,
  optionId: string,
  modifications: Partial<Pick<ReglageOption, "masquee" | "textes" | "parametres" | "lieu">>
): Promise<void> {
  const [existant] = await apiFind<ReglageOption>("reglages-options", { encadrantId, optionId });
  const updatedAt = new Date().toISOString();
  if (existant) {
    await apiPatch("reglages-options", existant.id, { ...modifications, updatedAt });
    return;
  }
  await apiPost("reglages-options", {
    encadrantId,
    optionId,
    masquee: false,
    textes: null,
    parametres: null,
    lieu: null,
    ...modifications,
    updatedAt,
  });
}

/** Retire une règle ou une option standard de la liste de l'encadreur. */
export function supprimerStandard(encadrantId: string, id: string) {
  return regler(encadrantId, id, { masquee: true });
}

/** Remet les règles et options standard supprimées. Renvoie leur nombre. */
export async function restaurerReglesParDefaut(encadrantId: string): Promise<number> {
  const reglages = await apiFind<ReglageOption>("reglages-options", { encadrantId });
  const supprimes = reglages.filter((r) => r.masquee);
  const updatedAt = new Date().toISOString();
  for (const r of supprimes) {
    await apiPatch("reglages-options", r.id, { masquee: false, updatedAt });
  }
  return supprimes.length;
}

/** Change le nom et la description d'une règle standard, pour cet encadreur. */
export async function adapterRegle(
  encadrantId: string,
  regleId: RegleId,
  donnees: TextesOption
): Promise<void> {
  const erreur = verifierRegleSaisie(donnees, await chargerCatalogue(encadrantId), regleId);
  if (erreur) throw erreur;
  const [origine] = construireCatalogue({ regles: [], options: [], reglages: [] }).filter(
    (r) => r.id === regleId
  );
  const propres = nettoyer(donnees);
  const memes = propres.libelle === origine.libelle && propres.description === origine.description;
  await regler(encadrantId, regleId, { textes: memes ? null : propres });
}

/** Enregistre les textes, les valeurs et le lieu par défaut ; ce qui est identique à l'origine est ignoré. */
export async function adapterOption(
  encadrantId: string,
  optionId: string,
  textes: TextesOption,
  parametres: Record<string, string>,
  lieu: LieuVerification | null = null
): Promise<void> {
  const origine = optionParId(optionId);
  if (!origine) throw new RegleError("Option inconnue.");
  const regle = (await chargerCatalogue(encadrantId)).find((r) => r.id === origine.regle)!;
  const erreur = verifierTextes(textes, regle.options, optionId);
  if (erreur) throw erreur;
  if (Array.isArray(lieu) && lieu.length === 0)
    throw new RegleError("Choisissez au moins une page où vérifier cette option.");
  const propres = nettoyer(textes);
  const memesTextes =
    propres.libelle === origine.libelle && propres.description === origine.description;
  const defauts: Record<string, string> = {};
  for (const p of origine.parametres ?? []) {
    const v = parametres[p.cle];
    if (v && v !== p.defaut && p.choix.some((c) => c.valeur === v)) defauts[p.cle] = v;
  }
  if (Number(defauts.min ?? 0) > Number(defauts.max ?? Infinity))
    throw new RegleError("Le minimum dépasse le maximum.");
  await regler(encadrantId, optionId, {
    textes: memesTextes ? null : propres,
    parametres: Object.keys(defauts).length > 0 ? defauts : null,
    lieu: lieuReglable(origine) ? lieu : null,
  });
}

/** Rétablit les textes et valeurs d'origine d'une règle ou d'une option standard. */
export function reinitialiserStandard(encadrantId: string, id: string) {
  return regler(encadrantId, id, { textes: null, parametres: null, lieu: null });
}
