import { describe, expect, it } from "vitest";

import { TEXTE_MAX_CARACTERES, aExtensionDocx, extraireContenu, preparerTexte } from "./extraction";

describe("fichiers acceptés", () => {
  it("n'accepte que le .docx", async () => {
    expect(["Mémoire.DOCX", "a.docx"].every(aExtensionDocx)).toBe(true);
    expect(["a.pdf", "a.doc", "a.odt", "docx"].some(aExtensionDocx)).toBe(false);
    await expect(extraireContenu(new File(["%PDF-1.7"], "a.pdf"))).rejects.toThrow(/Word/);
  });
});

describe("longueur du texte", () => {
  it("garde un long texte en entier et refuse un texte démesuré au lieu de le couper", () => {
    const long = "Une phrase de texte.\n".repeat(40_000).trim();
    expect(preparerTexte(long)).toBe(long);
    expect(() => preparerTexte("x".repeat(TEXTE_MAX_CARACTERES + 1))).toThrow(/partie par partie/);
    expect(() => preparerTexte("court")).toThrow(/presque pas de texte/);
  });
});
