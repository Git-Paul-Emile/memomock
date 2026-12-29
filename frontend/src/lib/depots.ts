/**
 * Dépôts et suivi (sous-système 3 du MVP) : réception d'une version, déclenchement de l'analyse
 * IA, mise à jour automatique du Kanban, conservation d'un historique borné.
 */

import { apiDelete, apiFind, apiGet, apiPatch, apiPost } from "@/lib/api";
import { SIGNE_DE_VIE_MS, avecStatutReel } from "@/lib/analyse/activite-analyse";
import {
  MESSAGE_FORMAT,
  aExtensionDocx,
  aSignatureDocx,
  extraireContenu,
} from "@/lib/analyse/extraction";
import { etatDocumentDepasse, etatsApresAnalyse, etatsApresDepot } from "@/lib/analyse/kanban";
import { analyserDepot } from "@/lib/analyse/moteur";
import { texteComparable, type VersionEvaluee } from "@/lib/analyse/parties-inchangees";
import { CommentaireError, preparerReport, type ReponseDepot } from "@/lib/commentaires";
import { chapitresDuMemoire, chargerMemoire, erreursMemoire, profilDuMemoire } from "@/lib/memoire";
import { analyserAvecIa } from "@/lib/ia/client";
import { enregistrerFichier, supprimerFichier } from "@/lib/stockage-fichiers";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type AncienDepot,
  type ContenuDepot,
  type Depot,
  type EtatLivrable,
  type Memoire,
  type Niveau,
  type ProfilPedagogique,
  type TypeDepot,
} from "@/types";

/**
 * Nombre de versions récentes conservées par étudiant. Une version plus ancienne est gardée tant
 * qu'elle détermine encore l'état d'un livrable dans le Kanban.
 */
export const MAX_VERSIONS = 10;

const MO = 1024 * 1024;
/** Poids maximal d'un fichier selon le niveau (MVP, point 7.1). */
export const TAILLE_MAX_PAR_NIVEAU: Record<Niveau, number> = {
  licence: 10 * MO,
  master: 20 * MO,
  doctorat: 50 * MO,
};

export class DepotError extends Error {}

export async function verifierFichier(fichier: File, niveau: Niveau): Promise<void> {
  if (!aExtensionDocx(fichier.name)) throw new DepotError(`Format non accepté. ${MESSAGE_FORMAT}`);
  if (fichier.size === 0) throw new DepotError("Le fichier est vide.");
  const max = TAILLE_MAX_PAR_NIVEAU[niveau];
  if (fichier.size > max) {
    throw new DepotError(
      `Le fichier dépasse la taille maximale autorisée (${max / MO} Mo pour ce niveau).`
    );
  }
  if (!(await aSignatureDocx(fichier))) {
    throw new DepotError(
      "Ce fichier n'est pas un .docx lisible. S'il est protégé par un mot de passe, retirez la protection puis déposez-le à nouveau."
    );
  }
}

/** Vrai dès qu'un dépôt existe pour ce profil : le profil n'est alors plus modifiable. */
export async function profilVerrouille(profilId: string): Promise<boolean> {
  return (await apiFind<Depot>("depots", { profilId, _limit: 1 })).length > 0;
}

/** Vrai dès qu'un étudiant de la classe a déposé : le profil de la classe est alors figé. */
export async function classeADesDepots(classeId: string): Promise<boolean> {
  return (await apiFind<Depot>("depots", { classeId, _limit: 1 })).length > 0;
}

const etatsDe = (etudiantId: string) => apiFind<EtatLivrable>("etats-livrables", { etudiantId });

/** Crée ou met à jour les états du Kanban (un état par étudiant et par livrable). */
async function enregistrerEtats(etats: EtatLivrable[]) {
  if (etats.length === 0) return;
  const existants = new Set((await etatsDe(etats[0].etudiantId)).map((e) => e.id));
  for (const etat of etats) {
    if (existants.has(etat.id)) await apiPatch<EtatLivrable>("etats-livrables", etat.id, etat);
    else await apiPost<EtatLivrable>("etats-livrables", etat);
  }
}

/** Exécute une analyse en signalant régulièrement qu'elle est toujours active. */
async function avecSignesDeVie<T>(depotId: string, action: () => Promise<T>): Promise<T> {
  const minuterie = setInterval(() => {
    // Un signe manqué est sans conséquence : le suivant prend le relais.
    apiPatch("depots", depotId, { analyseActiveLe: new Date().toISOString() }).catch(() => {});
  }, SIGNE_DE_VIE_MS);
  try {
    return await action();
  } finally {
    clearInterval(minuterie);
  }
}

const calculer = (
  depot: Depot,
  profil: ProfilPedagogique,
  texte: string,
  theme: string | undefined,
  versions?: Map<string, VersionEvaluee>
) =>
  avecSignesDeVie(depot.id, () =>
    analyserDepot({ depot, texte, profil, theme, versions }, analyserAvecIa)
  );

type ResultatAnalyse = Awaited<ReturnType<typeof calculer>>;

/**
 * Enregistre l'analyse d'un dépôt et met à jour le Kanban, uniquement pour les livrables dont ce
 * dépôt est toujours la version courante : une version plus récente ne doit pas être écrasée.
 */
async function enregistrerAnalyse(
  depot: Depot,
  profil: ProfilPedagogique,
  resultat: ResultatAnalyse
): Promise<Depot> {
  // L'encadreur a pu supprimer l'étudiant pendant l'analyse : rien ne doit alors être recréé.
  await apiGet<Depot>("depots", depot.id);
  const analyse = await apiPost<Analyse>("analyses", {
    depotId: depot.id,
    etudiantId: depot.etudiantId,
    ...resultat,
  });
  const majDepot = await apiPatch<Depot>("depots", depot.id, {
    statutAnalyse: "terminee",
    analyseId: analyse.id,
  });
  const courants = new Set(
    (await etatsDe(depot.etudiantId)).filter((e) => e.depotId === depot.id).map((e) => e.id)
  );
  await enregistrerEtats(
    etatsApresAnalyse(profil, depot, analyse).filter((e) => courants.has(e.id))
  );
  return majDepot;
}

/** Garde la date et le contenu (noms des parties) d'une version avant de la supprimer. */
async function garderTrace(depot: Depot) {
  const memoire = await chargerMemoire(depot.etudiantId);
  if (!memoire || memoire.anciensDepots?.some((d) => d.numero === depot.numero)) return;
  const analyse = depot.analyseId
    ? await apiGet<Analyse>("analyses", depot.analyseId).catch(() => null)
    : null;
  const { numero, type, livrableId, createdAt } = depot;
  const trace: AncienDepot = {
    numero,
    type,
    livrableId,
    createdAt,
    livrableIds: livrableId
      ? [livrableId]
      : (analyse?.sections ?? []).filter((s) => s.trouvee).map((s) => s.livrableId),
  };
  await apiPatch<Memoire>("memoires", memoire.id, {
    anciensDepots: [...(memoire.anciensDepots ?? []), trace],
  });
}

/** Supprime les versions trop anciennes, sauf celles que le Kanban affiche encore. */
async function purgerVersions(etudiantId: string) {
  const [depots, etats] = await Promise.all([
    apiFind<Depot>("depots", { etudiantId, _sort: "numero", _order: "asc" }),
    etatsDe(etudiantId),
  ]);
  const utilises = new Set(etats.map((e) => e.depotId));
  const enTrop = depots
    .slice(0, Math.max(0, depots.length - MAX_VERSIONS))
    .filter((d) => !utilises.has(d.id));
  for (const ancien of enTrop) {
    await garderTrace(ancien);
    if (ancien.analyseId) await apiDelete("analyses", ancien.analyseId);
    await apiDelete("contenus-depots", ancien.id);
    await apiDelete("depots", ancien.id);
    await supprimerFichier(ancien.id);
  }
}

/** Dernière version évaluée de chaque livrable : son texte et les résultats de son analyse. */
async function versionsEvaluees(
  profil: ProfilPedagogique,
  memoire: Memoire,
  depots: Depot[]
): Promise<Map<string, VersionEvaluee>> {
  const etats = (await etatsDe(memoire.etudiantId)).filter((e) => e.analyseId);
  const utiles = depots.filter((d) => etats.some((e) => e.depotId === d.id));
  const charges = await Promise.all(
    utiles.map(async (depot) => ({
      depot,
      texte: (await apiGet<ContenuDepot>("contenus-depots", depot.id)).texte,
      analyse: await apiGet<Analyse>("analyses", depot.analyseId!),
    }))
  );
  const versions = new Map<string, VersionEvaluee>();
  for (const etat of etats) {
    const source = charges.find((c) => c.depot.id === etat.depotId);
    const livrable = profil.livrables.find((l) => l.id === etat.livrableId);
    const section = source?.analyse.sections.find(
      (s) => s.livrableId === etat.livrableId && s.trouvee
    );
    if (!source || !livrable || !section) continue;
    const { depot, analyse, texte } = source;
    const titre = depot.parties?.find((p) => p.id === livrable.id)?.titre;
    versions.set(livrable.id, {
      texte: texte.slice(section.debut, section.fin),
      resultats: analyse.resultats.filter((r) => r.livrableId === livrable.id),
      memeSujet: depot.theme === memoire.theme && (!livrable.chapitre || titre === livrable.nom),
    });
  }
  return versions;
}

/**
 * Vrai si cette partie, déposée seule, diffère de celle du dernier document complet accepté. Un
 * document encore « À revoir » n'est pas concerné : il est de toute façon à redéposer.
 */
async function depasseLeDocument(etudiantId: string, livrableId: string, texte: string) {
  const etat = (await etatsDe(etudiantId)).find((e) => e.livrableId === LIVRABLE_DOCUMENT);
  if (!etat?.analyseId || !etat.depotId || etat.etat === "a_revoir") return false;
  const [analyse, contenu] = await Promise.all([
    apiGet<Analyse>("analyses", etat.analyseId),
    apiGet<ContenuDepot>("contenus-depots", etat.depotId),
  ]);
  const section = analyse.sections.find((s) => s.livrableId === livrableId && s.trouvee);
  return (
    !section ||
    texteComparable(contenu.texte.slice(section.debut, section.fin)) !== texteComparable(texte)
  );
}

export interface DemandeDepot {
  etudiantId: string;
  classeId: string;
  profil: ProfilPedagogique;
  fichier: File;
  type: TypeDepot;
  livrableId: string | null;
  // Commentaires de l'encadreur traités dans cette version.
  reponses?: ReponseDepot[];
}

export async function deposer(demande: DemandeDepot): Promise<Depot> {
  const { fichier, type } = demande;
  // Relu maintenant : le plan a pu changer dans un autre onglet.
  const memoire = await chargerMemoire(demande.etudiantId);
  const [manque] = erreursMemoire(demande.profil, memoire);
  if (manque)
    throw new DepotError(`Complétez votre thème et votre plan avant de déposer. ${manque}`);
  const profil = profilDuMemoire(demande.profil, memoire);
  const parties = chapitresDuMemoire(profil, memoire);
  if (type === "partiel" && !profil.livrables.some((l) => l.id === demande.livrableId)) {
    throw new DepotError(
      "Sélectionnez le livrable concerné par ce dépôt partiel. S'il manque dans la liste, rechargez la page."
    );
  }
  await verifierFichier(fichier, profil.niveau);
  const contenu = await extraireContenu(fichier);

  const precedents = await apiFind<Depot>("depots", { etudiantId: demande.etudiantId });
  const numero = Math.max(0, ...precedents.map((d) => d.numero)) + 1;

  // À lire avant de poser les nouveaux états, qui effacent le lien vers ces évaluations.
  const versions =
    type === "complet" && memoire
      ? await versionsEvaluees(profil, memoire, precedents).catch(() => undefined)
      : undefined;

  const reporter = await preparerReport(
    { etudiantId: demande.etudiantId, type, livrableId: demande.livrableId },
    contenu.texte,
    demande.reponses ?? []
  ).catch((err: unknown) => {
    throw err instanceof CommentaireError ? new DepotError(err.message) : err;
  });
  const documentDepasse =
    type === "partiel" &&
    (await depasseLeDocument(demande.etudiantId, demande.livrableId!, contenu.texte));

  const depot = await apiPost<Depot>("depots", {
    etudiantId: demande.etudiantId,
    classeId: demande.classeId,
    profilId: profil.id,
    numero,
    type,
    livrableId: type === "partiel" ? demande.livrableId : null,
    ...(parties.length > 0 ? { parties } : {}),
    theme: memoire?.theme,
    nomFichier: fichier.name,
    tailleOctets: fichier.size,
    format: "docx",
    miseEnForme: contenu.miseEnForme,
    statutAnalyse: "en_cours",
    analyseActiveLe: new Date().toISOString(),
    analyseId: null,
  });
  await apiPost<ContenuDepot>("contenus-depots", { id: depot.id, texte: contenu.texte });
  await enregistrerFichier(depot.id, fichier).catch(() => undefined);
  await reporter(depot);
  await enregistrerEtats([
    ...etatsApresDepot(profil, depot),
    ...(documentDepasse ? [etatDocumentDepasse(depot.etudiantId, depot.id)] : []),
  ]);

  let final: Depot;
  try {
    final = await enregistrerAnalyse(
      depot,
      profil,
      await calculer(depot, profil, contenu.texte, memoire?.theme, versions)
    );
  } catch {
    final = await apiPatch<Depot>("depots", depot.id, { statutAnalyse: "echec" });
  }
  await purgerVersions(demande.etudiantId);
  return final;
}

/** Un dépôt Word peut être réanalysé tant qu'il détermine l'état d'au moins un livrable. */
export function peutEtreRelance(
  depot: Pick<Depot, "id" | "statutAnalyse" | "format">,
  etats: Pick<EtatLivrable, "depotId">[]
): boolean {
  return (
    depot.format === "docx" &&
    depot.statutAnalyse !== "en_cours" &&
    etats.some((e) => e.depotId === depot.id)
  );
}

const nbNonEvaluees = (analyse: Pick<Analyse, "resultats">) =>
  analyse.resultats.filter((r) => r.statut === "non_evaluee").length;

/**
 * Relance l'analyse d'un dépôt (échec, interruption, vérification incomplète). L'analyse
 * précédente n'est remplacée que par une analyse au moins aussi complète : relancer pendant une
 * panne de l'IA ne fait pas perdre un résultat déjà obtenu.
 */
export async function relancerAnalyse(depotId: string): Promise<Depot> {
  const depot = avecStatutReel(await apiGet<Depot>("depots", depotId));
  if (depot.statutAnalyse === "en_cours") throw new DepotError("Une analyse est déjà en cours.");
  if (depot.format !== "docx")
    throw new DepotError(`Un PDF ne peut plus être analysé. ${MESSAGE_FORMAT}`);
  if (!peutEtreRelance(depot, await etatsDe(depot.etudiantId))) {
    throw new DepotError("Cette version a été remplacée : elle ne détermine plus le Kanban.");
  }
  const memoire = await chargerMemoire(depot.etudiantId);
  const profil = profilDuMemoire(
    await apiGet<ProfilPedagogique>("profils", depot.profilId),
    memoire
  );
  const { texte } = await apiGet<ContenuDepot>("contenus-depots", depotId);
  const precedente = depot.analyseId
    ? await apiGet<Analyse>("analyses", depot.analyseId).catch(() => null)
    : null;
  await apiPatch<Depot>("depots", depotId, {
    statutAnalyse: "en_cours",
    analyseActiveLe: new Date().toISOString(),
  });

  try {
    const resultat = await calculer(depot, profil, texte, memoire?.theme);
    if (precedente && nbNonEvaluees(resultat) > nbNonEvaluees(precedente)) {
      throw new DepotError("L'IA est indisponible : l'analyse précédente est conservée.");
    }
    const final = await enregistrerAnalyse(depot, profil, resultat);
    if (precedente) await apiDelete("analyses", precedente.id);
    return final;
  } catch (err) {
    const retabli = await apiPatch<Depot>("depots", depotId, {
      statutAnalyse: precedente ? "terminee" : "echec",
      analyseId: precedente?.id ?? null,
    });
    if (err instanceof DepotError) throw err;
    if (precedente)
      throw new DepotError("La relance a échoué : l'analyse précédente est conservée.");
    return retabli;
  }
}
