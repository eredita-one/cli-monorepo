import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_GROUPS,
  ATTACHMENT_KIND_GROUPS,
  ATTACHMENT_KINDS,
  attachmentGroupOf,
  attachmentSchema,
  checkAttachmentFile,
  contentTypeOf,
  MAX_FILE_BYTES,
} from "./attachments";

describe("tipos de documento", () => {
  it("cada tipo está em exatamente um grupo, na ordem da lista", () => {
    const grouped = ATTACHMENT_GROUPS.flatMap((group) => [...ATTACHMENT_KIND_GROUPS[group]]);
    expect(grouped).toEqual([...ATTACHMENT_KINDS]);
    expect(attachmentGroupOf("SCHOOL_RECORD")).toBe("education");
    expect(attachmentGroupOf("CODICE_FISCALE")).toBe("identity");
  });
});

describe("arquivo escolhido", () => {
  it("aceita PDF, JPG e PNG pelo tipo ou, sem tipo, pela extensão", () => {
    expect(contentTypeOf({ name: "a.pdf", type: "application/pdf" })).toBe("application/pdf");
    expect(contentTypeOf({ name: "foto.JPEG", type: "" })).toBe("image/jpeg");
    expect(contentTypeOf({ name: "scan.png", type: "application/octet-stream" })).toBe("image/png");
    expect(contentTypeOf({ name: "foto.heic", type: "image/heic" })).toBeNull();
    expect(contentTypeOf({ name: "planilha.xlsx", type: "" })).toBeNull();
    expect(contentTypeOf({ name: "sem-extensao", type: "" })).toBeNull();
  });

  it("recusa formato, vazio e maior que 10 MB", () => {
    const pdf = { name: "a.pdf", type: "application/pdf" };
    expect(checkAttachmentFile({ ...pdf, size: 1 })).toBeNull();
    expect(checkAttachmentFile({ ...pdf, size: MAX_FILE_BYTES })).toBeNull();
    expect(checkAttachmentFile({ ...pdf, size: MAX_FILE_BYTES + 1 })).toBe("tooLarge");
    expect(checkAttachmentFile({ ...pdf, size: 0 })).toBe("empty");
    expect(checkAttachmentFile({ name: "a.docx", type: "", size: 10 })).toBe("unsupportedType");
  });
});

describe("tipo e nome do documento", () => {
  const issues = (value: unknown) =>
    attachmentSchema.safeParse(value).error?.issues.map(({ path, message }) => `${path.join(".")}:${message}`) ?? [];

  it("nome é opcional, menos em Outro", () => {
    expect(issues({ kind: "PASSPORT" })).toEqual([]);
    expect(issues({ kind: "OTHER", name: "  " })).toEqual(["name:required"]);
    expect(issues({ kind: "OTHER", name: "Carta do consulado" })).toEqual([]);
  });

  it("tipo obrigatório e nome até 160 caracteres, avisados juntos", () => {
    expect(issues({ name: "x".repeat(161) })).toEqual(["kind:required", "name:maxLength"]);
  });
});
