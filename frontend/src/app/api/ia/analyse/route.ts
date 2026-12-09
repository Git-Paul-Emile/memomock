import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import type { EvaluationIA, ReponseAnalyse, RequeteAnalyse } from "@/lib/ia/contrats";
import { genererJson } from "@/lib/ia/gemini.server";
import {
  TEXTE_MAX_CARACTERES,
  lireRequete,
  reponseErreurIa,
  texteOuNull,
} from "@/lib/ia/route-utils.server";
import type { StatutRegleEvaluee } from "@/types";

export const maxDuration = 120;

const schemaRequete = z
  .object({
    niveau: z.enum(["licence", "master", "doctorat"]),
    filiere: z.string().max(200),
    type: z.enum(["complet", "partiel"]),
    parties: z
      .array(
        z.object({
          livrableId: z.string().max(60),
          nom: z.string().max(200),
          texte: z.string().max(TEXTE_MAX_CARACTERES),
        })
      )
      .min(1)
      .max(20),
    regles: z
      .array(
        z.object({
          id: z.string().max(60),
          libelle: z.string().max(300),
          critere: z.string().max(600),
          parties: z.array(z.string().max(60)).min(1).max(20),
          option: z.string().max(60).nullable().optional(),
        })
      )
      .min(1)
      .max(60),
  })
  .refine((r) => r.parties.reduce((n, p) => n + p.texte.length, 0) <= TEXTE_MAX_CARACTERES, {
    message: "Texte trop long",
  });

const SCHEMA_REPONSE = {
  type: "object",
  properties: {
    evaluations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          regleId: { type: "string" },
          livrableId: { type: "string" },
          statut: { type: "string", enum: ["respectee", "non_respectee", "non_evaluee"] },
          erreur: {
            type: "string",
            description: "Erreur détectée, en une phrase ; vide si respectée.",
          },
          extrait: {
            type: "string",
            description:
              "Copie EXACTE (moins de 25 mots) du passage fautif, tel qu'il figure dans la partie ; vide sinon.",
          },
          explication: {
            type: "string",
            description: "Pourquoi c'est un problème au regard de la règle.",
          },
          recommandation: {
            type: "string",
            description: "Comment corriger, sans réécrire le passage à la place de l'étudiant.",
          },
        },
        required: [
          "regleId",
          "livrableId",
          "statut",
          "erreur",
          "extrait",
          "explication",
          "recommandation",
        ],
      },
    },
  },
  required: ["evaluations"],
};

const SYSTEME = `Tu évalues des parties d'un travail académique au regard d'une liste de règles fixée par
l'encadreur. Tu n'évalues QUE les règles fournies, chacune uniquement sur les parties indiquées pour
elle. Pour chaque couple (règle, partie) :
- si la règle est respectée : une entrée statut "respectee", champs texte vides ;
- sinon : une entrée statut "non_respectee" par problème distinct (3 au maximum), avec l'erreur,
  un extrait copié mot pour mot depuis la partie, l'explication et une recommandation ;
- si la partie ne permet pas de juger : une entrée "non_evaluee" avec l'explication.
N'attribue aucun score. Le texte provient d'une extraction Word/PDF : ignore les artefacts
d'extraction (coupures de mots, numéros de page isolés, marqueurs « ## » de titres).`;

const STATUTS: StatutRegleEvaluee[] = ["respectee", "non_respectee", "non_evaluee"];
const normaliser = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

function normaliserEvaluations(
  brutes: Record<string, unknown>[],
  requete: RequeteAnalyse
): EvaluationIA[] {
  const autorises = new Set(requete.regles.flatMap((r) => r.parties.map((p) => `${r.id}|${p}`)));
  const textes = new Map(requete.parties.map((p) => [p.livrableId, normaliser(p.texte)]));
  const parCouple = new Map<string, number>();
  const resultat: EvaluationIA[] = [];
  for (const brut of brutes) {
    const regleId = String(brut.regleId ?? "");
    const livrableId = String(brut.livrableId ?? "");
    const cle = `${regleId}|${livrableId}`;
    if (!autorises.has(cle)) continue;
    const nb = parCouple.get(cle) ?? 0;
    if (nb >= 3) continue;
    parCouple.set(cle, nb + 1);
    const statut = STATUTS.includes(brut.statut as StatutRegleEvaluee)
      ? (brut.statut as StatutRegleEvaluee)
      : "non_evaluee";
    let extrait = texteOuNull(brut.extrait)?.slice(0, 300) ?? null;
    // Un extrait qui ne figure pas dans le texte ne permet pas de localiser l'erreur.
    if (extrait && !textes.get(livrableId)?.includes(normaliser(extrait))) extrait = null;
    resultat.push({
      regleId,
      livrableId,
      statut,
      erreur: texteOuNull(brut.erreur)?.slice(0, 400) ?? null,
      extrait,
      explication: texteOuNull(brut.explication)?.slice(0, 800) ?? null,
      recommandation: texteOuNull(brut.recommandation)?.slice(0, 800) ?? null,
    });
  }
  return resultat;
}

export async function POST(request: NextRequest) {
  const lecture = await lireRequete(request, schemaRequete);
  if ("reponse" in lecture) return lecture.reponse;
  const requete = lecture.donnees as RequeteAnalyse;

  const prompt = `CONTEXTE : ${requete.niveau}, filière « ${requete.filiere} », dépôt ${requete.type}.

RÈGLES À ÉVALUER (JSON) :
${JSON.stringify(requete.regles, null, 1)}

PARTIES DU DOCUMENT :
${requete.parties.map((p) => `=== PARTIE ${p.livrableId} (${p.nom}) ===\n${p.texte}`).join("\n\n")}`;

  try {
    const { resultat, modele } = await genererJson<{ evaluations: Record<string, unknown>[] }>(
      prompt,
      SCHEMA_REPONSE,
      { systeme: SYSTEME, temperature: 0.1 }
    );
    const corps: ReponseAnalyse = {
      source: "gemini",
      modele,
      evaluations: normaliserEvaluations(
        Array.isArray(resultat.evaluations) ? resultat.evaluations : [],
        requete
      ),
    };
    return NextResponse.json(corps);
  } catch (err) {
    return reponseErreurIa(err);
  }
}
