import { describe, expect, it } from "vitest";

import { melanger, proposerTailles, repartirAleatoirement, verifierTailles } from "./groupes";

describe("groupes", () => {
  it("répartit équitablement les tailles", () => {
    expect(proposerTailles(23, 4)).toEqual([6, 6, 6, 5]);
    expect(proposerTailles(10, 5)).toEqual([2, 2, 2, 2, 2]);
    expect(proposerTailles(5, 0)).toEqual([]);
  });

  it("vérifie les tailles modifiées par l'encadreur", () => {
    expect(verifierTailles([6, 6, 6, 5], 23)).toBeNull();
    expect(verifierTailles([6, 6], 23)).toContain("23");
    expect(verifierTailles([0, 23], 23)).toContain("au moins un");
  });

  it("répartit chaque étudiant une seule fois selon les tailles", () => {
    const etudiants = Array.from({ length: 23 }, (_, i) => i);
    const groupes = repartirAleatoirement(etudiants, [6, 6, 6, 5]);
    expect(groupes.map((g) => g.length)).toEqual([6, 6, 6, 5]);
    expect(groupes.flat().sort((a, b) => a - b)).toEqual(etudiants);
  });

  it("mélange de façon déterministe avec un tirage imposé (Fisher-Yates)", () => {
    expect(melanger([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(melanger([1, 2, 3], (max) => max - 1)).toEqual([1, 2, 3]);
  });
});
