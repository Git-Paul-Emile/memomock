/**
 * Dépôts et suivi (sous-système 3 du MVP) : réception d'une version, déclenchement de l'analyse
 * IA, mise à jour automatique du Kanban, conservation d'un historique borné.
 */

import { apiDelete, apiFind, apiGet, apiPatch, apiPost } from "@/lib/api";
import { extraireContenu, formatDuFichier, signatureValide } from "@/lib/analyse/extraction";
import { etatsApresAnalyse, etatsApresDepot } from "@/lib/analyse/kanban";
import { analyserDepot } from "@/lib/analyse/moteur";
import { analyserAvecIa } from "@/lib/ia/client";
import { enregistrerFichier, supprimerFichier } from "@/lib/stockage-fichiers";
import type {
  Analyse,
  ContenuDepot,
  Depot,
  EtatLivrable,
  FormatFichier,
  Niveau,
  ProfilPedagogique,
  TypeDepot,
} from "@/types";

/** Nombre de versions conservées par étudiant ; au-delà, la plus ancienne est supprimée. */
export const MAX_VERSIONS = 10;

const MO = 1024 * 1024;
/** Poids maximal d'un fichier selon le niveau (MVP, point 7.1). */
export const TAILLE_MAX_PAR_NIVEAU: Record<Niveau, number> = {
  licence: 10 * MO,
  master: 20 * MO,
  doctorat: 50 * MO,
};

export class DepotError extends Error {}

export async function verifierFichier(fichier: File, niveau: Niveau): Promise<FormatFichier> {
  const format = formatDuFichier(fichier.name);
  if (!format) throw new DepotError("Format non accepté : déposez un fichier .docx ou .pdf.");
  if (fichier.size === 0) throw new DepotError("Le fichier est vide.");
  const max = TAILLE_MAX_PAR_NIVEAU[niveau];
  if (fichier.size > max) {
    throw new DepotError(
      `Le fichier dépasse la taille maximale autorisée (${max / MO} Mo pour ce niveau).`
    );
  }
  if (!(await signatureValide(fichier, format))) {
    throw new DepotError(
      `Le contenu du fichier ne correspond pas à un ${format === "docx" ? ".docx" : "PDF"}.`
    );
  }
  return format;
}

/** Vrai dès qu'un dépôt existe pour ce profil : le profil n'est alors plus modifiable. */
export async function profilVerrouille(profilId: string): Promise<boolean> {
  return (await apiFind<Depot>("depots", { profilId, _limit: 1 })).length > 0;
}

/** Vrai dès qu'un étudiant de la classe a déposé : le profil de la classe est alors figé. */
export async function classeADesDepots(classeId: string): Promise<boolean> {
  return (await apiFind<Depot>("depots", { classeId, _limit: 1 })).length > 0;
}

/** Crée ou met à jour les états du Kanban (un état par étudiant et par livrable). */
async function enregistrerEtats(etats: EtatLivrable[]) {
  if (etats.length === 0) return;
  const existants = new Set(
    (await apiFind<EtatLivrable>("etats-livrables", { etudiantId: etats[0].etudiantId })).map(
      (e) => e.id
    )
  );
  for (const etat of etats) {
    if (existants.has(etat.id)) await apiPatch<EtatLivrable>("etats-livrables", etat.id, etat);
    else await apiPost<EtatLivrable>("etats-livrables", etat);
  }
}

/** Analyse un dépôt déjà enregistré et met à jour le Kanban. */
export async function analyserEtSuivre(
  depot: Depot,
  profil: ProfilPedagogique,
  texte: string
): Promise<Depot> {
  try {
    const resultat = await analyserDepot({ depot, texte, profil }, analyserAvecIa);
    const analyse = await apiPost<Analyse>("analyses", {
      depotId: depot.id,
      etudiantId: depot.etudiantId,
      ...resultat,
    });
    const majDepot = await apiPatch<Depot>("depots", depot.id, {
      statutAnalyse: "terminee",
      analyseId: analyse.id,
    });
    await enregistrerEtats(etatsApresAnalyse(profil, depot, analyse));
    return majDepot;
  } catch {
    return apiPatch<Depot>("depots", depot.id, { statutAnalyse: "echec" });
  }
}

/** Supprime les versions les plus anciennes au-delà de MAX_VERSIONS. */
async function purgerVersions(etudiantId: string) {
  const depots = await apiFind<Depot>("depots", { etudiantId, _sort: "numero", _order: "asc" });
  const enTrop = depots.slice(0, Math.max(0, depots.length - MAX_VERSIONS));
  for (const ancien of enTrop) {
    if (ancien.analyseId) await apiDelete("analyses", ancien.analyseId);
    await apiDelete("contenus-depots", ancien.id);
    await apiDelete("depots", ancien.id);
    await supprimerFichier(ancien.id);
  }
}

export interface DemandeDepot {
  etudiantId: string;
  classeId: string;
  profil: ProfilPedagogique;
  fichier: File;
  type: TypeDepot;
  livrableId: string | null;
}

export async function deposer(demande: DemandeDepot): Promise<Depot> {
  const { profil, fichier, type } = demande;
  if (type === "partiel" && !profil.livrables.some((l) => l.id === demande.livrableId)) {
    throw new DepotError("Sélectionnez le livrable concerné par ce dépôt partiel.");
  }
  const format = await verifierFichier(fichier, profil.niveau);
  const contenu = await extraireContenu(fichier);

  const precedents = await apiFind<Depot>("depots", { etudiantId: demande.etudiantId });
  const numero = Math.max(0, ...precedents.map((d) => d.numero)) + 1;

  const depot = await apiPost<Depot>("depots", {
    etudiantId: demande.etudiantId,
    classeId: demande.classeId,
    profilId: profil.id,
    numero,
    type,
    livrableId: type === "partiel" ? demande.livrableId : null,
    nomFichier: fichier.name,
    tailleOctets: fichier.size,
    format,
    miseEnForme: contenu.miseEnForme,
    statutAnalyse: "en_cours",
    analyseId: null,
  });
  await apiPost<ContenuDepot>("contenus-depots", { id: depot.id, texte: contenu.texte });
  await enregistrerFichier(depot.id, fichier).catch(() => undefined);
  await enregistrerEtats(etatsApresDepot(profil, depot));

  const final = await analyserEtSuivre(depot, profil, contenu.texte);
  await purgerVersions(demande.etudiantId);
  return final;
}

/** Relance l'analyse d'un dépôt (ex. après un échec ou une indisponibilité de l'IA). */
export async function relancerAnalyse(depotId: string): Promise<Depot> {
  const depot = await apiGet<Depot>("depots", depotId);
  const plusRecents = await apiFind<Depot>("depots", { etudiantId: depot.etudiantId });
  if (plusRecents.some((d) => d.numero > depot.numero)) {
    throw new DepotError(
      "Seule la dernière version peut être réanalysée : elle détermine le Kanban."
    );
  }
  const profil = await apiGet<ProfilPedagogique>("profils", depot.profilId);
  const { texte } = await apiGet<ContenuDepot>("contenus-depots", depotId);
  if (depot.analyseId) await apiDelete("analyses", depot.analyseId);
  const enCours = await apiPatch<Depot>("depots", depotId, {
    statutAnalyse: "en_cours",
    analyseId: null,
  });
  return analyserEtSuivre(enCours, profil, texte);
}
