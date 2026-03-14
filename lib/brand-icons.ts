import type { IconData } from "@/components/onboarding/types";
import brandIcons from "./brand-icons-data.json";

const DATA = brandIcons as Record<string, { path: string; hex: string }>;

/** Fallback for “bank” etc. */
const BANK: IconData = {
  path: "M3 21h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18V7H3v2z",
  hex: "64748b",
};

export function getBrandIcon(iconName: string): IconData | undefined {
  const key = iconName.toLowerCase();
  if (key === "bank") return BANK;
  return DATA[key];
}
