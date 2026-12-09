"use client";

import Link from "next/link";
import { BookMarked, Lock, Plus } from "lucide-react";

import { RouteGuard } from "@/components/layout/route-guard";
import { Chargement } from "@/components/shared/chargement";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useEncadrant } from "@/context/auth-context";
import { useEspaceEncadrant } from "@/hooks/use-donnees";
import { LIBELLES_NIVEAU } from "@/types";

function ListeProfils() {
  const encadrant = useEncadrant();
  const { data, isLoading, error } = useEspaceEncadrant(encadrant);
  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const profils = data.profils.filter((p) => p.encadrantId === encadrant.id);
  const profilsAvecDepots = new Set(data.depots.map((d) => d.profilId));

  return (
    <div>
      <PageHeader
        title="Profils pédagogiques"
        description="Un profil correspond à un niveau et une filière, et regroupe les règles appliquées aux travaux des étudiants."
        actions={
          <Button asChild>
            <Link href="/encadrant/profils/nouveau">
              <Plus className="size-4" />
              Nouveau profil
            </Link>
          </Button>
        }
      />
      {profils.length === 0 ? (
        <EmptyState
          icon={BookMarked}
          title="Aucun profil pédagogique"
          description="Créez un profil puis associez-le à vos classes."
          action={
            <Button asChild>
              <Link href="/encadrant/profils/nouveau">Créer un profil</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {profils.map((profil) => {
            const classes = data.classes.filter((c) => c.profilId === profil.id);
            const verrouille = profilsAvecDepots.has(profil.id);
            return (
              <Link
                key={profil.id}
                href={`/encadrant/profils/${profil.id}`}
                className="rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Card className="h-full transition-colors hover:bg-accent/40">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{profil.nom}</CardTitle>
                      {verrouille && (
                        <Badge variant="outline">
                          <Lock />
                          Verrouillé
                        </Badge>
                      )}
                    </div>
                    <CardDescription>
                      {LIBELLES_NIVEAU[profil.niveau]} · {profil.filiere}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm text-muted-foreground">
                    <p>
                      {profil.regles.length} règle{profil.regles.length > 1 ? "s" : ""} ·{" "}
                      {profil.livrables.length} livrable
                      {profil.livrables.length > 1 ? "s" : ""}
                    </p>
                    <p>
                      {classes.length > 0
                        ? `Classes : ${classes.map((c) => c.nom).join(", ")}`
                        : "Associé à aucune classe"}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ProfilsPage() {
  return (
    <RouteGuard allow={["encadrant"]} principalSeulement>
      <ListeProfils />
    </RouteGuard>
  );
}
