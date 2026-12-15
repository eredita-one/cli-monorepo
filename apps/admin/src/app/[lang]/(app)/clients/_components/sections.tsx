"use client";

import { getCollectionProps } from "@conform-to/react";
import { format } from "@repo/i18n/format";
import { RestrictedValue } from "@repo/ui/form";
import { buttonClass } from "@repo/ui/dashboard/styles";
import {
  ADDRESS_TYPES,
  CITIZENSHIP_ACQUISITIONS,
  CLIENT_INTEREST_TYPES,
  CLIENT_ORIGINS,
  LOCALES,
  MARITAL_STATUSES,
  SEXES,
} from "@repo/validation/clients";
import type { TaxIdentifierType } from "@repo/validation/tax-identifiers";
import { Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Consultant } from "@/lib/clients-api";
import {
  CheckboxField,
  CountryField,
  DateField,
  errorOf,
  OptionField,
  optionsOf,
  PhoneInputField,
  PostalCodeField,
  TaxIdentifierValueField,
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

/** Nascimento e cidadanias. */
export function BirthFields({ fields, form, t, locale }: WithLocale & { form: ListIntents }) {
  const citizenships = fields.citizenships!;
  const items = citizenships.getFieldList();
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <DateField field={fields.birthDate!} label={t.fields.birthDate} t={t} />
        <CountryField field={fields.birthCountry!} label={t.fields.birthCountry} t={t} locale={locale} />
        <TextField field={fields.birthCity!} label={t.fields.birthCity} t={t} maxLength={120} />
      </div>

      <fieldset className="space-y-2.5">
        <legend className="mb-1 text-[13px] font-medium text-ink-soft">{t.fields.citizenships}</legend>
        {items.length === 0 ? <p className="text-xs text-ink-faint">{t.hints.noCitizenships}</p> : null}
        {items.map((item, index) => {
          const parts = item.getFieldset();
          return (
            <div key={item.key} className="grid items-start gap-3 rounded-lg border border-line-soft p-3 sm:grid-cols-[1fr_1fr_auto]">
              <CountryField
                field={parts.country!}
                label={t.fields.citizenshipCountry}
                t={t}
                locale={locale}
                required
              />
              <OptionField
                field={parts.acquisition!}
                label={t.fields.citizenshipAcquisition}
                t={t}
                required
                options={optionsOf(CITIZENSHIP_ACQUISITIONS, t.acquisitions)}
              />
              <button
                type="button"
                aria-label={t.actions.removeItem}
                title={t.actions.remove}
                onClick={() => form.remove({ name: citizenships.name, index })}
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
            form.insert({ name: citizenships.name, defaultValue: { acquisition: "BIRTH" } })
          }
          className={buttonClass("outline", "sm")}
        >
          <Plus aria-hidden />
          {t.actions.addCitizenship}
        </button>
      </fieldset>
    </div>
  );
}

/** Título de um bloco dentro do formulário único dos dados pessoais. */
function FormBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-medium text-ink-soft">{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Formulário único do cartão "Dados pessoais" (pessoa física): identificação, nascimento,
 * estado civil e contato. Sem `withCivil` (dado sensível), o estado civil fica de fora.
 * As cidadanias são editadas à parte, pelas etiquetas do cartão.
 */
export function PersonalFields({ fields, t, locale, withCivil }: WithLocale & { withCivil: boolean }) {
  return (
    <div className="space-y-6">
      <FormBlock title={t.sections.identity}>
        <NaturalIdentityFields fields={fields} t={t} />
      </FormBlock>
      <FormBlock title={t.sections.birthShort}>
        <div className="grid gap-4 sm:grid-cols-3">
          <DateField field={fields.birthDate!} label={t.fields.birthDate} t={t} />
          <CountryField field={fields.birthCountry!} label={t.fields.birthCountry} t={t} locale={locale} />
          <TextField field={fields.birthCity!} label={t.fields.birthCity} t={t} maxLength={120} />
        </div>
      </FormBlock>
      {withCivil ? (
        <FormBlock title={t.sections.civil}>
          <CivilFields fields={fields} t={t} />
        </FormBlock>
      ) : null}
      <FormBlock title={t.sections.contact}>
        <ContactFields fields={fields} t={t} locale={locale} />
      </FormBlock>
    </div>
  );
}

/** Formulário único do cartão da pessoa jurídica: dados da empresa e contato. */
export function CompanyFields({ fields, t, locale }: WithLocale) {
  return (
    <div className="space-y-6">
      <FormBlock title={t.sections.identity}>
        <LegalIdentityFields fields={fields} t={t} />
      </FormBlock>
      <FormBlock title={t.sections.contact}>
        <ContactFields fields={fields} t={t} locale={locale} />
      </FormBlock>
    </div>
  );
}

/** Estado civil (dado sensível: sem a permissão, aparece como restrito). */
export function CivilFields({ fields, t, restricted }: Props & { restricted?: boolean }) {
  if (restricted) {
    return (
      <p className="flex items-center gap-2 text-[13px] text-ink-muted">
        <RestrictedValue label={t.values.restricted} />
        {t.hints.restricted}
      </p>
    );
  }
  return (
    <div className={grid}>
      <OptionField
        field={fields.maritalStatus!}
        label={t.fields.maritalStatus}
        t={t}
        options={optionsOf(MARITAL_STATUSES, t.maritalStatuses)}
        emptyLabel={t.values.notInformed}
      />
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
      <PhoneInputField field={fields.phone!} label={t.fields.phone} t={t} locale={locale} />
    </div>
  );
}

/**
 * Dados comerciais: início, interesses (vários), origem e, só com a origem "Outra", o
 * detalhe. Com `consultants`, também o consultor (cadastro novo; na ficha, a carteira tem
 * o seu diálogo).
 */
export function CommercialFields({
  fields,
  t,
  consultants,
}: Props & { consultants?: Consultant[] }) {
  const [origin, setOrigin] = useState(
    typeof fields.origin!.initialValue === "string" ? fields.origin!.initialValue : "",
  );
  const interests = fields.interests!;
  const boxes = getCollectionProps(interests as never, { type: "checkbox", options: [...CLIENT_INTEREST_TYPES] });
  const interestsError = errorOf(interests, t);

  return (
    <div className={grid}>
      {fields.consultantId && consultants ? (
        <OptionField
          field={fields.consultantId}
          label={t.fields.consultant}
          t={t}
          options={consultants.map((item) => ({ value: item.id, label: item.name }))}
          emptyLabel={t.portfolio.noConsultant}
          hint={consultants.length === 0 ? t.portfolio.noConsultants : undefined}
        />
      ) : null}
      <DateField field={fields.startDate!} label={t.fields.startDate} t={t} hint={t.hints.startDateDefault} />
      <fieldset className="sm:col-span-2" aria-describedby={interestsError ? interests.errorId : undefined}>
        <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">{t.fields.interests}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {boxes.map(({ key, ...props }) => (
            <label key={key} className="flex items-center gap-2 text-[13px] text-ink-soft">
              <input {...props} required={false} className="size-4 accent-brand-700" />
              {t.interests[props.value as keyof ClientsText["interests"]]}
            </label>
          ))}
        </div>
        {interestsError ? (
          <p id={interests.errorId} className="mt-1.5 text-xs text-red-700">
            {interestsError}
          </p>
        ) : null}
      </fieldset>
      <OptionField
        field={fields.origin!}
        label={t.fields.origin}
        t={t}
        options={optionsOf(CLIENT_ORIGINS, t.origins)}
        emptyLabel={t.values.notInformed}
        onChange={(value) => setOrigin(value ?? "")}
      />
      {origin === "OTHER" ? (
        <TextField field={fields.originDetail!} label={t.fields.originDetail} t={t} required maxLength={160} />
      ) : null}
      <TextAreaField field={fields.notes!} label={t.fields.notes} t={t} className="sm:col-span-2" />
    </div>
  );
}

/**
 * Um número fiscal. Com `types`, o tipo é escolhido (cadastro novo); com `fixedType`, ele
 * não muda (edição: vai escondido, só para validar o valor).
 */
export function TaxIdentifierFields({
  fields,
  t,
  types,
  fixedType,
  takenBy,
}: Props & { types?: readonly TaxIdentifierType[]; fixedType?: TaxIdentifierType; takenBy?: string }) {
  const initialType = (typeof fields.type?.initialValue === "string" ? fields.type.initialValue : undefined) as
    | TaxIdentifierType
    | undefined;
  const [type, setType] = useState<TaxIdentifierType | undefined>(fixedType ?? initialType ?? types?.[0]);

  return (
    <div className={grid}>
      {fixedType ? (
        <input type="hidden" name={fields.type!.name} value={fixedType} />
      ) : (
        <OptionField
          field={fields.type!}
          label={t.fields.taxIdentifierType}
          t={t}
          required
          options={(types ?? []).map((value) => ({ value, label: t.taxIdentifierTypes[value] }))}
          onChange={(value) => setType((value as TaxIdentifierType | null) ?? undefined)}
        />
      )}
      {type ? (
        <TaxIdentifierValueField
          field={fields.value!}
          label={t.fields.taxIdentifierValue}
          t={t}
          type={type}
          takenBy={takenBy}
        />
      ) : null}
    </div>
  );
}

/**
 * Lista de números fiscais do cadastro (um de cada tipo): cada item com o seu tipo e valor,
 * remover e "Adicionar". `list` é o campo da lista (`taxIdentifiers`, ou `newParty.taxIdentifiers`).
 */
export function TaxIdentifierListFields({
  list,
  form,
  t,
  types,
  takenBy,
}: {
  list: AnyField;
  form: ListIntents;
  t: ClientsText;
  types: readonly TaxIdentifierType[];
  takenBy?: string;
}) {
  const items = list.getFieldList();
  return (
    <div className="space-y-3">
      {items.length === 0 ? <p className="text-xs text-ink-faint">{t.hints.noTaxIdentifiers}</p> : null}
      {items.map((item, index) => (
        <div key={item.key} className="rounded-lg border border-line-soft p-3">
          <ListItemHeader
            title={format(t.values.taxIdentifierItem, { n: index + 1 })}
            removeLabel={t.actions.remove}
            onRemove={() => form.remove({ name: list.name, index })}
          />
          <TaxIdentifierFields fields={item.getFieldset() as AnyFields} t={t} types={types} takenBy={takenBy} />
        </div>
      ))}
      {items.length < types.length ? (
        <button
          type="button"
          onClick={() =>
            form.insert({
              name: list.name,
              defaultValue: {
                // Já sugere um tipo que ainda não está na lista (um de cada).
                type: types.find((taxType) => !items.some((entry) => entry.getFieldset().type?.value === taxType)),
              },
            })
          }
          className={buttonClass("outline", "sm")}
        >
          <Plus aria-hidden />
          {t.actions.addTaxIdentifier}
        </button>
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

/** Título com contador de uma lista dentro do formulário de cadastro (números fiscais, endereços). */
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
