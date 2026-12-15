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
export const CLIENT_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export const CLIENT_ORIGINS = ["REFERRAL", "WEBSITE", "SOCIAL_MEDIA", "EVENT", "PARTNER", "OTHER"] as const;
export const CLIENT_INTEREST_TYPES = ["ITALIAN_CITIZENSHIP", "IMMIGRATION", "REAL_ESTATE", "WEALTH_ADVISORY"] as const;

export type Sex = (typeof SEXES)[number];
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];
export type CitizenshipAcquisition = (typeof CITIZENSHIP_ACQUISITIONS)[number];
export type AddressType = (typeof ADDRESS_TYPES)[number];
export type ClientLocale = (typeof LOCALES)[number];
export type ClientStatus = (typeof CLIENT_STATUSES)[number];
export type ClientOrigin = (typeof CLIENT_ORIGINS)[number];
export type ClientInterest = (typeof CLIENT_INTEREST_TYPES)[number];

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

const citizenship = z.object({
  country: z.string({ error: "required" }).pipe(country),
  acquisition: enumOf(CITIZENSHIP_ACQUISITIONS),
});

/** Nascimento (o cartão "Dados pessoais" edita as cidadanias à parte). */
const birthDates = {
  birthDate: pastDate.optional(),
  birthCountry: country.optional(),
  birthCity: text(120),
};

/** Nascimento e cidadanias (só pessoa física). */
const birth = {
  ...birthDates,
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

/** Cidadanias sem país repetido. */
function birthRules(value: { birthDate?: string; citizenships?: { country: string }[] }, ctx: Context) {
  const seen = new Set<string>();
  value.citizenships?.forEach((item, index) => {
    if (seen.has(item.country)) {
      report(ctx, { path: ["citizenships", index, "country"], message: "duplicate" });
    }
    seen.add(item.country);
  });
}

// ─── Dados comerciais ─────────────────────────────────────────────────────────

/** Início do relacionamento, interesses, origem e observações (a API: `CommercialFieldsDto`). */
const commercialFields = {
  startDate: pastDate.optional(),
  interests: z.array(enumOf(CLIENT_INTEREST_TYPES)).max(CLIENT_INTEREST_TYPES.length, "arrayMaxSize").optional(),
  origin: enumOf(CLIENT_ORIGINS).optional(),
  originDetail: text(160),
  notes: text(2000),
};

/** Interesses sem repetição; detalhe da origem só (e obrigatório) com a origem OTHER. */
function commercialRules(
  value: { interests?: string[]; origin?: string; originDetail?: string },
  ctx: Context,
) {
  if (value.interests && new Set(value.interests).size !== value.interests.length) {
    report(ctx, { path: ["interests"], message: "duplicate" });
  }
  if (value.origin === "OTHER" && !value.originDetail) {
    report(ctx, { path: ["originDetail"], message: "required" });
  }
  if (value.origin !== "OTHER" && value.originDetail) {
    report(ctx, { path: ["originDetail"], message: "notApplicable" });
  }
}

/** Consultor escolhido (o id vem da lista da API; ela confere a elegibilidade). */
const consultantId = z.string().trim().min(1).max(64).optional();

/** Bloco `commercial` do cadastro e do vínculo (início vazio = hoje, na API). */
const commercialInput = z
  .object({ consultantId, ...commercialFields })
  .superRefine(commercialRules, ALWAYS);

/** Vínculo de uma pessoa já cadastrada: `partyId` e, se quiser, os dados comerciais. */
export const linkClientSchema = z.object({
  partyId: z.string({ error: "required" }).trim().min(1, "required"),
  commercial: commercialInput.optional(),
});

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
    ...lists,
    commercial: commercialInput.optional(),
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
    ...lists,
    commercial: commercialInput.optional(),
  })
  .superRefine((value, ctx) => {
    taxIdentifierListRules("LEGAL_ENTITY", value.taxIdentifiers, ctx);
    value.addresses?.forEach((address, index) => addressRules(address, ctx, ["addresses", index]));
  }, ALWAYS);

/** Formulário "Novo cliente": pessoa física ou jurídica, com as listas. */
export const createClientSchema = z.discriminatedUnion("type", [naturalPerson, legalEntity]);
export type CreateClientValue = z.infer<typeof createClientSchema>;

// ─── Pessoa nova criada junto com uma relação ────────────────────────────────

/*
 * `newParty` do cadastro de relações (`NewRelatedPartyDto`): os mesmos campos do cliente,
 * sem endereços (vão depois, pela ficha da pessoa vinculada) nem dados comerciais (a
 * pessoa não vira cliente). `confirmPossibleDuplicate`: "criar mesmo assim" depois do
 * aviso CLIENT_POSSIBLE_DUPLICATE.
 */
const newNaturalParty = z
  .object({
    type: z.literal("NATURAL_PERSON"),
    ...naturalIdentity,
    ...birth,
    ...civil,
    ...contact,
    taxIdentifiers: lists.taxIdentifiers,
    confirmPossibleDuplicate: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    identityRules(value, ctx);
    birthRules(value, ctx);
    taxIdentifierListRules("NATURAL_PERSON", value.taxIdentifiers, ctx);
  }, ALWAYS);

const newLegalParty = z
  .object({
    type: z.literal("LEGAL_ENTITY"),
    ...legalIdentity,
    ...contact,
    taxIdentifiers: lists.taxIdentifiers,
    confirmPossibleDuplicate: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    taxIdentifierListRules("LEGAL_ENTITY", value.taxIdentifiers, ctx);
  }, ALWAYS);

export const newPartySchema = z.discriminatedUnion("type", [newNaturalParty, newLegalParty]);
export type NewPartyValue = z.infer<typeof newPartySchema>;

/** Peças internas reaproveitadas por `relationships.ts` (não são parte da API das telas). */
export const schemaParts = { date, pastDate, country, text, enumOf, report, latestToday, OLDEST_DATE, ALWAYS };

// ─── Editar uma seção da ficha ────────────────────────────────────────────────

/**
 * Cada cartão da ficha edita só a sua parte. As chaves são as seções; `fields` diz quais
 * campos o PATCH manda (campo vazio vai como `null`, que limpa). 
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
      "citizenships",
    ],
  },
  civil: {
    schema: z.object(civil),
    fields: ["maritalStatus"],
  },
  /**
   * Cartão único "Dados pessoais" (pessoa física): identidade, nascimento, estado civil e
   * contato num formulário só. As cidadanias têm a sua própria seção; o estado civil só vai
   * quando o formulário o traz (dado sensível: a ação o tira da lista sem a permissão).
   */
  personal: {
    schema: z
      .object({ ...naturalIdentity, ...birthDates, ...civil, ...contact })
      .superRefine((value, ctx) => {
        identityRules(value, ctx);
        birthRules(value, ctx);
      }, ALWAYS),
    fields: [
      "givenNames",
      "familyNames",
      "socialName",
      "useSocialName",
      "sex",
      "occupation",
      "birthDate",
      "birthCountry",
      "birthCity",
      "maritalStatus",
      "email",
      "phone",
      "preferredLanguage",
    ],
  },
  /** Cartão único da pessoa jurídica: dados da empresa e contato. */
  company: {
    schema: z.object({ ...legalIdentity, ...contact }),
    fields: ["legalName", "tradeName", "incorporationDate", "email", "phone", "preferredLanguage"],
  },
  /** Lista completa de cidadanias (a API substitui a atual). */
  citizenships: {
    schema: z.object({ citizenships: birth.citizenships }).superRefine(birthRules, ALWAYS),
    fields: ["citizenships"],
  },
  contact: {
    schema: z.object(contact),
    fields: ["email", "phone", "preferredLanguage"],
  },
  /** Dados comerciais: gravados em `PATCH /:id/commercial`, não no PATCH da ficha. */
  commercial: {
    schema: z
      .object({ ...commercialFields, startDate: z.string({ error: "required" }).pipe(pastDate) })
      .superRefine(commercialRules, ALWAYS),
    fields: ["startDate", "interests", "origin", "originDetail", "notes"],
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
