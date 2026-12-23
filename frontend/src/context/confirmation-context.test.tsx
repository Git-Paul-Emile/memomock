import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmationProvider, useConfirmation } from "./confirmation-context";

function Bouton({ onReponse }: { onReponse: (v: boolean) => void }) {
  const confirmer = useConfirmation();
  return (
    <button
      onClick={async () =>
        onReponse(
          await confirmer({ titre: "Supprimer ?", description: "Définitif.", action: "Oui" })
        )
      }
    >
      Ouvrir
    </button>
  );
}

describe("modale de confirmation", () => {
  it.each([
    ["Oui", true],
    ["Annuler", false],
  ])("« %s » répond %s", async (bouton, attendu) => {
    const onReponse = vi.fn();
    render(
      <ConfirmationProvider>
        <Bouton onReponse={onReponse} />
      </ConfirmationProvider>
    );
    fireEvent.click(screen.getByText("Ouvrir"));
    expect(await screen.findByRole("alertdialog")).toHaveAccessibleName("Supprimer ?");
    expect(onReponse).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: bouton }));
    await waitFor(() => expect(onReponse).toHaveBeenCalledWith(attendu));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("Échap vaut annulation", async () => {
    const onReponse = vi.fn();
    render(
      <ConfirmationProvider>
        <Bouton onReponse={onReponse} />
      </ConfirmationProvider>
    );
    fireEvent.click(screen.getByText("Ouvrir"));
    fireEvent.keyDown(await screen.findByRole("alertdialog"), { key: "Escape" });
    await waitFor(() => expect(onReponse).toHaveBeenCalledWith(false));
  });
});
