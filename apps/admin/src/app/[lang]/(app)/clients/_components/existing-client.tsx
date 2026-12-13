"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { PendingButton } from "@repo/ui/form";
import { RotateCcw, UserCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import type { ExistingClient as Existing } from "@/lib/clients-api";
import { reactivateClientAction } from "../actions";
import { useActionFeedback } from "./feedback";
import type { ClientsText, ErrorsText } from "./types";

/**
 * Aviso de `CLIENT_ALREADY_EXISTS`: a pessoa já é cliente. Mostra número e situação, leva à
 * ficha e, se o cliente está inativo e o usuário gerencia a carteira, oferece reativar (e
 * abre a ficha em seguida). Nada é sobrescrito. `bare`: sem título (dentro de um diálogo).
 */
export function ExistingClient({
  existing,
  locale,
  t,
  errors,
  canManagePortfolio,
  bare = false,
}: {
  existing: Existing;
  locale: string;
  t: ClientsText;
  errors: ErrorsText;
  canManagePortfolio: boolean;
  bare?: boolean;
}) {
  const [state, action, pending] = useActionState(reactivateClientAction, null);
  useActionFeedback(state, { errors });
  const inactive = existing.status === "INACTIVE";
  const known = existing.number && existing.status;

  return (
    <div role="status" className={bare ? "space-y-3" : "space-y-3 rounded-lg border border-gold-200 bg-gold-50 px-4 py-3"}>
      {bare ? null : (
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <UserCheck aria-hidden className="size-4 text-gold-600" />
          {t.existing.title}
        </p>
      )}
      <p className="text-sm text-ink-soft">
        {known
          ? format(t.existing.body, { number: existing.number!, status: t.statuses[existing.status!] })
          : t.existing.bodyUnknown}
      </p>
      {inactive && canManagePortfolio ? <p className="text-xs text-ink-muted">{t.existing.inactiveHint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {existing.clientId ? (
          <Link href={`/${locale}/clients/${existing.clientId}`} className={buttonClass("primary", "sm")}>
            {t.existing.open}
          </Link>
        ) : null}
        {inactive && canManagePortfolio && existing.clientId ? (
          <form action={action}>
            <input type="hidden" name="lang" value={locale} />
            <input type="hidden" name="clientId" value={existing.clientId} />
            <input type="hidden" name="open" value="1" />
            <PendingButton pending={pending} variant="outline" size="sm" icon={<RotateCcw aria-hidden />}>
              {pending ? t.existing.reactivating : t.existing.reactivate}
            </PendingButton>
          </form>
        ) : null}
      </div>
    </div>
  );
}
