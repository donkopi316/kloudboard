export type ImportSource =
  | "csv"
  | "trello"
  | "asana"
  | "linear"
  | "monday"
  | "clickup"
  | "jira"
  | "notion";

export interface PlatformBoard {
  id: string;
  name: string;
  description?: string;
  lastActivity?: string;
}

export type PlatformStatus = "available" | "coming_soon";

export interface ImportPlatformConfig {
  id: ImportSource;
  name: string;
  description: string;
  color: string;
  status: PlatformStatus;
}

export const IMPORT_PLATFORMS: ImportPlatformConfig[] = [
  {
    id: "csv",
    name: "CSV File",
    description: "Upload a CSV export",
    color: "#6B7280",
    status: "available",
  },
  {
    id: "trello",
    name: "Trello",
    description: "Connect your Trello account",
    color: "#0079BF",
    status: "available",
  },
  {
    id: "asana",
    name: "Asana",
    description: "Import from Asana",
    color: "#F06A6A",
    status: "coming_soon",
  },
  {
    id: "linear",
    name: "Linear",
    description: "Import from Linear",
    color: "#5E6AD2",
    status: "coming_soon",
  },
  {
    id: "monday",
    name: "Monday",
    description: "Import from Monday.com",
    color: "#FF3D57",
    status: "coming_soon",
  },
  {
    id: "clickup",
    name: "ClickUp",
    description: "Import from ClickUp",
    color: "#7B68EE",
    status: "coming_soon",
  },
  {
    id: "jira",
    name: "Jira",
    description: "Import from Jira",
    color: "#0052CC",
    status: "coming_soon",
  },
  {
    id: "notion",
    name: "Notion",
    description: "Import from Notion",
    color: "#000000",
    status: "coming_soon",
  },
];
