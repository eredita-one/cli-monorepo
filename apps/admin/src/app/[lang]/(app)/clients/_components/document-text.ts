import { format } from "@repo/i18n/format";
import {
  acceptedDocumentFields,
  type DocumentDetailField,
  PARTY_DOCUMENT_TYPES,
  type PartyDocumentType,
} from "@repo/validation/party-documents";
import { daysUntil } from "./format";
import type { ClientsText } from "./types";

// Textos dos documentos da parte (aba Documentos) usados na lista, nas confirmações e no
// histórico. Funções puras: servem ao servidor e ao navegador.

type PartyDocumentsText = ClientsText["partyDocuments"];

/**
 * Como um documento aparece numa frase: "Histórico escolar (Ensino médio)", só o nome no
 * tipo Outro, só o tipo sem nome. Tipo desconhecido (evento antigo) aparece como veio.
 */
export function documentLabel(t: PartyDocumentsText, type: unknown, name: unknown): string {
  const label = typeof type === "string" ? (t.types[type as keyof PartyDocumentsText["types"]] ?? type) : "";
  const detail = typeof name === "string" && name.trim() ? name.trim() : "";
  if (type === "OTHER") return detail || label;
  return detail ? `${label} (${detail})` : label;
}

/** "1 arquivo", "3 arquivos" (plural pelas regras do idioma). */
export function fileCountText(t: PartyDocumentsText, locale: string, count: number): string {
  const form = new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other";
  return format(t.fileCount[form], { count });
}

/** Tamanho no formato do idioma: "820 kB", "1,2 MB". */
export function formatBytes(locale: string, bytes: number): string {
  const [value, unit] =
    bytes >= 1024 * 1024
      ? [bytes / (1024 * 1024), "megabyte"]
      : bytes >= 1024
        ? [bytes / 1024, "kilobyte"]
        : [bytes, "byte"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: "short",
    maximumFractionDigits: unit === "megabyte" ? 1 : 0,
  }).format(value);
}

/** Valores do formulário de um documento (texto; vazio = não informado). */
export type DocumentFormValues = Record<"name" | DocumentDetailField, string>;

export const EMPTY_DOCUMENT_VALUES: DocumentFormValues = {
  name: "",
  number: "",
  issuingCountry: "",
  issuingAuthority: "",
  issuingRegion: "",
  issueDate: "",
  expiryDate: "",
};

/**
 * Dados do documento prontos para validar ou enviar: só os campos que o tipo aceita e que
 * têm valor (texto vazio vira ausente).
 */
export function documentInput(type: string | null, values: DocumentFormValues) {
  const input: Record<string, string> = {};
  if (type) input.type = type;
  const known = (PARTY_DOCUMENT_TYPES as readonly string[]).includes(type ?? "");
  const accepted = known ? acceptedDocumentFields(type as PartyDocumentType) : [];
  for (const key of ["name", ...accepted] as const) {
    const value = values[key].trim();
    if (value) input[key] = value;
  }
  return input;
}

export type ExpiryState =
  | { kind: "expired" }
  | { kind: "today" }
  | { kind: "soon"; days: number }
  | { kind: "valid" };

/** Antecedência em dias a partir da qual a validade vira aviso. */
export const EXPIRY_WARNING_DAYS = 90;

/** Situação da validade de um documento (`AAAA-MM-DD`). */
export function expiryStateOf(expiryDate: string): ExpiryState {
  const days = daysUntil(expiryDate);
  if (days < 0) return { kind: "expired" };
  if (days === 0) return { kind: "today" };
  if (days <= EXPIRY_WARNING_DAYS) return { kind: "soon", days };
  return { kind: "valid" };
}
