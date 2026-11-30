"use client";

import { FilterSelect } from "@repo/ui/dashboard/table-kit";
import { TreeTable, type TreeTableColumn, type TreeTableLabels } from "@repo/ui/dashboard/tree-table";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { Spinner } from "@repo/ui/form";
import { toast } from "@repo/ui/toaster";
import {
  ATTACHMENT_GROUPS,
  type AttachmentGroup,
  attachmentGroupOf,
  MAX_FILES_PER_ATTACHMENT,
} from "@repo/validation/attachments";
import { Download, Eye, FilePlus2, Pencil, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import type { Attachment, AttachmentFile, FileDisposition } from "@/lib/clients-api";
import { attachmentFileUrlAction, removeAttachmentAction, removeAttachmentFileAction } from "../../actions";
import { attachmentLabel, fileCountText, formatBytes } from "../../_components/attachment-text";
import { apiErrorMessage } from "../../_components/feedback";
import { formatDateTime, richFormat } from "../../_components/format";
import { ConfirmForm } from "../../_components/inline-actions";
import type { ClientsText, ErrorsText } from "../../_components/types";
import { EditAttachmentForm, ImageViewer } from "./attachment-forms";
import { FileTypeIcon, GROUP_ICONS } from "./attachment-parts";
import { UploadForm } from "./upload-form";

type Dialog =
  | { kind: "upload" }
  | { kind: "addFiles"; attachmentId: string }
  | { kind: "edit"; attachmentId: string }
  | { kind: "removeFile"; attachmentId: string; fileId: string }
  /** `lastFileId`: veio do "remover arquivo" do único arquivo do documento. */
  | { kind: "removeDocument"; attachmentId: string; lastFileId?: string };

type Viewer = { attachmentId: string; index: number; url: string };

/** Linhas da tabela em árvore: o documento e, por baixo, os arquivos dele. */
type DocumentRow =
  | { kind: "document"; attachment: Attachment }
  | { kind: "file"; attachment: Attachment; file: AttachmentFile };

const isImage = (file: AttachmentFile) => file.contentType !== "application/pdf";

/**
 * Aba "Documentos": o repositório de arquivos pessoais do cliente. Cada documento (tipo +
 * nome) tem um ou mais arquivos; dá para ver (imagem no painel, PDF numa nova aba), baixar,
 * enviar, acrescentar arquivos, editar e remover, conforme as permissões. Os links de
 * leitura são pedidos na hora do clique (valem ~1 min).
 */
export function DocumentsBrowser({
  clientId,
  attachments,
  locale,
  systemLabel,
  t,
  errors,
  canAttach,
  canRemove,
  treeLabels,
}: {
  clientId: string;
  attachments: Attachment[];
  locale: string;
  /** Quem enviou quando foi o próprio sistema. */
  systemLabel: string;
  t: ClientsText;
  errors: ErrorsText;
  canAttach: boolean;
  canRemove: boolean;
  /** Abrir e fechar as linhas da tabela (textos compartilhados). */
  treeLabels: TreeTableLabels;
}) {
  const a = t.attachments;
  const [group, setGroup] = useState<AttachmentGroup | "">("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  /** Arquivo cujo link está sendo pedido (`${fileId}:${ação}`). */
  const [opening, setOpening] = useState<string | null>(null);
  const close = () => setDialog(null);

  const byId = (id: string) => attachments.find((item) => item.id === id);
  const counts = new Map<AttachmentGroup, number>();
  for (const item of attachments) {
    const key = attachmentGroupOf(item.kind);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const visible = group ? attachments.filter((item) => attachmentGroupOf(item.kind) === group) : attachments;
  const label = (item: Attachment) => attachmentLabel(a, item.kind, item.name);
  const hidden = { lang: locale, clientId };

  async function fileUrl(attachmentId: string, fileId: string, disposition: FileDisposition) {
    const result = await attachmentFileUrlAction({ lang: locale, clientId, attachmentId, fileId, disposition });
    if (!result.ok) toast.error(apiErrorMessage(errors, result.error.code, result.error.details));
    return result.ok ? result.data : null;
  }

  async function download(attachmentId: string, file: AttachmentFile) {
    setOpening(`${file.id}:download`);
    const url = await fileUrl(attachmentId, file.id, "attachment");
    setOpening(null);
    // O armazenamento responde com "attachment": o navegador baixa e a página fica.
    if (url) window.location.assign(url);
  }

  async function view(attachment: Attachment, file: AttachmentFile) {
    if (isImage(file)) {
      const images = attachment.files.filter(isImage);
      return showImage(attachment.id, images, images.indexOf(file));
    }
    // PDF numa nova aba. A aba abre já no clique (depois da espera, o navegador a
    // bloquearia como pop-up) e recebe o link quando ele chega.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    setOpening(`${file.id}:view`);
    const url = await fileUrl(attachment.id, file.id, "inline");
    setOpening(null);
    if (!url) tab?.close();
    else if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener");
  }

  /** Abre (ou troca) a imagem do visualizador; a anterior fica na tela até a nova chegar. */
  async function showImage(attachmentId: string, images: AttachmentFile[], index: number) {
    const file = images[index];
    if (!file) return;
    setOpening(`${file.id}:view`);
    const url = await fileUrl(attachmentId, file.id, "inline");
    setOpening(null);
    if (url) setViewer({ attachmentId, index, url });
  }

  const viewed = viewer ? byId(viewer.attachmentId) : undefined;
  const viewedImages = viewed?.files.filter(isImage) ?? [];
  const current = dialog && "attachmentId" in dialog ? byId(dialog.attachmentId) : undefined;

  const actorName = (actor: { name: string | null } | null) =>
    actor ? (actor.name ?? t.history.unknownActor) : systemLabel;

  function documentActions(attachment: Attachment) {
    const name = label(attachment);
    return (
      <div className="inline-flex items-center justify-end gap-0.5">
        {canAttach && attachment.files.length < MAX_FILES_PER_ATTACHMENT ? (
          <button
            type="button"
            aria-label={`${a.actions.addFiles}: ${name}`}
            title={a.actions.addFiles}
            onClick={() => setDialog({ kind: "addFiles", attachmentId: attachment.id })}
            className={buttonClass("ghost", "icon")}
          >
            <FilePlus2 aria-hidden />
          </button>
        ) : null}
        {canAttach ? (
          <button
            type="button"
            aria-label={`${a.actions.edit}: ${name}`}
            title={a.actions.edit}
            onClick={() => setDialog({ kind: "edit", attachmentId: attachment.id })}
            className={buttonClass("ghost", "icon")}
          >
            <Pencil aria-hidden />
          </button>
        ) : null}
        {canRemove ? (
          <button
            type="button"
            aria-label={`${a.actions.removeDocument}: ${name}`}
            title={a.actions.removeDocument}
            onClick={() => setDialog({ kind: "removeDocument", attachmentId: attachment.id })}
            className={buttonClass("ghost", "icon")}
          >
            <Trash2 aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }

  function fileActions(attachment: Attachment, file: AttachmentFile) {
    const viewing = opening === `${file.id}:view`;
    const downloading = opening === `${file.id}:download`;
    // O último arquivo não sai sozinho: a ação vira "remover o documento".
    const lastFile = attachment.files.length === 1;
    return (
      <div className="inline-flex items-center justify-end gap-0.5">
        <button
          type="button"
          aria-label={`${a.actions.view}: ${file.fileName}`}
          title={a.actions.view}
          disabled={viewing}
          aria-busy={viewing || undefined}
          onClick={() => view(attachment, file)}
          className={buttonClass("ghost", "icon")}
        >
          {viewing ? <Spinner /> : <Eye aria-hidden />}
        </button>
        <button
          type="button"
          aria-label={`${a.actions.download}: ${file.fileName}`}
          title={a.actions.download}
          disabled={downloading}
          aria-busy={downloading || undefined}
          onClick={() => download(attachment.id, file)}
          className={buttonClass("ghost", "icon")}
        >
          {downloading ? <Spinner /> : <Download aria-hidden />}
        </button>
        {canRemove ? (
          <button
            type="button"
            aria-label={`${a.actions.removeFile}: ${file.fileName}`}
            title={a.actions.removeFile}
            onClick={() =>
              setDialog(
                lastFile
                  ? { kind: "removeDocument", attachmentId: attachment.id, lastFileId: file.id }
                  : { kind: "removeFile", attachmentId: attachment.id, fileId: file.id },
              )
            }
            className={buttonClass("ghost", "icon")}
          >
            <Trash2 aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }

  /** Documento na linha de cima; os arquivos dele abrem por baixo. */
  const columns: TreeTableColumn<DocumentRow>[] = [
    {
      id: "document",
      header: a.columns.document,
      cell: (row) => {
        if (row.kind === "file") {
          return (
            <div className="flex min-w-0 items-center gap-2.5">
              <FileTypeIcon contentType={row.file.contentType} a={a} />
              <div className="min-w-0">
                <p className="text-[13px] text-ink [overflow-wrap:anywhere]">{row.file.fileName}</p>
                {/* No celular as colunas de tamanho e data somem: o resumo vem aqui. */}
                <p className="text-xs text-ink-faint sm:hidden">
                  {formatBytes(locale, row.file.sizeBytes)} · {formatDateTime(locale, row.file.uploadedAt)}
                </p>
              </div>
            </div>
          );
        }
        const { attachment } = row;
        const itemGroup = attachmentGroupOf(attachment.kind);
        const Icon = GROUP_ICONS[itemGroup];
        const other = attachment.kind === "OTHER";
        const title = other ? (attachment.name ?? a.kinds.OTHER) : a.kinds[attachment.kind];
        const detail = other ? null : attachment.name;
        return (
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-line-soft bg-[#f3f7f4] text-brand-700 max-sm:hidden"
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink [overflow-wrap:anywhere]">
                {title}
                {detail ? <span className="font-normal text-ink-muted"> · {detail}</span> : null}
              </p>
              <p className="text-xs text-ink-faint">
                {a.groups[itemGroup]}
                <span className="sm:hidden"> · {fileCountText(a, locale, attachment.files.length)}</span>
              </p>
            </div>
          </div>
        );
      },
    },
    {
      id: "files",
      header: a.columns.files,
      hideBelow: "sm",
      className: "w-28 whitespace-nowrap",
      cell: (row) =>
        row.kind === "document"
          ? fileCountText(a, locale, row.attachment.files.length)
          : formatBytes(locale, row.file.sizeBytes),
    },
    {
      id: "uploadedBy",
      header: a.columns.uploadedBy,
      hideBelow: "md",
      className: "w-44",
      cell: (row) => (
        <span className="block max-w-44 truncate">
          {actorName(row.kind === "document" ? row.attachment.createdBy : row.file.uploadedBy)}
        </span>
      ),
    },
    {
      id: "date",
      header: a.columns.date,
      hideBelow: "sm",
      className: "w-40 whitespace-nowrap",
      cell: (row) => formatDateTime(locale, row.kind === "document" ? row.attachment.createdAt : row.file.uploadedAt),
    },
    {
      id: "actions",
      header: a.columns.actions,
      srOnlyHeader: true,
      align: "end",
      className: "w-px whitespace-nowrap",
      cell: (row) => (row.kind === "document" ? documentActions(row.attachment) : fileActions(row.attachment, row.file)),
    },
  ];

  return (
    <section
      aria-labelledby="client-documents-title"
      className="rounded-xl border border-line bg-white px-4 pt-4 pb-2 shadow-[0_2px_7px_rgb(21_55_41/0.02)] sm:px-5 sm:pt-5"
    >
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="client-documents-title" className="text-xl font-semibold tracking-[-0.01em] text-ink">
            {t.tabs.documents}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{a.intro}</p>
        </div>
        {canAttach ? (
          <button type="button" onClick={() => setDialog({ kind: "upload" })} className={buttonClass("primary")}>
            <Upload aria-hidden />
            {a.actions.upload}
          </button>
        ) : null}
      </div>

      {attachments.length > 0 ? (
        <div className="mb-3 flex">
          <FilterSelect
            id="client-documents-group"
            label={a.filter}
            value={group}
            onChange={(value) => setGroup(value as AttachmentGroup | "")}
          >
            <option value="">{`${a.all} (${attachments.length})`}</option>
            {ATTACHMENT_GROUPS.map((item) => (
              <option key={item} value={item}>
                {`${a.groups[item]} (${counts.get(item) ?? 0})`}
              </option>
            ))}
          </FilterSelect>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
          <span className="grid size-11 place-items-center rounded-xl bg-[#edf4ef] text-brand-700">
            <Upload aria-hidden className="size-5" />
          </span>
          <strong className="text-sm text-ink-soft">{group ? a.emptyFiltered : a.empty}</strong>
          {!group ? <span className="max-w-md text-[13px] text-ink-muted">{a.emptyHint}</span> : null}
          {!group && canAttach ? (
            <button
              type="button"
              onClick={() => setDialog({ kind: "upload" })}
              className={`${buttonClass("outline", "sm")} mt-1`}
            >
              <Upload aria-hidden />
              {a.actions.upload}
            </button>
          ) : null}
        </div>
      ) : (
        <TreeTable
          rows={visible.map((attachment): DocumentRow => ({ kind: "document", attachment }))}
          columns={columns}
          getRowId={(row) => (row.kind === "document" ? `d-${row.attachment.id}` : `f-${row.file.id}`)}
          getChildren={(row) =>
            row.kind === "document"
              ? row.attachment.files.map((file): DocumentRow => ({ kind: "file", attachment: row.attachment, file }))
              : undefined
          }
          rowLabel={(row) => (row.kind === "document" ? label(row.attachment) : row.file.fileName)}
          labels={treeLabels}
          caption={t.tabs.documents}
        />
      )}

      <ModalDialog
        open={dialog?.kind === "upload" || (dialog?.kind === "addFiles" && !!current)}
        onClose={close}
        title={dialog?.kind === "addFiles" ? a.dialogs.addFiles : a.dialogs.upload}
        description={dialog?.kind === "addFiles" && current ? label(current) : undefined}
        closeLabel={t.dialogs.close}
        size="lg"
      >
        <UploadForm
          key={dialog?.kind === "addFiles" ? dialog.attachmentId : "new"}
          clientId={clientId}
          attachment={dialog?.kind === "addFiles" ? current : undefined}
          locale={locale}
          t={t}
          errors={errors}
          onDone={close}
        />
      </ModalDialog>

      <ModalDialog
        open={dialog?.kind === "edit" && !!current}
        onClose={close}
        title={a.dialogs.edit}
        closeLabel={t.dialogs.close}
      >
        {dialog?.kind === "edit" && current ? (
          <EditAttachmentForm
            key={current.id}
            clientId={clientId}
            attachment={current}
            locale={locale}
            t={t}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={dialog?.kind === "removeFile" && !!current}
        onClose={close}
        title={a.dialogs.removeFile}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "removeFile" && current ? (
          <ConfirmForm
            action={removeAttachmentFileAction}
            hidden={{ ...hidden, attachmentId: current.id, fileId: dialog.fileId }}
            body={richFormat(a.dialogs.removeFileBody, {
              file: <strong className="break-all">{current.files.find((file) => file.id === dialog.fileId)?.fileName}</strong>,
              document: <strong>{label(current)}</strong>,
            })}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={a.flash.fileRemoved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={dialog?.kind === "removeDocument" && !!current}
        onClose={close}
        title={a.dialogs.removeDocument}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "removeDocument" && current ? (
          <ConfirmForm
            action={removeAttachmentAction}
            hidden={{ ...hidden, attachmentId: current.id }}
            body={
              dialog.lastFileId
                ? richFormat(a.dialogs.lastFileBody, {
                    file: (
                      <strong className="break-all">
                        {current.files.find((file) => file.id === dialog.lastFileId)?.fileName}
                      </strong>
                    ),
                    document: <strong>{label(current)}</strong>,
                  })
                : richFormat(a.dialogs.removeDocumentBody, {
                    document: <strong>{label(current)}</strong>,
                    files: fileCountText(a, locale, current.files.length),
                  })
            }
            confirmLabel={a.actions.removeDocument}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={a.flash.removed}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={!!viewer && !!viewed}
        onClose={() => setViewer(null)}
        title={viewed ? label(viewed) : ""}
        closeLabel={t.dialogs.close}
        size="lg"
      >
        {viewer && viewed ? (
          <ImageViewer
            images={viewedImages}
            index={viewer.index}
            url={viewer.url}
            loading={opening !== null}
            locale={locale}
            t={t}
            onShow={(index) => showImage(viewed.id, viewedImages, index)}
            onDownload={(file) => download(viewed.id, file)}
          />
        ) : null}
      </ModalDialog>
    </section>
  );
}
