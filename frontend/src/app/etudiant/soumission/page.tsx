"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileUp, UploadCloud } from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/context/auth-context";
import { PageHeader } from "@/components/shared/page-header";
import { Chargement } from "@/components/shared/chargement";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { chargerContenu, enregistrerContenu, lancerAnalyseDocument } from "@/lib/analyse-document";
import { chapitresModifies, messageVerrouillage, titresVerrouillesParId } from "@/lib/verrouillage";
import { ExtractionTexteError, extraireTexte } from "@/lib/extraction-texte";
import { formatFileSize } from "@/lib/utils";
import type { DocumentSubmission, PublicUser } from "@/types";

const EXTENSIONS_ACCEPTEES = [".pdf", ".doc", ".docx"];

// Étapes de l'import, affichées à l'étudiant pendant le traitement.
const ETAPES = [
  "Lecture du fichier…",
  "Enregistrement du document…",
  "Lancement de l'analyse…",
] as const;

/**
 * Lit le texte du fichier et l'enregistre pour l'analyse IA. Un fichier illisible (ancien .doc,
 * PDF scanné) n'empêche pas le dépôt : l'analyse se fera alors en mode simulé. Renvoie `false`
 * si l'import modifie un chapitre validé et verrouillé : il est alors refusé (spec v2, § 35).
 */
async function preparerContenu(documentId: string, fichier: File): Promise<boolean> {
  try {
    const texte = await extraireTexte(fichier);
    const [verrouilles, precedent] = await Promise.all([
      titresVerrouillesParId(documentId).catch(() => []),
      chargerContenu(documentId),
    ]);
    const modifies = chapitresModifies(precedent?.texte ?? "", texte, verrouilles);
    if (modifies.length > 0) {
      toast.error(messageVerrouillage(modifies));
      return false;
    }
    await enregistrerContenu(documentId, { texte, origine: "import" });
    if (!texte)
      toast.info("Aucun texte lisible dans ce fichier (PDF scanné ?) : l'analyse sera simulée.");
  } catch (err) {
    toast.info(
      err instanceof ExtractionTexteError
        ? `${err.message} L'analyse sera simulée ; préférez un fichier .docx ou .pdf.`
        : "Le texte du fichier n'a pas pu être lu : l'analyse sera simulée."
    );
  }
  return true;
}

export default function SoumissionPage() {
  return (
    <React.Suspense fallback={<Chargement />}>
      <SoumissionContenu />
    </React.Suspense>
  );
}

// `useSearchParams` exige une frontière Suspense (voir /reinitialiser-mot-de-passe pour le même
// principe) : composant interne isolé pour que le wrapper ci-dessus puisse l'englober.
function SoumissionContenu() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Identifiant du brouillon créé sur /etudiant/documents/nouveau (titre et métadonnées déjà
  // saisis) : cet écran ne fait qu'importer le fichier. Sans lui, on renvoie vers la création,
  // seul point d'entrée pour un nouveau document.
  const documentId = searchParams.get("documentId");

  const [fichier, setFichier] = React.useState<File | null>(null);
  const [erreurFichier, setErreurFichier] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [encadrant, setEncadrant] = React.useState<PublicUser | null>(null);
  const [brouillon, setBrouillon] = React.useState<DocumentSubmission | null>(null);
  const [chargementBrouillon, setChargementBrouillon] = React.useState(!!documentId);

  // Étape en cours de l'import (index dans ETAPES), nul hors traitement.
  const [etape, setEtape] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!documentId) router.replace("/etudiant/documents/nouveau");
  }, [documentId, router]);

  React.useEffect(() => {
    if (user?.encadrantId) {
      apiGet<PublicUser>("users", user.encadrantId)
        .then(setEncadrant)
        .catch(() => {});
    }
  }, [user?.encadrantId]);

  React.useEffect(() => {
    if (!documentId) return;
    apiGet<DocumentSubmission>("documents", documentId)
      .then(setBrouillon)
      .catch(() => toast.error("Ce document est introuvable."))
      .finally(() => setChargementBrouillon(false));
  }, [documentId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const extension = "." + f.name.split(".").pop()?.toLowerCase();
    if (!EXTENSIONS_ACCEPTEES.includes(extension)) {
      setErreurFichier("Format non supporté. Utilisez un fichier PDF, DOC ou DOCX.");
      setFichier(null);
      return;
    }
    setErreurFichier(null);
    setFichier(f);
  };

  /** Import du fichier sur un document déjà créé en `brouillon` (métadonnées déjà saisies). */
  const importerSurBrouillon = async () => {
    if (!fichier || !documentId) return;
    setIsSubmitting(true);
    setEtape(0);
    try {
      if (!(await preparerContenu(documentId, fichier))) return;
      setEtape(1);
      const document = await apiPatch<DocumentSubmission>("documents", documentId, {
        nomFichier: fichier.name,
        tailleOctets: fichier.size,
        statut: "analyse_en_cours",
        dateMaj: new Date().toISOString(),
      });
      setEtape(2);
      void lancerAnalyseDocument(document.id).catch(() => {});

      if (document.encadrantId) {
        await apiPost("notifications", {
          userId: document.encadrantId,
          titre: "Nouveau document à analyser",
          message: `${user?.prenom} ${user?.nom} a soumis « ${document.titre} ».`,
          type: "soumission",
          lu: false,
          date: new Date().toISOString(),
          lienDocumentId: document.id,
        });
      }

      toast.success("Fichier importé avec succès. L'analyse automatique va démarrer.");
      router.push(`/etudiant/documents/${document.id}/analyse`);
    } catch {
      toast.error("Une erreur est survenue lors de l'import.");
    } finally {
      setIsSubmitting(false);
      setEtape(null);
    }
  };

  if (!documentId) return <Chargement />;

  if (chargementBrouillon) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const zoneFichier = (
    <div className="space-y-1.5">
      <Label htmlFor="fichier">Fichier (PDF, DOC ou DOCX)</Label>
      <label
        htmlFor="fichier"
        className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors hover:bg-accent/50"
      >
        {fichier ? (
          <>
            <FileUp className="size-6 text-primary" />
            <p className="text-sm font-medium">{fichier.name}</p>
            <p className="text-xs text-muted-foreground">{formatFileSize(fichier.size)}</p>
          </>
        ) : (
          <>
            <UploadCloud className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">Cliquez pour choisir un fichier</p>
            <p className="text-xs text-muted-foreground">PDF, DOC ou DOCX - 20 Mo max</p>
          </>
        )}
        <input
          id="fichier"
          type="file"
          accept=".pdf,.doc,.docx"
          className="hidden"
          onChange={handleFileChange}
        />
      </label>
      {erreurFichier && <p className="text-xs text-destructive">{erreurFichier}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Importer votre fichier"
        description="Votre document sera analysé par l'IA selon les exigences de votre encadreur (forme, structure, fond, cohérence) puis soumis à votre encadreur une fois le score de conformité atteint."
      />
      <Card>
        <CardHeader>
          <CardTitle>{brouillon?.titre ?? "Document"}</CardTitle>
          <CardDescription>
            {encadrant
              ? `Encadreur assigné : ${encadrant.prenom} ${encadrant.nom}`
              : "Chargement de votre encadreur…"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {zoneFichier}
          {etape !== null && (
            <div role="status" className="space-y-2 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{ETAPES[etape]}</span>
                <span className="text-xs text-muted-foreground">
                  Étape {etape + 1} sur {ETAPES.length}
                </span>
              </div>
              <Progress value={((etape + 1) / ETAPES.length) * 100} className="h-1.5" />
            </div>
          )}
          <Button
            className="w-full"
            loading={isSubmitting}
            disabled={!fichier}
            onClick={importerSurBrouillon}
          >
            {!isSubmitting && <UploadCloud />}
            Importer et lancer l&apos;analyse
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Pas encore de fichier ?{" "}
            <a
              href={`/etudiant/documents/${documentId}/redaction`}
              className="text-primary hover:underline"
            >
              Rédigez directement dans la plateforme
            </a>
            , le plan de votre encadreur vous sera proposé.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
