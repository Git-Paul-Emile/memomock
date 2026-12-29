/**
 * Vérifications déterministes (règles `verification: "automatique"`).
 *
 * Chaque vérification reçoit le texte de la partie examinée et renvoie un verdict :
 * respectée, non respectée (avec constats localisés) ou non évaluée (avec la raison). Elles ne
 * devinent jamais : quand l'information manque dans le fichier, la règle
 * est « non évaluée » et l'étudiant sait pourquoi.
 *
 * Les extraits renvoyés sont recopiés tels quels du texte, pour pouvoir être surlignés.
 */

import type { MiseEnForme, Niveau, SectionDetectee, TitrePlan } from "@/types";

import { FORMATS_PAGE } from "@/lib/regles/bibliotheque";

import { chapitres, nettoyerTitre, memeTitreDeChapitre } from "./segmentation";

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
  // Option de règle vérifiée, ou modèle de page pour les contrôles propres à une page.
  regleId: string;
  // Valeurs des paramètres choisies par l'encadreur (complétées par les valeurs par défaut).
  parametres: Record<string, string>;
  // Texte de la partie examinée et sa position dans le texte complet.
  extraitCible: string;
  texteComplet: string;
  sections: SectionDetectee[];
  miseEnForme: MiseEnForme | null;
  niveau: Niveau;
  complet: boolean;
  // Chapitres du plan retrouvés dans le document (absent si l'étudiant n'a pas de plan).
  chapitres?: { titre: string; longueur: number }[];
}

export const CONSTATS_MAX_PAR_REGLE = 5;

const OK: Verdict = { statut: "respectee" };
const introuvable = (explication: string): Verdict => ({ statut: "non_evaluee", explication });
const TOLERANCE = {
  marge: 0.3,
  interligne: 0.1,
  taille: 0,
  part: 0.8,
  retrait: 0.6,
  retraitCm: 0.2,
  espacement: 2,
};

/**
 * Équivalents métriques des polices courantes : quand une police n'est pas installée (Linux,
 * LibreOffice), elle est remplacée par un clone au dessin et à l'encombrement identiques.
 */
const EQUIVALENTS_POLICE: Record<string, string[]> = {
  timesnewroman: ["times", "liberationserif", "tinos", "nimbusroman"],
  arial: ["liberationsans", "arimo", "helvetica", "nimbussans"],
  calibri: ["carlito"],
  cambria: ["caladea"],
};

const cleePolice = (nom: string) => nom.toLowerCase().replace(/[^a-z]/g, "");

/** Vrai si la police mesurée correspond à la police attendue (ou à un équivalent métrique). */
export function policeConforme(mesuree: string, attendue: string): boolean {
  const m = cleePolice(mesuree);
  const a = cleePolice(attendue);
  if (m.startsWith(a)) return true;
  return (EQUIVALENTS_POLICE[a] ?? []).some((equivalent) => m.startsWith(equivalent));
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

// En dessous, la page est considérée comme vide : un chapitre d'une seule phrase ne développe rien.
const MOTS_MIN_DEVELOPPEMENT = 50;

/** Contrôle « contenu attendu » d'un chapitre du plan de l'étudiant. */
export const REGLE_CHAPITRE = "STR-CHAPITRE";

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
              "Ajoutez l'année académique, par exemple « Année académique 2026-2027 ».",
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
    case REGLE_CHAPITRE:
    case "STR-DEVELOPPEMENT": {
      const chapitre = e.regleId === REGLE_CHAPITRE;
      const mots = t.split(/\s+/).filter(Boolean).length;
      if (mots < MOTS_MIN_DEVELOPPEMENT) {
        return nonRespectee([
          {
            erreur: `${chapitre ? "Ce chapitre" : "Le développement"} ne compte que ${mots} mot(s).`,
            emplacement: chapitre ? "Chapitre entier" : "Développement",
            explication: chapitre
              ? "Un chapitre doit développer le point annoncé par son titre."
              : "Le développement est la partie centrale du travail, entre l'introduction générale et la conclusion générale : il doit développer le sujet.",
            recommandation: chapitre
              ? "Rédigez le contenu du chapitre avant de le déposer."
              : "Rédigez le corps du texte (parties, chapitres, sections) entre l'introduction et la conclusion.",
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

const virgule = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

function verifierPresentation(e: EntreeVerification): Verdict {
  const mf = e.miseEnForme;
  const p = e.parametres;
  // Options qui ne dépendent pas (ou pas seulement) de la mise en forme du fichier.
  if (e.regleId === "PRE-TITRES") return verifierTitres(e);
  if (e.regleId === "PRE-FIGURES") return verifierFigures(e);
  if (e.regleId === "PRE-VOLUME") return verifierVolume(e);
  if (!mf) return introuvable("Mise en forme du fichier introuvable.");
  switch (e.regleId) {
    case "PRE-FORMAT": {
      const attendu = FORMATS_PAGE[p.format] ?? FORMATS_PAGE.A4;
      if (!mf.largeurPageMm || !mf.hauteurPageMm)
        return introuvable("Dimensions de page introuvables.");
      const [l, h] = [
        Math.min(mf.largeurPageMm, mf.hauteurPageMm),
        Math.max(mf.largeurPageMm, mf.hauteurPageMm),
      ];
      if (proche(l, attendu.largeur, 3) && proche(h, attendu.hauteur, 3)) return OK;
      return nonRespectee([
        {
          erreur: `Format de page ${l} × ${h} mm au lieu de ${attendu.libelle}.`,
          emplacement: "Mise en page du document",
          explication: `Le format attendu est ${attendu.libelle}.`,
          recommandation: `Dans Word : Mise en page > Taille > ${p.format}.`,
        },
      ]);
    }
    case "PRE-POLICE": {
      const police = mf.police;
      const taille = Number(p.taille);
      if (!police?.nom && !police?.tailleDominantePt)
        return introuvable("Police du corps du texte introuvable.");
      const constats: Constat[] = [];
      if (police.nom && !policeConforme(police.nom, p.police)) {
        constats.push({
          erreur: `Police dominante « ${police.nom} » au lieu de ${p.police}.`,
          emplacement: "Corps du texte",
          explication: `Le corps du texte doit être écrit en ${p.police}.`,
          recommandation: `Appliquez ${p.police} au style « Normal » (Accueil > Styles > Normal > Modifier).`,
        });
      }
      if (police.tailleDominantePt && !proche(police.tailleDominantePt, taille, TOLERANCE.taille)) {
        constats.push({
          erreur: `Taille dominante ${virgule(police.tailleDominantePt)} pt au lieu de ${virgule(taille)} pt.`,
          emplacement: "Corps du texte",
          explication: `Le corps du texte doit être en ${virgule(taille)} pt.`,
          recommandation: `Réglez la taille du style « Normal » sur ${virgule(taille)} pt.`,
        });
      }
      return nonRespectee(constats);
    }
    case "PRE-POLICE-TITRES": {
      const titres = (mf.titres ?? []).filter((t) => t.niveau <= 3);
      if (titres.length === 0)
        return introuvable(
          "Aucun titre n'utilise les styles « Titre 1 », « Titre 2 » ou « Titre 3 » : leur police ne peut pas être contrôlée par niveau."
        );
      const constats = titres.flatMap((t): Constat[] => {
        const police = p[`police${t.niveau}`];
        const taille = Number(p[`taille${t.niveau}`]);
        const policeOk = !t.police || policeConforme(t.police, police);
        const tailleOk = t.taillePt === null || proche(t.taillePt, taille, 0.25);
        if (policeOk && tailleOk) return [];
        const mesure = `${t.police ?? "police inconnue"}, ${virgule(t.taillePt ?? 0)} pt`;
        return [
          {
            erreur: `${t.nombre} titre${t.nombre > 1 ? "s" : ""} de niveau ${t.niveau} en ${mesure} au lieu de ${police}, ${virgule(taille)} pt.`,
            emplacement: `Titre de niveau ${t.niveau} : « ${t.exemple} »${t.nombre > 1 ? " et autres" : ""}`,
            explication: `Les titres de niveau ${t.niveau} doivent être en ${police}, ${virgule(taille)} pt.`,
            recommandation: `Accueil > Styles > clic droit sur « Titre ${t.niveau} » > Modifier : ${police}, ${virgule(taille)} pt.`,
          },
        ];
      });
      return constats.length === 0 ? OK : nonRespectee(constats);
    }
    case "PRE-INTERLIGNE": {
      const attendu = Number(p.interligne);
      if (mf.interligneDominant === null) return introuvable("Interligne introuvable.");
      if (proche(mf.interligneDominant, attendu, TOLERANCE.interligne)) return OK;
      return nonRespectee([
        {
          erreur: `Interligne dominant de ${virgule(mf.interligneDominant)} au lieu de ${virgule(attendu)}.`,
          emplacement: "Corps du texte",
          explication: `L'interligne attendu pour le corps du texte est ${virgule(attendu)}.`,
          recommandation: `Accueil > Paragraphe > Interligne : ${virgule(attendu)} (sur le style « Normal »).`,
        },
      ]);
    }
    case "PRE-ALIGNEMENT": {
      if (mf.partJustifiee === null)
        return introuvable("Pas assez de corps de texte pour mesurer l'alignement.");
      const justifie = p.alignement !== "gauche";
      const part = justifie ? mf.partJustifiee : 1 - mf.partJustifiee;
      if (part >= TOLERANCE.part) return OK;
      return nonRespectee([
        {
          erreur: justifie
            ? `${Math.round(mf.partJustifiee * 100)} % des paragraphes sont justifiés : le texte n'est pas justifié.`
            : `${Math.round(mf.partJustifiee * 100)} % des paragraphes sont justifiés : le texte devrait être aligné à gauche.`,
          emplacement: "Corps du texte",
          explication: justifie
            ? "Le corps du texte doit être justifié."
            : "Le corps du texte doit être aligné à gauche, non justifié.",
          recommandation: justifie
            ? "Sélectionnez le texte et appliquez l'alignement « Justifié » (Ctrl+J)."
            : "Sélectionnez le texte et appliquez l'alignement « Aligné à gauche » (Ctrl+L).",
        },
      ]);
    }
    case "PRE-MARGES": {
      const m = mf.margesCm;
      if (!m) return introuvable("Marges introuvables.");
      const attendu = {
        haut: Number(p.haut),
        bas: Number(p.bas),
        gauche: Number(p.gauche),
        droite: Number(p.droite),
        reliure: Number(p.reliure),
      };
      const constats: Constat[] = [];
      const cote = (nom: string, valeur: number, cible: number) => {
        if (!proche(valeur, cible, TOLERANCE.marge)) {
          constats.push({
            erreur: `Marge ${nom} de ${virgule(valeur)} cm au lieu de ${virgule(cible)} cm.`,
            emplacement: `Marge ${nom}`,
            explication: `La marge ${nom} attendue est de ${virgule(cible)} cm.`,
            recommandation: "Mise en page > Marges > Marges personnalisées.",
          });
        }
      };
      cote("haute", m.haut, attendu.haut);
      cote("basse", m.bas, attendu.bas);
      cote("droite", m.droite, attendu.droite);
      // La reliure peut être réglée comme « marge de reliure » ou incluse dans la marge gauche.
      const gaucheTotale = m.gauche + m.reliure;
      const gaucheAttendue = attendu.gauche + attendu.reliure;
      if (!proche(gaucheTotale, gaucheAttendue, TOLERANCE.marge)) {
        constats.push({
          erreur: `Marge gauche + reliure de ${virgule(gaucheTotale)} cm au lieu de ${virgule(gaucheAttendue)} cm (${virgule(attendu.gauche)} cm + ${virgule(attendu.reliure)} cm de reliure).`,
          emplacement: "Marge gauche",
          explication: "La marge gauche doit inclure l'espace réservé à la reliure.",
          recommandation: `Mise en page > Marges personnalisées : gauche ${virgule(attendu.gauche)} cm et reliure ${virgule(attendu.reliure)} cm.`,
        });
      }
      return nonRespectee(constats);
    }
    case "PRE-ESPACEMENT": {
      const attendu = Number(p.apres);
      if (mf.espacementApresDominantPt === null) return introuvable("Espacement introuvable.");
      if (proche(mf.espacementApresDominantPt, attendu, TOLERANCE.espacement)) return OK;
      return nonRespectee([
        {
          erreur: `Espacement après paragraphe de ${mf.espacementApresDominantPt} pt au lieu de ${attendu} pt.`,
          emplacement: "Corps du texte",
          explication: `L'espacement attendu après chaque paragraphe est de ${attendu} pt.`,
          recommandation: `Paragraphe > Espacement > Après : ${attendu} pt (sur le style « Normal »).`,
        },
      ]);
    }
    case "PRE-RETRAIT": {
      const attendu = Number(p.retrait);
      if (mf.partRetraitPremiereLigne === null)
        return introuvable("Pas assez de paragraphes pour mesurer le retrait de première ligne.");
      const constats: Constat[] = [];
      if (mf.partRetraitPremiereLigne < TOLERANCE.retrait) {
        constats.push({
          erreur: `${Math.round(mf.partRetraitPremiereLigne * 100)} % des paragraphes ont un retrait de première ligne (${Math.round(TOLERANCE.retrait * 100)} % attendus).`,
          emplacement: "Corps du texte",
          explication: "Le retrait de première ligne signale le début de chaque paragraphe.",
          recommandation: `Paragraphe > Retrait > Spécial : De 1re ligne, ${virgule(attendu)} cm (sur le style « Normal »).`,
        });
      } else if (
        mf.retraitDominantCm !== null &&
        mf.retraitDominantCm !== undefined &&
        !proche(mf.retraitDominantCm, attendu, TOLERANCE.retraitCm)
      ) {
        constats.push({
          erreur: `Retrait de première ligne de ${virgule(mf.retraitDominantCm)} cm au lieu de ${virgule(attendu)} cm.`,
          emplacement: "Corps du texte",
          explication: `Le retrait attendu est de ${virgule(attendu)} cm.`,
          recommandation: `Paragraphe > Retrait > Spécial : De 1re ligne, ${virgule(attendu)} cm.`,
        });
      }
      return nonRespectee(constats);
    }
    case "PRE-PAGINATION": {
      if (mf.numerotationPages === null || mf.numerotationPages === undefined) {
        return introuvable("Impossible de déterminer si les pages sont numérotées.");
      }
      const lieu = p.position === "entete" ? "en haut de page" : "en bas de page";
      if (!mf.numerotationPages) {
        return nonRespectee([
          {
            erreur: "Aucune numérotation des pages détectée.",
            emplacement: "En-tête / pied de page",
            explication:
              "Les pages doivent être numérotées pour que le sommaire renvoie aux bonnes pages.",
            recommandation: `Insertion > Numéro de page > ${p.position === "entete" ? "Haut de page" : "Bas de page"}.`,
          },
        ]);
      }
      const position = mf.positionNumerotation;
      if (p.position === "indifferent" || !position || position === p.position) return OK;
      return nonRespectee([
        {
          erreur: `Numéros de page placés ${position === "entete" ? "en haut" : "en bas"} de page au lieu de ${lieu}.`,
          emplacement: position === "entete" ? "En-tête" : "Pied de page",
          explication: `Les numéros de page doivent figurer ${lieu}.`,
          recommandation: `Supprimez la numérotation actuelle puis Insertion > Numéro de page > ${p.position === "entete" ? "Haut de page" : "Bas de page"}.`,
        },
      ]);
    }
    default:
      return { statut: "non_evaluee", explication: "Vérification non disponible." };
  }
}

const TITRES_NON_NUMEROTES =
  /^(introduction|conclusion|d[ée]veloppement|r[ée]sum[ée]|abstract|sommaire|table|bibliographie|webographie|r[ée]f[ée]rences|annexes?|d[ée]dicaces?|remerciements?|listes?|sigles|glossaire|mots?[\s-]cl|avant[\s-]propos)/iu;
const TITRE_DE_PARTIE =
  /^(chapitre\s+\S+|(premi[èe]re|deuxi[èe]me|seconde|troisi[èe]me|quatri[èe]me)\s+partie|partie\s+\S+|section\s+\d)/iu;
const NUMEROTATIONS: Record<string, RegExp> = {
  decimale: /^\d+(\.\d+)*\.?\s/,
  romaine: /^(([IVXLC]+|[A-H]|\d+)\s*[.)\-–]|([IVXLC]+|[A-H])(\.([IVXLC]+|[A-Za-z]|\d+))+[.)]?)\s/,
  indifferente: /^(\d+|[IVXLC]+|[A-H])(\.([IVXLC]+|[A-Za-z]|\d+))*\s*[.)\-–]?\s/,
};
const LIBELLES_NUMEROTATION: Record<string, string> = {
  decimale: "décimale (1., 1.1, 1.1.1)",
  romaine: "romaine puis alphabétique (I., A., 1.)",
  indifferente: "cohérente",
};

/** Titres dont le niveau dépasse de plus d'un celui du titre précédent (Titre 1 puis Titre 3). */
function sautsDeNiveau(plan: TitrePlan[], complet: boolean): Constat[] {
  return plan.flatMap((t, i): Constat[] => {
    const precedent = plan[i - 1];
    // Une partie déposée seule peut commencer à n'importe quel niveau.
    if (!precedent && !complet) return [];
    const attendu = (precedent?.niveau ?? 0) + 1;
    if (t.niveau <= attendu) return [];
    return [
      {
        erreur: precedent
          ? `Saut de niveau : un titre de niveau ${t.niveau} suit directement un titre de niveau ${precedent.niveau}.`
          : `Le premier titre du document est de niveau ${t.niveau} au lieu de 1.`,
        extrait: t.titre,
        explication: precedent
          ? `« ${t.titre} » vient après « ${precedent.titre} » : il manque un titre de niveau ${attendu} entre les deux.`
          : "La hiérarchie des titres commence au niveau 1.",
        recommandation: `Appliquez le style « Titre ${attendu} » à ce titre${precedent ? `, ou ajoutez le titre de niveau ${attendu} manquant` : ""}.`,
      },
    ];
  });
}

function verifierTitres(e: EntreeVerification): Verdict {
  const mf = e.miseEnForme;
  if (!mf) return introuvable("Mise en forme du fichier introuvable.");
  if (mf.partTitresStyles === null) {
    // Une courte page déposée seule peut ne pas avoir de titre, pas un document ou un développement.
    const titresAttendus =
      e.complet || e.sections.some((s) => s.livrableId === "STR-DEVELOPPEMENT" && s.trouvee);
    if (!titresAttendus) return OK;
    return nonRespectee([
      {
        erreur: "Aucun titre repéré dans le document.",
        emplacement: "Ensemble du texte",
        explication:
          "Le texte doit être organisé en titres hiérarchisés. Aucun passage n'utilise un style de titre ni n'a l'apparence d'un titre.",
        recommandation:
          "Appliquez les styles « Titre 1 », « Titre 2 »... aux titres de vos chapitres et sections (Accueil > Styles).",
      },
    ]);
  }
  // Pages créées par l'encadreur (« Avis du jury ») : elles ne sont pas des chapitres à numéroter.
  const pagesCreees = new Set(
    e.sections.flatMap((s) =>
      s.trouvee &&
      s.titre &&
      !s.livrableId.startsWith("STR-") &&
      !e.chapitres?.some((c) => memeTitreDeChapitre(c.titre, s.titre!))
        ? [s.titre]
        : []
    )
  );
  const titres = e.extraitCible
    .split("\n")
    .filter((l) => l.startsWith("## ") && !pagesCreees.has(nettoyerTitre(l)))
    .map((l) => l.slice(3).trim())
    .filter(
      (t) => !TITRES_NON_NUMEROTES.test(nettoyerTitre(`## ${t}`)) && !TITRES_NON_NUMEROTES.test(t)
    );
  const constats: Constat[] = [];
  if (mf.partTitresStyles < 0.8) {
    constats.push({
      erreur: `${Math.round(mf.partTitresStyles * 100)} % des titres utilisent un style de titre (80 % attendus).`,
      emplacement: "Titres du document",
      explication:
        "Sans styles de titre (Titre 1, Titre 2...), la hiérarchie n'est pas reconnue et la table des matières ne peut pas être générée automatiquement.",
      recommandation: "Appliquez les styles « Titre 1 », « Titre 2 »... à vos titres.",
    });
  }
  const style = NUMEROTATIONS[e.parametres.numerotation]
    ? e.parametres.numerotation
    : "indifferente";
  const nonConformes = titres.filter(
    (t) => !TITRE_DE_PARTIE.test(t) && !NUMEROTATIONS[style].test(t)
  );
  if (titres.length >= 3 && nonConformes.length / titres.length > 0.3) {
    constats.push({
      erreur: `${nonConformes.length} titre(s) sur ${titres.length} ne suivent pas la numérotation ${LIBELLES_NUMEROTATION[style]}.`,
      extrait: nonConformes[0],
      explication: `Les titres des chapitres et sections doivent suivre une numérotation ${LIBELLES_NUMEROTATION[style]}.`,
      recommandation:
        "Numérotez vos titres avec une liste à plusieurs niveaux liée aux styles de titre (Accueil > Liste à plusieurs niveaux).",
    });
  }
  constats.push(...sautsDeNiveau(mf.plan ?? [], e.complet));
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
          (s) => s.trouvee && ["STR-LISTES", "STR-SOMMAIRE", "STR-TDM"].includes(s.livrableId)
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
  const parChapitre = e.parametres.numerotation === "chapitre";
  const mauvaisFormat = liste.filter((l) => l.cle.includes("-") !== parChapitre);
  if (mauvaisFormat.length > 0) {
    constats.push({
      erreur: parChapitre
        ? `${mauvaisFormat.length} légende(s) sans numéro de chapitre (attendu : « Figure 1.2 »).`
        : `${mauvaisFormat.length} légende(s) numérotée(s) par chapitre au lieu d'une numérotation continue.`,
      extrait: mauvaisFormat[0].ligne,
      explication: parChapitre
        ? "Les figures et tableaux doivent être numérotés par chapitre (numéro du chapitre, puis rang)."
        : "Les figures et tableaux doivent être numérotés en continu dans tout le document (1, 2, 3...).",
      recommandation: parChapitre
        ? "Références > Insérer une légende > Numérotation > Inclure le numéro de chapitre."
        : "Références > Insérer une légende > Numérotation : décochez « Inclure le numéro de chapitre ».",
    });
  }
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
        explication: "Les figures et tableaux doivent être numérotés sans saut ni doublon.",
        recommandation:
          "Utilisez Références > Insérer une légende pour une numérotation automatique.",
      });
    }
    attendu.set(l.cle, Math.max(prochain, l.numero + 1));
  }
  return nonRespectee(constats);
}

/** Une page très dense, en interligne simple, contient environ 700 mots. */
const MOTS_PAR_PAGE_MAX = 800;

function verifierVolume(e: EntreeVerification): Verdict {
  const min = Number(e.parametres.min);
  const max = Number(e.parametres.max);
  const mots = e.texteComplet.split(/\s+/).filter(Boolean).length;
  let pages = e.miseEnForme?.pages ?? null;
  // Le nombre de pages est écrit par le logiciel, qui ne le met pas toujours à jour (« 1 page » pour
  // un mémoire entier). Absent ou invraisemblable : estimation à 300 mots par page.
  const estimation = !pages || mots / pages > MOTS_PAR_PAGE_MAX;
  if (!pages || estimation) pages = Math.max(1, Math.round(mots / 300));
  // Une estimation ne justifie pas de refuser un document proche des limites.
  const marge = estimation ? 0.2 : 0;
  if (pages >= min * (1 - marge) && pages <= max * (1 + marge)) return OK;
  const precision = estimation ? " (estimation à partir du nombre de mots)" : "";
  return nonRespectee([
    {
      erreur: `${pages} page${pages > 1 ? "s" : ""}${precision}, hors de la fourchette attendue (${min} à ${max} pages).`,
      emplacement: "Document complet",
      explication: `Le volume attendu est de ${min} à ${max} pages.`,
      recommandation:
        pages < min
          ? "Développez les parties trop courtes."
          : "Resserrez le propos ou déplacez des éléments en annexe.",
    },
  ]);
}

// --- Rigueur -------------------------------------------------------------------------------

function verifierEquilibre(e: EntreeVerification): Verdict {
  const liste = e.chapitres ?? chapitres(e.complet ? e.texteComplet : e.extraitCible);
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
      recommandation: "Ajoutez la référence après la citation, par exemple (Diallo, 2019, p. 12).",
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
  const norme = e.parametres.norme ?? "";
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
    "APA 7": "Diallo, A. (2020). Titre de l'ouvrage. Éditeur.",
    "ISO 690": "DIALLO, Aïda. Titre de l'ouvrage. Dakar : Éditeur, 2020.",
    Vancouver: "1. Diallo A, Ndour P. Titre de l'article. Revue. 2020;12(3):45-50.",
    IEEE: "[1] A. Diallo, « Titre de l'article », Revue, vol. 12, p. 45-50, 2020.",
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
