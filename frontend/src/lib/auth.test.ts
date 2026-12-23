import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { chargerUtilisateurSession, lireSession } from "./auth";

const CLE = "memoai_mock_user";

describe("reprise de session", () => {
  beforeEach(() => localStorage.setItem(CLE, JSON.stringify({ id: "enc-1" })));
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("garde la session si la requête est interrompue ou si le serveur échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(await chargerUtilisateurSession()).toBeNull();
    expect(lireSession()).toEqual({ id: "enc-1" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    await chargerUtilisateurSession();
    expect(lireSession()).toEqual({ id: "enc-1" });
  });

  it("termine la session si le compte n'existe plus", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 404 })));
    expect(await chargerUtilisateurSession()).toBeNull();
    expect(lireSession()).toBeNull();
  });
});
