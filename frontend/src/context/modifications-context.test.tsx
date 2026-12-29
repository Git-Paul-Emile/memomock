import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pousser = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pousser }) }));

import { ConfirmationProvider } from "@/context/confirmation-context";
import {
  ModificationsProvider,
  useModifications,
  useQuitter,
} from "@/context/modifications-context";

const suivi = vi.fn();
const resultat = vi.fn();

function Page() {
  const [modifie, setModifie] = React.useState(false);
  useModifications(modifie);
  const quitter = useQuitter();
  return (
    <>
      <button onClick={() => setModifie(true)}>Modifier</button>
      <button onClick={() => setModifie(false)}>Enregistrer</button>
      <button onClick={async () => resultat(await quitter())}>Onglet</button>
      <a
        href="/ailleurs"
        onClick={(e) => {
          e.preventDefault();
          suivi();
        }}
      >
        Lien
      </a>
    </>
  );
}

const clic = (nom: string) => fireEvent.click(screen.getByText(nom));

describe("modifications non enregistrées", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "");
    render(
      <ConfirmationProvider>
        <ModificationsProvider>
          <Page />
        </ModificationsProvider>
      </ConfirmationProvider>
    );
  });

  it("ne demande rien tant que rien n'est modifié, ni après l'enregistrement", () => {
    clic("Lien");
    clic("Modifier");
    clic("Enregistrer");
    clic("Lien");
    expect(suivi).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("retient un lien, puis le suit seulement si la personne accepte", async () => {
    clic("Modifier");
    clic("Lien");
    clic("Rester et continuer");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(suivi).not.toHaveBeenCalled();
    clic("Lien");
    clic("Quitter sans enregistrer");
    await waitFor(() => expect(suivi).toHaveBeenCalledTimes(1));
  });

  it("répond aux changements d'onglet", async () => {
    clic("Modifier");
    clic("Onglet");
    clic("Rester et continuer");
    await waitFor(() => expect(resultat).toHaveBeenLastCalledWith(false));
    clic("Onglet");
    clic("Quitter sans enregistrer");
    await waitFor(() => expect(resultat).toHaveBeenLastCalledWith(true));
  });

  it("retient le bouton « Retour » du navigateur", async () => {
    clic("Modifier");
    fireEvent.popState(window);
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Quitter sans enregistrer ?");
  });
});
