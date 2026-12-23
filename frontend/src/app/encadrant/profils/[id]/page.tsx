"use client";

import * as React from "react";
import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, FileText, Lock, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { BadgesRegle } from "@/components/regles/fiche-regle";
import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useEncadrant } from "@/context/auth-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { apiDelete, apiFind, apiGet, apiPatch, apiPost } from "@/lib/api";
import { profilVerrouille } from "@/lib/depots";
import { grouperParCategorie } from "@/lib/pages/bibliotheque";
import { chargerPages } from "@/lib/pages/service";
import { ORDRE_REGLES, REGLES_PRINCIPALES, optionsParRegle } from "@/lib/regles/bibliotheque";
import { consigneRegle, critereRegle, parametresEffectifs } from "@/lib/regles/consignes";
import { construireLivrables, validerProfil } from "@/lib/regles/profil";
import { cn } from "@/lib/utils";
import {
  LIBELLES_REGLE,
  LIBELLES_NIVEAU,
  type Classe,
  type LivrableProfil,
  type Niveau,
  type OptionSelectionnee,
  type PageStandard,
  type ProfilPedagogique,
  type RegleId,
  type RegleProfil,
} from "@/types";

const NIVEAUX: Niveau[] = ["licence", "master", "doctorat"];

interface Brouillon {
  nom: string;
  niveau: Niveau;
  filiere: string;
  regles: RegleProfil[];
  livrables: LivrableProfil[];
}

const VIDE: Brouillon = { nom: "", niveau: "master", filiere: "", regles: [], livrables: [] };

function Editeur({ id }: { id: string }) {
  const creation = id === "nouveau";
  const encadrant = useEncadrant();
  const router = useRouter();
  const invalider = useInvalidation();
  const { data, isLoading, error } = useApiResource(["profil", id], async () => {
    const pages: PageStandard[] = await chargerPages(encadrant.id);
    if (creation) return { profil: null, verrouille: false, classes: [] as Classe[], pages };
    const profil = await apiGet<ProfilPedagogique>("profils", id);
    if (profil.encadrantId !== encadrant.id) throw new Error("Ce profil ne vous appartient pas.");
    const [verrouille, classes] = await Promise.all([
      profilVerrouille(id),
      apiFind<Classe>("classes", { profilId: id }),
    ]);
    return { profil, verrouille, classes, pages };
  });
  const [brouillon, setBrouillon] = React.useState<Brouillon | null>(null);
  const [ouvertes, setOuvertes] = React.useState<Set<string>>(new Set());
  const [erreurs, setErreurs] = React.useState<string[]>([]);
  const [enregistrement, setEnregistrement] = React.useState(false);

  // Initialisation du brouillon au premier chargement des données (et non à chaque rendu).
  if (data && brouillon === null) {
    const p = data.profil;
    setBrouillon(
      p
        ? {
            nom: p.nom,
            niveau: p.niveau,
            filiere: p.filiere,
            regles: p.regles,
            livrables: p.livrables,
          }
        : { ...VIDE, livrables: construireLivrables(data.pages) }
    );
  }

  if (isLoading || !brouillon)
    return error ? <p className="text-sm text-destructive">{error}</p> : <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Profil introuvable."}</p>;

  const verrouille = data.verrouille;
  const pages = data.pages;
  const idsPages = new Set(pages.map((p) => p.id));
  const pagesChoisies = new Set(brouillon.livrables.map((l) => l.pageId));
  // Livrables dont la page a été supprimée depuis : ils restent dans le profil tant qu'on ne
  // les retire pas.
  const orphelins = brouillon.livrables.filter((l) => !idsPages.has(l.pageId));
  const regles = new Map(brouillon.regles.map((r) => [r.regleId, r]));
  const groupes = optionsParRegle();

  const majLivrables = (choisies: Set<string>, existants = brouillon.livrables) => {
    const nouveaux = [
      ...construireLivrables(
        pages.filter((p) => choisies.has(p.id)),
        existants
      ),
      ...existants.filter((l) => !idsPages.has(l.pageId) && choisies.has(l.pageId)),
    ].map((l, ordre) => ({ ...l, ordre }));
    setBrouillon((b) => b && { ...b, livrables: nouveaux });
  };

  const basculerPage = (pageId: string, coche: boolean) => {
    const choisies = new Set(pagesChoisies);
    if (coche) choisies.add(pageId);
    else choisies.delete(pageId);
    majLivrables(choisies);
  };

  const majRegles = (nouvelles: RegleProfil[]) =>
    setBrouillon(
      (b) =>
        b && {
          ...b,
          regles: ORDRE_REGLES.flatMap((id) => nouvelles.filter((r) => r.regleId === id)),
        }
    );

  const basculerRegle = (regleId: RegleId, active: boolean) =>
    majRegles(
      active
        ? [
            ...brouillon.regles,
            { regleId, options: groupes[regleId].map((o) => ({ optionId: o.id })) },
          ]
        : brouillon.regles.filter((r) => r.regleId !== regleId)
    );

  const majOptions = (regleId: RegleId, options: OptionSelectionnee[]) =>
    majRegles(brouillon.regles.map((r) => (r.regleId === regleId ? { ...r, options } : r)));

  const basculerOption = (regleId: RegleId, optionId: string, coche: boolean) => {
    const actuelles = regles.get(regleId)?.options ?? [];
    const ordre = groupes[regleId].map((o) => o.id);
    majOptions(
      regleId,
      coche
        ? [...actuelles, { optionId }].sort(
            (a, b) => ordre.indexOf(a.optionId) - ordre.indexOf(b.optionId)
          )
        : actuelles.filter((o) => o.optionId !== optionId)
    );
  };

  const majParametre = (regleId: RegleId, optionId: string, cle: string, valeur: string) =>
    majOptions(
      regleId,
      (regles.get(regleId)?.options ?? []).map((o) =>
        o.optionId === optionId ? { ...o, parametres: { ...o.parametres, [cle]: valeur } } : o
      )
    );

  async function enregistrer() {
    const b = brouillon!;
    const problemes = validerProfil(b);
    setErreurs(problemes);
    if (problemes.length > 0) return;
    setEnregistrement(true);
    try {
      // Revérification au moment de l'enregistrement : un dépôt a pu arriver entre-temps.
      if (!creation && (await profilVerrouille(id))) {
        toast.error("Des dépôts ont commencé : ce profil ne peut plus être modifié.");
        return;
      }
      const corps = {
        nom: b.nom.trim(),
        niveau: b.niveau,
        filiere: b.filiere.trim(),
        regles: b.regles,
        livrables: b.livrables,
        updatedAt: new Date().toISOString(),
      };
      if (creation) {
        const cree = await apiPost<ProfilPedagogique>("profils", {
          ...corps,
          encadrantId: encadrant.id,
        });
        toast.success("Profil créé.");
        await invalider();
        router.replace(`/encadrant/profils/${cree.id}`);
      } else {
        await apiPatch<ProfilPedagogique>("profils", id, corps);
        toast.success("Profil enregistré.");
        await invalider();
      }
    } finally {
      setEnregistrement(false);
    }
  }

  async function supprimer() {
    if (!window.confirm("Supprimer définitivement ce profil ?")) return;
    await apiDelete("profils", id);
    toast.success("Profil supprimé.");
    await invalider();
    router.replace("/encadrant/profils");
  }

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
          <Link href="/encadrant/profils">
            <ArrowLeft className="size-4" />
            Profils pédagogiques
          </Link>
        </Button>
        <PageHeader
          title={creation ? "Nouveau profil pédagogique" : brouillon.nom || "Profil pédagogique"}
          description="Choisissez les pages attendues (les livrables suivis dans le Kanban) et les règles appliquées à leur contenu."
          actions={
            !verrouille && (
              <>
                {!creation && data.classes.length === 0 && (
                  <Button variant="outline" onClick={supprimer}>
                    <Trash2 className="size-4" />
                    Supprimer
                  </Button>
                )}
                <Button onClick={enregistrer} disabled={enregistrement}>
                  <Save className="size-4" />
                  Enregistrer
                </Button>
              </>
            )
          }
        />
      </div>

      {verrouille && (
        <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Des étudiants ont déjà déposé avec ce profil : il ne peut plus être modifié (règle
            métier du MVP).
          </p>
        </div>
      )}
      {erreurs.length > 0 && (
        <ul
          role="alert"
          className="list-inside list-disc rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {erreurs.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identification</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="nom">Nom du profil</Label>
            <Input
              id="nom"
              value={brouillon.nom}
              disabled={verrouille}
              placeholder="Master Informatique 2026"
              onChange={(e) => setBrouillon({ ...brouillon, nom: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="niveau">Niveau</Label>
            <Select
              value={brouillon.niveau}
              disabled={verrouille}
              onValueChange={(v) => setBrouillon({ ...brouillon, niveau: v as Niveau })}
            >
              <SelectTrigger id="niveau" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NIVEAUX.map((n) => (
                  <SelectItem key={n} value={n}>
                    {LIBELLES_NIVEAU[n]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="filiere">Filière</Label>
            <Input
              id="filiere"
              value={brouillon.filiere}
              disabled={verrouille}
              placeholder="Informatique"
              onChange={(e) => setBrouillon({ ...brouillon, filiere: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Pages standard (livrables)</CardTitle>
            <CardDescription>
              Chaque page cochée devient un livrable suivi dans le Kanban. Un livrable obligatoire
              compte dans l&apos;avancement de l&apos;étudiant ; un livrable facultatif est suivi
              mais n&apos;est pas exigé. {brouillon.livrables.length} page
              {brouillon.livrables.length > 1 ? "s" : ""} sélectionnée
              {brouillon.livrables.length > 1 ? "s" : ""}.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/encadrant/pages">
              <FileText className="size-4" />
              Gérer les pages standard
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {pages.length === 0 && orphelins.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune page standard : créez-en ou restaurez les pages par défaut.
            </p>
          )}
          {grouperParCategorie([
            ...pages,
            ...orphelins.map((l) => ({
              id: l.pageId,
              titre: l.nom,
              categorie: l.categorie || "Pages supprimées",
              ordre: 10_000 + l.ordre,
            })),
          ]).map(([categorie, liste]) => (
            <fieldset key={categorie}>
              <legend className="mb-1 text-sm font-medium text-muted-foreground">
                {categorie}
              </legend>
              <ul className="divide-y">
                {liste.map((page) => {
                  const livrable = brouillon.livrables.find((l) => l.pageId === page.id);
                  return (
                    <li
                      key={page.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2"
                    >
                      <span className="flex items-center gap-3">
                        <Checkbox
                          id={`page-${page.id}`}
                          checked={Boolean(livrable)}
                          disabled={verrouille}
                          onCheckedChange={(v) => basculerPage(page.id, v === true)}
                        />
                        <Label htmlFor={`page-${page.id}`} className="cursor-pointer">
                          {page.titre}
                          {!idsPages.has(page.id) && (
                            <span className="ml-1 text-xs text-muted-foreground">
                              (page supprimée)
                            </span>
                          )}
                        </Label>
                      </span>
                      {livrable && (
                        <span className="flex items-center gap-2">
                          <Badge variant={livrable.obligatoire ? "default" : "outline"}>
                            {livrable.obligatoire ? "Obligatoire" : "Facultatif"}
                          </Badge>
                          <Switch
                            checked={livrable.obligatoire}
                            disabled={verrouille}
                            aria-label={`${livrable.nom} obligatoire`}
                            onCheckedChange={(v) =>
                              setBrouillon({
                                ...brouillon,
                                livrables: brouillon.livrables.map((x) =>
                                  x.id === livrable.id ? { ...x, obligatoire: v } : x
                                ),
                              })
                            }
                          />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}
        </CardContent>
      </Card>

      <div>
        <h2 className="text-lg font-semibold">Règles appliquées</h2>
        <p className="text-sm text-muted-foreground">
          Les règles portent sur le contenu des pages. Activez celles que vous appliquez, puis
          choisissez leurs options et leurs valeurs : chaque option devient une consigne détaillée
          pour l&apos;étudiant.
        </p>
      </div>

      {REGLES_PRINCIPALES.map(({ id: regleId, description }) => {
        const choisie = regles.get(regleId);
        const options = groupes[regleId];
        const selection = new Map((choisie?.options ?? []).map((o) => [o.optionId, o]));
        return (
          <Card key={regleId}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <CardTitle className="text-base">
                  <Label htmlFor={`regle-${regleId}`} className="cursor-pointer text-base">
                    {LIBELLES_REGLE[regleId]}
                  </Label>
                </CardTitle>
                <CardDescription>
                  {description}
                  {choisie &&
                    ` — ${selection.size} / ${options.length} option${selection.size > 1 ? "s" : ""}`}
                </CardDescription>
              </div>
              <Switch
                id={`regle-${regleId}`}
                checked={Boolean(choisie)}
                disabled={verrouille}
                onCheckedChange={(v) => basculerRegle(regleId, v)}
              />
            </CardHeader>
            {choisie && (
              <CardContent>
                <ul className="divide-y">
                  {options.map((option) => {
                    const choix = selection.get(option.id);
                    const ouverte = ouvertes.has(option.id);
                    return (
                      <li key={option.id} className="py-3">
                        <div className="flex items-start gap-3">
                          <Checkbox
                            id={`option-${option.id}`}
                            checked={Boolean(choix)}
                            disabled={verrouille}
                            onCheckedChange={(v) => basculerOption(regleId, option.id, v === true)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Label
                                htmlFor={`option-${option.id}`}
                                className="cursor-pointer font-medium"
                              >
                                {option.libelle}
                              </Label>
                              <BadgesRegle regle={option} />
                            </div>
                            {choix && option.parametres && (
                              <div className="mt-2 flex flex-wrap gap-3">
                                {option.parametres.map((p) => {
                                  const idChamp = `param-${option.id}-${p.cle}`;
                                  return (
                                    <div key={p.cle} className="space-y-1">
                                      <Label
                                        htmlFor={idChamp}
                                        className="text-xs text-muted-foreground"
                                      >
                                        {p.libelle}
                                      </Label>
                                      <Select
                                        value={
                                          parametresEffectifs(
                                            option,
                                            choix.parametres,
                                            brouillon.niveau
                                          )[p.cle]
                                        }
                                        disabled={verrouille}
                                        onValueChange={(v) =>
                                          majParametre(regleId, option.id, p.cle, v)
                                        }
                                      >
                                        <SelectTrigger id={idChamp} size="sm" className="min-w-32">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {p.choix.map((c) => (
                                            <SelectItem key={c.valeur} value={c.valeur}>
                                              {c.libelle}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {choix && (
                              <p className="mt-2 text-sm">
                                <span className="font-medium">Consigne : </span>
                                {consigneRegle(option, choix.parametres, brouillon.niveau)}
                              </p>
                            )}
                            <button
                              type="button"
                              className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                              aria-expanded={ouverte}
                              onClick={() =>
                                setOuvertes((o) => {
                                  const n = new Set(o);
                                  if (n.has(option.id)) n.delete(option.id);
                                  else n.add(option.id);
                                  return n;
                                })
                              }
                            >
                              <ChevronDown
                                className={cn(
                                  "size-3 transition-transform",
                                  ouverte && "rotate-180"
                                )}
                              />
                              {ouverte ? "Masquer le détail" : "Voir le détail"}
                            </button>
                            {ouverte && (
                              <div className="mt-2 space-y-1 text-sm">
                                <p>{option.description}</p>
                                <p className="text-muted-foreground">
                                  <span className="font-medium">Contrôle : </span>
                                  {critereRegle(option, choix?.parametres, brouillon.niveau)}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export default function ProfilPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Editeur key={id} id={id} />;
}
