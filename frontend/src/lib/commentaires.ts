/**
 * Commentaires de l'encadreur sur un passage précis d'un texte déposé.
 *
 * Un commentaire reste attaché à son passage : si l'étudiant dépose une nouvelle version sans le
 * modifier, il est reporté dans cette version. Tant qu'il est à traiter, son livrable est « À
 * revoir », même si l'IA l'a jugé conforme. L'état donné par l'IA, lui, n'est jamais modifié : les
 * deux sont combinés à l'affichage (`etatsAvecCommentaires`).
 */

import { apiDelete, apiFind, apiPatch, apiPost } from "@/lib/api";
import { LIVRABLE_DOCUMENT, type Commentaire, type Depot, type EtatLivrable } from "@/types";

export const COMMENTAIRE_MAX = 1000;
export const PASSAGE_MAX = 1500;
/** Longueur du texte voisin, gardé pour reconnaître un passage qui se répète. */
const CONTEXTE = 60;
const CONTEXTE_MIN = 15;

export class CommentaireError extends Error {}

export interface Passage {
  debut: number;
  fin: number;
}

/** Sans espaces aux extrémités ; null s'il ne reste rien à commenter. */
export function ajusterPassage(texte: string, { debut, fin }: Passage): Passage | null {
  const brut = texte.slice(debut, fin);
  const d = debut + (brut.length - brut.trimStart().length);
  const f = debut + brut.trimEnd().length;
  return /[\p{L}\p{N}]/u.test(texte.slice(d, f)) ? { debut: d, fin: f } : null;
}

const unifier = (s: string) => s.replace(/\s+/g, " ").trim();

/** Toutes les positions d'un passage, sans tenir compte des différences d'espaces. */
function occurrences(texte: string, passage: string): Passage[] {
  const mots = unifier(passage)
    .split(" ")
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return [...texte.matchAll(new RegExp(mots.join("\\s+"), "g"))].map((m) => ({
    debut: m.index,
    fin: m.index + m[0].length,
  }));
}

/** Nombre de caractères communs aux deux textes, en partant du passage. */
function ressemblance(a: string, b: string, versLaGauche: boolean): number {
  const [x, y] = [unifier(a), unifier(b)].map((s) => (versLaGauche ? [...s].reverse() : [...s]));
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n;
}

type Repere = Pick<Commentaire, "passage" | "avant" | "apres" | "repete">;

/**
 * Position du passage commenté dans une autre version, ou null s'il a été modifié. Un passage qui
 * se répétait n'est reconnu que si le texte voisin, avant et après, est le même.
 */
export function retrouverPassage(texte: string, repere: Repere): Passage | null {
  const candidats = occurrences(texte, repere.passage);
  if (candidats.length === 0) return null;
  if (candidats.length === 1 && !repere.repete) return candidats[0];
  // Des deux côtés : sinon, un passage corrigé serait confondu avec son double, plus loin.
  const semblable = (a: string, b: string, versLaGauche: boolean) => {
    const n = ressemblance(a, b, versLaGauche);
    return n >= Math.min(CONTEXTE_MIN, unifier(b).length) ? n : -Infinity;
  };
  const notes = candidats.map((c) => {
    const avant = texte.slice(Math.max(0, c.debut - CONTEXTE), c.debut);
    const apres = texte.slice(c.fin, c.fin + CONTEXTE);
    return semblable(avant, repere.avant, true) + semblable(apres, repere.apres, false);
  });
  const meilleure = Math.max(...notes);
  return meilleure >= 0 ? candidats[notes.indexOf(meilleure)] : null;
}

/** Position du commentaire dans une version, ou null s'il ne la concerne pas. */
export function positionDans(commentaire: Commentaire, depotId: string): Passage | null {
  if (commentaire.position?.depotId === depotId) return commentaire.position;
  return commentaire.depotId === depotId
    ? { debut: commentaire.debut, fin: commentaire.fin }
    : null;
}

/** À traiter : le passage figure encore, inchangé, dans la version courante du livrable. */
export const estATraiter = (
  commentaire: Pick<Commentaire, "livrableId" | "position">,
  etats: Pick<EtatLivrable, "livrableId" | "depotId">[]
) =>
  commentaire.position !== null &&
  etats.some(
    (e) => e.livrableId === commentaire.livrableId && e.depotId === commentaire.position!.depotId
  );

/** États du Kanban, où un livrable avec un commentaire à traiter devient « À revoir ». */
export function etatsAvecCommentaires(
  etats: EtatLivrable[],
  commentaires: Commentaire[]
): EtatLivrable[] {
  return etats.map((e) => {
    const n = commentaires.filter((c) => estATraiter(c, [e])).length;
    return n === 0 || e.etat === "a_deposer"
      ? e
      : { ...e, etat: "a_revoir" as const, incomplet: false, commentaires: n };
  });
}

function verifierTexte(texte: string): string {
  const propre = texte.trim();
  if (!propre) throw new CommentaireError("Écrivez votre commentaire.");
  if (propre.length > COMMENTAIRE_MAX)
    throw new CommentaireError(`Le commentaire dépasse ${COMMENTAIRE_MAX} caractères.`);
  return propre;
}

export async function ajouterCommentaire(demande: {
  encadrantId: string;
  depot: Pick<Depot, "id" | "numero" | "etudiantId">;
  livrableId: string;
  texteDepot: string;
  passage: Passage;
  texte: string;
}): Promise<Commentaire> {
  const { depot, livrableId, texteDepot } = demande;
  const texte = verifierTexte(demande.texte);
  const p = ajusterPassage(texteDepot, demande.passage);
  if (!p) throw new CommentaireError("Sélectionnez un passage du texte.");
  const passage = texteDepot.slice(p.debut, p.fin);
  if (passage.length > PASSAGE_MAX)
    throw new CommentaireError("Ce passage est trop long : sélectionnez la partie à corriger.");
  // Relu maintenant : l'étudiant a pu déposer une nouvelle version pendant la lecture.
  const [etat] = await apiFind<EtatLivrable>("etats-livrables", {
    etudiantId: depot.etudiantId,
    livrableId,
  });
  if (etat?.depotId !== depot.id || etat.etat === "a_deposer")
    throw new CommentaireError(
      "L'étudiant a déposé une version plus récente : ouvrez-la pour la commenter."
    );
  return apiPost<Commentaire>("commentaires", {
    etudiantId: depot.etudiantId,
    encadrantId: demande.encadrantId,
    livrableId,
    depotId: depot.id,
    version: depot.numero,
    ...p,
    passage,
    avant: texteDepot.slice(Math.max(0, p.debut - CONTEXTE), p.debut),
    apres: texteDepot.slice(p.fin, p.fin + CONTEXTE),
    repete: occurrences(texteDepot, passage).length > 1,
    position: { depotId: depot.id, ...p },
    texte,
    updatedAt: new Date().toISOString(),
  });
}

export const modifierCommentaire = async (id: string, texte: string) =>
  apiPatch<Commentaire>("commentaires", id, {
    texte: verifierTexte(texte),
    updatedAt: new Date().toISOString(),
  });

export const supprimerCommentaire = (id: string) => apiDelete("commentaires", id);

/**
 * Après un dépôt : reporte dans la nouvelle version les commentaires des livrables déposés. Celui
 * dont le passage a été modifié n'a plus de position ; il reste dans l'historique.
 */
export async function reporterCommentaires(
  depot: Pick<Depot, "id" | "etudiantId" | "type" | "livrableId">,
  texte: string
): Promise<void> {
  const commentaires = await apiFind<Commentaire>("commentaires", {
    etudiantId: depot.etudiantId,
  });
  for (const c of commentaires) {
    const concerne = depot.type === "complet" || c.livrableId === depot.livrableId;
    if (!c.position || !concerne) continue;
    const p = retrouverPassage(texte, c);
    await apiPatch<Commentaire>("commentaires", c.id, {
      position: p && { depotId: depot.id, ...p },
    });
  }
}

/** Parties d'un dépôt que l'on peut lire et commenter une à une, puis l'ensemble. */
export function partiesALire(
  depot: Pick<Depot, "type" | "livrableId">,
  longueur: number,
  sections: { livrableId: string; trouvee: boolean; debut: number; fin: number }[],
  livrableIds: string[]
): (Passage & { livrableId: string })[] {
  if (depot.type === "partiel")
    return [{ livrableId: depot.livrableId ?? "", debut: 0, fin: longueur }];
  const suivis = new Set(livrableIds);
  return [
    ...sections
      .filter((s) => s.trouvee && suivis.has(s.livrableId))
      .sort((a, b) => a.debut - b.debut)
      .map(({ livrableId, debut, fin }) => ({ livrableId, debut, fin })),
    { livrableId: LIVRABLE_DOCUMENT, debut: 0, fin: longueur },
  ];
}
