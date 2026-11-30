"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { Field, fieldClass, PendingButton } from "@repo/ui/form";
import { toast } from "@repo/ui/toaster";
import {
  ATTACHMENT_ACCEPT,
  type AttachmentKind,
  attachmentSchema,
  checkAttachmentFile,
  contentTypeOf,
  MAX_ATTACHMENT_NAME_LENGTH,
  MAX_FILES_PER_ATTACHMENT,
  MAX_FILES_PER_REQUEST,
} from "@repo/validation/attachments";
import { AlertCircle, Upload, X } from "lucide-react";
import { type DragEvent, type FormEvent, useEffect, useRef, useState } from "react";
import type { Attachment } from "@/lib/clients-api";
import { requestAttachmentUploadsAction, saveAttachmentUploadAction } from "../../actions";
import { fileCountText, formatBytes } from "../../_components/attachment-text";
import { apiErrorMessage } from "../../_components/feedback";
import type { ClientsText, ErrorsText } from "../../_components/types";
import { FileTypeIcon, KindField } from "./attachment-parts";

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
type FieldErrors = { kind?: string; name?: string; files?: string };
type ApiFailure = { code: string; details?: unknown };

/** Envios ao armazenamento ao mesmo tempo. */
const PARALLEL_UPLOADS = 3;

/**
 * Envio de um documento novo (tipo, nome e arquivos) ou de mais arquivos num documento
 * (`attachment`). O arquivo não passa pelo servidor do painel: a Server Action pede as
 * URLs assinadas, o navegador envia cada arquivo direto ao armazenamento (com o progresso)
 * e outra Server Action registra. Fechar o modal no meio cancela os envios.
 */
export function UploadForm({
  clientId,
  attachment,
  locale,
  t,
  errors,
  onDone,
}: {
  clientId: string;
  /** Documento que recebe os arquivos; sem ele, é um documento novo. */
  attachment?: Attachment;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const a = t.attachments;
  const [kind, setKind] = useState<string | null>(null);
  const [name, setName] = useState("");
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
  const existing = attachment?.files.length ?? 0;
  const limit = Math.min(MAX_FILES_PER_REQUEST, MAX_FILES_PER_ATTACHMENT - existing);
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
      ? format(a.problems.attachmentFull, { count: existing, max: MAX_FILES_PER_ATTACHMENT, extra: count - limit })
      : format(a.problems.tooMany, { max: MAX_FILES_PER_REQUEST, extra: count - limit });
  }

  function addFiles(list: FileList | null) {
    if (!list?.length || busy) return;
    const added = Array.from(list, (file) => {
      const problem = checkAttachmentFile(file);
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

  /** Confere tipo, nome e arquivos antes de pedir as URLs. */
  function validate(): boolean {
    const found: FieldErrors = {};
    if (!attachment) {
      const parsed = attachmentSchema.safeParse({ kind: kind ?? undefined, name: name || undefined });
      for (const issue of parsed.error?.issues ?? []) {
        const key = issue.path[0] as keyof FieldErrors;
        found[key] ??= (t.validation as Record<string, string>)[issue.message] ?? t.validation.invalid;
      }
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
    if (error.code === "ATTACHMENT_FILE_INVALID") {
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
        } else if (field === "kind" || field === "name") {
          found[field] = (t.validation as Record<string, string>)[code] ?? t.validation.invalid;
        }
      }
      setFieldErrors(found);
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

    const tickets = await requestAttachmentUploadsAction({
      lang: locale,
      clientId,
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
    const saved = await saveAttachmentUploadAction(
      attachment
        ? { lang: locale, clientId, attachmentId: attachment.id, files: uploaded }
        : { lang: locale, clientId, kind: kind as AttachmentKind, name: name.trim(), files: uploaded },
    );
    if (!saved.ok) return fail(saved.error, files);
    toast.success(attachment ? a.flash.filesAdded : a.flash.added);
    onDone();
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  const other = kind === "OTHER";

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

      {attachment ? (
        <p className="text-xs text-ink-muted">
          {fileCountText(a, locale, existing)} · {a.hints.addFiles}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <KindField
            id="attachment-kind"
            name="kind"
            error={fieldErrors.kind}
            disabled={busy}
            onChange={(value) => {
              setKind(value);
              clearErrors("kind", "name");
            }}
            t={t}
          />
          <Field
            id="attachment-name"
            label={a.fields.name}
            required={other}
            error={fieldErrors.name}
            hint={other ? a.hints.nameOther : a.hints.name}
          >
            <input
              id="attachment-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearErrors("name");
              }}
              maxLength={MAX_ATTACHMENT_NAME_LENGTH}
              placeholder={other ? a.placeholders.nameOther : a.placeholders.name}
              autoComplete="off"
              disabled={busy}
              aria-invalid={!!fieldErrors.name || undefined}
              aria-describedby={fieldErrors.name ? "attachment-name-error" : "attachment-name-hint"}
              className={fieldClass(!!fieldErrors.name)}
            />
          </Field>
        </div>
      )}

      <Field id="attachment-files" label={a.fields.files} required error={fieldErrors.files} hint={a.hints.files}>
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
            id="attachment-files"
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            disabled={busy}
            aria-invalid={!!fieldErrors.files || undefined}
            aria-describedby={fieldErrors.files ? "attachment-files-error" : "attachment-files-hint"}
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
