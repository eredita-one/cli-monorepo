import { format } from "@repo/i18n/format";
import { countryName } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import type { HistoryEntry } from "@/lib/clients-api";
import { attachmentLabel, fileCountText } from "../../_components/attachment-text";
import { formatCivilDate } from "../../_components/format";
import type { ClientsText } from "../../_components/types";

// Tradução dos eventos do histórico (`person_audit_log`) em frases legíveis. A API grava os
// dados sensíveis já mascarados ("•••" e números de CPF/passaporte mascarados): aqui só se
// formata o que veio. Evento ou campo desconhecido não quebra a tela.

const MASKED = "•••";

export type EventCategory = "profile" | "documents" | "addresses" | "attachments" | "other";

export type DescribedChange = { label: string; from: string; to: string };

export type DescribedEvent = {
  category: EventCategory;
  /** Ícone específico dentro da categoria. */
  kind: "created" | "updated" | "role" | "document" | "address" | "attachment" | "other";
  title: string;
  /** Linhas de apoio (ex.: "Antes: CPF •••-25"). */
  notes: string[];
  /** Campos alterados, "de → para". */
  changes: DescribedChange[];
};

type Context = "profile" | "document" | "address" | "attachment";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** Rótulo traduzido de um campo, conforme o que mudou (pessoa, documento ou endereço). */
function fieldLabel(field: string, context: Context, t: ClientsText): string {
  const fields: Record<string, string> = t.fields;
  if (context === "document") {
    if (field === "number") return t.fields.documentNumber;
    if (field === "isPrimary") return t.values.primary;
  }
  if (context === "attachment") {
    if (field === "kind") return t.attachments.fields.kind;
    if (field === "name") return t.attachments.fields.name;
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
  if (value === null || value === undefined || value === "") return t.history.emptyValue;
  if (value === MASKED) return t.values.restricted;
  if (typeof value === "boolean") return value ? t.history.yes : t.history.no;
  if (field === "nationalities" && Array.isArray(value)) {
    if (value.length === 0) return t.history.emptyValue;
    return value
      .filter(isRecord)
      .map((item) => {
        const acquisition = t.acquisitions[str(item.acquisition) as keyof ClientsText["acquisitions"]];
        const country = str(item.country) ? countryName(str(item.country), locale) : "";
        return acquisition ? `${country} (${acquisition})` : country;
      })
      .join(", ");
  }
  if (typeof value !== "string" && typeof value !== "number") return JSON.stringify(value);
  const text = String(value);
  const lookup = (table: Record<string, string>) => table[text] ?? text;
  if (context === "attachment" && field === "kind") return lookup(t.attachments.kinds);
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
      return context === "address" ? lookup(t.addressTypes) : lookup(t.documentTypes);
    case "birthDate":
    case "incorporationDate":
    case "issueDate":
    case "expiryDate":
      return formatCivilDate(locale, text) ?? text;
    case "birthCountry":
    case "marriageCountry":
    case "issuingCountry":
    case "country":
      return countryName(text, locale);
    case "mobilePhone":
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

/** "CPF •••.•••.•••-25" a partir de `{ type, number }`. */
function documentText(value: unknown, t: ClientsText): string {
  if (!isRecord(value)) return "";
  const type = t.documentTypes[str(value.type) as keyof ClientsText["documentTypes"]] ?? str(value.type);
  return [type, str(value.number)].filter(Boolean).join(" ");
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

/** Frase, campos alterados e notas de um evento do histórico. */
export function describeEvent(entry: HistoryEntry, t: ClientsText, locale: string): DescribedEvent {
  const events = t.history.events;
  const data = entry.data ?? {};
  const base = { notes: [] as string[], changes: [] as DescribedChange[] };

  switch (entry.type) {
    case "PersonCreated": {
      const type = t.personTypes[str(data.type) as keyof ClientsText["personTypes"]];
      return {
        ...base,
        category: "profile",
        kind: "created",
        title: events.PersonCreated,
        notes: [[type, str(data.name)].filter(Boolean).join(" · ")].filter(Boolean),
      };
    }
    case "PersonUpdated":
      return {
        ...base,
        category: "profile",
        kind: "updated",
        title: events.PersonUpdated,
        changes: changesOf(data.changes, "profile", t, locale),
      };
    case "PersonRoleAssigned":
      return {
        ...base,
        category: "profile",
        kind: "role",
        title: data.linkedExisting === true ? events.PersonRoleAssignedLinked : events.PersonRoleAssigned,
      };
    case "PersonDocumentAdded":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PersonDocumentAdded, { document: documentText(data, t) }),
        notes: data.isPrimary === true ? [t.values.primary] : [],
      };
    case "PersonDocumentUpdated":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PersonDocumentUpdated, { document: documentText({ type: data.type }, t) }),
        changes: changesOf(data.changes, "document", t, locale),
      };
    case "PersonDocumentRemoved":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PersonDocumentRemoved, { document: documentText(data, t) }),
        notes: isRecord(data.newPrimary)
          ? [format(t.history.newPrimary, { value: documentText(data.newPrimary, t) })]
          : [],
      };
    case "PersonPrimaryDocumentChanged":
      return {
        ...base,
        category: "documents",
        kind: "document",
        title: format(events.PersonPrimaryDocumentChanged, { document: documentText(data.to, t) }),
        notes: isRecord(data.from) ? [format(t.history.previousValue, { value: documentText(data.from, t) })] : [],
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
          ? [format(t.history.newPrimary, { value: addressText(data.newPrimary, t, locale) })]
          : [],
      };
    case "PrimaryAddressChanged":
      return {
        ...base,
        category: "addresses",
        kind: "address",
        title: format(events.PrimaryAddressChanged, { address: addressText(data.to, t, locale) }),
        notes: isRecord(data.from)
          ? [format(t.history.previousValue, { value: addressText(data.from, t, locale) })]
          : [],
      };
    // Repositório de arquivos (aba Documentos). O evento guarda o tipo e o nome do documento
    // como estavam na hora, para a frase continuar legível depois de remover ou renomear.
    case "AttachmentAdded":
    case "AttachmentFilesAdded": {
      const files = Array.isArray(data.files) ? data.files.length : 0;
      return {
        ...base,
        category: "attachments",
        kind: "attachment",
        title: format(entry.type === "AttachmentAdded" ? events.AttachmentAdded : events.AttachmentFilesAdded, {
          document: attachmentLabel(t.attachments, data.kind, data.name),
          files: fileCountText(t.attachments, locale, files),
        }),
        notes: [fileNames(data.files)].filter(Boolean),
      };
    }
    case "AttachmentUpdated":
      return {
        ...base,
        category: "attachments",
        kind: "attachment",
        title: format(events.AttachmentUpdated, { document: attachmentLabel(t.attachments, data.kind, data.name) }),
        changes: changesOf(data.changes, "attachment", t, locale),
      };
    case "AttachmentFileRemoved":
      return {
        ...base,
        category: "attachments",
        kind: "attachment",
        title: format(events.AttachmentFileRemoved, {
          file: str(data.fileName),
          document: attachmentLabel(t.attachments, data.kind, data.name),
        }),
      };
    case "AttachmentRemoved":
      return {
        ...base,
        category: "attachments",
        kind: "attachment",
        title: format(events.AttachmentRemoved, {
          document: attachmentLabel(t.attachments, data.kind, data.name),
          files: fileCountText(t.attachments, locale, typeof data.fileCount === "number" ? data.fileCount : 0),
        }),
      };
    default:
      return { ...base, category: "other", kind: "other", title: format(events.unknown, { type: entry.type }) };
  }
}
