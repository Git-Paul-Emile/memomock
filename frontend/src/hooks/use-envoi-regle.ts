"use client";

import * as React from "react";

import { RegleError } from "@/lib/regles/service";

/** Envoi d'un dialogue de « Mes règles » : état d'attente et erreur rattachée à son champ. */
export function useEnvoiRegle(action: () => Promise<void>) {
  const [erreur, setErreur] = React.useState<RegleError | null>(null);
  const [envoi, setEnvoi] = React.useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await action();
    } catch (err) {
      setErreur(
        err instanceof RegleError ? err : new RegleError("Enregistrement impossible. Réessayez.")
      );
    } finally {
      setEnvoi(false);
    }
  }

  const erreurDe = (champ: RegleError["champ"]) =>
    erreur && erreur.champ === champ ? erreur.message : null;

  return { envoi, envoyer, erreurDe };
}
