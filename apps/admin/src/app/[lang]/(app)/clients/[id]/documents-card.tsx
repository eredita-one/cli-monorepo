"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { documentSchema } from "@repo/validation/clients";
import { countryName } from "@repo/validation/countries";
import {
  availableDocumentTypes,
  DOCUMENT_CATALOG,
  type DocumentType,
} from "@repo/validation/documents";
import { Lock, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { Badge } from "@/components/ui";
import type { Client, ClientDocument } from "@/lib/clients-api";
import { removeDocumentAction, saveDocumentAction, setPrimaryDocumentAction } from "../actions";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { daysUntil, formatCivilDate } from "../_components/format";
import { ConfirmForm, InlineActionButton } from "../_components/inline-actions";
import { DocumentFields } from "../_components/sections";
import { SheetCard } from "../_components/section-card";
import type { AnyFields, ClientsText, ErrorsText } from "../_components/types";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; document: ClientDocument }
  | { kind: "remove"; document: ClientDocument };

/** Passaporte: "vencido", "vence hoje" ou "vence em N dias" (até 90). */
function ExpiryBadge({ date, t }: { date: string | null; t: ClientsText }) {
  if (!date) return null;
  const days = daysUntil(date);
  if (days < 0) return <Badge tone="danger">{t.values.expired}</Badge>;
  if (days === 0) return <Badge tone="warning">{t.values.expiresToday}</Badge>;
  if (days <= 90) return <Badge tone="warning">{format(t.values.expiresIn, { days })}</Badge>;
  return null;
}

/**
 * Documentos da ficha: lista com o principal (estrela), adicionar e editar em modal,
 * remover com confirmação, tornar principal. Sem a permissão de dados sensíveis, CPF e
 * passaporte vêm mascarados e sem editar/remover.
 */
export function DocumentsCard({
  client,
  locale,
  t,
  errors,
  canEdit,
  canChangeSensitive,
}: {
  client: Client;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  canChangeSensitive: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const addable = availableDocumentTypes(
    client.type,
    client.documents.map(({ type }) => type),
    canChangeSensitive,
  );
  const hidden = { lang: locale, clientId: client.id };

  return (
    <SheetCard
      title={t.sections.documents}
      actions={
        canEdit && addable.length > 0 ? (
          <button type="button" onClick={() => setDialog({ kind: "add" })} className={buttonClass("ghost", "sm")}>
            <Plus aria-hidden />
            {t.actions.addDocument}
          </button>
        ) : undefined
      }
    >
      {client.documents.length === 0 ? (
        <p className="text-sm text-ink-faint">{t.hints.noDocuments}</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {client.documents.map((document) => {
            const rule = DOCUMENT_CATALOG[document.type];
            const changeable = canEdit && !document.masked && (canChangeSensitive || !rule.sensitive);
            return (
              <li key={document.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-[0.06em] text-ink-faint uppercase">
                      {t.documentTypes[document.type]}
                    </span>
                    {document.isPrimary ? (
                      <Badge tone="brand">
                        <Star aria-hidden className="mr-1 size-3 fill-current" />
                        {t.values.primary}
                      </Badge>
                    ) : null}
                    {document.type === "PASSPORT" ? <ExpiryBadge date={document.expiryDate} t={t} /> : null}
                  </div>
                  <p className="flex items-center gap-1.5 font-mono text-[15px] text-ink">
                    {document.number}
                    {document.masked ? <Lock aria-label={t.values.restricted} className="size-3.5 text-ink-faint" /> : null}
                  </p>
                  {rule.hasIssueDetails ? (
                    <p className="text-xs text-ink-muted">
                      {[
                        countryName(document.issuingCountry, locale),
                        document.issuingAuthority,
                        document.issueDate ? format(t.values.issuedOn, { date: formatCivilDate(locale, document.issueDate) ?? "" }) : null,
                        document.expiryDate ? format(t.values.validUntil, { date: formatCivilDate(locale, document.expiryDate) ?? "" }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : (
                    // Documentos nacionais: o país e o equivalente do outro país (CPF ↔ CF).
                    <p className="text-xs text-ink-muted">{t.documentHints[document.type]}</p>
                  )}
                </div>
                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-1">
                    {!document.isPrimary ? (
                      <InlineActionButton
                        action={setPrimaryDocumentAction}
                        hidden={{ ...hidden, documentId: document.id }}
                        label={t.actions.makePrimary}
                        pendingLabel={t.actions.makingPrimary}
                        okMessage={t.flash.primaryDocument}
                        errors={errors}
                        icon={<Star aria-hidden />}
                      />
                    ) : null}
                    {changeable ? (
                      <>
                        <button
                          type="button"
                          aria-label={`${t.actions.edit}: ${t.documentTypes[document.type]}`}
                          onClick={() => setDialog({ kind: "edit", document })}
                          className={buttonClass("ghost", "icon")}
                        >
                          <Pencil aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`${t.actions.remove}: ${t.documentTypes[document.type]}`}
                          onClick={() => setDialog({ kind: "remove", document })}
                          className={buttonClass("ghost", "icon")}
                        >
                          <Trash2 aria-hidden />
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <ModalDialog
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        onClose={close}
        title={dialog?.kind === "edit" ? t.dialogs.editDocument : t.dialogs.addDocument}
        closeLabel={t.dialogs.close}
      >
        {dialog?.kind === "add" || dialog?.kind === "edit" ? (
          <DocumentForm
            key={dialog.kind === "edit" ? dialog.document.id : "new"}
            clientId={client.id}
            document={dialog.kind === "edit" ? dialog.document : undefined}
            types={addable}
            locale={locale}
            t={t}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={dialog?.kind === "remove"}
        onClose={close}
        title={t.dialogs.removeDocument}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "remove" ? (
          <ConfirmForm
            action={removeDocumentAction}
            hidden={{ ...hidden, documentId: dialog.document.id }}
            body={format(t.dialogs.removeDocumentBody, {
              document: `${t.documentTypes[dialog.document.type]} ${dialog.document.number}`,
            })}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={t.flash.documentRemoved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>
    </SheetCard>
  );
}

function DocumentForm({
  clientId,
  document,
  types,
  locale,
  t,
  errors,
  onDone,
}: {
  clientId: string;
  /** Sem ele, é um documento novo. */
  document?: ClientDocument;
  types: DocumentType[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveDocumentAction, null);
  const [form, fields] = useForm({
    id: document ? `document-${document.id}` : "document-new",
    lastResult: state?.result,
    defaultValue: document
      ? {
          type: document.type,
          number: document.number,
          issuingCountry: document.issuingCountry,
          issuingAuthority: document.issuingAuthority ?? undefined,
          issuingRegion: document.issuingRegion ?? undefined,
          issueDate: document.issueDate ?? undefined,
          expiryDate: document.expiryDate ?? undefined,
        }
      : { type: types[0] },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: documentSchema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, {
    okMessage: document ? t.flash.documentSaved : t.flash.documentAdded,
    onOk: onDone,
    errors,
  });

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="clientId" value={clientId} />
      {document ? <input type="hidden" name="documentId" value={document.id} /> : null}
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      <DocumentFields
        fields={fields as unknown as AnyFields}
        t={t}
        locale={locale}
        types={document ? undefined : types}
        fixedType={document?.type}
        takenBy={state?.takenBy}
      />
      {document ? <p className="text-xs text-ink-faint">{t.hints.documentTypeFixed}</p> : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}
