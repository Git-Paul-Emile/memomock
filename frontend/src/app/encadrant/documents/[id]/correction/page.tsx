"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Highlighter, MessageSquarePlus, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { useApiResource } from "@/hooks/use-api-resource";
import { useSyncedState } from "@/hooks/use-synced-state";
import { PageHeader } from "@/components/shared/page-header";
import {
  EditeurCorrection,
  type EditeurCorrectionHandle,
} from "@/components/documents/editeur-correction";
import { FilCommentaire } from "@/components/documents/fil-commentaire";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { apiDelete, apiGet, apiList, apiPatch, apiPost } from "@/lib/api";
import { chargerContenu } from "@/lib/analyse-document";
import { calculerSegments, texteCourantDuParagraphe } from "@/lib/revision-diff";
import { cn } from "@/lib/utils";
import { LIBELLES_CATEGORIE_COMMENTAIRE } from "@/types";
import type {
  CategorieCommentaire,
  CommentaireMarge,
  DocumentSubmission,
  RegleApprise,
  ReponseCommentaire,
  RevisionSegment,
  Surlignage,
} from "@/types";

/**
 * Écran « Éditeur de correction » côté encadrant.
 *
 * L'encadreur modifie directement le texte dans un éditeur riche (TipTap, voir
 * components/documents/editeur-correction.tsx) - conforme au mémo de cadrage. À
 * l'enregistrement, le texte de chaque paragraphe est comparé à sa version précédente
 * (lib/revision-diff.ts) pour recalculer les segments de révision (barré/souligné), qui restent
 * la source de vérité affichée ici et sur l'écran de retour de l'étudiant.
 */

interface DonneesCorrection {
  document: DocumentSubmission;
  segments: RevisionSegment[];
  commentaires: CommentaireMarge[];
  reponses: ReponseCommentaire[];
  regles: RegleApprise[];
  surlignages: Surlignage[];
  // Texte importé par l'étudiant, découpé en paragraphes : base de correction tant que
  // l'encadreur n'a encore rien enregistré (aucun segment de révision).
  paragraphesImportes: string[];
}

const NB_PARAGRAPHES_MAX = 400;

export default function CorrectionEncadrantPage() {
  const { id } = useParams<{ id: string }>();
  const [nouveauCommentaire, setNouveauCommentaire] = React.useState("");
  const [categorieCommentaire, setCategorieCommentaire] =
    React.useState<CategorieCommentaire>("forme");
  const [envoiCommentaire, setEnvoiCommentaire] = React.useState(false);

  const [enregistrementEnCours, setEnregistrementEnCours] = React.useState(false);
  const [cleEditeur, setCleEditeur] = React.useState(0);
  const editeurRef = React.useRef<EditeurCorrectionHandle>(null);

  const { data, isLoading, refetch } = useApiResource<DonneesCorrection>(
    ["document-correction-encadrant", id],
    async () => {
      const doc = await apiGet<DocumentSubmission>("documents", id);
      const [rev, com, rep, reg, sur] = await Promise.all([
        apiList<RevisionSegment>("revisions", { filtres: { documentId: id }, limite: 500 }),
        apiList<CommentaireMarge>("commentaires-marge", {
          filtres: { documentId: id },
          limite: 100,
        }),
        apiList<ReponseCommentaire>("reponses-commentaire", {
          filtres: { documentId: id },
          limite: 200,
        }),
        apiList<RegleApprise>("regles-apprises", {
          filtres: { encadrantId: doc.encadrantId },
          tri: "confiance",
          ordre: "desc",
          limite: 5,
        }),
        apiList<Surlignage>("surlignages", { filtres: { documentId: id }, limite: 200 }),
      ]);
      const contenu = rev.data.length === 0 ? await chargerContenu(id) : null;
      const paragraphesImportes = (contenu?.texte ?? "")
        .split(/\n+/)
        .map((ligne) => ligne.replace(/^## /, "").trim())
        .filter(Boolean)
        .slice(0, NB_PARAGRAPHES_MAX);
      return {
        document: doc,
        paragraphesImportes,
        segments: rev.data,
        commentaires: com.data.sort((a, b) => a.numero - b.numero),
        reponses: rep.data,
        regles: reg.data,
        surlignages: sur.data,
      };
    }
  );

  const document = data?.document ?? null;
  const regles = data?.regles ?? [];
  const [reponses, setReponses] = useSyncedState<ReponseCommentaire[]>(data?.reponses, []);

  // Les commentaires sont dupliqués en état local pour permettre l'ajout optimiste immédiat
  // (voir `ajouterCommentaire`) sans attendre un refetch réseau ; ils restent synchronisés
  // avec la donnée serveur à chaque nouveau chargement.
  const [commentaires, setCommentaires] = useSyncedState<CommentaireMarge[]>(
    data?.commentaires,
    []
  );

  // Même principe : dupliqué en état local pour un toggle optimiste immédiat.
  const [surlignages, setSurlignages] = useSyncedState<Surlignage[]>(data?.surlignages, []);

  const paragraphes = React.useMemo(() => {
    const segments = data?.segments ?? [];
    const parNumero = new Map<number, RevisionSegment[]>();
    for (const seg of segments) {
      const liste = parNumero.get(seg.paragraphe) ?? [];
      liste.push(seg);
      parNumero.set(seg.paragraphe, liste);
    }
    return [...parNumero.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, liste]) => liste.sort((a, b) => a.ordre - b.ordre));
  }, [data?.segments]);

  const paragraphesTexte = React.useMemo(
    () =>
      paragraphes.length > 0
        ? paragraphes.map(texteCourantDuParagraphe)
        : (data?.paragraphesImportes ?? []),
    [paragraphes, data?.paragraphesImportes]
  );

  const enregistrerModifications = async () => {
    if (!document || !editeurRef.current) return;
    setEnregistrementEnCours(true);
    try {
      const nouveauxParagraphes = editeurRef.current.paragraphes();
      const nombreParagraphes = Math.max(nouveauxParagraphes.length, paragraphesTexte.length);

      const nouveauxSegments = [];
      for (let i = 0; i < nombreParagraphes; i += 1) {
        nouveauxSegments.push(
          ...calculerSegments(i, paragraphesTexte[i] ?? "", nouveauxParagraphes[i] ?? "")
        );
      }

      // Pas d'endpoint de remplacement en masse : on retire les anciens segments puis on
      // recrée les nouveaux, comme le fait déjà l'ajout de commentaire ci-dessus.
      const anciensSegments = data?.segments ?? [];
      await Promise.all(anciensSegments.map((s) => apiDelete("revisions", s.id)));
      await Promise.all(
        nouveauxSegments.map((segment) =>
          apiPost<RevisionSegment>("revisions", { documentId: document.id, ...segment })
        )
      );

      toast.success("Modifications enregistrées.");
      refetch();
    } catch {
      toast.error("Les modifications n'ont pas pu être enregistrées.");
    } finally {
      setEnregistrementEnCours(false);
    }
  };

  const annulerModifications = () => {
    setCleEditeur((cle) => cle + 1);
  };

  const ajouterCommentaire = async () => {
    const texte = nouveauCommentaire.trim();
    if (!texte || !document) return;
    setEnvoiCommentaire(true);
    try {
      const cree = await apiPost<CommentaireMarge>("commentaires-marge", {
        documentId: document.id,
        numero: commentaires.length + 1,
        texte,
        categorie: categorieCommentaire,
        resolu: false,
        date: new Date().toISOString(),
      });
      setCommentaires((prev) => [...prev, cree]);
      setNouveauCommentaire("");
    } catch {
      toast.error("Le commentaire n'a pas pu être enregistré.");
    } finally {
      setEnvoiCommentaire(false);
    }
  };

  const basculerResolution = async (commentaire: CommentaireMarge) => {
    const resolu = !commentaire.resolu;
    const misAJour = await apiPatch<CommentaireMarge>("commentaires-marge", commentaire.id, {
      resolu,
      dateResolution: resolu ? new Date().toISOString() : null,
    });
    setCommentaires((prev) => prev.map((c) => (c.id === misAJour.id ? misAJour : c)));
  };

  // Surlignage par paragraphe (spec section 5, #43) - togglable, pas de sélection de caractères
  // (voir mémo de cadrage) : le modèle de correction de ce projet raisonne déjà par paragraphe
  // (RevisionSegment, CommentaireMarge), c'est le niveau de granularité retenu ici aussi.
  const basculerSurlignage = async (paragraphe: number) => {
    if (!document) return;
    const existant = surlignages.find((s) => s.paragraphe === paragraphe);
    try {
      if (existant) {
        await apiDelete("surlignages", existant.id);
        setSurlignages((prev) => prev.filter((s) => s.id !== existant.id));
      } else {
        const cree = await apiPost<Surlignage>("surlignages", {
          documentId: document.id,
          paragraphe,
          date: new Date().toISOString(),
        });
        setSurlignages((prev) => [...prev, cree]);
      }
    } catch {
      toast.error("Le surlignage n'a pas pu être mis à jour.");
    }
  };

  if (isLoading || !document) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Éditeur de correction"
        description={document.titre}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={annulerModifications}>
              <Undo2 className="size-4" />
              Annuler
            </Button>
            <Button size="sm" onClick={enregistrerModifications} disabled={enregistrementEnCours} loading={enregistrementEnCours}>
              {enregistrementEnCours ? "Enregistrement…" : "Enregistrer les modifications"}
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/encadrant/documents/${id}/validation`}>Passer à la validation</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Texte de l&apos;étudiant</CardTitle>
            <CardDescription>
              Modifiez le texte directement ; vos changements seront suivis (barré / souligné) et
              visibles par l&apos;étudiant une fois enregistrés.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 leading-relaxed">
            <EditeurCorrection
              key={cleEditeur}
              ref={editeurRef}
              paragraphesInitiaux={paragraphesTexte}
            />

            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <MessageSquarePlus className="size-3.5" />
                Ajouter un commentaire en marge
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  aria-label="Catégorie du commentaire"
                  value={categorieCommentaire}
                  onChange={(e) => setCategorieCommentaire(e.target.value as CategorieCommentaire)}
                  className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
                >
                  {(Object.keys(LIBELLES_CATEGORIE_COMMENTAIRE) as CategorieCommentaire[]).map((c) => (
                    <option key={c} value={c}>
                      {LIBELLES_CATEGORIE_COMMENTAIRE[c]}
                    </option>
                  ))}
                </select>
                <Input
                  value={nouveauCommentaire}
                  onChange={(e) => setNouveauCommentaire(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      ajouterCommentaire();
                    }
                  }}
                  placeholder="Ex : Ajouter une source ici…"
                  className="h-9"
                />
                <Button
                  size="sm"
                  onClick={ajouterCommentaire}
                  disabled={envoiCommentaire || !nouveauCommentaire.trim()}
                 loading={envoiCommentaire}>
                  Ajouter
                </Button>
              </div>
            </div>

            {paragraphesTexte.length > 0 && (
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Highlighter className="size-3.5" />
                  Surligner un paragraphe pour l&apos;étudiant
                </p>
                <div className="space-y-1.5">
                  {paragraphesTexte.map((texte, index) => {
                    const surligne = surlignages.some((s) => s.paragraphe === index);
                    return (
                      <div
                        key={index}
                        className={cn(
                          "flex items-center gap-2 rounded-md border px-2 py-1.5",
                          surligne && "border-warning/50 bg-warning/15"
                        )}
                      >
                        <span className="flex-1 truncate text-xs text-muted-foreground">
                          {texte || "(paragraphe vide)"}
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant={surligne ? "default" : "outline"}
                          className="size-7 shrink-0"
                          onClick={() => basculerSurlignage(index)}
                          title={surligne ? "Retirer le surlignage" : "Surligner ce paragraphe"}
                        >
                          <Highlighter className="size-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                Commentaires ({commentaires.filter((c) => !c.resolu).length} ouvert(s) sur{" "}
                {commentaires.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {commentaires.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucun commentaire pour l&apos;instant.
                </p>
              ) : (
                commentaires.map((c) => (
                  <div key={c.id} className="rounded-lg border p-2.5">
                    <div className="flex items-start gap-2">
                      <Badge variant={c.resolu ? "success" : "warning"} className="mt-0.5 shrink-0">
                        {c.numero}
                      </Badge>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className={cn("text-sm text-muted-foreground", c.resolu && "line-through")}>
                          {c.texte}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.categorie && (
                            <Badge variant="outline" className="text-[10px]">
                              {LIBELLES_CATEGORIE_COMMENTAIRE[c.categorie]}
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={() => basculerResolution(c)}
                            className="text-[11px] text-primary hover:underline"
                          >
                            {c.resolu ? "Rouvrir" : "Marquer résolu"}
                          </button>
                        </div>
                      </div>
                    </div>
                    <FilCommentaire
                      commentaireMargeId={c.id}
                      documentId={document.id}
                      role="encadrant"
                      reponses={reponses.filter((r) => r.commentaireMargeId === c.id)}
                      onReponseAjoutee={(r) => setReponses((prev) => [...prev, r])}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="size-4 text-primary" />
                Capture de l&apos;écart
              </CardTitle>
              <CardDescription>
                Préférences déduites de vos corrections (Diff Engine). Elles ne s&apos;appliquent
                qu&apos;après votre validation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {regles.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucune règle apprise pour le moment.
                </p>
              ) : (
                regles.map((r) => (
                  <div key={r.id} className="space-y-1.5">
                    <p className="text-xs leading-snug">{r.regle}</p>
                    <div className="flex items-center gap-2">
                      <Progress value={r.confiance} className="h-1.5 flex-1" />
                      <span className="text-[11px] text-muted-foreground">{r.confiance}%</span>
                    </div>
                  </div>
                ))
              )}
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/encadrant/profil?onglet=regles">
                  <CheckCircle2 className="size-4" />
                  Gérer les règles apprises
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
