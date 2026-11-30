"use server";

import type { Submission } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { sessionEndPath } from "@repo/auth/config";
import { ApiError } from "@repo/auth/server";
import type { Locale } from "@repo/i18n/config";
import { setFlash } from "@repo/ui/flash";
import {
  addressSchema,
  CLIENT_SECTIONS,
  createClientSchema,
  documentSchema,
  formFieldName,
  isClientSection,
} from "@repo/validation/clients";
import { DOCUMENT_CATALOG } from "@repo/validation/documents";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { loadDictionary } from "@/i18n/get-dictionary";
import {
  type Client,
  type ClientProfile,
  clientsApi,
  type CreateClientBody,
  type DocumentMatch,
  type PossibleDuplicate,
} from "@/lib/clients-api";
import { localeOf, text } from "@/lib/server";
import type { ClientFormState } from "./_components/types";

// Server Actions do cadastro de clientes. Validam de novo com o mesmo schema do navegador
// (@repo/validation), chamam a API e devolvem ao Conform os erros por campo (os da API
// também: `documents.0.number` vira `documents[0].number`). Quem decide é a API.

/** Tira `undefined` e texto vazio (POST: ausente = não informado). */
function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== ""),
  ) as T;
}

/**
 * Chama a API. 401 encerra a sessão; o resto vira estado do formulário: erros de validação
 * por campo, outros erros como erro geral (traduzido na tela pelo código).
 */
async function call(
  locale: Locale,
  submission: Submission<unknown, string[], unknown>,
  request: () => Promise<unknown>,
  { fieldPrefix = "" } = {},
): Promise<ClientFormState> {
  try {
    await request();
    return { ok: true, result: submission.reply({ resetForm: true }) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    return failure(submission, error, fieldPrefix);
  }
}

function failure(
  submission: Submission<unknown, string[], unknown>,
  error: ApiError,
  fieldPrefix = "",
): ClientFormState {
  if (error.code === "VALIDATION_FAILED" && Array.isArray(error.details)) {
    const fieldErrors: Record<string, string[]> = {};
    for (const item of error.details as { field?: string; constraints?: string[] }[]) {
      if (!item.field) continue;
      fieldErrors[`${fieldPrefix}${formFieldName(item.field)}`] = [item.constraints?.[0] ?? "invalid"];
    }
    return { result: submission.reply({ fieldErrors }) };
  }
  if (error.code === "PERSON_DOCUMENT_TAKEN") {
    const details = (error.details ?? {}) as { name?: string };
    return {
      result: submission.reply({ fieldErrors: { [`${fieldPrefix}number`]: ["documentTaken"] } }),
      takenBy: details.name,
    };
  }
  return { result: submission.reply(), error: { code: error.code, details: error.details } };
}

async function flashAndOpen(locale: Locale, clientId: string, message: (t: Awaited<ReturnType<typeof loadDictionary>>["clients"]["flash"]) => string): Promise<never> {
  const dict = await loadDictionary(locale);
  await setFlash(message(dict.clients.flash));
  redirect(`/${locale}/clients/${clientId}`);
}

// ─── Novo cliente e vínculo ───────────────────────────────────────────────────

export async function createClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const submission = parseWithZod(formData, { schema: createClientSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  // `nationalities` só existe na pessoa física.
  const { documents, addresses, ...rest } = submission.value;
  const { nationalities, ...profile } = rest as typeof rest & {
    nationalities?: CreateClientBody["nationalities"];
  };
  const body: CreateClientBody = {
    ...compact(profile as Partial<ClientProfile> & { type: CreateClientBody["type"] }),
    ...(profile.type === "NATURAL_PERSON" ? { useSocialName: !!profile.useSocialName } : {}),
    ...(nationalities?.length ? { nationalities } : {}),
    ...(documents?.length ? { documents: documents.map(compact) } : {}),
    ...(addresses?.length ? { addresses: addresses.map(compact) } : {}),
    ...(text(formData, "confirmPossibleDuplicate") === "true" ? { confirmPossibleDuplicate: true } : {}),
  };

  let created: Client;
  try {
    created = await clientsApi.create(body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    if (error.code === "PERSON_DOCUMENT_MATCH") {
      const match = error.details as DocumentMatch;
      // Marca o documento do tipo encontrado: só salva trocando-o (ou vinculando).
      const index = (documents ?? []).findIndex((doc) => doc.type === match.documentType);
      return {
        result: submission.reply({
          fieldErrors: index >= 0 ? { [`documents[${index}].number`]: ["documentTaken"] } : {},
        }),
        match,
        takenBy: match.name,
      };
    }
    if (error.code === "CLIENT_POSSIBLE_DUPLICATE") {
      const { matches } = (error.details ?? {}) as { matches?: PossibleDuplicate[] };
      return { result: submission.reply(), duplicates: matches ?? [] };
    }
    return failure(submission, error);
  }
  return flashAndOpen(locale, created.id, (t) => t.created);
}

/** "Vincular" do aviso de documento: a pessoa já cadastrada vira cliente. */
export async function linkClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  let linked: Client;
  try {
    linked = await clientsApi.link(text(formData, "personId"));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    // Virou cliente entre o aviso e o clique: abre a ficha que já existe.
    const clientId = (error.details as { clientId?: string } | undefined)?.clientId;
    if (error.code === "CLIENT_ALREADY_EXISTS" && clientId) redirect(`/${locale}/clients/${clientId}`);
    return { error: { code: error.code, details: error.details } };
  }
  return flashAndOpen(locale, linked.id, (t) => t.linked);
}

// ─── Seções da ficha ──────────────────────────────────────────────────────────

/** Salva só a seção editada; campo vazio vai como `null` (limpa). */
export async function updateClientSectionAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const section = text(formData, "section");
  if (!isClientSection(section)) return { error: { code: "UNKNOWN" } };
  const { schema, fields } = CLIENT_SECTIONS[section];
  const submission = parseWithZod(formData, { schema });
  if (submission.status !== "success") return { result: submission.reply() };

  const value = submission.value as Record<string, unknown>;
  const body = Object.fromEntries(
    fields.map((field) => {
      const current = value[field];
      if (current !== undefined) return [field, current];
      if (field === "useSocialName") return [field, false];
      if (field === "nationalities") return [field, []];
      return [field, null];
    }),
  );
  const state = await call(locale, submission, () => clientsApi.update(text(formData, "clientId"), body));
  if (state?.ok) refresh();
  return state;
}

// ─── Documentos ───────────────────────────────────────────────────────────────

/** Adiciona (sem `documentId`) ou edita um documento. O tipo não muda na edição. */
export async function saveDocumentAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const clientId = text(formData, "clientId");
  const documentId = text(formData, "documentId");
  const submission = parseWithZod(formData, { schema: documentSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const { type, number, ...details } = submission.value;
  const state = await call(locale, submission, () => {
    if (!documentId) return clientsApi.addDocument(clientId, compact({ type, number, ...details }));
    const withDetails = DOCUMENT_CATALOG[type].hasIssueDetails
      ? {
          issuingCountry: details.issuingCountry ?? null,
          issuingAuthority: details.issuingAuthority ?? null,
          issuingRegion: details.issuingRegion ?? null,
          issueDate: details.issueDate ?? null,
          expiryDate: details.expiryDate ?? null,
        }
      : {};
    return clientsApi.updateDocument(clientId, documentId, { number, ...withDetails });
  });
  if (state?.ok) refresh();
  return state;
}

export async function removeDocumentAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeDocument(text(formData, "clientId"), text(formData, "documentId")),
  );
}

export async function setPrimaryDocumentAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.setPrimaryDocument(text(formData, "clientId"), text(formData, "documentId")),
  );
}

// ─── Endereços ────────────────────────────────────────────────────────────────

/** Adiciona (sem `addressId`) ou edita um endereço. */
export async function saveAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const clientId = text(formData, "clientId");
  const addressId = text(formData, "addressId");
  const submission = parseWithZod(formData, { schema: addressSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const value = submission.value;
  const state = await call(locale, submission, () =>
    addressId
      ? clientsApi.updateAddress(clientId, addressId, {
          type: value.type,
          country: value.country,
          street: value.street ?? null,
          number: value.number ?? null,
          complement: value.complement ?? null,
          district: value.district ?? null,
          postalCode: value.postalCode ?? null,
          city: value.city ?? null,
          state: value.state ?? null,
        })
      : clientsApi.addAddress(clientId, compact(value)),
  );
  if (state?.ok) refresh();
  return state;
}

export async function removeAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeAddress(text(formData, "clientId"), text(formData, "addressId")),
  );
}

export async function setPrimaryAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.setPrimaryAddress(text(formData, "clientId"), text(formData, "addressId")),
  );
}

/** Ação sem campos (remover, tornar principal): só o resultado. */
async function simple(formData: FormData, request: () => Promise<unknown>): Promise<ClientFormState> {
  const locale = localeOf(formData);
  try {
    await request();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    return { error: { code: error.code, details: error.details } };
  }
  refresh();
  return { ok: true };
}
