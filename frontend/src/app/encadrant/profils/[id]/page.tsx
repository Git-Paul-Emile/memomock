"use client";

import * as React from "react";
import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, Lock, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { RouteGuard } from "@/components/layout/route-guard";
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
import { ORDRE_CATEGORIES, REGLES, reglesParCategorie } from "@/lib/regles/bibliotheque";
import { construireLivrables, validerProfil } from "@/lib/regles/profil";
import { cn } from "@/lib/utils";
import {
  LIBELLES_CATEGORIE,
  LIBELLES_NIVEAU,
  type Classe,
  type LivrableProfil,
  type Niveau,
  type ProfilPedagogique,
  type RegleSelectionnee,
} from "@/types";

const NIVEAUX: Niveau[] = ["licence", "master", "doctorat"];

interface Brouillon {
  nom: string;
  niveau: Niveau;
  filiere: string;
  regles: RegleSelectionnee[];
  livrables: LivrableProfil[];
}

const VIDE: Brouillon = { nom: "", niveau: "master", filiere: "", regles: [], livrables: [] };

function Editeur({ id }: { id: string }) {
  const creation = id === "nouveau";
  const encadrant = useEncadrant();
  const router = useRouter();
  const invalider = useInvalidation();
  const { data, isLoading, error } = useApiResource(["profil", id], async () => {
    if (creation) return { profil: null, verrouille: false, classes: [] as Classe[] };
    const profil = await apiGet<ProfilPedagogique>("profils", id);
    if (profil.encadrantId !== encadrant.id) throw new Error("Ce profil ne vous appartient pas.");
    const [verrouille, classes] = await Promise.all([
      profilVerrouille(id),
      apiFind<Classe>("classes", { profilId: id }),
    ]);
    return { profil, verrouille, classes };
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
        : VIDE
    );
  }

  if (isLoading || !brouillon)
    return error ? <p className="text-sm text-destructive">{error}</p> : <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Profil introuvable."}</p>;

  const verrouille = data.verrouille;
  const selection = new Map(brouillon.regles.map((r) => [r.regleId, r]));
  const groupes = reglesParCategorie();

  const majRegles = (regles: RegleSelectionnee[]) =>
    setBrouillon((b) => b && { ...b, regles, livrables: construireLivrables(regles, b.livrables) });

  const basculer = (regleId: string, coche: boolean) => {
    const regle = REGLES.find((r) => r.id === regleId)!;
    majRegles(
      coche
        ? [...brouillon.regles, { regleId, option: regle.options ? regle.options[0] : null }]
        : brouillon.regles.filter((r) => r.regleId !== regleId)
    );
  };

  const basculerCategorie = (ids: string[], coche: boolean) => {
    const autres = brouillon.regles.filter((r) => !ids.includes(r.regleId));
    majRegles(
      coche
        ? [
            ...autres,
            ...ids.map((regleId) => {
              const regle = REGLES.find((r) => r.id === regleId)!;
              return (
                selection.get(regleId) ?? {
                  regleId,
                  option: regle.options ? regle.options[0] : null,
                }
              );
            }),
          ]
        : autres
    );
  };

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
        livrables: construireLivrables(b.regles, b.livrables),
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

  const nbParCategorie = (ids: string[]) => ids.filter((i) => selection.has(i)).length;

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
          description="Choisissez les règles applicables. Les règles de structure deviennent les livrables suivis dans le Kanban."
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          Règles sélectionnées : {brouillon.regles.length} / {REGLES.length}
        </h2>
        {!verrouille && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                basculerCategorie(
                  REGLES.map((r) => r.id),
                  true
                )
              }
            >
              Tout sélectionner
            </Button>
            <Button variant="outline" size="sm" onClick={() => majRegles([])}>
              Tout désélectionner
            </Button>
          </div>
        )}
      </div>

      {ORDRE_CATEGORIES.map((categorie) => {
        const regles = groupes[categorie];
        const ids = regles.map((r) => r.id);
        const nb = nbParCategorie(ids);
        return (
          <Card key={categorie}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">{LIBELLES_CATEGORIE[categorie]}</CardTitle>
                <CardDescription>
                  {nb} / {regles.length} sélectionnée{nb > 1 ? "s" : ""}
                  {categorie === "structure" && " — chaque règle cochée devient un livrable"}
                </CardDescription>
              </div>
              {!verrouille && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => basculerCategorie(ids, nb < ids.length)}
                >
                  {nb < ids.length ? "Tout cocher" : "Tout décocher"}
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {regles.map((regle) => {
                  const choisie = selection.get(regle.id);
                  const ouverte = ouvertes.has(regle.id);
                  return (
                    <li key={regle.id} className="py-3">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id={`regle-${regle.id}`}
                          checked={Boolean(choisie)}
                          disabled={verrouille}
                          onCheckedChange={(v) => basculer(regle.id, v === true)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Label
                              htmlFor={`regle-${regle.id}`}
                              className="cursor-pointer font-medium"
                            >
                              {regle.libelle}
                            </Label>
                            <BadgesRegle regle={regle} />
                          </div>
                          <button
                            type="button"
                            className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                            aria-expanded={ouverte}
                            onClick={() =>
                              setOuvertes((o) => {
                                const n = new Set(o);
                                if (n.has(regle.id)) n.delete(regle.id);
                                else n.add(regle.id);
                                return n;
                              })
                            }
                          >
                            <ChevronDown
                              className={cn("size-3 transition-transform", ouverte && "rotate-180")}
                            />
                            {ouverte ? "Masquer la description" : "Voir la description"}
                          </button>
                          {ouverte && (
                            <div className="mt-2 space-y-1 text-sm">
                              <p>{regle.description}</p>
                              <p className="text-muted-foreground">
                                <span className="font-medium">Contrôle : </span>
                                {regle.critere}
                              </p>
                            </div>
                          )}
                          {choisie && regle.options && (
                            <div className="mt-2 flex items-center gap-2">
                              <Label htmlFor={`option-${regle.id}`} className="text-sm">
                                Norme retenue
                              </Label>
                              <Select
                                value={choisie.option ?? ""}
                                disabled={verrouille}
                                onValueChange={(v) =>
                                  majRegles(
                                    brouillon.regles.map((r) =>
                                      r.regleId === regle.id ? { ...r, option: v } : r
                                    )
                                  )
                                }
                              >
                                <SelectTrigger id={`option-${regle.id}`} className="w-40" size="sm">
                                  <SelectValue placeholder="Choisir" />
                                </SelectTrigger>
                                <SelectContent>
                                  {regle.options.map((o) => (
                                    <SelectItem key={o} value={o}>
                                      {o}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Livrables attendus</CardTitle>
          <CardDescription>
            Générés à partir des règles de structure. Un livrable obligatoire compte dans
            l&apos;avancement de l&apos;étudiant ; un livrable facultatif est suivi mais n&apos;est
            pas exigé.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {brouillon.livrables.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Cochez des règles de structure pour définir les livrables.
            </p>
          ) : (
            <ul className="divide-y">
              {[...brouillon.livrables]
                .sort((a, b) => a.ordre - b.ordre)
                .map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-sm">{l.nom}</span>
                    <span className="flex items-center gap-2">
                      <Badge variant={l.obligatoire ? "default" : "outline"}>
                        {l.obligatoire ? "Obligatoire" : "Facultatif"}
                      </Badge>
                      <Switch
                        checked={l.obligatoire}
                        disabled={verrouille}
                        aria-label={`${l.nom} obligatoire`}
                        onCheckedChange={(v) =>
                          setBrouillon({
                            ...brouillon,
                            livrables: brouillon.livrables.map((x) =>
                              x.id === l.id ? { ...x, obligatoire: v } : x
                            ),
                          })
                        }
                      />
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ProfilPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RouteGuard allow={["encadrant"]} principalSeulement>
      <Editeur key={id} id={id} />
    </RouteGuard>
  );
}
