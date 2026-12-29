import { ApercuGarde } from "@/components/document/apercu-garde";
import { MODELES_GARDE, type ChampGarde } from "@/lib/document-depart/page-garde";
import { cn } from "@/lib/utils";
import type { DecorGarde, ModelePageGarde, PageGarde } from "@/types";

/** Choix d'un modèle de page de garde, chacun avec son aperçu. */
export function ChoixModele({
  valeur,
  garde,
  decor,
  textes,
  onChange,
}: {
  valeur: ModelePageGarde;
  garde: Pick<PageGarde, "enTete">;
  decor?: DecorGarde;
  textes: Record<ChampGarde, string>;
  onChange: (modele: ModelePageGarde) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Modèle</legend>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {MODELES_GARDE.map((m) => (
          <label
            key={m.id}
            className={cn(
              "cursor-pointer space-y-2 rounded-md border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              valeur === m.id && "border-primary bg-accent"
            )}
          >
            <span className="flex items-start gap-2">
              <input
                type="radio"
                name="modele"
                value={m.id}
                checked={valeur === m.id}
                onChange={() => onChange(m.id)}
                className="mt-1 accent-[var(--primary)]"
              />
              <span>
                <span className="block text-sm font-medium">{m.nom}</span>
                <span className="block text-xs text-muted-foreground">{m.description}</span>
              </span>
            </span>
            <span aria-hidden="true" className="block">
              <ApercuGarde modele={m} garde={garde} decor={decor} textes={textes} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
