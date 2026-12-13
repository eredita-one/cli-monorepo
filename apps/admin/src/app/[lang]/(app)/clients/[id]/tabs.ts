/**
 * Abas da ficha do cliente (a visão 360°). Cada aba é uma rota: `/clients/[id]` (Dados),
 * `/clients/[id]/documents`, `/clients/[id]/audit`… As abas `upcoming` ainda não têm
 * módulo e mostram o cartão "em desenvolvimento" (rota `[tab]`). Quando o módulo vier, crie
 * a pasta da aba (ela tem prioridade sobre `[tab]`) e tire o `upcoming`.
 */
export const CLIENT_TABS = [
  { id: "data", path: "" },
  // Repositório de arquivos pessoais (tipo e nome do documento + um ou mais arquivos).
  { id: "documents", path: "documents" },
  // Pessoas ligadas ao cliente (pais, filhos, cônjuge, tutela, representação).
  { id: "relationships", path: "relationships" },
  { id: "properties", path: "properties", upcoming: true },
  { id: "services", path: "services", upcoming: true },
  { id: "fiscal", path: "fiscal", upcoming: true },
  { id: "journey", path: "journey", upcoming: true },
  // Auditoria (quem mudou o quê e quando): por último, é consulta eventual.
  { id: "audit", path: "audit" },
] as const;

export type ClientTab = (typeof CLIENT_TABS)[number];
export type ClientTabId = ClientTab["id"];
export type UpcomingTabId = Extract<ClientTab, { upcoming: true }>["id"];

export const UPCOMING_TAB_IDS = CLIENT_TABS.flatMap((tab) =>
  "upcoming" in tab ? [tab.id] : [],
) as UpcomingTabId[];

export function isUpcomingTab(value: string): value is UpcomingTabId {
  return (UPCOMING_TAB_IDS as string[]).includes(value);
}
