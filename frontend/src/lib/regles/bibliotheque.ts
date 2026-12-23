/**
 * Règles pédagogiques et leurs options (MVP, partie 2, mise à jour par MAJ.docx).
 *
 * Les règles ne sont pas des pages : ce sont des exigences appliquées au contenu du document.
 * Il y en a quatre : présentation et mise en page, rigueur scientifique et méthodologie, langue
 * et style rédactionnel, citations et références. L'encadreur choisit celles qu'il applique, puis
 * leurs options (police, interligne, problématique, orthographe...). Il peut les adapter et en
 * créer d'autres depuis « Mes règles » (voir catalogue.ts) : ce fichier contient les originaux.
 *
 * Les options de présentation se configurent par des listes de choix, comme dans les boîtes de
 * dialogue de Microsoft Word : l'encadreur ne saisit aucune valeur librement. Chaque option porte
 * une consigne détaillée qui dit à l'étudiant ce qu'il doit faire, complétée par les valeurs
 * choisies (voir consignes.ts).
 */

import {
  LIBELLES_REGLE,
  type ChoixParametre,
  type Niveau,
  type OptionRegle,
  type ParametreRegle,
  type RegleId,
  type RegleStandardId,
} from "@/types";

/** Normes proposées, avec ce qui les distingue. Les références citées en exemple sont fictives. */
export const NORMES_BIBLIOGRAPHIQUES: readonly ChoixParametre[] = [
  {
    valeur: "APA 7",
    libelle: "APA 7",
    description:
      "7e édition de l'American Psychological Association. Citation auteur-date dans le texte, (Dupont, 2019), et bibliographie par ordre alphabétique. Courante en psychologie, éducation, gestion et sciences sociales.",
    exemple: "Dupont, J. (2019). Gérer un projet numérique. Éditions du Savoir.",
  },
  {
    valeur: "ISO 690",
    libelle: "ISO 690",
    description:
      "Norme internationale, courante dans les universités francophones. Elle fixe les éléments d'une référence et leur ordre, mais laisse le choix de la ponctuation et du mode de citation (auteur-date, numéros ou notes) : gardez la même présentation partout.",
    exemple: "DUPONT, Jean. Gérer un projet numérique. Paris : Éditions du Savoir, 2019.",
  },
  {
    valeur: "Vancouver",
    libelle: "Vancouver",
    description:
      "Norme des revues médicales. Les sources sont numérotées dans leur ordre d'apparition, (1), et la bibliographie suit cet ordre, pas l'ordre alphabétique. Courante en médecine et en santé.",
    exemple: "1. Dupont J. Gérer un projet numérique. Paris: Éditions du Savoir; 2019.",
  },
  {
    valeur: "IEEE",
    libelle: "IEEE",
    description:
      "Norme de l'Institute of Electrical and Electronics Engineers. Numéros entre crochets, [1], dans l'ordre d'apparition ; la bibliographie suit cet ordre. Courante en informatique, électronique et ingénierie.",
    exemple: "[1] J. Dupont, Gérer un projet numérique. Paris: Éditions du Savoir, 2019.",
  },
];

/** Volume attendu (pages) proposé par défaut selon le niveau - règle PRE-VOLUME. */
export const VOLUME_PAGES: Record<Niveau, { min: number; max: number }> = {
  licence: { min: 40, max: 70 },
  master: { min: 60, max: 120 },
  doctorat: { min: 150, max: 400 },
};

const virgule = (n: number) => String(n).replace(".", ",");

function plage(debut: number, fin: number, pas: number, unite: string): ParametreRegle["choix"] {
  const choix: ParametreRegle["choix"] = [];
  for (let v = debut; v <= fin + 1e-9; v += pas) {
    const valeur = String(Math.round(v * 100) / 100);
    choix.push({ valeur, libelle: `${virgule(Number(valeur))} ${unite}` });
  }
  return choix;
}

const MARGE = plage(1, 4, 0.25, "cm");

export const POLICES = [
  "Times New Roman",
  "Arial",
  "Calibri",
  "Cambria",
  "Garamond",
  "Georgia",
  "Book Antiqua",
  "Century Gothic",
  "Verdana",
] as const;

export const FORMATS_PAGE: Record<string, { libelle: string; largeur: number; hauteur: number }> = {
  A4: { libelle: "A4 (21 × 29,7 cm)", largeur: 210, hauteur: 297 },
  A5: { libelle: "A5 (14,8 × 21 cm)", largeur: 148, hauteur: 210 },
  Lettre: { libelle: "Lettre US (21,59 × 27,94 cm)", largeur: 216, hauteur: 279 },
};

export const OPTIONS: readonly OptionRegle[] = [
  // --- B. Présentation et mise en page ----------------------------------------------------
  {
    id: "PRE-FORMAT",
    regle: "presentation",
    libelle: "Format de page",
    description: "Format du papier utilisé pour toutes les pages.",
    critere: "Dimensions de page conformes au format choisi (tolérance 3 mm).",
    consigne:
      "Réglez le format de page sur {format}, pour tout le document. Dans Word : Mise en page > Taille > {format}. Vérifiez qu'aucune section n'utilise un autre format.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "format",
        libelle: "Format",
        choix: Object.entries(FORMATS_PAGE).map(([valeur, f]) => ({ valeur, libelle: f.libelle })),
        defaut: "A4",
      },
    ],
  },
  {
    id: "PRE-POLICE",
    regle: "presentation",
    libelle: "Police et taille des caractères",
    description: "Police et taille du corps du texte.",
    critere:
      "Police dominante et taille dominante du corps du texte conformes aux valeurs choisies.",
    consigne:
      "Écrivez le corps du texte en {police}, taille {taille} pt. Le plus simple : modifiez le style « Normal » (Accueil > Styles > clic droit sur Normal > Modifier) plutôt que de changer la police paragraphe par paragraphe.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "police",
        libelle: "Police",
        choix: POLICES.map((p) => ({ valeur: p, libelle: p })),
        defaut: "Times New Roman",
      },
      {
        cle: "taille",
        libelle: "Taille",
        choix: ["10", "10.5", "11", "11.5", "12", "13", "14"].map((t) => ({
          valeur: t,
          libelle: `${virgule(Number(t))} pt`,
        })),
        defaut: "12",
      },
    ],
  },
  {
    id: "PRE-POLICE-TITRES",
    regle: "presentation",
    libelle: "Police et taille des titres",
    description: "Police et taille de chaque niveau de titre (Titre 1, Titre 2, Titre 3).",
    critere:
      "Chaque titre utilisant les styles « Titre 1 » à « Titre 3 » a la police et la taille choisies pour son niveau (fichier .docx).",
    consigne:
      "Écrivez les titres de niveau 1 en {police1}, {taille1} pt ; de niveau 2 en {police2}, {taille2} pt ; de niveau 3 en {police3}, {taille3} pt. Dans Word : Accueil > Styles > clic droit sur « Titre 1 » (puis 2 et 3) > Modifier. Tous les titres du même niveau changent alors en une fois.",
    portee: "document",
    verification: "automatique",
    parametres: [1, 2, 3].flatMap((niveau) => [
      {
        cle: `police${niveau}`,
        libelle: `Titre ${niveau} : police`,
        choix: POLICES.map((p) => ({ valeur: p, libelle: p })),
        defaut: "Times New Roman",
      },
      {
        cle: `taille${niveau}`,
        libelle: `Titre ${niveau} : taille`,
        choix: ["11", "12", "13", "14", "15", "16", "18", "20", "22", "24"].map((t) => ({
          valeur: t,
          libelle: `${t} pt`,
        })),
        defaut: ["16", "14", "13"][niveau - 1],
      },
    ]),
  },
  {
    id: "PRE-INTERLIGNE",
    regle: "presentation",
    libelle: "Interligne",
    description: "Espace entre les lignes d'un même paragraphe.",
    critere: "Interligne dominant du corps du texte conforme à la valeur choisie (tolérance 0,1).",
    consigne:
      "Appliquez un interligne {interligne} au corps du texte : Accueil > Paragraphe > Interligne > {interligne}. Réglez-le dans le style « Normal » pour qu'il s'applique partout.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "interligne",
        libelle: "Interligne",
        choix: [
          { valeur: "1", libelle: "Simple" },
          { valeur: "1.15", libelle: "1,15" },
          { valeur: "1.5", libelle: "1,5 ligne" },
          { valeur: "2", libelle: "Double" },
        ],
        defaut: "1.5",
      },
    ],
  },
  {
    id: "PRE-ALIGNEMENT",
    regle: "presentation",
    libelle: "Alignement du texte",
    description: "Alignement horizontal des paragraphes du corps du texte.",
    critere: "Au moins 80 % des paragraphes du corps du texte ont l'alignement choisi.",
    consigne:
      "Alignez les paragraphes du corps du texte : {alignement}. Dans Word : Accueil > Paragraphe > {alignement}. Les titres, légendes et listes ne sont pas concernés.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "alignement",
        libelle: "Alignement",
        choix: [
          { valeur: "justifie", libelle: "Justifié" },
          { valeur: "gauche", libelle: "Aligné à gauche" },
        ],
        defaut: "justifie",
      },
    ],
  },
  {
    id: "PRE-MARGES",
    regle: "presentation",
    libelle: "Marges et marge de reliure",
    description: "Marges de la page et espace réservé à la reliure (à gauche).",
    critere: "Marges conformes aux valeurs choisies (tolérance 0,3 cm).",
    consigne:
      "Réglez les marges : haut {haut} cm, bas {bas} cm, gauche {gauche} cm, droite {droite} cm, reliure {reliure} cm à gauche. Dans Word : Mise en page > Marges > Marges personnalisées.",
    portee: "document",
    verification: "automatique",
    parametres: [
      { cle: "haut", libelle: "Haut", choix: MARGE, defaut: "2.5" },
      { cle: "bas", libelle: "Bas", choix: MARGE, defaut: "2.5" },
      { cle: "gauche", libelle: "Gauche", choix: MARGE, defaut: "2.5" },
      { cle: "droite", libelle: "Droite", choix: MARGE, defaut: "2.5" },
      { cle: "reliure", libelle: "Reliure", choix: plage(0, 2, 0.25, "cm"), defaut: "1" },
    ],
  },
  {
    id: "PRE-ESPACEMENT",
    regle: "presentation",
    libelle: "Espacement des paragraphes",
    description: "Espace laissé après chaque paragraphe.",
    critere: "Espacement après paragraphe dominant égal à la valeur choisie (tolérance 2 pt).",
    consigne:
      "Laissez un espacement de {apres} pt après chaque paragraphe, sans lignes vides ajoutées à la main. Dans Word : Paragraphe > Espacement > Après : {apres} pt.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "apres",
        libelle: "Après le paragraphe",
        choix: ["0", "3", "6", "8", "10", "12", "18"].map((v) => ({
          valeur: v,
          libelle: `${v} pt`,
        })),
        defaut: "6",
      },
    ],
  },
  {
    id: "PRE-RETRAIT",
    regle: "presentation",
    libelle: "Retrait de première ligne",
    description: "Décalage de la première ligne de chaque paragraphe.",
    critere:
      "Au moins 60 % des paragraphes ont un retrait de première ligne proche de la valeur choisie (tolérance 0,2 cm).",
    consigne:
      "Commencez chaque paragraphe du corps du texte par un retrait de première ligne de {retrait} cm : Paragraphe > Retrait > Spécial : De 1re ligne, {retrait} cm. N'utilisez pas d'espaces ni de tabulations pour décaler.",
    portee: "document",
    verification: "automatique",
    parametres: [
      { cle: "retrait", libelle: "Retrait", choix: plage(0.5, 2, 0.25, "cm"), defaut: "1.25" },
    ],
  },
  {
    id: "PRE-PAGINATION",
    regle: "presentation",
    libelle: "Pagination",
    description: "Numérotation automatique des pages.",
    critere: "Présence d'une numérotation automatique des pages, à l'emplacement choisi.",
    consigne:
      "Numérotez les pages automatiquement ({position}) : Insertion > Numéro de page. N'écrivez pas les numéros à la main.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "position",
        libelle: "Emplacement",
        choix: [
          { valeur: "pied", libelle: "en bas de page" },
          { valeur: "entete", libelle: "en haut de page" },
          { valeur: "indifferent", libelle: "en haut ou en bas de page" },
        ],
        defaut: "pied",
      },
    ],
  },
  {
    id: "PRE-TITRES",
    regle: "presentation",
    libelle: "Hiérarchie et numérotation des titres",
    description: "Titres hiérarchisés par des styles et numérotés de façon cohérente.",
    critere: "Les titres utilisent des styles de titre et suivent la numérotation choisie.",
    consigne:
      "Appliquez les styles « Titre 1 », « Titre 2 », « Titre 3 » à vos titres (Accueil > Styles) et numérotez-les {numerotation}. Les titres liminaires (résumé, sommaire, introduction, conclusion, bibliographie) ne sont pas numérotés.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "numerotation",
        libelle: "Numérotation",
        choix: [
          { valeur: "decimale", libelle: "en décimal (1., 1.1, 1.1.1)" },
          { valeur: "romaine", libelle: "en romain puis lettres (I., A., 1.)" },
          { valeur: "indifferente", libelle: "selon un système cohérent" },
        ],
        defaut: "indifferente",
      },
    ],
  },
  {
    id: "PRE-CITATIONS-LONGUES",
    regle: "presentation",
    libelle: "Présentation des citations longues",
    description: "Mise en forme des citations dépassant une certaine longueur.",
    critere:
      "Toute citation de plus de {seuil} mots est isolée du texte, en retrait, sans guillemets, en interligne simple.",
    consigne:
      "Présentez toute citation de plus de {seuil} mots dans un paragraphe à part, en retrait à gauche, sans guillemets, en interligne simple et dans une taille légèrement inférieure, suivie de sa référence.",
    portee: "partie",
    verification: "ia",
    parametres: [
      {
        cle: "seuil",
        libelle: "Citation longue au-delà de",
        choix: ["30", "40", "50"].map((v) => ({ valeur: v, libelle: `${v} mots` })),
        defaut: "40",
      },
    ],
  },
  {
    id: "PRE-FIGURES",
    regle: "presentation",
    libelle: "Numérotation et présentation des tableaux et figures",
    description: "Légendes numérotées des tableaux et figures.",
    critere:
      "Chaque tableau et figure a une légende « Tableau n : titre » ou « Figure n : titre » numérotée sans saut ni doublon.",
    consigne:
      "Donnez à chaque tableau et figure une légende numérotée {numerotation}, sous la forme « Figure 1 : titre » ou « Tableau 1 : titre ». Utilisez Références > Insérer une légende pour une numérotation automatique.",
    portee: "document",
    verification: "automatique",
    parametres: [
      {
        cle: "numerotation",
        libelle: "Numérotation",
        choix: [
          { valeur: "continue", libelle: "en continu dans tout le document (1, 2, 3)" },
          { valeur: "chapitre", libelle: "par chapitre (1.1, 1.2, 2.1)" },
        ],
        defaut: "continue",
      },
    ],
  },
  {
    id: "PRE-VOLUME",
    regle: "presentation",
    libelle: "Volume minimal et maximal du document",
    description: "Nombre de pages attendu pour le document complet.",
    critere: "Nombre de pages compris entre {min} et {max}.",
    consigne:
      "Le document complet doit compter entre {min} et {max} pages, annexes comprises. Développez les parties trop courtes ou déplacez en annexe les éléments secondaires.",
    portee: "document",
    verification: "automatique",
    parametres: [
      { cle: "min", libelle: "Minimum", choix: plage(10, 500, 5, "pages"), defaut: "" },
      { cle: "max", libelle: "Maximum", choix: plage(10, 500, 5, "pages"), defaut: "" },
    ],
  },

  // --- C. Rigueur scientifique et méthodologie ---------------------------------------------
  {
    id: "RIG-PROBLEMATIQUE",
    regle: "rigueur",
    libelle: "Clarté et pertinence de la problématique",
    description: "La problématique est formulée explicitement et découle du contexte.",
    critere: "Une problématique claire est énoncée dans l'introduction.",
    consigne:
      "Formulez explicitement la problématique dans l'introduction générale, idéalement sous forme d'une question centrale, après avoir présenté le contexte qui la justifie.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-QUESTIONS",
    regle: "rigueur",
    libelle: "Cohérence des questions de recherche",
    description: "Les questions de recherche découlent de la problématique.",
    critere: "Des questions de recherche sont posées et sont cohérentes avec la problématique.",
    consigne:
      "Déclinez la problématique en questions de recherche précises (question principale et questions spécifiques), chacune en lien direct avec elle.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-HYPOTHESES",
    regle: "rigueur",
    libelle: "Présence et pertinence des hypothèses",
    description: "Des hypothèses répondent aux questions de recherche.",
    critere: "Des hypothèses sont formulées et répondent aux questions de recherche.",
    consigne:
      "Formulez une hypothèse, c'est-à-dire une réponse provisoire et vérifiable, pour chaque question de recherche, dans l'introduction générale.",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-OBJECTIFS",
    regle: "rigueur",
    libelle: "Cohérence des objectifs",
    description: "Les objectifs (général et spécifiques) sont annoncés et cohérents.",
    critere: "Des objectifs sont annoncés et sont cohérents avec la problématique.",
    consigne:
      "Annoncez dans l'introduction l'objectif général du travail et ses objectifs spécifiques, formulés avec des verbes d'action (analyser, concevoir, évaluer...).",
    portee: "partie",
    verification: "ia",
    cible: "STR-INTRO",
  },
  {
    id: "RIG-PLAN",
    regle: "rigueur",
    libelle: "Logique du plan",
    description: "Le plan annoncé est suivi et l'enchaînement des parties est logique.",
    critere:
      "Le plan annoncé en introduction correspond au développement et progresse logiquement.",
    consigne:
      "Annoncez le plan à la fin de l'introduction générale et respectez-le : les parties et chapitres doivent suivre cet ordre et s'enchaîner logiquement.",
    portee: "document",
    verification: "ia",
  },
  {
    id: "RIG-EQUILIBRE",
    regle: "rigueur",
    libelle: "Équilibre des chapitres",
    description: "Les chapitres ont des volumes comparables.",
    critere: "Le plus long chapitre ne dépasse pas trois fois le plus court.",
    consigne:
      "Veillez à ce que les chapitres aient des volumes comparables : aucun ne doit dépasser trois fois la longueur du plus court.",
    portee: "partie",
    verification: "automatique",
    cible: "STR-DEVELOPPEMENT",
  },
  {
    id: "RIG-COHERENCE",
    regle: "rigueur",
    libelle: "Cohérence globale du travail",
    description: "Problématique, objectifs, résultats et conclusion se répondent.",
    critere: "La conclusion répond à la problématique et aux objectifs posés en introduction.",
    consigne:
      "Dans la conclusion générale, répondez explicitement à la problématique et dites si les hypothèses sont confirmées ou infirmées, en vous appuyant sur les résultats obtenus.",
    portee: "document",
    verification: "ia",
  },

  // --- D. Langue et style rédactionnel -----------------------------------------------------
  {
    id: "LAN-NOUS",
    regle: "langue",
    libelle: "Usage du « nous » de modestie",
    description:
      "L'auteur s'exprime avec le « nous » de modestie, pas à la première personne du singulier.",
    critere: "Absence de « je », « j' », « mon », « ma », « mes » hors dédicaces et remerciements.",
    consigne:
      "Écrivez avec le « nous » de modestie (« nous avons analysé ») et non à la première personne du singulier. Remplacez « mon, ma, mes » par « notre, nos ». Seules les dédicaces et remerciements peuvent utiliser « je ».",
    portee: "partie",
    verification: "automatique",
  },
  {
    id: "LAN-IMPERSONNEL",
    regle: "langue",
    libelle: "Utilisation de tournures impersonnelles",
    description:
      "Les tournures impersonnelles sont privilégiées pour présenter faits et résultats.",
    critere: "Les constats et résultats sont formulés de manière impersonnelle.",
    consigne:
      "Présentez les faits et résultats de manière impersonnelle (« il apparaît que », « les résultats montrent que ») plutôt qu'en vous mettant en scène.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-TON",
    regle: "langue",
    libelle: "Ton objectif et neutre",
    description: "Absence de jugements de valeur, d'exagérations et de familiarités.",
    critere: "Pas de termes subjectifs ou familiers, pas d'exclamations.",
    consigne:
      "Gardez un ton neutre et factuel : pas de points d'exclamation, de termes familiers ou emphatiques (« génial », « énorme »), ni de jugements de valeur non argumentés.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-ORTHOGRAPHE",
    regle: "langue",
    libelle: "Orthographe",
    description: "Le texte ne comporte pas de fautes d'orthographe.",
    critere: "Absence de fautes d'orthographe d'usage et d'accord.",
    consigne:
      "Relisez le texte pour corriger les fautes d'orthographe d'usage et d'accord, en vous aidant d'un correcteur.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-GRAMMAIRE",
    regle: "langue",
    libelle: "Grammaire",
    description: "Accords et constructions grammaticales corrects.",
    critere: "Absence d'erreurs grammaticales.",
    consigne:
      "Vérifiez les accords (sujet-verbe, participes passés, adjectifs) et les constructions grammaticales.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-SYNTAXE",
    regle: "langue",
    libelle: "Syntaxe",
    description: "Phrases complètes, correctement construites et lisibles.",
    critere: "Absence de phrases incomplètes, mal construites ou excessivement longues.",
    consigne:
      "Écrivez des phrases complètes et lisibles ; découpez les phrases trop longues (plus de 40 mots environ).",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-TEMPS",
    regle: "langue",
    libelle: "Cohérence des temps verbaux",
    description: "Les temps verbaux restent cohérents au sein d'une même partie.",
    critere: "Pas d'alternance injustifiée de temps verbaux.",
    consigne:
      "Gardez un temps cohérent dans chaque partie : présent pour les constats généraux, passé composé pour la démarche réalisée, sans alterner sans raison.",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "LAN-SIGLES",
    regle: "langue",
    libelle: "Définition des sigles et abréviations",
    description:
      "Chaque sigle est développé à sa première occurrence ou figure dans la liste des sigles.",
    critere: "Tout sigle est défini (développé entre parenthèses ou dans la liste des sigles).",
    consigne:
      "Développez chaque sigle à sa première apparition, sous la forme « nom complet (SIGLE) », et reprenez-le dans la liste des sigles et abréviations.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "LAN-TYPO",
    regle: "langue",
    libelle: "Typographie française",
    description: "Espaces avant « : ; ! ? », guillemets français, pas de doubles espaces.",
    critere: "Espace (insécable de préférence) avant les signes doubles ; guillemets français.",
    consigne:
      'Placez une espace insécable (Ctrl+Maj+Espace) avant « : ; ! ? » et utilisez les guillemets français « » plutôt que les guillemets droits "".',
    portee: "partie",
    verification: "automatique",
  },

  // --- E. Citations, références et intégrité académique -----------------------------------
  {
    id: "CIT-REFERENCEMENT",
    regle: "citations",
    libelle: "Référencement des idées et données empruntées",
    description: "Toute idée, donnée ou statistique empruntée est accompagnée de sa source.",
    critere: "Les données chiffrées et idées empruntées sont référencées.",
    consigne:
      "Indiquez la source de chaque idée, donnée chiffrée ou statistique empruntée, immédiatement après celle-ci (auteur, année).",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "CIT-DIRECTES",
    regle: "citations",
    libelle: "Présentation des citations directes",
    description: "Une citation directe est placée entre guillemets et suivie de sa référence.",
    critere: "Chaque passage entre guillemets de plus de cinq mots est suivi d'une référence.",
    consigne:
      "Placez toute citation mot pour mot entre guillemets « » et faites-la suivre de sa référence avec la page, par exemple (Dupont, 2019, p. 12).",
    portee: "partie",
    verification: "automatique",
  },
  {
    id: "CIT-PARAPHRASES",
    regle: "citations",
    libelle: "Référencement des paraphrases",
    description: "Une idée reformulée reste attribuée à son auteur.",
    critere: "Les reformulations d'auteurs sont accompagnées d'une référence.",
    consigne:
      "Quand vous reformulez l'idée d'un auteur, citez-le quand même : « Selon Dupont (2019), ... ».",
    portee: "partie",
    verification: "ia",
  },
  {
    id: "CIT-CORRESPONDANCE",
    regle: "citations",
    libelle: "Correspondance entre citations et bibliographie",
    description: "Chaque auteur cité dans le texte figure dans la bibliographie.",
    critere: "Les références du texte (Auteur, année) ou [n] se retrouvent dans la bibliographie.",
    consigne:
      "Vérifiez que chaque auteur cité dans le texte figure dans la bibliographie, et inversement que la bibliographie ne contient que des références citées.",
    portee: "document",
    verification: "automatique",
  },
  {
    id: "CIT-NORME",
    regle: "citations",
    libelle: "Norme bibliographique",
    description: "La bibliographie suit une norme unique choisie par l'encadreur.",
    critere: "Au moins 70 % des entrées de la bibliographie respectent la norme {norme}.",
    consigne:
      "Rédigez toutes les références de la bibliographie selon la norme {norme}, de façon homogène, et classez-les par ordre alphabétique d'auteur (ou par numéro pour Vancouver et IEEE).",
    portee: "partie",
    verification: "automatique",
    cible: "STR-BIBLIO",
    parametres: [
      {
        cle: "norme",
        libelle: "Norme",
        choix: [...NORMES_BIBLIOGRAPHIQUES],
        defaut: "APA 7",
      },
    ],
  },
  {
    id: "CIT-INFOS-BIBLIO",
    regle: "citations",
    libelle: "Vérification des informations bibliographiques",
    description: "Chaque entrée comporte au minimum un auteur, un titre et une année.",
    critere: "Chaque entrée de la bibliographie comporte une année de publication.",
    consigne:
      "Complétez chaque référence : auteur, titre, éditeur ou revue et année de publication (« s. d. » si l'année est inconnue).",
    portee: "partie",
    verification: "automatique",
    cible: "STR-BIBLIO",
  },
  {
    id: "CIT-SOURCES-FIGURES",
    regle: "citations",
    libelle: "Sources des tableaux, figures et images",
    description: "Chaque tableau, figure ou image indique sa source.",
    critere: "Chaque légende « Figure n » ou « Tableau n » est suivie d'une mention « Source : ».",
    consigne:
      "Indiquez sous chaque tableau, figure ou image sa source (« Source : auteur, année »), y compris « Source : auteur » pour vos propres réalisations.",
    portee: "document",
    verification: "automatique",
  },
];

/** Les quatre règles, avec ce qu'elles couvrent. */
export const REGLES_PRINCIPALES: readonly { id: RegleStandardId; description: string }[] = [
  {
    id: "presentation",
    description:
      "Mise en forme du document, réglée comme dans Word : format, police, interligne, marges, pagination, titres, figures et volume.",
  },
  {
    id: "rigueur",
    description:
      "Qualité de la démarche : problématique, questions, hypothèses, objectifs, plan, équilibre et cohérence du travail.",
  },
  {
    id: "langue",
    description:
      "Qualité de l'expression : orthographe, grammaire, syntaxe, ton, temps, sigles et typographie.",
  },
  {
    id: "citations",
    description:
      "Intégrité académique : référencement des sources, citations, correspondance avec la bibliographie et norme bibliographique.",
  },
];

const PAR_ID = new Map(OPTIONS.map((r) => [r.id, r]));

export function optionParId(id: string): OptionRegle | undefined {
  return PAR_ID.get(id);
}

export const ORDRE_REGLES: RegleStandardId[] = ["presentation", "rigueur", "langue", "citations"];

/** Nom d'une règle standard (null pour une règle créée par un encadreur). */
export function libelleRegleStandard(id: RegleId): string | null {
  return id in LIBELLES_REGLE ? LIBELLES_REGLE[id as RegleStandardId] : null;
}
