"use client";

import { jsonApi, type CatalogoContratacao } from "./FormFields";

const TTL_MS = 60_000;

let cachedCatalogo: CatalogoContratacao | null = null;
let cachedAt = 0;
let inFlightPromise: Promise<CatalogoContratacao> | null = null;

export function getCachedCatalogoContratacao(): CatalogoContratacao | undefined {
  if (cachedCatalogo && Date.now() - cachedAt < TTL_MS) {
    return cachedCatalogo;
  }
  return undefined;
}

export function fetchCatalogoContratacao(): Promise<CatalogoContratacao> {
  if (cachedCatalogo && Date.now() - cachedAt < TTL_MS) {
    return Promise.resolve(cachedCatalogo);
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }
  inFlightPromise = jsonApi<CatalogoContratacao>("/api/contratos/linhas")
    .then((data) => {
      cachedCatalogo = data;
      cachedAt = Date.now();
      return data;
    })
    .finally(() => {
      inFlightPromise = null;
    });
  return inFlightPromise;
}

export function invalidateCatalogoCache(): void {
  cachedCatalogo = null;
  cachedAt = 0;
}
