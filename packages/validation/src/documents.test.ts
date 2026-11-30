import { describe, expect, it } from "vitest";
import { countryOptions, COUNTRY_CODES, isCountryCode } from "./countries";
import {
  availableDocumentTypes,
  DOCUMENT_CATALOG,
  formatCnpj,
  formatCpf,
  normalizeCnpj,
  normalizeCodiceFiscale,
  normalizeCpf,
  normalizePartitaIva,
  normalizePassportNumber,
  normalizePostalCode,
} from "./documents";

// Os MESMOS casos de api-backend/src/modules/persons/domain/documents.spec.ts: as duas
// pontas precisam concordar.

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

describe("passaporte", () => {
  it("aceita de 5 a 20 letras e números, em maiúsculas", () => {
    expect(normalizePassportNumber(" yb 123-456 ")).toBe("YB123456");
    expect(normalizePassportNumber("AB12")).toBeNull();
    expect(normalizePassportNumber("AB12#45")).toBeNull();
  });
});

describe("código postal", () => {
  it("CEP do Brasil: 8 dígitos, com hífen", () => {
    expect(normalizePostalCode("01310100", "BR")).toBe("01310-100");
    expect(normalizePostalCode("01310-100", "BR")).toBe("01310-100");
    expect(normalizePostalCode("1310-100", "BR")).toBeNull();
  });

  it("CAP da Itália: 5 dígitos", () => {
    expect(normalizePostalCode("10015", "IT")).toBe("10015");
    expect(normalizePostalCode("1001", "IT")).toBeNull();
    expect(normalizePostalCode("10015-000", "IT")).toBeNull();
  });

  it("outros países: letras, números, espaço e hífen", () => {
    expect(normalizePostalCode("sw1a 1aa", "GB")).toBe("SW1A 1AA");
    expect(normalizePostalCode("1000-001", "PT")).toBe("1000-001");
    expect(normalizePostalCode("#123", "PT")).toBeNull();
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

describe("catálogo", () => {
  it("oferece só os tipos do tipo de pessoa, sem repetir os únicos nem os sensíveis sem permissão", () => {
    expect(availableDocumentTypes("NATURAL_PERSON", [], true)).toEqual(["CPF", "CODICE_FISCALE", "PASSPORT"]);
    expect(availableDocumentTypes("NATURAL_PERSON", ["CPF"], true)).toEqual(["CODICE_FISCALE", "PASSPORT"]);
    expect(availableDocumentTypes("NATURAL_PERSON", ["PASSPORT"], true)).toEqual([
      "CPF",
      "CODICE_FISCALE",
      "PASSPORT",
    ]);
    expect(availableDocumentTypes("NATURAL_PERSON", [], false)).toEqual([]);
    expect(availableDocumentTypes("LEGAL_ENTITY", [], false)).toEqual(["CNPJ", "PARTITA_IVA"]);
    expect(availableDocumentTypes("LEGAL_ENTITY", ["CNPJ", "PARTITA_IVA"], true)).toEqual([]);
  });

  it("liga os equivalentes do Brasil e da Itália", () => {
    expect(DOCUMENT_CATALOG.CPF.equivalent).toBe("CODICE_FISCALE");
    expect(DOCUMENT_CATALOG.CODICE_FISCALE.equivalent).toBe("CPF");
    expect(DOCUMENT_CATALOG.CNPJ.equivalent).toBe("PARTITA_IVA");
    expect(DOCUMENT_CATALOG.PARTITA_IVA.equivalent).toBe("CNPJ");
  });
});

describe("países", () => {
  it("só códigos ISO 3166-1 oficiais (os que a API aceita)", () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(isCountryCode("BR")).toBe(true);
    // Regiões da libphonenumber-js que não são ISO: a API recusaria.
    for (const code of ["AC", "TA", "XK"]) expect(isCountryCode(code)).toBe(false);
  });

  it("Brasil, Itália e Portugal no topo, com o nome no idioma pedido", () => {
    const options = countryOptions("pt");
    expect(options.slice(0, 3).map(({ code }) => code)).toEqual(["BR", "IT", "PT"]);
    expect(options[1]!.name).toBe("Itália");
    expect(countryOptions("it")[1]!.name).toBe("Italia");
  });
});
