/**
 * Parcours complet, de l'inscription de l'encadreur au mémoire terminé, avec les vraies fonctions
 * de l'application et de vrais fichiers .docx. Seules l'IA et la conservation du fichier dans le
 * navigateur sont simulées. Chaque étape repart de ce que la précédente a enregistré.
 */

import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { traiterRequete, type Base } from "@/lib/mock-db";
import type {
  Classe,
  ContenuDepot,
  Depot,
  Etudiant,
  ProfilPedagogique,
  UtilisateurConnecte,
} from "@/types";

const appelIa = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ia/client", () => ({ analyserAvecIa: appelIa }));
vi.mock("@/lib/stockage-fichiers", () => ({
  enregistrerFichier: async () => undefined,
  supprimerFichier: async () => undefined,
}));

import { apiFind, apiGet, apiPatch, apiPost } from "@/lib/api";
import {
  AuthError,
  connecterEncadrant,
  connecterEtudiant,
  deconnecter,
  inscrireEncadrant,
  lireSession,
  trouverClasseParCode,
} from "@/lib/auth";
import { supprimerClasse } from "@/lib/classes";
import {
  ajouterCommentaire,
  cloreCommentaire,
  modifierCommentaire,
  repondreCommentaire,
  rouvrirCommentaire,
  supprimerCommentaire,
  type ReponseDepot,
} from "@/lib/commentaires";
import { DepotError, classeADesDepots, deposer, profilVerrouille } from "@/lib/depots";
import {
  chargerEspaceEncadrant,
  chargerSuiviEtudiant,
  situationEtudiant,
} from "@/hooks/use-donnees";
import { ajouterEtudiant, creerClasse } from "@/lib/import/service";
import { contenuDocument } from "@/lib/document-depart/contenu";
import { DECOR_VIDE } from "@/lib/document-depart/decor";
import { GARDE_VIDE } from "@/lib/document-depart/page-garde";
import { creerDocx } from "@/lib/document-depart/word";
import { enregistrerMemoire, enregistrerPageGarde } from "@/lib/memoire";
import {
  chargerPageGarde,
  chargerReglages,
  enregistrerPageGardeClasse,
  laisserChoisir,
  pageGardeEffective,
  reprendreReglage,
} from "@/lib/pages-de-garde";
import { chargerPages } from "@/lib/pages/service";
import { selectionner } from "@/lib/regles/catalogue";
import { avecCorpsDuTexte, construireLivrables, validerProfil } from "@/lib/regles/profil";
import { chargerCatalogue } from "@/lib/regles/service";
import { activite, delaiMoyenReponse, evolutions, pointsAnalyse } from "@/lib/travail";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Fichier Word minimal : [titre, texte] par partie, titres en style « Titre 1 ». */
async function word(...parties: [string, string][]): Promise<File> {
  const p = (texte: string, style = "") =>
    `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}<w:r><w:t>${texte}</w:t></w:r></w:p>`;
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'
  );
  zip.file(
    "word/styles.xml",
    `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style></w:styles>`
  );
  zip.file(
    "word/document.xml",
    `<w:document xmlns:w="${W}"><w:body>${parties.map(([t, x]) => p(t, "Titre1") + p(x)).join("")}</w:body></w:document>`
  );
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "memoire.docx");
}

const INTRO: [string, string] = ["Introduction générale", "Le sujet est posé. ".repeat(20).trim()];
const CADRE: [string, string] = [
  "Chapitre 1 : Cadre",
  "Les notions sont définies. ".repeat(20).trim(),
];
const TERRAIN: [string, string] = [
  "Chapitre 2 : Terrain",
  "Les mesures sont décrites. ".repeat(20).trim(),
];
const CONCLUSION: [string, string] = [
  "Conclusion générale",
  "Le bilan est dressé. ".repeat(20).trim(),
];

/** Document de départ où chaque zone de consignes est remplacée par un texte, dans l'ordre. */
async function remplir(document: Blob, textes: string[]): Promise<File> {
  const zip = await JSZip.loadAsync(await document.arrayBuffer());
  const xml = await zip.file("word/document.xml")!.async("string");
  const restants = [...textes];
  const rempli = xml.replace(
    /<w:sdt>[\s\S]*?<\/w:sdt>/g,
    () => `<w:p><w:r><w:t>${restants.shift()}</w:t></w:r></w:p>`
  );
  expect(restants).toEqual([]);
  zip.file("word/document.xml", rempli);
  return new File([await zip.generateAsync({ type: "arraybuffer" })], "memoire.docx");
}

describe("parcours complet", () => {
  let base: Base;
  let encadreur: UtilisateurConnecte;
  let classe: Classe;
  let profil: ProfilPedagogique;
  let identifiants: { codeClasse: string; identifiant: string };
  let etudiant: UtilisateurConnecte;
  // Partie dans laquelle l'IA simulée trouve une faute.
  let fautive: string | null = null;

  const suivi = () => chargerSuiviEtudiant(etudiant.id);
  const situation = async () => {
    const espace = await chargerEspaceEncadrant(encadreur.id);
    return situationEtudiant(espace, espace.etudiants[0])!;
  };
  const etat = async (livrableId: string) =>
    (await suivi()).etats.find((e) => e.livrableId === livrableId)?.etat;
  async function deposerFichier(
    fichier: File,
    livrableId: string | null,
    reponses?: ReponseDepot[]
  ): Promise<Depot> {
    const { classe: c, profilClasse } = await suivi();
    return deposer({
      etudiantId: etudiant.id,
      classeId: c.id,
      profil: profilClasse!,
      fichier,
      type: livrableId ? "partiel" : "complet",
      livrableId,
      reponses,
    });
  }

  beforeAll(() => {
    localStorage.clear();
    base = Object.fromEntries(
      [
        "users",
        "profils",
        "classes",
        "pages-de-garde",
        "memoires",
        "groupes",
        "emails",
        "depots",
        "contenus-depots",
        "commentaires",
        "analyses",
        "etats-livrables",
        "pages-standard",
        "regles-encadrant",
        "options-encadrant",
        "reglages-options",
      ].map((c) => [c, []])
    );
    appelIa.mockImplementation(async (q: RequeteAnalyse): Promise<ReponseAnalyse> => ({
      source: "gemini",
      modele: "test",
      verdicts: q.constats.map((c) => ({ constatId: c.id, confirme: false, justification: null })),
      evaluations: q.regles.flatMap((r) =>
        r.parties.map((livrableId) => {
          const faute = r.id === "LAN-ORTHOGRAPHE" && livrableId === fautive;
          return {
            regleId: r.id,
            livrableId,
            statut: faute ? ("non_respectee" as const) : ("respectee" as const),
            erreur: faute ? "Faute d'accord." : null,
            extrait: null,
            explication: faute ? "Le sujet est au pluriel." : null,
            recommandation: faute ? "Accordez le verbe." : null,
          };
        })
      ),
    }));
    vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
      const url = new URL(adresse, "http://localhost:4000");
      const r = traiterRequete(
        base,
        init?.method ?? "GET",
        url.pathname.split("/").filter(Boolean).map(decodeURIComponent),
        url.searchParams,
        init?.body ? JSON.parse(String(init.body)) : null
      );
      return new Response(r.status === 204 ? null : JSON.stringify(r.corps), { status: r.status });
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it("1. l'encadreur s'inscrit, se déconnecte et se reconnecte", async () => {
    const compte = {
      nom: "Diop",
      prenom: "Awa",
      email: "Awa@Exemple.org",
      motDePasse: "motdepasse",
    };
    await inscrireEncadrant(compte);
    await expect(inscrireEncadrant(compte)).rejects.toThrow(AuthError);
    deconnecter();
    expect(lireSession()).toBeNull();
    await expect(connecterEncadrant("awa@exemple.org", "faux")).rejects.toThrow(/incorrect/);
    encadreur = await connecterEncadrant("awa@exemple.org", "motdepasse");
    expect(await chargerPages(encadreur.id)).toHaveLength(11);
  });

  it("2. il crée un profil avec un plan libre", async () => {
    const [pages, catalogue] = await Promise.all([
      chargerPages(encadreur.id),
      chargerCatalogue(encadreur.id),
    ]);
    const livrables = avecCorpsDuTexte(
      construireLivrables(
        pages.filter((p) => ["STR-INTRO", "STR-CONCLUSION"].includes(p.modele ?? ""))
      )
    );
    const option = catalogue
      .find((r) => r.id === "langue")!
      .options.find((o) => o.id === "LAN-ORTHOGRAPHE")!;
    const brouillon = {
      encadrantId: encadreur.id,
      nom: "Master Droit",
      niveau: "master" as const,
      filiere: "Droit",
      livrables,
      regles: [
        {
          regleId: "langue",
          options: [selectionner(option, new Set(livrables.map((l) => l.id)))],
        },
      ],
      plan: { type: "libre" as const, min: 2, max: 4 },
    };
    expect(validerProfil(brouillon)).toEqual([]);
    profil = await apiPost<ProfilPedagogique>("profils", brouillon);
  });

  it("3. il crée une classe, y inscrit un étudiant et lui attribue le profil", async () => {
    classe = await creerClasse("Master 1 Droit", encadreur.id);
    identifiants = await ajouterEtudiant(
      classe,
      { nom: "Fall", prenom: "Modou", email: "modou@exemple.org" },
      encadreur.id,
      "http://localhost/login"
    );
    const [email] = await apiFind<{ corps: string }>("emails", { expediteurId: encadreur.id });
    expect(email.corps).toContain(identifiants.identifiant);
    await apiPatch("classes", classe.id, { profilId: profil.id });
    deconnecter();
  });

  it("4. l'étudiant se connecte avec les identifiants reçus", async () => {
    await expect(trouverClasseParCode("CL-FAUX")).rejects.toThrow(AuthError);
    const trouvee = await trouverClasseParCode(identifiants.codeClasse.toLowerCase());
    await expect(connecterEtudiant(trouvee.id, "ET-FAUX")).rejects.toThrow(/incorrect/);
    etudiant = await connecterEtudiant(trouvee.id, identifiants.identifiant);
    expect((await suivi()).memoire).toBeNull();
    expect(await situation()).toMatchObject({ theme: null, aCompleter: true, termine: false });
  });

  it("5. il doit indiquer son thème et ses chapitres avant de déposer", async () => {
    await expect(deposerFichier(await word(INTRO), "STR-INTRO")).rejects.toThrow(DepotError);
    await enregistrerMemoire(etudiant.id, (await suivi()).profilClasse!, {
      theme: "Le bail commercial",
      parties: [
        { id: "ch1", titre: "Cadre" },
        { id: "ch2", titre: "Terrain" },
      ],
    });
    expect((await suivi()).profil!.livrables.map((l) => l.nom)).toEqual([
      "Introduction générale",
      "Cadre",
      "Terrain",
      "Conclusion générale",
    ]);
    expect(await situation()).toMatchObject({ theme: "Le bail commercial", aCompleter: false });
  });

  it("6. il dépose ses parties ; le profil se verrouille au premier dépôt", async () => {
    expect(await profilVerrouille(profil.id)).toBe(false);
    await expect(
      deposerFichier(new File(["%PDF-1.7"], "memoire.pdf"), "STR-INTRO")
    ).rejects.toThrow(/Word/);
    expect(await profilVerrouille(profil.id)).toBe(false);
    await deposerFichier(await word(INTRO), "STR-INTRO");
    expect(await profilVerrouille(profil.id)).toBe(true);
    expect(await classeADesDepots(classe.id)).toBe(true);
    await deposerFichier(await word(CADRE), "ch1");
    await deposerFichier(await word(CONCLUSION), "STR-CONCLUSION");
    expect(await etat("ch1")).toBe("conforme");
  });

  it("7. il corrige un chapitre à revoir et dépose une nouvelle version", async () => {
    fautive = "ch2";
    await deposerFichier(await word(TERRAIN), "ch2");
    expect(await etat("ch2")).toBe("a_revoir");
    const { analyses } = await suivi();
    expect(analyses.at(-1)!.resultats.find((r) => r.erreur)).toMatchObject({
      erreur: "Faute d'accord.",
      recommandation: "Accordez le verbe.",
    });
    fautive = null;
    await deposerFichier(await word([TERRAIN[0], `${TERRAIN[1]} Corrigé.`]), "ch2");
    expect(await etat("ch2")).toBe("conforme");
    expect(await situation()).toMatchObject({ resteDocument: true, termine: false });
  });

  it("7 bis. l'encadreur fixe des dates après les dépôts, sans jamais bloquer l'étudiant", async () => {
    const echeances = { "chapitre-2": "2020-01-10", __document__: "2020-01-31" };
    await apiPatch("classes", classe.id, { echeances });
    // Le chapitre 2 est rendu ; seul le document complet manque à sa date.
    expect(await situation()).toMatchObject({ retards: 1 });
    await apiPatch("classes", classe.id, { echeances: { __document__: "2099-01-31" } });
    expect(await situation()).toMatchObject({ retards: 0 });
    expect((await suivi()).classe).toMatchObject({ profilId: profil.id, nom: "Master 1 Droit" });
    await apiPatch("classes", classe.id, { echeances });
  });

  it("8. il réunit ses parties : le mémoire est terminé, sans relecture inutile par l'IA", async () => {
    appelIa.mockClear();
    const complet = await word(INTRO, CADRE, [TERRAIN[0], `${TERRAIN[1]} Corrigé.`], CONCLUSION);
    const depot = await deposerFichier(complet, null);
    expect(depot).toMatchObject({ numero: 6, statutAnalyse: "terminee" });
    expect(appelIa).not.toHaveBeenCalled();
    expect(await situation()).toMatchObject({ pourcentage: 100, termine: true, retards: 0 });
  });

  it("9. un chapitre modifié ou un nouveau thème annule « Terminé » jusqu'au nouveau document", async () => {
    await deposerFichier(await word([TERRAIN[0], `${TERRAIN[1]} Corrigé.`]), "ch2");
    expect(await situation()).toMatchObject({ termine: true }); // même texte : rien ne change

    const nouveau: [string, string] = [TERRAIN[0], `${TERRAIN[1]} Corrigé deux fois.`];
    await deposerFichier(await word(nouveau), "ch2");
    expect(await etat("ch2")).toBe("conforme");
    expect(await situation()).toMatchObject({ resteDocument: true, termine: false });
    const complet = await word(INTRO, CADRE, nouveau, CONCLUSION);
    await deposerFichier(complet, null);
    expect(await situation()).toMatchObject({ termine: true });

    const { profilClasse, memoire } = await suivi();
    await enregistrerMemoire(etudiant.id, profilClasse!, memoire!);
    expect(await situation()).toMatchObject({ termine: true });
    await enregistrerMemoire(etudiant.id, profilClasse!, { ...memoire!, theme: "Le bail" });
    expect(await situation()).toMatchObject({ resteDocument: true, termine: false });
    await deposerFichier(complet, null);
    expect(await situation()).toMatchObject({ termine: true });
  });

  it("10. l'encadreur commente un passage : il reste à traiter jusqu'à la réponse de l'étudiant", async () => {
    const depots = async () => (await suivi()).depots;
    const commenter = async (depot: Depot, livrableId: string, extrait: string, texte: string) => {
      const { texte: texteDepot } = await apiGet<ContenuDepot>("contenus-depots", depot.id);
      const debut = texteDepot.indexOf(extrait);
      return ajouterCommentaire({
        encadrantId: encadreur.id,
        depot,
        livrableId,
        texteDepot,
        passage: { debut, fin: debut + extrait.length },
        texte,
      });
    };
    const [complet, , ancien] = await depots();
    await expect(commenter(ancien, "ch1", "Chapitre", "Trop tard")).rejects.toThrow(/plus récente/);
    const c = await commenter(complet, "ch1", "Les notions sont définies.", "Citez vos sources.");
    expect(c).toMatchObject({ version: complet.numero, repete: true });
    expect(await etat("ch1")).toBe("a_revoir");
    expect(await situation()).toMatchObject({ termine: false, aRevoir: 1, commentaires: 1 });
    // L'état donné par l'IA n'est pas touché.
    expect(base["etats-livrables"].find((e) => e.livrableId === "ch1")?.etat).toBe("conforme");

    // Même texte redéposé seul : le commentaire suit dans la nouvelle version.
    await deposerFichier(await word(CADRE), "ch1");
    expect(await etat("ch1")).toBe("a_revoir");
    const [{ position }] = (await suivi()).commentaires;
    expect(position?.depotId).toBe((await depots())[0].id);

    // Cocher « traité » sans rien changer ni expliquer est refusé, avant tout dépôt.
    const cocher = (note = "") => [{ commentaireId: c.id, note }];
    const avant = (await depots()).length;
    await expect(deposerFichier(await word(CADRE), "ch1", cocher())).rejects.toThrow(
      /n'a pas changé/
    );
    await expect(repondreCommentaire(c.id, "")).rejects.toThrow(/n'a pas changé/);
    expect(await depots()).toHaveLength(avant);

    // Modifier sans répondre ne suffit pas : le livrable reste « À revoir ».
    const un: [string, string] = [CADRE[0], `Selon Mbaye, ${CADRE[1]}`];
    await deposerFichier(await word(un), "ch1");
    expect(await etat("ch1")).toBe("a_revoir");
    await repondreCommentaire(c.id, "");
    expect(await etat("ch1")).toBe("conforme");
    expect(await situation()).toMatchObject({ commentaires: 0, reponses: 1 });
    await expect(modifierCommentaire(c.id, "Autre")).rejects.toThrow(/déjà répondu/);
    await expect(supprimerCommentaire(c.id)).rejects.toThrow(/déjà répondu/);

    // Rouvert par l'encadreur : la même version ne suffit plus, il faut corriger de nouveau.
    await expect(rouvrirCommentaire(c.id, " ")).rejects.toThrow(/reste à corriger/);
    await rouvrirCommentaire(c.id, "Précisez l'année.");
    expect(await etat("ch1")).toBe("a_revoir");
    await expect(deposerFichier(await word(un), "ch1", cocher())).rejects.toThrow(DepotError);
    const corrige: [string, string] = [CADRE[0], `Selon Mbaye (2019), ${CADRE[1]}`];
    const terrain: [string, string] = [TERRAIN[0], `${TERRAIN[1]} Corrigé deux fois.`];
    const complet2 = await word(INTRO, corrige, terrain, CONCLUSION);
    const final = await deposerFichier(complet2, null, cocher("Année ajoutée."));
    // L'encadreur n'a pas encore vérifié : l'étudiant n'est pas bloqué.
    expect(await situation()).toMatchObject({ termine: true, commentaires: 0, reponses: 1 });
    await cloreCommentaire(c.id);
    expect(await situation()).toMatchObject({ termine: true, reponses: 0 });
    const [fil] = (await suivi()).commentaires;
    expect(fil).toMatchObject({ statut: "clos", passage: "Les notions sont définies." });
    expect(fil.echanges.map((e) => [e.type, e.texte, e.version])).toEqual([
      ["reponse", null, null],
      ["reouverture", "Précisez l'année.", null],
      ["reponse", "Année ajoutée.", final.numero],
      ["cloture", null, null],
    ]);

    // Un désaccord s'explique sans déposer de nouvelle version.
    const e = await commenter(final, "ch2", "Les mesures sont décrites.", "Trop vague.");
    expect(await situation()).toMatchObject({ termine: false });
    await repondreCommentaire(e.id, "Le détail est en annexe.");
    expect(await situation()).toMatchObject({ termine: true, reponses: 1 });

    // Sans correction : le commentaire peut aussi être supprimé par l'encadreur.
    const [dernier] = await depots();
    const d = await commenter(dernier, "STR-CONCLUSION", "Le bilan est dressé.", "À étoffer.");
    await modifierCommentaire(d.id, " À développer. ");
    expect((await suivi()).commentaires.at(-1)).toMatchObject({ texte: "À développer." });
    expect(await situation()).toMatchObject({ termine: false });
    await supprimerCommentaire(d.id);
    expect(await situation()).toMatchObject({ termine: true });
  });

  it("11. il repart du document de départ : les consignes oubliées sont signalées", async () => {
    const pageGarde = {
      ...GARDE_VIDE,
      etablissement: "Université Cheikh Anta Diop de Dakar",
      formateur: "Awa Diop",
      annee: "2026-2027",
    };
    await enregistrerPageGarde(etudiant.id, pageGarde);
    // Ce que l'encadreur fixe pour la classe remplace le choix de l'étudiant, sans l'effacer.
    const reglage = {
      ...DECOR_VIDE,
      modele: "filets" as const,
      etablissement: "Université Gaston Berger",
      departement: "",
      enTete: true,
      drapeau: true,
    };
    await enregistrerPageGardeClasse(classe.id, reglage);
    await enregistrerPageGardeClasse(classe.id, { ...reglage, cadre: "simple" });
    const commune = await chargerPageGarde(classe.id);
    expect(commune).toMatchObject({ cadre: "simple" });
    expect(pageGardeEffective(pageGarde, commune)).toMatchObject({
      modele: "filets",
      etablissement: "Université Gaston Berger",
      formateur: "Awa Diop",
      annee: "2026-2027",
    });
    expect(pageGardeEffective(pageGarde, null)).toBe(pageGarde);
    // Laisser les étudiants choisir n'efface pas ses réglages : il peut changer d'avis.
    await laisserChoisir(classe.id);
    expect(await chargerPageGarde(classe.id)).toBeNull();
    const garde = (await chargerReglages([classe.id]))[0];
    expect(garde).toMatchObject({ active: false, cadre: "simple" });
    expect(reprendreReglage(garde)).toEqual({ ...reglage, cadre: "simple" });
    await enregistrerPageGardeClasse(classe.id, reprendreReglage(garde));
    expect(await chargerPageGarde(classe.id)).toMatchObject({ active: true, cadre: "simple" });
    const { profil: adapte, memoire } = await suivi();
    expect(memoire).toMatchObject({ theme: "Le bail", pageGarde });
    const creer = (livrableId: string | null) =>
      creerDocx({
        profil: adapte!,
        plan: contenuDocument(adapte!, livrableId),
        garde: pageGarde,
        identite: { auteur: "Modou Fall", theme: "Le bail", niveau: "master", filiere: "Droit" },
      });

    // Un chapitre seul, déposé sans rien y écrire.
    const vide = new File([await (await creer("ch2")).arrayBuffer()], "chapitre-2.docx");
    await deposerFichier(vide, "ch2");
    expect(await etat("ch2")).toBe("a_revoir");
    const dernier = (await suivi()).depots[0];
    const analyse = (await suivi()).analyses.find((a) => a.id === dernier.analyseId)!;
    expect(analyse.resultats.some((x) => x.erreur?.includes("consigne"))).toBe(true);
    expect(await situation()).toMatchObject({ termine: false });

    // Tout le mémoire, écrit dans le document de départ.
    const textes = [INTRO, CADRE, TERRAIN, CONCLUSION].map(([, texte]) => texte);
    await deposerFichier(await remplir(await creer(null), textes), null);
    for (const id of ["STR-INTRO", "ch1", "ch2", "STR-CONCLUSION"])
      expect(await etat(id), id).toBe("conforme");
    expect(await situation()).toMatchObject({ termine: true });
  });

  it("12. l'activité raconte tous les dépôts, même ceux dont le texte n'est plus conservé", async () => {
    const { depots, analyses, commentaires, memoire, profil: adapte } = await suivi();
    const faits = activite(depots, memoire!.anciensDepots)!;
    expect(memoire!.anciensDepots!.length).toBeGreaterThan(0);
    expect(faits.etapes.map((e) => e.depot.numero)).toEqual(
      Array.from({ length: depots[0].numero }, (_, i) => i + 1)
    );
    const livrableIds = adapte!.livrables.map((l) => l.id);
    const versions = await Promise.all(
      depots.map(async (depot) => ({
        depot,
        texte: (await apiGet<ContenuDepot>("contenus-depots", depot.id)).texte,
        analyse: analyses.find((a) => a.id === depot.analyseId) ?? null,
        livrableIds,
      }))
    );
    const dernier = evolutions(versions, memoire!.anciensDepots).get(depots[0].id)!;
    const terrain = dernier.livrables.find((l) => l.livrableId === "ch2")!;
    // Comparé au dépôt précédent, qui ne contenait que des consignes.
    expect(terrain.comparaison).toMatchObject({ numero: depots[0].numero - 1 });
    expect(terrain.comparaison!.changements.motsAjoutes).toBeGreaterThan(50);
    expect(pointsAnalyse(analyses, depots).get("ch2")).toEqual({ signales: 1, corriges: 1 });
    expect(delaiMoyenReponse(commentaires)).not.toBeNull();
  });

  it("13. l'encadreur retrouve le travail, et la suppression de la classe ne laisse rien", async () => {
    const { theme, termine } = await situation();
    expect([theme, termine]).toEqual(["Le bail", true]);
    expect(await apiGet<Etudiant>("users", etudiant.id)).toMatchObject({ nom: "Fall" });
    await supprimerClasse(classe);
    for (const c of [
      "classes",
      "pages-de-garde",
      "memoires",
      "emails",
      "depots",
      "contenus-depots",
      "analyses",
      "commentaires",
    ])
      expect(base[c], c).toEqual([]);
    expect(base["etats-livrables"]).toEqual([]);
    expect(base.users.map((u) => u.id)).toEqual([encadreur.id]);
    expect(await profilVerrouille(profil.id)).toBe(false);
  });
});
