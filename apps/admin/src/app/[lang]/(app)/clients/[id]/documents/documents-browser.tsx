"use client";

import { format } from "@repo/i18n/format";
import { FilterSelect } from "@repo/ui/dashboard/table-kit";
import { TreeTable, type TreeTableColumn, type TreeTableLabels } from "@repo/ui/dashboard/tree-table";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { Spinner } from "@repo/ui/form";
import { toast } from "@repo/ui/toaster";
import {
  MAX_FILES_PER_DOCUMENT,
  PARTY_DOCUMENT_GROUPS,
  type PartyDocumentGroup,
  partyDocumentGroupOf,
} from "@repo/validation/party-documents";
import { countryName } from "@repo/validation/countries";
import { Download, Eye, FilePlus2, Pencil, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import type { FileDisposition, PartyDocument, PartyDocumentFile, PartySubject } from "@/lib/clients-api";
import { documentFileUrlAction, removeDocumentAction, removeDocumentFileAction } from "../../actions";
import { documentLabel, fileCountText, formatBytes } from "../../_components/document-text";
import { apiErrorMessage } from "../../_components/feedback";
import { formatCivilDate, formatDateTime, richFormat } from "../../_components/format";
import { ConfirmForm } from "../../_components/inline-actions";
import { subjectHidden } from "../../_components/section-card";
import type { ClientsText, ErrorsText } from "../../_components/types";
import { EditDocumentForm, ImageViewer } from "./document-forms";
import { ExpiryBadge, FileTypeIcon, GROUP_ICONS } from "./document-parts";
import { UploadForm } from "./upload-form";

type Dialog =
  | { kind: "upload" }
  | { kind: "addFiles"; documentId: string }
  | { kind: "edit"; documentId: string }
  | { kind: "removeFile"; documentId: string; fileId: string }
  /** `lastFileId`: veio do "remover arquivo" do único arquivo do documento. */
  | { kind: "removeDocument"; documentId: string; lastFileId?: string };

type Viewer = { documentId: string; index: number; url: string };

/** Linhas da tabela em árvore: o documento e, por baixo, os arquivos dele. */
type DocumentRow =
  | { kind: "document"; document: PartyDocument }
  | { kind: "file"; document: PartyDocument; file: PartyDocumentFile };

const isImage = (file: PartyDocumentFile) => file.contentType !== "application/pdf";

/**
 * Aba "Documentos": o repositório de arquivos pessoais do cliente. Cada documento (tipo +
 * nome) tem um ou mais arquivos; dá para ver (imagem no painel, PDF numa nova aba), baixar,
 * enviar, acrescentar arquivos, editar e remover, conforme as permissões. Os links de
 * leitura são pedidos na hora do clique (valem ~1 min).
 */
export function DocumentsBrowser({
  subject,
  documents,
  canSensitive,
  locale,
  systemLabel,
  t,
  errors,
  canAttach,
  canRemove,
  treeLabels,
}: {
  /** De quem são os documentos: o cliente ou a pessoa vinculada (outras rotas da API, mesma tela). */
  subject: PartySubject;
  documents: PartyDocument[];
  locale: string;
  /** Quem enviou quando foi o próprio sistema. */
  systemLabel: string;
  t: ClientsText;
  errors: ErrorsText;
  canAttach: boolean;
  canRemove: boolean;
  /** Pode informar números sensíveis (`admin.clients.sensitive.view`). */
  canSensitive: boolean;
  /** Abrir e fechar as linhas da tabela (textos compartilhados). */
  treeLabels: TreeTableLabels;
}) {
  const a = t.partyDocuments;
  const [group, setGroup] = useState<PartyDocumentGroup | "">("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  /** Arquivo cujo link está sendo pedido (`${fileId}:${ação}`). */
  const [opening, setOpening] = useState<string | null>(null);
  const close = () => setDialog(null);

  const byId = (id: string) => documents.find((item) => item.id === id);
  const counts = new Map<PartyDocumentGroup, number>();
  for (const item of documents) {
    const key = partyDocumentGroupOf(item.type);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const visible = group ? documents.filter((item) => partyDocumentGroupOf(item.type) === group) : documents;
  const label = (item: PartyDocument) => documentLabel(a, item.type, item.name);
  const hidden = subjectHidden(locale, subject);

  async function fileUrl(documentId: string, fileId: string, disposition: FileDisposition) {
    const result = await documentFileUrlAction({ lang: locale, ...subject, documentId, fileId, disposition });
    if (!result.ok) toast.error(apiErrorMessage(errors, result.error.code, result.error.details));
    return result.ok ? result.data : null;
  }

  async function download(documentId: string, file: PartyDocumentFile) {
    setOpening(`${file.id}:download`);
    const url = await fileUrl(documentId, file.id, "attachment");
    setOpening(null);
    // O armazenamento responde com "attachment": o navegador baixa e a página fica.
    if (url) window.location.assign(url);
  }

  async function view(document: PartyDocument, file: PartyDocumentFile) {
    if (isImage(file)) {
      const images = document.files.filter(isImage);
      return showImage(document.id, images, images.indexOf(file));
    }
    // PDF numa nova aba. A aba abre já no clique (depois da espera, o navegador a
    // bloquearia como pop-up) e recebe o link quando ele chega.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    setOpening(`${file.id}:view`);
    const url = await fileUrl(document.id, file.id, "inline");
    setOpening(null);
    if (!url) tab?.close();
    else if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener");
  }

  /** Abre (ou troca) a imagem do visualizador; a anterior fica na tela até a nova chegar. */
  async function showImage(documentId: string, images: PartyDocumentFile[], index: number) {
    const file = images[index];
    if (!file) return;
    setOpening(`${file.id}:view`);
    const url = await fileUrl(documentId, file.id, "inline");
    setOpening(null);
    if (url) setViewer({ documentId, index, url });
  }

  const viewed = viewer ? byId(viewer.documentId) : undefined;
  const viewedImages = viewed?.files.filter(isImage) ?? [];
  const current = dialog && "documentId" in dialog ? byId(dialog.documentId) : undefined;

  const actorName = (actor: { name: string | null } | null) =>
    actor ? (actor.name ?? t.audit.unknownActor) : systemLabel;

  function documentActions(document: PartyDocument) {
    const name = label(document);
    return (
      <div className="inline-flex items-center justify-end gap-0.5">
        {canAttach && document.files.length < MAX_FILES_PER_DOCUMENT ? (
          <button
            type="button"
            aria-label={`${a.actions.addFiles}: ${name}`}
            title={a.actions.addFiles}
            onClick={() => setDialog({ kind: "addFiles", documentId: document.id })}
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
            onClick={() => setDialog({ kind: "edit", documentId: document.id })}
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
            onClick={() => setDialog({ kind: "removeDocument", documentId: document.id })}
            className={buttonClass("ghost", "icon")}
          >
            <Trash2 aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }

  function fileActions(document: PartyDocument, file: PartyDocumentFile) {
    const viewing = opening === `${file.id}:view`;
    const downloading = opening === `${file.id}:download`;
    // O último arquivo não sai sozinho: a ação vira "remover o documento".
    const lastFile = document.files.length === 1;
    return (
      <div className="inline-flex items-center justify-end gap-0.5">
        <button
          type="button"
          aria-label={`${a.actions.view}: ${file.fileName}`}
          title={a.actions.view}
          disabled={viewing}
          aria-busy={viewing || undefined}
          onClick={() => view(document, file)}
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
          onClick={() => download(document.id, file)}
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
                  ? { kind: "removeDocument", documentId: document.id, lastFileId: file.id }
                  : { kind: "removeFile", documentId: document.id, fileId: file.id },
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
        const { document } = row;
        const itemGroup = partyDocumentGroupOf(document.type);
        const Icon = GROUP_ICONS[itemGroup];
        const other = document.type === "OTHER";
        const title = other ? (document.name ?? a.types.OTHER) : a.types[document.type];
        const detail = other ? null : document.name;
        // Número como a API devolveu (mascarado quando restrito) e país e data de emissão.
        const facts = [
          document.number ? format(a.numberLabel, { number: document.number }) : null,
          document.issuingCountry ? countryName(document.issuingCountry, locale) : null,
          document.issueDate ? format(t.values.issuedOn, { date: formatCivilDate(locale, document.issueDate) ?? document.issueDate }) : null,
        ].filter(Boolean);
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
                {[a.groups[itemGroup], ...facts].join(" · ")}
                <span className="sm:hidden"> · {fileCountText(a, locale, document.files.length)}</span>
              </p>
              {document.expiryDate ? (
                <p className="mt-1">
                  <ExpiryBadge expiryDate={document.expiryDate} t={t} locale={locale} />
                </p>
              ) : null}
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
          ? fileCountText(a, locale, row.document.files.length)
          : formatBytes(locale, row.file.sizeBytes),
    },
    {
      id: "uploadedBy",
      header: a.columns.uploadedBy,
      hideBelow: "md",
      className: "w-44",
      cell: (row) => (
        <span className="block max-w-44 truncate">
          {actorName(row.kind === "document" ? row.document.createdBy : row.file.uploadedBy)}
        </span>
      ),
    },
    {
      id: "date",
      header: a.columns.date,
      hideBelow: "sm",
      className: "w-40 whitespace-nowrap",
      cell: (row) => formatDateTime(locale, row.kind === "document" ? row.document.createdAt : row.file.uploadedAt),
    },
    {
      id: "actions",
      header: a.columns.actions,
      srOnlyHeader: true,
      align: "end",
      className: "w-px whitespace-nowrap",
      cell: (row) => (row.kind === "document" ? documentActions(row.document) : fileActions(row.document, row.file)),
    },
  ];

  return (
    <section
      aria-labelledby="party-documents-title"
      className="rounded-xl border border-line bg-white px-4 pt-4 pb-2 shadow-[0_2px_7px_rgb(21_55_41/0.02)] sm:px-5 sm:pt-5"
    >
      {/* A aba já diz o que é: o título fica só para leitores de tela. */}
      <h2 id="party-documents-title" className="sr-only">
        {t.tabs.documents}
      </h2>

      {/* Filtro e envio numa linha só. Sem documentos, o estado vazio traz o botão de envio. */}
      {documents.length > 0 ? (
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <FilterSelect
            id="client-documents-group"
            label={a.filter}
            value={group}
            onChange={(value) => setGroup(value as PartyDocumentGroup | "")}
          >
            <option value="">{`${a.all} (${documents.length})`}</option>
            {PARTY_DOCUMENT_GROUPS.map((item) => (
              <option key={item} value={item}>
                {`${a.groups[item]} (${counts.get(item) ?? 0})`}
              </option>
            ))}
          </FilterSelect>
          {canAttach ? (
            <button type="button" onClick={() => setDialog({ kind: "upload" })} className={buttonClass("primary")}>
              <Upload aria-hidden />
              {a.actions.upload}
            </button>
          ) : null}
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
          rows={visible.map((document): DocumentRow => ({ kind: "document", document }))}
          columns={columns}
          getRowId={(row) => (row.kind === "document" ? `d-${row.document.id}` : `f-${row.file.id}`)}
          getChildren={(row) =>
            row.kind === "document"
              ? row.document.files.map((file): DocumentRow => ({ kind: "file", document: row.document, file }))
              : undefined
          }
          rowLabel={(row) => (row.kind === "document" ? label(row.document) : row.file.fileName)}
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
          key={dialog?.kind === "addFiles" ? dialog.documentId : "new"}
          subject={subject}
          document={dialog?.kind === "addFiles" ? current : undefined}
          canSensitive={canSensitive}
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
        size="lg"
      >
        {dialog?.kind === "edit" && current ? (
          <EditDocumentForm
            key={current.id}
            subject={subject}
            document={current}
            canSensitive={canSensitive}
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
            action={removeDocumentFileAction}
            hidden={{ ...hidden, documentId: current.id, fileId: dialog.fileId }}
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
            action={removeDocumentAction}
            hidden={{ ...hidden, documentId: current.id }}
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
