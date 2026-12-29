import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { traiterRequete, type Base } from "@/lib/mock-db";
import type { Classe, Etudiant } from "@/types";

vi.mock("@/lib/stockage-fichiers", () => ({ supprimerFichier: async () => undefined }));

import {
  compterPertes,
  decrireTravaux,
  modifierEtudiant,
  renommerClasse,
  supprimerClasse,
  supprimerEtudiant,
} from "./classes";

let base: Base;
const URL_CONNEXION = "http://localhost/login";
const M2 = "classe-m2-gl";
const L3 = "classe-l3-gestion";
const classe = (id: string) => base.classes.find((c) => c.id === id) as unknown as Classe;
const etudiant = (id: string) => base.users.find((u) => u.id === id) as unknown as Etudiant;
const saisie = (e: Etudiant) => ({ nom: e.nom, prenom: e.prenom, email: e.email });
const de = (collection: string, etudiantId: string) =>
  base[collection].filter((x) => x.etudiantId === etudiantId);

/**
 * Cascade par défaut de json-server : tout élément dont une référence ne mène plus nulle part part
 * aussi. Elle est désactivée, mais l'ordre des suppressions doit rester sûr si elle revient.
 */
function cascadeJsonServer() {
  const references: Record<string, string> = {
    classeId: "classes",
    groupeId: "groupes",
    depotId: "depots",
    analyseId: "analyses",
    profilId: "profils",
  };
  for (const [nom, lignes] of Object.entries(base)) {
    base[nom] = lignes.filter((l) =>
      Object.entries(references).every(
        ([cle, cible]) => l[cle] == null || base[cible].some((x) => x.id === l[cle])
      )
    );
  }
}

beforeEach(() => {
  base = JSON.parse(readFileSync("data.json", "utf8")) as Base;
  vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
    const url = new URL(adresse, "http://localhost:4000");
    const methode = init?.method ?? "GET";
    const r = traiterRequete(
      base,
      methode,
      url.pathname.split("/").filter(Boolean).map(decodeURIComponent),
      url.searchParams,
      init?.body ? JSON.parse(String(init.body)) : null
    );
    if (methode === "DELETE") cascadeJsonServer();
    return new Response(r.status === 204 ? null : JSON.stringify(r.corps), { status: r.status });
  });
});

describe("modification", () => {
  it("renomme une classe sans changer son identifiant, et refuse un nom déjà pris", async () => {
    const { code } = classe(M2);
    await renommerClasse(classe(M2), "  Master 2   GL ");
    expect(classe(M2)).toMatchObject({ nom: "Master 2 GL", code });
    // Changer seulement la casse de son propre nom reste possible.
    await renommerClasse(classe(M2), "MASTER 2 GL");
    expect(classe(M2).nom).toBe("MASTER 2 GL");
    await expect(renommerClasse(classe(M2), classe(L3).nom.toUpperCase())).rejects.toThrow(
      /déjà une classe/
    );
    await expect(renommerClasse(classe(M2), " ")).rejects.toThrow(/Donnez un nom/);
  });

  it("modifie un étudiant et n'envoie ses identifiants que si l'e-mail change", async () => {
    const awa = { ...etudiant("etu-awa-ba") };
    const avant = base.emails.length;
    const r = await modifierEtudiant(
      awa,
      { ...saisie(awa), nom: " Bâ " },
      classe(M2),
      URL_CONNEXION
    );
    expect(r.emailEnvoye).toBe(false);
    expect(base.emails).toHaveLength(avant);
    await modifierEtudiant(
      awa,
      { ...saisie(awa), email: "Awa@Exemple.org" },
      classe(M2),
      URL_CONNEXION
    );
    expect(etudiant(awa.id)).toMatchObject({
      email: "awa@exemple.org",
      identifiant: awa.identifiant,
    });
    const dernier = base.emails.at(-1)!;
    expect(dernier.destinataire).toBe("awa@exemple.org");
    expect(dernier.corps).toContain(awa.identifiant);
  });

  it("refuse l'e-mail d'un autre étudiant ou d'un encadreur", async () => {
    const awa = etudiant("etu-awa-ba");
    for (const email of [etudiant("etu-moussa-diop").email, "encadreur@demo.memoai.app"])
      await expect(
        modifierEtudiant(awa, { ...saisie(awa), email }, classe(M2), URL_CONNEXION)
      ).rejects.toMatchObject({ champ: "email" });
  });
});

describe("suppression", () => {
  it("compte le travail perdu", async () => {
    expect(await compterPertes(["etu-awa-ba"])).toEqual({
      etudiants: 1,
      depots: 2,
      analyses: 2,
      commentaires: 0,
    });
    const decrire = (depots: number, analyses: number, commentaires: number) =>
      decrireTravaux({ etudiants: 1, depots, analyses, commentaires });
    expect(decrire(2, 1, 0)).toBe("2 dépôts et 1 analyse");
    expect(decrire(2, 2, 1)).toBe("2 dépôts, 2 analyses et 1 commentaire");
    expect(decrire(1, 0, 0)).toBe("1 dépôt");
    expect(decrire(0, 0, 0)).toBeNull();
  });

  it("supprime un étudiant et tout ce qui lui est rattaché, sans toucher aux autres", async () => {
    const awa = { ...etudiant("etu-awa-ba") };
    await modifierEtudiant(awa, { ...saisie(awa), email: "a@b.org" }, classe(M2), URL_CONNEXION);
    const moussa = ["depots", "analyses", "etats-livrables"].map(
      (c) => de(c, "etu-moussa-diop").length
    );
    const depots = de("depots", awa.id).map((d) => d.id);
    base.commentaires = [awa.id, "etu-moussa-diop"].map((etudiantId, i) => ({
      id: `c${i}`,
      etudiantId,
      encadrantId: "enc-sow",
    }));
    const autres = base.users.length - 1;

    await supprimerEtudiant(etudiant(awa.id), "enc-sow");

    expect(etudiant(awa.id)).toBeUndefined();
    for (const c of ["depots", "analyses", "etats-livrables"]) expect(de(c, awa.id)).toEqual([]);
    expect(base["contenus-depots"].some((x) => depots.includes(x.id))).toBe(false);
    // Le message envoyé à l'ancienne adresse part aussi : il contient son identifiant.
    expect(base.emails.some((e) => String(e.corps).includes(awa.identifiant))).toBe(false);
    expect(de("commentaires", awa.id)).toEqual([]);
    expect(de("commentaires", "etu-moussa-diop")).toHaveLength(1);
    expect(de("memoires", awa.id)).toEqual([]);
    expect(de("memoires", "etu-moussa-diop")).toHaveLength(1);
    expect(base.users).toHaveLength(autres);
    expect(
      ["depots", "analyses", "etats-livrables"].map((c) => de(c, "etu-moussa-diop").length)
    ).toEqual(moussa);
  });

  it("retire un groupe seulement quand son dernier membre part", async () => {
    base.groupes = [{ id: "g1", classeId: M2, nom: "Groupe 1", ordre: 0 }];
    for (const u of base.users) if ("groupeId" in u) u.groupeId = null;
    for (const id of ["etu-awa-ba", "etu-moussa-diop"])
      base.users.find((u) => u.id === id)!.groupeId = "g1";
    await supprimerEtudiant(etudiant("etu-awa-ba"), "enc-sow");
    expect(base.groupes).toHaveLength(1);
    expect(etudiant("etu-moussa-diop")).toBeDefined();
    await supprimerEtudiant(etudiant("etu-moussa-diop"), "enc-sow");
    expect(base.groupes).toHaveLength(0);
  });

  it("supprime une classe qui a des dépôts, sans toucher à l'autre classe ni au profil", async () => {
    const autres = base.users.filter((u) => u.classeId === L3).length;
    const profils = base.profils.length;
    const eleveL3 = base.users.find((u) => u.classeId === L3)!.id;
    base.commentaires = ["etu-awa-ba", eleveL3].map((etudiantId, i) => ({
      id: `c${i}`,
      etudiantId,
      encadrantId: "enc-sow",
    }));
    const echeances = { "STR-INTRO": "2027-01-15" };
    for (const c of base.classes) c.echeances = echeances;
    await supprimerClasse(classe(M2));
    expect(classe(M2)).toBeUndefined();
    // Les dates sont dans la classe : celles de l'autre classe restent.
    expect(classe(L3).echeances).toEqual(echeances);
    expect(base.commentaires.map((c) => c.etudiantId)).toEqual([eleveL3]);
    expect(base.users.filter((u) => u.classeId === M2)).toEqual([]);
    for (const c of ["depots", "contenus-depots", "analyses", "etats-livrables"])
      expect(base[c]).toEqual([]);
    expect(base.groupes.filter((g) => g.classeId === M2)).toEqual([]);
    expect(classe(L3)).toBeDefined();
    expect(base.users.filter((u) => u.classeId === L3)).toHaveLength(autres);
    expect(base.users.some((u) => u.id === "enc-sow")).toBe(true);
    expect(base.profils).toHaveLength(profils);
  });
});
