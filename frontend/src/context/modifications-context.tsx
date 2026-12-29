"use client";

/**
 * Prévient avant de perdre une saisie non enregistrée : lien, onglet, bouton « Retour » du
 * navigateur, déconnexion. Une page signale son état avec `useModifications(modifie)`.
 */

import * as React from "react";
import { useRouter } from "next/navigation";

import { useConfirmation } from "@/context/confirmation-context";
import { useAvertissementFermeture } from "@/hooks/use-avertissement-fermeture";

interface Modifications {
  signaler: (cle: string, modifie: boolean) => void;
  quitter: () => Promise<boolean>;
}

const ModificationsContext = React.createContext<Modifications | null>(null);

/** Marque l'étape ajoutée à l'historique du navigateur pour retenir le bouton « Retour ». */
const ETAPE = "memoRetenue";

/** Lien suivi dans le même onglet et qui change de page ; null sinon. */
function lienQuittant(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const lien = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
  if (!lien || lien.target === "_blank" || lien.hasAttribute("download")) return null;
  const { origin, pathname, search } = window.location;
  const memePage = lien.pathname === pathname && lien.search === search;
  return lien.origin === origin && !memePage ? lien : null;
}

export function ModificationsProvider({ children }: { children: React.ReactNode }) {
  const confirmer = useConfirmation();
  const router = useRouter();
  const enCours = React.useRef(new Set<string>());

  const quitter = React.useCallback(async () => {
    if (enCours.current.size === 0) return true;
    const ok = await confirmer({
      titre: "Quitter sans enregistrer ?",
      description:
        "Vos modifications ne sont pas enregistrées. Si vous quittez, elles sont perdues.",
      action: "Quitter sans enregistrer",
      refus: "Rester et continuer",
      destructive: true,
    });
    if (ok) enCours.current.clear();
    return ok;
  }, [confirmer]);

  const signaler = React.useCallback((cle: string, modifie: boolean) => {
    if (!modifie) return void enCours.current.delete(cle);
    enCours.current.add(cle);
    // « Retour » reste ainsi sur la même page, le temps de poser la question.
    if (!window.history.state?.[ETAPE])
      window.history.pushState({ ...window.history.state, [ETAPE]: true }, "");
  }, []);

  React.useEffect(() => {
    const surClic = async (e: MouseEvent) => {
      const lien = enCours.current.size > 0 ? lienQuittant(e) : null;
      if (!lien) return;
      e.preventDefault();
      e.stopPropagation();
      const { href } = lien;
      if (!(await quitter())) return;
      // Le lien peut avoir disparu avec le menu du téléphone.
      if (lien.isConnected) lien.click();
      else router.push(href);
    };
    const surRetour = async () => {
      if (enCours.current.size === 0) return;
      if (await quitter()) window.history.back();
      else window.history.pushState({ ...window.history.state, [ETAPE]: true }, "");
    };
    // Phase de capture : avant que le lien de Next.js ne change de page.
    document.addEventListener("click", surClic, true);
    window.addEventListener("popstate", surRetour);
    return () => {
      document.removeEventListener("click", surClic, true);
      window.removeEventListener("popstate", surRetour);
    };
  }, [quitter, router]);

  const valeur = React.useMemo(() => ({ signaler, quitter }), [signaler, quitter]);
  return <ModificationsContext.Provider value={valeur}>{children}</ModificationsContext.Provider>;
}

function useContexte(): Modifications {
  const contexte = React.useContext(ModificationsContext);
  if (!contexte) throw new Error("ModificationsProvider est absent.");
  return contexte;
}

/** À appeler par un formulaire : vrai tant que sa saisie n'est pas enregistrée. */
export function useModifications(modifie: boolean) {
  const { signaler } = useContexte();
  const cle = React.useId();
  useAvertissementFermeture(modifie);
  React.useEffect(() => {
    signaler(cle, modifie);
    return () => signaler(cle, false);
  }, [signaler, cle, modifie]);
}

/** Demande s'il faut abandonner la saisie en cours ; vrai s'il n'y en a pas. */
export const useQuitter = () => useContexte().quitter;
