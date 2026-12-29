"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Info, MapPin } from "lucide-react";

import { Chargement } from "@/components/shared/chargement";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionsCommentaire } from "@/hooks/use-actions-commentaire";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiFind, apiGet } from "@/lib/api";
import {
  ajouterCommentaire,
  chargerCommentaires,
  partiesALire,
  positionDans,
} from "@/lib/commentaires";
import { avecChapitres, nomLivrable } from "@/lib/regles/profil";
import { formatDateTime } from "@/lib/utils";
import {
  LIVRABLE_DOCUMENT,
  type Analyse,
  type ContenuDepot,
  type Depot,
  type EtatLivrable,
  type ProfilPedagogique,
} from "@/types";

import { FilCommentaire } from "./fil-commentaire";
import { TexteCommentable } from "./texte-commentable";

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
  const { dialogue, ...actions } = useActionsCommentaire();
  const [choix, setChoix] = React.useState(livrableInitial);
  const { data, isLoading, error } = useApiResource(["texte", depotId], async () => {
    const depot = await apiGet<Depot>("depots", depotId);
    if (!etudiantAutorise(depot.etudiantId))
      throw new Error("Vous n'avez pas accès à ce document.");
    const { etudiantId } = depot;
    const [profil, contenu, analyse, commentaires, etats] = await Promise.all([
      apiGet<ProfilPedagogique>("profils", depot.profilId),
      apiGet<ContenuDepot>("contenus-depots", depot.id),
      depot.analyseId ? apiGet<Analyse>("analyses", depot.analyseId).catch(() => null) : null,
      chargerCommentaires(etudiantId),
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
  const estCourante = (id: string) =>
    etats.some((e) => e.livrableId === id && e.depotId === depot.id && e.etat !== "a_deposer");
  const courante = estCourante(livrableId);
  const deLaVersion = data.commentaires.flatMap((commentaire) => {
    const position = positionDans(commentaire, depot.id);
    // Passage introuvable dans la version courante : le commentaire y reste affiché, sans repère.
    const sansRepere = !commentaire.position && estCourante(commentaire.livrableId);
    return position || sansRepere ? [{ commentaire, position }] : [];
  });
  const visibles = deLaVersion
    .filter(({ commentaire }) => commentaire.livrableId === livrableId)
    .sort((a, b) => (a.position?.debut ?? Infinity) - (b.position?.debut ?? Infinity) || 0)
    .map((c, i) => ({ ...c, numero: i + 1 }));

  return (
    <div>
      {dialogue}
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
          marques={visibles.flatMap(({ commentaire, position, numero }) =>
            position
              ? [
                  {
                    id: commentaire.id,
                    debut: position.debut,
                    fin: position.fin,
                    numero,
                    aTraiter: courante && commentaire.statut === "ouvert",
                  },
                ]
              : []
          )}
          onCommenter={
            encadrantId && courante
              ? (passage) =>
                  actions.demander(
                    {
                      titre: "Commenter ce passage",
                      description:
                        "L'étudiant verra ce commentaire sur le passage, et le livrable sera « À revoir ».",
                      passage: texte.slice(passage.debut, passage.fin),
                      libelle: "Commentaire",
                      action: "Enregistrer",
                      enregistrer: (saisi) =>
                        ajouterCommentaire({
                          encadrantId,
                          depot,
                          livrableId,
                          texteDepot: texte,
                          passage,
                          texte: saisi,
                        }),
                    },
                    "Commentaire ajouté : le livrable est « À revoir »."
                  )
              : undefined
          }
        />
        <section aria-labelledby="titre-commentaires" className="space-y-3 lg:sticky lg:top-20">
          <h2 id="titre-commentaires" className="text-sm font-semibold">
            Commentaires de l&apos;encadreur ({visibles.length})
          </h2>
          {visibles.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucun commentaire sur cette partie.</p>
          )}
          <ol className="space-y-3">
            {visibles.map(({ commentaire, position, numero }) => (
              <li
                key={commentaire.id}
                id={`commentaire-${commentaire.id}`}
                className="scroll-mt-24 rounded-md border bg-card p-3 target:ring-2 target:ring-ring"
              >
                <FilCommentaire
                  commentaire={commentaire}
                  titre={`Commentaire ${numero}`}
                  encadrant={Boolean(encadrantId)}
                  actions={actions}
                >
                  {position && (
                    <Button size="sm" variant="ghost" asChild>
                      <a href={`#passage-${commentaire.id}`}>
                        <MapPin className="size-4" />
                        Passage
                      </a>
                    </Button>
                  )}
                </FilCommentaire>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
