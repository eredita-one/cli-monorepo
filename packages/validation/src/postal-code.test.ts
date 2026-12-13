import { describe, expect, it } from "vitest";
import { normalizePostalCode } from "./postal-code";

describe("código postal", () => {
  it("CEP do Brasil: 8 dígitos, com hífen", () => {
    expect(normalizePostalCode("01310100", "BR")).toBe("01310-100");
    expect(normalizePostalCode("01310-100", "BR")).toBe("01310-100");
    expect(normalizePostalCode("1310-100", "BR")).toBeNull();
  });

  it("CAP da Itália: 5 dígitos", () => {
    expect(normalizePostalCode("10015", "IT")).toBe("10015");
    expect(normalizePostalCode("1001", "IT")).toBeNull();
    expect(normalizePostalCode("10015-000", "IT")).toBeNull();
  });

  it("outros países: letras, números, espaço e hífen", () => {
    expect(normalizePostalCode("sw1a 1aa", "GB")).toBe("SW1A 1AA");
    expect(normalizePostalCode("1000-001", "PT")).toBe("1000-001");
    expect(normalizePostalCode("#123", "PT")).toBeNull();
  });
});
