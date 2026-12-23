/**
 * Authentification de démonstration (MVP, 1.A.1 et 1.B.1).
 *
 * - Encadreur : e-mail + mot de passe ;
 * - Étudiant : code de sa classe, puis identifiant personnel reçu par e-mail.
 *
 * La session tient dans le localStorage (identifiant du compte). En production : vérification
 * côté serveur, mot de passe haché (Argon2id), jeton de session court en cookie httpOnly et
 * limitation du nombre de tentatives. Les messages d'échec restent volontairement génériques
 * pour ne pas indiquer lequel des deux champs est faux.
 */

import { ApiError, apiFind, apiGet, apiPost } from "@/lib/api";
import { normaliserIdentifiant } from "@/lib/identifiants";
import type { Classe, Encadrant, Etudiant, Utilisateur, UtilisateurConnecte } from "@/types";
import { restaurerPagesParDefaut } from "@/lib/pages/service";

export const CLE_SESSION = "memoai_mock_user";

export class AuthError extends Error {}

export function lireSession(): { id: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const brut = localStorage.getItem(CLE_SESSION);
    return brut ? (JSON.parse(brut) as { id: string }) : null;
  } catch {
    return null;
  }
}

function ecrireSession(id: string | null) {
  if (id) localStorage.setItem(CLE_SESSION, JSON.stringify({ id }));
  else localStorage.removeItem(CLE_SESSION);
}

/** Retire les secrets avant de garder l'utilisateur en mémoire côté interface. */
export function versUtilisateurConnecte(u: Utilisateur): UtilisateurConnecte {
  if (u.role === "encadrant") {
    const { motDePasse: _motDePasse, ...reste } = u;
    return reste;
  }
  const { identifiant: _identifiant, ...reste } = u;
  return reste;
}

export async function chargerUtilisateurSession(): Promise<UtilisateurConnecte | null> {
  const session = lireSession();
  if (!session) return null;
  try {
    return versUtilisateurConnecte(await apiGet<Utilisateur>("users", session.id));
  } catch (err) {
    // Seul un compte qui n'existe plus met fin à la session. Une requête interrompue (changement
    // de page, réseau coupé, serveur arrêté) ne doit pas déconnecter l'utilisateur.
    if (err instanceof ApiError && err.status === 404) ecrireSession(null);
    return null;
  }
}

export async function connecterEncadrant(
  email: string,
  motDePasse: string
): Promise<UtilisateurConnecte> {
  const comptes = await apiFind<Encadrant>("users", {
    role: "encadrant",
    email: email.trim().toLowerCase(),
  });
  const compte = comptes.find((c) => c.motDePasse === motDePasse);
  if (!compte) throw new AuthError("Adresse e-mail ou mot de passe incorrect.");
  ecrireSession(compte.id);
  return versUtilisateurConnecte(compte);
}

/** Étape 1 de la connexion étudiant : retrouve la classe à partir de son code. */
export async function trouverClasseParCode(
  code: string
): Promise<Pick<Classe, "id" | "nom" | "code">> {
  const classes = await apiFind<Classe>("classes", { code: normaliserIdentifiant(code) });
  const classe = classes[0];
  if (!classe) throw new AuthError("Aucune classe ne correspond à cet identifiant.");
  return { id: classe.id, nom: classe.nom, code: classe.code };
}

/** Étape 2 : l'identifiant personnel doit appartenir à un étudiant de cette classe. */
export async function connecterEtudiant(
  classeId: string,
  identifiant: string
): Promise<UtilisateurConnecte> {
  const comptes = await apiFind<Etudiant>("users", {
    role: "etudiant",
    classeId,
    identifiant: normaliserIdentifiant(identifiant),
  });
  const compte = comptes[0];
  if (!compte) throw new AuthError("Identifiant personnel incorrect pour cette classe.");
  ecrireSession(compte.id);
  return versUtilisateurConnecte(compte);
}

export interface DonneesInscription {
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
}

/** Inscription d'un encadreur. */
export async function inscrireEncadrant(donnees: DonneesInscription): Promise<UtilisateurConnecte> {
  const email = donnees.email.trim().toLowerCase();
  const existants = await apiFind<Utilisateur>("users", { email });
  if (existants.length > 0) throw new AuthError("Cette adresse e-mail est déjà utilisée.");
  const compte = await apiPost<Encadrant>("users", {
    role: "encadrant",
    nom: donnees.nom.trim(),
    prenom: donnees.prenom.trim(),
    email,
    motDePasse: donnees.motDePasse,
  });
  // Les pages standard de la bibliothèque sont disponibles dès l'inscription.
  await restaurerPagesParDefaut(compte.id);
  ecrireSession(compte.id);
  return versUtilisateurConnecte(compte);
}

export function deconnecter() {
  ecrireSession(null);
}
