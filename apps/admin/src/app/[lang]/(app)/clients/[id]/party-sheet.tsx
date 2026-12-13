"use client";

import { format } from "@repo/i18n/format";
import { countryName } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import { Badge } from "@/components/ui";
import type { Client, ClientCommercial, PartySubject } from "@/lib/clients-api";
import { formatCivilDate, formatDateTime } from "../_components/format";
import { InfoList } from "../_components/info-list";
import { EditableCard } from "../_components/section-card";
import {
  BirthFields,
  CivilFields,
  CommercialFields,
  ContactFields,
  LegalIdentityFields,
  NaturalIdentityFields,
  NotesFields,
} from "../_components/sections";
import type { ClientsText, ErrorsText } from "../_components/types";
import { AddressesCard } from "./addresses-card";
import { TaxIdentifiersCard } from "./tax-identifiers-card";

/** Os dados que a ficha mostra: os do cliente e os da pessoa vinculada têm o mesmo formato (esta, sem os dados do cliente). */
export type PartyProfileData = Omit<Client, "id" | "number" | "status" | "consultant" | "commercial">;

type Props = {
  /** De quem é a ficha: o cliente (`clientId`) ou a pessoa vinculada (`clientId` + `relationshipId`). */
  subject: PartySubject;
  party: PartyProfileData;
  /** Dados comerciais: só o cliente os tem (sem eles, o cartão não aparece). */
  commercial?: ClientCommercial;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  canChangeSensitive: boolean;
};

/** Valor para o formulário do Conform: nulo vira ausente. */
const v = (value: string | null) => value ?? undefined;

/**
 * Cartões por seção da ficha, cada um com o seu "Editar", inclusive os números fiscais (CPF,
 * CNPJ, codice fiscale, partita IVA) e os endereços. Serve à aba "Dados" do cliente e à página
 * da pessoa vinculada (`subject.relationshipId`; sem os dados comerciais). O cabeçalho fica
 * fora daqui. Os dados sensíveis sem permissão aparecem como "Restrito".
 */
export function PartySheet(props: Props) {
  const { subject, party: client, commercial, locale, t, errors, canEdit, canChangeSensitive } = props;
  const natural = client.type === "NATURAL_PERSON";
  const restricted = !client.sensitiveDataVisible;
  const empty = t.values.empty;
  const card = { subject, locale, t, errors, canEdit };
  const country = (code: string | null) => (code ? countryName(code, locale) : null);
  const date = (value: string | null) => formatCivilDate(locale, value);

  return (
    <div className="space-y-5">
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
                deathDate: v(client.deathDate),
                deathCountry: v(client.deathCountry),
                deathCity: v(client.deathCity),
                citizenships: client.citizenships,
              }}
              view={
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    { label: t.fields.birthDate, value: date(client.birthDate) },
                    { label: t.fields.birthCountry, value: country(client.birthCountry) },
                    { label: t.fields.birthCity, value: client.birthCity },
                    { label: t.fields.deathDate, value: date(client.deathDate) },
                    { label: t.fields.deathCountry, value: country(client.deathCountry) },
                    { label: t.fields.deathCity, value: client.deathCity },
                    {
                      label: t.fields.citizenships,
                      wide: true,
                      value:
                        client.citizenships.length > 0 ? (
                          <ul className="flex flex-wrap gap-1.5">
                            {client.citizenships.map((item) => (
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
              defaultValue={{ maritalStatus: v(client.maritalStatus) }}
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
                  ]}
                />
              }
              renderFields={(fields) => <CivilFields fields={fields} t={t} />}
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

        <TaxIdentifiersCard
          subject={subject}
          type={client.type}
          taxIdentifiers={client.taxIdentifiers}
          locale={locale}
          t={t}
          errors={errors}
          canEdit={canEdit}
          canChangeSensitive={canChangeSensitive && client.sensitiveDataVisible}
        />

        <AddressesCard subject={subject} type={client.type} addresses={client.addresses} locale={locale} t={t} errors={errors} canEdit={canEdit} />

        {commercial ? (
          <EditableCard
            {...card}
            section="commercial"
            title={t.sections.commercial}
            className="lg:col-span-2"
            defaultValue={{
              startDate: v(commercial.startDate),
              interests: commercial.interests,
              origin: v(commercial.origin),
              originDetail: v(commercial.originDetail),
              notes: v(commercial.notes),
            }}
            view={
              <div className="space-y-4">
                <InfoList
                  emptyLabel={empty}
                  restrictedLabel={t.values.restricted}
                  items={[
                    { label: t.fields.startDate, value: date(commercial.startDate) },
                    {
                      label: t.fields.origin,
                      value: commercial.origin
                        ? [t.origins[commercial.origin], commercial.originDetail].filter(Boolean).join(" · ")
                        : null,
                    },
                    {
                      label: t.fields.interests,
                      wide: true,
                      value:
                        commercial.interests.length > 0 ? (
                          <ul className="flex flex-wrap gap-1.5">
                            {commercial.interests.map((interest) => (
                              <li key={interest}>
                                <Badge>{t.interests[interest]}</Badge>
                              </li>
                            ))}
                          </ul>
                        ) : null,
                    },
                    {
                      label: t.fields.notes,
                      wide: true,
                      value: commercial.notes ? (
                        <span className="whitespace-pre-line">{commercial.notes}</span>
                      ) : null,
                    },
                  ]}
                />
                <p className="text-xs text-ink-faint">
                  {commercial.updatedBy?.name
                    ? format(t.sheet.updatedBy, {
                        name: commercial.updatedBy.name,
                        date: formatDateTime(locale, commercial.updatedAt),
                      })
                    : format(t.sheet.updatedAt, { date: formatDateTime(locale, commercial.updatedAt) })}
                </p>
              </div>
            }
            renderFields={(fields) => <CommercialFields fields={fields} t={t} />}
          />
        ) : null}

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
