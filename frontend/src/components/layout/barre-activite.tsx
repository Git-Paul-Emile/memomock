"use client";

import { Loader2 } from "lucide-react";

import { useOperationsEnCours } from "@/lib/activite";

/**
 * Retour visuel global des opérations en cours (voir `lib/activite.ts`) : barre de progression
 * en haut de l'écran pour tout échange avec le serveur, et pastille libellée pour les
 * traitements longs (analyse IA, lecture d'un fichier).
 */
export function BarreActivite() {
  const operations = useOperationsEnCours();
  const actif = operations.length > 0;
  const libelle = [...operations].reverse().find((o) => o.libelle)?.libelle;

  return (
    <>
      <div
        role="progressbar"
        aria-label="Opération en cours"
        aria-hidden={!actif}
        data-actif={actif}
        className="barre-activite"
      />
      {libelle && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm shadow-lg"
        >
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
          <span className="truncate">{libelle}</span>
        </div>
      )}
    </>
  );
}
