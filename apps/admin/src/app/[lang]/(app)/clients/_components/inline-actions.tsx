"use client";

import { buttonClass } from "@repo/ui/dashboard/styles";
import { PendingButton } from "@repo/ui/form";
import { type FormEvent, type ReactNode, useActionState, useTransition } from "react";
import { notifyActionResult } from "./feedback";
import type { ClientAction, ErrorsText } from "./types";

/** Campos ocultos de uma ação (idioma, ids). */
function Hidden({ values }: { values: Record<string, string> }) {
  return (
    <>
      {Object.entries(values).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

/**
 * Envio de uma ação que tira o próprio botão da tela (tornar principal, remover): a página
 * se atualiza junto com o resultado e o componente some antes de receber o estado. Por
 * isso, com JavaScript, a ação é chamada aqui e o snackbar sai assim que ela responde.
 * Sem JavaScript, o `action` do formulário faz o envio comum.
 */
function useSelfRemovingAction(
  action: ClientAction,
  feedback: { okMessage: string; errors: ErrorsText; onOk?: () => void },
) {
  const [, formAction] = useActionState(action, null);
  const [pending, startTransition] = useTransition();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      notifyActionResult(await action(null, data), feedback);
    });
  }
  return { formAction, onSubmit, pending };
}

/** Botão que dispara uma ação sem campos (ex.: tornar principal), com snackbar no fim. */
export function InlineActionButton({
  action,
  hidden,
  label,
  pendingLabel,
  okMessage,
  errors,
  icon,
}: {
  action: ClientAction;
  hidden: Record<string, string>;
  label: string;
  pendingLabel: string;
  okMessage: string;
  errors: ErrorsText;
  icon?: ReactNode;
}) {
  const { formAction, onSubmit, pending } = useSelfRemovingAction(action, { okMessage, errors });
  return (
    <form action={formAction} onSubmit={onSubmit}>
      <Hidden values={hidden} />
      <PendingButton pending={pending} variant="ghost" size="sm" icon={icon}>
        {pending ? pendingLabel : label}
      </PendingButton>
    </form>
  );
}

/** Confirmação dentro de um modal (ex.: remover documento): texto, cancelar e confirmar. */
export function ConfirmForm({
  action,
  hidden,
  body,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  okMessage,
  errors,
  onDone,
}: {
  action: ClientAction;
  hidden: Record<string, string>;
  body: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  cancelLabel: string;
  okMessage: string;
  errors: ErrorsText;
  onDone: () => void;
}) {
  const { formAction, onSubmit, pending } = useSelfRemovingAction(action, {
    okMessage,
    errors,
    onOk: onDone,
  });
  return (
    <form action={formAction} onSubmit={onSubmit}>
      <Hidden values={hidden} />
      <p className="text-sm text-ink-soft">{body}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onDone} className={buttonClass("outline")}>
          {cancelLabel}
        </button>
        <PendingButton pending={pending} variant="danger">
          {pending ? pendingLabel : confirmLabel}
        </PendingButton>
      </div>
    </form>
  );
}
