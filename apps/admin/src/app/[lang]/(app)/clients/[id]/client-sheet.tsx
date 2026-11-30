"use client";

import { format } from "@repo/i18n/format";
import { initialsOf, Kicker } from "@repo/ui/dashboard/blocks";
import { countryName } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import { Lock, Mail, Phone, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import type { Client } from "@/lib/clients-api";
import { formatCivilDate, formatDate, formatDateTime } from "../_components/format";
import { InfoList } from "../_components/info-list";
import { EditableCard } from "../_components/section-card";
import {
  BirthFields,
  CivilFields,
  ContactFields,
  LegalIdentityFields,
  NaturalIdentityFields,
  NotesFields,
  ParentsFields,
} from "../_components/sections";
import type { ClientsText, ErrorsText } from "../_components/types";
import { AddressesCard } from "./addresses-card";
import { DocumentsCard } from "./documents-card";

type Props = {
  client: Client;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  canChangeSensitive: boolean;
};

/** Valor para o formulário do Conform: nulo vira ausente. */
const v = (value: string | null) => value ?? undefined;

/**
 * Ficha do cliente (a visão 360°): cabeçalho e cartões por seção, cada um com o seu
 * "Editar". Os dados sensíveis sem permissão aparecem como "Restrito".
 */
export function ClientSheet(props: Props) {
  const { client, locale, t, errors, canEdit, canChangeSensitive } = props;
  const natural = client.type === "NATURAL_PERSON";
  const restricted = !client.sensitiveDataVisible;
  const empty = t.values.empty;
  const card = { clientId: client.id, locale, t, errors, canEdit };
  const country = (code: string | null) => (code ? countryName(code, locale) : null);
  const date = (value: string | null) => formatCivilDate(locale, value);

  return (
    <div className="space-y-5">
      <SheetHeader {...props} />

      {restricted ? (
        <p className="flex items-start gap-2 rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-[13px] text-ink-muted">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-600" />
          {t.sheet.sensitiveHidden}
        </p>
      ) : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {natural ? (
          <>
            <EditableCard
              {...card}
              section="identityNatural"
              title={t.sections.identity}
              defaultValue={{
                givenNames: v(client.givenNames),
                familyNames: v(client.familyNames),
                socialName: v(client.socialName),
                useSocialName: client.useSocialName ? "on" : undefined,
                sex: v(client.sex),
                occupation: v(client.occupation),
              }}
              view={
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    { label: t.fields.givenNames, value: client.givenNames },
                    { label: t.fields.familyNames, value: client.familyNames },
                    // Quando marcado, o nome social é o nome de exibição (o título da ficha).
                    { label: t.fields.socialName, value: client.socialName },
                    { label: t.fields.sex, value: client.sex ? t.sexes[client.sex] : null },
                    { label: t.fields.occupation, value: client.occupation, wide: true },
                  ]}
                />
              }
              renderFields={(fields) => <NaturalIdentityFields fields={fields} t={t} />}
            />
            <EditableCard
              {...card}
              section="birth"
              title={t.sections.birth}
              defaultValue={{
                birthDate: v(client.birthDate),
                birthCountry: v(client.birthCountry),
                birthCity: v(client.birthCity),
                nationalities: client.nationalities,
              }}
              view={
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    { label: t.fields.birthDate, value: date(client.birthDate) },
                    { label: t.fields.birthCountry, value: country(client.birthCountry) },
                    { label: t.fields.birthCity, value: client.birthCity },
                    {
                      label: t.fields.nationalities,
                      wide: true,
                      value:
                        client.nationalities.length > 0 ? (
                          <ul className="flex flex-wrap gap-1.5">
                            {client.nationalities.map((item) => (
                              <li key={item.country}>
                                <Badge>
                                  {countryName(item.country, locale)} · {t.acquisitions[item.acquisition]}
                                </Badge>
                              </li>
                            ))}
                          </ul>
                        ) : null,
                    },
                  ]}
                />
              }
              renderFields={(fields, form) => <BirthFields fields={fields} form={form} t={t} locale={locale} />}
            />
            <EditableCard
              {...card}
              // Dado sensível: só edita quem pode vê-lo.
              canEdit={canEdit && canChangeSensitive && !restricted}
              section="civil"
              title={t.sections.civil}
              defaultValue={{
                maritalStatus: v(client.maritalStatus),
                propertyRegime: v(client.propertyRegime),
                marriageCountry: v(client.marriageCountry),
              }}
              view={
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    {
                      label: t.fields.maritalStatus,
                      value: client.maritalStatus ? t.maritalStatuses[client.maritalStatus] : null,
                      restricted,
                    },
                    {
                      label: t.fields.marriageCountry,
                      value: country(client.marriageCountry),
                      restricted,
                    },
                    {
                      label: t.fields.propertyRegime,
                      value: client.propertyRegime ? t.propertyRegimes[client.propertyRegime] : null,
                      restricted,
                      wide: true,
                    },
                  ]}
                />
              }
              renderFields={(fields) => <CivilFields fields={fields} t={t} locale={locale} />}
            />
            <EditableCard
              {...card}
              section="parents"
              title={t.sections.parents}
              defaultValue={{ fatherName: v(client.fatherName), motherName: v(client.motherName) }}
              view={
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    { label: t.fields.fatherName, value: client.fatherName },
                    { label: t.fields.motherName, value: client.motherName },
                  ]}
                />
              }
              renderFields={(fields) => <ParentsFields fields={fields} t={t} />}
            />
          </>
        ) : (
          <EditableCard
            {...card}
            section="identityLegal"
            title={t.sections.company}
            defaultValue={{
              legalName: v(client.legalName),
              tradeName: v(client.tradeName),
              incorporationDate: v(client.incorporationDate),
            }}
            view={
              <InfoList
                emptyLabel={empty}
                restrictedLabel={t.values.restricted}
                items={[
                  { label: t.fields.legalName, value: client.legalName, wide: true },
                  { label: t.fields.tradeName, value: client.tradeName },
                  { label: t.fields.incorporationDate, value: date(client.incorporationDate) },
                ]}
              />
            }
            renderFields={(fields) => <LegalIdentityFields fields={fields} t={t} />}
          />
        )}

        <EditableCard
          {...card}
          section="contact"
          title={t.sections.contact}
          defaultValue={{
            email: v(client.email),
            mobilePhone: v(client.mobilePhone),
            phone: v(client.phone),
            preferredLanguage: v(client.preferredLanguage),
          }}
          view={
            <InfoList
              emptyLabel={empty}
              restrictedLabel={t.values.restricted}
              items={[
                {
                  label: t.fields.email,
                  value: client.email ? (
                    <a href={`mailto:${client.email}`} className="text-brand-700 hover:underline">
                      {client.email}
                    </a>
                  ) : null,
                  wide: true,
                },
                {
                  label: t.fields.mobilePhone,
                  value: client.mobilePhone ? (
                    <a href={`tel:${client.mobilePhone}`} className="text-brand-700 hover:underline">
                      {formatPhone(client.mobilePhone)}
                    </a>
                  ) : null,
                },
                {
                  label: t.fields.phone,
                  value: client.phone ? (
                    <a href={`tel:${client.phone}`} className="text-brand-700 hover:underline">
                      {formatPhone(client.phone)}
                    </a>
                  ) : null,
                },
                {
                  label: t.fields.preferredLanguage,
                  value: client.preferredLanguage ? t.languages[client.preferredLanguage] : null,
                },
              ]}
            />
          }
          renderFields={(fields) => <ContactFields fields={fields} t={t} locale={locale} />}
        />

        <DocumentsCard
          client={client}
          locale={locale}
          t={t}
          errors={errors}
          canEdit={canEdit}
          canChangeSensitive={canChangeSensitive && !restricted}
        />
        <AddressesCard client={client} locale={locale} t={t} errors={errors} canEdit={canEdit} />

        <EditableCard
          {...card}
          section="notes"
          title={t.sections.notes}
          className="lg:col-span-2"
          defaultValue={{ notes: v(client.notes) }}
          view={
            client.notes ? (
              <p className="text-sm leading-relaxed whitespace-pre-line text-ink">{client.notes}</p>
            ) : (
              <p className="text-sm text-ink-faint">{empty}</p>
            )
          }
          renderFields={(fields) => <NotesFields fields={fields} t={t} />}
        />
      </div>

      <footer className="flex flex-col gap-1 border-t border-line pt-3 text-xs text-ink-faint sm:flex-row sm:justify-between">
        <span>
          {client.createdBy?.name
            ? format(t.sheet.createdBy, { name: client.createdBy.name, date: formatDateTime(locale, client.createdAt) })
            : format(t.sheet.createdAt, { date: formatDateTime(locale, client.createdAt) })}
        </span>
        <span>
          {client.updatedBy?.name
            ? format(t.sheet.updatedBy, { name: client.updatedBy.name, date: formatDateTime(locale, client.updatedAt) })
            : format(t.sheet.updatedAt, { date: formatDateTime(locale, client.updatedAt) })}
        </span>
      </footer>
    </div>
  );
}

/** Cabeçalho: nome, nome de apoio (civil ou fantasia), tipo, documento principal e contatos. */
function SheetHeader({ client, locale, t }: Props) {
  const natural = client.type === "NATURAL_PERSON";
  const civilName = [client.givenNames, client.familyNames].filter(Boolean).join(" ");
  const support = natural
    ? client.useSocialName && client.socialName && civilName !== client.name
      ? civilName
      : null
    : client.tradeName;

  return (
    <header className="space-y-3">
      <Link href={`/${locale}/clients`} className="text-[13px] font-medium text-brand-700 hover:underline">
        ← {t.title}
      </Link>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-xl border border-line bg-[#eff4f0] text-lg font-bold text-brand-700"
        >
          {initialsOf(client.name)}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Kicker>{t.personTypes[client.type]}</Kicker>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] break-words text-ink">
            {client.name}
          </h1>
          {support ? <p className="text-sm text-ink-muted">{support}</p> : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[13px] text-ink-soft">
            {client.primaryDocument ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-faint">
                  {t.documentTypes[client.primaryDocument.type]}
                </span>
                <span className="font-mono">{client.primaryDocument.number}</span>
                {client.primaryDocument.masked ? (
                  <Lock aria-label={t.values.restricted} className="size-3 text-ink-faint" />
                ) : null}
              </span>
            ) : (
              <span className="text-ink-faint">{t.sheet.noPrimaryDocument}</span>
            )}
            {client.email ? (
              <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Mail aria-hidden className="size-3.5" />
                {client.email}
              </a>
            ) : null}
            {client.mobilePhone ? (
              <a href={`tel:${client.mobilePhone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Phone aria-hidden className="size-3.5" />
                {formatPhone(client.mobilePhone)}
              </a>
            ) : null}
          </div>
        </div>
        <span className="text-xs whitespace-nowrap text-ink-faint sm:self-start">
          {format(t.sheet.clientSince, { date: formatDate(locale, client.createdAt) })}
        </span>
      </div>
    </header>
  );
}
