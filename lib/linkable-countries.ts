/**
 * ISO alpha-2 country codes supported by Dots for linking bank accounts.
 * Must match backend dots.service.ts ALPHA2_TO_DIAL_CODE.
 * phonePlaceholder: E.164 format example for the Phone (optional) field.
 */
export const LINKABLE_COUNTRY_CODES = [
  { code: "US", name: "United States", dialCode: "1", phonePlaceholder: "+1 234 567 8900" },
  { code: "CA", name: "Canada", dialCode: "1", phonePlaceholder: "+1 234 567 8900" },
  { code: "PR", name: "Puerto Rico", dialCode: "1", phonePlaceholder: "+1 234 567 8900" },
  { code: "GB", name: "United Kingdom", dialCode: "44", phonePlaceholder: "+44 7700 900123" },
  { code: "DE", name: "Germany", dialCode: "49", phonePlaceholder: "+49 151 23456789" },
  { code: "FR", name: "France", dialCode: "33", phonePlaceholder: "+33 6 12 34 56 78" },
  { code: "IN", name: "India", dialCode: "91", phonePlaceholder: "+91 98765 43210" },
  { code: "AU", name: "Australia", dialCode: "61", phonePlaceholder: "+61 412 345 678" },
  { code: "JP", name: "Japan", dialCode: "81", phonePlaceholder: "+81 90 1234 5678" },
  { code: "CN", name: "China", dialCode: "86", phonePlaceholder: "+86 138 1234 5678" },
  { code: "BR", name: "Brazil", dialCode: "55", phonePlaceholder: "+55 11 98765 4321" },
  { code: "MX", name: "Mexico", dialCode: "52", phonePlaceholder: "+52 55 1234 5678" },
  { code: "ES", name: "Spain", dialCode: "34", phonePlaceholder: "+34 612 345 678" },
  { code: "IT", name: "Italy", dialCode: "39", phonePlaceholder: "+39 312 345 6789" },
  { code: "NL", name: "Netherlands", dialCode: "31", phonePlaceholder: "+31 6 12345678" },
  { code: "PL", name: "Poland", dialCode: "48", phonePlaceholder: "+48 123 456 789" },
  { code: "SE", name: "Sweden", dialCode: "46", phonePlaceholder: "+46 70 123 45 67" },
  { code: "BE", name: "Belgium", dialCode: "32", phonePlaceholder: "+32 471 23 45 67" },
  { code: "AT", name: "Austria", dialCode: "43", phonePlaceholder: "+43 664 123456" },
  { code: "CH", name: "Switzerland", dialCode: "41", phonePlaceholder: "+41 79 123 45 67" },
  { code: "IE", name: "Ireland", dialCode: "353", phonePlaceholder: "+353 85 123 4567" },
  { code: "NZ", name: "New Zealand", dialCode: "64", phonePlaceholder: "+64 21 123 4567" },
  { code: "SG", name: "Singapore", dialCode: "65", phonePlaceholder: "+65 8123 4567" },
  { code: "HK", name: "Hong Kong", dialCode: "852", phonePlaceholder: "+852 9123 4567" },
  { code: "KR", name: "South Korea", dialCode: "82", phonePlaceholder: "+82 10 1234 5678" },
  { code: "ZA", name: "South Africa", dialCode: "27", phonePlaceholder: "+27 82 123 4567" },
  { code: "NG", name: "Nigeria", dialCode: "234", phonePlaceholder: "+234 801 234 5678" },
  { code: "EG", name: "Egypt", dialCode: "20", phonePlaceholder: "+20 100 123 4567" },
  { code: "KE", name: "Kenya", dialCode: "254", phonePlaceholder: "+254 712 345678" },
  { code: "AE", name: "United Arab Emirates", dialCode: "971", phonePlaceholder: "+971 50 123 4567" },
  { code: "SA", name: "Saudi Arabia", dialCode: "966", phonePlaceholder: "+966 50 123 4567" },
  { code: "IL", name: "Israel", dialCode: "972", phonePlaceholder: "+972 50 123 4567" },
  { code: "TR", name: "Turkey", dialCode: "90", phonePlaceholder: "+90 532 123 4567" },
  { code: "RU", name: "Russia", dialCode: "7", phonePlaceholder: "+7 912 345 6789" },
  { code: "PH", name: "Philippines", dialCode: "63", phonePlaceholder: "+63 917 123 4567" },
  { code: "ID", name: "Indonesia", dialCode: "62", phonePlaceholder: "+62 812 3456 7890" },
  { code: "MY", name: "Malaysia", dialCode: "60", phonePlaceholder: "+60 12 345 6789" },
  { code: "TH", name: "Thailand", dialCode: "66", phonePlaceholder: "+66 81 234 5678" },
  { code: "VN", name: "Vietnam", dialCode: "84", phonePlaceholder: "+84 91 234 5678" },
  { code: "PK", name: "Pakistan", dialCode: "92", phonePlaceholder: "+92 300 1234567" },
  { code: "BD", name: "Bangladesh", dialCode: "880", phonePlaceholder: "+880 1712 345678" },
  { code: "AR", name: "Argentina", dialCode: "54", phonePlaceholder: "+54 11 1234 5678" },
  { code: "CL", name: "Chile", dialCode: "56", phonePlaceholder: "+56 9 1234 5678" },
  { code: "CO", name: "Colombia", dialCode: "57", phonePlaceholder: "+57 300 123 4567" },
  { code: "PE", name: "Peru", dialCode: "51", phonePlaceholder: "+51 987 654 321" },
  { code: "VE", name: "Venezuela", dialCode: "58", phonePlaceholder: "+58 412 123 4567" },
  { code: "GR", name: "Greece", dialCode: "30", phonePlaceholder: "+30 691 234 5678" },
  { code: "PT", name: "Portugal", dialCode: "351", phonePlaceholder: "+351 91 123 4567" },
  { code: "RO", name: "Romania", dialCode: "40", phonePlaceholder: "+40 721 123 456" },
  { code: "CZ", name: "Czech Republic", dialCode: "420", phonePlaceholder: "+420 731 123 456" },
  { code: "HU", name: "Hungary", dialCode: "36", phonePlaceholder: "+36 20 123 4567" },
  { code: "FI", name: "Finland", dialCode: "358", phonePlaceholder: "+358 40 123 4567" },
  { code: "NO", name: "Norway", dialCode: "47", phonePlaceholder: "+47 406 12 345" },
  { code: "DK", name: "Denmark", dialCode: "45", phonePlaceholder: "+45 20 12 34 56" },
  { code: "LU", name: "Luxembourg", dialCode: "352", phonePlaceholder: "+352 661 123 456" },
  { code: "EE", name: "Estonia", dialCode: "372", phonePlaceholder: "+372 5123 4567" },
  { code: "LV", name: "Latvia", dialCode: "371", phonePlaceholder: "+371 2123 4567" },
  { code: "LT", name: "Lithuania", dialCode: "370", phonePlaceholder: "+370 612 34567" },
  { code: "SK", name: "Slovakia", dialCode: "421", phonePlaceholder: "+421 912 123 456" },
  { code: "SI", name: "Slovenia", dialCode: "386", phonePlaceholder: "+386 41 123 456" },
  { code: "HR", name: "Croatia", dialCode: "385", phonePlaceholder: "+385 91 123 4567" },
  { code: "BG", name: "Bulgaria", dialCode: "359", phonePlaceholder: "+359 87 123 4567" },
  { code: "UA", name: "Ukraine", dialCode: "380", phonePlaceholder: "+380 67 123 4567" },
] as const;

/** Foreign tax ID placeholder/format hint by country (for W-8BEN). */
const FOREIGN_TAX_ID_BY_COUNTRY: Record<string, string> = {
  CA: "9-digit SIN (e.g. 123-456-789)",
  GB: "NINO (e.g. AB123456C)",
  AU: "9-digit TFN (e.g. 123 456 789)",
  DE: "11-digit Tax ID (e.g. 12 345 678 901)",
  IN: "PAN (e.g. ABCDE1234F)",
  FR: "13-digit Numéro fiscal",
  JP: "My Number (12 digits)",
  CN: "18-digit ID number",
  BR: "CPF (11 digits) or CNPJ (14 digits)",
  MX: "RFC or CURP",
  ES: "NIF/NIE (e.g. 12345678A)",
  IT: "Codice fiscale (16 chars)",
  NL: "BSN (9 digits)",
  SE: "Personnummer (e.g. YYYYMMDD-XXXX)",
  CH: "CHE-XXX.XXX.XXX",
  IE: "PPS Number (e.g. 1234567T)",
  NZ: "IRD number (8-9 digits)",
  ZA: "Income tax number",
};

/** Get foreign tax ID placeholder for a country. */
export function getForeignTaxIdPlaceholder(countryCode: string): string {
  return FOREIGN_TAX_ID_BY_COUNTRY[countryCode] ?? "National tax ID number";
}

/** Format foreign tax ID input based on country (e.g. Canadian SIN XXX-XXX-XXX). */
export function formatForeignTaxId(value: string, countryCode: string): string {
  const digits = value.replace(/\D/g, "");
  if (countryCode === "CA") {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 9)}`;
  }
  return value;
}

/** Get phone placeholder for a country code. Falls back to US format if unknown. */
export function getPhonePlaceholder(countryCode: string): string {
  const entry = LINKABLE_COUNTRY_CODES.find((c) => c.code === countryCode);
  return entry?.phonePlaceholder ?? "+1 234 567 8900";
}

/** Parse placeholder to get national-digit group sizes. E.g. "+48 123 456 789" -> [3, 3, 3]. */
function getNationalPattern(placeholder: string): number[] {
  const afterPlus = placeholder.replace(/^\+\d+\s*/, "");
  return afterPlus.split(/\s+/).map((g) => g.length).filter((n) => n > 0);
}

/**
 * Format phone input to match the placeholder format.
 * @param value - Raw or formatted phone input
 * @param countryCode - Target country for formatting
 * @param fromCountryCode - When reforming on country change, the previous country (strips its dial code from digits)
 */
export function formatPhoneInput(
  value: string,
  countryCode: string,
  fromCountryCode?: string
): string {
  const entry = LINKABLE_COUNTRY_CODES.find((c) => c.code === countryCode);
  const dialCode = entry?.dialCode ?? "1";
  const placeholder = entry?.phonePlaceholder ?? "+1 234 567 8900";
  const pattern = getNationalPattern(placeholder);
  const totalNationalDigits = pattern.reduce((a, b) => a + b, 0);
  const maxDigits = Math.max(totalNationalDigits, 15);

  let digits = value.replace(/\D/g, "").slice(0, maxDigits);
  if (digits.length === 0) return "";

  if (fromCountryCode && fromCountryCode !== countryCode) {
    const fromEntry = LINKABLE_COUNTRY_CODES.find((c) => c.code === fromCountryCode);
    const fromDial = fromEntry?.dialCode ?? "";
    if (fromDial && digits.startsWith(fromDial)) {
      digits = digits.slice(fromDial.length);
    }
  } else if (digits.startsWith(dialCode)) {
    digits = digits.slice(dialCode.length);
  }
  if (digits.length === 0) return `+${dialCode}`;

  digits = digits.slice(0, totalNationalDigits);

  const parts: string[] = [];
  let i = 0;
  for (const size of pattern) {
    if (i >= digits.length) break;
    parts.push(digits.slice(i, i + size));
    i += size;
  }
  return `+${dialCode} ${parts.join(" ")}`.trim();
}
