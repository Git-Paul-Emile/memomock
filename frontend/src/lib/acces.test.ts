import { describe, expect, it } from "vitest";

import { etudiantDansPerimetre, perimetreEncadrant } from "./acces";

const classes = [
  { id: "c1", encadrantPrincipalId: "p" },
  { id: "c2", encadrantPrincipalId: "p" },
];
const affectations = [
  { encadrantId: "s", classeId: "c1", groupeId: "g1" },
  { encadrantId: "s", classeId: "c2", groupeId: null },
  { encadrantId: "autre", classeId: "c1", groupeId: null },
];

describe("périmètre des encadreurs", () => {
  it("l'encadreur principal voit toutes ses classes", () => {
    const p = perimetreEncadrant({ id: "p", principal: true }, classes, affectations);
    expect([...p.classeIds]).toEqual(["c1", "c2"]);
  });

  it("un encadreur supplémentaire ne voit que ses affectations", () => {
    const p = perimetreEncadrant({ id: "s", principal: false }, classes, affectations);
    expect(etudiantDansPerimetre({ classeId: "c1", groupeId: "g1" }, p)).toBe(true);
    expect(etudiantDansPerimetre({ classeId: "c1", groupeId: "g2" }, p)).toBe(false);
    expect(etudiantDansPerimetre({ classeId: "c1", groupeId: null }, p)).toBe(false);
    expect(etudiantDansPerimetre({ classeId: "c2", groupeId: null }, p)).toBe(true);
  });

  it("un encadreur supplémentaire ne voit rien sans affectation", () => {
    const p = perimetreEncadrant({ id: "x", principal: false }, classes, affectations);
    expect(p.classeIds.size + p.groupeIds.size).toBe(0);
  });
});
