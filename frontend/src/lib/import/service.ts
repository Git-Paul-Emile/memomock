/**
 * Intégration d'un import validé : création des classes manquantes, des comptes étudiants
 * (identifiants générés) et envoi simulé des identifiants par e-mail (MVP, partie 3 : « pour
 * l'instant en simulation, afficher les identifiants générés »).
 *
 * En production, la génération des identifiants et la vérification d'unicité se feraient côté
 * serveur, dans une transaction, avec un envoi d'e-mails asynchrone (file de tâches).
 */

import { apiFind, apiPost } from "@/lib/api";
import { genererCodeClasse, genererIdentifiantEtudiant } from "@/lib/identifiants";
import type { Classe, EmailSimule, Etudiant } from "@/types";

import { cleClasse, type LigneImport } from "./validation";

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

export async function executerImport(
  lignes: LigneImport[],
  encadrantPrincipalId: string,
  urlConnexion: string
): Promise<{ identifiants: IdentifiantsGeneres[]; classesCreees: string[] }> {
  const valides = lignes.filter((l) => l.statut === "valide");
  const [toutesClasses, tousEtudiants] = await Promise.all([
    apiFind<Classe>("classes"),
    apiFind<Etudiant>("users", { role: "etudiant" }),
  ]);
  const codes = new Set(toutesClasses.map((c) => c.code));
  const identifiantsExistants = new Set(tousEtudiants.map((e) => e.identifiant));
  const emailsExistants = new Set(tousEtudiants.map((e) => e.email.toLowerCase()));
  const mesClasses = new Map(
    toutesClasses
      .filter((c) => c.encadrantPrincipalId === encadrantPrincipalId)
      .map((c) => [cleClasse(c.nom), c])
  );

  const classesCreees: string[] = [];
  const identifiants: IdentifiantsGeneres[] = [];
  for (const ligne of valides) {
    // Contrôle défensif : un import concurrent a pu inscrire l'étudiant entre-temps.
    if (emailsExistants.has(ligne.email)) continue;
    let classe = mesClasses.get(cleClasse(ligne.classe));
    if (!classe) {
      classe = await apiPost<Classe>("classes", {
        nom: ligne.classe,
        code: genererCodeClasse(codes),
        profilId: null,
        encadrantPrincipalId,
      });
      mesClasses.set(cleClasse(ligne.classe), classe);
      classesCreees.push(classe.nom);
    }
    const identifiant = genererIdentifiantEtudiant(identifiantsExistants);
    await apiPost<Etudiant>("users", {
      role: "etudiant",
      nom: ligne.nom,
      prenom: ligne.prenom,
      email: ligne.email,
      identifiant,
      classeId: classe.id,
      groupeId: null,
      encadrantPrincipalId,
    });
    emailsExistants.add(ligne.email);
    const genere = {
      classe: classe.nom,
      codeClasse: classe.code,
      nom: ligne.nom,
      prenom: ligne.prenom,
      email: ligne.email,
      identifiant,
    };
    const { objet, corps } = emailIdentifiants(genere, urlConnexion);
    await apiPost<EmailSimule>("emails", {
      expediteurId: encadrantPrincipalId,
      destinataire: ligne.email,
      objet,
      corps,
    });
    identifiants.push(genere);
  }
  return { identifiants, classesCreees };
}
