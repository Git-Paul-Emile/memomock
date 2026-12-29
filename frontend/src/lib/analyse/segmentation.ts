/**
 * Découpage du texte d'un document complet en livrables (pages standard du mémoire).
 *
 * Principe : repérer les titres des parties attendues (« Introduction générale »,
 * « Chapitre 1 », « Bibliographie »...) puis attribuer à chaque partie le texte compris entre
 * son titre et le titre suivant. Le découpage est déterministe (mêmes entrées, même résultat) :
 * il sert aussi bien à l'analyse locale qu'à l'analyse par l'IA, qui reçoit les parties déjà
 * découpées.
 *
 * Pièges traités :
 *  - les lignes du sommaire reprennent les titres (« Introduction générale ...... 3 ») : une
 *    ligne avec points de conduite, tabulation ou numéro de page final n'est pas un titre ;
 *  - les chapitres ont souvent leur propre « Introduction » et « Conclusion » : une fois le
 *    développement commencé, une introduction est ignorée, et une conclusion n'est retenue comme
 *    conclusion générale que si aucun chapitre ni aucune autre conclusion ne la suit.
 */

import { nettoyerTitrePartie } from "@/lib/regles/plan";
import type { SectionDetectee } from "@/types";

export const ID_PAGE_GARDE = "STR-PAGE-GARDE";
export const ID_DEVELOPPEMENT = "STR-DEVELOPPEMENT";

type Phase = "liminaire" | "corps" | "final";

interface Motif {
  regleId: string;
  motif: RegExp;
  // Le titre doit constituer toute la ligne (sinon un début de ligne suffit).
  ligneEntiere?: boolean;
}

const MOTIFS: Motif[] = [
  { regleId: "STR-DEDICACES", motif: /^(d[ée]dicaces?|remerciements?)(?![\p{L}\d])/iu },
  { regleId: "STR-MOTS-CLES", motif: /^(mots?[\s-]cl[ée]s?|key\s?words?)(?![\p{L}\d])/iu },
  { regleId: "STR-RESUME", motif: /^(r[ée]sum[ée]|abstract)(?![\p{L}\d])/iu },
  { regleId: "STR-SOMMAIRE", motif: /^sommaire(?![\p{L}\d])/iu },
  { regleId: "STR-TDM", motif: /^table des mati[èe]res(?![\p{L}\d])/iu },
  {
    regleId: "STR-LISTES",
    motif:
      /^(listes? des? (figures|tableaux|sigles|abr[ée]viations|illustrations|acronymes)|sigles et abr[ée]viations|glossaire)(?![\p{L}\d])/iu,
  },
  { regleId: "STR-INTRO", motif: /^introduction(\s+g[ée]n[ée]rale)?$/iu, ligneEntiere: true },
  {
    regleId: ID_DEVELOPPEMENT,
    motif:
      /^((premi[èe]re|deuxi[èe]me|seconde|troisi[èe]me|quatri[èe]me|\d+\s*(e|è|ème|eme))\s+partie|partie\s+([ivx]+|\d+|[a-z])(?![\p{L}\d])|chapitre\s+([ivx]+|\d+|premier|un|deux|trois|quatre|cinq|six|sept|huit)(?![\p{L}\d]))/iu,
  },
  { regleId: "STR-CONCLUSION", motif: /^conclusion(\s+g[ée]n[ée]rale)?$/iu, ligneEntiere: true },
  {
    regleId: "STR-BIBLIO",
    motif:
      /^(bibliographie|webographie|r[ée]f[ée]rences(\s+bibliographiques)?|sources(\s+et\s+bibliographie)?)$/iu,
    ligneEntiere: true,
  },
  { regleId: "STR-ANNEXES", motif: /^annexes?(?![\p{L}\d])/iu },
];

const ACCEPTES: Record<Phase, Set<string>> = {
  liminaire: new Set(MOTIFS.map((m) => m.regleId)),
  corps: new Set([ID_DEVELOPPEMENT, "STR-CONCLUSION", "STR-BIBLIO", "STR-ANNEXES"]),
  final: new Set(["STR-CONCLUSION", "STR-BIBLIO", "STR-ANNEXES", "STR-LISTES", "STR-TDM"]),
};

const LONGUEUR_MAX_TITRE = 100;

/**
 * Retire le marqueur « ## » et une numérotation de titre (« 1.2 », « II- », « A) »). Sans
 * séparateur (« 1 Introduction », « I Introduction »), le numéro n'est reconnu que dans un titre
 * marqué : ailleurs, ce peut être un début de phrase.
 */
export function nettoyerTitre(ligne: string): string {
  const numero = ligne.startsWith("## ")
    ? /^(?:(?:[IVXLC\d]+(?:\.[A-Za-z\d]+)*|[A-Z])\s*[.)\-–:]\s+|(?:[IVXLC]+|\d+)(?:\.[A-Za-z\d]+)*\s+(?=\S)|(?:[IVXLC]+|\d+(?:\.\d+)*|[A-Z])\s*[.)\-–:]\s*)/
    : /^(?:[IVXLC]+|\d+(?:\.\d+)*|[A-Z])\s*[.)\-–:]\s*/;
  return ligne
    .replace(/^##\s*/, "")
    .replace(numero, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Ligne de sommaire : points de conduite, tabulation ou numéro de page en fin de ligne. */
function estLigneDeSommaire(brute: string, titre: string): boolean {
  if (/\.{4,}|…{2,}|\t/.test(brute)) return true;
  if (/\s\d{1,3}$/.test(titre) && !/^(chapitre|partie|annexe)\s+\S+$/iu.test(titre)) return true;
  return false;
}

interface Marqueur {
  regleId: string;
  position: number;
  titre: string;
  // Vrai pour un chapitre du plan de l'étudiant.
  chapitre?: boolean;
  // Vrai pour un titre marqué comme tel dans Word (et non une simple ligne courte).
  marque?: boolean;
}

const estDuCorps = (m: Marqueur) => m.regleId === ID_DEVELOPPEMENT || Boolean(m.chapitre);

/** Page créée par l'encadreur, reconnue par son titre. */
export interface PagePersonnalisee {
  id: string;
  titre: string;
}

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Vrai si deux titres de chapitre se valent, numéro, casse et accents mis à part. */
export const memeTitreDeChapitre = (a: string, b: string) => cleChapitre(a) === cleChapitre(b);

/** Titre de chapitre comparable : « Chapitre 2 : Résultats » et « RÉSULTATS » donnent « resultats ». */
const cleChapitre = (titre: string) => normaliser(nettoyerTitrePartie(titre));

function reperer(
  texte: string,
  personnalisees: PagePersonnalisee[] = [],
  chapitresDuPlan: PagePersonnalisee[] = []
): Marqueur[] {
  const parTitre = new Map(chapitresDuPlan.map((c) => [cleChapitre(c.titre), c.id]));
  const titresPersonnalises = personnalisees
    .map((p) => ({ id: p.id, titre: normaliser(p.titre) }))
    .filter((p) => p.titre.length > 0);
  const marqueurs: Marqueur[] = [];
  let position = 0;
  for (const brute of texte.split("\n")) {
    const debutLigne = position;
    position += brute.length + 1;
    const titre = nettoyerTitre(brute);
    if (!titre || estLigneDeSommaire(brute, titre)) continue;
    const marqueTitre = brute.startsWith("## ");
    // Chapitre du plan : le titre exact, avec ou sans son numéro.
    const chapitre =
      (marqueTitre || titre.length <= LONGUEUR_MAX_TITRE) && parTitre.get(cleChapitre(titre));
    if (chapitre) {
      marqueurs.push({
        regleId: chapitre,
        position: debutLigne,
        titre,
        chapitre: true,
        marque: marqueTitre,
      });
      continue;
    }
    // Page de l'encadreur : un titre court qui reprend le titre de la page.
    const normalise = normaliser(titre);
    const personnalisee =
      (marqueTitre || titre.length <= LONGUEUR_MAX_TITRE) &&
      titresPersonnalises.find((p) => normalise === p.titre || normalise.startsWith(`${p.titre} `));
    if (personnalisee && !MOTIFS.some((m) => m.motif.test(titre))) {
      marqueurs.push({ regleId: personnalisee.id, position: debutLigne, titre });
      continue;
    }
    for (const { regleId, motif, ligneEntiere } of MOTIFS) {
      const candidat = ligneEntiere ? titre.replace(/[\s:.]+$/, "") : titre;
      if (!motif.test(candidat)) continue;
      // Hors titre explicite (« ## »), seule une ligne courte peut être un titre - sauf les
      // mots-clés, souvent sur une seule ligne avec leur liste (« Mots-clés : a, b, c »).
      if (!marqueTitre && titre.length > LONGUEUR_MAX_TITRE && regleId !== "STR-MOTS-CLES") break;
      marqueurs.push({ regleId, position: debutLigne, titre, marque: marqueTitre });
      break;
    }
  }
  return chapitresParNumero(marqueurs, chapitresDuPlan);
}

const NOMBRES = ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit"];
const ROMAINS = "i ii iii iv v vi vii viii ix x xi xii xiii xiv xv".split(" ");
const ORDINAUX: Record<string, number> = {
  premier: 1,
  premiere: 1,
  deuxieme: 2,
  seconde: 2,
  troisieme: 3,
  quatrieme: 4,
};

/** Numéro annoncé par un titre : « Chapitre II », « Chapitre 2 », « Deuxième partie ». */
function numeroDeChapitre(titre: string): { type: string; numero: number } | null {
  const t = normaliser(titre);
  const apres = /^(chapitre|partie) ([a-z0-9]+)/.exec(t);
  const avant = /^([a-z0-9]+)(?: e| er| ere| eme)? partie/.exec(t);
  const [type, mot] = apres ? [apres[1], apres[2]] : ["partie", avant?.[1] ?? ""];
  const numero =
    Number(/^\d+/.exec(mot)?.[0] ?? 0) ||
    ORDINAUX[mot] ||
    ROMAINS.indexOf(mot) + 1 ||
    NOMBRES.indexOf(mot) + 1;
  return numero > 0 ? { type, numero } : null;
}

/**
 * Chapitres du plan dont le titre n'a pas été trouvé : repérés par leur numéro, s'il n'y a pas
 * d'ambiguïté. L'écart de titre est signalé ensuite par le moteur.
 */
function chapitresParNumero(
  marqueurs: Marqueur[],
  chapitresDuPlan: PagePersonnalisee[]
): Marqueur[] {
  const trouves = new Set(marqueurs.filter((m) => m.chapitre).map((m) => m.regleId));
  const manquants = new Map(
    chapitresDuPlan.flatMap((c, i) => (trouves.has(c.id) ? [] : [[i + 1, c.id] as const]))
  );
  if (manquants.size === 0) return marqueurs;
  const numerotes = marqueurs
    .filter((m) => m.marque && estDuCorps(m))
    .flatMap((marqueur) => {
      const n = numeroDeChapitre(marqueur.titre);
      return n ? [{ marqueur, ...n }] : [];
    });
  // Des chapitres regroupés en parties : « Partie 2 » n'est alors pas le chapitre 2.
  const type = numerotes.some((n) => n.type === "chapitre") ? "chapitre" : "partie";
  const remplaces = new Map<Marqueur, string>();
  for (const [numero, id] of manquants) {
    const candidats = numerotes.filter((n) => n.type === type && n.numero === numero);
    if (candidats.length === 1 && !candidats[0].marqueur.chapitre)
      remplaces.set(candidats[0].marqueur, id);
  }
  return marqueurs.map((m) => {
    const id = remplaces.get(m);
    return id ? { ...m, regleId: id, chapitre: true } : m;
  });
}

/** Filtre les marqueurs selon l'avancement dans le document (voir en-tête du module). */
function retenir(marqueurs: Marqueur[]): Marqueur[] {
  const retenus: Marqueur[] = [];
  let phase: Phase = "liminaire";
  const connus = new Set(MOTIFS.map((m) => m.regleId));
  marqueurs.forEach((m, i) => {
    if (m.chapitre) {
      if (phase === "final" || retenus.some((r) => r.regleId === m.regleId)) return;
      retenus.push(m);
      phase = "corps";
      return;
    }
    // Pages de l'encadreur : acceptées partout, sans changer de phase.
    if (!connus.has(m.regleId)) {
      if (!retenus.some((r) => r.regleId === m.regleId)) retenus.push(m);
      return;
    }
    if (!ACCEPTES[phase].has(m.regleId)) return;
    if (m.regleId === "STR-INTRO" && retenus.some((r) => r.regleId === "STR-INTRO")) return;
    if (m.regleId === "STR-CONCLUSION") {
      const chapitreApres = marqueurs.slice(i + 1).some(estDuCorps);
      if (chapitreApres) return; // conclusion de chapitre
      // Conclusion du dernier chapitre, suivie de la conclusion générale.
      const generale = (t: string) => /g[ée]n[ée]rale/iu.test(t);
      const finales = marqueurs.slice(i + 1);
      const horsTexte = finales.findIndex((x) => /^STR-(BIBLIO|ANNEXES)$/.test(x.regleId));
      const autreApres = finales
        .slice(0, horsTexte === -1 ? undefined : horsTexte)
        .some((x) => x.regleId === "STR-CONCLUSION");
      const dejaTrouvee = retenus.some((r) => r.regleId === "STR-CONCLUSION");
      if (dejaTrouvee || (autreApres && !generale(m.titre))) return;
    }
    retenus.push(m);
    if (m.regleId === ID_DEVELOPPEMENT) phase = "corps";
    else if (["STR-CONCLUSION", "STR-BIBLIO", "STR-ANNEXES"].includes(m.regleId)) phase = "final";
  });
  return retenus;
}

/**
 * Sections du document pour les livrables demandés. Une partie absente est renvoyée avec
 * `trouvee: false`. Une partie présente plusieurs fois (« Résumé » puis « Abstract ») couvre
 * l'étendue de toutes ses occurrences.
 */
/**
 * Le développement est le corps du texte, entre l'introduction générale et la conclusion
 * générale. Sans titre « Chapitre » ou « Partie », il commence au premier titre qui suit
 * l'introduction.
 */
const SOUS_TITRES_INTRODUCTION =
  /^(contexte|probl[ée]matique|questions? de recherche|hypoth[èe]ses?|objectifs?|int[ée]r[êe]t|justification|motivations?|m[ée]thodologie|d[ée]limitation|plan|annonce du plan|cadre|revue de (la )?litt[ée]rature)(?![\p{L}])/iu;

function ajouterDeveloppementImplicite(
  texte: string,
  retenus: Marqueur[],
  premierChapitre: string | undefined
): Marqueur[] {
  // Premier chapitre du plan introuvable : son texte ne doit pas être compté dans l'introduction.
  if (retenus.some((m) => m.regleId === ID_DEVELOPPEMENT || m.regleId === premierChapitre))
    return retenus;
  const intro = retenus.findIndex((m) => m.regleId === "STR-INTRO");
  if (intro === -1) return retenus;
  const suivant = retenus.slice(intro + 1).find((m) => m.regleId !== "STR-MOTS-CLES");
  const limite = suivant?.position ?? texte.length;
  const debutRecherche = texte.indexOf("\n", retenus[intro].position);
  if (debutRecherche === -1) return retenus;
  const motif = /^## .+$/gm;
  motif.lastIndex = debutRecherche + 1;
  let titre = motif.exec(texte);
  // Les sous-titres habituels de l'introduction ne marquent pas le début du développement.
  while (titre && titre.index < limite && SOUS_TITRES_INTRODUCTION.test(nettoyerTitre(titre[0]))) {
    titre = motif.exec(texte);
  }
  if (!titre || titre.index >= limite) return retenus;
  const marqueur = {
    regleId: ID_DEVELOPPEMENT,
    position: titre.index,
    titre: nettoyerTitre(titre[0]),
  };
  return [...retenus.slice(0, intro + 1), marqueur, ...retenus.slice(intro + 1)];
}

export function segmenter(
  texte: string,
  livrableIds: string[],
  personnalisees: PagePersonnalisee[] = [],
  chapitresDuPlan: PagePersonnalisee[] = []
): SectionDetectee[] {
  const retenus = ajouterDeveloppementImplicite(
    texte,
    retenir(reperer(texte, personnalisees, chapitresDuPlan)),
    chapitresDuPlan[0]?.id
  );
  const fins = retenus.map((m, i) => {
    // Les mots-clés tiennent en une ou deux lignes : leur section s'arrête au paragraphe.
    if (m.regleId === "STR-MOTS-CLES") {
      const finLigne = texte.indexOf("\n", m.position);
      const suivante = finLigne === -1 ? texte.length : texte.indexOf("\n", finLigne + 1);
      const ligneSuivante = texte.slice(finLigne + 1, suivante === -1 ? texte.length : suivante);
      if (finLigne !== -1 && /^(key\s?words?)(?![\p{L}\d])/iu.test(nettoyerTitre(ligneSuivante))) {
        return suivante === -1 ? texte.length : suivante;
      }
      return finLigne === -1 ? texte.length : finLigne;
    }
    const prochain = retenus.slice(i + 1).find((s) => s.regleId !== "STR-MOTS-CLES");
    return prochain ? prochain.position : texte.length;
  });

  const premier = retenus[0]?.position ?? texte.length;
  return livrableIds.map((livrableId) => {
    if (livrableId === ID_PAGE_GARDE) {
      const garde = texte.slice(0, premier).trim();
      return { livrableId, trouvee: garde.length >= 20, debut: 0, fin: premier, titre: null };
    }
    const corps = livrableId === ID_DEVELOPPEMENT;
    const indices = retenus.flatMap((m, i) =>
      m.regleId === livrableId || (corps && m.chapitre) ? [i] : []
    );
    if (indices.length === 0) return { livrableId, trouvee: false, debut: 0, fin: 0, titre: null };
    const debut = retenus[indices[0]].position;
    const fin = Math.max(...indices.map((i) => fins[i]));
    return { livrableId, trouvee: true, debut, fin, titre: retenus[indices[0]].titre };
  });
}

/** Chapitres (ou parties) du développement, pour la règle d'équilibre. */
export function chapitres(texte: string): { titre: string; longueur: number }[] {
  const tous = retenir(reperer(texte));
  const dev = tous.filter((m) => m.regleId === ID_DEVELOPPEMENT);
  const chapitresSeuls = dev.filter((m) => /^chapitre/i.test(m.titre));
  const retenus = chapitresSeuls.length >= 2 ? chapitresSeuls : dev;
  return retenus.map((m, i) => {
    const suivant =
      retenus[i + 1]?.position ??
      tous.find((t) => t.position > m.position && t.regleId !== ID_DEVELOPPEMENT)?.position ??
      texte.length;
    return { titre: m.titre, longueur: suivant - m.position };
  });
}
