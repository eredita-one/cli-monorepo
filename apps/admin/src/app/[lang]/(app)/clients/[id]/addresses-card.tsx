"use client";

import { getFormProps, useForm } from "@conform-to/react";
import { parseWithZod } from "@conform-to/zod/v4";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ModalDialog } from "@repo/ui/dialog";
import { PendingButton } from "@repo/ui/form";
import { addressSchema } from "@repo/validation/clients";
import { countryName } from "@repo/validation/countries";
import type { PersonType } from "@repo/validation/tax-identifiers";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { Badge } from "@/components/ui";
import type { ClientAddress, PartySubject } from "@/lib/clients-api";
import { removeAddressAction, saveAddressAction, setPrimaryAddressAction } from "../actions";
import { FormErrorBanner, useActionFeedback } from "../_components/feedback";
import { ConfirmForm, InlineActionButton } from "../_components/inline-actions";
import { AddressFields } from "../_components/sections";
import { SheetCard, SubjectFields, subjectHidden } from "../_components/section-card";
import type { AnyFields, ClientsText, ErrorsText } from "../_components/types";

type Dialog =
  | { kind: "add" }
  | { kind: "edit"; address: ClientAddress }
  | { kind: "remove"; address: ClientAddress };

/** Endereço em linhas, na ordem de uma etiqueta postal. */
export function addressLines(address: ClientAddress, locale: string): string[] {
  const streetLine = [address.street, address.number].filter(Boolean).join(", ");
  return [
    [streetLine, address.complement].filter(Boolean).join(" · "),
    address.district ?? "",
    [address.postalCode, address.city, address.state].filter(Boolean).join(" · "),
    countryName(address.country, locale),
  ].filter(Boolean);
}

/** Endereços da ficha: lista com o principal, adicionar/editar em modal, remover, principal. */
export function AddressesCard({
  subject,
  type,
  addresses,
  locale,
  t,
  errors,
  canEdit,
}: {
  /** De quem são os endereços: o cliente ou a pessoa vinculada. */
  subject: PartySubject;
  type: PersonType;
  addresses: ClientAddress[];
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canEdit: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const hidden = subjectHidden(locale, subject);

  return (
    <SheetCard
      title={t.sections.addresses}
      actions={
        canEdit ? (
          <button type="button" onClick={() => setDialog({ kind: "add" })} className={buttonClass("ghost", "sm")}>
            <Plus aria-hidden />
            {t.actions.addAddress}
          </button>
        ) : undefined
      }
    >
      {addresses.length === 0 ? (
        <p className="text-sm text-ink-faint">{t.hints.noAddresses}</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {addresses.map((address) => (
            <li key={address.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="flex min-w-0 gap-2.5">
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-faint" />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold tracking-[0.06em] text-ink-faint uppercase">
                      {t.addressTypes[address.type]}
                    </span>
                    {address.isPrimary ? (
                      <Badge tone="brand">
                        <Star aria-hidden className="mr-1 size-3 fill-current" />
                        {t.values.primary}
                      </Badge>
                    ) : null}
                  </div>
                  <address className="text-sm leading-relaxed text-ink not-italic">
                    {addressLines(address, locale).map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                </div>
              </div>
              {canEdit ? (
                <div className="flex flex-wrap items-center gap-1">
                  {!address.isPrimary ? (
                    <InlineActionButton
                      action={setPrimaryAddressAction}
                      hidden={{ ...hidden, addressId: address.id }}
                      label={t.actions.makePrimary}
                      pendingLabel={t.actions.makingPrimary}
                      okMessage={t.flash.primaryAddress}
                      errors={errors}
                      icon={<Star aria-hidden />}
                    />
                  ) : null}
                  <button
                    type="button"
                    aria-label={`${t.actions.edit}: ${t.addressTypes[address.type]}`}
                    onClick={() => setDialog({ kind: "edit", address })}
                    className={buttonClass("ghost", "icon")}
                  >
                    <Pencil aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.actions.remove}: ${t.addressTypes[address.type]}`}
                    onClick={() => setDialog({ kind: "remove", address })}
                    className={buttonClass("ghost", "icon")}
                  >
                    <Trash2 aria-hidden />
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ModalDialog
        open={dialog?.kind === "add" || dialog?.kind === "edit"}
        onClose={close}
        title={dialog?.kind === "edit" ? t.dialogs.editAddress : t.dialogs.addAddress}
        closeLabel={t.dialogs.close}
        size="lg"
      >
        {dialog?.kind === "add" || dialog?.kind === "edit" ? (
          <AddressForm
            key={dialog.kind === "edit" ? dialog.address.id : "new"}
            subject={subject}
            address={dialog.kind === "edit" ? dialog.address : undefined}
            defaultType={type === "LEGAL_ENTITY" ? "BUSINESS" : "RESIDENTIAL"}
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
        title={t.dialogs.removeAddress}
        closeLabel={t.dialogs.close}
        size="sm"
      >
        {dialog?.kind === "remove" ? (
          <ConfirmForm
            action={removeAddressAction}
            hidden={{ ...hidden, addressId: dialog.address.id }}
            body={t.dialogs.removeAddressBody}
            confirmLabel={t.actions.remove}
            pendingLabel={t.actions.removing}
            cancelLabel={t.actions.cancel}
            okMessage={t.flash.addressRemoved}
            errors={errors}
            onDone={close}
          />
        ) : null}
      </ModalDialog>
    </SheetCard>
  );
}

function AddressForm({
  subject,
  address,
  defaultType,
  locale,
  t,
  errors,
  onDone,
}: {
  subject: PartySubject;
  address?: ClientAddress;
  defaultType: "RESIDENTIAL" | "BUSINESS";
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveAddressAction, null);
  const [form, fields] = useForm({
    id: address ? `address-${address.id}` : "address-new",
    lastResult: state?.result,
    defaultValue: address
      ? Object.fromEntries(
          Object.entries(address)
            .filter(([key]) => key !== "id" && key !== "isPrimary")
            .map(([key, value]) => [key, value ?? undefined]),
        )
      : { type: defaultType },
    shouldValidate: "onBlur",
    shouldRevalidate: "onInput",
    onValidate: ({ formData }) => parseWithZod(formData, { schema: addressSchema }),
    onSubmit(event, { formData }) {
      event.preventDefault();
      startTransition(() => action(formData));
    },
  });
  useActionFeedback(state, {
    okMessage: address ? t.flash.addressSaved : t.flash.addressAdded,
    onOk: onDone,
    errors,
  });

  return (
    <form {...getFormProps(form)} action={action} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <SubjectFields subject={subject} />
      {address ? <input type="hidden" name="addressId" value={address.id} /> : null}
      <FormErrorBanner state={state} hasFieldErrors={Object.keys(form.allErrors).length > 0} t={t} errors={errors} />
      <AddressFields fields={fields as unknown as AnyFields} t={t} locale={locale} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft pt-3">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {t.actions.cancel}
        </button>
        <PendingButton pending={pending}>{pending ? t.actions.saving : t.actions.save}</PendingButton>
      </div>
    </form>
  );
}
