import type { StaffApp, StaffUser } from "@repo/auth/config";

// Quais permissões abrem cada seção do painel. Espelha as rotas da API: esconder um link
// é só conforto; quem nega de fato é a API (403), e a página mostra "sem permissão".

const USERS_MANAGE = "admin.access.users.manage";
const PROFILES_MANAGE = "admin.access.profiles.manage";
const CONSULTANT_MANAGE = "admin.access.consultant.manage";
const ACCOUNTING_MANAGE = "admin.access.accounting.manage";
const CLIENTS_VIEW = "admin.clients.view";
const CLIENTS_EDIT = "admin.clients.edit";
const CLIENTS_PORTFOLIO = "admin.clients.portfolio.manage";
const CLIENTS_SENSITIVE = "admin.clients.sensitive.view";
const CLIENTS_AUDIT = "admin.clients.audit.view";
const DOCUMENTS_VIEW = "admin.documents.view";
const DOCUMENTS_ATTACH = "admin.documents.attach";
const DOCUMENTS_REMOVE = "admin.documents.remove";

export const SECTIONS = {
  clients: [CLIENTS_VIEW],
  users: [USERS_MANAGE, CONSULTANT_MANAGE, ACCOUNTING_MANAGE],
  profiles: [USERS_MANAGE, PROFILES_MANAGE, CONSULTANT_MANAGE, ACCOUNTING_MANAGE],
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

/** Inativar, reativar e trocar o consultor do cliente (a API exige ver + gerenciar a carteira). */
export const canManagePortfolio = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, CLIENTS_PORTFOLIO);

/**
 * Ver sem máscara e alterar os dados sensíveis dos clientes (CPF, passaporte, estado civil,
 * regime e país do casamento). Sem ela, a API devolve esses dados mascarados ou nulos.
 */
export const canChangeSensitiveClientData = (user: StaffUser) => can(user, CLIENTS_SENSITIVE);

/** Aba "Histórico" da ficha: permissão própria, além de ver o cliente (como a API exige). */
export const canViewClientAudit = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, CLIENTS_AUDIT);

/** Aba "Documentos" da ficha (repositório de arquivos): ver a lista, abrir e baixar. */
export const canViewClientDocuments = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, DOCUMENTS_VIEW);

/** Enviar documentos e arquivos e editar tipo e nome (a API exige ver o cliente também). */
export const canAttachClientDocuments = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, DOCUMENTS_ATTACH);

/** Remover documentos e arquivos. */
export const canRemoveClientDocuments = (user: StaffUser) => can(user, CLIENTS_VIEW) && can(user, DOCUMENTS_REMOVE);

/** Áreas em que a pessoa pode criar/editar perfis (a API confere o resto). */
export function definableApps(user: StaffUser): StaffApp[] {
  const apps: StaffApp[] = [];
  if (can(user, PROFILES_MANAGE)) apps.push("ADMIN");
  if (can(user, CONSULTANT_MANAGE)) apps.push("CONSULTANT");
  if (can(user, ACCOUNTING_MANAGE)) apps.push("ACCOUNTING");
  return apps;
}

/** Área de uma permissão para agrupar na tela: `admin.clients.view` → `clients`. */
export function areaOf(permission: string) {
  return permission.split(".")[1] ?? permission;
}
