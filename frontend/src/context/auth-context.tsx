"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  chargerUtilisateurSession,
  connecterEncadrant,
  connecterEtudiant,
  deconnecter,
  inscrireEncadrant,
  type DonneesInscription,
} from "@/lib/auth";
import type { UtilisateurConnecte } from "@/types";

interface AuthContextValue {
  user: UtilisateurConnecte | null;
  isLoading: boolean;
  connexionEncadrant: (email: string, motDePasse: string) => Promise<UtilisateurConnecte>;
  connexionEtudiant: (classeId: string, identifiant: string) => Promise<UtilisateurConnecte>;
  inscription: (donnees: DonneesInscription) => Promise<UtilisateurConnecte>;
  logout: () => void;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UtilisateurConnecte | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const queryClient = useQueryClient();

  React.useEffect(() => {
    let actif = true;
    chargerUtilisateurSession()
      .then((u) => actif && setUser(u))
      .finally(() => actif && setIsLoading(false));
    return () => {
      actif = false;
    };
  }, []);

  const connexionEncadrant = React.useCallback(async (email: string, motDePasse: string) => {
    const u = await connecterEncadrant(email, motDePasse);
    setUser(u);
    return u;
  }, []);

  const connexionEtudiant = React.useCallback(async (classeId: string, identifiant: string) => {
    const u = await connecterEtudiant(classeId, identifiant);
    setUser(u);
    return u;
  }, []);

  const inscription = React.useCallback(async (donnees: DonneesInscription) => {
    const u = await inscrireEncadrant(donnees);
    setUser(u);
    return u;
  }, []);

  const logout = React.useCallback(() => {
    deconnecter();
    queryClient.clear();
    setUser(null);
    // Rechargement complet plutôt qu'une navigation interne : aucune donnée du compte précédent
    // ne reste en mémoire (poste partagé), et le routeur ne réutilise pas une page en cache.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }, [queryClient]);

  const value = React.useMemo(
    () => ({ user, isLoading, connexionEncadrant, connexionEtudiant, inscription, logout }),
    [user, isLoading, connexionEncadrant, connexionEtudiant, inscription, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé à l'intérieur de <AuthProvider>");
  return ctx;
}

/** Utilisateur connecté, garanti présent (à utiliser sous un RouteGuard). */
export function useUtilisateur(): UtilisateurConnecte {
  const { user } = useAuth();
  if (!user) throw new Error("useUtilisateur appelé sans utilisateur connecté");
  return user;
}

/** Encadreur connecté (sous un RouteGuard encadreur). */
export function useEncadrant() {
  const user = useUtilisateur();
  if (user.role !== "encadrant") throw new Error("Espace réservé aux encadreurs");
  return user;
}

/** Étudiant connecté (sous un RouteGuard étudiant). */
export function useEtudiant() {
  const user = useUtilisateur();
  if (user.role !== "etudiant") throw new Error("Espace réservé aux étudiants");
  return user;
}
