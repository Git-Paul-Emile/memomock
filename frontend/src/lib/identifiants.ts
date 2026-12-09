/**
 * Génération des identifiants de classe et d'étudiant.
 *
 * Alphabet sans caractères ambigus (pas de 0/O, 1/I/L) : ces identifiants sont recopiés à la
 * main depuis un e-mail. Tirage par `crypto.getRandomValues` (aléa cryptographique) avec rejet
 * des octets hors multiple de la taille de l'alphabet, pour éviter le biais du modulo.
 *
 * L'identifiant étudiant sert de secret de connexion dans le MVP : 10 caractères parmi 31
 * donnent environ 49 bits d'entropie. En production, il faudrait en plus limiter le nombre de
 * tentatives de connexion côté serveur et ne stocker qu'une empreinte de l'identifiant.
 */

export const ALPHABET_IDENTIFIANT = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const LONGUEUR_CODE_CLASSE = 6;
export const LONGUEUR_IDENTIFIANT_ETUDIANT = 10;

type SourceAlea = (octets: Uint8Array) => Uint8Array;

const aleaCrypto: SourceAlea = (octets) => crypto.getRandomValues(octets);

export function chaineAleatoire(longueur: number, alea: SourceAlea = aleaCrypto): string {
  const n = ALPHABET_IDENTIFIANT.length;
  const limite = 256 - (256 % n);
  let resultat = "";
  while (resultat.length < longueur) {
    for (const octet of alea(new Uint8Array(longueur * 2))) {
      if (octet >= limite) continue;
      resultat += ALPHABET_IDENTIFIANT[octet % n];
      if (resultat.length === longueur) break;
    }
  }
  return resultat;
}

function genererUnique(prefixe: string, longueur: number, existants: Set<string>): string {
  for (let essai = 0; essai < 100; essai++) {
    const code = `${prefixe}-${chaineAleatoire(longueur)}`;
    if (!existants.has(code)) {
      existants.add(code);
      return code;
    }
  }
  throw new Error("Impossible de générer un identifiant unique.");
}

/** Code de classe (ex. CL-7KQ9PX). `existants` est complété avec le code produit. */
export function genererCodeClasse(existants: Set<string>): string {
  return genererUnique("CL", LONGUEUR_CODE_CLASSE, existants);
}

/** Identifiant personnel d'étudiant (ex. ET-4F8D2KMQ7A). */
export function genererIdentifiantEtudiant(existants: Set<string>): string {
  return genererUnique("ET", LONGUEUR_IDENTIFIANT_ETUDIANT, existants);
}

/** Mot de passe provisoire d'un encadreur supplémentaire (14 caractères). */
export function genererMotDePasseProvisoire(): string {
  return chaineAleatoire(14);
}

/** Normalise une saisie (espaces, casse) avant comparaison avec un identifiant stocké. */
export function normaliserIdentifiant(saisie: string): string {
  return saisie.trim().toUpperCase().replace(/\s+/g, "");
}
