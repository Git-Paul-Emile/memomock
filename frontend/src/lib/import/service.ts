/**
 * Création des classes et des comptes étudiants, par import Excel ou manuellement (un par un) :
 * identifiants générés et envoi simulé des identifiants par e-mail (MVP, partie 3 : « pour
 * l'instant en simulation, afficher les identifiants générés »). Les deux voies partagent les
 * mêmes contrôles et la même génération.
 *
 * En production, la génération des identifiants et la vérification d'unicité se feraient côté
 * serveur, dans une transaction, avec un envoi d'e-mails asynchrone (file de tâches).
 */

import { apiFind, apiPost } from "@/lib/api";
import { genererCodeClasse, genererIdentifiantEtudiant } from "@/lib/identifiants";
import type { Classe, EmailSimule, Encadrant, Etudiant } from "@/types";

import { MOTIF_EMAIL, cleClasse, type LigneImport } from "./validation";

export interface IdentifiantsGeneres {
  classe: string;
  codeClasse: string;
  nom: string;
  prenom: string;
  email: string;
  identifiant: string;
}

export function emailIdentifiants(
  donnees: Pick<IdentifiantsGeneres, "prenom" | "classe" | "codeClasse" | "identifiant">,
  urlConnexion: string
): { objet: string; corps: string } {
  return {
    objet: "Vos identifiants MemoAssistant AI",
    corps: [
      `Bonjour ${donnees.prenom},`,
      "",
      `Votre encadreur vous a inscrit dans la classe « ${donnees.classe} » sur MemoAssistant AI.`,
      "Pour vous connecter, choisissez « Étudiant » sur la page de connexion puis saisissez :",
      `- l'identifiant de votre classe : ${donnees.codeClasse}`,
      `- votre identifiant personnel : ${donnees.identifiant}`,
      "",
      `Page de connexion : ${urlConnexion}`,
      "",
      "Votre identifiant personnel est confidentiel : ne le communiquez à personne.",
    ].join("\n"),
  };
}

/** Données communes nécessaires à la création de classes et d'étudiants. */
export async function chargerContexte(encadrantId: string) {
  const [toutesClasses, tousEtudiants, encadrants] = await Promise.all([
    apiFind<Classe>("classes"),
    apiFind<Etudiant>("users", { role: "etudiant" }),
    apiFind<Encadrant>("users", { role: "encadrant" }),
  ]);
  return {
    codes: new Set(toutesClasses.map((c) => c.code)),
    identifiants: new Set(tousEtudiants.map((e) => e.identifiant)),
    classeParEmail: new Map(tousEtudiants.map((e) => [e.email.toLowerCase(), e.classeId])),
    emailsEncadrants: new Set(encadrants.map((e) => e.email.toLowerCase())),
    mesClasses: new Map(
      toutesClasses.filter((c) => c.encadrantId === encadrantId).map((c) => [cleClasse(c.nom), c])
    ),
  };
}

type Contexte = Awaited<ReturnType<typeof chargerContexte>>;

async function enregistrerClasse(
  nom: string,
  encadrantId: string,
  contexte: Contexte
): Promise<Classe> {
  const classe = await apiPost<Classe>("classes", {
    nom: nom.trim().replace(/\s+/g, " "),
    code: genererCodeClasse(contexte.codes),
    profilId: null,
    encadrantId,
  });
  contexte.mesClasses.set(cleClasse(classe.nom), classe);
  return classe;
}

/** Crée le compte, génère l'identifiant et envoie (en simulation) l'e-mail de bienvenue. */
async function inscrireEtudiant(
  classe: Classe,
  donnees: { nom: string; prenom: string; email: string },
  encadrantId: string,
  urlConnexion: string,
  contexte: Contexte
): Promise<IdentifiantsGeneres> {
  const email = donnees.email.trim().toLowerCase();
  const identifiant = genererIdentifiantEtudiant(contexte.identifiants);
  await apiPost<Etudiant>("users", {
    role: "etudiant",
    nom: donnees.nom.trim(),
    prenom: donnees.prenom.trim(),
    email,
    identifiant,
    classeId: classe.id,
    groupeId: null,
    encadrantId,
  });
  contexte.classeParEmail.set(email, classe.id);
  const genere = {
    classe: classe.nom,
    codeClasse: classe.code,
    nom: donnees.nom.trim(),
    prenom: donnees.prenom.trim(),
    email,
    identifiant,
  };
  const { objet, corps } = emailIdentifiants(genere, urlConnexion);
  await apiPost<EmailSimule>("emails", {
    expediteurId: encadrantId,
    destinataire: email,
    objet,
    corps,
  });
  return genere;
}

export class InscriptionError extends Error {
  constructor(
    message: string,
    readonly champ: "nom" | "prenom" | "email" | "classe" | null = null
  ) {
    super(message);
  }
}

const LONGUEUR_MAX_NOM_CLASSE = 100;

/** Nom de classe nettoyé, ou erreur : obligatoire et unique parmi `mesClasses`. */
export function verifierNomClasse(nom: string, mesClasses: Map<string, Classe>): string {
  const propre = nom.trim().replace(/\s+/g, " ");
  if (!propre) throw new InscriptionError("Donnez un nom à la classe.", "classe");
  if (propre.length > LONGUEUR_MAX_NOM_CLASSE) {
    throw new InscriptionError(`${LONGUEUR_MAX_NOM_CLASSE} caractères maximum.`, "classe");
  }
  if (mesClasses.has(cleClasse(propre))) {
    throw new InscriptionError("Vous avez déjà une classe portant ce nom.", "classe");
  }
  return propre;
}

/** Création manuelle d'une classe. */
export async function creerClasse(nom: string, encadrantId: string): Promise<Classe> {
  const contexte = await chargerContexte(encadrantId);
  return enregistrerClasse(verifierNomClasse(nom, contexte.mesClasses), encadrantId, contexte);
}

/**
 * Contrôle d'un étudiant saisi à la main : mêmes règles que l'import (champs obligatoires,
 * e-mail valide, un étudiant n'appartient qu'à une seule classe, un e-mail ne correspond qu'à un
 * seul compte). Fonction pure.
 */
export function verifierEtudiant(
  donnees: { nom: string; prenom: string; email: string },
  classeId: string,
  classeParEmail: Map<string, string>,
  emailsEncadrants: Set<string> = new Set()
): InscriptionError | null {
  if (!donnees.prenom.trim()) return new InscriptionError("Prénom requis.", "prenom");
  if (!donnees.nom.trim()) return new InscriptionError("Nom requis.", "nom");
  const email = donnees.email.trim().toLowerCase();
  if (!MOTIF_EMAIL.test(email)) return new InscriptionError("Adresse e-mail invalide.", "email");
  if (emailsEncadrants.has(email)) {
    return new InscriptionError("Cet e-mail est déjà utilisé par un compte encadreur.", "email");
  }
  const classeActuelle = classeParEmail.get(email);
  if (classeActuelle === classeId) {
    return new InscriptionError("Cet étudiant est déjà inscrit dans cette classe.", "email");
  }
  if (classeActuelle) {
    return new InscriptionError("Cet e-mail est déjà inscrit dans une autre classe.", "email");
  }
  return null;
}

/** Ajout manuel d'un étudiant dans une classe de l'encadreur. */
export async function ajouterEtudiant(
  classe: Classe,
  donnees: { nom: string; prenom: string; email: string },
  encadrantId: string,
  urlConnexion: string
): Promise<IdentifiantsGeneres> {
  if (classe.encadrantId !== encadrantId)
    throw new InscriptionError("Cette classe ne vous appartient pas.");
  const contexte = await chargerContexte(encadrantId);
  const erreur = verifierEtudiant(
    donnees,
    classe.id,
    contexte.classeParEmail,
    contexte.emailsEncadrants
  );
  if (erreur) throw erreur;
  return inscrireEtudiant(classe, donnees, encadrantId, urlConnexion, contexte);
}

export async function executerImport(
  lignes: LigneImport[],
  encadrantId: string,
  urlConnexion: string
): Promise<{ identifiants: IdentifiantsGeneres[]; classesCreees: string[] }> {
  const contexte = await chargerContexte(encadrantId);
  const classesCreees: string[] = [];
  const identifiants: IdentifiantsGeneres[] = [];
  for (const ligne of lignes.filter((l) => l.statut === "valide")) {
    // Contrôle défensif : un import concurrent a pu inscrire l'étudiant entre-temps.
    if (contexte.classeParEmail.has(ligne.email) || contexte.emailsEncadrants.has(ligne.email))
      continue;
    let classe = contexte.mesClasses.get(cleClasse(ligne.classe));
    if (!classe) {
      classe = await enregistrerClasse(ligne.classe, encadrantId, contexte);
      classesCreees.push(classe.nom);
    }
    identifiants.push(await inscrireEtudiant(classe, ligne, encadrantId, urlConnexion, contexte));
  }
  return { identifiants, classesCreees };
}
