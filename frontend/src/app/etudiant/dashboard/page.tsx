"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  ClockAlert,
  FileClock,
  FilePlus2,
  FileText,
  Gauge,
} from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { useApiList } from "@/hooks/use-api-list";
import { useApiResource } from "@/hooks/use-api-resource";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiGet, apiList } from "@/lib/api";
import { resoudreChapitres } from "@/lib/canevas";
import { lienDocumentEtudiant } from "@/lib/document-routing";
import { resoudreLivrables } from "@/lib/livrables";
import { partitionnerSeances, retardsDocument, retardsSeances } from "@/lib/retards";
import { formatDate, formatDateTime } from "@/lib/utils";
import type {
  ChapitreCanevas,
  CritereChapitre,
  DocumentSubmission,
  Livrable,
  ProfilEncadrant,
  Seance,
  ValidationChapitre,
} from "@/types";

export default function EtudiantDashboardPage() {
  const { user } = useAuth();

  const { data: tousLesDocuments } = useApiList<DocumentSubmission>("documents", {
    filtres: { etudiantId: user?.id },
    limite: 100,
  });

  // Aperçu seulement : la liste complète (recherche, filtres) est dans /etudiant/documents.
  const { data, isLoading } = useApiList<DocumentSubmission>("documents", {
    limite: 5,
    tri: "dateMaj",
    ordre: "desc",
    filtres: { etudiantId: user?.id },
  });

  const enCours = tousLesDocuments.filter(
    (d) => !["valide", "rejete", "refuse"].includes(d.statut)
  ).length;
  const valides = tousLesDocuments.filter((d) => d.statut === "valide").length;
  const scoreMoyen = tousLesDocuments.length
    ? Math.round(
        tousLesDocuments.reduce((acc, d) => acc + d.scoreConformite, 0) / tousLesDocuments.length
      )
    : 0;

  const documentPrincipal =
    [...tousLesDocuments].sort((a, b) => b.dateMaj.localeCompare(a.dateMaj))[0] ?? null;

  // Feature 82 : "prochaines étapes" dans le tableau de bord étudiant.
  const { data: seances } = useApiList<Seance>("seances", {
    filtres: { etudiantId: user?.id },
    tri: "dateHeure",
    ordre: "asc",
    limite: 100,
  });
  const prochaineSeance = partitionnerSeances(seances).aVenir[0] ?? null;

  const { data: nbRetards } = useApiResource<number>(
    ["retards-etudiant", user?.id, documentPrincipal?.id],
    async () => {
      const seancesRes = await apiList<Seance>("seances", {
        filtres: { etudiantId: user!.id },
        limite: 100,
      });
      let retardsDoc: ReturnType<typeof retardsDocument> = [];
      if (documentPrincipal?.profilEncadrantId) {
        const profil = await apiGet<ProfilEncadrant>(
          "profils-encadrant",
          documentPrincipal.profilEncadrantId
        ).catch(() => null);
        if (profil) {
          const livrablesRes = await apiList<Livrable>("livrables", {
            filtres: { documentId: documentPrincipal.id },
            limite: 50,
          });
          const livrablesAffiches = resoudreLivrables(profil.livrablesAttendus, livrablesRes.data);
          let chapitresAffiches: ReturnType<typeof resoudreChapitres> = [];
          if (profil.canevasId) {
            const [chapitresRes, criteresRes, validationsRes] = await Promise.all([
              apiList<ChapitreCanevas>("chapitres-canevas", {
                filtres: { canevasId: profil.canevasId },
                limite: 100,
              }),
              apiList<CritereChapitre>("criteres-chapitre", { limite: 500 }),
              apiList<ValidationChapitre>("validations-chapitre", {
                filtres: { documentId: documentPrincipal.id },
                limite: 100,
              }),
            ]);
            chapitresAffiches = resoudreChapitres(
              chapitresRes.data,
              criteresRes.data,
              validationsRes.data
            );
          }
          retardsDoc = retardsDocument(documentPrincipal, livrablesAffiches, chapitresAffiches);
        }
      }
      return retardsDoc.length + retardsSeances(seancesRes.data).length;
    },
    { enabled: !!user }
  );

  return (
    <div>
      <PageHeader
        title={`Bonjour ${user?.prenom}`}
        description="Où en sont vos documents, vos échéances et votre prochaine séance."
        actions={
          <Button asChild>
            <Link href="/etudiant/documents/nouveau">
              <FilePlus2 className="size-4" />
              Nouveau document
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <FileClock className="size-4" />
              Documents en cours
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{enCours}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <BadgeCheck className="size-4" />
              Documents validés
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{valides}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Gauge className="size-4" />
              Score de conformité moyen
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{scoreMoyen} / 100</CardContent>
        </Card>
        <Link href="/etudiant/planning">
          <Card className="transition-colors hover:bg-accent/50">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <ClockAlert className="size-4" />
                En retard
              </CardTitle>
            </CardHeader>
            <CardContent
              className={`text-2xl font-semibold ${nbRetards ? "text-destructive" : ""}`}
            >
              {nbRetards ?? 0}
            </CardContent>
          </Card>
        </Link>
        <Link href="/etudiant/planning">
          <Card className="transition-colors hover:bg-accent/50">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CalendarClock className="size-4" />
                Prochaine séance
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm font-medium">
              {prochaineSeance ? (
                <>
                  <p className="truncate">{prochaineSeance.titre}</p>
                  <p className="text-xs font-normal text-muted-foreground">
                    {formatDateTime(prochaineSeance.dateHeure)}
                  </p>
                </>
              ) : (
                <span className="text-xs font-normal text-muted-foreground">
                  Aucune séance planifiée
                </span>
              )}
            </CardContent>
          </Card>
        </Link>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Documents récents</CardTitle>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/etudiant/documents">
              Voir tous mes documents
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {!isLoading && data.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Aucun document trouvé"
              description="Créez votre premier document pour lancer l'analyse."
              action={
                <Button asChild size="sm">
                  <Link href="/etudiant/documents/nouveau">Nouveau document</Link>
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Titre</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Dernière mise à jour</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="max-w-xs truncate font-medium">{doc.titre}</TableCell>
                      <TableCell>
                        <StatusBadge statut={doc.statut} />
                      </TableCell>
                      <TableCell>{doc.scoreConformite} / 100</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(doc.dateMaj)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" asChild>
                          <Link href={lienDocumentEtudiant(doc)}>
                            {doc.statut === "brouillon" ? "Importer le fichier" : "Ouvrir"}
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
