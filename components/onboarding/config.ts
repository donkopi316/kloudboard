import type { OptionItem, ToolItem, PlatformItem, PaymentAppItem } from "./types";

export const TOTAL_STEPS = 4;
/** When "Create Your First Project" includes profile + schedule + project + workflow */
export const FIRST_PROJECT_TOTAL_STEPS = 4;

export const CUSTOM_ICONS: Record<string, string> = {
  monday: "M8.5 3.5C9.32843 3.5 10 4.17157 10 5C10 5.82843 9.32843 6.5 8.5 6.5L3.5 6.5C2.67157 6.5 2 5.82843 2 5L2 5C2 4.17157 2.67157 3.5 3.5 3.5L8.5 3.5ZM7.08579 7.08579C7.86684 6.30474 7.86684 5.03553 7.08579 4.25448L4.25448 1.42318C3.47342 0.642127 2.20421 0.642127 1.42316 1.42318C0.642105 2.20423 0.642105 3.47344 1.42316 4.25449L4.25446 7.08579C5.03551 7.86684 6.30473 7.86684 7.08579 7.08579ZM13 10C13 10.8284 12.3284 11.5 11.5 11.5L6.5 11.5C5.67157 11.5 5 10.8284 5 10C5 9.17157 5.67157 8.5 6.5 8.5L11.5 8.5C12.3284 8.5 13 9.17157 13 10ZM10.5 12.0858C11.281 11.3047 11.281 10.0355 10.5 9.25448L7.66868 6.42318C6.88763 5.64213 5.61842 5.64213 4.83737 6.42318C4.05632 7.20423 4.05632 8.47344 4.83737 9.25449L7.66867 12.0858C8.44972 12.8668 9.71893 12.8668 10.5 12.0858ZM18 15C17.1716 15 16.5 15.6716 16.5 16.5C16.5 17.3284 17.1716 18 18 18C18.8284 18 19.5 17.3284 19.5 16.5C19.5 15.6716 18.8284 15 18 15Z",
  frameio: "M5 5C5 4.44772 5.44772 4 6 4C6.55228 4 7 4.44772 7 5V19C7 19.5523 6.55228 20 6 20C5.44772 20 5 19.5523 5 19V5ZM9 7C9 6.44772 9.44772 6 10 6C10.5523 6 11 6.44772 11 7V17C11 17.5523 10.5523 18 10 18C9.44772 18 9 17.5523 9 17V7ZM13 9C13 8.44772 13.4477 8 14 8C14.5523 8 15 8.44772 15 9V15C15 15.5523 14.5523 16 14 16C13.4477 16 13 15.5523 13 15V9ZM17 11C17 10.4477 17.4477 10 18 10C18.5523 10 19 10.4477 19 11V13C19 13.5523 18.5523 14 18 14C17.4477 14 17 13.5523 17 13V11Z",
  payoneer: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6z",
};

export const AVAILABLE_TOOLS: ToolItem[] = [
  { id: "notion", name: "Notion", iconName: "notion" },
  { id: "trello", name: "Trello", iconName: "trello" },
  { id: "monday", name: "Monday", iconName: "mondaydotcom" },
  { id: "clickup", name: "ClickUp", iconName: "clickup" },
  { id: "airtable", name: "Airtable", iconName: "airtable" },
  { id: "jira", name: "Jira", iconName: "jira" },
  { id: "slack", name: "Slack", iconName: "slack" },
  { id: "frame-io", name: "Frame", iconName: "frameio", customIcon: true },
  { id: "chatgpt", name: "ChatGPT", iconName: "openai" },
  { id: "claude", name: "Claude", iconName: "anthropic" },
  { id: "gemini", name: "Gemini", iconName: "googlegemini" },
  { id: "loom", name: "Loom", iconName: "loom" },
  { id: "google-drive", name: "Google Drive", iconName: "googledrive" },
  { id: "elevenlabs", name: "ElevenLabs", iconName: "elevenlabs" },
  { id: "whatsapp", name: "WhatsApp", iconName: "whatsapp" },
  { id: "other", name: "Other", iconName: null },
];

export const USAGE_TYPE_OPTIONS: OptionItem[] = [
  { id: "creator", name: "Content Creator", description: "Making my own content" },
  { id: "agency", name: "Agency", description: "Managing content for clients" },
];

export const TEAM_SIZE_OPTIONS: OptionItem[] = [
  { id: "solo", name: "Just me (solo creator)" },
  { id: "small", name: "2-5 people (small team)" },
  { id: "medium", name: "6-20 people (medium team)" },
  { id: "large", name: "20+ people (large team)" },
];

export const CONTENT_FORMAT_OPTIONS: OptionItem[] = [
  { id: "long_video", name: "Long-form videos", description: ">8 minutes" },
  { id: "medium_video", name: "Medium-length videos", description: "1-8 minutes" },
  { id: "short_video", name: "Short-form videos", description: "<60 seconds" },
  { id: "audio", name: "Audio/Podcasts", description: "Voice content" },
  { id: "written", name: "Written content", description: "Blogs, newsletters" },
  { id: "images", name: "Images & Graphics", description: "Thumbnails, banners" },
  { id: "animations", name: "Animations", description: "Motion graphics, 2D/3D" },
];

export const PLATFORM_OPTIONS: PlatformItem[] = [
  { id: "youtube", name: "YouTube", iconName: "youtube" },
  { id: "tiktok", name: "TikTok", iconName: "tiktok" },
  { id: "instagram", name: "Instagram", iconName: "instagram" },
  { id: "facebook", name: "Facebook", iconName: "facebook" },
  { id: "twitter", name: "X (Twitter)", iconName: "x" },
  { id: "linkedin", name: "LinkedIn", iconName: "linkedin" },
  { id: "snapchat", name: "Snapchat", iconName: "snapchat" },
  { id: "podcast", name: "Spotify/Apple Podcasts", iconName: "spotify" },
  { id: "blog", name: "Substack/Medium", iconName: "medium" },
  { id: "website", name: "Personal website", iconName: "googlechrome" },
  { id: "other", name: "Other", iconName: null },
];

export const PAYMENT_METHOD_OPTIONS: OptionItem[] = [
  { id: "manual", name: "Manually" },
  { id: "automated", name: "Automated distribution" },
];

export const PAYMENT_APP_OPTIONS: PaymentAppItem[] = [
  { id: "paypal", name: "PayPal", iconName: "paypal" },
  { id: "payoneer", name: "Payoneer", iconName: "payoneer", customIcon: true },
  { id: "bank_transfer", name: "Bank transfer", iconName: null },
  { id: "crypto", name: "Crypto", iconName: "bitcoin" },
  { id: "venmo", name: "Venmo", iconName: "venmo" },
  { id: "cashapp", name: "Cash App", iconName: "cashapp" },
  { id: "zelle", name: "Zelle", iconName: "zelle" },
  { id: "revolut", name: "Revolut", iconName: "revolut" },
  { id: "wise", name: "Wise", iconName: "wise" },
];
