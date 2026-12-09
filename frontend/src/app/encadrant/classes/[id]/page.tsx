"use client";

import * as React from "react";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Shuffle, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { RouteGuard } from "@/components/layout/route-guard";
import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant, useInvalidation, type EspaceEncadrant } from "@/hooks/use-donnees";
import { apiDelete, apiPatch, apiPost } from "@/lib/api";
import { proposerTailles, repartirAleatoirement, verifierTailles } from "@/lib/groupes";
import { LIBELLES_NIVEAU, type Affectation, type Classe, type Groupe } from "@/types";

const CLASSE_ENTIERE = "classe";

function OngletProfil({
  classe,
  espace,
  onChange,
}: {
  classe: Classe;
  espace: EspaceEncadrant;
  onChange: () => Promise<unknown>;
}) {
  const encadrant = useEncadrant();
  const verrouille = espace.depots.some((d) => d.classeId === classe.id);
  const profils = espace.profils.filter((p) => p.encadrantId === encadrant.id);
  const [choix, setChoix] = React.useState(classe.profilId ?? "");

  async function enregistrer() {
    await apiPatch<Classe>("classes", classe.id, { profilId: choix || null });
    toast.success("Profil associé à la classe.");
    await onChange();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profil pédagogique</CardTitle>
        <CardDescription>
          Une classe est associée à un seul profil : ses règles s&apos;appliquent à tous les
          étudiants de la classe.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {verrouille && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="size-4" aria-hidden="true" /> Des dépôts ont commencé : le profil de la
            classe ne peut plus changer.
          </p>
        )}
        {profils.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun profil disponible.{" "}
            <Link href="/encadrant/profils/nouveau" className="underline">
              Créer un profil
            </Link>
          </p>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="space-y-2 sm:w-96">
              <Label htmlFor="profil-classe">Profil</Label>
              <Select value={choix} onValueChange={setChoix} disabled={verrouille}>
                <SelectTrigger id="profil-classe" className="w-full">
                  <SelectValue placeholder="Choisir un profil" />
                </SelectTrigger>
                <SelectContent>
                  {profils.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nom} ({LIBELLES_NIVEAU[p.niveau]} · {p.filiere})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={enregistrer}
              disabled={verrouille || !choix || choix === classe.profilId}
            >
              Associer
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OngletGroupes({
  classe,
  espace,
  onChange,
}: {
  classe: Classe;
  espace: EspaceEncadrant;
  onChange: () => Promise<unknown>;
}) {
  const etudiants = espace.etudiants.filter((e) => e.classeId === classe.id);
  const groupes = espace.groupes
    .filter((g) => g.classeId === classe.id)
    .sort((a, b) => a.ordre - b.ordre);
  const [nbGroupes, setNbGroupes] = React.useState(2);
  const [tailles, setTailles] = React.useState<number[]>(() =>
    proposerTailles(etudiants.length, 2)
  );
  const [travail, setTravail] = React.useState(false);
  const erreur = verifierTailles(tailles, etudiants.length);

  function changerNombre(valeur: number) {
    const n = Math.max(1, Math.min(valeur || 1, Math.max(1, etudiants.length)));
    setNbGroupes(n);
    setTailles(proposerTailles(etudiants.length, n));
  }

  async function supprimerGroupes() {
    const affectationsGroupes = espace.affectations.filter(
      (a) => a.groupeId && groupes.some((g) => g.id === a.groupeId)
    );
    for (const a of affectationsGroupes) await apiDelete("affectations", a.id);
    for (const e of etudiants.filter((x) => x.groupeId))
      await apiPatch("users", e.id, { groupeId: null });
    for (const g of groupes) await apiDelete("groupes", g.id);
  }

  async function repartir() {
    if (erreur) return;
    if (
      groupes.length > 0 &&
      !window.confirm(
        "Les groupes actuels et les affectations d'encadreurs à ces groupes seront remplacés. Continuer ?"
      )
    ) {
      return;
    }
    setTravail(true);
    try {
      await supprimerGroupes();
      const repartition = repartirAleatoirement(etudiants, tailles);
      for (const [i, membres] of repartition.entries()) {
        const groupe = await apiPost<Groupe>("groupes", {
          classeId: classe.id,
          nom: `Groupe ${i + 1}`,
          ordre: i,
        });
        for (const e of membres) await apiPatch("users", e.id, { groupeId: groupe.id });
      }
      toast.success(`${repartition.length} groupes créés, étudiants répartis aléatoirement.`);
      await onChange();
    } finally {
      setTravail(false);
    }
  }

  async function retirerGroupes() {
    if (
      !window.confirm(
        "Supprimer tous les groupes de la classe (les étudiants restent dans la classe) ?"
      )
    )
      return;
    setTravail(true);
    try {
      await supprimerGroupes();
      toast.success("Groupes supprimés.");
      await onChange();
    } finally {
      setTravail(false);
    }
  }

  return (
    <div className="space-y-4">
      {groupes.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="text-base">Groupes actuels</CardTitle>
              <CardDescription>{groupes.length} groupes</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={retirerGroupes} disabled={travail}>
              <Trash2 className="size-4" />
              Supprimer les groupes
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groupes.map((g) => {
              const membres = etudiants.filter((e) => e.groupeId === g.id);
              return (
                <div key={g.id} className="rounded-md border p-3">
                  <p className="font-medium">
                    {g.nom}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      ({membres.length})
                    </span>
                  </p>
                  <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                    {membres.map((m) => (
                      <li key={m.id}>
                        {m.prenom} {m.nom}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {groupes.length > 0 ? "Refaire la répartition" : "Diviser la classe en groupes"}
          </CardTitle>
          <CardDescription>
            Facultatif. La taille des groupes est calculée automatiquement à partir du nombre
            d&apos;étudiants ({etudiants.length}) ; vous pouvez l&apos;ajuster avant la répartition
            aléatoire.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {etudiants.length < 2 ? (
            <p className="text-sm text-muted-foreground">
              Il faut au moins deux étudiants pour créer des groupes.
            </p>
          ) : (
            <>
              <div className="space-y-2 sm:w-48">
                <Label htmlFor="nb-groupes">Nombre de groupes</Label>
                <Input
                  id="nb-groupes"
                  type="number"
                  min={1}
                  max={etudiants.length}
                  value={nbGroupes}
                  onChange={(e) => changerNombre(Number(e.target.value))}
                />
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Étudiants par groupe</legend>
                <div className="flex flex-wrap gap-3">
                  {tailles.map((t, i) => (
                    <div key={i} className="w-28 space-y-1">
                      <Label htmlFor={`taille-${i}`} className="text-xs text-muted-foreground">
                        Groupe {i + 1}
                      </Label>
                      <Input
                        id={`taille-${i}`}
                        type="number"
                        min={1}
                        value={t}
                        onChange={(e) =>
                          setTailles(tailles.map((x, j) => (j === i ? Number(e.target.value) : x)))
                        }
                      />
                    </div>
                  ))}
                </div>
              </fieldset>
              {erreur && (
                <p role="alert" className="text-sm text-destructive">
                  {erreur}
                </p>
              )}
              <Button onClick={repartir} disabled={Boolean(erreur) || travail}>
                <Shuffle className="size-4" />
                Répartir aléatoirement
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function OngletEncadreurs({
  classe,
  espace,
  onChange,
}: {
  classe: Classe;
  espace: EspaceEncadrant;
  onChange: () => Promise<unknown>;
}) {
  const groupes = espace.groupes
    .filter((g) => g.classeId === classe.id)
    .sort((a, b) => a.ordre - b.ordre);
  const affectations = espace.affectations.filter((a) => a.classeId === classe.id);
  const [encadrantId, setEncadrantId] = React.useState("");
  const [portee, setPortee] = React.useState(CLASSE_ENTIERE);
  const nom = (id: string) => {
    const e = espace.encadrants.find((x) => x.id === id);
    return e ? `${e.prenom} ${e.nom}` : "Encadreur";
  };
  const libellePortee = (a: Affectation) =>
    a.groupeId ? (groupes.find((g) => g.id === a.groupeId)?.nom ?? "Groupe") : "Classe entière";
  const doublon = affectations.some(
    (a) => a.encadrantId === encadrantId && (a.groupeId ?? CLASSE_ENTIERE) === portee
  );

  async function ajouter() {
    await apiPost<Affectation>("affectations", {
      encadrantId,
      classeId: classe.id,
      groupeId: portee === CLASSE_ENTIERE ? null : portee,
    });
    toast.success("Encadreur affecté.");
    setEncadrantId("");
    await onChange();
  }

  async function retirer(id: string) {
    await apiDelete("affectations", id);
    toast.success("Affectation retirée.");
    await onChange();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Encadreurs affectés</CardTitle>
          <CardDescription>
            Facultatif. Un encadreur affecté consulte l&apos;avancement des étudiants de la classe
            entière ou du groupe indiqué. Vous voyez toujours toute la classe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {affectations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun encadreur supplémentaire affecté.</p>
          ) : (
            <ul className="divide-y">
              {affectations.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="font-medium">{nom(a.encadrantId)}</span> — {libellePortee(a)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => retirer(a.id)}
                    aria-label={`Retirer ${nom(a.encadrantId)}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ajouter une affectation</CardTitle>
        </CardHeader>
        <CardContent>
          {espace.encadrants.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Créez d&apos;abord un compte encadreur dans{" "}
              <Link href="/encadrant/encadreurs" className="underline">
                Encadreurs
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="space-y-2 sm:w-64">
                <Label htmlFor="affectation-encadreur">Encadreur</Label>
                <Select value={encadrantId} onValueChange={setEncadrantId}>
                  <SelectTrigger id="affectation-encadreur" className="w-full">
                    <SelectValue placeholder="Choisir" />
                  </SelectTrigger>
                  <SelectContent>
                    {espace.encadrants.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.prenom} {e.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:w-56">
                <Label htmlFor="affectation-portee">Portée</Label>
                <Select value={portee} onValueChange={setPortee}>
                  <SelectTrigger id="affectation-portee" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={CLASSE_ENTIERE}>Classe entière</SelectItem>
                    {groupes.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={ajouter} disabled={!encadrantId || doublon}>
                <UserPlus className="size-4" />
                Affecter
              </Button>
            </div>
          )}
          {doublon && (
            <p className="mt-2 text-sm text-muted-foreground">Cette affectation existe déjà.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function DetailClasse({ id }: { id: string }) {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  const invalider = useInvalidation();
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const classe = data.classes.find((c) => c.id === id && c.encadrantPrincipalId === encadrant.id);
  if (!classe) return <p className="text-sm text-destructive">Classe introuvable.</p>;
  const etudiants = data.etudiants.filter((e) => e.classeId === classe.id);
  const profil = data.profils.find((p) => p.id === classe.profilId);

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
        <Link href="/encadrant/classes">
          <ArrowLeft className="size-4" />
          Classes et groupes
        </Link>
      </Button>
      <PageHeader
        title={classe.nom}
        description={`Identifiant de classe : ${classe.code} · ${etudiants.length} étudiant(s) · ${profil ? `profil « ${profil.nom} »` : "aucun profil associé"}`}
      />
      <Tabs defaultValue={profil ? "etudiants" : "profil"}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="etudiants">Étudiants</TabsTrigger>
          <TabsTrigger value="profil">Profil pédagogique</TabsTrigger>
          <TabsTrigger value="groupes">Groupes</TabsTrigger>
          <TabsTrigger value="encadreurs">Encadreurs</TabsTrigger>
        </TabsList>
        <TabsContent value="etudiants" className="mt-4">
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Étudiant</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Groupe</TableHead>
                  <TableHead>Identifiant personnel</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {etudiants.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Link
                        href={`/encadrant/etudiants/${e.id}`}
                        className="font-medium hover:underline"
                      >
                        {e.prenom} {e.nom}
                      </Link>
                    </TableCell>
                    <TableCell>{e.email}</TableCell>
                    <TableCell>
                      {data.groupes.find((g) => g.id === e.groupeId)?.nom ?? (
                        <Badge variant="outline">Aucun</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm">{e.identifiant}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Pour ajouter des étudiants, réimportez un fichier Excel :{" "}
            <Link href="/encadrant/classes/import" className="underline">
              importer
            </Link>
            .
          </p>
        </TabsContent>
        <TabsContent value="profil" className="mt-4">
          <OngletProfil classe={classe} espace={data} onChange={invalider} />
        </TabsContent>
        <TabsContent value="groupes" className="mt-4">
          <OngletGroupes
            key={etudiants.length}
            classe={classe}
            espace={data}
            onChange={invalider}
          />
        </TabsContent>
        <TabsContent value="encadreurs" className="mt-4">
          <OngletEncadreurs classe={classe} espace={data} onChange={invalider} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function ClassePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RouteGuard allow={["encadrant"]} principalSeulement>
      <DetailClasse id={id} />
    </RouteGuard>
  );
}
