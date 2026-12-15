"use client";

import { format } from "@repo/i18n/format";
import { countryName } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import { Badge } from "@/components/ui";
import type { Client, ClientCommercial, PartySubject, Relationship } from "@/lib/clients-api";
import { formatCivilDate, formatDateTime } from "../_components/format";
import { type InfoItem, InfoList, ProfileSection } from "../_components/info-list";
import { EditableCard } from "../_components/section-card";
import { CommercialFields, CompanyFields, PersonalFields } from "../_components/sections";
import type { ClientsText, ErrorsText } from "../_components/types";
import { AddressesCard } from "./addresses-card";
import { CitizenshipsRow } from "./citizenships-row";
import { FamilyCard } from "./family-card";
import { TaxIdentifiersCard } from "./tax-identifiers-card";

/** Os dados que a ficha mostra: os do cliente e os da pessoa vinculada têm o mesmo formato (esta, sem os dados do cliente). */
export type PartyProfileData = Omit<Client, "id" | "number" | "status" | "consultant" | "commercial">;

type Props = {
  /** De quem é a ficha: o cliente (`clientId`) ou a pessoa vinculada (`clientId` + `relationshipId`). */
  subject: PartySubject;
  party: PartyProfileData;
  /** Dados comerciais: só o cliente os tem (sem eles, o cartão não aparece). */
  commercial?: ClientCommercial;
  /**
   * Relações do cliente: só a aba "Dados" do cliente as passa (e só com a permissão de ver
   * relações). Alimentam o cartão de família e o regime de bens; sem elas, nenhum dos dois aparece.
   */
  relationships?: Relationship[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  canChangeSensitive: boolean;
};

/** Valor para o formulário do Conform: nulo vira ausente. */
const v = (value: string | null) => value ?? undefined;

/**
 * Ficha da aba "Dados" do cliente e da página da pessoa vinculada (`subject.relationshipId`;
 * sem os dados comerciais nem o cartão de família). Um cartão grande de dados pessoais (ou da
 * empresa), com um único "Editar" e as cidadanias em etiquetas; abaixo, família e números
 * fiscais lado a lado, endereços, dados comerciais e observações. O cabeçalho fica fora daqui.
 * Os dados sensíveis sem permissão aparecem como "Restrito".
 */
export function PartySheet(props: Props) {
  const { subject, party: client, commercial, relationships, locale, t, errors, canEdit, canChangeSensitive } = props;
  const natural = client.type === "NATURAL_PERSON";
  const restricted = !client.sensitiveDataVisible;
  const empty = t.values.empty;
  const card = { subject, locale, t, errors, canEdit };
  const country = (code: string | null) => (code ? countryName(code, locale) : null);
  const date = (value: string | null) => formatCivilDate(locale, value);
  // O estado civil só se edita com a permissão e vendo o dado; o regime de bens vem da união em curso.
  const withCivil = canChangeSensitive && !restricted;
  const union = relationships?.find((item) => item.relation === "SPOUSE" && item.current);
  const showFamily = natural && !!relationships && !subject.relationshipId;
  const list = { emptyLabel: empty, restrictedLabel: t.values.restricted };

  const contactItems: InfoItem[] = [
    {
      label: t.fields.email,
      value: client.email ? (
        <a href={`mailto:${client.email}`} className="text-brand-700 hover:underline">
          {client.email}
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
  ];

  const personal = natural ? (
    <EditableCard
      {...card}
      section="personal"
      title={t.sections.personal}
      editLabel={t.actions.editPersonal}
      modal
      extraHidden={withCivil ? { withCivil: "1" } : undefined}
      defaultValue={{
        givenNames: v(client.givenNames),
        familyNames: v(client.familyNames),
        socialName: v(client.socialName),
        useSocialName: client.useSocialName ? "on" : undefined,
        sex: v(client.sex),
        occupation: v(client.occupation),
        birthDate: v(client.birthDate),
        birthCountry: v(client.birthCountry),
        birthCity: v(client.birthCity),
        maritalStatus: v(client.maritalStatus),
        email: v(client.email),
        phone: v(client.phone),
        preferredLanguage: v(client.preferredLanguage),
      }}
      view={
        <div>
          <div className="grid gap-x-14 lg:grid-cols-2">
            <ProfileSection title={t.sections.identity}>
              <InfoList
                {...list}
                items={[
                  {
                    label: t.fields.fullName,
                    // Quando marcado, o nome social é o nome de exibição (o título da ficha).
                    value: [client.givenNames, client.familyNames].filter(Boolean).join(" "),
                  },
                  { label: t.fields.socialName, value: client.socialName },
                  { label: t.fields.sex, value: client.sex ? t.sexes[client.sex] : null },
                  { label: t.fields.occupation, value: client.occupation },
                ]}
              />
            </ProfileSection>
            <ProfileSection title={t.sections.birthShort}>
              <InfoList
                {...list}
                items={[
                  { label: t.fields.birthDate, value: date(client.birthDate) },
                  { label: t.fields.birthCountry, value: country(client.birthCountry) },
                  { label: t.fields.birthCity, value: client.birthCity },
                ]}
              />
            </ProfileSection>
            <ProfileSection title={t.sections.civil}>
              <InfoList
                {...list}
                items={[
                  {
                    label: t.fields.maritalStatus,
                    value: client.maritalStatus ? t.maritalStatuses[client.maritalStatus] : null,
                    restricted,
                  },
                  // Regime de bens: da união em curso; sem permissão para ver as relações (ou restrito), não aparece.
                  ...(relationships && !restricted
                    ? [
                        {
                          label: t.relationships.fields.propertyRegime,
                          value: union?.details.propertyRegime ? t.propertyRegimes[union.details.propertyRegime] : null,
                        },
                      ]
                    : []),
                ]}
              />
            </ProfileSection>
            <ProfileSection title={t.sections.contact}>
              <InfoList {...list} items={contactItems} />
            </ProfileSection>
          </div>
          <div className="border-t border-line-soft pt-5">
            <CitizenshipsRow
              subject={subject}
              citizenships={client.citizenships}
              locale={locale}
              t={t}
              errors={errors}
              canEdit={canEdit}
            />
          </div>
        </div>
      }
      renderFields={(fields) => <PersonalFields fields={fields} t={t} locale={locale} withCivil={withCivil} />}
    />
  ) : (
    <EditableCard
      {...card}
      section="company"
      title={t.sections.company}
      editLabel={t.actions.editCompany}
      modal
      defaultValue={{
        legalName: v(client.legalName),
        tradeName: v(client.tradeName),
        incorporationDate: v(client.incorporationDate),
        email: v(client.email),
        phone: v(client.phone),
        preferredLanguage: v(client.preferredLanguage),
      }}
      view={
        <div className="grid gap-x-14 lg:grid-cols-2">
          <ProfileSection title={t.sections.identity}>
            <InfoList
              {...list}
              items={[
                { label: t.fields.legalName, value: client.legalName },
                { label: t.fields.tradeName, value: client.tradeName },
                { label: t.fields.incorporationDate, value: date(client.incorporationDate) },
              ]}
            />
          </ProfileSection>
          <ProfileSection title={t.sections.contact}>
            <InfoList {...list} items={contactItems} />
          </ProfileSection>
        </div>
      }
      renderFields={(fields) => <CompanyFields fields={fields} t={t} locale={locale} />}
    />
  );

  return (
    <div className="space-y-5">
      <div className="space-y-5">
        {personal}

        <div className="grid items-stretch gap-5 lg:grid-cols-2">
          {showFamily ? (
            <FamilyCard clientId={subject.clientId} relationships={relationships} locale={locale} t={t} />
          ) : null}
          <TaxIdentifiersCard
            className={showFamily ? undefined : "lg:col-span-2"}
            subject={subject}
            type={client.type}
            taxIdentifiers={client.taxIdentifiers}
            locale={locale}
            t={t}
            errors={errors}
            canEdit={canEdit}
            canChangeSensitive={canChangeSensitive && client.sensitiveDataVisible}
          />
        </div>

        <AddressesCard subject={subject} type={client.type} addresses={client.addresses} locale={locale} t={t} errors={errors} canEdit={canEdit} />

        {commercial ? (
          <EditableCard
            {...card}
            section="commercial"
            title={t.sections.commercial}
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
