import type * as React from "react";
import { Check, Pencil, Reply, RotateCcw, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ActionsCommentaire } from "@/hooks/use-actions-commentaire";
import { LIBELLES_STATUT_COMMENTAIRE, estModifiable } from "@/lib/commentaires";
import { VARIANTE_STATUT_COMMENTAIRE } from "@/lib/constants";
import { cn, formatDateTime } from "@/lib/utils";
import type { Commentaire, EchangeCommentaire } from "@/types";

const LIBELLES_ECHANGE: Record<EchangeCommentaire["type"], string> = {
  reponse: "Réponse de l'étudiant",
  cloture: "Clos par l'encadreur",
  reouverture: "Rouvert par l'encadreur",
};

function Citation({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground">{titre}</p>
      <div className="mt-1 max-h-40 overflow-y-auto border-l-2 pl-2 break-words whitespace-pre-line">
        {children}
      </div>
    </div>
  );
}

const lisible = (passage: string) => passage.replace(/^## /gm, "");

/**
 * Un commentaire et toute sa vie : passage avant et après, réponses, décisions de l'encadreur.
 * `large` : passages côte à côte.
 */
export function FilCommentaire({
  commentaire: c,
  titre,
  encadrant,
  actions,
  large = false,
  children,
}: {
  commentaire: Commentaire;
  titre: React.ReactNode;
  encadrant: boolean;
  actions: ActionsCommentaire;
  large?: boolean;
  // Lien vers le passage dans le texte.
  children?: React.ReactNode;
}) {
  const modifie =
    c.position && c.position.passage.replace(/\s+/g, " ") !== c.passage.replace(/\s+/g, " ");
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium">{titre}</div>
        <Badge variant={VARIANTE_STATUT_COMMENTAIRE[c.statut]}>
          {LIBELLES_STATUT_COMMENTAIRE[c.statut]}
        </Badge>
      </div>
      <div className={cn("grid gap-3", large && "sm:grid-cols-2")}>
        <Citation titre={`Passage commenté (version ${c.version})`}>
          <span className="italic">{lisible(c.passage)}</span>
        </Citation>
        <Citation titre="Dans la dernière version">
          {modifie ? (
            <span className="italic">{lisible(c.position!.passage)}</span>
          ) : (
            <span className="text-muted-foreground">
              {c.position
                ? "Passage inchangé."
                : "Passage introuvable : supprimé, ou entièrement réécrit."}
            </span>
          )}
        </Citation>
      </div>
      <ol className="space-y-2">
        <li>
          <p className="text-xs text-muted-foreground">
            Commentaire de l&apos;encadreur · {formatDateTime(c.createdAt)}
          </p>
          <p className="break-words whitespace-pre-line">{c.texte}</p>
        </li>
        {c.echanges.map((e, i) => (
          <li key={i} className="border-t pt-2">
            <p className="text-xs text-muted-foreground">
              {LIBELLES_ECHANGE[e.type]}
              {e.version && `, version ${e.version}`} · {formatDateTime(e.date)}
            </p>
            {e.texte ? (
              <p className="break-words whitespace-pre-line">{e.texte}</p>
            ) : (
              e.type === "reponse" && <p>Correction faite.</p>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        {encadrant ? (
          <>
            {c.statut !== "clos" && (
              <Button size="sm" variant="outline" onClick={() => actions.clore(c)}>
                <Check className="size-4" />
                Clore
              </Button>
            )}
            {c.statut !== "ouvert" && (
              <Button size="sm" variant="outline" onClick={() => actions.rouvrir(c)}>
                <RotateCcw className="size-4" />
                Rouvrir
              </Button>
            )}
            {estModifiable(c) && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Modifier le commentaire"
                  onClick={() => actions.modifier(c)}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Supprimer le commentaire"
                  onClick={() => actions.supprimer(c)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </>
            )}
          </>
        ) : (
          c.statut === "ouvert" && (
            <Button size="sm" variant="outline" onClick={() => actions.repondre(c)}>
              <Reply className="size-4" />
              Répondre
            </Button>
          )
        )}
        {children}
      </div>
    </div>
  );
}
