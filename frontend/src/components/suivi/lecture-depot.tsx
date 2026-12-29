"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Info, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConfirmation } from "@/context/confirmation-context";
import { useApiResource } from "@/hooks/use-api-resource";
import { useInvalidation } from "@/hooks/use-donnees";
import { apiFind, apiGet } from "@/lib/api";
import {
  ajouterCommentaire,
  estATraiter,
  modifierCommentaire,
  partiesALire,
  positionDans,
  supprimerCommentaire,
  type Passage,
} from "@/lib/commentaires";
import { avecChapitres, nomLivrable } from "@/lib/regles/profil";
import { formatDateTime } from "@/lib/utils";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type Commentaire,
  type ContenuDepot,
  type Depot,
  type EtatLivrable,
  type ProfilPedagogique,
} from "@/types";

import { DialogueCommentaire } from "./dialogue-commentaire";
import { TexteCommentable } from "./texte-commentable";

type Saisie = { passage: Passage } | { commentaire: Commentaire };

/**
 * Texte d'une version, partie par partie, avec les commentaires de l'encadreur sur leurs passages.
 * `encadrantId` : renseigné pour l'encadreur, qui peut alors commenter la version courante.
 */
export function LectureDepot({
  depotId,
  etudiantAutorise,
  livrableInitial,
  encadrantId,
  retour,
}: {
  depotId: string;
  etudiantAutorise: (etudiantId: string) => boolean;
  livrableInitial: string | null;
  encadrantId?: string;
  retour: { href: string; libelle: string };
}) {
  const invalider = useInvalidation();
  const confirmer = useConfirmation();
  const [choix, setChoix] = React.useState(livrableInitial);
  const [saisie, setSaisie] = React.useState<Saisie | null>(null);
  const { data, isLoading, error } = useApiResource(["texte", depotId], async () => {
    const depot = await apiGet<Depot>("depots", depotId);
    if (!etudiantAutorise(depot.etudiantId))
      throw new Error("Vous n'avez pas accès à ce document.");
    const { etudiantId } = depot;
    const [profil, contenu, analyse, commentaires, etats] = await Promise.all([
      apiGet<ProfilPedagogique>("profils", depot.profilId),
      apiGet<ContenuDepot>("contenus-depots", depot.id),
      depot.analyseId ? apiGet<Analyse>("analyses", depot.analyseId).catch(() => null) : null,
      apiFind<Commentaire>("commentaires", { etudiantId }),
      apiFind<EtatLivrable>("etats-livrables", { etudiantId }),
    ]);
    return {
      depot,
      // Les chapitres tels qu'ils étaient au moment du dépôt.
      profil: avecChapitres(profil, depot.parties ?? []),
      texte: contenu.texte,
      sections: analyse?.sections ?? [],
      commentaires,
      etats,
    };
  });

  const pret = Boolean(data);
  React.useEffect(() => {
    // Lien vers un passage : le texte n'était pas encore affiché quand la page s'est ouverte.
    if (pret && window.location.hash)
      document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
  }, [pret]);

  if (isLoading) return <Chargement />;
  if (error || !data)
    return <p className="text-sm text-destructive">{error ?? "Document introuvable."}</p>;
  const { depot, profil, texte, etats } = data;

  const parties = partiesALire(
    depot,
    texte.length,
    data.sections,
    profil.livrables.map((l) => l.id)
  );
  const partie = parties.find((p) => p.livrableId === choix) ?? parties[0];
  const { livrableId } = partie;
  const deLaVersion = data.commentaires.flatMap((commentaire) => {
    const position = positionDans(commentaire, depot.id);
    return position ? [{ commentaire, position }] : [];
  });
  const visibles = deLaVersion
    .filter(({ commentaire }) => commentaire.livrableId === livrableId)
    .sort((a, b) => a.position.debut - b.position.debut)
    .map((c, i) => ({
      ...c,
      numero: i + 1,
      // Dans une ancienne version, le commentaire est affiché pour mémoire.
      aTraiter: c.commentaire.position?.depotId === depot.id && estATraiter(c.commentaire, etats),
    }));
  const etat = etats.find((e) => e.livrableId === livrableId);
  const courante = etat?.depotId === depot.id && etat.etat !== "a_deposer";
  const commentable = Boolean(encadrantId) && courante;

  async function supprimer(commentaire: Commentaire) {
    const ok = await confirmer({
      titre: "Supprimer ce commentaire ?",
      description: "L'étudiant ne le verra plus. Le livrable retrouve l'état donné par l'IA.",
      action: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    try {
      await supprimerCommentaire(commentaire.id);
      toast.success("Commentaire supprimé.");
    } catch {
      toast.error("Le commentaire n'a pas été supprimé. Réessayez.");
    }
    await invalider();
  }

  async function enregistrer(texteSaisi: string) {
    if (!saisie) return;
    if ("commentaire" in saisie) {
      await modifierCommentaire(saisie.commentaire.id, texteSaisi);
      toast.success("Commentaire modifié.");
    } else {
      await ajouterCommentaire({
        encadrantId: encadrantId!,
        depot,
        livrableId,
        texteDepot: texte,
        passage: saisie.passage,
        texte: texteSaisi,
      });
      toast.success("Commentaire ajouté : le livrable est « À revoir ».");
    }
    await invalider();
  }

  return (
    <div>
      {saisie && (
        <DialogueCommentaire
          passage={
            "commentaire" in saisie
              ? saisie.commentaire.passage
              : texte.slice(saisie.passage.debut, saisie.passage.fin)
          }
          texteInitial={"commentaire" in saisie ? saisie.commentaire.texte : ""}
          enregistrer={enregistrer}
          onFermer={() => setSaisie(null)}
        />
      )}
      <Button variant="ghost" size="sm" className="mb-2 -ml-2" asChild>
        <Link href={retour.href}>
          <ArrowLeft className="size-4" />
          {retour.libelle}
        </Link>
      </Button>
      <PageHeader
        title={`Texte de la version ${depot.numero}`}
        description={`${nomLivrable(profil, livrableId)} · ${depot.nomFichier} · ${formatDateTime(depot.createdAt)}`}
      />
      <div className="mb-4 flex gap-2 rounded-md border bg-muted/40 p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          {!courante
            ? "Ce n'est pas la version courante de cette partie : elle est affichée pour mémoire."
            : encadrantId
              ? "Sélectionnez un passage pour le commenter."
              : "Les passages surlignés ont un commentaire de votre encadreur."}{" "}
          Texte seul, sans la mise en page de Word.
        </p>
      </div>
      {parties.length > 1 && (
        <div className="mb-4 space-y-2 sm:max-w-md">
          <Label htmlFor="partie">Partie à lire</Label>
          <Select value={livrableId} onValueChange={setChoix}>
            <SelectTrigger id="partie" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {parties.map((p) => {
                const n = deLaVersion.filter(
                  (c) => c.commentaire.livrableId === p.livrableId
                ).length;
                return (
                  <SelectItem key={p.livrableId} value={p.livrableId}>
                    {nomLivrable(profil, p.livrableId)}
                    {n > 0 && ` (${n} commentaire${n > 1 ? "s" : ""})`}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {livrableId === LIVRABLE_DOCUMENT && encadrantId && (
            <p className="text-xs text-muted-foreground">
              Pour qu&apos;un commentaire porte sur un chapitre ou une page, choisissez-le dans la
              liste.
            </p>
          )}
        </div>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TexteCommentable
          key={livrableId}
          texte={texte}
          partie={partie}
          marques={visibles.map(({ commentaire, position, numero, aTraiter }) => ({
            id: commentaire.id,
            debut: position.debut,
            fin: position.fin,
            numero,
            aTraiter,
          }))}
          onCommenter={commentable ? (passage) => setSaisie({ passage }) : undefined}
        />
        <section aria-labelledby="titre-commentaires" className="space-y-3 lg:sticky lg:top-20">
          <h2 id="titre-commentaires" className="text-sm font-semibold">
            Commentaires de l&apos;encadreur ({visibles.length})
          </h2>
          {visibles.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucun commentaire sur cette partie.</p>
          )}
          <ol className="space-y-3">
            {visibles.map(({ commentaire, numero, aTraiter }) => (
              <li
                key={commentaire.id}
                id={`commentaire-${commentaire.id}`}
                className="scroll-mt-24 space-y-2 rounded-md border bg-card p-3 text-sm target:ring-2 target:ring-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Commentaire {numero}</span>
                  <Badge variant={aTraiter ? "warning" : "outline"}>
                    {aTraiter
                      ? "À traiter"
                      : commentaire.position
                        ? "Reporté sur la version suivante"
                        : "Passage modifié depuis"}
                  </Badge>
                </div>
                <a
                  href={`#passage-${commentaire.id}`}
                  className="line-clamp-2 border-l-2 pl-2 text-muted-foreground italic hover:underline"
                >
                  {commentaire.passage.replace(/^## /gm, "")}
                </a>
                <p className="break-words whitespace-pre-line">{commentaire.texte}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {`Version ${commentaire.version} · ${formatDateTime(commentaire.createdAt)}`}
                  </p>
                  {encadrantId && aTraiter && (
                    <div className="flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Modifier le commentaire ${numero}`}
                        onClick={() => setSaisie({ commentaire })}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Supprimer le commentaire ${numero}`}
                        onClick={() => supprimer(commentaire)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
