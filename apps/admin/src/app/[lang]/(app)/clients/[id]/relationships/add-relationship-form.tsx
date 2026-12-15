"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import {
  addRelationshipSchema,
  isNaturalOnlyRelation,
  RELATION_TYPE,
  RELATIONS,
  type Relation,
} from "@repo/validation/relationships";
import { TAX_IDENTIFIER_CATALOG, TAX_IDENTIFIER_TYPES, type PersonType } from "@repo/validation/tax-identifiers";
import { Building2, ExternalLink, UserRound } from "lucide-react";
import Link from "next/link";
import { type ReactNode, startTransition, useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { PossibleDuplicate, TaxIdentifierMatch } from "@/lib/clients-api";
import { addRelationshipAction } from "../../actions";
import { errorOf, OptionField } from "../../_components/fields";
import { FormErrorBanner, useActionFeedback } from "../../_components/feedback";
import { formatCivilDate, richFormat } from "../../_components/format";
import { relationLabel } from "../../_components/relation-label";
import { PartyPicker, type PickedParty } from "../../_components/party-picker";
import {
  BirthFields,
  CivilFields,
  ContactFields,
  LegalIdentityFields,
  NaturalIdentityFields,
  TaxIdentifierListFields,
} from "../../_components/sections";
import type { AnyField, AnyFields, ClientsText, ErrorsText, ListIntents } from "../../_components/types";
import { RelationshipDetailsFields } from "./relationship-details-fields";

type Props = {
  clientId: string;
  clientType: PersonType;
  /** A própria pessoa do cliente: não é oferecida na busca. */
  clientPartyId: string;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  /** Pode informar estado civil, CPF e codice fiscale da pessoa nova (dados sensíveis). */
  canChangeSensitive: boolean;
  onDone: () => void;
};

/** Pessoa jurídica só entra em representação; os demais vínculos são entre pessoas físicas. */
const relationsFor = (clientType: PersonType) =>
  RELATIONS.filter((relation) => clientType === "NATURAL_PERSON" || !isNaturalOnlyRelation(relation));

/** Bloco com título dentro do diálogo. */
function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line-soft pt-4">
      <h3 className="text-[11px] font-semibold tracking-[0.08em] text-ink-faint uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="inline-flex flex-wrap gap-1 rounded-lg border border-line bg-canvas p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors [&_svg]:size-4 ${
              value === option.value ? "bg-white text-brand-800 shadow-sm" : "text-ink-muted hover:text-ink"
            }`}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "Adicionar relação": o vínculo (o que a outra pessoa é para o cliente), a pessoa (já
 * cadastrada, pela busca, ou nova, com a ficha dela) e os dados que valem para o vínculo.
 * Os avisos da pessoa nova (número fiscal ou nome de quem já existe) deixam escolher "usar
 * essa pessoa": o envio é refeito com o `partyId` dela.
 */
export function AddRelationshipForm({
  clientId,
  clientType,
  clientPartyId,
  locale,
  t,
  errors,
  canChangeSensitive,
  onDone,
}: Props) {
  const r = t.relationships;
  const [state, action, pending] = useActionState(addRelationshipAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const resubmitRef = useRef(false);
  const [relation, setRelation] = useState<Relation | "">("");
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [selected, setSelected] = useState<PickedParty | null>(null);
  const [newType, setNewType] = useState<PersonType>("NATURAL_PERSON");
  // O aviso é o da resposta atual, até ser fechado.
  const [dismissed, setDismissed] = useState<typeof state>(null);
  const notice =
    state && state !== dismissed ? (state.match ? "match" : state.duplicates?.length ? "duplicate" : null) : null;
  const closeNotice = () => setDismissed(state);

  const naturalOnly = relation !== "" && isNaturalOnlyRelation(relation);
  const personType: PersonType = naturalOnly ? "NATURAL_PERSON" : newType;
  const natural = personType === "NATURAL_PERSON";

  const [form, fields] = useForm({
    id: "add-relationship",
    lastResult: state?.result,
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: addRelationshipSchema }),
    // O React 19 limpa o formulário depois da ação, mesmo com erro: despachamos à mão.
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  const f = fields as unknown as AnyFields;
  const lists: ListIntents = form;
  const party = f.newParty!.getFieldset() as AnyFields;
  const details = f.details!.getFieldset() as AnyFields;

  useActionFeedback(state, { okMessage: t.flash.relationshipAdded, onOk: onDone, errors });
  useEffect(() => {
    // O "criar mesmo assim" vale só para um envio.
    if (confirmRef.current) confirmRef.current.value = "";
  }, [state]);
  // "Usar essa pessoa": reenvia depois de o formulário trocar para a pessoa escolhida.
  useEffect(() => {
    if (!resubmitRef.current) return;
    resubmitRef.current = false;
    formRef.current?.requestSubmit();
  }, [selected]);

  // Pessoa escolhida na busca: o `partyId` é um campo oculto, sem evento de digitação, e o
  // erro de um envio anterior sem pessoa ficaria na tela. Renderiza o campo na hora e revalida.
  function pickParty(party: PickedParty | null) {
    flushSync(() => setSelected(party));
    if (party && f.partyId!.errors) form.validate({ name: f.partyId!.name });
  }

  function chooseExisting(person: PickedParty) {
    closeNotice();
    resubmitRef.current = true;
    setMode("existing");
    setSelected(person);
  }

  const taxIdentifierTypes = TAX_IDENTIFIER_TYPES.filter((taxType) => {
    const rule = TAX_IDENTIFIER_CATALOG[taxType];
    return rule.partyType === personType && (canChangeSensitive || !rule.sensitive);
  });
  // A pessoa ainda não foi escolhida: as opções usam a forma neutra.
  const relationOptions = relationsFor(clientType).map((value) => ({ value, label: relationLabel(t, value, null) }));
  const partyError = errorOf(f.partyId as AnyField, t);

  return (
    <>
      <form ref={formRef} {...getFormProps(form)} action={action} className="space-y-4">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="clientId" value={clientId} />

        <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />

        <OptionField
          field={f.relation!}
          label={r.form.relation}
          t={t}
          required
          options={relationOptions}
          onChange={(value) => setRelation((value as Relation | null) ?? "")}
          hint={clientType === "NATURAL_PERSON" ? undefined : r.form.naturalOnly}
        />

        <Block title={r.form.person}>
          <Segmented
            legend={r.form.person}
            value={mode}
            onChange={setMode}
            options={[
              { value: "existing", label: r.form.modeExisting },
              { value: "new", label: r.form.modeNew },
            ]}
          />

          {mode === "existing" ? (
            <>
              {selected ? <input type="hidden" name={f.partyId!.name} value={selected.partyId} /> : null}
              <PartyPicker
                locale={locale}
                t={t}
                type={naturalOnly ? "NATURAL_PERSON" : undefined}
                excludePartyId={clientPartyId}
                selected={selected}
                onSelect={pickParty}
                error={partyError}
                errorId={f.partyId!.errorId}
              />
            </>
          ) : (
            <div className="space-y-4">
              {/* Só na pessoa nova: qualquer campo `newParty.*` no envio faz existir um `newParty`,
                  e com `partyId` junto a validação recusa ("partyIdOrNewParty"). */}
              <input ref={confirmRef} type="hidden" name={party.confirmPossibleDuplicate!.name} defaultValue="" />
              {partyError ? <p className="text-xs text-red-700">{partyError}</p> : null}
              {naturalOnly ? null : (
                <Segmented
                  legend={r.form.personType}
                  value={newType}
                  onChange={setNewType}
                  options={[
                    { value: "NATURAL_PERSON", label: t.personTypes.NATURAL_PERSON, icon: <UserRound aria-hidden /> },
                    { value: "LEGAL_ENTITY", label: t.personTypes.LEGAL_ENTITY, icon: <Building2 aria-hidden /> },
                  ]}
                />
              )}
              <input type="hidden" name={party.type!.name} value={personType} />
              {natural ? (
                <>
                  <Block title={t.sections.identity}>
                    <NaturalIdentityFields fields={party} t={t} />
                  </Block>
                  <Block title={t.sections.birth}>
                    <BirthFields fields={party} form={lists} t={t} locale={locale} />
                  </Block>
                  <Block title={t.sections.civil}>
                    <CivilFields fields={party} t={t} restricted={!canChangeSensitive} />
                  </Block>
                </>
              ) : (
                <Block title={t.sections.company}>
                  <LegalIdentityFields fields={party} t={t} />
                </Block>
              )}
              <Block title={t.sections.contact}>
                <ContactFields fields={party} t={t} locale={locale} />
              </Block>
              <Block title={t.sections.taxIdentifiers}>
                <TaxIdentifierListFields
                  list={party.taxIdentifiers!}
                  form={lists}
                  t={t}
                  types={taxIdentifierTypes}
                  takenBy={state?.takenBy}
                />
              </Block>
            </div>
          )}
        </Block>

        <Block title={r.form.details}>
          {relation ? (
            <RelationshipDetailsFields
              key={relation}
              fields={details}
              type={RELATION_TYPE[relation]}
              t={t}
              locale={locale}
            />
          ) : (
            <p className="text-xs text-ink-faint">{r.form.chooseRelationFirst}</p>
          )}
        </Block>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
          <button type="button" onClick={onDone} className={buttonClass("outline")}>
            {t.actions.cancel}
          </button>
          <PendingButton pending={pending}>{pending ? r.form.submitting : r.form.submit}</PendingButton>
        </div>
      </form>

      <MatchDialog
        open={notice === "match"}
        onClose={closeNotice}
        match={state?.match}
        t={t}
        onUse={chooseExisting}
      />
      <DuplicateDialog
        open={notice === "duplicate"}
        onClose={closeNotice}
        matches={state?.duplicates ?? []}
        locale={locale}
        t={t}
        personType={personType}
        onUse={chooseExisting}
        onConfirm={() => {
          closeNotice();
          if (confirmRef.current) confirmRef.current.value = "on";
          formRef.current?.requestSubmit();
        }}
      />
    </>
  );
}

/** Número fiscal de uma pessoa já cadastrada: usar essa pessoa na relação, ou voltar e trocar o número. */
function MatchDialog({
  open,
  onClose,
  match,
  t,
  onUse,
}: {
  open: boolean;
  onClose: () => void;
  match?: TaxIdentifierMatch;
  t: ClientsText;
  onUse: (person: PickedParty) => void;
}) {
  const m = t.relationships.match;
  if (!match) return null;
  const name = <strong className="font-semibold text-ink">{match.name}</strong>;
  const document = t.taxIdentifierTypes[match.type];
  return (
    <ModalDialog open={open} onClose={onClose} title={m.title} closeLabel={t.dialogs.close} size="sm">
      <p className="text-sm text-ink-soft">{richFormat(m.body, { name, document })}</p>
      <p className="mt-2 text-sm font-medium text-ink">{m.question}</p>
      <p className="mt-2 text-xs leading-relaxed text-ink-muted">{m.keepData}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonClass("outline")}>
          {m.dontLink}
        </button>
        <button
          type="button"
          onClick={() =>
            onUse({ partyId: match.partyId, name: match.name, type: TAX_IDENTIFIER_CATALOG[match.type].partyType })
          }
          className={buttonClass("primary")}
        >
          {m.link}
        </button>
      </div>
    </ModalDialog>
  );
}

/** Mesmo nome sem número fiscal: usar uma das pessoas que já existem ou criar mesmo assim. */
function DuplicateDialog({
  open,
  onClose,
  matches,
  locale,
  t,
  personType,
  onUse,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  matches: PossibleDuplicate[];
  locale: string;
  t: ClientsText;
  /** Tipo da pessoa nova, que é também o das duplicadas. */
  personType: PersonType;
  onUse: (person: PickedParty) => void;
  onConfirm: () => void;
}) {
  const d = t.relationships.duplicate;
  return (
    <ModalDialog open={open} onClose={onClose} title={d.title} closeLabel={t.dialogs.close}>
      <p className="text-sm text-ink-soft">{d.body}</p>
      <ul className="mt-3 divide-y divide-line-soft rounded-lg border border-line">
        {matches.map((match) => (
          <li key={match.partyId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <span className="flex flex-col">
              <strong className="text-sm font-semibold text-ink">{match.name}</strong>
              <small className="text-xs text-ink-muted">
                {[
                  match.birthDate ? format(d.born, { date: formatCivilDate(locale, match.birthDate) ?? "" }) : null,
                  match.clientId ? d.isClient : d.notClient,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <span className="flex flex-wrap items-center gap-2">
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
              ) : null}
              <button
                type="button"
                onClick={() => onUse({ partyId: match.partyId, name: match.name, type: personType })}
                className={buttonClass("outline", "sm")}
              >
                {d.useThis}
              </button>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonClass("outline")}>
          {d.cancel}
        </button>
        <button type="button" onClick={onConfirm} className={buttonClass("primary")}>
          {d.createAnyway}
        </button>
      </div>
    </ModalDialog>
  );
}
