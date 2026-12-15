import { describe, expect, it } from "vitest";
import {
  addRelationshipSchema,
  APPLICABLE_DETAIL_FIELDS,
  isNaturalOnlyRelation,
  RELATION_TYPE,
  RELATIONS,
  updateRelationshipSchema,
} from "./relationships";

/** Erros de campo de um resultado do Zod: `{ "details.endDate": ["endBeforeStart"] }`. */
function errorsOf(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  const errors: Record<string, string[]> = {};
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.map(String).join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

const PARTY = "5d1f6c1e-0000-4000-8000-000000000001";

describe("tipos das relações", () => {
  it("cada vínculo tem um tipo e o parentesco não tem dados", () => {
    expect(RELATIONS.every((relation) => RELATION_TYPE[relation])).toBe(true);
    expect(RELATION_TYPE.CHILD).toBe("PARENT");
    expect(RELATION_TYPE.WARD).toBe("LEGAL_GUARDIAN");
    expect(APPLICABLE_DETAIL_FIELDS.PARENT).toEqual([]);
  });

  it("parentesco ampliado: tipos gravados, sem dados e só entre pessoas físicas", () => {
    expect(RELATION_TYPE.GRANDCHILD).toBe("GRANDPARENT");
    expect(RELATION_TYPE.NIECE_NEPHEW).toBe("AUNT_UNCLE");
    expect(RELATION_TYPE.SIBLING).toBe("SIBLING");
    for (const type of ["GRANDPARENT", "SIBLING", "AUNT_UNCLE"] as const) {
      expect(APPLICABLE_DETAIL_FIELDS[type]).toEqual([]);
    }
    for (const relation of ["GRANDPARENT", "GRANDCHILD", "SIBLING", "AUNT_UNCLE", "NIECE_NEPHEW"] as const) {
      expect(isNaturalOnlyRelation(relation)).toBe(true);
      expect(
        errorsOf(addRelationshipSchema.safeParse({ relation, partyId: PARTY, details: { startDate: "2010-01-01" } })),
      ).toEqual({ "details.startDate": ["notApplicable"] });
      expect(
        errorsOf(addRelationshipSchema.safeParse({ relation, newParty: { type: "LEGAL_ENTITY", legalName: "X" } })).relation,
      ).toEqual(["notForPartyType"]);
    }
  });
});

describe("adicionar relação", () => {
  it("aceita uma parte existente com os dados da união", () => {
    const result = addRelationshipSchema.safeParse({
      relation: "SPOUSE",
      partyId: PARTY,
      details: { startDate: "2010-05-01", unionType: "MARRIAGE", propertyRegime: "SEPARATION", country: "it" },
    });
    expect(errorsOf(result)).toEqual({});
    expect(result.success && result.data.details?.country).toBe("IT");
  });

  it("aceita pessoa nova com números fiscais e cidadanias, sem endereços", () => {
    const result = addRelationshipSchema.safeParse({
      relation: "PARENT",
      newParty: {
        type: "NATURAL_PERSON",
        givenNames: "Giulia",
        birthDate: "1950-02-03",
        citizenships: [{ country: "IT", acquisition: "BIRTH" }],
        taxIdentifiers: [{ type: "CODICE_FISCALE", value: "RSSMRA85T10A562S" }],
        confirmPossibleDuplicate: true,
      },
    });
    expect(errorsOf(result)).toEqual({});
  });

  it("exige exatamente um entre partyId e newParty", () => {
    expect(errorsOf(addRelationshipSchema.safeParse({ relation: "PARENT" }))).toEqual({
      partyId: ["partyIdOrNewParty"],
    });
    expect(
      errorsOf(
        addRelationshipSchema.safeParse({
          relation: "PARENT",
          partyId: PARTY,
          newParty: { type: "NATURAL_PERSON", givenNames: "Ana" },
        }),
      ),
    ).toEqual({ partyId: ["partyIdOrNewParty"] });
  });

  it("pede o vínculo e recusa um desconhecido", () => {
    expect(errorsOf(addRelationshipSchema.safeParse({ partyId: PARTY }))).toEqual({ relation: ["required"] });
    expect(errorsOf(addRelationshipSchema.safeParse({ relation: "COUSIN", partyId: PARTY }))).toEqual({
      relation: ["isIn"],
    });
  });

  it("recusa dados que o tipo não aceita (notApplicable)", () => {
    const parent = addRelationshipSchema.safeParse({
      relation: "CHILD",
      partyId: PARTY,
      details: { startDate: "2000-01-01", description: "x" },
    });
    expect(errorsOf(parent)).toEqual({
      "details.startDate": ["notApplicable"],
      "details.description": ["notApplicable"],
    });
    const guardian = addRelationshipSchema.safeParse({
      relation: "GUARDIAN",
      partyId: PARTY,
      details: { unionType: "MARRIAGE", propertyRegime: "OTHER", country: "BR", description: "x" },
    });
    expect(errorsOf(guardian)).toEqual({
      "details.unionType": ["notApplicable"],
      "details.propertyRegime": ["notApplicable"],
      "details.country": ["notApplicable"],
      "details.description": ["notApplicable"],
    });
    expect(
      errorsOf(addRelationshipSchema.safeParse({ relation: "REPRESENTED", partyId: PARTY, details: { description: "Procuração geral" } })),
    ).toEqual({});
  });

  it("confere datas, país e tamanho da descrição com as regras da API", () => {
    const result = addRelationshipSchema.safeParse({
      relation: "SPOUSE",
      partyId: PARTY,
      details: { startDate: "2999-01-01", endDate: "2999-06-01", unionType: "X", country: "ZZ" },
    });
    expect(errorsOf(result)).toEqual({
      "details.startDate": ["futureDate"],
      "details.unionType": ["isIn"],
      "details.country": ["isIso31661Alpha2"],
      "details.endDate": ["futureDate"],
    });
    expect(
      errorsOf(
        addRelationshipSchema.safeParse({
          relation: "REPRESENTATIVE",
          partyId: PARTY,
          details: { description: "a".repeat(301) },
        }),
      ),
    ).toEqual({ "details.description": ["maxLength"] });
  });

  it("fim antes do início; o fim futuro só vale fora da união", () => {
    const union = addRelationshipSchema.safeParse({
      relation: "SPOUSE",
      partyId: PARTY,
      details: { startDate: "2010-05-01", endDate: "2009-01-01" },
    });
    expect(errorsOf(union)).toEqual({ "details.endDate": ["endBeforeStart"] });
    // Tutela e representação podem ter fim marcado no futuro (validade).
    const future = addRelationshipSchema.safeParse({
      relation: "WARD",
      partyId: PARTY,
      details: { startDate: "2020-01-01", endDate: "2999-01-01" },
    });
    expect(errorsOf(future)).toEqual({});
  });

  it("pessoa jurídica nova só em representação", () => {
    const legal = { type: "LEGAL_ENTITY", legalName: "Acme Srl" };
    expect(errorsOf(addRelationshipSchema.safeParse({ relation: "SPOUSE", newParty: legal }))).toEqual({
      relation: ["notForPartyType"],
    });
    expect(errorsOf(addRelationshipSchema.safeParse({ relation: "REPRESENTATIVE", newParty: legal }))).toEqual({});
  });

  it("valida a pessoa nova como no cadastro de cliente", () => {
    const result = addRelationshipSchema.safeParse({
      relation: "CHILD",
      newParty: {
        type: "NATURAL_PERSON",
        email: "x",
        taxIdentifiers: [{ type: "CPF", value: "111" }],
      },
    });
    expect(errorsOf(result)).toEqual({
      "newParty.givenNames": ["required"],
      "newParty.email": ["isEmail"],
      "newParty.taxIdentifiers.0.value": ["isCpf"],
    });
  });
});

describe("alterar os dados da relação", () => {
  it("aceita só os campos do tipo e limpa os vazios", () => {
    expect(
      errorsOf(updateRelationshipSchema.safeParse({ type: "SPOUSE", endDate: "2020-01-01", propertyRegime: "OTHER" })),
    ).toEqual({});
    expect(errorsOf(updateRelationshipSchema.safeParse({ type: "SPOUSE" }))).toEqual({});
  });

  it("aplica as mesmas regras", () => {
    expect(
      errorsOf(updateRelationshipSchema.safeParse({ type: "REPRESENTATIVE", startDate: "2020-01-01", endDate: "2019-01-01", unionType: "MARRIAGE" })),
    ).toEqual({ "unionType": ["notApplicable"], endDate: ["endBeforeStart"] });
  });
});
