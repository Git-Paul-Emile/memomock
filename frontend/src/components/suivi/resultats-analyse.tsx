"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDashed, MapPin, MessageSquareText } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LIBELLES_STATUT_COMMENTAIRE } from "@/lib/commentaires";
import {
  LIBELLES_STATUT_REGLE,
  VARIANTE_STATUT_COMMENTAIRE,
  VARIANTE_STATUT_REGLE,
} from "@/lib/constants";
import { libelleRegleStandard, optionParId } from "@/lib/regles/bibliotheque";
import { livrablesSuivis } from "@/lib/regles/profil";
import { cn } from "@/lib/utils";
import {
  REGLE_CONTENU_PAGE,
  REGLE_PAGE,
  LIVRABLE_DOCUMENT,
  type Analyse,
  type Commentaire,
  type ProfilPedagogique,
  type ResultatRegle,
} from "@/types";

import { TexteSurligne } from "./texte-surligne";

const ICONES = {
  respectee: CheckCircle2,
  non_respectee: AlertTriangle,
  non_evaluee: CircleDashed,
};

function texteDuLivrable(
  analyse: Analyse,
  texte: string | null,
  livrableId: string
): string | null {
  if (!texte) return null;
  if (livrableId === LIVRABLE_DOCUMENT) return texte;
  const s = analyse.sections.find((x) => x.livrableId === livrableId && x.trouvee);
  return s ? texte.slice(s.debut, s.fin) : texte;
}

/** D'où vient le résultat : mesure exacte, détection automatique (confirmée ou non) ou IA. */
function OrigineResultat({ resultat }: { resultat: ResultatRegle }) {
  if (resultat.statut !== "non_respectee") return null;
  let libelle: string;
  let aide: string;
  if (resultat.confirmation === "confirmee_ia") {
    libelle = "Détection automatique confirmée par l'IA";
    aide = "Repérée par un contrôle automatique, puis confirmée par l'IA au vu du contexte.";
  } else if (resultat.confirmation === "non_confirmee") {
    libelle = "Détection automatique non confirmée";
    aide =
      "Repérée par un contrôle automatique ; l'IA n'a pas pu vérifier le contexte. Un faux positif est possible.";
  } else if (resultat.source === "gemini") {
    libelle = "Évaluée par l'IA";
    aide = "Jugement porté par l'IA sur le contenu du texte.";
  } else if (resultat.regleId.startsWith("PRE-") && !resultat.extrait) {
    libelle = "Mesure du fichier";
    aide = "Valeur lue ou mesurée dans le fichier déposé.";
  } else {
    libelle = "Contrôle automatique";
    aide = "Vérification automatique de la présence ou du contenu attendu.";
  }
  return (
    <p className="mt-1 text-xs text-muted-foreground" title={aide}>
      {libelle}
    </p>
  );
}

function LigneResultat({ resultat, texte }: { resultat: ResultatRegle; texte: string | null }) {
  const [voir, setVoir] = React.useState(false);
  const option = optionParId(resultat.regleId);
  const nomRegle = resultat.regle ?? (option && libelleRegleStandard(option.regle));
  const Icone = ICONES[resultat.statut];
  return (
    <li className="rounded-md border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Icone
            className={cn(
              "mt-0.5 size-4 shrink-0",
              resultat.statut === "respectee" && "text-success",
              resultat.statut === "non_respectee" && "text-destructive",
              resultat.statut === "non_evaluee" && "text-muted-foreground"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {resultat.regleId === REGLE_PAGE
                ? "Page attendue"
                : (resultat.libelle ?? option?.libelle ?? resultat.regleId)}
            </p>
            <p className="text-xs text-muted-foreground">
              {resultat.regleId === REGLE_PAGE
                ? "Pages standard"
                : resultat.regleId === REGLE_CONTENU_PAGE
                  ? nomRegle
                  : nomRegle && `Règle « ${nomRegle} »`}
            </p>
            <OrigineResultat resultat={resultat} />
          </div>
        </div>
        <Badge variant={VARIANTE_STATUT_REGLE[resultat.statut]}>
          {LIBELLES_STATUT_REGLE[resultat.statut]}
        </Badge>
      </div>

      {resultat.statut === "non_respectee" ? (
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
          <dt className="font-medium text-muted-foreground">Erreur</dt>
          <dd>{resultat.erreur ?? "—"}</dd>
          {(resultat.extrait || resultat.emplacement) && (
            <>
              <dt className="font-medium text-muted-foreground">Emplacement</dt>
              <dd className="space-y-2">
                {resultat.emplacement && <p>{resultat.emplacement}</p>}
                {resultat.extrait && (
                  <>
                    <p className="italic">« {resultat.extrait} »</p>
                    {texte && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setVoir((v) => !v)}
                        aria-expanded={voir}
                      >
                        <MapPin className="size-4" />
                        {voir ? "Masquer dans le texte" : "Voir dans le texte"}
                      </Button>
                    )}
                    {voir && texte && <TexteSurligne texte={texte} extrait={resultat.extrait} />}
                  </>
                )}
              </dd>
            </>
          )}
          <dt className="font-medium text-muted-foreground">Explication</dt>
          <dd>{resultat.explication ?? "—"}</dd>
          <dt className="font-medium text-muted-foreground">Recommandation</dt>
          <dd>{resultat.recommandation ?? "—"}</dd>
        </dl>
      ) : (
        resultat.explication && (
          <p className="mt-2 text-sm text-muted-foreground">{resultat.explication}</p>
        )
      )}
    </li>
  );
}

/** Remarque de l'encadreur, présentée à côté des erreurs relevées par l'IA. */
function LigneCommentaire({
  commentaire,
  lienTexte,
}: {
  commentaire: Commentaire;
  lienTexte: string;
}) {
  return (
    <li className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">
          <MessageSquareText className="size-4 shrink-0 text-primary" aria-hidden="true" />
          Commentaire
        </p>
        <span className="flex gap-1">
          <Badge variant="outline">Encadreur</Badge>
          <Badge variant={VARIANTE_STATUT_COMMENTAIRE[commentaire.statut]}>
            {LIBELLES_STATUT_COMMENTAIRE[commentaire.statut]}
          </Badge>
        </span>
      </div>
      <p className="line-clamp-3 text-muted-foreground italic">
        « {commentaire.passage.replace(/^## /gm, "")} »
      </p>
      <p className="break-words whitespace-pre-line">{commentaire.texte}</p>
      <Button variant="outline" size="sm" asChild>
        <Link
          href={`${lienTexte}?livrable=${encodeURIComponent(commentaire.livrableId)}#passage-${commentaire.id}`}
        >
          <MapPin className="size-4" />
          Voir dans le texte
        </Link>
      </Button>
    </li>
  );
}

/**
 * Résultats d'une analyse, regroupés par livrable : règle évaluée, erreur, emplacement
 * (surligné en rouge dans le texte), explication et recommandation (MVP, 1.B.3).
 */
export function ResultatsAnalyse({
  analyse,
  profil,
  texte,
  commentaires,
  lienTexte,
  livrableActif,
}: {
  analyse: Analyse;
  profil: ProfilPedagogique;
  texte: string | null;
  // Commentaires de l'encadreur sur la version analysée.
  commentaires: Commentaire[];
  lienTexte: string;
  livrableActif?: string | null;
}) {
  const [filtre, setFiltre] = React.useState<"problemes" | "tout">("problemes");
  const ordre = livrablesSuivis(profil);
  const livrableIds = [
    ...new Set([...analyse.resultats, ...commentaires].map((r) => r.livrableId)),
  ].sort((a, b) => ordre.findIndex((l) => l.id === a) - ordre.findIndex((l) => l.id === b));
  const nomDe = (id: string) =>
    ordre.find((l) => l.id === id)?.nom ?? optionParId(id)?.libelle ?? id;

  React.useEffect(() => {
    if (livrableActif)
      document.getElementById(`livrable-${livrableActif}`)?.scrollIntoView({ block: "start" });
  }, [livrableActif]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les résultats">
        <Button
          size="sm"
          variant={filtre === "problemes" ? "default" : "outline"}
          onClick={() => setFiltre("problemes")}
        >
          Points à corriger
        </Button>
        <Button
          size="sm"
          variant={filtre === "tout" ? "default" : "outline"}
          onClick={() => setFiltre("tout")}
        >
          Toutes les règles évaluées
        </Button>
      </div>
      {livrableIds.map((livrableId) => {
        const tous = analyse.resultats.filter((r) => r.livrableId === livrableId);
        const visibles =
          filtre === "tout" ? tous : tous.filter((r) => r.statut === "non_respectee");
        const remarques = commentaires.filter((c) => c.livrableId === livrableId);
        const nbEnAttente = tous.filter((r) => r.enAttenteIa).length;
        const nbErreurs = tous.filter((r) => r.statut === "non_respectee").length;
        return (
          <Card
            key={livrableId}
            id={`livrable-${livrableId}`}
            className={cn("scroll-mt-20", livrableActif === livrableId && "ring-2 ring-primary")}
          >
            <CardHeader>
              <CardTitle className="text-base">{nomDe(livrableId)}</CardTitle>
              <CardDescription>
                {nbErreurs === 0
                  ? "Aucune règle enfreinte."
                  : `${nbErreurs} point${nbErreurs > 1 ? "s" : ""} à corriger.`}{" "}
                {tous.length} résultat{tous.length > 1 ? "s" : ""} au total.
                {remarques.length > 0 &&
                  ` ${remarques.length} commentaire${remarques.length > 1 ? "s" : ""} de l'encadreur.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {remarques.length > 0 && (
                <ul className="space-y-3">
                  {remarques.map((c) => (
                    <LigneCommentaire key={c.id} commentaire={c} lienTexte={lienTexte} />
                  ))}
                </ul>
              )}
              {visibles.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {nbEnAttente > 0
                    ? `Aucune erreur relevée pour l'instant, mais ${nbEnAttente} contrôle${nbEnAttente > 1 ? "s restent" : " reste"} à faire par l'IA.`
                    : "L'analyse n'a rien relevé dans cette partie."}
                </p>
              ) : (
                <ul className="space-y-3">
                  {visibles.map((r, i) => (
                    <LigneResultat
                      key={`${r.regleId}-${i}`}
                      resultat={r}
                      texte={texteDuLivrable(analyse, texte, livrableId)}
                    />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
