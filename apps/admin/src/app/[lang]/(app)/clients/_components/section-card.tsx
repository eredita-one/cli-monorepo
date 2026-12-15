"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { CLIENT_SECTIONS, type ClientSection } from "@repo/validation/clients";
import { Pencil } from "lucide-react";
import { type ReactNode, startTransition, useActionState, useState } from "react";
import type { PartySubject } from "@/lib/clients-api";
import { updateClientSectionAction } from "../actions";
import { FormErrorBanner, useActionFeedback } from "./feedback";
import type { AnyFields, ClientsText, ErrorsText, FormDefaults, ListIntents } from "./types";

/** Campos ocultos que dizem à ação de quem são os dados (cliente ou pessoa vinculada). */
export function SubjectFields({ subject }: { subject: PartySubject }) {
  return (
    <>
      <input type="hidden" name="clientId" value={subject.clientId} />
      {subject.relationshipId ? <input type="hidden" name="relationshipId" value={subject.relationshipId} /> : null}
    </>
  );
}

/** Campos ocultos de uma ação sobre os dados do sujeito (idioma e ids). */
export const subjectHidden = (locale: string, subject: PartySubject): Record<string, string> => ({
  lang: locale,
  clientId: subject.clientId,
  ...(subject.relationshipId ? { relationshipId: subject.relationshipId } : {}),
});

/** Cartão da ficha: título, ações e conteúdo. */
export function SheetCard({
  title,
  actions,
  children,
  className = "",
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-line bg-white p-5 shadow-[0_2px_7px_rgb(21_55_41/0.02)] ${className}`}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {actions ? <div className="flex flex-wrap gap-1.5">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

/**
 * Cartão da aba "Dados": mais respiro e o título em destaque, com a ação (editar, adicionar)
 * à direita da mesma linha.
 */
export function ProfileCard({
  title,
  actions,
  children,
  className = "",
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-line bg-white px-5 py-6 shadow-[0_2px_7px_rgb(21_55_41/0.02)] sm:px-7 ${className}`}
    >
      <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
        {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

/**
 * Cartão de uma seção da ficha com o seu "Editar": a edição acontece ali mesmo e salva só
 * aquela seção (PATCH com os campos dela). Sem permissão de editar, só leitura.
 */
export function EditableCard({
  section,
  title,
  subject,
  locale,
  t,
  errors,
  canEdit,
  defaultValue,
  view,
  renderFields,
  className,
  editLabel,
  extraHidden,
  modal = false,
}: {
  section: ClientSection;
  title: string;
  /** De quem é a seção: o cliente ou a pessoa vinculada a ele. */
  subject: PartySubject;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
  defaultValue: FormDefaults;
  view: ReactNode;
  renderFields: (fields: AnyFields, form: ListIntents) => ReactNode;
  className?: string;
  /** Texto do botão de editar (padrão: "Modifica"). */
  editLabel?: string;
  /** Campos ocultos a mais no formulário (ex.: `withCivil` do cartão de dados pessoais). */
  extraHidden?: Record<string, string>;
  /** Edita num modal, com o cartão em leitura atrás (formulários longos, como os dados pessoais). */
  modal?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const form = (
    <SectionEditForm
      extraHidden={extraHidden}
      section={section}
      subject={subject}
      locale={locale}
      t={t}
      errors={errors}
      defaultValue={defaultValue}
      renderFields={renderFields}
      onDone={() => setEditing(false)}
    />
  );
  return (
    <ProfileCard
      title={title}
      className={className}
      actions={
        canEdit && (modal || !editing) ? (
          <button
            type="button"
            aria-label={format(t.actions.editSection, { section: title })}
            onClick={() => setEditing(true)}
            className={buttonClass("ghost", "sm")}
          >
            <Pencil aria-hidden />
            {editLabel ?? t.actions.edit}
          </button>
        ) : undefined
      }
    >
      {modal ? (
        <>
          {view}
          <ModalDialog
            open={editing}
            onClose={() => setEditing(false)}
            title={editLabel ?? format(t.actions.editSection, { section: title })}
            closeLabel={t.dialogs.close}
            size="lg"
          >
            {form}
          </ModalDialog>
        </>
      ) : editing ? (
        form
      ) : (
        view
      )}
    </ProfileCard>
  );
}

function SectionEditForm({
  extraHidden,
  section,
  subject,
  locale,
  t,
  errors,
  defaultValue,
  renderFields,
  onDone,
}: {
  extraHidden?: Record<string, string>;
  section: ClientSection;
  subject: PartySubject;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  defaultValue: FormDefaults;
  renderFields: (fields: AnyFields, form: ListIntents) => ReactNode;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(updateClientSectionAction, null);
  const [form, fields] = useForm({
    id: `${subject.relationshipId ? "related" : "client"}-${section}`,
    lastResult: state?.result,
    // O schema muda com a seção; os valores iniciais vêm da ficha (já no formato do campo).
    defaultValue: defaultValue as never,
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: CLIENT_SECTIONS[section].schema }),
    // Despacho à mão: o React 19 não limpa os campos depois de um erro.
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, { okMessage: t.flash.saved, onOk: onDone, errors });

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <SubjectFields subject={subject} />
      <input type="hidden" name="section" value={section} />
      {Object.entries(extraHidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      {renderFields(fields as unknown as AnyFields, form)}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline", "sm")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending} size="sm">
          {pending ? t.actions.saving : t.actions.save}
        </PendingButton>
      </div>
    </form>
  );
}
