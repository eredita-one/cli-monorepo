"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { Field, PendingButton } from "@repo/ui/form";
import { toast } from "@repo/ui/toaster";
import {
  checkDocumentFile,
  contentTypeOf,
  DOCUMENT_FILE_ACCEPT,
  MAX_FILES_PER_DOCUMENT,
  MAX_FILES_PER_REQUEST,
  PARTY_DOCUMENT_CATALOG,
  type PartyDocumentType,
  partyDocumentSchema,
} from "@repo/validation/party-documents";
import { AlertCircle, Upload, X } from "lucide-react";
import { type DragEvent, type FormEvent, useEffect, useRef, useState } from "react";
import type { PartyDocument, PartySubject } from "@/lib/clients-api";
import { requestDocumentUploadsAction, saveDocumentUploadAction } from "../../actions";
import {
  type DocumentFormValues,
  documentInput,
  EMPTY_DOCUMENT_VALUES,
  fileCountText,
  formatBytes,
} from "../../_components/document-text";
import { apiErrorMessage } from "../../_components/feedback";
import type { ClientsText, ErrorsText } from "../../_components/types";
import {
  type DocumentFieldErrors,
  DocumentFields,
  fieldErrorsFromApi,
  fieldErrorsFromIssues,
  FileTypeIcon,
} from "./document-parts";

/** Arquivo escolhido para enviar. */
type Picked = {
  id: number;
  file: File;
  /** Problema que impede o envio (formato, tamanho, conteúdo recusado): tire da lista. */
  problem: string | null;
  /** Falha do envio (rede, envio que não chegou): some ao tentar de novo. */
  failed: string | null;
  /** De 0 a 1. */
  progress: number;
};

type Phase = "idle" | "uploading" | "saving";
type FieldErrors = DocumentFieldErrors & { files?: string };
type ApiFailure = { code: string; details?: unknown };

/** Envios ao armazenamento ao mesmo tempo. */
const PARALLEL_UPLOADS = 3;

/**
 * Envio de um documento novo (tipo, dados de emissão e arquivos) ou de mais arquivos num
 * documento (`document`). O arquivo não passa pelo servidor do painel: a Server Action pede as
 * URLs assinadas, o navegador envia cada arquivo direto ao armazenamento (com o progresso)
 * e outra Server Action registra. Fechar o modal no meio cancela os envios.
 */
export function UploadForm({
  subject,
  document,
  canSensitive,
  locale,
  t,
  errors,
  onDone,
}: {
  /** De quem são os documentos: o cliente ou a pessoa vinculada. */
  subject: PartySubject;
  /** Documento que recebe os arquivos; sem ele, é um documento novo. */
  document?: PartyDocument;
  /** Pode informar números sensíveis (`admin.clients.sensitive.view`). */
  canSensitive: boolean;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const a = t.partyDocuments;
  const [type, setType] = useState<string | null>(null);
  const [values, setValues] = useState<DocumentFormValues>(EMPTY_DOCUMENT_VALUES);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const nextId = useRef(0);
  const requests = useRef(new Set<XMLHttpRequest>());

  // Modal fechado no meio do envio: cancela o que ainda está subindo.
  useEffect(() => {
    const pending = requests.current;
    return () => {
      for (const request of pending) request.abort();
    };
  }, []);

  const busy = phase !== "idle";
  const existing = document?.files.length ?? 0;
  const limit = Math.min(MAX_FILES_PER_REQUEST, MAX_FILES_PER_DOCUMENT - existing);
  // Sem a permissão, o número sensível não é informado (a API responderia 403).
  const lockedNumber = !canSensitive && !!type && PARTY_DOCUMENT_CATALOG[type as PartyDocumentType].sensitive;
  const done = picked.filter((item) => item.progress >= 1).length;

  /** Tira os erros destes campos (a pessoa mexeu neles). */
  const clearErrors = (...keys: (keyof FieldErrors)[]) =>
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });

  const problemText = (code: string) => (a.problems as Record<string, string>)[code] ?? t.validation.invalid;

  function countError(count: number): string | undefined {
    if (count === 0) return a.problems.noFiles;
    if (count <= limit) return undefined;
    return limit < MAX_FILES_PER_REQUEST
      ? format(a.problems.documentFull, { count: existing, max: MAX_FILES_PER_DOCUMENT, extra: count - limit })
      : format(a.problems.tooMany, { max: MAX_FILES_PER_REQUEST, extra: count - limit });
  }

  function addFiles(list: FileList | null) {
    if (!list?.length || busy) return;
    const added = Array.from(list, (file) => {
      const problem = checkDocumentFile(file);
      return { id: nextId.current++, file, problem: problem ? problemText(problem) : null, failed: null, progress: 0 };
    });
    setPicked((current) => [...current, ...added]);
    clearErrors("files");
    setFormError(null);
  }

  function removePicked(id: number) {
    setPicked((current) => current.filter((item) => item.id !== id));
    clearErrors("files");
  }

  const update = (id: number, changes: Partial<Picked>) =>
    setPicked((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  /** Dados de emissão que o tipo aceita (e que a pessoa pode informar). */
  function details() {
    const input = documentInput(type, values);
    if (lockedNumber) delete input.number;
    return input;
  }

  /** Confere tipo, dados e arquivos antes de pedir as URLs. */
  function validate(): boolean {
    const found: FieldErrors = {};
    if (!document) {
      const parsed = partyDocumentSchema.safeParse(details());
      if (!parsed.success) Object.assign(found, fieldErrorsFromIssues(parsed.error.issues, t));
    }
    const files = countError(picked.length) ?? (picked.some((item) => item.problem) ? a.problems.fixFiles : undefined);
    if (files) found.files = files;
    setFieldErrors(found);
    return Object.keys(found).length === 0;
  }

  /** PUT do arquivo na URL assinada, com o progresso. */
  function put(url: string, item: Picked): Promise<boolean> {
    return new Promise((resolve) => {
      const request = new XMLHttpRequest();
      requests.current.add(request);
      const finish = (ok: boolean) => {
        requests.current.delete(request);
        update(item.id, ok ? { progress: 1 } : { failed: a.problems.uploadFailed, progress: 0 });
        resolve(ok);
      };
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) update(item.id, { progress: Math.min(0.99, event.loaded / event.total) });
      };
      request.onload = () => finish(request.status >= 200 && request.status < 300);
      request.onerror = () => finish(false);
      request.onabort = () => finish(false);
      request.open("PUT", url);
      // Só o corpo: a fatia do arquivo não tem `type`, então o navegador não manda
      // Content-Type (ele não faz parte da assinatura da URL).
      request.send(item.file.slice(0, item.file.size));
    });
  }

  /** Envia todos, alguns ao mesmo tempo; `true` se todos chegaram. */
  async function uploadAll(files: Picked[], urls: string[]): Promise<boolean> {
    let ok = true;
    let next = 0;
    const worker = async () => {
      while (next < files.length) {
        const index = next++;
        if (!(await put(urls[index]!, files[index]!))) ok = false;
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL_UPLOADS, files.length) }, worker));
    return ok;
  }

  /** Erro da API no envio: no arquivo, no campo ou no topo do formulário. */
  function fail(error: ApiFailure, files: Picked[]) {
    setPhase("idle");
    setPicked((current) => current.map((item) => ({ ...item, progress: 0 })));
    if (error.code === "PARTY_DOCUMENT_FILE_INVALID") {
      const { fileName = "", reason = "" } = (error.details ?? {}) as { fileName?: string; reason?: string };
      // `unsupportedType` aqui é o conteúdo (conferido nos primeiros bytes), não a extensão.
      const message = problemText(reason === "unsupportedType" ? "unsupportedContent" : reason);
      const retry = reason === "missing";
      for (const item of files.filter(({ file }) => file.name === fileName)) {
        update(item.id, retry ? { failed: message } : { problem: message });
      }
      setFormError(`${fileName}: ${message}`);
      return;
    }
    if (error.code === "VALIDATION_FAILED" && Array.isArray(error.details)) {
      const found: FieldErrors = {};
      for (const { field = "", constraints = [] } of error.details as { field?: string; constraints?: string[] }[]) {
        const code = constraints[0] ?? "invalid";
        const file = /^files\.(\d+)\./.exec(field);
        if (file) {
          const item = files[Number(file[1])];
          if (item) update(item.id, { problem: problemText(code) });
          found.files = a.problems.fixFiles;
        } else if (field === "files") {
          found.files = code === "tooMany" ? countError(picked.length) : t.validation.invalid;
        }
      }
      setFieldErrors({ ...fieldErrorsFromApi(error, t), ...found });
      setFormError(t.formError);
      return;
    }
    setFormError(apiErrorMessage(errors, error.code, error.details));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !validate()) return;
    const files = picked.map((item) => ({ ...item, failed: null, progress: 0 }));
    setPicked(files);
    setFormError(null);
    setPhase("uploading");

    const tickets = await requestDocumentUploadsAction({
      lang: locale,
      ...subject,
      files: files.map(({ file }) => ({
        fileName: file.name,
        contentType: contentTypeOf(file) ?? file.type,
        sizeBytes: file.size,
      })),
    });
    if (!tickets.ok) return fail(tickets.error, files);

    if (!(await uploadAll(files, tickets.data.map(({ uploadUrl }) => uploadUrl)))) {
      setPhase("idle");
      setFormError(a.problems.uploadFailed);
      return;
    }

    setPhase("saving");
    const uploaded = files.map(({ file }, index) => ({ uploadKey: tickets.data[index]!.uploadKey, fileName: file.name }));
    const saved = await saveDocumentUploadAction(
      document
        ? { lang: locale, ...subject, documentId: document.id, files: uploaded }
        : { lang: locale, ...subject, type: type as PartyDocumentType, details: details(), files: uploaded },
    );
    if (!saved.ok) return fail(saved.error, files);
    toast.success(document ? a.flash.filesAdded : a.flash.added);
    onDone();
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

    return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-busy={busy || undefined}>
      {formError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {formError}
        </p>
      ) : null}

      {document ? (
        <p className="text-xs text-ink-muted">
          {fileCountText(a, locale, existing)} · {a.hints.addFiles}
        </p>
      ) : (
        <DocumentFields
          idPrefix="document"
          values={values}
          errors={fieldErrors}
          onChange={(patch) => {
            setValues((current) => ({ ...current, ...patch }));
            setFieldErrors((current) => {
              const next = { ...current };
              for (const key of Object.keys(patch)) delete next[key as keyof FieldErrors];
              return next;
            });
          }}
          type={type}
          onTypeChange={(value) => {
            setType(value);
            clearErrors("type", "name", "number", "issuingCountry", "expiryDate");
          }}
          canSensitive={canSensitive}
          disabled={busy}
          locale={locale}
          t={t}
        />
      )}

      <Field id="document-files" label={a.fields.files} required error={fieldErrors.files} hint={a.hints.files}>
        <label
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center transition-colors focus-within:ring-3 focus-within:ring-brand-600/10 ${
            dragging
              ? "border-brand-600 bg-brand-50"
              : fieldErrors.files
                ? "border-red-300 bg-white"
                : "border-line bg-[#fafcfb] hover:border-brand-300"
          } ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload aria-hidden className="size-5 text-brand-700" />
          <span className="text-sm font-medium text-ink-soft">{a.dropTitle}</span>
          <span className="text-xs text-ink-muted">{a.dropAction}</span>
          <input
            id="document-files"
            type="file"
            multiple
            accept={DOCUMENT_FILE_ACCEPT}
            disabled={busy}
            aria-invalid={!!fieldErrors.files || undefined}
            aria-describedby={fieldErrors.files ? "document-files-error" : "document-files-hint"}
            onChange={(event) => {
              addFiles(event.currentTarget.files);
              // Escolher o mesmo arquivo de novo (depois de tirá-lo) dispara o `change`.
              event.currentTarget.value = "";
            }}
            className="sr-only"
          />
        </label>
      </Field>

      {picked.length > 0 ? (
        <ul className="space-y-1.5">
          {picked.map((item) => {
            const message = item.problem ?? item.failed;
            const percent = Math.round(item.progress * 100);
            return (
              <li
                key={item.id}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                  item.problem ? "border-red-200 bg-red-50/40" : "border-line-soft"
                }`}
              >
                <FileTypeIcon contentType={contentTypeOf(item.file) ?? item.file.type} a={a} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="truncate text-ink">{item.file.name}</span>
                    <span className="shrink-0 text-xs text-ink-faint">{formatBytes(locale, item.file.size)}</span>
                  </p>
                  {message ? <p className="text-xs text-red-700">{message}</p> : null}
                  {busy && !message ? (
                    <div
                      role="progressbar"
                      aria-label={item.file.name}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={percent}
                      className="h-1.5 overflow-hidden rounded-full bg-line-soft"
                    >
                      <div
                        className="h-full rounded-full bg-brand-600 transition-[width] duration-200"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label={`${a.actions.removeFromList}: ${item.file.name}`}
                  disabled={busy}
                  onClick={() => removePicked(item.id)}
                  className={buttonClass("ghost", "icon")}
                >
                  <X aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {phase === "uploading" ? (
        <p aria-live="polite" className="text-xs text-ink-muted">
          {format(a.progress, { done, total: picked.length })}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={busy} icon={<Upload aria-hidden />}>
          {phase === "uploading" ? a.actions.sending : phase === "saving" ? a.actions.saving : a.actions.send}
        </PendingButton>
      </div>
    </form>
  );
}
