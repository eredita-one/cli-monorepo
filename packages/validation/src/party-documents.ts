import { z } from "zod";
import { isCountryCode } from "./countries";

/*
 * Documentos da parte (aba Documentos): cada documento tem um tipo, dados de emissão que
 * dependem do tipo (número, emissor, datas) e um ou mais arquivos. Espelha o catálogo da
 * API (`people/domain/value-objects/party-document-catalog.ts`, `entities/party-document.ts`
 * e `document-file.ts`; rotas `/admin/clients/:id/documents`) para avisar antes do envio;
 * a API confere de novo, inclusive o tipo verdadeiro pelos primeiros bytes do arquivo.
 *
 * Passaporte e codice fiscale AQUI são documentos com arquivo; os números fiscais (CPF,
 * CNPJ, codice fiscale, partita IVA) ficam em `tax-identifiers.ts`.
 *
 * As mensagens são CÓDIGOS (`required`, `notApplicable`...), traduzidos na tela.
 */

export const PARTY_DOCUMENT_TYPES = [
  "PASSPORT",
  "CODICE_FISCALE",
  "ID_CARD",
  "BIRTH_CERTIFICATE",
  "MARRIAGE_CERTIFICATE",
  "PROOF_OF_RESIDENCE",
  "PROOF_OF_INCOME",
  "POWER_OF_ATTORNEY",
  "BANK_DOCUMENT",
  "DEED",
  "CONTRACT",
  "TAX_DOCUMENT",
  "SCHOOL_RECORD",
  "OTHER",
] as const;
export type PartyDocumentType = (typeof PARTY_DOCUMENT_TYPES)[number];

// ─── Catálogo ─────────────────────────────────────────────────────────────────

/**
 * - `none`: o documento não tem número próprio (enviar número dá `notApplicable`);
 * - `free`: texto livre;
 * - `passport`: de 5 a 20 letras e números, gravado em maiúsculas.
 */
export type DocumentNumberKind = "none" | "free" | "passport";

export type PartyDocumentRule = {
  number: DocumentNumberKind;
  /** Aceita data de validade. */
  expiry: boolean;
  /** O número só aparece (mascarado) a quem pode ver dados sensíveis. */
  sensitive: boolean;
};

const rule = (number: DocumentNumberKind, expiry: boolean, sensitive = false): PartyDocumentRule => ({
  number,
  expiry,
  sensitive,
});

/** Espelho de `PARTY_DOCUMENT_CATALOG` da API. País, órgão, região e emissão valem para todos. */
export const PARTY_DOCUMENT_CATALOG: Record<PartyDocumentType, PartyDocumentRule> = {
  PASSPORT: rule("passport", true, true),
  CODICE_FISCALE: rule("none", true),
  ID_CARD: rule("free", true, true),
  BIRTH_CERTIFICATE: rule("free", false),
  MARRIAGE_CERTIFICATE: rule("free", false),
  PROOF_OF_RESIDENCE: rule("none", false),
  PROOF_OF_INCOME: rule("none", false),
  POWER_OF_ATTORNEY: rule("free", true),
  BANK_DOCUMENT: rule("none", false),
  DEED: rule("free", false),
  CONTRACT: rule("free", true),
  TAX_DOCUMENT: rule("none", false),
  SCHOOL_RECORD: rule("none", false),
  OTHER: rule("free", true),
};

/** Grupos da lista de tipos e do filtro da aba (a mesma ordem da API). */
export const PARTY_DOCUMENT_TYPE_GROUPS = {
  identity: ["PASSPORT", "CODICE_FISCALE", "ID_CARD", "BIRTH_CERTIFICATE", "MARRIAGE_CERTIFICATE"],
  residence: ["PROOF_OF_RESIDENCE"],
  incomeAndBank: ["PROOF_OF_INCOME", "POWER_OF_ATTORNEY", "BANK_DOCUMENT"],
  propertyAndContracts: ["DEED", "CONTRACT"],
  tax: ["TAX_DOCUMENT"],
  education: ["SCHOOL_RECORD"],
  other: ["OTHER"],
} as const satisfies Record<string, readonly PartyDocumentType[]>;
export type PartyDocumentGroup = keyof typeof PARTY_DOCUMENT_TYPE_GROUPS;
export const PARTY_DOCUMENT_GROUPS = Object.keys(PARTY_DOCUMENT_TYPE_GROUPS) as PartyDocumentGroup[];

export function partyDocumentGroupOf(type: PartyDocumentType): PartyDocumentGroup {
  return PARTY_DOCUMENT_GROUPS.find((group) =>
    (PARTY_DOCUMENT_TYPE_GROUPS[group] as readonly string[]).includes(type),
  )!;
}

export function isPartyDocumentGroup(value: string): value is PartyDocumentGroup {
  return (PARTY_DOCUMENT_GROUPS as string[]).includes(value);
}

/** Campos de emissão que o tipo aceita (os demais dão `notApplicable`). */
export type DocumentDetailField =
  | "number"
  | "issuingCountry"
  | "issuingAuthority"
  | "issuingRegion"
  | "issueDate"
  | "expiryDate";

export function acceptedDocumentFields(type: PartyDocumentType): DocumentDetailField[] {
  const { number, expiry } = PARTY_DOCUMENT_CATALOG[type];
  return [
    ...(number === "none" ? [] : (["number"] as const)),
    "issuingCountry",
    "issuingAuthority",
    "issuingRegion",
    "issueDate",
    ...(expiry ? (["expiryDate"] as const) : []),
  ];
}

/** Número do passaporte: de 5 a 20 letras e números, em maiúsculas. */
export function normalizePassportNumber(value: string): string | null {
  const number = value.replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-Z]{5,20}$/.test(number) ? number : null;
}

// ─── Arquivos ─────────────────────────────────────────────────────────────────

/** Só PDF, JPG e PNG (decisão do usuário). */
export const DOCUMENT_FILE_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type DocumentFileContentType = (typeof DOCUMENT_FILE_CONTENT_TYPES)[number];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Arquivos enviados de uma vez. */
export const MAX_FILES_PER_REQUEST = 10;
/** Arquivos num mesmo documento. */
export const MAX_FILES_PER_DOCUMENT = 30;

/** `accept` do campo de arquivo: extensões e tipos (o Windows às vezes não informa o tipo). */
export const DOCUMENT_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const BY_EXTENSION: Record<string, DocumentFileContentType> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

const isContentType = (value: string): value is DocumentFileContentType =>
  (DOCUMENT_FILE_CONTENT_TYPES as readonly string[]).includes(value);

/**
 * Tipo de um arquivo escolhido: o informado pelo navegador, se aceito; senão o da extensão
 * (tipo vazio ou genérico, como `application/octet-stream`). `null`: formato não aceito.
 */
export function contentTypeOf(file: { name: string; type: string }): DocumentFileContentType | null {
  const type = file.type.trim().toLowerCase();
  if (isContentType(type)) return type;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  return BY_EXTENSION[extension] ?? null;
}

export type FileProblem = "unsupportedType" | "tooLarge" | "empty";

/** Problema de um arquivo antes do envio (formato, vazio, maior que 10 MB) ou `null`. */
export function checkDocumentFile(file: { name: string; type: string; size: number }): FileProblem | null {
  if (!contentTypeOf(file)) return "unsupportedType";
  if (file.size <= 0) return "empty";
  if (file.size > MAX_FILE_BYTES) return "tooLarge";
  return null;
}

// ─── Dados do documento ───────────────────────────────────────────────────────

export const MAX_DOCUMENT_NAME_LENGTH = 160;
export const MAX_DOCUMENT_NUMBER_LENGTH = 30;

/** "Hoje" no fuso mais adiantado (UTC+14), como a API: nunca recusa o hoje de ninguém. */
function latestToday(): string {
  return new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
}

const OLDEST_DATE = "1900-01-01";

function isCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const text = (max: number) => z.string().trim().max(max, "maxLength").optional();
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "invalidDate")
  .refine(isCalendarDate, "invalidDate");

/**
 * Dados de um documento: o tipo e, conforme o catálogo, número, emissor e datas. Campo que
 * o tipo não aceita dá `notApplicable`; "Outro" exige o nome; passaporte com número exige
 * número válido e país emissor.
 */
export const partyDocumentSchema = z
  .object({
    type: z.enum(PARTY_DOCUMENT_TYPES, { error: "required" }),
    name: text(MAX_DOCUMENT_NAME_LENGTH),
    number: text(MAX_DOCUMENT_NUMBER_LENGTH),
    issuingCountry: z
      .string()
      .trim()
      .toUpperCase()
      .refine(isCountryCode, "isIso31661Alpha2")
      .optional(),
    issuingAuthority: text(120),
    issuingRegion: text(80),
    issueDate: date.optional(),
    expiryDate: date.optional(),
  })
  .superRefine(
    (doc, ctx) => {
      const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      const catalog = PARTY_DOCUMENT_CATALOG[doc.type];
      if (doc.type === "OTHER" && !doc.name?.trim()) add("name", "required");
      if (catalog && doc.number) {
        if (catalog.number === "none") add("number", "notApplicable");
        else if (catalog.number === "passport") {
          if (!normalizePassportNumber(doc.number)) add("number", "isPassportNumber");
          // O passaporte só é único por país: sem país não haveria como conferir.
          if (!doc.issuingCountry) add("issuingCountry", "required");
        }
      }
      if (catalog && !catalog.expiry && doc.expiryDate) add("expiryDate", "notApplicable");
      if (doc.issueDate) {
        if (doc.issueDate > latestToday()) add("issueDate", "futureDate");
        if (doc.issueDate < OLDEST_DATE) add("issueDate", "tooOld");
      }
      if (doc.issueDate && doc.expiryDate && doc.expiryDate < doc.issueDate) {
        add("expiryDate", "expiryBeforeIssue");
      }
    },
    { when: () => true },
  );
export type PartyDocumentValue = z.infer<typeof partyDocumentSchema>;
