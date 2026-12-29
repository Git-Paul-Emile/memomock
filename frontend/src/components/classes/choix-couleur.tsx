import { COULEURS } from "@/lib/document-depart/decor";

/** Couleurs proposées, ou n'importe quelle autre avec le sélecteur du navigateur. */
export function ChoixCouleur({
  id,
  libelle,
  valeur,
  onChange,
}: {
  id: string;
  libelle: string;
  valeur: string;
  onChange: (valeur: string) => void;
}) {
  const libre = !COULEURS.some((c) => c.valeur === valeur);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{libelle}</legend>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {COULEURS.map((c) => (
          <label key={c.valeur} className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name={id}
              value={c.valeur}
              checked={valeur === c.valeur}
              onChange={() => onChange(c.valeur)}
              className="accent-[var(--primary)]"
            />
            <span
              aria-hidden="true"
              className="size-3 rounded-sm"
              style={{ background: `#${c.valeur}` }}
            />
            {c.nom}
          </label>
        ))}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            id={`${id}-libre`}
            type="color"
            value={`#${valeur}`}
            onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())}
            className="h-8 w-10 cursor-pointer rounded-md border bg-background p-1"
          />
          {libre ? `Autre couleur : #${valeur}` : "Autre couleur"}
        </label>
      </div>
    </fieldset>
  );
}
