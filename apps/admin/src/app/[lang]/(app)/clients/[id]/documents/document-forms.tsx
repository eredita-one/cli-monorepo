"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { PendingButton } from "@repo/ui/form";
import { PARTY_DOCUMENT_CATALOG, type PartyDocumentType, partyDocumentSchema } from "@repo/validation/party-documents";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { type FormEvent, useState, useTransition } from "react";
import type { PartyDocument, PartyDocumentFile, PartySubject } from "@/lib/clients-api";
import { updateDocumentAction } from "../../actions";
import {
  type DocumentFormValues,
  documentInput,
  EMPTY_DOCUMENT_VALUES,
  formatBytes,
} from "../../_components/document-text";
import { apiErrorMessage, notifyActionResult } from "../../_components/feedback";
import type { ClientsText, ErrorsText } from "../../_components/types";
import {
  type DocumentFieldErrors,
  DocumentFields,
  fieldErrorsFromApi,
  fieldErrorsFromIssues,
} from "./document-parts";

/** Valores do formulário a partir do documento (datas e textos; nulo vira vazio). */
function valuesOf(document: PartyDocument): DocumentFormValues {
  return {
    ...EMPTY_DOCUMENT_VALUES,
    name: document.name ?? "",
    // Número mascarado nunca volta para a API: o campo fica travado (veja `restricted`).
    number: document.masked ? "" : (document.number ?? ""),
    issuingCountry: document.issuingCountry ?? "",
    issuingAuthority: document.issuingAuthority ?? "",
    issuingRegion: document.issuingRegion ?? "",
    issueDate: document.issueDate ?? "",
    expiryDate: document.expiryDate ?? "",
  };
}

/** Editar o tipo e os dados de emissão de um documento (os arquivos não mudam aqui). */
export function EditDocumentForm({
  subject,
  document,
  canSensitive,
  locale,
  t,
  errors,
  onDone,
}: {
  /** De quem é o documento: o cliente ou a pessoa vinculada. */
  subject: PartySubject;
  document: PartyDocument;
  /** Pode informar e alterar números sensíveis (`admin.clients.sensitive.view`). */
  canSensitive: boolean;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const a = t.partyDocuments;
  const [type, setType] = useState<string | null>(document.type);
  const [values, setValues] = useState(() => valuesOf(document));
  const [fieldErrors, setFieldErrors] = useState<DocumentFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Sem a permissão, o número sensível não é mostrado, informado nem trocado, e o tipo
  // de um documento que já tem número sensível não muda (revelaria o número).
  const sensitiveNow = !!type && PARTY_DOCUMENT_CATALOG[type as PartyDocumentType].sensitive;
  const lockedNumber = !canSensitive && sensitiveNow;
  const typeLocked =
    !canSensitive && document.number !== null && PARTY_DOCUMENT_CATALOG[document.type].sensitive;

  function change(patch: Partial<DocumentFormValues>) {
    setValues((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof DocumentFieldErrors];
      return next;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const input = documentInput(type, values);
    if (lockedNumber) delete input.number;
    const parsed = partyDocumentSchema.safeParse(input);
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues, t));
      setFormError(t.formError);
      return;
    }
    setFormError(null);
    startTransition(async () => {
      const result = await updateDocumentAction({
        lang: locale,
        ...subject,
        documentId: document.id,
        type: parsed.data.type,
        details: input,
        omit: lockedNumber ? ["number"] : [],
      });
      if (result.ok) {
        notifyActionResult({ ok: true }, { okMessage: a.flash.saved, onOk: onDone, errors });
        return;
      }
      const found = fieldErrorsFromApi(result.error, t);
      setFieldErrors(found);
      setFormError(
        Object.keys(found).length > 0 ? t.formError : apiErrorMessage(errors, result.error.code, result.error.details),
      );
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-busy={pending || undefined}>
      {formError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {formError}
        </p>
      ) : null}
      <DocumentFields
        idPrefix={`document-${document.id}`}
        values={values}
        errors={fieldErrors}
        onChange={change}
        type={type}
        onTypeChange={(value) => {
          setType(value);
          setFieldErrors({});
        }}
        typeLocked={typeLocked}
        maskedNumber={document.number}
        canSensitive={canSensitive}
        disabled={pending}
        locale={locale}
        t={t}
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
  images: PartyDocumentFile[];
  index: number;
  url: string;
  loading: boolean;
  locale: string;
  t: ClientsText;
  onShow: (index: number) => void;
  onDownload: (file: PartyDocumentFile) => void;
}) {
  const a = t.partyDocuments;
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
