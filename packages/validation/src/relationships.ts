import { z } from "zod";
import { newPartySchema, schemaParts } from "./clients";

/*
 * Relações entre partes (`api-backend/src/modules/people/domain/entities/party-relationship.ts`):
 * enums, quais dados valem para cada tipo e os schemas dos formulários (adicionar relação e
 * alterar os dados). Como em `clients.ts`, as mensagens são CÓDIGOS com os nomes de regra da
 * API (`notApplicable`, `endBeforeStart`, `partyIdOrNewParty`...); a API continua decidindo.
 */

export const PARTY_RELATIONSHIP_TYPES = [
  "PARENT",
  "GRANDPARENT",
  "SIBLING",
  "AUNT_UNCLE",
  "SPOUSE",
  "LEGAL_GUARDIAN",
  "REPRESENTATIVE",
] as const;
export type PartyRelationshipType = (typeof PARTY_RELATIONSHIP_TYPES)[number];

/** Só em relação `SPOUSE`. */
export const UNION_TYPES = ["MARRIAGE", "STABLE_UNION", "CIVIL_UNION"] as const;
export type UnionType = (typeof UNION_TYPES)[number];

/** Só em relação `SPOUSE` (`details.propertyRegime`). */
export const PROPERTY_REGIMES = [
  "PARTIAL_COMMUNITY",
  "UNIVERSAL_COMMUNITY",
  "SEPARATION",
  "MANDATORY_SEPARATION",
  "PARTICIPATION_IN_ACQUISITIONS",
  "OTHER",
] as const;
export type PropertyRegime = (typeof PROPERTY_REGIMES)[number];

/** O que a outra parte é para quem olha (ex.: `CHILD` = "é meu filho"). */
export const RELATIONS = [
  "PARENT",
  "CHILD",
  "GRANDPARENT",
  "GRANDCHILD",
  "SIBLING",
  "AUNT_UNCLE",
  "NIECE_NEPHEW",
  "SPOUSE",
  "GUARDIAN",
  "WARD",
  "REPRESENTATIVE",
  "REPRESENTED",
] as const;
export type Relation = (typeof RELATIONS)[number];

/** Tipo gravado de cada vínculo (`RELATION_TARGET` da API). */
export const RELATION_TYPE: Record<Relation, PartyRelationshipType> = {
  PARENT: "PARENT",
  CHILD: "PARENT",
  GRANDPARENT: "GRANDPARENT",
  GRANDCHILD: "GRANDPARENT",
  SIBLING: "SIBLING",
  AUNT_UNCLE: "AUNT_UNCLE",
  NIECE_NEPHEW: "AUNT_UNCLE",
  SPOUSE: "SPOUSE",
  GUARDIAN: "LEGAL_GUARDIAN",
  WARD: "LEGAL_GUARDIAN",
  REPRESENTATIVE: "REPRESENTATIVE",
  REPRESENTED: "REPRESENTATIVE",
};

export const RELATIONSHIP_DETAIL_FIELDS = [
  "startDate",
  "endDate",
  "unionType",
  "propertyRegime",
  "country",
  "description",
] as const;
export type RelationshipDetailField = (typeof RELATIONSHIP_DETAIL_FIELDS)[number];

/** Quais dados cada tipo aceita (`APPLICABLE` da API); o resto responde `notApplicable`. */
export const APPLICABLE_DETAIL_FIELDS: Record<PartyRelationshipType, readonly RelationshipDetailField[]> = {
  PARENT: [],
  GRANDPARENT: [],
  SIBLING: [],
  AUNT_UNCLE: [],
  SPOUSE: ["startDate", "endDate", "unionType", "propertyRegime", "country"],
  LEGAL_GUARDIAN: ["startDate", "endDate"],
  REPRESENTATIVE: ["startDate", "endDate", "description"],
};

/** Só representação vale para pessoa jurídica; os demais vínculos são entre pessoas físicas. */
export const isNaturalOnlyRelation = (relation: Relation) => RELATION_TYPE[relation] !== "REPRESENTATIVE";

/** Tamanho máximo do escopo da representação (`description`). */
export const MAX_RELATIONSHIP_DESCRIPTION = 300;

const { date, pastDate, country, text, enumOf, report, latestToday, OLDEST_DATE, ALWAYS } = schemaParts;

// A data de início nunca é futura; a de fim só no casamento/união (nos outros, "vale até").
const detailFields = {
  startDate: pastDate.optional(),
  endDate: date.optional(),
  unionType: enumOf(UNION_TYPES).optional(),
  propertyRegime: enumOf(PROPERTY_REGIMES).optional(),
  country: country.optional(),
  description: text(MAX_RELATIONSHIP_DESCRIPTION),
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Details = Partial<Record<RelationshipDetailField, unknown>>;
type Context = Parameters<typeof report>[0];

/**
 * Regras de `checkRelationshipDetails` da API: campo que o tipo não aceita, fim de união
 * não futuro (nem antes de 1900) e fim antes do início. Tolera tipo desconhecido e datas
 * ainda inválidas (os erros do campo já aparecem juntos, ver `ALWAYS` em clients.ts).
 */
export function relationshipDetailsRules(
  type: PartyRelationshipType | undefined,
  details: Details,
  ctx: Context,
  prefix: (string | number)[] = [],
) {
  const applicable = type ? APPLICABLE_DETAIL_FIELDS[type] : undefined;
  if (!type || !applicable) return;
  for (const field of RELATIONSHIP_DETAIL_FIELDS) {
    if (details[field] !== undefined && !applicable.includes(field)) {
      report(ctx, { path: [...prefix, field], message: "notApplicable" });
    }
  }
  const { startDate, endDate } = details;
  if (type === "SPOUSE" && typeof endDate === "string" && DAY.test(endDate)) {
    if (endDate > latestToday()) report(ctx, { path: [...prefix, "endDate"], message: "futureDate" });
    if (endDate < OLDEST_DATE) report(ctx, { path: [...prefix, "endDate"], message: "tooOld" });
  }
  if (typeof startDate === "string" && typeof endDate === "string" && DAY.test(startDate) && DAY.test(endDate)) {
    if (endDate < startDate) report(ctx, { path: [...prefix, "endDate"], message: "endBeforeStart" });
  }
}

/** Dados da relação (parte do formulário de adicionar). */
const detailsSchema = z.object(detailFields);

/**
 * Formulário "Adicionar relação": `relation` (o que a outra parte é para o cliente) + uma
 * parte já cadastrada (`partyId`) OU uma pessoa nova (`newParty`) + os dados do tipo.
 */
export const addRelationshipSchema = z
  .object({
    relation: z.enum(RELATIONS, { error: (issue) => (issue.input === undefined ? "required" : "isIn") }),
    partyId: z.string().trim().min(1, "required").optional(),
    newParty: newPartySchema.optional(),
    details: detailsSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.partyId === undefined) === (value.newParty === undefined)) {
      report(ctx, { path: ["partyId"], message: "partyIdOrNewParty" });
    }
    const type = RELATION_TYPE[value.relation];
    relationshipDetailsRules(type, value.details ?? {}, ctx, ["details"]);
    // Parentesco, união e tutela são entre pessoas físicas.
    if (type !== "REPRESENTATIVE" && value.newParty?.type === "LEGAL_ENTITY") {
      report(ctx, { path: ["relation"], message: "notForPartyType" });
    }
  }, ALWAYS);
export type AddRelationshipValue = z.infer<typeof addRelationshipSchema>;

/**
 * Alterar os dados de uma relação: o tipo (gravado, não muda) vai escondido só para saber
 * quais campos valem. Campo vazio limpa.
 */
export const updateRelationshipSchema = z
  .object({ type: enumOf(PARTY_RELATIONSHIP_TYPES), ...detailFields })
  .superRefine((value, ctx) => relationshipDetailsRules(value.type, value, ctx), ALWAYS);
export type UpdateRelationshipValue = z.infer<typeof updateRelationshipSchema>;
