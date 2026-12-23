import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Champ de texte d'un dialogue de règle : libellé, aide et message d'erreur associés. */
export function ChampTexte({
  id,
  label,
  valeur,
  onChange,
  max,
  lignes,
  placeholder,
  aide,
  erreur,
}: {
  id: string;
  label: string;
  valeur: string;
  onChange: (valeur: string) => void;
  max: number;
  lignes?: number;
  placeholder?: string;
  aide?: React.ReactNode;
  erreur?: string | null;
}) {
  const communs = {
    id,
    value: valeur,
    maxLength: max,
    placeholder,
    "aria-invalid": Boolean(erreur),
    "aria-describedby": aide ? `${id}-aide` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
  };
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {lignes ? <Textarea rows={lignes} {...communs} /> : <Input {...communs} />}
      {aide && (
        <p id={`${id}-aide`} className="text-xs text-muted-foreground">
          {aide}
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}
