"use client";

import { Field, SelectField, type SelectGroup } from "@repo/ui/form";
import {
  ATTACHMENT_GROUPS,
  ATTACHMENT_KIND_GROUPS,
  type AttachmentContentType,
  type AttachmentGroup,
} from "@repo/validation/attachments";
import {
  FileImage,
  FilePen,
  FileText,
  FolderOpen,
  GraduationCap,
  House,
  IdCard,
  Landmark,
  type LucideIcon,
  Receipt,
} from "lucide-react";
import type { ClientsText } from "../../_components/types";

// Peças da aba Documentos usadas na lista e nos formulários.

export type AttachmentsText = ClientsText["attachments"];

export const GROUP_ICONS: Record<AttachmentGroup, LucideIcon> = {
  identity: IdCard,
  residence: House,
  incomeAndBank: Landmark,
  propertyAndContracts: FilePen,
  tax: Receipt,
  education: GraduationCap,
  other: FolderOpen,
};

const isPdf = (contentType: string) => contentType === "application/pdf";

/** Ícone do arquivo (PDF ou imagem), com o nome do formato para leitores de tela. */
export function FileTypeIcon({
  contentType,
  a,
  className = "size-4",
}: {
  contentType: AttachmentContentType | string;
  a: AttachmentsText;
  className?: string;
}) {
  const Icon = isPdf(contentType) ? FileText : FileImage;
  return (
    <Icon
      role="img"
      aria-label={isPdf(contentType) ? a.fileTypes.pdf : a.fileTypes.image}
      className={`${className} shrink-0 text-ink-faint`}
    />
  );
}

export function kindGroups(a: AttachmentsText): SelectGroup[] {
  return ATTACHMENT_GROUPS.map((group) => ({
    label: a.groups[group],
    options: ATTACHMENT_KIND_GROUPS[group].map((kind) => ({ value: kind, label: a.kinds[kind] })),
  }));
}

/** Tipo do documento: lista agrupada (Identidade e cidadania, Residência…). */
export function KindField({
  id,
  name,
  fieldKey,
  defaultValue,
  error,
  disabled,
  onChange,
  t,
}: {
  id: string;
  name: string;
  /** Chave do Conform (recria o campo quando o formulário é reiniciado). */
  fieldKey?: string;
  defaultValue?: string;
  /** Mensagem embaixo do campo (id `${id}-error`, o mesmo do Conform). */
  error?: string;
  disabled?: boolean;
  onChange?: (value: string | null) => void;
  t: ClientsText;
}) {
  return (
    <Field id={id} label={t.attachments.fields.kind} error={error} required>
      <SelectField
        key={fieldKey}
        id={id}
        name={name}
        groups={kindGroups(t.attachments)}
        defaultValue={defaultValue}
        placeholder={t.values.selectPlaceholder}
        invalid={!!error}
        disabled={disabled}
        describedBy={error ? `${id}-error` : undefined}
        onValueChange={onChange}
      />
    </Field>
  );
}
