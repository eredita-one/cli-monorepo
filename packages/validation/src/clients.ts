import { isValidPhoneNumber } from "libphonenumber-js";
import { z } from "zod";
import { isCountryCode } from "./countries";
import {
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  type DocumentType,
  normalizePostalCode,
  type PersonType,
} from "./documents";

/*
 * Schemas Zod do cadastro de clientes (formulários do admin com Conform). Espelham as
 * regras da API (`/admin/clients`) para avisar mais cedo; a API continua decidindo.
 *
 * As mensagens são CÓDIGOS, com os mesmos nomes de regra da API (`required`, `isCpf`,
 * `postalCode`...): a tela traduz o código, venha ele daqui ou da resposta da API.
 * Campo vazio chega como `undefined` (o Conform converte texto vazio).
 */

export const SEXES = ["FEMALE", "MALE", "OTHER"] as const;
export const MARITAL_STATUSES = [
  "SINGLE",
  "MARRIED",
  "CIVIL_UNION",
  "STABLE_UNION",
  "SEPARATED",
  "DIVORCED",
  "WIDOWED",
] as const;
/** Estados civis que têm regime de bens e país do casamento. */
export const UNION_STATUSES: readonly string[] = ["MARRIED", "CIVIL_UNION", "STABLE_UNION"];
export const PROPERTY_REGIMES = [
  "PARTIAL_COMMUNITY",
  "UNIVERSAL_COMMUNITY",
  "SEPARATION",
  "MANDATORY_SEPARATION",
  "FINAL_PARTICIPATION",
  "OTHER",
] as const;
export const NATIONALITY_ACQUISITIONS = ["BIRTH", "NATURALIZATION"] as const;
export const ADDRESS_TYPES = ["RESIDENTIAL", "MAILING", "BUSINESS", "OTHER"] as const;
export const LOCALES = ["it", "pt", "es", "en"] as const;

export type Sex = (typeof SEXES)[number];
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export type PropertyRegime = (typeof PROPERTY_REGIMES)[number];
export type NationalityAcquisition = (typeof NATIONALITY_ACQUISITIONS)[number];
export type AddressType = (typeof ADDRESS_TYPES)[number];
export type ClientLocale = (typeof LOCALES)[number];

// ─── Peças ────────────────────────────────────────────────────────────────────

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OLDEST_DATE = "1900-01-01";

/** "Hoje" no fuso mais adiantado (UTC+14), como a API: nunca recusa o hoje de ninguém. */
function latestToday(): string {
  return new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
}

function isCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const text = (max: number) => z.string().trim().max(max, "maxLength").optional();
const requiredText = (max: number) =>
  z.string({ error: "required" }).trim().min(1, "required").max(max, "maxLength");

const date = z
  .string()
  .regex(DAY, "invalidDate")
  .refine(isCalendarDate, "invalidDate");
/** Data que não pode ser futura nem anterior a 1900 (nascimento, abertura). */
const pastDate = date
  .refine((value) => value <= latestToday(), "futureDate")
  .refine((value) => value >= OLDEST_DATE, "tooOld");

const country = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isCountryCode, "isIso31661Alpha2");

const phone = z
  .string()
  .trim()
  .refine((value) => isValidPhoneNumber(value), "phone");

const email = z.email("isEmail").max(254, "maxLength");

const enumOf = <T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values, { error: "isIn" });

// ─── Seções da ficha ──────────────────────────────────────────────────────────

const naturalIdentity = {
  givenNames: requiredText(120),
  familyNames: text(120),
  socialName: text(160),
  useSocialName: z.boolean().optional(),
  sex: enumOf(SEXES).optional(),
  occupation: text(120),
};

const legalIdentity = {
  legalName: requiredText(200),
  tradeName: text(160),
  incorporationDate: pastDate.optional(),
};

const nationality = z.object({
  country: z.string({ error: "required" }).pipe(country),
  acquisition: enumOf(NATIONALITY_ACQUISITIONS),
});

const birth = {
  birthDate: pastDate.optional(),
  birthCountry: country.optional(),
  birthCity: text(120),
  nationalities: z.array(nationality).max(10, "arrayMaxSize").optional(),
};

/** Dados sensíveis: só com a permissão `admin.clients.sensitive.view`. */
const civil = {
  maritalStatus: enumOf(MARITAL_STATUSES).optional(),
  propertyRegime: enumOf(PROPERTY_REGIMES).optional(),
  marriageCountry: country.optional(),
};

const parents = {
  fatherName: text(160),
  motherName: text(160),
};

const contact = {
  email: email.optional(),
  mobilePhone: phone.optional(),
  phone: phone.optional(),
  preferredLanguage: enumOf(LOCALES).optional(),
};

const notes = { notes: text(2000) };

/**
 * No Zod 4, a regra de um objeto não roda quando algum campo já falhou: a pessoa veria os
 * erros em etapas. Com `when`, todas rodam juntas. Por isso as regras abaixo toleram
 * valores ainda inválidos (campo ausente, tipo desconhecido).
 */
const ALWAYS = { when: () => true };

type Issue = { path: (string | number)[]; message: string };
type Context = { addIssue: (issue: { code: "custom"; path: (string | number)[]; message: string }) => void };
const report = (ctx: Context, issue: Issue) =>
  ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });

/** Nome social marcado sem nome social; regime e país do casamento sem casamento/união. */
function naturalRules(
  value: {
    socialName?: string;
    useSocialName?: boolean;
    maritalStatus?: string;
    propertyRegime?: string;
    marriageCountry?: string;
  },
  ctx: Context,
  fields: { identity?: boolean; civil?: boolean },
) {
  if (fields.identity && value.useSocialName && !value.socialName) {
    report(ctx, { path: ["socialName"], message: "required" });
  }
  if (fields.civil) {
    const union = !!value.maritalStatus && UNION_STATUSES.includes(value.maritalStatus);
    if (!union && value.propertyRegime) {
      report(ctx, { path: ["propertyRegime"], message: "requiresUnion" });
    }
    if (!union && value.marriageCountry) {
      report(ctx, { path: ["marriageCountry"], message: "requiresUnion" });
    }
  }
}

function nationalityRules(list: { country: string }[] | undefined, ctx: Context) {
  const seen = new Set<string>();
  list?.forEach((item, index) => {
    if (seen.has(item.country)) {
      report(ctx, { path: ["nationalities", index, "country"], message: "duplicate" });
    }
    seen.add(item.country);
  });
}

// ─── Documentos ───────────────────────────────────────────────────────────────

const documentFields = {
  number: requiredText(30),
  issuingCountry: country.optional(),
  issuingAuthority: text(120),
  issuingRegion: text(80),
  issueDate: date.optional(),
  expiryDate: date.optional(),
};

type DocumentValue = {
  type: DocumentType;
  number: string;
  issuingCountry?: string;
  issuingAuthority?: string;
  issuingRegion?: string;
  issueDate?: string;
  expiryDate?: string;
};

/** Regras de um documento pelo catálogo (`prefix`: posição na lista, se houver). */
function documentRules(doc: DocumentValue, ctx: Context, prefix: (string | number)[] = []) {
  const rule = DOCUMENT_CATALOG[doc.type];
  if (!rule) return;
  if (doc.number && !rule.normalize(doc.number)) {
    report(ctx, { path: [...prefix, "number"], message: rule.invalidConstraint });
  }
  if (rule.country && doc.issuingCountry && doc.issuingCountry !== rule.country) {
    report(ctx, { path: [...prefix, "issuingCountry"], message: "fixedCountry" });
  }
  if (!rule.country && !doc.issuingCountry) {
    report(ctx, { path: [...prefix, "issuingCountry"], message: "required" });
  }
  if (doc.issueDate && doc.issueDate > latestToday()) {
    report(ctx, { path: [...prefix, "issueDate"], message: "futureDate" });
  }
  if (doc.issueDate && doc.expiryDate && doc.expiryDate < doc.issueDate) {
    report(ctx, { path: [...prefix, "expiryDate"], message: "expiryBeforeIssue" });
  }
}

/** Documento novo (lista do cadastro ou "Adicionar documento" na ficha). */
export const documentSchema = z
  .object({ type: enumOf(DOCUMENT_TYPES), ...documentFields })
  .superRefine((doc, ctx) => documentRules(doc, ctx), ALWAYS);

function documentListRules(
  personType: PersonType,
  list: DocumentValue[] | undefined,
  ctx: Context,
) {
  const seenTypes = new Set<DocumentType>();
  const seenNumbers = new Set<string>();
  list?.forEach((doc, index) => {
    const rule = DOCUMENT_CATALOG[doc?.type];
    if (!rule) return;
    if (rule.personType !== personType) {
      report(ctx, { path: ["documents", index, "type"], message: "notForPersonType" });
      return;
    }
    if (rule.singlePerPerson && seenTypes.has(doc.type)) {
      report(ctx, { path: ["documents", index, "type"], message: "alreadyPresent" });
    }
    seenTypes.add(doc.type);
    const number = doc.number ? rule.normalize(doc.number) : null;
    const key = `${doc.type}:${rule.country ?? doc.issuingCountry}:${number}`;
    if (number && seenNumbers.has(key)) {
      report(ctx, { path: ["documents", index, "number"], message: "duplicate" });
    }
    seenNumbers.add(key);
    documentRules(doc, ctx, ["documents", index]);
  });
}

// ─── Endereços ────────────────────────────────────────────────────────────────

const addressFields = {
  type: enumOf(ADDRESS_TYPES),
  country: z.string({ error: "required" }).pipe(country),
  street: text(160),
  number: text(20),
  complement: text(80),
  district: text(80),
  postalCode: text(12),
  city: text(80),
  state: text(80),
};

type AddressValue = { country: string; street?: string; postalCode?: string; city?: string };

function addressRules(address: AddressValue, ctx: Context, prefix: (string | number)[] = []) {
  if (!address) return;
  const knownCountry = typeof address.country === "string" && isCountryCode(address.country);
  if (
    knownCountry &&
    address.postalCode &&
    !normalizePostalCode(address.postalCode, address.country)
  ) {
    report(ctx, { path: [...prefix, "postalCode"], message: "postalCode" });
  }
  if (!address.street && !address.city && !address.postalCode) {
    report(ctx, { path: [...prefix, "street"], message: "emptyAddress" });
  }
}

/** Endereço (lista do cadastro, "Adicionar endereço" e edição na ficha). */
export const addressSchema = z
  .object(addressFields)
  .superRefine((address, ctx) => addressRules(address, ctx), ALWAYS);

// ─── Criar cliente ────────────────────────────────────────────────────────────

const lists = {
  documents: z.array(z.object({ type: enumOf(DOCUMENT_TYPES), ...documentFields })).max(10, "arrayMaxSize").optional(),
  addresses: z.array(z.object(addressFields)).max(10, "arrayMaxSize").optional(),
};

const naturalPerson = z
  .object({
    type: z.literal("NATURAL_PERSON"),
    ...naturalIdentity,
    ...birth,
    ...civil,
    ...parents,
    ...contact,
    ...notes,
    ...lists,
  })
  .superRefine((value, ctx) => {
    naturalRules(value, ctx, { identity: true, civil: true });
    nationalityRules(value.nationalities, ctx);
    documentListRules("NATURAL_PERSON", value.documents, ctx);
    value.addresses?.forEach((address, index) => addressRules(address, ctx, ["addresses", index]));
  }, ALWAYS);

const legalEntity = z
  .object({
    type: z.literal("LEGAL_ENTITY"),
    ...legalIdentity,
    ...contact,
    ...notes,
    ...lists,
  })
  .superRefine((value, ctx) => {
    documentListRules("LEGAL_ENTITY", value.documents, ctx);
    value.addresses?.forEach((address, index) => addressRules(address, ctx, ["addresses", index]));
  }, ALWAYS);

/** Formulário "Novo cliente": pessoa física ou jurídica, com as listas. */
export const createClientSchema = z.discriminatedUnion("type", [naturalPerson, legalEntity]);
export type CreateClientValue = z.infer<typeof createClientSchema>;

// ─── Editar uma seção da ficha ────────────────────────────────────────────────

/**
 * Cada cartão da ficha edita só a sua parte. As chaves são as seções; `fields` diz quais
 * campos o PATCH manda (campo vazio vai como `null`, que limpa).
 */
export const CLIENT_SECTIONS = {
  identityNatural: {
    schema: z
      .object(naturalIdentity)
      .superRefine((value, ctx) => naturalRules(value, ctx, { identity: true }), ALWAYS),
    fields: ["givenNames", "familyNames", "socialName", "useSocialName", "sex", "occupation"],
  },
  identityLegal: {
    schema: z.object(legalIdentity),
    fields: ["legalName", "tradeName", "incorporationDate"],
  },
  birth: {
    schema: z.object(birth).superRefine((value, ctx) => nationalityRules(value.nationalities, ctx), ALWAYS),
    fields: ["birthDate", "birthCountry", "birthCity", "nationalities"],
  },
  civil: {
    schema: z.object(civil).superRefine((value, ctx) => naturalRules(value, ctx, { civil: true }), ALWAYS),
    fields: ["maritalStatus", "propertyRegime", "marriageCountry"],
  },
  parents: {
    schema: z.object(parents),
    fields: ["fatherName", "motherName"],
  },
  contact: {
    schema: z.object(contact),
    fields: ["email", "mobilePhone", "phone", "preferredLanguage"],
  },
  notes: {
    schema: z.object(notes),
    fields: ["notes"],
  },
} as const;

export type ClientSection = keyof typeof CLIENT_SECTIONS;

export function isClientSection(value: string): value is ClientSection {
  return value in CLIENT_SECTIONS;
}

/**
 * Edição de um documento: o tipo vai junto (escondido) só para validar o número; a API
 * não aceita trocar o tipo.
 */
export const documentEditSchema = documentSchema;

/** Nomes de campo da API (`documents.0.number`) → nomes do formulário (`documents[0].number`). */
export function formFieldName(apiField: string): string {
  return apiField.replace(/\.(\d+)(?=\.|$)/g, "[$1]");
}
