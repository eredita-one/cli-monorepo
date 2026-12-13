"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { Field, PendingButton, SelectField } from "@repo/ui/form";
import { Power, RotateCcw, UserCog } from "lucide-react";
import { useActionState, useState } from "react";
import type { Client, Consultant } from "@/lib/clients-api";
import { changeConsultantAction, deactivateClientAction, reactivateClientAction } from "../actions";
import { useActionFeedback } from "../_components/feedback";
import { ConfirmForm, InlineActionButton } from "../_components/inline-actions";
import type { ClientsText, ErrorsText } from "../_components/types";

/**
 * Ações da carteira no cabeçalho (só para quem pode gerenciá-la): inativar (com
 * confirmação), reativar e trocar o consultor. A API confere a permissão de novo.
 */
export function PortfolioActions({
  client,
  consultants,
  locale,
  t,
  errors,
}: {
  client: Client;
  consultants: Consultant[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
}) {
  const [dialog, setDialog] = useState<"deactivate" | "consultant" | null>(null);
  const close = () => setDialog(null);
  const hidden = { lang: locale, clientId: client.id };

  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" onClick={() => setDialog("consultant")} className={buttonClass("outline", "sm")}>
        <UserCog aria-hidden />
        {t.actions.changeConsultant}
      </button>
      {client.status === "ACTIVE" ? (
        <button type="button" onClick={() => setDialog("deactivate")} className={buttonClass("outline", "sm")}>
          <Power aria-hidden />
          {t.actions.deactivate}
        </button>
      ) : (
        <InlineActionButton
          action={reactivateClientAction}
          hidden={hidden}
          label={t.actions.reactivate}
          pendingLabel={t.portfolio.reactivating}
          okMessage={t.flash.reactivated}
          errors={errors}
          icon={<RotateCcw aria-hidden />}
        />
      )}

      <ModalDialog
        open={dialog === "deactivate"}
        onClose={close}
        title={t.portfolio.deactivateTitle}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        <ConfirmForm
          action={deactivateClientAction}
          hidden={hidden}
          body={format(t.portfolio.deactivateBody, { name: client.name })}
          confirmLabel={t.actions.deactivate}
          pendingLabel={t.portfolio.deactivating}
          cancelLabel={t.actions.cancel}
          okMessage={t.flash.deactivated}
          errors={errors}
          onDone={close}
        />
      </ModalDialog>

      <ModalDialog
        open={dialog === "consultant"}
        onClose={close}
        title={t.portfolio.changeConsultantTitle}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog === "consultant" ? (
          <ChangeConsultantForm client={client} consultants={consultants} locale={locale} t={t} errors={errors} onDone={close} />
        ) : null}
      </ModalDialog>
    </div>
  );
}

function ChangeConsultantForm({
  client,
  consultants,
  locale,
  t,
  errors,
  onDone,
}: {
  client: Client;
  consultants: Consultant[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(changeConsultantAction, null);
  useActionFeedback(state, { okMessage: t.flash.consultantChanged, onOk: onDone, errors });
  // O consultor atual só é pré-selecionado se ainda for elegível (a API recusa os outros).
  const current = consultants.some((item) => item.id === client.consultant?.id) ? client.consultant?.id : undefined;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="clientId" value={client.id} />
      <Field id="portfolio-consultant" label={t.portfolio.consultantLabel} hint={consultants.length === 0 ? t.portfolio.noConsultants : undefined}>
        <SelectField
          id="portfolio-consultant"
          name="consultantId"
          options={consultants.map((item) => ({ value: item.id, label: item.name }))}
          defaultValue={current}
          placeholder={t.values.selectPlaceholder}
          emptyLabel={t.portfolio.noConsultant}
        />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.portfolio.changing : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}
