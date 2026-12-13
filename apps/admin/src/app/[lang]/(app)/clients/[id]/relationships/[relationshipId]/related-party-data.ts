import "server-only";
import { ApiError } from "@repo/auth/server";
import { cache } from "react";
import { type RelatedParty, clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";

/**
 * Pessoa vinculada, buscada uma vez por requisição (a página e a seção de documentos usam a
 * mesma resposta). `party: null` = `PARTY_RELATIONSHIP_NOT_FOUND` (relação removida ou de outra
 * ficha): a página mostra um aviso com o link de volta; os outros 404 (cliente) viram `notFound()`.
 */
export const loadRelatedParty = cache((clientId: string, relationshipId: string) =>
  load(async (): Promise<{ party: RelatedParty | null }> => {
    try {
      return { party: await clientsApi.relatedParty(clientId, relationshipId) };
    } catch (error) {
      if (error instanceof ApiError && error.code === "PARTY_RELATIONSHIP_NOT_FOUND") return { party: null };
      throw error;
    }
  }),
);
