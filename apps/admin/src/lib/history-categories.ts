// Grupos de eventos do histórico do cliente (`category` de GET /admin/clients/:id/history).
// Fora do `clients-api.ts` (que é server-only) porque o filtro da aba roda no navegador.

export const HISTORY_CATEGORIES = ["profile", "documents", "addresses", "attachments"] as const;

export type HistoryCategory = (typeof HISTORY_CATEGORIES)[number];

export function isHistoryCategory(value: string): value is HistoryCategory {
  return (HISTORY_CATEGORIES as readonly string[]).includes(value);
}
