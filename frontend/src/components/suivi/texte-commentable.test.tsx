import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { TexteCommentable, passageSelectionne } from "./texte-commentable";

const TEXTE = "Avant.\n## Le titre\nPremier paragraphe.\n\nSecond paragraphe.\nAprès.";
const partie = { debut: TEXTE.indexOf("##"), fin: TEXTE.indexOf("Après") };
const debut = TEXTE.indexOf("paragraphe");
const marque = { id: "c1", numero: 1, aTraiter: true, debut, fin: debut + 10 };

function selectionner(de: Node, a: number, vers: Node, b: number) {
  const plage = document.createRange();
  plage.setStart(de, a);
  plage.setEnd(vers, b);
  const p = passageSelectionne(document.querySelector("[data-debut]")!.closest("div")!, plage);
  return p && TEXTE.slice(p.debut, p.fin);
}
const noeud = (texte: string) =>
  [...document.querySelectorAll("[data-debut]")].find((e) => e.textContent === texte)!.firstChild!;

it("affiche la partie demandée et relie le passage à son commentaire", () => {
  render(<TexteCommentable texte={TEXTE} partie={partie} marques={[marque]} />);
  expect(screen.queryByText(/Avant|Après|##/)).toBeNull();
  expect(document.querySelector("mark#passage-c1")?.textContent).toBe("paragraphe");
  expect(screen.getByRole("link", { name: "Commentaire 1" })).toHaveProperty(
    "hash",
    "#commentaire-c1"
  );
});

it("retrouve la sélection dans le texte d'origine, malgré les titres et les numéros", () => {
  render(<TexteCommentable texte={TEXTE} partie={partie} marques={[marque]} />);
  const titre = noeud("Le titre");
  expect(selectionner(titre, 3, titre, 8)).toBe("titre");
  expect(selectionner(noeud("Premier "), 0, noeud("."), 1)).toBe("Premier paragraphe.");
  expect(selectionner(titre, 3, noeud("Second paragraphe."), 6)).toBe(
    "titre\nPremier paragraphe.\n\nSecond"
  );
  // Triple clic : la sélection s'arrête au début du paragraphe suivant.
  const [, , second] = document.querySelectorAll("p");
  expect(selectionner(noeud("Premier "), 0, second, 0)).toBe("Premier paragraphe.");
  // Numéro du commentaire seul : rien à commenter.
  const numero = screen.getByRole("link").firstChild!;
  expect(selectionner(numero, 0, numero, 1)).toBeNull();
});
