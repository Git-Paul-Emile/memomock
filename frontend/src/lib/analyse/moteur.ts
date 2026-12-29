/**
 * Moteur d'analyse d'un dépôt (sous-système 2 du MVP).
 *
 * Entrées : le texte et la mise en forme du dépôt, et le profil pédagogique de la classe.
 * Sortie : résultats structurés par option de règle et par livrable. Le moteur n'invente aucune
 * règle et ne met pas à jour le Kanban lui-même : c'est le rôle du suivi (lib/depots.ts +
 * kanban.ts).
 *
 * Déroulé :
 *  1. découpage du document en pages (dépôt complet) ;
 *  2. présence et contenu attendu de chaque page sélectionnée (livrable) ;
 *  3. options « automatique » : vérifications locales déterministes ;
 *  4. options « ia » et correspondance du contenu avec la page attendue : un appel à Gemini avec
 *     les pages concernées, ou plusieurs quand le document est long (lots.ts) ; à défaut, contrôle
 *     de repli prudent (verifierSansIa) et options « non évaluées », en attente de l'IA.
 */

import type { ConstatAConfirmer, ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { consignesOubliees } from "@/lib/document-depart/consignes";
import { PARTIES_RECONNUES, pageParDefaut } from "@/lib/pages/bibliotheque";
import { consigneRegle, critereRegle } from "@/lib/regles/consignes";
import { livrablesSuivis, nomLivrable, reglesDuProfil } from "@/lib/regles/profil";
import {
  LIVRABLE_DOCUMENT,
  REGLE_CONTENU_PAGE,
  REGLE_PAGE,
  type Analyse,
  type Depot,
  type LivrableProfil,
  type ProfilPedagogique,
  type ResultatRegle,
  type SectionDetectee,
} from "@/types";

import { ciblesDeRegle, type Cible } from "./cibles";
import { repartirEnLots, type Morceau } from "./lots";
import { reprendre, resultatsAReprendre, type VersionEvaluee } from "./parties-inchangees";
import { ID_DEVELOPPEMENT, memeTitreDeChapitre, segmenter } from "./segmentation";
import { localiser } from "./surlignage";
import { REGLE_CHAPITRE, verifierRegle, verifierSansIa, type Verdict } from "./verifications";

// Volume de texte par requête à l'IA (aligné sur la limite de la route serveur).
const VOLUME_PAR_REQUETE = 140_000;
// Introduction et conclusion transmises pour juger la cohérence d'ensemble (environ 20 pages chacune).
const EXTRAIT_DOCUMENT_MAX = 55_000;
const TITRES_MAX = 25_000;
// Début d'une page suffisant pour reconnaître son contenu, quand aucune autre règle ne la lit.
const EXTRAIT_CONTENU_MAX = 3_000;
const ERREURS_MAX_PAR_PARTIE = 5;

export interface EntreeAnalyse {
  depot: Pick<Depot, "type" | "livrableId" | "miseEnForme">;
  texte: string;
  profil: ProfilPedagogique;
  // Thème du mémoire : l'IA s'en sert pour repérer un texte hors sujet.
  theme?: string | null;
  // Dernière version évaluée de chaque livrable, pour un document complet.
  versions?: Map<string, VersionEvaluee>;
}

export type AppelIa = (requete: RequeteAnalyse) => Promise<ReponseAnalyse | null>;

export type ResultatMoteur = Pick<Analyse, "sections" | "resultats" | "source" | "modele">;

// Toutes les pages de la bibliothèque sont repérées, même hors profil : les options qui visent
// une page (ex. problématique → introduction) en ont besoin.
const MODELES_PAGES = PARTIES_RECONNUES.map((p) => p.modele as string);

/**
 * Règles mesurées exactement (valeurs lues dans le fichier) : pas de faux positif possible
 * hors tolérance, donc pas de confirmation par l'IA. Les autres règles automatiques reposent sur
 * des motifs textuels et leurs erreurs sont soumises à l'IA.
 */
const REGLES_MESUREES = new Set([
  "PRE-FORMAT",
  "PRE-POLICE",
  "PRE-POLICE-TITRES",
  "PRE-INTERLIGNE",
  "PRE-ALIGNEMENT",
  "PRE-MARGES",
  "PRE-ESPACEMENT",
  "PRE-RETRAIT",
  "PRE-PAGINATION",
  "PRE-TITRES",
  "PRE-VOLUME",
]);
const CONSTATS_MAX = 80;
const CONTEXTE_CARACTERES = 400;

/** Une erreur textuelle peut être confirmée par l'IA si elle est localisée par un extrait. */
function aConfirmer(r: ResultatRegle): boolean {
  return (
    r.source === "locale" &&
    r.statut === "non_respectee" &&
    !r.repris &&
    Boolean(r.extrait) &&
    !REGLES_MESUREES.has(r.regleId) &&
    // Une consigne du document de départ est reconnue à sa forme : l'IA n'a pas à en juger.
    consignesOubliees(r.extrait ?? "").length === 0 &&
    !r.regleId.startsWith("RIG-") // repli sans IA : jamais soumis (l'IA évalue alors la règle)
  );
}

function contexteDe(texte: string, extrait: string): string {
  const position = localiser(texte, extrait);
  if (!position) return extrait;
  const debut = Math.max(0, position.debut - CONTEXTE_CARACTERES);
  const fin = Math.min(texte.length, position.fin + CONTEXTE_CARACTERES);
  return texte.slice(debut, fin);
}

/**
 * Applique les verdicts de l'IA aux erreurs automatiques : confirmées, écartées (faux
 * positifs) ou, sans verdict, signalées comme non confirmées. Quand toutes les erreurs d'une
 * règle sur un livrable sont écartées, la règle devient respectée, avec la justification.
 */
export function appliquerVerdicts(
  resultats: ResultatRegle[],
  constats: Map<number, string>,
  verdicts: ReponseAnalyse["verdicts"] | null
): ResultatRegle[] {
  const parId = new Map((verdicts ?? []).map((v) => [v.constatId, v]));
  const ecartes = new Map<string, string[]>();
  const conserves: ResultatRegle[] = [];
  resultats.forEach((r, index) => {
    if (!aConfirmer(r)) return void conserves.push(r);
    const verdict = parId.get(constats.get(index) ?? "");
    if (verdict && !verdict.confirme) {
      const cle = `${r.regleId}|${r.livrableId}`;
      ecartes.set(cle, [...(ecartes.get(cle) ?? []), verdict.justification ?? r.erreur ?? ""]);
      return;
    }
    conserves.push({ ...r, confirmation: verdict?.confirme ? "confirmee_ia" : "non_confirmee" });
  });
  for (const [cle, justifications] of ecartes) {
    const [regleId, livrableId] = cle.split("|");
    if (conserves.some((r) => r.regleId === regleId && r.livrableId === livrableId)) continue;
    conserves.push({
      regleId,
      livrableId,
      statut: "respectee",
      explication: `Détection automatique écartée par l'IA : ${justifications.filter(Boolean).join(" ")}`,
      source: "gemini",
    });
  }
  return conserves;
}

function versResultats(
  regleId: string,
  livrableId: string,
  verdict: Verdict,
  source: ResultatRegle["source"]
): ResultatRegle[] {
  if (verdict.statut !== "non_respectee") {
    return [
      {
        regleId,
        livrableId,
        statut: verdict.statut,
        explication: verdict.explication ?? null,
        source,
      },
    ];
  }
  return verdict.constats.map((c) => ({
    regleId,
    livrableId,
    statut: "non_respectee" as const,
    erreur: c.erreur,
    extrait: c.extrait ?? null,
    emplacement: c.emplacement ?? null,
    explication: c.explication,
    recommandation: c.recommandation,
    source,
  }));
}

/** Texte condensé « document » pour les règles globales confiées à l'IA (plan, cohérence). */
function texteDocumentCondense(texte: string, sections: SectionDetectee[]): string {
  const titres = texte
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3))
    .join("\n")
    .slice(0, TITRES_MAX);
  const partie = (id: string) => {
    const s = sections.find((x) => x.livrableId === id && x.trouvee);
    return s ? texte.slice(s.debut, s.fin).slice(0, EXTRAIT_DOCUMENT_MAX) : "(absente)";
  };
  return `TITRES DU DOCUMENT :\n${titres || "(aucun titre détecté)"}\n\nINTRODUCTION :\n${partie("STR-INTRO")}\n\nCONCLUSION :\n${partie("STR-CONCLUSION")}`;
}

interface RegleIa {
  // Identifiant dans la requête ; diffère de `regleId` pour les règles de contenu (une par page).
  cle: string;
  regleId: string;
  libelle: string;
  critere: string;
  consigne: string;
  cibles: Cible[];
  // Règle « le texte correspond à la page » : jugée sur le premier extrait seulement.
  contenu?: boolean;
}

/** Pages où le sujet du mémoire doit se retrouver (une page de garde ou un sommaire, non). */
const PAGES_DU_SUJET = new Set(["STR-RESUME", "STR-INTRO", ID_DEVELOPPEMENT, "STR-CONCLUSION"]);

function regleContenu(
  livrable: LivrableProfil,
  section: SectionDetectee,
  theme: string | null
): RegleIa {
  const surLeSujet = theme && (livrable.chapitre || PAGES_DU_SUJET.has(livrable.modele ?? ""));
  const contenu = livrable.chapitre
    ? `Le texte est bien un chapitre d'un travail académique qui traite de « ${livrable.nom} ».`
    : `Le texte est bien une page « ${livrable.nom} » d'un travail académique. ${livrable.description}`;
  // Le thème passe avant la description : la limite de longueur ne doit pas le couper.
  const sujet = surLeSujet ? `Il se rapporte au thème du mémoire : « ${theme} ». ` : "";
  return {
    cle: `CONTENU:${livrable.id}`,
    regleId: REGLE_CONTENU_PAGE,
    libelle: `Contenu ${livrable.chapitre ? "du chapitre" : "de la page"} « ${livrable.nom} »`,
    critere: `${sujet}${contenu}`.slice(0, 900),
    consigne: `Signale seulement un texte sans rapport avec la page attendue (autre partie, autre type de document, contenu hors sujet).${surLeSujet ? " Un texte qui traite manifestement d'un autre sujet que le thème du mémoire est hors sujet." : ""} Une page imparfaite ou incomplète mais reconnaissable respecte la règle.`,
    cibles: [
      {
        livrableId: livrable.id,
        partieId: livrable.id,
        debut: section.debut,
        fin: section.fin,
      },
    ],
    contenu: true,
  };
}

/** Option visant une page qui n'est ni un livrable du profil, ni présente dans le document. */
function pageViseeIntrouvable(regleId: string, libelle: string, cible: string): ResultatRegle {
  const base = { regleId, livrableId: LIVRABLE_DOCUMENT, source: "locale" as const };
  const page = pageParDefaut(cible);
  if (!page) {
    // Page créée par l'encadreur, absente du profil : l'étudiant n'y peut rien.
    return {
      ...base,
      statut: "non_evaluee",
      explication:
        "Cette option vérifie une page qui ne fait pas partie du profil : elle ne peut pas être évaluée.",
    };
  }
  return {
    ...base,
    statut: "non_respectee",
    erreur: `« ${page.titre} » introuvable : « ${libelle} » ne peut pas être vérifié.`,
    emplacement: "Document complet",
    explication: `Cette règle porte sur la page « ${page.titre} », qui n'a pas été repérée dans le document.`,
    recommandation: `Ajoutez cette page avec un titre explicite (« ${page.titre} »).`,
  };
}

/** Une règle porte-t-elle sur ce morceau de texte ? */
const concerne = (regle: RegleIa, partieId: string, morceau: Morceau) =>
  morceau.partieId === partieId && (!regle.contenu || morceau.indice === 0);

function construireRequete(
  profil: ProfilPedagogique,
  theme: string | null,
  depot: Pick<Depot, "type">,
  lot: Morceau[],
  regles: RegleIa[],
  constats: ConstatAConfirmer[]
): RequeteAnalyse {
  return {
    niveau: profil.niveau,
    filiere: profil.filiere.slice(0, 200),
    type: depot.type,
    theme,
    plan: [...profil.livrables]
      .filter((l) => l.chapitre)
      .sort((a, b) => a.ordre - b.ordre)
      .map((l) => l.nom),
    parties: lot.map((m) => ({
      livrableId: m.partieId,
      nom:
        nomLivrable(profil, m.partieId) +
        (m.total > 1 ? ` (extrait ${m.indice + 1} sur ${m.total})` : ""),
      texte: m.texte,
    })),
    regles: regles.flatMap((r) => {
      const parties = r.cibles
        .map((c) => c.partieId)
        .filter((id) => lot.some((m) => concerne(r, id, m)));
      return parties.length === 0
        ? []
        : [
            {
              id: r.cle,
              libelle: r.libelle,
              critere: r.critere,
              consigne: r.consigne,
              parties: [...new Set(parties)],
            },
          ];
    }),
    constats,
  };
}

/**
 * Résultats d'une règle sur une partie, à partir des réponses de tous les lots qui la contiennent.
 * La règle n'est « respectée » que si chaque extrait a été évalué.
 */
function resultatsIa(
  regle: RegleIa,
  cible: Cible,
  lots: Morceau[][],
  reponses: ReponseAnalyse[],
  texte: string
): ResultatRegle[] {
  const base = {
    regleId: regle.regleId,
    livrableId: cible.livrableId,
    ...(regle.contenu ? { libelle: "Contenu de la page", regle: "Pages standard" } : {}),
  };
  const concernes = lots.flatMap((lot, i) =>
    lot.some((m) => concerne(regle, cible.partieId, m)) ? [i] : []
  );
  if (!concernes.some((i) => reponses[i])) {
    const verdict = verifierSansIa(regle.regleId, texte.slice(cible.debut, cible.fin));
    return versResultats(regle.regleId, cible.livrableId, verdict, "locale").map((r) => ({
      ...r,
      ...base,
      ...(r.statut === "non_evaluee" ? { enAttenteIa: true } : {}),
    }));
  }

  const parExtrait = concernes.map((i) =>
    (reponses[i]?.evaluations ?? []).filter(
      (e) => e.regleId === regle.cle && e.livrableId === cible.partieId
    )
  );
  const evaluations = parExtrait.flat();
  const erreurs = evaluations.filter((e) => e.statut === "non_respectee");
  const nonJugee = evaluations.find((e) => e.statut === "non_evaluee");
  const incomplete = Boolean(nonJugee) || parExtrait.some((liste) => liste.length === 0);

  const resultats: ResultatRegle[] = erreurs.slice(0, ERREURS_MAX_PAR_PARTIE).map((e) => ({
    ...base,
    statut: "non_respectee",
    erreur: e.erreur,
    extrait: e.extrait,
    explication: e.explication,
    recommandation: e.recommandation,
    source: "gemini",
  }));
  if (incomplete) {
    resultats.push({
      ...base,
      statut: "non_evaluee",
      explication:
        nonJugee?.explication ??
        (evaluations.length > 0
          ? "L'IA n'a évalué qu'une partie du texte pour cette règle."
          : "L'IA n'a pas renvoyé d'évaluation pour cette règle."),
      source: "gemini",
      enAttenteIa: true,
    });
  } else if (erreurs.length === 0) {
    resultats.push({
      ...base,
      statut: "respectee",
      explication: evaluations.find((e) => e.explication)?.explication ?? null,
      source: "gemini",
    });
  }
  return resultats;
}

export async function analyserDepot(
  entree: EntreeAnalyse,
  appelIa: AppelIa
): Promise<ResultatMoteur> {
  const { depot, texte, profil } = entree;
  const theme = entree.theme?.trim() || null;
  const complet = depot.type === "complet";
  const personnalisees = profil.livrables
    .filter((l) => !l.modele && !l.chapitre)
    .map((l) => ({ id: l.id, titre: l.nom }));
  const chapitres = [...profil.livrables]
    .filter((l) => l.chapitre)
    .sort((a, b) => a.ordre - b.ordre)
    .map((l) => ({ id: l.id, titre: l.nom }));
  const partieDeposee = { trouvee: true, debut: 0, fin: texte.length, titre: null };
  const sections: SectionDetectee[] = complet
    ? segmenter(
        texte,
        [...MODELES_PAGES, ...[...personnalisees, ...chapitres].map((p) => p.id)],
        personnalisees,
        chapitres
      )
    : [
        { livrableId: depot.livrableId ?? "", ...partieDeposee },
        // Un chapitre est contrôlé comme le corps du texte (titres attendus, par exemple).
        ...(chapitres.some((c) => c.id === depot.livrableId)
          ? [{ livrableId: ID_DEVELOPPEMENT, ...partieDeposee }]
          : []),
      ];

  const livrablesProfil = new Set(livrablesSuivis(profil).map((l) => l.id));
  const ctx = {
    texte,
    type: depot.type,
    livrableDepose: depot.livrableId,
    sections,
    livrablesProfil,
    chapitres: chapitres.map((c) => c.id),
    pagesPersonnalisees: new Set(personnalisees.map((p) => p.id)),
  };

  const resultats: ResultatRegle[] = [];
  const trouvee = (id: string) => sections.find((s) => s.livrableId === id && s.trouvee);

  const inchanges = new Map(
    complet
      ? profil.livrables.flatMap((l) => {
          const s = trouvee(l.id);
          const version = entree.versions?.get(l.id);
          return s ? [[l.id, resultatsAReprendre(version, texte.slice(s.debut, s.fin))]] : [];
        })
      : []
  );
  const chapitresTrouves = chapitres.flatMap((c) => {
    const s = trouvee(c.id);
    return s ? [{ titre: c.titre, longueur: s.fin - s.debut }] : [];
  });

  // Pages (livrables) : présence dans un document complet, puis contenu attendu.
  for (const livrable of profil.livrables) {
    if (!complet && livrable.id !== depot.livrableId) continue;
    const section = trouvee(livrable.id);
    const type = livrable.chapitre ? "Chapitre" : "Page";
    if (!section) {
      if (livrable.obligatoire) {
        resultats.push({
          regleId: REGLE_PAGE,
          livrableId: livrable.id,
          statut: "non_respectee",
          erreur: `${type} « ${livrable.nom} » introuvable dans le document.`,
          emplacement: "Document complet",
          explication: `Aucun titre correspondant à « ${livrable.nom} » n'a été repéré. ${livrable.description}`,
          recommandation: livrable.chapitre
            ? `Donnez à ce chapitre le même titre que dans votre plan (« Chapitre ${livrable.chapitre} : ${livrable.nom} »), avec un style de titre, ou modifiez votre plan.`
            : `Ajoutez cette page avec un titre explicite (« ${livrable.nom} »), ou déposez-la séparément.`,
          source: "locale",
        });
      }
      continue;
    }
    if (livrable.chapitre && section.titre && !memeTitreDeChapitre(section.titre, livrable.nom)) {
      resultats.push({
        regleId: REGLE_PAGE,
        livrableId: livrable.id,
        statut: "non_respectee",
        erreur: `Le titre du chapitre ${livrable.chapitre} n'est pas celui de votre plan.`,
        emplacement: `Titre dans le document : « ${section.titre} »`,
        explication: `Votre plan prévoit « ${livrable.nom} ». Ce chapitre a été reconnu par son numéro.`,
        recommandation:
          "Utilisez le même titre dans le document et dans votre plan : corrigez celui qui n'est pas à jour.",
        source: "locale",
      });
      continue;
    }
    const oubliees = consignesOubliees(texte.slice(section.debut, section.fin));
    if (oubliees.length > 0) {
      const n = oubliees.length;
      resultats.push({
        regleId: REGLE_PAGE,
        livrableId: livrable.id,
        statut: "non_respectee",
        erreur: `${n} consigne${n > 1 ? "s" : ""} du document de départ ${n > 1 ? "sont restées" : "est restée"} dans le texte.`,
        extrait: oubliees[0],
        explication:
          "Le document de départ contient des consignes entre crochets, à la place du texte à écrire.",
        recommandation:
          "Remplacez chaque consigne par votre texte, ou supprimez-la. Pour un sommaire ou une liste : clic droit, puis « Mettre à jour les champs ».",
        source: "locale",
      });
      continue;
    }
    const modele = livrable.chapitre ? REGLE_CHAPITRE : livrable.modele;
    const verdict: Verdict = modele
      ? verifierRegle({
          regleId: modele,
          parametres: {},
          extraitCible: texte.slice(section.debut, section.fin),
          texteComplet: texte,
          sections,
          miseEnForme: depot.miseEnForme,
          niveau: profil.niveau,
          complet,
        })
      : { statut: "respectee", explication: "Page présente dans le document." };
    resultats.push(...versResultats(REGLE_PAGE, livrable.id, verdict, "locale"));
  }

  const reglesIa: RegleIa[] = [];

  const options = reglesDuProfil(profil);
  const parOption = new Map(options.map((o) => [o.regle.id, o]));

  for (const { regle, parametres } of options) {
    const toutes = ciblesDeRegle(regle, ctx);
    if (complet && regle.cible && toutes.length === 0) {
      // Page attendue par le profil : son absence est déjà signalée. Sinon, l'option ne doit pas
      // disparaître sans explication.
      if (
        !livrablesProfil.has(regle.cible) &&
        !(chapitres.length && regle.cible === ID_DEVELOPPEMENT)
      )
        resultats.push(pageViseeIntrouvable(regle.id, regle.libelle, regle.cible));
      continue;
    }
    // Partie inchangée : son évaluation précédente vaut toujours.
    const cibles = toutes.filter((c) => {
      const repris =
        c.livrableId === c.partieId && reprendre(inchanges.get(c.livrableId) ?? [], regle.id);
      if (repris) resultats.push(...repris);
      return !repris;
    });
    if (regle.verification === "automatique") {
      for (const cible of cibles) {
        const verdict = verifierRegle({
          regleId: regle.id,
          parametres,
          extraitCible: texte.slice(cible.debut, cible.fin),
          texteComplet: texte,
          sections,
          miseEnForme: depot.miseEnForme,
          niveau: profil.niveau,
          complet,
          ...(chapitres.length > 0 ? { chapitres: chapitresTrouves } : {}),
        });
        resultats.push(...versResultats(regle.id, cible.livrableId, verdict, "locale"));
      }
    } else if (cibles.length > 0) {
      reglesIa.push({
        cle: regle.id,
        regleId: regle.id,
        libelle: regle.libelle,
        critere: critereRegle(regle, parametres, profil.niveau),
        consigne: consigneRegle(regle, parametres, profil.niveau),
        cibles,
      });
    }
  }

  // Le texte correspond-il à la page attendue ? Un titre ou le choix de l'étudiant ne suffit pas.
  for (const livrable of profil.livrables) {
    const section = trouvee(livrable.id);
    if (!section) continue;
    const repris =
      entree.versions?.get(livrable.id)?.memeSujet &&
      reprendre(inchanges.get(livrable.id) ?? [], REGLE_CONTENU_PAGE);
    if (repris) {
      resultats.push(...repris);
      continue;
    }
    reglesIa.push(regleContenu(livrable, section, theme));
  }

  // Erreurs automatiques à faire confirmer par l'IA (avec la première requête).
  const constats = new Map<number, string>();
  const constatsAConfirmer: ConstatAConfirmer[] = [];
  resultats.forEach((r, index) => {
    if (!aConfirmer(r) || constatsAConfirmer.length >= CONSTATS_MAX) return;
    const regle = parOption.get(r.regleId)?.regle;
    const id = `c${constatsAConfirmer.length + 1}`;
    constats.set(index, id);
    // Longueurs bornées aux limites de la route : un seul champ trop long ferait rejeter la requête.
    constatsAConfirmer.push({
      id,
      regle: (regle ? `${regle.libelle} — ${regle.critere}` : r.regleId).slice(0, 900),
      erreur: (r.erreur ?? "").slice(0, 400),
      extrait: r.extrait?.slice(0, 400) ?? null,
      contexte: contexteDe(texte, r.extrait!).slice(0, 1200),
    });
  });

  // Textes à transmettre, une seule fois chacun. Les règles de contenu viennent en dernier : elles
  // se contentent du début d'une page que rien d'autre ne lit.
  const textes = new Map<string, string>();
  for (const { cibles, contenu } of reglesIa) {
    for (const c of cibles) {
      if (textes.has(c.partieId)) continue;
      const partie =
        c.partieId === LIVRABLE_DOCUMENT && complet
          ? texteDocumentCondense(texte, sections)
          : texte.slice(c.debut, c.fin);
      textes.set(c.partieId, contenu ? partie.slice(0, EXTRAIT_CONTENU_MAX) : partie);
    }
  }
  const lots = repartirEnLots(textes, VOLUME_PAR_REQUETE);
  if (lots.length === 0 && constatsAConfirmer.length > 0) lots.push([]);

  const reponses: ReponseAnalyse[] = [];
  for (const [i, lot] of lots.entries()) {
    const requete = construireRequete(
      profil,
      theme,
      depot,
      lot,
      reglesIa,
      i === 0 ? constatsAConfirmer : []
    );
    // Toute défaillance de l'IA (exception, réponse vide) ramène aux contrôles locaux. Les lots
    // suivants ne sont pas envoyés : ils échoueraient de la même façon, après une longue attente.
    const reponse = await Promise.resolve()
      .then(() => appelIa(requete))
      .catch(() => null);
    if (!reponse) break;
    reponses.push(reponse);
  }

  for (const r of reglesIa) {
    for (const cible of r.cibles) {
      resultats.push(...resultatsIa(r, cible, lots, reponses, texte));
    }
  }

  return {
    sections,
    // Les noms sont conservés avec le résultat : ils restent lisibles si l'encadreur modifie ou
    // supprime ensuite l'option.
    resultats: appliquerVerdicts(resultats, constats, reponses[0]?.verdicts ?? null).map((r) => {
      const option = parOption.get(r.regleId);
      return option ? { ...r, libelle: option.regle.libelle, regle: option.nomRegle } : r;
    }),
    source: reponses.length > 0 ? "gemini" : "locale",
    modele: reponses[0]?.modele ?? null,
  };
}
