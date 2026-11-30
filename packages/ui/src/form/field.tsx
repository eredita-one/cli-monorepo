import { Loader2, Lock } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonClass, inputClass } from "../dashboard/styles";

// Peças dos formulários do painel. Sem estado: servem a Server e a Client Components.

/** Borda do campo, vermelha quando há erro. */
export function fieldClass(invalid?: boolean) {
  return invalid
    ? `${inputClass} border-red-300 focus:border-red-500 focus:ring-red-500/10`
    : inputClass;
}

/** Caixa com a mesma aparência do campo, para componentes compostos (telefone, busca). */
export function fieldBoxClass(invalid?: boolean, disabled?: boolean) {
  return `flex w-full items-center rounded-lg border bg-white px-3 text-sm text-ink shadow-xs focus-within:ring-3 ${
    invalid
      ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/10"
      : "border-line focus-within:border-brand-600 focus-within:ring-brand-600/10"
  } ${disabled ? "bg-[#f6f8f6] text-ink-faint" : ""}`;
}

/**
 * Rótulo, campo e, embaixo, o erro (ou a dica). O erro usa o id `${id}-error`, o mesmo que
 * o Conform põe no `aria-describedby` do campo.
 */
export function Field({
  id,
  label,
  error,
  hint,
  required,
  className = "",
  children,
}: {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-soft">
        {/* O id fica só no texto (sem o asterisco): os campos compostos (país, select) o
            apontam com aria-labelledby, que vale mesmo quando o popup aberto esconde o
            resto da página dos leitores de tela. */}
        <span id={`${id}-label`}>{label}</span>
        {required ? (
          <span aria-hidden className="ml-0.5 text-red-600">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Campo que a pessoa não pode ver nem alterar (dado sensível sem permissão). */
export function RestrictedValue({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-[#f6f8f6] px-2 py-1 text-xs font-medium text-ink-muted">
      <Lock aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}

/** Ícone girando, para "carregando" dentro de botões e textos. */
export function Spinner({ className = "size-4" }: { className?: string }) {
  return <Loader2 aria-hidden className={`${className} animate-spin`} />;
}

/**
 * Botão que mostra o ícone girando e fica ocupado (`aria-busy`) enquanto a ação roda.
 * Vale para enviar formulário e para ações soltas.
 */
export function PendingButton({
  pending,
  variant = "primary",
  size = "md",
  icon,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pending?: boolean;
  variant?: Parameters<typeof buttonClass>[0];
  size?: Parameters<typeof buttonClass>[1];
  /** Ícone normal; durante a ação, dá lugar ao ícone girando. */
  icon?: ReactNode;
}) {
  return (
    <button
      type="submit"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={`${buttonClass(variant, size)} disabled:cursor-wait ${className}`}
    >
      {pending ? <Spinner /> : icon}
      {children}
    </button>
  );
}
