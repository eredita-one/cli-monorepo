"use client";

import { getFormProps, getInputProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { CITIZENSHIP_ACQUISITIONS, CLIENT_SECTIONS } from "@repo/validation/clients";
import { countryName } from "@repo/validation/countries";
import { Globe, Pencil, Plus, Trash2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import type { ClientCitizenship, PartySubject } from "@/lib/clients-api";
import { updateClientSectionAction } from "../actions";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { CountryField, errorOf, OptionField, optionsOf } from "../_components/fields";
import { ConfirmForm } from "../_components/inline-actions";
import { SubjectFields, subjectHidden } from "../_components/section-card";
import type { AnyFields, ClientsText, ErrorsText } from "../_components/types";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; index: number }
  | { kind: "remove"; index: number };

/** A lista inteira como campos de formulário (a API troca a lista toda a cada gravação). */
const listFields = (items: ClientCitizenship[]): Record<string, string> =>
  Object.fromEntries(
    items.flatMap((item, index) => [
      [`citizenships[${index}].country`, item.country],
      [`citizenships[${index}].acquisition`, item.acquisition],
    ]),
  );

/**
 * Linha "Cidadanias" do cartão de dados pessoais: uma etiqueta por cidadania (país · forma de
 * aquisição) com o lápis para editar, e "Adicionar". Cada gravação manda a lista completa
 * pela seção `citizenships` do PATCH.
 */
export function CitizenshipsRow({
  subject,
  citizenships,
  locale,
  t,
  errors,
  canEdit,
}: {
  subject: PartySubject;
  citizenships: ClientCitizenship[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const label = (item: ClientCitizenship) => `${countryName(item.country, locale)} · ${t.acquisitionsShort[item.acquisition]}`;
  const target = dialog && dialog.kind !== "add" ? citizenships[dialog.index] : undefined;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink-soft">{t.fields.citizenships}</h3>
        {canEdit && citizenships.length < 10 ? (
          <button type="button" onClick={() => setDialog({ kind: "add" })} className={buttonClass("ghost", "sm")}>
            <Plus aria-hidden />
            {t.actions.add}
          </button>
        ) : null}
      </div>

      {citizenships.length === 0 ? (
        <p className="text-sm text-ink-faint">{t.hints.noCitizenships}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {citizenships.map((item, index) => (
            <li
              key={item.country}
              className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-1.5 text-[13px] text-ink-soft"
            >
              <Globe aria-hidden className="size-3.5 text-ink-faint" />
              {label(item)}
              {canEdit ? (
                <button
                  type="button"
                  aria-label={format(t.actions.editCitizenship, { item: label(item) })}
                  onClick={() => setDialog({ kind: "edit", index })}
                  className="-mr-1 grid size-5 place-items-center rounded text-ink-faint hover:text-ink [&_svg]:size-3.5"
                >
                  <Pencil aria-hidden />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ModalDialog
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        onClose={close}
        title={dialog?.kind === "edit" ? t.dialogs.editCitizenship : t.dialogs.addCitizenship}
        closeLabel={t.dialogs.close}
      >
        {dialog?.kind === "add" || dialog?.kind === "edit" ? (
          <CitizenshipForm
            key={dialog.kind === "edit" ? `edit-${dialog.index}` : "new"}
            subject={subject}
            citizenships={citizenships}
            index={dialog.kind === "edit" ? dialog.index : citizenships.length}
            locale={locale}
            t={t}
            errors={errors}
            onDone={close}
            onRemove={dialog.kind === "edit" ? () => setDialog({ kind: "remove", index: dialog.index }) : undefined}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={dialog?.kind === "remove"}
        onClose={close}
        title={t.dialogs.removeCitizenship}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "remove" && target ? (
          <ConfirmForm
            action={updateClientSectionAction}
            hidden={{
              ...subjectHidden(locale, subject),
              section: "citizenships",
              ...listFields(citizenships.filter((_, index) => index !== dialog.index)),
            }}
            body={format(t.dialogs.removeCitizenshipBody, { item: label(target) })}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={t.flash.saved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>
    </div>
  );
}

/**
 * Uma cidadania (país e forma de aquisição). As outras da lista vão em campos ocultos para
 * que o envio leve a lista completa.
 */
function CitizenshipForm({
  subject,
  citizenships,
  index,
  locale,
  t,
  errors,
  onDone,
  onRemove,
}: {
  subject: PartySubject;
  citizenships: ClientCitizenship[];
  /** Posição da cidadania editada (a nova entra no fim). */
  index: number;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
  onRemove?: () => void;
}) {
  const [state, action, pending] = useActionState(updateClientSectionAction, null);
  const [form, fields] = useForm({
    id: `citizenship-${subject.relationshipId ?? "client"}-${index}`,
    lastResult: state?.result,
    defaultValue: {
      citizenships: index < citizenships.length ? citizenships : [...citizenships, { acquisition: "BIRTH" }],
    } as never,
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: CLIENT_SECTIONS.citizenships.schema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, { okMessage: t.flash.saved, onOk: onDone, errors });

  const list = (fields as unknown as AnyFields).citizenships!.getFieldList();
  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <SubjectFields subject={subject} />
      <input type="hidden" name="section" value="citizenships" />
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      {list.map((item, position) => {
        const parts = item.getFieldset();
        if (position !== index) {
          const { key: countryKey, ...country } = getInputProps(parts.country!, { type: "hidden" });
          const { key: acquisitionKey, ...acquisition } = getInputProps(parts.acquisition!, { type: "hidden" });
          const problem = errorOf(parts.country!, t) ?? errorOf(parts.acquisition!, t);
          return (
            <div key={item.key}>
              <input key={countryKey} {...country} />
              <input key={acquisitionKey} {...acquisition} />
              {problem ? <p className="text-xs text-red-700">{problem}</p> : null}
            </div>
          );
        }
        return (
          <div key={item.key} className="grid gap-4 sm:grid-cols-2">
            <CountryField field={parts.country!} label={t.fields.citizenshipCountry} t={t} locale={locale} required />
            <OptionField
              field={parts.acquisition!}
              label={t.fields.citizenshipAcquisition}
              t={t}
              required
              options={optionsOf(CITIZENSHIP_ACQUISITIONS, t.acquisitions)}
            />
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
        {onRemove ? (
          <button type="button" onClick={onRemove} className={buttonClass("ghost")}>
            <Trash2 aria-hidden />
            {t.actions.remove}
          </button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onDone} className={buttonClass("outline")}>
            {t.actions.cancel}
          </button>
          <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
        </div>
      </div>
    </form>
  );
}
