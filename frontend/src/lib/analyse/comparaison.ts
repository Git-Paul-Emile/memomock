/**
 * Comparaison de deux analyses successives : ce qui a été corrigé, ce qui persiste et ce qui
 * est apparu (MVP, point 7.2). La comparaison se fait par couple (règle, livrable).
 */

import type { Analyse, ResultatRegle } from "@/types";

export interface Ecart {
  regleId: string;
  livrableId: string;
  avant: ResultatRegle[];
  apres: ResultatRegle[];
}

export interface Comparaison {
  corrigees: Ecart[];
  persistantes: Ecart[];
  nouvelles: Ecart[];
}

function parCouple(analyse: Pick<Analyse, "resultats">) {
  const map = new Map<string, ResultatRegle[]>();
  for (const r of analyse.resultats) {
    const cle = `${r.regleId}|${r.livrableId}`;
    map.set(cle, [...(map.get(cle) ?? []), r]);
  }
  return map;
}

const enErreur = (rs: ResultatRegle[] | undefined) =>
  (rs ?? []).some((r) => r.statut === "non_respectee");

export function comparerAnalyses(
  precedente: Pick<Analyse, "resultats">,
  courante: Pick<Analyse, "resultats">
): Comparaison {
  const avant = parCouple(precedente);
  const apres = parCouple(courante);
  const comparaison: Comparaison = { corrigees: [], persistantes: [], nouvelles: [] };
  for (const cle of new Set([...avant.keys(), ...apres.keys()])) {
    const [regleId, livrableId] = cle.split("|");
    const a = avant.get(cle) ?? [];
    const b = apres.get(cle) ?? [];
    const ecart = { regleId, livrableId, avant: a, apres: b };
    // Un couple non réévalué (absent de la nouvelle analyse, ex. dépôt partiel) n'est pas
    // considéré comme corrigé.
    if (enErreur(a) && b.some((r) => r.statut === "respectee") && !enErreur(b))
      comparaison.corrigees.push(ecart);
    else if (enErreur(a) && enErreur(b)) comparaison.persistantes.push(ecart);
    else if (!enErreur(a) && enErreur(b)) comparaison.nouvelles.push(ecart);
  }
  return comparaison;
}
