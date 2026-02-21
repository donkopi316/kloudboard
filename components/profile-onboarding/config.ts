import type { DayAvailability } from "./types";

export const DIRECT_SIGNUP_STEPS = 9; // 2 profile + 7 project
export const INVITED_USER_STEPS = 3;

export const ROLE_OPTIONS = [
  {
    id: "creator",
    label: "Creator",
    description: "I create content and manage my own brand",
  },
  {
    id: "agency",
    label: "Agency",
    description: "I manage content for multiple clients",
  },
  {
    id: "brand",
    label: "Brand",
    description: "I manage content for my company or brand",
  },
  {
    id: "manager",
    label: "Manager",
    description: "I manage a team of creators or editors",
  },
] as const;

export const TEAM_SIZE_OPTIONS = [
  { id: "solo", label: "Solo", description: "Just me" },
  { id: "small", label: "2-5", description: "Small team" },
  { id: "medium", label: "6-15", description: "Growing team" },
  { id: "large", label: "15+", description: "Large team" },
] as const;

export const USE_CASE_OPTIONS = [
  {
    id: "payments",
    label: "Payments",
    description: "Track and manage creator payments",
  },
  {
    id: "workflow",
    label: "Workflow",
    description: "Organize content production workflows",
  },
  {
    id: "collaboration",
    label: "Collaboration",
    description: "Collaborate with team members and clients",
  },
  {
    id: "all",
    label: "All of the above",
    description: "I need the full platform",
  },
] as const;

export const DAYS_OF_WEEK = [
  { key: "monday", label: "Monday", short: "Mon" },
  { key: "tuesday", label: "Tuesday", short: "Tue" },
  { key: "wednesday", label: "Wednesday", short: "Wed" },
  { key: "thursday", label: "Thursday", short: "Thu" },
  { key: "friday", label: "Friday", short: "Fri" },
  { key: "saturday", label: "Saturday", short: "Sat" },
  { key: "sunday", label: "Sunday", short: "Sun" },
] as const;

export const DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

export const TIME_OPTIONS: { value: string; label: string }[] = (() => {
  const options: { value: string; label: string }[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const hour12 = h % 12 || 12;
      const ampm = h < 12 ? "AM" : "PM";
      const label = `${hour12}:${String(m).padStart(2, "0")} ${ampm}`;
      options.push({ value, label });
    }
  }
  return options;
})();
