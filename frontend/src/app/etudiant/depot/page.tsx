"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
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
import { useEtudiant } from "@/context/auth-context";
import { useInvalidation, useSuiviEtudiant } from "@/hooks/use-donnees";
import { ExtractionError } from "@/lib/analyse/extraction";
import { DepotError, MAX_VERSIONS, TAILLE_MAX_PAR_NIVEAU, deposer } from "@/lib/depots";
import { cn } from "@/lib/utils";
import { LIBELLES_NIVEAU, type TypeDepot } from "@/types";

export default function DepotPage() {
  const etudiant = useEtudiant();
  const router = useRouter();
  const invalider = useInvalidation();
  const { data, isLoading, error } = useSuiviEtudiant(etudiant.id);
  const [type, setType] = React.useState<TypeDepot>("complet");
  const [livrableId, setLivrableId] = React.useState<string>("");
  const [fichier, setFichier] = React.useState<File | null>(null);
  const [envoi, setEnvoi] = React.useState(false);
  const [erreur, setErreur] = React.useState<string | null>(null);

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Chargement impossible."}</p>;
  const { profil, classe } = data;
  if (!profil) {
    return (
      <div>
        <PageHeader title="Déposer un document" />
        <p className="text-sm text-muted-foreground">
          Votre classe n&apos;a pas encore de profil pédagogique : le dépôt sera possible dès que
          votre encadreur l&apos;aura associé.
        </p>
      </div>
    );
  }
  const tailleMaxMo = TAILLE_MAX_PAR_NIVEAU[profil.niveau] / (1024 * 1024);
  const enCours = data.depots.some((d) => d.statutAnalyse === "en_cours");

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (!fichier) return setErreur("Choisissez un fichier.");
    if (type === "partiel" && !livrableId) return setErreur("Sélectionnez le livrable concerné.");
    setEnvoi(true);
    try {
      const depot = await deposer({
        etudiantId: etudiant.id,
        classeId: classe.id,
        profil: profil!,
        fichier,
        type,
        livrableId: type === "partiel" ? livrableId : null,
      });
      await invalider();
      if (depot.statutAnalyse === "terminee" && depot.analyseId) {
        toast.success(`Version ${depot.numero} analysée : votre Kanban est à jour.`);
        router.push(`/etudiant/analyses/${depot.analyseId}`);
      } else {
        toast.error(
          "Le document est déposé mais l'analyse a échoué. Vous pouvez la relancer depuis l'historique."
        );
        router.push("/etudiant/versions");
      }
    } catch (err) {
      setErreur(
        err instanceof DepotError || err instanceof ExtractionError
          ? err.message
          : "Le dépôt a échoué. Réessayez."
      );
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Déposer un document"
        description="Chaque dépôt crée une nouvelle version et déclenche une analyse selon le profil de votre classe."
      />
      <form onSubmit={soumettre} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Type de dépôt</CardTitle>
            <CardDescription>
              Déposez le document complet, ou seulement la partie correspondant à un livrable.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">Type de dépôt</legend>
              {(
                [
                  ["complet", "Document complet", "Toutes les parties sont analysées."],
                  ["partiel", "Partie du document", "Un seul livrable est analysé."],
                ] as const
              ).map(([valeur, titre, aide]) => (
                <label
                  key={valeur}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-md border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                    type === valeur && "border-primary bg-accent"
                  )}
                >
                  <input
                    type="radio"
                    name="type"
                    value={valeur}
                    checked={type === valeur}
                    onChange={() => setType(valeur)}
                    className="mt-1 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block text-sm font-medium">{titre}</span>
                    <span className="block text-xs text-muted-foreground">{aide}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {type === "partiel" && (
              <div className="space-y-2">
                <Label htmlFor="livrable">Livrable concerné</Label>
                <Select value={livrableId} onValueChange={setLivrableId}>
                  <SelectTrigger id="livrable" className="w-full">
                    <SelectValue placeholder="Choisir le livrable" />
                  </SelectTrigger>
                  <SelectContent>
                    {[...profil.livrables]
                      .sort((a, b) => a.ordre - b.ordre)
                      .map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.nom}
                          {!l.obligatoire && " (facultatif)"}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Fichier</CardTitle>
            <CardDescription>
              Formats .docx ou .pdf, {tailleMaxMo} Mo maximum ({LIBELLES_NIVEAU[profil.niveau]}).
              Préférez le .docx : sa mise en page est lue exactement, alors que sur un PDF elle est
              estimée à partir de la position du texte.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Label htmlFor="fichier">Document à déposer</Label>
            <Input
              id="fichier"
              type="file"
              accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
            />
            <p className="text-xs text-muted-foreground">
              L&apos;IA ne modifie pas votre document : elle relève les écarts aux règles et propose
              des corrections, que vous appliquez avant de déposer une nouvelle version. Les{" "}
              {MAX_VERSIONS} dernières versions sont conservées.
            </p>
          </CardContent>
        </Card>

        {erreur && (
          <p role="alert" className="text-sm text-destructive">
            {erreur}
          </p>
        )}
        <Button type="submit" disabled={envoi || enCours}>
          {envoi ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
          {envoi ? "Dépôt et analyse en cours…" : "Déposer et analyser"}
        </Button>
        {enCours && !envoi && (
          <p className="text-sm text-muted-foreground">
            Une analyse est déjà en cours : patientez avant un nouveau dépôt.
          </p>
        )}
      </form>
    </div>
  );
}
