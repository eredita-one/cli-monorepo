/**
 * Código postal: validação e normalização. MESMA regra da API
 * (`api-backend/src/modules/people/domain/value-objects/postal-code.ts`).
 */


/**
 * Código postal conforme o país do endereço: CEP do Brasil (`00000-000`), CAP da Itália
 * (5 dígitos) e, nos demais países, até 12 letras, números, espaço e hífen.
 */
export function normalizePostalCode(value: string, country: string): string | null {
  const code = value.trim().toUpperCase();
  if (country === "BR") {
    const cep = code.replace(/[\s.-]/g, "");
    return /^\d{8}$/.test(cep) ? `${cep.slice(0, 5)}-${cep.slice(5)}` : null;
  }
  if (country === "IT") return /^\d{5}$/.test(code) ? code : null;
  return /^[0-9A-Z](?:[0-9A-Z -]{0,10}[0-9A-Z])?$/.test(code) ? code : null;
}
