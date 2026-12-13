import { describe, expect, it } from "vitest";
import { COUNTRY_CODES, countryOptions, isCountryCode } from "./countries";

describe("países", () => {
  it("só códigos ISO 3166-1 oficiais (os que a API aceita)", () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect(isCountryCode("BR")).toBe(true);
    // Regiões da libphonenumber-js que não são ISO: a API recusaria.
    for (const code of ["AC", "TA", "XK"]) expect(isCountryCode(code)).toBe(false);
  });

  it("Brasil, Itália e Portugal no topo, com o nome no idioma pedido", () => {
    const options = countryOptions("pt");
    expect(options.slice(0, 3).map(({ code }) => code)).toEqual(["BR", "IT", "PT"]);
    expect(options[1]!.name).toBe("Itália");
    expect(countryOptions("it")[1]!.name).toBe("Italia");
  });
});
