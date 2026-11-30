"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { PendingButton } from "@repo/ui/form";
import { attachmentSchema, MAX_ATTACHMENT_NAME_LENGTH } from "@repo/validation/attachments";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import type { Attachment, AttachmentFile } from "@/lib/clients-api";
import { updateAttachmentAction } from "../../actions";
import { formatBytes } from "../../_components/attachment-text";
import { FormErrorBanner, useActionFeedback } from "../../_components/feedback";
import { errorOf, TextField } from "../../_components/fields";
import type { AnyField, ClientsText, ErrorsText } from "../../_components/types";
import { KindField } from "./attachment-parts";

/** Editar o tipo e o nome de um documento (os arquivos não mudam aqui). */
export function EditAttachmentForm({
  clientId,
  attachment,
  locale,
  t,
  errors,
  onDone,
}: {
  clientId: string;
  attachment: Attachment;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const a = t.attachments;
  const [state, action, pending] = useActionState(updateAttachmentAction, null);
  const [kind, setKind] = useState<string | null>(attachment.kind);
  const [form, fields] = useForm({
    id: `attachment-${attachment.id}`,
    lastResult: state?.result,
    defaultValue: { kind: attachment.kind, name: attachment.name ?? undefined },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: attachmentSchema }),
    // Despacho à mão: o React 19 não limpa os campos depois de um erro.
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, { okMessage: a.flash.saved, onOk: onDone, errors });
  const other = kind === "OTHER";
  const kindField = fields.kind as unknown as AnyField;

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="attachmentId" value={attachment.id} />
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      <KindField
        id={kindField.id}
        name={kindField.name}
        fieldKey={kindField.key}
        defaultValue={attachment.kind}
        error={errorOf(kindField, t)}
        onChange={setKind}
        t={t}
      />
      <TextField
        field={fields.name as unknown as AnyField}
        label={a.fields.name}
        t={t}
        required={other}
        hint={other ? a.hints.nameOther : a.hints.name}
        placeholder={other ? a.placeholders.nameOther : a.placeholders.name}
        maxLength={MAX_ATTACHMENT_NAME_LENGTH}
      />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}

/**
 * Imagem aberta no painel (JPG/PNG), com "anterior/próxima" entre as imagens do mesmo
 * documento (ex.: as páginas digitalizadas de um histórico). O link vale ~1 min: é pedido
 * a cada imagem mostrada; depois de carregada, ela continua na tela.
 */
export function ImageViewer({
  images,
  index,
  url,
  loading,
  locale,
  t,
  onShow,
  onDownload,
}: {
  images: AttachmentFile[];
  index: number;
  url: string;
  loading: boolean;
  locale: string;
  t: ClientsText;
  onShow: (index: number) => void;
  onDownload: (file: AttachmentFile) => void;
}) {
  const a = t.attachments;
  const file = images[index];
  if (!file) return null;
  return (
    <figure className="space-y-3">
      <div className="grid min-h-64 place-items-center overflow-hidden rounded-lg border border-line-soft bg-[#f3f6f4]">
        {/* A imagem vem de um link assinado do armazenamento privado: o otimizador do Next
            (next/image) buscaria o link no servidor e guardaria cópia em cache. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={file.fileName}
          className={`max-h-[65dvh] max-w-full object-contain transition-opacity ${loading ? "opacity-50" : ""}`}
        />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 text-[13px]">
          <span className="block truncate font-medium text-ink">{file.fileName}</span>
          <span className="text-xs text-ink-faint">
            {formatBytes(locale, file.sizeBytes)}
            {images.length > 1 ? ` · ${format(a.dialogs.viewer, { n: index + 1, total: images.length })}` : null}
          </span>
        </span>
        <span className="flex items-center gap-1">
          {images.length > 1 ? (
            <>
              <button
                type="button"
                aria-label={a.actions.previous}
                disabled={loading || index === 0}
                onClick={() => onShow(index - 1)}
                className={buttonClass("outline", "icon")}
              >
                <ChevronLeft aria-hidden />
              </button>
              <button
                type="button"
                aria-label={a.actions.next}
                disabled={loading || index === images.length - 1}
                onClick={() => onShow(index + 1)}
                className={buttonClass("outline", "icon")}
              >
                <ChevronRight aria-hidden />
              </button>
            </>
          ) : null}
          <button type="button" onClick={() => onDownload(file)} className={buttonClass("outline", "sm")}>
            <Download aria-hidden />
            {a.actions.download}
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
