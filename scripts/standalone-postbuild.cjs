"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

// Remove .next/cache to reduce deploy size (not needed at runtime)
const cacheDir = path.join(root, ".next", "cache");
try {
  fs.rmSync(cacheDir, { recursive: true, force: true });
} catch (_) {}

// Standalone: copy public and .next/static into .next/standalone for deployment
const standalone = path.join(root, ".next", "standalone");
if (!fs.existsSync(standalone)) process.exit(0);

// Amplify looks for required-server-files.json in the artifact root (.next/standalone).
// Next.js generates it in .next/ during build; copy so deploy finds it and server can load it.
const requiredServerFiles = path.join(root, ".next", "required-server-files.json");
const destRoot = path.join(standalone, "required-server-files.json");
const destNext = path.join(standalone, ".next", "required-server-files.json");
fs.mkdirSync(path.join(standalone, ".next"), { recursive: true });
if (fs.existsSync(requiredServerFiles)) {
  fs.copyFileSync(requiredServerFiles, destRoot);
  fs.copyFileSync(requiredServerFiles, destNext);
} else {
  // Fallback so Amplify deploy finds the file (artifact root only; server uses .next/ when present).
  fs.writeFileSync(destRoot, JSON.stringify({ config: {} }));
}

const publicDir = path.join(root, "public");
if (fs.existsSync(publicDir)) {
  const dest = path.join(standalone, "public");
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(publicDir, dest, { recursive: true });
}

const staticDir = path.join(root, ".next", "static");
if (fs.existsSync(staticDir)) {
  const dest = path.join(standalone, ".next", "static");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(staticDir, dest, { recursive: true });
}
