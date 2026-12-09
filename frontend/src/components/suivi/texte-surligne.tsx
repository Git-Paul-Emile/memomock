"use client";

import * as React from "react";

import { localiser } from "@/lib/analyse/surlignage";

/**
 * Affiche un extrait du document en surlignant en rouge l'emplacement de l'erreur (MVP, point
 * 7.1). Le passage est centré dans une fenêtre de texte pour rester lisible.
 */
export function TexteSurligne({
  texte,
  extrait,
  contexte = 600,
}: {
  texte: string;
  extrait: string;
  contexte?: number;
}) {
  const position = localiser(texte, extrait);
  const marque = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    marque.current?.scrollIntoView({ block: "nearest" });
  }, [position?.debut]);

  if (!position) {
    return (
      <p className="text-xs text-muted-foreground">
        Emplacement exact introuvable dans le texte déposé.
      </p>
    );
  }
  const debut = Math.max(0, position.debut - contexte);
  const fin = Math.min(texte.length, position.fin + contexte);
  return (
    <div className="max-h-64 overflow-y-auto rounded-md border bg-muted/30 p-3 font-serif text-sm leading-relaxed whitespace-pre-wrap">
      {debut > 0 && "… "}
      {texte.slice(debut, position.debut).replace(/^## /gm, "")}
      <mark
        ref={marque}
        className="rounded-sm bg-destructive/15 px-0.5 text-destructive underline decoration-destructive decoration-2 underline-offset-2"
      >
        {texte.slice(position.debut, position.fin)}
      </mark>
      {texte.slice(position.fin, fin).replace(/^## /gm, "")}
      {fin < texte.length && " …"}
    </div>
  );
}
