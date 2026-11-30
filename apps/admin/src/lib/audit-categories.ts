// Grupos de eventos da auditoria do cliente (`category` de GET /admin/clients/:id/audit).
// Fora do `clients-api.ts` (que é server-only) porque o filtro da aba roda no navegador.

export const AUDIT_CATEGORIES = ["profile", "documents", "addresses", "attachments"] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export function isAuditCategory(value: string): value is AuditCategory {
  return (AUDIT_CATEGORIES as readonly string[]).includes(value);
}
