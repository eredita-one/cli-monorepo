"use client";

import { Combobox } from "@base-ui/react/combobox";
import { countryOptions } from "@repo/validation/countries";
import { Check, ChevronDown, X } from "lucide-react";
import { useMemo } from "react";
import { fieldBoxClass } from "./field";
import { usePortalContainer } from "./portal-container";

type Item = { value: string; label: string };

/**
 * Seletor de país com busca (Base UI Combobox). Só códigos ISO 3166-1 oficiais (os que a
 * API aceita), com o nome no idioma da página e Brasil, Itália e Portugal no topo. O
 * código vai no formulário num campo oculto com o `name` dado.
 *
 * Use dentro de `<Field id={id}>`: o nome acessível vem do rótulo dele (`${id}-label`).
 */
export function CountrySelect({
  id,
  name,
  locale,
  defaultValue,
  onValueChange,
  placeholder,
  labels,
  invalid,
  disabled,
  describedBy,
  clearable = true,
}: {
  id: string;
  name: string;
  locale: string;
  /** Código ISO-2 ou vazio. */
  defaultValue?: string | null;
  onValueChange?: (code: string | null) => void;
  placeholder?: string;
  labels: { empty: string; open: string; clear: string };
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  /** Mostra o "x" que limpa a escolha (desligue nos campos obrigatórios). */
  clearable?: boolean;
}) {
  const items = useMemo<Item[]>(
    () => countryOptions(locale).map(({ code, name: label }) => ({ value: code, label })),
    [locale],
  );
  const initial = items.find((item) => item.value === defaultValue) ?? null;
  const container = usePortalContainer();

  return (
    <Combobox.Root
      items={items}
      name={name}
      defaultValue={initial}
      onValueChange={(item: Item | null) => onValueChange?.(item?.value ?? null)}
      disabled={disabled}
      locale={locale}
      autoHighlight
    >
      <Combobox.InputGroup className={`${fieldBoxClass(invalid, disabled)} h-[38px] gap-1 pr-1.5`}>
        <Combobox.Input
          id={id}
          // Com a lista aberta, o Base UI esconde o resto da página dos leitores de tela,
          // inclusive o <label>: o aria-labelledby mantém o nome do campo ("País").
          aria-labelledby={`${id}-label`}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint"
        />
        {clearable ? (
          <Combobox.Clear
            aria-label={labels.clear}
            className="grid size-6 place-items-center rounded text-ink-faint hover:bg-canvas hover:text-ink"
          >
            <X aria-hidden className="size-3.5" />
          </Combobox.Clear>
        ) : null}
        <Combobox.Trigger
          aria-label={labels.open}
          className="grid size-6 place-items-center rounded text-ink-faint hover:bg-canvas hover:text-ink"
        >
          <ChevronDown aria-hidden className="size-4" />
        </Combobox.Trigger>
      </Combobox.InputGroup>

      <Combobox.Portal container={container}>
        <Combobox.Positioner sideOffset={4} className="z-[70] outline-none">
          <Combobox.Popup className="w-[var(--anchor-width)] max-w-[var(--available-width)] overflow-hidden rounded-lg border border-line bg-white text-sm text-ink shadow-[0_16px_38px_rgb(16_44_32/0.12)]">
            <Combobox.Empty className="px-3 py-2.5 text-[13px] text-ink-muted empty:hidden">
              {labels.empty}
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(16rem,var(--available-height))] overflow-y-auto overscroll-contain py-1 outline-none data-empty:p-0">
              {(item: Item) => (
                <Combobox.Item
                  key={item.value}
                  value={item}
                  className="grid cursor-pointer grid-cols-[1rem_1fr_auto] items-center gap-2 px-3 py-1.5 outline-none select-none data-highlighted:bg-brand-50 data-highlighted:text-brand-900"
                >
                  <Combobox.ItemIndicator className="col-start-1 text-brand-700">
                    <Check aria-hidden className="size-3.5" />
                  </Combobox.ItemIndicator>
                  <span className="col-start-2 truncate">{item.label}</span>
                  <span className="col-start-3 text-xs text-ink-faint">{item.value}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
