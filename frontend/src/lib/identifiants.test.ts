import { describe, expect, it } from "vitest";

import {
  ALPHABET_IDENTIFIANT,
  chaineAleatoire,
  genererCodeClasse,
  genererIdentifiantEtudiant,
  normaliserIdentifiant,
} from "./identifiants";

describe("identifiants", () => {
  it("produit des codes au bon format, sans caractère ambigu", () => {
    expect(genererCodeClasse(new Set())).toMatch(/^CL-[23456789A-HJKMNP-Z]{6}$/);
    expect(genererIdentifiantEtudiant(new Set())).toMatch(/^ET-[23456789A-HJKMNP-Z]{10}$/);
    expect(ALPHABET_IDENTIFIANT).not.toMatch(/[01IOL]/);
  });

  it("garantit l'unicité face aux codes existants", () => {
    const existants = new Set<string>();
    for (let i = 0; i < 500; i++) genererIdentifiantEtudiant(existants);
    expect(existants.size).toBe(500);
  });

  it("rejette les octets qui biaiseraient le tirage", () => {
    // 248 et plus sont rejetés (256 - 256 % 31) ; 0 donne le premier caractère.
    const octets = [255, 250, 248, 0, 31];
    let i = 0;
    const alea = (t: Uint8Array) => t.map(() => octets[i++ % octets.length]);
    expect(chaineAleatoire(2, alea)).toBe(`${ALPHABET_IDENTIFIANT[0]}${ALPHABET_IDENTIFIANT[0]}`);
  });

  it("normalise la saisie", () => {
    expect(normaliserIdentifiant("  et-ab c2 ")).toBe("ET-ABC2");
  });
});
