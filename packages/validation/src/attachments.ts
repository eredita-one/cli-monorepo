import { z } from "zod";

/*
 * Repositório de arquivos pessoais do cliente (aba Documentos): cada documento tem um tipo,
 * um nome (detalhe) e um ou mais arquivos. Espelha as regras da API
 * (`/admin/clients/:id/attachments`) para avisar antes do envio; a API confere de novo,
 * inclusive o tipo verdadeiro pelos primeiros bytes do arquivo.
 *
 * As mensagens são CÓDIGOS (`required`, `tooLarge`...), traduzidos na tela.
 */

export const ATTACHMENT_KINDS = [
  "PASSPORT",
  "CODICE_FISCALE",
  "ID_CARD",
  "ITALIAN_BIRTH_CERTIFICATE",
  "BRAZILIAN_BIRTH_CERTIFICATE",
  "MARRIAGE_CERTIFICATE",
  "PROOF_OF_RESIDENCE",
  "PROOF_OF_INCOME",
  "POWER_OF_ATTORNEY",
  "BANK_DOCUMENT",
  "DEED",
  "CONTRACT",
  "TAX_DOCUMENT",
  "SCHOOL_RECORD",
  "OTHER",
] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

/** Grupos da lista de tipos e do filtro da aba (a mesma ordem da API). */
export const ATTACHMENT_KIND_GROUPS = {
  identity: [
    "PASSPORT",
    "CODICE_FISCALE",
    "ID_CARD",
    "ITALIAN_BIRTH_CERTIFICATE",
    "BRAZILIAN_BIRTH_CERTIFICATE",
    "MARRIAGE_CERTIFICATE",
  ],
  residence: ["PROOF_OF_RESIDENCE"],
  incomeAndBank: ["PROOF_OF_INCOME", "POWER_OF_ATTORNEY", "BANK_DOCUMENT"],
  propertyAndContracts: ["DEED", "CONTRACT"],
  tax: ["TAX_DOCUMENT"],
  education: ["SCHOOL_RECORD"],
  other: ["OTHER"],
} as const satisfies Record<string, readonly AttachmentKind[]>;
export type AttachmentGroup = keyof typeof ATTACHMENT_KIND_GROUPS;
export const ATTACHMENT_GROUPS = Object.keys(ATTACHMENT_KIND_GROUPS) as AttachmentGroup[];

export function attachmentGroupOf(kind: AttachmentKind): AttachmentGroup {
  return ATTACHMENT_GROUPS.find((group) =>
    (ATTACHMENT_KIND_GROUPS[group] as readonly string[]).includes(kind),
  )!;
}

export function isAttachmentGroup(value: string): value is AttachmentGroup {
  return (ATTACHMENT_GROUPS as string[]).includes(value);
}

/** Só PDF, JPG e PNG (decisão do usuário). */
export const ATTACHMENT_CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type AttachmentContentType = (typeof ATTACHMENT_CONTENT_TYPES)[number];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Arquivos enviados de uma vez. */
export const MAX_FILES_PER_REQUEST = 10;
/** Arquivos num mesmo documento. */
export const MAX_FILES_PER_ATTACHMENT = 30;
export const MAX_ATTACHMENT_NAME_LENGTH = 160;

/** `accept` do campo de arquivo: extensões e tipos (o Windows às vezes não informa o tipo). */
export const ATTACHMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const BY_EXTENSION: Record<string, AttachmentContentType> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

const isContentType = (value: string): value is AttachmentContentType =>
  (ATTACHMENT_CONTENT_TYPES as readonly string[]).includes(value);

/**
 * Tipo de um arquivo escolhido: o informado pelo navegador, se aceito; senão o da extensão
 * (tipo vazio ou genérico, como `application/octet-stream`). `null`: formato não aceito.
 */
export function contentTypeOf(file: { name: string; type: string }): AttachmentContentType | null {
  const type = file.type.trim().toLowerCase();
  if (isContentType(type)) return type;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  return BY_EXTENSION[extension] ?? null;
}

export type FileProblem = "unsupportedType" | "tooLarge" | "empty";

/** Problema de um arquivo antes do envio (formato, vazio, maior que 10 MB) ou `null`. */
export function checkAttachmentFile(file: { name: string; type: string; size: number }): FileProblem | null {
  if (!contentTypeOf(file)) return "unsupportedType";
  if (file.size <= 0) return "empty";
  if (file.size > MAX_FILE_BYTES) return "tooLarge";
  return null;
}

/** Tipo e nome de um documento: "Outro" exige o nome. */
export const attachmentSchema = z
  .object({
    kind: z.enum(ATTACHMENT_KINDS, { error: "required" }),
    name: z.string().trim().max(MAX_ATTACHMENT_NAME_LENGTH, "maxLength").optional(),
  })
  .superRefine(
    (value, ctx) => {
      if (value.kind === "OTHER" && !value.name?.trim()) {
        ctx.addIssue({ code: "custom", path: ["name"], message: "required" });
      }
    },
    // No Zod 4, a regra não rodaria com o tipo ainda vazio; assim os erros vêm juntos.
    { when: () => true },
  );
