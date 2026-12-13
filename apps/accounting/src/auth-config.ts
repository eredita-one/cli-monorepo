import type { StaffAuthConfig } from "@repo/auth/config";

/** Login deste app: equipe interna, app ACCOUNTING. Seguro para o proxy (sem APIs de servidor). */
export const AUTH = {
  realm: "staff",
  app: "ACCOUNTING",
  cookiePrefix: "accounting",
} as const satisfies StaffAuthConfig;
