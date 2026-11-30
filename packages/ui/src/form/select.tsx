"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { fieldBoxClass } from "./field";
import { usePortalContainer } from "./portal-container";

export type SelectOption = { value: string; label: string };
export type SelectGroup = { label: string; options: readonly SelectOption[] };

/**
 * Seleção no padrão do painel (Base UI Select). O valor vai no formulário num campo
 * oculto com o `name` dado; com `emptyLabel`, há uma opção que deixa o campo vazio.
 * Com `groups`, as opções aparecem agrupadas sob um título (no lugar de `options`).
 */
export function SelectField({
  id,
  name,
  options = [],
  groups,
  defaultValue,
  onValueChange,
  placeholder,
  emptyLabel,
  invalid,
  disabled,
  describedBy,
}: {
  id: string;
  name: string;
  options?: readonly SelectOption[];
  groups?: readonly SelectGroup[];
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  placeholder?: string;
  /** Texto da opção vazia ("Não informado"). Sem ele, não dá para voltar ao vazio. */
  emptyLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  const container = usePortalContainer();
  const flat = groups ? groups.flatMap((group) => group.options) : options;
  const items: { value: string | null; label: string }[] = emptyLabel
    ? [{ value: null, label: emptyLabel }, ...flat]
    : [...flat];
  const renderItem = (item: { value: string | null; label: string }) => (
    <Select.Item
      key={item.value ?? ""}
      value={item.value}
      className="grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 px-3 py-1.5 outline-none select-none data-highlighted:bg-brand-50 data-highlighted:text-brand-900"
    >
      <Select.ItemIndicator className="col-start-1 text-brand-700">
        <Check aria-hidden className="size-3.5" />
      </Select.ItemIndicator>
      <Select.ItemText className={`col-start-2 ${item.value === null ? "text-ink-muted" : ""}`}>
        {item.label}
      </Select.ItemText>
    </Select.Item>
  );

  return (
    <Select.Root
      items={items}
      name={name}
      defaultValue={defaultValue || null}
      onValueChange={(value: string | null) => onValueChange?.(value)}
      disabled={disabled}
      modal={false}
    >
      <Select.Trigger
        id={id}
        // Use dentro de <Field id={id}>: o rótulo dele tem o id `${id}-label`, que continua
        // dando nome ao campo mesmo com a lista aberta escondendo o resto da página.
        aria-labelledby={`${id}-label`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={`${fieldBoxClass(invalid, disabled)} h-[38px] justify-between gap-2 text-left outline-none`}
      >
        <Select.Value
          placeholder={placeholder}
          className="truncate data-placeholder:text-ink-faint"
        />
        <Select.Icon className="text-ink-faint">
          <ChevronsUpDown aria-hidden className="size-4" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={container}>
        <Select.Positioner sideOffset={4} alignItemWithTrigger={false} className="z-[70] outline-none">
          <Select.Popup className="min-w-[var(--anchor-width)] overflow-hidden rounded-lg border border-line bg-white text-sm text-ink shadow-[0_16px_38px_rgb(16_44_32/0.12)] outline-none">
            <Select.List className="max-h-[min(18rem,var(--available-height))] overflow-y-auto py-1">
              {groups ? (
                <>
                  {emptyLabel ? renderItem(items[0]!) : null}
                  {groups.map((group) => (
                    <Select.Group key={group.label} className="py-0.5">
                      <Select.GroupLabel className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.06em] text-ink-faint uppercase select-none">
                        {group.label}
                      </Select.GroupLabel>
                      {group.options.map(renderItem)}
                    </Select.Group>
                  ))}
                </>
              ) : (
                items.map(renderItem)
              )}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
