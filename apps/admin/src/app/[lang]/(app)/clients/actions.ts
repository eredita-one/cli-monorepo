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
  type CreateClientValue,
  createClientSchema,
  formFieldName,
  isClientSection,
  linkClientSchema,
  taxIdentifierSchema,
} from "@repo/validation/clients";
import {
  type AddRelationshipValue,
  addRelationshipSchema,
  APPLICABLE_DETAIL_FIELDS,
  updateRelationshipSchema,
} from "@repo/validation/relationships";
import { acceptedDocumentFields, PARTY_DOCUMENT_TYPES, type PartyDocumentType } from "@repo/validation/party-documents";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { loadDictionary } from "@/i18n/get-dictionary";
import {
  type AddRelationshipBody,
  type CandidatePage,
  type Client,
  type ClientProfile,
  clientsApi,
  type CommercialChanges,
  type CommercialInput,
  type CreateClientBody,
  type ExistingClient,
  type FileDisposition,
  type NewRelatedPartyBody,
  type PartyDocumentChanges,
  type PartyDocumentDetails,
  type PartySubject,
  type PossibleDuplicate,
  type RelationshipChanges,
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

/**
 * De quem são os dados que a ação grava: o cliente (`clientId`) ou, com `relationshipId`, a
 * pessoa vinculada a ele. Vêm dos campos ocultos do formulário (ou do objeto da ação).
 */
const subjectOf = (formData: FormData): PartySubject => ({
  clientId: text(formData, "clientId"),
  ...(text(formData, "relationshipId") ? { relationshipId: text(formData, "relationshipId") } : {}),
});

/** O mesmo para as ações chamadas sem formulário (valores do navegador, só texto passa). */
const subjectFrom = (input: { clientId: string; relationshipId?: string }): PartySubject => {
  const relationshipId = asText(input.relationshipId);
  return { clientId: asText(input.clientId), ...(relationshipId ? { relationshipId } : {}) };
};

/** Tira `undefined` e texto vazio (POST: ausente = não informado). */
function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined && item !== ""),
  ) as T;
}

/** Bloco comercial do formulário → corpo da API (sem campos vazios nem lista vazia). */
function commercialBody(value: CreateClientValue["commercial"]): CommercialInput | undefined {
  if (!value) return undefined;
  const { interests, ...rest } = value;
  const body = {
    ...compact(rest),
    ...(interests?.length ? { interests } : {}),
  } as CommercialInput;
  return Object.keys(body).length > 0 ? body : undefined;
}

/** Cliente que já existe (nº e situação), para o aviso `CLIENT_ALREADY_EXISTS`. */
function existingOf(error: ApiError): ExistingClient | undefined {
  if (error.code !== "CLIENT_ALREADY_EXISTS") return undefined;
  const details = (error.details ?? {}) as Partial<ExistingClient>;
  return {
    clientId: details.clientId ?? null,
    number: details.number ?? null,
    status: details.status ?? null,
  };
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
  const { taxIdentifiers, addresses, commercial, ...rest } = submission.value;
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
    ...(commercialBody(commercial) ? { commercial: commercialBody(commercial) } : {}),
  };

  let created: Client;
  try {
    created = await clientsApi.create(body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    if (error.code === "TAX_IDENTIFIER_MATCH") {
      const match = error.details as TaxIdentifierMatch;
      // Já é cliente: busca o número e a situação para o aviso (a ficha pode não ser visível).
      const existing = match.clientId ? await existingFromSheet(match.clientId) : undefined;
      // Marca o número do tipo encontrado: só salva trocando-o (ou vinculando).
      const index = (taxIdentifiers ?? []).findIndex((item) => item.type === match.type);
      return {
        result: submission.reply({
          fieldErrors: index >= 0 ? { [`taxIdentifiers[${index}].value`]: ["taxIdentifierTaken"] } : {},
        }),
        match,
        existing,
        takenBy: match.name,
      };
    }
    if (error.code === "CLIENT_ALREADY_EXISTS") {
      return { result: submission.reply(), existing: existingOf(error) };
    }
    if (error.code === "CLIENT_POSSIBLE_DUPLICATE") {
      const { matches } = (error.details ?? {}) as { matches?: PossibleDuplicate[] };
      return { result: submission.reply(), duplicates: matches ?? [] };
    }
    return failure(submission, error);
  }
  return flashAndOpen(locale, created.id, (t) => t.created);
}

/** Lê o número e a situação de um cliente (nulos se a ficha não puder ser lida). */
async function existingFromSheet(clientId: string): Promise<ExistingClient> {
  try {
    const client = await clientsApi.get(clientId);
    return { clientId, number: client.number, status: client.status };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { clientId, number: null, status: null };
  }
}

/**
 * Vincula uma pessoa já cadastrada (do aviso de número fiscal ou da busca do cadastro),
 * com os dados comerciais, se vierem. Já é cliente: devolve o aviso, sem sobrescrever nada.
 */
export async function linkClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const submission = parseWithZod(formData, { schema: linkClientSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  let linked: Client;
  try {
    linked = await clientsApi.link(submission.value.partyId, commercialBody(submission.value.commercial));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    const existing = existingOf(error);
    if (existing) return { result: submission.reply(), existing };
    if (error.code === "VALIDATION_FAILED") return failure(submission, error);
    return { result: submission.reply(), error: { code: error.code, details: error.details } };
  }
  return flashAndOpen(locale, linked.id, (t) => t.linked);
}

// ─── Carteira (situação e consultor) ──────────────────────────────────────────

export async function deactivateClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () => clientsApi.deactivate(text(formData, "clientId")));
}

/** Reativa. Com `open=1` (aviso do cadastro), segue para a ficha do cliente. */
export async function reactivateClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const clientId = text(formData, "clientId");
  if (text(formData, "open") !== "1") return simple(formData, () => clientsApi.reactivate(clientId));
  const locale = localeOf(formData);
  try {
    await clientsApi.reactivate(clientId);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    return { error: { code: error.code, details: error.details } };
  }
  return flashAndOpen(locale, clientId, (t) => t.reactivated);
}

/** Texto vazio = sem consultor. */
export async function changeConsultantAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const consultantId = text(formData, "consultantId");
  return simple(formData, () => clientsApi.changeConsultant(text(formData, "clientId"), consultantId || null));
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
  // Estado civil é dado sensível: o formulário só o traz (`withCivil`) para quem pode editá-lo;
  // sem isso, ele sai do PATCH (ausente não muda), em vez de ser limpo.
  const sent: readonly string[] =
    section === "personal" && text(formData, "withCivil") !== "1"
      ? fields.filter((field) => field !== "maritalStatus")
      : fields;
  const body = Object.fromEntries(
    sent.map((field) => {
      const current = value[field];
      if (current !== undefined) return [field, current];
      if (field === "useSocialName") return [field, false];
      if (field === "citizenships" || field === "interests") return [field, []];
      return [field, null];
    }),
  );
  const subject = subjectOf(formData);
  // Dados comerciais são só do cliente: a pessoa vinculada não os tem.
  if (section === "commercial" && subject.relationshipId) return { error: { code: "UNKNOWN" } };
  const state = await call(locale, submission, () =>
    section === "commercial"
      ? clientsApi.updateCommercial(subject.clientId, body as CommercialChanges)
      : clientsApi.update(subject, body),
  );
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
  const subject = subjectOf(formData);
  const taxIdentifierId = text(formData, "taxIdentifierId");
  const submission = parseWithZod(formData, { schema: taxIdentifierSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const { type, value } = submission.value;
  const state = await call(locale, submission, () =>
    taxIdentifierId
      ? clientsApi.updateTaxIdentifier(subject, taxIdentifierId, { value })
      : clientsApi.addTaxIdentifier(subject, { type, value }),
  );
  if (state?.ok) refresh();
  return state;
}

export async function removeTaxIdentifierAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeTaxIdentifier(subjectOf(formData), text(formData, "taxIdentifierId")),
  );
}

// ─── Endereços ────────────────────────────────────────────────────────────────

/** Adiciona (sem `addressId`) ou edita um endereço. */
export async function saveAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const subject = subjectOf(formData);
  const addressId = text(formData, "addressId");
  const submission = parseWithZod(formData, { schema: addressSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const value = submission.value;
  const state = await call(locale, submission, () =>
    addressId
      ? clientsApi.updateAddress(subject, addressId, {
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
      : clientsApi.addAddress(subject, compact(value)),
  );
  if (state?.ok) refresh();
  return state;
}

export async function removeAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeAddress(subjectOf(formData), text(formData, "addressId")),
  );
}

export async function setPrimaryAddressAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.setPrimaryAddress(subjectOf(formData), text(formData, "addressId")),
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
  /** Com ele, os documentos são da pessoa vinculada. */
  relationshipId?: string;
  files: UploadRequest[];
}): Promise<CallResult<UploadTicket[]>> {
  const files = asList(input.files).map((item) => ({
    fileName: asText(field(item, "fileName")),
    contentType: asText(field(item, "contentType")),
    sizeBytes: Number(field(item, "sizeBytes")),
  }));
  const result = await attemptCall(input.lang, () => clientsApi.requestUploads(subjectFrom(input), files));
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
  relationshipId?: string;
  documentId?: string;
  type?: PartyDocumentType;
  details?: Record<string, string>;
  files: UploadedFile[];
}): Promise<CallResult<null>> {
  const subject = subjectFrom(input);
  const documentId = asText(input.documentId);
  const files = asList(input.files).map((item) => ({
    uploadKey: asText(field(item, "uploadKey")),
    fileName: asText(field(item, "fileName")),
  }));
  const result = await attemptCall(input.lang, async () => {
    if (documentId) {
      await clientsApi.addDocumentFiles(subject, documentId, files);
      return null;
    }
    // Tipo desconhecido vai como veio: a API recusa (VALIDATION_FAILED em `type`).
    const type = asText(input.type) as PartyDocumentType;
    const details = documentDetails(type, input.details, { clear: false }) as PartyDocumentDetails;
    await clientsApi.createDocument(subject, { type, ...details, files });
    return null;
  });
  if (result.ok) refresh();
  return result;
}

/** Link de leitura de um arquivo (~1 min), pedido na hora de abrir ou baixar. */
export async function documentFileUrlAction(input: {
  lang: string;
  clientId: string;
  relationshipId?: string;
  documentId: string;
  fileId: string;
  disposition: FileDisposition;
}): Promise<CallResult<string>> {
  const disposition: FileDisposition = input.disposition === "attachment" ? "attachment" : "inline";
  const result = await attemptCall(input.lang, () =>
    clientsApi.documentFileUrl(
      subjectFrom(input),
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
  relationshipId?: string;
  documentId: string;
  type: PartyDocumentType;
  details: Record<string, string>;
  omit?: string[];
}): Promise<CallResult<null>> {
  const type = asText(input.type) as PartyDocumentType;
  const omit = asList(input.omit).map(asText);
  const details = documentDetails(type, input.details, { clear: true, omit }) as PartyDocumentChanges;
  const result = await attemptCall(input.lang, async () => {
    await clientsApi.updateDocument(subjectFrom(input), asText(input.documentId), { type, ...details });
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
      subjectOf(formData),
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
    clientsApi.removeDocument(subjectOf(formData), text(formData, "documentId")),
  );
}

// ─── Busca de pessoas já cadastradas (cadastro de cliente) ────────────────────

/** Candidatos para o cadastro: a API só busca com 2 letras ou mais (antes disso, lista vazia). */
export async function searchCandidatesAction(input: {
  lang: string;
  search: string;
  type?: string;
}): Promise<CallResult<CandidatePage>> {
  const search = asText(input.search).trim().slice(0, 100);
  const type = input.type === "NATURAL_PERSON" || input.type === "LEGAL_ENTITY" ? input.type : undefined;
  if (search.length < 2) return { ok: true, data: { items: [], total: 0, page: 1, pageSize: 20 } };
  return attemptCall(input.lang, () => clientsApi.candidates({ search, type, pageSize: 20 }));
}

// ─── Relações ─────────────────────────────────────────────────────────────────

/** Pessoa nova da relação → corpo da API (sem campos vazios nem listas vazias). */
function newPartyBody(value: NonNullable<AddRelationshipValue["newParty"]>): NewRelatedPartyBody {
  const { taxIdentifiers, confirmPossibleDuplicate, ...rest } = value;
  const { citizenships, ...profile } = rest as typeof rest & { citizenships?: NewRelatedPartyBody["citizenships"] };
  return {
    ...compact(profile as Partial<ClientProfile> & { type: NewRelatedPartyBody["type"] }),
    ...(profile.type === "NATURAL_PERSON" ? { useSocialName: !!(profile as { useSocialName?: boolean }).useSocialName } : {}),
    ...(citizenships?.length ? { citizenships } : {}),
    ...(taxIdentifiers?.length ? { taxIdentifiers: taxIdentifiers.map(compact) } : {}),
    ...(confirmPossibleDuplicate ? { confirmPossibleDuplicate: true } : {}),
  };
}

/**
 * Adiciona uma relação ao cliente, com uma pessoa já cadastrada (`partyId`) ou uma nova.
 * Os avisos da pessoa nova (número fiscal de quem já existe, mesmo nome) voltam no estado
 * para a tela oferecer "usar essa pessoa" (reenvia com `partyId`).
 */
export async function addRelationshipAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const clientId = text(formData, "clientId");
  const submission = parseWithZod(formData, { schema: addRelationshipSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const { relation, partyId, newParty, details } = submission.value;
  const detailsBody = details ? (compact(details) as RelationshipChanges) : undefined;
  const common = { relation, ...(detailsBody && Object.keys(detailsBody).length > 0 ? { details: detailsBody } : {}) };
  const body: AddRelationshipBody = newParty
    ? { ...common, newParty: newPartyBody(newParty) }
    : { ...common, partyId: partyId! };

  try {
    await clientsApi.addRelationship(clientId, body);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) redirect(sessionEndPath(locale));
    if (error.code === "TAX_IDENTIFIER_MATCH") {
      const match = error.details as TaxIdentifierMatch;
      // Marca o número do tipo encontrado: só segue trocando-o (ou usando a pessoa).
      const index = (newParty?.taxIdentifiers ?? []).findIndex((item) => item.type === match.type);
      return {
        result: submission.reply({
          fieldErrors: index >= 0 ? { [`newParty.taxIdentifiers[${index}].value`]: ["taxIdentifierTaken"] } : {},
        }),
        match,
        takenBy: match.name,
      };
    }
    if (error.code === "CLIENT_POSSIBLE_DUPLICATE") {
      const { matches } = (error.details ?? {}) as { matches?: PossibleDuplicate[] };
      return { result: submission.reply(), duplicates: matches ?? [] };
    }
    if (error.code === "VALIDATION_FAILED") return failure(submission, error);
    return { result: submission.reply(), error: { code: error.code, details: error.details } };
  }
  refresh();
  return { ok: true, result: submission.reply({ resetForm: true }) };
}

/** Altera os dados da relação: só os campos do tipo; campo vazio limpa (`null`). */
export async function updateRelationshipAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const locale = localeOf(formData);
  const submission = parseWithZod(formData, { schema: updateRelationshipSchema });
  if (submission.status !== "success") return { result: submission.reply() };

  const value = submission.value;
  const body = Object.fromEntries(
    APPLICABLE_DETAIL_FIELDS[value.type].map((field) => [field, value[field] ?? null]),
  ) as RelationshipChanges;
  const state = await call(locale, submission, () =>
    clientsApi.updateRelationship(text(formData, "clientId"), text(formData, "relationshipId"), body),
  );
  if (state?.ok) refresh();
  return state;
}

/** Remove a relação (lançamento errado; fim de união ou tutela é `endDate`). */
export async function removeRelationshipAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  return simple(formData, () =>
    clientsApi.removeRelationship(text(formData, "clientId"), text(formData, "relationshipId")),
  );
}
