/**
 * Modification et suppression des classes et des étudiants (la création est dans
 * lib/import/service.ts, avec les mêmes contrôles).
 *
 * En production, ces suppressions se feraient côté serveur, dans une transaction.
 */

import { apiDelete, apiFind, apiFindParLots, apiPatch, apiPost } from "@/lib/api";
import {
  InscriptionError,
  chargerContexte,
  emailIdentifiants,
  verifierEtudiant,
  verifierNomClasse,
} from "@/lib/import/service";
import { cleClasse } from "@/lib/import/validation";
import { supprimerFichier } from "@/lib/stockage-fichiers";
import type {
  Analyse,
  Classe,
  Commentaire,
  Depot,
  EmailSimule,
  EtatLivrable,
  Etudiant,
  Groupe,
  Memoire,
  PageGardeEtudiant,
} from "@/types";

/** Renomme une classe. Son identifiant ne change pas : les étudiants s'en servent déjà. */
export async function renommerClasse(classe: Classe, nom: string): Promise<Classe> {
  const contexte = await chargerContexte(classe.encadrantId);
  contexte.mesClasses.delete(cleClasse(classe.nom));
  const propre = verifierNomClasse(nom, contexte.mesClasses);
  return apiPatch<Classe>("classes", classe.id, { nom: propre });
}

/**
 * Modifie le nom ou l'e-mail d'un étudiant ; son identifiant ne change pas. Si l'e-mail change,
 * ses identifiants sont envoyés (en simulation) à la nouvelle adresse : il n'a peut-être jamais
 * reçu les premiers.
 */
export async function modifierEtudiant(
  etudiant: Etudiant,
  donnees: { nom: string; prenom: string; email: string },
  classe: Classe,
  urlConnexion: string
): Promise<{ emailEnvoye: boolean }> {
  if (etudiant.classeId !== classe.id)
    throw new InscriptionError("Cet étudiant n'appartient pas à cette classe.");
  const contexte = await chargerContexte(classe.encadrantId);
  contexte.classeParEmail.delete(etudiant.email.toLowerCase());
  const email = donnees.email.trim().toLowerCase();
  if (contexte.classeParEmail.has(email))
    throw new InscriptionError("Cet e-mail est déjà utilisé par un autre étudiant.", "email");
  const erreur = verifierEtudiant(
    donnees,
    classe.id,
    contexte.classeParEmail,
    contexte.emailsEncadrants
  );
  if (erreur) throw erreur;

  const prenom = donnees.prenom.trim();
  await apiPatch<Etudiant>("users", etudiant.id, { prenom, nom: donnees.nom.trim(), email });
  if (email === etudiant.email.toLowerCase()) return { emailEnvoye: false };
  await apiPost<EmailSimule>("emails", {
    expediteurId: classe.encadrantId,
    destinataire: email,
    ...emailIdentifiants(
      {
        prenom,
        classe: classe.nom,
        codeClasse: classe.code,
        identifiant: etudiant.identifiant,
      },
      urlConnexion
    ),
  });
  return { emailEnvoye: true };
}

export interface Pertes {
  etudiants: number;
  depots: number;
  analyses: number;
  commentaires: number;
}

/** Travail qui serait perdu en supprimant ces étudiants, compté au moment de la demande. */
export async function compterPertes(etudiantIds: string[]): Promise<Pertes> {
  const [depots, analyses, commentaires] = await Promise.all([
    apiFindParLots<Depot>("depots", "etudiantId", etudiantIds),
    apiFindParLots<Analyse>("analyses", "etudiantId", etudiantIds),
    apiFindParLots<Commentaire>("commentaires", "etudiantId", etudiantIds),
  ]);
  return {
    etudiants: etudiantIds.length,
    depots: depots.length,
    analyses: analyses.length,
    commentaires: commentaires.length,
  };
}

/** « 2 dépôts, 2 analyses et 1 commentaire », ou null si rien n'a été déposé. */
export function decrireTravaux({ depots, analyses, commentaires }: Pertes): string | null {
  const parties = [
    depots > 0 && `${depots} dépôt${depots > 1 ? "s" : ""}`,
    analyses > 0 && `${analyses} analyse${analyses > 1 ? "s" : ""}`,
    commentaires > 0 && `${commentaires} commentaire${commentaires > 1 ? "s" : ""}`,
  ].filter(Boolean);
  if (parties.length < 2) return parties[0] || null;
  return `${parties.slice(0, -1).join(", ")} et ${parties.at(-1)}`;
}

/**
 * Une par une : json-server recharge data.json s'il le voit changer pendant une autre écriture, et
 * perdrait une partie des suppressions simultanées.
 */
async function supprimerTous(ressource: string, ids: string[]) {
  for (const id of ids) await apiDelete(ressource, id);
}

const ids = (elements: { id: string }[]) => elements.map((e) => e.id);

/**
 * Supprime les étudiants et tout ce qui leur est rattaché. Les comptes partent en dernier : si
 * l'opération est interrompue, les étudiants restent visibles et la suppression peut être refaite.
 */
async function supprimerDonneesEtudiants(etudiants: Etudiant[], encadrantId: string) {
  const etudiantIds = ids(etudiants);
  const [etats, depots, analyses, commentaires, memoires, pagesDeGarde, emails] = await Promise.all(
    [
      apiFindParLots<EtatLivrable>("etats-livrables", "etudiantId", etudiantIds),
      apiFindParLots<Depot>("depots", "etudiantId", etudiantIds),
      apiFindParLots<Analyse>("analyses", "etudiantId", etudiantIds),
      apiFindParLots<Commentaire>("commentaires", "etudiantId", etudiantIds),
      apiFindParLots<Memoire>("memoires", "etudiantId", etudiantIds),
      apiFindParLots<PageGardeEtudiant>("pages-de-garde", "id", etudiantIds),
      apiFind<EmailSimule>("emails", { expediteurId: encadrantId }),
    ]
  );
  // Les messages contiennent l'identifiant de connexion : c'est lui qui les relie au compte, même
  // si l'adresse a changé depuis.
  const aSupprimer = emails.filter((e) => etudiants.some((x) => e.corps.includes(x.identifiant)));

  await supprimerTous("etats-livrables", ids(etats));
  await supprimerTous("commentaires", ids(commentaires));
  await supprimerTous("analyses", ids(analyses));
  await supprimerTous("contenus-depots", ids(depots));
  await supprimerTous("depots", ids(depots));
  await Promise.all(depots.map((d) => supprimerFichier(d.id)));
  // Le mémoire porte l'identifiant de l'étudiant.
  await supprimerTous("memoires", ids(memoires));
  await supprimerTous("pages-de-garde", ids(pagesDeGarde));
  await supprimerTous("emails", ids(aSupprimer));
  await supprimerTous("users", etudiantIds);
}

export async function supprimerEtudiant(etudiant: Etudiant, encadrantId: string): Promise<void> {
  await supprimerDonneesEtudiants([etudiant], encadrantId);
  if (!etudiant.groupeId) return;
  // Un groupe vidé de son dernier membre n'a plus de raison d'être.
  const restants = await apiFind<Etudiant>("users", { groupeId: etudiant.groupeId });
  if (restants.length === 0) await apiDelete("groupes", etudiant.groupeId);
}

export async function supprimerClasse(classe: Classe): Promise<void> {
  // Relus maintenant : un étudiant a pu être ajouté depuis un autre onglet.
  const [etudiants, groupes] = await Promise.all([
    apiFind<Etudiant>("users", { role: "etudiant", classeId: classe.id }),
    apiFind<Groupe>("groupes", { classeId: classe.id }),
  ]);
  await supprimerDonneesEtudiants(etudiants, classe.encadrantId);
  await supprimerTous("groupes", ids(groupes));
  await apiDelete("classes", classe.id);
}
