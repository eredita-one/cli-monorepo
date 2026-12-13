import { isValidPhoneNumber } from "libphonenumber-js";
import { z } from "zod";
import { isCountryCode } from "./countries";
import { normalizePostalCode } from "./postal-code";
import {
  MAX_TAX_IDENTIFIER_LENGTH,
  MAX_TAX_IDENTIFIERS,
  type PersonType,
  TAX_IDENTIFIER_CATALOG,
  TAX_IDENTIFIER_TYPES,
  type TaxIdentifierType,
} from "./tax-identifiers";

/*
 * Schemas Zod do cadastro de clientes (formulários do admin com Conform). Espelham as
 * regras da API (`/admin/clients`) para avisar mais cedo; a API continua decidindo.
 *
 * As mensagens são CÓDIGOS, com os mesmos nomes de regra da API (`required`, `isCpf`,
 * `postalCode`...): a tela traduz o código, venha ele daqui ou da resposta da API.
 * Campo vazio chega como `undefined` (o Conform converte texto vazio).
 *
 * Fora daqui: números fiscais (`tax-identifiers.ts`), documentos com arquivo
 * (`party-documents.ts`) e relações, com regime de bens e tipo de união (`relationships.ts`).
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
export const CITIZENSHIP_ACQUISITIONS = ["BIRTH", "NATURALIZATION"] as const;
export const ADDRESS_TYPES = ["RESIDENTIAL", "MAILING", "BUSINESS", "OTHER"] as const;
export const LOCALES = ["it", "pt", "es", "en"] as const;

export type Sex = (typeof SEXES)[number];
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export type CitizenshipAcquisition = (typeof CITIZENSHIP_ACQUISITIONS)[number];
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
/** Data que não pode ser futura nem anterior a 1900 (nascimento, óbito, abertura). */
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

const citizenship = z.object({
  country: z.string({ error: "required" }).pipe(country),
  acquisition: enumOf(CITIZENSHIP_ACQUISITIONS),
});

/** Nascimento, óbito e cidadanias (só pessoa física). */
const birth = {
  birthDate: pastDate.optional(),
  birthCountry: country.optional(),
  birthCity: text(120),
  deathDate: pastDate.optional(),
  deathCountry: country.optional(),
  deathCity: text(120),
  citizenships: z.array(citizenship).max(10, "arrayMaxSize").optional(),
};

/** Dado sensível: só com a permissão `admin.clients.sensitive.view`. */
const civil = {
  maritalStatus: enumOf(MARITAL_STATUSES).optional(),
};

const contact = {
  email: email.optional(),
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

/** Nome social marcado sem nome social. */
function identityRules(value: { socialName?: string; useSocialName?: boolean }, ctx: Context) {
  if (value.useSocialName && !value.socialName) {
    report(ctx, { path: ["socialName"], message: "required" });
  }
}

/** Cidadanias sem país repetido; óbito não pode ser antes do nascimento. */
function birthRules(
  value: { birthDate?: string; deathDate?: string; citizenships?: { country: string }[] },
  ctx: Context,
) {
  if (value.birthDate && value.deathDate && value.deathDate < value.birthDate) {
    report(ctx, { path: ["deathDate"], message: "beforeBirth" });
  }
  const seen = new Set<string>();
  value.citizenships?.forEach((item, index) => {
    if (seen.has(item.country)) {
      report(ctx, { path: ["citizenships", index, "country"], message: "duplicate" });
    }
    seen.add(item.country);
  });
}

// ─── Números fiscais ──────────────────────────────────────────────────────────

const taxIdentifierFields = {
  type: enumOf(TAX_IDENTIFIER_TYPES),
  value: requiredText(MAX_TAX_IDENTIFIER_LENGTH),
};

type TaxIdentifierValue = { type: TaxIdentifierType; value: string };

/** Valor de um número fiscal pelo catálogo (`prefix`: posição na lista, se houver). */
function taxIdentifierRules(item: TaxIdentifierValue, ctx: Context, prefix: (string | number)[] = []) {
  const rule = TAX_IDENTIFIER_CATALOG[item.type];
  if (!rule) return;
  if (item.value && !rule.normalize(item.value)) {
    report(ctx, { path: [...prefix, "value"], message: rule.invalidConstraint });
  }
}

/** Número fiscal novo ("Adicionar número" na ficha). */
export const taxIdentifierSchema = z
  .object(taxIdentifierFields)
  .superRefine((item, ctx) => taxIdentifierRules(item, ctx), ALWAYS);

/** Edição: o tipo vai junto (escondido) só para validar o valor; a API não troca o tipo. */
export const taxIdentifierEditSchema = taxIdentifierSchema;

/** Lista do cadastro: só os tipos da pessoa e um de cada tipo. */
function taxIdentifierListRules(
  personType: PersonType,
  list: TaxIdentifierValue[] | undefined,
  ctx: Context,
) {
  const seenTypes = new Set<TaxIdentifierType>();
  list?.forEach((item, index) => {
    const rule = TAX_IDENTIFIER_CATALOG[item?.type];
    if (!rule) return;
    if (rule.partyType !== personType) {
      report(ctx, { path: ["taxIdentifiers", index, "type"], message: "notForPersonType" });
      return;
    }
    if (seenTypes.has(item.type)) {
      report(ctx, { path: ["taxIdentifiers", index, "type"], message: "alreadyPresent" });
    }
    seenTypes.add(item.type);
    taxIdentifierRules(item, ctx, ["taxIdentifiers", index]);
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
  taxIdentifiers: z
    .array(z.object(taxIdentifierFields))
    .max(MAX_TAX_IDENTIFIERS, "arrayMaxSize")
    .optional(),
  addresses: z.array(z.object(addressFields)).max(10, "arrayMaxSize").optional(),
};

const naturalPerson = z
  .object({
    type: z.literal("NATURAL_PERSON"),
    ...naturalIdentity,
    ...birth,
    ...civil,
    ...contact,
    ...notes,
    ...lists,
  })
  .superRefine((value, ctx) => {
    identityRules(value, ctx);
    birthRules(value, ctx);
    taxIdentifierListRules("NATURAL_PERSON", value.taxIdentifiers, ctx);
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
    taxIdentifierListRules("LEGAL_ENTITY", value.taxIdentifiers, ctx);
    value.addresses?.forEach((address, index) => addressRules(address, ctx, ["addresses", index]));
  }, ALWAYS);

/** Formulário "Novo cliente": pessoa física ou jurídica, com as listas. */
export const createClientSchema = z.discriminatedUnion("type", [naturalPerson, legalEntity]);
export type CreateClientValue = z.infer<typeof createClientSchema>;

// ─── Editar uma seção da ficha ────────────────────────────────────────────────

/**
 * Cada cartão da ficha edita só a sua parte. As chaves são as seções; `fields` diz quais
 * campos o PATCH manda (campo vazio vai como `null`, que limpa). Nascimento e óbito ficam
 * na mesma seção porque `beforeBirth` compara as duas datas.
 */
export const CLIENT_SECTIONS = {
  identityNatural: {
    schema: z.object(naturalIdentity).superRefine(identityRules, ALWAYS),
    fields: ["givenNames", "familyNames", "socialName", "useSocialName", "sex", "occupation"],
  },
  identityLegal: {
    schema: z.object(legalIdentity),
    fields: ["legalName", "tradeName", "incorporationDate"],
  },
  birth: {
    schema: z.object(birth).superRefine(birthRules, ALWAYS),
    fields: [
      "birthDate",
      "birthCountry",
      "birthCity",
      "deathDate",
      "deathCountry",
      "deathCity",
      "citizenships",
    ],
  },
  civil: {
    schema: z.object(civil),
    fields: ["maritalStatus"],
  },
  contact: {
    schema: z.object(contact),
    fields: ["email", "phone", "preferredLanguage"],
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

/** Nomes de campo da API (`taxIdentifiers.0.value`) → nomes do formulário (`taxIdentifiers[0].value`). */
export function formFieldName(apiField: string): string {
  return apiField.replace(/\.(\d+)(?=\.|$)/g, "[$1]");
}
