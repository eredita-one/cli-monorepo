import { lang } from "next/root-params";
import type { Locale } from "@repo/i18n/config";
import { createDictionaryLoader } from "@repo/i18n/server";
import type { Dictionary } from "./types";

const DICTIONARIES: Record<Locale, () => Promise<Dictionary>> = {
  it: () => import("./dictionaries/it.json").then((module) => module.default),
  pt: () => import("./dictionaries/pt.json").then((module) => module.default),
  es: () => import("./dictionaries/es.json").then((module) => module.default),
  en: () => import("./dictionaries/en.json").then((module) => module.default),
};

/** Idioma e dicionário da rota atual. Só funcionam em Server Components. */
export const { getLocale, getDictionary } = createDictionaryLoader<Dictionary>({
  rootLocale: lang,
  dictionaries: DICTIONARIES,
});

/**
 * Dicionário de um idioma dado. Para Server Actions (o `next/root-params` não funciona
 * nelas): o idioma vem do formulário (`localeOf`).
 */
export function loadDictionary(locale: Locale): Promise<Dictionary> {
  return DICTIONARIES[locale]();
}
