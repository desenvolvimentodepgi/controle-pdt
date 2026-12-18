import { revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  USERS: "users",
  UNIDADES: "unidades",
  LINHAS: "linhas",
  REVISOES: "revisoes",
  CONTRATOS: "contratos",
  FISCAIS: "fiscais",
  FATOS: "fatos",
} as const;

export const userTag = (id: string) => `user:${id}`;
export const unidadeTag = (id: string) => `unidade:${id}`;
export const revisaoTag = (id: string) => `revisao:${id}`;
export const processoTag = (id: string) => `processo:${id}`;

/**
 * Safely invalidates one or more Next.js Data Cache tags.
 * Swallows errors when executed outside a Next.js request context (e.g. CLI scripts).
 */
export function invalidateCacheTags(...tags: string[]): void {
  const unique = new Set(tags.filter(Boolean));
  for (const tag of unique) {
    try {
      revalidateTag(tag);
    } catch {
      // Safe no-op outside Next.js server request lifecycle
    }
  }
}
