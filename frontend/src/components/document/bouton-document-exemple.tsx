"use client";

import * as React from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useEncadrant } from "@/context/auth-context";
import { contenuDocument, profilExemple } from "@/lib/document-depart/contenu";
import { anneeAcademique } from "@/lib/document-depart/page-garde";
import { creerDocx } from "@/lib/document-depart/word";
import { telecharger } from "@/lib/stockage-fichiers";
import type { ProfilPedagogique } from "@/types";

/** Document de départ que recevront les étudiants, avec des informations d'exemple. */
export function BoutonDocumentExemple({ profil }: { profil: ProfilPedagogique }) {
  const encadrant = useEncadrant();
  const [envoi, setEnvoi] = React.useState(false);

  async function creer() {
    setEnvoi(true);
    try {
      const complet = profilExemple(profil);
      const blob = await creerDocx({
        profil: complet,
        plan: contenuDocument(complet),
        garde: {
          modele: "classique",
          etablissement: "Établissement de l'étudiant",
          departement: "",
          formateur: `${encadrant.prenom} ${encadrant.nom}`,
          annee: anneeAcademique(),
        },
        identite: {
          auteur: "Prénom et nom de l'étudiant",
          theme: "Thème choisi par l'étudiant",
          niveau: profil.niveau,
          filiere: profil.filiere,
        },
      });
      telecharger(blob, "exemple-document-de-depart.docx");
    } catch {
      toast.error("Le document n'a pas pu être créé. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Button
      variant="outline"
      onClick={creer}
      disabled={envoi}
      title="Document Word que vos étudiants recevront, selon le profil enregistré"
    >
      {envoi ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
      Document de départ
    </Button>
  );
}
