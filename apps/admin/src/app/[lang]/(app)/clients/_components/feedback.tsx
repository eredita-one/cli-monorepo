"use client";

import { format } from "@repo/i18n/format";
import { toast } from "@repo/ui/toaster";
import { AlertCircle } from "lucide-react";
import { useEffect, useEffectEvent } from "react";
import type { ClientFormState, ClientsText, ErrorsText } from "./types";

/** Mensagem de um código de erro da API, com os valores de `details` (ex.: `{name}`). */
export function apiErrorMessage(errors: ErrorsText, code: string, details?: unknown): string {
  const messages: Record<string, string> = errors;
  const values = Object.fromEntries(
    Object.entries((details ?? {}) as Record<string, unknown>).filter(
      (entry): entry is [string, string | number] =>
        typeof entry[1] === "string" || typeof entry[1] === "number",
    ),
  );
  // `PARTY_RELATIONSHIP_LIMIT` tem um texto para cada `details.reason` (`parents`, `grandparents`, `currentUnion`).
  const reason = typeof values.reason === "string" ? `${code}_${values.reason}` : code;
  return format(messages[reason] ?? messages[code] ?? errors.UNKNOWN, values);
}

type FeedbackOptions = { okMessage?: string; onOk?: () => void; errors: ErrorsText };

/**
 * Retorno de uma ação: sucesso vira snackbar (e `onOk`, ex.: fechar a edição); erro geral
 * vira snackbar de erro. Erro de campo fica embaixo do campo. Função comum (não hook): o
 * snackbar é global, então funciona mesmo que quem disparou já tenha saído da tela.
 */
export function notifyActionResult(
  state: ClientFormState,
  { okMessage, onOk, errors }: FeedbackOptions,
) {
  if (state?.ok) {
    if (okMessage) toast.success(okMessage);
    onOk?.();
  } else if (state?.error) {
    toast.error(apiErrorMessage(errors, state.error.code, state.error.details));
  }
}

/** `notifyActionResult` a cada novo estado de um `useActionState`. */
export function useActionFeedback(state: ClientFormState, options: FeedbackOptions) {
  const handle = useEffectEvent((current: ClientFormState) =>
    notifyActionResult(current, options),
  );
  useEffect(() => {
    handle(state);
  }, [state]);
}

/** Aviso no topo do formulário: o erro geral ou "confira os campos destacados". */
export function FormErrorBanner({
  state,
  hasFieldErrors,
  t,
  errors,
}: {
  state: ClientFormState;
  hasFieldErrors: boolean;
  t: ClientsText;
  errors: ErrorsText;
}) {
  const message = state?.error
    ? apiErrorMessage(errors, state.error.code, state.error.details)
    : hasFieldErrors
      ? t.formError
      : null;
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {message}
    </p>
  );
}
