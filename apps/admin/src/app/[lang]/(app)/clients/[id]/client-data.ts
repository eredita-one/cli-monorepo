import "server-only";
import { cache } from "react";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";

/**
 * Ficha do cliente, buscada uma vez por requisição: o layout (cabeçalho e abas) e a aba
 * aberta usam a mesma resposta da API. Depois de uma gravação, o `refresh()` das Server
 * Actions é outra requisição e busca de novo.
 */
export const loadClient = cache((id: string) => load(() => clientsApi.get(id)));
