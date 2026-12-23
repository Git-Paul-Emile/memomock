/**
 * Contrôle des lignes d'un fichier d'import avant leur intégration (MVP, 1.A.3 et règles 5.x) :
 * lignes incomplètes, e-mails invalides, doublons dans le fichier, étudiants déjà inscrits
 * (réimport : seuls les nouveaux sont ajoutés) et étudiants déjà inscrits dans une autre classe
 * (interdit : un étudiant n'appartient qu'à une classe), et e-mails déjà utilisés par un compte
 * encadreur (une adresse e-mail ne correspond qu'à un seul compte sur la plateforme).
 */

export type StatutLigneImport =
  | "valide"
  | "incomplete"
  | "email_invalide"
  | "doublon_fichier"
  | "deja_inscrit"
  | "autre_classe"
  | "compte_encadrant";

export const LIBELLES_STATUT_LIGNE: Record<StatutLigneImport, string> = {
  valide: "À importer",
  incomplete: "Incomplète",
  email_invalide: "E-mail invalide",
  doublon_fichier: "Doublon",
  deja_inscrit: "Déjà inscrit",
  autre_classe: "Autre classe",
  compte_encadrant: "E-mail d'encadreur",
};

export interface LigneImport {
  numero: number; // numéro de ligne dans Excel
  classe: string;
  nom: string;
  prenom: string;
  email: string;
  statut: StatutLigneImport;
  detail: string | null;
}

export interface ResultatAnalyseImport {
  colonnesManquantes: string[];
  lignes: LigneImport[];
  compteurs: Record<StatutLigneImport, number>;
  // Classes du fichier qui n'existent pas encore et seront créées.
  nouvellesClasses: string[];
}

export interface ContexteImport {
  classesExistantes: { id: string; nom: string }[];
  etudiantsExistants: { email: string; classeId: string }[];
  /** E-mails des comptes encadreurs : interdits pour un étudiant. */
  emailsEncadrants?: string[];
}

type Champ = "classe" | "nom" | "prenom" | "email";

const SYNONYMES: Record<Champ, string[]> = {
  classe: ["classe", "nomdelaclasse"],
  nom: ["nom", "nomdefamille"],
  prenom: ["prenom", "prenoms"],
  email: ["email", "mail", "courriel", "adresseemail", "adressemail", "adressecourriel"],
};

const LIBELLES_CHAMP: Record<Champ, string> = {
  classe: "Classe",
  nom: "Nom",
  prenom: "Prénom",
  email: "E-mail",
};

export function normaliserEnTete(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Clé de comparaison d'un nom de classe (casse et espaces ignorés). */
export function cleClasse(nom: string): string {
  return nom.trim().replace(/\s+/g, " ").toLowerCase();
}

export const MOTIF_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function analyserImport(brut: string[][], contexte: ContexteImport): ResultatAnalyseImport {
  const compteurs: Record<StatutLigneImport, number> = {
    valide: 0,
    incomplete: 0,
    email_invalide: 0,
    doublon_fichier: 0,
    deja_inscrit: 0,
    autre_classe: 0,
    compte_encadrant: 0,
  };
  const indexEnTete = brut.findIndex((l) => l.some((c) => c.trim() !== ""));
  if (indexEnTete === -1) {
    return {
      colonnesManquantes: Object.values(LIBELLES_CHAMP),
      lignes: [],
      compteurs,
      nouvellesClasses: [],
    };
  }

  const enTetes = brut[indexEnTete].map(normaliserEnTete);
  const colonnes = {} as Record<Champ, number>;
  const colonnesManquantes: string[] = [];
  for (const champ of Object.keys(SYNONYMES) as Champ[]) {
    const index = enTetes.findIndex((e) => SYNONYMES[champ].includes(e));
    if (index === -1) colonnesManquantes.push(LIBELLES_CHAMP[champ]);
    colonnes[champ] = index;
  }
  if (colonnesManquantes.length > 0) {
    return { colonnesManquantes, lignes: [], compteurs, nouvellesClasses: [] };
  }

  const classeParCle = new Map(contexte.classesExistantes.map((c) => [cleClasse(c.nom), c.id]));
  const classeDeLEmail = new Map(
    contexte.etudiantsExistants.map((e) => [e.email.trim().toLowerCase(), e.classeId])
  );
  const emailsEncadrants = new Set(
    (contexte.emailsEncadrants ?? []).map((e) => e.trim().toLowerCase())
  );
  const emailsVus = new Map<string, number>();
  const nouvellesClasses = new Map<string, string>();
  const lignes: LigneImport[] = [];

  brut.slice(indexEnTete + 1).forEach((cellules, i) => {
    const valeur = (champ: Champ) => (cellules[colonnes[champ]] ?? "").trim().replace(/\s+/g, " ");
    const ligne: LigneImport = {
      numero: indexEnTete + i + 2,
      classe: valeur("classe"),
      nom: valeur("nom"),
      prenom: valeur("prenom"),
      email: valeur("email").toLowerCase(),
      statut: "valide",
      detail: null,
    };
    if (!ligne.classe && !ligne.nom && !ligne.prenom && !ligne.email) return; // ligne vide

    const manquants = (Object.keys(LIBELLES_CHAMP) as Champ[]).filter((c) => !ligne[c]);
    const classeExistante = classeParCle.get(cleClasse(ligne.classe));
    const classeActuelle = classeDeLEmail.get(ligne.email);

    if (manquants.length > 0) {
      ligne.statut = "incomplete";
      ligne.detail = `Champ(s) manquant(s) : ${manquants.map((c) => LIBELLES_CHAMP[c]).join(", ")}.`;
    } else if (!MOTIF_EMAIL.test(ligne.email)) {
      ligne.statut = "email_invalide";
      ligne.detail = "Adresse e-mail mal formée.";
    } else if (emailsVus.has(ligne.email)) {
      ligne.statut = "doublon_fichier";
      ligne.detail = `Même e-mail que la ligne ${emailsVus.get(ligne.email)}.`;
    } else if (emailsEncadrants.has(ligne.email)) {
      ligne.statut = "compte_encadrant";
      ligne.detail = "Cet e-mail est déjà utilisé par un compte encadreur.";
    } else if (classeActuelle && classeActuelle === classeExistante) {
      ligne.statut = "deja_inscrit";
      ligne.detail = "Étudiant déjà inscrit dans cette classe : il sera ignoré.";
    } else if (classeActuelle) {
      ligne.statut = "autre_classe";
      ligne.detail = "Cet e-mail est déjà inscrit dans une autre classe.";
    }

    if (ligne.email && ligne.statut !== "incomplete" && !emailsVus.has(ligne.email)) {
      emailsVus.set(ligne.email, ligne.numero);
    }
    if (ligne.statut === "valide" && !classeExistante) {
      nouvellesClasses.set(cleClasse(ligne.classe), ligne.classe);
    }
    compteurs[ligne.statut] += 1;
    lignes.push(ligne);
  });

  return {
    colonnesManquantes,
    lignes,
    compteurs,
    nouvellesClasses: [...nouvellesClasses.values()],
  };
}
