"use client";

import * as React from "react";
import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Lock, Pencil, Shuffle, Trash2 } from "lucide-react";
import { toast } from "sonner";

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
import { CalendrierClasse } from "@/components/classes/calendrier";
import { DialogueClasse } from "@/components/classes/dialogue-classe";
import { DialogueEtudiant } from "@/components/classes/dialogue-etudiant";
import { FormulaireEtudiant } from "@/components/classes/formulaire-etudiant";
import { PageGardeDeLaClasse } from "@/components/classes/page-garde-classe";
import { ConsignesProfil } from "@/components/suivi/consignes-profil";
import { useEncadrant } from "@/context/auth-context";
import { useConfirmation } from "@/context/confirmation-context";
import { useQuitter } from "@/context/modifications-context";
import { useAvertissementFermeture } from "@/hooks/use-avertissement-fermeture";
import { useEspaceEncadrant, useInvalidation, type EspaceEncadrant } from "@/hooks/use-donnees";
import { apiDelete, apiPatch, apiPost } from "@/lib/api";
import { compterPertes, decrireTravaux, supprimerClasse, supprimerEtudiant } from "@/lib/classes";
import { classeADesDepots } from "@/lib/depots";
import { proposerTailles, repartirAleatoirement, verifierTailles } from "@/lib/groupes";
import { LIBELLES_NIVEAU, type Classe, type Etudiant, type Groupe } from "@/types";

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

  const profilChoisi = espace.profils.find((p) => p.id === choix);

  async function enregistrer() {
    // Revérification au moment de l'enregistrement : un dépôt a pu arriver entre-temps.
    if (await classeADesDepots(classe.id)) {
      toast.error("Des dépôts ont commencé : le profil de la classe ne peut plus changer.");
      await onChange();
      return;
    }
    await apiPatch<Classe>("classes", classe.id, { profilId: choix || null });
    toast.success("Profil associé à la classe.");
    await onChange();
  }

  return (
    <div className="space-y-4">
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
              <Lock className="size-4" aria-hidden="true" /> Des dépôts ont commencé : le profil de
              la classe ne peut plus changer.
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
          {profilChoisi && choix !== classe.profilId && (
            <p className="text-sm text-muted-foreground">
              Aperçu ci-dessous. Cliquez sur « Associer » pour l&apos;appliquer à la classe.
            </p>
          )}
        </CardContent>
      </Card>
      {profilChoisi && (
        <>
          <ConsignesProfil key={profilChoisi.id} profil={profilChoisi} lecteur="encadrant" />
          <Link
            href={`/encadrant/profils/${profilChoisi.id}`}
            className="inline-block text-sm underline"
          >
            Ouvrir le profil
          </Link>
        </>
      )}
    </div>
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
  const confirmer = useConfirmation();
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
    for (const e of etudiants.filter((x) => x.groupeId))
      await apiPatch("users", e.id, { groupeId: null });
    for (const g of groupes) await apiDelete("groupes", g.id);
  }

  async function repartir() {
    if (erreur) return;
    if (
      groupes.length > 0 &&
      !(await confirmer({
        titre: "Refaire la répartition ?",
        description: "Les groupes actuels seront remplacés par une nouvelle répartition aléatoire.",
        action: "Remplacer les groupes",
        destructive: true,
      }))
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
    const ok = await confirmer({
      titre: "Supprimer tous les groupes ?",
      description: "Les étudiants restent dans la classe, sans groupe.",
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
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

function DetailClasse({ id }: { id: string }) {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const router = useRouter();
  const [modifie, setModifie] = React.useState<Etudiant | null>(null);
  const quitter = useQuitter();
  const [onglet, setOnglet] = React.useState<string | null>(null);
  // Identifiant de l'étudiant ou de la classe en cours de suppression.
  const [suppression, setSuppression] = React.useState<string | null>(null);
  useAvertissementFermeture(suppression !== null);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const classe = data.classes.find((c) => c.id === id);
  if (!classe) return <p className="text-sm text-destructive">Classe introuvable.</p>;
  const etudiants = data.etudiants.filter((e) => e.classeId === classe.id);
  const profil = data.profils.find((p) => p.id === classe.profilId);
  // Choisi une seule fois : associer un profil ne doit pas faire changer d'onglet.
  if (onglet === null) setOnglet(etudiants.length > 0 && !profil ? "profil" : "etudiants");

  async function retirerEtudiant(etudiant: Etudiant) {
    const nom = `${etudiant.prenom} ${etudiant.nom}`;
    setSuppression(etudiant.id);
    try {
      const travaux = decrireTravaux(await compterPertes([etudiant.id]));
      const ok = await confirmer({
        titre: `Supprimer ${nom} ?`,
        description: `${travaux ? `Son travail sera perdu définitivement : ${travaux}.` : "Cet étudiant n'a rien déposé."} Son identifiant de connexion ne fonctionnera plus.`,
        action: "Supprimer",
        destructive: true,
      });
      if (!ok) return;
      await supprimerEtudiant(etudiant, encadrant.id);
      toast.success(`${nom} a été supprimé(e).`);
      await invalider();
    } catch {
      toast.error("La suppression a été interrompue. Réessayez pour la terminer.");
      await invalider();
    } finally {
      setSuppression(null);
    }
  }

  async function retirerClasse(cible: Classe) {
    setSuppression(cible.id);
    let attente: string | number | undefined;
    try {
      const pertes = await compterPertes(etudiants.map((e) => e.id));
      const travaux = decrireTravaux(pertes);
      const n = pertes.etudiants;
      const ok = await confirmer({
        titre: `Supprimer la classe « ${cible.nom} » ?`,
        description:
          n === 0
            ? "Cette classe ne contient aucun étudiant."
            : `${n > 1 ? `Ses ${n} étudiants seront supprimés et ne pourront` : "Son étudiant sera supprimé et ne pourra"} plus se connecter. ${travaux ? `Travail perdu définitivement : ${travaux}.` : "Rien n'a encore été déposé."}`,
        action: "Supprimer la classe",
        destructive: true,
      });
      if (!ok) return;
      attente = toast.loading("Suppression de la classe en cours : gardez cet onglet ouvert.");
      await supprimerClasse(cible);
      toast.success(`Classe « ${cible.nom} » supprimée.`, { id: attente });
      router.replace("/encadrant/classes");
      await invalider();
    } catch {
      toast.error("La suppression a été interrompue. Réessayez pour la terminer.", {
        id: attente,
      });
      await invalider();
    } finally {
      setSuppression(null);
    }
  }

  return (
    <div>
      {modifie && (
        <DialogueEtudiant etudiant={modifie} classe={classe} onFermer={() => setModifie(null)} />
      )}
      <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
        <Link href="/encadrant/classes">
          <ArrowLeft className="size-4" />
          Classes et groupes
        </Link>
      </Button>
      <PageHeader
        title={classe.nom}
        description={`Identifiant de classe : ${classe.code} · ${etudiants.length} étudiant(s) · ${profil ? `profil « ${profil.nom} »` : "aucun profil associé"}`}
        actions={
          <>
            <DialogueClasse encadrantId={encadrant.id} classe={classe} />
            <Button
              variant="outline"
              disabled={suppression !== null}
              onClick={() => retirerClasse(classe)}
            >
              {suppression === classe.id ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Supprimer la classe
            </Button>
          </>
        }
      />
      <Tabs
        value={onglet ?? "etudiants"}
        onValueChange={async (v) => {
          if (await quitter()) setOnglet(v);
        }}
      >
        <TabsList className="flex-wrap">
          <TabsTrigger value="etudiants">Étudiants</TabsTrigger>
          <TabsTrigger value="profil">Profil pédagogique</TabsTrigger>
          <TabsTrigger value="calendrier">Calendrier</TabsTrigger>
          <TabsTrigger value="garde">Page de garde</TabsTrigger>
          <TabsTrigger value="groupes">Groupes</TabsTrigger>
        </TabsList>
        <TabsContent value="etudiants" className="mt-4 space-y-4">
          <FormulaireEtudiant classe={classe} encadrantId={encadrant.id} />
          {etudiants.length === 0 ? (
            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              Aucun étudiant dans cette classe. Ajoutez-les ci-dessus un par un, ou{" "}
              <Link href="/encadrant/classes/import" className="underline">
                importez un fichier Excel
              </Link>
              .
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Étudiant</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Groupe</TableHead>
                    <TableHead>Identifiant personnel</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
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
                      <TableCell className="whitespace-nowrap text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Modifier ${e.prenom} ${e.nom}`}
                          disabled={suppression !== null}
                          onClick={() => setModifie(e)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Supprimer ${e.prenom} ${e.nom}`}
                          disabled={suppression !== null}
                          onClick={() => retirerEtudiant(e)}
                        >
                          {suppression === e.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Trash2 className="size-4" />
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Pour ajouter plusieurs étudiants d&apos;un coup, utilisez{" "}
            <Link href="/encadrant/classes/import" className="underline">
              l&apos;import Excel
            </Link>{" "}
            : seuls les nouveaux sont ajoutés.
          </p>
        </TabsContent>
        <TabsContent value="profil" className="mt-4">
          <OngletProfil classe={classe} espace={data} onChange={invalider} />
        </TabsContent>
        <TabsContent value="calendrier" className="mt-4">
          <CalendrierClasse
            key={classe.profilId}
            classe={classe}
            profil={profil}
            onChange={invalider}
          />
        </TabsContent>
        <TabsContent value="garde" className="mt-4">
          <PageGardeDeLaClasse classe={classe} classes={data.classes} profil={profil} />
        </TabsContent>
        <TabsContent value="groupes" className="mt-4">
          <OngletGroupes
            key={etudiants.length}
            classe={classe}
            espace={data}
            onChange={invalider}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function ClassePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DetailClasse id={id} />;
}
