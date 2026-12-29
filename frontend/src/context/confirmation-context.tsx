"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface DemandeConfirmation {
  titre: string;
  description: string;
  // Verbe de l'action (« Supprimer », « Remplacer »...).
  action: string;
  // Texte du bouton de refus (« Annuler » par défaut).
  refus?: string;
  // Vrai pour une action qui supprime ou remplace des données.
  destructive?: boolean;
}

type Confirmer = (demande: DemandeConfirmation) => Promise<boolean>;

const ConfirmationContext = React.createContext<Confirmer | null>(null);

/**
 * Remplace `window.confirm` : `await confirmer({...})` ouvre une modale et renvoie vrai si
 * l'utilisateur valide, faux s'il annule, ferme la modale ou appuie sur Échap.
 */
export function ConfirmationProvider({ children }: { children: React.ReactNode }) {
  const [demande, setDemande] = React.useState<DemandeConfirmation | null>(null);
  const [ouvert, setOuvert] = React.useState(false);
  const resoudre = React.useRef<((v: boolean) => void) | null>(null);
  const annuler = React.useRef<HTMLButtonElement>(null);

  const confirmer = React.useCallback<Confirmer>((d) => {
    resoudre.current?.(false); // une demande restée ouverte vaut refus
    setDemande(d);
    setOuvert(true);
    return new Promise((resolve) => {
      resoudre.current = resolve;
    });
  }, []);

  const repondre = (valeur: boolean) => {
    setOuvert(false);
    resoudre.current?.(valeur);
    resoudre.current = null;
  };

  return (
    <ConfirmationContext.Provider value={confirmer}>
      {children}
      <Dialog open={ouvert} onOpenChange={(v) => !v && repondre(false)}>
        <DialogContent
          role="alertdialog"
          showCloseButton={false}
          // Le focus part sur « Annuler » : Entrée ne déclenche pas une suppression par erreur.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            annuler.current?.focus();
          }}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{demande?.titre}</DialogTitle>
            <DialogDescription>{demande?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button ref={annuler} variant="outline" onClick={() => repondre(false)}>
              {demande?.refus ?? "Annuler"}
            </Button>
            <Button
              variant={demande?.destructive ? "destructive" : "default"}
              onClick={() => repondre(true)}
            >
              {demande?.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmationContext.Provider>
  );
}

export function useConfirmation(): Confirmer {
  const confirmer = React.useContext(ConfirmationContext);
  if (!confirmer) throw new Error("useConfirmation doit être utilisé dans ConfirmationProvider.");
  return confirmer;
}
