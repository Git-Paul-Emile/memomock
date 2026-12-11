/**
 * Types partagés de MemoAssistant AI (périmètre MVP, voir documents/mvp.docx).
 *
 * Ce fichier est le contrat de données entre les écrans et l'API simulée (json-server ou mock
 * navigateur). En production, ces types correspondraient aux DTO de l'API REST
 * (Node/Express + PostgreSQL).
 *
 * Les trois sous-systèmes décrits dans le MVP sont séparés :
 *  1. gestion pédagogique : Encadreur, ProfilPedagogique, Classe, Groupe, Affectation, Etudiant ;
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
 * Encadreur. `principal` = a créé son compte lui-même (inscription) : il configure les profils,
 * importe les classes et crée les comptes des encadreurs supplémentaires. Un encadreur
 * supplémentaire (`principal: false`) est créé par un principal (`creeParId`) et ne voit que les
 * étudiants de ses affectations.
 */
export interface Encadrant extends CompteBase {
  role: "encadrant";
  principal: boolean;
  creeParId: string | null;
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
  // Encadreur principal propriétaire de la classe : simplifie les contrôles d'accès.
  encadrantPrincipalId: string;
}

export type Utilisateur = Encadrant | Etudiant;

/** Ce que l'interface garde en mémoire de l'utilisateur connecté (sans secret). */
export type UtilisateurConnecte = Omit<Encadrant, "motDePasse"> | Omit<Etudiant, "identifiant">;

// --- Bibliothèque des règles ---------------------------------------------------------------

export type CategorieRegle = "structure" | "presentation" | "rigueur" | "langue" | "citations";

export const LIBELLES_CATEGORIE: Record<CategorieRegle, string> = {
  structure: "Structure du document",
  presentation: "Présentation et mise en page",
  rigueur: "Rigueur scientifique et méthodologie",
  langue: "Langue et style rédactionnel",
  citations: "Citations, références et intégrité académique",
};

/**
 * Comment la règle est vérifiée :
 *  - `automatique` : contrôle déterministe dans le navigateur (mise en forme lue dans le .docx,
 *    motifs textuels). Même résultat à chaque exécution ;
 *  - `ia` : jugement confié au modèle de langage (Gemini). Sans IA configurée, la règle est
 *    signalée « non évaluée » plutôt que devinée.
 */
export type ModeVerification = "automatique" | "ia";

/**
 * Portée : `partie` = la règle s'applique au texte de chaque livrable ; `document` = elle porte
 * sur l'ensemble du document (format de page, volume, cohérence globale...).
 */
export type PorteeRegle = "partie" | "document";

export interface RegleBibliotheque {
  id: string;
  categorie: CategorieRegle;
  libelle: string;
  description: string;
  // Ce qui est concrètement contrôlé (affiché à l'encadreur et transmis à l'IA).
  critere: string;
  portee: PorteeRegle;
  verification: ModeVerification;
  // Règles de structure : chaque règle sélectionnée devient un livrable.
  livrableObligatoireParDefaut?: boolean;
  // Règle évaluée de préférence sur un livrable précis (id de la règle de structure cible).
  cible?: string;
  // Choix à faire par l'encadreur lors de la sélection (ex. norme bibliographique).
  options?: string[];
}

// --- Profils pédagogiques ------------------------------------------------------------------

export interface RegleSelectionnee {
  regleId: string;
  option?: string | null;
}

/** Livrable attendu : une partie du document, issue d'une règle de structure sélectionnée. */
export interface LivrableProfil {
  id: string;
  regleId: string;
  nom: string;
  obligatoire: boolean;
  ordre: number;
}

/** Identifiant du pseudo-livrable qui porte les règles appliquées à tout le document. */
export const LIVRABLE_DOCUMENT = "__document__";

export interface ProfilPedagogique {
  id: string;
  encadrantId: string;
  nom: string;
  niveau: Niveau;
  filiere: string;
  regles: RegleSelectionnee[];
  livrables: LivrableProfil[];
  createdAt: string;
  updatedAt: string;
}

// --- Classes, groupes, affectations --------------------------------------------------------

export interface Classe {
  id: string;
  nom: string;
  // Identifiant de la classe communiqué aux étudiants (première étape de leur connexion).
  code: string;
  // Une classe est associée à un seul profil (null tant qu'aucun n'est choisi).
  profilId: string | null;
  encadrantPrincipalId: string;
  createdAt: string;
}

export interface Groupe {
  id: string;
  classeId: string;
  nom: string;
  ordre: number;
  createdAt: string;
}

/** Affectation d'un encadreur à une classe entière (`groupeId` null) ou à un groupe. */
export interface Affectation {
  id: string;
  encadrantId: string;
  classeId: string;
  groupeId: string | null;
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

export type FormatFichier = "docx" | "pdf";
export type TypeDepot = "complet" | "partiel";
export type StatutAnalyse = "en_cours" | "terminee" | "echec";
export type SourceAnalyse = "gemini" | "locale";

/** Mise en forme lue dans le fichier (absente si le format ne la fournit pas). */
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
  // Vrai quand les valeurs sont mesurées à partir de la position du texte (PDF) et non lues dans
  // les styles du document : ce sont alors des estimations.
  estimee?: boolean;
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
  nomFichier: string;
  tailleOctets: number;
  format: FormatFichier;
  miseEnForme: MiseEnForme | null;
  statutAnalyse: StatutAnalyse;
  analyseId: string | null;
  createdAt: string;
}

/** Texte extrait d'un dépôt, stocké à part pour garder les listes légères. */
export interface ContenuDepot {
  id: string; // = depotId
  texte: string;
}

export type StatutRegleEvaluee = "respectee" | "non_respectee" | "non_evaluee";

export interface ResultatRegle {
  regleId: string;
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
   * Pour une erreur issue d'un contrôle textuel automatique (motif, comptage) : l'IA l'a-t-elle
   * confirmée au vu du contexte ? Absent pour les mesures exactes (marges, police...) et pour les
   * résultats produits par l'IA elle-même.
   */
  confirmation?: "confirmee_ia" | "non_confirmee" | null;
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
  depotId: string | null;
  analyseId: string | null;
  updatedAt: string;
}
