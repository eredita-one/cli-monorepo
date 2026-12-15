"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { countryName } from "@repo/validation/countries";
import { APPLICABLE_DETAIL_FIELDS } from "@repo/validation/relationships";
import type { PersonType } from "@repo/validation/tax-identifiers";
import { Building2, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui";
import type { Relationship } from "@/lib/clients-api";
import { removeRelationshipAction } from "../../actions";
import { formatCivilDate } from "../../_components/format";
import { relationLabel } from "../../_components/relation-label";
import { ConfirmForm } from "../../_components/inline-actions";
import { SheetCard } from "../../_components/section-card";
import { StatusBadge } from "../../_components/status-badge";
import type { ClientsText, ErrorsText } from "../../_components/types";
import { AddRelationshipForm } from "./add-relationship-form";
import { EditRelationshipForm } from "./relationship-details-fields";
import { groupRelationships } from "./relationship-groups";

type Dialog = { kind: "add" } | { kind: "edit"; id: string } | { kind: "remove"; id: string };

/**
 * Aba "Relações": as pessoas ligadas ao cliente (pais, filhos, cônjuge, tutela, representação),
 * agrupadas pelo vínculo visto do lado do cliente. Cada linha abre a pessoa vinculada; se ela
 * também é cliente, mostra o número e leva à ficha dela. Adicionar, editar os dados e remover
 * conforme as permissões.
 */
export function RelationshipsBrowser({
  clientId,
  clientType,
  clientPartyId,
  relationships,
  locale,
  t,
  errors,
  canAdd,
  canManage,
  canChangeSensitive,
}: {
  clientId: string;
  clientType: PersonType;
  clientPartyId: string;
  relationships: Relationship[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  /** Criar relação (gerenciar relações + editar clientes). */
  canAdd: boolean;
  /** Alterar e remover relações. */
  canManage: boolean;
  canChangeSensitive: boolean;
}) {
  const r = t.relationships;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const groups = groupRelationships(relationships);
  const current = dialog && "id" in dialog ? relationships.find((item) => item.id === dialog.id) : undefined;

  return (
    <SheetCard
      title={r.title}
      actions={
        canAdd ? (
          <button type="button" onClick={() => setDialog({ kind: "add" })} className={buttonClass("outline", "sm")}>
            <Plus aria-hidden />
            {r.add}
          </button>
        ) : undefined
      }
    >
      {groups.length === 0 ? (
        <div className="rounded-lg border border-line-soft bg-[#f8faf8] px-4 py-3">
          <p className="text-sm font-medium text-ink">{r.empty}</p>
          <p className="text-xs text-ink-muted">{r.emptyHint}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`relationships-${group.key}`}>
              <h3
                id={`relationships-${group.key}`}
                className="mb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-faint uppercase"
              >
                {r.groups[group.key]}
              </h3>
              <ul className="divide-y divide-line-soft">
                {group.items.map((item) => (
                  <RelationshipRow
                    key={item.id}
                    item={item}
                    clientId={clientId}
                    locale={locale}
                    t={t}
                    canManage={canManage}
                    onEdit={() => setDialog({ kind: "edit", id: item.id })}
                    onRemove={() => setDialog({ kind: "remove", id: item.id })}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ModalDialog open={dialog?.kind === "add"} onClose={close} title={r.dialogs.add} closeLabel={t.dialogs.close} size="lg">
        {dialog?.kind === "add" ? (
          <AddRelationshipForm
            clientId={clientId}
            clientType={clientType}
            clientPartyId={clientPartyId}
            locale={locale}
            t={t}
            errors={errors}
            canChangeSensitive={canChangeSensitive}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog open={dialog?.kind === "edit"} onClose={close} title={r.dialogs.edit} closeLabel={t.dialogs.close}>
        {dialog?.kind === "edit" && current ? (
          <EditRelationshipForm
            key={current.id}
            clientId={clientId}
            relationship={current}
            locale={locale}
            t={t}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>

      <ModalDialog open={dialog?.kind === "remove"} onClose={close} title={r.dialogs.remove} closeLabel={t.dialogs.close} size="sm">
        {dialog?.kind === "remove" && current ? (
          <ConfirmForm
            action={removeRelationshipAction}
            hidden={{ lang: locale, clientId, relationshipId: current.id }}
            body={format(r.dialogs.removeBody, { name: current.party.name, relation: relationLabel(t, current.relation, current.party.sex) })}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={t.flash.relationshipRemoved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>
    </SheetCard>
  );
}

/** Período da relação: "dal X al Y", "dal X" ou "fino al Y". */
function periodOf(item: Relationship, locale: string, t: ClientsText): string | null {
  const start = formatCivilDate(locale, item.details.startDate);
  const end = formatCivilDate(locale, item.details.endDate);
  const v = t.relationships.values;
  if (start && end) return format(v.period, { start, end });
  if (start) return format(v.since, { date: start });
  if (end) return format(v.until, { date: end });
  return null;
}

function RelationshipRow({
  item,
  clientId,
  locale,
  t,
  canManage,
  onEdit,
  onRemove,
}: {
  item: Relationship;
  clientId: string;
  locale: string;
  t: ClientsText;
  canManage: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const r = t.relationships;
  const { party, details } = item;
  const Icon = party.type === "NATURAL_PERSON" ? UserRound : Building2;
  const born = formatCivilDate(locale, party.birthDate);
  const lines = [
    details.unionType ? r.unionTypes[details.unionType] : null,
    details.propertyRegime ? t.propertyRegimes[details.propertyRegime] : null,
    details.country ? countryName(details.country, locale) : null,
    periodOf(item, locale, t),
  ].filter(Boolean);
  const editable = APPLICABLE_DETAIL_FIELDS[item.type].length > 0;

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-2 last:pb-0">
      <div className="flex min-w-0 gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf4ef] text-brand-700 [&_svg]:size-4">
          <Icon aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/clients/${clientId}/relationships/${item.id}`}
              aria-label={format(r.actions.open, { name: party.name })}
              className="text-[15px] font-semibold break-words text-ink hover:text-brand-800 hover:underline"
            >
              {party.name}
            </Link>
            <Badge tone="brand">{relationLabel(t, item.relation, item.party.sex)}</Badge>
            {item.current ? null : <Badge>{r.values.ended}</Badge>}
          </p>
          {born ? <p className="text-xs text-ink-muted">{format(r.values.born, { date: born })}</p> : null}
          {lines.length > 0 ? <p className="text-[13px] text-ink-soft">{lines.join(" · ")}</p> : null}
          {details.description ? (
            <p className="text-[13px] break-words text-ink-soft">
              <span className="text-ink-muted">{r.fields.description}: </span>
              {details.description}
            </p>
          ) : null}
          {item.client ? (
            <p className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-ink-soft">
              <span className="font-mono">{format(r.client.number, { number: item.client.number })}</span>
              <StatusBadge status={item.client.status} t={t} />
              <Link href={`/${locale}/clients/${item.client.id}`} className="font-medium text-brand-700 hover:underline">
                {r.client.open}
              </Link>
            </p>
          ) : null}
        </div>
      </div>
      {canManage ? (
        <div className="flex items-center gap-1">
          {editable ? (
            <button
              type="button"
              aria-label={format(r.actions.edit, { name: party.name })}
              title={t.actions.edit}
              onClick={onEdit}
              className={buttonClass("ghost", "icon")}
            >
              <Pencil aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            aria-label={format(r.actions.remove, { name: party.name })}
            title={t.actions.remove}
            onClick={onRemove}
            className={buttonClass("ghost", "icon")}
          >
            <Trash2 aria-hidden />
          </button>
        </div>
      ) : null}
    </li>
  );
}
