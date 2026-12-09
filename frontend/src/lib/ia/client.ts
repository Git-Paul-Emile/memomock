/**
 * Appel de la route /api/ia/analyse depuis le navigateur. En cas d'IA non configurée,
 * saturée ou injoignable, renvoie `null` : le moteur se rabat alors sur les contrôles locaux et
 * l'indique honnêtement (règles « non évaluées »).
 */

import { getToken } from "@/lib/api";
import { suivreOperation } from "@/lib/activite";

import type { ReponseAnalyse, RequeteAnalyse } from "./contrats";

const DELAI_CLIENT_MS = 150_000;

let iaConfiguree: Promise<boolean> | null = null;

/** Interroge une fois /api/ia/statut : inutile d'appeler l'IA si aucune clé n'est configurée. */
function verifierIa(): Promise<boolean> {
  iaConfiguree ??= fetch("/api/ia/statut")
    .then((r) => (r.ok ? (r.json() as Promise<{ disponible: boolean }>) : { disponible: false }))
    .then((s) => s.disponible)
    .catch(() => {
      iaConfiguree = null; // nouvel essai au prochain dépôt
      return false;
    });
  return iaConfiguree;
}

export function analyserAvecIa(requete: RequeteAnalyse): Promise<ReponseAnalyse | null> {
  return suivreOperation(executer(requete), "Analyse du document par l'IA…");
}

async function executer(requete: RequeteAnalyse): Promise<ReponseAnalyse | null> {
  if (!(await verifierIa())) return null;
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), DELAI_CLIENT_MS);
  try {
    const jeton = await getToken();
    const res = await fetch("/api/ia/analyse", {
      method: "POST",
      signal: controleur.signal,
      headers: {
        "Content-Type": "application/json",
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body: JSON.stringify(requete),
    });
    if (res.ok) return (await res.json()) as ReponseAnalyse;
  } catch {
    // Réseau coupé ou délai dépassé : repli sur l'analyse locale.
  } finally {
    clearTimeout(minuterie);
  }
  return null;
}
