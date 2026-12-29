import { DECOR_VIDE, MARGE_CADRE, rangeeImages } from "@/lib/document-depart/decor";
import {
  lignesGarde,
  tailleLigne,
  type ChampGarde,
  type DefinitionGarde,
  type LigneGarde,
} from "@/lib/document-depart/page-garde";
import { cn } from "@/lib/utils";
import type { DecorGarde, PageGarde } from "@/types";

// Une page A4 mesure 595 points de large : les tailles suivent la largeur de l'aperçu.
const cqw = (points: number) => `${(points / 595) * 100}cqw`;

const FILETS: Record<NonNullable<LigneGarde["filets"]>, string> = {
  cadre: "border",
  haut: "border-t",
  bas: "border-b",
  "haut-bas": "border-y",
};

/** Page de garde en réduction, d'après la même description que le fichier Word. */
export function ApercuGarde({
  modele,
  garde,
  decor = DECOR_VIDE,
  textes,
}: {
  modele: DefinitionGarde;
  garde: Pick<PageGarde, "enTete">;
  decor?: DecorGarde;
  textes: Record<ChampGarde, string>;
}) {
  const images = rangeeImages(decor, modele);
  return (
    <div className="@container w-full">
      <div
        className="relative aspect-[210/297] overflow-hidden border bg-white font-serif leading-tight text-black"
        style={{ padding: cqw(71) }}
      >
        {decor.cadre !== "aucun" && (
          <div
            className="pointer-events-none absolute"
            style={{
              inset: cqw(MARGE_CADRE),
              border:
                decor.cadre === "double"
                  ? `max(3px, ${cqw(4.5)}) double #${decor.couleurCadre}`
                  : `max(1px, ${cqw(1.5)}) solid #${decor.couleurCadre}`,
            }}
          />
        )}
        {images.length > 0 && (
          <div
            className="grid items-center"
            style={{ gridTemplateColumns: `repeat(${images.length}, minmax(0, 1fr))` }}
          >
            {images.map(({ alignement, image }, i) => (
              <div key={i} style={{ textAlign: alignement }}>
                {image && (
                  // Image fournie en « data: » : rien à optimiser ni à télécharger.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={image.donnees}
                    alt={image.description}
                    className="inline-block"
                    style={{ width: cqw(image.largeur), height: cqw(image.hauteur) }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
        {lignesGarde(modele, garde, images.length > 0)
          .filter((l) => textes[l.champ])
          .map((l) => (
            <p
              key={l.champ}
              className={cn("break-words", l.filets && FILETS[l.filets])}
              style={{
                borderColor: `#${decor.couleurFilets}`,
                textAlign: l.alignement,
                fontSize: cqw(tailleLigne(l, textes[l.champ])),
                marginTop: cqw(l.avant),
                padding: l.filets ? `${cqw(10)} ${l.filets === "cadre" ? cqw(10) : 0}` : undefined,
              }}
            >
              {textes[l.champ]}
            </p>
          ))}
      </div>
    </div>
  );
}
