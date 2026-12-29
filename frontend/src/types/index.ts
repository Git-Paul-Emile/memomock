/**
 * Types partagés de MemoAssistant AI (périmètre MVP, voir documents/mvp.docx).
 *
 * Ce fichier est le contrat de données entre les écrans et l'API simulée (json-server ou mock
 * navigateur). En production, ces types correspondraient aux DTO de l'API REST
 * (Node/Express + PostgreSQL).
 *
 * Les trois sous-systèmes décrits dans le MVP sont séparés :
 *  1. gestion pédagogique : Encadreur, ProfilPedagogique, Classe, Groupe, Etudiant ;
 *  2. moteur d'analyse : Depot, Analyse, ResultatRegle ;
 *  3. suivi : EtatLivrable (Kanban), historique des versions.
 */

export type Role = "encadrant" | "etudiant";

export type Niveau = "licence" | "master" | "doctorat";

export const LIBELLES_NIVEAU: Record<Niveau, string> = {
  licence: "Licence",
  master: "Master",
  doctorat: "Doctorat",
};

// --- Comptes -------------------------------------------------------------------------------

interface CompteBase {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  createdAt: string;
}

/**
 * Encadreur : crée son compte lui-même (inscription) et gère seul ses profils, ses classes, ses
 * groupes et le suivi de ses étudiants (pas d'encadreur supplémentaire dans le MVP).
 */
export interface Encadrant extends CompteBase {
  role: "encadrant";
  // Mock uniquement : en production, seul un hachage Argon2id serait stocké côté serveur.
  motDePasse?: string;
}

/**
 * Étudiant : créé par l'import Excel. Il se connecte avec le code de sa classe puis son
 * identifiant personnel (pas de mot de passe dans le MVP). Un étudiant appartient à une seule
 * classe (règle métier).
 */
export interface Etudiant extends CompteBase {
  role: "etudiant";
  identifiant: string;
  classeId: string;
  groupeId: string | null;
  // Encadreur propriétaire de la classe : simplifie les contrôles d'accès.
  encadrantId: string;
}

export type Utilisateur = Encadrant | Etudiant;

/** Ce que l'interface garde en mémoire de l'utilisateur connecté (sans secret). */
export type UtilisateurConnecte = Omit<Encadrant, "motDePasse"> | Omit<Etudiant, "identifiant">;

// --- Pages standard (livrables) --------------------------------------------------------------

/**
 * Modèle d'une page de la bibliothèque par défaut (page de garde, introduction...). Il permet de
 * reconnaître la page dans le document même si l'encadreur a modifié son titre, et d'appliquer
 * les contrôles propres à cette page (ex. année sur la page de garde). Une page créée par
 * l'encadreur n'a pas de modèle : elle est reconnue par son titre. « STR-DEVELOPPEMENT » désigne
 * le corps du texte, qui n'est pas une page standard mais un livrable présent dans chaque profil.
 */
export type ModelePage =
  | "STR-PAGE-GARDE"
  | "STR-DEDICACES"
  | "STR-RESUME"
  | "STR-MOTS-CLES"
  | "STR-SOMMAIRE"
  | "STR-TDM"
  | "STR-LISTES"
  | "STR-INTRO"
  | "STR-DEVELOPPEMENT"
  | "STR-CONCLUSION"
  | "STR-BIBLIO"
  | "STR-ANNEXES";

export const CATEGORIE_PAGE_PAR_DEFAUT = "Structure du document";

/**
 * Page standard : partie que l'on retrouve dans les documents (page de garde, introduction...).
 * Chaque encadreur gère ses propres pages (création, modification, suppression) ; les pages de
 * la bibliothèque lui sont fournies par défaut. Dans un profil, les pages sélectionnées
 * deviennent les livrables suivis dans le Kanban.
 */
export interface PageStandard {
  id: string;
  encadrantId: string;
  categorie: string;
  titre: string;
  description: string;
  modele: ModelePage | null;
  obligatoireParDefaut: boolean;
  ordre: number;
  createdAt: string;
  updatedAt: string;
}

// --- Règles et leurs options ------------------------------------------------------------------

/**
 * Les quatre règles standard de la plateforme (MAJ.docx). L'encadreur choisit celles qu'il
 * applique ; chacune regroupe des options (ex. police, interligne pour la présentation) qu'il
 * active et paramètre. Il peut aussi créer ses propres règles et options (« Mes règles »).
 */
export type RegleStandardId = "presentation" | "rigueur" | "langue" | "citations";

/** Identifiant d'une règle : une règle standard, ou l'id d'une règle créée par l'encadreur. */
export type RegleId = string;

export const LIBELLES_REGLE: Record<RegleStandardId, string> = {
  presentation: "Présentation et mise en page",
  rigueur: "Rigueur scientifique et méthodologie",
  langue: "Langue et style rédactionnel",
  citations: "Citations, références et intégrité académique",
};

/**
 * Comment une option est vérifiée :
 *  - `automatique` : contrôle déterministe (mise en forme lue ou mesurée dans le fichier, motifs
 *    textuels confirmés par l'IA). Même résultat à chaque exécution ;
 *  - `ia` : jugement confié au modèle de langage (Gemini). Sans IA configurée, l'option est
 *    signalée « non évaluée » plutôt que devinée.
 */
export type ModeVerification = "automatique" | "ia";

/**
 * Portée : `partie` = l'option s'applique au texte de chaque livrable ; `document` = elle porte
 * sur l'ensemble du document (format de page, volume, cohérence globale...).
 */
export type PorteeRegle = "partie" | "document";

/**
 * Pages où une option est vérifiée, quand l'encadreur ne garde pas les pages habituelles : toutes
 * celles du profil, ou une liste d'identifiants de livrables.
 */
export type LieuVerification = "toutes" | string[];

export interface ChoixParametre {
  valeur: string;
  libelle: string;
  // Explication du choix (ex. à quoi correspond une norme bibliographique) et exemple.
  description?: string;
  exemple?: string;
}

/** Paramètre d'une option, choisi dans une liste (comme dans les boîtes de dialogue de Word). */
export interface ParametreRegle {
  cle: string;
  libelle: string;
  choix: ChoixParametre[];
  defaut: string;
}

/** Option d'une règle : un point précis à respecter et vérifier (ex. « Interligne »). */
export interface OptionRegle {
  id: string;
  regle: RegleId;
  libelle: string;
  description: string;
  // Ce qui est concrètement contrôlé (affiché à l'encadreur et transmis à l'IA).
  critere: string;
  /**
   * Ce qui est attendu de l'étudiant, sans explication sur la façon de faire. Les {cle} sont remplacés par les valeurs des
   * paramètres choisis par l'encadreur (voir lib/regles/consignes.ts).
   */
  consigne: string;
  portee: PorteeRegle;
  verification: ModeVerification;
  // Option évaluée sur une page précise : identifiant du livrable (modèle de la page de la
  // bibliothèque, ou id d'une page créée par l'encadreur).
  cible?: string;
  parametres?: ParametreRegle[];
  // Pages choisies par l'encadreur ; absent = pages habituelles de l'option.
  lieu?: LieuVerification | null;
  // Vrai pour une option créée par l'encadreur (toujours évaluée par l'IA).
  personnelle?: boolean;
}

/** Textes que l'encadreur peut réécrire. Le contrôle, lui, ne change pas. */
export interface TextesOption {
  libelle: string;
  // Pour une option créée par l'encadreur, la description est aussi ce que l'IA vérifie.
  description: string;
}

/** Règle créée par l'encadreur, à côté des quatre règles standard. */
export interface RegleEncadrant {
  id: string;
  encadrantId: string;
  libelle: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

/** Option créée par l'encadreur, dans une règle standard ou dans une de ses règles. */
export interface OptionEncadrant extends TextesOption {
  id: string;
  encadrantId: string;
  regleId: RegleId;
  portee: PorteeRegle;
  // Page précise à examiner (identifiant de livrable) ; null = chaque page rédigée.
  cible: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Adaptation d'une règle ou d'une option standard par un encadreur. Absente = version d'origine.
 * `masquee` : supprimée de « Mes règles » par l'encadreur (la bibliothèque étant dans le code,
 * rien n'est réellement effacé, ce qui permet de la restaurer).
 */
export interface ReglageOption {
  id: string;
  encadrantId: string;
  // Identifiant de l'option (« PRE-POLICE ») ou de la règle (« presentation »).
  optionId: string;
  masquee: boolean;
  textes: TextesOption | null;
  // Valeurs par défaut proposées dans les nouveaux profils.
  parametres: Record<string, string> | null;
  // Lieu de vérification proposé dans les nouveaux profils.
  lieu?: LieuVerification | null;
  updatedAt: string;
}

// --- Profils pédagogiques ------------------------------------------------------------------

export interface OptionSelectionnee {
  optionId: string;
  // Valeurs choisies pour les paramètres de l'option (absentes = valeurs par défaut).
  parametres?: Record<string, string> | null;
  // Pages où vérifier l'option (absent = pages habituelles).
  lieu?: LieuVerification | null;
  /**
   * Copie des textes au moment de l'enregistrement, quand ils diffèrent de la bibliothèque
   * (option réécrite ou créée par l'encadreur) : un profil verrouillé ne change pas si
   * l'encadreur modifie ensuite « Mes règles ».
   */
  textes?: TextesOption | null;
  // Où évaluer l'option ; renseigné uniquement pour une option créée par l'encadreur.
  personnelle?: { portee: PorteeRegle; cible: string | null } | null;
}

/** Règle appliquée par le profil, avec ses options activées. */
export interface RegleProfil {
  regleId: RegleId;
  // Copie du nom, pour une règle créée par l'encadreur.
  libelle?: string;
  options: OptionSelectionnee[];
}

/**
 * Livrable attendu : une page standard sélectionnée dans le profil. Ses informations sont
 * recopiées au moment de l'enregistrement du profil, pour qu'un profil verrouillé ne change pas
 * si l'encadreur modifie ou supprime ensuite la page.
 * `id` vaut le modèle de la page (ex. « STR-INTRO ») pour une page de la bibliothèque, l'id de
 * la page sinon.
 */
export interface LivrableProfil {
  id: string;
  pageId: string;
  modele: ModelePage | null;
  nom: string;
  description: string;
  categorie: string;
  obligatoire: boolean;
  ordre: number;
  // Numéro du chapitre (à partir de 1) quand le livrable est une partie du corps du texte.
  chapitre?: number;
}

/** Identifiant du pseudo-livrable qui porte les règles appliquées à tout le document. */
export const LIVRABLE_DOCUMENT = "__document__";

/** Identifiant des résultats « présence et contenu attendu » d'une page. */
export const REGLE_PAGE = "PAGE";

/** Identifiant des résultats « le texte correspond bien à la page attendue » (jugé par l'IA). */
export const REGLE_CONTENU_PAGE = "PAGE-CONTENU";

/** Partie (ou chapitre) d'un plan imposé. Son numéro est sa position dans la liste. */
export interface PartiePlan {
  // Stable même si le titre ou la position change.
  id: string;
  titre: string;
}

/** Plan du corps du texte : limites laissées à l'étudiant, ou parties communes à la classe. */
export type PlanCorps =
  { type: "libre"; min: number; max: number } | { type: "impose"; parties: PartiePlan[] };

export type ModelePageGarde = "classique" | "sobre" | "filets";

/** Informations de la page de garde, pour le document de départ (lib/document-depart). */
export interface PageGarde {
  modele: ModelePageGarde;
  // En-tête officiel du Sénégal (République, devise, ministère) ; tous les établissements ne l'ont pas.
  enTete?: boolean;
  ministere?: string;
  etablissement: string;
  // Faculté, département ou école ; facultatif.
  departement: string;
  formateur: string;
  annee: string;
}

/** Image de la page de garde : adresse « data: » (PNG ou JPEG) et dimensions en pixels. */
export interface ImageGarde {
  donnees: string;
  largeur: number;
  hauteur: number;
}

export type CadrePage = "aucun" | "simple" | "double";

/** Images et décorations de la page de garde. */
export interface DecorGarde {
  logoGauche: ImageGarde | null;
  drapeau: boolean;
  logoDroite: ImageGarde | null;
  cadre: CadrePage;
  // « RRGGBB ».
  couleurCadre: string;
  // Traits autour du thème et sous l'établissement, selon le modèle.
  couleurFilets: string;
}

/**
 * Page de garde fixée par l'encadreur pour une classe. Rangée à part de la classe, car ses images
 * sont lourdes et les classes sont chargées partout. Absente ou inactive : chaque étudiant choisit la
 * sienne.
 */
export interface PageGardeClasse extends Omit<PageGarde, "formateur" | "annee">, DecorGarde {
  id: string; // = classeId
  // Faux : l'encadreur laisse les étudiants choisir, mais garde ses réglages.
  active: boolean;
  updatedAt: string;
}

/** Mémoire d'un étudiant (un seul par étudiant). */
export interface Memoire {
  id: string; // = etudiantId
  etudiantId: string;
  theme: string;
  // Chapitres choisis en plan libre ; vide en plan imposé (ils viennent du profil).
  parties: PartiePlan[];
  // Absent tant que l'étudiant n'a pas créé son document de départ.
  pageGarde?: PageGarde;
  // Trace des versions purgées, pour que l'activité garde toutes ses dates.
  anciensDepots?: AncienDepot[];
  createdAt: string;
  updatedAt: string;
}

export interface ProfilPedagogique {
  id: string;
  encadrantId: string;
  nom: string;
  niveau: Niveau;
  filiere: string;
  regles: RegleProfil[];
  livrables: LivrableProfil[];
  // Absent des profils enregistrés avant l'ajout du plan.
  plan?: PlanCorps;
  createdAt: string;
  updatedAt: string;
}

// --- Classes et groupes ---------------------------------------------------------------------

export interface Classe {
  id: string;
  nom: string;
  // Identifiant de la classe communiqué aux étudiants (première étape de leur connexion).
  code: string;
  // Une classe est associée à un seul profil (null tant qu'aucun n'est choisi).
  profilId: string | null;
  encadrantId: string;
  // Dates limites (« AAAA-MM-JJ ») par livrable ou par numéro de chapitre (lib/calendrier.ts).
  echeances?: Record<string, string>;
  createdAt: string;
}

export interface Groupe {
  id: string;
  classeId: string;
  nom: string;
  ordre: number;
  createdAt: string;
}

/** E-mail simulé (le MVP n'envoie pas de vrais e-mails : ils sont consultables ici). */
export interface EmailSimule {
  id: string;
  expediteurId: string;
  destinataire: string;
  objet: string;
  corps: string;
  createdAt: string;
}

// --- Dépôts, analyses, Kanban --------------------------------------------------------------

/**
 * Seul le .docx est accepté. « pdf » ne subsiste que pour consulter d'anciens dépôts, qui ne peuvent
 * plus être réanalysés.
 */
export type FormatFichier = "docx" | "pdf";
export type TypeDepot = "complet" | "partiel";
/**
 * `interrompue` n'est jamais enregistré : c'est un dépôt « en_cours » dont l'analyse ne donne plus
 * signe de vie (onglet fermé), requalifié au chargement (lib/analyse/activite-analyse.ts).
 */
export type StatutAnalyse = "en_cours" | "terminee" | "echec" | "interrompue";
export type SourceAnalyse = "gemini" | "locale";

/** Titres d'un même niveau ayant la même police et la même taille. */
export interface MesureTitre {
  niveau: number;
  police: string | null;
  taillePt: number | null;
  nombre: number;
  exemple: string;
}

/** Titre utilisant un style « Titre n », dans l'ordre du document. */
export interface TitrePlan {
  niveau: number;
  titre: string;
}

/** Mise en forme lue dans le fichier (null : information absente du fichier). */
export interface MiseEnForme {
  format: FormatFichier;
  pages: number | null;
  largeurPageMm: number | null;
  hauteurPageMm: number | null;
  margesCm: { haut: number; bas: number; gauche: number; droite: number; reliure: number } | null;
  police: { nom: string | null; tailleDominantePt: number | null } | null;
  interligneDominant: number | null;
  partJustifiee: number | null; // 0..1
  partRetraitPremiereLigne: number | null; // 0..1
  espacementApresDominantPt: number | null;
  numerotationPages: boolean | null;
  partTitresStyles: number | null; // 0..1 des titres détectés qui utilisent un style de titre
  retraitDominantCm?: number | null; // retrait de première ligne le plus fréquent
  positionNumerotation?: "pied" | "entete" | null; // emplacement du numéro de page
  // Police et taille des titres par niveau (« Titre 1 », « Titre 2 »...).
  titres?: MesureTitre[];
  // Absent des dépôts antérieurs au contrôle des niveaux de titre.
  plan?: TitrePlan[];
}

/** Une version déposée par un étudiant. Chaque nouveau dépôt devient la version courante. */
export interface Depot {
  id: string;
  etudiantId: string;
  classeId: string;
  profilId: string;
  numero: number;
  type: TypeDepot;
  livrableId: string | null; // renseigné pour un dépôt partiel
  // Chapitres du mémoire au moment du dépôt (absent sans plan, et des anciens dépôts).
  parties?: PartiePlan[];
  // Thème au moment du dépôt (absent des anciens dépôts).
  theme?: string;
  nomFichier: string;
  tailleOctets: number;
  format: FormatFichier;
  miseEnForme: MiseEnForme | null;
  statutAnalyse: StatutAnalyse;
  // Dernier signe de vie de l'analyse en cours, qui s'exécute dans le navigateur de l'étudiant.
  analyseActiveLe?: string;
  analyseId: string | null;
  createdAt: string;
}

/** Ce qui reste d'une version purgée : ni texte, ni fichier, ni analyse. */
export interface AncienDepot extends Pick<Depot, "numero" | "type" | "livrableId" | "createdAt"> {
  // Livrables qu'elle contenait.
  livrableIds: string[];
}

/** Texte extrait d'un dépôt, stocké à part pour garder les listes légères. */
export interface ContenuDepot {
  id: string; // = depotId
  texte: string;
}

export type StatutRegleEvaluee = "respectee" | "non_respectee" | "non_evaluee";

export interface ResultatRegle {
  // Option de règle évaluée (ex. « PRE-POLICE »), ou REGLE_PAGE pour la présence d'une page.
  regleId: string;
  // Noms de l'option et de sa règle au moment de l'analyse (absents des anciennes analyses).
  libelle?: string;
  regle?: string;
  // Livrable concerné ; LIVRABLE_DOCUMENT pour une règle portant sur tout le document.
  livrableId: string;
  statut: StatutRegleEvaluee;
  erreur?: string | null;
  // Court extrait du texte, tel quel, permettant de surligner l'emplacement de l'erreur.
  extrait?: string | null;
  // Emplacement lisible quand aucun extrait n'est pertinent (ex. « marge gauche »).
  emplacement?: string | null;
  explication?: string | null;
  recommandation?: string | null;
  source: SourceAnalyse;
  /**
   * Vrai quand la règle attend encore un avis de l'IA (indisponible, réponse partielle) : le
   * livrable ne peut pas être « Conforme ». Absent pour une règle non mesurable dans le fichier
   * (ex. police des titres sans style de titre), qu'une nouvelle analyse ne résoudrait pas.
   */
  enAttenteIa?: boolean;
  /**
   * Pour une erreur issue d'un contrôle textuel automatique (motif, comptage) : l'IA l'a-t-elle
   * confirmée au vu du contexte ? Absent pour les mesures exactes (marges, police...) et pour les
   * résultats produits par l'IA elle-même.
   */
  confirmation?: "confirmee_ia" | "non_confirmee" | null;
  // Repris de l'évaluation précédente : le texte de cette partie n'a pas changé.
  repris?: boolean;
}

/** Découpage du texte d'un dépôt en parties (livrables). Positions dans `ContenuDepot.texte`. */
export interface SectionDetectee {
  livrableId: string;
  trouvee: boolean;
  debut: number;
  fin: number;
  titre: string | null;
}

export interface Analyse {
  id: string;
  depotId: string;
  etudiantId: string;
  sections: SectionDetectee[];
  resultats: ResultatRegle[];
  // gemini = au moins une partie évaluée par le modèle ; locale = contrôles locaux seulement.
  source: SourceAnalyse;
  modele?: string | null;
  createdAt: string;
}

export type EtatKanban = "a_deposer" | "depose" | "a_revoir" | "conforme";

export const LIBELLES_ETAT_KANBAN: Record<EtatKanban, string> = {
  a_deposer: "À déposer",
  depose: "Déposé",
  a_revoir: "À revoir",
  conforme: "Conforme",
};

/** État courant d'un livrable pour un étudiant : mis à jour automatiquement après analyse. */
export interface EtatLivrable {
  id: string; // `${etudiantId}__${livrableId}`
  etudiantId: string;
  livrableId: string;
  etat: EtatKanban;
  // « Déposé » et analysé, mais l'IA n'a pas pu tout vérifier.
  incomplet?: boolean;
  depotId: string | null;
  analyseId: string | null;
  // Commentaires de l'encadreur à traiter. Calculé au chargement, jamais enregistré.
  commentaires?: number;
  updatedAt: string;
}

// --- Commentaires de l'encadreur ------------------------------------------------------------

/**
 * `ouvert` : l'étudiant doit répondre, le livrable est « À revoir ». `repondu` : il a répondu, plus
 * rien ne le bloque. `clos` : l'encadreur est satisfait. Un commentaire peut toujours être rouvert.
 */
export type StatutCommentaire = "ouvert" | "repondu" | "clos";

/** Ce qui permet de retrouver un passage dans un autre texte. */
export interface ReperePassage {
  passage: string;
  // Texte voisin, et vrai si le passage figurait plusieurs fois.
  avant: string;
  apres: string;
  repete: boolean;
}

/** Réponse de l'étudiant, ou décision de l'encadreur, sur un commentaire. Jamais modifiée. */
export interface EchangeCommentaire {
  type: "reponse" | "cloture" | "reouverture";
  texte: string | null;
  // Passage tel qu'il était à ce moment ; null s'il était introuvable.
  passage: string | null;
  // Numéro de la version déposée avec la réponse, s'il y en a une.
  version: number | null;
  date: string;
}

/** Remarque de l'encadreur sur un passage précis (lib/commentaires.ts). */
export interface Commentaire extends ReperePassage {
  id: string;
  etudiantId: string;
  encadrantId: string;
  livrableId: string;
  // Version commentée. Son numéro et le passage sont recopiés : elle peut être purgée ensuite.
  depotId: string;
  version: number;
  debut: number;
  fin: number;
  // Passage dans la dernière version déposée, corrigé ou non ; null s'il y est introuvable.
  position: ({ depotId: string; debut: number; fin: number } & ReperePassage) | null;
  texte: string;
  statut: StatutCommentaire;
  echanges: EchangeCommentaire[];
  createdAt: string;
  updatedAt: string;
}
