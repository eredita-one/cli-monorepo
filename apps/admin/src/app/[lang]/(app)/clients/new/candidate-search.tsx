"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { FilterSelect } from "@repo/ui/dashboard/table-kit";
import { ModalDialog } from "@repo/ui/dialog";
import { fieldClass, PendingButton } from "@repo/ui/form";
import { linkClientSchema } from "@repo/validation/clients";
import { Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import type { Candidate, Consultant } from "@/lib/clients-api";
import { linkClientAction, searchCandidatesAction } from "../actions";
import { ExistingClient } from "../_components/existing-client";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { formatCivilDate, richFormat } from "../_components/format";
import { CommercialFields } from "../_components/sections";
import { StatusBadge } from "../_components/status-badge";
import type { AnyFields, ClientsText, ErrorsText } from "../_components/types";

type Props = {
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  consultants: Consultant[];
  canManagePortfolio: boolean;
};

type Results =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; items: Candidate[]; total: number };

/**
 * Primeiro passo do cadastro: procurar a pessoa entre as já cadastradas (clientes ou não)
 * para não duplicar a identidade. Quem já é cliente leva à ficha; quem não é pode ser
 * registrado como cliente sem mudar os dados dela; senão, segue para o formulário completo.
 */
export function CandidateSearch({
  locale,
  t,
  errors,
  consultants,
  canManagePortfolio,
  onCreateNew,
}: Props & { onCreateNew: () => void }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [results, setResults] = useState<Results>({ status: "idle" });
  const [linking, setLinking] = useState<Candidate | null>(null);
  const inputId = useId();
  const requestRef = useRef(0);
  const n = t.newSearch;
  const term = search.trim();

  // A busca vai à API depois de uma pausa na digitação; resposta atrasada é descartada.
  useEffect(() => {
    const request = ++requestRef.current;
    if (term.length < 2) return;
    const timer = setTimeout(async () => {
      setResults({ status: "loading" });
      const result = await searchCandidatesAction({ lang: locale, search: term, type });
      if (request !== requestRef.current) return;
      setResults(
        result.ok
          ? { status: "done", items: result.data.items, total: result.data.total }
          : { status: "error" },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [term, type, locale]);

  const shown = term.length < 2 ? ({ status: "idle" } as const) : results;

  return (
    <section className="space-y-4 rounded-xl border border-line bg-white p-5 shadow-[0_2px_7px_rgb(21_55_41/0.02)]">
      <div>
        <h2 className="text-base font-semibold text-ink">{n.title}</h2>
        <p className="mt-0.5 text-[13px] text-ink-muted">{n.intro}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1 space-y-1.5">
          <label htmlFor={inputId} className="block text-[13px] font-medium text-ink-soft">
            {n.label}
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
            <input
              id={inputId}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={n.placeholder}
              autoComplete="off"
              maxLength={100}
              className={`${fieldClass()} pl-9`}
            />
          </div>
        </div>
        <FilterSelect id="candidate-type" label={t.list.typeFilter} value={type} onChange={setType}>
          <option value="">{t.list.allTypes}</option>
          <option value="NATURAL_PERSON">{t.personTypes.NATURAL_PERSON}</option>
          <option value="LEGAL_ENTITY">{t.personTypes.LEGAL_ENTITY}</option>
        </FilterSelect>
      </div>

      <div aria-live="polite">
        {term.length > 0 && term.length < 2 ? <p className="text-xs text-ink-faint">{n.minChars}</p> : null}
        {shown.status === "loading" ? <p className="text-sm text-ink-muted">{n.searching}</p> : null}
        {shown.status === "error" ? <p className="text-sm text-red-700">{n.error}</p> : null}
        {shown.status === "done" && shown.items.length === 0 ? (
          <div className="rounded-lg border border-line-soft bg-[#f8faf8] px-4 py-3">
            <p className="text-sm font-medium text-ink">{n.none}</p>
            <p className="text-xs text-ink-muted">{n.noneHint}</p>
          </div>
        ) : null}
        {shown.status === "done" && shown.items.length > 0 ? (
          <>
            <ul aria-label={n.results} className="divide-y divide-line-soft rounded-lg border border-line">
              {shown.items.map((item) => (
                <CandidateRow key={item.partyId} item={item} locale={locale} t={t} onRegister={() => setLinking(item)} />
              ))}
            </ul>
            {shown.total > shown.items.length ? <p className="mt-2 text-xs text-ink-faint">{n.more}</p> : null}
          </>
        ) : null}
      </div>

      <div className="border-t border-line-soft pt-4">
        <button type="button" onClick={onCreateNew} className={buttonClass("outline")}>
          <UserPlus aria-hidden />
          {n.createNew}
        </button>
      </div>

      <ModalDialog
        open={linking !== null}
        onClose={() => setLinking(null)}
        title={t.linkDialog.title}
        closeLabel={t.dialogs.close}
        size="lg"
      >
        {linking ? (
          <LinkForm
            key={linking.partyId}
            candidate={linking}
            locale={locale}
            t={t}
            errors={errors}
            consultants={consultants}
            canManagePortfolio={canManagePortfolio}
            onClose={() => setLinking(null)}
          />
        ) : null}
      </ModalDialog>
    </section>
  );
}

function CandidateRow({
  item,
  locale,
  t,
  onRegister,
}: {
  item: Candidate;
  locale: string;
  t: ClientsText;
  onRegister: () => void;
}) {
  const born = formatCivilDate(locale, item.birthDate);
  const details = [
    item.tradeName,
    born ? format(t.newSearch.born, { date: born }) : null,
    item.email,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
      <span className="flex min-w-0 flex-col">
        <strong className="text-sm font-semibold break-words text-ink">{item.name}</strong>
        <small className="text-xs text-ink-muted">
          {[t.personTypes[item.type], ...details].join(" · ")}
        </small>
      </span>
      {item.client ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-ink-soft">{format(t.newSearch.clientNumber, { number: item.client.number })}</span>
          <StatusBadge status={item.client.status} t={t} />
          <Link href={`/${locale}/clients/${item.client.id}`} className={buttonClass("outline", "sm")}>
            {t.newSearch.open}
          </Link>
        </span>
      ) : (
        <button type="button" onClick={onRegister} className={buttonClass("primary", "sm")}>
          {t.actions.registerAsClient}
        </button>
      )}
    </li>
  );
}

/** Registra a pessoa escolhida como cliente, com os dados comerciais (opcionais). */
function LinkForm({
  candidate,
  locale,
  t,
  errors,
  consultants,
  canManagePortfolio,
  onClose,
}: Props & { candidate: Candidate; onClose: () => void }) {
  const [state, action, pending] = useActionState(linkClientAction, null);
  const [form, fields] = useForm({
    id: "link-client",
    lastResult: state?.result,
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: linkClientSchema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, { errors });
  const f = fields as unknown as AnyFields;
  const commercial = f.commercial!.getFieldset() as AnyFields;

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="partyId" value={candidate.partyId} />
      <p className="text-sm text-ink-soft">
        {richFormat(t.linkDialog.body, { name: <strong className="font-semibold text-ink">{candidate.name}</strong> })}
      </p>
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      {state?.existing ? (
        <ExistingClient existing={state.existing} locale={locale} t={t} errors={errors} canManagePortfolio={canManagePortfolio} />
      ) : null}
      <CommercialFields fields={commercial} t={t} consultants={consultants} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onClose} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.linkDialog.submitting : t.linkDialog.submit}</PendingButton>
      </div>
    </form>
  );
}
