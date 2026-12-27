import { afterEach, expect, it, vi } from "vitest";

import { apiGet, ApiError } from "@/lib/api";

afterEach(() => vi.unstubAllGlobals());

it("explique en français un élément absent", async () => {
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 404, statusText: "Not Found" }));
  await expect(apiGet("profils", "inconnu")).rejects.toThrow(/n'existe pas/);
});

it("explique en français un serveur injoignable", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("Failed to fetch");
  });
  const erreur = await apiGet("profils", "p1").catch((e: unknown) => e);
  expect(erreur).toBeInstanceOf(ApiError);
  expect((erreur as ApiError).message).toMatch(/^Serveur injoignable/);
});
