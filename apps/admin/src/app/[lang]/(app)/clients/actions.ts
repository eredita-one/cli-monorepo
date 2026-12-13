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
  formFieldName,
  isClientSection,
  taxIdentifierSchema,
} from "@repo/validation/clients";
import { acceptedDocumentFields, PARTY_DOCUMENT_TYPES, type PartyDocumentType } from "@repo/validation/party-documents";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { loadDictionary } from "@/i18n/get-dictionary";
import {
  type Client,
  type ClientProfile,
  clientsApi,
  type CreateClientBody,
  type ExistingClient,
  type FileDisposition,
  type PartyDocumentChanges,
  type PartyDocumentDetails,
  type PossibleDuplicate,
  type TaxIdentifierMatch,
  type UploadedFile,
  type UploadRequest,
  type UploadTicket,
} from "@/lib/clients-api";
import { localeFrom, localeOf, text } from "@/lib/server";
import type { CallResult, ClientFormState } from "./_components/types";

// Server Actions do cadastro de clientes. Validam de novo com o mesmo schema do navegador
// (@repo/validation), chamam a API e devolvem ao Conform os erros por campo (os da API
// também: `taxIdentifiers.0.value` vira `taxIdentifiers[0].value`). Quem decide é a API.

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
  if (error.code === "TAX_IDENTIFIER_TAKEN") {
    const details = (error.details ?? {}) as { name?: string };
    return {
      result: submission.reply({ fieldErrors: { [`${fieldPrefix}value`]: ["taxIdentifierTaken"] } }),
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

  // `citizenships` só existe na pessoa física.
  const { taxIdentifiers, addresses, ...rest } = submission.value;
  const { citizenships, ...profile } = rest as typeof rest & {
    citizenships?: CreateClientBody["citizenships"];
  };
  const body: CreateClientBody = {
    ...compact(profile as Partial<ClientProfile> & { type: CreateClientBody["type"] }),
    ...(profile.type === "NATURAL_PERSON" ? { useSocialName: !!profile.useSocialName } : {}),
    ...(citizenships?.length ? { citizenships } : {}),
    ...(taxIdentifiers?.length ? { taxIdentifiers: taxIdentifiers.map(compact) } : {}),
    ...(addresses?.length ? { addresses: addresses.map(compact) } : {}),
    ...(text(formData, "confirmPossibleDuplicate") === "true" ? { confirmPossibleDuplicate: true } : {}),
  };

  let created: Client;
  try {
    created = await clientsApi.create(body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    if (error.code === "TAX_IDENTIFIER_MATCH") {
      const match = error.details as TaxIdentifierMatch;
      // Marca o número do tipo encontrado: só salva trocando-o (ou vinculando).
      const index = (taxIdentifiers ?? []).findIndex((item) => item.type === match.type);
      return {
        result: submission.reply({
          fieldErrors: index >= 0 ? { [`taxIdentifiers[${index}].value`]: ["taxIdentifierTaken"] } : {},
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

/** "Vincular" do aviso de número fiscal: a pessoa já cadastrada vira cliente. */
export async function linkClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  let linked: Client;
  try {
    linked = await clientsApi.link(text(formData, "partyId"));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    // Virou cliente entre o aviso e o clique: abre a ficha que já existe.
    const existing = error.details as Partial<ExistingClient> | undefined;
    if (error.code === "CLIENT_ALREADY_EXISTS" && existing?.clientId) {
      redirect(`/${locale}/clients/${existing.clientId}`);
    }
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
      if (field === "citizenships") return [field, []];
      return [field, null];
    }),
  );
  const state = await call(locale, submission, () => clientsApi.update(text(formData, "clientId"), body));
  if (state?.ok) refresh();
  return state;
}

// ─── Números fiscais ──────────────────────────────────────────────────────────

/** Adiciona (sem `taxIdentifierId`) ou edita o valor de um número fiscal. O tipo não muda. */
export async function saveTaxIdentifierAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const clientId = text(formData, "clientId");
  const taxIdentifierId = text(formData, "taxIdentifierId");
  const submission = parseWithZod(formData, { schema: taxIdentifierSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const { type, value } = submission.value;
  const state = await call(locale, submission, () =>
    taxIdentifierId
      ? clientsApi.updateTaxIdentifier(clientId, taxIdentifierId, { value })
      : clientsApi.addTaxIdentifier(clientId, { type, value }),
  );
  if (state?.ok) refresh();
  return state;
}

export async function removeTaxIdentifierAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeTaxIdentifier(text(formData, "clientId"), text(formData, "taxIdentifierId")),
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

// ─── Documentos (repositório de arquivos) ─────────────────────────────────────
//
// O arquivo não passa por aqui (limite de corpo das funções da Vercel): o navegador pede as
// URLs assinadas, envia cada arquivo direto ao armazenamento e depois pede o registro.
// Essas ações são chamadas sem formulário, com valores vindos do navegador: só formatos
// simples passam adiante e a API confere tudo de novo.

/** Chama a API numa ação sem formulário: 401 encerra a sessão; erro vira resultado. */
async function attemptCall<T>(lang: unknown, request: () => Promise<T>): Promise<CallResult<T>> {
  try {
    return { ok: true, data: await request() };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(localeFrom(lang)));
    return { ok: false, error: { code: error.code, details: error.details } };
  }
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const field = (item: unknown, key: string): unknown =>
  typeof item === "object" && item !== null ? (item as Record<string, unknown>)[key] : undefined;

/** 1º passo do envio: uma URL assinada (10 min) por arquivo, na mesma ordem. */
export async function requestDocumentUploadsAction(input: {
  lang: string;
  clientId: string;
  files: UploadRequest[];
}): Promise<CallResult<UploadTicket[]>> {
  const files = asList(input.files).map((item) => ({
    fileName: asText(field(item, "fileName")),
    contentType: asText(field(item, "contentType")),
    sizeBytes: Number(field(item, "sizeBytes")),
  }));
  const result = await attemptCall(input.lang, () => clientsApi.requestUploads(asText(input.clientId), files));
  return result.ok ? { ok: true, data: result.data.uploads } : result;
}

/**
 * Dados de emissão vindos do navegador, só os que o tipo aceita (os outros não vão: a API
 * responderia `notApplicable`). Texto vazio = não informado (`null` ao editar, para limpar).
 * `omit`: campos que nem foram mostrados (ex.: número sensível sem permissão) e ficam de fora.
 */
function documentDetails(
  type: string,
  input: unknown,
  { clear, omit = [] }: { clear: boolean; omit?: string[] },
): Record<string, string | null> {
  const known = (PARTY_DOCUMENT_TYPES as readonly string[]).includes(type);
  const accepted: string[] = known ? acceptedDocumentFields(type as PartyDocumentType) : [];
  const details: Record<string, string | null> = {};
  for (const key of ["name", "number", "issuingCountry", "issuingAuthority", "issuingRegion", "issueDate", "expiryDate"]) {
    if (omit.includes(key)) continue;
    const value = asText(field(input, key)).trim();
    // O detalhe (`name`) vale para todos os tipos.
    if (key !== "name" && !accepted.includes(key)) {
      if (clear) details[key] = null;
      continue;
    }
    if (value) details[key] = value;
    else if (clear) details[key] = null;
  }
  return details;
}

/**
 * Último passo: registra os arquivos já enviados num documento novo (`type` e os dados de
 * emissão) ou num que já existe (`documentId`). A API confere cada arquivo antes de gravar.
 */
export async function saveDocumentUploadAction(input: {
  lang: string;
  clientId: string;
  documentId?: string;
  type?: PartyDocumentType;
  details?: Record<string, string>;
  files: UploadedFile[];
}): Promise<CallResult<null>> {
  const clientId = asText(input.clientId);
  const documentId = asText(input.documentId);
  const files = asList(input.files).map((item) => ({
    uploadKey: asText(field(item, "uploadKey")),
    fileName: asText(field(item, "fileName")),
  }));
  const result = await attemptCall(input.lang, async () => {
    if (documentId) {
      await clientsApi.addDocumentFiles(clientId, documentId, files);
      return null;
    }
    // Tipo desconhecido vai como veio: a API recusa (VALIDATION_FAILED em `type`).
    const type = asText(input.type) as PartyDocumentType;
    const details = documentDetails(type, input.details, { clear: false }) as PartyDocumentDetails;
    await clientsApi.createDocument(clientId, { type, ...details, files });
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** Link de leitura de um arquivo (~1 min), pedido na hora de abrir ou baixar. */
export async function documentFileUrlAction(input: {
  lang: string;
  clientId: string;
  documentId: string;
  fileId: string;
  disposition: FileDisposition;
}): Promise<CallResult<string>> {
  const disposition: FileDisposition = input.disposition === "attachment" ? "attachment" : "inline";
  const result = await attemptCall(input.lang, () =>
    clientsApi.documentFileUrl(
      asText(input.clientId),
      asText(input.documentId),
      asText(input.fileId),
      disposition,
    ),
  );
  return result.ok ? { ok: true, data: result.data.url } : result;
}

/**
 * Tipo e dados de emissão de um documento. Campo vazio limpa (em "Outro", a API exige o
 * nome). `omit` lista campos que a tela não mostrou (número sensível sem permissão): ficam
 * como estão.
 */
export async function updateDocumentAction(input: {
  lang: string;
  clientId: string;
  documentId: string;
  type: PartyDocumentType;
  details: Record<string, string>;
  omit?: string[];
}): Promise<CallResult<null>> {
  const type = asText(input.type) as PartyDocumentType;
  const omit = asList(input.omit).map(asText);
  const details = documentDetails(type, input.details, { clear: true, omit }) as PartyDocumentChanges;
  const result = await attemptCall(input.lang, async () => {
    await clientsApi.updateDocument(asText(input.clientId), asText(input.documentId), { type, ...details });
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** Remove um arquivo (409 PARTY_DOCUMENT_LAST_FILE no último: remova o documento). */
export async function removeDocumentFileAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeDocumentFile(
      text(formData, "clientId"),
      text(formData, "documentId"),
      text(formData, "fileId"),
    ),
  );
}

export async function removeDocumentAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeDocument(text(formData, "clientId"), text(formData, "documentId")),
  );
}
