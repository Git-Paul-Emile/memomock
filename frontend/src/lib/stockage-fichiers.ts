/**
 * Conservation des fichiers déposés (versions) dans IndexedDB, côté navigateur.
 *
 * Le mock garde ses données dans le localStorage, limité à quelques Mo : il ne peut pas contenir
 * les fichiers eux-mêmes. IndexedDB accepte des fichiers volumineux. Limite de la démonstration :
 * un fichier n'est téléchargeable que depuis le navigateur où il a été déposé. En production, les
 * fichiers seraient stockés côté serveur (stockage objet) et servis après contrôle d'accès.
 */

const BASE = "memoassistant-fichiers";
const MAGASIN = "depots";

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponible"));
      return;
    }
    const requete = indexedDB.open(BASE, 1);
    requete.onupgradeneeded = () => requete.result.createObjectStore(MAGASIN);
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(requete.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  action: (magasin: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await ouvrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const requete = action(db.transaction(MAGASIN, mode).objectStore(MAGASIN));
      requete.onsuccess = () => resolve(requete.result);
      requete.onerror = () => reject(requete.error);
    });
  } finally {
    db.close();
  }
}

export function enregistrerFichier(depotId: string, fichier: Blob): Promise<void> {
  return transaction("readwrite", (m) => m.put(fichier, depotId)).then(() => undefined);
}

export function lireFichier(depotId: string): Promise<Blob | null> {
  return transaction<Blob | undefined>(
    "readonly",
    (m) => m.get(depotId) as IDBRequest<Blob | undefined>
  )
    .then((b) => b ?? null)
    .catch(() => null);
}

export function supprimerFichier(depotId: string): Promise<void> {
  return transaction("readwrite", (m) => m.delete(depotId))
    .then(() => undefined)
    .catch(() => undefined);
}

/** Déclenche le téléchargement d'un Blob sous un nom donné. */
export function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
