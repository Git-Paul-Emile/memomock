import {
  tailleLigne,
  type ChampGarde,
  type DefinitionGarde,
  type LigneGarde,
} from "@/lib/document-depart/page-garde";
import { cn } from "@/lib/utils";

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
  textes,
}: {
  modele: DefinitionGarde;
  textes: Record<ChampGarde, string>;
}) {
  return (
    <div className="@container w-full">
      <div
        className="aspect-[210/297] overflow-hidden border bg-white font-serif leading-tight text-black"
        style={{ padding: cqw(71) }}
      >
        {modele.lignes
          .filter((l) => textes[l.champ])
          .map((l) => (
            <p
              key={l.champ}
              className={cn("break-words border-black", l.filets && FILETS[l.filets])}
              style={{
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
