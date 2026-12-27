/**
 * Client HTTP pour l'API REST (json-server mock - data.json).
 *
 * Choix d'architecture : toute la logique de pagination / tri / filtre / recherche est
 * centralisée ici, pour respecter DRY et pour que les écrans (composants React) restent
 * uniquement responsables de l'affichage (séparation des responsabilités).
 *
 * Authentification : chaque requête embarque le jeton d'identité de l'utilisateur courant (voir
 * `getToken` ci-dessous), stocké localement en mode mock.
 *
 * Conventions REST respectées :
 *  - Client-serveur : le frontend ne connaît que l'URL de l'API (json-server sur :4000).
 *  - Sans état : chaque requête transporte tout le contexte nécessaire (jeton dans le header).
 *  - Interface uniforme : ressources nommées au pluriel (/documents, /users...), verbes HTTP
 *    standards (GET/POST/PATCH/DELETE), pagination/tri/filtre/recherche via query params.
 *  - json-server gère automatiquement la pagination et le filtrage via _page, _limit, _sort, _order.
 */

import { suivreOperation } from "./activite";
import { installerMockNavigateur } from "./mock-navigateur";

// API json-server : mock local, données dans frontend/data.json
function resolveApiRootUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  if (typeof window === "undefined") return configuredUrl;

  const isRemoteApp = !["localhost", "127.0.0.1"].includes(window.location.hostname);
  const targetsLocalApi =
    configuredUrl.includes("localhost") || configuredUrl.includes("127.0.0.1");
  if (isRemoteApp && targetsLocalApi) return "/api/mock";

  return configuredUrl;
}

const API_ROOT_URL = resolveApiRootUrl();

// Déploiement distant : le mock s'exécute dans le navigateur (données persistées localement),
// car la mémoire des fonctions serverless n'est pas partagée entre requêtes - voir
// lib/mock-navigateur.ts. Installé ici, avant toute requête, puisque tous les appels à l'API
// (y compris le contexte d'authentification) passent par ce module.
if (typeof window !== "undefined" && API_ROOT_URL === "/api/mock") {
  installerMockNavigateur();
}
export const API_BASE_URL = API_ROOT_URL;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * json-server retourne directement les données (tableau ou objet), sans enveloppe.
 * Les erreurs (erreur réseau, 404, etc.) sont signalées par un status HTTP.
 */
async function erreurDepuisReponse(res: Response): Promise<ApiError> {
  // Message par défaut en français : `statusText` est en anglais (« Not Found »).
  let message =
    res.status === 404
      ? "Cet élément n'existe pas ou a été supprimé."
      : `Le serveur n'a pas pu traiter la demande (erreur ${res.status}).`;
  try {
    const body = (await res.json()) as { message?: string } | null;
    // json-server retourne parfois un message d'erreur en JSON
    if (body?.message) message = body.message;
  } catch {
    // Réponse sans JSON : garder le message par défaut
  }
  return new ApiError(message, res.status);
}

/**
 * Jeton d'identité mock de l'utilisateur courant, ou `null` si personne n'est connecté.
 * Stocké en localStorage lors de la connexion.
 */
export async function getToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("memoai_mock_user");
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as { id: string };
    return `mock-token-${user.id}`;
  } catch {
    return null;
  }
}

/** `fetch`, avec un message compréhensible si le serveur ne répond pas. */
async function joindre(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ApiError("Serveur injoignable. Vérifiez votre connexion, puis rechargez la page.", 0);
  }
}

// Chaque requête est déclarée au suivi global des opérations (barre de progression, voir
// lib/activite.ts) : l'utilisateur voit qu'un chargement ou un enregistrement est en cours.
function request<T>(path: string, init?: RequestInit): Promise<T> {
  return suivreOperation(executer<T>(path, init));
}

async function executer<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getToken();
  const res = await joindre(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) throw await erreurDepuisReponse(res);

  if (res.status === 204) return undefined as T;
  // json-server retourne directement les données, pas d'enveloppe
  return (await res.json()) as T;
}

export interface QueryOptions {
  page?: number;
  limite?: number;
  tri?: string; // nom du champ
  ordre?: "asc" | "desc";
  recherche?: string; // recherche plein texte (q=)
  filtres?: Record<string, string | number | boolean | undefined>;
}

export interface PageResult<T> {
  data: T[];
  total: number;
  page: number;
  limite: number;
  totalPages: number;
}

function buildQuery(options: QueryOptions = {}): string {
  const params = new URLSearchParams();
  const { page = 1, limite = 10, tri, ordre = "asc", recherche, filtres } = options;

  params.set("_page", String(page));
  params.set("_limit", String(limite));
  if (tri) {
    params.set("_sort", tri);
    params.set("_order", ordre);
  }
  if (recherche) params.set("q", recherche);
  if (filtres) {
    for (const [key, value] of Object.entries(filtres)) {
      if (value !== undefined && value !== "" && value !== "tous") {
        params.set(key, String(value));
      }
    }
  }
  return params.toString();
}

/** Liste paginée, triable, filtrable et cherchable d'une ressource REST. */
export async function apiList<T>(
  resource: string,
  options: QueryOptions = {}
): Promise<PageResult<T>> {
  const token = await getToken();
  const query = buildQuery(options);
  const res = await fetch(`${API_BASE_URL}/${resource}?${query}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw await erreurDepuisReponse(res);

  // json-server retourne directement le tableau
  const data = (await res.json()) as T[];
  // json-server expose le count total dans X-Total-Count
  const total = Number(res.headers.get("X-Total-Count") ?? data.length);
  const limite = options.limite ?? 10;
  return {
    data,
    total,
    page: options.page ?? 1,
    limite,
    totalPages: Math.max(1, Math.ceil(total / limite)),
  };
}

type ValeurFiltre = string | number | boolean | undefined;

/**
 * Tous les éléments d'une ressource correspondant aux filtres (sans pagination). Réservé aux
 * collections de taille bornée (classes d'un encadreur, livrables d'un étudiant...). Un tableau
 * de valeurs signifie « l'une de ces valeurs » ; un tableau vide ne correspond à rien (la
 * requête n'est alors pas envoyée, pour ne jamais renvoyer toute la collection par erreur).
 */
export async function apiFind<T>(
  resource: string,
  filtres: Record<string, ValeurFiltre | ValeurFiltre[]> = {}
): Promise<T[]> {
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(filtres)) {
    if (Array.isArray(valeur)) {
      if (valeur.length === 0) return [];
      for (const v of valeur) if (v !== undefined && v !== "") params.append(cle, String(v));
    } else if (valeur !== undefined && valeur !== "") {
      params.append(cle, String(valeur));
    }
  }
  const query = params.toString();
  return request<T[]>(`/${resource}${query ? `?${query}` : ""}`);
}

/**
 * Éléments dont `cle` vaut l'un des identifiants donnés, demandés par lots : une longue liste
 * dépasserait la taille permise pour une URL.
 */
export async function apiFindParLots<T>(
  resource: string,
  cle: string,
  ids: string[]
): Promise<T[]> {
  const resultats: T[] = [];
  for (let i = 0; i < ids.length; i += 80) {
    resultats.push(...(await apiFind<T>(resource, { [cle]: ids.slice(i, i + 80) })));
  }
  return resultats;
}

export function apiGet<T>(resource: string, id: string): Promise<T> {
  return request<T>(`/${resource}/${encodeURIComponent(id)}`);
}

/** Crée un élément, daté ici : json-server n'ajoute pas de date de création. */
export function apiPost<T>(resource: string, body: object): Promise<T> {
  const date = { createdAt: new Date().toISOString() };
  return request<T>(`/${resource}`, { method: "POST", body: JSON.stringify({ ...date, ...body }) });
}

export function apiPatch<T>(resource: string, id: string, body: unknown): Promise<T> {
  return request<T>(`/${resource}/${id}`, { method: "PATCH", body: JSON.stringify(body) });
}

/**
 * Supprime un élément ; un élément déjà absent (404) n'est pas une erreur. Les données liées sont
 * à supprimer explicitement : la suppression en cascade de json-server est désactivée par
 * `--foreignKeySuffix` (script `mock:server`), car elle échoue dès qu'une référence vaut `null`
 * (étudiant sans groupe), sans enregistrer la suppression dans data.json.
 */
export async function apiDelete(resource: string, id: string): Promise<void> {
  const token = await getToken();
  const res = await joindre(`${API_BASE_URL}/${resource}/${id}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok && res.status !== 404) throw await erreurDepuisReponse(res);
}
