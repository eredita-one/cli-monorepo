"use client";

import { RestrictedValue } from "@repo/ui/form";
import { buttonClass } from "@repo/ui/dashboard/styles";
import {
  ADDRESS_TYPES,
  LOCALES,
  MARITAL_STATUSES,
  NATIONALITY_ACQUISITIONS,
  PROPERTY_REGIMES,
  SEXES,
  UNION_STATUSES,
} from "@repo/validation/clients";
import { DOCUMENT_CATALOG, type DocumentType } from "@repo/validation/documents";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  CheckboxField,
  CountryField,
  DateField,
  DocumentNumberField,
  OptionField,
  optionsOf,
  PhoneInputField,
  PostalCodeField,
  TextAreaField,
  TextField,
} from "./fields";
import type { AnyField, AnyFields, ClientsText, ListIntents } from "./types";

// Grupos de campos de cada seção da ficha. O mesmo grupo serve ao cadastro novo (todas as
// seções num formulário só) e à edição de uma seção na ficha (formulário só dela).

type Props = { fields: AnyFields; t: ClientsText };
type WithLocale = Props & { locale: string };

const grid = "grid gap-4 sm:grid-cols-2";

export function NaturalIdentityFields({ fields, t }: Props) {
  return (
    <div className={grid}>
      <TextField field={fields.givenNames!} label={t.fields.givenNames} t={t} required maxLength={120} />
      <TextField field={fields.familyNames!} label={t.fields.familyNames} t={t} maxLength={120} />
      <TextField
        field={fields.socialName!}
        label={t.fields.socialName}
        t={t}
        hint={t.hints.socialName}
        maxLength={160}
      />
      <div className="flex items-end pb-2.5">
        <CheckboxField field={fields.useSocialName!} label={t.fields.useSocialName} />
      </div>
      <OptionField
        field={fields.sex!}
        label={t.fields.sex}
        t={t}
        options={optionsOf(SEXES, t.sexes)}
        emptyLabel={t.values.notInformed}
      />
      <TextField field={fields.occupation!} label={t.fields.occupation} t={t} maxLength={120} />
    </div>
  );
}

export function LegalIdentityFields({ fields, t }: Props) {
  return (
    <div className={grid}>
      <TextField
        field={fields.legalName!}
        label={t.fields.legalName}
        t={t}
        required
        maxLength={200}
        className="sm:col-span-2"
      />
      <TextField field={fields.tradeName!} label={t.fields.tradeName} t={t} maxLength={160} />
      <DateField field={fields.incorporationDate!} label={t.fields.incorporationDate} t={t} />
    </div>
  );
}

export function BirthFields({ fields, form, t, locale }: WithLocale & { form: ListIntents }) {
  const nationalities = fields.nationalities!;
  const items = nationalities.getFieldList();
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <DateField field={fields.birthDate!} label={t.fields.birthDate} t={t} />
        <CountryField field={fields.birthCountry!} label={t.fields.birthCountry} t={t} locale={locale} />
        <TextField field={fields.birthCity!} label={t.fields.birthCity} t={t} maxLength={120} />
      </div>

      <fieldset className="space-y-2.5">
        <legend className="mb-1 text-[13px] font-medium text-ink-soft">{t.fields.nationalities}</legend>
        {items.length === 0 ? <p className="text-xs text-ink-faint">{t.hints.noNationalities}</p> : null}
        {items.map((item, index) => {
          const parts = item.getFieldset();
          return (
            <div key={item.key} className="grid items-start gap-3 rounded-lg border border-line-soft p-3 sm:grid-cols-[1fr_1fr_auto]">
              <CountryField
                field={parts.country!}
                label={t.fields.nationalityCountry}
                t={t}
                locale={locale}
                required
              />
              <OptionField
                field={parts.acquisition!}
                label={t.fields.nationalityAcquisition}
                t={t}
                required
                options={optionsOf(NATIONALITY_ACQUISITIONS, t.acquisitions)}
              />
              <button
                type="button"
                aria-label={t.actions.removeItem}
                title={t.actions.remove}
                onClick={() => form.remove({ name: nationalities.name, index })}
                className={`${buttonClass("ghost", "icon")} self-end sm:mb-1`}
              >
                <Trash2 aria-hidden />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() =>
            form.insert({ name: nationalities.name, defaultValue: { acquisition: "BIRTH" } })
          }
          className={buttonClass("outline", "sm")}
        >
          <Plus aria-hidden />
          {t.actions.addNationality}
        </button>
      </fieldset>
    </div>
  );
}

/**
 * Estado civil, regime de bens e país do casamento (dados sensíveis). O regime e o país só
 * aparecem com casamento, união civil ou união estável; sem eles, a API apaga os dois.
 */
export function CivilFields({ fields, t, locale, restricted }: WithLocale & { restricted?: boolean }) {
  const initialStatus = typeof fields.maritalStatus?.initialValue === "string" ? fields.maritalStatus.initialValue : null;
  const [status, setStatus] = useState<string | null>(initialStatus);
  if (restricted) {
    return (
      <p className="flex items-center gap-2 text-[13px] text-ink-muted">
        <RestrictedValue label={t.values.restricted} />
        {t.hints.restricted}
      </p>
    );
  }
  const union = !!status && UNION_STATUSES.includes(status);
  return (
    <div className="space-y-4">
      <div className={grid}>
        <OptionField
          field={fields.maritalStatus!}
          label={t.fields.maritalStatus}
          t={t}
          options={optionsOf(MARITAL_STATUSES, t.maritalStatuses)}
          emptyLabel={t.values.notInformed}
          onChange={setStatus}
        />
        {union ? (
          <CountryField
            field={fields.marriageCountry!}
            label={t.fields.marriageCountry}
            t={t}
            locale={locale}
            hint={t.hints.marriageCountry}
          />
        ) : null}
      </div>
      {union ? (
        <OptionField
          field={fields.propertyRegime!}
          label={t.fields.propertyRegime}
          t={t}
          options={optionsOf(PROPERTY_REGIMES, t.propertyRegimes)}
          emptyLabel={t.values.notInformed}
          hint={t.hints.regimeNote}
        />
      ) : null}
    </div>
  );
}

export function ParentsFields({ fields, t }: Props) {
  return (
    <div className={grid}>
      <TextField field={fields.fatherName!} label={t.fields.fatherName} t={t} maxLength={160} />
      <TextField field={fields.motherName!} label={t.fields.motherName} t={t} maxLength={160} />
    </div>
  );
}

export function ContactFields({ fields, t, locale }: WithLocale) {
  return (
    <div className={grid}>
      <TextField
        field={fields.email!}
        label={t.fields.email}
        t={t}
        type="email"
        autoComplete="off"
        maxLength={254}
      />
      <OptionField
        field={fields.preferredLanguage!}
        label={t.fields.preferredLanguage}
        t={t}
        options={optionsOf(LOCALES, t.languages)}
        emptyLabel={t.values.notInformed}
      />
      <PhoneInputField field={fields.mobilePhone!} label={t.fields.mobilePhone} t={t} locale={locale} />
      <PhoneInputField field={fields.phone!} label={t.fields.phone} t={t} locale={locale} />
    </div>
  );
}

export function NotesFields({ fields, t }: Props) {
  return <TextAreaField field={fields.notes!} label={t.fields.notes} t={t} />;
}

/**
 * Um documento. Com `types`, o tipo é escolhido (cadastro novo); com `fixedType`, ele não
 * muda (edição: vai escondido, só para validar o número). Os campos mudam com o tipo.
 */
export function DocumentFields({
  fields,
  t,
  locale,
  types,
  fixedType,
  takenBy,
}: WithLocale & { types?: readonly DocumentType[]; fixedType?: DocumentType; takenBy?: string }) {
  const initialType = (typeof fields.type?.initialValue === "string" ? fields.type.initialValue : undefined) as
    | DocumentType
    | undefined;
  const [type, setType] = useState<DocumentType | undefined>(fixedType ?? initialType ?? types?.[0]);
  const rule = type ? DOCUMENT_CATALOG[type] : undefined;

  return (
    <div className="space-y-4">
      <div className={grid}>
        {fixedType ? (
          <input type="hidden" name={fields.type!.name} value={fixedType} />
        ) : (
          <OptionField
            field={fields.type!}
            label={t.fields.documentType}
            t={t}
            required
            options={(types ?? []).map((value) => ({ value, label: t.documentTypes[value] }))}
            onChange={(value) => setType((value as DocumentType | null) ?? undefined)}
          />
        )}
        {type ? (
          <DocumentNumberField
            field={fields.number!}
            label={t.fields.documentNumber}
            t={t}
            type={type}
            takenBy={takenBy}
          />
        ) : null}
      </div>
      {rule?.hasIssueDetails ? (
        <div className={grid}>
          <CountryField
            field={fields.issuingCountry!}
            label={t.fields.issuingCountry}
            t={t}
            locale={locale}
            required
          />
          <TextField field={fields.issuingAuthority!} label={t.fields.issuingAuthority} t={t} maxLength={120} />
          <TextField field={fields.issuingRegion!} label={t.fields.issuingRegion} t={t} maxLength={80} />
          <div className="grid grid-cols-2 gap-3">
            <DateField field={fields.issueDate!} label={t.fields.issueDate} t={t} />
            <DateField field={fields.expiryDate!} label={t.fields.expiryDate} t={t} />
          </div>
        </div>
      ) : rule ? (
        <p className="text-xs text-ink-faint">{t.hints.brazilianDocument}</p>
      ) : null}
    </div>
  );
}

/** Um endereço. O país vem primeiro: define os rótulos e a máscara do código postal. */
export function AddressFields({ fields, t, locale }: WithLocale) {
  const initialCountry = typeof fields.country?.initialValue === "string" ? fields.country.initialValue : null;
  const [country, setCountry] = useState<string | null>(initialCountry);
  const stateLabel = country === "BR" ? t.fields.stateBR : country === "IT" ? t.fields.stateIT : t.fields.state;
  return (
    <div className="space-y-4">
      <div className={grid}>
        <OptionField
          field={fields.type!}
          label={t.fields.addressType}
          t={t}
          required
          options={optionsOf(ADDRESS_TYPES, t.addressTypes)}
        />
        <CountryField
          field={fields.country!}
          label={t.fields.country}
          t={t}
          locale={locale}
          required
          onChange={setCountry}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem_1fr]">
        <PostalCodeField field={fields.postalCode!} t={t} country={country} />
        <TextField field={fields.number!} label={t.fields.streetNumber} t={t} maxLength={20} />
        <TextField field={fields.complement!} label={t.fields.complement} t={t} maxLength={80} />
      </div>
      <TextField field={fields.street!} label={t.fields.street} t={t} maxLength={160} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField field={fields.district!} label={t.fields.district} t={t} maxLength={80} />
        <TextField field={fields.city!} label={t.fields.city} t={t} maxLength={80} />
        <TextField field={fields.state!} label={stateLabel} t={t} maxLength={80} />
      </div>
    </div>
  );
}

/** Título com contador de uma lista dentro do formulário de cadastro (documentos, endereços). */
export function ListItemHeader({
  title,
  onRemove,
  removeLabel,
}: {
  title: string;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-ink-faint uppercase">{title}</span>
      <button type="button" onClick={onRemove} className={buttonClass("ghost", "sm")}>
        <Trash2 aria-hidden />
        {removeLabel}
      </button>
    </div>
  );
}

export type { AnyField };
