"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { PendingButton } from "@repo/ui/form";
import {
  APPLICABLE_DETAIL_FIELDS,
  type PartyRelationshipType,
  PROPERTY_REGIMES,
  UNION_TYPES,
  updateRelationshipSchema,
} from "@repo/validation/relationships";
import { startTransition, useActionState } from "react";
import type { Relationship } from "@/lib/clients-api";
import { updateRelationshipAction } from "../../actions";
import { CountryField, DateField, OptionField, optionsOf, TextAreaField } from "../../_components/fields";
import { FormErrorBanner, useActionFeedback } from "../../_components/feedback";
import { relationLabel } from "../../_components/relation-label";
import type { AnyFields, ClientsText, ErrorsText } from "../../_components/types";

/**
 * Dados da relação que valem para o tipo (início e fim; tipo, regime e país da união;
 * escopo da representação). O mesmo grupo serve a "Adicionar" (campos `details.*`) e a
 * "Editar" (campos soltos).
 */
export function RelationshipDetailsFields({
  fields,
  type,
  t,
  locale,
}: {
  fields: AnyFields;
  type: PartyRelationshipType;
  t: ClientsText;
  locale: string;
}) {
  const applicable = APPLICABLE_DETAIL_FIELDS[type];
  const r = t.relationships;
  if (applicable.length === 0) return <p className="text-xs text-ink-faint">{r.form.noDetails}</p>;
  const has = (field: (typeof applicable)[number]) => applicable.includes(field);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {has("unionType") ? (
        <OptionField
          field={fields.unionType!}
          label={r.fields.unionType}
          t={t}
          options={optionsOf(UNION_TYPES, r.unionTypes)}
          emptyLabel={t.values.notInformed}
        />
      ) : null}
      {has("propertyRegime") ? (
        <OptionField
          field={fields.propertyRegime!}
          label={r.fields.propertyRegime}
          t={t}
          options={optionsOf(PROPERTY_REGIMES, t.propertyRegimes)}
          emptyLabel={t.values.notInformed}
        />
      ) : null}
      {has("country") ? (
        <CountryField field={fields.country!} label={r.fields.country} t={t} locale={locale} />
      ) : null}
      {has("startDate") ? <DateField field={fields.startDate!} label={r.fields.startDate} t={t} /> : null}
      {has("endDate") ? <DateField field={fields.endDate!} label={r.fields.endDate} t={t} /> : null}
      {has("description") ? (
        <TextAreaField
          field={fields.description!}
          label={r.fields.description}
          t={t}
          className="sm:col-span-2"
        />
      ) : null}
    </div>
  );
}

/** Edita os dados de uma relação (PATCH); o vínculo e a pessoa não mudam. */
export function EditRelationshipForm({
  clientId,
  relationship,
  locale,
  t,
  errors,
  onDone,
}: {
  clientId: string;
  relationship: Relationship;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(updateRelationshipAction, null);
  const { details } = relationship;
  const [form, fields] = useForm({
    id: `edit-relationship-${relationship.id}`,
    lastResult: state?.result,
    defaultValue: {
      type: relationship.type,
      startDate: details.startDate ?? "",
      endDate: details.endDate ?? "",
      unionType: details.unionType ?? "",
      propertyRegime: details.propertyRegime ?? "",
      country: details.country ?? "",
      description: details.description ?? "",
    },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: updateRelationshipSchema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, { okMessage: t.flash.relationshipSaved, onOk: onDone, errors });

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="relationshipId" value={relationship.id} />
      <input type="hidden" name="type" value={relationship.type} />
      <p className="text-sm text-ink-soft">
        <strong className="font-semibold text-ink">{relationship.party.name}</strong>
        {" · "}
        {relationLabel(t, relationship.relation, relationship.party.sex)}
      </p>
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      <RelationshipDetailsFields fields={fields as unknown as AnyFields} type={relationship.type} t={t} locale={locale} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}
