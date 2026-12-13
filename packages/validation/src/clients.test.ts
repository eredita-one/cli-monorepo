import { describe, expect, it } from "vitest";
import { CLIENT_SECTIONS, createClientSchema, formFieldName, linkClientSchema, taxIdentifierSchema } from "./clients";

/** Erros de campo de um resultado do Zod: `{ "taxIdentifiers.0.value": ["isCpf"] }`. */
function errorsOf(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  const errors: Record<string, string[]> = {};
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.map(String).join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

describe("criar cliente", () => {
  it("aceita pessoa física com números fiscais, endereço e cidadanias", () => {
    const result = createClientSchema.safeParse({
      type: "NATURAL_PERSON",
      givenNames: "Mariana",
      maritalStatus: "MARRIED",
      phone: "+5511912345678",
      birthDate: "1950-01-01",
      deathDate: "2020-03-04",
      deathCountry: "it",
      deathCity: "Torino",
      citizenships: [{ country: "br", acquisition: "BIRTH" }],
      taxIdentifiers: [
        { type: "CPF", value: "529.982.247-25" },
        { type: "CODICE_FISCALE", value: "RSSMRA85T10A562S" },
      ],
      addresses: [{ type: "RESIDENTIAL", country: "BR", postalCode: "01310-100" }],
    });
    expect(result.success).toBe(true);
  });

  it("usa os mesmos códigos de erro da API", () => {
    const result = createClientSchema.safeParse({
      type: "NATURAL_PERSON",
      email: "nao-e-email",
      phone: "+55 11",
      birthDate: "2999-01-01",
      taxIdentifiers: [
        { type: "CPF", value: "529.982.247-24" },
        { type: "CNPJ", value: "11.222.333/0001-81" },
        { type: "CPF", value: "529.982.247-25" },
        { type: "PASSPORT", value: "YB123456" },
      ],
      addresses: [
        { type: "RESIDENTIAL", country: "IT", postalCode: "1001" },
        { type: "MAILING", country: "PT" },
      ],
    });
    expect(errorsOf(result)).toEqual({
      givenNames: ["required"],
      email: ["isEmail"],
      phone: ["phone"],
      birthDate: ["futureDate"],
      "taxIdentifiers.0.value": ["isCpf"],
      "taxIdentifiers.1.type": ["notForPersonType"],
      "taxIdentifiers.2.type": ["alreadyPresent"],
      "taxIdentifiers.3.type": ["isIn"],
      "addresses.0.postalCode": ["postalCode"],
      "addresses.1.street": ["emptyAddress"],
    });
  });

  it("óbito: não antes do nascimento, não no futuro", () => {
    expect(
      errorsOf(
        createClientSchema.safeParse({
          type: "NATURAL_PERSON",
          givenNames: "Ana",
          birthDate: "1990-05-01",
          deathDate: "1990-04-30",
        }),
      ),
    ).toEqual({ deathDate: ["beforeBirth"] });
    expect(
      errorsOf(createClientSchema.safeParse({ type: "NATURAL_PERSON", givenNames: "Ana", deathDate: "2999-01-01" })),
    ).toEqual({ deathDate: ["futureDate"] });
  });

  it("pessoa jurídica: razão social obrigatória, CNPJ alfanumérico aceito, um só CNPJ", () => {
    expect(
      createClientSchema.safeParse({
        type: "LEGAL_ENTITY",
        legalName: "Nova Era Ltda.",
        taxIdentifiers: [
          { type: "CNPJ", value: "12.ABC.345/01DE-35" },
          { type: "PARTITA_IVA", value: "00743110157" },
        ],
      }).success,
    ).toBe(true);
    expect(
      errorsOf(
        createClientSchema.safeParse({
          type: "LEGAL_ENTITY",
          taxIdentifiers: [
            { type: "CNPJ", value: "12.ABC.345/01DE-35" },
            { type: "CNPJ", value: "11.222.333/0001-81" },
            { type: "CPF", value: "529.982.247-25" },
            { type: "PARTITA_IVA", value: "00743110158" },
          ],
        }),
      ),
    ).toEqual({
      legalName: ["required"],
      "taxIdentifiers.1.type": ["alreadyPresent"],
      "taxIdentifiers.2.type": ["notForPersonType"],
      "taxIdentifiers.3.value": ["isPartitaIva"],
    });
  });

  it("campos removidos da ficha não existem mais no schema", () => {
    const shape = (createClientSchema.options[0] as { shape: Record<string, unknown> }).shape;
    for (const field of ["fatherName", "motherName", "propertyRegime", "marriageCountry", "mobilePhone", "nationalities", "documents"]) {
      expect(shape).not.toHaveProperty(field);
    }
    for (const field of ["citizenships", "taxIdentifiers", "deathDate", "deathCountry", "deathCity"]) {
      expect(shape).toHaveProperty(field);
    }
  });
});

describe("número fiscal avulso", () => {
  it("valida o valor pelo tipo", () => {
    expect(taxIdentifierSchema.safeParse({ type: "CPF", value: "529.982.247-25" }).success).toBe(true);
    expect(errorsOf(taxIdentifierSchema.safeParse({ type: "CODICE_FISCALE", value: "XYZ" }))).toEqual({
      value: ["isCodiceFiscale"],
    });
    expect(errorsOf(taxIdentifierSchema.safeParse({ type: "CNPJ" }))).toEqual({ value: ["required"] });
  });
});

describe("seções da ficha", () => {
  it("nome social marcado exige o nome social; cidadania não se repete", () => {
    expect(
      errorsOf(
        CLIENT_SECTIONS.identityNatural.schema.safeParse({ givenNames: "Ana", useSocialName: true }),
      ),
    ).toEqual({ socialName: ["required"] });
    expect(
      errorsOf(
        CLIENT_SECTIONS.birth.schema.safeParse({
          citizenships: [
            { country: "IT", acquisition: "BIRTH" },
            { country: "IT", acquisition: "NATURALIZATION" },
          ],
        }),
      ),
    ).toEqual({ "citizenships.1.country": ["duplicate"] });
  });

  it("nascimento e óbito na mesma seção", () => {
    expect(CLIENT_SECTIONS.birth.fields).toContain("deathDate");
    expect(
      errorsOf(CLIENT_SECTIONS.birth.schema.safeParse({ birthDate: "2000-01-01", deathDate: "1999-01-01" })),
    ).toEqual({ deathDate: ["beforeBirth"] });
  });

  it("não há mais seção de pais nem regime de bens", () => {
    expect(Object.keys(CLIENT_SECTIONS)).not.toContain("parents");
    expect(CLIENT_SECTIONS.civil.fields).toEqual(["maritalStatus"]);
  });
});

describe("nomes de campo", () => {
  it("converte o caminho da API para o nome do formulário", () => {
    expect(formFieldName("taxIdentifiers.0.value")).toBe("taxIdentifiers[0].value");
    expect(formFieldName("citizenships.12.country")).toBe("citizenships[12].country");
    expect(formFieldName("givenNames")).toBe("givenNames");
  });
});

describe("dados comerciais", () => {
  const commercial = CLIENT_SECTIONS.commercial.schema;
  const base = { startDate: "2026-01-10" };

  it("aceita o mínimo e um preenchimento completo", () => {
    expect(commercial.safeParse(base).success).toBe(true);
    expect(
      commercial.safeParse({
        ...base,
        interests: ["ITALIAN_CITIZENSHIP", "REAL_ESTATE"],
        origin: "OTHER",
        originDetail: "Feira em Turim",
        notes: "Veio por indicação do contador.",
      }).success,
    ).toBe(true);
  });

  it("exige o início e recusa data futura ou anterior a 1900", () => {
    expect(errorsOf(commercial.safeParse({}))).toEqual({ startDate: ["required"] });
    expect(errorsOf(commercial.safeParse({ startDate: "2999-01-01" }))).toEqual({ startDate: ["futureDate"] });
    expect(errorsOf(commercial.safeParse({ startDate: "1850-01-01" }))).toEqual({ startDate: ["tooOld"] });
    expect(errorsOf(commercial.safeParse({ startDate: "2026-02-30" }))).toEqual({ startDate: ["invalidDate"] });
  });

  it("recusa interesse repetido ou desconhecido e origem desconhecida", () => {
    expect(errorsOf(commercial.safeParse({ ...base, interests: ["REAL_ESTATE", "REAL_ESTATE"] }))).toEqual({
      interests: ["duplicate"],
    });
    expect(errorsOf(commercial.safeParse({ ...base, interests: ["OTHER"] }))["interests.0"]).toEqual(["isIn"]);
    expect(errorsOf(commercial.safeParse({ ...base, origin: "RADIO" })).origin).toEqual(["isIn"]);
  });

  it("detalhe da origem: obrigatório com OTHER, recusado nas outras", () => {
    expect(errorsOf(commercial.safeParse({ ...base, origin: "OTHER" }))).toEqual({ originDetail: ["required"] });
    expect(errorsOf(commercial.safeParse({ ...base, origin: "WEBSITE", originDetail: "x" }))).toEqual({
      originDetail: ["notApplicable"],
    });
    expect(errorsOf(commercial.safeParse({ ...base, originDetail: "x" }))).toEqual({
      originDetail: ["notApplicable"],
    });
  });

  it("respeita os limites de texto (160 e 2000)", () => {
    expect(
      errorsOf(commercial.safeParse({ ...base, origin: "OTHER", originDetail: "a".repeat(161) })),
    ).toEqual({ originDetail: ["maxLength"] });
    expect(errorsOf(commercial.safeParse({ ...base, notes: "a".repeat(2001) }))).toEqual({ notes: ["maxLength"] });
  });

  it("o cadastro aceita o bloco comercial (tudo opcional) e aponta o caminho do erro", () => {
    const ok = createClientSchema.safeParse({
      type: "NATURAL_PERSON",
      givenNames: "Ana",
      commercial: { consultantId: "0190-abc", interests: ["IMMIGRATION"], origin: "EVENT" },
    });
    expect(ok.success).toBe(true);
    const bad = createClientSchema.safeParse({
      type: "LEGAL_ENTITY",
      legalName: "Acme",
      commercial: { startDate: "2999-01-01", origin: "OTHER" },
    });
    expect(errorsOf(bad)).toEqual({
      "commercial.startDate": ["futureDate"],
      "commercial.originDetail": ["required"],
    });
  });

  it("o vínculo pede a parte e aceita o bloco comercial", () => {
    expect(linkClientSchema.safeParse({ partyId: "abc" }).success).toBe(true);
    expect(errorsOf(linkClientSchema.safeParse({}))).toEqual({ partyId: ["required"] });
    expect(
      errorsOf(linkClientSchema.safeParse({ partyId: "abc", commercial: { origin: "OTHER" } })),
    ).toEqual({ "commercial.originDetail": ["required"] });
  });
});
