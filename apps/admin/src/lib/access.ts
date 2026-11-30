import type { StaffApp, StaffUser } from "@repo/auth/config";

// Quais permissões abrem cada seção do painel. Espelha as rotas da API: esconder um link
// é só conforto; quem nega de fato é a API (403), e a página mostra "sem permissão".

const USERS_MANAGE = "admin.access.users.manage";
const PROFILES_MANAGE = "admin.access.profiles.manage";
const CONSULTOR_MANAGE = "admin.access.consultor.manage";
const CONTABIL_MANAGE = "admin.access.contabil.manage";
const CLIENTS_VIEW = "admin.clients.view";
const CLIENTS_EDIT = "admin.clients.edit";
const CLIENTS_SENSITIVE = "admin.clients.sensitive.view";

export const SECTIONS = {
  clients: [CLIENTS_VIEW],
  users: [USERS_MANAGE, CONSULTOR_MANAGE, CONTABIL_MANAGE],
  profiles: [USERS_MANAGE, PROFILES_MANAGE, CONSULTOR_MANAGE, CONTABIL_MANAGE],
  audit: ["admin.access.audit.view"],
} as const;

export function can(user: StaffUser, permission: string) {
  return user.permissions.includes(permission);
}

export function canAny(user: StaffUser, permissions: readonly string[]) {
  return permissions.some((permission) => can(user, permission));
}

export const canCreateUsers = (user: StaffUser) => can(user, USERS_MANAGE);

/** Gravar no cadastro de clientes (a API exige ver + editar). */
export const canEditClients = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, CLIENTS_EDIT);

/**
 * Ver sem máscara e alterar os dados sensíveis dos clientes (CPF, passaporte, estado civil,
 * regime e país do casamento). Sem ela, a API devolve esses dados mascarados ou nulos.
 */
export const canChangeSensitiveClientData = (user: StaffUser) => can(user, CLIENTS_SENSITIVE);

/** Áreas em que a pessoa pode criar/editar perfis (a API confere o resto). */
export function definableApps(user: StaffUser): StaffApp[] {
  const apps: StaffApp[] = [];
  if (can(user, PROFILES_MANAGE)) apps.push("ADMIN");
  if (can(user, CONSULTOR_MANAGE)) apps.push("CONSULTOR");
  if (can(user, CONTABIL_MANAGE)) apps.push("CONTABIL");
  return apps;
}

/** Área de uma permissão para agrupar na tela: `admin.clients.view` → `clients`. */
export function areaOf(permission: string) {
  return permission.split(".")[1] ?? permission;
}
