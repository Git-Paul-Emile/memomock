"use client";

import type { UseFormReturn } from "react-hook-form";
import { z } from "zod";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const schemaEtudiant = z.object({
  prenom: z.string().trim().min(1, "Prénom requis").max(80),
  nom: z.string().trim().min(1, "Nom requis").max(80),
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
});
export type SaisieEtudiant = z.infer<typeof schemaEtudiant>;

const CHAMPS: { cle: keyof SaisieEtudiant; libelle: string; type: string }[] = [
  { cle: "prenom", libelle: "Prénom", type: "text" },
  { cle: "nom", libelle: "Nom", type: "text" },
  { cle: "email", libelle: "E-mail", type: "email" },
];

/** Champs communs à l'ajout et à la modification d'un étudiant. */
export function ChampsEtudiant({
  form,
  prefixe,
}: {
  form: UseFormReturn<SaisieEtudiant>;
  prefixe: string;
}) {
  const { errors } = form.formState;
  return CHAMPS.map(({ cle, libelle, type }) => {
    const id = `${prefixe}-${cle}`;
    return (
      <div key={cle} className="space-y-2">
        <Label htmlFor={id}>{libelle}</Label>
        <Input
          id={id}
          type={type}
          autoComplete="off"
          aria-invalid={Boolean(errors[cle])}
          aria-describedby={errors[cle] ? `${id}-erreur` : undefined}
          {...form.register(cle)}
        />
        {errors[cle] && (
          <p id={`${id}-erreur`} className="text-xs text-destructive">
            {errors[cle]?.message}
          </p>
        )}
      </div>
    );
  });
}
