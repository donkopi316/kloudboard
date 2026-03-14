#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const si = require("simple-icons");

const WANT = new Set([
  "airtable", "anthropic", "asana", "bitcoin", "cashapp", "clickup", "discord",
  "dropbox", "elevenlabs", "facebook", "googledocs", "googledrive", "googlecalendar",
  "googlegemini", "googlechrome", "googlemeet", "instagram", "jira", "linkedin",
  "loom", "medium", "notion", "openai", "paypal", "quickbooks", "revolut", "slack",
  "snapchat", "spotify", "tiktok", "trello", "venmo", "whatsapp", "wise", "x",
  "youtube", "zelle",
]);

const out = {};
for (const k of Object.keys(si)) {
  const v = si[k];
  if (!v || !v.slug || !WANT.has(v.slug)) continue;
  out[v.slug] = { path: v.path, hex: v.hex };
}
// Monday.com — slug may differ; map from config iconName mondaydotcom
for (const k of Object.keys(si)) {
  const v = si[k];
  if (v.slug === "mondaydotcom" || v.title === "Monday.com" || /monday\.com/i.test(v.title || "")) {
    out.mondaydotcom = { path: v.path, hex: v.hex };
    break;
  }
}
if (!out.mondaydotcom) {
  out.mondaydotcom = out.notion || { path: "", hex: "000000" };
}

const dest = path.join(process.cwd(), "lib", "brand-icons-data.json");
fs.writeFileSync(dest, JSON.stringify(out));
console.log("Wrote", Object.keys(out).length, "icons ->", dest);
