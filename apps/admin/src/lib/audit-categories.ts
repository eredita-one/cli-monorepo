// Grupos de eventos da auditoria do cliente (`category` de GET /admin/clients/:id/audit).
// Fora do `clients-api.ts` (que é server-only) porque o filtro da aba roda no navegador.

// `documents` são os documentos da parte (com arquivos); os números fiscais são
// `taxIdentifiers`. `commercial` só reúne eventos do cliente (situação, consultor, comercial).
export const AUDIT_CATEGORIES = ["profile", "taxIdentifiers", "documents", "addresses", "relationships", "commercial"] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export function isAuditCategory(value: string): value is AuditCategory {
  return (AUDIT_CATEGORIES as readonly string[]).includes(value);
}
