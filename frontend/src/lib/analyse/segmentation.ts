/**
 * Découpage du texte d'un document complet en livrables (parties du mémoire).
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
 *    conclusion générale que si aucun chapitre ne la suit.
 */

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
  { regleId: "STR-SOMMAIRE", motif: /^(sommaire|table des mati[èe]res)(?![\p{L}\d])/iu },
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
  final: new Set(["STR-CONCLUSION", "STR-BIBLIO", "STR-ANNEXES", "STR-LISTES"]),
};

const LONGUEUR_MAX_TITRE = 100;

/** Retire le marqueur « ## » et une numérotation de titre (« 1.2 », « II- », « A) »). */
export function nettoyerTitre(ligne: string): string {
  return ligne
    .replace(/^##\s*/, "")
    .replace(/^(?:[IVXLC]+|\d+(?:\.\d+)*|[A-Z])\s*[.)\-–:]\s*/, "")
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
}

function reperer(texte: string): Marqueur[] {
  const marqueurs: Marqueur[] = [];
  let position = 0;
  for (const brute of texte.split("\n")) {
    const debutLigne = position;
    position += brute.length + 1;
    const titre = nettoyerTitre(brute);
    if (!titre || estLigneDeSommaire(brute, titre)) continue;
    const marqueTitre = brute.startsWith("## ");
    for (const { regleId, motif, ligneEntiere } of MOTIFS) {
      const candidat = ligneEntiere ? titre.replace(/[\s:.]+$/, "") : titre;
      if (!motif.test(candidat)) continue;
      // Hors titre explicite (« ## »), seule une ligne courte peut être un titre - sauf les
      // mots-clés, souvent sur une seule ligne avec leur liste (« Mots-clés : a, b, c »).
      if (!marqueTitre && titre.length > LONGUEUR_MAX_TITRE && regleId !== "STR-MOTS-CLES") break;
      marqueurs.push({ regleId, position: debutLigne, titre });
      break;
    }
  }
  return marqueurs;
}

/** Filtre les marqueurs selon l'avancement dans le document (voir en-tête du module). */
function retenir(marqueurs: Marqueur[]): Marqueur[] {
  const retenus: Marqueur[] = [];
  let phase: Phase = "liminaire";
  marqueurs.forEach((m, i) => {
    if (!ACCEPTES[phase].has(m.regleId)) return;
    if (m.regleId === "STR-INTRO" && retenus.some((r) => r.regleId === "STR-INTRO")) return;
    if (m.regleId === "STR-CONCLUSION") {
      const chapitreApres = marqueurs.slice(i + 1).some((s) => s.regleId === ID_DEVELOPPEMENT);
      if (chapitreApres) return; // conclusion de chapitre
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
export function segmenter(texte: string, livrableIds: string[]): SectionDetectee[] {
  const retenus = retenir(reperer(texte));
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
    const indices = retenus.flatMap((m, i) => (m.regleId === livrableId ? [i] : []));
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
