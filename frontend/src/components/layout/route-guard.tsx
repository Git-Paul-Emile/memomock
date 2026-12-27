"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { Chargement } from "@/components/shared/chargement";
import { useAuth } from "@/context/auth-context";
import type { Role, UtilisateurConnecte } from "@/types";

/**
 * Garde de route côté client : redirige vers /login sans session, et vers /acces-refuse si le
 * rôle ne correspond pas à l'espace.
 *
 * Ce n'est pas une mesure de sécurité des données : en production, chaque requête serait
 * revérifiée par l'API (jeton + rôle + périmètre). Ici, elle évite d'afficher un espace qui ne
 * concerne pas l'utilisateur.
 */
export function RouteGuard({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const autorise = user !== null && estAutorise(user, allow);

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) router.replace("/login");
    else if (!autorise) router.replace("/acces-refuse");
  }, [user, isLoading, autorise, router]);

  if (isLoading || !autorise) {
    return <Chargement libelle="Chargement de votre espace…" className="h-screen py-0" />;
  }
  return <>{children}</>;
}

export function estAutorise(user: UtilisateurConnecte, allow: Role[]): boolean {
  return allow.includes(user.role);
}

export function espaceParDefaut(role: Role): string {
  return role === "etudiant" ? "/etudiant/memoire" : "/encadrant/dashboard";
}
