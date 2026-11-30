"use client";

import { getCountries } from "libphonenumber-js";
import { useMemo, useState } from "react";
import PhoneInput, { type Country, type Labels } from "react-phone-number-input";
import flags from "react-phone-number-input/flags";
import { fieldBoxClass } from "./field";

/** Nomes dos países do seletor de DDI no idioma da página (sem traduzir à mão). */
function countryLabels(locale: string, extra: { country: string; international: string }): Labels {
  const names = new Intl.DisplayNames([locale], { type: "region" });
  const labels: Record<string, string> = {
    ZZ: extra.international,
    country: extra.country,
  };
  for (const code of getCountries()) labels[code] = names.of(code) ?? code;
  return labels as Labels;
}

/**
 * Telefone com seletor de país (bandeira e DDI). O que vai no formulário é o número no
 * formato internacional E.164 (`+5511912345678`), num campo oculto com o `name` dado.
 * As bandeiras vêm do próprio pacote (nada é baixado de fora).
 */
export function PhoneField({
  id,
  name,
  defaultValue,
  defaultCountry = "BR",
  locale,
  labels,
  invalid,
  disabled,
  describedBy,
}: {
  id: string;
  name: string;
  /** E.164 ou vazio. */
  defaultValue?: string | null;
  defaultCountry?: Country;
  locale: string;
  labels: { country: string; international: string };
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  const [value, setValue] = useState<string | undefined>(defaultValue || undefined);
  const countryNames = useMemo(() => countryLabels(locale, labels), [locale, labels]);

  return (
    <>
      <PhoneInput
        id={id}
        value={value}
        onChange={setValue}
        defaultCountry={defaultCountry}
        flags={flags}
        labels={countryNames}
        disabled={disabled}
        countrySelectProps={{ "aria-label": labels.country }}
        numberInputProps={{
          "aria-invalid": invalid || undefined,
          "aria-describedby": describedBy,
          className: "h-9 text-sm text-ink placeholder:text-ink-faint",
        }}
        className={`${fieldBoxClass(invalid, disabled)} h-[38px]`}
      />
      <input type="hidden" name={name} value={value ?? ""} />
    </>
  );
}
