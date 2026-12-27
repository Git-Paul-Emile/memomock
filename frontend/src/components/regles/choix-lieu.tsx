"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { estPageHabituelle, pageAutorisee } from "@/lib/analyse/cibles";
import type { CiblePage } from "@/lib/pages/bibliotheque";
import { idLivrable } from "@/lib/regles/profil";
import type { LieuVerification, OptionRegle } from "@/types";

type Mode = "habituelles" | "toutes" | "pages";

/** Choix des pages où une option standard est vérifiée. */
export function ChoixLieu({
  id,
  option,
  lieu,
  pages,
  disabled,
  onChange,
}: {
  id: string;
  option: OptionRegle;
  lieu: LieuVerification | null | undefined;
  pages: CiblePage[];
  disabled?: boolean;
  onChange: (lieu: LieuVerification | null) => void;
}) {
  const proposees = pages.filter((p) => pageAutorisee(option, idLivrable(p)));
  const mode: Mode = Array.isArray(lieu) ? "pages" : (lieu ?? "habituelles");
  const cochees = new Set(Array.isArray(lieu) ? lieu : []);
  const habituelles = proposees.filter((p) => estPageHabituelle(option, p));
  const nomsHabituels = habituelles.map((p) => p.titre).join(", ");

  function changerMode(m: Mode) {
    onChange(m === "habituelles" ? null : m === "toutes" ? "toutes" : habituelles.map(idLivrable));
  }

  function basculer(page: string, coche: boolean) {
    const suivantes = new Set(cochees);
    if (coche) suivantes.add(page);
    else suivantes.delete(page);
    onChange(proposees.map(idLivrable).filter((p) => suivantes.has(p)));
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        Où vérifier
      </Label>
      <Select value={mode} disabled={disabled} onValueChange={(v) => changerMode(v as Mode)}>
        <SelectTrigger id={id} size="sm" className="min-w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="habituelles">Pages rédigées</SelectItem>
          <SelectItem value="toutes">Toutes les pages</SelectItem>
          <SelectItem value="pages">Pages précises</SelectItem>
        </SelectContent>
      </Select>
      {mode === "habituelles" && nomsHabituels && (
        <p className="text-xs text-muted-foreground">{nomsHabituels}</p>
      )}
      {mode === "pages" && (
        <ul
          className="grid gap-x-4 gap-y-2 pt-1 sm:grid-cols-2"
          aria-label={`Pages où vérifier « ${option.libelle} »`}
        >
          {proposees.map((p) => {
            const page = idLivrable(p);
            return (
              <li key={page} className="flex items-center gap-2">
                <Checkbox
                  id={`${id}-${page}`}
                  checked={cochees.has(page)}
                  disabled={disabled}
                  onCheckedChange={(v) => basculer(page, v === true)}
                />
                <Label htmlFor={`${id}-${page}`} className="cursor-pointer text-sm font-normal">
                  {p.titre}
                </Label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
