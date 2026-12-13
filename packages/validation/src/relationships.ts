/*
 * Relações entre partes (`api-backend/src/modules/people/domain/entities/party-relationship.ts`).
 * Por enquanto só os enums e tipos; os formulários e regras (sameParty, birthOrder,
 * endBeforeStart, partyIdOrNewParty...) vêm com a tela de relações.
 */

export const PARTY_RELATIONSHIP_TYPES = ["PARENT", "SPOUSE", "LEGAL_GUARDIAN", "REPRESENTATIVE"] as const;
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
  "SPOUSE",
  "GUARDIAN",
  "WARD",
  "REPRESENTATIVE",
  "REPRESENTED",
] as const;
export type Relation = (typeof RELATIONS)[number];
