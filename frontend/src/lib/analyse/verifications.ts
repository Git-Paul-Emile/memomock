/**
 * Vérifications déterministes (règles `verification: "automatique"`).
 *
 * Chaque vérification reçoit le texte de la partie examinée et renvoie un verdict :
 * respectée, non respectée (avec constats localisés) ou non évaluée (avec la raison). Elles ne
 * devinent jamais : quand l'information manque (mise en forme d'un PDF, par exemple), la règle
 * est « non évaluée » et l'étudiant sait pourquoi.
 *
 * Les extraits renvoyés sont recopiés tels quels du texte, pour pouvoir être surlignés.
 */

import type { MiseEnForme, Niveau, SectionDetectee } from "@/types";

import { VOLUME_PAGES } from "@/lib/regles/bibliotheque";

import { chapitres, nettoyerTitre } from "./segmentation";

export interface Constat {
  erreur: string;
  extrait?: string | null;
  emplacement?: string | null;
  explication: string;
  recommandation: string;
}

export type Verdict =
  | { statut: "respectee"; explication?: string }
  | { statut: "non_evaluee"; explication: string }
  | { statut: "non_respectee"; constats: Constat[] };

export interface EntreeVerification {
  regleId: string;
  option: string | null;
  // Texte de la partie examinée et sa position dans le texte complet.
  extraitCible: string;
  texteComplet: string;
  sections: SectionDetectee[];
  miseEnForme: MiseEnForme | null;
  niveau: Niveau;
  complet: boolean;
}

export const CONSTATS_MAX_PAR_REGLE = 5;

const OK: Verdict = { statut: "respectee" };
const ProblemeDocx = (explication: string): Verdict => ({ statut: "non_evaluee", explication });
const SANS_DOCX =
  "Cette mise en forme ne peut pas être lue dans un PDF. Déposez la version .docx pour qu'elle soit contrôlée.";
const SUFFIXE_ESTIMATION = " (mesure estimée sur le PDF)";

/**
 * Police acceptée : Times New Roman ou Arial, quelle que soit l'écriture du nom. Les clones
 * métriquement identiques que LibreOffice substitue à ces polices quand elles ne sont pas
 * installées (Liberation Serif / Tinos, Liberation Sans / Arimo) sont considérés comme équivalents :
 * même dessin de caractères, même encombrement.
 */
export function policeAcceptee(nom: string): boolean {
  return /timesnewroman|^times|arial|liberationserif|liberationsans|tinos|arimo/i.test(
    nom.replace(/[\s_-]/g, "")
  );
}

function nonRespectee(constats: Constat[]): Verdict {
  return constats.length === 0
    ? OK
    : { statut: "non_respectee", constats: constats.slice(0, CONSTATS_MAX_PAR_REGLE) };
}

/** Extrait verbatim autour d'une position (pour la localisation et le surlignage). */
export function extraitAutour(texte: string, index: number, longueur: number, marge = 40): string {
  let debut = Math.max(0, index - marge);
  let fin = Math.min(texte.length, index + longueur + marge);
  const ligneDebut = texte.lastIndexOf("\n", index);
  const ligneFin = texte.indexOf("\n", index + longueur);
  if (ligneDebut + 1 > debut) debut = ligneDebut + 1;
  if (ligneFin !== -1 && ligneFin < fin) fin = ligneFin;
  // Évite de couper un mot en début et fin d'extrait.
  while (debut > 0 && debut < index && /\S/.test(texte[debut - 1]) && /\S/.test(texte[debut]))
    debut++;
  while (
    fin < texte.length &&
    fin > index + longueur &&
    /\S/.test(texte[fin]) &&
    /\S/.test(texte[fin - 1])
  )
    fin--;
  return texte.slice(debut, fin).trim();
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function sectionTexte(e: EntreeVerification, livrableId: string): string | null {
  const s = e.sections.find((x) => x.livrableId === livrableId && x.trouvee);
  return s ? e.texteComplet.slice(s.debut, s.fin) : null;
}

/** Plages couvertes par des citations entre guillemets (exclues de certains contrôles). */
function plagesGuillemets(texte: string): [number, number][] {
  const plages: [number, number][] = [];
  for (const m of texte.matchAll(/«[^»]*»|“[^”]*”|"[^"\n]*"/g)) {
    plages.push([m.index!, m.index! + m[0].length]);
  }
  return plages;
}

const dansPlages = (i: number, plages: [number, number][]) =>
  plages.some(([a, b]) => i >= a && i < b);

// --- Structure ---------------------------------------------------------------------------

function verifierStructure(e: EntreeVerification): Verdict {
  const t = e.extraitCible;
  switch (e.regleId) {
    case "STR-PAGE-GARDE":
      if (!/(19|20)\d{2}/.test(t)) {
        return nonRespectee([
          {
            erreur: "Année académique absente de la page de garde.",
            emplacement: "Page de garde",
            explication: "La page de garde doit permettre de dater le travail (année académique).",
            recommandation:
              "Ajoutez l'année académique, par exemple « Année académique 2025-2026 ».",
          },
        ]);
      }
      return OK;
    case "STR-RESUME":
      if (!/(?<![\p{L}])abstract(?![\p{L}])/iu.test(t)) {
        return nonRespectee([
          {
            erreur: "Abstract (résumé en anglais) absent.",
            emplacement: "Section Résumé",
            explication: "Le résumé doit être accompagné de sa traduction en anglais.",
            recommandation: "Ajoutez une section « Abstract » traduisant le résumé.",
          },
        ]);
      }
      if (!/(?<![\p{L}])r[ée]sum[ée](?![\p{L}])/iu.test(t)) {
        return nonRespectee([
          {
            erreur: "Résumé en français absent.",
            emplacement: "Section Résumé",
            explication: "Seul l'abstract en anglais a été trouvé.",
            recommandation: "Ajoutez un résumé en français avant l'abstract.",
          },
        ]);
      }
      return OK;
    case "STR-MOTS-CLES": {
      const ligne =
        t.split("\n").find((l) => /^(##\s*)?mots?[\s-]cl/i.test(l.trim())) ?? t.split("\n")[0];
      const liste = ligne.split(/[:：]/).slice(1).join(":");
      const mots = liste
        .split(/[,;]/)
        .map((m) => m.trim().replace(/\.$/, ""))
        .filter(Boolean);
      if (mots.length < 3 || mots.length > 8) {
        return nonRespectee([
          {
            erreur: `${mots.length} mot(s)-clé(s) trouvé(s), au lieu de 3 à 8.`,
            extrait: ligne.trim(),
            explication:
              "Les mots-clés doivent être assez nombreux pour indexer le travail, sans excès.",
            recommandation:
              "Indiquez entre 3 et 8 mots-clés séparés par des virgules ou des points-virgules.",
          },
        ]);
      }
      return OK;
    }
    case "STR-DEVELOPPEMENT": {
      const nb = chapitres(e.complet ? e.texteComplet : t).length;
      if (nb < 2) {
        return nonRespectee([
          {
            erreur: nb === 0 ? "Aucun chapitre identifié." : "Un seul chapitre identifié.",
            emplacement: "Développement",
            explication:
              "Le développement doit être organisé en au moins deux chapitres ou parties titrés.",
            recommandation:
              "Structurez le développement avec des titres « Chapitre 1 », « Chapitre 2 »...",
          },
        ]);
      }
      return OK;
    }
    case "STR-BIBLIO":
      if (entreesBibliographie(t).length === 0) {
        return nonRespectee([
          {
            erreur: "La bibliographie ne contient aucune référence datée.",
            emplacement: "Bibliographie",
            explication: "Aucune entrée comportant une année de publication n'a été trouvée.",
            recommandation: "Listez les références citées, chacune avec son année de publication.",
          },
        ]);
      }
      return OK;
    default:
      return OK; // présence suffisante
  }
}

// --- Présentation ------------------------------------------------------------------------

function proche(valeur: number, cible: number, tolerance: number) {
  return Math.abs(valeur - cible) <= tolerance;
}

function verifierPresentation(e: EntreeVerification): Verdict {
  const mf = e.miseEnForme;
  // Sur un PDF, la mise en forme est mesurée (et non lue) : tolérances élargies et mention
  // « estimée » dans les erreurs.
  const estimee = mf?.estimee === true;
  const suffixe = estimee ? SUFFIXE_ESTIMATION : "";
  const tolerance = estimee
    ? { marge: 0.5, interligne: 0.2, taille: 0.5, justifiee: 0.75, retrait: 0.5 }
    : { marge: 0.3, interligne: 0.1, taille: 0, justifiee: 0.8, retrait: 0.6 };
  const introuvable = (message: string): Verdict =>
    ProblemeDocx(mf?.format === "pdf" ? `${message} ${SANS_DOCX}` : message);
  // Règles qui ne dépendent pas (ou pas seulement) de la mise en forme du fichier.
  if (e.regleId === "PRE-TITRES") return verifierTitres(e);
  if (e.regleId === "PRE-FIGURES") return verifierFigures(e);
  if (e.regleId === "PRE-VOLUME") return verifierVolume(e);
  if (!mf) return ProblemeDocx("Mise en forme du fichier introuvable.");
  switch (e.regleId) {
    case "PRE-FORMAT": {
      if (!mf.largeurPageMm || !mf.hauteurPageMm)
        return ProblemeDocx("Dimensions de page introuvables.");
      const [l, h] = [
        Math.min(mf.largeurPageMm, mf.hauteurPageMm),
        Math.max(mf.largeurPageMm, mf.hauteurPageMm),
      ];
      if (proche(l, 210, 3) && proche(h, 297, 3)) return OK;
      return nonRespectee([
        {
          erreur: `Format de page ${l} × ${h} mm au lieu de A4 (210 × 297 mm).`,
          emplacement: "Mise en page du document",
          explication: "Le format A4 est le format attendu pour l'impression et la reliure.",
          recommandation: "Dans Word : Mise en page > Taille > A4.",
        },
      ]);
    }
    case "PRE-POLICE": {
      const police = mf.police;
      if (!police?.nom && !police?.tailleDominantePt)
        return introuvable("Police du corps du texte introuvable.");
      const constats: Constat[] = [];
      if (police.nom && !policeAcceptee(police.nom)) {
        constats.push({
          erreur: `Police dominante « ${police.nom} » au lieu de Times New Roman ou Arial${suffixe}.`,
          emplacement: "Corps du texte",
          explication: "La police du corps du texte doit être Times New Roman ou Arial.",
          recommandation: "Appliquez Times New Roman ou Arial au style « Normal ».",
        });
      }
      if (police.tailleDominantePt && !proche(police.tailleDominantePt, 12, tolerance.taille)) {
        constats.push({
          erreur: `Taille dominante ${String(police.tailleDominantePt).replace(".", ",")} pt au lieu de 12 pt${suffixe}.`,
          emplacement: "Corps du texte",
          explication: "Le corps du texte doit être en 12 pt.",
          recommandation: "Réglez la taille du style « Normal » sur 12 pt.",
        });
      }
      return nonRespectee(constats);
    }
    case "PRE-INTERLIGNE":
      if (mf.interligneDominant === null) return introuvable("Interligne introuvable.");
      if (proche(mf.interligneDominant, 1.5, tolerance.interligne)) return OK;
      return nonRespectee([
        {
          erreur: `Interligne dominant de ${String(mf.interligneDominant).replace(".", ",")} au lieu de 1,5${suffixe}.`,
          emplacement: "Corps du texte",
          explication: "Un interligne de 1,5 facilite la lecture et les annotations.",
          recommandation: "Paragraphe > Interligne : 1,5 ligne (sur le style « Normal »).",
        },
      ]);
    case "PRE-ALIGNEMENT":
      if (mf.partJustifiee === null)
        return introuvable("Pas assez de corps de texte pour mesurer l'alignement.");
      if (mf.partJustifiee >= tolerance.justifiee) return OK;
      return nonRespectee([
        {
          erreur: estimee
            ? `${Math.round(mf.partJustifiee * 100)} % des lignes pleines atteignent la marge droite : le texte ne semble pas justifié${suffixe}.`
            : `${Math.round(mf.partJustifiee * 100)} % des paragraphes sont justifiés (80 % attendus).`,
          emplacement: "Corps du texte",
          explication: "Le corps du texte doit être justifié.",
          recommandation: "Sélectionnez le texte et appliquez l'alignement « Justifié » (Ctrl+J).",
        },
      ]);
    case "PRE-MARGES": {
      const m = mf.margesCm;
      if (!m) return introuvable("Marges introuvables.");
      const constats: Constat[] = [];
      const cote = (nom: string, valeur: number) => {
        if (!proche(valeur, 2.5, tolerance.marge)) {
          constats.push({
            erreur: `Marge ${nom} de ${String(valeur).replace(".", ",")} cm au lieu de 2,5 cm${suffixe}.`,
            emplacement: `Marge ${nom}`,
            explication: "Les marges doivent être de 2,5 cm.",
            recommandation: "Mise en page > Marges > Marges personnalisées.",
          });
        }
      };
      cote("haute", m.haut);
      // Sur un PDF, le texte d'une page s'arrête rarement pile sur la marge basse : il peut
      // manquer jusqu'à une ligne. Une marge mesurée plus grande d'au plus une ligne est admise.
      const hauteurLigneCm =
        estimee && mf.police?.tailleDominantePt
          ? (mf.police.tailleDominantePt * 1.15 * (mf.interligneDominant ?? 1.5) * 2.54) / 72
          : 0;
      if (!(m.bas >= 2.5 - tolerance.marge && m.bas <= 2.5 + tolerance.marge + hauteurLigneCm)) {
        cote("basse", m.bas);
      }
      cote("droite", m.droite);
      // La reliure peut être réglée comme « marge de reliure » ou incluse dans la marge gauche.
      const gaucheTotale = m.gauche + m.reliure;
      if (!proche(gaucheTotale, 3.5, tolerance.marge)) {
        constats.push({
          erreur: `Marge gauche + reliure de ${String(Math.round(gaucheTotale * 100) / 100).replace(".", ",")} cm au lieu de 3,5 cm (2,5 cm + 1 cm de reliure)${suffixe}.`,
          emplacement: "Marge gauche",
          explication: "La marge gauche doit laisser 1 cm supplémentaire pour la reliure.",
          recommandation: "Mise en page > Marges personnalisées : gauche 2,5 cm et reliure 1 cm.",
        });
      }
      return nonRespectee(constats);
    }
    case "PRE-ESPACEMENT":
      if (mf.espacementApresDominantPt === null) return introuvable("Espacement introuvable.");
      if (mf.espacementApresDominantPt >= 0 && mf.espacementApresDominantPt <= 12) return OK;
      return nonRespectee([
        {
          erreur: `Espacement après paragraphe de ${mf.espacementApresDominantPt} pt (12 pt maximum)${suffixe}.`,
          emplacement: "Corps du texte",
          explication:
            "Un espacement trop important entre paragraphes allonge artificiellement le document.",
          recommandation: "Paragraphe > Espacement après : 6 pt.",
        },
      ]);
    case "PRE-RETRAIT":
      if (mf.partRetraitPremiereLigne === null)
        return introuvable("Pas assez de paragraphes pour mesurer le retrait de première ligne.");
      if (mf.partRetraitPremiereLigne >= tolerance.retrait) return OK;
      return nonRespectee([
        {
          erreur: `${Math.round(mf.partRetraitPremiereLigne * 100)} % des paragraphes ont un retrait de première ligne (${Math.round(tolerance.retrait * 100)} % attendus)${suffixe}.`,
          emplacement: "Corps du texte",
          explication: "Le retrait de première ligne signale le début de chaque paragraphe.",
          recommandation:
            "Paragraphe > Retrait > De 1re ligne : 1,25 cm (sur le style « Normal »).",
        },
      ]);
    case "PRE-PAGINATION":
      if (mf.numerotationPages === null || mf.numerotationPages === undefined) {
        return ProblemeDocx("Impossible de déterminer si les pages sont numérotées.");
      }
      if (mf.numerotationPages) return OK;
      return nonRespectee([
        {
          erreur: "Aucune numérotation des pages détectée.",
          emplacement: "En-tête / pied de page",
          explication:
            "Les pages doivent être numérotées pour que le sommaire renvoie aux bonnes pages.",
          recommandation: "Insertion > Numéro de page > Bas de page.",
        },
      ]);
    default:
      return { statut: "non_evaluee", explication: "Vérification non disponible." };
  }
}

const TITRES_NON_NUMEROTES =
  /^(introduction|conclusion|r[ée]sum[ée]|abstract|sommaire|table|bibliographie|webographie|r[ée]f[ée]rences|annexes?|d[ée]dicaces?|remerciements?|listes?|sigles|glossaire|mots?[\s-]cl|avant[\s-]propos)/iu;
const TITRE_NUMEROTE =
  /^(?:##\s*)?((\d+(\.\d+)*|[IVXLC]+|[A-H])\s*[.)\-–]\s|chapitre\s+\S+|(premi[èe]re|deuxi[èe]me|seconde|troisi[èe]me|quatri[èe]me)\s+partie|partie\s+\S+|section\s+\d)/iu;

function verifierTitres(e: EntreeVerification): Verdict {
  const mf = e.miseEnForme;
  if (mf?.format !== "docx") return ProblemeDocx(SANS_DOCX);
  const titres = e.extraitCible
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3).trim())
    .filter((t) => !TITRES_NON_NUMEROTES.test(nettoyerTitre(t)) && !TITRES_NON_NUMEROTES.test(t));
  const constats: Constat[] = [];
  if (mf.partTitresStyles !== null && mf.partTitresStyles < 0.8) {
    constats.push({
      erreur: `${Math.round(mf.partTitresStyles * 100)} % des titres utilisent un style de titre (80 % attendus).`,
      emplacement: "Titres du document",
      explication:
        "Sans styles de titre (Titre 1, Titre 2...), la hiérarchie n'est pas reconnue et la table des matières ne peut pas être générée automatiquement.",
      recommandation: "Appliquez les styles « Titre 1 », « Titre 2 »... à vos titres.",
    });
  }
  const nonNumerotes = titres.filter((t) => !TITRE_NUMEROTE.test(t));
  if (titres.length >= 3 && nonNumerotes.length / titres.length > 0.3) {
    constats.push({
      erreur: `${nonNumerotes.length} titre(s) sur ${titres.length} ne sont pas numérotés.`,
      extrait: nonNumerotes[0],
      explication:
        "Les titres des chapitres et sections doivent suivre une numérotation cohérente.",
      recommandation:
        "Numérotez vos titres (1., 1.1, 1.1.1 ou I., A., 1.) ou utilisez une liste à plusieurs niveaux.",
    });
  }
  return nonRespectee(constats);
}

const MOTIF_LEGENDE =
  /^(?:##\s*)?(figure|fig\.|tableau|graphique|graphe|illustration|image)\s*(?:n\s?[°o]\s*)?(\d+)(?:[.\-–](\d+))?\s*[:.\-–]/iu;

interface Legende {
  type: string;
  cle: string;
  numero: number;
  ligne: string;
  index: number; // index de ligne dans l'extrait
}

function legendes(e: EntreeVerification): Legende[] {
  const lignes = e.extraitCible.split("\n");
  // Dans un document complet, ignorer les listes des figures/tableaux et le sommaire.
  const exclues: [number, number][] = e.complet
    ? e.sections
        .filter(
          (s) => s.trouvee && (s.livrableId === "STR-LISTES" || s.livrableId === "STR-SOMMAIRE")
        )
        .map((s) => [s.debut, s.fin])
    : [];
  const resultat: Legende[] = [];
  let position = 0;
  lignes.forEach((ligne, index) => {
    const debut = position;
    position += ligne.length + 1;
    if (dansPlages(debut, exclues) || /\t|\.{4,}/.test(ligne)) return;
    const m = MOTIF_LEGENDE.exec(ligne.trim());
    if (!m) return;
    const type = sansAccents(m[1]).startsWith("tab") ? "Tableau" : "Figure";
    const sousNumero = m[3] ? Number(m[3]) : null;
    resultat.push({
      type,
      cle: sousNumero !== null ? `${type}-${m[2]}` : type,
      numero: sousNumero ?? Number(m[2]),
      ligne: ligne.trim(),
      index,
    });
  });
  return resultat;
}

function verifierFigures(e: EntreeVerification): Verdict {
  const liste = legendes(e);
  if (liste.length === 0)
    return { statut: "respectee", explication: "Aucune légende de figure ou de tableau détectée." };
  const constats: Constat[] = [];
  const attendu = new Map<string, number>();
  for (const l of liste) {
    const prochain = attendu.get(l.cle) ?? 1;
    if (l.numero !== prochain) {
      constats.push({
        erreur:
          l.numero < prochain
            ? `${l.type} ${l.numero} numéroté(e) deux fois ou dans le désordre.`
            : `Numérotation interrompue : ${l.type.toLowerCase()} ${l.numero} au lieu de ${prochain}.`,
        extrait: l.ligne,
        explication:
          "Les figures et tableaux doivent être numérotés en continu, sans saut ni doublon.",
        recommandation:
          "Utilisez Références > Insérer une légende pour une numérotation automatique.",
      });
    }
    attendu.set(l.cle, Math.max(prochain, l.numero + 1));
  }
  return nonRespectee(constats);
}

function verifierVolume(e: EntreeVerification): Verdict {
  const { min, max } = VOLUME_PAGES[e.niveau];
  let pages = e.miseEnForme?.pages ?? null;
  let estimation = false;
  if (!pages) {
    // Sans nombre de pages enregistré dans le fichier : estimation à 300 mots par page.
    const mots = e.texteComplet.split(/\s+/).filter(Boolean).length;
    pages = Math.max(1, Math.round(mots / 300));
    estimation = true;
  }
  if (pages >= min && pages <= max) return OK;
  const precision = estimation ? " (estimation à partir du nombre de mots)" : "";
  return nonRespectee([
    {
      erreur: `${pages} page${pages > 1 ? "s" : ""}${precision}, hors de la fourchette attendue (${min} à ${max} pages).`,
      emplacement: "Document complet",
      explication: `Le volume attendu pour ce niveau est de ${min} à ${max} pages.`,
      recommandation:
        pages < min
          ? "Développez les parties trop courtes."
          : "Resserrez le propos ou déplacez des éléments en annexe.",
    },
  ]);
}

// --- Rigueur -------------------------------------------------------------------------------

function verifierEquilibre(e: EntreeVerification): Verdict {
  const liste = chapitres(e.complet ? e.texteComplet : e.extraitCible);
  if (liste.length < 2)
    return { statut: "non_evaluee", explication: "Moins de deux chapitres identifiés." };
  const plusLong = liste.reduce((a, b) => (b.longueur > a.longueur ? b : a));
  const plusCourt = liste.reduce((a, b) => (b.longueur < a.longueur ? b : a));
  if (plusLong.longueur <= plusCourt.longueur * 3) return OK;
  return nonRespectee([
    {
      erreur: `« ${plusLong.titre} » est ${Math.round(plusLong.longueur / plusCourt.longueur)} fois plus long que « ${plusCourt.titre} ».`,
      extrait: plusCourt.titre,
      explication:
        "Un déséquilibre marqué entre chapitres traduit souvent une partie insuffisamment développée.",
      recommandation: `Développez « ${plusCourt.titre} » ou redistribuez le contenu entre chapitres.`,
    },
  ]);
}

// --- Langue --------------------------------------------------------------------------------

const MOTIF_PREMIERE_PERSONNE =
  /(?<![\p{L}])(?:je(?![\p{L}])|j['’](?=\p{L})|mon(?![\p{L}])|ma(?![\p{L}])|mes(?![\p{L}]))/giu;

function verifierNous(e: EntreeVerification): Verdict {
  const t = e.extraitCible;
  const exclues = plagesGuillemets(t);
  const constats: Constat[] = [];
  let total = 0;
  for (const m of t.matchAll(MOTIF_PREMIERE_PERSONNE)) {
    if (dansPlages(m.index!, exclues)) continue;
    total += 1;
    if (constats.length < CONSTATS_MAX_PAR_REGLE) {
      constats.push({
        erreur: `Emploi de « ${m[0]} » (première personne du singulier).`,
        extrait: extraitAutour(t, m.index!, m[0].length),
        explication:
          "Le travail académique s'écrit avec le « nous » de modestie ou des tournures impersonnelles.",
        recommandation: "Remplacez « je » par « nous » (et « mon, ma, mes » par « notre, nos »).",
      });
    }
  }
  if (total > constats.length && constats.length > 0) {
    constats[0].erreur += ` ${total} occurrence(s) au total.`;
  }
  return nonRespectee(constats);
}

const NON_SIGLES = new Set([
  "II",
  "III",
  "IV",
  "VI",
  "VII",
  "VIII",
  "IX",
  "XI",
  "XII",
  "XX",
  "XXI",
  "OK",
  "PDF",
  "NB",
]);

function verifierSigles(e: EntreeVerification): Verdict {
  const t = e.extraitCible;
  const liste = e.complet ? (sectionTexte(e, "STR-LISTES") ?? "") : "";
  const bibliographie = e.complet ? sectionTexte(e, "STR-BIBLIO") : null;
  const vus = new Map<string, number>();
  for (const ligne of t.split("\n")) {
    // Lignes entièrement en capitales (titres) ignorées.
    if (ligne === ligne.toUpperCase()) continue;
    if (bibliographie && bibliographie.includes(ligne)) continue;
    for (const m of ligne.matchAll(/(?<![\p{L}\d])[A-Z]{2,8}(?![\p{L}\d])/gu)) {
      const sigle = m[0];
      if (NON_SIGLES.has(sigle) || /^[IVXLC]+$/.test(sigle)) continue;
      if (!vus.has(sigle)) vus.set(sigle, t.indexOf(ligne) + m.index!);
    }
  }
  const constats: Constat[] = [];
  for (const [sigle, position] of vus) {
    const defini =
      t.includes(`(${sigle})`) ||
      new RegExp(`(?<![\\p{L}])${sigle}\\s*\\(`, "u").test(t) ||
      new RegExp(`(?<![\\p{L}])${sigle}(?![\\p{L}])`, "u").test(liste);
    if (defini) continue;
    constats.push({
      erreur: `Sigle « ${sigle} » non défini.`,
      extrait: extraitAutour(t, position, sigle.length),
      explication:
        "Un sigle doit être développé à sa première occurrence ou figurer dans la liste des sigles.",
      recommandation: `Développez le sigle à sa première occurrence, par exemple « nom complet (${sigle}) ».`,
    });
  }
  return nonRespectee(constats);
}

function verifierTypographie(e: EntreeVerification): Verdict {
  const t = e.extraitCible;
  const constats: Constat[] = [];
  for (const m of t.matchAll(/([\p{L}\d)»])([;:!?])(?=[\s]|$)/gu)) {
    if (constats.length >= CONSTATS_MAX_PAR_REGLE - 1) break;
    // Adresses web (« https: ») ignorées.
    if (/https?$/i.test(t.slice(Math.max(0, m.index! - 5), m.index! + 1))) continue;
    constats.push({
      erreur: `Espace manquante avant « ${m[2]} ».`,
      extrait: extraitAutour(t, m.index!, m[0].length),
      explication:
        "En typographie française, les signes « ; : ! ? » sont précédés d'une espace (insécable).",
      recommandation: `Insérez une espace insécable avant « ${m[2]} » (Ctrl+Maj+Espace dans Word).`,
    });
  }
  const droits = /"[^"\n]{3,}"/.exec(t);
  if (droits) {
    constats.push({
      erreur: 'Guillemets droits (" ") au lieu de guillemets français.',
      extrait: extraitAutour(t, droits.index, droits[0].length, 10),
      explication: "Le français utilise les guillemets « » avec espaces insécables intérieures.",
      recommandation: "Remplacez les guillemets droits par « ».",
    });
  }
  return nonRespectee(constats);
}

// --- Citations et bibliographie ------------------------------------------------------------

const MOTIF_REFERENCE =
  /\([^()]{0,80}(?<!\d)(1[5-9]|20)\d{2}[a-z]?(?!\d)[^()]{0,40}\)|\[\d+(?:\s*[,–-]\s*\d+)*\]/u;

function verifierCitationsDirectes(e: EntreeVerification): Verdict {
  const t = e.extraitCible;
  const constats: Constat[] = [];
  for (const m of t.matchAll(/«\s*([^»]+?)\s*»|“([^”]+?)”|"([^"\n]+?)"/g)) {
    const contenu = m[1] ?? m[2] ?? m[3] ?? "";
    if (contenu.split(/\s+/).length <= 5) continue;
    const avant = t.slice(Math.max(0, m.index! - 150), m.index!);
    const apres = t.slice(m.index! + m[0].length, m.index! + m[0].length + 120);
    if (MOTIF_REFERENCE.test(apres) || /\((?:1[5-9]|20)\d{2}[a-z]?\)/.test(avant)) continue;
    constats.push({
      erreur: "Citation directe sans référence.",
      extrait: m[0].length > 160 ? m[0].slice(0, 160) : m[0],
      explication:
        "Une citation entre guillemets doit être immédiatement suivie de sa source (auteur, année, page).",
      recommandation: "Ajoutez la référence après la citation, par exemple (Dupont, 2019, p. 12).",
    });
  }
  return nonRespectee(constats);
}

/** Entrées de la bibliographie : lignes datées (ou numérotées) d'une longueur suffisante. */
export function entreesBibliographie(texte: string): string[] {
  return texte
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => !l.startsWith("##") && l.length >= 25)
    .filter(
      (l) => /(?<!\d)(1[5-9]|20)\d{2}(?!\d)|s\.\s?d\./.test(l) || /^\[\d+\]|^\d+\.\s/.test(l)
    );
}

function lignesBibliographieCandidates(texte: string): string[] {
  return texte
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => !l.startsWith("##") && l.length >= 25);
}

const NORMES: Record<string, RegExp> = {
  "APA 7":
    /^[\p{Lu}][\p{L}'’-]+(?:\s[\p{Lu}][\p{L}'’-]+)?,\s(?:[\p{Lu}]\.(?:\s?-?[\p{Lu}]\.)*)(?:,?\s(?:&\s)?[\p{Lu}][\p{L}'’-]+,\s(?:[\p{Lu}]\.\s?)+)*.*\((?:1[5-9]|20)\d{2}[a-z]?(?:,[^)]*)?\)\./u,
  "ISO 690": /^[\p{Lu}'’-]{2,}(?:\s[\p{Lu}'’-]{2,})?,\s[\p{Lu}][\p{L}'’.-]+.*(?:1[5-9]|20)\d{2}/u,
  Vancouver: /^\d+\.\s+[\p{Lu}][\p{L}'’-]+\s[\p{Lu}]{1,3}[,.]/u,
  IEEE: /^\[\d+\]\s+(?:[\p{Lu}]\.\s?(?:-[\p{Lu}]\.\s?)?)+[\p{Lu}][\p{L}'’-]+/u,
};

function verifierNorme(e: EntreeVerification): Verdict {
  const norme = e.option ?? "";
  const motif = NORMES[norme];
  if (!motif)
    return {
      statut: "non_evaluee",
      explication: "Aucune norme bibliographique choisie dans le profil.",
    };
  const entrees = entreesBibliographie(e.extraitCible);
  if (entrees.length === 0)
    return { statut: "non_evaluee", explication: "Aucune entrée de bibliographie détectée." };
  const nonConformes = entrees.filter((l) => !motif.test(l));
  if (nonConformes.length / entrees.length <= 0.3) return OK;
  const exemples: Record<string, string> = {
    "APA 7": "Dupont, J. (2020). Titre de l'ouvrage. Éditeur.",
    "ISO 690": "DUPONT, Jean. Titre de l'ouvrage. Paris : Éditeur, 2020.",
    Vancouver: "1. Dupont J, Martin P. Titre de l'article. Revue. 2020;12(3):45-50.",
    IEEE: "[1] J. Dupont, « Titre de l'article », Revue, vol. 12, p. 45-50, 2020.",
  };
  return nonRespectee(
    nonConformes.slice(0, 3).map((ligne, i) => ({
      erreur:
        i === 0
          ? `${nonConformes.length} entrée(s) sur ${entrees.length} ne suivent pas la norme ${norme}.`
          : `Entrée non conforme à la norme ${norme}.`,
      extrait: ligne.length > 160 ? ligne.slice(0, 160) : ligne,
      explication: `La bibliographie doit suivre la norme ${norme} choisie par l'encadreur.`,
      recommandation: `Modèle attendu : ${exemples[norme]}`,
    }))
  );
}

function verifierInfosBiblio(e: EntreeVerification): Verdict {
  const lignes = lignesBibliographieCandidates(e.extraitCible).filter(
    (l) => !/^(ouvrages?|articles?|th[èe]ses|m[ée]moires|sites?|rapports?|documents?)\b/i.test(l)
  );
  if (lignes.length === 0)
    return { statut: "non_evaluee", explication: "Aucune entrée de bibliographie détectée." };
  const sansAnnee = lignes.filter((l) => !/(?<!\d)(1[5-9]|20)\d{2}(?!\d)|s\.\s?d\./.test(l));
  return nonRespectee(
    sansAnnee.map((ligne) => ({
      erreur: "Référence sans année de publication.",
      extrait: ligne.length > 160 ? ligne.slice(0, 160) : ligne,
      explication: "Chaque référence doit comporter au minimum un auteur, un titre et une année.",
      recommandation:
        "Complétez la référence avec son année de publication (ou « s. d. » si elle est inconnue).",
    }))
  );
}

function verifierCorrespondance(e: EntreeVerification): Verdict {
  const biblio = sectionTexte(e, "STR-BIBLIO");
  if (!biblio)
    return { statut: "non_evaluee", explication: "Bibliographie introuvable dans le document." };
  const s = e.sections.find((x) => x.livrableId === "STR-BIBLIO" && x.trouvee)!;
  const corps = e.texteComplet.slice(0, s.debut) + "\n" + e.texteComplet.slice(s.fin);
  const biblioNormalisee = sansAccents(biblio);
  const auteurs = new Map<string, number>();
  const motifs = [
    /\(([\p{Lu}][\p{L}'’-]+)(?:\s+et\s+al\.?|\s+(?:et|and|&)\s+[\p{Lu}][\p{L}'’-]+)?,\s*(?:1[5-9]|20)\d{2}/gu,
    /(?<![\p{L}])([\p{Lu}][\p{L}'’-]{2,})(?:\s+et\s+al\.?)?\s+\((?:1[5-9]|20)\d{2}[a-z]?\)/gu,
  ];
  for (const motif of motifs) {
    for (const m of corps.matchAll(motif)) if (!auteurs.has(m[1])) auteurs.set(m[1], m.index!);
  }
  const numeros = [...corps.matchAll(/\[(\d+)(?:\s*[,–-]\s*(\d+))*\]/g)].flatMap((m) =>
    m[0].match(/\d+/g)!.map(Number)
  );
  if (auteurs.size === 0 && numeros.length === 0) {
    return {
      statut: "non_evaluee",
      explication: "Aucune référence (Auteur, année) ou [n] détectée dans le texte.",
    };
  }
  const constats: Constat[] = [];
  for (const [auteur, position] of auteurs) {
    if (biblioNormalisee.includes(sansAccents(auteur))) continue;
    constats.push({
      erreur: `« ${auteur} » est cité dans le texte mais absent de la bibliographie.`,
      extrait: extraitAutour(corps, position, auteur.length),
      explication: "Chaque auteur cité doit figurer dans la bibliographie.",
      recommandation: `Ajoutez la référence complète de ${auteur} à la bibliographie, ou corrigez la citation.`,
    });
  }
  const nbEntrees = entreesBibliographie(biblio).length;
  const max = Math.max(0, ...numeros);
  if (max > nbEntrees && nbEntrees > 0) {
    constats.push({
      erreur: `Référence [${max}] citée alors que la bibliographie compte ${nbEntrees} entrée(s).`,
      emplacement: "Corps du texte",
      explication: "Chaque numéro cité doit correspondre à une entrée de la bibliographie.",
      recommandation: "Vérifiez la numérotation des références et complétez la bibliographie.",
    });
  }
  return nonRespectee(constats);
}

function verifierSourcesFigures(e: EntreeVerification): Verdict {
  const liste = legendes(e);
  if (liste.length === 0)
    return { statut: "respectee", explication: "Aucune figure ni tableau détecté." };
  const lignes = e.extraitCible.split("\n");
  const constats: Constat[] = [];
  liste.forEach((l, i) => {
    const fin = Math.min(liste[i + 1]?.index ?? lignes.length, l.index + 25);
    const zone = lignes.slice(l.index, fin + 1).join("\n");
    if (/source\s*:/i.test(zone)) return;
    constats.push({
      erreur: `${l.type} ${l.numero} sans mention de source.`,
      extrait: l.ligne,
      explication:
        "Chaque tableau, figure ou image doit indiquer sa source, y compris « Source : auteur ».",
      recommandation: "Ajoutez sous l'élément une ligne « Source : ... ».",
    });
  });
  return nonRespectee(constats);
}

/** Vérification déterministe d'une règle `automatique` sur sa cible. */
export function verifierRegle(e: EntreeVerification): Verdict {
  if (e.regleId.startsWith("STR-")) return verifierStructure(e);
  if (e.regleId.startsWith("PRE-")) return verifierPresentation(e);
  switch (e.regleId) {
    case "RIG-EQUILIBRE":
      return verifierEquilibre(e);
    case "LAN-NOUS":
      return verifierNous(e);
    case "LAN-SIGLES":
      return verifierSigles(e);
    case "LAN-TYPO":
      return verifierTypographie(e);
    case "CIT-DIRECTES":
      return verifierCitationsDirectes(e);
    case "CIT-NORME":
      return verifierNorme(e);
    case "CIT-INFOS-BIBLIO":
      return verifierInfosBiblio(e);
    case "CIT-CORRESPONDANCE":
      return verifierCorrespondance(e);
    case "CIT-SOURCES-FIGURES":
      return verifierSourcesFigures(e);
    default:
      return { statut: "non_evaluee", explication: "Vérification non disponible." };
  }
}

/**
 * Contrôle de repli pour les règles confiées à l'IA, quand celle-ci n'est pas disponible. Ne
 * conclut que sur ce qui est certain (absence d'un élément, marqueurs évidents) ; sinon la règle
 * reste « non évaluée ».
 */
export function verifierSansIa(regleId: string, texte: string): Verdict {
  const sansIa = "Évaluation nécessitant l'IA, non disponible pour cette analyse.";
  const presence = (motif: RegExp, element: string, conseil: string): Verdict =>
    motif.test(texte)
      ? {
          statut: "non_evaluee",
          explication: `${element} détectée ; sa pertinence n'a pas pu être évaluée sans l'IA.`,
        }
      : nonRespectee([
          {
            erreur: `${element} non trouvée dans l'introduction.`,
            emplacement: "Introduction générale",
            explication: `Aucune formulation explicite de ${element.toLowerCase()} n'a été trouvée.`,
            recommandation: conseil,
          },
        ]);
  switch (regleId) {
    case "RIG-PROBLEMATIQUE":
      return presence(
        /probl[ée]matique|question (centrale|principale)/iu,
        "Problématique",
        "Énoncez la problématique explicitement, par exemple sous forme de question centrale."
      );
    case "RIG-QUESTIONS":
      return presence(
        /questions? (de recherche|sp[ée]cifiques?|secondaires?)|\?/iu,
        "Question de recherche",
        "Formulez vos questions de recherche à la suite de la problématique."
      );
    case "RIG-HYPOTHESES":
      return presence(
        /hypoth[èe]ses?/iu,
        "Hypothèse",
        "Formulez une hypothèse pour chaque question de recherche."
      );
    case "RIG-OBJECTIFS":
      return presence(
        /objectifs?/iu,
        "Objectif",
        "Annoncez l'objectif général et les objectifs spécifiques du travail."
      );
    case "LAN-TON": {
      const familier =
        /(?<![\p{L}])(g[ée]nial|super|incroyable|[ée]norme|nul(le)?|truc|bref|carr[ée]ment|grave)(?![\p{L}])|!/iu.exec(
          texte
        );
      if (!familier) return { statut: "non_evaluee", explication: sansIa };
      return nonRespectee([
        {
          erreur: `Marqueur de ton non neutre : « ${familier[0]} ».`,
          extrait: extraitAutour(texte, familier.index, familier[0].length),
          explication:
            "Le style académique est neutre : pas d'exclamations ni de termes familiers ou emphatiques.",
          recommandation: "Reformulez de manière factuelle et mesurée.",
        },
      ]);
    }
    default:
      return { statut: "non_evaluee", explication: sansIa };
  }
}
