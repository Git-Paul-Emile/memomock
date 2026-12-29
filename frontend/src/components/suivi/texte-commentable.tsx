"use client";

import * as React from "react";
import { MessageSquarePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Passage } from "@/lib/commentaires";
import { cn } from "@/lib/utils";

/** Passage surligné, avec le numéro qui renvoie à son commentaire. */
export interface Marque extends Passage {
  id: string;
  numero: number;
  aTraiter: boolean;
}

/**
 * Positions, dans le texte déposé, de ce que l'utilisateur a sélectionné. Chaque morceau affiché
 * porte sa position d'origine (`data-debut`) : les titres et les numéros de commentaire n'ont donc
 * pas d'effet sur le calcul.
 */
export function passageSelectionne(conteneur: HTMLElement, plage: Range): Passage | null {
  let debut = Infinity;
  let fin = -1;
  for (const morceau of conteneur.querySelectorAll<HTMLElement>("[data-debut]")) {
    const noeud = morceau.firstChild;
    if (!noeud) continue;
    const longueur = noeud.textContent!.length;
    // Morceau entièrement après ou avant la sélection.
    if (plage.comparePoint(noeud, 0) > 0 || plage.comparePoint(noeud, longueur) < 0) continue;
    const d = noeud === plage.startContainer ? plage.startOffset : 0;
    const f = noeud === plage.endContainer ? plage.endOffset : longueur;
    if (f <= d) continue;
    const origine = Number(morceau.dataset.debut);
    debut = Math.min(debut, origine + d);
    fin = Math.max(fin, origine + f);
  }
  return fin > debut ? { debut, fin } : null;
}

/** Une ligne du texte, coupée aux limites des passages surlignés. */
function Ligne({ texte, debut, marques }: { texte: string; debut: number; marques: Marque[] }) {
  const fin = debut + texte.length;
  const visibles = marques.filter((m) => m.debut < fin && m.fin > debut);
  const limites = [...new Set([debut, fin, ...visibles.flatMap((m) => [m.debut, m.fin])])]
    .filter((x) => x >= debut && x <= fin)
    .sort((a, b) => a - b);
  return limites.slice(0, -1).map((d, i) => {
    const f = limites[i + 1];
    const dessus = visibles.filter((m) => m.debut <= d && m.fin >= f);
    const contenu = (
      <span data-debut={d} key={d}>
        {texte.slice(d - debut, f - debut)}
      </span>
    );
    if (dessus.length === 0) return contenu;
    return (
      <React.Fragment key={d}>
        <mark
          id={dessus.filter((m) => m.debut === d).map((m) => `passage-${m.id}`)[0]}
          className={cn(
            "scroll-mt-24 rounded-sm text-foreground target:ring-2 target:ring-ring",
            dessus.some((m) => m.aTraiter) ? "bg-warning/30" : "bg-muted"
          )}
        >
          {contenu}
        </mark>
        {dessus
          .filter((m) => m.fin === f)
          .map((m) => (
            <a
              key={m.id}
              href={`#commentaire-${m.id}`}
              className="mx-0.5 inline-flex min-w-5 justify-center rounded-full bg-primary px-1 align-super font-sans text-[10px] font-semibold text-primary-foreground no-underline select-none"
              aria-label={`Commentaire ${m.numero}`}
            >
              {m.numero}
            </a>
          ))}
      </React.Fragment>
    );
  });
}

/**
 * Texte d'une partie, avec les passages commentés. Si `onCommenter` est fourni, sélectionner du
 * texte (souris, clavier ou appui long sur téléphone) propose de le commenter.
 */
export function TexteCommentable({
  texte,
  partie,
  marques,
  onCommenter,
}: {
  texte: string;
  partie: Passage;
  marques: Marque[];
  onCommenter?: (passage: Passage) => void;
}) {
  const conteneur = React.useRef<HTMLDivElement>(null);
  const [selection, setSelection] = React.useState<Passage | null>(null);
  const actif = Boolean(onCommenter);

  React.useEffect(() => {
    if (!actif) return;
    let effacement: ReturnType<typeof setTimeout> | undefined;
    const suivre = () => {
      const s = document.getSelection();
      const passage =
        s && s.rangeCount > 0 && !s.isCollapsed && conteneur.current
          ? passageSelectionne(conteneur.current, s.getRangeAt(0))
          : null;
      clearTimeout(effacement);
      if (passage) setSelection(passage);
      // Sur téléphone, toucher le bouton efface la sélection juste avant le clic.
      else effacement = setTimeout(() => setSelection(null), 300);
    };
    document.addEventListener("selectionchange", suivre);
    return () => {
      clearTimeout(effacement);
      document.removeEventListener("selectionchange", suivre);
    };
  }, [actif]);

  const lignes: { texte: string; debut: number; titre: boolean }[] = [];
  let position = partie.debut;
  for (const brute of texte.slice(partie.debut, partie.fin).split("\n")) {
    const titre = brute.startsWith("## ");
    const decalage = titre ? 3 : 0;
    if (brute.trim())
      lignes.push({ texte: brute.slice(decalage), debut: position + decalage, titre });
    position += brute.length + 1;
  }

  return (
    <>
      <div
        ref={conteneur}
        className="space-y-3 rounded-md border bg-card p-4 font-serif leading-relaxed break-words sm:p-6"
      >
        {lignes.length === 0 && (
          <p className="font-sans text-sm text-muted-foreground">Cette partie est vide.</p>
        )}
        {lignes.map((l) => (
          <p key={l.debut} className={cn(l.titre && "pt-2 font-sans font-semibold")}>
            <Ligne texte={l.texte} debut={l.debut} marques={marques} />
          </p>
        ))}
      </div>
      {onCommenter && selection && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <Button
            size="lg"
            className="shadow-lg"
            // Garde la sélection visible pendant le clic.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              onCommenter(selection);
              setSelection(null);
            }}
          >
            <MessageSquarePlus className="size-4" />
            Commenter ce passage
          </Button>
        </div>
      )}
    </>
  );
}
