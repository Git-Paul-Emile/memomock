/**
 * Commentaires de l'encadreur sur un passage précis d'un texte déposé, et leur suivi.
 *
 * Un commentaire est suivi de version en version : son passage est recherché dans chaque nouveau
 * dépôt, même corrigé. Il est à traiter jusqu'à la réponse de l'étudiant (modifier le passage ne
 * suffit pas), et son livrable est alors « À revoir », même si l'IA l'a jugé conforme. Une fois la
 * réponse donnée, plus rien ne bloque l'étudiant : l'encadreur clôt le commentaire ou le rouvre.
 *
 * L'état donné par l'IA n'est jamais modifié : les deux sont combinés à l'affichage
 * (`etatsAvecCommentaires`).
 */

import { apiDelete, apiFind, apiFindParLots, apiGet, apiPatch, apiPost } from "@/lib/api";
import {
  LIVRABLE_DOCUMENT,
  type Commentaire,
  type Depot,
  type EchangeCommentaire,
  type EtatLivrable,
  type ReperePassage,
  type StatutCommentaire,
} from "@/types";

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

/** Repère d'un passage : ce qu'il faut garder pour le retrouver dans une autre version. */
const reperer = (texte: string, { debut, fin }: Passage): ReperePassage => {
  const passage = texte.slice(debut, fin);
  return {
    passage,
    avant: texte.slice(Math.max(0, debut - CONTEXTE), debut),
    apres: texte.slice(fin, fin + CONTEXTE),
    repete: occurrences(texte, passage).length > 1,
  };
};

/**
 * Position du passage inchangé dans une autre version, ou null s'il a été modifié. Un passage qui
 * se répétait n'est reconnu que si le texte voisin, avant et après, est le même.
 */
export function retrouverPassage(texte: string, repere: ReperePassage): Passage | null {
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

/**
 * Passage corrigé : ce qui se trouve maintenant entre le texte qui le précédait et celui qui le
 * suivait. Si ce voisinage a changé aussi, le paragraphe le plus ressemblant ; à défaut, null.
 */
export function retrouverCorrection(texte: string, repere: ReperePassage): Passage | null {
  // Un voisinage coupé à 60 caractères commence ou finit par un mot incomplet : il est écarté.
  const mots = (s: string) => unifier(s).split(" ").filter(Boolean);
  const avant = mots(repere.avant).slice(repere.avant.length === CONTEXTE ? 1 : 0);
  const apres = mots(repere.apres).slice(0, repere.apres.length === CONTEXTE ? -1 : undefined);

  const debut =
    avant.length === 0
      ? 0
      : premiereReussite(avant.length, (n) => {
          const trouves = occurrences(texte, avant.slice(-n).join(" "));
          return trouves.length === 1 ? trouves[0].fin : null;
        });
  if (debut !== null) {
    const fin =
      apres.length === 0
        ? texte.length
        : premiereReussite(apres.length, (n) => {
            const suite = apres.slice(0, n).join(" ");
            return occurrences(texte, suite).find((o) => o.debut >= debut)?.debut ?? null;
          });
    const longueurMax = Math.max(600, repere.passage.length * 4);
    if (fin !== null && fin - debut <= longueurMax) return ajusterPassage(texte, { debut, fin });
  }
  return paragrapheRessemblant(texte, `${repere.avant} ${repere.passage} ${repere.apres}`);
}

/** Essaie avec 8 mots, puis de moins en moins, jusqu'à 3 (ou tous s'il y en a moins). */
function premiereReussite(total: number, essai: (n: number) => number | null): number | null {
  for (let n = Math.min(8, total); n >= Math.min(3, total); n--) {
    const resultat = essai(n);
    if (resultat !== null) return resultat;
  }
  return null;
}

function paragrapheRessemblant(texte: string, modele: string): Passage | null {
  const motsUtiles = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const attendus = motsUtiles(modele);
  if (attendus.size < 4) return null;
  let meilleur: (Passage & { note: number }) | null = null;
  let position = 0;
  for (const ligne of texte.split("\n")) {
    const presents = motsUtiles(ligne);
    const note = [...attendus].filter((m) => presents.has(m)).length / attendus.size;
    if (note >= 0.5 && note > (meilleur?.note ?? 0))
      meilleur = { debut: position, fin: position + ligne.length, note };
    position += ligne.length + 1;
  }
  return meilleur && { debut: meilleur.debut, fin: meilleur.fin };
}

/** Emplacement d'un commentaire dans un nouveau texte, que son passage soit corrigé ou non. */
function suivre(commentaire: Commentaire, texte: string): (Passage & ReperePassage) | null {
  // On part de la dernière version connue du passage : il a pu être déjà corrigé une fois.
  const repere = commentaire.position ?? commentaire;
  const p = retrouverPassage(texte, repere) ?? retrouverCorrection(texte, repere);
  return p && { ...p, ...reperer(texte, p) };
}

/** Dernière forme du passage sur laquelle l'encadreur a demandé une correction. */
const passageDemande = (c: Pick<Commentaire, "passage" | "echanges">) =>
  c.echanges.findLast((e) => e.type === "reouverture" && e.passage)?.passage ?? c.passage;

/** Vrai si le passage a changé (ou disparu) depuis la dernière demande de l'encadreur. */
export const estCorrige = (
  commentaire: Pick<Commentaire, "passage" | "echanges">,
  position: Pick<ReperePassage, "passage"> | null
) => !position || unifier(position.passage) !== unifier(passageDemande(commentaire));

/** Position du commentaire dans une version, ou null s'il n'y a pas d'emplacement. */
export function positionDans(commentaire: Commentaire, depotId: string): Passage | null {
  if (commentaire.position?.depotId === depotId) return commentaire.position;
  return commentaire.depotId === depotId
    ? { debut: commentaire.debut, fin: commentaire.fin }
    : null;
}

export const LIBELLES_STATUT_COMMENTAIRE: Record<StatutCommentaire, string> = {
  ouvert: "À traiter",
  repondu: "Répondu",
  clos: "Clos",
};

/** États du Kanban, où un livrable avec un commentaire à traiter devient « À revoir ». */
export function etatsAvecCommentaires(
  etats: EtatLivrable[],
  commentaires: Pick<Commentaire, "livrableId" | "statut">[]
): EtatLivrable[] {
  return etats.map((e) => {
    const n = commentaires.filter(
      (c) => c.statut === "ouvert" && c.livrableId === e.livrableId
    ).length;
    return n === 0 || e.etat === "a_deposer"
      ? e
      : { ...e, etat: "a_revoir" as const, incomplet: false, commentaires: n };
  });
}

/** Commentaires d'un étudiant. Ceux d'avant le suivi des réponses n'ont ni statut ni échanges. */
function completer(c: Commentaire): Commentaire {
  const { passage, avant, apres, repete } = c;
  return {
    ...c,
    statut: c.statut ?? "ouvert",
    echanges: c.echanges ?? [],
    position: c.position && Object.assign({ passage, avant, apres, repete }, c.position),
  };
}

export const chargerCommentaires = async (etudiantId: string) =>
  (await apiFind<Commentaire>("commentaires", { etudiantId })).map(completer);

export const chargerCommentairesParLots = async (etudiantIds: string[]) =>
  (await apiFindParLots<Commentaire>("commentaires", "etudiantId", etudiantIds)).map(completer);

function verifierTexte(texte: string, vide = "Écrivez votre commentaire."): string {
  const propre = texte.trim();
  if (!propre) throw new CommentaireError(vide);
  if (propre.length > COMMENTAIRE_MAX)
    throw new CommentaireError(`Le texte dépasse ${COMMENTAIRE_MAX} caractères.`);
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
  if (p.fin - p.debut > PASSAGE_MAX)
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
  const repere = reperer(texteDepot, p);
  return apiPost<Commentaire>("commentaires", {
    etudiantId: depot.etudiantId,
    encadrantId: demande.encadrantId,
    livrableId,
    depotId: depot.id,
    version: depot.numero,
    ...p,
    ...repere,
    position: { depotId: depot.id, ...p, ...repere },
    texte,
    statut: "ouvert",
    echanges: [],
    updatedAt: new Date().toISOString(),
  });
}

/** Le texte d'un commentaire ne change plus une fois que l'étudiant y a répondu. */
export const estModifiable = (c: Pick<Commentaire, "echanges">) => c.echanges.length === 0;

/** Relu avant chaque action : l'autre personne a pu agir entre-temps. */
async function relire(id: string): Promise<Commentaire> {
  return completer(await apiGet<Commentaire>("commentaires", id));
}

async function relireModifiable(id: string) {
  if (!estModifiable(await relire(id)))
    throw new CommentaireError(
      "L'étudiant a déjà répondu : vous pouvez clore ce commentaire ou le rouvrir."
    );
}

export async function modifierCommentaire(id: string, texte: string): Promise<void> {
  const propre = verifierTexte(texte);
  await relireModifiable(id);
  await apiPatch("commentaires", id, { texte: propre, updatedAt: new Date().toISOString() });
}

export async function supprimerCommentaire(id: string): Promise<void> {
  await relireModifiable(id);
  await apiDelete("commentaires", id);
}

/** Statut et échange à enregistrer pour une action. */
function echange(
  c: Commentaire,
  statut: StatutCommentaire,
  type: EchangeCommentaire["type"],
  texte: string | null,
  suite: { position?: ReperePassage | null; version?: number } = {}
) {
  const date = new Date().toISOString();
  const position = suite.position === undefined ? c.position : suite.position;
  return {
    statut,
    echanges: [
      ...c.echanges,
      { type, texte, passage: position?.passage ?? null, version: suite.version ?? null, date },
    ],
    updatedAt: date,
  };
}

const NOTE_REQUISE =
  "le passage n'a pas changé. Corrigez-le, ou expliquez dans la réponse pourquoi vous le gardez.";

/** Réponse sans nouveau dépôt : oubli de cocher en déposant, ou désaccord à expliquer. */
export async function repondreCommentaire(id: string, note: string): Promise<void> {
  const c = await relire(id);
  if (c.statut !== "ouvert") throw new CommentaireError("Ce commentaire n'attend plus de réponse.");
  if (!note.trim() && !estCorrige(c, c.position))
    throw new CommentaireError(`Écrivez une réponse : ${NOTE_REQUISE}`);
  const texte = note.trim() ? verifierTexte(note) : null;
  await apiPatch("commentaires", id, echange(c, "repondu", "reponse", texte));
}

export async function cloreCommentaire(id: string): Promise<void> {
  const c = await relire(id);
  if (c.statut === "clos") return;
  await apiPatch("commentaires", id, echange(c, "clos", "cloture", null));
}

export async function rouvrirCommentaire(id: string, texte: string): Promise<void> {
  const propre = verifierTexte(texte, "Dites à l'étudiant ce qu'il reste à corriger.");
  const c = await relire(id);
  if (c.statut === "ouvert")
    throw new CommentaireError("Ce commentaire attend déjà une réponse de l'étudiant.");
  await apiPatch("commentaires", id, echange(c, "ouvert", "reouverture", propre));
}

/** Commentaires dont le livrable est couvert par un dépôt. */
export const commentairesDuDepot = <C extends Pick<Commentaire, "livrableId">>(
  commentaires: C[],
  depot: Pick<Depot, "type" | "livrableId">
) => commentaires.filter((c) => depot.type === "complet" || c.livrableId === depot.livrableId);

/** Commentaire que l'étudiant déclare traité en déposant, avec une note facultative. */
export interface ReponseDepot {
  commentaireId: string;
  note: string;
}

/**
 * Avant un dépôt : retrouve chaque passage commenté dans le nouveau texte et contrôle les réponses.
 * Rien n'est enregistré avant l'appel de la fonction renvoyée, une fois le dépôt créé.
 */
export async function preparerReport(
  depot: Pick<Depot, "etudiantId" | "type" | "livrableId">,
  texte: string,
  reponses: ReponseDepot[]
): Promise<(cree: Pick<Depot, "id" | "numero">) => Promise<void>> {
  const suivis = commentairesDuDepot(await chargerCommentaires(depot.etudiantId), depot)
    .filter((c) => c.statut !== "clos")
    .map((c) => ({ c, position: suivre(c, texte), reponse: undefined as string | undefined }));
  for (const { commentaireId, note } of reponses) {
    const suivi = suivis.find(({ c }) => c.id === commentaireId && c.statut === "ouvert");
    // Supprimé ou clos par l'encadreur pendant la préparation du dépôt : rien à répondre.
    if (!suivi) continue;
    suivi.reponse = note.trim() && verifierTexte(note);
    if (!suivi.reponse && !estCorrige(suivi.c, suivi.position))
      throw new CommentaireError(`Commentaire « ${extrait(suivi.c.texte)} » : ${NOTE_REQUISE}`);
  }
  return async (cree) => {
    for (const { c, position, reponse } of suivis) {
      await apiPatch("commentaires", c.id, {
        position: position && { depotId: cree.id, ...position },
        ...(reponse === undefined
          ? {}
          : echange(c, "repondu", "reponse", reponse || null, {
              position,
              version: cree.numero,
            })),
      });
    }
  };
}

export const extrait = (texte: string, max = 60) =>
  texte.length > max ? `${texte.slice(0, max).trimEnd()}…` : texte;

export interface EvenementLivrable {
  date: string;
  livrableId: string;
  type: "depot" | "commentaire" | EchangeCommentaire["type"];
  version: number | null;
  texte: string | null;
}

/** Histoire d'un livrable (ou de tous si null), du plus ancien événement au plus récent. */
export function historique(
  livrableId: string | null,
  depots: Pick<Depot, "type" | "livrableId" | "numero" | "createdAt">[],
  commentaires: Commentaire[]
): EvenementLivrable[] {
  const evenements: EvenementLivrable[] = [
    ...depots
      .filter((d) => !livrableId || d.type === "complet" || d.livrableId === livrableId)
      .map((d) => ({
        date: d.createdAt,
        livrableId: d.livrableId ?? LIVRABLE_DOCUMENT,
        type: "depot" as const,
        version: d.numero,
        texte: null,
      })),
    ...commentaires
      .filter((c) => !livrableId || c.livrableId === livrableId)
      .flatMap((c) => [
        {
          date: c.createdAt,
          livrableId: c.livrableId,
          type: "commentaire" as const,
          version: c.version,
          texte: c.texte,
        },
        ...c.echanges.map((e) => ({
          date: e.date,
          livrableId: c.livrableId,
          type: e.type,
          version: e.version,
          texte: e.texte,
        })),
      ]),
  ];
  return evenements.sort((a, b) => a.date.localeCompare(b.date));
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
