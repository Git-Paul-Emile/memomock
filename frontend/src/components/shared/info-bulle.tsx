"use client";

import * as React from "react";
import { Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Icône d'information dont le détail s'affiche au survol, au focus clavier et au toucher (Radix
 * n'ouvre pas les infobulles au toucher : l'ouverture au clic est donc gérée ici).
 */
export function InfoBulle({ sujet, children }: { sujet: string; children: React.ReactNode }) {
  const [ouvert, setOuvert] = React.useState(false);
  return (
    <Tooltip open={ouvert} onOpenChange={setOuvert}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Informations : ${sujet}`}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            // Sans cela, Radix referme l'infobulle au clic.
            e.preventDefault();
            setOuvert(true);
          }}
        >
          <Info className="size-4" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{children}</TooltipContent>
    </Tooltip>
  );
}
