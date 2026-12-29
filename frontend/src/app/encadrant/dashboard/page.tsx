"use client";

import Link from "next/link";
import { BookMarked, CheckCircle2, CircleAlert, FileUp, GraduationCap, Users } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useEncadrant } from "@/context/auth-context";
import { situationEtudiant, useEspaceEncadrant } from "@/hooks/use-donnees";
import { formatDateTime } from "@/lib/utils";

function Indicateur({
  icone: Icone,
  libelle,
  valeur,
}: {
  icone: typeof Users;
  libelle: string;
  valeur: number | string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-6">
        <div className="flex size-10 items-center justify-center rounded-md bg-accent">
          <Icone className="size-5 text-primary" aria-hidden="true" />
        </div>
        <div>
          <p className="text-2xl font-semibold tabular-nums">{valeur}</p>
          <p className="text-sm text-muted-foreground">{libelle}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function TableauDeBordEncadrant() {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;

  const profilDe = (classeId: string) => {
    const classe = data.classes.find((c) => c.id === classeId);
    return data.profils.find((p) => p.id === classe?.profilId) ?? null;
  };
  let conformes = 0;
  let aRevoir = 0;
  for (const etudiant of data.etudiants) {
    const p = situationEtudiant(data, etudiant);
    if (!p) continue;
    conformes += p.conformes;
    aRevoir += p.aRevoir;
  }
  const derniersDepots = [...data.depots]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);
  const nomEtudiant = (id: string) => {
    const e = data.etudiants.find((x) => x.id === id);
    return e ? `${e.prenom} ${e.nom}` : "Étudiant";
  };

  const etapes = [
    {
      fait: data.profils.length > 0,
      libelle: "Créer un profil pédagogique",
      href: "/encadrant/profils",
    },
    {
      fait: data.classes.length > 0,
      libelle: "Créer ou importer une classe et ses étudiants",
      href: "/encadrant/classes",
    },
    {
      fait: data.classes.length > 0 && data.classes.every((c) => c.profilId),
      libelle: "Associer un profil à chaque classe",
      href: "/encadrant/classes",
    },
  ];
  const resteAFaire = etapes.filter((e) => !e.fait);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Bonjour ${encadrant.prenom}`}
        description="Vue d'ensemble des étudiants que vous suivez."
      />

      {resteAFaire.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mise en place</CardTitle>
            <CardDescription>
              Étapes nécessaires avant que vos étudiants puissent déposer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2">
              {etapes.map((e, i) => (
                <li key={e.libelle} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    {e.fait ? (
                      <CheckCircle2 className="size-4 text-success" aria-label="Fait" />
                    ) : (
                      <span className="flex size-4 items-center justify-center rounded-full border text-[10px]">
                        {i + 1}
                      </span>
                    )}
                    <span className={e.fait ? "text-muted-foreground line-through" : ""}>
                      {e.libelle}
                    </span>
                  </span>
                  {!e.fait && (
                    <Button size="sm" variant="outline" asChild>
                      <Link href={e.href}>Commencer</Link>
                    </Button>
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicateur
          icone={GraduationCap}
          libelle="Étudiants suivis"
          valeur={data.etudiants.length}
        />
        <Indicateur icone={Users} libelle="Classes" valeur={data.classes.length} />
        <Indicateur icone={CheckCircle2} libelle="Livrables conformes" valeur={conformes} />
        <Indicateur icone={CircleAlert} libelle="Livrables à revoir" valeur={aRevoir} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Avancement par classe</CardTitle>
            <CardDescription>
              Part moyenne des livrables obligatoires conformes, et mémoires terminés.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.classes.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucune classe pour le moment.</p>
            )}
            {data.classes.map((classe) => {
              const profil = profilDe(classe.id);
              const etudiants = data.etudiants.filter((e) => e.classeId === classe.id);
              const situations = etudiants.flatMap((e) => situationEtudiant(data, e) ?? []);
              const termines = situations.filter((x) => x.termine).length;
              const enRetard = situations.filter((x) => x.retards > 0).length;
              const reponses = situations.reduce((n, x) => n + x.reponses, 0);
              // Moyenne des étudiants : leurs plans n'ont pas tous le même nombre de chapitres.
              const moyenne =
                situations.length > 0
                  ? Math.round(
                      situations.reduce((n, x) => n + x.pourcentage, 0) / situations.length
                    )
                  : 0;
              return (
                <div key={classe.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{classe.nom}</span>
                    {profil ? (
                      <span className="text-muted-foreground">
                        {`${etudiants.length} étudiant${etudiants.length > 1 ? "s" : ""} · ${termines} terminé${termines > 1 ? "s" : ""} · ${moyenne} %`}
                      </span>
                    ) : (
                      <Badge variant="warning">
                        <BookMarked />
                        Sans profil
                      </Badge>
                    )}
                  </div>
                  <Progress value={moyenne} aria-label={`Avancement de ${classe.nom}`} />
                  {reponses > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {`${reponses} réponse${reponses > 1 ? "s" : ""} à vérifier`}
                    </p>
                  )}
                  {enRetard > 0 && (
                    <p className="text-xs text-destructive">
                      {`${enRetard} étudiant${enRetard > 1 ? "s" : ""} en retard`}
                    </p>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Derniers dépôts</CardTitle>
            <CardDescription>Chaque dépôt est analysé automatiquement.</CardDescription>
          </CardHeader>
          <CardContent>
            {derniersDepots.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun dépôt pour le moment.</p>
            ) : (
              <ul className="divide-y">
                {derniersDepots.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <FileUp
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Link
                        href={`/encadrant/etudiants/${d.etudiantId}`}
                        className="truncate font-medium hover:underline"
                      >
                        {nomEtudiant(d.etudiantId)}
                      </Link>
                      <span className="shrink-0 text-muted-foreground">v{d.numero}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(d.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
