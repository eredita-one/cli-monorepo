import { parsePhoneNumberFromString } from "libphonenumber-js";

/** `+5511912345678` → `+55 11 91234 5678` (formato internacional). O valor cru, se não der. */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}
