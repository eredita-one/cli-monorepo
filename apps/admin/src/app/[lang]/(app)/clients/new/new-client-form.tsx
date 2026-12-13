"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { createClientSchema } from "@repo/validation/clients";
import {
  type PersonType,
  TAX_IDENTIFIER_CATALOG,
  TAX_IDENTIFIER_TYPES,
} from "@repo/validation/tax-identifiers";
import { Building2, ExternalLink, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { Consultant, ExistingClient as Existing, PossibleDuplicate, TaxIdentifierMatch } from "@/lib/clients-api";
import { createClientAction, linkClientAction } from "../actions";
import { CandidateSearch } from "./candidate-search";
import { ExistingClient } from "../_components/existing-client";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { FormSection } from "../_components/form-section";
import { formatCivilDate, richFormat } from "../_components/format";
import {
  AddressFields,
  BirthFields,
  CivilFields,
  CommercialFields,
  ContactFields,
  LegalIdentityFields,
  ListItemHeader,
  NaturalIdentityFields,
  NotesFields,
  TaxIdentifierFields,
} from "../_components/sections";
import type { AnyFields, ClientsText, ErrorsText, ListIntents } from "../_components/types";

type Props = {
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  /** Pode informar estado civil, CPF e codice fiscale (dados sensíveis). */
  canChangeSensitive: boolean;
  /** Consultores elegíveis (seletor do bloco comercial). */
  consultants: Consultant[];
  /** Pode reativar um cliente inativo que já existe. */
  canManagePortfolio: boolean;
};

/**
 * "Novo cliente": primeiro a busca por quem já está cadastrado; sem achar, o tipo (pessoa
 * física ou jurídica) e o formulário dele.
 */
export function NewClientForm(props: Props) {
  const [step, setStep] = useState<"search" | "type">("search");
  const [type, setType] = useState<PersonType | null>(null);
  if (step === "search") return <CandidateSearch {...props} onCreateNew={() => setStep("type")} />;
  if (!type) return <TypeChooser t={props.t} onChoose={setType} onBack={() => setStep("search")} />;
  return <CreateForm key={type} {...props} type={type} onChangeType={() => setType(null)} />;
}

function TypeChooser({
  t,
  onChoose,
  onBack,
}: {
  t: ClientsText;
  onChoose: (type: PersonType) => void;
  onBack: () => void;
}) {
  const options = [
    { type: "NATURAL_PERSON" as const, icon: UserRound },
    { type: "LEGAL_ENTITY" as const, icon: Building2 },
  ];
  return (
    <fieldset>
      <legend className="mb-3 text-[15px] font-semibold text-ink">{t.chooseType}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map(({ type, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => onChoose(type)}
            className="group flex items-start gap-3.5 rounded-xl border border-line bg-white p-5 text-left shadow-[0_2px_7px_rgb(21_55_41/0.02)] transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf4ef] text-brand-700 [&_svg]:size-5">
              <Icon aria-hidden />
            </span>
            <span className="flex flex-col gap-1">
              <strong className="text-[15px] font-semibold text-ink">{t.personTypes[type]}</strong>
              <span className="text-[13px] leading-relaxed text-ink-muted">{t.personTypeHints[type]}</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onBack} className={`${buttonClass("ghost", "sm")} mt-3`}>
        {t.newSearch.label}
      </button>
    </fieldset>
  );
}

function CreateForm({
  locale,
  t,
  errors,
  canChangeSensitive,
  consultants,
  canManagePortfolio,
  type,
  onChangeType,
}: Props & { type: PersonType; onChangeType: () => void }) {
  const [state, action, pending] = useActionState(createClientAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  // O aviso (vínculo ou possível duplicado) é o da resposta atual, até ser fechado.
  const [dismissed, setDismissed] = useState<typeof state>(null);
  const notice =
    state && state !== dismissed
      ? state.match
        ? "match"
        : state.duplicates?.length
          ? "duplicate"
          : null
      : null;
  const closeNotice = () => setDismissed(state);

  const [form, fields] = useForm({
    id: `new-client-${type.toLowerCase()}`,
    lastResult: state?.result,
    defaultValue: { type },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: createClientSchema }),
    // O React 19 limpa o formulário depois da ação, mesmo com erro: despachamos à mão
    // (sem limpeza). Sem JavaScript, o `action` faz o envio comum.
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  const f = fields as unknown as AnyFields;
  const lists: ListIntents = form;

  useActionFeedback(state, { errors });
  useEffect(() => {
    // O "cadastrar mesmo assim" vale só para um envio.
    if (confirmRef.current) confirmRef.current.value = "";
  }, [state]);

  const taxIdentifierTypes = TAX_IDENTIFIER_TYPES.filter((taxType) => {
    const rule = TAX_IDENTIFIER_CATALOG[taxType];
    return rule.partyType === type && (canChangeSensitive || !rule.sensitive);
  });
  const taxIdentifiers = f.taxIdentifiers!.getFieldList();
  const addresses = f.addresses!.getFieldList();
  const natural = type === "NATURAL_PERSON";

  return (
    <>
      <form
        ref={formRef}
        {...getFormProps(form)}
        action={action}
        className="space-y-4"
      >
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="type" value={type} />
        <input ref={confirmRef} type="hidden" name="confirmPossibleDuplicate" defaultValue="" />

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            {natural ? <UserRound aria-hidden className="size-4 text-brand-700" /> : <Building2 aria-hidden className="size-4 text-brand-700" />}
            {t.personTypes[type]}
          </span>
          <button type="button" onClick={onChangeType} className={buttonClass("ghost", "sm")}>
            {t.changeType}
          </button>
        </div>

        <FormErrorBanner
          state={state}
          hasFieldErrors={Object.keys(form.allErrors).length > 0}
          t={t}
          errors={errors}
        />

        {state?.existing && !state.match ? (
          <ExistingClient
            existing={state.existing}
            locale={locale}
            t={t}
            errors={errors}
            canManagePortfolio={canManagePortfolio}
          />
        ) : null}

        {natural ? (
          <>
            <FormSection title={t.sections.identity}>
              <NaturalIdentityFields fields={f} t={t} />
            </FormSection>
            <FormSection title={t.sections.birth}>
              <BirthFields fields={f} form={lists} t={t} locale={locale} />
            </FormSection>
            <FormSection title={t.sections.civil}>
              <CivilFields fields={f} t={t} restricted={!canChangeSensitive} />
            </FormSection>
          </>
        ) : (
          <FormSection title={t.sections.company}>
            <LegalIdentityFields fields={f} t={t} />
          </FormSection>
        )}

        <FormSection title={t.sections.contact}>
          <ContactFields fields={f} t={t} locale={locale} />
        </FormSection>

        <FormSection
          title={t.sections.taxIdentifiers}
          description={natural && !canChangeSensitive ? t.hints.sensitiveTaxIdentifiers : undefined}
        >
          <div className="space-y-3">
            {taxIdentifiers.length === 0 ? <p className="text-xs text-ink-faint">{t.hints.noTaxIdentifiers}</p> : null}
            {taxIdentifiers.map((item, index) => (
              <div key={item.key} className="rounded-lg border border-line-soft p-3">
                <ListItemHeader
                  title={format(t.values.taxIdentifierItem, { n: index + 1 })}
                  removeLabel={t.actions.remove}
                  onRemove={() => lists.remove({ name: f.taxIdentifiers!.name, index })}
                />
                <TaxIdentifierFields
                  fields={item.getFieldset() as AnyFields}
                  t={t}
                  types={taxIdentifierTypes}
                  takenBy={state?.takenBy}
                />
              </div>
            ))}
            {taxIdentifiers.length < taxIdentifierTypes.length ? (
              <button
                type="button"
                onClick={() =>
                  lists.insert({
                    name: f.taxIdentifiers!.name,
                    defaultValue: {
                      // Já sugere um tipo que ainda não está na lista (um de cada).
                      type: taxIdentifierTypes.find(
                        (taxType) => !taxIdentifiers.some((entry) => entry.getFieldset().type?.value === taxType),
                      ),
                    },
                  })
                }
                className={buttonClass("outline", "sm")}
              >
                <Plus aria-hidden />
                {t.actions.addTaxIdentifier}
              </button>
            ) : null}
          </div>
        </FormSection>

        <FormSection title={t.sections.addresses} description={t.hints.firstIsPrimary}>
          <div className="space-y-3">
            {addresses.length === 0 ? <p className="text-xs text-ink-faint">{t.hints.noAddresses}</p> : null}
            {addresses.map((address, index) => (
              <div key={address.key} className="rounded-lg border border-line-soft p-3">
                <ListItemHeader
                  title={
                    index === 0
                      ? `${format(t.values.addressItem, { n: 1 })} · ${t.values.primary}`
                      : format(t.values.addressItem, { n: index + 1 })
                  }
                  removeLabel={t.actions.remove}
                  onRemove={() => lists.remove({ name: f.addresses!.name, index })}
                />
                <AddressFields fields={address.getFieldset() as AnyFields} t={t} locale={locale} />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                lists.insert({
                  name: f.addresses!.name,
                  defaultValue: { type: natural ? "RESIDENTIAL" : "BUSINESS" },
                })
              }
              className={buttonClass("outline", "sm")}
            >
              <Plus aria-hidden />
              {t.actions.addAddress}
            </button>
          </div>
        </FormSection>

        <FormSection title={t.sections.notes}>
          <NotesFields fields={f} t={t} />
        </FormSection>

        <FormSection title={t.sections.commercial}>
          <CommercialFields fields={f.commercial!.getFieldset() as AnyFields} t={t} consultants={consultants} />
        </FormSection>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap justify-end gap-2 border-t border-line bg-canvas/95 px-1 py-3 backdrop-blur">
          <Link href={`/${locale}/clients`} className={buttonClass("outline")}>
            {t.actions.cancel}
          </Link>
          <PendingButton pending={pending}>{pending ? t.actions.creating : t.actions.create}</PendingButton>
        </div>
      </form>

      <MatchDialog
        open={notice === "match"}
        onClose={closeNotice}
        match={state?.match}
        existing={state?.existing}
        canManagePortfolio={canManagePortfolio}
        locale={locale}
        t={t}
        errors={errors}
      />
      <DuplicateDialog
        open={notice === "duplicate"}
        onClose={closeNotice}
        matches={state?.duplicates ?? []}
        locale={locale}
        t={t}
        onConfirm={() => {
          closeNotice();
          if (confirmRef.current) confirmRef.current.value = "true";
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}

/**
 * Número fiscal de uma pessoa já cadastrada. Se ela já é cliente, leva à ficha; senão,
 * pergunta se vincula (os dados dela prevalecem) ou volta ao formulário para trocar o
 * número (que fica marcado).
 */
function MatchDialog({
  open,
  onClose,
  match,
  existing,
  canManagePortfolio,
  locale,
  t,
  errors,
}: {
  open: boolean;
  onClose: () => void;
  match?: TaxIdentifierMatch;
  existing?: Existing;
  canManagePortfolio: boolean;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
}) {
  const [state, linkAction, linking] = useActionState(linkClientAction, null);
  useActionFeedback(state, { errors });
  if (!match) return null;
  // Virou cliente entre o aviso e o clique: o aviso passa a mostrar o cliente que existe.
  const alreadyClient = match.clientId ? existing : state?.existing;
  const name = <strong className="font-semibold text-ink">{match.name}</strong>;
  const document = t.taxIdentifierTypes[match.type];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={match.clientId ? t.match.alreadyClientTitle : t.match.title}
      closeLabel={t.dialogs.close}
      size="sm"
    >
      {match.clientId ? (
        <>
          <p className="text-sm text-ink-soft">{richFormat(t.match.alreadyClientBody, { name, document })}</p>
          <div className="mt-3">
            <ExistingClient
              bare
              existing={alreadyClient ?? { clientId: match.clientId, number: null, status: null }}
              locale={locale}
              t={t}
              errors={errors}
              canManagePortfolio={canManagePortfolio}
            />
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className={buttonClass("outline")}>
              {t.actions.cancel}
            </button>
          </div>
        </>
      ) : (
        <form action={linkAction}>
          <input type="hidden" name="lang" value={locale} />
          <input type="hidden" name="partyId" value={match.partyId} />
          <p className="text-sm text-ink-soft">{richFormat(t.match.body, { name, document })}</p>
          <p className="mt-2 text-sm font-medium text-ink">{t.match.question}</p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">{t.match.keepData}</p>
          {state?.existing ? (
            <div className="mt-3">
              <ExistingClient
                existing={state.existing}
                locale={locale}
                t={t}
                errors={errors}
                canManagePortfolio={canManagePortfolio}
              />
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className={buttonClass("outline")}>
              {t.match.dontLink}
            </button>
            <PendingButton pending={linking}>{linking ? t.match.linking : t.match.link}</PendingButton>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

/** Mesmo nome sem número fiscal: mostra quem já existe e deixa cadastrar mesmo assim. */
function DuplicateDialog({
  open,
  onClose,
  matches,
  locale,
  t,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  matches: PossibleDuplicate[];
  locale: string;
  t: ClientsText;
  onConfirm: () => void;
}) {
  return (
    <ModalDialog open={open} onClose={onClose} title={t.duplicate.title} closeLabel={t.dialogs.close}>
      <p className="text-sm text-ink-soft">{t.duplicate.body}</p>
      <ul className="mt-3 divide-y divide-line-soft rounded-lg border border-line">
        {matches.map((match) => (
          <li key={match.partyId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <span className="flex flex-col">
              <strong className="text-sm font-semibold text-ink">{match.name}</strong>
              {match.birthDate ? (
                <small className="text-xs text-ink-muted">
                  {format(t.duplicate.born, { date: formatCivilDate(locale, match.birthDate) ?? "" })}
                </small>
              ) : null}
            </span>
            {match.clientId ? (
              <Link
                href={`/${locale}/clients/${match.clientId}`}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline"
              >
                {t.duplicate.openSheet}
                <ExternalLink aria-hidden className="size-3.5" />
              </Link>
            ) : (
              <small className="text-xs text-ink-faint">{t.duplicate.notClient}</small>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonClass("outline")}>
          {t.duplicate.cancel}
        </button>
        <button type="button" onClick={onConfirm} className={buttonClass("primary")}>
          {t.duplicate.createAnyway}
        </button>
      </div>
    </ModalDialog>
  );
}
