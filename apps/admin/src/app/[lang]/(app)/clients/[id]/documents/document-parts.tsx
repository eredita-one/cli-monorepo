"use client";

import { format } from "@repo/i18n/format";
import { CountrySelect, Field, fieldClass, SelectField, type SelectGroup } from "@repo/ui/form";
import {
  acceptedDocumentFields,
  type DocumentFileContentType,
  MAX_DOCUMENT_NAME_LENGTH,
  MAX_DOCUMENT_NUMBER_LENGTH,
  PARTY_DOCUMENT_CATALOG,
  PARTY_DOCUMENT_GROUPS,
  PARTY_DOCUMENT_TYPE_GROUPS,
  type PartyDocumentGroup,
  type PartyDocumentType,
} from "@repo/validation/party-documents";
import {
  FileImage,
  FilePen,
  FileText,
  FolderOpen,
  GraduationCap,
  House,
  IdCard,
  Landmark,
  type LucideIcon,
  Receipt,
} from "lucide-react";
import { type DocumentFormValues, EMPTY_DOCUMENT_VALUES, expiryStateOf } from "../../_components/document-text";
import type { ClientsText } from "../../_components/types";

// Peças da aba Documentos usadas na lista e nos formulários.

export type PartyDocumentsText = ClientsText["partyDocuments"];

export const GROUP_ICONS: Record<PartyDocumentGroup, LucideIcon> = {
  identity: IdCard,
  residence: House,
  incomeAndBank: Landmark,
  propertyAndContracts: FilePen,
  tax: Receipt,
  education: GraduationCap,
  other: FolderOpen,
};

const isPdf = (contentType: string) => contentType === "application/pdf";

/** Ícone do arquivo (PDF ou imagem), com o nome do formato para leitores de tela. */
export function FileTypeIcon({
  contentType,
  a,
  className = "size-4",
}: {
  contentType: DocumentFileContentType | string;
  a: PartyDocumentsText;
  className?: string;
}) {
  const Icon = isPdf(contentType) ? FileText : FileImage;
  return (
    <Icon
      role="img"
      aria-label={isPdf(contentType) ? a.fileTypes.pdf : a.fileTypes.image}
      className={`${className} shrink-0 text-ink-faint`}
    />
  );
}

export function typeGroups(a: PartyDocumentsText): SelectGroup[] {
  return PARTY_DOCUMENT_GROUPS.map((group) => ({
    label: a.groups[group],
    options: PARTY_DOCUMENT_TYPE_GROUPS[group].map((type) => ({ value: type, label: a.types[type] })),
  }));
}

/** Etiqueta da validade: vencido (vermelho), perto de vencer (âmbar) ou a data (neutro). */
export function ExpiryBadge({ expiryDate, t, locale }: { expiryDate: string; t: ClientsText; locale: string }) {
  const state = expiryStateOf(expiryDate);
  const tone =
    state.kind === "expired"
      ? "border-red-200 bg-red-50 text-red-800"
      : state.kind === "valid"
        ? "border-line bg-[#f5f8f5] text-ink-soft"
        : "border-amber-200 bg-amber-50 text-amber-900";
  const text =
    state.kind === "expired"
      ? t.values.expired
      : state.kind === "today"
        ? t.values.expiresToday
        : state.kind === "soon"
          ? format(t.values.expiresIn, { days: state.days })
          : format(t.values.validUntil, { date: formatCivil(locale, expiryDate) });
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs whitespace-nowrap ${tone}`}>
      {text}
    </span>
  );
}

function formatCivil(locale: string, value: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00.000Z`),
  );
}

type FieldKey = keyof DocumentFormValues;

/** Mensagens (já traduzidas) de erro por campo do formulário de documento. */
export type DocumentFieldErrors = Partial<Record<FieldKey | "type", string>>;

const FORM_FIELDS: readonly string[] = ["type", ...Object.keys(EMPTY_DOCUMENT_VALUES)];
const messageOf = (t: ClientsText, code: string) =>
  (t.validation as Record<string, string>)[code] ?? t.validation.invalid;

/** Erros do Zod (códigos como mensagem) por campo. */
export function fieldErrorsFromIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
  t: ClientsText,
): DocumentFieldErrors {
  const found: DocumentFieldErrors = {};
  for (const issue of issues) {
    const key = String(issue.path[0]) as keyof DocumentFieldErrors;
    if (FORM_FIELDS.includes(key)) found[key] ??= messageOf(t, issue.message);
  }
  return found;
}

/** Erros de campo de um 400 VALIDATION_FAILED da API (vazio nos outros erros). */
export function fieldErrorsFromApi(error: { code: string; details?: unknown }, t: ClientsText): DocumentFieldErrors {
  const found: DocumentFieldErrors = {};
  if (error.code !== "VALIDATION_FAILED" || !Array.isArray(error.details)) return found;
  for (const { field = "", constraints = [] } of error.details as { field?: string; constraints?: string[] }[]) {
    const key = field as keyof DocumentFieldErrors;
    if (FORM_FIELDS.includes(key)) found[key] ??= messageOf(t, constraints[0] ?? "invalid");
  }
  return found;
}

/**
 * Tipo e dados de emissão de um documento. Só mostra o que o tipo aceita (catálogo): sem
 * número nos tipos que não o têm, sem validade nos que não vencem. O número sensível
 * (passaporte, identidade) fica travado, com o valor mascarado, para quem não pode vê-lo.
 */
export function DocumentFields({
  idPrefix,
  values,
  errors,
  onChange,
  type,
  onTypeChange,
  typeLocked,
  maskedNumber,
  canSensitive,
  disabled,
  locale,
  t,
}: {
  idPrefix: string;
  values: DocumentFormValues;
  /** Mensagens já traduzidas, por campo (`type` inclusive). */
  errors: DocumentFieldErrors;
  onChange: (patch: Partial<DocumentFormValues>) => void;
  type: string | null;
  onTypeChange: (value: string | null) => void;
  /** O tipo não pode mudar (documento com número sensível e quem edita não vê dados sensíveis). */
  typeLocked?: boolean;
  /** Número como a API devolveu (mascarado), na edição. */
  maskedNumber?: string | null;
  canSensitive: boolean;
  disabled?: boolean;
  locale: string;
  t: ClientsText;
}) {
  const a = t.partyDocuments;
  const rule = type ? PARTY_DOCUMENT_CATALOG[type as PartyDocumentType] : undefined;
  const accepted = rule ? acceptedDocumentFields(type as PartyDocumentType) : [];
  const has = (key: FieldKey) => accepted.includes(key as never);
  const other = type === "OTHER";
  const passport = rule?.number === "passport";
  const restricted = !!rule?.sensitive && !canSensitive;
  const id = (key: string) => `${idPrefix}-${key}`;
  const describe = (key: FieldKey | "type", hint?: string) =>
    errors[key] ? id(`${key}-error`) : hint ? id(`${key}-hint`) : undefined;

  const text = (key: FieldKey, props: { maxLength: number; className?: string; autoComplete?: string }) => (
    <input
      id={id(key)}
      name={key}
      value={values[key]}
      onChange={(event) => onChange({ [key]: event.target.value })}
      maxLength={props.maxLength}
      autoComplete={props.autoComplete ?? "off"}
      disabled={disabled}
      aria-invalid={!!errors[key] || undefined}
      aria-describedby={describe(key)}
      className={`${fieldClass(!!errors[key])} ${props.className ?? ""}`}
    />
  );
  const date = (key: "issueDate" | "expiryDate") => (
    <input
      id={id(key)}
      name={key}
      type="date"
      value={values[key]}
      onChange={(event) => onChange({ [key]: event.target.value })}
      disabled={disabled}
      aria-invalid={!!errors[key] || undefined}
      aria-describedby={describe(key)}
      className={fieldClass(!!errors[key])}
    />
  );

  const nameHint = other ? a.hints.nameOther : a.hints.name;
  const numberHint = restricted ? a.hints.numberRestricted : passport ? a.hints.numberPassport : undefined;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={id("type")} label={a.fields.type} error={errors.type} required>
        <SelectField
          id={id("type")}
          name="type"
          groups={typeGroups(a)}
          defaultValue={type ?? undefined}
          placeholder={t.values.selectPlaceholder}
          invalid={!!errors.type}
          disabled={disabled || typeLocked}
          describedBy={describe("type")}
          onValueChange={onTypeChange}
        />
      </Field>
      <Field id={id("name")} label={a.fields.name} required={other} error={errors.name} hint={nameHint}>
        {text("name", { maxLength: MAX_DOCUMENT_NAME_LENGTH })}
      </Field>

      {has("number") ? (
        <Field id={id("number")} label={a.fields.number} error={errors.number} hint={numberHint}>
          {restricted ? (
            // Sem a permissão o número não é informado nem alterado: só o valor mascarado.
            <input
              id={id("number")}
              value={maskedNumber ?? ""}
              placeholder={t.values.restricted}
              disabled
              readOnly
              aria-describedby={describe("number", numberHint)}
              className={fieldClass(false)}
            />
          ) : (
            text("number", { maxLength: MAX_DOCUMENT_NUMBER_LENGTH, className: passport ? "uppercase" : "" })
          )}
        </Field>
      ) : null}
      {has("issuingCountry") ? (
        <Field
          id={id("issuingCountry")}
          label={t.fields.issuingCountry}
          error={errors.issuingCountry}
          required={passport && !!values.number.trim()}
        >
          <CountrySelect
            key={`${id("issuingCountry")}-${type}`}
            id={id("issuingCountry")}
            name="issuingCountry"
            locale={locale}
            defaultValue={values.issuingCountry || undefined}
            placeholder={t.values.countryPlaceholder}
            labels={{ empty: t.values.noCountry, open: t.values.openCountries, clear: t.values.clearCountry }}
            invalid={!!errors.issuingCountry}
            disabled={disabled}
            describedBy={describe("issuingCountry")}
            onValueChange={(code) => onChange({ issuingCountry: code ?? "" })}
          />
        </Field>
      ) : null}
      {has("issuingAuthority") ? (
        <Field id={id("issuingAuthority")} label={t.fields.issuingAuthority} error={errors.issuingAuthority}>
          {text("issuingAuthority", { maxLength: 120 })}
        </Field>
      ) : null}
      {has("issuingRegion") ? (
        <Field id={id("issuingRegion")} label={t.fields.issuingRegion} error={errors.issuingRegion}>
          {text("issuingRegion", { maxLength: 80 })}
        </Field>
      ) : null}
      {has("issueDate") ? (
        <Field id={id("issueDate")} label={t.fields.issueDate} error={errors.issueDate}>
          {date("issueDate")}
        </Field>
      ) : null}
      {has("expiryDate") ? (
        <Field id={id("expiryDate")} label={t.fields.expiryDate} error={errors.expiryDate}>
          {date("expiryDate")}
        </Field>
      ) : null}
    </div>
  );
}
