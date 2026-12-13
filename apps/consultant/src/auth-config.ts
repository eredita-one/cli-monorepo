import type { StaffAuthConfig } from "@repo/auth/config";

/** Login deste app: equipe interna, app CONSULTANT. Seguro para o proxy (sem APIs de servidor). */
export const AUTH = {
  realm: "staff",
  app: "CONSULTANT",
  cookiePrefix: "consultant",
} as const satisfies StaffAuthConfig;
