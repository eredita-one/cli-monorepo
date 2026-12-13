import { describe, expect, it } from "vitest";
import {
  availableTaxIdentifierTypes,
  formatCnpj,
  formatCpf,
  mainTaxIdentifier,
  normalizeCnpj,
  normalizeCodiceFiscale,
  normalizeCpf,
  normalizePartitaIva,
  TAX_IDENTIFIER_TYPES,
} from "./tax-identifiers";

// Os MESMOS casos de api-backend/src/modules/people/domain/value-objects/tax-numbers.spec.ts:
// as duas pontas precisam concordar.

describe("CPF", () => {
  it("aceita com e sem máscara e devolve só os dígitos", () => {
    expect(normalizeCpf("529.982.247-25")).toBe("52998224725");
    expect(normalizeCpf("52998224725")).toBe("52998224725");
    expect(normalizeCpf(" 529 982 247 25 ")).toBe("52998224725");
  });

  it("recusa dígito verificador errado, tamanho errado e dígitos repetidos", () => {
    expect(normalizeCpf("529.982.247-24")).toBeNull();
    expect(normalizeCpf("5299822472")).toBeNull();
    expect(normalizeCpf("111.111.111-11")).toBeNull();
    expect(normalizeCpf("529.982.247-2A")).toBeNull();
  });

  it("formata", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
  });
});

describe("CNPJ", () => {
  it("valida o CNPJ numérico", () => {
    expect(normalizeCnpj("11.222.333/0001-81")).toBe("11222333000181");
    expect(normalizeCnpj("11.222.333/0001-82")).toBeNull();
    expect(normalizeCnpj("00.000.000/0000-00")).toBeNull();
  });

  it("valida o CNPJ alfanumérico (exemplo oficial da Receita Federal)", () => {
    expect(normalizeCnpj("12.ABC.345/01DE-35")).toBe("12ABC34501DE35");
    expect(normalizeCnpj("12.abc.345/01de-35")).toBe("12ABC34501DE35");
    expect(normalizeCnpj("12.ABC.345/01DE-36")).toBeNull();
    expect(normalizeCnpj("12.ABC.345/01DE-3A")).toBeNull();
  });

  it("formata", () => {
    expect(formatCnpj("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
  });
});

describe("codice fiscale (Itália, equivalente ao CPF)", () => {
  it("valida o caractere de controle; aceita minúsculas, espaços e a omocodia", () => {
    expect(normalizeCodiceFiscale("RSSMRA85T10A562S")).toBe("RSSMRA85T10A562S");
    expect(normalizeCodiceFiscale(" rssmra 85t10 a562s ")).toBe("RSSMRA85T10A562S");
    expect(normalizeCodiceFiscale("CSTMRN84C58Z602L")).toBe("CSTMRN84C58Z602L");
    expect(normalizeCodiceFiscale("RSSMRA85T10A56NH")).toBe("RSSMRA85T10A56NH");
  });

  it("recusa controle errado, formato errado e dia impossível", () => {
    expect(normalizeCodiceFiscale("RSSMRA85T10A562T")).toBeNull();
    expect(normalizeCodiceFiscale("RSSMRA85T10A562")).toBeNull();
    expect(normalizeCodiceFiscale("RSSMRA85Z10A562S")).toBeNull();
    expect(normalizeCodiceFiscale("RSSMRA85T35A562S")).toBeNull();
  });
});

describe("partita IVA (Itália, equivalente ao CNPJ)", () => {
  it("valida o dígito de controle; aceita o prefixo IT", () => {
    expect(normalizePartitaIva("00743110157")).toBe("00743110157");
    expect(normalizePartitaIva("IT 12345670017")).toBe("12345670017");
  });

  it("recusa dígito errado, tamanho errado e só zeros", () => {
    expect(normalizePartitaIva("00743110158")).toBeNull();
    expect(normalizePartitaIva("0074311015")).toBeNull();
    expect(normalizePartitaIva("00000000000")).toBeNull();
  });
});

describe("catálogo de números fiscais", () => {
  it("passaporte não é número fiscal", () => {
    expect(TAX_IDENTIFIER_TYPES).toEqual(["CPF", "CNPJ", "CODICE_FISCALE", "PARTITA_IVA"]);
    expect(TAX_IDENTIFIER_TYPES as readonly string[]).not.toContain("PASSPORT");
  });

  it("oferece só os tipos do tipo de pessoa, sem repetir nenhum e sem os sensíveis sem permissão", () => {
    expect(availableTaxIdentifierTypes("NATURAL_PERSON", [], true)).toEqual(["CPF", "CODICE_FISCALE"]);
    expect(availableTaxIdentifierTypes("NATURAL_PERSON", ["CPF"], true)).toEqual(["CODICE_FISCALE"]);
    expect(availableTaxIdentifierTypes("NATURAL_PERSON", [], false)).toEqual([]);
    expect(availableTaxIdentifierTypes("LEGAL_ENTITY", [], false)).toEqual(["CNPJ", "PARTITA_IVA"]);
    expect(availableTaxIdentifierTypes("LEGAL_ENTITY", ["CNPJ", "PARTITA_IVA"], true)).toEqual([]);
  });

  it("o número principal é o primeiro na ordem do catálogo", () => {
    expect(mainTaxIdentifier([{ type: "CODICE_FISCALE" }, { type: "CPF" }])?.type).toBe("CPF");
    expect(mainTaxIdentifier([])).toBeNull();
  });
});
