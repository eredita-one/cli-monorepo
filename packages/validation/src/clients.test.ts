import { describe, expect, it } from "vitest";
import { CLIENT_SECTIONS, createClientSchema, formFieldName } from "./clients";

/** Erros de campo de um resultado do Zod: `{ "documents.0.number": ["isCpf"] }`. */
function errorsOf(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  const errors: Record<string, string[]> = {};
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.map(String).join(".");
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

describe("criar cliente", () => {
  it("aceita pessoa física com documentos, endereço e nacionalidades", () => {
    const result = createClientSchema.safeParse({
      type: "NATURAL_PERSON",
      givenNames: "Mariana",
      maritalStatus: "MARRIED",
      propertyRegime: "PARTIAL_COMMUNITY",
      mobilePhone: "+5511912345678",
      nationalities: [{ country: "br", acquisition: "BIRTH" }],
      documents: [
        { type: "CPF", number: "529.982.247-25" },
        { type: "PASSPORT", number: "YB123456", issuingCountry: "IT" },
      ],
      addresses: [{ type: "RESIDENTIAL", country: "BR", postalCode: "01310-100" }],
    });
    expect(result.success).toBe(true);
  });

  it("usa os mesmos códigos de erro da API", () => {
    const result = createClientSchema.safeParse({
      type: "NATURAL_PERSON",
      maritalStatus: "SINGLE",
      propertyRegime: "SEPARATION",
      email: "nao-e-email",
      mobilePhone: "+55 11",
      birthDate: "2999-01-01",
      documents: [
        { type: "CPF", number: "529.982.247-24" },
        { type: "CNPJ", number: "11.222.333/0001-81" },
        { type: "PASSPORT", number: "YB123456" },
      ],
      addresses: [
        { type: "RESIDENTIAL", country: "IT", postalCode: "1001" },
        { type: "MAILING", country: "PT" },
      ],
    });
    expect(errorsOf(result)).toEqual({
      givenNames: ["required"],
      email: ["isEmail"],
      mobilePhone: ["phone"],
      birthDate: ["futureDate"],
      propertyRegime: ["requiresUnion"],
      "documents.0.number": ["isCpf"],
      "documents.1.type": ["notForPersonType"],
      "documents.2.issuingCountry": ["required"],
      "addresses.0.postalCode": ["postalCode"],
      "addresses.1.street": ["emptyAddress"],
    });
  });

  it("pessoa jurídica: razão social obrigatória, CNPJ alfanumérico aceito, um só CNPJ", () => {
    expect(
      createClientSchema.safeParse({
        type: "LEGAL_ENTITY",
        legalName: "Nova Era Ltda.",
        documents: [{ type: "CNPJ", number: "12.ABC.345/01DE-35" }],
      }).success,
    ).toBe(true);
    expect(
      errorsOf(
        createClientSchema.safeParse({
          type: "LEGAL_ENTITY",
          documents: [
            { type: "CNPJ", number: "12.ABC.345/01DE-35" },
            { type: "CNPJ", number: "11.222.333/0001-81" },
          ],
        }),
      ),
    ).toEqual({ legalName: ["required"], "documents.1.type": ["alreadyPresent"] });
  });
});

describe("seções da ficha", () => {
  it("nome social marcado exige o nome social; nacionalidade não se repete", () => {
    expect(
      errorsOf(
        CLIENT_SECTIONS.identityNatural.schema.safeParse({ givenNames: "Ana", useSocialName: true }),
      ),
    ).toEqual({ socialName: ["required"] });
    expect(
      errorsOf(
        CLIENT_SECTIONS.birth.schema.safeParse({
          nationalities: [
            { country: "IT", acquisition: "BIRTH" },
            { country: "IT", acquisition: "NATURALIZATION" },
          ],
        }),
      ),
    ).toEqual({ "nationalities.1.country": ["duplicate"] });
  });
});

describe("nomes de campo", () => {
  it("converte o caminho da API para o nome do formulário", () => {
    expect(formFieldName("documents.0.number")).toBe("documents[0].number");
    expect(formFieldName("nationalities.12.country")).toBe("nationalities[12].country");
    expect(formFieldName("givenNames")).toBe("givenNames");
  });
});
