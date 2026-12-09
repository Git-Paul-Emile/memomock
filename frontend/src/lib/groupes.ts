/**
 * Découpage d'une classe en groupes (MVP, 1.A.4).
 */

/**
 * Tailles de groupes proposées par défaut : réparties le plus équitablement possible (écart d'au
 * plus un étudiant entre deux groupes). Ex. 23 étudiants en 4 groupes → [6, 6, 6, 5].
 */
export function proposerTailles(nbEtudiants: number, nbGroupes: number): number[] {
  if (!Number.isInteger(nbGroupes) || nbGroupes < 1) return [];
  const base = Math.floor(nbEtudiants / nbGroupes);
  const reste = nbEtudiants % nbGroupes;
  return Array.from({ length: nbGroupes }, (_, i) => base + (i < reste ? 1 : 0));
}

/** Message d'erreur si les tailles saisies par l'encadreur sont incohérentes, sinon null. */
export function verifierTailles(tailles: number[], nbEtudiants: number): string | null {
  if (tailles.length === 0) return "Indiquez au moins un groupe.";
  if (tailles.some((t) => !Number.isInteger(t) || t < 1)) {
    return "Chaque groupe doit compter au moins un étudiant.";
  }
  const somme = tailles.reduce((a, b) => a + b, 0);
  if (somme !== nbEtudiants) {
    return `La somme des tailles (${somme}) doit être égale au nombre d'étudiants (${nbEtudiants}).`;
  }
  return null;
}

/** Entier aléatoire uniforme dans [0, max[ (aléa cryptographique). */
function entierAleatoire(max: number): number {
  const tableau = new Uint32Array(1);
  const limite = Math.floor(0x1_0000_0000 / max) * max;
  let valeur: number;
  do {
    valeur = crypto.getRandomValues(tableau)[0];
  } while (valeur >= limite);
  return valeur % max;
}

/** Mélange de Fisher-Yates (copie) : chaque permutation a la même probabilité. */
export function melanger<T>(
  elements: readonly T[],
  aleatoire: (max: number) => number = entierAleatoire
): T[] {
  const copie = [...elements];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = aleatoire(i + 1);
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

/** Répartit aléatoirement les étudiants dans des groupes de tailles données. */
export function repartirAleatoirement<T>(
  etudiants: readonly T[],
  tailles: number[],
  aleatoire?: (max: number) => number
): T[][] {
  const melanges = melanger(etudiants, aleatoire);
  const groupes: T[][] = [];
  let debut = 0;
  for (const taille of tailles) {
    groupes.push(melanges.slice(debut, debut + taille));
    debut += taille;
  }
  return groupes;
}
