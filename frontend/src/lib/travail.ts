/**
 * Façon dont un mémoire a été construit : dates des dépôts, texte changé d'une version à l'autre,
 * traitement des corrections. Ce sont des faits sur les dépôts : rien ici ne dit qui a écrit le texte,
 * et aucun pourcentage de « travail personnel » n'en est tiré. Fonctions pures.
 */

import { texteComparable } from "@/lib/analyse/parties-inchangees";
import { ecartEnJours, jourLocal } from "@/lib/calendrier";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type AncienDepot,
  type Commentaire,
  type Depot,
} from "@/types";

/** À partir de deux semaines, un silence entre deux dépôts est signalé. */
export const JOURS_SANS_DEPOT = 14;

// --- Activité dans le temps ------------------------------------------------------------------

type DepotDate = Pick<Depot, "numero" | "type" | "livrableId" | "createdAt">;

export interface EtapeActivite {
  depot: DepotDate;
  // Vrai si la version a été purgée : seule sa date est connue.
  ancien: boolean;
  // Jours écoulés depuis le dépôt précédent ; null pour le premier.
  joursAvant: number | null;
}

export interface Activite {
  // Du plus ancien au plus récent.
  etapes: EtapeActivite[];
  joursDepuisDernier: number;
  // Le plus long silence, y compris celui qui dure encore.
  plusLongSilence: number;
}

/** Histoire des dépôts, versions purgées comprises ; null s'il n'y en a aucun. */
export function activite(
  depots: DepotDate[],
  anciens: AncienDepot[] = [],
  aujourdhui = jourLocal()
): Activite | null {
  const presents = new Set(depots.map((d) => d.numero));
  const tous = [
    ...anciens.filter((d) => !presents.has(d.numero)).map((depot) => ({ depot, ancien: true })),
    ...depots.map((depot) => ({ depot, ancien: false })),
  ].sort((a, b) => a.depot.numero - b.depot.numero);
  if (tous.length === 0) return null;
  const jour = (d: DepotDate) => jourLocal(new Date(d.createdAt));
  const etapes = tous.map((e, i) => ({
    ...e,
    joursAvant: i === 0 ? null : ecartEnJours(jour(tous[i - 1].depot), jour(e.depot)),
  }));
  const joursDepuisDernier = Math.max(0, ecartEnJours(jour(tous.at(-1)!.depot), aujourdhui));
  return {
    etapes,
    joursDepuisDernier,
    plusLongSilence: Math.max(joursDepuisDernier, ...etapes.map((e) => e.joursAvant ?? 0)),
  };
}

// --- Texte changé entre deux versions --------------------------------------------------------

const mots = (s: string) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
export const nombreDeMots = (texte: string) => mots(texte).length;

export interface ChangementParagraphe {
  type: "ajoute" | "modifie" | "supprime";
  avant: string | null;
  apres: string | null;
}

export interface Changements {
  motsAjoutes: number;
  motsSupprimes: number;
  paragraphes: ChangementParagraphe[];
}

/** Au-delà, les mots sont comparés sans tenir compte de leur ordre. */
const MOTS_MAX = 3000;

/** Nombre de mots communs aux deux textes, dans le même ordre. */
function motsCommuns(a: string[], b: string[]): number {
  if (a.length > MOTS_MAX || b.length > MOTS_MAX) {
    const reste = compter(b);
    return a.filter((m) => prendre(reste, m)).length;
  }
  let precedente = new Uint16Array(b.length + 1);
  for (const mot of a) {
    const ligne = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++)
      ligne[j] = mot === b[j - 1] ? precedente[j - 1] + 1 : Math.max(precedente[j], ligne[j - 1]);
    precedente = ligne;
  }
  return precedente[b.length];
}

function compter(elements: string[]): Map<string, number> {
  const nombre = new Map<string, number>();
  for (const e of elements) nombre.set(e, (nombre.get(e) ?? 0) + 1);
  return nombre;
}

/** Retire un exemplaire ; faux s'il n'en restait plus. */
function prendre(reste: Map<string, number>, element: string): boolean {
  const n = reste.get(element) ?? 0;
  if (n > 0) reste.set(element, n - 1);
  return n > 0;
}

/**
 * Associe chaque paragraphe supprimé au paragraphe ajouté qui lui ressemble le plus : c'est alors un
 * paragraphe modifié. Il faut qu'ils partagent au moins la moitié de leurs mots.
 */
function associer(supprimes: string[], ajoutes: string[]): Map<number, number> {
  const ensembles = [supprimes, ajoutes].map((liste) =>
    liste.map((p) => new Set(mots(p.toLowerCase())))
  );
  const [avant, apres] = ensembles;
  // Seuls les paragraphes qui ont un mot long en commun sont comparés.
  const index = new Map<string, number[]>();
  apres.forEach((ensemble, j) => {
    for (const m of ensemble) if (m.length >= 4) index.set(m, [...(index.get(m) ?? []), j]);
  });
  const paires = avant.flatMap((ensemble, i) => {
    const candidats = new Set([...ensemble].flatMap((m) => index.get(m) ?? []));
    return [...candidats].map((j) => {
      const communs = [...ensemble].filter((m) => apres[j].has(m)).length;
      return { i, j, note: (2 * communs) / (ensemble.size + apres[j].size) };
    });
  });
  const liens = new Map<number, number>();
  const pris = new Set<number>();
  for (const { i, j, note } of paires.sort((a, b) => b.note - a.note)) {
    if (note < 0.5) break;
    if (liens.has(i) || pris.has(j)) continue;
    liens.set(i, j);
    pris.add(j);
  }
  return liens;
}

/**
 * Ce qui change d'un texte à l'autre. Les titres numérotés autrement, les espaces et les paragraphes
 * déplacés sans être réécrits ne comptent pas.
 */
export function comparerTextes(avant: string, apres: string): Changements {
  const [a, b] = [avant, apres].map((t) => texteComparable(t).split("\n").filter(Boolean));
  const resteB = compter(b);
  const supprimes = a.filter((p) => !prendre(resteB, p));
  const resteA = compter(a);
  const ajoutes = b.filter((p) => !prendre(resteA, p));
  const liens = associer(supprimes, ajoutes);
  const origine = new Map([...liens].map(([i, j]) => [j, i]));

  const resultat: Changements = { motsAjoutes: 0, motsSupprimes: 0, paragraphes: [] };
  const noter = (p: ChangementParagraphe) => {
    const [x, y] = [mots(p.avant ?? ""), mots(p.apres ?? "")];
    const communs = x.length && y.length ? motsCommuns(x, y) : 0;
    resultat.motsSupprimes += x.length - communs;
    resultat.motsAjoutes += y.length - communs;
    resultat.paragraphes.push(p);
  };
  ajoutes.forEach((p, j) => {
    const i = origine.get(j);
    noter(
      i === undefined
        ? { type: "ajoute", avant: null, apres: p }
        : { type: "modifie", avant: supprimes[i], apres: p }
    );
  });
  supprimes.forEach((p, i) => {
    if (!liens.has(i)) noter({ type: "supprime", avant: p, apres: null });
  });
  return resultat;
}

/** Une version avec son texte, son analyse et les livrables suivis au moment du dépôt. */
export interface VersionLue {
  // Dans l'ordre du document. Le reste n'est pas comparé : le corps du texte, par exemple, répéterait
  // les changements de ses chapitres.
  livrableIds: string[];
  depot: Pick<Depot, "id" | "numero" | "type" | "livrableId">;
  texte: string;
  analyse: Pick<Analyse, "sections"> | null;
}

/** Texte de chaque livrable d'une version ; vide si le document n'a pas pu être découpé. */
function textesParLivrable({
  depot,
  texte,
  analyse,
  livrableIds,
}: VersionLue): Map<string, string> {
  if (depot.type === "partiel") return new Map([[depot.livrableId ?? "", texte]]);
  return new Map(
    livrableIds.flatMap((id) => {
      const s = analyse?.sections.find((x) => x.livrableId === id && x.trouvee);
      return s ? [[id, texte.slice(s.debut, s.fin)] as const] : [];
    })
  );
}

export interface EvolutionLivrable {
  livrableId: string;
  mots: number;
  // Version avec laquelle il est comparé ; null si elle n'existe pas ou n'est plus conservée.
  comparaison: { numero: number; changements: Changements } | null;
  // Une version précédente a existé, mais son texte a été purgé.
  precedenteEffacee: boolean;
}

export interface EvolutionVersion {
  depotId: string;
  // Faux : document complet sans analyse, donc impossible à découper en parties.
  decoupee: boolean;
  livrables: EvolutionLivrable[];
}

/** Pour chaque version, ce qui a changé dans chaque livrable depuis sa version précédente. */
export function evolutions(
  versions: VersionLue[],
  anciens: AncienDepot[] = []
): Map<string, EvolutionVersion> {
  const derniers = new Map<string, { numero: number; texte: string }>();
  const effaces = [...anciens];
  const resultat = new Map<string, EvolutionVersion>();
  for (const version of [...versions].sort((a, b) => a.depot.numero - b.depot.numero)) {
    const { id: depotId, numero } = version.depot;
    const textes = textesParLivrable(version);
    resultat.set(depotId, {
      depotId,
      decoupee: version.depot.type === "partiel" || version.analyse !== null,
      livrables: [...textes].map(([livrableId, texte]) => {
        const precedent = derniers.get(livrableId);
        const efface = effaces.some(
          (d) =>
            d.numero < numero &&
            d.numero > (precedent?.numero ?? 0) &&
            d.livrableIds.includes(livrableId)
        );
        return {
          livrableId,
          mots: nombreDeMots(texte),
          comparaison: precedent
            ? { numero: precedent.numero, changements: comparerTextes(precedent.texte, texte) }
            : null,
          precedenteEffacee: efface && !precedent,
        };
      }),
    });
    for (const [livrableId, texte] of textes) derniers.set(livrableId, { numero, texte });
  }
  return resultat;
}

// --- Traitement des corrections ---------------------------------------------------------------

export interface PointsAnalyse {
  signales: number;
  corriges: number;
}

/**
 * Points signalés par les analyses conservées, et ceux qui sont respectés à leur dernière
 * vérification. Un point que la dernière analyse n'a pas pu vérifier n'est pas compté comme corrigé.
 */
export function pointsAnalyse(
  analyses: Pick<Analyse, "resultats" | "depotId">[],
  depots: Pick<Depot, "id" | "numero">[]
): Map<string, PointsAnalyse> {
  const numero = new Map(depots.map((d) => [d.id, d.numero]));
  // Pour chaque point (règle et livrable) : a-t-il été signalé, l'est-il encore ?
  const points = new Map<string, { livrableId: string; enErreur: boolean }>();
  for (const { resultats } of analyses
    .filter((a) => numero.has(a.depotId))
    .sort((a, b) => numero.get(a.depotId)! - numero.get(b.depotId)!)) {
    const parPoint = new Map<string, { livrableId: string; statuts: Set<string> }>();
    for (const { regleId, livrableId, statut } of resultats) {
      const cle = `${regleId}|${livrableId}`;
      const point = parPoint.get(cle) ?? { livrableId, statuts: new Set<string>() };
      point.statuts.add(statut);
      parPoint.set(cle, point);
    }
    for (const [cle, { livrableId, statuts }] of parPoint) {
      if (statuts.has("non_respectee")) points.set(cle, { livrableId, enErreur: true });
      else if (points.has(cle) && statuts.has("respectee") && !statuts.has("non_evaluee"))
        points.set(cle, { livrableId, enErreur: false });
    }
  }
  const parLivrable = new Map<string, PointsAnalyse>();
  for (const { livrableId, enErreur } of points.values()) {
    const p = parLivrable.get(livrableId) ?? { signales: 0, corriges: 0 };
    parLivrable.set(livrableId, {
      signales: p.signales + 1,
      corriges: p.corriges + (enErreur ? 0 : 1),
    });
  }
  return parLivrable;
}

/**
 * Délai moyen, en millisecondes, entre une demande de l'encadreur (commentaire ou réouverture) et la
 * réponse de l'étudiant ; null sans réponse. Les demandes encore en attente n'y entrent pas.
 */
export function delaiMoyenReponse(
  commentaires: Pick<Commentaire, "createdAt" | "echanges">[]
): number | null {
  const delais = commentaires.flatMap((c) => {
    let demande = c.createdAt;
    return c.echanges.flatMap((e) => {
      if (e.type === "reouverture") demande = e.date;
      return e.type === "reponse" ? [Date.parse(e.date) - Date.parse(demande)] : [];
    });
  });
  return delais.length === 0 ? null : delais.reduce((s, d) => s + d, 0) / delais.length;
}

const HEURE = 3_600_000;

/** « moins d'une heure », « 5 heures », « 3 jours ». */
export function formatDuree(ms: number): string {
  if (ms < HEURE) return "moins d'une heure";
  const heures = Math.round(ms / HEURE);
  if (heures < 48) return `${heures} heure${heures > 1 ? "s" : ""}`;
  return `${Math.round(heures / 24)} jours`;
}

export interface LigneLivrable {
  livrableId: string;
  versions: number;
  dernierDepot: string | null;
  points: PointsAnalyse;
  commentaires: { total: number; traites: number };
}

/** Bilan de chaque livrable demandé, sans ceux dont rien n'a jamais été déposé. */
export function bilanParLivrable({
  livrableIds,
  depots,
  anciens = [],
  analyses,
  commentaires,
}: {
  livrableIds: string[];
  depots: Pick<Depot, "id" | "numero" | "type" | "livrableId" | "createdAt">[];
  anciens?: AncienDepot[];
  analyses: Pick<Analyse, "depotId" | "sections" | "resultats">[];
  commentaires: Pick<Commentaire, "livrableId" | "statut">[];
}): LigneLivrable[] {
  const points = pointsAnalyse(analyses, depots);
  const presents = new Set(depots.map((d) => d.numero));
  const contenus = [
    ...anciens.filter((d) => !presents.has(d.numero)),
    ...depots.map((d) => ({
      ...d,
      livrableIds: d.livrableId
        ? [d.livrableId]
        : (analyses.find((a) => a.depotId === d.id)?.sections ?? [])
            .filter((s) => s.trouvee)
            .map((s) => s.livrableId),
    })),
  ];
  return livrableIds.flatMap((livrableId) => {
    const versions = contenus.filter((d) =>
      livrableId === LIVRABLE_DOCUMENT ? d.type === "complet" : d.livrableIds.includes(livrableId)
    );
    if (versions.length === 0) return [];
    const recus = commentaires.filter((c) => c.livrableId === livrableId);
    return {
      livrableId,
      versions: versions.length,
      dernierDepot:
        versions
          .map((v) => v.createdAt)
          .sort()
          .at(-1) ?? null,
      points: points.get(livrableId) ?? { signales: 0, corriges: 0 },
      commentaires: {
        total: recus.length,
        traites: recus.filter((c) => c.statut !== "ouvert").length,
      },
    };
  });
}
