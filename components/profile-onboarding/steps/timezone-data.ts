export const COMMON_TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "America/Toronto",
  "America/Vancouver",
  "America/Mexico_City",
  "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Madrid",
  "Europe/Rome",
  "Europe/Amsterdam",
  "Europe/Stockholm",
  "Europe/Oslo",
  "Europe/Copenhagen",
  "Europe/Helsinki",
  "Europe/Warsaw",
  "Europe/Bucharest",
  "Europe/Athens",
  "Europe/Istanbul",
  "Europe/Moscow",
  "Europe/Lisbon",
  "Europe/Dublin",
  "Europe/Zurich",
  "Europe/Vienna",
  "Europe/Prague",
  "Europe/Budapest",
  "Africa/Cairo",
  "Africa/Lagos",
  "Africa/Johannesburg",
  "Africa/Nairobi",
  "Africa/Casablanca",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Asia/Colombo",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Hong_Kong",
  "Asia/Taipei",
  "Asia/Jakarta",
  "Asia/Manila",
  "Asia/Karachi",
  "Asia/Tehran",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Perth",
  "Australia/Brisbane",
  "Pacific/Auckland",
  "Pacific/Fiji",
];

const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function formatTimezone(tz: string): { label: string; offset: string; city: string } {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "shortOffset",
    });
    const parts = formatter.formatToParts(now);
    const offset = parts.find((p) => p.type === "timeZoneName")?.value || "";
    const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
    return { label: `${city} (${offset})`, offset, city };
  } catch {
    const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
    return { label: tz, offset: "", city };
  }
}

export const TIMEZONE_OPTIONS = (() => {
  const allTzIds = COMMON_TIMEZONES.includes(detectedTimezone)
    ? COMMON_TIMEZONES
    : [detectedTimezone, ...COMMON_TIMEZONES];

  return allTzIds.map((tz) => {
    const { label, offset, city } = formatTimezone(tz);
    return {
      value: tz,
      label,
      offset,
      city,
      searchText: `${tz} ${city} ${offset}`.toLowerCase(),
      isDetected: tz === detectedTimezone,
    };
  });
})();
