import { describe, expect, it } from "vitest";
import {
  acceptedDocumentFields,
  checkDocumentFile,
  contentTypeOf,
  MAX_FILE_BYTES,
  normalizePassportNumber,
  PARTY_DOCUMENT_CATALOG,
  PARTY_DOCUMENT_GROUPS,
  PARTY_DOCUMENT_TYPE_GROUPS,
  PARTY_DOCUMENT_TYPES,
  partyDocumentGroupOf,
  partyDocumentSchema,
} from "./party-documents";

const issues = (value: unknown) =>
  partyDocumentSchema
    .safeParse(value)
    .error?.issues.map(({ path, message }) => `${path.join(".")}:${message}`) ?? [];

describe("tipos de documento", () => {
  it("cada tipo está em exatamente um grupo, na ordem da lista", () => {
    const grouped = PARTY_DOCUMENT_GROUPS.flatMap((group) => [...PARTY_DOCUMENT_TYPE_GROUPS[group]]);
    expect(grouped).toEqual([...PARTY_DOCUMENT_TYPES]);
    expect(partyDocumentGroupOf("SCHOOL_RECORD")).toBe("education");
    expect(partyDocumentGroupOf("CODICE_FISCALE")).toBe("identity");
  });

  it("passaporte: 5 a 20 letras e números, em maiúsculas", () => {
    expect(normalizePassportNumber(" yb 123-456 ")).toBe("YB123456");
    expect(normalizePassportNumber("AB12")).toBeNull();
    expect(normalizePassportNumber("AB12#45")).toBeNull();
  });

  it("os campos aceitos seguem o catálogo", () => {
    expect(acceptedDocumentFields("PASSPORT")).toContain("expiryDate");
    expect(acceptedDocumentFields("PROOF_OF_RESIDENCE")).toEqual([
      "issuingCountry",
      "issuingAuthority",
      "issuingRegion",
      "issueDate",
    ]);
    expect(acceptedDocumentFields("BIRTH_CERTIFICATE")).toContain("number");
    expect(acceptedDocumentFields("BIRTH_CERTIFICATE")).not.toContain("expiryDate");
    expect(PARTY_DOCUMENT_CATALOG.ID_CARD.sensitive).toBe(true);
    expect(PARTY_DOCUMENT_CATALOG.CODICE_FISCALE.number).toBe("none");
  });
});

describe("arquivo escolhido", () => {
  it("aceita PDF, JPG e PNG pelo tipo ou, sem tipo, pela extensão", () => {
    expect(contentTypeOf({ name: "a.pdf", type: "application/pdf" })).toBe("application/pdf");
    expect(contentTypeOf({ name: "foto.JPEG", type: "" })).toBe("image/jpeg");
    expect(contentTypeOf({ name: "scan.png", type: "application/octet-stream" })).toBe("image/png");
    expect(contentTypeOf({ name: "foto.heic", type: "image/heic" })).toBeNull();
    expect(contentTypeOf({ name: "sem-extensao", type: "" })).toBeNull();
  });

  it("recusa formato, vazio e maior que 10 MB", () => {
    const pdf = { name: "a.pdf", type: "application/pdf" };
    expect(checkDocumentFile({ ...pdf, size: 1 })).toBeNull();
    expect(checkDocumentFile({ ...pdf, size: MAX_FILE_BYTES })).toBeNull();
    expect(checkDocumentFile({ ...pdf, size: MAX_FILE_BYTES + 1 })).toBe("tooLarge");
    expect(checkDocumentFile({ ...pdf, size: 0 })).toBe("empty");
    expect(checkDocumentFile({ name: "a.docx", type: "", size: 10 })).toBe("unsupportedType");
  });
});

describe("dados do documento", () => {
  it("só o tipo é obrigatório; nome só em Outro", () => {
    expect(issues({ type: "PROOF_OF_RESIDENCE" })).toEqual([]);
    expect(issues({ type: "OTHER", name: "  " })).toEqual(["name:required"]);
    expect(issues({ type: "OTHER", name: "Carta do consulado" })).toEqual([]);
    expect(issues({ name: "x".repeat(161) })).toEqual(["type:required", "name:maxLength"]);
  });

  it("passaporte: número válido e país emissor obrigatório com número", () => {
    expect(issues({ type: "PASSPORT", number: "yb 123456", issuingCountry: "br" })).toEqual([]);
    expect(issues({ type: "PASSPORT", number: "AB1", issuingCountry: "BR" })).toEqual(["number:isPassportNumber"]);
    expect(issues({ type: "PASSPORT", number: "YB123456" })).toEqual(["issuingCountry:required"]);
    expect(issues({ type: "PASSPORT" })).toEqual([]);
  });

  it("número só nos tipos que têm número; validade só nos que vencem", () => {
    expect(issues({ type: "CODICE_FISCALE", number: "RSSMRA85T10A562S" })).toEqual(["number:notApplicable"]);
    expect(issues({ type: "CODICE_FISCALE", expiryDate: "2030-01-01" })).toEqual([]);
    expect(issues({ type: "BIRTH_CERTIFICATE", number: "123", expiryDate: "2030-01-01" })).toEqual([
      "expiryDate:notApplicable",
    ]);
    expect(issues({ type: "PROOF_OF_RESIDENCE", expiryDate: "2030-01-01" })).toEqual(["expiryDate:notApplicable"]);
    expect(issues({ type: "ID_CARD", number: "MG-12.345" })).toEqual([]);
  });

  it("emissão no futuro ou antes de 1900; validade antes da emissão", () => {
    expect(issues({ type: "ID_CARD", issueDate: "2999-01-01" })).toEqual(["issueDate:futureDate"]);
    expect(issues({ type: "ID_CARD", issueDate: "1800-01-01" })).toEqual(["issueDate:tooOld"]);
    expect(issues({ type: "ID_CARD", issueDate: "2020-05-01", expiryDate: "2020-04-30" })).toEqual([
      "expiryDate:expiryBeforeIssue",
    ]);
    expect(issues({ type: "ID_CARD", issueDate: "2020-05-01", expiryDate: "2030-05-01" })).toEqual([]);
  });

  it("país emissor precisa ser ISO", () => {
    expect(issues({ type: "ID_CARD", issuingCountry: "ZZ" })).toEqual(["issuingCountry:isIso31661Alpha2"]);
  });
});
