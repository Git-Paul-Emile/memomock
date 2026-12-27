import { afterEach, describe, expect, it, vi } from "vitest";

import { traiterRequete, type Base } from "@/lib/mock-db";

import { PAGES_PAR_DEFAUT, ciblesPossibles } from "./bibliotheque";
import { chargerPages, restaurerPagesParDefaut, verifierPage } from "./service";

const CORPS = "STR-DEVELOPPEMENT";

function installer(pages: Record<string, unknown>[]) {
  const base: Base = { "pages-standard": pages };
  vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
    const url = new URL(adresse, "http://localhost:4000");
    const r = traiterRequete(
      base,
      init?.method ?? "GET",
      url.pathname.split("/").filter(Boolean),
      url.searchParams,
      init?.body ? JSON.parse(String(init.body)) : null
    );
    return new Response(JSON.stringify(r.corps), { status: r.status });
  });
}
afterEach(() => vi.unstubAllGlobals());

describe("corps du texte et pages standard", () => {
  it("n'est ni fourni à l'inscription, ni remis par « Restaurer »", async () => {
    installer([]);
    expect(await restaurerPagesParDefaut("e1")).toBe(PAGES_PAR_DEFAUT.length);
    expect((await chargerPages("e1")).map((p) => p.modele)).not.toContain(CORPS);
    expect(await restaurerPagesParDefaut("e1")).toBe(0);
  });

  it("disparaît de la liste d'un ancien compte", async () => {
    installer([
      { id: "p1", encadrantId: "e1", modele: "STR-INTRO", titre: "Introduction", ordre: 0 },
      { id: "p2", encadrantId: "e1", modele: CORPS, titre: "Développement", ordre: 1 },
    ]);
    expect((await chargerPages("e1")).map((p) => p.id)).toEqual(["p1"]);
  });

  it("ne peut pas être recréé à la main", () => {
    const page = { categorie: "Autres", description: "", obligatoireParDefaut: true };
    for (const titre of ["développement", "Corps  du texte"])
      expect(verifierPage({ ...page, titre }, [])?.champ).toBe("titre");
    expect(verifierPage({ ...page, titre: "Développement durable" }, [])).toBeNull();
  });

  it("reste un endroit que l'on peut faire vérifier", () => {
    expect(ciblesPossibles([]).map((c) => c.modele)).toEqual([CORPS]);
  });
});
