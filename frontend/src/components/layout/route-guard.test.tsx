import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RouteGuard, espaceParDefaut, estAutorise } from "./route-guard";
import { useAuth } from "@/context/auth-context";
import type { UtilisateurConnecte } from "@/types";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/context/auth-context", () => ({ useAuth: vi.fn() }));

import { useRouter } from "next/navigation";

const replace = vi.fn();

const encadrant = (principal: boolean): UtilisateurConnecte => ({
  id: "e1",
  role: "encadrant",
  principal,
  creeParId: principal ? null : "e0",
  nom: "Ba",
  prenom: "Awa",
  email: "awa@exemple.org",
  createdAt: "",
});

const etudiant: UtilisateurConnecte = {
  id: "s1",
  role: "etudiant",
  classeId: "c1",
  groupeId: null,
  encadrantPrincipalId: "e1",
  nom: "Diop",
  prenom: "Ali",
  email: "ali@exemple.org",
  createdAt: "",
};

function authAvec(user: UtilisateurConnecte | null) {
  vi.mocked(useAuth).mockReturnValue({ user, isLoading: false } as ReturnType<typeof useAuth>);
}

describe("RouteGuard", () => {
  beforeEach(() => {
    replace.mockReset();
    vi.mocked(useRouter).mockReturnValue({ replace } as unknown as ReturnType<typeof useRouter>);
  });

  it("redirige vers /login sans session", async () => {
    authAvec(null);
    render(<RouteGuard allow={["etudiant"]}>Contenu protégé</RouteGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Contenu protégé")).not.toBeInTheDocument();
  });

  it("refuse un étudiant dans l'espace encadreur", async () => {
    authAvec(etudiant);
    render(<RouteGuard allow={["encadrant"]}>Contenu protégé</RouteGuard>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/acces-refuse"));
  });

  it("réserve les pages de configuration à l'encadreur principal", async () => {
    authAvec(encadrant(false));
    render(
      <RouteGuard allow={["encadrant"]} principalSeulement>
        Configuration
      </RouteGuard>
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/acces-refuse"));
    expect(screen.queryByText("Configuration")).not.toBeInTheDocument();
  });

  it("affiche le contenu quand le rôle correspond", () => {
    authAvec(encadrant(true));
    render(
      <RouteGuard allow={["encadrant"]} principalSeulement>
        Configuration
      </RouteGuard>
    );
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("estAutorise / espaceParDefaut", () => {
  it("applique rôle et statut principal", () => {
    expect(estAutorise(encadrant(true), ["encadrant"], true)).toBe(true);
    expect(estAutorise(encadrant(false), ["encadrant"], false)).toBe(true);
    expect(estAutorise(etudiant, ["encadrant"], false)).toBe(false);
  });

  it("oriente chaque rôle vers son espace", () => {
    expect(espaceParDefaut("etudiant")).toBe("/etudiant/suivi");
    expect(espaceParDefaut("encadrant")).toBe("/encadrant/dashboard");
  });
});
