"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { taxIdentifierSchema } from "@repo/validation/clients";
import { countryName } from "@repo/validation/countries";
import {
  availableTaxIdentifierTypes,
  type PersonType,
  TAX_IDENTIFIER_CATALOG,
  type TaxIdentifierType,
} from "@repo/validation/tax-identifiers";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import type { PartySubject, TaxIdentifier } from "@/lib/clients-api";
import { removeTaxIdentifierAction, saveTaxIdentifierAction } from "../actions";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { ConfirmForm } from "../_components/inline-actions";
import { ProfileCard, SubjectFields, subjectHidden } from "../_components/section-card";
import { TaxIdentifierFields } from "../_components/sections";
import type { AnyFields, ClientsText, ErrorsText } from "../_components/types";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; item: TaxIdentifier }
  | { kind: "remove"; item: TaxIdentifier };

/**
 * Números fiscais da ficha (CPF, CNPJ, codice fiscale, partita IVA): lista, adicionar e
 * editar em modal, remover com confirmação. Os valores aparecem como a API devolve (os
 * sensíveis mascarados, sem editar nem remover).
 */
export function TaxIdentifiersCard({
  subject,
  type,
  taxIdentifiers,
  locale,
  t,
  errors,
  canEdit,
  canChangeSensitive,
  className,
}: {
  /** De quem são os números: o cliente ou a pessoa vinculada. */
  subject: PartySubject;
  type: PersonType;
  taxIdentifiers: TaxIdentifier[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  canChangeSensitive: boolean;
  className?: string;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const addable = availableTaxIdentifierTypes(
    type,
    taxIdentifiers.map((item) => item.type),
    canChangeSensitive,
  );
  const hidden = subjectHidden(locale, subject);

  return (
    <ProfileCard
      title={t.sections.fiscal}
      className={className}
      actions={
        canEdit && addable.length > 0 ? (
          <button type="button" onClick={() => setDialog({ kind: "add" })} className={buttonClass("ghost", "sm")}>
            <Plus aria-hidden />
            {t.actions.addTaxIdentifier}
          </button>
        ) : undefined
      }
    >
      {taxIdentifiers.length === 0 ? (
        <p className="text-sm text-ink-faint">{t.hints.noTaxIdentifiers}</p>
      ) : (
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {taxIdentifiers.map((item) => {
            const rule = TAX_IDENTIFIER_CATALOG[item.type];
            const changeable = canEdit && !item.masked && (canChangeSensitive || !rule.sensitive);
            return (
              <li key={item.id} className="min-w-0">
                <span className="text-[11px] font-medium tracking-[0.08em] text-ink-faint uppercase">
                  {t.taxIdentifierTypes[item.type]} · {countryName(rule.country, locale)}
                </span>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-[15px] break-all text-ink">
                    {item.value}
                    {item.masked ? <Lock aria-label={t.values.restricted} className="size-3.5 text-ink-faint" /> : null}
                  </p>
                  {changeable ? (
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        aria-label={`${t.actions.edit}: ${t.taxIdentifierTypes[item.type]}`}
                        onClick={() => setDialog({ kind: "edit", item })}
                        className={buttonClass("ghost", "icon")}
                      >
                        <Pencil aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`${t.actions.remove}: ${t.taxIdentifierTypes[item.type]}`}
                        onClick={() => setDialog({ kind: "remove", item })}
                        className={buttonClass("ghost", "icon")}
                      >
                        <Trash2 aria-hidden />
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ModalDialog
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        onClose={close}
        title={dialog?.kind === "edit" ? t.dialogs.editTaxIdentifier : t.dialogs.addTaxIdentifier}
        closeLabel={t.dialogs.close}
      >
        {dialog?.kind === "add" || dialog?.kind === "edit" ? (
          <TaxIdentifierForm
            key={dialog.kind === "edit" ? dialog.item.id : "new"}
            subject={subject}
            item={dialog.kind === "edit" ? dialog.item : undefined}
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
        title={t.dialogs.removeTaxIdentifier}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "remove" ? (
          <ConfirmForm
            action={removeTaxIdentifierAction}
            hidden={{ ...hidden, taxIdentifierId: dialog.item.id }}
            body={format(t.dialogs.removeTaxIdentifierBody, {
              item: `${t.taxIdentifierTypes[dialog.item.type]} ${dialog.item.value}`,
            })}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={t.flash.taxIdentifierRemoved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>
    </ProfileCard>
  );
}

function TaxIdentifierForm({
  subject,
  item,
  types,
  locale,
  t,
  errors,
  onDone,
}: {
  subject: PartySubject;
  /** Sem ele, é um número novo. */
  item?: TaxIdentifier;
  types: TaxIdentifierType[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveTaxIdentifierAction, null);
  const [form, fields] = useForm({
    id: item ? `tax-identifier-${item.id}` : "tax-identifier-new",
    lastResult: state?.result,
    // Na edição o valor vem como a API devolveu (mascarado só quando não dá para editar).
    defaultValue: item ? { type: item.type, value: item.value } : { type: types[0] },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: taxIdentifierSchema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, {
    okMessage: item ? t.flash.taxIdentifierSaved : t.flash.taxIdentifierAdded,
    onOk: onDone,
    errors,
  });

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <SubjectFields subject={subject} />
      {item ? <input type="hidden" name="taxIdentifierId" value={item.id} /> : null}
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      <TaxIdentifierFields
        fields={fields as unknown as AnyFields}
        t={t}
        types={item ? undefined : types}
        fixedType={item?.type}
        takenBy={state?.takenBy}
      />
      {item ? <p className="text-xs text-ink-faint">{t.hints.taxIdentifierTypeFixed}</p> : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}
