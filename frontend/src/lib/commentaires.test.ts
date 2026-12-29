import { describe, expect, it } from "vitest";

import { precisionCarte, type CarteKanban } from "@/lib/analyse/kanban";
import {
  ajusterPassage,
  etatsAvecCommentaires,
  partiesALire,
  positionDans,
  estCorrige,
  historique,
  retrouverCorrection,
  retrouverPassage,
} from "@/lib/commentaires";
import type { Commentaire, EtatLivrable } from "@/types";

/** Repère d'un passage, tel qu'il est enregistré avec le commentaire. */
const repere = (texte: string, passage: string, rang = 0) => {
  let debut = -1;
  for (let i = 0; i <= rang; i++) debut = texte.indexOf(passage, debut + 1);
  const fin = debut + passage.length;
  return {
    passage,
    avant: texte.slice(Math.max(0, debut - 60), debut),
    apres: texte.slice(fin, fin + 60),
    repete: texte.split(passage).length > 2,
  };
};
const lu = (texte: string, r: ReturnType<typeof repere>) => {
  const p = retrouverPassage(texte, r);
  return p && texte.slice(Math.max(0, p.debut - 6), p.fin);
};

describe("retrouver un passage dans une nouvelle version", () => {
  const V1 =
    "Le loyer est fixé librement par contrat. Il est revu. Un second bail suit la même règle. Il est revu. Fin.";

  it("suit un passage déplacé, même si les espaces ont changé", () => {
    const r = repere(V1, "fixé librement");
    expect(lu(`Un ajout au début. ${V1.replace("fixé librement", "fixé\n librement")}`, r)).toBe(
      "r est fixé\n librement"
    );
  });

  it("ne retrouve pas un passage modifié", () => {
    expect(
      retrouverPassage(V1.replace("librement", "parfois"), repere(V1, "fixé librement"))
    ).toBeNull();
  });

  it("distingue deux passages identiques par leur voisinage", () => {
    const [premier, second] = [0, 1].map((n) => repere(V1, "Il est revu.", n));
    expect(lu(V1, premier)).toBe("trat. Il est revu.");
    expect(lu(V1, second)).toBe("ègle. Il est revu.");
    // Le second est corrigé : le premier, inchangé, ne doit pas être pris pour lui.
    const V2 = V1.replace("règle. Il est revu.", "règle. Il est renégocié.");
    expect(lu(V2, premier)).toBe("trat. Il est revu.");
    expect(retrouverPassage(V2, second)).toBeNull();
  });

  it("accepte les caractères spéciaux", () => {
    const texte = "Voir (art. 5) [note*] et la suite.";
    expect(lu(texte, repere(texte, "(art. 5) [note*]"))).toBe("Voir (art. 5) [note*]");
  });
});

describe("retrouver un passage corrigé", () => {
  const V1 = [
    "## Chapitre 1 : Cadre",
    "Le bail commercial protège le locataire contre une hausse brutale du loyer. Beaucoup de gens disent que les loyers montent. Le tribunal tranche les litiges entre les parties.",
    "La durée minimale du contrat est de neuf ans dans la plupart des cas étudiés.",
  ].join("\n");
  const r = repere(V1, "Beaucoup de gens disent que les loyers montent.");
  const trouver = (texte: string, x = r) => {
    const p = retrouverCorrection(texte, x);
    return p && texte.slice(p.debut, p.fin);
  };

  it("donne le nouveau texte, entre les mêmes voisins", () => {
    const corrige = "Selon l'enquête de 2026, 62 % des loyers ont augmenté.";
    expect(trouver(`Ajout.\n${V1.replace(r.passage, corrige)}`)).toBe(corrige);
  });

  it("se rabat sur le paragraphe le plus ressemblant si les voisins ont changé", () => {
    const paragraphe =
      "Le bail protège chaque locataire contre une hausse du loyer ; les loyers montent, et le tribunal commercial tranche ces litiges.";
    expect(trouver(`## Autre titre\nRien à voir ici.\n${paragraphe}\nFin.`)).toBe(paragraphe);
  });

  it("ne devine pas : passage supprimé ou texte sans rapport", () => {
    expect(trouver(V1.replace(` ${r.passage}`, ""))).toBeNull();
    expect(trouver("Un texte entièrement différent, sans lien avec le précédent.")).toBeNull();
  });

  it("retrouve un passage au tout début ou à la toute fin", () => {
    const texte = "Un seul paragraphe assez court.";
    expect(trouver("Une seule phrase.", repere(texte, texte))).toBe("Une seule phrase.");
  });
});

describe("correction attendue", () => {
  const ouvert = { passage: "Les loyers montent.", echanges: [] };
  it("compare au passage de la dernière demande de l'encadreur", () => {
    expect(estCorrige(ouvert, { passage: "Les  loyers\nmontent." })).toBe(false);
    expect(estCorrige(ouvert, { passage: "Les loyers baissent." })).toBe(true);
    expect(estCorrige(ouvert, null)).toBe(true);
    // Rouvert sur une première correction : la redéposer telle quelle ne suffit plus.
    const rouvert = {
      ...ouvert,
      echanges: [
        {
          type: "reouverture" as const,
          texte: "Citez la source.",
          passage: "Les loyers baissent.",
          version: null,
          date: "",
        },
      ],
    };
    expect(estCorrige(rouvert, { passage: "Les loyers baissent." })).toBe(false);
  });
});

describe("état d'un livrable commenté", () => {
  const etat = (livrableId: string, e: EtatLivrable["etat"], depotId = "d2") =>
    ({ livrableId, etat: e, depotId, incomplet: e === "depose" }) as EtatLivrable;
  const commentaire = (
    livrableId: string,
    depotId: string | null,
    statut: Commentaire["statut"] = "ouvert"
  ) =>
    ({
      statut,
      livrableId,
      depotId: "d1",
      debut: 5,
      fin: 9,
      position: depotId && { depotId, debut: 1, fin: 3 },
    }) as Commentaire;

  it("passe « À revoir » jusqu'à la réponse, même si le passage a déjà été modifié", () => {
    const etats = [etat("a", "conforme"), etat("b", "depose"), etat("c", "conforme")];
    const resultat = etatsAvecCommentaires(etats, [
      commentaire("a", "d2"),
      commentaire("a", "d2"),
      commentaire("b", null), // passage introuvable
      commentaire("c", "d2", "repondu"),
      commentaire("c", "d2", "clos"),
    ]);
    expect(resultat.map((e) => [e.etat, e.commentaires, e.incomplet])).toEqual([
      ["a_revoir", 2, false],
      ["a_revoir", 1, false],
      ["conforme", undefined, false],
    ]);
    expect(etatsAvecCommentaires([etat("a", "a_deposer")], [commentaire("a", "d2")])).toEqual([
      etat("a", "a_deposer"),
    ]);
  });

  it("explique la carte par les erreurs et les commentaires", () => {
    const carte = { livrable: { id: "a" }, etat: "a_revoir", commentaires: 1 } as CarteKanban;
    const analyse = { resultats: [{ livrableId: "a", statut: "non_respectee" }] } as never;
    expect(precisionCarte(carte, undefined, analyse)).toBe(
      "1 point à corriger · 1 commentaire de l'encadreur"
    );
    expect(precisionCarte(carte, undefined, undefined)).toBe("1 commentaire de l'encadreur");
  });

  it("garde la position d'origine dans l'ancienne version", () => {
    const c = commentaire("a", "d2");
    expect(positionDans(c, "d1")).toEqual({ debut: 5, fin: 9 });
    expect(positionDans(c, "d2")).toMatchObject({ debut: 1, fin: 3 });
    expect(positionDans(c, "d3")).toBeNull();
  });
});

describe("lecture", () => {
  it("retire les espaces d'une sélection, et refuse une sélection vide", () => {
    expect(ajusterPassage("un  mot  ici", { debut: 2, fin: 9 })).toEqual({ debut: 4, fin: 7 });
    expect(ajusterPassage("un ... ici", { debut: 2, fin: 7 })).toBeNull();
  });

  it("propose les parties suivies d'un document complet, puis l'ensemble", () => {
    const section = (livrableId: string, debut: number, trouvee = true) => ({
      livrableId,
      trouvee,
      debut,
      fin: debut + 10,
    });
    const sections = [section("b", 10), section("a", 0), section("x", 20), section("c", 0, false)];
    const parties = partiesALire({ type: "complet", livrableId: null }, 40, sections, [
      "a",
      "b",
      "c",
    ]);
    expect(parties.map((p) => p.livrableId)).toEqual(["a", "b", "__document__"]);
    expect(partiesALire({ type: "partiel", livrableId: "a" }, 40, [], ["a"])).toEqual([
      { livrableId: "a", debut: 0, fin: 40 },
    ]);
  });
});

it("raconte l'histoire d'un livrable dans l'ordre, documents complets compris", () => {
  const depot = (numero: number, livrableId: string | null) => ({
    numero,
    livrableId,
    type: livrableId ? ("partiel" as const) : ("complet" as const),
    createdAt: `2027-01-0${numero}`,
  });
  const c = {
    livrableId: "a",
    version: 1,
    texte: "À revoir",
    createdAt: "2027-01-02T10",
    echanges: [{ type: "reponse", texte: null, passage: null, version: 3, date: "2027-01-03T10" }],
  } as unknown as Commentaire;
  const depots = [depot(4, null), depot(3, "a"), depot(2, "b"), depot(1, "a")];
  expect(historique("a", depots, [c]).map((e) => [e.type, e.version])).toEqual([
    ["depot", 1],
    ["commentaire", 1],
    ["depot", 3],
    ["reponse", 3],
    ["depot", 4],
  ]);
  expect(historique(null, depots, [c])).toHaveLength(6);
});
