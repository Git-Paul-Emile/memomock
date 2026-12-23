"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEncadrant } from "@/context/auth-context";
import { useInvalidation } from "@/hooks/use-donnees";
import { apiFind } from "@/lib/api";
import { telechargerIdentifiants, telechargerModele } from "@/lib/import/modele";
import { executerImport, type IdentifiantsGeneres } from "@/lib/import/service";
import {
  LIBELLES_STATUT_LIGNE,
  analyserImport,
  type ResultatAnalyseImport,
  type StatutLigneImport,
} from "@/lib/import/validation";
import { LectureExcelError, lireXlsx } from "@/lib/import/xlsx";
import type { VarianteBadge } from "@/lib/constants";
import type { Classe, Encadrant, Etudiant } from "@/types";

const VARIANTES: Record<StatutLigneImport, VarianteBadge> = {
  valide: "success",
  incomplete: "destructive",
  email_invalide: "destructive",
  doublon_fichier: "warning",
  deja_inscrit: "secondary",
  autre_classe: "destructive",
  compte_encadrant: "destructive",
};

const TAILLE_MAX_EXCEL = 5 * 1024 * 1024;

function Import() {
  const encadrant = useEncadrant();
  const invalider = useInvalidation();
  const [analyse, setAnalyse] = React.useState<ResultatAnalyseImport | null>(null);
  const [nomFichier, setNomFichier] = React.useState<string | null>(null);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [lecture, setLecture] = React.useState(false);
  const [import_, setImport] = React.useState(false);
  const [resultat, setResultat] = React.useState<{
    identifiants: IdentifiantsGeneres[];
    classesCreees: string[];
  } | null>(null);

  async function choisirFichier(fichier: File | undefined) {
    setErreur(null);
    setAnalyse(null);
    if (!fichier) return;
    if (!fichier.name.toLowerCase().endsWith(".xlsx"))
      return setErreur("Choisissez un fichier Excel au format .xlsx.");
    if (fichier.size > TAILLE_MAX_EXCEL) return setErreur("Le fichier dépasse 5 Mo.");
    setLecture(true);
    try {
      const lignes = await lireXlsx(await fichier.arrayBuffer());
      // Classes de l'encadreur, étudiants et encadreurs de toute la plateforme : un e-mail ne
      // correspond qu'à un seul compte.
      const [classes, etudiants, encadrants] = await Promise.all([
        apiFind<Classe>("classes", { encadrantId: encadrant.id }),
        apiFind<Etudiant>("users", { role: "etudiant" }),
        apiFind<Encadrant>("users", { role: "encadrant" }),
      ]);
      setAnalyse(
        analyserImport(lignes, {
          classesExistantes: classes,
          etudiantsExistants: etudiants.map((e) => ({ email: e.email, classeId: e.classeId })),
          emailsEncadrants: encadrants.map((e) => e.email),
        })
      );
      setNomFichier(fichier.name);
    } catch (err) {
      setErreur(err instanceof LectureExcelError ? err.message : "Impossible de lire ce fichier.");
    } finally {
      setLecture(false);
    }
  }

  async function confirmer() {
    if (!analyse) return;
    setImport(true);
    try {
      const r = await executerImport(
        analyse.lignes,
        encadrant.id,
        `${window.location.origin}/login`
      );
      setResultat(r);
      await invalider();
      toast.success(`${r.identifiants.length} étudiant(s) importé(s).`);
    } catch {
      toast.error(
        "L'import a été interrompu. Les étudiants déjà créés sont conservés ; réimportez le fichier pour terminer."
      );
    } finally {
      setImport(false);
    }
  }

  const retour = (
    <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
      <Link href="/encadrant/classes">
        <ArrowLeft className="size-4" />
        Classes et groupes
      </Link>
    </Button>
  );

  if (resultat) {
    return (
      <div className="space-y-6">
        {retour}
        <PageHeader
          title="Import terminé"
          description={`${resultat.identifiants.length} étudiant(s) créé(s)${resultat.classesCreees.length ? `, ${resultat.classesCreees.length} classe(s) créée(s) : ${resultat.classesCreees.join(", ")}` : ""}.`}
          actions={
            resultat.identifiants.length > 0 && (
              <Button
                variant="outline"
                onClick={() => telechargerIdentifiants(resultat.identifiants)}
              >
                <Download className="size-4" />
                Exporter les identifiants
              </Button>
            )
          }
        />
        <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Envoi des e-mails simulé : chaque étudiant aurait reçu ses identifiants. Les messages
            sont consultables dans{" "}
            <Link href="/encadrant/emails" className="underline">
              E-mails envoyés
            </Link>
            .
          </p>
        </div>
        {resultat.identifiants.length > 0 && (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Étudiant</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Classe</TableHead>
                  <TableHead>Identifiant de classe</TableHead>
                  <TableHead>Identifiant personnel</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {resultat.identifiants.map((i) => (
                  <TableRow key={i.email}>
                    <TableCell>
                      {i.prenom} {i.nom}
                    </TableCell>
                    <TableCell>{i.email}</TableCell>
                    <TableCell>{i.classe}</TableCell>
                    <TableCell className="font-mono">{i.codeClasse}</TableCell>
                    <TableCell className="font-mono">{i.identifiant}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <Button asChild>
          <Link href="/encadrant/classes">Voir les classes</Link>
        </Button>
      </div>
    );
  }

  const aImporter = analyse?.compteurs.valide ?? 0;

  return (
    <div className="space-y-6">
      {retour}
      <PageHeader
        title="Importer des étudiants"
        description="Une ligne par étudiant. Les données sont contrôlées et prévisualisées avant toute création."
        actions={
          <Button variant="outline" onClick={telechargerModele}>
            <Download className="size-4" />
            Télécharger le modèle
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fichier Excel</CardTitle>
          <CardDescription>
            Colonnes attendues : Classe, Nom, Prénom, E-mail. Pour ajouter des étudiants à une
            classe existante, réimportez le fichier : seuls les nouveaux sont ajoutés.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="fichier-excel">Fichier .xlsx</Label>
          <Input
            id="fichier-excel"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => choisirFichier(e.target.files?.[0])}
          />
          {lecture && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Lecture du fichier…
            </p>
          )}
          {erreur && (
            <p role="alert" className="text-sm text-destructive">
              {erreur}
            </p>
          )}
        </CardContent>
      </Card>

      {analyse && analyse.colonnesManquantes.length > 0 && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          Colonne(s) introuvable(s) dans {nomFichier} : {analyse.colonnesManquantes.join(", ")}.
          Utilisez le modèle fourni.
        </p>
      )}

      {analyse && analyse.colonnesManquantes.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="size-4" aria-hidden="true" />
              Prévisualisation de {nomFichier}
            </CardTitle>
            <CardDescription className="flex flex-wrap gap-2 pt-1">
              {(Object.keys(LIBELLES_STATUT_LIGNE) as StatutLigneImport[])
                .filter((s) => analyse.compteurs[s] > 0)
                .map((s) => (
                  <Badge key={s} variant={VARIANTES[s]}>
                    {LIBELLES_STATUT_LIGNE[s]} : {analyse.compteurs[s]}
                  </Badge>
                ))}
              {analyse.nouvellesClasses.length > 0 && (
                <Badge variant="outline">
                  Nouvelles classes : {analyse.nouvellesClasses.join(", ")}
                </Badge>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-[28rem] overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ligne</TableHead>
                    <TableHead>Classe</TableHead>
                    <TableHead>Nom</TableHead>
                    <TableHead>Prénom</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Contrôle</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {analyse.lignes.map((l) => (
                    <TableRow key={l.numero}>
                      <TableCell className="tabular-nums">{l.numero}</TableCell>
                      <TableCell>{l.classe || "—"}</TableCell>
                      <TableCell>{l.nom || "—"}</TableCell>
                      <TableCell>{l.prenom || "—"}</TableCell>
                      <TableCell>{l.email || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={VARIANTES[l.statut]}>
                          {LIBELLES_STATUT_LIGNE[l.statut]}
                        </Badge>
                        {l.detail && (
                          <div className="mt-1 max-w-64 text-xs text-muted-foreground">
                            {l.detail}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={confirmer} disabled={aImporter === 0 || import_}>
                {import_ ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Confirmer l&apos;import de {aImporter} étudiant{aImporter > 1 ? "s" : ""}
              </Button>
              <p className="text-sm text-muted-foreground">
                Les lignes signalées ne seront pas importées. Corrigez-les dans Excel puis
                réimportez si nécessaire.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ImportPage() {
  return <Import />;
}
