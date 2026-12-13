import { format } from "@repo/i18n/format";
import { countryName } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import type { AuditLogEntry } from "@/lib/clients-api";
import { documentLabel, fileCountText } from "../../_components/document-text";
import { formatCivilDate } from "../../_components/format";
import type { ClientsText } from "../../_components/types";

// Tradução dos eventos da auditoria (histórico da parte e do cliente) em frases legíveis. A API grava os
// dados sensíveis já mascarados ("•••" e números de CPF/passaporte mascarados): aqui só se
// formata o que veio. Evento ou campo desconhecido não quebra a tela.

const MASKED = "•••";

export type EventCategory =
  | "profile"
  | "taxIdentifiers"
  | "documents"
  | "addresses"
  | "relationships"
  | "commercial"
  | "other";

export type DescribedChange = { label: string; from: string; to: string };

export type DescribedEvent = {
  category: EventCategory;
  /** Ícone específico dentro da categoria. */
  kind: "created" | "updated" | "role" | "taxIdentifier" | "document" | "address" | "relationship" | "client" | "other";
  title: string;
  /** Linhas de apoio (ex.: "Antes: CPF •••-25"). */
  notes: string[];
  /** Campos alterados, "de → para". */
  changes: DescribedChange[];
};

type Context = "profile" | "taxIdentifier" | "document" | "address" | "relationship" | "commercial";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** Rótulo traduzido de um campo, conforme o que mudou (pessoa, número fiscal, documento…). */
function fieldLabel(field: string, context: Context, t: ClientsText): string {
  const fields: Record<string, string> = t.fields;
  if (context === "taxIdentifier" && field === "value") return t.fields.taxIdentifierValue;
  if (context === "document") {
    if (field === "type") return t.partyDocuments.fields.type;
    if (field === "name") return t.partyDocuments.fields.name;
    if (field === "number") return t.partyDocuments.fields.number;
  }
  if (context === "relationship") {
    const labels: Record<string, string> = t.audit.relationFields;
    return labels[field] ?? field;
  }
  if (context === "commercial") {
    const labels: Record<string, string> = t.audit.commercialFields;
    return labels[field] ?? field;
  }
  if (context === "address") {
    if (field === "type") return t.fields.addressType;
    if (field === "number") return t.fields.streetNumber;
    if (field === "isPrimary") return t.values.primary;
  }
  return fields[field] ?? field;
}

/** Valor de um campo para exibição: enums traduzidos, datas, países, telefones, listas. */
function formatValue(field: string, value: unknown, context: Context, t: ClientsText, locale: string): string {
  if (value === null || value === undefined || value === "") return t.audit.emptyValue;
  if (value === MASKED) return t.values.restricted;
  if (typeof value === "boolean") return value ? t.audit.yes : t.audit.no;
  if (field === "citizenships" && Array.isArray(value)) {
    if (value.length === 0) return t.audit.emptyValue;
    return value
      .filter(isRecord)
      .map((item) => {
        const acquisition = t.acquisitions[str(item.acquisition) as keyof ClientsText["acquisitions"]];
        const country = str(item.country) ? countryName(str(item.country), locale) : "";
        return acquisition ? `${country} (${acquisition})` : country;
      })
      .join(", ");
  }
  if (field === "interests" && Array.isArray(value)) {
    if (value.length === 0) return t.audit.emptyValue;
    const labels: Record<string, string> = t.audit.interests;
    return value.map((item) => labels[str(item)] ?? str(item)).join(", ");
  }
  if (typeof value !== "string" && typeof value !== "number") return JSON.stringify(value);
  const text = String(value);
  const lookup = (table: Record<string, string>) => table[text] ?? text;
  if (context === "document" && field === "type") return lookup(t.partyDocuments.types);
  if (context === "commercial" && field === "origin") return lookup(t.audit.origins);
  if (context === "relationship" && field === "unionType") return lookup(t.audit.unionTypes);
  switch (field) {
    case "sex":
      return lookup(t.sexes);
    case "maritalStatus":
      return lookup(t.maritalStatuses);
    case "propertyRegime":
      return lookup(t.propertyRegimes);
    case "preferredLanguage":
      return lookup(t.languages);
    case "type":
      return context === "address" ? lookup(t.addressTypes) : text;
    case "birthDate":
    case "deathDate":
    case "incorporationDate":
    case "issueDate":
    case "expiryDate":
    case "startDate":
    case "endDate":
      return formatCivilDate(locale, text) ?? text;
    case "birthCountry":
    case "deathCountry":
    case "issuingCountry":
    case "country":
      return countryName(text, locale);
    case "phone":
      return formatPhone(text);
    default:
      return text;
  }
}

function changesOf(value: unknown, context: Context, t: ClientsText, locale: string): DescribedChange[] {
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([field, change]) =>
    isRecord(change)
      ? [
          {
            label: fieldLabel(field, context, t),
            from: formatValue(field, change.from, context, t, locale),
            to: formatValue(field, change.to, context, t, locale),
          },
        ]
      : [],
  );
}

/** "CPF •••.•••.•••-25" a partir de `{ type, value }` (o valor já vem mascarado se sensível). */
function taxIdentifierText(value: unknown, t: ClientsText): string {
  if (!isRecord(value)) return "";
  const type = t.taxIdentifierTypes[str(value.type) as keyof ClientsText["taxIdentifierTypes"]] ?? str(value.type);
  return [type, str(value.value)].filter(Boolean).join(" ");
}

/** "Ivrea, Itália" a partir de um endereço (ou do tipo, se não houver cidade nem país). */
function addressText(value: unknown, t: ClientsText, locale: string): string {
  if (!isRecord(value)) return "";
  const place = [str(value.city), str(value.country) ? countryName(str(value.country), locale) : ""]
    .filter(Boolean)
    .join(", ");
  return place || (t.addressTypes[str(value.type) as keyof ClientsText["addressTypes"]] ?? "");
}

/** Nomes dos arquivos de um evento: "historico-p1.pdf, historico-p2.jpg". */
function fileNames(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .filter(isRecord)
    .map((file) => str(file.fileName))
    .filter(Boolean)
    .join(", ");
}

/** Notas de um documento: número, emissor e datas, como estavam no evento. */
function documentNotes(details: unknown, t: ClientsText, locale: string): string[] {
  if (!isRecord(details)) return [];
  const date = (key: string) => formatCivilDate(locale, str(details[key]) || null);
  return [
    str(details.number) ? format(t.partyDocuments.numberLabel, { number: str(details.number) }) : "",
    str(details.issuingCountry) ? countryName(str(details.issuingCountry), locale) : "",
    str(details.issuingAuthority),
    str(details.issuingRegion),
    date("issueDate") ? format(t.values.issuedOn, { date: date("issueDate")! }) : "",
    date("expiryDate") ? format(t.values.validUntil, { date: date("expiryDate")! }) : "",
  ].filter(Boolean);
}

/** Dados de uma relação (`details`), um por linha "Rótulo: valor". */
function relationshipNotes(details: unknown, t: ClientsText, locale: string): string[] {
  if (!isRecord(details)) return [];
  return Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([field, value]) => `${fieldLabel(field, "relationship", t)}: ${formatValue(field, value, "relationship", t, locale)}`);
}

/** Frase, campos alterados e notas de um evento da auditoria. */
export function describeEvent(
  entry: AuditLogEntry,
  t: ClientsText,
  locale: string,
  consultantNames: Record<string, string> = {},
): DescribedEvent {
  const events = t.audit.events;
  const a = t.partyDocuments;
  const data = entry.data ?? {};
  const base = { notes: [] as string[], changes: [] as DescribedChange[] };
  const documentName = () => documentLabel(a, data.documentType, data.name);
  const relationship = () => {
    const relations: Record<string, string> = t.audit.relations;
    return { name: str(data.otherName), relation: relations[str(data.relation)] ?? str(data.relation) };
  };

  switch (entry.type) {
    case "PartyCreated": {
      const type = t.personTypes[str(data.type) as keyof ClientsText["personTypes"]];
      return {
        ...base,
        category: "profile",
        kind: "created",
        title: events.PartyCreated,
        notes: [[type, str(data.name)].filter(Boolean).join(" · ")].filter(Boolean),
      };
    }
    case "PartyUpdated":
      return {
        ...base,
        category: "profile",
        kind: "updated",
        title: events.PartyUpdated,
        changes: changesOf(data.changes, "profile", t, locale),
      };
    case "PartyRoleAssigned":
      return {
        ...base,
        category: "profile",
        kind: "role",
        title: data.linkedExisting === true ? events.PartyRoleAssignedLinked : events.PartyRoleAssigned,
      };
    case "TaxIdentifierAdded":
      return {
        ...base,
        category: "taxIdentifiers",
        kind: "taxIdentifier",
        title: format(events.TaxIdentifierAdded, { document: taxIdentifierText(data, t) }),
      };
    case "TaxIdentifierUpdated":
      return {
        ...base,
        category: "taxIdentifiers",
        kind: "taxIdentifier",
        title: format(events.TaxIdentifierUpdated, { document: taxIdentifierText({ type: data.type }, t) }),
        changes: changesOf(data.changes, "taxIdentifier", t, locale),
      };
    case "TaxIdentifierRemoved":
      return {
        ...base,
        category: "taxIdentifiers",
        kind: "taxIdentifier",
        title: format(events.TaxIdentifierRemoved, { document: taxIdentifierText(data, t) }),
      };
    case "AddressAdded":
      return {
        ...base,
        category: "addresses",
        kind: "address",
        title: format(events.AddressAdded, { address: addressText(data.address, t, locale) }),
        notes: isRecord(data.address) && data.address.isPrimary === true ? [t.values.primary] : [],
      };
    case "AddressUpdated": {
      const changes = changesOf(data.changes, "address", t, locale);
      // A API grava em `address` como o endereço ficou (tipo, cidade, país). Eventos mais
      // antigos não têm: aí a cidade/país novos, se mudaram, identificam o endereço.
      const after = isRecord(data.address)
        ? data.address
        : isRecord(data.changes)
          ? Object.fromEntries(
              Object.entries(data.changes).map(([field, change]) => [field, isRecord(change) ? change.to : null]),
            )
          : {};
      const place = addressText(after, t, locale);
      return {
        ...base,
        category: "addresses",
        kind: "address",
        title: place
          ? format(events.AddressUpdated, { address: place })
          : events.AddressUpdated.replace(/[:：]\s*\{address\}/, "").replace("{address}", "").trim(),
        changes,
      };
    }
    case "AddressRemoved":
      return {
        ...base,
        category: "addresses",
        kind: "address",
        title: format(events.AddressRemoved, { address: addressText(data.address, t, locale) }),
        notes: isRecord(data.newPrimary)
          ? [format(t.audit.newPrimary, { value: addressText(data.newPrimary, t, locale) })]
          : [],
      };
    case "PrimaryAddressChanged":
      return {
        ...base,
        category: "addresses",
        kind: "address",
        title: format(events.PrimaryAddressChanged, { address: addressText(data.to, t, locale) }),
        notes: isRecord(data.from)
          ? [format(t.audit.previousValue, { value: addressText(data.from, t, locale) })]
          : [],
      };
    // Documentos da parte (aba Documentos). O evento guarda o tipo e o nome do documento como
    // estavam na hora, para a frase continuar legível depois de remover ou renomear.
    case "PartyDocumentAdded":
    case "PartyDocumentFilesAdded": {
      const added = entry.type === "PartyDocumentAdded";
      const files = Array.isArray(data.files) ? data.files.length : 0;
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(added ? events.PartyDocumentAdded : events.PartyDocumentFilesAdded, {
          document: documentName(),
          files: fileCountText(a, locale, files),
        }),
        notes: [...(added ? documentNotes(data.details, t, locale) : []), fileNames(data.files)].filter(Boolean),
      };
    }
    case "PartyDocumentUpdated":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PartyDocumentUpdated, { document: documentName() }),
        changes: changesOf(data.changes, "document", t, locale),
      };
    case "PartyDocumentFileRemoved":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PartyDocumentFileRemoved, { file: str(data.fileName), document: documentName() }),
      };
    case "PartyDocumentRemoved":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PartyDocumentRemoved, {
          document: documentName(),
          files: fileCountText(a, locale, typeof data.fileCount === "number" ? data.fileCount : 0),
        }),
      };
    // Relações: um evento em cada lado; `relation` é o que a outra pessoa é para esta.
    case "PartyRelationshipAdded":
    case "PartyRelationshipRemoved":
      return {
        ...base,
        category: "relationships",
        kind: "relationship",
        title: format(
          entry.type === "PartyRelationshipAdded" ? events.PartyRelationshipAdded : events.PartyRelationshipRemoved,
          relationship(),
        ),
        notes: relationshipNotes(data.details, t, locale),
      };
    case "PartyRelationshipUpdated":
      return {
        ...base,
        category: "relationships",
        kind: "relationship",
        title: format(events.PartyRelationshipUpdated, relationship()),
        changes: changesOf(data.changes, "relationship", t, locale),
      };
    // Eventos do cliente (carteira e dados comerciais); todos trazem o número do cliente.
    case "ClientCreated": {
      const number = str(data.number);
      const origin = str(data.origin);
      const interests = formatValue("interests", data.interests, "commercial", t, locale);
      return {
        ...base,
        category: "commercial",
        kind: "client",
        title: format(data.linkedExisting === true ? events.ClientCreatedLinked : events.ClientCreated, { number }),
        notes: [
          str(data.startDate) ? `${t.audit.commercialFields.startDate}: ${formatValue("startDate", data.startDate, "commercial", t, locale)}` : "",
          Array.isArray(data.interests) && data.interests.length > 0 ? `${t.audit.commercialFields.interests}: ${interests}` : "",
          origin ? `${t.audit.commercialFields.origin}: ${formatValue("origin", origin, "commercial", t, locale)}` : "",
        ].filter(Boolean),
      };
    }
    case "ClientDeactivated":
    case "ClientReactivated":
      return {
        ...base,
        category: "commercial",
        kind: "client",
        title: format(entry.type === "ClientDeactivated" ? events.ClientDeactivated : events.ClientReactivated, {
          number: str(data.number),
        }),
      };
    case "ClientConsultantChanged": {
      // `from` e `to` são ids de usuário: o nome vem da lista de consultores elegíveis; quem
      // não está mais nela (ou nunca esteve) aparece como "ex-consultor".
      const nameOf = (id: unknown) =>
        typeof id === "string" && id ? (consultantNames[id] ?? t.audit.formerConsultant) : t.audit.emptyValue;
      const title = !data.to
        ? events.ClientConsultantRemoved
        : !data.from
          ? events.ClientConsultantAssigned
          : events.ClientConsultantChanged;
      return {
        ...base,
        category: "commercial",
        kind: "client",
        title: format(title, { number: str(data.number) }),
        changes: [{ label: t.fields.consultant, from: nameOf(data.from), to: nameOf(data.to) }],
      };
    }
    case "ClientCommercialUpdated":
      return {
        ...base,
        category: "commercial",
        kind: "client",
        title: format(events.ClientCommercialUpdated, { number: str(data.number) }),
        changes: changesOf(data.changes, "commercial", t, locale),
      };
    default:
      return { ...base, category: "other", kind: "other", title: format(events.unknown, { type: entry.type }) };
  }
}
