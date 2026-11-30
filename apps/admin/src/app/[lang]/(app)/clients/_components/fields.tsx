"use client";

import { getInputProps, getTextareaProps } from "@conform-to/react";
import { format } from "@repo/i18n/format";
import {
  CountrySelect,
  Field,
  fieldClass,
  MaskedInput,
  PhoneField,
  SelectField,
  type SelectOption,
} from "@repo/ui/form";
import type { DocumentType } from "@repo/validation/documents";
import type { AnyField, ClientsText } from "./types";

// Campos do cadastro de clientes ligados ao Conform: nome, valor inicial, erro embaixo
// (traduzido do código, venha do navegador ou da API) e `aria-*`.

/** Mensagem do primeiro erro do campo. `takenBy`: nome de quem já tem o documento. */
export function errorOf(field: AnyField, t: ClientsText, takenBy?: string): string | undefined {
  const code = field.errors?.[0];
  if (!code) return undefined;
  if (code === "documentTaken" && takenBy) {
    return format(t.validation.documentTakenBy, { name: takenBy });
  }
  const messages: Record<string, string> = t.validation;
  return messages[code] ?? t.validation.invalid;
}

const initial = (field: AnyField) =>
  typeof field.initialValue === "string" ? field.initialValue : undefined;

type Common = {
  field: AnyField;
  label: string;
  t: ClientsText;
  required?: boolean;
  hint?: string;
  className?: string;
};

export function TextField({
  field,
  label,
  t,
  required,
  hint,
  className,
  type = "text",
  autoComplete = "off",
  maxLength,
  placeholder,
}: Common & { type?: "text" | "email"; autoComplete?: string; maxLength?: number; placeholder?: string }) {
  const { key, ...props } = getInputProps(field, { type });
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} hint={hint} required={required} className={className}>
      <input
        key={key}
        {...props}
        // A validação é do Zod e da API (mensagens traduzidas), não do navegador.
        required={false}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={fieldClass(!!field.errors)}
      />
    </Field>
  );
}

export function DateField({ field, label, t, required, hint, className }: Common) {
  const { key, ...props } = getInputProps(field, { type: "date" });
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} hint={hint} required={required} className={className}>
      <input key={key} {...props} required={false} className={fieldClass(!!field.errors)} />
    </Field>
  );
}

export function TextAreaField({ field, label, t, hint, className }: Common) {
  const { key, ...props } = getTextareaProps(field);
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} hint={hint} className={className}>
      <textarea key={key} {...props} required={false} rows={4} className={fieldClass(!!field.errors)} />
    </Field>
  );
}

export function CheckboxField({ field, label, className = "" }: { field: AnyField; label: string; className?: string }) {
  const { key, ...props } = getInputProps(field, { type: "checkbox" });
  return (
    <label className={`flex items-center gap-2 text-[13px] text-ink-soft ${className}`}>
      <input key={key} {...props} className="size-4 accent-brand-700" />
      {label}
    </label>
  );
}

/** Lista de opções (Base UI Select). `emptyLabel`: opção que deixa vazio. */
export function OptionField({
  field,
  label,
  t,
  required,
  hint,
  className,
  options,
  emptyLabel,
  disabled,
  onChange,
}: Common & {
  options: readonly SelectOption[];
  emptyLabel?: string;
  disabled?: boolean;
  onChange?: (value: string | null) => void;
}) {
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} hint={hint} required={required} className={className}>
      <SelectField
        key={field.key}
        id={field.id}
        name={field.name}
        options={options}
        defaultValue={initial(field)}
        placeholder={t.values.selectPlaceholder}
        emptyLabel={emptyLabel}
        invalid={!!field.errors}
        disabled={disabled}
        describedBy={field.errors ? field.errorId : undefined}
        onValueChange={onChange}
      />
    </Field>
  );
}

export function CountryField({
  field,
  label,
  t,
  locale,
  required,
  hint,
  className,
  onChange,
}: Common & { locale: string; onChange?: (code: string | null) => void }) {
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} hint={hint} required={required} className={className}>
      <CountrySelect
        key={field.key}
        id={field.id}
        name={field.name}
        locale={locale}
        defaultValue={initial(field)}
        placeholder={t.values.countryPlaceholder}
        labels={{ empty: t.values.noCountry, open: t.values.openCountries, clear: t.values.clearCountry }}
        invalid={!!field.errors}
        describedBy={field.errors ? field.errorId : undefined}
        clearable={!required}
        onValueChange={onChange}
      />
    </Field>
  );
}

export function PhoneInputField({ field, label, t, locale, className }: Common & { locale: string }) {
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} className={className}>
      <PhoneField
        key={field.key}
        id={field.id}
        name={field.name}
        locale={locale}
        defaultValue={initial(field)}
        labels={{ country: t.values.countryPicker, international: t.values.international }}
        invalid={!!field.errors}
        describedBy={field.errors ? field.errorId : undefined}
      />
    </Field>
  );
}

/** Máscara de digitação de cada documento (o passaporte vai em texto livre). */
const DOCUMENT_MASKS = {
  CPF: "cpf",
  CNPJ: "cnpj",
  CODICE_FISCALE: "codiceFiscale",
  PARTITA_IVA: "partitaIva",
} as const satisfies Partial<Record<DocumentType, string>>;

/** Número do documento com a máscara do tipo; passaporte em texto. */
export function DocumentNumberField({
  field,
  label,
  t,
  type,
  takenBy,
  className,
}: Common & { type: DocumentType; takenBy?: string }) {
  const error = errorOf(field, t, takenBy);
  const aria = {
    id: field.id,
    name: field.name,
    "aria-invalid": field.errors ? true : undefined,
    "aria-describedby": field.errors ? field.errorId : undefined,
  };
  return (
    <Field id={field.id} label={label} error={error} required className={className}>
      {type === "PASSPORT" ? (
        <input
          key={`${field.key}-${type}`}
          {...aria}
          defaultValue={initial(field)}
          maxLength={30}
          autoComplete="off"
          className={`${fieldClass(!!field.errors)} uppercase`}
        />
      ) : (
        <MaskedInput
          key={`${field.key}-${type}`}
          {...aria}
          kind={DOCUMENT_MASKS[type]}
          defaultValue={initial(field)}
          invalid={!!field.errors}
        />
      )}
    </Field>
  );
}

/** Código postal com a máscara do país (CEP no Brasil, CAP na Itália). */
export function PostalCodeField({
  field,
  t,
  country,
  className,
}: { field: AnyField; t: ClientsText; country: string | null; className?: string }) {
  const label =
    country === "BR" ? t.fields.postalCodeBR : country === "IT" ? t.fields.postalCodeIT : t.fields.postalCode;
  const aria = {
    id: field.id,
    name: field.name,
    "aria-invalid": field.errors ? true : undefined,
    "aria-describedby": field.errors ? field.errorId : undefined,
  };
  return (
    <Field id={field.id} label={label} error={errorOf(field, t)} className={className}>
      {country === "BR" || country === "IT" ? (
        <MaskedInput
          key={`${field.key}-${country}`}
          {...aria}
          kind={country === "BR" ? "cep" : "cap"}
          defaultValue={initial(field)}
          invalid={!!field.errors}
        />
      ) : (
        <input
          key={`${field.key}-other`}
          {...aria}
          defaultValue={initial(field)}
          maxLength={12}
          autoComplete="off"
          className={`${fieldClass(!!field.errors)} uppercase`}
        />
      )}
    </Field>
  );
}

/** Opções de um enum com os rótulos do dicionário. */
export function optionsOf<T extends string>(values: readonly T[], labels: Record<T, string>): SelectOption[] {
  return values.map((value) => ({ value, label: labels[value] }));
}
